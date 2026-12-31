# Phase 21: Consistent Lab review

Implements audit slice D without changing the ten engines, generation contracts,
ownership, rights, or saved projects.

- Lab cards use deterministic, independently validated, solution-free samples
  generated from each engine. The static SVGs do not contain answer keys.
- Search and category filters show a clear empty state and reset action.
- Each Lab explains the relevant editorial checks, including crossword clue
  limitations, source rights, solver evidence and print readability.
- Reset requires confirmation. Cancel preserves the current inputs and preview;
  confirm restores the page's defaults without altering saved projects.
- Preview and solution controls remain engine-specific where the format requires
  different behavior. No automated score is presented as a human playtest.

## Verification
Run `npm run test:lab-samples`, the Lab session tests, type checking and the
production build. The isolated browser check exercises catalog filters and
reset across all ten routes. Rebuild sample assets with
`node --import tsx scripts/generate-lab-samples.ts` when engine output changes.
The browser test refuses non-test database URLs. No schema migration, live
database operation, paid service or deployment is part of this phase.

## Verification routing (SDW v15)
Routine pushes and pull requests run the focused development job. The existing
full `checks` job runs only through the exact-main-SHA Code 6 dispatch, which
Code 7 must run or reuse before release. The repository had no required main
branch checks or rulesets when this routing was changed. If protections are
added later, align their required checks without weakening the full gate.
