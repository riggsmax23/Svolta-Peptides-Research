import { z } from 'zod';
import { CheckoutError, publicOrder } from './checkout.mjs';
import { quietly } from './brevo.mjs';
import { emailConfigured, emailDeps } from './email.mjs';

const cents = z.number().int().min(0).max(10000000);
const invoiceSchema = z.object({ shippingCents: cents, taxCents: cents, availabilityConfirmed: z.literal(true), chargesConfirmed: z.literal(true) }).strict();
const usd = cents => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(cents / 100);
export function renderInvoice(order, settings) {
  if (!order.invoice) throw new CheckoutError(409, 'Review and prepare an invoice first.');
  const invoice = order.invoice;
  const recipient = invoice.payment;
  return {
    subject: `Svolta invoice ${invoice.number} — payment instructions`,
    text: `Hi ${order.customer.fullName},\n\nThank you for your order request. Your reviewed invoice and payment instructions are below. No payment was collected on our website.\n\nINVOICE DETAILS\nInvoice: ${invoice.number}\nOrder reference: ${order.id}\n\n${order.items.map(item => `${item.name} · ${item.massMg} mg × ${item.quantity} — ${usd(item.unitPriceCents * item.quantity)}`).join('\n')}\n\nSubtotal: ${usd(order.estimatedSubtotalCents)}\nShipping: ${usd(invoice.shippingCents)}\nTax: ${usd(invoice.taxCents)}\nTOTAL DUE: ${usd(invoice.totalCents)} USD\n\nHOW TO PAY\n1. Open Venmo and find @${recipient.handle}.\n2. Verify that the displayed recipient name is ${recipient.recipientName} and that you are using the business purchase flow. If either detail differs, contact us before paying.\n3. Pay exactly ${usd(invoice.totalCents)} USD.\n4. Include ${invoice.number} / ${order.id} in your payment note. Do not include your address or other personal information.\n\nYour request remains unpaid until we verify receipt. We will email you after verification. If you have already paid, contact us with your order reference rather than paying twice.\n\nIf an item, your details, or the amount needs correcting, reply before sending payment.\n\nQuestions? Reply to this email or contact ${invoice.supportEmail ?? settings.supportEmail}.\n\nThank you,\n${settings.senderName}\n\nFor laboratory research only. Not for human or veterinary use.`,
  };
}
async function orderRow(store, id) {
  const row = (await store.query('SELECT * FROM order_requests WHERE id = ?', [id]))[0];
  if (!row) throw new CheckoutError(404, 'Order not found.');
  return row;
}
export async function prepareInvoice(store, id, input, settings, now = Date.now()) {
  const parsed = invoiceSchema.safeParse(input);
  if (!parsed.success) throw new CheckoutError(400, 'Confirm availability and final charges. Shipping and tax must be nonnegative amounts in cents.');
  const row = await orderRow(store, id);
  if (['sending', 'accepted', 'unknown', 'manual_sent'].includes(row.email_status)) throw new CheckoutError(409, 'This invoice has been sent or delivery needs checking. Contact the customer before making changes.');
  const invoice = {
    number: `INV-${id}`, ...parsed.data,
    totalCents: row.subtotal_cents + parsed.data.shippingCents + parsed.data.taxCents,
    preparedAt: new Date(now).toISOString(),
    payment: { handle: settings.venmoHandle, recipientName: settings.venmoRecipientName },
    senderEmail: settings.senderEmail, supportEmail: settings.supportEmail,
  };
  const updated = await store.query(`UPDATE order_requests SET invoice_json = ?, email_status = 'prepared', email_provider_id = NULL, email_claimed_at = NULL
    WHERE id = ? AND email_status NOT IN ('sending', 'accepted', 'unknown', 'manual_sent') AND COALESCE(invoice_json, '') = COALESCE(?, '') RETURNING *`,
    [JSON.stringify(invoice), id, row.invoice_json]);
  if (!updated.length) throw new CheckoutError(409, 'This invoice changed in another window. Reload it before continuing.');
  return publicOrder(updated[0]);
}
export async function sendInvoice(store, id, settings, env, fetcher = fetch, now = Date.now(), deps = emailDeps) {
  if (!settings.emailEnabled || !emailConfigured(env, settings)) throw new CheckoutError(503, 'Email sending is not connected. Copy the prepared invoice and send it from your business mailbox.');
  const row = await orderRow(store, id);
  const order = publicOrder(row);
  if (!order.invoice) throw new CheckoutError(409, 'Prepare this invoice first.');
  if (['accepted', 'manual_sent'].includes(row.email_status)) return order;
  if (!['prepared', 'failed'].includes(row.email_status)) throw new CheckoutError(409, 'Delivery is in progress or uncertain. Check Mailgun → Send → Logs before sending again.');
  const claimedAt = row.email_claimed_at ?? new Date(now).toISOString();
  const claimed = await store.query("UPDATE order_requests SET email_status = 'sending', email_claimed_at = ? WHERE id = ? AND invoice_json = ? AND email_status IN ('prepared', 'failed') RETURNING id", [claimedAt, id, row.invoice_json]);
  if (!claimed.length) throw new CheckoutError(409, 'Another send is already in progress. Reload this request.');
  const content = renderInvoice(order, settings);
  let messageId;
  try {
    messageId = await deps.sendEmail(env, settings, { to: order.customer.email, name: order.customer.fullName, ...content, tags: ['invoice'] }, fetcher);
  } catch (error) {
    // Only a definite rejection (4xx other than timeout/conflict) is safe to
    // retry. Anything else may have been delivered: never send it twice.
    const status = error?.providerStatus;
    const state = status >= 400 && status < 500 && ![408, 409].includes(status) ? 'failed' : 'unknown';
    await store.query('UPDATE order_requests SET email_status = ? WHERE id = ? AND email_status = ?', [state, id, 'sending']);
    throw new CheckoutError(502, state === 'failed' ? `Mailgun rejected this invoice: ${error?.message ?? 'no reason given'} Fix that, then retry.` : 'Email delivery is uncertain. Check Mailgun → Send → Logs before sending again.');
  }
  if (!messageId) {
    await store.query("UPDATE order_requests SET email_status = 'unknown' WHERE id = ? AND email_status = 'sending'", [id]);
    throw new CheckoutError(502, 'Email acceptance could not be confirmed. Check Mailgun → Send → Logs before sending again.');
  }
  await store.query("UPDATE order_requests SET email_status = 'accepted', email_provider_id = ?, status = 'awaiting_payment' WHERE id = ? AND email_status = 'sending'", [String(messageId), id]);
  const sent = publicOrder(await orderRow(store, id));
  await quietly('invoice order update', () => deps.syncOrder(env, settings, sent, fetcher));
  return sent;
}
export async function markManuallySent(store, id) {
  const changed = await store.query("UPDATE order_requests SET email_status = 'manual_sent', status = 'awaiting_payment' WHERE id = ? AND invoice_json IS NOT NULL AND email_status IN ('prepared', 'failed') RETURNING *", [id]);
  if (!changed.length) throw new CheckoutError(409, 'Prepare an invoice first. Check any uncertain email delivery before recording a manual send.');
  return publicOrder(changed[0]);
}
