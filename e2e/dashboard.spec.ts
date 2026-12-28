import { expect, test, type Page } from '@playwright/test';
import { LOCALE_COOKIE } from '../apps/web/src/lib/locale';

test.beforeEach(async ({ context, baseURL }) => {
  if (!baseURL) throw new Error('A base URL is required for E2E tests');
  await context.addCookies([{ name: LOCALE_COOKIE, value: 'en', url: baseURL }]);
});

async function login(page: Page) {
  await page.goto('/');
  await page.getByRole('button', { name: 'Sign in with Google' }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.getByText('Add your first channel')).toBeVisible();
}

test('チャンネルの登録から同期・停止・削除まで操作できる', async ({ page, request }) => {
  const apiPort = Number(process.env.E2E_API_PORT ?? 4310);
  const health = await request.get(`http://127.0.0.1:${apiPort}/health`);
  expect(health.ok()).toBe(true);
  expect(await health.json()).toMatchObject({
    data: { status: 'ok', service: 'oshi-schedule-api' },
  });
  await login(page);
  await expect(page.getByRole('heading', { name: 'Welcome back' })).toBeVisible();
  await page.getByRole('button', { name: 'Add Channel' }).first().click();
  await page.getByLabel('YouTube @handle').fill('@playwright');
  await page.getByRole('button', { name: 'Find Channel' }).click();
  await expect(page.getByText('@playwright', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Add This Channel' }).click();
  await expect(
    page.getByText('Initial sync to Google Calendar completed successfully.'),
  ).toBeVisible();
  await expect(page.getByText('playwright チャンネル')).toBeVisible();
  await page.getByLabel('Pause playwright チャンネル').click();
  await expect(page.getByText('Paused', { exact: true })).toBeVisible();
  await page.getByLabel('Resume playwright チャンネル').click();
  await page.getByLabel('Sync playwright チャンネル again').click();
  await expect(page.getByText('Successfully synced to Google Calendar.')).toBeVisible();
  await page.getByLabel('Remove playwright チャンネル').click();
  const removal = page.getByRole('dialog', { name: 'Remove Channel' });
  await removal.getByRole('button', { name: 'Cancel' }).click();
  await expect(removal).not.toBeVisible();
  await page.getByLabel('Remove playwright チャンネル').click();
  await removal.getByRole('button', { name: 'Remove', exact: true }).click();
  await expect(page.getByText('Add your first channel')).toBeVisible();
});

test('チャンネル追加エラーをモーダル内で表示し再試行と閉じる操作で解除する', async ({ page }) => {
  await login(page);
  await page.getByRole('button', { name: 'Add Channel' }).first().click();
  const dialog = page.getByRole('dialog', { name: 'Add Channel' });

  await page.getByLabel('YouTube @handle').fill('@missing');
  await page.route('**/api/v1/channels/resolve', async (route) => {
    await route.fulfill({
      status: 404,
      contentType: 'application/json',
      body: JSON.stringify({
        error: { code: 'CHANNEL_NOT_FOUND', message: '内部メッセージ' },
        requestId: 'e2e-request',
      }),
    });
  });
  await dialog.getByRole('button', { name: 'Find Channel' }).click();
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('alert')).toHaveText(/No matching YouTube channel was found/);
  await expect(dialog).not.toContainText('内部メッセージ');

  await page.unroute('**/api/v1/channels/resolve');
  await page.getByLabel('YouTube @handle').fill('@retryable');
  await dialog.getByRole('button', { name: 'Find Channel' }).click();
  await expect(dialog.getByRole('alert')).not.toBeVisible();
  await expect(dialog.getByText('@retryable', { exact: true })).toBeVisible();

  await page.route('**/api/v1/channels', async (route) => {
    if (route.request().method() !== 'POST') return route.continue();
    await route.fulfill({
      status: 409,
      contentType: 'application/json',
      body: JSON.stringify({
        error: { code: 'DUPLICATE_CHANNEL', message: '内部メッセージ' },
        requestId: 'e2e-request',
      }),
    });
  });
  await dialog.getByRole('button', { name: 'Add This Channel' }).click();
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('alert')).toHaveText('This channel is already registered.');

  await dialog.getByRole('button', { name: 'Cancel' }).click();
  await page.getByRole('button', { name: 'Add Channel' }).first().click();
  await expect(page.getByRole('dialog').getByRole('alert')).not.toBeVisible();
  await page.getByLabel('YouTube @handle').fill('invalid');
  await page.getByRole('dialog').getByRole('button', { name: 'Find Channel' }).click();
  await expect(page.getByRole('dialog').getByRole('alert')).toContainText(
    '3–30 character handle beginning with @',
  );
});

