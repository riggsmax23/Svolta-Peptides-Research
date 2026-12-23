'use client';
import { useEffect, useMemo, useState } from 'react';
import { RefreshCw, Search } from 'lucide-react';
import { OwnerGate, type OwnerAuth } from './owner-gate';

type EmailEvent = { id: string; at: string | null; event: string; label: string; failed: boolean; recipient: string; subject: string; tags: string[]; detail: string };
const tagLabel: Record<string, string> = { 'order-confirmation': 'Order confirmation', invoice: 'Invoice', 'password-reset': 'Password reset', 'owner-sign-in': 'Owner sign-in code' };
const when = (value: string | null) => value ? new Date(value).toLocaleString() : '—';

export function EmailLog() {
  return <OwnerGate active="email">{(auth, onDenied) => <Log auth={auth} onDenied={onDenied} />}</OwnerGate>;
}
function Log({ auth, onDenied }: { auth: OwnerAuth; onDenied: (message: string) => void }) {
  const [events, setEvents] = useState<EmailEvent[]>([]);
  const [busy, setBusy] = useState(false); const [error, setError] = useState('');
  const [query, setQuery] = useState(''); const [problemsOnly, setProblemsOnly] = useState(false);
  async function load() {
    setBusy(true); setError('');
    try {
      const response = await fetch('/api/manage/email-log', { headers: auth, cache: 'no-store' });
      const body = await response.json() as { events?: EmailEvent[]; error?: string };
      if (response.status === 401 || response.status === 403) { onDenied(body.error || 'Please sign in again.'); return; }
      if (!response.ok) throw new Error(body.error || 'The email log could not be loaded.');
      setEvents(body.events ?? []);
    } catch (e) { setError(e instanceof Error ? e.message : 'The email log could not be loaded.'); } finally { setBusy(false); }
  }
  useEffect(() => { void load(); }, [auth.Authorization]); // eslint-disable-line react-hooks/exhaustive-deps
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return events.filter(e => (!problemsOnly || e.failed || e.event === 'complained') && (!q || e.recipient.toLowerCase().includes(q) || e.subject.toLowerCase().includes(q)));
  }, [events, query, problemsOnly]);
  return <>
    <div className="manage-heading"><div><h1>Email log.</h1><p>The latest emails the site sent through Mailgun and what happened to each one.</p></div><button className="button outline" disabled={busy} onClick={() => void load()}><RefreshCw size={16} /> {busy ? 'Loading…' : 'Refresh'}</button></div>
    <div className="crm-tools">
      <label className="crm-search"><Search size={16} /><input type="search" placeholder="Search email or subject" value={query} onChange={e => setQuery(e.target.value)} aria-label="Search the email log" /></label>
      <label className="check"><input type="checkbox" checked={problemsOnly} onChange={e => setProblemsOnly(e.target.checked)} /><span>Problems only</span></label>
    </div>
    {error && <div className="request-error" role="alert"><p>{error}</p></div>}
    {!error && !busy && !events.length && <p>No emails yet.</p>}
    {!!events.length && <div className="analytics-table crm-table"><table><caption>{shown.length} of {events.length} recent events</caption>
      <thead><tr><th scope="col">When</th><th scope="col">Status</th><th scope="col">To</th><th scope="col">Email</th><th scope="col">Details</th></tr></thead>
      <tbody>{shown.map((e, i) => <tr key={e.id || i}><td>{when(e.at)}</td><td>{e.failed ? <b>{e.label}</b> : e.label}</td><td>{e.recipient}</td><td>{e.tags.map(t => tagLabel[t]).find(Boolean) ?? e.subject}</td><td>{e.detail || '—'}</td></tr>)}</tbody></table></div>}
  </>;
}
