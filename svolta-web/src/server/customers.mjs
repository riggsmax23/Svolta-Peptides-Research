// Customer records (the owner's CRM). One row per customer, matched by
// lowercased email and linked to their Supabase account. No payment details.
import { randomBytes } from 'node:crypto';
import { z } from 'zod';
import { CheckoutError, phoneSchema, publicOrder } from './checkout.mjs';
import { formatPhone } from '../lib/phone.mjs';

const clean = s => !/[\u0000-\u001f\u007f]/.test(s);
export const nameSchema = z.string().trim().min(1).max(120).refine(clean, 'Invalid text');
export const emailSchema = z.string().trim().email().max(254).transform(s => s.toLowerCase());
export const signupSchema = z.object({
  email: emailSchema,
  // Supabase stores bcrypt hashes, which use at most 72 bytes.
  password: z.string().min(8).max(72),
  fullName: nameSchema,
  phone: phoneSchema,
  termsAccepted: z.literal(true),
  marketingOptIn: z.boolean(),
  website: z.literal('').optional(),
}).strict();
export const profileSchema = z.object({
  fullName: nameSchema.optional(),
  phone: phoneSchema.optional(),
  marketingOptIn: z.boolean().optional(),
}).strict();

const newCustomerId = () => `CU-${randomBytes(6).toString('hex').toUpperCase()}`;
const boolean = value => value === true || value === 1 || value === '1' || value === 't';

export function publicCustomer(row) {
  return {
    id: row.id, email: row.email, hasAccount: Boolean(row.auth_user_id),
    fullName: row.full_name, phone: formatPhone(row.phone),
    address: { address1: row.address1, address2: row.address2, city: row.city, region: row.region, postalCode: row.postal_code, country: row.country },
    marketingOptIn: boolean(row.marketing_opt_in), marketingUpdatedAt: row.marketing_updated_at,
    termsAcceptedAt: row.terms_accepted_at, termsVersion: row.terms_version,
    notes: row.notes, createdAt: row.created_at, updatedAt: row.updated_at,
    orderCount: Number(row.order_count ?? 0), totalRequestedCents: Number(row.total_cents ?? 0),
    firstOrderAt: row.first_order_at ?? null, lastOrderAt: row.last_order_at ?? null,
  };
}

// Creates the customer row for a new account, or links an existing row that
// has the same email. Signup always records terms acceptance and the
// marketing choice with a timestamp.
export async function saveAccountCustomer(store, user, profile, termsVersion, now = new Date()) {
  const at = now.toISOString(); const email = user.email.toLowerCase();
  await store.query(`INSERT INTO customers (id, email, auth_user_id, full_name, phone, marketing_opt_in, marketing_updated_at, terms_accepted_at, terms_version, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(email) DO NOTHING`,
    [newCustomerId(), email, user.id, profile.fullName, profile.phone, profile.marketingOptIn ? 1 : 0, at, at, termsVersion, at, at]);
  const rows = await store.query(`UPDATE customers SET auth_user_id = ?, full_name = ?, phone = ?, marketing_opt_in = ?, marketing_updated_at = ?, terms_accepted_at = ?, terms_version = ?, updated_at = ?
    WHERE email = ? RETURNING *`,
    [user.id, profile.fullName, profile.phone, profile.marketingOptIn ? 1 : 0, at, at, termsVersion, at, email]);
  return rows[0];
}
// The customer row for a signed-in user. Users created by hand in Supabase
// (such as a test account) get a row from their account details on first use.
export async function customerForUser(store, user, now = new Date()) {
  const row = (await store.query('SELECT * FROM customers WHERE auth_user_id = ?', [user.id]))[0];
  if (row) return row;
  const at = now.toISOString(); const email = user.email.toLowerCase();
  const meta = user.user_metadata ?? {};
  // Signup saves the marketing choice and terms version on the account too, so
  // they survive even if the customer row could not be written at signup.
  const marketing = meta.marketing_opt_in === true ? 1 : 0;
  const terms = typeof meta.terms_version === 'string' ? meta.terms_version.slice(0, 40) : null;
  await store.query(`INSERT INTO customers (id, email, auth_user_id, full_name, phone, marketing_opt_in, marketing_updated_at, terms_accepted_at, terms_version, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(email) DO NOTHING`,
    [newCustomerId(), email, user.id, typeof meta.full_name === 'string' ? meta.full_name.slice(0, 120) : '', typeof meta.phone === 'string' ? formatPhone(meta.phone.slice(0, 40)) : '', marketing, at, terms ? (user.created_at ?? at) : null, terms, at, at]);
  const linked = await store.query('UPDATE customers SET auth_user_id = ? WHERE email = ? RETURNING *', [user.id, email]);
  if (!linked[0]) throw new Error('Customer record unavailable');
  return linked[0];
}
// Every order refreshes the customer's latest name, phone and address. The
// order keeps its own snapshot, so earlier orders still show where they shipped.
export async function updateCustomerFromOrder(store, customerId, customer, now = new Date()) {
  await store.query(`UPDATE customers SET full_name = ?, phone = ?, address1 = ?, address2 = ?, city = ?, region = ?, postal_code = ?, country = ?, updated_at = ? WHERE id = ?`,
    [customer.fullName, customer.phone, customer.address1, customer.address2, customer.city, customer.region, customer.postalCode, customer.country, now.toISOString(), customerId]);
}
export async function updateProfile(store, customerId, input, now = new Date()) {
  const parsed = profileSchema.safeParse(input);
  if (!parsed.success) throw new CheckoutError(400, 'Check your name and phone number.');
  const at = now.toISOString(); const { fullName, phone, marketingOptIn } = parsed.data;
  if (fullName !== undefined) await store.query('UPDATE customers SET full_name = ?, updated_at = ? WHERE id = ?', [fullName, at, customerId]);
  if (phone !== undefined) await store.query('UPDATE customers SET phone = ?, updated_at = ? WHERE id = ?', [phone, at, customerId]);
  if (marketingOptIn !== undefined) await store.query('UPDATE customers SET marketing_opt_in = ?, marketing_updated_at = ?, updated_at = ? WHERE id = ? AND marketing_opt_in <> ?', [marketingOptIn ? 1 : 0, at, at, customerId, marketingOptIn ? 1 : 0]);
  return (await store.query('SELECT * FROM customers WHERE id = ?', [customerId]))[0];
}

