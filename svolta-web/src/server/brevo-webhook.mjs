// Opt-outs from Brevo flow back to the customer list. Brevo calls
// /api/brevo/webhook with a username and password in the address; the owner
// dashboard (Customers page) shows the exact address to paste into Brevo.
import { timingSafeEqual } from 'node:crypto';
import { CheckoutError } from './checkout.mjs';
import { siteSecret, brevoSettings } from './brevo.mjs';
import { marketingOptOutByEmail } from './customers.mjs';

export const WEBHOOK_USER = 'brevo';
export const webhookPassword = env => siteSecret(env, 'brevo-webhook');
export function webhookUrl(env, origin) {
  const password = webhookPassword(env);
  if (!password) return null;
  const url = new URL('/api/brevo/webhook', origin);
  url.username = WEBHOOK_USER; url.password = password;
  return url.href;
}
export function requireBrevoWebhook(request, env) {
  const expected = webhookPassword(env);
  const header = request.headers.get('authorization') ?? '';
  const supplied = header.startsWith('Basic ') ? Buffer.from(header.slice(6), 'base64').toString('utf8') : '';
  const want = Buffer.from(`${WEBHOOK_USER}:${expected}`), got = Buffer.from(supplied);
  if (!expected || want.length !== got.length || !timingSafeEqual(want, got)) throw new CheckoutError(401, 'Not authorized.');
}
// Brevo may send one event or a batch. Only unsubscribes change anything; a
// list addition in Brevo never opts someone in, because that needs their consent.
export async function handleBrevoEvents(store, settings, body, now = new Date()) {
  const { listId } = brevoSettings(settings);
  let changed = 0;
  for (const event of Array.isArray(body) ? body : [body]) {
    if (!event || typeof event !== 'object' || !['unsubscribe', 'unsubscribed'].includes(event.event) || typeof event.email !== 'string') continue;
    const lists = Array.isArray(event.list_id) ? event.list_id.map(Number) : [];
    if (listId && lists.length && !lists.includes(listId)) continue;
    changed += await marketingOptOutByEmail(store, event.email, now);
  }
  return changed;
}
