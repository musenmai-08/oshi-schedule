import type { App } from 'aws-cdk-lib';
import { createHash } from 'node:crypto';
import {
  stagingPublicIdentifierFingerprints,
  type StagingPublicIdentifierFingerprints,
} from './environment-boundary.js';

export type AmplifyConnectionPhase = 'detached' | 'connected';

export const PRODUCTION_WEB_DOMAIN = 'oshi-schedule.com';
export const PRODUCTION_API_DOMAIN = 'api.oshi-schedule.com';
export const GITHUB_OWNER = 'musenmai-08';
export const GITHUB_OWNER_ID = '165903509';
export const GITHUB_REPOSITORY = 'oshi-schedule';
export const GITHUB_REPOSITORY_ID = '1308836728';

export const githubEnvironmentSubject = (environment: string): string =>
  `repo:${GITHUB_OWNER}@${GITHUB_OWNER_ID}/${GITHUB_REPOSITORY}@${GITHUB_REPOSITORY_ID}:environment:${environment}`;

export const applicationSecretArnDefinitions = [
  {
    contextKey: 'supabaseServiceRoleSecretArn',
    environmentVariable: 'SUPABASE_SERVICE_ROLE_KEY',
    constructId: 'SupabaseServiceRoleSecret',
    secretNameSuffix: 'app/supabase-service-role-key',
  },
  {
    contextKey: 'googleClientSecretArn',
    environmentVariable: 'GOOGLE_CLIENT_SECRET',
    constructId: 'GoogleClientSecret',
    secretNameSuffix: 'app/google-client-secret',
  },
  {
    contextKey: 'youtubeApiKeySecretArn',
    environmentVariable: 'YOUTUBE_API_KEY',
    constructId: 'YoutubeApiKeySecret',
    secretNameSuffix: 'app/youtube-api-key',
  },
  {
    contextKey: 'tokenEncryptionKeysSecretArn',
    environmentVariable: 'TOKEN_ENCRYPTION_KEYS',
    constructId: 'TokenEncryptionKeysSecret',
    secretNameSuffix: 'app/token-encryption-keys',
  },
] as const;

export interface DeploymentConfig {
  environmentName: 'production';
  account?: string;
  region: string;
  deployReady: boolean;
  bootstrapOnly: boolean;
  hostedZoneId?: string;
  hostedZoneName?: string;
  webDomainName?: string;
  apiDomainName?: string;
  webApiOrigin?: string;
  certificateArn?: string;
  alertEmail?: string;
  nextPublicSupabaseUrl?: string;
  nextPublicSupabasePublishableKey?: string;
  googleClientId?: string;
  supabaseServiceRoleSecretArn?: string;
  googleClientSecretArn?: string;
  youtubeApiKeySecretArn?: string;
  tokenEncryptionKeysSecretArn?: string;
  databaseUrlSecretArn?: string;
  databaseMigrationUrlSecretArn?: string;
  backupRetentionDays: number;
  monthlyBudgetUsd: number;
  githubOwner: string;
  githubRepository: string;
  amplifyConnectionPhase: AmplifyConnectionPhase;
  workerScheduleEnabled: boolean;
}

const optionalString = (app: App, name: string): string | undefined => {
  const value = app.node.tryGetContext(name);
  return typeof value === 'string' && value.trim() !== '' ? value.trim() : undefined;
};

export const parseBooleanContext = (
  name: string,
  value: unknown,
  defaultValue: boolean,
): boolean => {
  if (value === undefined) return defaultValue;
  if (value === true || value === 'true') return true;
  if (value === false || value === 'false') return false;
  throw new Error(`CDK context ${name} must be true or false`);
};

export const parseNonNegativeIntegerContext = (
  name: string,
  value: unknown,
  defaultValue: number,
): number => {
  if (
    value !== undefined &&
    typeof value !== 'number' &&
    (typeof value !== 'string' || value.trim() === '')
  ) {
    throw new Error(`CDK context ${name} must be a non-negative integer`);
  }
  const parsed = value === undefined ? defaultValue : Number(value);
  if (!Number.isInteger(parsed) || parsed < 0) {
    throw new Error(`CDK context ${name} must be a non-negative integer`);
  }
  return parsed;
};

export const parseAmplifyConnectionPhase = (
  value: unknown,
  defaultValue: AmplifyConnectionPhase,
): AmplifyConnectionPhase => {
  const parsed = value === undefined ? defaultValue : value;
  if (parsed !== 'detached' && parsed !== 'connected')
    throw new Error('production amplifyConnectionPhase must be detached or connected');
  return parsed;
};

const requiredForDeploy = (config: DeploymentConfig, name: keyof DeploymentConfig): void => {
  if (config[name] === undefined || config[name] === '') {
    throw new Error(`CDK deploy requires context: ${String(name)}`);
  }
};

