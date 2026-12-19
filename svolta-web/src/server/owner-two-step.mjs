// Two-step sign-in for the owner dashboard.
// After the owner signs in with their password, /manage asks for two
// six-digit codes: one emailed to the owner account's address (sent through
// Resend) and one texted to OWNER_PHONE (sent and checked by Twilio Verify).
// Both must be right. Five wrong tries lock owner sign-in for an hour and
// email the owner. A correct pair gives this browser an httpOnly cookie that
// is tied to that one Supabase sign-in and expires after a set number of hours.
// If any setting is missing the dashboard stays closed: it never falls back to
// password-only access.
import { createHmac, randomInt, timingSafeEqual } from 'node:crypto';
import { CheckoutError } from './checkout.mjs';

export const twoStepPolicy = { codeMinutes: 10, maxWrongTries: 5, lockMinutes: 60, maxSends: 3, sendWindowMinutes: 15, passHours: 12 };
export const PASS_COOKIE = 'svolta_owner_pass';
const minutes = n => n * 60000;

export function twoStepSettings(env) {
  return {
    resendKey: env.RESEND_API_KEY || '', from: env.OWNER_CODE_FROM_EMAIL || '',
    twilioSid: env.TWILIO_ACCOUNT_SID || '', twilioToken: env.TWILIO_AUTH_TOKEN || '', verifySid: env.TWILIO_VERIFY_SERVICE_SID || '',
    phone: (env.OWNER_PHONE || '').replace(/[^\d+]/g, ''), secret: env.OWNER_SESSION_SECRET || '',
  };
}
// Lists the names of missing settings (never their values) for the owner page.
export function missingTwoStepSettings(env) {
  const s = twoStepSettings(env);
  return [
    !s.resendKey && 'RESEND_API_KEY', !s.from && 'OWNER_CODE_FROM_EMAIL',
    !s.twilioSid && 'TWILIO_ACCOUNT_SID', !s.twilioToken && 'TWILIO_AUTH_TOKEN', !s.verifySid && 'TWILIO_VERIFY_SERVICE_SID',
    !/^\+[1-9]\d{9,14}$/.test(s.phone) && 'OWNER_PHONE', s.secret.length < 32 && 'OWNER_SESSION_SECRET',
  ].filter(Boolean);
}
export const twoStepConfigured = env => missingTwoStepSettings(env).length === 0;
// Sites authorizes the owner from trusted platform headers instead.
export const twoStepRequired = env => !env.DB?.prepare;

const twilioAuth = s => `Basic ${Buffer.from(`${s.twilioSid}:${s.twilioToken}`).toString('base64')}`;
const form = data => new URLSearchParams(data).toString();
// Injectable for tests; production calls Resend and Twilio Verify directly.
export const twoStepDeps = {
  async sendEmail(env, { to, subject, text }) {
    const s = twoStepSettings(env);
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST', headers: { Authorization: `Bearer ${s.resendKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: s.from, to: [to], subject, text }),
    });
    if (!response.ok) throw new CheckoutError(503, 'The sign-in email could not be sent. Please try again in a minute.');
  },
  async sendText(env) {
    const s = twoStepSettings(env);
    const response = await fetch(`https://verify.twilio.com/v2/Services/${encodeURIComponent(s.verifySid)}/Verifications`, {
      method: 'POST', headers: { Authorization: twilioAuth(s), 'Content-Type': 'application/x-www-form-urlencoded' },
      body: form({ To: s.phone, Channel: 'sms' }),
    });
    if (!response.ok) throw new CheckoutError(503, 'The sign-in text could not be sent. Please try again in a minute.');
  },
  async checkText(env, code) {
    const s = twoStepSettings(env);
    const response = await fetch(`https://verify.twilio.com/v2/Services/${encodeURIComponent(s.verifySid)}/VerificationCheck`, {
      method: 'POST', headers: { Authorization: twilioAuth(s), 'Content-Type': 'application/x-www-form-urlencoded' },
      body: form({ To: s.phone, Code: code }),
    });
    if (response.status === 404) return false; // expired or already used
    if (!response.ok) throw new CheckoutError(503, 'The text code could not be checked. Please try again in a minute.');
    return (await response.json()).status === 'approved';
  },
};

