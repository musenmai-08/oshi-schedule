# 本番AWS bootstrap

AWS accountとregion、GitHubリポジトリのimmutable ID、既存のCloudFormationとCDK bootstrap状態を読み取りで確認する。AWSへの変更は対象工程ごとの承認後に進める。

GitHub OIDC providerとCDKToolkitはアカウントの共有資産。既存の本番 hosted zone・ACM証明書・S3 backup bucket・Secrets Managerを確認する。CDK contextには本番の公開設定とSecret ARNを指定し、資格情報の値はAWS Secrets Managerで管理する。

本番のみ `pnpm aws:cdk` の対象となる。既存スタックの更新は[正式なデプロイ手順](deployment.md)から実施する。初回bootstrapをやり直す必要がある場合は、`bootstrapOnly=true` のsynth・diffを取り、既存リソースの置換や削除がないことを確認する。
