'use client';
// The owner dashboard's front door. Signing in once with the owner account
// keeps this browser signed in until "Sign out" is pressed.
import { useState } from 'react';
import { LogOut } from 'lucide-react';
import { signOut, useSession } from '@/lib/supabase-browser';
import { AuthPanel } from './account';

export type OwnerAuth = Record<string, string>;
export function OwnerGate({ active, children }: { active: 'orders' | 'customers'; children: (auth: OwnerAuth, onDenied: (message: string) => void) => React.ReactNode }) {
  const { session, ready, error: sessionError } = useSession();
  const [key, setKey] = useState(''); const [activeKey, setActiveKey] = useState('');
  const [denied, setDenied] = useState('');
  const auth: OwnerAuth = activeKey ? { Authorization: `Bearer ${activeKey}` } : session ? { Authorization: `Bearer ${session.access_token}` } : {};
  const signedIn = Boolean(activeKey || session);
  return <div className="request-page order-management">
    <div className="owner-bar"><span className="eyebrow">PRIVATE / OWNER DASHBOARD</span>{signedIn && <nav aria-label="Owner dashboard"><a href="/manage/orders/" aria-current={active === 'orders' ? 'page' : undefined}>Orders</a><a href="/manage/customers/" aria-current={active === 'customers' ? 'page' : undefined}>Customers</a><button className="text-button" onClick={() => { setActiveKey(''); setDenied(''); void signOut(); }}><LogOut size={14} /> Sign out</button></nav>}</div>
    {!ready ? <p role="status">Loading…</p> : sessionError && !activeKey ? <p className="request-error" role="alert">{sessionError}</p> : !signedIn ? <div className="manager-auth">
      <h1>Owner sign in.</h1><p>Sign in with your owner email and password. This browser stays signed in until you press Sign out, so you can bookmark this page.</p>
      <AuthPanel owner />
      <details className="key-fallback"><summary>Use a management key instead</summary><form className="commerce-form" onSubmit={e => { e.preventDefault(); setActiveKey(key); setKey(''); }}><label>Management key<input type="password" value={key} onChange={e => setKey(e.target.value)} autoComplete="off" required /></label><button className="button outline">Open with key</button><p className="request-fineprint">Only works if ORDER_ADMIN_KEY is set in Vercel. The key stays in this tab’s memory only.</p></form></details>
    </div> : denied ? <div className="request-error" role="alert"><p>{denied}</p><button className="text-button" onClick={() => { setActiveKey(''); setDenied(''); void signOut(); }}>Sign out and try another account</button></div>
    : children(auth, setDenied)}
  </div>;
}
