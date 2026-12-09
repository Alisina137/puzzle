# Phase 06 — Word Scramble Engine

## Released scope
Word Scramble is the third opt-in PuzzleForge engine, after Word Search and Maze. It uses a deterministic signed seed and frozen word-source snapshot, supports built-in themes, current private word list revisions, and pasted word sets. Settings include 4–20 unique words, minimum/maximum length 3–16 characters, optional first-letter or length hints, upper/lower presentation and Easy/Medium/Hard/Expert presets. Sources with too few distinct scrambleable words fail before project creation. Entries are deduplicated by their sorted-letter anagram signature to prevent colliding scrambled tokens. Each generated answer must have a true nonidentity letter permutation, correct numbering, matching hint and exact canonical solution data.

## Workflow
1. Open Puzzle Lab → Word Scramble, select a source, generate preview and toggle answers. An authenticated preview API verifies ownership of private resources, validates settings and returns the reproducible result.
2. Create a new worksheet (1–10 puzzles) or book (1–300 puzzles). Word Scramble settings/source/seed are passed through the wizard and frozen in project metadata with the same rights attestation policy as Word Search.
3. Generate through the shared queue/worker; cancellation and retry preserve accepted puzzles, while project editor supports reorder, replacement proposals, historical canonical solutions, archive, recovery and quality validation.
4. Open Layout to measure pages and preflight. The composer renders numbered scrambled words, hints and answer lines; solution pages show canonical answers. Both preview SVG and embedded-font vector PDF use the same stored page plan and profile, including solution placement and page margins. Commercial export remains blocked when a word source has not been approved.
5. Download through the existing authenticated export center; immutable revision snapshots and file integrity checks remain unchanged.

## Validation and acceptance
- Engine unit tests: presets, malformed inputs, deterministic seeds, invalid permutations, hint/solution corruption, 30 distinct puzzles.
- PDF tests: 20-puzzle activity book, separate solution PDF, tampered or duplicate content and missing rights.
- Isolated browser acceptance: signed-in preview, private resource boundary, wizard handoff, background worker, canonical answers, regeneration/versioning, reordering, layout, verified PDF download, 390px viewport and screenshots.
- Re-run all Phase 1–5 regressions, TypeScript, production build, npm audit, isolated PostgreSQL and Redis tests and backup/restore rehearsal.

The independent validator checks letter multiset correspondence and canonical item structure, not dictionary uniqueness of a solved anagram; alternate dictionary words with the same letters can exist. Puzzle instructions and source/theme context should therefore be clear. Word Scramble supports Latin-letter words in v1; other scripts require later localization work.

## Boundaries
No destructive database migrations or live Neon changes. No Android runtime or APK work. Local web development is the target; no routine Netlify deployment is needed.

## Windows local commands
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
