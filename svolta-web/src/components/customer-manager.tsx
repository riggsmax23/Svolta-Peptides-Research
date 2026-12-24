'use client';
import { orderTotalCents } from '@/lib/shipping.mjs';
import { useEffect, useMemo, useState } from 'react';
import { Copy, Download, Mail, RefreshCw, Search } from 'lucide-react';
import { money, type Order } from '@/lib/catalog';
import { OwnerGate, type OwnerAuth } from './owner-gate';

type Customer = {
  id: string; email: string; hasAccount: boolean; fullName: string; phone: string;
  address: { address1: string; address2: string; city: string; region: string; postalCode: string; country: string };
  marketingOptIn: boolean; marketingUpdatedAt: string | null; termsAcceptedAt: string | null; notes: string; createdAt: string;
  orderCount: number; totalRequestedCents: number; firstOrderAt: string | null; lastOrderAt: string | null;
};
const date = (value: string | null) => value ? new Date(value).toLocaleDateString() : '—';
const addressLines = (a: Customer['address']) => [a.address1, a.address2, [a.city, a.region, a.postalCode].filter(Boolean).join(', '), a.country].filter(Boolean);

function CopyButton({ text, label, done = 'Copied' }: { text: string; label: string; done?: string }) {
  const [copied, setCopied] = useState(false);
  return <button type="button" className="button outline small" disabled={!text} onClick={async () => { try { await navigator.clipboard.writeText(text); setCopied(true); setTimeout(() => setCopied(false), 1800); } catch { window.prompt('Copy:', text); } }}><Copy size={14} /> {copied ? done : label}</button>;
}

type EmailStatus = { connected: boolean; missing: string[]; emailEnabled: boolean; sender: string; domain: string; brevoSync: boolean; listId: number | null; webhookUrl: string | null };
// Email (Mailgun) status, plus Brevo syncing when it is turned on.
function EmailPanel({ auth }: { auth: OwnerAuth }) {
  const [status, setStatus] = useState<EmailStatus | null>(null);
  useEffect(() => { void fetch('/api/manage/brevo', { headers: auth, cache: 'no-store' }).then(r => r.ok ? r.json() as Promise<EmailStatus> : null).then(setStatus).catch(() => setStatus(null)); }, [auth.Authorization]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!status) return null;
  return <details className="brevo-panel"><summary>Email (Mailgun) {status.connected && status.emailEnabled ? '· connected' : '· not connected'}</summary>
    <ul>
      <li>{status.connected ? 'MAILGUN_API_KEY is set.' : `Missing: ${status.missing.join(', ')}. Add it, then redeploy.`}</li>
      <li>Emails are sent from <b>{status.sender}</b> through the Mailgun domain <b>{status.domain || '(none)'}</b>. That domain must show as verified in Mailgun → Send → Domains.</li>
      {status.brevoSync && <li>{status.listId ? `Customers who opt in are added to Brevo list #${status.listId}.` : 'Contacts are saved in Brevo without a list.'}</li>}
    </ul>
    {status.webhookUrl && <div><p>So that unsubscribes in Brevo update this list: in Brevo click Settings (bottom left) → Campaigns → Webhooks → Add a new webhook, paste this address, tick “Unsubscribed”, and Save. Keep the address private.</p><CopyButton text={status.webhookUrl} label="Copy webhook address" done="Copied" /></div>}
  </details>;
}

