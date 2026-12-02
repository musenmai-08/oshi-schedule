import type { Locale } from './locale';

export interface LegalSectionContent {
  title: string;
  content: string;
  link?: { label: string; href: string };
}

export const LEGAL_EFFECTIVE_DATE = '2026-08-30';
export const LEGAL_LAST_UPDATED_DATE = '2026-10-21';
export const LEGAL_OPERATOR = '推しスケジュール運営者';
export const LEGAL_CONTACT_EMAIL = 'oshi.schedule@gmail.com';
const LEGAL_OPERATOR_EN = 'Oshi Schedule Operator';

export const termsSections = [
  {
    title: '1. 運営者と本規約',
    content: `推しスケジュール（以下「本サービス」）は、${LEGAL_OPERATOR}が提供します。本規約は、本サービスの利用条件を定めるものです。`,
  },
  {
    title: '2. 本サービスの内容',
    content:
      '本サービスは、日本国内の利用者向けに、登録したYouTubeチャンネルのライブ配信・プレミア公開の予定を取得し、利用者ごとに本サービスが作成するGoogleカレンダーへ同期します。現時点では無料で提供しますが、将来有料機能を追加する場合があります。',
  },
  {
    title: '3. アカウントとGoogle連携',
    content:
      '本サービスは13歳以上の方を対象とし、13歳未満の方は利用できません。利用者は、自身が管理し利用する権限を持つGoogleアカウントでログインするものとします。Google Calendarの権限は、専用カレンダーとその中の配信予定の作成・更新・削除のためにのみ使用します。',
  },
  {
    title: '4. 利用者の責任と禁止事項',
    content:
      '利用者は、正確な情報を用い、GoogleおよびYouTubeを含む外部サービスの規約を遵守するものとします。不正アクセス、過度な自動操作、第三者のアカウント利用、サービスまたは外部サービスの運営妨害、法令または公序良俗に反する行為を禁止します。',
  },
  {
    title: '5. 外部サービス',
    content:
      '本サービスはGoogle Calendar API、Google認証、YouTube Data APIおよびSupabaseを利用します。本サービスを利用することにより、利用者はYouTube利用規約にも拘束されることに同意します。本サービスはGoogle LLCまたはYouTubeによって提供、保証、承認されるものではありません。外部サービスの仕様、利用条件または提供状況の変更により、本サービスの全部または一部を利用できない場合があります。',
    link: { label: 'YouTube利用規約', href: 'https://www.youtube.com/t/terms' },
  },
  {
    title: '6. サービスの変更・停止',
    content:
      '運営者は、保守、障害対応、セキュリティ上の必要、外部サービスの変更その他合理的な必要がある場合、本サービスの内容を変更し、または全部もしくは一部の提供を停止・終了することがあります。',
  },
  {
    title: '7. アカウント削除',
    content:
      '利用者は設定画面からアカウント削除を申請できます。削除手続では、Google連携が有効な場合に専用カレンダーを削除し、Google認可の取り消し、保存したGoogle認証情報、利用者別のチャンネル登録、カレンダー対応情報およびアプリの利用者情報の削除を順に行います。Google連携が失効して専用カレンダーを削除できない場合、利用者はGoogle Calendar側で削除できます。外部サービスの認証や通信に失敗した場合、削除手続を安全に再開するための記録を保持し、再試行します。',
  },
  {
    title: '8. 料金',
    content:
      '有料機能を追加する場合は、提供開始前に対象機能、料金、支払条件および必要な法令上の表示を本サービス上で明示し、本規約を更新します。利用者に料金が発生する機能は、当該表示と必要な手続が完了するまで提供しません。',
  },
  {
    title: '9. 免責',
    content:
      '運営者は、配信予定、同期結果、外部サービスの応答の完全性、正確性、即時性または継続性を保証しません。本サービスの利用または利用不能により生じた損害について、法令上認められない場合を除き責任を負いません。',
  },
  {
    title: '10. 準拠法・管轄',
    content:
      '本規約は日本法に準拠します。本サービスに関して利用者と運営者の間で生じた紛争については、東京地方裁判所を第一審の専属的合意管轄裁判所とします。',
  },
  {
    title: '11. 本規約の変更',
    content:
      '運営者は、必要に応じて本規約を変更できます。変更後の本規約は本ページに掲載した時点から効力を生じます。重要な変更がある場合は、本サービス内または本ページで周知します。',
  },
  {
    title: '12. お問い合わせ',
    content: `本サービスに関するお問い合わせは、${LEGAL_CONTACT_EMAIL}までご連絡ください。`,
  },
] as const satisfies readonly LegalSectionContent[];

