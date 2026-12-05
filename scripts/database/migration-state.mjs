import { createHash } from 'node:crypto';
import { Buffer } from 'node:buffer';
import console from 'node:console';
import { createReadStream } from 'node:fs';
import { readdir, readFile, stat, writeFile } from 'node:fs/promises';
import process from 'node:process';
import { pathToFileURL } from 'node:url';
import {
  isBackupMigrationManifest,
  isDumpIdentity,
  isETag,
  summarizeBackupRetention,
} from '../../infra/lambda/production-monitoring/backup-manifest.mjs';

const digest = (value) => createHash('sha256').update(value).digest('hex');

export const repositoryMigrationState = async (migrationsDirectory = 'prisma/migrations') => {
  const names = (await readdir(migrationsDirectory, { withFileTypes: true }))
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort();
  return Promise.all(
    names.map(async (name) => ({
      name,
      checksum: digest(await readFile(`${migrationsDirectory}/${name}/migration.sql`)),
    })),
  );
};

export const parseDatabaseMigrationState = (text) => {
  const lines = text.trim().split(/\r?\n/).filter(Boolean);
  if (lines.shift() !== 'migration_name,checksum')
    throw new Error('migration state CSV header is invalid');
  return lines.map((line) => {
    const separator = line.indexOf(',');
    if (separator < 1) throw new Error('migration state CSV row is invalid');
    return { name: line.slice(0, separator), checksum: line.slice(separator + 1) };
  });
};

export const assertMigrationStatesEqual = (expected, actual) => {
  if (JSON.stringify(expected) !== JSON.stringify(actual))
    throw new Error('database migration state does not match repository migrations');
};

export const assertMigrationStatePrefix = (repository, database) => {
  assertMigrationStatesEqual(repository.slice(0, database.length), database);
};

export const createBackupMetadata = async (snapshot, dumpPath, key) => {
  const retention = summarizeBackupRetention(snapshot);
  const hash = createHash('sha256');
  for await (const chunk of createReadStream(dumpPath)) hash.update(chunk);
  const dump = { key, sizeBytes: (await stat(dumpPath)).size, sha256: hash.digest('hex') };
  if (!isDumpIdentity(dump)) throw new Error('Invalid backup dump');
  return { ...retention, dump };
};

export const bindBackupDump = (manifest, head) => {
  const dump = manifest?.backup?.dump;
  if (
    !isBackupMigrationManifest(manifest) ||
    !isDumpIdentity(dump) ||
    !isETag(head?.ETag) ||
    dump.sizeBytes !== head.ContentLength ||
    dump.sha256 !== head.Metadata?.sha256 ||
    typeof head.ChecksumSHA256 !== 'string' ||
    !head.ChecksumSHA256 ||
    head.ServerSideEncryption !== 'AES256'
  ) {
    throw new Error('Uploaded dump does not match the backup manifest');
  }
  if (
    head.ChecksumType === 'FULL_OBJECT' &&
    head.ChecksumSHA256 !== Buffer.from(dump.sha256, 'hex').toString('base64')
  )
    throw new Error('Uploaded dump SHA-256 does not match the backup manifest');
  return { ...manifest, backup: { ...manifest.backup, dump: { ...dump, eTag: head.ETag } } };
};

const writeManifest = (path, manifest) =>
  writeFile(path, `${JSON.stringify(manifest, null, 2)}\n`, { mode: 0o600 });

const main = async () => {
  const [command, statePath, manifestPath, expectedCommit, snapshotPath, dumpPath, dumpKey] =
    process.argv.slice(2);
  if (command === 'bind-backup-dump') {
    const manifest = JSON.parse(await readFile(manifestPath, 'utf8'));
    const head = JSON.parse(await readFile(statePath, 'utf8'));
    await writeManifest(manifestPath, bindBackupDump(manifest, head));
    return;
  }
  if (!['create', 'create-backup', 'verify', 'verify-restored'].includes(command ?? ''))
    throw new Error(
      'usage: migration-state.mjs <create|create-backup|verify|verify-restored> <state.csv> <manifest.json> [commit] [snapshot.json dump-path dump-key]\n' +
        '       migration-state.mjs bind-backup-dump <head.json> <manifest.json>',
    );

  const repository = await repositoryMigrationState();
  if (command === 'create' || command === 'create-backup') {
    const database = parseDatabaseMigrationState(await readFile(statePath, 'utf8'));
    if (command === 'create') assertMigrationStatesEqual(repository, database);
    else assertMigrationStatePrefix(repository, database);
    if (!expectedCommit) throw new Error('create requires an exact Git commit');
    const manifest = {
      schemaVersion: 1,
      kind: command === 'create' ? 'release' : 'backup',
      gitCommit: expectedCommit,
      migrations: database,
    };
    if (command === 'create-backup') {
      if (!snapshotPath || !dumpPath || !dumpKey)
        throw new Error('Backup requires snapshot and dump metadata');
      manifest.backup = await createBackupMetadata(
        JSON.parse(await readFile(snapshotPath, 'utf8')),
        dumpPath,
        dumpKey,
      );
    }
    await writeManifest(manifestPath, manifest);
    return;
  }

  const manifest = JSON.parse(await readFile(manifestPath, 'utf8'));
  if (manifest.schemaVersion !== 1 || !Array.isArray(manifest.migrations))
    throw new Error('migration manifest is invalid');
  if (expectedCommit && manifest.gitCommit !== expectedCommit)
    throw new Error('migration manifest Git commit does not match the release');
  if (manifest.kind === 'release') assertMigrationStatesEqual(repository, manifest.migrations);
  else if (manifest.kind === 'backup') assertMigrationStatePrefix(repository, manifest.migrations);
  else throw new Error('migration manifest kind is invalid');
  if (command === 'verify-restored') {
    const restored = parseDatabaseMigrationState(await readFile(statePath, 'utf8'));
    assertMigrationStatesEqual(manifest.migrations, restored);
  }
};

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : 'migration state verification failed');
    process.exitCode = 1;
  });
