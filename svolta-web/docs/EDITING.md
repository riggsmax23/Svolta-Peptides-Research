# Editing Svolta in Codex

All content and behavior remain editable after hosting on Sites or Vercel. This full source is the working project; generated builds are disposable.

Page navigation uses standard `<a href>` links. The current Sites/Vinext production link router fails during prefetch and click handling, so do not restore `next/link` or client-router navigation without testing a production build through actual clicks. The cart persists across document navigation; successful checkout clears its storage before navigating to the saved receipt.

## Where to edit

| File | Controls |
|---|---|
| `src/data/checkout.json` | Sender and support email, Venmo handle/display name, email activation flag |
| `src/data/site-content.json` | FAQ categories/answers, supplier testing/purity/service wording, Why Choose Us |
| `src/data/catalog.json` | Catalog products, vial sizes and prices in cents, research snapshot, page copy |
| `src/app/checkout.css` | Cart, checkout, confirmation, and owner workspace styling |
| `src/app/globals.css` | Existing storefront style and color system |
| `src/components/request-checkout.tsx` | Cart, checkout, post-completion next steps |
| `src/components/order-manager.tsx` | Owner review and invoice preview |
| `src/server/` | Durable storage, validation, ownership, invoice calculation |
| `public/brand/` | Brand and product assets |

FAQ ordering, shipping and return answers come from the owner (free shipping over $150, orders paid by 2 PM ET Monday to Saturday ship the same day, returns reported within 7 days of delivery). Update the Terms page in `src/app/[section]/page.tsx` when they change. Keep other supplier-dependent claims supported by genuine supplier documents.

The Compounds page's filter buttons use `researchCategories` in `src/data/site-content.json`. Edit each category's title and product ID/label pairs there; IDs match `src/data/catalog.json`. The homepage's featured selection does not display these controls.

Each catalog product contains a `variants` list. A variant's `id` identifies a specific vial size in the cart and existing order records. Keep the same ID when changing a price, and use a new ID for a new size. An empty list displays “Pricing pending” and keeps the item out of the cart. The catalog uses a 30 mg cap except for GHK-Cu and KLOW Stack, whose vial sizes match Aurum's listings, and the owner's MOTS-c 40 mg option.

Prices match Aurum Peptide Labs for matching strengths, with Value Research Labs and True Research Labs used where Aurum has no matching size. The benchmark uses displayed purchase prices before shipping, taxes or free vials, checked December 4, 2026. The comparisons are catalog pricing, and supplier specifications and availability are still pending. The owner subsequently replaced BPC-157 30 mg with 20 mg and set its price to $99.99. Retatrutide is listed at 10 mg, 20 mg and 30 mg; the 15 mg option was removed. MOTS-c is listed at 10 mg for $69.99 and 40 mg for $149.99. The 20 mg price is $109.99, the average of the 10 mg and 40 mg prices, as requested by the owner.

## Website policies, metadata and analytics

`src/data/site-content.json` → `website` holds the business name, policy date, canonical origin, indexability and aggregate analytics setting. The current shared/private Site remains `indexingEnabled: false`; robots.txt, metadata and response headers deliberately prevent indexing. Changing indexing does not change Sites access permissions. Use the real production origin when moving to Vercel or a custom domain. Builds prepare robots.txt for that origin; sitemap.xml contains public content routes only and excludes carts, receipts, owner pages and queries.

Privacy is in `src/app/privacy/page.tsx`; terms, cookie and accessibility pages reuse `src/app/[section]/page.tsx`. Jurisdiction, shipping/return arrangements and a formal business retention schedule are not finalized. Review those business decisions before a public commercial launch. Policy wording must continue to match the actual implementation.

`pageMetadata` in `src/lib/site-content.ts` generates page-specific titles, descriptions, canonical URLs and Open Graph/Twitter cards. The image is `public/brand/social-share.png`. A private Site's access controls may prevent external social crawlers from fetching a preview; tags alone do not make it public.

Cookie preferences in `src/components/age-gate.tsx` default optional analytics off, offer equal allow/refuse actions, respect Global Privacy Control, and can be reopened from the footer. No GA, ad widget or third-party analytics is installed. Analytics records only day/path/event totals in `analytics_daily`, with no visitor identifiers or form values. The owner workspace shows the last 30 days. Old counters are removed during new analytics writes. Essential order/security storage remains separate.

To retain the 99-file source package, small modules were consolidated: contact/metadata helpers are in `site-content.ts`, documentation availability is in `db.ts`, order types are in `catalog.ts`, and ProductPurchase is in `cart-provider.tsx`. Their original files and unoptimized brand assets were archived outside the source folder under the project's research directory.

