import { describe, expect, it } from 'vitest';
import {
  createChunks,
  createServerClient,
  stringFromBase64URL,
  stringToBase64URL,
} from '@supabase/ssr';
import { legacyCookieNames, safeCookieWrites, SESSION_COOKIE } from './session-cookies';

const session = {
  access_token: 'access',
  refresh_token: 'refresh',
  provider_token: 'google-access',
  provider_refresh_token: 'x'.repeat(6000),
  user: { id: 'user' },
};
const encode = (value: unknown) => 'base64-' + stringToBase64URL(JSON.stringify(value));
const options = { maxAge: 34560000 };

describe('server session cookies', () => {
  it('handles the actual SDK OAuth code exchange without persisting provider credentials', async () => {
    const jar = new Map<string, string>();
    const getAll = () => [...jar].map(([name, value]) => ({ name, value }));
    const client = () =>
      createServerClient('https://project.supabase.co', 'dummy-test-key', {
        cookieOptions: { name: SESSION_COOKIE, httpOnly: true, secure: true },
        cookies: {
          getAll,
          setAll: (writes) => {
            for (const { name, value, options } of safeCookieWrites(getAll(), writes, true)) {
              if (options.maxAge === 0) jar.delete(name);
              else jar.set(name, value);
            }
          },
        },
        global: {
          fetch: async () =>
            Response.json({
              ...session,
              token_type: 'bearer',
              expires_in: 3600,
              expires_at: Math.floor(Date.now() / 1000) + 3600,
            }),
        },
      });
    const started = await client().auth.signInWithOAuth({
      provider: 'google',
      options: { skipBrowserRedirect: true },
    });
    expect(started.error).toBeNull();
    expect(jar.has(`${SESSION_COOKIE}-code-verifier`)).toBe(true);
    const exchanged = await client().auth.exchangeCodeForSession('code');
    expect(exchanged.error).toBeNull();
    expect(exchanged.data.session?.provider_refresh_token).toBe(session.provider_refresh_token);
    const stored = JSON.parse(stringFromBase64URL((jar.get(SESSION_COOKIE) ?? '').slice(7)));
    expect(stored).not.toHaveProperty('provider_token');
    expect(stored).not.toHaveProperty('provider_refresh_token');
    expect(stored.refresh_token).toBe('refresh');
    expect(jar.has(`${SESSION_COOKIE}-code-verifier`)).toBe(false);
  });
  it('strips provider tokens before committing a chunked OAuth session and expires obsolete chunks', () => {
    const original = createChunks(SESSION_COOKIE, encode(session));
    const writes = safeCookieWrites(
      original,
      original.map((chunk) => ({ ...chunk, options })),
      true,
    );
    const stored = writes.filter((item) => item.value);
    expect(stored).toHaveLength(1);
    expect(stored[0]?.options).toMatchObject({
      httpOnly: true,
      secure: true,
      sameSite: 'lax',
      maxAge: 2592000,
    });
    expect(JSON.parse(stringFromBase64URL(stored[0]?.value.slice(7) ?? ''))).toEqual({
      access_token: 'access',
      refresh_token: 'refresh',
      user: { id: 'user' },
    });
    expect(writes.filter((item) => !item.value)).toHaveLength(original.length);
  });
  it('preserves deletion and PKCE verifier writes', () => {
    const result = safeCookieWrites(
      [{ name: SESSION_COOKIE, value: encode(session) }],
      [
        { name: SESSION_COOKIE, value: '', options: { maxAge: 0 } },
        { name: `${SESSION_COOKIE}-code-verifier`, value: 'verifier', options },
      ],
      false,
    );
    expect(result.find((item) => item.name === SESSION_COOKIE)?.options.maxAge).toBe(0);
    expect(result.find((item) => item.name.endsWith('verifier'))?.options).toMatchObject({
      httpOnly: true,
      secure: false,
    });
  });
  it('expires only old auth cookies from the configured Supabase project', () => {
    expect(
      legacyCookieNames(
        [
          { name: 'sb-project-auth-token.0', value: 'old' },
          { name: 'sb-other-auth-token', value: 'other' },
          { name: SESSION_COOKIE, value: 'new' },
        ],
        'https://project.supabase.co',
      ),
    ).toEqual(['sb-project-auth-token.0']);
  });
  it('never writes malformed session content', () => {
    expect(
      safeCookieWrites([], [{ name: SESSION_COOKIE, value: 'malformed', options }], true),
    ).toEqual([
      expect.objectContaining({
        name: SESSION_COOKIE,
        value: '',
        options: expect.objectContaining({ maxAge: 0 }),
      }),
    ]);
  });
});
