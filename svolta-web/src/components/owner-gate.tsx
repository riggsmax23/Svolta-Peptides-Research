'use client';
// The owner dashboard's front door. Step 1: the owner email and password.
// Step 2: a 6-digit code emailed to the owner. Five wrong tries lock owner
// sign-in for an hour. The second step lasts 12 hours in this browser, or
// until "Sign out".
import { useCallback, useEffect, useState } from 'react';
import { LogOut, ShieldCheck } from 'lucide-react';
import { signOut, useSession } from '@/lib/supabase-browser';
import { AuthPanel } from './account';

export type OwnerAuth = Record<string, string>;
type Status = { required: boolean; passed: boolean; configured?: boolean; missing?: string[]; locked?: boolean; codeSent?: boolean; error?: string; code?: string };

async function signOutEverywhere() {
  await fetch('/api/manage/two-step', { method: 'DELETE' }).catch(() => {});
  await signOut();
}

function TwoStep({ auth, status, onPassed, onRefresh }: { auth: OwnerAuth; status: Status; onPassed: () => void; onRefresh: () => void }) {
  const [sent, setSent] = useState<{ email: string; expiresInMinutes: number } | null>(null);
  const [busy, setBusy] = useState(false); const [error, setError] = useState('');
  const [code, setCode] = useState('');
  async function call(body: Record<string, string>) {
    const response = await fetch('/api/manage/two-step', { method: 'POST', headers: { ...auth, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const data = await response.json() as Record<string, unknown> & { error?: string };
    if (!response.ok) { if (response.status === 423) onRefresh(); throw new Error(data.error || 'Something went wrong. Please try again.'); }
    return data;
  }
  async function send() {
    setBusy(true); setError('');
    try { setSent(await call({ action: 'send' }) as unknown as NonNullable<typeof sent>); setCode(''); }
    catch (e) { setError(e instanceof Error ? e.message : 'The code could not be sent.'); } finally { setBusy(false); }
  }
  async function verify(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setBusy(true); setError('');
    try { await call({ action: 'verify', code }); onPassed(); }
    catch (e) { setError(e instanceof Error ? e.message : 'The code could not be checked.'); } finally { setBusy(false); }
  }
  const digits = (value: string) => value.replace(/\D/g, '').slice(0, 6);
  if (status.configured === false) return <div className="manager-auth"><h1>Two-step sign-in isn’t set up yet.</h1>
    <p>The dashboard stays locked until Mailgun email is connected, because the sign-in code is sent by email. These settings are missing:</p>
    <ul className="two-step-missing">{status.missing?.map(name => <li key={name}><code>{name}</code></li>)}</ul></div>;
  if (status.locked) return <div className="manager-auth"><h1>Owner sign-in is locked.</h1>
    <div className="request-error" role="alert"><p>Too many wrong codes were entered, so owner sign-in is locked for up to an hour. We emailed you about it. If that wasn’t you, reset your password with “Forgot your password?”.</p></div>
    <button className="text-button" onClick={onRefresh}>Check again</button></div>;
  return <div className="manager-auth">
    <h1>Confirm it’s you.</h1>
    <p>We’ll email a 6-digit code to your owner email. Five wrong tries lock owner sign-in for an hour.</p>
    {!sent ? <button className="button" onClick={send} disabled={busy}><ShieldCheck size={16} /> {busy ? 'Sending…' : status.codeSent ? 'Send a new code' : 'Email me a code'}</button>
      : <form className="commerce-form two-step-form" onSubmit={verify}><fieldset disabled={busy}>
        <p className="request-fineprint">Sent to {sent.email}. The code expires in {sent.expiresInMinutes} minutes. Check spam if you don’t see it.</p>
        <label>Code from your email<input value={code} onChange={e => setCode(digits(e.target.value))} inputMode="numeric" autoComplete="one-time-code" pattern="\d{6}" maxLength={6} required /></label>
        <button className="button">{busy ? 'Checking…' : 'Open the dashboard'}</button>
        <button type="button" className="text-button" onClick={send}>Send a new code</button>
      </fieldset></form>}
    {error && <p className="request-error" role="alert">{error}</p>}
  </div>;
}

export function OwnerGate({ active, children }: { active: 'orders' | 'customers' | 'email'; children: (auth: OwnerAuth, onDenied: (message: string) => void) => React.ReactNode }) {
  const { session, ready, error: sessionError } = useSession();
  const [denied, setDenied] = useState('');
  const [status, setStatus] = useState<Status | null>(null);
  const token = session?.access_token ?? '';
  const auth: OwnerAuth = token ? { Authorization: `Bearer ${token}` } : {};
  const check = useCallback(async () => {
    if (!token) { setStatus(null); return; }
    try {
      const response = await fetch('/api/manage/two-step', { headers: { Authorization: `Bearer ${token}` } });
      const data = await response.json() as Status;
      setStatus(response.ok ? data : { required: true, passed: false, error: data.error || 'Owner access required.' });
    } catch { setStatus({ required: true, passed: false, error: 'The dashboard could not be reached. Please try again.' }); }
  }, [token]);
  useEffect(() => { void check(); }, [check]);
  const leave = () => { setDenied(''); setStatus(null); void signOutEverywhere(); };
  const open = Boolean(session && status?.passed && !denied);
  return <div className="request-page order-management">
    <div className="owner-bar"><span className="eyebrow">PRIVATE / OWNER DASHBOARD</span>{session && <nav aria-label="Owner dashboard">{open && <><a href="/manage/orders/" aria-current={active === 'orders' ? 'page' : undefined}>Orders</a><a href="/manage/customers/" aria-current={active === 'customers' ? 'page' : undefined}>Customers</a><a href="/manage/email/" aria-current={active === 'email' ? 'page' : undefined}>Email log</a></>}<button className="text-button" onClick={leave}><LogOut size={14} /> Sign out</button></nav>}</div>
    {!ready ? <p role="status">Loading…</p> : sessionError ? <p className="request-error" role="alert">{sessionError}</p> : !session ? <div className="manager-auth">
      <h1>Owner sign in.</h1><p>Sign in with your owner email and password. Next, you’ll confirm with a code sent to your email.</p>
      <AuthPanel owner />
    </div> : !status ? <p role="status">Checking…</p>
    : status.error ? <div className="request-error" role="alert"><p>{status.error}</p><button className="text-button" onClick={leave}>Sign out and try another account</button></div>
    : !status.passed ? <TwoStep auth={auth} status={status} onPassed={() => { setDenied(''); void check(); }} onRefresh={() => void check()} />
    : denied ? <div className="request-error" role="alert"><p>{denied}</p><button className="text-button" onClick={() => { setDenied(''); void check(); }}>Try again</button><button className="text-button" onClick={leave}>Sign out</button></div>
    : children(auth, message => { setDenied(message); void check(); })}
  </div>;
}
