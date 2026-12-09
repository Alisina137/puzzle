# Phase 07 — Crossword and Secret Code

## Scope
Adds two versioned, opt-in engines to PuzzleForge Studio: **Crossword** and **Secret Code**, alongside Word Search, Maze and Word Scramble. Both use deterministic signed seeds, approved frozen source revisions, owner-only preview, strict content/answer validation and the existing worker, project editor, page composer, PDF export and recovery workflows.

### Crossword
- Reproducibly place 4–12 words, length 3–15, into an interconnected Across/Down square grid (9–21 cells).
- Validate every crossing and answer, numbering, orientation, adjacency, clue text and connectedness.
- Generate numbered Across and Down clues. The v1 clue modes are **anagram** and **first-letter**: they are intentionally not presented as dictionary definitions or AI-generated factual clues.
- Show filled or unfilled grids in Puzzle Lab and project editor. Measured print plans draw black blocks, numbered white cells, clue lists and separate solved grids.

### Secret Code
- Choose 3–12 distinct words and generate one deterministic, bijective letter-to-number substitution (1–26) per puzzle.
- Reveal 1–8 numbered letter hints according to difficulty, and retain one consistent codebook for every encoded word.
- Validate the full alphabet bijection, each encoded word, canonical word checksum and each hint. Answer pages include the decoded words.
- Render number groups, decoder hints and answer lines with measured readable text in digital and print PDFs.

### Common workflow
1. Puzzle Lab: pick Crossword or Secret Code, difficulty, source and seed; generate and toggle solutions.
2. Create a worksheet or puzzle book using that frozen recipe.
3. Queue and resume worker generation, inspect puzzle versions, accept or discard replacements, reorder and archive.
4. In Layout, review measured pages and preflight warnings; export the revision-bound embedded-font PDFs and separately stored answer pages via Export Center.
5. Previously generated Word Search, Maze and Word Scramble puzzles continue using their original engine and data contract.

## Safety and permissions
- The preview API requires a valid user session and checks ownership of private resource revisions.
- User-supplied words must be valid Latin-letter words; malformed or insufficient resources fail safely.
- Rights attestations are retained and commercial export remains blocked for unreviewed resources.
- Stored answers are validated before generation completion, replacement acceptance, quality reporting and export.
- No live Neon migration, Android native runtime change or Netlify deployment is required.
- Existing data and export history are retained; changes are additive.

## Acceptance
- Determinism and corruption unit tests for both engines across difficulty presets.
- PDF tests for A4 Crossword, 6×9 Secret Code print, separate answer files, font embedding, tamper/rights rejection.
- Isolated browser tests for authentication, private resources, Lab, wizard, background worker, canonical answers, replacement, reorder, measured PDF and mobile widths for both engines.
- Existing Phase 2–6 end-to-end tests, unit suite, Vitest, TypeScript, production build, npm audit, worker/HTTP regression and isolated DB backup/restore.
- Only merge after a green run of the complete branch tests, and independently reverify the merge commit.

## Windows local commands
```powershell
cd D:\projects\puzzle
git pull --ff-only origin main
npm ci --no-audit --no-fund
npm run db:generate
npm run doctor
npm run dev:all
```
