import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync, readdirSync } from 'node:fs';
import { orderStore } from '../src/server/store.mjs';
import { sendMailgun, mailgunSettings, mailgunConfigured, explainMailgunError, mailgunEvents } from '../src/server/mailgun.mjs';
import { emailDeps, emailConfigured, missingEmailSettings } from '../src/server/email.mjs';
import { saveRequest, hash, getOwnedOrder } from '../src/server/checkout.mjs';
import { prepareInvoice, sendInvoice } from '../src/server/invoice.mjs';
import { productSchema, shopVariants } from '../src/lib/catalog.ts';

const settings = JSON.parse(readFileSync(new URL('../src/data/checkout.json', import.meta.url)));
const catalog = shopVariants(JSON.parse(readFileSync(new URL('../src/data/catalog.json', import.meta.url))).products.map(p => productSchema.parse(p)));
const env = { MAILGUN_API_KEY: 'key-test' };

function sqlite() {
  const db = new DatabaseSync(':memory:');
  for (const file of readdirSync(new URL('../drizzle/', import.meta.url)).filter(f => f.endsWith('.sql')).sort()) db.exec(readFileSync(new URL(`../drizzle/${file}`, import.meta.url), 'utf8'));
  return { db, store: orderStore({ DB: { prepare: sql => ({ bind: (...args) => ({ all: async () => ({ success: true, results: db.prepare(sql).all(...args) }) }) }) } }) };
}
// Records Mailgun API calls and answers like Mailgun (JSON, or plain text for 401).
function fakeMailgun(answer = () => ({ status: 200, body: { id: '<m1@mg.example>', message: 'Queued. Thank you.' } })) {
  const calls = [];
  const fetcher = async (url, init) => {
    calls.push({ url, method: init.method, auth: init.headers.Authorization, form: init.body });
    const a = answer(url);
    return new Response(typeof a.body === 'string' ? a.body : a.body ? JSON.stringify(a.body) : null, { status: a.status });
  };
  return { calls, fetcher };
}
const input = () => ({ idempotencyKey: crypto.randomUUID(), customer: { fullName: 'Ada Lab', email: 'ada@example.com', phone: '7039661422', address1: '1 First St', address2: '', city: 'Provo', region: 'UT', postalCode: '84601', country: 'United States' }, items: [{ productId: 'bpc-157', quantity: 2 }], ageConfirmed: true, researchConfirmed: true, invoiceConfirmed: true, termsConfirmed: true, website: '' });

test('emails go to Mailgun from the Svolta address, with reply-to, tags, text and HTML', async () => {
  const m = fakeMailgun();
  assert.equal(await sendMailgun(env, settings, { to: 'ada@example.com', name: 'Ada "Lab"', subject: 'Hi', text: 'Line <1>\n\nPara & 2', tags: ['invoice'] }, m.fetcher), '<m1@mg.example>');
  const [call] = m.calls;
  assert.equal(call.url, 'https://api.mailgun.net/v3/mg.svoltapeptideresearch.com/messages');
  assert.equal(call.method, 'POST');
  assert.equal(call.auth, `Basic ${Buffer.from('api:key-test').toString('base64')}`);
  assert.equal(call.form.get('from'), `"${settings.senderName}" <maxwell@svoltapeptideresearch.com>`);
  assert.equal(call.form.get('to'), '"Ada Lab" <ada@example.com>', 'quotes in names are dropped');
  assert.equal(call.form.get('h:Reply-To'), settings.supportEmail);
  assert.equal(call.form.get('text'), 'Line <1>\n\nPara & 2');
  assert.match(call.form.get('html'), /<p>Line &lt;1&gt;<\/p><p>Para &amp; 2<\/p>/);
  assert.deepEqual(call.form.getAll('o:tag'), ['invoice']);
});

test('the EU region uses the EU address, and nothing sends without a key and domain', async () => {
  assert.equal(mailgunSettings({ mailgun: { domain: 'mg.x.com', region: 'eu' } }).base, 'https://api.eu.mailgun.net');
  assert.equal(mailgunConfigured(env, settings), true); assert.equal(emailConfigured({}, settings), false);
  assert.equal(mailgunConfigured(env, { ...settings, mailgun: {} }), false);
  assert.deepEqual(missingEmailSettings({}, settings), ['MAILGUN_API_KEY']);
  const m = fakeMailgun();
  await assert.rejects(sendMailgun({}, settings, { to: 'a@b.co', subject: 's', text: 't' }, m.fetcher), e => e.status === 503);
  assert.equal(m.calls.length, 0);
});

