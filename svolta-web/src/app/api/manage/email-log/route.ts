import { privateJson, errorResponse } from '@/server/checkout.mjs';
import { requireOwner } from '@/server/auth.mjs';
import { mailgunEvents } from '@/server/mailgun.mjs';
import { orderEnvironment } from '@/server/environment.mjs';
import settings from '@/data/checkout.json';
export const dynamic = 'force-dynamic';
// Owner-only: the latest Mailgun delivery events.
export async function GET(request: Request) {
  try {
    const env = orderEnvironment(); await requireOwner(request, env);
    return privateJson({ events: await mailgunEvents(env, settings) });
  } catch (error) { return errorResponse(error); }
}
