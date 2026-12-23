// Two-step sign-in for the owner dashboard.
// After the owner signs in with their password, /manage asks for a six-digit
// code emailed (through Mailgun) to the owner account's address. Five wrong
// tries lock owner sign-in for an hour and email the owner. A correct code
// gives this browser an httpOnly cookie that is tied to that one Supabase
// sign-in and expires after a set number of hours. If email is not connected
// the dashboard stays closed: it never falls back to password-only access.
import { createHmac, randomInt, timingSafeEqual } from 'node:crypto';
import { CheckoutError } from './checkout.mjs';
import { siteSecret } from './brevo.mjs';
import { emailDeps, missingEmailSettings } from './email.mjs';

export const twoStepPolicy = { codeMinutes: 10, maxWrongTries: 5, lockMinutes: 60, maxSends: 3, sendWindowMinutes: 15, passHours: 12 };
export const PASS_COOKIE = 'svolta_owner_pass';
const minutes = n => n * 60000;
const secret = env => siteSecret(env, 'owner-pass');

// Lists the names of missing settings (never their values) for the owner page.
export function missingTwoStepSettings(env, settings) {
  return [...missingEmailSettings(env, settings), !secret(env) && 'SUPABASE_SECRET_KEY'].filter(Boolean);
}
export const twoStepConfigured = (env, settings) => missingTwoStepSettings(env, settings).length === 0;
// Sites authorizes the owner from trusted platform headers instead.
export const twoStepRequired = env => !env.DB?.prepare;

// Injectable for tests; production sends through Mailgun.
export const twoStepDeps = { sendEmail: (env, settings, email) => emailDeps.sendEmail(env, settings, { ...email, tags: ['owner-sign-in'] }) };

// The access token was already verified with Supabase; this only reads which
// sign-in it belongs to, so a pass never outlives that sign-in.
export function sessionIdOf(token) {
  try { return String(JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString('utf8')).session_id || ''); } catch { return ''; }
}
const sign = (key, value) => createHmac('sha256', key).update(value).digest('base64url');
const sameText = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && timingSafeEqual(x, y); };
const codeHash = (key, userId, sid, code) => sign(key, `code:${userId}:${sid}:${code}`);
// Where the code goes: checkout.json → ownerCodeEmail, else the owner account's email.
const codeEmail = (settings, user) => (typeof settings?.ownerCodeEmail === 'string' && settings.ownerCodeEmail.includes('@') ? settings.ownerCodeEmail : user.email);
const maskEmail = email => { const [name, domain] = email.split('@'); return `${name.slice(0, 2)}${'•'.repeat(Math.max(1, name.length - 2))}@${domain}`; };

