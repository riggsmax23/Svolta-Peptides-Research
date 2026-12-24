import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync, readdirSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { PGlite } from '@electric-sql/pglite';
import { saveRequest, getOwnedOrder, hash } from '../src/server/checkout.mjs';
import { prepareInvoice, markManuallySent } from '../src/server/invoice.mjs';
import { orderStore, postgresStore, postgresOptions, toPostgres, recordAnalytics } from '../src/server/store.mjs';
import { requireOwner, requireCustomer, isOwnerUser, signedInUser } from '../src/server/auth.mjs';
import { signupSchema, saveAccountCustomer, customerForUser, updateCustomerFromOrder, updateProfile, listCustomers, customerWithOrders, saveNotes, customersCsv, ordersCsv, toCsv } from '../src/server/customers.mjs';
import { shippingEstimate } from '../src/lib/shipping.mjs';
import { formatPhone, formatPhoneWhileTyping } from '../src/lib/phone.mjs';
import { productSchema, shopVariants } from '../src/lib/catalog.ts';

const products = JSON.parse(readFileSync(new URL('../src/data/catalog.json', import.meta.url))).products.map(p => productSchema.parse(p));
const catalog = shopVariants(products);
const settings = JSON.parse(readFileSync(new URL('../src/data/checkout.json', import.meta.url)));

function sqlite() {
  const db = new DatabaseSync(':memory:');
  for (const file of readdirSync(new URL('../drizzle/', import.meta.url)).filter(f => f.endsWith('.sql')).sort()) db.exec(readFileSync(new URL(`../drizzle/${file}`, import.meta.url), 'utf8'));
  const binding = { prepare: sql => ({ bind: (...args) => ({ all: async () => ({ success: true, results: db.prepare(sql).all(...args) }) }) }) };
  return { store: orderStore({ DB: binding }), close: () => db.close() };
}
async function postgres() {
  const db = new PGlite();
  // Supabase has these roles; the setup file revokes their access.
  await db.exec('CREATE ROLE anon; CREATE ROLE authenticated;');
  const setup = readFileSync(new URL('../supabase/setup.sql', import.meta.url), 'utf8');
  await db.exec(setup); await db.exec(setup); // safe to run twice
  return { db, store: postgresStore(async (sql, args) => (await db.query(sql, args)).rows), close: () => db.close() };
}
const engines = { sqlite: async () => sqlite(), postgres };

const user = (id, email, extra = {}) => ({ id, email, user_metadata: {}, app_metadata: {}, ...extra });
const order = (overrides = {}) => ({ idempotencyKey: randomUUID(), customer: { fullName: 'Ada Lab', email: 'ignored@example.invalid', phone: '801-555-0100', address1: '1 First St', address2: '', city: 'Provo', region: 'UT', postalCode: '84601', country: 'United States' }, items: [{ productId: 'bpc-157', quantity: 1 }], ageConfirmed: true, researchConfirmed: true, invoiceConfirmed: true, termsConfirmed: true, website: '', ...overrides });
async function place(store, account, input = order(), extra = {}) {
  const customer = await customerForUser(store, account);
  return saveRequest(store, input, catalog, hash(`account:${account.id}`), hash('ip'), Date.now(), {
    account: { userId: account.id, email: account.email, customerId: customer.id }, termsVersion: 'v1', ...extra,
    onSaved: data => updateCustomerFromOrder(store, customer.id, data.customer),
  });
}

