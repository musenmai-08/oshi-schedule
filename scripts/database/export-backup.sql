-- BACKUP_DATABASE_URL is set within the backup container.
BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY;
SELECT pg_export_snapshot() AS backup_snapshot \gset
\setenv BACKUP_SNAPSHOT :backup_snapshot
\! pg_dump --no-password --dbname="$BACKUP_DATABASE_URL" --snapshot="$BACKUP_SNAPSHOT" --schema app --format custom --no-owner --no-privileges --file /backup/app.dump
\if :SHELL_ERROR
DO $$ BEGIN RAISE EXCEPTION 'Backup dump failed'; END $$;
\endif

\copy (SELECT migration_name, checksum FROM app._prisma_migrations WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL ORDER BY migration_name) TO '/backup/state.csv' WITH (FORMAT csv, HEADER)

\o /backup/retention.json
SELECT jsonb_build_object(
  'capturedAt', transaction_timestamp(),
  'channels', (
    SELECT jsonb_build_object('count', count(*), 'oldestFetchedAt', min(coalesce("metadataFetchedAt", "createdAt")))
    FROM app."YouTubeChannel"
  ),
  'broadcasts', (
    SELECT jsonb_build_object('count', count(*), 'oldestFetchedAt', min(coalesce("apiFetchedAt", "createdAt")))
    FROM app."ScheduledBroadcast"
  )
);
\o
COMMIT;
