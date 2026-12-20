'use client';
// Browser sign-in with Supabase. The site reads the Supabase address and
// publishable key from /api/auth/config at runtime, so nothing about the
// database is baked into the build. The session stays in this browser and
// refreshes itself until the person signs out.
import { useEffect, useState } from 'react';
import { createClient, type Session, type SupabaseClient } from '@supabase/supabase-js';

export type AuthConfig = { configured: boolean; url: string | null; publishableKey: string | null; requireAccount: boolean; passwordResetEmails: boolean; marketingDefaultChecked: boolean };
let configPromise: Promise<AuthConfig> | null = null;
let client: SupabaseClient | null = null;
export function authConfig() {
  configPromise ??= fetch('/api/auth/config', { cache: 'no-store' }).then(r => r.json() as Promise<AuthConfig>).catch(error => { configPromise = null; throw error; });
  return configPromise;
}
export async function supabase() {
  if (client) return client;
  const config = await authConfig();
  if (!config.configured || !config.url || !config.publishableKey) throw new Error('Accounts are not set up yet. Please try again later or email Svolta.');
  client = createClient(config.url, config.publishableKey, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, storageKey: 'svolta-auth' } });
  return client;
}
export async function authHeaders(): Promise<Record<string, string>> {
  try {
    const { data } = await (await supabase()).auth.getSession();
    return data.session ? { Authorization: `Bearer ${data.session.access_token}` } : {};
  } catch { return {}; }
}
export function useSession() {
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);
  const [config, setConfig] = useState<AuthConfig | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true; let unsubscribe = () => {};
    authConfig().then(async cfg => {
      if (!active) return; setConfig(cfg);
      if (!cfg.configured) { setReady(true); return; }
      const sb = await supabase();
      const { data } = await sb.auth.getSession();
      if (!active) return; setSession(data.session); setReady(true);
      const { data: sub } = sb.auth.onAuthStateChange((_event, next) => { if (active) setSession(next); });
      unsubscribe = () => sub.subscription.unsubscribe();
    }).catch(() => { if (active) { setError('Unable to reach sign-in. Please reload the page.'); setReady(true); } });
    return () => { active = false; unsubscribe(); };
  }, []);
  return { session, ready, config, error };
}
export async function signIn(email: string, password: string) {
  const { error } = await (await supabase()).auth.signInWithPassword({ email: email.trim().toLowerCase(), password });
  if (error) throw new Error(/invalid/i.test(error.message) ? 'That email and password do not match.' : 'Unable to sign in right now. Please try again.');
}
export async function signOut() { await (await supabase()).auth.signOut(); }
// Brevo sends the reset email (see /api/account/password-reset).
export async function sendPasswordReset(email: string) {
  const response = await fetch('/api/account/password-reset', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: email.trim().toLowerCase() }) });
  const body = await response.json().catch(() => ({})) as { error?: string };
  if (!response.ok) throw new Error(body.error || 'Unable to send a reset email right now. Please try again later.');
}
export async function setNewPassword(password: string) {
  const { error } = await (await supabase()).auth.updateUser({ password });
  if (error) throw new Error(/same/i.test(error.message) ? 'Choose a password you have not used here before.' : 'Unable to update the password. Open the newest reset link and try again.');
}