test('チャンネル登録上限をモーダル内で表示する', async ({ page }) => {
  await login(page);
  await page.getByRole('button', { name: 'Add Channel' }).first().click();
  const dialog = page.getByRole('dialog');
  await page.getByLabel('YouTube @handle').fill('@limitcase');
  await dialog.getByRole('button', { name: 'Find Channel' }).click();
  await expect(dialog.getByText('@limitcase', { exact: true })).toBeVisible();
  await page.route('**/api/v1/channels', async (route) => {
    if (route.request().method() !== 'POST') return route.continue();
    await route.fulfill({
      status: 422,
      contentType: 'application/json',
      body: JSON.stringify({
        error: { code: 'CHANNEL_LIMIT_REACHED', message: '内部メッセージ' },
        requestId: 'e2e-request',
      }),
    });
  });
  await dialog.getByRole('button', { name: 'Add This Channel' }).click();
  await expect(dialog.getByRole('alert')).toHaveText('You can register up to 3 channels.');
});

test('認証済みルート遷移とログアウト後のルート保護', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: /Never miss your/ })).toBeVisible();
  await page.getByRole('button', { name: 'Sign in with Google' }).click();
  await expect(page).toHaveURL(/\/dashboard$/);

  await page.goto('/');
  await expect(page).toHaveURL(/\/dashboard$/);
  const logout = page.getByRole('button', { name: 'Sign Out' });
  await logout.click();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole('button', { name: 'Sign in with Google' })).toBeVisible();

  await page.goBack();
  await expect(page).toHaveURL(/\/$/);
  await expect(page.getByRole('heading', { name: 'Welcome back' })).not.toBeVisible();
  await page.goto('/dashboard');
  await expect(page).toHaveURL(/\/$/);
});

test('未認証で両言語の法的文書と審査関連リンクを表示できる', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('link', { name: 'Terms of Service' }).click();
  await expect(page).toHaveURL(/\/terms$/);
  const article = page.getByRole('article');
  await expect(page.getByRole('heading', { level: 1, name: 'Terms of Service' })).toBeVisible();
  await expect(article).toHaveAttribute('lang', 'en');
  await expect(article.getByText(/bound by the YouTube Terms of Service/)).toBeVisible();
  await expect(article.getByRole('link', { name: 'YouTube Terms of Service' })).toHaveAttribute(
    'href',
    'https://www.youtube.com/t/terms',
  );
  await page.getByRole('button', { name: '日本語', exact: true }).click();
  await expect(page).toHaveURL(/\/terms$/);
  await expect(article).toHaveAttribute('lang', 'ja');
  await expect(article.getByText(/13歳以上の方を対象/)).toBeVisible();
  await expect(article.getByRole('link', { name: 'YouTube利用規約' })).toHaveAttribute(
    'href',
    'https://www.youtube.com/t/terms',
  );
  await page.getByRole('link', { name: 'ログイン画面に戻る' }).click();

  await page.getByRole('link', { name: 'プライバシーポリシー' }).click();
  await expect(page).toHaveURL(/\/privacy$/);
  await expect(page.getByRole('heading', { level: 1, name: 'プライバシーポリシー' })).toBeVisible();
  await expect(article).toHaveAttribute('lang', 'ja');
  await expect(article.getByText(/再取得できず22日を超えた/)).toBeVisible();
  await expect(article.getByRole('link', { name: 'Googleプライバシーポリシー' })).toHaveAttribute(
    'href',
    'https://www.google.com/policies/privacy',
  );
  await expect(
    article.getByRole('link', { name: 'Googleアカウントのサードパーティとの接続' }),
  ).toHaveAttribute('href', 'https://myaccount.google.com/connections?filters=3,4&hl=en');

  await page.getByRole('button', { name: 'English', exact: true }).click();
  await expect(page).toHaveURL(/\/privacy$/);
  await expect(article).toHaveAttribute('lang', 'en');
  await expect(article.getByText(/more than 22 days old/)).toBeVisible();
  await expect(article.getByRole('link', { name: 'Google Privacy Policy' })).toHaveAttribute(
    'href',
    'https://www.google.com/policies/privacy',
  );
  await expect(
    article.getByRole('link', { name: 'Google API Services User Data Policy' }),
  ).toHaveAttribute('href', 'https://developers.google.com/terms/api-services-user-data-policy');
  await expect(
    article.getByRole('link', { name: 'Third-party connections in your Google Account' }),
  ).toHaveAttribute('href', 'https://myaccount.google.com/connections?filters=3,4&hl=en');
  await page.reload();
  await expect(article).toHaveAttribute('lang', 'en');
  await expect(page.getByRole('link', { name: 'Back to Sign In' })).toBeVisible();
});