const escapeRegularExpression = (value: string): string =>
  value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const sha256Fingerprint = (value: string): string =>
  `sha256:${createHash('sha256').update(value).digest('hex')}`;

const domainPattern = /^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;
const nonProductionDomainLabel =
  /(^|[.-])(staging|stage|test|testing|dev|development|local)([.-]|$)/;
const reservedHostname = /(^|\.)(localhost|example\.(?:com|net|org)|invalid|local)$/;
const localAddress = /^(?:127(?:\.\d{1,3}){3}|0\.0\.0\.0|::1)$/;
const placeholderHostnameLabel =
  /(^|[.-])(example|placeholder|replace|replace-me|required|your-project|project-ref)([.-]|$)/;
const placeholderValue =
  /(?:required|replace[_-]?me|placeholder|example|fixture|your[-_]?project)/i;

const validateProductionDomain = (
  name: 'hostedZoneName' | 'webDomainName' | 'apiDomainName',
  value: string,
): void => {
  const hostname = value.toLowerCase();
  if (!domainPattern.test(hostname)) throw new Error(`production ${name} must be a valid DNS name`);
  if (
    reservedHostname.test(hostname) ||
    localAddress.test(hostname) ||
    placeholderHostnameLabel.test(hostname) ||
    nonProductionDomainLabel.test(hostname)
  ) {
    throw new Error(`production ${name} must not use a staging, development, or reserved hostname`);
  }
};

const validateProductionHttpsOrigin = (name: string, value: string): URL => {
  let parsed: URL;
  try {
    parsed = new URL(value);
  } catch {
    throw new Error(`production ${name} must be a valid HTTPS origin`);
  }
  if (
    parsed.protocol !== 'https:' ||
    parsed.username !== '' ||
    parsed.password !== '' ||
    parsed.pathname !== '/' ||
    parsed.search !== '' ||
    parsed.hash !== ''
  ) {
    throw new Error(`production ${name} must be a valid HTTPS origin`);
  }
  const hostname = parsed.hostname.toLowerCase();
  if (
    reservedHostname.test(hostname) ||
    localAddress.test(hostname) ||
    placeholderHostnameLabel.test(hostname) ||
    nonProductionDomainLabel.test(hostname)
  ) {
    throw new Error(`production ${name} must not use a staging, development, or reserved host`);
  }
  return parsed;
};

export const validateProductionIsolation = (
  config: DeploymentConfig,
  stagingFingerprints: StagingPublicIdentifierFingerprints = stagingPublicIdentifierFingerprints,
): void => {
  if (!config.account || !/^\d{12}$/.test(config.account))
    throw new Error('production account must be a 12-digit AWS account ID');
  if (!/^[a-z]{2}(?:-gov)?-[a-z]+-\d$/.test(config.region))
    throw new Error('production region is malformed');
  if (config.hostedZoneId && !/^Z[A-Z0-9]+$/.test(config.hostedZoneId))
    throw new Error('production hostedZoneId is malformed');
  const required = {
    webDomainName: config.webDomainName,
    apiDomainName: config.apiDomainName,
    certificateArn: config.certificateArn,
    nextPublicSupabaseUrl: config.nextPublicSupabaseUrl,
    nextPublicSupabasePublishableKey: config.nextPublicSupabasePublishableKey,
    googleClientId: config.googleClientId,
  } as const;

  for (const [name, value] of Object.entries(required)) {
    if (!value) continue;
    if (sha256Fingerprint(value) === stagingFingerprints[name as keyof typeof required]) {
      throw new Error(`production ${name} must not reuse the staging value`);
    }
  }

  if (config.hostedZoneName) validateProductionDomain('hostedZoneName', config.hostedZoneName);
  if (config.webDomainName) validateProductionDomain('webDomainName', config.webDomainName);
  if (config.apiDomainName) validateProductionDomain('apiDomainName', config.apiDomainName);
  if (config.hostedZoneName && config.webDomainName) {
    if (
      config.webDomainName !== config.hostedZoneName &&
      !config.webDomainName.endsWith(`.${config.hostedZoneName}`)
    )
      throw new Error('production webDomainName must belong to hostedZoneName');
  }
  if (config.hostedZoneName && config.apiDomainName) {
    if (
      config.apiDomainName !== config.hostedZoneName &&
      !config.apiDomainName.endsWith(`.${config.hostedZoneName}`)
    )
      throw new Error('production apiDomainName must belong to hostedZoneName');
  }
  if (config.webDomainName && config.apiDomainName && config.webDomainName === config.apiDomainName)
    throw new Error('production webDomainName and apiDomainName must be different');
  if (config.webDomainName && config.webDomainName !== PRODUCTION_WEB_DOMAIN)
    throw new Error(`production webDomainName must be ${PRODUCTION_WEB_DOMAIN}`);
  if (config.apiDomainName && config.apiDomainName !== PRODUCTION_API_DOMAIN)
    throw new Error(`production apiDomainName must be ${PRODUCTION_API_DOMAIN}`);

  if (config.nextPublicSupabaseUrl)
    validateProductionHttpsOrigin('nextPublicSupabaseUrl', config.nextPublicSupabaseUrl);
  if (
    config.nextPublicSupabasePublishableKey &&
    (placeholderValue.test(config.nextPublicSupabasePublishableKey) ||
      (!/^sb_publishable_[A-Za-z0-9_-]+$/.test(config.nextPublicSupabasePublishableKey) &&
        !/^eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(
          config.nextPublicSupabasePublishableKey,
        )))
  )
    throw new Error('production nextPublicSupabasePublishableKey is malformed');
  if (
    config.googleClientId &&
    (placeholderValue.test(config.googleClientId) ||
      !/^\d+-[A-Za-z0-9_-]+\.apps\.googleusercontent\.com$/.test(config.googleClientId))
  )
    throw new Error('production googleClientId is malformed');
  if (config.alertEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(config.alertEmail))
    throw new Error('production alertEmail is malformed');
  if (config.account && config.certificateArn) {
    const certificatePattern = new RegExp(
      `^arn:(?:aws|aws-us-gov|aws-cn):acm:${escapeRegularExpression(config.region)}:` +
        `${escapeRegularExpression(config.account)}:certificate/[0-9a-f-]{36}$`,
    );
    if (!certificatePattern.test(config.certificateArn))
      throw new Error('production certificateArn must match the configured account and region');
  }
};

