# Stabilization S02–S06 — isolated CI verified

## Scope
- Preserve existing records, schema and local infrastructure. No migration, reset, bulk regeneration, cleanup or live database writes were performed during implementation.
- S02: isolate library reads, bounded read retry, safe diagnostics, owner checks for quality/recommendations, credentials validation, registration sign-in check.
- S03: per-book PostgreSQL row lock and transactions for puzzle saves, replacements, deletion and reordering. Reject incomplete reorder permutations; move unique positions in two passes.
- S04: only BullMQ worker generates books; deterministic job ID, bounded producers, reconnecting workers, resume from persisted count, never mark incomplete book ready. UI retries, progress without Redis. Existing old queued jobs need isolated rehearsal.
- S05: generate using saved grid/word length/count/direction settings; independently verify actual answer paths; exact grid fingerprint; quality reports use selected version. Requested difficulty score can differ after bounded retries; vocabulary and overlap calibration require further testing.
- S06: direct/history export uses selected version and validates count, duplicate grids and solutions. Missing or invalid legacy content returns a clear error, not a misleading commercial PDF. Page count and trailing pages corrected; history stored atomically; actual print/font embedding verification not yet implemented.
- Creation UI aligned to existing API 100-puzzle maximum. No native app, Netlify or EAS.

## Live integrity finding
Previous read-only audit: 51 ready books, 1501 linked puzzles, 4 underfilled, 2 overfilled, 1 missing solution. Selected version records all had grid/word arrays. Existing records are left unchanged. Candidate UI offers explicit fill-missing and keep-all-saved count confirmation, validating solutions and uniqueness before confirming. Never silently reduce expected counts or delete overfilled puzzles; exercise on isolated data first.

## Verification gates
- Repository clone failed DNS in execution environment, so the full regression ran in GitHub Actions. Run 47856915311 passed on code commit 4917081508b86617d84588e888e5c7c9165887db. Windows browser and real Neon/Upstash smoke checks remain owner-side.
- Exercise at least two users against isolated data: unauthorized quality/recommendations, book list, invalid JSON, registration, restart, duplicate generation requests, worker interruption, database failure, retries, solution paths, reorder/delete/regenerate, exports (A4/Letter, back/after/no solutions), Unicode filename, missing history file, repeated downloads. Never run destructive tests against the current production database.
- S07–S10 security upgrades and final acceptance remain pending.

## Unit verification
18 isolated tests passed using local Node 22 type stripping, and strict TypeScript checking passed for book-integrity, read-retry and PDF disposition helpers. Full application Node 24 integration is not equivalent. The branch-specific CI workflow requests dependency install, Vitest, typecheck and build against disposable PostgreSQL and Redis services. CI results must be observed before release.

The first CI run reported 24 Node tests passed and 47 Vitest tests passed but failed because Vitest also discovered two Node-only files; those files are now excluded from Vitest (they still run separately). The isolated smoke test exercises two-account access, queued jobs, regeneration, exact counts, reorder, PDF output and local history, and explicitly confirmed recovery on disposable services. It refuses production URLs and does not run on the user's computer by default.

## Verified release evidence — 2026-12-07
- GitHub Actions: https://github.com/Alisina137/puzzle/actions/runs/47856915311 (success). Node 24, npm ci, Prisma generation, 24 Node-native tests, 47 Vitest tests, TypeScript, disposable PostgreSQL schema setup, production build and isolated HTTP/worker/PDF smoke all passed.
- Smoke log confirms authentication and two-account ownership, validation, deterministic queue submission, actual generation and saved settings, reorder/regenerate/quality, repeated PDF files and page counts, history/missing-file handling, explicit legacy count recovery, missing-solution rejection, worker restart and transactional deletion. These were exercised only on disposable services.
- Full interruption during an active job, actual production-service outage recovery, browser UI acceptance on Windows, and commercial print certification are not established by this run. Earlier live inconsistencies remain untouched. Existing dependency vulnerabilities are S07 scope. The tested code has no database schema or lockfile changes.
- Delivery: local web only. No production database migration, data reset, Netlify deployment or EAS. The release documentation commit changes only Markdown after the tested code commit.
