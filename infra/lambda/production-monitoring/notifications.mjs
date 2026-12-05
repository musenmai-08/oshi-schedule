/* global process */

import { runBackupAudit } from './backup-audit.mjs';

const queueCountAttributes = [
  'ApproximateNumberOfMessages',
  'ApproximateNumberOfMessagesNotVisible',
  'ApproximateNumberOfMessagesDelayed',
];

export const createNotificationHandler =
  ({ criticalAlarmNames, topicArn, legacyQueueUrl, describeAlarms, getQueueAttributes, publish }) =>
  async ({ kind }) => {
    if (kind === 'alarm-reminder') {
      const lines = [];
      let nextToken;
      do {
        const page = await describeAlarms({
          AlarmNames: criticalAlarmNames,
          AlarmTypes: ['MetricAlarm'],
          StateValue: 'ALARM',
          NextToken: nextToken,
        });
        for (const alarm of page.MetricAlarms ?? []) {
          if (alarm.StateValue !== 'ALARM' || alarm.ActionsEnabled === false) continue;
          const since = alarm.StateTransitionedTimestamp?.toISOString();
          lines.push(since ? `- ${alarm.AlarmName} (since ${since})` : `- ${alarm.AlarmName}`);
        }
        nextToken = page.NextToken;
      } while (nextToken);

      if (lines.length > 0) {
        await publish({
          TopicArn: topicArn,
          Subject: '[Oshi Schedule production] Active alarms',
          Message: `Ongoing production alarms (${lines.length}):\n${lines.join('\n')}`,
        });
      }
      return;
    }

    if (kind === 'legacy-dlq') {
      const { Attributes } = await getQueueAttributes({
        QueueUrl: legacyQueueUrl,
        AttributeNames: queueCountAttributes,
      });
      const counts = queueCountAttributes.map((name) => Number(Attributes?.[name]));
      if (counts.some((count) => !Number.isSafeInteger(count) || count < 0)) {
        throw new Error('Missing or invalid legacy DLQ counts');
      }
      const pending = counts.reduce((sum, count) => sum + count, 0);
      if (pending > 0) {
        await publish({
          TopicArn: topicArn,
          Subject: '[Oshi Schedule production] Daily legacy Sync DLQ backlog',
          Message: `The legacy Sync DLQ holds approximately ${pending} messages.\n${legacyQueueUrl}`,
        });
      }
      return;
    }

    throw new Error('Invalid monitoring notification kind');
  };

let runtimeHandler;
export const handler = async (event) => {
  if (event.kind === 'backup-audit') return runBackupAudit(event);
  runtimeHandler ??= Promise.all([
    import('@aws-sdk/client-cloudwatch'),
    import('@aws-sdk/client-sns'),
    import('@aws-sdk/client-sqs'),
  ]).then(([{ CloudWatch }, { SNS }, { SQS }]) => {
    const cloudWatch = new CloudWatch();
    const sns = new SNS();
    const sqs = new SQS();
    return createNotificationHandler({
      criticalAlarmNames: process.env.CRITICAL_ALARM_NAMES.split(','),
      topicArn: process.env.ALERTS_TOPIC_ARN,
      legacyQueueUrl: process.env.LEGACY_SYNC_DLQ_URL,
      describeAlarms: (params) => cloudWatch.describeAlarms(params),
      getQueueAttributes: (params) => sqs.getQueueAttributes(params),
      publish: (params) => sns.publish(params),
    });
  });
  return (await runtimeHandler)(event);
};
