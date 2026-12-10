# Phase 14 — V1 acceptance (in progress)

Baseline: Phase 13 merged after successful full CI and mixed-book browser acceptance. All changes non-destructive; no live database mutation or deployment.

## Audit findings and work plan
- P14A: audit script only validated Word Search and raw grids; replace with shared all-engine validation, bounded batches, mixed provenance, numbering and count checks.
- P14B: quality scoring currently compares heterogeneous engines and intentionally varied difficulty; calculate consistency within comparable engine/preset groups, expose individual issues from live data without schema migration.
- P14C: recommendation IDs are time-dependent; derive stable IDs from current issue and revision, reject stale or mismatched actions, report only real changes.
- P14D: confirm legacy export cannot bypass mixed validation and verify print layout/answer rendering and error paths.
- P14E: benchmark engine and composer performance; verify desktop/mobile UI and keyboard controls, owner isolation, recovery, retries and existing data preservation.
- P14F: complete all regression, browser and isolated backup/restore checks; merge only on verified green CI.

## Additional audit fixes
- Quality UI distinguishes real regeneration from manual review, prompts before regeneration, reports failed refresh instead of false success, and wraps controls on small screens.
- Unknown engine identifiers and malformed puzzle/answer payloads fail closed. Mixed generation stops at an unfillable planned slot rather than appending later slots out of order; existing accepted puzzles remain intact.
- Added 30-puzzle, 61-page mixed print benchmark with independently verified solutions and measured generation/composition/render timings. Results are advisory until CI runs; no machine-independent latency claim.

- Extended isolated mixed-book browser acceptance with current quality details, stable recommendation IDs, anonymous denial, invalid solution export blocking, legacy export rejection, mobile quality view, targeted repair and retained version history. Direct regeneration records the studio version relationship. No live data is modified by this test.
