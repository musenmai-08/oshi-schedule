# 環境と認証情報

運用環境はローカルとproduction。CIはジョブ内の一時PostgreSQLとテスト用の公開設定を使う。

| 項目             | ローカル・CI                                    | production                                    |
| ---------------- | ----------------------------------------------- | --------------------------------------------- |
| Web / API        | ローカル起動、CIの一時プロセス                  | `oshi-schedule.com` / `api.oshi-schedule.com` |
| データ           | ローカルPostgreSQL、fixture、テスト用アカウント | Supabase PostgreSQLの非公開 `app` schema      |
| 認証             | Fake認証、または開発用資格情報                  | 本番専用Supabase Auth                         |
| Google / YouTube | Fake実装、または開発用プロジェクト              | 本番専用プロジェクトと資格情報                |
| Secret           | Git管理外の `.env`、CIのダミー値                | AWS Secrets ManagerとSSM、用途別GitHub OIDC   |

ローカルの `DATABASE_URL` と `DIRECT_DATABASE_URL` にはローカルDBを設定する。実OAuthの開発検証には本番と分離した開発用アカウントと資格情報を使う。本番の認証設定とcallbackは[リリースチェックリスト](production-release-checklist.md)に従う。

本番runtimeは `oshi_runtime` のSupavisor transaction接続、migrationとbackupは専用Secretのdirect/session接続を使う。更新前にAPI・Worker・migration・backupの参照元を照合し、Secret ARNと接続先プロジェクトを確認する。[本番運用状況](production-handoff.md)
