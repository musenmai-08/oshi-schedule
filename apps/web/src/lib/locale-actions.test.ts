import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { setLocale } from './locale-actions';
import { LOCALE_COOKIE } from './locale';

const { set } = vi.hoisted(() => ({ set: vi.fn() }));
vi.mock('next/headers', () => ({ cookies: async () => ({ set }) }));

describe('setLocale', () => {
  beforeEach(() => set.mockClear());
  afterEach(() => vi.unstubAllEnvs());

  it.each(['ja', 'en'])('persists %s in a site-wide cookie for one year', async (locale) => {
    vi.stubEnv('NODE_ENV', 'production');
    const form = new FormData();
    form.set('locale', locale);
    await setLocale(form);
    expect(set).toHaveBeenCalledExactlyOnceWith(LOCALE_COOKIE, locale, {
      path: '/',
      maxAge: 31_536_000,
      httpOnly: true,
      sameSite: 'lax',
      secure: true,
    });
  });

  it('leaves the current preference intact for missing or unsupported values', async () => {
    const form = new FormData();
    await setLocale(form);
    form.set('locale', 'fr');
    await setLocale(form);
    expect(set).not.toHaveBeenCalled();
  });
});
