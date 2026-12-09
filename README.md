# PuzzleForge Studio

PuzzleForge Studio is a local-first web application for building verified, printable puzzle worksheets and books. It uses Next.js 16, React 19, TypeScript, Prisma/PostgreSQL, Redis-backed background generation, and an embedded-font PDF composer.

## Puzzle engines

| Engine | Puzzle format |
| --- | --- |
| Word Search | Hidden words with configurable directions and a verified solution |
| Maze | Perfect pathfinding maze with one entrance, one exit and a canonical path |
| Word Scramble | Deterministic scrambled-word problems, hints and verified answers |
| Crossword | Connected numbered Across/Down word grid with deterministic anagram or first-letter clues |
| Secret Code | Reusable number-to-letter substitution across a puzzle, useful revealed letters and verified answers |

Every engine supports repeatable signed seeds and shared project workflows. Crossword v1 deliberately uses transparent anagram/initial clues, **not purported dictionary definitions**. Word sources must be valid Latin-letter vocabularies; broader script and dictionary support can be added later.

## Local development (Windows PowerShell)

Use Node 24.x, npm, a configured local `.env` (see `.env.example`), PostgreSQL/Neon and Redis.

```powershell
cd D:\projects\puzzle
npm ci --no-audit --no-fund
npm run db:generate
npm run doctor
npm run dev:all
```

Open **http://127.0.0.1:3000**. `npm run dev:all` starts the web application and background worker together. If npm gets `ECONNRESET` while downloading Prisma, repair the network/dependency installation before attempting to launch the worker; do not delete your database or environment secrets.

## Verification

```powershell
npm run test:stabilization
npm run type-check
npm run build
```

The GitHub Actions stabilization suite also runs Vitest, npm audit, isolated HTTP/worker/PDF checks, real-browser project acceptance across all released engines, and database backup/restore tests. It uses disposable local CI databases and does not modify live Neon data.

## Workflows and permissions

- **Puzzle Lab** offers generator presets, preview, private word resources and solution inspection.
- **Projects** supports saved recipes, background generation, candidate replacements, history, reordering, rights review and consistent numbering.
- **Page Composer** previews measured layouts for digital and print sizes including A4, Letter and 6×9 inches.
- **Export Center** provides owner-scoped, revision-checked PDF downloads and separately generated answer files.
- Private resources and uploaded words require usage-rights review before commercial export. Attestation is not independent legal verification.

The software currently targets **local development**. No Netlify deployment or mobile build is required for ordinary project updates, and additive Phase 5–7 engine additions do not require live database migrations.

## Phase documentation

See `docs/PHASE-02.md` through `docs/PHASE-07.md` for the incremental feature requirements, testing gates and compatibility notes.

## License

MIT.
