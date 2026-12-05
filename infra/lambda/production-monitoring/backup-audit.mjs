/* global console, process */

import {
  backupPrefix,
  dayMs,
  dumpSuffix,
  isBackupMigrationManifest,
  isDumpIdentity,
  isETag,
  manifestSuffix,
  maxManifestBytes,
  summarizeBackupRetention,
} from './backup-manifest.mjs';

const listGenerations = async (bucket, listObjects) => {
  const generations = new Map();
  let unknownObjects = 0;
  let continuationToken;
  do {
    const page = await listObjects({
      Bucket: bucket,
      Prefix: backupPrefix,
      ContinuationToken: continuationToken,
    });
    for (const item of page.Contents ?? []) {
      const { Key: key } = item;
      if (key?.endsWith('/') && item.Size === 0) continue;
      const suffix = [dumpSuffix, manifestSuffix].find((value) => key?.endsWith(value));
      if (!suffix || !key.startsWith(backupPrefix)) {
        unknownObjects += 1;
        continue;
      }
      const generation = key.slice(0, -suffix.length);
      if (!generations.has(generation)) generations.set(generation, {});
      generations.get(generation)[suffix] = item;
    }
    const next = page.NextContinuationToken;
    if (page.IsTruncated && (!next || next === continuationToken)) {
      throw new Error('Incomplete S3 backup listing');
    }
    continuationToken = page.IsTruncated ? next : undefined;
  } while (continuationToken);
  return { generations, unknownObjects };
};

const reviewGeneration = async (objects, readManifest, now) => {
  const dump = objects[dumpSuffix];
  const manifestObject = objects[manifestSuffix];
  if (
    !dump ||
    !manifestObject ||
    !Number.isSafeInteger(dump.Size) ||
    dump.Size <= 0 ||
    !Number.isSafeInteger(manifestObject.Size) ||
    manifestObject.Size <= 0 ||
    manifestObject.Size > maxManifestBytes ||
    !isETag(manifestObject.ETag)
  )
    return { status: 'invalid_pair' };

  let contents;
  try {
    contents = await readManifest(manifestObject.Key, manifestObject.ETag);
  } catch {
    return { status: 'unreadable_manifest' };
  }

  try {
    const manifest = JSON.parse(contents);
    if (!isBackupMigrationManifest(manifest)) return { status: 'invalid_manifest' };
    if (!Object.hasOwn(manifest, 'backup')) return { status: 'legacy_manifest' };

    const backup = manifest.backup;
    const identity = backup?.dump;
    if (
      !isDumpIdentity(identity) ||
      !isETag(identity.eTag) ||
      identity.key !== dump.Key ||
      identity.sizeBytes !== dump.Size ||
      identity.eTag !== dump.ETag
    )
      return { status: 'dump_mismatch' };

    const retention = summarizeBackupRetention({
      ...backup.youtubeApiData,
      capturedAt: backup.capturedAt,
    });
    const capturedAt = Date.parse(retention.capturedAt);
    const uploadedAt = dump.LastModified?.getTime();
    if (
      backup.capturedAt !== retention.capturedAt ||
      capturedAt > now ||
      !Number.isFinite(uploadedAt) ||
      capturedAt >= uploadedAt + 1_000
    )
      return { status: 'invalid_manifest' };

    let ageSeverity = 0;
    for (const [category, info] of Object.entries(retention.youtubeApiData)) {
      const declared = backup.youtubeApiData[category];
      if (
        declared.oldestFetchedAt !== info.oldestFetchedAt ||
        declared.deleteBy !== info.deleteBy
      ) {
        return { status: 'invalid_manifest' };
      }
      if (info.count > 0) {
        const age = now - Date.parse(info.oldestFetchedAt);
        if (age >= 30 * dayMs) ageSeverity = 2;
        else if (age >= 27 * dayMs) ageSeverity = Math.max(ageSeverity, 1);
      }
    }
    return { status: 'verified', capturedAt, ageSeverity };
  } catch {
    return { status: 'invalid_manifest' };
  }
};