Edit sender and Venmo settings before creating new invoices. Prepared invoices snapshot the sender, recipient, amount, and support address; later settings edits do not silently change invoices already prepared or sent. Regenerate an unsent invoice deliberately if needed.

## Owner workflow

Open `/manage` by typing the address (it is not linked anywhere on the public site, is kept out of the sitemap and robots.txt, and every page under it is marked noindex) and sign in with the owner account. On Vercel, owner access comes from Supabase: an account listed in `src/server/owners.mjs` whose `app_metadata.svolta_role` is `owner`, set with `supabase/make-owner.sql` in the Supabase SQL editor. Customers cannot set app_metadata, so a customer account never opens the dashboard. `/manage/email` shows the latest Mailgun delivery events (delivered, failed and why). `/manage/customers` lists every customer with their orders, copy-email buttons, private notes and CSV downloads. `ORDER_ADMIN_KEY` is refused on Vercel. On Sites, the configured `ORDER_OWNER_USER_ID` or `ORDER_OWNER_EMAIL` is authorized from trusted Sites sign-in headers, which Vercel never trusts.

Owner two-step sign-in (Vercel): after the password, `/manage` asks for a 6-digit code emailed through Mailgun to the email of the account signing in. Only the emails listed in `src/server/owners.mjs` (maxwell@, herbert@ and Max's Gmail) can open the dashboard, and each also needs the Supabase owner role. Five wrong tries lock owner sign-in for 60 minutes and email the owner; codes expire after 10 minutes and can be sent 3 times per 15 minutes. A correct code sets an httpOnly cookie tied to that Supabase sign-in for 12 hours (until "Sign out"). The rules are in `twoStepPolicy` in `src/server/owner-two-step.mjs`. Without `MAILGUN_API_KEY` (and `checkout.json → mailgun.domain`) the dashboard stays locked. The pass is signed with a key derived from `SUPABASE_SECRET_KEY` (or `OWNER_SESSION_SECRET` if set). Run `supabase/setup.sql` again after updating so the `owner_two_step` table exists.

Email (Mailgun): every Svolta email goes through Mailgun (`src/server/mailgun.mjs`, called via `src/server/email.mjs`) with one Vercel setting, `MAILGUN_API_KEY`. Use an account API key (Mailgun → API Security): a domain sending key can send but cannot read the delivery log at `/manage/email`. The sending domain and region are `checkout.json → mailgun.domain` (`mg.svoltapeptideresearch.com`) and `mailgun.region` (`us` or `eu`); the domain must be verified in Mailgun (its DNS records are in Squarespace). Sent: order-request confirmations, invoices (Orders → Send invoice), password-reset links (made by Supabase, emailed by Mailgun) and the owner sign-in code. Sender name/address and reply-to come from `src/data/checkout.json` (`senderName`, `senderEmail`, `supportEmail`). Mailgun accepting an email is not proof of delivery: check the email log.

Brevo (off): Brevo refused the account in December 2026 (it does not allow peptides), so `brevo.syncContacts` and `brevo.syncOrders` are false. The code is kept: with both a `BREVO_API_KEY` and those flags on, contacts: each signup, profile change and new order creates/updates the Brevo contact (first/last name); customers who opted in are added to `brevo.marketingListId`, and removed when they opt out. Orders go to Brevo eCommerce (`/v3/orders/status`; turn on the eCommerce app in Brevo). Unsubscribes in Brevo flow back through the webhook shown on Customers → Brevo email. A Brevo or Mailgun failure never blocks or undoes an order. Turn all email off with `emailEnabled`. No SMS.

## Customer accounts

Checkout requires an account when `src/data/checkout.json` → `accounts.requireAccountToCheckout` is true (browsing, cart and totals do not). Accounts are created only through `/api/account/signup`, which requires name, email (the username), phone and password, records terms acceptance (`accounts.termsVersion`) and the marketing choice with timestamps. The marketing box starts unchecked (`accounts.marketingDefaultChecked` is false; customers must tick it themselves); customers change it on `/account`. Each order updates the customer's latest name, phone and address, and stores its own address snapshot. Keep Supabase's public "Allow new users to sign up" off.

Deferred until automatic email exists: `accounts.emailConfirmation` (confirm a new account's email) and `accounts.passwordResetEmails` (customer reset emails; until then customers are told to email support). The owner's "Forgot your password?" uses Supabase's built-in email, which only reaches members of the Supabase project.

Shipping comes from `shipping.flatRateCents` and optional `shipping.freeOverCents` (cents); orders strictly over the second amount ship free. The rate is shown only in checkout and on the order itself, never in the cart or on marketing pages (owner request); those say "Free shipping on orders over $150" (homepage offer, announcement bar in `layout.tsx`, terms), so change them together. With no flat rate, shipping stays "On your invoice". The saved estimate pre-fills the invoice's shipping field.

Review the customer's details and requested items, confirm availability and delivery eligibility, and enter final shipping and tax. Prepare an invoice preview. Copy the email, send it manually from the business mailbox, then record the manual send. The request remains unpaid. Actual payment verification and subsequent communication are manual; checkout cannot verify Venmo payment.

## Email addresses

All email is sent through Mailgun (see Email above). Addresses live in `src/data/checkout.json`: `senderEmail` (the "from" address, on the domain verified in Mailgun), the owner list in `src/server/owners.mjs` (sign-in codes go to the account's own email) and `supportEmail` (customer replies and the address shown in emails). The public contact address on the Contact page, footer and policies comes from the contact paragraph in `src/data/catalog.json`. Venmo: @Riggsmax23 / Max Riggs. Never paste keys into chat or commit them. Local tests do not send email. Mailgun accepting an email is not proof of delivery.

## Local D1 preview

Build first using the Sites plugin build helper, then apply each pending migration exactly once, in order:

```
node --import ./scripts/sites-env.mjs ./node_modules/wrangler/bin/wrangler.js d1 execute DB --local --config dist/server/wrangler.json --persist-to .wrangler/state --file drizzle/0000_cold_nehzno.sql
npm run dev
```

Local preview records are separate from hosted customer orders. Preserve applied migrations; append new ones for schema changes. Never reset a production database to seed it.

## Vercel portability

1. Put the full source in your own repository; keep dependencies, generated builds, credentials, customer data, and the original Sites project identity out of a public repository. This GitHub export includes only the database-binding template in `.openai/hosting.json`.
2. Database and sign-in: in the Vercel project's Storage tab, create a Supabase database and connect it. The integration adds `POSTGRES_URL`, `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY` and related variables; the site reads them at runtime. Use a separate Supabase project for Preview so test orders never mix with real ones. In each Supabase project run `supabase/setup.sql` in the SQL editor (safe to re-run; it enables row-level security with no public policies), turn off public sign-ups, create the owner user and run `supabase/make-owner.sql`. Set Authentication → URL Configuration → Site URL to the live domain so reset links return to the site. For Sites, the SQLite migrations in `drizzle/` keep the same schema.
3. Import the repository into Vercel. `vercel.json` selects Next.js and `npm run build:vercel`, output `.next`, Node 24+. Never commit database keys; they live only in Vercel's environment settings. A new database starts with no customer records.
4. Configure access protection before releasing the site. Sites owner-private access does not transfer.
5. Run `npm run typecheck`, `npm test` (SQLite and an in-memory Postgres loaded with `supabase/setup.sql`), and the intended hosting build. Push the reviewed source to a preview branch first, then the branch Vercel deploys to production.

Order storage is chosen in order: Sites D1 binding, `POSTGRES_URL` (Supabase, TLS required, pooled connection), then Turso. Queries are parameterized. An absent database fails closed with a checkout error; it never fabricates a saved order. Free Supabase projects have no restorable backups: download customers and orders from `/manage/customers` regularly, or use Supabase Pro for daily backups.

## GitHub upload

The source package contains 99 files, including the images, migration metadata, documentation, and configuration. Downloaded dependencies and generated builds are omitted. Upload the source, including dotfiles, to your repository; the hosting platform installs dependencies from `package-lock.json`.

Run `npm run typecheck`, `npm test`, and the build for your intended host after edits. Keep local environment files, databases, and customer records out of GitHub.

## Homepage design

Shared colors, type, header, footer and buttons live in `src/app/site.css`; inner pages use `src/app/pages.css` and the `PageHead` component (title over the mountains, `night` for the navy version). About and Contact wording is in `src/data/catalog.json` → `documents`.

Homepage styling lives in `src/app/home.css`, scoped to `.home`, so other pages keep
`globals.css`. Its copy is the `home` block of `src/data/site-content.json`. The product
cards (`.product-grid`) and the bobbing hero vials must stay as they are (owner request).
The lab-report section reads the report manifest in `catalog.json`: a size without a
report shows "Coming soon" until its COA is added (see `COA.md`).
`mountains-*.webp` and `components/ridge.tsx` follow the skyline on the vial label.
