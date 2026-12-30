import { NextResponse } from 'next/server';
import { APP_ROUTES } from './routes';
import { noStoreHeaders } from './server-auth-request';

interface CallbackSession {
  access_token: string;
  provider_refresh_token?: string | null;
}

interface AuthCallbackDependencies {
  webOrigin: string;
  apiUrl: string;
  exchangeCodeForSession: (
    code: string,
  ) => Promise<{ data: { session: CallbackSession | null }; error: unknown }>;
  fetch: typeof globalThis.fetch;
}

export async function handleAuthCallback(request: Request, dependencies: AuthCallbackDependencies) {
  const redirect = (destination: URL) =>
    NextResponse.redirect(destination, { headers: noStoreHeaders });
  const code = new URL(request.url).searchParams.get('code');
  const oauthFailure = new URL(`${APP_ROUTES.root}?error=oauth`, dependencies.webOrigin);
  if (!code) return redirect(oauthFailure);

  const result = await dependencies.exchangeCodeForSession(code).catch(() => null);
  if (!result || result.error || !result.data.session) return redirect(oauthFailure);

  const session = result.data.session;
  const destination = new URL(APP_ROUTES.dashboard, dependencies.webOrigin);
  if (session.provider_refresh_token) {
    const response = await dependencies
      .fetch(`${dependencies.apiUrl}/api/v1/onboarding`, {
        method: 'POST',
        headers: {
          authorization: `Bearer ${session.access_token}`,
          'content-type': 'application/json',
        },
        body: JSON.stringify({
          providerRefreshToken: session.provider_refresh_token,
        }),
      })
      .catch(() => null);
    if (!response?.ok) {
      const body = (await response?.json().catch(() => null)) as
        | {
            error?: { code?: string };
          }
        | null
        | undefined;
      destination.searchParams.set(
        'setup',
        body?.error?.code === 'GOOGLE_RECONSENT_REQUIRED' ||
          body?.error?.code === 'GOOGLE_REAUTH_REQUIRED'
          ? 'reauth'
          : 'failed',
      );
    }
  } else destination.searchParams.set('setup', 'reauth');
  return redirect(destination);
}
