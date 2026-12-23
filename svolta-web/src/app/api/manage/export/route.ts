import { errorResponse, CheckoutError } from '@/server/checkout.mjs';
import { requireOwner } from '@/server/auth.mjs';
import { customersCsv, ordersCsv } from '@/server/customers.mjs';
import { orderEnvironment } from '@/server/environment.mjs';
import { orderStore } from '@/server/store.mjs';
export const dynamic = 'force-dynamic';
export async function GET(request: Request) {
  try {
    const env = orderEnvironment(); await requireOwner(request, env);
    const type = new URL(request.url).searchParams.get('type');
    if (type !== 'customers' && type !== 'orders') throw new CheckoutError(400, 'Choose customers or orders.');
    const store = orderStore(env);
    const csv = type === 'customers' ? await customersCsv(store) : await ordersCsv(store);
    const day = new Date().toISOString().slice(0, 10);
    return new Response(csv, { headers: { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="svolta-${type}-${day}.csv"`, 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' } });
  } catch (error) { return errorResponse(error); }
}
