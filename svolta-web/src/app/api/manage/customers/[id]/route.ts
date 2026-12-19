import { requireSameOrigin, readJson, privateJson, errorResponse } from '@/server/checkout.mjs';
import { requireOwner } from '@/server/auth.mjs';
import { customerWithOrders, saveNotes } from '@/server/customers.mjs';
import { orderEnvironment } from '@/server/environment.mjs';
import { orderStore } from '@/server/store.mjs';
export const dynamic = 'force-dynamic';
export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const env = orderEnvironment(); await requireOwner(request, env);
    const { id } = await context.params;
    return privateJson(await customerWithOrders(orderStore(env), id));
  } catch (error) { return errorResponse(error); }
}
export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const env = orderEnvironment(); await requireOwner(request, env); requireSameOrigin(request);
    const { id } = await context.params; const store = orderStore(env);
    const body = await readJson(request) as { notes?: unknown };
    await saveNotes(store, id, body.notes);
    return privateJson(await customerWithOrders(store, id));
  } catch (error) { return errorResponse(error); }
}
