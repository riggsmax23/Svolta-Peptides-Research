import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync, readdirSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { orderStore, postgresStore } from '../src/server/store.mjs';
import { requireOwner } from '../src/server/auth.mjs';
import { sendTwoStepCodes, verifyTwoStepCodes, twoStepStatus, passValid, passCookie, missingTwoStepSettings, twoStepRequired, sessionIdOf } from '../src/server/owner-two-step.mjs';

function sqlite() {
  const db = new DatabaseSync(':memory:');
  for (const file of readdirSync(new URL('../drizzle/', import.meta.url)).filter(f => f.endsWith('.sql')).sort()) db.exec(readFileSync(new URL(`../drizzle/${file}`, import.meta.url), 'utf8'));
  const binding = { prepare: sql => ({ bind: (...args) => ({ all: async () => ({ success: true, results: db.prepare(sql).all(...args) }) }) }) };
  return { store: orderStore({ DB: binding }), close: () => db.close() };
}
async function postgres() {
  const db = new PGlite();
  await db.exec('CREATE ROLE anon; CREATE ROLE authenticated;');
  const setup = readFileSync(new URL('../supabase/setup.sql', import.meta.url), 'utf8');
  await db.exec(setup); await db.exec(setup);
  return { store: postgresStore(async (sql, args) => (await db.query(sql, args)).rows), close: () => db.close() };
}
const engines = { sqlite: async () => sqlite(), postgres };

const env = { RESEND_API_KEY: 're_test', OWNER_CODE_FROM_EMAIL: 'Svolta <codes@example.com>', TWILIO_ACCOUNT_SID: 'AC1', TWILIO_AUTH_TOKEN: 't', TWILIO_VERIFY_SERVICE_SID: 'VA1', OWNER_PHONE: '+1 703 966 1422', OWNER_SESSION_SECRET: 'x'.repeat(40) };
const owner = { id: 'owner-1', email: 'max@example.com', app_metadata: { svolta_role: 'owner' }, user_metadata: {} };
const jwt = sid => `h.${Buffer.from(JSON.stringify({ session_id: sid })).toString('base64url')}.s`;
const T0 = Date.parse('2026-12-19T18:00:00Z');
// Stand-ins for Resend and Twilio: capture the emailed code, accept text code 654321 once.
function fakes() {
  const sent = { emails: [], texts: 0 };
  let textCode = '654321', used = false;
  return { sent, emailCode: () => sent.emails.at(-1)?.subject.match(/\d{6}/)?.[0],
    deps: { sendEmail: async (_env, email) => { sent.emails.push(email); }, sendText: async () => { sent.texts++; used = false; },
      checkText: async (_env, code) => { if (used || code !== textCode) return false; used = true; return true; } } };
}

