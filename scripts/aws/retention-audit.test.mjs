import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  createRetentionAuditHandler,
  readAuditCounts,
} from '../../infra/lambda/retention-audit/index.mjs';

const event = { scheduledTime: '2026-12-04T00:55:00Z' };
const asOf = new Date(event.scheduledTime);
const namespace = 'test/RetentionAudit';
const secret = JSON.stringify({
  url: 'postgresql://oshi_retention_audit.abcdefghijklmnopqrst:local%23fixture@example.com:5432/postgres?sslmode=disable',
  ca: 'test-ca',
});
const fixtureCounts = {
  channels_22: '3',
  channels_27: '2',
  channels_30: '1',
  broadcasts_22: '2',
  broadcasts_27: '1',
  broadcasts_30: '0',
};
const countsFor = (severity) =>
  [22, 27, 30].map((days, index) => ({
    days,
    channels: Number(index < severity),
    broadcasts: 0,
  }));
const metric = (MetricName, Value) => ({ MetricName, Value, Timestamp: asOf, Unit: 'Count' });

test('the query uses a read-only transaction, TLS and inclusive UTC cutoffs', async (t) => {
  const query = t.mock.fn(async () => ({ rows: [fixtureCounts] }));
  const client = {
    on: t.mock.fn(),
    connect: t.mock.fn(),
    query,
    end: t.mock.fn(),
  };
  const createClient = t.mock.fn(() => client);

  const counts = await readAuditCounts(secret, asOf, createClient);

  assert.deepEqual(counts, [
    { days: 22, channels: 3, broadcasts: 2 },
    { days: 27, channels: 2, broadcasts: 1 },
    { days: 30, channels: 1, broadcasts: 0 },
  ]);
  assert.deepEqual(createClient.mock.calls[0].arguments[0].ssl, {
    rejectUnauthorized: true,
    ca: 'test-ca',
  });
  assert.equal(createClient.mock.calls[0].arguments[0].password, 'local#fixture');
  assert.equal(client.connect.mock.callCount(), 1);
  assert.equal(client.end.mock.callCount(), 1);
  assert.equal(query.mock.callCount(), 3);
  assert.deepEqual(query.mock.calls[0].arguments, ['BEGIN READ ONLY']);
  assert.deepEqual(query.mock.calls[1].arguments, ["SET LOCAL statement_timeout = '5s'"]);
  const [sql, cutoffs] = query.mock.calls[2].arguments;
  assert.match(sql, /COALESCE\("metadataFetchedAt", "createdAt"\)/);
  assert.match(sql, /COALESCE\("apiFetchedAt", "createdAt"\)/);
  assert.equal([...sql.matchAll(/fetched_at <= \$[123]::timestamptz/g)].length, 7);
  assert.deepEqual(
    cutoffs.map((date) => date.toISOString()),
    ['2026-11-12T00:55:00.000Z', '2026-11-07T00:55:00.000Z', '2026-11-04T00:55:00.000Z'],
  );
});

test('the audit refuses runtime or migration login names before opening a connection', async (t) => {
  const createClient = t.mock.fn();
  await assert.rejects(
    readAuditCounts(secret.replace('oshi_retention_audit', 'oshi_runtime'), asOf, createClient),
  );
  await assert.rejects(
    readAuditCounts(secret.replace('oshi_retention_audit', 'postgres'), asOf, createClient),
  );
  assert.equal(createClient.mock.callCount(), 0);
});

test('healthy, warning, urgent and compliance results publish the corresponding severity', async (t) => {
  for (const severity of [0, 1, 2, 3]) {
    const counts = countsFor(severity);
    const getSecret = t.mock.fn(async () => secret);
    const publish = t.mock.fn();
    const log = t.mock.fn();
    const query = t.mock.fn(async () => counts);
    await createRetentionAuditHandler({ namespace, getSecret, query, putMetricData: publish, log })(
      event,
    );
    assert.deepEqual(query.mock.calls[0].arguments, [secret, asOf]);
    assert.deepEqual(publish.mock.calls[0].arguments, [
      {
        Namespace: namespace,
        MetricData: [metric('RetentionAuditFailed', 0), metric('RetentionAgeSeverity', severity)],
      },
    ]);
    assert.deepEqual(JSON.parse(log.mock.calls[0].arguments[0]), { counts });
  }
});

test('a DB connection failure publishes UNKNOWN and a later successful audit clears it', async (t) => {
  let unavailable = true;
  const connect = t.mock.fn(async () => {
    if (unavailable) throw new Error('DB error containing postgres://role:private@example.com');
  });
  const client = {
    on: t.mock.fn(),
    connect,
    end: t.mock.fn(),
    query: async () => ({ rows: [fixtureCounts] }),
  };
  const publish = t.mock.fn();
  const log = t.mock.fn();
  const getSecret = t.mock.fn(async () => secret);
  const handler = createRetentionAuditHandler({
    namespace,
    getSecret,
    query: (value, at) => readAuditCounts(value, at, () => client),
    putMetricData: publish,
    log,
  });

  await handler(event);
  assert.deepEqual(publish.mock.calls[0].arguments[0].MetricData, [
    metric('RetentionAuditFailed', 1),
  ]);
  assert.deepEqual(log.mock.calls[0].arguments, ['{"status":"UNKNOWN"}']);
  assert.equal(client.end.mock.callCount(), 1);

  unavailable = false;
  await handler(event);
  assert.deepEqual(publish.mock.calls[1].arguments[0].MetricData, [
    metric('RetentionAuditFailed', 0),
    metric('RetentionAgeSeverity', 3),
  ]);
  assert.equal(getSecret.mock.callCount(), 2);
  assert.equal(client.end.mock.callCount(), 2);
});

test('metric publication failure leaves a missing sample and does not expose an SDK error', async (t) => {
  const putMetricData = t.mock.fn(async () => {
    throw new Error('SDK private detail');
  });
  const handler = createRetentionAuditHandler({
    namespace,
    getSecret: async () => secret,
    query: async () => countsFor(0),
    putMetricData,
    log: t.mock.fn(),
  });
  await assert.rejects(handler(event), /^Error: Retention audit metric publication failed$/);
  assert.equal(putMetricData.mock.callCount(), 1);
});
