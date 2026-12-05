# 本番監視

| 対象            | 確認事項                                                                     |
| --------------- | ---------------------------------------------------------------------------- |
| API / Worker    | CloudWatch Logs、Errors、Throttles、Duration                                 |
| Scheduler / SQS | 1時間間隔、ESMの状態、送信数、Sync DLQ・Scheduler DLQ                        |
| 定期同期        | `scheduled_sync_completed` と `SyncRun`、完了欠落アラーム                    |
| retention       | 独立監査の期限別件数、Workerの `youtube_stale_data_audit` とCalendar削除処理 |
| backup          | GitHub Actionsの結果、S3のdumpとmigration manifest                           |

本番ログの保持は30日。通知はSNSで受け取り、ALARMの時刻と現時点の影響を分けて確認する。日次バックアップの欠落を検知した場合は、[バックアップ・障害復旧](backup-and-recovery.md)に従う。

## 疎通監視と通知

- 独立したLambdaが5分間隔で公開APIの `/ready` を確認する。HTTP 200と期待するJSONを確認し、接続から本文の読み取りまで5秒で打ち切る。完了した直近3区間のうち、失敗と欠測の合計が2区間以上でALARMになる。原因は `/aws/lambda/oshi-schedule-production-readiness-probe` の `readiness_probe_failed` と、Schedulerの実行状況から調べる。
- CloudWatchはALARMへの遷移とOKへの復帰を既存SNSに送る。通知用Lambdaは1時間ごとに、その時点でALARMの本番サービス監視を1通にまとめる。対象アラームのアクションが無効なら集約通知でも省く。
- 切り替え後は、同期ジョブが新しい `oshi-schedule-production-sync-failures-dlq` に1件以上入るとALARMになる。切り替え前の `oshi-schedule-production-sync-jobs-dlq` は既存メッセージを保持し、残件がある間は毎日09:00 JSTに概数を通知する。件数確認にはSQSの属性を使う。

## 独立したretention監査

- 毎時55分にChannelの `metadataFetchedAt` とBroadcastの `apiFetchedAt` を監査し、NULLは `createdAt` で判定する。22日以上は警告、27日以上は緊急、30日以上はCompliance違反。各件数はしきい値以上の累計で、監査ログに期限と件数を出す。
- 監査結果は次の正時から評価する。接続失敗や欠測はUNKNOWNになり、期限超過アラームの直前の状態を維持する。各しきい値を下回ったときと監査が復旧したときは既存SNSへ通知する。緊急、Compliance違反、UNKNOWNは1時間ごとの再通知にも含む。

本番反映の前に、別途承認を得て以下を準備する。

1. DBの所有者用接続で [retention-audit-role.sql](../../prisma/retention-audit-role.sql) を一度実行する。想定外の実効権限がある場合はトランザクションごと中止される。権限を確認してから、`psql` の `\password oshi_retention_audit` でパスワードを設定し、`ALTER ROLE oshi_retention_audit LOGIN;` を実行する。
2. Secrets Managerの `oshi-schedule-production/app/database-retention-audit-url` を専用に用意する。値は `url` を持つJSONで、SupabaseのSession poolerを使う場合はユーザー名を `oshi_retention_audit.<project-ref>` とする。必要に応じてSupabaseのCA証明書をPEM形式の `ca` に入れる。URLはパスワードをパーセントエンコードし、Secretの値への入力は安全な経路で行う。
3. 監査用資格情報でTLS接続・日時列の集計・更新権限の拒否を確認する。デプロイ後、1回目の監査結果とCloudWatchからSNSへの通知経路を確認する。

## S3バックアップ監査

- 通知用Lambdaを毎時55分に独立して起動し、S3の `database/` 以下を全ページ確認する。dumpはS3一覧のサイズ・ETagでmanifestと照合し、本文はmanifestだけを読み取る。
- 各世代に含まれるYouTube API Dataは、最古取得日時から27日以上で緊急、30日以上でCompliance違反になる。dumpやmanifestの片方の欠落・不整合と、最後に検証できたスナップショットから24時間以上の経過も通知する。
- 期限情報のない旧manifest、読めない世代、監査停止や欠測はUNKNOWNになる。旧manifestは従来どおり復元時のmigration検証に使える。すべての監査アラームは既存SNSで通知し、継続時は毎時の再通知に含める。
- 一部の世代がUNKNOWNでも、確認できた違反は通知する。解消の判定は全世代を監査できた結果に基づく。
