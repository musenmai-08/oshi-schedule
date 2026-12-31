# GitHub Actions

| Workflow                         | Environment            | 処理                                        |
| -------------------------------- | ---------------------- | ------------------------------------------- |
| `ci.yml`                         | ジョブ内のテスト環境   | テスト、E2E、CDK synth、コンテナスキャン    |
| `migrate-production.yml`         | `production-migration` | 承認済みSHAのmigrationとattestation         |
| `deploy-production.yml`          | `production-infra`     | 同一SHAのCIとattestation確認後のCDKデプロイ |
| `connect-production-amplify.yml` | `production-amplify`   | 初回のAmplifyリポジトリ接続                 |
| `backup-production.yml`          | `production-backup`    | 日次または手動のDBバックアップ              |

本番用Environmentはmain branch限定とする。migration、infra、amplifyは所有者の承認必須・管理者bypass禁止。日次backupは自動実行を維持するため承認不要だが、専用OIDC role・読み取り専用DB Secret・条件付きS3 PutObjectに限定する。mainはPRとvalidate/e2e成功を必須とし、force push/削除を禁止する。AWS長期アクセスキーやDBパスワードはGitHubに登録しない。migrationだけが `PRODUCTION_DATABASE_MIGRATION_URL_SECRET_ARN` を使う。backupは `oshi-schedule-production/app/database-backup-url` を使用する。Lambdaが読むruntime Secretは本番CDK contextで指定する。

Productionリリースは[正式手順](deployment.md)、バックアップは[DBバックアップ運用](supabase-backup-and-restore.md)を参照する。
