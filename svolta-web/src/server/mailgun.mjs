// Mailgun sends every Svolta email: order confirmations, invoices, password
// resets and the owner's sign-in code. The only secret is MAILGUN_API_KEY in
// Vercel (a domain sending key is enough). The sending domain and region come
// from src/data/checkout.json → mailgun; the From address is senderEmail.
// Nothing here logs or returns customer details.
import { CheckoutError } from './checkout.mjs';
import { textToHtml } from './brevo.mjs';

export function mailgunSettings(settings) {
  const mailgun = settings.mailgun ?? {};
  const domain = typeof mailgun.domain === 'string' ? mailgun.domain.trim() : '';
  return { domain, base: mailgun.region === 'eu' ? 'https://api.eu.mailgun.net' : 'https://api.mailgun.net' };
}
export const mailgunConfigured = (env, settings) => Boolean(env.MAILGUN_API_KEY && mailgunSettings(settings).domain);

const redact = text => text.replace(/[^\s@<>"']+@[^\s@<>"']+/g, '[email]').slice(0, 200);
// Turns Mailgun's answer into something the owner can act on.
export function explainMailgunError(status, message, domain) {
  if (status === 401) return 'Mailgun refused the API key. Check MAILGUN_API_KEY in Vercel (it must belong to the sending domain or the account).';
  if (/sandbox|authorized recipients/i.test(message)) return 'This Mailgun domain is a sandbox and can only email authorised recipients. Use your own verified sending domain.';
  if (/domain/i.test(message) && /not found|unknown|does not exist/i.test(message)) return `Mailgun doesn’t know the sending domain ${domain}. Check checkout.json → mailgun.domain and the US/EU region.`;
  if (/verif|activat|not allowed|disabled|suspend|blocked|restricted/i.test(message) || status === 403) return `Mailgun won’t send yet${message ? `: ${message}` : ''}. Check that ${domain} is verified in Mailgun and the account is active.`;
  if (/from/i.test(message)) return `Mailgun refused the From address${message ? `: ${message}` : ''}.`;
  if (status === 429) return 'Mailgun’s sending limit was reached. Try again later.';
  return `Mailgun did not accept the email${message ? `: ${message}` : ''}.`;
}

/** @param {any} env @param {any} settings @param {{ to: string, name?: string, subject: string, text: string, tags?: string[] }} email @param {typeof fetch} [fetcher] */
export async function sendMailgun(env, settings, { to, name, subject, text, tags = [] }, fetcher = fetch) {
  const { domain, base } = mailgunSettings(settings);
  if (!env.MAILGUN_API_KEY || !domain) throw new CheckoutError(503, 'Email is not connected yet. Add MAILGUN_API_KEY in Vercel and the sending domain in checkout.json.');
  const form = new URLSearchParams();
  const quote = value => `"${String(value).replace(/["\\\r\n]/g, '')}"`;
  form.set('from', `${quote(settings.senderName)} <${settings.senderEmail}>`);
  form.set('to', name ? `${quote(name)} <${to}>` : to);
  form.set('subject', subject);
  form.set('text', text);
  form.set('html', textToHtml(text));
  if (settings.supportEmail) form.set('h:Reply-To', settings.supportEmail);
  for (const tag of tags.slice(0, 3)) form.append('o:tag', tag);
  let response;
  try {
    response = await fetcher(`${base}/v3/${encodeURIComponent(domain)}/messages`, {
      method: 'POST', body: form, signal: AbortSignal.timeout(10000),
      headers: { Authorization: `Basic ${Buffer.from(`api:${env.MAILGUN_API_KEY}`).toString('base64')}`, Accept: 'application/json' },
    });
  } catch { const error = new CheckoutError(502, 'Mailgun could not be reached.'); error.uncertain = true; throw error; }
  const raw = await response.text().catch(() => '');
  let detail = null; try { detail = JSON.parse(raw); } catch { /* Mailgun answers 401 in plain text */ }
  if (!response.ok) {
    const message = redact(String(detail?.message ?? raw ?? ''));
    // Logged without customer details so the reason shows in Vercel's logs.
    console.error('mailgun api error', response.status, message);
    const error = new CheckoutError(502, explainMailgunError(response.status, message, domain));
    error.providerStatus = response.status;
    throw error;
  }
  return detail?.id ?? null;
}

// Delivery log for the owner dashboard: the latest Mailgun events (accepted,
// delivered, failed, opened...). Reading events needs an account API key; a
// domain sending key can only send.
const eventLabel = { accepted: 'Accepted', delivered: 'Delivered', failed: 'Failed', rejected: 'Rejected', opened: 'Opened', clicked: 'Clicked', complained: 'Marked as spam', unsubscribed: 'Unsubscribed', stored: 'Stored' };
export function summarizeEvent(item) {
  const status = item?.['delivery-status'] ?? {};
  const event = String(item?.event ?? '');
  const failed = event === 'failed' || event === 'rejected';
  const detail = failed ? [item?.severity === 'temporary' ? 'Will retry.' : item?.severity === 'permanent' ? 'Gave up.' : '', status.description || status.message || item?.reason || item?.reject?.reason || ''].filter(Boolean).join(' ') : '';
  return {
    id: String(item?.id ?? ''), at: typeof item?.timestamp === 'number' ? new Date(item.timestamp * 1000).toISOString() : null,
    event, label: eventLabel[event] ?? event, failed, recipient: String(item?.recipient ?? ''),
    subject: String(item?.message?.headers?.subject ?? ''), tags: Array.isArray(item?.tags) ? item.tags.map(String) : [],
    detail: String(detail).slice(0, 300),
  };
}
/** @param {any} env @param {any} settings @param {{ limit?: number, fetcher?: typeof fetch }} [options] */
export async function mailgunEvents(env, settings, { limit = 100, fetcher = fetch } = {}) {
  const { domain, base } = mailgunSettings(settings);
  if (!env.MAILGUN_API_KEY || !domain) throw new CheckoutError(503, 'Email is not connected yet. Add MAILGUN_API_KEY in Vercel.');
  let response;
  try {
    response = await fetcher(`${base}/v3/${encodeURIComponent(domain)}/events?limit=${Math.min(Math.max(1, limit), 300)}&ascending=no`, {
      headers: { Authorization: `Basic ${Buffer.from(`api:${env.MAILGUN_API_KEY}`).toString('base64')}`, Accept: 'application/json' }, signal: AbortSignal.timeout(10000),
    });
  } catch { throw new CheckoutError(502, 'Mailgun could not be reached. Try again in a minute.'); }
  if (response.status === 401 || response.status === 403) throw new CheckoutError(502, 'Mailgun won’t share the delivery log with this key. MAILGUN_API_KEY must be an account API key (Mailgun → API Security), not a domain sending key.');
  if (!response.ok) { console.error('mailgun events error', response.status); throw new CheckoutError(502, `Mailgun could not load the delivery log (error ${response.status}).`); }
  const data = await response.json().catch(() => null);
  return (Array.isArray(data?.items) ? data.items : []).map(summarizeEvent);
}
