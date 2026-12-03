# GitHub Actions

| Workflow                         | Environment            | 処理                                        |
| -------------------------------- | ---------------------- | ------------------------------------------- |
| `ci.yml`                         | ジョブ内のテスト環境   | テスト、E2E、CDK synth、コンテナスキャン    |
| `migrate-production.yml`         | `production-migration` | 承認済みSHAのmigrationとattestation         |
| `deploy-production.yml`          | `production-infra`     | 同一SHAのCIとattestation確認後のCDKデプロイ |
| `connect-production-amplify.yml` | `production-amplify`   | 初回のAmplifyリポジトリ接続                 |
| `backup-production.yml`          | `production-backup`    | 日次または手動のDBバックアップ              |

本番用Environmentは用途別に承認とOIDC roleを設定する。AWS長期アクセスキーやDBパスワードはGitHubに登録しない。migrationとbackupは各Environmentの `PRODUCTION_DATABASE_MIGRATION_URL_SECRET_ARN` を使い、同じ本番migration Secretを取得する。Lambdaが読むruntime Secretは本番CDK contextで指定する。

Productionリリースは[正式手順](deployment.md)、バックアップは[DBバックアップ運用](supabase-backup-and-restore.md)を参照する。
