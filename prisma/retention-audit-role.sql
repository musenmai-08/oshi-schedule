-- Run once as the app schema owner. Set the password and enable LOGIN separately.
BEGIN;

CREATE ROLE oshi_retention_audit NOLOGIN NOINHERIT NOSUPERUSER NOCREATEDB NOCREATEROLE
  NOREPLICATION NOBYPASSRLS CONNECTION LIMIT 2;
ALTER ROLE oshi_retention_audit SET default_transaction_read_only = on;

GRANT USAGE ON SCHEMA app TO oshi_retention_audit;
GRANT SELECT ("metadataFetchedAt", "createdAt")
  ON app."YouTubeChannel" TO oshi_retention_audit;
GRANT SELECT ("apiFetchedAt", "createdAt")
  ON app."ScheduledBroadcast" TO oshi_retention_audit;

-- Effective privileges include PUBLIC, even with NOINHERIT.
DO $$
BEGIN
  IF has_database_privilege('oshi_retention_audit', current_database(), 'CREATE')
     OR EXISTS (
       SELECT FROM pg_namespace AS n
       WHERE n.nspname IN ('app', 'public', 'auth', 'storage')
         AND has_schema_privilege('oshi_retention_audit', n.oid, 'CREATE')
     )
     OR EXISTS (
       SELECT FROM pg_class AS c
       JOIN pg_namespace AS n ON n.oid = c.relnamespace
       WHERE n.nspname IN ('app', 'public', 'auth', 'storage')
         AND c.relkind IN ('r', 'p', 'v', 'm', 'f')
         AND (
           has_table_privilege('oshi_retention_audit', c.oid, 'INSERT,UPDATE,DELETE,TRUNCATE')
           OR has_any_column_privilege('oshi_retention_audit', c.oid, 'INSERT,UPDATE')
           OR EXISTS (
             SELECT FROM pg_attribute AS a
             WHERE a.attrelid = c.oid AND a.attnum > 0 AND NOT a.attisdropped
               AND has_column_privilege('oshi_retention_audit', c.oid, a.attnum, 'SELECT')
               AND NOT (
                 n.nspname = 'app'
                 AND (
                   (c.relname = 'YouTubeChannel' AND a.attname IN ('metadataFetchedAt', 'createdAt'))
                   OR (c.relname = 'ScheduledBroadcast' AND a.attname IN ('apiFetchedAt', 'createdAt'))
                 )
               )
           )
         )
     )
  THEN
    RAISE EXCEPTION 'Unexpected effective privileges for retention audit role';
  END IF;
END
$$;

COMMIT;
