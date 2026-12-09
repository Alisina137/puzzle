#!/usr/bin/env bash
set -euo pipefail
# This script may ONLY use the disposable PostgreSQL container from CI.
test "$PUZZLE_TEST_ISOLATED" = "1"
test "$DATABASE_URL" = "postgresql://puzzle_test:local_ci_password@127.0.0.1:5432/puzzle_stabilization"
container="$1"
test -n "$container"
test "$(docker inspect --format '{{.Config.Image}}' "$container")" = "postgres:15-alpine"
test "$(docker exec "$container" printenv POSTGRES_DB)" = "puzzle_stabilization"
test "$(docker exec "$container" printenv POSTGRES_USER)" = "puzzle_test"
scratch="$(mktemp -d)"
trap 'rm -rf "$scratch"' EXIT
docker exec "$container" pg_dump -U puzzle_test -d puzzle_stabilization -Fc --no-owner --no-privileges > "$scratch/backup.dump"
test -s "$scratch/backup.dump"
docker exec "$container" createdb -U puzzle_test puzzle_restore_test
docker exec -i "$container" pg_restore --exit-on-error --no-owner --no-privileges -U puzzle_test -d puzzle_restore_test < "$scratch/backup.dump"
# Compare every public table's count and ordered row digest, including JSON and relation data.
cat > "$scratch/check.sql" <<'SQL'
SELECT format('SELECT %L, count(*), md5(coalesce(string_agg(md5(row_to_json(t)::text), %L ORDER BY md5(row_to_json(t)::text)), %L)) FROM %I.%I t;', tablename, '', '', schemaname, tablename)
FROM pg_tables WHERE schemaname='public' ORDER BY tablename
\gexec
SQL
for db in puzzle_stabilization puzzle_restore_test; do
  docker exec -i "$container" psql -XAt -v ON_ERROR_STOP=1 -U puzzle_test -d "$db" < "$scratch/check.sql" > "$scratch/$db.txt"
done
test -s "$scratch/puzzle_stabilization.txt"
diff -u "$scratch/puzzle_stabilization.txt" "$scratch/puzzle_restore_test.txt"
echo "PASS isolated PostgreSQL backup/restore, all public table counts and row digests match"