for (const [name, open] of Object.entries(engines)) {
  test(`${name}: signup creates one customer per email with terms and marketing timestamps`, async () => {
    const { store, close } = await open();
    const ada = user('u-ada', 'Ada@Example.com');
    const row = await saveAccountCustomer(store, ada, { fullName: 'Ada Lab', phone: '801-555-0100', marketingOptIn: true }, 'v1', new Date('2026-12-19T10:00:00Z'));
    assert.equal(row.email, 'ada@example.com'); assert.equal(Number(row.marketing_opt_in), 1);
    assert.equal(row.terms_accepted_at, '2026-12-19T10:00:00.000Z'); assert.equal(row.terms_version, 'v1');
    assert.equal(row.marketing_updated_at, '2026-12-19T10:00:00.000Z');
    assert.equal((await listCustomers(store)).length, 1);
    close();
  });

  test(`${name}: every order updates the customer, keeps its own address, and links to the customer`, async () => {
    const { store, close } = await open();
    const ada = user('u-ada', 'ada@example.com');
    await saveAccountCustomer(store, ada, { fullName: 'Ada Lab', phone: '801-555-0100', marketingOptIn: true }, 'v1');
    const first = await place(store, ada);
    // The account email always wins over whatever the form sent.
    assert.equal(first.customer.email, 'ada@example.com');
    const second = await place(store, ada, order({ customer: { ...order().customer, phone: '+1 385 555 0199', address1: '2 Second Ave', city: 'Orem' }, items: [{ productId: 'bpc-157', quantity: 2 }] }));
    const [summary] = await listCustomers(store);
    assert.equal(summary.orderCount, 2); assert.equal(summary.totalRequestedCents, 4999 * 3);
    assert.equal(summary.phone, '(385)-555-0199'); assert.equal(summary.address.address1, '2 Second Ave'); assert.equal(summary.address.city, 'Orem');
    const detail = await customerWithOrders(store, summary.id);
    assert.deepEqual(detail.orders.map(o => o.id).sort(), [first.id, second.id].sort());
    assert.equal(detail.orders.find(o => o.id === first.id).customer.address1, '1 First St');
    assert.equal(detail.orders.every(o => o.customerId === summary.id), true);
    // Order history belongs to the account: another account cannot read it.
    assert.equal((await getOwnedOrder(store, first.id, hash('account:u-ada'))).id, first.id);
    await assert.rejects(getOwnedOrder(store, first.id, hash('account:u-other')), e => e.status === 404);
    close();
  });

  test(`${name}: a retried submit does not create a second order or count twice`, async () => {
    const { store, close } = await open();
    const ada = user('u-ada', 'ada@example.com');
    const input = order();
    const [a, b] = [await place(store, ada, input), await place(store, ada, input)];
    assert.equal(a.id, b.id); assert.equal((await listCustomers(store))[0].orderCount, 1);
    close();
  });

  test(`${name}: marketing opt-out is recorded with a new timestamp only when it changes`, async () => {
    const { store, close } = await open();
    const ada = user('u-ada', 'ada@example.com');
    const row = await saveAccountCustomer(store, ada, { fullName: 'Ada Lab', phone: '801-555-0100', marketingOptIn: true }, 'v1', new Date('2026-12-19T10:00:00Z'));
    const same = await updateProfile(store, row.id, { marketingOptIn: true }, new Date('2026-12-20T10:00:00Z'));
    assert.equal(same.marketing_updated_at, '2026-12-19T10:00:00.000Z');
    const out = await updateProfile(store, row.id, { marketingOptIn: false }, new Date('2026-12-21T10:00:00Z'));
    assert.equal(Number(out.marketing_opt_in), 0); assert.equal(out.marketing_updated_at, '2026-12-21T10:00:00.000Z');
    await assert.rejects(updateProfile(store, row.id, { phone: 'call me' }), e => e.status === 400);
    close();
  });

  test(`${name}: a user created by hand in Supabase gets a customer row on first use`, async () => {
    const { store, close } = await open();
    const row = await customerForUser(store, user('u-hand', 'Hand@Example.com', { user_metadata: { full_name: 'Hand Made', phone: '8015550111' } }));
    assert.equal(row.email, 'hand@example.com'); assert.equal(row.full_name, 'Hand Made');
    assert.equal((await customerForUser(store, user('u-hand', 'hand@example.com'))).id, row.id);
    const late = await customerForUser(store, user('u-late', 'late@example.com', { created_at: '2026-12-19T09:00:00.000Z', user_metadata: { full_name: 'Late Row', phone: '8015550112', marketing_opt_in: true, terms_version: 'v1' } }));
    assert.equal(Number(late.marketing_opt_in), 1); assert.equal(late.terms_version, 'v1'); assert.equal(late.terms_accepted_at, '2026-12-19T09:00:00.000Z');
    close();
  });

  test(`${name}: invoices, rate limits, notes, analytics and exports work on this database`, async () => {
    const { store, close } = await open();
    const ada = user('u-ada', 'ada@example.com');
    await saveAccountCustomer(store, ada, { fullName: 'Ada Lab', phone: '801-555-0100', marketingOptIn: false }, 'v1');
    const saved = await place(store, ada, order(), { shipping: { flatRateCents: 1200, freeOverCents: null } });
    assert.equal(saved.estimatedShippingCents, 1200);
    const prepared = await prepareInvoice(store, saved.id, { shippingCents: 1200, taxCents: 0, availabilityConfirmed: true, chargesConfirmed: true }, settings);
    assert.equal(prepared.invoice.totalCents, 4999 + 1200);
    const again = await prepareInvoice(store, saved.id, { shippingCents: 1000, taxCents: 0, availabilityConfirmed: true, chargesConfirmed: true }, settings);
    assert.equal(again.invoice.totalCents, 4999 + 1000);
    assert.equal((await markManuallySent(store, saved.id)).status, 'awaiting_payment');
    const [customer] = await listCustomers(store);
    await saveNotes(store, customer.id, '=HYPERLINK("x") prefers mornings');
    assert.equal((await customerWithOrders(store, customer.id)).customer.notes, '=HYPERLINK("x") prefers mornings');
    await assert.rejects(saveNotes(store, 'CU-NOPE', 'x'), e => e.status === 404);
    await recordAnalytics(store, { consent: true, path: '/', event: 'page_view' }, ['/']);
    await recordAnalytics(store, { consent: true, path: '/', event: 'page_view' }, ['/']);
    assert.equal(Number((await store.query('SELECT count FROM analytics_daily'))[0].count), 2);
    for (let i = 0; i < 14; i++) await place(store, ada);
    await assert.rejects(place(store, ada), e => e.status === 429);
    const customersFile = await customersCsv(store);
    assert.match(customersFile, /^Customer ID,Name,Email,Phone/);
    assert.match(customersFile, /"'=HYPERLINK\(""x""\) prefers mornings"/); // formula neutralised
    const ordersFile = await ordersCsv(store);
    assert.equal(ordersFile.trim().split('\r\n').length, 16);
    assert.match(ordersFile, new RegExp(saved.id));
    close();
  });
}

