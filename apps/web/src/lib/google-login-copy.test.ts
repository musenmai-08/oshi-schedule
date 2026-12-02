import { describe, expect, it } from 'vitest';
import { messages } from './messages';

describe('Google login permission copy', () => {
  it('explains the narrow Calendar purpose before OAuth starts', () => {
    expect(messages.en.common.calendarPermissionTitle).toContain('Google Calendar');
    expect(messages.en.common.calendarPermissionNotice).toContain('dedicated');
    expect(messages.en.common.calendarPermissionNotice).toContain('create, update, and delete');
    expect(messages.en.common.calendarPermissionNotice).toContain(
      'do not read your existing calendars',
    );
    expect(messages.ja.common.calendarPermissionNotice).toContain('専用の「Oshi Schedule」');
    expect(messages.ja.common.calendarPermissionNotice).toContain('作成・更新・削除');
    expect(messages.ja.common.calendarPermissionNotice).toContain(
      '既存のカレンダーは読み取りません',
    );
  });

  it('uses the localized Google sign-in label', () => {
    expect(messages.en.login.signIn).toBe('Sign in with Google');
    expect(messages.ja.login.signIn).toBe('Googleでログイン');
  });
});
