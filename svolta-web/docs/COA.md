# Supplied COA directory

`/coa/` lists reports by catalog compound and exact vial strength. `/coa-library/`
redirects to it. The product purchase selector and documentation share the same
selected strength; missing strengths show pending rather than another strength's
report. Multiple report entries for a strength are displayed separately. Optional
`current: true` is an explicit owner designation, never inferred from dates.
No fulfillment batch is currently designated.

The catalog report manifest is the allowlist for `/api/coa/[id]/[kind]/`, where
kind is `pdf` or `preview`. The server reads bounded ZIP_STORED byte ranges from
`lib/coa-documents.zip`, validates SHA-256, and sends the original bytes. PDF
range and HEAD requests are supported. `?download=1` sets attachment disposition.
Unknown IDs/kinds return 404, unsatisfiable ranges 416, and integrity failures 503.
Next.js output tracing includes the archive. It is not imported into client code.

To add reports, preserve the original PDF, add a readable JPEG first-page preview,
and update the manifest with exact compound ID, labeled mass, batch/report number,
laboratory, supplied code and reported results. Record offsets, lengths and hashes
for uncompressed entries. Do not associate a report with another batch or strength.
Original documents identify their own clients; this UI does not relabel those
clients or independently verify authenticity or applicability to Svolta inventory.

The December 6 update includes 17 reports, including the newly supplied BPC-157
20 mg, Batch-BC20001, KVR-2026-388A9E (99.716%, 20.72 mg, code 08QAZ6L).
All report numbers, codes, purity and content were matched to PDF text. Prices,
vial options, checkout and email activation remain unchanged.

Run `npm test`, `npm run build:vercel`, and `npm run typecheck` in `svolta-web`.
The optional browser check `node tests/coa-browser.cjs` requires Playwright and
Chromium (`/usr/bin/chromium`) and a production server on port 3000. It checks all
17 dialogs, originals, previews, downloads, search/filter, clipboard, Escape/focus
return, compound strength mappings, homepage link and mobile overflow. Screenshots
are written outside the repository. No customer records are used.
