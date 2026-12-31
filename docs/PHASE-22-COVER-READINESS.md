# Phase 22: print and cover readiness

Implements audit slice E. The cover workspace now pages through owner-scoped
interior and artifact history. It identifies stale or corrupt interiors before
selection, shows measured wrap/spine/bleed and calculator confirmation, and
requires distinct actual puzzle pages for marketing. Server-side export still
rechecks the current interior and file hashes at execution time.

Export details distinguish the current project from a frozen interior, and
cover artifacts expose verified file metadata and a protected download link.
A stale source blocks a new wrap without deleting previously exported files.

## Verification
- `npm run test:cover-readiness`: geometry, stale/invalid source and actual PDF
  hash/marker corruption checks.
- `node --import tsx scripts/phase22-cover-inventory.ts`: isolated PostgreSQL
  and temporary file storage only; verifies a rendered print wrap, ownership,
  stale source rejection and retained artifact integrity. Refuses non-test URLs.
- Existing full Code 6/7 gate also exercises this integration check.
No schema migration, live database access or deployment is required.

The browser acceptance exercises the print calculator and marketing controls
with synthetic API responses. The separate isolated database acceptance
renders and checks actual PDF/cover files; neither substitutes for a human
print proof or the official calculator.
