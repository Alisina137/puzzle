# Stabilization checkpoint (not phase acceptance)

The owner reports intermittent export and failed book retrieval. Freeze new features.
Read-only Neon check: 51 ready books, 1501 linked puzzles, 4 underfilled, 2 overfilled, 1 missing solution. Do not delete or regenerate existing records automatically.
Confirmed code findings: GET books imports an eager queue through a barrel, service suppresses errors, dashboard expects the wrong response shape, generation can be started in API and worker, save operations lack a transaction, worker can overwrite quality score and readiness, PDF renderer ignores selected version, export history is tied to local files. Previous npm audit reported 12 vulnerabilities.
First corrective change: isolate book list reads from queue startup; preserve response shape; bounded retry only for transient read errors; explicit diagnostics and retry UI; read-only local doctor.
Verification: six pure read-retry tests passed in an isolated Node runtime; full dependency install, build, API integration and browser verification not performed (sandbox GitHub DNS resolution failure). Actual local fetch failure requires HTTP/doctor output.
Next gates: complete API/auth tests; single generation owner with idempotency and transaction; reconcile counts and versions on isolated database; export/preflight and storage tests; dependency upgrade and security review; full regression on isolated data before main integration of feature work.