// The access token was already verified with Supabase; this only reads which
// sign-in it belongs to, so a pass never outlives that sign-in.
export function sessionIdOf(token) {
  try { return String(JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString('utf8')).session_id || ''); } catch { return ''; }
}
const sign = (secret, value) => createHmac('sha256', secret).update(value).digest('base64url');
const sameText = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && timingSafeEqual(x, y); };
const codeHash = (secret, userId, sid, code) => sign(secret, `code:${userId}:${sid}:${code}`);
const mask = {
  email: email => { const [name, domain] = email.split('@'); return `${name.slice(0, 2)}${'•'.repeat(Math.max(1, name.length - 2))}@${domain}`; },
  phone: phone => `•••-•••-${phone.slice(-4)}`,
};

export function createPass(env, user, token, now = Date.now(), policy = twoStepPolicy) {
  const payload = Buffer.from(JSON.stringify({ sub: user.id, sid: sessionIdOf(token), exp: now + policy.passHours * 3600000 })).toString('base64url');
  return `${payload}.${sign(twoStepSettings(env).secret, `pass:${payload}`)}`;
}
export function passCookie(value, policy = twoStepPolicy) {
  return `${PASS_COOKIE}=${value}; Path=/api/manage; Max-Age=${value ? policy.passHours * 3600 : 0}; HttpOnly; Secure; SameSite=Strict`;
}
export function readPassCookie(request) {
  for (const part of (request.headers.get('cookie') ?? '').split(';')) {
    const [name, ...rest] = part.trim().split('=');
    if (name === PASS_COOKIE) return rest.join('=');
  }
  return '';
}
export function passValid(request, env, user, token, now = Date.now()) {
  const s = twoStepSettings(env);
  if (s.secret.length < 32) return false;
  const [payload, signature] = readPassCookie(request).split('.');
  if (!payload || !signature || !sameText(signature, sign(s.secret, `pass:${payload}`))) return false;
  try {
    const pass = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    const sid = sessionIdOf(token);
    return pass.sub === user.id && Boolean(sid) && pass.sid === sid && Number(pass.exp) > now;
  } catch { return false; }
}

const iso = ms => new Date(ms).toISOString();
async function loadRow(store, userId) {
  return (await store.query('SELECT * FROM owner_two_step WHERE user_id = ?', [userId]))[0] ?? null;
}
function refuseIfLocked(row, now) {
  if (row?.locked_until && row.locked_until > iso(now)) {
    const left = Math.ceil((Date.parse(row.locked_until) - now) / 60000);
    throw new CheckoutError(423, `Owner sign-in is locked after too many wrong codes. Try again in ${left} minute${left === 1 ? '' : 's'}.`);
  }
}

export async function twoStepStatus(store, env, user, now = Date.now()) {
  const row = await loadRow(store, user.id);
  const locked = Boolean(row?.locked_until && row.locked_until > iso(now));
  return { configured: twoStepConfigured(env), missing: missingTwoStepSettings(env), locked, codesSent: Boolean(row?.code_hash && row.expires_at > iso(now)) };
}

export async function sendTwoStepCodes(store, env, user, token, now = Date.now(), deps = twoStepDeps, policy = twoStepPolicy) {
  if (!twoStepConfigured(env)) throw new CheckoutError(503, 'Two-step sign-in is not set up yet, so the dashboard stays locked.');
  const sid = sessionIdOf(token);
  if (!sid) throw new CheckoutError(401, 'Please sign in again.');
  refuseIfLocked(await loadRow(store, user.id), now);
  const windowStart = iso(now - minutes(policy.sendWindowMinutes));
  const counted = await store.query(`INSERT INTO owner_two_step (user_id, send_count, send_window_start, wrong_tries, text_verified, updated_at)
    VALUES (?, 1, ?, 0, 0, ?)
    ON CONFLICT(user_id) DO UPDATE SET
      send_count = CASE WHEN owner_two_step.send_window_start > ? THEN owner_two_step.send_count + 1 ELSE 1 END,
      send_window_start = CASE WHEN owner_two_step.send_window_start > ? THEN owner_two_step.send_window_start ELSE excluded.send_window_start END,
      updated_at = excluded.updated_at
    RETURNING send_count`, [user.id, iso(now), iso(now), windowStart, windowStart]);
  if (Number(counted[0]?.send_count) > policy.maxSends) throw new CheckoutError(429, `Codes were sent ${policy.maxSends} times already. Wait ${policy.sendWindowMinutes} minutes, then try again.`);
  const s = twoStepSettings(env);
  const code = String(randomInt(0, 1000000)).padStart(6, '0');
  await store.query('UPDATE owner_two_step SET code_hash = ?, expires_at = ?, text_verified = 0 WHERE user_id = ?',
    [codeHash(s.secret, user.id, sid, code), iso(now + minutes(policy.codeMinutes)), user.id]);
  await Promise.all([
    deps.sendEmail(env, { to: user.email, subject: `Svolta owner sign-in code: ${code}`, text: `Your Svolta owner dashboard sign-in code is ${code}.\n\nIt expires in ${policy.codeMinutes} minutes. You also need the code we just texted to your phone.\n\nIf you did not just sign in, someone has your password: change it in Supabase right away.` }),
    deps.sendText(env),
  ]);
  return { email: mask.email(user.email), phone: mask.phone(s.phone), expiresInMinutes: policy.codeMinutes };
}