export const auditBackups = async ({ bucket, listObjects, readManifest, now }) => {
  const { generations, unknownObjects } = await listGenerations(bucket, listObjects);
  const summary = {
    generations: generations.size,
    unknownObjects,
    invalid: 0,
    unknown: 0,
    urgent: 0,
    compliance: 0,
    stale: false,
  };
  let latest;
  for (const objects of generations.values()) {
    const result = await reviewGeneration(objects, readManifest, now);
    switch (result.status) {
      case 'verified':
        latest = Math.max(latest ?? -Infinity, result.capturedAt);
        if (result.ageSeverity === 1) summary.urgent += 1;
        if (result.ageSeverity === 2) summary.compliance += 1;
        break;
      case 'legacy_manifest':
      case 'unreadable_manifest':
        summary.unknown += 1;
        break;
      default:
        summary.invalid += 1;
    }
  }
  summary.stale =
    latest === undefined ? generations.size === 0 && unknownObjects === 0 : now - latest >= dayMs;
  return {
    ...summary,
    latestVerifiedCapturedAt: latest === undefined ? null : new Date(latest).toISOString(),
  };
};

export const createBackupAuditHandler =
  ({
    bucket,
    namespace,
    listObjects,
    readManifest,
    putMetricData,
    now = Date.now,
    log = console.log,
  }) =>
  async ({ scheduledTime }) => {
    const timestamp = new Date(scheduledTime);
    if (typeof scheduledTime !== 'string' || Number.isNaN(timestamp.getTime())) {
      throw new Error('Missing backup audit schedule timestamp');
    }

    let summary;
    try {
      summary = await auditBackups({ bucket, listObjects, readManifest, now: now() });
    } catch {
      log(JSON.stringify({ event: 'backup_audit', status: 'UNKNOWN' }));
    }

    const metric = (MetricName, Value) => ({
      MetricName,
      Timestamp: timestamp,
      Unit: 'Count',
      Value,
    });
    const unknown =
      !summary || summary.unknown > 0 || summary.unknownObjects > 0 || summary.invalid > 0;
    const data = [metric('BackupAuditUnknown', Number(unknown))];
    if (summary) {
      log(
        JSON.stringify({
          event: 'backup_audit',
          status: unknown ? 'UNKNOWN' : 'COMPLETE',
          ...summary,
        }),
      );
      // A partial audit can establish a failure but cannot clear a prior alarm.
      for (const [name, breached] of [
        ['BackupIntegrityOrFreshnessFailed', summary.invalid > 0 || summary.stale],
        ['BackupUrgentData', summary.urgent > 0 || summary.compliance > 0],
        ['BackupComplianceViolation', summary.compliance > 0],
      ]) {
        if (!unknown || breached) data.push(metric(name, Number(breached)));
      }
    }
    await putMetricData({ Namespace: namespace, MetricData: data });
  };

let runtimeHandler;
export const runBackupAudit = async (event) => {
  runtimeHandler ??= Promise.all([
    import('@aws-sdk/client-cloudwatch'),
    import('@aws-sdk/client-s3'),
  ]).then(([{ CloudWatch }, { S3 }]) => {
    const cloudWatch = new CloudWatch();
    const s3 = new S3();
    const bucket = process.env.BACKUP_AUDIT_BUCKET;
    return createBackupAuditHandler({
      bucket,
      namespace: process.env.BACKUP_AUDIT_NAMESPACE,
      listObjects: (params) => s3.listObjectsV2(params),
      readManifest: async (key, eTag) => {
        const object = await s3.getObject({ Bucket: bucket, Key: key, IfMatch: eTag });
        return object.Body.transformToString();
      },
      putMetricData: (params) => cloudWatch.putMetricData(params),
    });
  });
  return (await runtimeHandler)(event);
};
