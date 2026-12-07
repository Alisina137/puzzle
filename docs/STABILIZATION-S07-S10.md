# S07–S10 stabilization candidate

S07 dependency audit: baseline 12 (2 critical, 5 high, 5 moderate). Candidate Next 16, React 19, Zod 4, patched transitive dependencies; fresh audit of first candidate reported zero. Do not merge before clean install, audit, typecheck, build and HTTP/worker/PDF suite pass.

S07 security: cross-origin mutation checks, declared body length limit, security headers, no wildcard remote image optimizer, safe API errors, shared theme/category mutation requires explicitly configured SHARED_LIBRARY_ADMIN_EMAIL (schema has no owner field). Use the exact existing owner's email; do not configure an unregistered identity. Default shared catalog read-only; personal wordlists remain owned. Existing user credentials retained; no live writes.

S08: conservative Neon timeouts and connection limits only where unset, bounded read recovery for book library, retry guidance, cancellable fetch and online refresh, safe DNS/TCP diagnostics. P1001 is a real network error; no code can guarantee connectivity. Remote Neon query returned 51 books and active compute, pooling disabled. Do not switch hosts silently; direct URL must be confirmed locally. No environment secret values recorded.

S09/S10: extend isolated CI and enforce security audit. Windows browser/real services and existing legacy integrity repair remain owner-side. No database schema changes, deployment, or destructive recovery.
