# PuzzleForge Studio: product and UX audit

## Scope and evidence

Baseline: main 344bb563ab852a59aa327946dc3173d636d05ca9. Compared the approved
PuzzleForge Studio Product Specification v1.0 (R00–R21, R07a–j, F01–F27,
BR-01–22, J01–J10) with the current application, its route components,
services, tests and phase records. The supplied Product Documentation V3
prompt is a discovery/documentation framework, not a replacement product
specification. The approved product remains a private, local-first creator
workbench for generating, validating, editing and exporting puzzle products.

This is a source-level audit plus the automated checks recorded in the PR.
It is not a fresh audit of the owner's live database, a manual aesthetic or
accessibility certification, or a guarantee of KDP approval. Historical
phase records contain early "in progress" text; use actual verification
evidence, not those labels alone. No production database, secrets, assets,
or provider settings are changed by this audit.

## Product principles to preserve

- Create simply; advanced controls should be discoverable, not mandatory.
- Generate deterministic, validated puzzles; retain good work on failed retries.
- Keep order, numbering, answers, PDF snapshots and revisions consistent.
- Preserve private ownership, rights records, frozen resources and safe exports.
- Digital and print are different; cover wraps depend on actual interior geometry.
- No storefront, billing, automatic publishing, native app, new AI dependency,
  or new paid service is implied by this review.

## Page-by-page review

"Verify" means a runtime acceptance check is still needed, not that the feature
is known broken. Routes are private unless explicitly public.

| Spec / route | Current source and experience | Value to add / acceptance |
|---|---|---|
| R00 / | Server session redirect in app/page.tsx | Keep fast redirect; test expired sessions and return paths. |
| R01 /login, /register | Credential forms, validation, password visibility, safe callback helper | All released labs now survive sign-in. Consider an in-input eye and clearer retry feedback; never reveal account existence. |
| R02 /dashboard | Real counts, recent projects and generation activity; previously Word Search-centric wording | Added quick links for Lab, Library, Production and shared cached reads. Next: link counts to matching filtered views; bound summary queries rather than loading all books. |
| R03 /projects | Active/archived, search, type/status/sort, grid/list, selection and archive | Added debounced server search and cached reads. Verify page reset, archive/restore, duplicate and typed permanent-delete confirmation with large libraries. |
| R04 /projects/new and /projects/mixed | Details/content/layout/review, draft session recovery, idempotency key, mixed sections | Preserve typed work on failed submission; next add field-level error summary that links to each invalid control and live resource capacity guidance. Test back/forward, refresh and duplicate submit. |
| R05 /projects/:id | Puzzles, Layout, Solutions, Quality, Export; edit revision, undo and cover entry | Keep lock/revision protection. Next: exact issue-to-puzzle links and persistent selected puzzle/page; test failed autosave and conflicting tabs. |
| R05 /projects/:id/cover | Digital, print and marketing actions, saved design, preview fallback and renderer warnings | Preserve actual interior binding. Add a compact action/status summary near controls and clearer prerequisite checklist. Poppler is required for raster/marketing, not ordinary PDF preview. Verify dirty-save and failed preview paths. |
| R06 /generators | Registry-driven search/category cards | Add consistent real sample thumbnails and recently used engines; no unverified decorative samples. Verify all ten links and keyboard selection. |
| R07 /generators/:type | Dedicated labs with settings and preview | Align Configure/Preview wording and reset confirmation across engines; preserve form on failure. The safe-return list now includes all ten released slugs. |
| R08 /library | Themes/word lists, source, archive and search; visual assets separate | Add server pagination and clear distinction between no resources and no matches; verify search across more than one page. |
| R09 /library/:kind/:id | Resource form, content, rights and import controls | Add row-level rejection download and explicit import confirmation where not already present. Archived revisions must remain usable by old books. |
| R08 visual assets /library/visual-assets | Private asset management and rights | Show print-size preview, resolution and source/rights status together. Verify unsafe SVG, oversize file and foreign asset denial. |
| R10 /templates | System/my templates, filters and archived view | Show layout miniature and purpose/size up front; verify system copy and archive behavior. |
| R11 /templates/:id | Details, layout and preview; new is a reserved route | Show exact fields changed before applying; verify unsaved changes, incompatible fit and no puzzle-content replacement. |
| R12 /exports | All/ready/failed, format and search | Add pagination/date range and visible revision; endpoint currently reads all owned exports. Verify expired, blocked and failed states separately. |
| R13 /exports/:id | Summary, files, preflight and download | Make snapshot vs current project explicit; show recovery action for missing files. Verify download ownership and old revision integrity. |
| R14 /jobs | Active/history, search, pagination, progress polling | Added debounced search. Add job-type filtering and distinguish cancel-requested from canceled; polling remains active only where needed. |
| R15 /jobs/:id | Progress/attempts, cancel/retry | Link the exact failed slot and explain retry scope. Test worker restart and cancellation during commit. |
| R16 /settings | Profile, local preferences, system health | Keep health truthful and time-stamped. Explain which preferences apply to new projects only. Verify profile save failure and reset confirmation. |
| R17 /help | Getting started, rules, export, production and troubleshooting | Add context links from errors and searchable headings. Keep instructions aligned with actual released engines. |
| R18 /production | Batches, recipes, bundles and search | Current phase notes document newest-100 list bounds. Add server pagination and explicit totals before larger libraries. |
| R19 /production/batches/:id | Batch status, child products, cancel/retry | Show per-child next action and link failed child directly. Verify partial completion, no rerun of successful children. |
| R20 /production/recipes/:id | Setup, variants, review, frozen configuration and run | Add CSV quoting support with preview and row-level validation; currently simple unquoted CSV is documented. Confirm total compute and unique seeds. |
| R21 /production/bundles/:id | Select ready snapshots, preview and ZIP | Show total size and file availability before export; preserve 20-file / 96 MiB caps and collision-safe names. |
| Legacy /books, /books/new, /books/:id, /preview, /quality | Compatibility routes remain in use | Preserve existing IDs and exports. Use shared mutation invalidation; guide new work to Projects. Verify old book edits and answer numbering after reorder. |

