# Phase 19: Project editor
- A: One ownership-checked editor snapshot; bounded reads, spinner and retry.
  Searchable, paginated puzzle navigator, previous/next, persistent session
  selection and zoom. Project changes retain server-side revision checks.
- B: Quality findings link to the exact puzzle by stable puzzle identity,
  not the possibly changed display number. Deep links retain the selected slot.
- C: Revision conflicts preserve local edits. Review the latest version before
  explicitly discarding or applying title/layout changes. Reorder and removal
  must be repeated after reloading; no automatic overwrite. The measured layout
  composer has the same explicit review boundary.

No production database changes or live deployment. Existing legacy editors and
exports remain available. Browser acceptance covers delayed/failed detail
loads, selection and zoom, quality navigation and a rejected revision.
