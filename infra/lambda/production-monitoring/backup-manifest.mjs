export const dayMs = 86_400_000;
export const backupPrefix = 'database/';
export const manifestSuffix = '.migrations.json';
export const dumpSuffix = '.dump';
export const maxManifestBytes = 1024 * 1024;

const isoTimestamp = (value) => {
  if (typeof value !== 'string' || !/^\d{4}-\d\d-\d\dT/.test(value)) return NaN;
  return Date.parse(value);
};

export const summarizeBackupRetention = (snapshot) => {
  const captured = isoTimestamp(snapshot?.capturedAt);
  if (!Number.isFinite(captured)) throw new Error('Invalid backup snapshot timestamp');
  const youtubeApiData = {};
  for (const category of ['channels', 'broadcasts']) {
    const { count, oldestFetchedAt } = snapshot[category] ?? {};
    if (!Number.isSafeInteger(count) || count < 0) throw new Error('Invalid backup data count');
    if (count === 0) {
      if (oldestFetchedAt !== null) throw new Error('Invalid timestamp for empty backup category');
      youtubeApiData[category] = { count, oldestFetchedAt: null, deleteBy: null };
      continue;
    }
    const oldest = isoTimestamp(oldestFetchedAt);
    if (!Number.isFinite(oldest) || oldest > captured)
      throw new Error('Invalid oldest backup data timestamp');
    youtubeApiData[category] = {
      count,
      oldestFetchedAt: new Date(oldest).toISOString(),
      deleteBy: new Date(oldest + 30 * dayMs).toISOString(),
    };
  }
  return { capturedAt: new Date(captured).toISOString(), youtubeApiData };
};

export const isBackupMigrationManifest = (manifest) =>
  manifest?.schemaVersion === 1 &&
  manifest.kind === 'backup' &&
  /^[a-f0-9]{40}$/.test(manifest.gitCommit) &&
  Array.isArray(manifest.migrations) &&
  manifest.migrations.every(
    (migration) =>
      typeof migration?.name === 'string' &&
      migration.name.length > 0 &&
      /^[a-f0-9]{64}$/.test(migration.checksum),
  );

export const isDumpIdentity = (dump) =>
  typeof dump?.key === 'string' &&
  dump.key.startsWith(backupPrefix) &&
  dump.key.endsWith(dumpSuffix) &&
  Number.isSafeInteger(dump.sizeBytes) &&
  dump.sizeBytes > 0 &&
  /^[a-f0-9]{64}$/.test(dump.sha256);

export const isETag = (tag) => typeof tag === 'string' && /^"[^"\r\n]+"$/.test(tag);