### R07 engine-specific review

| Engine | Keep | Improvement / acceptance |
|---|---|---|
| Word Search | Direction and word-source controls, solution paths | Show eligible word count before generation; test duplicates and reversed palindromes. |
| Maze | Seeded entrance/exit, path validation | Explain route and wall density at print size; verify unique path and separate solution. |
| Word Scramble | Word source, hints, deterministic answers | Explain insufficient eligible words; keep preview after changing unrelated fields. |
| Crossword | Connected grid, numbered clues | Clearly label anagram/initial clues as such, not dictionary definitions; flag editorial review. |
| Secret Code | Substitution and revealed letters | Show source rights and revealed-letter count; verify no ambiguous decode. |
| Sudoku | Size/difficulty and uniqueness validation | Show why a preset is rejected or slow, with bounded retry; do not promise all seeds work. |
| Kakuro | Sum clues and unique digits | Explain valid runs and give a readable print preview; test solver time limits. |
| Nonogram | Row/column run clues | Flag ambiguity and image readability separately; validate clues after resize. |
| Mirror Drawing | Symmetry and original/approved assets | Display asset provenance and axis clearly; test large/invalid uploads and private access. |
| Odd One Out | Stated rule and unique differing item | Surface rule and answer rationale for editorial review; avoid relying on color alone. |

## Cross-cutting findings

1. **Navigation:** studio-navigation.ts had a hardcoded list missing Sudoku,
   Kakuro, Nonogram, Mirror Drawing and Odd One Out. Updated it to cover the
   released registry while preserving rejection of external/unknown targets.
   Registry parity is tested.
2. **Navigation latency:** workspace.tsx kept data only in component state,
   so leaving a page discarded it. Added an account-scoped in-memory React
   Query cache for shared workspace reads. Fresh revisits reuse data; stale
   reads revalidate without replacing it with a loading screen. Active jobs
   retain polling. Writes through the shared request helper and legacy book
   screens invalidate workspace queries. Account changes remove old queries;
   no private data is persisted to localStorage. This does not convert every
   legacy component to a query hook or guarantee cross-device live updates.