const validateApplicationSecretArns = (config: DeploymentConfig): void => {
  if (!config.account) throw new Error('CDK deploy requires context: account');

  for (const definition of applicationSecretArnDefinitions) {
    const value = config[definition.contextKey];
    if (!value) continue;
    const expectedSecretName = `oshi-schedule-${config.environmentName}/${definition.secretNameSuffix}`;
    const pattern = new RegExp(
      `^arn:(?:aws|aws-us-gov|aws-cn):secretsmanager:${escapeRegularExpression(config.region)}:` +
        `${escapeRegularExpression(config.account)}:secret:${escapeRegularExpression(expectedSecretName)}-[A-Za-z0-9]{6}$`,
    );
    if (!pattern.test(value)) {
      throw new Error(
        `CDK context ${definition.contextKey} must be the complete ARN for ${expectedSecretName}`,
      );
    }
  }

  for (const [contextKey, suffix] of [
    ['databaseUrlSecretArn', 'app/database-runtime-url'],
    ['databaseMigrationUrlSecretArn', 'app/database-migration-url'],
  ] as const) {
    const value = config[contextKey];
    if (!value) continue;
    const expectedSecretName = `oshi-schedule-${config.environmentName}/${suffix}`;
    const pattern = new RegExp(
      `^arn:(?:aws|aws-us-gov|aws-cn):secretsmanager:${escapeRegularExpression(config.region)}:` +
        `${escapeRegularExpression(config.account)}:secret:${escapeRegularExpression(expectedSecretName)}-[A-Za-z0-9]{6}$`,
    );
    if (!pattern.test(value))
      throw new Error(
        `CDK context ${contextKey} must be the complete ARN for ${expectedSecretName}`,
      );
  }
};

