import { expect, test } from '@playwright/test';

test('入力エラー、APIコード、通信断を日本語の登録ダイアログに表示する', async ({ page }) => {
  await page.route('**/api/v1/channels', (route) => route.fulfill({ json: { data: [] } }));
  await page.goto('/');
  await page.getByRole('button', { name: 'Googleでログイン' }).click();
  await expect(page.getByText('最初のチャンネルを追加しましょう')).toBeVisible();
  await page.getByRole('button', { name: 'チャンネルを追加', exact: true }).first().click();
  const dialog = page.getByRole('dialog', { name: 'チャンネルを追加' });
  const handle = dialog.getByLabel('YouTubeの@ハンドル');
  const find = dialog.getByRole('button', { name: 'チャンネルを検索' });

  await handle.fill('invalid');
  await find.click();
  await expect(dialog.getByRole('alert')).toHaveText(
    '@で始まる3〜30文字のハンドルを入力してください。',
  );

  await page.route('**/api/v1/channels/resolve', (route) =>
    route.fulfill({
      status: 404,
      json: { error: { code: 'CHANNEL_NOT_FOUND', message: 'internal response detail' } },
    }),
  );
  await handle.fill('@missing');
  await find.click();
  await expect(dialog.getByRole('alert')).toContainText(
    '該当するYouTubeチャンネルが見つかりませんでした。',
  );
  await expect(dialog.getByRole('alert')).not.toContainText('internal response detail');

  await page.unroute('**/api/v1/channels/resolve');
  await page.route('**/api/v1/channels/resolve', (route) => route.abort('internetdisconnected'));
  await find.click();
  await expect(dialog.getByRole('alert')).toContainText('インターネット接続を確認して');
});

test('未知のAPIエラーは内容を公開せず、表示中の言語切替に追従する', async ({ page }) => {
  await page.route('**/api/v1/account', (route) =>
    route.fulfill({
      status: 500,
      json: { error: { code: 'FUTURE_FAILURE', message: 'internal response detail' } },
    }),
  );
  await page.goto('/');
  await page.getByRole('button', { name: 'Googleでログイン' }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
  await page.goto('/settings');
  await expect(page.getByText('連携済み', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'アカウントを削除', exact: true }).click();
  await page.getByLabel('削除確認').fill('DELETE');
  await page.getByRole('button', { name: '完全に削除する' }).click();
  const alert = page.getByRole('main').getByRole('alert');
  await expect(alert).toHaveText(
    'アカウントを削除できませんでした。もう一度お試しください。',
  );

  await page.getByRole('button', { name: 'English', exact: true }).click();
  await expect(alert).toHaveText(
    'Could not delete your account. Please try again.',
  );
  await expect(page.getByText('internal response detail')).not.toBeVisible();
});

test('認証失敗と404を選択言語で表示する', async ({ page }) => {
  await page.goto('/auth/callback');
  await expect(page).toHaveURL(/\/\?error=oauth$/);
  const alert = page.getByRole('main').getByRole('alert');
  await expect(alert).toContainText('Googleでログインできませんでした。');
  await page.getByRole('button', { name: 'English', exact: true }).click();
  await expect(alert).toHaveText(
    'Could not sign in with Google. Please try again.',
  );

  const missing = await page.goto('/missing-page');
  expect(missing?.status()).toBe(404);
  await expect(page.getByRole('heading', { name: 'Page not found' })).toBeVisible();
  await page.getByRole('button', { name: '日本語', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'ページが見つかりません' })).toBeVisible();
  await page.getByRole('link', { name: 'トップページに戻る' }).click();
  await expect(page).toHaveURL(/\/$/);
});

test('予期しない描画エラーの詳細を公開せず、再試行できる', async ({ page }) => {
  await page.route('**/api/v1/channels', (route) =>
    route.fulfill({
      json: {
        data: [
          {
            subscriptionId: 'test-subscription',
            status: 'ACTIVE',
            title: 'Test channel',
            lastFetchedAt: 'invalid-date',
          },
        ],
      },
    }),
  );
  await page.goto('/');
  await page.getByRole('button', { name: 'Googleでログイン' }).click();
  await expect(page.getByRole('main').getByRole('alert')).toHaveText(
    '問題が発生しました。もう一度お試しください。',
  );
  await expect(page.getByText('Invalid time value', { exact: true })).not.toBeVisible();

  await page.unroute('**/api/v1/channels');
  await page.route('**/api/v1/channels', (route) => route.fulfill({ json: { data: [] } }));
  await page.getByRole('button', { name: '再試行', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'おかえりなさい' })).toBeVisible();
});
