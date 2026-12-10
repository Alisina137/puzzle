# Phase 17 — Extension release acceptance

Source of truth: approved PuzzleForge Studio Product Specification v1.0, P17/A17, J01–J10, C01–C09. Phase 16 merged at 16f28e5; full pre- and post-merge CI passed. Production additive schema was applied directly to Neon neondb after a retained backup branch; this phase requires no new schema migration. Do not run prisma migrate deploy against the existing legacy migration history.

## Final gates
- Re-run existing unit, integration, all-engine browser, mixed, quality, cover and production tests, including ownership and prior data preservation.
- 20 small independent products, distinct seeds and frozen resource revisions, one deliberately blocked child in isolated data, restart worker and retry only that child. Expired lease recovery, 20 selected interior/cover files, ZIP manifest and hashes, collisions, cancellation and foreign/expired denial.
- Old print cover rejected after actual interior change; create new measured print PDF and correct wrap, retain previous wrap bytes.
- Copy actual retained interior, cover, marketing ZIP and bundle into separate backup storage. Test absent and invalid copies and restore exact bytes into a separate temporary root; verify downloads and hashes. Never modify original storage. PostgreSQL backup/restore separately compares all public table digests.
- Measure elapsed production scenario and archive bytes; screenshot 320/390/900/1440 px and keyboard focus. Automated checks are not full accessibility or aesthetic certification.
- Merge only after successful full CI, confirm main CI, owner local acceptance. No hosting/EAS, production fixtures or new paid service.

## Known limitations
Local Poppler required for raster preview. Reference matching approximate, original/licensed artwork and editorial review required; no marketplace certification. Caps remain 20 variants, 1000 puzzles and 20 files/96 MiB per bundle, plus existing per-file limits. Local filesystem backup separate from Neon. Owner Windows runtime and full visual review cannot be inferred from Linux CI. Evidence pending execution.

Extended C09 coverage: previous three-puzzle single-engine browser fixtures expanded to ten with bounded frozen-seed verification; Word Search frozen book expanded to twenty. Added 30 accepted unique samples per supported standard preset (including every Sudoku size/level) and measured 10-puzzle A4, Letter and compatible print artifacts. Rejected attempts reported. Results pending CI; no guarantee about all seeds, all themes or unsupported settings.

The first expanded preset run reached PDF preflight for every engine, but used 20-page print fixtures below the supported 24-page minimum. The corrected fixture uses 12 puzzles and 12 answer pages, plus an explicit rejection assertion for the old undersized print layout. No print guard was relaxed.