export function createPass(env, user, token, now = Date.now(), policy = twoStepPolicy) {
  const payload = Buffer.from(JSON.stringify({ sub: user.id, sid: sessionIdOf(token), exp: now + policy.passHours * 3600000 })).toString('base64url');
  return `${payload}.${sign(secret(env), `pass:${payload}`)}`;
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
  const key = secret(env);
  if (!key) return false;
  const [payload, signature] = readPassCookie(request).split('.');
  if (!payload || !signature || !sameText(signature, sign(key, `pass:${payload}`))) return false;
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

export async function twoStepStatus(store, env, settings, user, now = Date.now()) {
  const row = await loadRow(store, user.id);
  const locked = Boolean(row?.locked_until && row.locked_until > iso(now));
  return { configured: twoStepConfigured(env, settings), missing: missingTwoStepSettings(env, settings), locked, codeSent: Boolean(row?.code_hash && row.expires_at > iso(now)) };
}

export async function sendTwoStepCode(store, env, settings, user, token, now = Date.now(), deps = twoStepDeps, policy = twoStepPolicy) {
  if (!twoStepConfigured(env, settings)) throw new CheckoutError(503, 'Email is not connected yet, so the dashboard stays locked.');
  const sid = sessionIdOf(token);
  if (!sid) throw new CheckoutError(401, 'Please sign in again.');
  refuseIfLocked(await loadRow(store, user.id), now);
  const windowStart = iso(now - minutes(policy.sendWindowMinutes));
  const counted = await store.query(`INSERT INTO owner_two_step (user_id, send_count, send_window_start, wrong_tries, updated_at)
    VALUES (?, 1, ?, 0, ?)
    ON CONFLICT(user_id) DO UPDATE SET
      send_count = CASE WHEN owner_two_step.send_window_start > ? THEN owner_two_step.send_count + 1 ELSE 1 END,
      send_window_start = CASE WHEN owner_two_step.send_window_start > ? THEN owner_two_step.send_window_start ELSE excluded.send_window_start END,
      updated_at = excluded.updated_at
    RETURNING send_count`, [user.id, iso(now), iso(now), windowStart, windowStart]);
  if (Number(counted[0]?.send_count) > policy.maxSends) throw new CheckoutError(429, `A code was sent ${policy.maxSends} times already. Wait ${policy.sendWindowMinutes} minutes, then try again.`);
  const code = String(randomInt(0, 1000000)).padStart(6, '0');
  await store.query('UPDATE owner_two_step SET code_hash = ?, expires_at = ? WHERE user_id = ?',
    [codeHash(secret(env), user.id, sid, code), iso(now + minutes(policy.codeMinutes)), user.id]);
  await deps.sendEmail(env, settings, { to: codeEmail(settings, user), subject: `Svolta owner sign-in code: ${code}`, text: `Your Svolta owner dashboard sign-in code is ${code}.\n\nIt expires in ${policy.codeMinutes} minutes.\n\nIf you did not just sign in, someone has your password: change it right away.` });
  return { email: maskEmail(codeEmail(settings, user)), expiresInMinutes: policy.codeMinutes };
}

export async function verifyTwoStepCode(store, env, settings, user, token, code, now = Date.now(), deps = twoStepDeps, policy = twoStepPolicy) {
  if (!twoStepConfigured(env, settings)) throw new CheckoutError(503, 'Email is not connected yet, so the dashboard stays locked.');
  const sid = sessionIdOf(token);
  if (!sid) throw new CheckoutError(401, 'Please sign in again.');
  const row = await loadRow(store, user.id);
  refuseIfLocked(row, now);
  if (!row?.code_hash || !(row.expires_at > iso(now))) throw new CheckoutError(400, 'That code has expired. Press "Send a new code".');
  const entered = String(code ?? '').replace(/\s/g, '');
  if (/^\d{6}$/.test(entered) && sameText(row.code_hash, codeHash(secret(env), user.id, sid, entered))) {
    await store.query('UPDATE owner_two_step SET code_hash = NULL, expires_at = NULL, wrong_tries = 0, locked_until = NULL, updated_at = ? WHERE user_id = ?', [iso(now), user.id]);
    return createPass(env, user, token, now, policy);
  }
  const tries = Number((await store.query('UPDATE owner_two_step SET wrong_tries = wrong_tries + 1, updated_at = ? WHERE user_id = ? RETURNING wrong_tries', [iso(now), user.id]))[0]?.wrong_tries);
  if (tries >= policy.maxWrongTries) {
    await store.query('UPDATE owner_two_step SET locked_until = ?, wrong_tries = 0, code_hash = NULL, expires_at = NULL WHERE user_id = ?', [iso(now + minutes(policy.lockMinutes)), user.id]);
    await deps.sendEmail(env, settings, { to: codeEmail(settings, user), subject: 'Svolta owner sign-in locked', text: `Someone entered ${policy.maxWrongTries} wrong sign-in codes for the Svolta owner dashboard, so owner sign-in is locked for ${policy.lockMinutes} minutes.\n\nIf this was not you, someone has your password: change it right away.` }).catch(() => {});
    throw new CheckoutError(423, `Too many wrong codes. Owner sign-in is locked for ${policy.lockMinutes} minutes, and we emailed you about it.`);
  }
  const left = policy.maxWrongTries - tries;
  throw new CheckoutError(400, `That code is wrong. ${left} ${left === 1 ? 'try' : 'tries'} left before sign-in locks for ${policy.lockMinutes} minutes.`);
}
