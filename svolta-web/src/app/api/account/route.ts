import { hash, publicOrder, requireSameOrigin, readJson, privateJson, errorResponse } from '@/server/checkout.mjs';
import { requireCustomer, isOwnerUser } from '@/server/auth.mjs';
import { customerForUser, publicCustomer, updateProfile } from '@/server/customers.mjs';
import { orderEnvironment } from '@/server/environment.mjs';
import { orderStore } from '@/server/store.mjs';
import { brevoConfigured, brevoDeps, quietly } from '@/server/brevo.mjs';
import settings from '@/data/checkout.json';
export const dynamic = 'force-dynamic';
export async function GET(request: Request) {
  try {
    const env = orderEnvironment(); const user = await requireCustomer(request, env);
    const store = orderStore(env);
    const owner = isOwnerUser(user);
    const customer = owner ? null : await customerForUser(store, user);
    // Only orders placed while signed in to this account are shown here.
    const orders = owner ? [] : await store.query('SELECT * FROM order_requests WHERE owner_hash = ? ORDER BY created_at DESC LIMIT 200', [hash(`account:${user.id}`)]);
    return privateJson({ email: user.email, owner, profile: customer ? publicCustomer(customer) : null, orders: orders.map(publicOrder) });
  } catch (error) { return errorResponse(error); }
}
export async function PATCH(request: Request) {
  try {
    requireSameOrigin(request);
    const env = orderEnvironment(); const user = await requireCustomer(request, env);
    const store = orderStore(env);
    const customer = await customerForUser(store, user);
    const updated = await updateProfile(store, customer.id, await readJson(request));
    if (settings.emailEnabled && brevoConfigured(env)) await quietly('profile contact', () => brevoDeps.syncContact(env, settings, { email: updated.email, fullName: updated.full_name, marketingOptIn: Number(updated.marketing_opt_in) === 1 }));
    return privateJson({ profile: publicCustomer(updated) });
  } catch (error) { return errorResponse(error); }
}
