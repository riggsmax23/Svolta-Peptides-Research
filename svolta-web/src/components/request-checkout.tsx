'use client';
import { useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { ArrowRight, Check, CreditCard, Mail, ShieldCheck, Trash2 } from 'lucide-react';
import { useCart } from './cart-provider';
import { money } from '@/lib/catalog';
import settings from '@/data/checkout.json';
import type { Order } from '@/lib/catalog';
import { orderTotalCents, shippingEstimate } from '@/lib/shipping.mjs';
import { formatPhone, formatPhoneWhileTyping } from '@/lib/phone.mjs';
import { authHeaders, useSession } from '@/lib/supabase-browser';
import { PageHead } from './page-head';
import { AuthPanel, loadAccount, type Profile } from './account';

function Progress({ step }: { step: number }) {
  return <ol className="checkout-progress" aria-label="Order progress">{['Your cart', 'Your details', 'Request received'].map((label, index) => <li key={label} className={index + 1 <= step ? 'active' : ''} aria-current={index + 1 === step ? 'step' : undefined}><span>{index + 1 < step ? <Check size={13} /> : index + 1}</span>{label}</li>)}</ol>;
}
function EmptyCart() {
  return <div className="request-empty"><h2>Your cart is empty</h2><a href="/compounds/" className="button">Shop compounds</a></div>;
}
// The shipping rate appears only in checkout (owner request). The cart shows the
// free-shipping offer instead, and a Shipping row once the order qualifies.
function Summary({ action, inCheckout = false }: { action?: React.ReactNode; inCheckout?: boolean }) {
  const { items, products } = useCart();
  const lines = items.flatMap(item => { const product = products.find(p => p.id === item.productId); return product ? [{ ...item, product }] : []; });
  const subtotal = lines.reduce((n, i) => n + i.product.priceCents * i.quantity, 0);
  const shipping = shippingEstimate(subtotal, settings.shipping);
  const { freeOverCents } = settings.shipping;
  return <aside className="order-summary request-summary"><h2>Order summary</h2>
    {lines.map(({ product, quantity }) => <div className="summary-line" key={product.id}><div>{product.name}<small>{product.massMg} mg · Quantity {quantity}</small></div><b>{money(product.priceCents * quantity)}</b></div>)}
    <dl>{shipping === null ? <><div className="summary-total"><dt>Estimated subtotal</dt><dd>{money(subtotal)}</dd></div><div><dt>Shipping &amp; tax</dt><dd>On your invoice</dd></div></> : !inCheckout ? <><div className="summary-total"><dt>Subtotal</dt><dd>{money(subtotal)}</dd></div>{shipping === 0 && <div><dt>Shipping</dt><dd>Free</dd></div>}</> : <><div><dt>Subtotal</dt><dd>{money(subtotal)}</dd></div><div><dt>Shipping</dt><dd>{shipping === 0 ? 'Free' : money(shipping)}</dd></div><div className="summary-total"><dt>Estimated total</dt><dd>{money(subtotal + shipping)}</dd></div><div><dt>Tax</dt><dd>On your invoice, if any</dd></div></>}<div><dt>Payment collected today</dt><dd>{money(0)}</dd></div></dl>
    {!inCheckout && shipping !== null && shipping > 0 && <p className="free-shipping-note">Add {money(freeOverCents - subtotal + 1)} for free shipping.</p>}
    <p className="request-fineprint">Your invoice confirms availability and the final amount. Nothing is reserved until then.</p>{action}
  </aside>;
}
export function CartPage() {
  const cart = useCart();
  return <div className="page"><PageHead title="Your cart"><Progress step={1} /></PageHead><div className="request-page">
    {!cart.ready ? <p role="status">Loading your cart…</p> : !cart.items.length ? <EmptyCart /> : <div className="checkout-layout"><div>
      {cart.items.map(item => { const p = cart.products.find(p => p.id === item.productId); return p && <article className="cart-line request-cart-line" key={p.id}><div className="cart-description"><h2><a href={`/compounds/${p.slug}/`}>{p.name}</a></h2><p>{p.massMg} mg · {money(p.priceCents)} each</p><div className="cart-controls"><label>Quantity<input type="number" aria-label={`Quantity for ${p.name}, ${p.massMg} mg`} min={1} max={20} value={item.quantity} onChange={e => cart.setQuantity(p.id, Number(e.target.value))} /></label><button className="text-button remove-item" onClick={() => cart.setQuantity(p.id, 0)} aria-label={`Remove ${p.name}, ${p.massMg} mg`}><Trash2 size={15} /> Remove</button></div></div><b>{money(p.priceCents * item.quantity)}</b></article>; })}
      <a href="/compounds/" className="page-link">Continue shopping</a>
    </div><Summary action={<a className="button full" href="/checkout/">Continue to checkout <ArrowRight size={17} /></a>} /></div>}
    <p className="page-note">For laboratory research only. Not for human or veterinary use.</p>
  </div></div>;
}
const SESSION_KEY = 'svolta-pending-request-key';
export function CheckoutPage() {
  const cart = useCart();
  const auth = useSession();
  const [profile, setProfile] = useState<Profile | null>(null); const [accountEmail, setAccountEmail] = useState('');
  useEffect(() => {
    if (!auth.session) { setProfile(null); setAccountEmail(''); return; }
    let active = true;
    loadAccount().then(data => { if (active) { setProfile(data.profile); setAccountEmail(data.email); } }).catch(() => { if (active) setAccountEmail(auth.session?.user.email ?? ''); });
    return () => { active = false; };
  }, [auth.session]);
  const needsAccount = Boolean(auth.config?.requireAccount && !auth.session);
  const [ready, setReady] = useState(false); const [error, setError] = useState(''); const [saving, setSaving] = useState(false);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let active = true; setReady(false);
    fetch('/api/order-session', { cache: 'no-store' }).then(async response => { const body = await response.json() as { error?: string }; if (!response.ok) throw new Error(body.error); if (active) { setReady(true); setError(''); } }).catch(error => { if (active) setError(error.message || 'Unable to connect to checkout. Please retry.'); });
    return () => { active = false; };
  }, [retry]);
  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); if (saving || !ready) return;
    setSaving(true); setError(''); const form = new FormData(event.currentTarget);
    try {
      let idempotencyKey = sessionStorage.getItem(SESSION_KEY);
      if (!idempotencyKey) { idempotencyKey = crypto.randomUUID(); sessionStorage.setItem(SESSION_KEY, idempotencyKey); }
      const customer = Object.fromEntries(['fullName', 'email', 'phone', 'address1', 'address2', 'city', 'region', 'postalCode', 'country'].map(key => [key, String(form.get(key) ?? '')]));
      const response = await fetch('/api/orders', { method: 'POST', headers: { ...await authHeaders(), 'Content-Type': 'application/json' }, body: JSON.stringify({ idempotencyKey, customer, items: cart.items, ageConfirmed: form.get('age') === 'on', researchConfirmed: form.get('research') === 'on', invoiceConfirmed: form.get('invoice') === 'on', termsConfirmed: form.get('terms') === 'on', website: form.get('website') ?? '' }) });
      const body = await response.json() as { error?: string; order: Order }; if (!response.ok) throw new Error(body.error || 'Unable to save your request.');
      sessionStorage.removeItem(SESSION_KEY); cart.clear();
      window.dispatchEvent(new Event('svolta-request-saved'));
      window.location.assign(`/checkout/complete/?order=${encodeURIComponent(body.order.id)}`);
    } catch (error) { setError(error instanceof Error ? error.message : 'We could not confirm your request. Please retry using the same details.'); setSaving(false); }
  }
  return <div className="page"><PageHead title="Checkout" intro="Send your request now. We’ll email an invoice to pay."><Progress step={2} /></PageHead><div className="request-page">
    {!cart.ready || !auth.ready ? <p role="status">Loading your cart…</p> : !cart.items.length ? <EmptyCart /> : <div className="checkout-layout"><div>
      {needsAccount ? <AuthPanel initial="signup" intro={<div className="request-notice"><ShieldCheck size={20} /><p>Sign in or create an account to finish checkout. Your cart is saved while you do.</p></div>} /> :
      <form className="commerce-form request-form" onSubmit={submit} key={profile?.id ?? accountEmail}>
        <fieldset disabled={saving}><legend>Contact information</legend><div className="request-field-grid">
          <label className="span-two">Full name<input name="fullName" autoComplete="name" maxLength={120} required defaultValue={profile?.fullName} /></label>
          <label className="span-two">Email address<input name="email" type="email" autoComplete="email" maxLength={254} required readOnly={Boolean(accountEmail)} defaultValue={accountEmail || undefined} /><small>{accountEmail ? <>Your account email. Your invoice and order updates will go here. <a href="/account/">Manage account</a></> : 'Your invoice and order updates will go here.'}</small></label>
          <label className="span-two">Phone number<input name="phone" type="tel" autoComplete="tel" maxLength={40} required defaultValue={profile?.phone} placeholder="(801)-555-0100" onChange={event => { event.currentTarget.value = formatPhoneWhileTyping(event.currentTarget.value); }} onBlur={event => { event.currentTarget.value = formatPhone(event.currentTarget.value); }} /></label>
        </div></fieldset>
        <fieldset disabled={saving}><legend>Shipping address</legend><div className="request-field-grid">
          <label className="span-two">Street address<input name="address1" defaultValue={profile?.address.address1} autoComplete="address-line1" maxLength={160} required /></label>
          <label className="span-two">Apartment, suite, etc. <span className="optional">(optional)</span><input name="address2" defaultValue={profile?.address.address2} autoComplete="address-line2" maxLength={160} /></label>
          <label>City<input name="city" defaultValue={profile?.address.city} autoComplete="address-level2" maxLength={100} required /></label>
          <label>State / province / region<input name="region" defaultValue={profile?.address.region} autoComplete="address-level1" maxLength={160} /></label>
          <label>Postal code<input name="postalCode" defaultValue={profile?.address.postalCode} autoComplete="postal-code" maxLength={160} /></label>
          <label>Country<input name="country" defaultValue={profile?.address.country} autoComplete="country-name" maxLength={80} required /></label>
        </div></fieldset>
        <fieldset className="request-agreements" disabled={saving}><legend>Review &amp; confirm</legend>
          <label className="check"><input type="checkbox" name="age" required /><span>I confirm that I am 21 years of age or older.</span></label>
          <label className="check"><input type="checkbox" name="research" required /><span>I acknowledge that these materials are for laboratory research only and are not for human or veterinary use.</span></label>
          <label className="check"><input type="checkbox" name="invoice" required /><span>I understand that this submits an unpaid order request, subject to review. I will wait for the invoice and pay separately through Venmo.</span></label>
          <label className="check"><input type="checkbox" name="terms" required /><span>I agree to the <a href="/terms/" target="_blank">Terms of use</a> and <a href="/privacy/" target="_blank">Privacy policy</a>.</span></label>
        </fieldset>
        <div className="request-honeypot" aria-hidden="true"><label>Website<input name="website" tabIndex={-1} autoComplete="off" /></label></div>
        <p className="request-fineprint">We save your contact and shipping details to your account to fulfill your request. <a href="/privacy/">Privacy details</a></p>
        {error && <div className="request-error" role="alert"><p>{error}</p>{!ready && <button type="button" className="text-button" onClick={() => setRetry(n => n + 1)}>Reconnect to checkout</button>}<a href={`mailto:${settings.supportEmail}`}>Contact Svolta</a></div>}
        <button className="button full complete-order" disabled={!ready || saving}>{saving ? 'Saving your request…' : !ready ? 'Connecting to checkout…' : 'Complete Order'}<ArrowRight size={18} /></button>
        <p className="complete-caption">No payment is collected today.</p>
      </form>}
    </div><Summary inCheckout /></div>}
  </div></div>;
}
export function OrderComplete() {
  const params = useSearchParams(); const id = params.get('order');
  const [order, setOrder] = useState<Order | null>(null); const [error, setError] = useState('');
  useEffect(() => {
    if (!id) { setError('No order reference was supplied.'); return; }
    let active = true;
    authHeaders().then(headers => fetch(`/api/orders/${encodeURIComponent(id)}`, { headers, cache: 'no-store' })).then(async response => { const body = await response.json() as { error?: string; order: Order }; if (!response.ok) throw new Error(body.error); if (active) setOrder(body.order); }).catch(error => { if (active) setError(error.message || 'Unable to load your request.'); });
    return () => { active = false; };
  }, [id]);
  return <div className="page"><PageHead title={error ? 'Let’s find your request' : 'Request received'} intro={order && <>Thank you, {order.customer.fullName.split(' ')[0]}. Order <strong className="order-id">{order.id}</strong> is saved.</>}><Progress step={3} /></PageHead><div className="request-page complete-page">{error ? <div className="request-empty"><p role="alert">{error}</p><a className="button" href={`mailto:${settings.supportEmail}`}>Contact Svolta</a></div> : !order ? <p role="status">Loading your saved request…</p> : <>
    <div className="confirmation-layout"><section className="next-steps"><div className="next-steps-heading"><span className="unpaid-badge">Unpaid, {order.status === 'awaiting_payment' ? 'awaiting payment' : 'awaiting invoice'}</span><h2>What happens next</h2></div><ol className="invoice-steps">
      <li><div><Mail size={22} /><h3>Watch your inbox</h3><p>We’ll review your request and email an itemized invoice to <strong>{order.customer.email}</strong> from <strong>{order.invoice?.senderEmail ?? settings.senderEmail}</strong>. It confirms availability and the final amount. Please wait for it before paying, and check your spam folder.</p></div></li>
      <li><div><CreditCard size={22} /><h3>Pay separately with Venmo</h3><p>Verify <strong>@{order.invoice?.payment.handle ?? settings.venmoHandle}</strong> and the displayed name <strong>{order.invoice?.payment.recipientName ?? settings.venmoRecipientName}</strong> before you pay, and put the invoice and order numbers in the payment note.</p></div></li>
      <li><div><ShieldCheck size={22} /><h3>We verify your payment</h3><p>We’ll email you once it’s confirmed. If you have already paid, contact us instead of paying again.</p></div></li>
    </ol><div className="confirmation-help"><h3>Need to change something?</h3><p>Email us with your order reference before paying.</p><a href={`mailto:${settings.supportEmail}?subject=${encodeURIComponent(`Order request ${order.id}`)}`}>{settings.supportEmail}</a></div></section>
    <aside className="order-summary"><h2>Order summary</h2>{order.items.map(item => <div className="summary-line" key={item.productId}><div>{item.name}<small>{item.massMg} mg × {item.quantity}</small></div><b>{money(item.unitPriceCents * item.quantity)}</b></div>)}<dl><div><dt>Subtotal</dt><dd>{money(order.estimatedSubtotalCents)}</dd></div><div><dt>Shipping</dt><dd>{order.estimatedShippingCents === null ? 'On your invoice' : order.estimatedShippingCents === 0 ? 'Free' : money(order.estimatedShippingCents)}</dd></div><div className="summary-total"><dt>Estimated total</dt><dd>{money(orderTotalCents(order))}</dd></div><div><dt>Payment collected</dt><dd>{money(0)}</dd></div></dl><p className="request-fineprint">Your invoice confirms the final amount.</p><div className="saved-details"><h3>Delivery</h3><address>{order.customer.fullName}<br />{order.customer.email}<br />{order.customer.address1}<br />{order.customer.address2 && <>{order.customer.address2}<br /></>}{[order.customer.city, order.customer.region, order.customer.postalCode].filter(Boolean).join(', ')}<br />{order.customer.country}</address></div><a className="button full" href="/compounds/">Keep shopping <ArrowRight size={16} /></a></aside>
    </div></>}
  </div></div>;
}