export const privacySections = [
  {
    title: '1. 運営者と適用範囲',
    content: `本プライバシーポリシーは、${LEGAL_OPERATOR}が提供する本サービスにおける利用者情報の取扱いを定めるものです。`,
  },
  {
    title: '2. 取得・保存する情報',
    content:
      '本サービスは、Supabaseの利用者識別子とメールアドレス、Google OAuthの検証済み権限、暗号化したGoogle refresh token、専用GoogleカレンダーのID、登録チャンネルのハンドル・ID・名称・URL・サムネイル、YouTubeから取得した配信予定、カレンダー対応情報、同期結果、削除手続の状態を保存します。Google OAuthの短期access tokenはCalendar API呼び出しのために一時的にメモリで扱いますが、アプリのデータベースには保存しません。',
  },
  {
    title: '3. Google user dataの取得・利用',
    content:
      '本サービスはGoogle API ServicesおよびYouTube API Servicesを利用します。Googleから取得する利用者識別子とメールアドレスは、認証、利用者の識別および利用可否の確認に使います。Google Calendarの権限は、利用者ごとの専用カレンダーを作成し、そのカレンダー内の配信予定を作成・更新・削除するためにのみ使います。既存のカレンダー一覧、共有設定、予定一覧、空き時間を読み取る目的では使用しません。Googleの情報の取扱いについてはGoogleプライバシーポリシーもご確認ください。',
    link: { label: 'Googleプライバシーポリシー', href: 'https://www.google.com/policies/privacy' },
  },
  {
    title: '4. 利用目的',
    content:
      '取得した情報は、ログイン、Google連携、チャンネル登録、配信予定の取得、カレンダー同期、再認証と削除の案内、問い合わせ対応、不正利用防止、障害対応およびセキュリティ確保のために利用します。',
  },
  {
    title: '5. 保存期間と削除',
    content:
      '本サービスは日本国内の利用者向けです。利用者情報、暗号化refresh token、専用カレンダー情報、利用者別の登録・対応情報は、アカウントが有効な間保存します。アカウント削除処理が完了すると、利用者に紐付くUser、Google認証情報、専用カレンダー接続、チャンネル登録、カレンダー対応情報は削除されます。利用者が作成した同期実行記録は、削除後も監査のため利用者との関連付けを外して残り、通常は完了から90日を超えた次回の定期メンテナンスで削除します。共有するYouTubeチャンネルID・名称・ハンドル・サムネイル等は登録中も定期的に再取得し、配信情報は同期対象である間に再取得します。通常稼働時は、再取得できず22日を超えたYouTube API由来情報をチャンネルIDを含めて削除し、当該チャンネルの登録を解除します。必要に応じて利用者に再登録を案内します。障害で削除処理が遅れる場合があり、期限切れ情報の表示・同期は停止します。管理対象のカレンダー予定は削除を試みますが、Google連携が失効している場合などは削除できないことがあります。その場合はGoogle Calendar側でご自身で削除してください。法令上保持が必要な情報は、必要な期間に限り例外として保持します。',
  },
  {
    title: '6. 削除手続の記録とバックアップ',
    content:
      '削除手続の重複防止、外部サービス削除失敗時の安全な再開および監査のため、削除要求の状態、時刻、エラーコード、Supabase利用者識別子および専用カレンダーIDのスナップショットを保持します。完了済みの削除墓石（削除手続記録）は、完了から30日を超えた次回の定期メンテナンスでpurgeします。外部サービスの失敗で未完了の削除手続は、安全に再試行するため完了まで保持します。アカウント削除でアプリのUserを削除しても、同期実行記録は利用者IDをNULLにして90日メンテナンスの対象となります。共有YouTubeデータは他の登録者がいる場合に限り保持期限に従って更新・削除します。アプリ専用データベースのapp schemaは原則1日1回、暗号化したバックアップとしてAmazon S3へ保存します。バックアップはS3 Lifecycleで作成から7日後に削除対象となりますが、日付境界での丸めや非同期処理により実際の削除完了は遅れる場合があります。通常データの削除と同時には消去されません。Supabase Authの認証データはこのアプリ独自バックアップの対象外で、Supabase Freeプランの提供条件に従います。法令上保持が必要な情報は、必要な期間に限り例外として保持します。',
  },
  {
    title: '7. ログと安全管理',
    content:
      '本番環境では、API、Worker、HTTP APIおよびデータベースのエラー・監査ログをIaC上30日保持します（stagingは14日）。ログにはリクエストID、経路、状態、処理時間、同期件数、エラーコード、HTTP APIの送信元IPアドレスなどが含まれる場合があります。access token、refresh token、OAuth code、Secret、API key、暗号鍵、メールアドレス、Supabase利用者識別子、Calendar IDはログに出力しない設計です。refresh tokenは認証付き暗号化し、アクセス制御と最小権限を用いて保護します。',
  },
  {
    title: '8. 委託先・国外での取扱い・人によるアクセス',
    content:
      '本サービスは、認証およびアプリ専用データベースにSupabase、アプリケーション、ログおよび暗号化バックアップ基盤にAWS、Google連携にGoogle、配信予定の取得にYouTubeを利用します。これらの事業者は、サービス提供に必要な範囲で情報を取り扱います。各事業者のサービス運営上、情報が日本国外で処理または保管される場合があります。運営者が情報へアクセスするのは、問い合わせ対応、障害対応、セキュリティ確保、不正利用防止または法令対応に必要な場合に限ります。',
  },
  {
    title: '9. 第三者提供・広告等への利用禁止',
    content:
      '運営者は、法令に基づく場合、利用者の同意がある場合または前項の委託先によるサービス提供に必要な場合を除き、利用者情報を第三者へ提供しません。Google user dataを広告のために利用・共有せず、販売せず、AIモデルの学習にも利用しません。',
  },
  {
    title: '10. Google API Services User Data Policy',
    content:
      'Google user dataの取扱いは、Google API Services User Data Policy（Limited Use要件を含みます）に従います。Google user dataは、本サービスの利用者向け機能の提供および改善、セキュリティ確保、法令遵守のためにのみ使用し、利用者の同意または法令上の根拠なく他の目的へ転用しません。',
    link: {
      label: 'Google API Services User Data Policy',
      href: 'https://developers.google.com/terms/api-services-user-data-policy',
    },
  },
  {
    title: '11. 利用者の請求・お問い合わせ',
    content: `登録チャンネルはダッシュボードから登録解除でき、本サービスが管理する当該チャンネルの予定を過去分も含めて専用カレンダーから削除します。利用者は設定画面からアカウント削除を申請し、保存したGoogle認証情報と登録情報を削除できます。Google連携が有効な場合は専用カレンダーも削除します。失効している場合はGoogle Calendar側でご自身で削除してください。これらの操作はYouTube上のデータには影響しません。Googleアカウントの「サードパーティとの接続」から、本サービスのアクセス権を取り消すこともできます。Google側でのアクセス権の取り消しとは別に、本サービス内の保存データを削除するには設定画面からアカウント削除を申請してください。設定画面にアクセスできない場合や、情報の取扱い、削除、開示または訂正に関するお問い合わせは、本人確認が必要な場合があるため、${LEGAL_CONTACT_EMAIL}までご連絡ください。`,
    link: {
      label: 'Googleアカウントのサードパーティとの接続',
      href: 'https://myaccount.google.com/connections?filters=3,4&hl=en',
    },
  },
  {
    title: '12. 本ポリシーの変更',
    content:
      '運営者は、法令、サービス内容または取扱方法の変更に応じて本ポリシーを更新します。変更後の内容は本ページに掲載した時点から効力を生じます。重要な変更がある場合は、本サービス内または本ページで周知します。',
  },
] as const satisfies readonly LegalSectionContent[];