export function CustomerManager() {
  return <OwnerGate active="customers">{(auth, onDenied) => <Customers auth={auth} onDenied={onDenied} />}</OwnerGate>;
}
function Customers({ auth, onDenied }: { auth: OwnerAuth; onDenied: (message: string) => void }) {
  const [customers, setCustomers] = useState<Customer[]>([]); const [busy, setBusy] = useState(true); const [error, setError] = useState('');
  const [query, setQuery] = useState(''); const [marketingOnly, setMarketingOnly] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  async function load() {
    setBusy(true); setError('');
    try {
      const response = await fetch('/api/manage/customers', { headers: auth, cache: 'no-store' });
      const body = await response.json() as { error?: string; customers: Customer[] };
      if (response.status === 403) { onDenied(body.error || 'This account is not the owner account.'); return; }
      if (!response.ok) throw new Error(body.error); setCustomers(body.customers);
    } catch (e) { setError(e instanceof Error ? e.message : 'Unable to load customers.'); } finally { setBusy(false); }
  }
  useEffect(() => { void load(); setSelected(new URLSearchParams(window.location.search).get('id')); }, [auth.Authorization]); // eslint-disable-line react-hooks/exhaustive-deps
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return customers.filter(c => (!marketingOnly || c.marketingOptIn) && (!q || c.fullName.toLowerCase().includes(q) || c.email.includes(q) || c.phone.includes(q)));
  }, [customers, query, marketingOnly]);
  const marketingEmails = customers.filter(c => c.marketingOptIn).map(c => c.email).join(', ');
  async function download(type: 'customers' | 'orders') {
    setError('');
    try {
      const response = await fetch(`/api/manage/export?type=${type}`, { headers: auth, cache: 'no-store' });
      if (!response.ok) throw new Error(((await response.json()) as { error?: string }).error || 'Unable to download.');
      const url = URL.createObjectURL(await response.blob());
      const link = document.createElement('a'); link.href = url; link.download = `svolta-${type}-${new Date().toISOString().slice(0, 10)}.csv`; link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (e) { setError(e instanceof Error ? e.message : 'Unable to download.'); }
  }
  return <>
    <div className="manage-heading"><div><h1>Customers.</h1><p>Everyone with an account, their details and every order. Updated automatically on each order.</p></div><button className="button outline" disabled={busy} onClick={() => void load()}><RefreshCw size={16} /> Refresh</button></div>
    <EmailPanel auth={auth} />
    <div className="crm-tools">
      <label className="crm-search"><Search size={16} /><input type="search" placeholder="Search name, email or phone" value={query} onChange={e => setQuery(e.target.value)} aria-label="Search customers" /></label>
      <label className="check"><input type="checkbox" checked={marketingOnly} onChange={e => setMarketingOnly(e.target.checked)} /><span>Marketing opt-ins only</span></label>
      <CopyButton text={marketingEmails} label={`Copy all marketing emails (${customers.filter(c => c.marketingOptIn).length})`} done="Emails copied" />
      <button type="button" className="button outline small" onClick={() => void download('customers')}><Download size={14} /> Download customers</button>
      <button type="button" className="button outline small" onClick={() => void download('orders')}><Download size={14} /> Download orders</button>
    </div>
    {error && <p className="request-error" role="alert">{error}</p>}{busy && <p role="status">Loading customers…</p>}
    {!busy && !customers.length && <div className="request-empty"><h2>No customers yet.</h2><p>People appear here as soon as they create an account.</p></div>}
    {!!customers.length && <div className="analytics-table crm-table"><table><caption>{shown.length} of {customers.length} customers</caption><thead><tr><th scope="col">Name</th><th scope="col">Email</th><th scope="col">Phone</th><th scope="col">Orders</th><th scope="col">Total requested</th><th scope="col">Last order</th><th scope="col">Marketing</th></tr></thead>
      <tbody>{shown.map(c => <tr key={c.id} className={selected === c.id ? 'selected' : ''}><td><button className="text-button" onClick={() => setSelected(selected === c.id ? null : c.id)} aria-expanded={selected === c.id}>{c.fullName || '(no name)'}</button></td><td>{c.email}</td><td>{c.phone || '—'}</td><td>{c.orderCount}</td><td>{money(c.totalRequestedCents)}</td><td>{date(c.lastOrderAt)}</td><td>{c.marketingOptIn ? 'Yes' : 'No'}</td></tr>)}</tbody></table></div>}
    {selected && <CustomerDetail key={selected} id={selected} auth={auth} onClose={() => setSelected(null)} onNotes={(id, notes) => setCustomers(list => list.map(c => c.id === id ? { ...c, notes } : c))} />}
  </>;
}

