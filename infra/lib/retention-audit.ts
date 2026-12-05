import { Duration, RemovalPolicy } from 'aws-cdk-lib';
import * as cloudwatch from 'aws-cdk-lib/aws-cloudwatch';
import { SnsAction } from 'aws-cdk-lib/aws-cloudwatch-actions';
import * as iam from 'aws-cdk-lib/aws-iam';
import * as lambda from 'aws-cdk-lib/aws-lambda';
import * as lambdaNodejs from 'aws-cdk-lib/aws-lambda-nodejs';
import * as logs from 'aws-cdk-lib/aws-logs';
import * as scheduler from 'aws-cdk-lib/aws-scheduler';
import { LambdaInvoke } from 'aws-cdk-lib/aws-scheduler-targets';
import { Secret } from 'aws-cdk-lib/aws-secretsmanager';
import type { ITopic } from 'aws-cdk-lib/aws-sns';
import type { Construct } from 'constructs';
import { resolve } from 'node:path';
import { useCompletedAlarmPeriods } from './production-monitoring.js';

interface RetentionAuditProps {
  resourcePrefix: string;
  repositoryRoot: string;
  alerts: ITopic;
}

export const addRetentionAudit = (scope: Construct, props: RetentionAuditProps) => {
  const { resourcePrefix, repositoryRoot, alerts } = props;
  const namespace = `${resourcePrefix}/RetentionAudit`;
  const secretName = `${resourcePrefix}/app/database-retention-audit-url`;
  const functionName = `${resourcePrefix}-retention-audit`;
  const secret = Secret.fromSecretNameV2(scope, 'RetentionAuditDatabaseSecret', secretName);
  const auditor = new lambdaNodejs.NodejsFunction(scope, 'RetentionAuditFunction', {
    functionName,
    entry: resolve(repositoryRoot, 'infra/lambda/retention-audit/index.mjs'),
    projectRoot: repositoryRoot,
    depsLockFilePath: resolve(repositoryRoot, 'pnpm-lock.yaml'),
    handler: 'handler',
    runtime: lambda.Runtime.NODEJS_22_X,
    bundling: { target: 'node22', externalModules: ['@aws-sdk/*'] },
    memorySize: 128,
    timeout: Duration.seconds(30),
    retryAttempts: 0,
    maxEventAge: Duration.minutes(1),
    logGroup: new logs.LogGroup(scope, 'RetentionAuditLogs', {
      logGroupName: `/aws/lambda/${functionName}`,
      retention: logs.RetentionDays.ONE_MONTH,
      removalPolicy: RemovalPolicy.RETAIN,
    }),
    environment: { DB_SECRET_NAME: secretName, METRIC_NAMESPACE: namespace },
  });
  secret.grantRead(auditor, ['AWSCURRENT']);
  auditor.addToRolePolicy(
    new iam.PolicyStatement({
      actions: ['cloudwatch:PutMetricData'],
      resources: ['*'],
      conditions: { StringEquals: { 'cloudwatch:namespace': namespace } },
    }),
  );

  new scheduler.Schedule(scope, 'RetentionAuditSchedule', {
    scheduleName: `${functionName}-hourly`,
    // Run during the last five minutes of each completed alarm period.
    schedule: scheduler.ScheduleExpression.cron({ minute: '55' }),
    target: new LambdaInvoke(auditor, {
      input: scheduler.ScheduleTargetInput.fromObject({
        scheduledTime: '<aws.scheduler.scheduled-time>',
      }),
      retryAttempts: 0,
      maxEventAge: Duration.minutes(1),
    }),
  });

  const metric = (metricName: string) =>
    new cloudwatch.Metric({
      namespace,
      metricName,
      statistic: 'Maximum',
      period: Duration.hours(1),
    });
  const ageSeverity = metric('RetentionAgeSeverity');
  const ageAlarm = (level: string, threshold: number, days: number) => {
    const alarm = new cloudwatch.Alarm(scope, `RetentionAudit${level}Alarm`, {
      alarmName: `${functionName}-${level.toLowerCase()}`,
      alarmDescription: `YouTube API data at least ${days} days old (${level.toUpperCase()}).`,
      metric: ageSeverity,
      comparisonOperator: cloudwatch.ComparisonOperator.GREATER_THAN_OR_EQUAL_TO_THRESHOLD,
      threshold,
      evaluationPeriods: 1,
      treatMissingData: cloudwatch.TreatMissingData.IGNORE,
    });
    useCompletedAlarmPeriods(alarm);
    return alarm;
  };
  const warning = ageAlarm('Warning', 1, 22);
  const snsAction = new SnsAction(alerts);
  warning.addAlarmAction(snsAction);
  warning.addOkAction(snsAction);

  const urgent = ageAlarm('Urgent', 2, 27);
  const compliance = ageAlarm('Compliance', 3, 30);
  const unknown = new cloudwatch.Alarm(scope, 'RetentionAuditUnknownAlarm', {
    alarmName: `${functionName}-unknown`,
    alarmDescription: 'UNKNOWN: the retention audit failed to read the database or did not report.',
    metric: metric('RetentionAuditFailed'),
    comparisonOperator: cloudwatch.ComparisonOperator.GREATER_THAN_OR_EQUAL_TO_THRESHOLD,
    threshold: 1,
    evaluationPeriods: 1,
    treatMissingData: cloudwatch.TreatMissingData.BREACHING,
  });
  useCompletedAlarmPeriods(unknown);
  return [urgent, compliance, unknown];
};
