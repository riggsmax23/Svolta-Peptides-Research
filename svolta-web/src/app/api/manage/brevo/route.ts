import { privateJson, errorResponse } from '@/server/checkout.mjs';
import { requireOwner } from '@/server/auth.mjs';
import { brevoConfigured, brevoSettings } from '@/server/brevo.mjs';
import { webhookUrl } from '@/server/brevo-webhook.mjs';
import { orderEnvironment } from '@/server/environment.mjs';
import settings from '@/data/checkout.json';
export const dynamic = 'force-dynamic';
// Owner-only: Brevo connection status and the opt-out webhook address.
export async function GET(request: Request) {
  try {
    const env = orderEnvironment(); await requireOwner(request, env);
    const s = brevoSettings(settings);
    return privateJson({ connected: brevoConfigured(env), emailEnabled: settings.emailEnabled, sender: settings.senderEmail, listId: s.listId, webhookUrl: webhookUrl(env, new URL(request.url).origin) });
  } catch (error) { return errorResponse(error); }
}
