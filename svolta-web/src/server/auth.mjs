// Supabase Auth for customer accounts and the owner login.
// The browser signs in with Supabase and sends its access token as
// `Authorization: Bearer <token>`; every private route verifies that token
// with Supabase on the server. Nothing here trusts a value the browser
// claims about itself.
import { createClient } from '@supabase/supabase-js';
import { CheckoutError, ownerAuthorized } from './checkout.mjs';
import { passValid, twoStepRequired } from './owner-two-step.mjs';
import { ownerEmails } from './owners.mjs';

export function supabaseSettings(env) {
  return {
    url: env.SUPABASE_URL || env.NEXT_PUBLIC_SUPABASE_URL || '',
    publishableKey: env.SUPABASE_PUBLISHABLE_KEY || env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || env.SUPABASE_ANON_KEY || env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '',
    secretKey: env.SUPABASE_SECRET_KEY || env.SUPABASE_SERVICE_ROLE_KEY || '',
  };
}
export const authConfigured = env => { const s = supabaseSettings(env); return Boolean(s.url && s.publishableKey); };

const serverOptions = { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } };
// Injectable for tests; production uses the real Supabase client.
export const supabaseDeps = {
  async getUser(env, token) {
    const s = supabaseSettings(env);
    if (!s.url || !s.publishableKey) return null;
    const { data, error } = await createClient(s.url, s.publishableKey, serverOptions).auth.getUser(token);
    return error ? null : data.user;
  },
  async createUser(env, { email, password, metadata }) {
    const s = supabaseSettings(env);
    if (!s.url || !s.secretKey) throw new Error('Accounts are not configured');
    // Email confirmation is deferred until automatic email is set up
    // (checkout.json → accounts.emailConfirmation). When it is turned on,
    // create the user unconfirmed and send the confirmation email here.
    const { data, error } = await createClient(s.url, s.secretKey, serverOptions).auth.admin.createUser({
      email, password, email_confirm: true, user_metadata: metadata,
    });
    if (error) {
      if (error.status === 422 || /already|registered|exists/i.test(error.message)) throw new CheckoutError(409, 'An account with this email already exists. Sign in instead.');
      if (/password/i.test(error.message)) throw new CheckoutError(400, 'Please choose a stronger password.');
      throw new Error('Account service unavailable');
    }
    return data.user;
  },
  // A one-time password-reset link, emailed by Brevo instead of Supabase.
  // Returns null for an unknown email so callers answer the same either way.
  async recoveryLink(env, email, redirectTo) {
    const s = supabaseSettings(env);
    if (!s.url || !s.secretKey) throw new Error('Accounts are not configured');
    const { data, error } = await createClient(s.url, s.secretKey, serverOptions).auth.admin.generateLink({ type: 'recovery', email, options: { redirectTo } });
    return error ? null : data.properties?.action_link ?? null;
  },
};

export function bearerToken(request) {
  const value = request.headers.get('authorization') ?? '';
  return value.startsWith('Bearer ') ? value.slice(7).trim() : '';
}
// A Supabase access token is a JWT: three base64url parts.
const looksLikeJwt = token => /^[\w-]+\.[\w-]+\.[\w-]+$/.test(token) && token.length < 8192;

export async function signedInUser(request, env, deps = supabaseDeps) {
  const token = bearerToken(request);
  if (!looksLikeJwt(token)) return null;
  const user = await deps.getUser(env, token);
  return user?.id && user.email ? user : null;
}
// The owner role lives in Supabase app_metadata, which only the database
// owner can set (see supabase/make-owner.sql). Customers cannot give it to
// themselves, even with an unconfirmed email address. The email must also be
// on the list in owners.mjs.
export const isOwnerUser = (user, allowed = ownerEmails) => user?.app_metadata?.svolta_role === 'owner'
  && typeof user.email === 'string' && allowed.map(e => e.toLowerCase()).includes(user.email.toLowerCase());

// On Vercel the owner needs the password AND the two-step codes (see
// owner-two-step.mjs); the management key is refused there. `beforeTwoStep`
// is only for the routes that send and check those codes.
export async function requireOwner(request, env, deps = supabaseDeps, { beforeTwoStep = false, now = Date.now(), allowed = ownerEmails } = {}) {
  const twoStep = twoStepRequired(env);
  if (!twoStep && ownerAuthorized(request, env)) return { method: 'key' };
  const user = await signedInUser(request, env, deps);
  if (!user || !isOwnerUser(user, allowed)) throw new CheckoutError(403, 'Owner access required. Sign in with the owner account.');
  if (twoStep && !beforeTwoStep && !passValid(request, env, user, bearerToken(request), now)) {
    throw new CheckoutError(403, 'Enter the code we emailed you to open the dashboard.', 'two_step_required');
  }
  return { method: 'account', user, token: bearerToken(request) };
}
export async function requireCustomer(request, env, deps = supabaseDeps) {
  const user = await signedInUser(request, env, deps);
  if (!user) throw new CheckoutError(401, 'Please sign in or create an account to continue.');
  return user;
}
