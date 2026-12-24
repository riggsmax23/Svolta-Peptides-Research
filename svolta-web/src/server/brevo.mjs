// Brevo (free plan) sends every Svolta email and keeps the Brevo contact list
// in step with the site: order confirmations, invoices, password resets, the
// owner's sign-in code, contacts with their marketing choice, and orders.
// The only setting is BREVO_API_KEY in Vercel. Sender and list come from
// src/data/checkout.json. Nothing here logs or returns customer details.
import { orderTotalCents } from '../lib/shipping.mjs';
import { createHmac } from 'node:crypto';
import { CheckoutError } from './checkout.mjs';

const API = 'https://api.brevo.com/v3';
export const brevoConfigured = env => Boolean(env.BREVO_API_KEY);
export function brevoSettings(settings) {
  const brevo = settings.brevo ?? {};
  return {
    sender: { name: settings.senderName, email: settings.senderEmail },
    replyTo: { email: settings.supportEmail },
    listId: Number.isInteger(brevo.marketingListId) && brevo.marketingListId > 0 ? brevo.marketingListId : null,
    syncContacts: brevo.syncContacts !== false, syncOrders: brevo.syncOrders !== false,
  };
}

// One secret signs the owner pass and the Brevo webhook address. It comes
// from OWNER_SESSION_SECRET if set, otherwise from the Supabase secret key
// (so there is nothing extra to add in Vercel).
export function siteSecret(env, purpose) {
  const base = env.OWNER_SESSION_SECRET || env.SUPABASE_SECRET_KEY || env.SUPABASE_SERVICE_ROLE_KEY || '';
  return base.length >= 32 ? createHmac('sha256', base).update(`svolta:${purpose}`).digest('base64url') : '';
}

const escapeHtml = s => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export const textToHtml = text => `<div style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.6;color:#0b2540">${text.split(/\n{2,}/).map(p => `<p>${escapeHtml(p).replace(/\n/g, '<br>')}</p>`).join('')}</div>`;

