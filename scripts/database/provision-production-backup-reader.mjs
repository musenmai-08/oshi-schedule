// Explicitly authorized production bootstrap; never emits database URLs or credentials.
import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import process from 'node:process';
import console from 'node:console';
import { URL } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';
import pg from 'pg';
import { SecretsManagerClient, CreateSecretCommand } from '@aws-sdk/client-secrets-manager';
import { toLibpqUrl } from './libpq-url.mjs';

const profile = 'oshi-schedule';
const region = 'ap-northeast-1';
const account = '741448960817';
const migrationSecret = 'oshi-schedule-production/app/database-migration-url';
const backupSecret = 'oshi-schedule-production/app/database-backup-url';
const aws = (args, input) => {
  const result = spawnSync('aws', ['--profile', profile, '--region', region, ...args], {
    input,
    encoding: 'utf8',
    maxBuffer: 1024 * 1024,
  });
  if (result.status !== 0) throw new Error('AWS operation failed');
  return result.stdout.trim();
};

async function main() {
  const resume = process.argv[2] === 'RESUME_PRODUCTION_BACKUP_READER_SECRET';
  if (!resume && process.argv[2] !== 'PROVISION_PRODUCTION_BACKUP_READER')
    throw new Error('Explicit confirmation required');
  if (aws(['sts', 'get-caller-identity', '--query', 'Account', '--output', 'text']) !== account)
    throw new Error('Unexpected AWS account');
  const existing = JSON.parse(
    aws([
      'secretsmanager',
      'list-secrets',
      '--include-planned-deletion',
      '--filters',
      `Key=name,Values=${backupSecret}`,
      '--query',
      'SecretList[].Name',
      '--output',
      'json',
    ]),
  );
  if (existing.includes(backupSecret))
    throw new Error('Backup secret already exists; do not overwrite');
  const ownerUrl = new URL(
    aws([
      'secretsmanager',
      'get-secret-value',
      '--secret-id',
      migrationSecret,
      '--query',
      'SecretString',
      '--output',
      'text',
    ]),
  );
  const ownerUser = decodeURIComponent(ownerUrl.username);
  if (
    !ownerUrl.hostname.endsWith('.pooler.supabase.com') ||
    ownerUrl.port !== '5432' ||
    ownerUser !== 'postgres.jluroxenknafyoxytdpc' ||
    ownerUrl.searchParams.get('sslmode') !== 'require'
  )
    throw new Error('Unexpected production migration URL contract');
  const trusted = JSON.parse(
    aws([
      'secretsmanager',
      'get-secret-value',
      '--secret-id',
      'oshi-schedule-production/app/database-retention-audit-url',
      '--query',
      'SecretString',
      '--output',
      'text',
    ]),
  );
  if (
    typeof trusted.ca !== 'string' ||
    !trusted.ca.includes('BEGIN CERTIFICATE') ||
    new URL(trusted.url).hostname !== ownerUrl.hostname
  )
    throw new Error('Production database CA contract mismatch');
  const connectionOptions = (url) => {
    const parsed = new URL(toLibpqUrl(url.toString()));
    parsed.searchParams.delete('sslmode');
    return {
      connectionString: parsed.toString(),
      ssl: { rejectUnauthorized: true, ca: trusted.ca },
      connectionTimeoutMillis: 10000,
    };
  };
  const owner = new pg.Client({
    ...connectionOptions(ownerUrl),
  });
  const password = randomBytes(48).toString('base64url');
  const backupUrl = new URL(ownerUrl);
  backupUrl.username = `oshi_backup_reader.${ownerUser.slice('postgres.'.length)}`;
  backupUrl.password = password;
  let stage = 'owner-connect';
  try {
    await owner.connect();
    stage = 'guard';
    const role = await owner.query(
      "SELECT rolcanlogin AND NOT (rolsuper OR rolcreatedb OR rolcreaterole OR rolinherit OR rolreplication OR rolbypassrls) AND rolconnlimit=3 AND rolconfig=ARRAY['default_transaction_read_only=on'] AND NOT EXISTS (SELECT FROM pg_auth_members WHERE member=pg_roles.oid) AS safe FROM pg_roles WHERE rolname='oshi_backup_reader'",
    );
    const roleSql = readFileSync(
      new URL('../../prisma/backup-reader-role.sql', import.meta.url),
      'utf8',
    );
    if (resume) {
      if (role.rowCount !== 1 || !role.rows[0].safe) throw new Error('Unexpected backup role');
      const active = await owner.query(
        "SELECT 1 FROM pg_stat_activity WHERE usename='oshi_backup_reader' AND (state IS DISTINCT FROM 'idle' OR xact_start IS NOT NULL)",
      );
      if (active.rowCount) throw new Error('Backup role is in use');
      // Recheck the same effective-privilege guard without changing the grants.
      await owner.query(roleSql.slice(roleSql.indexOf('DO $$'), roleSql.lastIndexOf('COMMIT;')));
    } else {
      if (role.rowCount !== 0) throw new Error('Backup role already exists; do not overwrite');
      stage = 'role-create';
      await owner.query(roleSql);
    }
    // The password is generated locally from an alphabet that cannot contain SQL delimiters.
    await owner.query(`ALTER ROLE oshi_backup_reader LOGIN PASSWORD '${password}'`);
    stage = 'reader-verify';
    let verified = false;
    for (let attempt = 0; attempt < 6; attempt++) {
      const reader = new pg.Client(connectionOptions(backupUrl));
      try {
        await reader.connect();
        const check = (
          await reader.query(
            "SELECT current_user AS name, current_setting('transaction_read_only') AS readonly, (SELECT count(*) FROM app._prisma_migrations) AS migrations",
          )
        ).rows[0];
        if (
          check.name !== 'oshi_backup_reader' ||
          check.readonly !== 'on' ||
          Number(check.migrations) < 1
        )
          throw new Error('Reader contract mismatch');
        verified = true;
        break;
      } catch (error) {
        // Supavisor can keep an authentication cache across a password rotation.
        if (!['28P01', '28000', 'XX000'].includes(error.code) || attempt === 5) {
          console.error(
            error.code && /^[A-Z0-9]{5}$/.test(error.code)
              ? `Reader verification SQLSTATE ${error.code}`
              : 'Reader verification contract/connection failed',
          );
          throw error;
        }
        console.log('Waiting for pooler authentication cache');
      } finally {
        await reader.end();
      }
      await delay(15000);
    }
    if (!verified) throw new Error('Reader not verified');
    stage = 'secret-create';
    const credentials = JSON.parse(aws(['configure', 'export-credentials', '--format', 'process']));
    const secrets = new SecretsManagerClient({
      region,
      credentials: {
        accessKeyId: credentials.AccessKeyId,
        secretAccessKey: credentials.SecretAccessKey,
        sessionToken: credentials.SessionToken,
      },
    });
    try {
      await secrets.send(
        new CreateSecretCommand({ Name: backupSecret, SecretString: backupUrl.toString() }),
      );
    } finally {
      secrets.destroy();
    }
    console.log(
      'Production backup reader and new secret created; SELECT verified. No migration credential changed.',
    );
  } catch {
    // Do not destroy an already-created role or rotate any existing credential on failure.
    throw new Error(
      `Provisioning stopped at ${stage}; inspect role/Secret existence before retrying`,
    );
  } finally {
    await owner.end();
  }
}

main().catch((error) => {
  const message = String(error?.message ?? '');
  console.error(
    /^(Explicit confirmation required|Unexpected AWS account|Backup secret already exists; do not overwrite|Unexpected production migration URL contract|AWS operation failed|Provisioning stopped at [a-z-]+; inspect role\/Secret existence before retrying)$/.test(
      message,
    )
      ? message
      : 'Backup reader provisioning failed; no details logged',
  );
  process.exitCode = 1;
});
