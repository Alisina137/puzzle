# Phase 14 — V1 acceptance (in progress)

Baseline: Phase 13 merged after successful full CI and mixed-book browser acceptance. All changes non-destructive; no live database mutation or deployment.

## Audit findings and work plan
- P14A: audit script only validated Word Search and raw grids; replace with shared all-engine validation, bounded batches, mixed provenance, numbering and count checks.
- P14B: quality scoring currently compares heterogeneous engines and intentionally varied difficulty; calculate consistency within comparable engine/preset groups, expose individual issues from live data without schema migration.
- P14C: recommendation IDs are time-dependent; derive stable IDs from current issue and revision, reject stale or mismatched actions, report only real changes.
- P14D: confirm legacy export cannot bypass mixed validation and verify print layout/answer rendering and error paths.
- P14E: benchmark engine and composer performance; verify desktop/mobile UI and keyboard controls, owner isolation, recovery, retries and existing data preservation.
- P14F: complete all regression, browser and isolated backup/restore checks; merge only on verified green CI.
