import assert from 'node:assert/strict';
import test from 'node:test';
import { createBackupAuditHandler } from '../../infra/lambda/production-monitoring/backup-audit.mjs';
import {
  dayMs,
  summarizeBackupRetention,
} from '../../infra/lambda/production-monitoring/backup-manifest.mjs';

const scheduledTime = '2026-12-04T00:55:00Z';
const now = Date.parse(scheduledTime);
const iso = (ms) => new Date(ms).toISOString();
const migrations = {
  schemaVersion: 1,
  kind: 'backup',
  gitCommit: 'a'.repeat(40),
  migrations: [{ name: 'baseline', checksum: 'b'.repeat(64) }],
};
const generation = (name, { ageMs, captureAgeMs = 60_000, legacy = false } = {}) => {
  const key = `database/2026/12/04/app-${name}`;
  const dump = {
    Key: `${key}.dump`,
    Size: 300,
    ETag: '"dump"',
    LastModified: new Date(now - captureAgeMs + 20_000),
  };
  const manifest = { Key: `${key}.migrations.json`, Size: 700, ETag: '"manifest"' };
  const backup = summarizeBackupRetention({
    capturedAt: iso(now - captureAgeMs),
    channels: { count: 0, oldestFetchedAt: null },
    broadcasts:
      ageMs === undefined
        ? { count: 0, oldestFetchedAt: null }
        : { count: 1, oldestFetchedAt: iso(now - ageMs) },
  });
  backup.dump = { key: dump.Key, sizeBytes: dump.Size, sha256: 'c'.repeat(64), eTag: dump.ETag };
  return { dump, manifest, contents: legacy ? { ...migrations } : { ...migrations, backup } };
};

const invoke = async (t, pages, backups) => {
  const listObjects = t.mock.fn(async ({ ContinuationToken }) => {
    const index = Number(ContinuationToken ?? '0');
    if (pages instanceof Error) throw pages;
    return {
      Contents: pages[index],
      IsTruncated: index + 1 < pages.length,
      NextContinuationToken: index + 1 < pages.length ? String(index + 1) : undefined,
    };
  });
  const readManifest = t.mock.fn(async (key, eTag) => {
    const backup = backups.find(({ manifest }) => manifest.Key === key);
    assert.equal(eTag, backup.manifest.ETag);
    if (backup.contents instanceof Error) throw backup.contents;
    return JSON.stringify(backup.contents);
  });
  const putMetricData = t.mock.fn();
  const log = t.mock.fn();
  const namespace = 'test/BackupAudit';
  await createBackupAuditHandler({
    bucket: 'bucket',
    namespace,
    listObjects,
    readManifest,
    putMetricData,
    now: () => now,
    log,
  })({ scheduledTime });
  assert.equal(putMetricData.mock.callCount(), 1);
  const [request] = putMetricData.mock.calls[0].arguments;
  assert.equal(request.Namespace, namespace);
  for (const datum of request.MetricData) assert.equal(datum.Timestamp.toISOString(), iso(now));
  return {
    listObjects,
    readManifest,
    metrics: Object.fromEntries(
      request.MetricData.map(({ MetricName, Value }) => [MetricName, Value]),
    ),
    log: JSON.parse(log.mock.calls[0].arguments[0]),
  };
};

test('audits every S3 page and uses data age instead of object age', async (t) => {
  const latest = generation('latest', { ageMs: 27 * dayMs - 1 });
  const urgent = generation('urgent', { captureAgeMs: 2 * dayMs, ageMs: 27 * dayMs });
  const compliance = generation('compliance', { captureAgeMs: 3 * dayMs, ageMs: 30 * dayMs });
  const result = await invoke(
    t,
    [
      [latest.dump, latest.manifest, urgent.dump],
      [urgent.manifest, compliance.dump, compliance.manifest],
    ],
    [latest, urgent, compliance],
  );
  assert.deepEqual(
    result.listObjects.mock.calls.map(({ arguments: [call] }) => call),
    [
      { Bucket: 'bucket', Prefix: 'database/', ContinuationToken: undefined },
      { Bucket: 'bucket', Prefix: 'database/', ContinuationToken: '1' },
    ],
  );
  assert.equal(result.readManifest.mock.callCount(), 3);
  assert.deepEqual(result.metrics, {
    BackupAuditUnknown: 0,
    BackupIntegrityOrFreshnessFailed: 0,
    BackupUrgentData: 1,
    BackupComplianceViolation: 1,
  });
  assert.equal(result.log.urgent, 1);
  assert.equal(result.log.compliance, 1);
  assert.equal(result.log.latestVerifiedCapturedAt, latest.contents.backup.capturedAt);
});

