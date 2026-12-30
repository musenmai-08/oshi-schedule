// Explicitly authorized production bootstrap; never emits database URLs or credentials.
import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import process from 'node:process';
import console from 'node:console';
import { URL } from 'node:url';
import pg from 'pg';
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
  if (process.argv[2] !== 'PROVISION_PRODUCTION_BACKUP_READER')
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
    !ownerUser.startsWith('postgres.') ||
    ownerUrl.searchParams.get('sslmode') !== 'require'
  )
    throw new Error('Unexpected production migration URL contract');
  const owner = new pg.Client({
    connectionString: toLibpqUrl(ownerUrl.toString()),
    ssl: { rejectUnauthorized: true },
    connectionTimeoutMillis: 10000,
  });
  const password = randomBytes(48).toString('base64url');
  const backupUrl = new URL(ownerUrl);
  backupUrl.username = `oshi_backup_reader.${ownerUser.slice('postgres.'.length)}`;
  backupUrl.password = password;
  let stage = 'owner-connect';
  try {
    await owner.connect();
    stage = 'guard';
    const role = await owner.query("SELECT 1 FROM pg_roles WHERE rolname='oshi_backup_reader'");
    if (role.rowCount !== 0) throw new Error('Backup role already exists; do not overwrite');
    stage = 'role-create';
    await owner.query(
      readFileSync(new URL('../../prisma/backup-reader-role.sql', import.meta.url), 'utf8'),
    );
    // The password is generated locally from an alphabet that cannot contain SQL delimiters.
    await owner.query(`ALTER ROLE oshi_backup_reader LOGIN PASSWORD '${password}'`);
    stage = 'reader-verify';
    const reader = new pg.Client({
      connectionString: toLibpqUrl(backupUrl.toString()),
      ssl: { rejectUnauthorized: true },
      connectionTimeoutMillis: 10000,
    });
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
    } finally {
      await reader.end();
    }
    stage = 'secret-create';
    aws(
      [
        'secretsmanager',
        'create-secret',
        '--cli-input-json',
        'file:///dev/stdin',
        '--query',
        'ARN',
        '--output',
        'text',
      ],
      JSON.stringify({ Name: backupSecret, SecretString: backupUrl.toString() }),
    );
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