test('postgres setup locks every table against the public Supabase roles', async () => {
  const { db, close } = await postgres();
  const { rows } = await db.query("SELECT relname, relrowsecurity FROM pg_class WHERE relname IN ('customers','order_requests','checkout_limits','analytics_daily','owner_two_step') ORDER BY relname");
  assert.deepEqual(rows.map(r => [r.relname, r.relrowsecurity]), [['analytics_daily', true], ['checkout_limits', true], ['customers', true], ['order_requests', true], ['owner_two_step', true]]);
  const grants = await db.query("SELECT count(*)::int AS n FROM information_schema.role_table_grants WHERE grantee IN ('anon','authenticated') AND table_name IN ('customers','order_requests','checkout_limits','analytics_daily','owner_two_step')");
  assert.equal(grants.rows[0].n, 0);
  close();
});

test('postgres placeholders and Supabase pooled URL options', () => {
  assert.equal(toPostgres('SELECT ? , ?'), 'SELECT $1 , $2');
  const options = postgresOptions('postgres://postgres.ref:p%40ss@aws-0-us-east-1.pooler.supabase.com:6543/postgres?sslmode=require&supa=base-pooler.x');
  assert.deepEqual([options.host, options.port, options.username, options.password, options.database, options.ssl, options.prepare], ['aws-0-us-east-1.pooler.supabase.com', 6543, 'postgres.ref', 'p@ss', 'postgres', 'require', false]);
  assert.throws(() => postgresOptions('https://example.com'), /Invalid/);
});

test('signup requires a phone, terms, an 8+ character password and lowercases email', () => {
  const valid = { email: 'Ada@Example.com', password: 'longenough', fullName: 'Ada', phone: '(801) 555-0100', termsAccepted: true, marketingOptIn: true };
  assert.equal(signupSchema.parse(valid).email, 'ada@example.com');
  for (const bad of [{ phone: '' }, { phone: '555-0100' }, { termsAccepted: false }, { password: 'short' }, { email: 'nope' }, { extra: 1 }]) assert.equal(signupSchema.safeParse({ ...valid, ...bad }).success, false);
});