test('a verified recovery emits zero health and age metrics, including an empty snapshot', async (t) => {
  const backup = generation('fresh-empty');
  const result = await invoke(t, [[backup.dump, backup.manifest]], [backup]);
  assert.deepEqual(result.metrics, {
    BackupAuditUnknown: 0,
    BackupIntegrityOrFreshnessFailed: 0,
    BackupUrgentData: 0,
    BackupComplianceViolation: 0,
  });
});

test('detects a stale or absent verified generation, including the 24 hour boundary', async (t) => {
  const backup = generation('stale', { captureAgeMs: dayMs });
  for (const [objects, snapshots] of [
    [[backup.dump, backup.manifest], [backup]],
    [[], []],
  ]) {
    const result = await invoke(t, [objects], snapshots);
    assert.equal(result.metrics.BackupIntegrityOrFreshnessFailed, 1);
    assert.equal(result.log.stale, true);
  }
});

test('flags missing files, identity mismatches and inconsistent retention metadata', async (t) => {
  const dumpOnly = generation('dump-only');
  const manifestOnly = generation('manifest-only');
  const wrongETag = generation('bad-etag');
  wrongETag.dump.ETag = '"replacement"';
  const wrongSize = generation('bad-size');
  wrongSize.dump.Size += 1;
  const wrongDeadline = generation('bad-deadline', { ageMs: 27 * dayMs });
  wrongDeadline.contents.backup.youtubeApiData.broadcasts.deleteBy = scheduledTime;
  const result = await invoke(
    t,
    [
      [
        dumpOnly.dump,
        manifestOnly.manifest,
        wrongETag.dump,
        wrongETag.manifest,
        wrongSize.dump,
        wrongSize.manifest,
        wrongDeadline.dump,
        wrongDeadline.manifest,
      ],
    ],
    [wrongETag, wrongSize, wrongDeadline],
  );
  assert.equal(result.log.invalid, 5);
  assert.deepEqual(result.metrics, { BackupAuditUnknown: 1, BackupIntegrityOrFreshnessFailed: 1 });
});

test('legacy and unreadable manifests remain unknown alongside a known urgent backup', async (t) => {
  const legacy = generation('legacy', { legacy: true });
  const unreadable = generation('unreadable');
  unreadable.contents = new Error('private S3 response');
  const urgent = generation('urgent', { ageMs: 30 * dayMs - 1 });
  const backups = [legacy, unreadable, urgent];
  const result = await invoke(
    t,
    [backups.flatMap(({ dump, manifest }) => [dump, manifest])],
    backups,
  );
  assert.equal(result.log.unknown, 2);
  assert.deepEqual(result.metrics, {
    BackupAuditUnknown: 1,
    BackupUrgentData: 1,
  });
});

test('a legacy-only bucket stays unknown until freshness and data age can be verified', async (t) => {
  const legacy = generation('legacy', { legacy: true });
  const result = await invoke(t, [[legacy.dump, legacy.manifest]], [legacy]);
  assert.deepEqual(result.metrics, { BackupAuditUnknown: 1 });
});

test('S3 listing failure publishes only UNKNOWN and keeps its error out of logs', async (t) => {
  const result = await invoke(t, new Error('private S3 error'), []);
  assert.deepEqual(result.metrics, { BackupAuditUnknown: 1 });
  assert.deepEqual(result.log, { event: 'backup_audit', status: 'UNKNOWN' });
});

test('a stopped metric stream produces no replacement sample', async (t) => {
  const putMetricData = t.mock.fn(async () => {
    throw new Error('metrics unavailable');
  });
  const handler = createBackupAuditHandler({
    bucket: 'bucket',
    namespace: 'test/BackupAudit',
    listObjects: async () => ({ IsTruncated: false }),
    putMetricData,
    now: () => now,
    log: t.mock.fn(),
  });
  await assert.rejects(handler({ scheduledTime }), /metrics unavailable/);
  assert.equal(putMetricData.mock.callCount(), 1);
});