3. **Search:** project/job search previously requested on every keystroke.
   Added a 300 ms debounce. Server validation and ownership remain unchanged.
4. **Orientation:** corrected the Production header label, made the dashboard
   useful across all engines instead of labeling every project Word Search,
   and added direct shortcuts. Hover transitions respect reduced motion.
5. **Visual consistency:** existing indigo, white and slate design tokens
   match the approved workbench. Remaining source-level inconsistency:
   long forms and dense inspectors are still independently composed;
   shared panels/fields/tabs do not yet enforce every spec detail. Prioritize
   field errors, responsive inspector behavior and keyboard focus over
   decorative effects. Screen-reader, 200% zoom, phone and print inspection
   remain necessary.
6. **Scale:** dashboard route currently loads all owned books to derive counts;
   exports list is unbounded and production notes describe a newest-100 cap.
   Plan bounded queries/counts, server filtering and pagination with stable
   tie-breaks. Do not silently hide older items.
7. **Failure states:** raw shared errors and varied loading/empty messages
   remain across legacy screens. Standardize first-load skeletons, stale-data
   banners, retry, actionable empty states and unsaved warnings. Never treat a
   provider outage as an empty result.
8. **Integrity and security:** preserve server-side ownership checks,
   revision locks, canonical duplicate checks, bounded solvers and protected
   downloads. UI caching is not authorization. Verify logout, user switching,
   concurrent edits and cache invalidation in a real browser after integration.

## Recommended next slices

| Slice | Scope | Acceptance |
|---|---|---|
| A | Shared form error summary, resource capacity hints, accessible tabs and modal focus | Keyboard reaches each error; focus returns to opener; no lost draft. |
| B | Editor navigator, exact issue links, page/zoom persistence and save conflict UI | Reorder/restore retains IDs and answer references; two tabs cannot silently overwrite. |
| C | Bounded dashboard/export/library/production queries and pagination | Test 1,000 owned records; stable results, no cross-owner rows, no hidden older items. |
| D | Consistent Lab preview/reset, real thumbnails and semantic review | Ten engines preserve deterministic seeds and validation; no unreviewed rights or false quality claims. |
| E | Print/cover/marketing prerequisite panel and export history | Actual PDF geometry and file hashes verified; stale wrap blocked without destroying old output. |
| F | Browser and accessibility pass across 320/390/900/1440 px | Keyboard, reduced motion, 200% zoom, real print outputs, outage and restore scenarios. |

A–E can be planned as independent work where dependencies allow; integrate and
verify shared components before dependent screens. These are recommendations,
not claims of completed features. No schema migration is required for this
change set. Any future schema change needs its own backup and approval.

## Verification boundary

Run the existing stabilization suite, Vitest, type check, lint and build;
then the repository's isolated PostgreSQL/Redis browser/PDF and recovery gates.
Cache tests cover revisit, successful/failed mutation and account switching.
Check real owner Windows display and local Poppler separately. Never use live
Neon data or reset the owner's database for test fixtures.

### Local verification results

- Node stabilization suite: 148 passed, 2 skipped; zero failures.
- Vitest: 50 passed, including three new workspace cache tests.
- TypeScript and production build passed. Build emits existing warnings about
  the deprecated middleware convention and optional BullMQ Valkey adapter.
- Repository-wide lint remains failing: baseline 126 errors / 59 warnings;
  change set 124 errors / 60 warnings. This is existing lint debt, not a
  passing lint gate. Do not suppress the rules to hide it.
- Full isolated service/browser verification and owner Windows visual review
  are separate from these local checks.

### Dependency gate repair

The first PR check found newly reported transitive vulnerabilities in
cron-parser, semver, parse5 and minimatch, unrelated to the UI changes.
Compatible major-version overrides and a regenerated lockfile were verified
with a clean install and npm audit (zero vulnerabilities). The stabilization,
Vitest, type and build checks were repeated with that lockfile.
