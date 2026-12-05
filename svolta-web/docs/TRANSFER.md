# December 5, 2026 source transfer

The uploaded tracked-change patches were identical and based on commit
`f19568aea407732b2c0207c37074f68e9dde92cd`. They reconstruct all 17 tracked
changes described in the supplied transfer notes. No tracked files were deleted
or renamed. The existing repository supplies the unchanged source files and paths.

The transferred application matches catalog branch commit
`7317b6a1301b925bdad80b3a9148520f9d5182d1`, except for the added report metadata
in `src/data/catalog.json`. Local Next.js-generated changes to `AGENTS.md` and
`next-env.d.ts` were omitted. The existing content-security-policy pull request
is separate from this transfer.

## Preserved unfinished work

`lib/coa-documents.zip` contains 16 original PDFs and 16 JPEG previews. All 32
byte ranges match their catalog SHA-256 hashes, and the archive passes its CRC
check. These checks establish transfer integrity, not document authenticity or
applicability to actual supplier batches.

The report renderer, serving endpoint, and hosting file tracing are unfinished.
`reports()` still returns an empty array; documentation remains pending on the
website. BPC-157 20 mg has no supplied report. This transfer does not implement
the unfinished feature, migrate customer data, or change email activation.

## Validation

- All 12 checkout/domain tests passed using the available workspace dependencies.
- Next.js compilation succeeded, but production type checking failed because
  the available workspace dependencies lack Drizzle, Vite, Vinext, and Cloudflare
  modules/types.
- A clean `npm ci --ignore-scripts --no-audit --no-fund` repeatedly reported
  downloaded tarball integrity failures and was stopped. The lockfile was
  preserved; a clean production build and type check remain unverified.

Run `npm ci`, `npm test`, `npm run build:vercel`, and `npm run typecheck` inside
`svolta-web` with the locked dependencies before merging or deploying.
