# S07–S10 stabilization — isolated CI verified

S07 dependency audit: baseline 12 (2 critical, 5 high, 5 moderate). Candidate Next 16, React 19, Zod 4, patched transitive dependencies; fresh audit of first candidate reported zero. Clean install, zero-vulnerability audit, typecheck, build and isolated HTTP/worker/PDF suite passed.

S07 security: cross-origin mutation checks, declared body length limit, security headers, no wildcard remote image optimizer, safe API errors, shared theme/category mutation requires explicitly configured SHARED_LIBRARY_ADMIN_EMAIL (schema has no owner field). Use the exact existing owner's email; do not configure an unregistered identity. Default shared catalog read-only; personal wordlists remain owned. Existing user credentials retained; no live writes.

S08: conservative Neon timeouts and connection limits only where unset, bounded read recovery for book library, retry guidance, cancellable fetch and online refresh, safe DNS/TCP diagnostics. P1001 is a real network error; no code can guarantee connectivity. Remote Neon query returned 51 books and active compute, pooling disabled. Do not switch hosts silently; direct URL must be confirmed locally. No environment secret values recorded.

S09/S10: extend isolated CI and enforce security audit. Windows browser/real services and existing legacy integrity repair remain owner-side. No database schema changes, deployment, or destructive recovery.

## Release evidence
- GitHub Actions run 47859599671, successful on code commit 1277b3b374363cccf910173df0e46826a90746a3.
- Resolved Next 16.5.1, React/React DOM 19.3.1, NextAuth 4.24.15, Zod 4.6.7, Vitest 4.1.12. Audit reports zero known vulnerabilities at verification time, not a security certification.
- Node-native tests, 47 Vitest tests, generated route types, TypeScript, build and isolated HTTP/worker/PDF smoke all passed. No production service credentials were used in CI.
- Direct database connectivity on the owner's PC, real browser acceptance, interruption during active generation, backup/restore rehearsal, full request-stream size enforcement, distributed rate limiting, full commercial PDF certification, and explicit legacy integrity repair remain unverified or deferred. Keep the app loopback-only. No live records or schemas were changed. No deployment.
- Local update requires npm ci due to lockfile changes. Keep the existing .env; confirm the direct Neon hostname and use npm run doctor. Shared library writes default to disabled; to enable set SHARED_LIBRARY_ADMIN_EMAIL to the exact email of an existing trusted account. No secrets are recorded here.
- Final integration may include this documentation-only commit after tested source.