for (const [name, open] of Object.entries(engines)) {
  test(`${name}: both the email code and the text code are needed, and the pass is tied to that sign-in`, async () => {
    const { store, close } = await open(); const f = fakes(); const token = jwt('sess-a');
    const sent = await sendTwoStepCodes(store, env, owner, token, T0, f.deps);
    assert.equal(sent.phone, '•••-•••-1422'); assert.equal(sent.email, 'ma•@example.com');
    assert.equal(f.sent.emails[0].to, 'max@example.com'); assert.equal(f.sent.texts, 1);
    await assert.rejects(verifyTwoStepCodes(store, env, owner, token, { emailCode: f.emailCode(), phoneCode: '000000' }, T0, f.deps), /text code is wrong/);
    await assert.rejects(verifyTwoStepCodes(store, env, owner, token, { emailCode: '000000', phoneCode: '654321' }, T0, f.deps), /email code is wrong/);
    // The text code already passed above, so only the email code is still needed.
    const pass = await verifyTwoStepCodes(store, env, owner, token, { emailCode: f.emailCode(), phoneCode: '' }, T0, f.deps);
    const withPass = t => new Request('https://svolta.example/api/manage/orders', { headers: { Authorization: `Bearer ${t}`, Cookie: `other=1; ${passCookie(pass).split(';')[0]}` } });
    assert.equal(passValid(withPass(token), env, owner, token, T0 + 1000), true);
    assert.equal(passValid(withPass(token), env, owner, token, T0 + 13 * 3600000), false, 'expires after 12 hours');
    assert.equal(passValid(withPass(jwt('sess-b')), env, owner, jwt('sess-b'), T0), false, 'another sign-in needs its own codes');
    assert.equal(passValid(withPass(token), env, { ...owner, id: 'someone-else' }, token, T0), false);
    assert.equal(passValid(withPass(token), { ...env, OWNER_SESSION_SECRET: 'y'.repeat(40) }, owner, token, T0), false, 'changing the secret signs everyone out');
    const forged = new Request('https://svolta.example/', { headers: { Cookie: `svolta_owner_pass=${pass.split('.')[0]}.forged` } });
    assert.equal(passValid(forged, env, owner, token, T0), false);
    // A used code cannot be replayed.
    await assert.rejects(verifyTwoStepCodes(store, env, owner, token, { emailCode: f.emailCode(), phoneCode: '654321' }, T0, f.deps), /expired/);
    const deps = { getUser: async () => owner };
    assert.equal((await requireOwner(withPass(token), env, deps, { now: T0 + 1000 })).method, 'account');
    close();
  });

  test(`${name}: codes from one sign-in do not work in another, and they expire`, async () => {
    const { store, close } = await open(); const f = fakes();
    await sendTwoStepCodes(store, env, owner, jwt('sess-a'), T0, f.deps);
    await assert.rejects(verifyTwoStepCodes(store, env, owner, jwt('sess-b'), { emailCode: f.emailCode(), phoneCode: '654321' }, T0, f.deps), /email code is wrong/);
    await sendTwoStepCodes(store, env, owner, jwt('sess-a'), T0, f.deps);
    await assert.rejects(verifyTwoStepCodes(store, env, owner, jwt('sess-a'), { emailCode: f.emailCode(), phoneCode: '654321' }, T0 + 11 * 60000, f.deps), /expired/);
    close();
  });

  test(`${name}: five wrong tries lock owner sign-in for an hour and email the owner`, async () => {
    const { store, close } = await open(); const f = fakes(); const token = jwt('sess-a');
    await sendTwoStepCodes(store, env, owner, token, T0, f.deps);
    for (let i = 1; i <= 4; i++) await assert.rejects(verifyTwoStepCodes(store, env, owner, token, { emailCode: '111111', phoneCode: '222222' }, T0, f.deps), new RegExp(`${5 - i} tr`));
    await assert.rejects(verifyTwoStepCodes(store, env, owner, token, { emailCode: '111111', phoneCode: '222222' }, T0, f.deps), e => e.status === 423);
    assert.match(f.sent.emails.at(-1).subject, /locked/);
    assert.equal((await twoStepStatus(store, env, owner, T0 + 1000)).locked, true);
    // Locked: even the right codes and new codes are refused.
    await assert.rejects(sendTwoStepCodes(store, env, owner, token, T0 + 30 * 60000, f.deps), e => e.status === 423 && /30 minutes/.test(e.message));
    await assert.rejects(verifyTwoStepCodes(store, env, owner, token, { emailCode: f.emailCode(), phoneCode: '654321' }, T0 + 30 * 60000, f.deps), e => e.status === 423);
    // After the hour, it works again.
    await sendTwoStepCodes(store, env, owner, token, T0 + 61 * 60000, f.deps);
    assert.ok(await verifyTwoStepCodes(store, env, owner, token, { emailCode: f.emailCode(), phoneCode: '654321' }, T0 + 61 * 60000, f.deps));
    close();
  });

  test(`${name}: codes can be sent at most 3 times in 15 minutes`, async () => {
    const { store, close } = await open(); const f = fakes(); const token = jwt('sess-a');
    for (let i = 0; i < 3; i++) await sendTwoStepCodes(store, env, owner, token, T0 + i * 1000, f.deps);
    await assert.rejects(sendTwoStepCodes(store, env, owner, token, T0 + 5000, f.deps), e => e.status === 429);
    assert.equal(f.sent.texts, 3);
    await sendTwoStepCodes(store, env, owner, token, T0 + 16 * 60000, f.deps);
    assert.equal(f.sent.texts, 4);
    close();
  });

  test(`${name}: with a setting missing, the dashboard stays locked instead of falling back to password only`, async () => {
    const { store, close } = await open(); const f = fakes();
    const partial = { ...env, TWILIO_AUTH_TOKEN: '' };
    await assert.rejects(sendTwoStepCodes(store, partial, owner, jwt('s'), T0, f.deps), e => e.status === 503);
    assert.deepEqual((await twoStepStatus(store, partial, owner, T0)).missing, ['TWILIO_AUTH_TOKEN']);
    assert.equal(f.sent.emails.length + f.sent.texts, 0);
    close();
  });
}

test('two-step settings, sign-in ids and where it applies', () => {
  assert.deepEqual(missingTwoStepSettings(env), []);
  assert.deepEqual(missingTwoStepSettings({ ...env, OWNER_PHONE: '703-966-1422', OWNER_SESSION_SECRET: 'short' }), ['OWNER_PHONE', 'OWNER_SESSION_SECRET']);
  assert.equal(missingTwoStepSettings({}).length, 7);
  assert.equal(sessionIdOf(jwt('abc')), 'abc'); assert.equal(sessionIdOf('nonsense'), '');
  assert.equal(twoStepRequired({}), true); assert.equal(twoStepRequired({ DB: { prepare() {} } }), false);
  assert.match(passCookie('v'), /HttpOnly; Secure; SameSite=Strict/); assert.match(passCookie(''), /Max-Age=0/);
});