test('owner access needs the owner role from Supabase; customers and forged tokens are refused', async () => {
  const jwt = 'aaa.bbb.ccc';
  const request = token => new Request('https://svolta.example/api/manage/orders', { headers: token ? { Authorization: `Bearer ${token}` } : {} });
  const deps = (role, email = 'maxwell@svoltapeptideresearch.com') => ({ getUser: async (_env, token) => token === jwt ? user('u1', email, { app_metadata: role ? { svolta_role: role } : {} }) : null });
  // Before the two-step codes, a correct owner password only reaches the code step.
  await assert.rejects(requireOwner(request(jwt), {}, deps('owner')), e => e.status === 403 && e.code === 'two_step_required');
  assert.equal((await requireOwner(request(jwt), {}, deps('owner'), { beforeTwoStep: true })).method, 'account');
  await assert.rejects(requireOwner(request(jwt), {}, deps(null)), e => e.status === 403 && !e.code);
  await assert.rejects(requireOwner(request(jwt), {}, deps('customer')), e => e.status === 403);
  await assert.rejects(requireOwner(request('xxx.yyy.zzz'), {}, deps('owner')), e => e.status === 403);
  await assert.rejects(requireOwner(request(''), {}, deps('owner')), e => e.status === 403);
  // Only the three listed owner emails can open the dashboard, whatever the role says.
  for (const email of ['maxwell@svoltapeptideresearch.com', 'RiggsMax23@gmail.com', 'herbert@svoltapeptideresearch.com']) assert.equal((await requireOwner(request(jwt), {}, deps('owner', email), { beforeTwoStep: true })).method, 'account');
  await assert.rejects(requireOwner(request(jwt), {}, deps('owner', 'someone@example.com'), { beforeTwoStep: true }), e => e.status === 403 && !e.code);
  // user_metadata is editable by the user, so it must never grant owner access.
  assert.equal(isOwnerUser(user('u', 'e@x.com', { user_metadata: { svolta_role: 'owner' } })), false);
  const key = 'a-secure-management-key-with-32-plus-characters';
  // The management key is refused on Vercel, where two-step sign-in is required.
  await assert.rejects(requireOwner(request(key), { ORDER_ADMIN_KEY: key }, deps(null)), e => e.status === 403);
  await assert.rejects(requireCustomer(request(''), {}, deps(null)), e => e.status === 401);
  assert.equal((await signedInUser(request(jwt), {}, deps(null))).id, 'u1');
});

test('shipping estimate uses the flat rate, a free-shipping threshold, or the invoice', () => {
  assert.equal(shippingEstimate(5000, { flatRateCents: null, freeOverCents: null }), null);
  assert.equal(shippingEstimate(5000, { flatRateCents: 1000, freeOverCents: null }), 1000);
  assert.equal(shippingEstimate(15000, { flatRateCents: 1000, freeOverCents: 15000 }), 1000);
  assert.equal(shippingEstimate(15001, { flatRateCents: 1000, freeOverCents: 15000 }), 0);
  assert.equal(shippingEstimate(14999, { flatRateCents: 1000, freeOverCents: 15000 }), 1000);
});

test('csv escapes quotes, commas and line breaks', () => {
  assert.equal(toCsv(['a', 'b'], [['x,y', 'say "hi"\nnow']]), 'a,b\r\n"x,y","say ""hi""\nnow"\r\n');
});

test('US phone numbers are formatted as (703)-966-1422; others are kept as typed', () => {
  for (const input of ['7039661422', '703-966-1422', '(703) 966-1422', '703.966.1422', '+1 703 966 1422', '17039661422', ' (703)-966-1422 ']) assert.equal(formatPhone(input), '(703)-966-1422');
  assert.equal(formatPhone('+44 20 7946 0958'), '+44 20 7946 0958');
  assert.equal(formatPhone('27039661422'), '27039661422');
  assert.equal(formatPhoneWhileTyping('703966'), '703966');
  assert.equal(formatPhoneWhileTyping('7039661422'), '(703)-966-1422');
  assert.equal(signupSchema.parse({ email: 'a@b.co', password: 'longenough', fullName: 'A', phone: '7039661422', termsAccepted: true, marketingOptIn: false }).phone, '(703)-966-1422');
});

test('phone numbers are formatted when saved and when shown, including older rows', async () => {
  const { store, close } = sqlite();
  const ada = user('u-ada', 'ada@example.com');
  const row = await saveAccountCustomer(store, ada, { fullName: 'Ada', phone: '6664206969', marketingOptIn: false }, 'v1');
  // Older rows saved before formatting still show and export formatted.
  assert.equal((await listCustomers(store))[0].phone, '(666)-420-6969');
  const saved = await place(store, ada, order({ customer: { ...order().customer, phone: '+1 703 966 1422' } }));
  assert.equal(saved.customer.phone, '(703)-966-1422');
  const stored = await store.query('SELECT phone FROM customers WHERE id = ?', [row.id]);
  assert.equal(stored[0].phone, '(703)-966-1422');
  assert.match(await customersCsv(store), /\(703\)-966-1422/);
  assert.match(await ordersCsv(store), /\(703\)-966-1422/);
  assert.equal((await updateProfile(store, row.id, { phone: '801 555 0100' })).phone, '(801)-555-0100');
  close();
});
