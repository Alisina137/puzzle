# PuzzleForge Studio project state

## Phase P01 — baseline, design shell, account and support
User-confirmed S01–S10/S10-R acceptance: local doctor passed; 51 books, 1,554 puzzles, zero mismatches/invalid/duplicates; 51 PDFs, 2,094 pages, zero failures; sign in, My Books, generate five puzzles, preview puzzle/solution, export/download all passed. Recovery snapshot and tested restore retained. No live writes or schema changes in P01. Node 24, Next 16.5.1, Prisma 5.22, React 19, BullMQ + Upstash, Neon PostgreSQL, PDFKit local export storage. Local-only web + worker; no Netlify or EAS.

## Route mapping and boundaries
/ redirects by session, /login and /register existing credential auth, /dashboard owned summary, /books legacy library, /books/new creation, /books/:id editor, /books/:id/preview and /quality existing behavior, /settings Profile/Preferences/System status, /help released guides. P02 will add /projects and /jobs equivalents; P03–P04 lab, library, templates and exports. No unfinished destination advertised. Legacy book status pending/generating maps to awaiting generation, failed/count mismatch to attention, ready/exported to ready; no inferred queue counts from empty GenerationJob table. Preserve IDs and content. No new engine.
## Preferences and health
Profile name saved on server; email/password changes not added. Browser settings keyed by account, explicit save/reset, existing project view and audience/new PDF defaults applied; units, zoom and density saved for P02/P04 editor consumers (explicitly labeled). Health is authenticated, bounded, with real DB/Redis checks, worker heartbeat and local folder availability (not a file integrity guarantee); no secrets returned. Existing auth, request origin checks and limits preserved. No live database migration; existing migration history does not fully reflect live schema. Prior disposable and live snapshot restore rehearsals completed. Private export files remain on user's PC; no independent file backup verification. 
## Acceptance
Phase P01 implementation passed existing automated regression, new unit and isolated browser acceptance at desktop (1440 px), tablet (900 px), and phone (390 px). User local review remains required for new Phase 01 UI. Historical baseline screenshots not captured by assistant; owner-confirmed baseline and code inventory retained. Existing commercial PDF limitations and calibration remain for later phases.

## P01 release evidence — 2026-12-09
- Tested code: 049dccde6173567169229e2096349a62a5a9b6cb; GitHub Actions run 48250092010, successful. 40 Node-native tests + 47 Vitest tests, zero reported npm audit vulnerabilities, route generation, TypeScript and production build passed.
- HTTP/worker/PDF regression and forced interruption recovery passed. Read-only PDF verification: 2 isolated books, 15 puzzles, 21 pages, zero failures. Disposable PostgreSQL backup/restore matched counts and row digests.
- Actual Chromium browser tests passed invalid login, protected return route, profile update and session refresh, preference persistence/reset, owner dashboard, real five-puzzle generation, preview, PDF download/history, heartbeat, real Redis outage, stale dashboard retry, desktop sidebar collapse/reload, project view persistence, tablet/phone drawer and Escape, Help navigation, logout, expired session, foreign owner/file denial and per-account preference separation. Browser screenshots artifact ID 16258870621 (isolated test data only); captured but not independently visually inspected by the assistant. Prior baseline screenshot capture unavailable. Owner review of newly integrated UI remains required; no unsupported claim of complete visual/accessibility certification or public hosting readiness.
- No live schema, puzzle data or dependency lockfile changes; no hosted deployment. Keep existing .env. New defaults apply to audience, project view and export actions; units, zoom and density remain saved defaults for the later editor/page plan. Existing preflight and print limitations remain. P02 is next after owner review.

## Phase 20 — bounded workspace lists
Recommended audit slice C implemented: database dashboard counts, paginated
exports and production lists, revision-aware library paging and searchable
resource/source selectors. The legacy resource metadata scan remains linear
but reads bounded batches and does not return word arrays in list responses.
No schema migration or live deployment. Pre-hydration login uses POST and
waits for the client to mount before enabling credential entry.

Local verification: isolated PostgreSQL 16 acceptance with 1,000 records per
major list and cross-owner checks; Chromium production-build browser paging,
search and selection; 148 stabilization tests passed (2 skipped), 58 Vitest
tests passed, TypeScript and production build passed. GitHub verification is
recorded in the Actions run for the integrated commit.

## Phase 21 — consistent Lab review
Audit slice D: validated real-engine sample thumbnails, searchable catalog,
editorial guidance and confirmed reset across all ten Labs. Existing generator,
rights and project contracts are unchanged. Local verification and the exact
integrated CI result are tracked with the Phase 21 commit. Routine CI is
focused; full GitHub verification is reserved for exact-SHA Code 6/7 dispatch
or an applicable mandatory risk gate. No live database or deployment changes.

## Phase 22 — print and cover readiness
Audit slice E: owner-scoped, paginated cover inventory; verified source and
artifact hashes; measured print readiness and frozen-versus-current export
history. No schema migration or live deployment. See
PHASE-22-COVER-READINESS.md for isolated verification and limitations.

## Phase 23 — responsive and accessibility verification
Audit slice F: keyboard navigation focus, public skip link, reduced-motion
behavior and repeatable responsive/axe/offline/zoom browser checks. Actual
print artifact verification remains covered by Phase 22. No schema or live
release changes. See PHASE-23-ACCESSIBILITY.md.
