# Phase 05 — Maze Puzzle Engine

## Scope
Adds a second released engine, **Maze**, to PuzzleForge Studio without replacing Word Search or modifying existing database tables. All new Maze content uses a versioned deterministic depth-first spanning-tree generator with a reproducible signed seed, 4–40 rows and columns, two boundary openings, reciprocal walls, a unique interior route and a canonical solved path.

## User workflow
- **Puzzle Lab → Maze**: choose a difficulty preset or custom geometry, change the seed, inspect the maze and reveal the verified route, then open a new Maze project with those settings.
- **Create project**: choose Maze independently of Word Search, configure geometry, select worksheet/book and start the existing BullMQ generation pipeline. The frozen engine type, settings and seed are stored in project metadata.
- **Project editor**: Maze previews, puzzle reorder, replacement proposals, version history, and solutions share the existing project authorization and revision checks.
- **Page composer**: supports Maze wall vectors and solution paths using the same revision-bound measured layout and independent stored export snapshots. Exports use the local embeddable TTF and maintain the established file integrity checks.

## Validation
The validator rejects disconnected graphs, loops, mismatched reciprocal walls, additional or missing openings, incorrect endpoints, repeated cells, steps across walls, and malformed answer arrays. A perfect connected acyclic graph necessarily has exactly one path between entrance and exit. Word Search validation remains independent.

## Intentional boundaries
- Maze uses a rectangular square-cell grid. Hexagonal/triangular mazes and aesthetic braided mazes are not included in this phase.
- Maze PDF export uses the measured vector composer. The earlier Word Search-specific quick PDF engine is retained for existing books and is not used for Maze books.
- The preview is generated locally from the frozen deterministic seed. The server independently regenerates and validates the saved book; preview is not uploaded as trusted puzzle content.
- Local first: no Netlify deployment, live Neon migration or mobile build is required. The user still needs a complete local `npm ci`, working environment configuration, and accessible Redis/Postgres.

## Acceptance commands
```powershell
cd D:\projects\puzzle
npm ci
npm run db:generate
npm run doctor
npm run test:stabilization
npm run type-check
npm run build
npm run dev:all
```

See GitHub Actions stabilization workflow for isolated tests, HTTP/worker regression, browser acceptance, PDF files and PostgreSQL backup/restore rehearsal.
