import { Duration, Fn, RemovalPolicy } from 'aws-cdk-lib';
import * as cloudwatch from 'aws-cdk-lib/aws-cloudwatch';
import { SnsAction } from 'aws-cdk-lib/aws-cloudwatch-actions';
import * as iam from 'aws-cdk-lib/aws-iam';
import * as lambda from 'aws-cdk-lib/aws-lambda';
import * as logs from 'aws-cdk-lib/aws-logs';
import * as scheduler from 'aws-cdk-lib/aws-scheduler';
import { LambdaInvoke } from 'aws-cdk-lib/aws-scheduler-targets';
import type { IBucket } from 'aws-cdk-lib/aws-s3';
import type { ITopic } from 'aws-cdk-lib/aws-sns';
import type { IQueue } from 'aws-cdk-lib/aws-sqs';
import type { Construct } from 'constructs';

interface ProductionMonitoringProps {
  resourcePrefix: string;
  assetPath: string;
  readyUrl: string;
  alerts: ITopic;
  criticalAlarms: cloudwatch.Alarm[];
  legacySyncDlq: IQueue;
  backupBucket: IBucket;
}

export const useCompletedAlarmPeriods = (alarm: cloudwatch.Alarm) => {
  // The Tokyo CloudFormation schema supports this property ahead of CDK.
  (alarm.node.defaultChild as cloudwatch.CfnAlarm).addPropertyOverride('EvaluationWindow', {
    WallClockWindow: { Timezone: 'UTC' },
  });
};

