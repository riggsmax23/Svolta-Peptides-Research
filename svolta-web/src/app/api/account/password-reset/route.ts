import { z } from 'zod';
import { hash, requireSameOrigin, readJson, privateJson, errorResponse, CheckoutError } from '@/server/checkout.mjs';
import { supabaseDeps } from '@/server/auth.mjs';
import { brevoConfigured, brevoDeps, passwordResetEmail } from '@/server/brevo.mjs';
import { orderEnvironment } from '@/server/environment.mjs';
import { orderStore } from '@/server/store.mjs';
import settings from '@/data/checkout.json';
export const dynamic = 'force-dynamic';
// "Forgot your password?": Supabase makes a one-time link and Brevo emails it.
// The answer is the same whether or not the email has an account.
export async function POST(request: Request) {
  try {
    requireSameOrigin(request);
    const parsed = z.object({ email: z.string().trim().toLowerCase().email().max(254) }).safeParse(await readJson(request));
    if (!parsed.success) throw new CheckoutError(400, 'Enter the email address for your account.');
    const env = orderEnvironment();
    if (!settings.accounts.passwordResetEmails || !brevoConfigured(env)) throw new CheckoutError(503, `Password reset emails are not available yet. Email ${settings.supportEmail} and we’ll help you back in.`);
    const store = orderStore(env); const { email } = parsed.data;
    const ip = env.DB?.prepare ? request.headers.get('cf-connecting-ip') : request.headers.get('x-vercel-forwarded-for');
    const bucket = Math.floor(Date.now() / 3600000);
    for (const [key, max] of [[`reset-ip:${ip?.split(',')[0].trim() ?? 'unknown'}`, 10], [`reset-email:${email}`, 3]] as const) {
      const limit = await store.query('INSERT INTO checkout_limits (key, bucket, count) VALUES (?, ?, 1) ON CONFLICT(key) DO UPDATE SET count = CASE WHEN checkout_limits.bucket = excluded.bucket THEN checkout_limits.count + 1 ELSE 1 END, bucket = excluded.bucket RETURNING count', [hash(key), bucket]);
      if (Number(limit[0]?.count) > max) throw new CheckoutError(429, 'Too many reset requests. Please wait an hour and try again.');
    }
    const link = await supabaseDeps.recoveryLink(env, email, `${new URL(request.url).origin}/account/reset-password/`);
    if (link) await brevoDeps.sendEmail(env, settings, { to: email, ...passwordResetEmail(link, settings), tags: ['password-reset'] });
    return privateJson({ sent: true });
  } catch (error) { return errorResponse(error); }
}
