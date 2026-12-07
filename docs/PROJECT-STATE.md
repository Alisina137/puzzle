# PuzzleForge Studio project state

## Scope and delivery
- Product Specification v1.0, SDW v8. Phase P01 active, not accepted.
- Web-only responsive Next.js application; Netlify deployment explicitly skipped; no EAS/mobile binary.
- Local integrated Next.js frontend/API and worker; Neon and Upstash retained. No live schema changes authorized.
- Existing routes: /login, /register, /dashboard, /books, /books/new, /books/[bookId], /books/[bookId]/preview, /books/[bookId]/quality, /settings. Keep legacy routes until P02 replacement passes.
- Node 24, npm lockfile, Prisma 5.22, Next 14.2.35, BullMQ/Redis, PDFKit. npm run dev:all starts local web and worker.
- Baseline main b5136a33274ed558d570cb180adcd245e98c2bfd.

## Baseline evidence
Owner confirmed all seven checks: local app opens, existing login, dashboard, existing book, generate five puzzles, preview puzzle and solution, PDF export. Redis TCP and REST PONG; remote Neon read verified. This is owner-reported behavior, not agent-executed automated tests. No credentials or personal local paths recorded.

## Findings and pending P01 gates
- Legacy dashboard reads the wrong API response shape; new owner-scoped summary endpoint avoids that mismatch.
- Existing migration history differs from current Prisma schema. Live database already contains legacy records. Do not reset, seed or use db push on existing data. Rehearse backup/restore and compare schemas on disposable branch before migration.
- Existing audit reported 12 vulnerable dependency paths (2 critical, 5 high, 5 moderate). Next/Zod/UUID upgrades may be breaking. Do not publish or expose beyond loopback; controlled upgrades and regenerated lockfile need install/build/test access.
- P01 shell work prepared on working branch; verify keyboard/mobile, auth/access denial, dashboard counts/error states, sign out, existing book flow and export. Profile/preferences, safe system diagnostics, worker heartbeat, detailed security audit, backup/restore, original export artifacts and full acceptance remain pending.
- Direct sandbox Git clone fails DNS; connector can read/write repository, but actual package install, build, typecheck and browser test remain unverified. Do not mark P01 complete or proceed to P02 until required gates pass.
