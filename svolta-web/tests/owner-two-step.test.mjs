import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync, readdirSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { orderStore, postgresStore } from '../src/server/store.mjs';
import { requireOwner } from '../src/server/auth.mjs';
import { sendTwoStepCode, verifyTwoStepCode, twoStepStatus, passValid, passCookie, missingTwoStepSettings, twoStepRequired, sessionIdOf } from '../src/server/owner-two-step.mjs';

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

const env = { MAILGUN_API_KEY: 'mailgun-test-key', SUPABASE_SECRET_KEY: 'sb_secret_'.padEnd(48, 'x') };
const site = JSON.parse(readFileSync(new URL('../src/data/checkout.json', import.meta.url)));
const settings = { ...site, ownerCodeEmail: '' }; // codes go to the owner account's email
const owner = { id: 'owner-1', email: 'max@example.com', app_metadata: { svolta_role: 'owner' }, user_metadata: {} };
const jwt = sid => `h.${Buffer.from(JSON.stringify({ session_id: sid })).toString('base64url')}.s`;
const T0 = Date.parse('2026-12-19T18:00:00Z');
// Stand-in for Brevo: captures the emailed code.
function fakes() {
  const emails = [];
  return { emails, code: () => emails.at(-1)?.subject.match(/\d{6}/)?.[0], deps: { sendEmail: async (_env, _settings, email) => { emails.push(email); } } };
}