// Match every section in the Japanese source and reuse its link destination.
type LegalTranslation<Source extends readonly LegalSectionContent[]> = {
  [Index in keyof Source]: Pick<LegalSectionContent, 'title' | 'content'> &
    (Source[Index] extends { link: { href: infer Href extends string } }
      ? { link: { label: string; href: Href } }
      : { link?: never });
};

const termsEnglish = [
  {
    title: '1. Operator and These Terms',
    content: `Oshi Schedule (the “Service”) is provided by the ${LEGAL_OPERATOR_EN}. These Terms set out the conditions for using the Service.`,
  },
  {
    title: '2. Description of the Service',
    content:
      'For users in Japan, the Service retrieves schedules for live streams and premieres from registered YouTube channels and syncs them to a Google Calendar that the Service creates for each user. The Service is currently free, but paid features may be added in the future.',
  },
  {
    title: '3. Accounts and Google Connection',
    content:
      'The Service is intended for people aged 13 and older and may not be used by anyone under 13. Users must sign in with a Google account that they control and are authorized to use. Google Calendar permissions are used only to create, update, and delete the dedicated calendar and the stream events within it.',
  },
  {
    title: '4. User Responsibilities and Prohibited Conduct',
    content:
      'Users must use accurate information and comply with the terms of external services, including Google and YouTube. Unauthorized access, excessive automated activity, use of a third party’s account, interference with the operation of the Service or external services, and conduct contrary to laws, regulations, public order, or morals are prohibited.',
  },
  {
    title: '5. External Services',
    content:
      'The Service uses the Google Calendar API, Google authentication, the YouTube Data API, and Supabase. By using the Service, users agree to also be bound by the YouTube Terms of Service. The Service is not provided, warranted, or approved by Google LLC or YouTube. All or part of the Service may become unavailable if the specifications, terms of use, or availability of external services change.',
    link: { label: 'YouTube Terms of Service', href: termsSections[4].link.href },
  },
  {
    title: '6. Changes to or Suspension of the Service',
    content:
      'The Operator may change the Service or suspend or discontinue it in whole or in part when reasonably necessary for maintenance, incident response, security, changes to external services, or other reasons.',
  },
  {
    title: '7. Account Deletion',
    content:
      'Users may request account deletion from Settings. The deletion procedure deletes the dedicated calendar if the Google connection is active, then revokes Google authorization and deletes the stored Google credentials, the user’s channel registrations, calendar mapping information, and the app’s user information. If the Google connection has expired and the dedicated calendar cannot be deleted, the user can delete it directly in Google Calendar. If authentication with or communication with an external service fails, the Service keeps the records needed to safely resume the deletion procedure and retries it.',
  },
  {
    title: '8. Fees',
    content:
      'If paid features are added, the applicable features, fees, payment terms, and legally required disclosures will be clearly shown in the Service and these Terms will be updated before those features become available. Features that incur charges for users will not be offered until those disclosures and required procedures are complete.',
  },
  {
    title: '9. Disclaimer',
    content:
      'The Operator does not guarantee the completeness, accuracy, immediacy, or continuity of stream schedules, sync results, or responses from external services. The Operator is not liable for damages arising from use of, or inability to use, the Service, except where the law does not permit that exclusion of liability.',
  },
  {
    title: '10. Governing Law and Jurisdiction',
    content:
      'These Terms are governed by Japanese law. For disputes between a user and the Operator arising in connection with the Service, the Tokyo District Court shall, by agreement, have exclusive jurisdiction as the court of first instance.',
  },
  {
    title: '11. Changes to These Terms',
    content:
      'The Operator may change these Terms as needed. The revised Terms take effect when posted on this page. Material changes will be announced in the Service or on this page.',
  },
  {
    title: '12. Contact',
    content: `For inquiries about the Service, please contact ${LEGAL_CONTACT_EMAIL}.`,
  },
] satisfies LegalTranslation<typeof termsSections>;

