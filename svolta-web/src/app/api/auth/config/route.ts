import { privateJson } from '@/server/checkout.mjs';
import { supabaseSettings } from '@/server/auth.mjs';
import { orderEnvironment } from '@/server/environment.mjs';
import settings from '@/data/checkout.json';
export const dynamic = 'force-dynamic';
// The Supabase URL and publishable key are public by design: the database
// itself refuses them (row-level security), and they only let a browser sign in.
export async function GET() {
  const s = supabaseSettings(orderEnvironment());
  return privateJson({
    configured: Boolean(s.url && s.publishableKey), url: s.url || null, publishableKey: s.publishableKey || null,
    requireAccount: settings.accounts.requireAccountToCheckout, passwordResetEmails: settings.accounts.passwordResetEmails,
    marketingDefaultChecked: settings.accounts.marketingDefaultChecked,
  });
}