test('Settingsから認証状態を維持してダッシュボードへ戻れる', async ({ page }) => {
  await login(page);
  await page.goto('/settings');
  await expect(page.getByRole('heading', { name: 'Account Settings' })).toBeVisible();
  await page.getByRole('link', { name: 'Back to Dashboard' }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
  await expect(page.getByRole('heading', { name: 'Welcome back' })).toBeVisible();
});

test('callbackの固定エラーだけを表示してqueryをURLから除去する', async ({ page }) => {
  await login(page);

  await page.goto('/dashboard?setup=failed');
  await expect(
    page.getByRole('alert').filter({ hasText: 'Google Calendar setup failed' }),
  ).toBeVisible();
  await expect(page.getByRole('button', { name: 'Reconnect Google' })).toBeVisible();
  await expect(page).toHaveURL(/\/dashboard$/);

  await page.goto('/dashboard?setup=reauth');
  await expect(
    page.getByRole('alert').filter({ hasText: 'Google authorization is required again' }),
  ).toBeVisible();
  await expect(page).toHaveURL(/\/dashboard$/);

  await page.goto('/dashboard?setup=%3Cimg%20src%3Dx%20onerror%3Dalert(1)%3E');
  await expect(page.getByText('<img src=x onerror=alert(1)>')).not.toBeVisible();
  await expect(page).toHaveURL(/\/dashboard$/);
});

test('APIの再認証状態をダッシュボードに表示する', async ({ page }) => {
  await page.route('**/api/v1/me', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        data: {
          id: 'anonymous-e2e-user',
          email: 'masked@example.com',
          onboardingCompleted: true,
          reauthRequired: true,
          calendarStatus: 'ACTIVE',
        },
        requestId: 'e2e-request',
      }),
    });
  });
  await login(page);
  await expect(
    page.getByRole('alert').filter({ hasText: 'Google reconnection required' }),
  ).toBeVisible();
  await expect(page.getByRole('button', { name: 'Reconnect Google' })).toBeVisible();
});

test('Settingsの読み込み中・失敗・正常な接続状態を区別する', async ({ page }) => {
  let releaseResponse: (() => void) | undefined;
  const responseGate = new Promise<void>((resolve) => {
    releaseResponse = resolve;
  });
  await page.route('**/api/v1/me', async (route) => {
    await responseGate;
    await route.fulfill({ status: 503, contentType: 'application/json', body: '{}' });
  });
  await page.goto('/');
  await page.getByRole('button', { name: 'Sign in with Google' }).click();
  await page.goto('/settings');
  await expect(page.getByText('Checking', { exact: true })).toBeVisible();
  await expect(page.getByText('Connected', { exact: true })).not.toBeVisible();
  releaseResponse?.();
  await expect(page.getByText('Unavailable', { exact: true })).toBeVisible();
  await expect(page.getByRole('alert').filter({ hasText: 'Check your connection' })).toBeVisible();

  await page.unroute('**/api/v1/me');
  await page.reload();
  await expect(page.getByText('Connected', { exact: true })).toBeVisible();
  await expect(page.getByText('Oshi Schedule (active)')).toBeVisible();
});
