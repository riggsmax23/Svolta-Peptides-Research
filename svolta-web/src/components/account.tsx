'use client';
import { orderTotalCents } from '@/lib/shipping.mjs';
import { useEffect, useState } from 'react';
import { ArrowRight, LogOut, ShieldCheck } from 'lucide-react';
import { money, type Order } from '@/lib/catalog';
import settings from '@/data/checkout.json';
import { formatPhone, formatPhoneWhileTyping } from '@/lib/phone.mjs';
import { authHeaders, sendPasswordReset, setNewPassword, signIn, signOut, useSession } from '@/lib/supabase-browser';

export type Profile = { id: string; email: string; fullName: string; phone: string; marketingOptIn: boolean; address: { address1: string; address2: string; city: string; region: string; postalCode: string; country: string } };
type AccountData = { email: string; owner: boolean; profile: Profile | null; orders: Order[] };

export async function loadAccount(): Promise<AccountData> {
  const response = await fetch('/api/account', { headers: await authHeaders(), cache: 'no-store' });
  const body = await response.json() as AccountData & { error?: string };
  if (!response.ok) throw new Error(body.error || 'Unable to load your account.');
  return body;
}

// Its own form, outside the sign-in form: a nested form would submit both.
function ForgotPassword() {
  const { config } = useSession();
  const [open, setOpen] = useState(false); const [sent, setSent] = useState(false); const [error, setError] = useState(''); const [busy, setBusy] = useState(false);
  // Reset emails are sent by Mailgun (checkout.json → accounts.passwordResetEmails).
  if (!config?.passwordResetEmails) return <p className="request-fineprint">Forgot your password? Email <a href={`mailto:${settings.supportEmail}?subject=${encodeURIComponent('Password help')}`}>{settings.supportEmail}</a> and we’ll help you back in.</p>;
  if (!open) return <button type="button" className="text-button" onClick={() => setOpen(true)}>Forgot your password?</button>;
  return <form className="commerce-form auth-reset" onSubmit={async event => {
    event.preventDefault(); setBusy(true); setError('');
    try { await sendPasswordReset(String(new FormData(event.currentTarget).get('email'))); setSent(true); } catch (e) { setError(e instanceof Error ? e.message : 'Unable to send a reset email.'); } finally { setBusy(false); }
  }}><label>Email for the reset link<input name="email" type="email" autoComplete="email" required /></label><button className="button outline" disabled={busy || sent}>{sent ? 'Reset email sent' : 'Send reset link'}</button>{sent && <p className="request-fineprint">If that email has an account, a reset link is on its way. Check spam if you don’t see it.</p>}{error && <p className="request-error" role="alert">{error}</p>}</form>;
}

