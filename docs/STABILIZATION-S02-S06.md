# Stabilization S02–S06 — candidate, not accepted

## Scope
- Preserve existing records, schema and local infrastructure. No migration, reset, bulk regeneration, cleanup or live database writes were performed during implementation.
- S02: isolate library reads, bounded read retry, safe diagnostics, owner checks for quality/recommendations, credentials validation, registration sign-in check.
- S03: per-book PostgreSQL row lock and transactions for puzzle saves, replacements, deletion and reordering. Reject incomplete reorder permutations; move unique positions in two passes.
- S04: only BullMQ worker generates books; deterministic job ID, bounded producers, reconnecting workers, resume from persisted count, never mark incomplete book ready. UI retries, progress without Redis. Existing old queued jobs need isolated rehearsal.
- S05: generate using saved grid/word length/count/direction settings; independently verify actual answer paths; exact grid fingerprint; quality reports use selected version. Requested difficulty score can differ after bounded retries; vocabulary and overlap calibration require further testing.
- S06: direct/history export uses selected version and validates count, duplicate grids and solutions. Missing or invalid legacy content returns a clear error, not a misleading commercial PDF. Page count and trailing pages corrected; history stored atomically; actual print/font embedding verification not yet implemented.
- Creation UI aligned to existing API 100-puzzle maximum. No native app, Netlify or EAS.

## Live integrity finding
Previous read-only audit: 51 ready books, 1501 linked puzzles, 4 underfilled, 2 overfilled, 1 missing solution. Selected version records all had grid/word arrays. Existing records are left unchanged. Do not silently reduce expected counts or delete overfilled puzzles; review on an isolated branch and obtain owner approval for repair.

## Verification gates
- Repository clone failed DNS in execution environment. Full install, typecheck, build, Vitest, API/browser and real PDF tests are NOT verified. Do not merge.
- Exercise at least two users against isolated data: unauthorized quality/recommendations, book list, invalid JSON, registration, restart, duplicate generation requests, worker interruption, database failure, retries, solution paths, reorder/delete/regenerate, exports (A4/Letter, back/after/no solutions), Unicode filename, missing history file, repeated downloads. Never run destructive tests against the current production database.
- S07–S10 security upgrades and final acceptance remain pending.
