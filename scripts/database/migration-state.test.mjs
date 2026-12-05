import assert from 'node:assert/strict';
import { Buffer } from 'node:buffer';
import { execFile } from 'node:child_process';
import { mkdtemp, mkdir, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import process from 'node:process';
import test from 'node:test';
import { promisify } from 'node:util';
import {
  assertMigrationStatesEqual,
  assertMigrationStatePrefix,
  bindBackupDump,
  createBackupMetadata,
  parseDatabaseMigrationState,
  repositoryMigrationState,
} from './migration-state.mjs';

const run = promisify(execFile);

test('binds ordered migration IDs to the exact migration.sql checksums', async () => {
  const root = await mkdtemp(join(tmpdir(), 'oshi-migrations-'));
  await mkdir(join(root, '002_second'));
  await mkdir(join(root, '001_first'));
  await writeFile(join(root, '001_first/migration.sql'), 'select 1;\n');
  await writeFile(join(root, '002_second/migration.sql'), 'select 2;\n');
  const state = await repositoryMigrationState(root);
  assert.deepEqual(
    state.map(({ name }) => name),
    ['001_first', '002_second'],
  );
  assert.match(state[0].checksum, /^[a-f0-9]{64}$/);
  assert.notEqual(state[0].checksum, state[1].checksum);
});

test('rejects missing, reordered, or changed database migrations', () => {
  const state = parseDatabaseMigrationState('migration_name,checksum\n001_first,abc\n');
  assert.deepEqual(state, [{ name: '001_first', checksum: 'abc' }]);
  assert.throws(() => assertMigrationStatesEqual(state, []), /does not match/);
  assert.throws(
    () => assertMigrationStatesEqual(state, [{ name: '001_first', checksum: 'changed' }]),
    /does not match/,
  );
  assert.doesNotThrow(() =>
    assertMigrationStatePrefix([state[0], { name: '002_second', checksum: 'def' }], state),
  );
  assert.throws(
    () => assertMigrationStatePrefix([{ name: '001_first', checksum: 'changed' }], state),
    /does not match/,
  );
});

test('records an exact dump digest and binds S3 identity only after a matching upload', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'oshi-backup-manifest-'));
  const dumpPath = join(directory, 'backup.dump');
  await writeFile(dumpPath, 'abc');
  const backup = await createBackupMetadata(
    {
      capturedAt: '2026-12-04T00:55:00+00:00',
      channels: { count: 3, oldestFetchedAt: '2026-11-06T01:00:00+09:00' },
      broadcasts: { count: 0, oldestFetchedAt: null },
    },
    dumpPath,
    'database/app.dump',
  );
  assert.deepEqual(backup.youtubeApiData, {
    channels: {
      count: 3,
      oldestFetchedAt: '2026-11-05T16:00:00.000Z',
      deleteBy: '2026-12-05T16:00:00.000Z',
    },
    broadcasts: { count: 0, oldestFetchedAt: null, deleteBy: null },
  });
  assert.equal(backup.dump.sizeBytes, 3);
  assert.equal(
    backup.dump.sha256,
    'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
  );
  const manifest = {
    schemaVersion: 1,
    kind: 'backup',
    gitCommit: 'a'.repeat(40),
    migrations: [],
    backup,
  };
  const head = {
    ETag: '"digest"',
    Metadata: { sha256: backup.dump.sha256 },
    ContentLength: 3,
    ChecksumType: 'FULL_OBJECT',
    ChecksumSHA256: Buffer.from(backup.dump.sha256, 'hex').toString('base64'),
    ServerSideEncryption: 'AES256',
  };
  assert.equal(bindBackupDump(manifest, head).backup.dump.eTag, '"digest"');
  assert.throws(() => bindBackupDump(manifest, { ...head, ContentLength: 2 }), /does not match/);
  assert.throws(() => bindBackupDump(manifest, { ...head, Metadata: {} }), /does not match/);
  assert.throws(() => bindBackupDump(manifest, { ...head, ChecksumSHA256: 'bad' }), /SHA-256/);
});

test('the restore command still verifies both legacy and enriched v1 manifests', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'oshi-backup-restore-'));
  const statePath = join(directory, 'state.csv');
  const fullState = await repositoryMigrationState();
  const migrations = fullState.slice(0, 1);
  const csv = [
    'migration_name,checksum',
    ...migrations.map(({ name, checksum }) => `${name},${checksum}`),
  ];
  await writeFile(statePath, csv.join('\n'));
  const manifest = { schemaVersion: 1, kind: 'backup', gitCommit: 'a'.repeat(40), migrations };
  const manifestPath = join(directory, 'migrations.json');
  for (const metadata of [{}, { backup: { capturedAt: '2026-12-04T00:55:00.000Z' } }]) {
    await writeFile(manifestPath, JSON.stringify({ ...manifest, ...metadata }));
    await run(process.execPath, [
      'scripts/database/migration-state.mjs',
      'verify-restored',
      statePath,
      manifestPath,
      manifest.gitCommit,
    ]);
  }
});
