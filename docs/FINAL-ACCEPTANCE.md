# Final stabilization acceptance (S01–S10)

## Safety
Local-only web and worker; no automatic Netlify deployment. No production schema mutation, record deletion, or database reset. Keep the existing direct Neon URL and rediss Upstash URL. Never share credentials.

## Current evidence
Owner's Windows doctor output: environment configured, direct connection with required TLS, DNS/TCP, PostgreSQL, book library and Redis TCP all PASS. Production read-only audit confirms 51 books, 1,501 links, six count mismatches, one missing solution. Connectivity can still fluctuate; check again if P1001 returns.

## Final changes
- Bound consumed JSON and authentication request streams (including chunked bodies); body-limit errors return 413.
- Local-workspace authentication throttles, using Redis counters when available and process-local fallback if Redis is unreachable. No IP header trust or password/email stored by the limiter. This is not public internet abuse protection.
- Default web binding is loopback for development and production startup.
- Read-only integrity report: npm run audit:integrity. Exit 2 means discrepancies need review, not a database connection failure.
- CI tests forced worker termination during active generation, saved-link recovery, and disposable PostgreSQL backup/restore, in addition to previous regression coverage. CI must pass before merge.

## Remaining owner decisions
Use the existing book-level repair UI to fill missing puzzles or explicitly keep all saved puzzles. Review invalid solutions/duplicate grids and regenerate only with approval; this audit never changes records. Do not change intended book sizes automatically. Production backup and private local export-file backup are separate from the disposable rehearsal. Commercial print certification and new publishing features are outside this stabilization gate.

## Final local smoke
Run npm run doctor, npm run test:stabilization, npm run dev:all. Sign in; open Dashboard and My Books; open a valid saved book; generate a five-puzzle book; preview; regenerate and reorder; export; reopen download. If all pass, local acceptance is complete. Browser acceptance cannot be inferred from the connectivity command or Linux CI.
