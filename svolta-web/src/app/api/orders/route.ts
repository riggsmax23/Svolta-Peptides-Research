import { shopProducts } from '@/lib/db';
import { cookieToken, hash, saveRequest, requireSameOrigin, readJson, privateJson, errorResponse, CheckoutError } from '@/server/checkout.mjs';
import { signedInUser } from '@/server/auth.mjs';
import { customerForUser, updateCustomerFromOrder } from '@/server/customers.mjs';
import { orderEnvironment } from '@/server/environment.mjs';
import { orderStore } from '@/server/store.mjs';
import { orderConfirmationEmail, quietly } from '@/server/brevo.mjs';
import { emailConfigured, emailDeps } from '@/server/email.mjs';
import settings from '@/data/checkout.json';
export const dynamic = 'force-dynamic';
export async function POST(request: Request) {
  try {
    requireSameOrigin(request);
    const env = orderEnvironment();
    const store = orderStore(env);
    const user = await signedInUser(request, env);
    const token = cookieToken(request);
    if (!user && settings.accounts.requireAccountToCheckout) throw new CheckoutError(401, 'Please sign in or create an account to finish checkout.');
    if (!user && !token) throw new CheckoutError(403, 'Please allow essential cookies and reload checkout before submitting.');
    // CF-Connecting-IP is trusted only behind the Sites Worker. On Vercel use
    // its platform-controlled client IP header, never X-Forwarded-For input.
    const ip = env.DB?.prepare ? request.headers.get('cf-connecting-ip') : request.headers.get('x-vercel-forwarded-for');
    const ownerHash = user ? hash(`account:${user.id}`) : hash(token!);
    const rateKey = hash(`ip:${ip?.split(',')[0].trim() ?? ownerHash}`);
    const customer = user ? await customerForUser(store, user) : null;
    let created = false;
    const order = await saveRequest(store, await readJson(request), shopProducts(), ownerHash, rateKey, Date.now(), {
      account: user && customer ? { userId: user.id, email: user.email!, customerId: customer.id } : null,
      shipping: settings.shipping, termsVersion: settings.accounts.termsVersion,
      onSaved: async (data: { customer: { fullName: string; phone: string; address1: string; address2: string; city: string; region: string; postalCode: string; country: string } }) => {
        created = true;
        if (customer) await updateCustomerFromOrder(store, customer.id, data.customer);
      },
    });
    // Only a newly saved request (not a retry) is emailed. Email trouble
    // never fails the order: it is already saved.
    if (created && settings.emailEnabled) {
      await Promise.all([
        emailConfigured(env, settings) && quietly('order confirmation', () => emailDeps.sendEmail(env, settings, { to: order.customer.email, name: order.customer.fullName, ...orderConfirmationEmail(order, settings), tags: ['order-confirmation'] })),
        quietly('order contact', async () => {
          await emailDeps.syncContact(env, settings, { email: order.customer.email, fullName: order.customer.fullName, marketingOptIn: Number(customer?.marketing_opt_in) === 1 });
          await emailDeps.syncOrder(env, settings, order);
        }),
      ]);
    }
    return privateJson({ order });
  } catch (error) { return errorResponse(error); }
}
