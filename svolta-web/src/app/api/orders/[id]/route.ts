import { cookieToken, hash, getOwnedOrder, privateJson, errorResponse, CheckoutError } from '@/server/checkout.mjs';
import { signedInUser } from '@/server/auth.mjs';
import { orderEnvironment } from '@/server/environment.mjs';
import { orderStore } from '@/server/store.mjs';
export const dynamic = 'force-dynamic';
export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const env = orderEnvironment();
    const user = await signedInUser(request, env);
    const token = cookieToken(request);
    if (!user && !token) throw new CheckoutError(404, 'Sign in to see this order, or contact Svolta with your order reference.');
    const { id } = await context.params;
    return privateJson({ order: await getOwnedOrder(orderStore(env), id, user ? hash(`account:${user.id}`) : hash(token!)) });
  } catch (error) { return errorResponse(error); }
}
