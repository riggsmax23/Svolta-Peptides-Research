import { sqliteTable, text, integer, uniqueIndex, index } from 'drizzle-orm/sqlite-core';

export const orderRequests = sqliteTable('order_requests', {
  id: text('id').primaryKey(),
  ownerHash: text('owner_hash').notNull(),
  idempotencyKey: text('idempotency_key').notNull(),
  payloadHash: text('payload_hash').notNull(),
  customerJson: text('customer_json').notNull(),
  itemsJson: text('items_json').notNull(),
  subtotalCents: integer('subtotal_cents').notNull(),
  status: text('status').notNull().default('awaiting_invoice'),
  createdAt: text('created_at').notNull(),
  acknowledgmentsJson: text('acknowledgments_json').notNull().default('{}'),
  invoiceJson: text('invoice_json'),
  emailStatus: text('email_status').notNull().default('not_prepared'),
  emailProviderId: text('email_provider_id'),
  emailClaimedAt: text('email_claimed_at'),
  customerId: text('customer_id'),
  authUserId: text('auth_user_id'),
  estimatedShippingCents: integer('estimated_shipping_cents'),
}, table => [uniqueIndex('orders_owner_request').on(table.ownerHash, table.idempotencyKey), index('orders_created').on(table.createdAt), index('orders_customer').on(table.customerId)]);

// One row per customer, matched by lowercased email. Each order keeps its own
// address snapshot in customer_json; these columns hold the latest details.
export const customers = sqliteTable('customers', {
  id: text('id').primaryKey(),
  email: text('email').notNull(),
  authUserId: text('auth_user_id'),
  fullName: text('full_name').notNull(),
  phone: text('phone').notNull().default(''),
  address1: text('address1').notNull().default(''),
  address2: text('address2').notNull().default(''),
  city: text('city').notNull().default(''),
  region: text('region').notNull().default(''),
  postalCode: text('postal_code').notNull().default(''),
  country: text('country').notNull().default(''),
  marketingOptIn: integer('marketing_opt_in').notNull().default(0),
  marketingUpdatedAt: text('marketing_updated_at'),
  termsAcceptedAt: text('terms_accepted_at'),
  termsVersion: text('terms_version'),
  notes: text('notes').notNull().default(''),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
}, table => [uniqueIndex('customers_email').on(table.email), uniqueIndex('customers_auth_user').on(table.authUserId)]);

export const checkoutLimits = sqliteTable('checkout_limits', {
  key: text('key').primaryKey(),
  bucket: integer('bucket').notNull(),
  count: integer('count').notNull(),
});

export const analyticsDaily = sqliteTable('analytics_daily', {
  day: text('day').notNull(),
  path: text('path').notNull(),
  event: text('event').notNull(),
  count: integer('count').notNull().default(0),
}, table => [uniqueIndex('analytics_day_path_event').on(table.day, table.path, table.event)]);

// Owner two-step sign-in: the current emailed code (hashed), wrong tries and
// lockout. One row per owner account; see src/server/owner-two-step.mjs.
export const ownerTwoStep = sqliteTable('owner_two_step', {
  userId: text('user_id').primaryKey(),
  codeHash: text('code_hash'),
  expiresAt: text('expires_at'),
  textVerified: integer('text_verified').notNull().default(0),
  wrongTries: integer('wrong_tries').notNull().default(0),
  lockedUntil: text('locked_until'),
  sendCount: integer('send_count').notNull().default(0),
  sendWindowStart: text('send_window_start'),
  updatedAt: text('updated_at').notNull(),
});
