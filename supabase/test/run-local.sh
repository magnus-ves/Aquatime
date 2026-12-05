#!/usr/bin/env bash
# Kjør migrasjonene mot en lokal Postgres (krever postgresql-server installert)
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
PGDATA="${PGDATA:-/tmp/livredning-pg}"
BIN=/usr/lib/postgresql/16/bin
AS=""; if [ "$(id -u)" = 0 ]; then AS="runuser -u postgres --"; mkdir -p "$PGDATA"; chown postgres "$PGDATA"; fi
if [ ! -f "$PGDATA/PG_VERSION" ]; then $AS "$BIN/initdb" -D "$PGDATA" -U postgres -A trust >/dev/null; fi
$AS "$BIN/pg_ctl" -D "$PGDATA" status >/dev/null 2>&1 || $AS "$BIN/pg_ctl" -D "$PGDATA" -o "-p 54329 -k /tmp" -l "$PGDATA/log" start -w >/dev/null
psql() { command psql -h /tmp -p 54329 -U postgres -v ON_ERROR_STOP=1 -q "$@"; }
psql -c "drop database if exists livredning_test" -c "create database livredning_test"
psql -d livredning_test -f "$here/stub.sql"
for f in "$here"/../migrations/*.sql; do echo "-> $(basename "$f")"; psql -d livredning_test -f "$f"; done
for f in "$here"/test_*.sql; do [ -e "$f" ] || continue; echo "== $(basename "$f")"; psql -d livredning_test -f "$f"; done
echo OK
