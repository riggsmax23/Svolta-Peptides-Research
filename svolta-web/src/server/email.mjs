// The one place the site sends email from. Mailgun delivers every message.
// Brevo contact and order syncing is kept for later but only runs when
// BREVO_API_KEY is set and checkout.json → brevo turns it on.
import { brevoConfigured, brevoDeps, brevoSettings } from './brevo.mjs';
import { mailgunConfigured, sendMailgun } from './mailgun.mjs';

export const emailConfigured = (env, settings) => mailgunConfigured(env, settings);
// Names (never values) of what is missing, for the owner pages.
export function missingEmailSettings(env, settings) {
  return [!env.MAILGUN_API_KEY && 'MAILGUN_API_KEY', !settings?.mailgun?.domain && 'checkout.json mailgun.domain'].filter(Boolean);
}
const brevoSync = (env, settings, key) => brevoConfigured(env) && brevoSettings(settings)[key];

// Injectable for tests. sendEmail throws CheckoutError on failure.
export const emailDeps = {
  sendEmail: sendMailgun,
  /** @param {any} env @param {any} settings @param {{ email: string, fullName: string, marketingOptIn: boolean }} contact @param {typeof fetch} [fetcher] */
  async syncContact(env, settings, contact, fetcher = fetch) { if (brevoSync(env, settings, 'syncContacts')) await brevoDeps.syncContact(env, settings, contact, fetcher); },
  /** @param {any} env @param {any} settings @param {any} order @param {typeof fetch} [fetcher] */
  async syncOrder(env, settings, order, fetcher = fetch) { if (brevoSync(env, settings, 'syncOrders')) await brevoDeps.syncOrder(env, settings, order, fetcher); },
};