test('Mailgun errors are explained so the owner can act', async () => {
  const refused = fakeMailgun(() => ({ status: 401, body: 'Forbidden' }));
  await assert.rejects(sendMailgun(env, settings, { to: 'a@b.co', subject: 's', text: 't' }, refused.fetcher), e => /refused the API key/.test(e.message) && e.providerStatus === 401);
  assert.match(explainMailgunError(403, 'Domain mg.x.com is not allowed to send: The domain is unverified', 'mg.x.com'), /verified in Mailgun/);
  assert.match(explainMailgunError(400, 'Sandbox subdomains are for test purposes only. Please add your own domain or add the address to authorized recipients', 'x'), /sandbox/);
  assert.match(explainMailgunError(404, 'Domain not found: mg.x.com', 'mg.x.com'), /doesn’t know the sending domain/);
  assert.match(explainMailgunError(429, '', 'x'), /limit/);
  assert.match(explainMailgunError(400, "'to' parameter is not a valid address", 'x'), /did not accept the email: 'to' parameter/);
});

test('the invoice is emailed through Mailgun once, and Brevo stays quiet while syncing is off', async () => {
  const { db, store } = sqlite(); const owner = hash('o');
  const order = await saveRequest(store, input(), catalog, owner, hash('ip'));
  await prepareInvoice(store, order.id, { shippingCents: 500, taxCents: 0, availabilityConfirmed: true, chargesConfirmed: true }, settings);
  const m = fakeMailgun();
  const withBrevoKey = { ...env, BREVO_API_KEY: 'xkeysib-test' };
  const sent = await sendInvoice(store, order.id, settings, withBrevoKey, m.fetcher);
  assert.equal(sent.emailStatus, 'accepted'); assert.equal(sent.status, 'awaiting_payment');
  assert.equal(m.calls.length, 1, 'only the email: no Brevo order sync'); assert.match(m.calls[0].form.get('subject'), /invoice/i);
  await sendInvoice(store, order.id, settings, withBrevoKey, m.fetcher);
  assert.equal(m.calls.length, 1, 'never emailed twice');
  db.close();
});

test('an invoice send that may have gone through is never retried; a definite rejection can be', async () => {
  for (const [answer, state] of [[{ status: 500, body: { message: 'oops' } }, 'unknown'], [{ status: 400, body: { message: "'to' parameter is not a valid address" } }, 'failed']]) {
    const { db, store } = sqlite(); const owner = hash('o');
    const order = await saveRequest(store, input(), catalog, owner, hash('ip'));
    await prepareInvoice(store, order.id, { shippingCents: 0, taxCents: 0, availabilityConfirmed: true, chargesConfirmed: true }, settings);
    await assert.rejects(sendInvoice(store, order.id, settings, env, fakeMailgun(() => answer).fetcher), e => e.status === 502);
    assert.equal((await getOwnedOrder(store, order.id, owner)).emailStatus, state);
    db.close();
  }
});

test('Brevo syncing only runs with a Brevo key and when checkout.json turns it on', async () => {
  const calls = [];
  const fetcher = async url => { calls.push(url); return new Response(null, { status: 204 }); };
  const contact = { email: 'ada@example.com', fullName: 'Ada', marketingOptIn: true };
  await emailDeps.syncContact({ BREVO_API_KEY: 'k' }, settings, contact, fetcher);
  await emailDeps.syncContact(env, { ...settings, brevo: { ...settings.brevo, syncContacts: true } }, contact, fetcher);
  assert.equal(calls.length, 0);
  await emailDeps.syncContact({ BREVO_API_KEY: 'k' }, { ...settings, brevo: { ...settings.brevo, syncContacts: true } }, contact, fetcher);
  assert.deepEqual(calls, ['https://api.brevo.com/v3/contacts']);
});

test('the delivery log reads the latest Mailgun events and explains a key that cannot read them', async () => {
  const items = [
    { id: 'e2', event: 'failed', severity: 'permanent', timestamp: 1798050000.5, recipient: 'bad@example.com', tags: ['invoice'], message: { headers: { subject: 'Your invoice' } }, 'delivery-status': { code: 550, message: '5.1.1 mailbox does not exist' } },
    { id: 'e1', event: 'delivered', timestamp: 1798049000, recipient: 'ada@example.com', tags: ['order-confirmation'], message: { headers: { subject: 'We received your order' } }, 'delivery-status': { code: 250 } },
  ];
  const m = fakeMailgun(() => ({ status: 200, body: { items, paging: {} } }));
  const events = await mailgunEvents(env, settings, { fetcher: m.fetcher });
  assert.equal(m.calls[0].url, 'https://api.mailgun.net/v3/mg.svoltapeptideresearch.com/events?limit=100&ascending=no');
  assert.equal(m.calls[0].method, undefined, 'a GET');
  assert.deepEqual(events[0], { id: 'e2', at: new Date(1798050000500).toISOString(), event: 'failed', label: 'Failed', failed: true, recipient: 'bad@example.com', subject: 'Your invoice', tags: ['invoice'], detail: 'Gave up. 5.1.1 mailbox does not exist' });
  assert.equal(events[1].label, 'Delivered'); assert.equal(events[1].failed, false); assert.equal(events[1].detail, '');
  await assert.rejects(mailgunEvents(env, settings, { fetcher: fakeMailgun(() => ({ status: 401, body: 'Forbidden' })).fetcher }), /account API key/);
  await assert.rejects(mailgunEvents({}, settings), e => e.status === 503);
});
