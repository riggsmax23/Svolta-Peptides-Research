import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync, readdirSync } from 'node:fs';
import { orderStore } from '../src/server/store.mjs';
import { brevoDeps, brevoSettings, explainBrevoError, textToHtml, orderConfirmationEmail, passwordResetEmail, siteSecret } from '../src/server/brevo.mjs';
import { requireBrevoWebhook, handleBrevoEvents, webhookUrl } from '../src/server/brevo-webhook.mjs';
import { saveRequest, hash } from '../src/server/checkout.mjs';
import { saveAccountCustomer } from '../src/server/customers.mjs';
import { productSchema, shopVariants } from '../src/lib/catalog.ts';

const site = JSON.parse(readFileSync(new URL('../src/data/checkout.json', import.meta.url)));
// Brevo syncing is off on the live site; these tests turn it on.
const settings = { ...site, brevo: { ...site.brevo, syncContacts: true, syncOrders: true } };
const withList = { ...settings, brevo: { ...settings.brevo, marketingListId: 7 } };
const catalog = shopVariants(JSON.parse(readFileSync(new URL('../src/data/catalog.json', import.meta.url))).products.map(p => productSchema.parse(p)));
const env = { BREVO_API_KEY: 'xkeysib-test', SUPABASE_SECRET_KEY: 'sb_secret_'.padEnd(48, 'x') };
function sqlite() {
  const db = new DatabaseSync(':memory:');
  for (const file of readdirSync(new URL('../drizzle/', import.meta.url)).filter(f => f.endsWith('.sql')).sort()) db.exec(readFileSync(new URL(`../drizzle/${file}`, import.meta.url), 'utf8'));
  return { db, store: orderStore({ DB: { prepare: sql => ({ bind: (...args) => ({ all: async () => ({ success: true, results: db.prepare(sql).all(...args) }) }) }) } }) };
}
// Records Brevo API calls and answers like Brevo.
function fakeBrevo(answer = () => ({ status: 201, body: { messageId: '<m1@brevo>' } })) {
  const calls = [];
  const fetcher = async (url, init) => { calls.push({ url, method: init.method, key: init.headers['api-key'], body: init.body && JSON.parse(init.body) }); const a = answer(url); return new Response(a.body ? JSON.stringify(a.body) : null, { status: a.status }); };
  return { calls, fetcher };
}
const input = () => ({ idempotencyKey: crypto.randomUUID(), customer: { fullName: 'Ada Lab', email: 'ada@example.com', phone: '7039661422', address1: '1 First St', address2: '', city: 'Provo', region: 'UT', postalCode: '84601', country: 'United States' }, items: [{ productId: 'bpc-157', quantity: 2 }], ageConfirmed: true, researchConfirmed: true, invoiceConfirmed: true, termsConfirmed: true, website: '' });

test('emails go to Brevo with the sender, reply-to and both text and HTML', async () => {
  const b = fakeBrevo();
  assert.equal(await brevoDeps.sendEmail(env, settings, { to: 'ada@example.com', name: 'Ada', subject: 'Hi', text: 'Line <1>\n\nPara & 2', tags: ['t'] }, b.fetcher), '<m1@brevo>');
  const [call] = b.calls;
  assert.equal(call.url, 'https://api.brevo.com/v3/smtp/email'); assert.equal(call.key, 'xkeysib-test');
  assert.deepEqual(call.body.sender, { name: settings.senderName, email: settings.senderEmail });
  assert.deepEqual(call.body.replyTo, { email: settings.supportEmail }); assert.deepEqual(call.body.to, [{ email: 'ada@example.com', name: 'Ada' }]);
  assert.match(call.body.htmlContent, /Line &lt;1&gt;/); assert.match(call.body.htmlContent, /Para &amp; 2/);
  await assert.rejects(brevoDeps.sendEmail({}, settings, { to: 'a@b.co', subject: 's', text: 't' }, b.fetcher), e => e.status === 503);
  const refused = fakeBrevo(() => ({ status: 401, body: { code: 'unauthorized' } }));
  await assert.rejects(brevoDeps.sendEmail(env, settings, { to: 'a@b.co', subject: 's', text: 't' }, refused.fetcher), /refused the API key/);
});

test('contacts: opted-in customers join the marketing list, opted-out ones leave it', async () => {
  const b = fakeBrevo(() => ({ status: 204 }));
  await brevoDeps.syncContact(env, withList, { email: 'ada@example.com', fullName: 'Ada Lovelace Lab', marketingOptIn: true }, b.fetcher);
  assert.deepEqual(b.calls[0].body, { email: 'ada@example.com', updateEnabled: true, attributes: { FIRSTNAME: 'Ada', LASTNAME: 'Lovelace Lab' }, listIds: [7] });
  await brevoDeps.syncContact(env, withList, { email: 'ada@example.com', fullName: 'Ada', marketingOptIn: false }, b.fetcher);
  assert.equal(b.calls[1].body.listIds, undefined);
  assert.equal(b.calls[2].url, 'https://api.brevo.com/v3/contacts/lists/7/contacts/remove'); assert.deepEqual(b.calls[2].body, { emails: ['ada@example.com'] });
  // Not on the list yet: Brevo answers 400, which is fine.
  const notOnList = fakeBrevo(url => url.endsWith('/remove') ? { status: 400, body: { code: 'invalid_parameter' } } : { status: 204 });
  await brevoDeps.syncContact(env, withList, { email: 'new@example.com', fullName: 'New', marketingOptIn: false }, notOnList.fetcher);
  // Without a list ID, contacts are still saved, with no list.
  const noList = fakeBrevo(() => ({ status: 204 }));
  await brevoDeps.syncContact(env, settings, { email: 'ada@example.com', fullName: 'Ada', marketingOptIn: true }, noList.fetcher);
  assert.equal(noList.calls.length, 1); assert.equal(noList.calls[0].body.listIds, undefined);
});

