import { privateJson, errorResponse, readJson, requireSameOrigin, CheckoutError } from '@/server/checkout.mjs';
import { requireOwner } from '@/server/auth.mjs';
import { twoStepRequired, twoStepStatus, sendTwoStepCode, verifyTwoStepCode, passValid, passCookie } from '@/server/owner-two-step.mjs';
import settings from '@/data/checkout.json';
import { orderEnvironment } from '@/server/environment.mjs';
import { orderStore } from '@/server/store.mjs';
export const dynamic = 'force-dynamic';

// The owner's second sign-in step. Every call needs the owner's Supabase
// sign-in first; the emailed code then unlocks the rest of /api/manage.
async function owner(request: Request) {
  const env = orderEnvironment();
  const access = await requireOwner(request, env, undefined, { beforeTwoStep: true });
  return { env, access, store: orderStore(env) };
}
export async function GET(request: Request) {
  try {
    const { env, access, store } = await owner(request);
    if (!twoStepRequired(env) || access.method !== 'account' || !access.user) return privateJson({ required: false, passed: true });
    const passed = passValid(request, env, access.user, access.token);
    return privateJson({ required: true, passed, ...(await twoStepStatus(store, env, settings, access.user)) });
  } catch (error) { return errorResponse(error); }
}
export async function POST(request: Request) {
  try {
    requireSameOrigin(request);
    const { env, access, store } = await owner(request);
    if (access.method !== 'account' || !access.user) throw new CheckoutError(400, 'Two-step sign-in is only for the owner account.');
    const body = await readJson(request) as { action?: unknown; code?: unknown };
    if (body.action === 'send') return privateJson(await sendTwoStepCode(store, env, settings, access.user, access.token));
    if (body.action === 'verify') {
      const pass = await verifyTwoStepCode(store, env, settings, access.user, access.token, body.code);
      const response = privateJson({ passed: true });
      response.headers.append('Set-Cookie', passCookie(pass));
      return response;
    }
    throw new CheckoutError(400, 'Unknown request.');
  } catch (error) { return errorResponse(error); }
}
// Signing out of the dashboard also forgets this browser's two-step pass.
export async function DELETE(request: Request) {
  try {
    requireSameOrigin(request);
    const response = privateJson({ signedOut: true });
    response.headers.append('Set-Cookie', passCookie(''));
    return response;
  } catch (error) { return errorResponse(error); }
}
