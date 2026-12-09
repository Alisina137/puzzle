# Final stabilization acceptance (S01–S10)

## Safety
Local-only web and worker; no automatic Netlify deployment. No production schema mutation, record deletion, or database reset. Keep the existing direct Neon URL and rediss Upstash URL. Never share credentials.

## Current evidence
Owner's Windows doctor output: environment configured, direct connection with required TLS, DNS/TCP, PostgreSQL, book library and Redis TCP all PASS. Production read-only audit confirms 51 books, 1,501 links, six count mismatches, one missing solution. Additional read-only checks found seven solution-word-list mismatches (eight affected puzzles in two books including the missing solution), no duplicate grids, no version mismatches, no mismatched solution grids, and no invalid recorded answer paths. Connectivity can still fluctuate; check again if P1001 returns.

## Final changes
- Bound consumed JSON and authentication request streams (including chunked bodies); body-limit errors return 413.
- Local-workspace authentication throttles, using Redis counters when available and process-local fallback if Redis is unreachable. No IP header trust or password/email stored by the limiter. This is not public internet abuse protection.
- Default web binding is loopback for development and production startup.
- Read-only integrity report: npm run audit:integrity. Exit 2 means discrepancies need review, not a database connection failure.
- CI tests forced worker termination during active generation, saved-link recovery, and disposable PostgreSQL backup/restore, in addition to previous regression coverage. CI passed before integration.

## Remaining owner decisions
Use the existing book-level repair UI to fill missing puzzles or explicitly keep all saved puzzles. Review invalid solutions/duplicate grids and regenerate only with approval; this audit never changes records. Do not change intended book sizes automatically. Production backup and private local export-file backup are separate from the disposable rehearsal. Commercial print certification and new publishing features are outside this stabilization gate.

## Final local smoke
Run npm run doctor, npm run test:stabilization, npm run dev:all. Sign in; open Dashboard and My Books; open a valid saved book; generate a five-puzzle book; preview; regenerate and reorder; export; reopen download. If all pass, local acceptance is complete. Browser acceptance cannot be inferred from the connectivity command or Linux CI.

## Release evidence — 2026-12-09
- GitHub Actions run 48238118269 passed on code commit 73b1533383d86f969db697ee788288598a76592d: clean installation, zero reported npm audit vulnerabilities, 36 Node-native tests, 47 Vitest tests, route generation, TypeScript and production build.
- HTTP regression passed streamed authentication body limits, authentication/ownership, generation/settings, deduplication, reorder/regeneration/quality, repeated PDF exports/history, isolated legacy repairs, missing-solution rejection, transactional deletion, forced worker termination during active generation with committed links preserved, and registration throttling.
- Disposable PostgreSQL backup/restore passed with matching public-table counts and row digests. This is not a backup of the real Neon database. No live writes or schema/lockfile changes were made.
- All software stabilization gates in this local-only scope passed automated CI; S10 local browser acceptance and explicit legacy-content repair decisions remain outstanding. Actual live Neon restore, production internet hardening and print certification are not asserted.
