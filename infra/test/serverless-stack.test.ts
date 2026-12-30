import { App } from 'aws-cdk-lib';
import { Match, Template } from 'aws-cdk-lib/assertions';
import { build } from 'esbuild';
import { ok } from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { readFile, rename } from 'node:fs/promises';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { DeploymentConfig } from '../lib/config.js';
import {
  createLambdaBundling,
  lambdaBundling,
  lambdaSourceAliases,
  ServerlessOshiScheduleStack,
} from '../lib/serverless-stack.js';

const account = '111111111111';
const secret = (suffix: string) =>
  `arn:aws:secretsmanager:ap-northeast-1:${account}:secret:oshi-schedule-production/${suffix}-Ab12Cd`;

const config: DeploymentConfig = {
  environmentName: 'production',
  account,
  region: 'ap-northeast-1',
  deployReady: false,
  bootstrapOnly: false,
  hostedZoneId: 'Z00000000000000000000',
  hostedZoneName: 'oshi-schedule.com',
  webDomainName: 'oshi-schedule.com',
  apiDomainName: 'api.oshi-schedule.com',
  certificateArn: `arn:aws:acm:ap-northeast-1:${account}:certificate/00000000-0000-4000-8000-000000000000`,
  alertEmail: 'alerts@oshi-schedule.com',
  nextPublicSupabaseUrl: 'https://production-ref.supabase.co',
  nextPublicSupabasePublishableKey: 'sb_publishable_production_test',
  googleClientId: '1234567890-production.apps.googleusercontent.com',
  supabaseServiceRoleSecretArn: secret('app/supabase-service-role-key'),
  googleClientSecretArn: secret('app/google-client-secret'),
  youtubeApiKeySecretArn: secret('app/youtube-api-key'),
  tokenEncryptionKeysSecretArn: secret('app/token-encryption-keys'),
  databaseUrlSecretArn: secret('app/database-runtime-url'),
  databaseMigrationUrlSecretArn: secret('app/database-migration-url'),
  backupRetentionDays: 7,
  monthlyBudgetUsd: 20,
  githubOwner: 'musenmai-08',
  githubRepository: 'oshi-schedule',
  amplifyConnectionPhase: 'connected',
  workerScheduleEnabled: true,
};

const renderStack = (stackName: string, stackConfig: DeploymentConfig) => {
  const app = new App();
  return Template.fromStack(
    new ServerlessOshiScheduleStack(app, stackName, {
      env: { account, region: 'ap-northeast-1' },
      config: stackConfig,
    }),
  );
};

let productionTemplate: Template | undefined;
const render = () => (productionTemplate ??= renderStack('serverless-production', config));

const productionPhaseTemplates = new Map<'detached' | 'connected', Template>();
const renderProductionPhase = (amplifyConnectionPhase: 'detached' | 'connected') => {
  const cached = productionPhaseTemplates.get(amplifyConnectionPhase);
  if (cached) return cached;
  const template = renderStack(`serverless-production-${amplifyConnectionPhase}`, {
    ...config,
    amplifyConnectionPhase,
  });
  productionPhaseTemplates.set(amplifyConnectionPhase, template);
  return template;
};

