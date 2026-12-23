-- Gives one Supabase account access to the owner dashboard (/manage).
-- 1. Create the account first: Authentication > Users > Add user > Create new user.
-- 2. Replace you@example.com below with that account's email, then click Run.
--    Run it once per owner account (maxwell@, herbert@, and the Gmail).
-- The email must also be listed in svolta-web/src/server/owners.mjs.
-- Only someone with access to your Supabase project can do this, so customers
-- can never make themselves the owner.
update auth.users
set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb) || '{"svolta_role": "owner"}'::jsonb
where email = lower('you@example.com');

-- Check: this should list your email with svolta_role = owner.
select email, raw_app_meta_data ->> 'svolta_role' as svolta_role from auth.users where raw_app_meta_data ->> 'svolta_role' = 'owner';
