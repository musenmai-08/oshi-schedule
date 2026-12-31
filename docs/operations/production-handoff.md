# 本番運用状況

AWSの稼働環境は `oshi-schedule-production` のみ。デプロイは[正式手順](deployment.md)、データ保全は[バックアップ運用](backup-and-recovery.md)を参照する。

## 2026-12-30 セキュリティ強化

- Next.js 15.5.31、Secure Cookie/HSTS、Dependabotは本番Web job 6で反映済み。全外部GitHub ActionをSHA固定した。
- `556530d` / `00bb0db` のHttpOnlyサーバー管理セッション（旧Cookie失効、Google token保存前除去、同一originの認証API proxy）と依存修正版・High/Critical必須audit gateは、CI `52747045654` 成功後にWeb job 7で本番反映済み。公開PKCE CookieはHttpOnly/Secure/SameSite=Lax、認証・proxyの別origin要求は403、未認証proxyは401。既存利用者は再ログインが必要。実Googleログイン受入のユーザー確認は未受領。
- GitHubのproduction-amplify/infra/migrationはmain限定・所有者承認必須・管理者bypass禁止、production-backupは日次自動実行を維持するmain限定。mainはPR・validate/e2e必須、force push/削除禁止、管理者にも適用。
- バックアップ分離は[運用手順](backup-and-recovery.md)を参照。専用DB role `oshi_backup_reader` とSecretを作成し、TLS接続・読み取り専用権限を検証した。
- 運営者によりproduction Email provider無効化済み。旧Supabase project `ktxfqapwwuhussvneymi` は不要との判断済みで、ローカル旧キー・URLをdemo用placeholderに変更した。現productionは別project。旧project自体の削除確認は未受領。

## 2026-12-31 セキュリティリリース・backup復旧

- 追加検出のjs-yaml Highを4.3.3へ更新（PR #11）。release SHA `38227964cb30e6ba7becceda4b4d2f496c2ce518` はCI `52869538050`、production migration `52870343946`、infra deploy `52874510817`、Amplify job `8`（同一SHA、BUILD/DEPLOY/VERIFY）すべて成功。正式attestationのSHA/migration 2件のchecksum一致を確認。CloudFormation UPDATE_COMPLETE、実更新はbackup IAM policyのみ。Web 200、API/Worker Active、health/ready 200、Scheduler rate(1 hour)/ENABLED、現行・旧queue/DLQの滞留0。Worker ESM Enabled、BatchSize 1、MaximumConcurrency 2。
- 新IAMはbackup専用SecretへのGetSecretValueのみ許可（migration Secret拒否）、S3 PutObjectはIf-None-Match:*必須（IAM simulationで条件なし拒否）。削除権限なし。切替前の日次backup `52800508362` は旧IAMとの不一致で失敗したが、新経路の手動backup [52875880155](https://github.com/musenmai-08/oshi-schedule/actions/runs/52875880155) は成功。2026-12-31 10:06 JSTのdump 137528 bytes・manifest 1078 bytes、SSE-S3/private/7日Lifecycle。隔離PostgreSQL 17でrestore成功、app 14 table、migration 2件・SHA-256一致、一時データ破棄済み。実S3全8世代の監査はinvalid/unknown/urgent/compliance 0、stale=false。旧鮮度ALARMは次の自動監査で解消する条件を満たす（監視値の手動変更なし）。

2026-12-03に、本番のruntime資格情報不整合を復旧した。期限超過YouTube API DataはDBと運用S3バックアップから除去し、定期同期とretentionの再開を確認した。旧Sync DLQは再投入せず、既存の保持期間による失効を待つ。

## 2026-12-03 staging廃止

staging serverlessスタックと、専用Amplify・ECR・ACM・DNSレコード2件・SSM Parameter 3件を削除した。専用Secret 6件は7日の復旧期間付きで削除を予約し、stagingのGitHub workflowsとEnvironmentを停止・撤去した。本番、共用DNSゾーン、CDKToolkit、OIDCは保全した。[staging運用の履歴](staging-handoff.md)

旧ECSの非稼働定義26件は `DELETE_IN_PROGRESS`。空の旧ロググループ4件と作業用CloudFormationスタック2件は削除済み。

本番 `oshi_runtime` をrotationし、旧パスワードの拒否を直接接続で確認した。API・Workerは同じLambdaコードで新しいSecretを読み込み、`/health`・`/ready` は200。22:27 JSTの定期同期がSUCCESS、期限超過データは0件。[本番バックアップ実行結果](https://github.com/musenmai-08/oshi-schedule/actions/runs/47115827115)

migration用 `postgres` の直接更新は拒否され、12月3日は現行Secretを維持した。

2026-12-04 20:54 JSTに、本番Supabase Dashboardの **Database → Settings → Reset database password** で更新したmigration資格情報を `oshi-schedule-production/app/database-migration-url` に反映した。既存URLのhost・port・schema・TLS設定を保持した。session poolerの接続、`prisma migrate status`、新資格情報を使ったS3バックアップを検証した。[本番バックアップ実行結果](https://github.com/musenmai-08/oshi-schedule/actions/runs/47329415222)

旧MySQLスナップショット2本は暗号化済みで他アカウントへのrestore共有はない。復元内容と保存要件の確認後に削除可否を確定する。旧Supabase Auth project ref は `ktxfqapwwuhussvneymi`。Dashboardで同refの存在、依存先、保存要件を確認し、不要と判断できた場合は旧プロジェクトの **Settings → General → Delete project** で処理する。
