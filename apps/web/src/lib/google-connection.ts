import type { MeView } from '@oshi-schedule/shared';
import type { Locale } from './locale';
import { messages, type ErrorMessageKey } from './messages';

export type SetupRecovery = 'failed' | 'reauth' | null;
export type GoogleConnectionState =
  | { status: 'loading' }
  | { status: 'ready'; me: MeView }
  | { status: 'error'; error: ErrorMessageKey };

export interface ConnectionNotice {
  severity: 'info' | 'warning' | 'error';
  title: string;
  message: string;
  action: 'reconnect' | 'retry' | null;
}

export function parseSetupRecovery(value: string | string[] | undefined): SetupRecovery {
  return value === 'failed' || value === 'reauth' ? value : null;
}

export function dashboardConnectionNotice(
  state: GoogleConnectionState,
  setup: SetupRecovery,
  locale: Locale,
): ConnectionNotice | null {
  const { connection: copy, errors } = messages[locale];
  if (setup === 'failed')
    return {
      severity: 'error',
      title: errors.setupFailedTitle,
      message: errors.setupFailedMessage,
      action: 'reconnect',
    };
  if (setup === 'reauth')
    return {
      severity: 'warning',
      title: copy.reauthTitle,
      message: copy.reauthMessage,
      action: 'reconnect',
    };
  if (state.status === 'loading')
    return {
      severity: 'info',
      title: copy.checkingTitle,
      message: copy.checkingMessage,
      action: null,
    };
  if (state.status === 'error')
    return {
      severity: 'error',
      title: errors.connectionCheckTitle,
      message: errors[state.error],
      action: 'retry',
    };
  if (state.me.reauthRequired)
    return {
      severity: 'warning',
      title: copy.reconnectTitle,
      message: copy.reconnectMessage,
      action: 'reconnect',
    };
  if (!state.me.onboardingCompleted || state.me.calendarStatus !== 'ACTIVE')
    return {
      severity: 'warning',
      title: copy.incompleteTitle,
      message: copy.incompleteMessage,
      action: 'reconnect',
    };
  return null;
}

export function settingsConnectionView(state: GoogleConnectionState, locale: Locale) {
  const copy = messages[locale].connection;
  const notice = dashboardConnectionNotice(state, null, locale);
  if (state.status === 'loading')
    return {
      chipLabel: copy.checking,
      chipColor: 'default' as const,
      calendarLabel: copy.checkingCalendar,
      notice,
    };
  if (state.status === 'error')
    return {
      chipLabel: copy.unavailable,
      chipColor: 'error' as const,
      calendarLabel: messages[locale].errors.calendarUnverified,
      notice,
    };
  if (state.me.reauthRequired)
    return {
      chipLabel: copy.reconnectRequired,
      chipColor: 'warning' as const,
      calendarLabel: state.me.calendarStatus === 'ACTIVE' ? copy.connectionFound : copy.notSetUp,
      notice,
    };
  if (!state.me.onboardingCompleted || state.me.calendarStatus !== 'ACTIVE')
    return {
      chipLabel: copy.incomplete,
      chipColor: 'warning' as const,
      calendarLabel: copy.notSetUp,
      notice,
    };
  return {
    chipLabel: copy.connected,
    chipColor: 'success' as const,
    calendarLabel: copy.calendarActive,
    notice,
  };
}
