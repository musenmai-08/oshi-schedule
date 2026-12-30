# 本番運用状況

AWSの稼働環境は `oshi-schedule-production` のみ。デプロイは[正式手順](deployment.md)、データ保全は[バックアップ運用](backup-and-recovery.md)を参照する。

## 2026-12-30 セキュリティ強化

- Next.js 15.5.31、Secure Cookie/HSTS、Dependabotは本番Web job 6で反映済み。全外部GitHub ActionをSHA固定した。
- main上の `556530d` / `00bb0db` はHttpOnlyのサーバー管理セッション（旧Cookie失効、Google token保存前除去、同一originの認証API proxy）と、依存修正版およびHigh/Critical必須audit gate。CI `52747045654` は成功。Web本番反映と実Googleログイン受入は未実施。既存利用者は再ログインが必要。
- GitHubのproduction-amplify/infra/migrationはmain限定・所有者承認必須・管理者bypass禁止、production-backupは日次自動実行を維持するmain限定。mainはPR・validate/e2e必須、force push/削除禁止、管理者にも適用。
- バックアップ分離は[切替手順](backup-and-recovery.md)を参照。AWS SSO期限切れのため実DB role/Secret作成・IAM deploy・バックアップ受入は未実施。旧workflowは維持。
- Supabase管理CLI未認証。production Email provider無効化と旧projectの鍵/保存要件判断は運営者確認待ち。

2026-12-03に、本番のruntime資格情報不整合を復旧した。期限超過YouTube API DataはDBと運用S3バックアップから除去し、定期同期とretentionの再開を確認した。旧Sync DLQは再投入せず、既存の保持期間による失効を待つ。

## 2026-12-03 staging廃止

staging serverlessスタックと、専用Amplify・ECR・ACM・DNSレコード2件・SSM Parameter 3件を削除した。専用Secret 6件は7日の復旧期間付きで削除を予約し、stagingのGitHub workflowsとEnvironmentを停止・撤去した。本番、共用DNSゾーン、CDKToolkit、OIDCは保全した。[staging運用の履歴](staging-handoff.md)

旧ECSの非稼働定義26件は `DELETE_IN_PROGRESS`。空の旧ロググループ4件と作業用CloudFormationスタック2件は削除済み。

本番 `oshi_runtime` をrotationし、旧パスワードの拒否を直接接続で確認した。API・Workerは同じLambdaコードで新しいSecretを読み込み、`/health`・`/ready` は200。22:27 JSTの定期同期がSUCCESS、期限超過データは0件。[本番バックアップ実行結果](https://github.com/musenmai-08/oshi-schedule/actions/runs/47115827115)

migration用 `postgres` の直接更新は拒否され、12月3日は現行Secretを維持した。

2026-12-04 20:54 JSTに、本番Supabase Dashboardの **Database → Settings → Reset database password** で更新したmigration資格情報を `oshi-schedule-production/app/database-migration-url` に反映した。既存URLのhost・port・schema・TLS設定を保持した。session poolerの接続、`prisma migrate status`、新資格情報を使ったS3バックアップを検証した。[本番バックアップ実行結果](https://github.com/musenmai-08/oshi-schedule/actions/runs/47329415222)

旧MySQLスナップショット2本は暗号化済みで他アカウントへのrestore共有はない。復元内容と保存要件の確認後に削除可否を確定する。旧Supabase Auth project ref は `ktxfqapwwuhussvneymi`。Dashboardで同refの存在、依存先、保存要件を確認し、不要と判断できた場合は旧プロジェクトの **Settings → General → Delete project** で処理する。
