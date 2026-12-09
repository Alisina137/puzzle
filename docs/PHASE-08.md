# Phase 08 — Sudoku Engine

## Scope
Sudoku is the sixth released PuzzleForge Studio engine, adding number-grid puzzles to Word Search, Maze, Word Scramble, Crossword and Secret Code. Every Sudoku is deterministically generated from a frozen signed 32-bit seed; 4×4 (2×2 boxes), 6×6 (2×3 boxes) and 9×9 (3×3 boxes) are supported. Difficulty labels Easy, Medium, Hard and Expert have separate size-specific clue targets, with measured solver node counts and recorded clue/uniqueness evidence. The difficulty label describes the requested clue-removal preset; it is **not** a claim of independently calibrated human solving difficulty.

## Solver and validation
- A bounded exact backtracking solver uses minimum-remaining-values selection and row/column/box bitmasks, stops after finding 2 solutions, and fails closed when the search budget is exceeded.
- Generation starts with a valid completed grid, shuffles digits, rows within bands and columns within stacks, then removes individual or rotationally paired clues only when the board remains uniquely solvable.
- The validator independently rejects malformed board dimensions, bad digits, conflicting givens, invalid answers, missing or inconsistent difficulty evidence, asymmetric givens when symmetry is requested, zero/multiple solutions and solver timeouts. The canonical answer is compared against the independently solved grid.

## User flow
1. Puzzle Lab → Sudoku: choose 4×4, 6×6 or 9×9, Easy/Medium/Hard/Expert, symmetry and seed; generate a server-verified preview and reveal the solution.
2. Create a book or worksheet using the same frozen recipe and signed seed. Sudoku does not depend on external word lists or rights-attested resources.
3. Use the existing authenticated queue/worker, partial recovery and revision-safe editor for puzzle generation, reorder, replacements, historical solution checks, archive and status.
4. Use the measured Page Composer and Export Center to render numbered Sudoku grids and independent solution pages in A4, Letter and print trims including 6×9. The PDF uses the approved embeddable font, strong box dividers and page-fit preflight.

## Acceptance gates
- Engine determinism/uniqueness for 4/6/9 × all four difficulty labels × symmetric/non-symmetric modes and multiple seeds.
- Negative fixtures: conflicting givens, corrupted answer, missing/changed difficulty evidence, multi-solution, bad geometry and exhausted search budget.
- Unit export: A4, Letter via existing layout suite, 6×9 print, separate answer file, missing rights, duplicate puzzles, corrupted answers and incompatible density.
- Full isolated browser acceptance: authentication, all sizes, forged settings rejection, wizard settings transfer, worker generation, canonical solution, version replacement, reorder, measured export, PDF download and mobile overflow.
- Repeat all Phase 02–07 regressions, TypeScript, production build, npm audit, isolated HTTP/worker tests and PostgreSQL backup/restore.

## Boundaries
No live database changes, no new Android native runtime and no Netlify deploy. Continue local web development. Difficulty evidence measures clue count and bounded solver work rather than claiming a human-derived proficiency grade. Unsupported geometry is not exposed.

## Local verification
```powershell
cd D:\projects\puzzle
git pull --ff-only origin main
npm ci --no-audit --no-fund
npm run db:generate
npm run doctor
npm run test:stabilization
npm run type-check
npm run build
npm run dev:all
```
