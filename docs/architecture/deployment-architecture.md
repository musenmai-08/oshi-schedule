# デプロイ構成

AWSの稼働環境はproductionのみ。ローカル開発とCIではアプリとPostgreSQLを環境内で起動する。

- Amplifyが `oshi-schedule.com` を配信する。
- API Gatewayが `api.oshi-schedule.com` を公開し、API Lambdaを実行する。
- APIの個別同期要求とEventBridge Schedulerの定期同期はSQSを経由し、Worker Lambdaが処理する。
- 本番Supabase Authで利用者を認証し、同じプロジェクトの非公開 `app` schemaに業務データを保存する。
- GitHub Actionsが `app` schemaを毎日S3へ暗号化バックアップする。CloudWatchとSNSで障害を監視する。

[デプロイ手順](../operations/deployment.md) · [環境と認証情報](../operations/environment-strategy.md) · [本番運用状況](../operations/production-handoff.md)
