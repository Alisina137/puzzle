# Phase 20: Bounded workspace lists
Source: recommended slice C in UX-PRODUCT-AUDIT-2026-12-30.md.
Keep the existing private workbench, database schema and authorization model.

## Scope
- Dashboard counts run in the database; only six recent projects and five
  active books are hydrated. Review counts include incomplete ready books.
- Exports, production batches/recipes/bundles and bundle source selection
  use stable, owner-scoped 20-row pages with totals and server-side filters.
  Archived production batches and recipes can be viewed separately.
- Library pages show current revisions only, with search, source, sort and
  archive filters. Legacy immutable resource metadata is scanned in bounded
  batches, deduplicated by root and counted before paging. This still has a
  linear metadata scan; a future indexed revision table would require an
  approved migration. No word-array payload is returned by list endpoints.
- Resource pickers and theme checklists search and page without losing selected
  IDs. Worksheet draft selection and legacy export history also expose pages.
- A pre-hydration login form cannot submit credentials in a URL: it uses POST
  and stays disabled until mounted.

## Acceptance
The isolated database script exercises 1,000 records per major list, stable
pagination, filtering, latest archived revisions and cross-owner denial.
The browser script exercises paging, search and selection through real routes.
Both refuse non-test database URLs. Existing authorization and file validation
remain server-side. No production data, schema or deployment is changed.

## Code 6 / Code 7
The Stabilization verification workflow supports manual Code 6 dispatch from
main with the exact main SHA. A passing full run on the same candidate and
scope can be reused. Code 7 first requires that full gate, then follows the
authorized release process; the verification workflow itself never releases.
