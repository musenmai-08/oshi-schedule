import { describe, expect, it } from 'vitest';
import { authCookieOptions } from './cookie-options';

describe('Supabase cookie options', () => {
  it('requires HTTPS in production without breaking localhost development', () => {
    expect(authCookieOptions(true)).toEqual({
      secure: true,
      httpOnly: true,
      sameSite: 'lax',
      path: '/',
    });
    expect(authCookieOptions(false)).toEqual({
      secure: false,
      httpOnly: true,
      sameSite: 'lax',
      path: '/',
    });
  });
});
