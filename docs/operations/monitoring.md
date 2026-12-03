# 本番監視

| 対象            | 確認事項                                                       |
| --------------- | -------------------------------------------------------------- |
| API / Worker    | CloudWatch Logs、Errors、Throttles、Duration                   |
| Scheduler / SQS | 1時間間隔、ESMの状態、送信数、Sync DLQ・Scheduler DLQ          |
| 定期同期        | `scheduled_sync_completed` と `SyncRun`、完了欠落アラーム      |
| retention       | `youtube_stale_data_audit`、Calendar削除処理、期限超過レコード |
| backup          | GitHub Actionsの結果、S3のdumpとmigration manifest             |

本番ログの保持は30日。通知はSNSで受け取り、ALARMの時刻と現時点の影響を分けて確認する。日次バックアップの欠落を検知した場合は、[バックアップ・障害復旧](backup-and-recovery.md)に従う。
