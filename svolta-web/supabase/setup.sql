-- Svolta database setup for Supabase (Postgres).
-- Paste this whole file into Supabase > SQL Editor > New query, then click Run.
-- It is safe to run more than once. It never deletes data.
--
-- Security: row-level security is turned on for every table and no policies
-- are added, so the public (publishable/anon) key and signed-in customers can
-- read or change nothing here directly. Only the website's server, which
-- connects with the private database URL stored in Vercel, can use these tables.

create table if not exists checkout_limits (
  key text primary key,
  bucket integer not null,
  count integer not null
);

create table if not exists order_requests (
  id text primary key,
  owner_hash text not null,
  idempotency_key text not null,
  payload_hash text not null,
  customer_json text not null,
  items_json text not null,
  subtotal_cents integer not null,
  status text not null default 'awaiting_invoice',
  created_at text not null,
  acknowledgments_json text not null default '{}',
  invoice_json text,
  email_status text not null default 'not_prepared',
  email_provider_id text,
  email_claimed_at text,
  customer_id text,
  auth_user_id text,
  estimated_shipping_cents integer
);
alter table order_requests add column if not exists customer_id text;
alter table order_requests add column if not exists auth_user_id text;
alter table order_requests add column if not exists estimated_shipping_cents integer;
create unique index if not exists orders_owner_request on order_requests (owner_hash, idempotency_key);
create index if not exists orders_created on order_requests (created_at);
create index if not exists orders_customer on order_requests (customer_id);

create table if not exists analytics_daily (
  day text not null,
  path text not null,
  event text not null,
  count integer not null default 0
);
create unique index if not exists analytics_day_path_event on analytics_daily (day, path, event);

create table if not exists customers (
  id text primary key,
  email text not null,
  auth_user_id text,
  full_name text not null,
  phone text not null default '',
  address1 text not null default '',
  address2 text not null default '',
  city text not null default '',
  region text not null default '',
  postal_code text not null default '',
  country text not null default '',
  marketing_opt_in integer not null default 0,
  marketing_updated_at text,
  terms_accepted_at text,
  terms_version text,
  notes text not null default '',
  created_at text not null,
  updated_at text not null
);
create unique index if not exists customers_email on customers (email);
create unique index if not exists customers_auth_user on customers (auth_user_id);

-- Owner two-step sign-in: the latest emailed code (hashed), wrong tries and lockout.
create table if not exists owner_two_step (
  user_id text primary key,
  code_hash text,
  expires_at text,
  text_verified integer not null default 0,
  wrong_tries integer not null default 0,
  locked_until text,
  send_count integer not null default 0,
  send_window_start text,
  updated_at text not null
);

alter table checkout_limits enable row level security;
alter table order_requests enable row level security;
alter table analytics_daily enable row level security;
alter table customers enable row level security;
alter table owner_two_step enable row level security;
revoke all on checkout_limits, order_requests, analytics_daily, customers, owner_two_step from anon, authenticated;