const redact = text => text.replace(/[^\s@<>"']+@[^\s@<>"']+/g, '[email]').slice(0, 200);
// Turns Brevo's answer into something the owner can act on.
export function explainBrevoError(status, code, message, sender) {
  if (/\bip\b|ip address/i.test(message) && /authori[sz]|unrecogni[sz]|unknown/i.test(message)) return 'Brevo blocked the request because it came from an unrecognised IP address. In Brevo → Security → Authorised IPs, deactivate IP blocking (Vercel’s addresses change), then try again.';
  if (status === 401) return 'Brevo refused the API key. Check BREVO_API_KEY in Vercel.';
  if (/sender/i.test(message) || /sender/i.test(code)) return `Brevo refused the sender address${sender ? ` (${sender})` : ''}. Verify it in Brevo → Senders, Domains & Dedicated IPs, then try again.`;
  if (/activat|suspend|block|not allowed|restricted/i.test(message)) return `Brevo won’t send from this account yet: ${message || code}. Check your Brevo notifications or contact Brevo support.`;
  if (status === 403 || code === 'permission_denied') return `The Brevo API key isn’t allowed to do this${message ? ` (${message})` : ''}. Check the key’s permissions in Brevo.`;
  if (status === 429) return 'Brevo’s sending limit was reached. Try again later.';
  return `Brevo did not accept the request${message ? `: ${message}` : ''}.`;
}

async function call(env, path, body, { method = 'POST', fetcher = fetch } = {}) {
  if (!env.BREVO_API_KEY) throw new CheckoutError(503, 'Email is not connected yet. Add BREVO_API_KEY in Vercel.');
  let response;
  try {
    response = await fetcher(`${API}${path}`, {
      method, headers: { 'api-key': env.BREVO_API_KEY, 'Content-Type': 'application/json', Accept: 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(10000),
    });
  } catch { const error = new CheckoutError(502, 'Brevo could not be reached.'); error.uncertain = true; throw error; }
  if (!response.ok) {
    const detail = await response.json().catch(() => null);
    const code = String(detail?.code ?? ''), message = redact(String(detail?.message ?? ''));
    // Logged without customer details so the reason shows in Vercel's logs.
    console.error('brevo api error', path, response.status, code, message);
    const error = new CheckoutError(502, explainBrevoError(response.status, code, message, body?.sender?.email));
    error.providerStatus = response.status; error.providerCode = code;
    throw error;
  }
  return response.status === 204 ? null : response.json().catch(() => null);
}

// Injectable for tests. Every function throws CheckoutError on failure.
export const brevoDeps = {
  /** @param {any} env @param {any} settings @param {{ to: string, name?: string, subject: string, text: string, tags?: string[] }} email @param {typeof fetch} [fetcher] */
  async sendEmail(env, settings, { to, name, subject, text, tags = [] }, fetcher = fetch) {
    const s = brevoSettings(settings);
    const result = await call(env, '/smtp/email', {
      sender: s.sender, replyTo: s.replyTo, to: [{ email: to, ...(name ? { name } : {}) }],
      subject, textContent: text, htmlContent: textToHtml(text), tags,
    }, { fetcher });
    return result?.messageId ?? null;
  },
  // Creates or updates the contact. Marketing permission = membership of the
  // marketing list in checkout.json → brevo.marketingListId.
  async syncContact(env, settings, { email, fullName, marketingOptIn }, fetcher = fetch) {
    const s = brevoSettings(settings);
    if (!s.syncContacts) return;
    const [first, ...rest] = String(fullName ?? '').trim().split(/\s+/);
    await call(env, '/contacts', {
      email, updateEnabled: true, attributes: { FIRSTNAME: first ?? '', LASTNAME: rest.join(' ') },
      ...(s.listId && marketingOptIn ? { listIds: [s.listId] } : {}),
    }, { fetcher });
    if (s.listId && !marketingOptIn) {
      // Brevo answers 400 when the contact was not on the list; that is fine.
      await call(env, `/contacts/lists/${s.listId}/contacts/remove`, { emails: [email] }, { fetcher }).catch(error => { if (error.providerStatus !== 400) throw error; });
    }
  },
  async syncOrder(env, settings, order, fetcher = fetch) {
    if (!brevoSettings(settings).syncOrders) return;
    const total = orderTotalCents(order);
    await call(env, '/orders/status', {
      id: order.id, identifiers: { email_id: order.customer.email },
      createdAt: order.createdAt, updatedAt: new Date().toISOString(), status: order.status, amount: total / 100,
      products: order.items.map(item => ({ productId: item.productId, quantity: item.quantity, price: item.unitPriceCents / 100 })),
    }, { fetcher });
  },
};

// For work that must never block or fail an order: Brevo trouble is logged
// by kind only, never with customer details.
export async function quietly(label, work) {
  try { await work(); } catch (error) { console.error(`email ${label} failed`, error?.providerStatus ?? error?.message ?? 'error'); }
}

const usd = cents => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(cents / 100);
export function orderConfirmationEmail(order, settings) {
  return {
    subject: `We received your Svolta order request ${order.id}`,
    text: `Hi ${order.customer.fullName},\n\nThank you. We received your order request ${order.id}. No payment has been collected.\n\n${order.items.map(item => `${item.name} · ${item.massMg} mg × ${item.quantity} — ${usd(item.unitPriceCents * item.quantity)}`).join('\n')}\n\nSubtotal: ${usd(order.estimatedSubtotalCents)}\nShipping: ${order.estimatedShippingCents == null ? 'on your invoice' : order.estimatedShippingCents === 0 ? 'Free' : usd(order.estimatedShippingCents)}\nEstimated total: ${usd(orderTotalCents(order))}, plus any tax\n\nWHAT HAPPENS NEXT\nWe will review availability and email you an invoice with the final total and payment instructions. Please wait for that invoice before paying.\n\nShipping to:\n${[order.customer.address1, order.customer.address2, `${order.customer.city}, ${order.customer.region} ${order.customer.postalCode}`, order.customer.country].filter(Boolean).join('\n')}\n\nIf anything is wrong, reply to this email or contact ${settings.supportEmail}.\n\nThank you,\n${settings.senderName}\n\nFor laboratory research only. Not for human or veterinary use.`,
  };
}
export function passwordResetEmail(link, settings) {
  return {
    subject: 'Reset your Svolta password',
    text: `Someone asked to reset the password for your Svolta account.\n\nChoose a new password here (the link works once and expires in 1 hour):\n${link}\n\nIf you did not ask for this, ignore this email. Your password stays the same.\n\n${settings.senderName}`,
  };
}
