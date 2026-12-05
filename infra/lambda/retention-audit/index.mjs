/* global console, process, URL */

import pg from 'pg';

const dayMs = 86_400_000;
const thresholdDays = [22, 27, 30];
const readCountsSql = `
  WITH timestamps AS (
    SELECT 'channel' AS kind, COALESCE("metadataFetchedAt", "createdAt") AS fetched_at
    FROM "app"."YouTubeChannel"
    UNION ALL
    SELECT 'broadcast' AS kind, COALESCE("apiFetchedAt", "createdAt") AS fetched_at
    FROM "app"."ScheduledBroadcast"
  )
  SELECT
    COUNT(*) FILTER (WHERE kind = 'channel' AND fetched_at <= $1::timestamptz) AS channels_22,
    COUNT(*) FILTER (WHERE kind = 'channel' AND fetched_at <= $2::timestamptz) AS channels_27,
    COUNT(*) FILTER (WHERE kind = 'channel' AND fetched_at <= $3::timestamptz) AS channels_30,
    COUNT(*) FILTER (WHERE kind = 'broadcast' AND fetched_at <= $1::timestamptz) AS broadcasts_22,
    COUNT(*) FILTER (WHERE kind = 'broadcast' AND fetched_at <= $2::timestamptz) AS broadcasts_27,
    COUNT(*) FILTER (WHERE kind = 'broadcast' AND fetched_at <= $3::timestamptz) AS broadcasts_30
  FROM timestamps
  WHERE fetched_at <= $1::timestamptz
`;

const getConnectionOptions = (secret) => {
  const credentials = JSON.parse(secret);
  const url = new URL(credentials.url);
  const user = decodeURIComponent(url.username);
  const password = decodeURIComponent(url.password);
  const database = decodeURIComponent(url.pathname.slice(1));
  if (
    !['postgresql:', 'postgres:'].includes(url.protocol) ||
    !/^oshi_retention_audit(?:\.[a-z0-9]{20})?$/.test(user) ||
    !url.hostname ||
    !password ||
    !database ||
    (credentials.ca !== undefined && (typeof credentials.ca !== 'string' || !credentials.ca.trim()))
  ) {
    throw new Error('Invalid retention audit connection configuration');
  }
  return {
    host: url.hostname,
    port: Number(url.port || 5432),
    user,
    password,
    database,
    // Use explicit TLS settings so connection-string options cannot disable verification.
    ssl: { rejectUnauthorized: true, ca: credentials.ca },
    connectionTimeoutMillis: 4_000,
    query_timeout: 7_000,
  };
};

export const readAuditCounts = async (
  secret,
  asOf,
  createClient = (options) => new pg.Client(options),
) => {
  const client = createClient(getConnectionOptions(secret));
  // An idle connection may fail between statements. Active queries also reject.
  client.on('error', () => {});
  try {
    await client.connect();
    await client.query('BEGIN READ ONLY');
    await client.query("SET LOCAL statement_timeout = '5s'");
    const cutoffs = thresholdDays.map((days) => new Date(asOf.getTime() - days * dayMs));
    const {
      rows: [row],
    } = await client.query(readCountsSql, cutoffs);
    return thresholdDays.map((days) => {
      const channels = Number(row?.[`channels_${days}`] ?? NaN);
      const broadcasts = Number(row?.[`broadcasts_${days}`] ?? NaN);
      if (![channels, broadcasts].every((count) => Number.isSafeInteger(count) && count >= 0)) {
        throw new Error('Invalid retention audit counts');
      }
      return { days, channels, broadcasts };
    });
  } finally {
    // Closing the connection rolls back the read-only transaction.
    await client.end();
  }
};

export const createRetentionAuditHandler =
  ({ namespace, getSecret, putMetricData, query = readAuditCounts, log = console.log }) =>
  async ({ scheduledTime }) => {
    const timestamp = new Date(scheduledTime);
    if (typeof scheduledTime !== 'string' || Number.isNaN(timestamp.getTime())) {
      throw new Error('Missing retention audit schedule timestamp');
    }

    let counts;
    try {
      counts = await query(await getSecret(), timestamp);
    } catch {
      // The original error can contain a URL, credentials or a server response.
      log(JSON.stringify({ status: 'UNKNOWN' }));
    }

    const metric = (MetricName, Value) => ({
      MetricName,
      Timestamp: timestamp,
      Unit: 'Count',
      Value,
    });
    const data = [metric('RetentionAuditFailed', counts ? 0 : 1)];
    if (counts) {
      const severity =
        counts.findLastIndex(({ channels, broadcasts }) => channels + broadcasts > 0) + 1;
      log(JSON.stringify({ counts }));
      data.push(metric('RetentionAgeSeverity', severity));
    }
    try {
      await putMetricData({ Namespace: namespace, MetricData: data });
    } catch {
      throw new Error('Retention audit metric publication failed');
    }
  };

let runtimeHandler;
export const handler = async (event) => {
  runtimeHandler ??= Promise.all([
    import('@aws-sdk/client-cloudwatch'),
    import('@aws-sdk/client-secrets-manager'),
  ]).then(([{ CloudWatch }, { SecretsManager }]) => {
    const cloudWatch = new CloudWatch();
    const secrets = new SecretsManager();
    return createRetentionAuditHandler({
      namespace: process.env.METRIC_NAMESPACE,
      getSecret: async () => {
        const value = await secrets.getSecretValue({
          SecretId: process.env.DB_SECRET_NAME,
          VersionStage: 'AWSCURRENT',
        });
        return value.SecretString;
      },
      putMetricData: (params) => cloudWatch.putMetricData(params),
    });
  });
  return (await runtimeHandler)(event);
};
