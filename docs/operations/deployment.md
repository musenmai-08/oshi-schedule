# 本番デプロイ

開発と受入テストはローカル・CIで行う。AWSの稼働環境は `oshi-schedule-production` のみ。APIとWorkerはLambda、WebはAmplify、DBはSupabase PostgreSQL。

1. 対象SHAのCIを確認する。CIはPostgreSQL統合テスト、E2E、CDK synth、コンテナのTrivy審査を実行する。
2. 承認を得て同じSHAの `Migrate production database` を実行し、migrationの成功とattestationを確認する。
3. `Deploy production serverless` を起動し、同じSHAのmigration run ID、確認文字列 `DEPLOY_PRODUCTION_SERVERLESS`、現在のAmplify phaseを指定する。デプロイは再度CIを実行し、attestationを照合する。
4. CloudFormation、`/health`、`/ready`、Worker、Scheduler、SQS、アラームを確認する。Webの更新が必要な場合は対象SHAを指定してAmplifyを反映し、公開URLで確認する。

Amplifyの初回接続とデプロイ承認は [GitHub Actions](github-actions.md) に従う。復旧判断は[バックアップ・障害復旧](backup-and-recovery.md)を参照する。日次バックアップはコードデプロイから独立している。
