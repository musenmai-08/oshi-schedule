import { describe, expect, it } from 'vitest';
import {
  dashboardConnectionNotice,
  parseSetupRecovery,
  settingsConnectionView,
  type GoogleConnectionState,
} from './google-connection';

const ready = (overrides: Partial<GoogleConnectionState & { status: 'ready' }> = {}) =>
  ({
    status: 'ready',
    me: {
      id: 'user',
      email: 'hidden@example.com',
      onboardingCompleted: true,
      reauthRequired: false,
      calendarStatus: 'ACTIVE',
    },
    ...overrides,
  }) as GoogleConnectionState;

describe('Google connection UI state', () => {
  it('accepts only fixed callback states and never reflects an arbitrary query value', () => {
    expect(parseSetupRecovery('failed')).toBe('failed');
    expect(parseSetupRecovery('reauth')).toBe('reauth');
    const injected = '<img src=x onerror=alert(1)>';
    expect(parseSetupRecovery(injected)).toBeNull();
    expect(
      JSON.stringify(dashboardConnectionNotice(ready(), parseSetupRecovery(injected), 'en')),
    ).not.toContain(injected);
  });

  it('shows fixed recovery actions for setup failure and re-consent', () => {
    expect(dashboardConnectionNotice(ready(), 'failed', 'en')).toMatchObject({
      severity: 'error',
      action: 'reconnect',
    });
    expect(dashboardConnectionNotice(ready(), 'reauth', 'ja')).toMatchObject({
      severity: 'warning',
      action: 'reconnect',
      title: 'Googleの再認証が必要です',
    });
  });

  it('distinguishes loading, API failure, reauthentication and incomplete onboarding', () => {
    expect(dashboardConnectionNotice({ status: 'loading' }, null, 'en')?.action).toBeNull();
    expect(
      dashboardConnectionNotice({ status: 'error', error: 'signInRequired' }, null, 'ja'),
    ).toMatchObject({
      action: 'retry',
      title: 'Google連携を確認できませんでした',
      message: '続けるには、もう一度ログインしてください。',
    });
    expect(
      dashboardConnectionNotice(
        ready({
          me: {
            id: 'user',
            email: 'hidden@example.com',
            onboardingCompleted: true,
            reauthRequired: true,
            channelReregistrationRequired: false,
            calendarStatus: 'ACTIVE',
          },
        }),
        null,
        'en',
      )?.action,
    ).toBe('reconnect');
    expect(
      dashboardConnectionNotice(
        ready({
          me: {
            id: 'user',
            email: 'hidden@example.com',
            onboardingCompleted: false,
            reauthRequired: false,
            channelReregistrationRequired: false,
            calendarStatus: 'NOT_CONNECTED',
          },
        }),
        null,
        'en',
      )?.title,
    ).toContain('incomplete');
    expect(dashboardConnectionNotice(ready(), null, 'en')).toBeNull();
  });

  it('does not report Settings as connected before data loads or after an API failure', () => {
    expect(settingsConnectionView({ status: 'loading' }, 'ja').chipLabel).toBe('確認中');
    expect(
      settingsConnectionView({ status: 'error', error: 'connectionCheckFailed' }, 'en').chipLabel,
    ).toBe('Unavailable');
    expect(settingsConnectionView(ready(), 'en').chipLabel).toBe('Connected');
    expect(settingsConnectionView(ready(), 'ja').chipLabel).toBe('連携済み');
  });
});