describe('ServerlessOshiScheduleStack', () => {
  it('alarms on missing scheduled completions and scheduler DLQ messages', () => {
    render().hasResourceProperties('AWS::Logs::MetricFilter', {
      FilterPattern: Match.stringLikeRegexp('scheduled_sync_completed'),
      MetricTransformations: [
        Match.objectLike({ MetricName: 'ScheduledCompletions', MetricValue: '1' }),
      ],
    });
    render().hasResourceProperties('AWS::Logs::MetricFilter', {
      FilterPattern: Match.stringLikeRegexp('failed > 0'),
      MetricTransformations: [
        Match.objectLike({ MetricName: 'ScheduledFailures', MetricValue: '$.failed' }),
      ],
    });
    render().hasResourceProperties('AWS::Logs::MetricFilter', {
      FilterPattern: Match.stringLikeRegexp('channels > 0'),
      MetricTransformations: [Match.objectLike({ MetricName: 'StaleChannels' })],
    });
    render().hasResourceProperties('AWS::Logs::MetricFilter', {
      FilterPattern: Match.stringLikeRegexp('broadcasts > 0'),
      MetricTransformations: [Match.objectLike({ MetricName: 'StaleBroadcasts' })],
    });
    render().hasResourceProperties('AWS::Logs::MetricFilter', {
      FilterPattern: Match.stringLikeRegexp('calendar_retention_cleanup_failed'),
      MetricTransformations: [Match.objectLike({ MetricName: 'CalendarCleanupFailures' })],
    });
    render().hasResourceProperties('AWS::Logs::MetricFilter', {
      FilterPattern: Match.stringLikeRegexp('youtube_channel_metadata_refresh_failed'),
      MetricTransformations: [Match.objectLike({ MetricName: 'ChannelRefreshFailures' })],
    });
    render().hasResourceProperties('AWS::CloudWatch::Alarm', {
      ComparisonOperator: 'LessThanThreshold',
      TreatMissingData: 'breaching',
      Threshold: 1,
      Period: 21600,
    });
    render().hasResourceProperties('AWS::CloudWatch::Alarm', {
      MetricName: 'ApproximateNumberOfMessagesVisible',
      Threshold: 1,
    });
  }, 20_000);
  it('monitors exactly three completed readiness periods and notifies on alarm and recovery', () => {
    const template = render();
    const alerts = { Ref: 'Alerts91F83244' };
    template.hasResourceProperties('AWS::CloudWatch::Alarm', {
      AlarmName: 'oshi-schedule-production-readiness',
      Namespace: 'oshi-schedule-production/Monitoring',
      MetricName: 'ReadinessCheckFailed',
      Period: 300,
      Statistic: 'Maximum',
      ComparisonOperator: 'GreaterThanOrEqualToThreshold',
      Threshold: 1,
      DatapointsToAlarm: 2,
      EvaluationPeriods: 3,
      EvaluationWindow: { WallClockWindow: { Timezone: 'UTC' } },
      TreatMissingData: 'breaching',
      AlarmActions: [alerts],
      OKActions: [alerts],
    });
    template.hasResourceProperties('AWS::Lambda::Function', {
      FunctionName: 'oshi-schedule-production-readiness-probe',
      Handler: 'readiness.handler',
      Environment: {
        Variables: Match.exact({
          READY_URL: 'https://api.oshi-schedule.com/ready',
          METRIC_NAMESPACE: 'oshi-schedule-production/Monitoring',
          METRIC_NAME: 'ReadinessCheckFailed',
        }),
      },
      VpcConfig: Match.absent(),
    });
    template.hasResourceProperties('AWS::Scheduler::Schedule', {
      Name: 'oshi-schedule-production-readiness-every-five-minutes',
      ScheduleExpression: 'cron(0/5 * * * ? *)',
      State: 'ENABLED',
      FlexibleTimeWindow: { Mode: 'OFF' },
      Target: Match.objectLike({
        Arn: { 'Fn::GetAtt': [Match.stringLikeRegexp('^ReadinessProbe'), 'Arn'] },
        Input: '{"scheduledTime":"<aws.scheduler.scheduled-time>"}',
        RetryPolicy: { MaximumEventAgeInSeconds: 60, MaximumRetryAttempts: 0 },
      }),
    });
  }, 20_000);

  it('pages for new dead letters while reporting the retained legacy queue daily', () => {
    const template = render();
    const [legacyEntry] = Object.entries(
      template.findResources('AWS::SQS::Queue', {
        Properties: { QueueName: 'oshi-schedule-production-sync-jobs-dlq' },
      }),
    );
    ok(legacyEntry);
    const [legacyId, legacy] = legacyEntry;
    expect(legacyId).toMatch(/^SyncJobDeadLetterQueue/);
    expect(legacy.DeletionPolicy).toBe('Retain');
    expect(legacy.Properties.MessageRetentionPeriod).toBe(1209600);

    const [activeId] = Object.keys(
      template.findResources('AWS::SQS::Queue', {
        Properties: { QueueName: 'oshi-schedule-production-sync-failures-dlq' },
      }),
    );
    template.hasResourceProperties('AWS::SQS::Queue', {
      QueueName: 'oshi-schedule-production-sync-jobs',
      RedrivePolicy: {
        deadLetterTargetArn: { 'Fn::GetAtt': [activeId, 'Arn'] },
        maxReceiveCount: 3,
      },
    });
    const [dlqAlarmId] = Object.keys(
      template.findResources('AWS::CloudWatch::Alarm', {
        Properties: {
          Namespace: 'AWS/SQS',
          MetricName: 'ApproximateNumberOfMessagesVisible',
          Dimensions: [{ Name: 'QueueName', Value: { 'Fn::GetAtt': [activeId, 'QueueName'] } }],
          Threshold: 1,
          Period: 60,
          AlarmActions: [{ Ref: 'Alerts91F83244' }],
          OKActions: [{ Ref: 'Alerts91F83244' }],
        },
      }),
    );
    expect(dlqAlarmId).toMatch(/^NewSyncDlqAlarm/);
    expect(
      template.findResources('AWS::CloudWatch::Alarm', {
        Properties: {
          Dimensions: [{ Name: 'QueueName', Value: { 'Fn::GetAtt': [legacyId, 'QueueName'] } }],
        },
      }),
    ).toEqual({});

    template.hasResourceProperties('AWS::Lambda::Function', {
      FunctionName: 'oshi-schedule-production-monitoring-notifier',
      Handler: 'notifications.handler',
      Environment: {
        Variables: {
          ALERTS_TOPIC_ARN: { Ref: 'Alerts91F83244' },
          LEGACY_SYNC_DLQ_URL: { Ref: legacyId },
          CRITICAL_ALARM_NAMES: {
            'Fn::Join': [
              ',',
              Match.arrayWith([
                { Ref: Match.stringLikeRegexp('^ReadinessAlarm') },
                { Ref: dlqAlarmId },
              ]),
            ],
          },
        },
      },
    });
    for (const [name, expression, kind] of [
      ['hourly-alarm-reminder', 'rate(1 hour)', 'alarm-reminder'],
      ['daily-legacy-sync-dlq', 'cron(0 0 * * ? *)', 'legacy-dlq'],
    ]) {
      template.hasResourceProperties('AWS::Scheduler::Schedule', {
        Name: `oshi-schedule-production-${name}`,
        ScheduleExpression: expression,
        Target: Match.objectLike({
          Arn: { 'Fn::GetAtt': [Match.stringLikeRegexp('^MonitoringNotifier'), 'Arn'] },
          Input: JSON.stringify({ kind }),
        }),
      });
    }
    const notifierPolicies = Object.values(
      template.findResources('AWS::IAM::Policy', {
        Properties: { Roles: [{ Ref: Match.stringLikeRegexp('^MonitoringNotifierServiceRole') }] },
      }),
    );
    expect(notifierPolicies).toHaveLength(1);
    const [notifierPolicy] = notifierPolicies;
    ok(notifierPolicy);
    const statements = notifierPolicy.Properties.PolicyDocument.Statement as Array<{
      Action: string;
      Resource: unknown;
    }>;
    expect(statements.map(({ Action }) => Action).sort()).toEqual([
      'cloudwatch:DescribeAlarms',
      'cloudwatch:PutMetricData',
      's3:GetObject',
      's3:ListBucket',
      'sns:Publish',
      'sqs:GetQueueAttributes',
    ]);
    expect(statements.find(({ Action }) => Action === 'sqs:GetQueueAttributes')?.Resource).toEqual({
      'Fn::GetAtt': [legacyId, 'Arn'],
    });
  }, 20_000);

  it('audits all backup generations in the notifier with read-only manifest permissions', () => {
    const template = render();
    const [bucketId] = Object.keys(template.findResources('AWS::S3::Bucket'));
    const namespace = 'oshi-schedule-production/BackupAudit';
    const actions = [{ Ref: 'Alerts91F83244' }];
    template.hasResourceProperties('AWS::Scheduler::Schedule', {
      Name: 'oshi-schedule-production-hourly-backup-audit',
      ScheduleExpression: 'cron(55 * * * ? *)',
      State: 'ENABLED',
      Target: Match.objectLike({
        Arn: { 'Fn::GetAtt': [Match.stringLikeRegexp('^MonitoringNotifier'), 'Arn'] },
        Input: '{"kind":"backup-audit","scheduledTime":"<aws.scheduler.scheduled-time>"}',
      }),
    });
    for (const [metric, threshold, missing] of [
      ['BackupUrgentData', 1, 'ignore'],
      ['BackupComplianceViolation', 1, 'ignore'],
      ['BackupIntegrityOrFreshnessFailed', 1, 'ignore'],
      ['BackupAuditUnknown', 1, 'breaching'],
    ]) {
      template.hasResourceProperties('AWS::CloudWatch::Alarm', {
        Namespace: namespace,
        MetricName: metric,
        Threshold: threshold,
        Period: 3600,
        EvaluationPeriods: 1,
        EvaluationWindow: { WallClockWindow: { Timezone: 'UTC' } },
        TreatMissingData: missing,
        AlarmActions: actions,
        OKActions: actions,
      });
    }
    template.hasResourceProperties('AWS::Lambda::Function', {
      FunctionName: 'oshi-schedule-production-monitoring-notifier',
      Environment: {
        Variables: {
          BACKUP_AUDIT_BUCKET: { Ref: bucketId },
          BACKUP_AUDIT_NAMESPACE: namespace,
          CRITICAL_ALARM_NAMES: {
            'Fn::Join': [
              ',',
              Match.arrayWith([
                { Ref: Match.stringLikeRegexp('^BackupAuditUrgentAlarm') },
                { Ref: Match.stringLikeRegexp('^BackupAuditComplianceAlarm') },
                { Ref: Match.stringLikeRegexp('^BackupAuditIntegrityOrFreshnessAlarm') },
                { Ref: Match.stringLikeRegexp('^BackupAuditUnknownAlarm') },
              ]),
            ],
          },
        },
      },
    });
    template.hasResourceProperties('AWS::IAM::Policy', {
      Roles: [{ Ref: Match.stringLikeRegexp('^MonitoringNotifierServiceRole') }],
      PolicyDocument: {
        Statement: Match.arrayWith([
          {
            Action: 's3:ListBucket',
            Effect: 'Allow',
            Condition: { StringEquals: { 's3:prefix': 'database/' } },
            Resource: { 'Fn::GetAtt': [bucketId, 'Arn'] },
          },
          {
            Action: 's3:GetObject',
            Effect: 'Allow',
            Resource: {
              'Fn::Join': [
                '',
                [{ 'Fn::GetAtt': [bucketId, 'Arn'] }, '/database/*.migrations.json'],
              ],
            },
          },
          {
            Action: 'cloudwatch:PutMetricData',
            Effect: 'Allow',
            Condition: { StringEquals: { 'cloudwatch:namespace': namespace } },
            Resource: '*',
          },
        ]),
      },
    });
  }, 20_000);

  it('audits retention hourly with an isolated Lambda and one read-only secret', () => {
    const template = render();
    const secretName = 'oshi-schedule-production/app/database-retention-audit-url';
    const namespace = 'oshi-schedule-production/RetentionAudit';
    template.hasResourceProperties('AWS::Lambda::Function', {
      FunctionName: 'oshi-schedule-production-retention-audit',
      VpcConfig: Match.absent(),
      Environment: {
        Variables: Match.exact({ DB_SECRET_NAME: secretName, METRIC_NAMESPACE: namespace }),
      },
    });
    template.hasResourceProperties('AWS::Scheduler::Schedule', {
      Name: 'oshi-schedule-production-retention-audit-hourly',
      ScheduleExpression: 'cron(55 * * * ? *)',
      State: 'ENABLED',
      FlexibleTimeWindow: { Mode: 'OFF' },
      Target: Match.objectLike({
        Arn: { 'Fn::GetAtt': [Match.stringLikeRegexp('^RetentionAuditFunction'), 'Arn'] },
        Input: '{"scheduledTime":"<aws.scheduler.scheduled-time>"}',
      }),
    });
    template.hasResourceProperties('AWS::IAM::Policy', {
      Roles: [{ Ref: Match.stringLikeRegexp('^RetentionAuditFunctionServiceRole') }],
      PolicyDocument: {
        Statement: Match.arrayWith([
          Match.objectLike({
            Action: Match.arrayWith(['secretsmanager:GetSecretValue']),
            Resource: {
              'Fn::Join': [
                '',
                [
                  'arn:',
                  { Ref: 'AWS::Partition' },
                  `:secretsmanager:ap-northeast-1:${account}:secret:${secretName}-??????`,
                ],
              ],
            },
            Condition: {
              'ForAnyValue:StringEquals': { 'secretsmanager:VersionStage': ['AWSCURRENT'] },
            },
          }),
          {
            Action: 'cloudwatch:PutMetricData',
            Condition: { StringEquals: { 'cloudwatch:namespace': namespace } },
            Effect: 'Allow',
            Resource: '*',
          },
        ]),
      },
    });
  }, 20_000);

  it('alerts on retention findings or a stopped audit and repeats urgent, compliance and unknown', () => {
    const template = render();
    const notification = [{ Ref: 'Alerts91F83244' }];
    const shared = {
      Namespace: 'oshi-schedule-production/RetentionAudit',
      Statistic: 'Maximum',
      ComparisonOperator: 'GreaterThanOrEqualToThreshold',
      Period: 3600,
      EvaluationPeriods: 1,
      EvaluationWindow: { WallClockWindow: { Timezone: 'UTC' } },
      AlarmActions: notification,
      OKActions: notification,
    };
    for (const [name, value] of [
      ['warning', 1],
      ['urgent', 2],
      ['compliance', 3],
    ]) {
      template.hasResourceProperties('AWS::CloudWatch::Alarm', {
        ...shared,
        AlarmName: `oshi-schedule-production-retention-audit-${name}`,
        MetricName: 'RetentionAgeSeverity',
        Threshold: value,
        TreatMissingData: 'ignore',
      });
    }
    const unknownName = 'oshi-schedule-production-retention-audit-unknown';
    template.hasResourceProperties('AWS::CloudWatch::Alarm', {
      ...shared,
      AlarmName: unknownName,
      MetricName: 'RetentionAuditFailed',
      Threshold: 1,
      TreatMissingData: 'breaching',
    });
    template.hasResourceProperties('AWS::Lambda::Function', {
      FunctionName: 'oshi-schedule-production-monitoring-notifier',
      Environment: {
        Variables: {
          CRITICAL_ALARM_NAMES: {
            'Fn::Join': [
              ',',
              Match.arrayWith([
                { Ref: Match.stringLikeRegexp('^RetentionAuditUrgentAlarm') },
                { Ref: Match.stringLikeRegexp('^RetentionAuditComplianceAlarm') },
                { Ref: Match.stringLikeRegexp('^RetentionAuditUnknownAlarm') },
              ]),
            ],
          },
        },
      },
    });
  }, 20_000);

  it('supplies Node createRequire to ESM Lambda bundles with CommonJS dependencies', () => {
    expect(lambdaBundling.format).toBeDefined();
    expect(lambdaBundling.banner).toContain('createRequire');
    expect(lambdaBundling.banner).toContain('const require');
    const afterBundling = lambdaBundling.commandHooks?.afterBundling?.('/input', '/output');
    expect(afterBundling).toContain(
      "find /output/node_modules/.prisma/client -maxdepth 1 -type f -name 'libquery_engine-*' ! -name 'libquery_engine-rhel-openssl-3.0.x.so.node' -delete",
    );
  });

  it('keeps workspace tests source-first instead of depending on generated dist', async () => {
    const repositoryRoot = resolve(import.meta.dirname, '../..');
    const turbo = JSON.parse(await readFile(resolve(repositoryRoot, 'turbo.json'), 'utf8')) as {
      tasks: { test: { dependsOn?: string[] } };
    };
    expect(turbo.tasks.test.dependsOn).toBeUndefined();

    for (const configPath of [
      'apps/web/vitest.config.ts',
      'apps/api/vitest.config.ts',
      'apps/worker/vitest.config.ts',
    ]) {
      const config = await readFile(resolve(repositoryRoot, configPath), 'utf8');
      expect(config).toContain("'@oshi-schedule/shared'");
      expect(config).toContain('packages/shared/src/index.ts');
    }
  });

  it('bundles API and Worker against workspace source when package exports target dist', async () => {
    const repositoryRoot = resolve(import.meta.dirname, '../..');
    const aliases = lambdaSourceAliases(repositoryRoot);
    const packageJson = await readFile(resolve(repositoryRoot, 'apps/api/package.json'), 'utf8');
    const sharedPackageJson = await readFile(
      resolve(repositoryRoot, 'packages/shared/package.json'),
      'utf8',
    );
    expect(packageJson).toContain('"./dist/runtime.js"');
    expect(packageJson).toContain('"./dist/infrastructure/lambda/runtime-env.js"');
    expect(sharedPackageJson).toContain('"./dist/index.js"');
    expect(aliases).toEqual({
      '@oshi-schedule/api/runtime': resolve(repositoryRoot, 'apps/api/src/runtime.ts'),
      '@oshi-schedule/api/lambda-env': resolve(
        repositoryRoot,
        'apps/api/src/infrastructure/lambda/runtime-env.ts',
      ),
      '@oshi-schedule/shared': resolve(repositoryRoot, 'packages/shared/src/index.ts'),
    });
    expect(createLambdaBundling(repositoryRoot).esbuildArgs).toMatchObject({
      '--alias:@oshi-schedule/api/runtime': aliases['@oshi-schedule/api/runtime'],
      '--alias:@oshi-schedule/api/lambda-env': aliases['@oshi-schedule/api/lambda-env'],
      '--alias:@oshi-schedule/shared': aliases['@oshi-schedule/shared'],
    });

    const sharedDist = resolve(repositoryRoot, 'packages/shared/dist');
    const hiddenSharedDist = resolve(repositoryRoot, 'packages/shared/.dist-bundling-test');
    const hadSharedDist = existsSync(sharedDist);
    if (hadSharedDist) await rename(sharedDist, hiddenSharedDist);
    const bundles = await (async () => {
      try {
        return await Promise.all(
          ['apps/api/src/lambda.ts', 'apps/worker/src/lambda.ts'].map((entryPoint) =>
            build({
              absWorkingDir: repositoryRoot,
              entryPoints: [entryPoint],
              bundle: true,
              format: 'esm',
              platform: 'node',
              target: 'node22',
              alias: aliases,
              external: ['@prisma/client', '.prisma/client'],
              metafile: true,
              write: false,
            }),
          ),
        );
      } finally {
        if (hadSharedDist) await rename(hiddenSharedDist, sharedDist);
      }
    })();
    for (const bundle of bundles) {
      const inputs = Object.keys(bundle.metafile.inputs).map((input) =>
        resolve(repositoryRoot, input),
      );
      expect(inputs).toContain(resolve(repositoryRoot, 'packages/shared/src/index.ts'));
      expect(inputs.some((input) => input.includes('/packages/shared/dist/'))).toBe(false);
      expect(inputs.some((input) => input.includes('/apps/api/dist/'))).toBe(false);
    }
    expect(bundles[1]?.outputFiles[0]?.text).toContain('createWorkerContainer');
  }, 15_000);

  it('eliminates the legacy network, database, ECS and Pipe resources', () => {
    const template = render();
    for (const type of [
      'AWS::EC2::VPC',
      'AWS::EC2::NatGateway',
      'AWS::RDS::DBInstance',
      'AWS::ECS::Service',
      'AWS::ECS::TaskDefinition',
      'AWS::ApiGatewayV2::VpcLink',
      'AWS::ServiceDiscovery::PrivateDnsNamespace',
      'AWS::Pipes::Pipe',
    ])
      template.resourceCountIs(type, 0);
    template.resourceCountIs('AWS::Lambda::Function', 5);
    template.resourceCountIs('AWS::Lambda::EventSourceMapping', 1);
    template.resourceCountIs('AWS::Scheduler::Schedule', 6);
  }, 30_000);

  it('keeps account-wide Lambda concurrency unreserved and bounds worker delivery through SQS', () => {
    const template = render();
    template.hasResourceProperties('AWS::Lambda::Function', {
      FunctionName: 'oshi-schedule-production-api',
      Timeout: 29,
      Environment: { Variables: { RATE_LIMIT_TABLE_NAME: Match.anyValue() } },
    });
    template.hasResourceProperties('AWS::Lambda::Function', {
      FunctionName: 'oshi-schedule-production-worker',
      Timeout: 840,
    });
    template.hasResourceProperties('AWS::SQS::Queue', {
      QueueName: 'oshi-schedule-production-sync-jobs',
      VisibilityTimeout: 5400,
      RedrivePolicy: Match.objectLike({ maxReceiveCount: 3 }),
    });
    template.hasResourceProperties('AWS::Lambda::EventSourceMapping', {
      BatchSize: 1,
      ScalingConfig: { MaximumConcurrency: 2 },
      FunctionResponseTypes: ['ReportBatchItemFailures'],
    });
    template.hasResourceProperties('AWS::Scheduler::Schedule', {
      ScheduleExpression: 'rate(1 hour)',
      State: 'ENABLED',
      Target: Match.objectLike({
        Arn: { 'Fn::GetAtt': [Match.stringLikeRegexp('SyncJobQueue'), 'Arn'] },
        Input: '{"kind":"scheduled"}',
      }),
    });
    const functions = Object.values(
      render().toJSON().Resources as Record<
        string,
        { Type?: string; Properties?: Record<string, unknown> }
      >,
    ).filter((resource) => resource.Type === 'AWS::Lambda::Function');
    for (const fn of functions) expect(fn.Properties?.ReservedConcurrentExecutions).toBeUndefined();
  }, 15_000);

  it('stores seven daily backup generations in a private encrypted S3 bucket', () => {
    const template = render();
    template.hasResourceProperties('AWS::S3::Bucket', {
      BucketEncryption: {
        ServerSideEncryptionConfiguration: [
          { ServerSideEncryptionByDefault: { SSEAlgorithm: 'AES256' } },
        ],
      },
      LifecycleConfiguration: {
        Rules: Match.arrayWith([Match.objectLike({ ExpirationInDays: 7, Status: 'Enabled' })]),
      },
      PublicAccessBlockConfiguration: {
        BlockPublicAcls: true,
        BlockPublicPolicy: true,
        IgnorePublicAcls: true,
        RestrictPublicBuckets: true,
      },
    });
  });

  it('rotates only the production SNS email subscription logical ID', () => {
    const template = render();
    const subscriptions = template.findResources('AWS::SNS::Subscription');
    expect(Object.keys(subscriptions)).toEqual(['AlertsEmailSubscriptionV3']);
    template.hasResourceProperties('AWS::SNS::Subscription', {
      Endpoint: 'alerts@oshi-schedule.com',
      Protocol: 'email',
      TopicArn: { Ref: 'Alerts91F83244' },
    });
  });

  it('limits the GitHub backup role to app dump upload and verification, never deletion', () => {
    const policies = Object.values(render().findResources('AWS::IAM::Policy')) as Array<{
      Properties?: unknown;
    }>;
    const backupPolicy = policies
      .map((policy) => JSON.stringify(policy.Properties))
      .find((policy) => policy.includes('database/*'));
    expect(backupPolicy).toBeDefined();
    expect(backupPolicy).toContain('s3:PutObject');
    expect(backupPolicy).toContain('s3:GetObject');
    expect(backupPolicy).toContain('s3:if-none-match');
    expect(backupPolicy).not.toContain('s3:DeleteObject');
    expect(backupPolicy).toContain('app/database-backup-url-??????');
    expect(backupPolicy).not.toContain('app/database-migration-url');
  });

  it('pins every production GitHub role to an immutable repository-ID environment subject', () => {
    const roleText = Object.values(render().findResources('AWS::IAM::Role'))
      .map((role) => JSON.stringify(role))
      .join('\n');
    for (const environment of [
      'production-infra',
      'production-migration',
      'production-amplify',
      'production-backup',
    ]) {
      expect(roleText).toContain(
        `repo:musenmai-08@165903509/oshi-schedule@1308836728:environment:${environment}`,
      );
    }
    expect(roleText).not.toContain('repo:musenmai-08/oshi-schedule:environment:production');
  });

  it('limits the production Amplify connector to the target App read and update APIs', () => {
    const policies = Object.values(render().findResources('AWS::IAM::Policy'))
      .map((policy) => JSON.stringify(policy))
      .filter((policy) => policy.includes('amplify:UpdateApp'));
    expect(policies).toHaveLength(1);
    expect(policies[0]).toContain('amplify:GetApp');
    expect(policies[0]).toContain('amplify:ListBranches');
    expect(policies[0]).toContain('amplify:ListDomainAssociations');
    expect(policies[0]).not.toContain('amplify:ListApps');
    expect(policies[0]).toContain('apps/');
    expect(policies[0]).toContain('"AmplifyApp","AppId"');
    expect(policies[0]).toContain('/branches/*');
    expect(policies[0]).toContain('/domains/*');
    expect(policies[0]).not.toContain('"Resource":"*"');
  });

  it('creates only the Amplify App while detached and adds Branch then Domain when connected', () => {
    const detached = renderProductionPhase('detached');
    detached.resourceCountIs('AWS::Amplify::App', 1);
    detached.resourceCountIs('AWS::Amplify::Branch', 0);
    detached.resourceCountIs('AWS::Amplify::Domain', 0);

    const connected = renderProductionPhase('connected');
    connected.resourceCountIs('AWS::Amplify::App', 1);
    connected.resourceCountIs('AWS::Amplify::Branch', 1);
    connected.resourceCountIs('AWS::Amplify::Domain', 1);
    const domain = Object.values(connected.findResources('AWS::Amplify::Domain'))[0] as {
      DependsOn?: string[];
    };
    expect(domain.DependsOn?.some((value) => value.includes('AmplifyBranch'))).toBe(true);
  }, 30_000);

  it('retains production backups', () => {
    const productionBucket = Object.values(render().findResources('AWS::S3::Bucket'))[0] as {
      DeletionPolicy?: string;
    };
    expect(productionBucket?.DeletionPolicy).toBe('Retain');
  }, 15_000);

  it('uses Lambda-native runtime limits and keeps the legacy image only as a retained repository', () => {
    const template = render();
    template.hasResourceProperties('AWS::ECR::Repository', {
      RepositoryName: 'oshi-schedule-production',
      ImageTagMutability: 'IMMUTABLE',
    });
    template.hasResourceProperties('AWS::Lambda::Function', {
      Runtime: 'nodejs22.x',
      Architectures: ['x86_64'],
    });
  }, 15_000);

  it('does not grant the Worker the API-only Supabase service-role secret', () => {
    const resources = render().toJSON().Resources as Record<
      string,
      { Type?: string; Properties?: unknown }
    >;
    const workerPolicy = Object.entries(resources)
      .filter(
        ([logicalId, resource]) =>
          logicalId.includes('WorkerFunctionServiceRole') && resource.Type === 'AWS::IAM::Policy',
      )
      .map(([, resource]) => JSON.stringify(resource.Properties))
      .join('\n');
    expect(workerPolicy).toBeDefined();
    expect(workerPolicy).not.toContain('supabase-service-role-key');
  }, 15_000);

  it('keeps the SQS dispatch URL API-only while the Worker consumes deliveries', () => {
    const functions = Object.values(
      render().toJSON().Resources as Record<
        string,
        { Type?: string; Properties?: Record<string, unknown> }
      >,
    ).filter((resource) => resource.Type === 'AWS::Lambda::Function');
    const environmentNames = (functionName: string) => {
      const fn = functions.find((resource) => resource.Properties?.FunctionName === functionName);
      const variables = fn?.Properties?.Environment as
        { Variables?: Record<string, unknown> } | undefined;
      return Object.keys(variables?.Variables ?? {});
    };

    expect(environmentNames('oshi-schedule-production-api')).toContain('SYNC_JOB_QUEUE_URL');
    expect(environmentNames('oshi-schedule-production-worker')).not.toContain('SYNC_JOB_QUEUE_URL');
  }, 15_000);
});