function CustomerDetail({ id, auth, onClose, onNotes }: { id: string; auth: OwnerAuth; onClose: () => void; onNotes: (id: string, notes: string) => void }) {
  const [data, setData] = useState<{ customer: Customer; orders: Order[] } | null>(null); const [error, setError] = useState(''); const [saving, setSaving] = useState(false); const [saved, setSaved] = useState(false);
  useEffect(() => {
    let active = true;
    fetch(`/api/manage/customers/${encodeURIComponent(id)}`, { headers: auth, cache: 'no-store' }).then(async r => { const body = await r.json() as { error?: string; customer: Customer; orders: Order[] }; if (!r.ok) throw new Error(body.error); if (active) setData(body); }).catch(e => { if (active) setError(e.message || 'Unable to load this customer.'); });
    return () => { active = false; };
  }, [id]); // eslint-disable-line react-hooks/exhaustive-deps
  if (error) return <p className="request-error" role="alert">{error}</p>;
  if (!data) return <p role="status">Loading customer…</p>;
  const { customer: c, orders } = data;
  return <section className="managed-order crm-detail" aria-label={`Customer ${c.fullName}`}>
    <div className="managed-order-heading"><div><h2>{c.fullName || '(no name)'}</h2><p>{c.id} · customer since {date(c.createdAt)}{c.termsAcceptedAt && <> · accepted terms {date(c.termsAcceptedAt)}</>}</p></div><button className="text-button" onClick={onClose}>Close</button></div>
    <div className="managed-order-details"><div><h3>Contact</h3><p><a href={`mailto:${c.email}`}>{c.email}</a><br />{c.phone ? <a href={`tel:${c.phone.replace(/[^\d+]/g, '')}`}>{c.phone}</a> : 'No phone'}</p>
      <div className="account-links"><CopyButton text={c.email} label="Copy email" /><CopyButton text={[c.fullName, c.email, c.phone, ...addressLines(c.address)].filter(Boolean).join('\n')} label="Copy all details" /><a className="button outline small" href={`mailto:${c.email}`}><Mail size={14} /> Email</a></div>
      <p>Marketing emails: <strong>{c.marketingOptIn ? 'Yes' : 'No'}</strong>{c.marketingUpdatedAt && <> (since {date(c.marketingUpdatedAt)})</>}</p></div>
      <div><h3>Latest shipping address</h3>{addressLines(c.address).length ? <address>{addressLines(c.address).map(line => <span key={line}>{line}<br /></span>)}</address> : <p>No orders yet.</p>}<p>{c.orderCount} order{c.orderCount === 1 ? '' : 's'} · {money(c.totalRequestedCents)} requested</p></div></div>
    <form className="commerce-form crm-notes" onSubmit={async event => {
      event.preventDefault(); setSaving(true); setSaved(false); setError('');
      const notes = String(new FormData(event.currentTarget).get('notes') ?? '');
      try { const r = await fetch(`/api/manage/customers/${encodeURIComponent(id)}`, { method: 'PATCH', headers: { ...auth, 'Content-Type': 'application/json' }, body: JSON.stringify({ notes }) }); const body = await r.json() as { error?: string }; if (!r.ok) throw new Error(body.error); onNotes(id, notes); setSaved(true); }
      catch (e) { setError(e instanceof Error ? e.message : 'Unable to save notes.'); } finally { setSaving(false); }
    }}><label>Private notes<textarea name="notes" defaultValue={c.notes} rows={3} maxLength={5000} /></label><button className="button outline small" disabled={saving}>{saved ? 'Notes saved' : 'Save notes'}</button></form>
    <h3>Orders</h3>{!orders.length ? <p>No orders yet.</p> : <div className="analytics-table"><table><thead><tr><th scope="col">Order</th><th scope="col">Date</th><th scope="col">Items</th><th scope="col">Shipped to</th><th scope="col">Amount</th><th scope="col">Status</th></tr></thead><tbody>{orders.map(o => <tr key={o.id}><td>{o.id}</td><td>{date(o.createdAt)}</td><td>{o.items.map(i => <span key={i.productId}>{i.name} {i.massMg} mg × {i.quantity}<br /></span>)}</td><td>{[o.customer.address1, o.customer.city, o.customer.region].filter(Boolean).join(', ')}</td><td>{money(orderTotalCents(o))}{o.invoice ? '' : ' est.'}</td><td>{o.status.replaceAll('_', ' ')}</td></tr>)}</tbody></table></div>}
  </section>;
}
