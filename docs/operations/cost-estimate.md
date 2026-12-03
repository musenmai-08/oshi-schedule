# 本番運用コスト

本番はSupabase Free、Lambda、HTTP API、SQS、Amplify、Secrets Manager、S3、CloudWatchを利用する。Supabase Freeにはプロジェクト停止条件がある。日次バックアップはS3に7日保持する。

AWS請求は利用量と稼働日数で変わる。実額はCost Explorerや請求明細を確認し、Budgetは通知基準として扱う。

廃止したstagingの旧RDSスナップショットは[本番運用状況](production-handoff.md)を参照。スナップショット保管費は削除まで残る。
