#!/usr/bin/env bash
# Applies stubs + all migrations on a throwaway database, then runs tenant isolation tests.
# Usage: PGHOST=... PGPORT=... PGUSER=postgres ./supabase/tests/run.sh
set -euo pipefail
cd "$(dirname "$0")/../.."
DB=${RLS_DB:-hesabyar_rls_test}
dropdb --if-exists "$DB"; createdb "$DB"
psql -v ON_ERROR_STOP=1 -q -d "$DB" -f supabase/tests/00_supabase_stub.sql
for f in supabase/migrations/*.sql; do echo "migrate $f"; psql -v ON_ERROR_STOP=1 -q -d "$DB" -f "$f" 2>&1 | grep -v NOTICE || true; done
psql -v ON_ERROR_STOP=1 -q -d "$DB" -f supabase/tests/10_tenant_isolation.sql
psql -v ON_ERROR_STOP=1 -q -d "$DB" -f supabase/tests/20_subscriptions.sql
psql -v ON_ERROR_STOP=1 -q -d "$DB" -f supabase/tests/30_payments.sql
dropdb "$DB"