export function AuthPanel({ initial = 'signin', owner = false, onDone, intro }: { initial?: 'signin' | 'signup'; owner?: boolean; onDone?: () => void; intro?: React.ReactNode }) {
  const { config } = useSession();
  const [mode, setMode] = useState(owner ? 'signin' : initial);
  const [error, setError] = useState(''); const [busy, setBusy] = useState(false);
  async function submitSignIn(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError('');
    const form = new FormData(event.currentTarget);
    try { await signIn(String(form.get('email')), String(form.get('password'))); onDone?.(); }
    catch (e) { setError(e instanceof Error ? e.message : 'Unable to sign in.'); } finally { setBusy(false); }
  }
  async function submitSignUp(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError('');
    const form = new FormData(event.currentTarget);
    const email = String(form.get('email')); const password = String(form.get('password'));
    try {
      if (password !== String(form.get('confirm'))) throw new Error('The two passwords do not match.');
      const response = await fetch('/api/account/signup', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({
        email, password, fullName: String(form.get('fullName')), phone: String(form.get('phone')),
        termsAccepted: form.get('terms') === 'on', marketingOptIn: form.get('marketing') === 'on', website: String(form.get('website') ?? ''),
      }) });
      const body = await response.json() as { error?: string }; if (!response.ok) throw new Error(body.error || 'Unable to create your account.');
      await signIn(email, password); onDone?.();
    } catch (e) { setError(e instanceof Error ? e.message : 'Unable to create your account.'); } finally { setBusy(false); }
  }
  if (config && !config.configured) return <div className="request-error" role="alert"><p>{owner ? 'Owner sign-in is not set up on this site yet.' : 'Online ordering and accounts are not open yet. To place an order or ask a question, email us.'}</p><a href={`mailto:${settings.supportEmail}`}>Contact Svolta ↗</a></div>;
  return <div className="auth-panel">
    {intro}
    {!owner && <div className="auth-tabs" role="tablist"><button type="button" role="tab" aria-selected={mode === 'signin'} className={mode === 'signin' ? 'active' : ''} onClick={() => { setMode('signin'); setError(''); }}>Sign in</button><button type="button" role="tab" aria-selected={mode === 'signup'} className={mode === 'signup' ? 'active' : ''} onClick={() => { setMode('signup'); setError(''); }}>Create account</button></div>}
    {mode === 'signin' ? <><form className="commerce-form auth-form" onSubmit={submitSignIn}><fieldset disabled={busy}>
      <label>Email<input name="email" type="email" autoComplete="username" required /></label>
      <label>Password<input name="password" type="password" autoComplete="current-password" required /></label>
      <button className="button full">{busy ? 'Signing in…' : owner ? 'Open dashboard' : 'Sign in'}<ArrowRight size={17} /></button>
    </fieldset></form><ForgotPassword /></>
    : <form className="commerce-form auth-form" onSubmit={submitSignUp}><fieldset disabled={busy}>
      <label>Full name<input name="fullName" autoComplete="name" maxLength={120} required /></label>
      <label>Email<small>This is your username.</small><input name="email" type="email" autoComplete="email" maxLength={254} required /></label>
      <label>Phone number<input name="phone" type="tel" autoComplete="tel" maxLength={40} required placeholder="(801)-555-0100" onChange={event => { event.currentTarget.value = formatPhoneWhileTyping(event.currentTarget.value); }} onBlur={event => { event.currentTarget.value = formatPhone(event.currentTarget.value); }} /></label>
      <label>Password<small>At least 8 characters.</small><input name="password" type="password" autoComplete="new-password" minLength={8} maxLength={72} required /></label>
      <label>Confirm password<input name="confirm" type="password" autoComplete="new-password" minLength={8} maxLength={72} required /></label>
      <label className="check"><input type="checkbox" name="terms" required /><span>I am 21 or older and I agree to the <a href="/terms/" target="_blank">Terms of use</a> and <a href="/privacy/" target="_blank">Privacy policy</a>.</span></label>
      <label className="check"><input type="checkbox" name="marketing" defaultChecked={config?.marketingDefaultChecked ?? false} /><span>Email me about new compounds, restocks and offers. You can unsubscribe any time in your account.</span></label>
      <div className="request-honeypot" aria-hidden="true"><label>Website<input name="website" tabIndex={-1} autoComplete="off" /></label></div>
      <button className="button full">{busy ? 'Creating your account…' : 'Create account'}<ArrowRight size={17} /></button>
    </fieldset></form>}
    {error && <p className="request-error" role="alert">{error}</p>}
  </div>;
}

