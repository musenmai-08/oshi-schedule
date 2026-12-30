-- Run once as the app owner; no password is embedded in this file.
BEGIN;
CREATE ROLE oshi_backup_reader NOLOGIN NOINHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE
  NOREPLICATION NOBYPASSRLS CONNECTION LIMIT 3;
ALTER ROLE oshi_backup_reader SET default_transaction_read_only = on;
GRANT USAGE ON SCHEMA app TO oshi_backup_reader;
GRANT SELECT ON ALL TABLES IN SCHEMA app TO oshi_backup_reader;
GRANT SELECT ON ALL SEQUENCES IN SCHEMA app TO oshi_backup_reader;
ALTER DEFAULT PRIVILEGES IN SCHEMA app GRANT SELECT ON TABLES TO oshi_backup_reader;
ALTER DEFAULT PRIVILEGES IN SCHEMA app GRANT SELECT ON SEQUENCES TO oshi_backup_reader;

DO $$
BEGIN
  IF has_database_privilege('oshi_backup_reader', current_database(), 'CREATE')
     OR EXISTS (SELECT FROM pg_namespace n WHERE n.nspname IN ('app','public','auth','storage')
       AND has_schema_privilege('oshi_backup_reader', n.oid, 'CREATE'))
     OR EXISTS (SELECT FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
       WHERE n.nspname IN ('app','public','auth','storage') AND c.relkind IN ('r','p','v','m','f')
       AND CASE WHEN c.relkind IN ('r','p','v','m','f') THEN (has_table_privilege('oshi_backup_reader', c.oid, 'INSERT,UPDATE,DELETE,TRUNCATE,TRIGGER')
         OR has_any_column_privilege('oshi_backup_reader', c.oid, 'INSERT,UPDATE')
         OR (n.nspname <> 'app' AND has_any_column_privilege('oshi_backup_reader', c.oid, 'SELECT'))) ELSE false END)
     OR EXISTS (SELECT FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
       WHERE n.nspname = 'app' AND c.relkind = 'S'
       AND CASE WHEN c.relkind = 'S' THEN has_sequence_privilege('oshi_backup_reader', c.oid, 'USAGE,UPDATE') ELSE false END)
  THEN RAISE EXCEPTION 'Unexpected effective privileges for backup reader';
  END IF;
END $$;
COMMIT;
