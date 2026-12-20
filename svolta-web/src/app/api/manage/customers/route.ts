import { privateJson, errorResponse } from '@/server/checkout.mjs';
import { requireOwner } from '@/server/auth.mjs';
import { listCustomers } from '@/server/customers.mjs';
import { orderEnvironment } from '@/server/environment.mjs';
import { orderStore } from '@/server/store.mjs';
export const dynamic = 'force-dynamic';
export async function GET(request: Request) {
  try {
    const env = orderEnvironment(); await requireOwner(request, env);
    return privateJson({ customers: await listCustomers(orderStore(env)) });
  } catch (error) { return errorResponse(error); }
}