const privacyEnglish = [
  {
    title: '1. Operator and Scope',
    content: `This Privacy Policy describes how user information is handled in the Service provided by the ${LEGAL_OPERATOR_EN}.`,
  },
  {
    title: '2. Information Collected and Stored',
    content:
      'The Service stores Supabase user identifiers and email addresses, verified Google OAuth permissions, encrypted Google refresh tokens, dedicated Google Calendar IDs, the handles, IDs, names, URLs, and thumbnails of registered channels, stream schedules obtained from YouTube, calendar mapping information, sync results, and the status of deletion procedures. Short-lived Google OAuth access tokens are handled temporarily in memory for Calendar API calls and are not stored in the app database.',
  },
  {
    title: '3. Collection and Use of Google User Data',
    content:
      'The Service uses Google API Services and YouTube API Services. User identifiers and email addresses obtained from Google are used for authentication, to identify users, and to check whether users are eligible to use the Service. Google Calendar permissions are used only to create a dedicated calendar for each user and to create, update, and delete stream events in that calendar. They are not used to read existing calendar lists, sharing settings, event lists, or free/busy information. Please also refer to the Google Privacy Policy for information about how Google handles data.',
    link: { label: 'Google Privacy Policy', href: privacySections[2].link.href },
  },
  {
    title: '4. Purposes of Use',
    content:
      'Information collected is used for sign-in, Google connection, channel registration, retrieval of stream schedules, calendar sync, guidance on reauthorization and deletion, responding to inquiries, preventing misuse, responding to incidents, and maintaining security.',
  },
  {
    title: '5. Retention and Deletion',
    content:
      'The Service is intended for users in Japan. User information, encrypted refresh tokens, dedicated calendar information, and per-user registration and mapping information are stored while the account is active. When account deletion is complete, the associated User record, Google credentials, dedicated calendar connection, channel registrations, and calendar mapping information are deleted. After account deletion, sync run records created by the user are kept for audit purposes with their association to the user removed. They are normally deleted at the next scheduled maintenance after more than 90 days have elapsed since completion. Shared YouTube channel IDs, names, handles, thumbnails, and similar information are regularly retrieved again while the channel is registered, and stream information is retrieved again while it is in scope for sync. During normal operation, YouTube API data that could not be refreshed and is more than 22 days old is deleted, including the channel ID, and the channel is unregistered. Users are advised to register the channel again when necessary. Incidents may delay deletion, and expired information is no longer displayed or synced. The Service attempts to delete managed calendar events, but may be unable to do so, for example if the Google connection has expired. In that case, please delete those events yourself in Google Calendar. As an exception, information that must be kept by law is retained only for the required period.',
  },
  {
    title: '6. Deletion Records and Backups',
    content:
      'To prevent duplicate deletion procedures, safely resume them if deletion through an external service fails, and support audits, the Service retains the deletion request status, timestamps, error codes, and snapshots of the Supabase user identifier and dedicated calendar ID. Completed deletion tombstones (deletion procedure records) are purged at the next scheduled maintenance after more than 30 days have elapsed since completion. Deletion procedures that remain incomplete because of an external service failure are retained until completion so they can be safely retried. Even when account deletion removes the app’s User record, sync run records have their user ID set to NULL and remain subject to the 90-day maintenance process. Shared YouTube data is updated and deleted according to retention limits only when there are other subscribers. As a rule, the app schema of the dedicated application database is saved to Amazon S3 once a day as an encrypted backup. S3 Lifecycle makes backups eligible for deletion 7 days after creation, but rounding at date boundaries and asynchronous processing may delay actual deletion. Backups are not erased at the same time as regular data. Supabase Auth authentication data is excluded from these app-managed backups and is subject to the terms of the Supabase Free plan. As an exception, information that must be kept by law is retained only for the required period.',
  },
  {
    title: '7. Logs and Security Measures',
    content:
      'In production, retention for error and audit logs from the API, Worker, HTTP API, and database is configured in infrastructure as code (IaC) to be 30 days (14 days in staging). Logs may include request IDs, routes, status, processing times, sync counts, error codes, and source IP addresses for the HTTP API. The system is designed not to log access tokens, refresh tokens, OAuth codes, secrets, API keys, encryption keys, email addresses, Supabase user identifiers, or calendar IDs. Refresh tokens are protected by authenticated encryption, access controls, and least privilege.',
  },
  {
    title: '8. Service Providers, Handling Outside Japan, and Human Access',
    content:
      'The Service uses Supabase for authentication and the dedicated application database, AWS for the application, logging, and encrypted backup infrastructure, Google for the Google connection, and YouTube to retrieve stream schedules. These providers handle information to the extent necessary to provide their services. Information may be processed or stored outside Japan as part of their operations. The Operator accesses information only when necessary to handle inquiries, respond to incidents, maintain security, prevent misuse, or meet legal requirements.',
  },
  {
    title: '9. Disclosure to Third Parties and Prohibition on Advertising and Other Uses',
    content:
      'The Operator does not disclose user information to third parties except as provided by law, with the user’s consent, or as necessary for service provision by the providers in the preceding section. Google user data is not used or shared for advertising, sold, or used to train AI models.',
  },
  {
    title: '10. Google API Services User Data Policy',
    content:
      'Google user data is handled in accordance with the Google API Services User Data Policy, including the Limited Use requirements. Google user data is used only to provide and improve user-facing features of the Service, maintain security, and comply with laws and regulations. It is not repurposed without the user’s consent or a legal basis.',
    link: { label: 'Google API Services User Data Policy', href: privacySections[9].link.href },
  },
  {
    title: '11. User Requests and Inquiries',
    content: `Users can unregister a channel from the Dashboard. The Service then deletes the events it manages for that channel, including past events, from the dedicated calendar. Users may request account deletion from Settings to delete their stored Google credentials and registration information. If the Google connection is active, the dedicated calendar is also deleted. If it has expired, please delete the calendar yourself in Google Calendar. These actions do not affect data on YouTube. Users can also revoke the Service’s access through “Third-party connections” in their Google Account. Revoking access through Google is separate from deleting the data stored in the Service. To delete that data, request account deletion from Settings. If you cannot access Settings, or have questions or requests about the handling, deletion, disclosure, or correction of information, please contact ${LEGAL_CONTACT_EMAIL}, as we may need to verify your identity.`,
    link: {
      label: 'Third-party connections in your Google Account',
      href: privacySections[10].link.href,
    },
  },
  {
    title: '12. Changes to This Policy',
    content:
      'The Operator will update this Policy in response to changes in laws or regulations, the Service, or the way information is handled. The revised Policy takes effect when posted on this page. Material changes will be announced in the Service or on this page.',
  },
] satisfies LegalTranslation<typeof privacySections>;

export const legalDocuments = {
  ja: { terms: termsSections, privacy: privacySections },
  en: { terms: termsEnglish, privacy: privacyEnglish },
} satisfies Record<Locale, Record<'terms' | 'privacy', readonly LegalSectionContent[]>>;
