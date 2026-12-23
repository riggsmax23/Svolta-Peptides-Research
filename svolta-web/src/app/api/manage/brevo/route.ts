import { privateJson, errorResponse } from '@/server/checkout.mjs';
import { requireOwner } from '@/server/auth.mjs';
import { brevoConfigured, brevoSettings } from '@/server/brevo.mjs';
import { emailConfigured, missingEmailSettings } from '@/server/email.mjs';
import { mailgunSettings } from '@/server/mailgun.mjs';
import { webhookUrl } from '@/server/brevo-webhook.mjs';
import { orderEnvironment } from '@/server/environment.mjs';
import settings from '@/data/checkout.json';
export const dynamic = 'force-dynamic';
// Owner-only: email (Mailgun) status, plus Brevo syncing and its opt-out
// webhook address when Brevo syncing is turned on.
export async function GET(request: Request) {
  try {
    const env = orderEnvironment(); await requireOwner(request, env);
    const s = brevoSettings(settings);
    const brevoSync = brevoConfigured(env) && (s.syncContacts || s.syncOrders);
    return privateJson({
      connected: emailConfigured(env, settings), missing: missingEmailSettings(env, settings), emailEnabled: settings.emailEnabled,
      sender: settings.senderEmail, domain: mailgunSettings(settings).domain,
      brevoSync, listId: s.listId, webhookUrl: brevoSync ? webhookUrl(env, new URL(request.url).origin) : null,
    });
  } catch (error) { return errorResponse(error); }
}