export const loadConfig = (app: App): DeploymentConfig => {
  const environmentName = optionalString(app, 'environment') ?? 'production';
  if (environmentName !== 'production') {
    throw new Error('production is the only deployed environment');
  }
  const architecture = optionalString(app, 'runtimeArchitecture');
  if (architecture && architecture !== 'serverless')
    throw new Error('production requires runtimeArchitecture=serverless');
  const legacyMode = optionalString(app, 'serverlessStagingMode');
  if (legacyMode && legacyMode !== 'cutover')
    throw new Error('staging preview mode has been retired');

  const config: DeploymentConfig = {
    environmentName,
    account: optionalString(app, 'awsAccount'),
    region: optionalString(app, 'awsRegion') ?? 'ap-northeast-1',
    deployReady: parseBooleanContext('deployReady', app.node.tryGetContext('deployReady'), false),
    bootstrapOnly: parseBooleanContext(
      'bootstrapOnly',
      app.node.tryGetContext('bootstrapOnly'),
      false,
    ),
    hostedZoneId: optionalString(app, 'hostedZoneId'),
    hostedZoneName: optionalString(app, 'hostedZoneName'),
    webDomainName: optionalString(app, 'webDomainName'),
    apiDomainName: optionalString(app, 'apiDomainName'),
    webApiOrigin: optionalString(app, 'webApiOrigin'),
    certificateArn: optionalString(app, 'certificateArn'),
    alertEmail: optionalString(app, 'alertEmail'),
    nextPublicSupabaseUrl: optionalString(app, 'nextPublicSupabaseUrl'),
    nextPublicSupabasePublishableKey: optionalString(app, 'nextPublicSupabasePublishableKey'),
    googleClientId: optionalString(app, 'googleClientId'),
    supabaseServiceRoleSecretArn: optionalString(app, 'supabaseServiceRoleSecretArn'),
    googleClientSecretArn: optionalString(app, 'googleClientSecretArn'),
    youtubeApiKeySecretArn: optionalString(app, 'youtubeApiKeySecretArn'),
    tokenEncryptionKeysSecretArn: optionalString(app, 'tokenEncryptionKeysSecretArn'),
    databaseUrlSecretArn: optionalString(app, 'databaseUrlSecretArn'),
    databaseMigrationUrlSecretArn: optionalString(app, 'databaseMigrationUrlSecretArn'),
    backupRetentionDays: parseNonNegativeIntegerContext(
      'backupRetentionDays',
      app.node.tryGetContext('backupRetentionDays'),
      7,
    ),
    monthlyBudgetUsd: Number(
      app.node.tryGetContext('monthlyBudgetUsd') ??
        app.node.tryGetContext('productionMonthlyBudgetUsd') ??
        20,
    ),
    githubOwner: optionalString(app, 'githubOwner') ?? 'REQUIRED_GITHUB_OWNER',
    githubRepository: optionalString(app, 'githubRepository') ?? 'REQUIRED_GITHUB_REPOSITORY',
    amplifyConnectionPhase: parseAmplifyConnectionPhase(
      app.node.tryGetContext('amplifyConnectionPhase'),
      'detached',
    ),
    workerScheduleEnabled: parseBooleanContext(
      'workerScheduleEnabled',
      app.node.tryGetContext('workerScheduleEnabled'),
      true,
    ),
  };

  if (!Number.isFinite(config.monthlyBudgetUsd) || config.monthlyBudgetUsd <= 0) {
    throw new Error('monthlyBudgetUsd must be a positive number');
  }
  if (config.backupRetentionDays !== 7)
    throw new Error('serverless architecture requires backupRetentionDays=7');
  if (!config.workerScheduleEnabled)
    throw new Error('production requires workerScheduleEnabled=true');
  if (config.webApiOrigin) {
    let parsedWebApiOrigin: URL;
    try {
      parsedWebApiOrigin = new URL(config.webApiOrigin);
    } catch {
      throw new Error('webApiOrigin must be a valid HTTPS origin');
    }
    if (
      parsedWebApiOrigin.protocol !== 'https:' ||
      parsedWebApiOrigin.username ||
      parsedWebApiOrigin.password ||
      parsedWebApiOrigin.pathname !== '/' ||
      parsedWebApiOrigin.search ||
      parsedWebApiOrigin.hash
    ) {
      throw new Error('webApiOrigin must be an HTTPS origin without credentials, path, or query');
    }
    if (config.apiDomainName && parsedWebApiOrigin.origin !== `https://${config.apiDomainName}`) {
      throw new Error('production webApiOrigin must equal the configured apiDomainName origin');
    }
  }
  if (app.node.tryGetContext('confirmProduction') !== 'DEPLOY_PRODUCTION') {
    throw new Error('production requires -c confirmProduction=DEPLOY_PRODUCTION');
  }
  if (config.deployReady) {
    requiredForDeploy(config, 'account');
  }
  if (config.deployReady && !config.bootstrapOnly) {
    for (const key of [
      'hostedZoneId',
      'hostedZoneName',
      'webDomainName',
      'apiDomainName',
      'certificateArn',
      'alertEmail',
      'nextPublicSupabaseUrl',
      'nextPublicSupabasePublishableKey',
      'supabaseServiceRoleSecretArn',
      'googleClientSecretArn',
      'youtubeApiKeySecretArn',
      'tokenEncryptionKeysSecretArn',
      'databaseUrlSecretArn',
      'databaseMigrationUrlSecretArn',
      'googleClientId',
    ] as const) {
      requiredForDeploy(config, key);
    }
    validateApplicationSecretArns(config);
    validateProductionIsolation(config);
    if (
      config.githubOwner.startsWith('REQUIRED_') ||
      config.githubRepository.startsWith('REQUIRED_')
    ) {
      throw new Error('CDK deploy requires githubOwner and githubRepository');
    }
    if (config.githubOwner !== GITHUB_OWNER || config.githubRepository !== GITHUB_REPOSITORY) {
      throw new Error('production GitHub repository must match the immutable repository identity');
    }
  }

  return config;
};
