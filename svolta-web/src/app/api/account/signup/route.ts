import { hash, requireSameOrigin, readJson, privateJson, errorResponse, CheckoutError } from '@/server/checkout.mjs';
import { supabaseDeps } from '@/server/auth.mjs';
import { signupSchema, saveAccountCustomer } from '@/server/customers.mjs';
import { orderEnvironment } from '@/server/environment.mjs';
import { orderStore } from '@/server/store.mjs';
import { brevoConfigured, brevoDeps, quietly } from '@/server/brevo.mjs';
import settings from '@/data/checkout.json';
export const dynamic = 'force-dynamic';
// Accounts are created only here, so the server enforces a phone number and
// terms acceptance. Public sign-up is turned off in Supabase.
export async function POST(request: Request) {
  try {
    requireSameOrigin(request);
    const parsed = signupSchema.safeParse(await readJson(request));
    if (!parsed.success) {
      const field = parsed.error.issues[0]?.path[0];
      throw new CheckoutError(400, field === 'password' ? 'Use a password of at least 8 characters.' : field === 'phone' ? 'Enter a phone number with area code.' : field === 'termsAccepted' ? 'Please agree to the Terms of use to create an account.' : 'Check your name, email and phone number.');
    }
    const env = orderEnvironment(); const store = orderStore(env);
    const ip = env.DB?.prepare ? request.headers.get('cf-connecting-ip') : request.headers.get('x-vercel-forwarded-for');
    const bucket = Math.floor(Date.now() / 3600000);
    const limit = await store.query('INSERT INTO checkout_limits (key, bucket, count) VALUES (?, ?, 1) ON CONFLICT(key) DO UPDATE SET count = CASE WHEN checkout_limits.bucket = excluded.bucket THEN checkout_limits.count + 1 ELSE 1 END, bucket = excluded.bucket RETURNING count', [hash(`signup:${ip?.split(',')[0].trim() ?? 'unknown'}`), bucket]);
    if (Number(limit[0]?.count) > 10) throw new CheckoutError(429, 'Too many accounts created from this connection. Please try again later.');
    const { email, password, fullName, phone, marketingOptIn } = parsed.data;
    const user = await supabaseDeps.createUser(env, { email, password, metadata: { full_name: fullName, phone, marketing_opt_in: marketingOptIn, terms_version: settings.accounts.termsVersion } });
    await saveAccountCustomer(store, user, { fullName, phone, marketingOptIn }, settings.accounts.termsVersion);
    if (settings.emailEnabled && brevoConfigured(env)) await quietly('signup contact', () => brevoDeps.syncContact(env, settings, { email, fullName, marketingOptIn }));
    return privateJson({ created: true });
  } catch (error) { return errorResponse(error); }
}
