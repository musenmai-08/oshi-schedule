import { expect, test } from '@playwright/test';

test('言語選択はログイン前後、画面遷移、再読み込みで維持される', async ({ page, context }) => {
  await page.goto('/');
  const html = page.locator('html');
  const japanese = page.getByRole('button', { name: '日本語', exact: true });
  const english = page.getByRole('button', { name: 'English', exact: true });
  const japaneseTagline = page.getByText('YouTubeの配信予定をカレンダーに同期', { exact: true });
  const englishTagline = page.getByText('YouTube streams, synced to your calendar', {
    exact: true,
  });

  await expect(html).toHaveAttribute('lang', 'ja');
  await expect(japanese).toHaveAttribute('aria-pressed', 'true');
  await expect(japaneseTagline).toBeVisible();
  await expect(page.getByRole('button', { name: 'Googleでログイン' })).toBeVisible();
  await expect(page.getByRole('heading', { name: '推しの配信を見逃さない。' })).toBeVisible();

  await english.click();
  await expect(page).toHaveURL(/\/$/);
  await expect(html).toHaveAttribute('lang', 'en');
  await expect(english).toHaveAttribute('aria-pressed', 'true');
  await expect(englishTagline).toBeVisible();
  expect(await context.cookies()).toEqual(
    expect.arrayContaining([
      expect.objectContaining({
        name: 'oshi-locale',
        value: 'en',
        path: '/',
        expires: expect.any(Number),
        httpOnly: true,
        sameSite: 'Lax',
      }),
    ]),
  );

  await page.reload();
  await expect(englishTagline).toBeVisible();
  await page.getByRole('link', { name: 'Terms of Service' }).click();
  await expect(page).toHaveURL(/\/terms$/);
  await expect(html).toHaveAttribute('lang', 'en');
  await expect(page.getByRole('heading', { name: 'Terms of Service', exact: true })).toBeVisible();
  await expect(
    page.getByText('Effective date: August 30, 2026 · Last updated: October 21, 2026'),
  ).toBeVisible();
  await expect(
    page.locator('article[lang="en"]').getByText(/people aged 13 and older/),
  ).toBeVisible();
  await page.getByRole('link', { name: 'Back to Sign In' }).click();
  await expect(englishTagline).toBeVisible();

  await page.getByRole('button', { name: 'Sign in with Google' }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(html).toHaveAttribute('lang', 'en');
  await expect(page.getByRole('heading', { name: 'Welcome back' })).toBeVisible();
  await japanese.click();
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(html).toHaveAttribute('lang', 'ja');
  await expect(page.getByRole('heading', { name: 'おかえりなさい' })).toBeVisible();

  await page.getByRole('link', { name: '設定', exact: true }).click();
  await expect(page).toHaveURL(/\/settings$/);
  await expect(japanese).toHaveAttribute('aria-pressed', 'true');
  await page.reload();
  await expect(html).toHaveAttribute('lang', 'ja');
  await expect(page.getByRole('heading', { name: 'アカウント設定' })).toBeVisible();
  await page.getByRole('button', { name: 'アカウントを削除', exact: true }).click();
  const confirmation = page.getByRole('dialog', { name: '本当に削除しますか？' });
  await expect(confirmation.getByLabel('削除確認')).toBeVisible();
  await expect(confirmation.getByRole('button', { name: '完全に削除する' })).toBeDisabled();
  await confirmation.getByRole('button', { name: 'キャンセル' }).click();
  await page.getByRole('button', { name: 'ログアウト' }).click();
  await expect(page).toHaveURL(/\/$/);
  await expect(japaneseTagline).toBeVisible();
});

test('日本語の空状態と登録ダイアログでYouTubeのデータを原文のまま表示する', async ({ page }) => {
  const channel = {
    youtubeChannelId: 'UC1234567890123456789012',
    handle: '@original',
    title: 'Original チャンネル ✨',
    channelUrl: 'https://www.youtube.com/@original',
    thumbnailUrl: null,
  };
  await page.route('**/api/v1/channels', (route) => route.fulfill({ json: { data: [] } }));
  await page.route('**/api/v1/channels/resolve', (route) =>
    route.fulfill({ json: { data: channel } }),
  );

  await page.goto('/');
  await page.getByRole('button', { name: 'Googleでログイン' }).click();
  await expect(page.getByText('最初のチャンネルを追加しましょう')).toBeVisible();
  await page.getByRole('button', { name: 'チャンネルを追加', exact: true }).first().click();
  const dialog = page.getByRole('dialog', { name: 'チャンネルを追加' });
  await dialog.getByLabel('YouTubeの@ハンドル').fill(channel.handle);
  await dialog.getByRole('button', { name: 'チャンネルを検索' }).click();
  await expect(dialog.getByText(channel.title, { exact: true })).toBeVisible();
  await expect(dialog.getByText(channel.handle, { exact: true })).toBeVisible();
  await expect(dialog.getByRole('link', { name: 'YouTubeで見る' })).toHaveAttribute(
    'href',
    channel.channelUrl,
  );
  await expect(dialog.getByRole('button', { name: 'このチャンネルを追加' })).toBeEnabled();
});
