#!/bin/sh
set -eu

psql -v ON_ERROR_STOP=1 \
  -v db_name="$POSTGRES_DB" \
  -v ro_password="$UNIVERSITY_PASSWORD" \
  --username "$POSTGRES_USER" \
  --dbname "$POSTGRES_DB" <<-SQL
CREATE ROLE sigba_readonly LOGIN PASSWORD :'ro_password';
GRANT CONNECT ON DATABASE :"db_name" TO sigba_readonly;
GRANT USAGE ON SCHEMA public TO sigba_readonly;
GRANT SELECT ON ALL TABLES IN SCHEMA public TO sigba_readonly;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT ON TABLES TO sigba_readonly;
SQL