export const addProductionMonitoring = (scope: Construct, props: ProductionMonitoringProps) => {
  const {
    resourcePrefix,
    assetPath,
    readyUrl,
    alerts,
    criticalAlarms,
    legacySyncDlq,
    backupBucket,
  } = props;
  const namespace = `${resourcePrefix}/Monitoring`;
  const backupAuditNamespace = `${resourcePrefix}/BackupAudit`;
  const metricName = 'ReadinessCheckFailed';
  const readinessAlarm = new cloudwatch.Alarm(scope, 'ReadinessAlarm', {
    alarmName: `${resourcePrefix}-readiness`,
    alarmDescription: 'Two failed or missing public /ready probes in three five-minute periods.',
    metric: new cloudwatch.Metric({
      namespace,
      metricName,
      statistic: 'Maximum',
      period: Duration.minutes(5),
    }),
    threshold: 1,
    evaluationPeriods: 3,
    datapointsToAlarm: 2,
    treatMissingData: cloudwatch.TreatMissingData.BREACHING,
  });
  useCompletedAlarmPeriods(readinessAlarm);

  const createFunction = (
    id: string,
    suffix: string,
    handler: string,
    environment: Record<string, string>,
  ) =>
    new lambda.Function(scope, id, {
      functionName: `${resourcePrefix}-${suffix}`,
      code: lambda.Code.fromAsset(assetPath),
      handler,
      runtime: lambda.Runtime.NODEJS_22_X,
      memorySize: 128,
      timeout: Duration.seconds(15),
      maxEventAge: Duration.minutes(1),
      retryAttempts: 0,
      environment,
      logGroup: new logs.LogGroup(scope, `${id}Logs`, {
        logGroupName: `/aws/lambda/${resourcePrefix}-${suffix}`,
        retention: logs.RetentionDays.ONE_MONTH,
        removalPolicy: RemovalPolicy.RETAIN,
      }),
    });
  const probe = createFunction('ReadinessProbe', 'readiness-probe', 'readiness.handler', {
    READY_URL: readyUrl,
    METRIC_NAMESPACE: namespace,
    METRIC_NAME: metricName,
  });
  probe.addToRolePolicy(
    new iam.PolicyStatement({
      actions: ['cloudwatch:PutMetricData'],
      resources: ['*'],
      conditions: { StringEquals: { 'cloudwatch:namespace': namespace } },
    }),
  );

  const backupAlarms = [
    {
      level: 'Urgent',
      metricName: 'BackupUrgentData',
      threshold: 1,
      description: 'A verified S3 backup contains YouTube API data at least 27 days old.',
    },
    {
      level: 'Compliance',
      metricName: 'BackupComplianceViolation',
      threshold: 1,
      description: 'A verified S3 backup contains YouTube API data at least 30 days old.',
    },
    {
      level: 'IntegrityOrFreshness',
      metricName: 'BackupIntegrityOrFreshnessFailed',
      threshold: 1,
      description:
        'An S3 backup is incomplete or inconsistent, or no verified backup is younger than 24 hours.',
    },
    {
      level: 'Unknown',
      metricName: 'BackupAuditUnknown',
      threshold: 1,
      description: 'UNKNOWN: an S3 backup cannot be audited or the hourly audit did not report.',
    },
  ].map(({ level, metricName, threshold, description }) => {
    const alarm = new cloudwatch.Alarm(scope, `BackupAudit${level}Alarm`, {
      alarmDescription: description,
      metric: new cloudwatch.Metric({
        namespace: backupAuditNamespace,
        metricName,
        period: Duration.hours(1),
        statistic: 'Maximum',
      }),
      threshold,
      evaluationPeriods: 1,
      treatMissingData:
        level === 'Unknown'
          ? cloudwatch.TreatMissingData.BREACHING
          : cloudwatch.TreatMissingData.IGNORE,
    });
    useCompletedAlarmPeriods(alarm);
    return alarm;
  });
  const reminderAlarms = [readinessAlarm, ...criticalAlarms, ...backupAlarms];
  const notifier = createFunction(
    'MonitoringNotifier',
    'monitoring-notifier',
    'notifications.handler',
    {
      CRITICAL_ALARM_NAMES: Fn.join(
        ',',
        reminderAlarms.map((alarm) => alarm.alarmName),
      ),
      LEGACY_SYNC_DLQ_URL: legacySyncDlq.queueUrl,
      ALERTS_TOPIC_ARN: alerts.topicArn,
      BACKUP_AUDIT_BUCKET: backupBucket.bucketName,
      BACKUP_AUDIT_NAMESPACE: backupAuditNamespace,
    },
  );
  notifier.addToRolePolicy(
    new iam.PolicyStatement({
      actions: ['cloudwatch:DescribeAlarms'],
      resources: reminderAlarms.map((alarm) => alarm.alarmArn),
    }),
  );
  notifier.addToRolePolicy(
    new iam.PolicyStatement({
      actions: ['sqs:GetQueueAttributes'],
      resources: [legacySyncDlq.queueArn],
    }),
  );
  notifier.addToRolePolicy(
    new iam.PolicyStatement({
      actions: ['s3:ListBucket'],
      resources: [backupBucket.bucketArn],
      conditions: { StringEquals: { 's3:prefix': 'database/' } },
    }),
  );
  notifier.addToRolePolicy(
    new iam.PolicyStatement({
      actions: ['s3:GetObject'],
      resources: [backupBucket.arnForObjects('database/*.migrations.json')],
    }),
  );
  notifier.addToRolePolicy(
    new iam.PolicyStatement({
      actions: ['cloudwatch:PutMetricData'],
      resources: ['*'],
      conditions: { StringEquals: { 'cloudwatch:namespace': backupAuditNamespace } },
    }),
  );
  alerts.grantPublish(notifier);

  const notifierErrors = new cloudwatch.Alarm(scope, 'MonitoringNotifierErrorsAlarm', {
    alarmDescription: 'The monitoring reminder or daily DLQ notification could not run.',
    metric: notifier.metricErrors({ period: Duration.minutes(5) }),
    threshold: 1,
    evaluationPeriods: 1,
    treatMissingData: cloudwatch.TreatMissingData.NOT_BREACHING,
  });
  const snsAction = new SnsAction(alerts);
  for (const alarm of [...reminderAlarms, notifierErrors]) {
    alarm.addAlarmAction(snsAction);
    alarm.addOkAction(snsAction);
  }

  const addSchedule = (
    id: string,
    suffix: string,
    schedule: scheduler.ScheduleExpression,
    target: lambda.IFunction,
    input: Record<string, string>,
  ) =>
    new scheduler.Schedule(scope, id, {
      scheduleName: `${resourcePrefix}-${suffix}`,
      schedule,
      target: new LambdaInvoke(target, {
        input: scheduler.ScheduleTargetInput.fromObject(input),
        retryAttempts: 0,
        maxEventAge: Duration.minutes(1),
      }),
    });
  addSchedule(
    'ReadinessSchedule',
    'readiness-every-five-minutes',
    scheduler.ScheduleExpression.cron({ minute: '0/5' }),
    probe,
    { scheduledTime: '<aws.scheduler.scheduled-time>' },
  );
  addSchedule(
    'AlarmReminderSchedule',
    'hourly-alarm-reminder',
    scheduler.ScheduleExpression.rate(Duration.hours(1)),
    notifier,
    { kind: 'alarm-reminder' },
  );
  addSchedule(
    'LegacySyncDlqSchedule',
    'daily-legacy-sync-dlq',
    scheduler.ScheduleExpression.cron({ hour: '0', minute: '0' }),
    notifier,
    { kind: 'legacy-dlq' },
  );
  addSchedule(
    'BackupAuditSchedule',
    'hourly-backup-audit',
    scheduler.ScheduleExpression.cron({ minute: '55' }),
    notifier,
    { kind: 'backup-audit', scheduledTime: '<aws.scheduler.scheduled-time>' },
  );
};
