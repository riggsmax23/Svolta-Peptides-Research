import { readJson, privateJson, errorResponse } from '@/server/checkout.mjs';
import { requireBrevoWebhook, handleBrevoEvents } from '@/server/brevo-webhook.mjs';
import { orderEnvironment } from '@/server/environment.mjs';
import { orderStore } from '@/server/store.mjs';
import settings from '@/data/checkout.json';
export const dynamic = 'force-dynamic';
export async function POST(request: Request) {
  try {
    const env = orderEnvironment(); requireBrevoWebhook(request, env);
    return privateJson({ updated: await handleBrevoEvents(orderStore(env), settings, await readJson(request)) });
  } catch (error) { return errorResponse(error); }
}