const codeShape = /^\d{6}$/;
export async function verifyTwoStepCodes(store, env, user, token, { emailCode, phoneCode }, now = Date.now(), deps = twoStepDeps, policy = twoStepPolicy) {
  if (!twoStepConfigured(env)) throw new CheckoutError(503, 'Two-step sign-in is not set up yet, so the dashboard stays locked.');
  const sid = sessionIdOf(token);
  if (!sid) throw new CheckoutError(401, 'Please sign in again.');
  const row = await loadRow(store, user.id);
  refuseIfLocked(row, now);
  if (!row?.code_hash || !(row.expires_at > iso(now))) throw new CheckoutError(400, 'Those codes have expired. Press "Send new codes".');
  const s = twoStepSettings(env);
  const email = String(emailCode ?? '').replace(/\s/g, ''), phone = String(phoneCode ?? '').replace(/\s/g, '');
  const emailOk = codeShape.test(email) && sameText(row.code_hash, codeHash(s.secret, user.id, sid, email));
  // Twilio uses up a text code once it is approved, so remember that it passed.
  let phoneOk = Number(row.text_verified) === 1;
  if (!phoneOk && codeShape.test(phone)) {
    phoneOk = await deps.checkText(env, phone);
    if (phoneOk) await store.query('UPDATE owner_two_step SET text_verified = 1 WHERE user_id = ?', [user.id]);
  }
  if (emailOk && phoneOk) {
    await store.query('UPDATE owner_two_step SET code_hash = NULL, expires_at = NULL, wrong_tries = 0, text_verified = 0, locked_until = NULL, updated_at = ? WHERE user_id = ?', [iso(now), user.id]);
    return createPass(env, user, token, now, policy);
  }
  const tries = Number((await store.query('UPDATE owner_two_step SET wrong_tries = wrong_tries + 1, updated_at = ? WHERE user_id = ? RETURNING wrong_tries', [iso(now), user.id]))[0]?.wrong_tries);
  if (tries >= policy.maxWrongTries) {
    await store.query('UPDATE owner_two_step SET locked_until = ?, wrong_tries = 0, code_hash = NULL, expires_at = NULL, text_verified = 0 WHERE user_id = ?', [iso(now + minutes(policy.lockMinutes)), user.id]);
    await deps.sendEmail(env, { to: user.email, subject: 'Svolta owner sign-in locked', text: `Someone entered ${policy.maxWrongTries} wrong sign-in codes for the Svolta owner dashboard, so owner sign-in is locked for ${policy.lockMinutes} minutes.\n\nIf this was not you, someone has your password: change it in Supabase right away.` }).catch(() => {});
    throw new CheckoutError(423, `Too many wrong codes. Owner sign-in is locked for ${policy.lockMinutes} minutes, and we emailed you about it.`);
  }
  const left = policy.maxWrongTries - tries;
  const which = !emailOk && !phoneOk ? 'Both codes are' : !emailOk ? 'The email code is' : 'The text code is';
  throw new CheckoutError(400, `${which} wrong. ${left} ${left === 1 ? 'try' : 'tries'} left before sign-in locks for ${policy.lockMinutes} minutes.`);
}
