/* global Response, clearTimeout, setTimeout */

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createNotificationHandler } from '../../infra/lambda/production-monitoring/notifications.mjs';
import { createReadinessHandler } from '../../infra/lambda/production-monitoring/readiness.mjs';

const readyUrl = 'https://api.oshi-schedule.com/ready';
const scheduleEvent = { scheduledTime: '2026-12-04T01:00:00Z' };
const healthResponse = () =>
  Response.json({ data: { status: 'ready', service: 'oshi-schedule-api' } });

const probe = ({ fetchReady, timeoutMs, putMetricData }) => {
  const metrics = [];
  const warnings = [];
  return {
    metrics,
    warnings,
    handler: createReadinessHandler({
      url: readyUrl,
      namespace: 'test/Monitoring',
      metricName: 'ReadinessCheckFailed',
      fetchReady,
      timeoutMs,
      putMetricData: putMetricData ?? (async (params) => metrics.push(params)),
      warn: (message) => warnings.push(JSON.parse(message)),
    }),
  };
};

test('readiness probe emits zero for the expected 200 response', async () => {
  const { handler, metrics, warnings } = probe({
    fetchReady: async (url, options) => {
      assert.equal(url, readyUrl);
      assert.equal(options.redirect, 'error');
      assert.equal(options.cache, 'no-store');
      assert.equal(options.signal.aborted, false);
      return healthResponse();
    },
  });

  await handler(scheduleEvent);

  assert.deepEqual(metrics, [
    {
      Namespace: 'test/Monitoring',
      MetricData: [
        {
          MetricName: 'ReadinessCheckFailed',
          Timestamp: new Date(scheduleEvent.scheduledTime),
          Unit: 'Count',
          Value: 0,
        },
      ],
    },
  ]);
  assert.deepEqual(warnings, []);
});

test('readiness probe emits one for HTTP, response contract, and network errors', async (t) => {
  const failures = [
    ['http_503', () => Response.json({ data: { status: 'not_ready' } }, { status: 503 })],
    [
      'http_201',
      () =>
        Response.json({ data: { status: 'ready', service: 'oshi-schedule-api' } }, { status: 201 }),
    ],
    ['invalid_body', () => Response.json({ data: { status: 'ready', service: 'other-service' } })],
    [
      'invalid_body',
      () => Response.json({ data: { status: 'not_ready', service: 'oshi-schedule-api' } }),
    ],
    ['invalid_body', () => new Response('<html>error</html>')],
    [
      'network_error',
      () => {
        throw new Error('socket closed');
      },
    ],
  ];
  for (const [reason, respond] of failures) {
    await t.test(reason, async () => {
      const { handler, metrics, warnings } = probe({ fetchReady: async () => respond() });
      await handler(scheduleEvent);
      assert.equal(metrics[0].MetricData[0].Value, 1);
      assert.deepEqual(warnings, [{ event: 'readiness_probe_failed', reason }]);
    });
  }
});

test('readiness timeout covers HTTP headers and response body', async (t) => {
  for (const stage of ['headers', 'body']) {
    await t.test(stage, async () => {
      const { handler, metrics, warnings } = probe({
        timeoutMs: 10,
        fetchReady: async (_url, { signal }) => {
          // Keep the test runner alive while the unref'ed timeout aborts.
          const waitForAbort = () =>
            new Promise((_, reject) => {
              const keepAlive = setTimeout(() => reject(new Error('abort did not fire')), 250);
              signal.addEventListener(
                'abort',
                () => {
                  clearTimeout(keepAlive);
                  reject(signal.reason);
                },
                { once: true },
              );
            });
          if (stage === 'headers') return waitForAbort();
          return { status: 200, json: waitForAbort };
        },
      });
      await handler(scheduleEvent);
      assert.equal(metrics[0].MetricData[0].Value, 1);
      assert.equal(warnings[0].reason, 'timeout');
    });
  }
});

test('a failed metric submission leaves a gap without emitting a replacement', async () => {
  const submitted = [];
  const { handler } = probe({
    fetchReady: healthResponse,
    putMetricData: async (params) => {
      submitted.push(params);
      throw new Error('CloudWatch unavailable');
    },
  });

  await assert.rejects(handler(scheduleEvent), /CloudWatch unavailable/);
  assert.equal(submitted.length, 1);
});

const topicArn = 'arn:aws:sns:ap-northeast-1:111111111111:existing-alerts';
const legacyQueueUrl = 'https://sqs.ap-northeast-1.amazonaws.com/111111111111/sync-jobs-dlq';
const criticalAlarmNames = ['readiness', 'new-sync-dlq', 'scheduled-missing'];

test('the hourly reminder sends one digest and stops after recovery', async (t) => {
  let recovered = false;
  const describeAlarms = t.mock.fn(async ({ NextToken }) => {
    if (recovered) return { MetricAlarms: [] };
    if (NextToken)
      return {
        MetricAlarms: [
          { AlarmName: 'new-sync-dlq', StateValue: 'ALARM' },
          { AlarmName: 'scheduled-missing', StateValue: 'ALARM', ActionsEnabled: false },
        ],
      };
    return {
      MetricAlarms: [
        {
          AlarmName: 'readiness',
          StateValue: 'ALARM',
          ActionsEnabled: true,
          StateTransitionedTimestamp: new Date(scheduleEvent.scheduledTime),
        },
      ],
      NextToken: 'second-page',
    };
  });
  const publish = t.mock.fn();
  const handler = createNotificationHandler({
    criticalAlarmNames,
    topicArn,
    describeAlarms,
    publish,
  });

  await handler({ kind: 'alarm-reminder' });
  assert.deepEqual(
    describeAlarms.mock.calls.map(({ arguments: [request] }) => request),
    [undefined, 'second-page'].map((NextToken) => ({
      AlarmNames: criticalAlarmNames,
      AlarmTypes: ['MetricAlarm'],
      StateValue: 'ALARM',
      NextToken,
    })),
  );
  assert.equal(publish.mock.callCount(), 1);
  const [message] = publish.mock.calls[0].arguments;
  assert.equal(message.TopicArn, topicArn);
  assert.match(message.Message, /readiness \(since 2026-12-04T01:00:00.000Z\)/);
  assert.match(message.Message, /new-sync-dlq/);
  assert.doesNotMatch(message.Message, /scheduled-missing/);

  recovered = true;
  await handler({ kind: 'alarm-reminder' });
  assert.equal(publish.mock.callCount(), 1);
});

test('the daily legacy DLQ digest uses approximate counts and stops once empty', async (t) => {
  const attributeNames = [
    'ApproximateNumberOfMessages',
    'ApproximateNumberOfMessagesNotVisible',
    'ApproximateNumberOfMessagesDelayed',
  ];
  let counts = [310, 3, 1];
  const getQueueAttributes = t.mock.fn(async () => ({
    Attributes: Object.fromEntries(attributeNames.map((name, i) => [name, String(counts[i])])),
  }));
  const publish = t.mock.fn();
  const handler = createNotificationHandler({
    topicArn,
    legacyQueueUrl,
    getQueueAttributes,
    publish,
  });

  await handler({ kind: 'legacy-dlq' });
  assert.deepEqual(getQueueAttributes.mock.calls[0].arguments, [
    {
      QueueUrl: legacyQueueUrl,
      AttributeNames: attributeNames,
    },
  ]);
  assert.equal(publish.mock.callCount(), 1);
  assert.match(publish.mock.calls[0].arguments[0].Message, /approximately 314 messages/);

  counts = [0, 0, 0];
  await handler({ kind: 'legacy-dlq' });
  assert.equal(publish.mock.callCount(), 1);
});