const SUMMARY = `SELECT c.*, CAST(COUNT(o.id) AS INTEGER) AS order_count, CAST(COALESCE(SUM(o.subtotal_cents + COALESCE(o.estimated_shipping_cents, 0)), 0) AS INTEGER) AS total_cents,
  MIN(o.created_at) AS first_order_at, MAX(o.created_at) AS last_order_at
  FROM customers c LEFT JOIN order_requests o ON o.customer_id = c.id`;
export async function listCustomers(store) {
  const rows = await store.query(`${SUMMARY} GROUP BY c.id ORDER BY COALESCE(MAX(o.created_at), c.created_at) DESC LIMIT 5000`);
  return rows.map(publicCustomer);
}
export async function customerWithOrders(store, id) {
  const row = (await store.query(`${SUMMARY} WHERE c.id = ? GROUP BY c.id`, [id]))[0];
  if (!row) throw new CheckoutError(404, 'Customer not found.');
  const orders = await store.query('SELECT * FROM order_requests WHERE customer_id = ? ORDER BY created_at DESC LIMIT 500', [id]);
  return { customer: publicCustomer(row), orders: orders.map(publicOrder) };
}
export async function saveNotes(store, id, notes, now = new Date()) {
  if (typeof notes !== 'string' || notes.length > 5000) throw new CheckoutError(400, 'Notes must be under 5,000 characters.');
  const rows = await store.query('UPDATE customers SET notes = ?, updated_at = ? WHERE id = ? RETURNING id', [notes, now.toISOString(), id]);
  if (!rows.length) throw new CheckoutError(404, 'Customer not found.');
}

// Spreadsheet export. Cells that a spreadsheet would run as a formula are
// prefixed with an apostrophe.
const cell = value => {
  let text = value === null || value === undefined ? '' : String(value);
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[",\n\r]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
};
export const toCsv = (header, rows) => [header, ...rows].map(row => row.map(cell).join(',')).join('\r\n') + '\r\n';
const dollars = cents => (Number(cents) / 100).toFixed(2);
export async function customersCsv(store) {
  const customers = await listCustomers(store);
  return toCsv(['Customer ID', 'Name', 'Email', 'Phone', 'Address 1', 'Address 2', 'City', 'State/Region', 'Postal code', 'Country', 'Marketing opt-in', 'Marketing updated', 'Orders', 'Total requested (USD)', 'First order', 'Last order', 'Account created', 'Notes'],
    customers.map(c => [c.id, c.fullName, c.email, c.phone, c.address.address1, c.address.address2, c.address.city, c.address.region, c.address.postalCode, c.address.country, c.marketingOptIn ? 'Yes' : 'No', c.marketingUpdatedAt, c.orderCount, dollars(c.totalRequestedCents), c.firstOrderAt, c.lastOrderAt, c.createdAt, c.notes]));
}
export async function ordersCsv(store) {
  const rows = await store.query('SELECT o.*, c.id AS crm_id FROM order_requests o LEFT JOIN customers c ON c.id = o.customer_id ORDER BY o.created_at DESC LIMIT 20000');
  return toCsv(['Order ID', 'Created', 'Status', 'Customer ID', 'Name', 'Email', 'Phone', 'Ship to', 'Items', 'Subtotal (USD)', 'Estimated shipping (USD)', 'Invoice total (USD)', 'Invoice email'],
    rows.map(row => { const order = publicOrder(row); const c = order.customer; return [order.id, order.createdAt, order.status, row.crm_id, c.fullName, c.email, c.phone ?? '', [c.address1, c.address2, c.city, c.region, c.postalCode, c.country].filter(Boolean).join(', '), order.items.map(i => `${i.name} ${i.massMg}mg x${i.quantity}`).join('; '), dollars(order.estimatedSubtotalCents), order.estimatedShippingCents === null ? '' : dollars(order.estimatedShippingCents), order.invoice ? dollars(order.invoice.totalCents) : '', order.emailStatus]; }));
}
// A contact unsubscribed in Brevo (for example from a campaign's link).
export async function marketingOptOutByEmail(store, email, now = new Date()) {
  const at = now.toISOString();
  const rows = await store.query('UPDATE customers SET marketing_opt_in = 0, marketing_updated_at = ?, updated_at = ? WHERE email = ? AND marketing_opt_in <> 0 RETURNING id', [at, at, String(email).trim().toLowerCase()]);
  return rows.length;
}
