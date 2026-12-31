# Phase 18: Shared UI and feedback

## Scope
Preserve the private local-first workbench, its existing design tokens and
server-side authorization. No schema, production database or deployment changes.

- A: Shared feedback surfaces, keyboard section navigation and native modal
  dialogs with Escape and focus restoration. Project rename and permanent
  deletion use the dialog; typed confirmation remains mandatory.
- B: Linked field-group validation in the book and mixed-book creators,
  count and resource capacity guidance, and unsaved-change warnings for
  non-autosaved mixed books and production recipes. The single-book wizard
  retains its existing session draft recovery.
- C: First-load skeletons for dashboard, projects, library, jobs, exports and
  production; cached results remain visible during refresh. Offline status
  distinguishes an unavailable uncached view from an empty result. Private
  cache stays account-scoped in memory, not persistent browser storage.

## Verification
- TypeScript and production build passed locally.
- Stabilization: 148 passed, 2 skipped. Vitest: 54 passed, including feedback,
  dialog, unsaved-warning and cache tests.
- Repository-wide lint remains an existing failure (124 errors / 59 warnings);
  no rules were disabled. CI does not currently enforce this lint command.
- The isolated GitHub browser gate includes the new phase18-browser script.
  Real Windows visual review remains an owner-side check.