test('orders go to Brevo eCommerce', async () => {
  const { db, store } = sqlite(); const owner = hash('o');
  const order = await saveRequest(store, input(), catalog, owner, hash('ip'));
  const b = fakeBrevo();
  await brevoDeps.syncOrder(env, settings, order, b.fetcher);
  const body = b.calls[0].body;
  assert.equal(b.calls[0].url, 'https://api.brevo.com/v3/orders/status');
  assert.equal(body.id, order.id); assert.deepEqual(body.identifiers, { email_id: 'ada@example.com' });
  assert.equal(body.status, 'awaiting_invoice'); assert.equal(body.amount, order.estimatedSubtotalCents / 100);
  assert.deepEqual(body.products, order.items.map(i => ({ productId: i.productId, quantity: i.quantity, price: i.unitPriceCents / 100 })));
  const confirmation = orderConfirmationEmail(order, settings);
  assert.match(confirmation.subject, new RegExp(order.id)); assert.match(confirmation.text, /No payment has been collected/); assert.match(confirmation.text, /Shipping: on your invoice/);

  db.close();
});

test('Brevo opt-outs flow back only with the right webhook password', async () => {
  const { db, store } = sqlite();
  await saveAccountCustomer(store, { id: 'u1', email: 'ada@example.com' }, { fullName: 'Ada', phone: '7039661422', marketingOptIn: true }, 'v1');
  const url = new URL(webhookUrl(env, 'https://svolta.example'));
  assert.equal(url.pathname, '/api/brevo/webhook'); assert.equal(url.username, 'brevo'); assert.ok(url.password.length >= 32);
  const request = auth => new Request('https://svolta.example/api/brevo/webhook', { method: 'POST', headers: auth ? { Authorization: `Basic ${Buffer.from(auth).toString('base64')}` } : {} });
  assert.throws(() => requireBrevoWebhook(request(''), env), e => e.status === 401);
  assert.throws(() => requireBrevoWebhook(request('brevo:wrong'), env), e => e.status === 401);
  assert.doesNotThrow(() => requireBrevoWebhook(request(`brevo:${decodeURIComponent(url.password)}`), env));
  assert.throws(() => requireBrevoWebhook(request('brevo:'), {}), e => e.status === 401, 'no secret, no access');
  // An unsubscribe from another list, or a list addition, changes nothing.
  assert.equal(await handleBrevoEvents(store, withList, { event: 'unsubscribe', email: 'ada@example.com', list_id: [3] }), 0);
  assert.equal(await handleBrevoEvents(store, withList, [{ event: 'list_addition', email: 'ada@example.com' }]), 0);
  assert.equal(await handleBrevoEvents(store, withList, [{ event: 'unsubscribe', email: 'ADA@example.com', list_id: [7, 3] }]), 1);
  assert.equal(db.prepare('SELECT marketing_opt_in FROM customers').get().marketing_opt_in, 0);
  db.close();
});

test('Brevo errors are explained so the owner can act', () => {
  assert.match(explainBrevoError(400, 'invalid_parameter', 'sender is invalid / inactive', 'max@example.com'), /refused the sender address \(max@example\.com\)/);
  assert.match(explainBrevoError(401, 'unauthorized', 'We have detected you are using an unrecognised IP address [ip]. If you performed this action make sure to add the new IP address', null), /unrecognised IP/);
  assert.match(explainBrevoError(401, 'unauthorized', 'Key not found', null), /refused the API key/);
  assert.match(explainBrevoError(403, 'permission_denied', 'Unable to send email. Your SMTP account is not yet activated', null), /won’t send from this account yet/);
  assert.match(explainBrevoError(403, 'permission_denied', 'Contact Brevo', null), /isn’t allowed/);
  assert.match(explainBrevoError(400, 'invalid_parameter', 'something odd', null), /did not accept the request: something odd/);
});

test('settings, secrets and email text', () => {
  assert.equal(brevoSettings(settings).listId, null); assert.equal(brevoSettings(withList).listId, 7);
  assert.equal(siteSecret({}, 'x'), ''); assert.notEqual(siteSecret(env, 'a'), siteSecret(env, 'b'));
  assert.equal(siteSecret({ ...env, OWNER_SESSION_SECRET: 'z'.repeat(40) }, 'a') === siteSecret(env, 'a'), false);
  assert.match(passwordResetEmail('https://x.supabase.co/auth/v1/verify?token=t', settings).text, /verify\?token=t/);
  assert.match(textToHtml('a\nb'), /a<br>b/);
});
