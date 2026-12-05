# 本番トラブルシューティング

1. 公開 `/health` と `/ready`、API・WorkerのCloudWatchログ、同期キューとDLQ、Scheduler・ESMの状態を読み取る。
2. `/health` が200で `/ready` が失敗する場合は、API・Workerが参照するruntime Secretとmigration Secretの接続先・接続方式・認証結果を比較する。資格情報の値は表示しない。
3. 同期障害は本番の `SyncRun` とWorkerログを照合する。DLQの受信は可視性と受信回数を変えるため、まずログとSQS属性で調査する。
4. 期限超過が疑われる場合はDBとS3バックアップを読み取りで監査し、[YouTube Compliance rollout](youtube-compliance-rollout.md)の方針に沿って是正範囲を決める。

復旧作業は[バックアップ・障害復旧](backup-and-recovery.md)と[本番運用状況](production-handoff.md)を参照する。