const status = (order: Order) => order.status === 'awaiting_payment' ? 'Invoice sent · awaiting payment' : 'Awaiting invoice';
export function AccountPage() {
  const { session, ready, error: sessionError } = useSession();
  const [data, setData] = useState<AccountData | null>(null); const [error, setError] = useState(''); const [saving, setSaving] = useState(false); const [saved, setSaved] = useState('');
  useEffect(() => {
    if (!session) { setData(null); return; }
    let active = true;
    loadAccount().then(next => { if (active) setData(next); }).catch(e => { if (active) setError(e.message); });
    return () => { active = false; };
  }, [session]);
  useEffect(() => {
    // Return to checkout (or another page on this site) after signing in.
    const next = new URLSearchParams(window.location.search).get('next');
    if (session && next?.startsWith('/') && !next.startsWith('//')) window.location.assign(next);
  }, [session]);
  async function save(update: Partial<Pick<Profile, 'fullName' | 'phone' | 'marketingOptIn'>>, message: string) {
    setSaving(true); setError(''); setSaved('');
    try {
      const response = await fetch('/api/account', { method: 'PATCH', headers: { ...await authHeaders(), 'Content-Type': 'application/json' }, body: JSON.stringify(update) });
      const body = await response.json() as { error?: string; profile: Profile }; if (!response.ok) throw new Error(body.error);
      setData(current => current && { ...current, profile: body.profile }); setSaved(message);
    } catch (e) { setError(e instanceof Error ? e.message : 'Unable to save.'); } finally { setSaving(false); }
  }
  return <div className="request-page account-page"><div className="request-heading"><span className="eyebrow">YOUR ACCOUNT</span><h1>{session ? 'Your account.' : 'Sign in.'}</h1><p>{session ? 'Your details and order requests.' : 'Sign in or create an account to check out and see your orders.'}</p></div>
    {!ready ? <p role="status">Loading…</p> : sessionError ? <p className="request-error" role="alert">{sessionError}</p> : !session ? <AuthPanel /> : !data ? (error ? <p className="request-error" role="alert">{error}</p> : <p role="status">Loading your account…</p>) : <div className="account-layout">
      <section className="account-details"><h2>Details</h2>
        {data.owner && <div className="request-notice"><ShieldCheck size={20} /><p>You are signed in as the owner. <a href="/manage/">Open the owner dashboard →</a></p></div>}
        {data.profile && <form className="commerce-form" onSubmit={event => { event.preventDefault(); const form = new FormData(event.currentTarget); void save({ fullName: String(form.get('fullName')), phone: String(form.get('phone')) }, 'Details saved.'); }}><fieldset disabled={saving}>
          <label>Email<input value={data.email} readOnly /></label>
          <label>Full name<input name="fullName" defaultValue={data.profile.fullName} maxLength={120} required /></label>
          <label>Phone number<input name="phone" type="tel" defaultValue={data.profile.phone} maxLength={40} required onChange={event => { event.currentTarget.value = formatPhoneWhileTyping(event.currentTarget.value); }} onBlur={event => { event.currentTarget.value = formatPhone(event.currentTarget.value); }} /></label>
          <button className="button outline">Save details</button>
        </fieldset></form>}
        {data.profile && <label className="check account-marketing"><input type="checkbox" checked={data.profile.marketingOptIn} disabled={saving} onChange={event => void save({ marketingOptIn: event.target.checked }, event.target.checked ? 'You’re subscribed to Svolta emails.' : 'You’re unsubscribed from Svolta marketing emails.')} /><span>Email me about new compounds, restocks and offers.</span></label>}
        {saved && <p role="status" className="request-fineprint">{saved}</p>}{error && <p className="request-error" role="alert">{error}</p>}
        <button className="text-button" onClick={() => void signOut()}><LogOut size={15} /> Sign out</button>
      </section>
      {!data.owner && <section className="account-orders"><h2>Order requests</h2>{!data.orders.length ? <p>No order requests yet. <a href="/compounds/">Explore the catalog →</a></p> : data.orders.map(order => <article className="managed-order" key={order.id}><div className="managed-order-heading"><div><h3>{order.id}</h3><p>{new Date(order.createdAt).toLocaleString()} · {status(order)}</p></div><b>{money(orderTotalCents(order))}</b></div><ul>{order.items.map(item => <li key={item.productId}>{item.name} · {item.massMg} mg × {item.quantity}</li>)}</ul></article>)}</section>}
    </div>}
  </div>;
}

export function ResetPasswordPage() {
  const { session, ready } = useSession();
  const [done, setDone] = useState(false); const [error, setError] = useState(''); const [busy, setBusy] = useState(false);
  return <div className="request-page account-page"><div className="request-heading"><span className="eyebrow">YOUR ACCOUNT</span><h1>Choose a new password.</h1></div>
    {!ready ? <p role="status">Checking your reset link…</p> : done ? <p>Your password has been updated. <a href="/account/">Go to your account →</a></p> : !session ? <p className="request-error" role="alert">This reset link has expired or was already used. Request a new one from the sign-in page.</p>
    : <form className="commerce-form auth-form" onSubmit={async event => {
      event.preventDefault(); const form = new FormData(event.currentTarget); setError('');
      const password = String(form.get('password'));
      if (password !== String(form.get('confirm'))) { setError('The two passwords do not match.'); return; }
      setBusy(true); try { await setNewPassword(password); setDone(true); } catch (e) { setError(e instanceof Error ? e.message : 'Unable to update the password.'); } finally { setBusy(false); }
    }}><fieldset disabled={busy}><label>New password<input name="password" type="password" autoComplete="new-password" minLength={8} maxLength={72} required /></label><label>Confirm new password<input name="confirm" type="password" autoComplete="new-password" minLength={8} maxLength={72} required /></label><button className="button full">Save new password<ArrowRight size={17} /></button></fieldset>{error && <p className="request-error" role="alert">{error}</p>}</form>}
  </div>;
}