for (const [name, open] of Object.entries(engines)) {
  test(`${name}: the emailed code opens the dashboard, and the pass is tied to that sign-in`, async () => {
    const { store, close } = await open(); const f = fakes(); const token = jwt('sess-a');
    const sent = await sendTwoStepCode(store, env, settings, owner, token, T0, f.deps);
    assert.equal(sent.email, 'ma•@example.com'); assert.equal(f.emails[0].to, 'max@example.com');
    await assert.rejects(verifyTwoStepCode(store, env, settings, owner, token, '000000', T0, f.deps), /code is wrong\. 4 tries/);
    const pass = await verifyTwoStepCode(store, env, settings, owner, token, f.code(), T0, f.deps);
    const withPass = t => new Request('https://svolta.example/api/manage/orders', { headers: { Authorization: `Bearer ${t}`, Cookie: `other=1; ${passCookie(pass).split(';')[0]}` } });
    assert.equal(passValid(withPass(token), env, owner, token, T0 + 1000), true);
    assert.equal(passValid(withPass(token), env, owner, token, T0 + 13 * 3600000), false, 'expires after 12 hours');
    assert.equal(passValid(withPass(jwt('sess-b')), env, owner, jwt('sess-b'), T0), false, 'another sign-in needs its own code');
    assert.equal(passValid(withPass(token), env, { ...owner, id: 'someone-else' }, token, T0), false);
    assert.equal(passValid(withPass(token), { ...env, OWNER_SESSION_SECRET: 'y'.repeat(40) }, owner, token, T0), false, 'changing the secret signs everyone out');
    const forged = new Request('https://svolta.example/', { headers: { Cookie: `svolta_owner_pass=${pass.split('.')[0]}.forged` } });
    assert.equal(passValid(forged, env, owner, token, T0), false);
    await assert.rejects(verifyTwoStepCode(store, env, settings, owner, token, f.code(), T0, f.deps), /expired/, 'a used code cannot be replayed');
    assert.equal((await requireOwner(withPass(token), env, { getUser: async () => owner }, { now: T0 + 1000 })).method, 'account');
    const g = fakes(); await sendTwoStepCode(store, env, { ...site, ownerCodeEmail: 'codes@example.org' }, owner, jwt('sess-z'), T0, g.deps);
    assert.equal(g.emails[0].to, 'codes@example.org', 'checkout.json ownerCodeEmail overrides the destination');
    close();
  });

  test(`${name}: a code from one sign-in does not work in another, and codes expire`, async () => {
    const { store, close } = await open(); const f = fakes();
    await sendTwoStepCode(store, env, settings, owner, jwt('sess-a'), T0, f.deps);
    await assert.rejects(verifyTwoStepCode(store, env, settings, owner, jwt('sess-b'), f.code(), T0, f.deps), /code is wrong/);
    await sendTwoStepCode(store, env, settings, owner, jwt('sess-a'), T0, f.deps);
    await assert.rejects(verifyTwoStepCode(store, env, settings, owner, jwt('sess-a'), f.code(), T0 + 11 * 60000, f.deps), /expired/);
    close();
  });

  test(`${name}: five wrong tries lock owner sign-in for an hour and email the owner`, async () => {
    const { store, close } = await open(); const f = fakes(); const token = jwt('sess-a');
    await sendTwoStepCode(store, env, settings, owner, token, T0, f.deps);
    for (let i = 1; i <= 4; i++) await assert.rejects(verifyTwoStepCode(store, env, settings, owner, token, '111111', T0, f.deps), new RegExp(`${5 - i} tr`));
    await assert.rejects(verifyTwoStepCode(store, env, settings, owner, token, '111111', T0, f.deps), e => e.status === 423);
    assert.match(f.emails.at(-1).subject, /locked/);
    assert.equal((await twoStepStatus(store, env, settings, owner, T0 + 1000)).locked, true);
    await assert.rejects(sendTwoStepCode(store, env, settings, owner, token, T0 + 30 * 60000, f.deps), e => e.status === 423 && /30 minutes/.test(e.message));
    await sendTwoStepCode(store, env, settings, owner, token, T0 + 61 * 60000, f.deps);
    assert.ok(await verifyTwoStepCode(store, env, settings, owner, token, f.code(), T0 + 61 * 60000, f.deps));
    close();
  });

  test(`${name}: a code can be sent at most 3 times in 15 minutes`, async () => {
    const { store, close } = await open(); const f = fakes(); const token = jwt('sess-a');
    for (let i = 0; i < 3; i++) await sendTwoStepCode(store, env, settings, owner, token, T0 + i * 1000, f.deps);
    await assert.rejects(sendTwoStepCode(store, env, settings, owner, token, T0 + 5000, f.deps), e => e.status === 429);
    await sendTwoStepCode(store, env, settings, owner, token, T0 + 16 * 60000, f.deps);
    assert.equal(f.emails.length, 4);
    close();
  });

  test(`${name}: without Brevo the dashboard stays locked instead of falling back to password only`, async () => {
    const { store, close } = await open(); const f = fakes();
    await assert.rejects(sendTwoStepCode(store, { SUPABASE_SECRET_KEY: env.SUPABASE_SECRET_KEY }, settings, owner, jwt('s'), T0, f.deps), e => e.status === 503);
    assert.deepEqual((await twoStepStatus(store, { SUPABASE_SECRET_KEY: env.SUPABASE_SECRET_KEY }, settings, owner, T0)).missing, ['MAILGUN_API_KEY']);
    assert.equal(f.emails.length, 0);
    close();
  });
}

test('two-step settings, sign-in ids and where it applies', () => {
  assert.deepEqual(missingTwoStepSettings(env, settings), []);
  assert.deepEqual(missingTwoStepSettings({}, settings), ['MAILGUN_API_KEY', 'SUPABASE_SECRET_KEY']);
  assert.deepEqual(missingTwoStepSettings(env, { ...settings, mailgun: {} }), ['checkout.json mailgun.domain']);
  assert.equal(sessionIdOf(jwt('abc')), 'abc'); assert.equal(sessionIdOf('nonsense'), '');
  assert.equal(twoStepRequired({}), true); assert.equal(twoStepRequired({ DB: { prepare() {} } }), false);
  assert.match(passCookie('v'), /HttpOnly; Secure; SameSite=Strict/); assert.match(passCookie(''), /Max-Age=0/);
});
