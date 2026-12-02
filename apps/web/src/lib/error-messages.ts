import { ApiClientError, ApiNetworkError } from './api';
import type { ErrorMessageKey } from './messages';

const apiErrorKeys: Partial<Record<string, ErrorMessageKey>> = {
  UNAUTHORIZED: 'signInRequired',
  NOT_INVITED: 'notInvited',
  ONBOARDING_REQUIRED: 'onboardingRequired',
  VALIDATION_ERROR: 'validation',
  INVALID_JSON: 'validation',
  PAYLOAD_TOO_LARGE: 'payloadTooLarge',
  NOT_FOUND: 'resourceNotFound',
  USER_NOT_FOUND: 'resourceNotFound',
  RATE_LIMITED: 'rateLimited',
  CHANNEL_NOT_FOUND: 'channelNotFound',
  DUPLICATE_CHANNEL: 'duplicateChannel',
  CHANNEL_LIMIT_REACHED: 'channelLimit',
  CHANNEL_NOT_RESOLVED: 'channelNotResolved',
  CHANNEL_RE_REGISTRATION_REQUIRED: 'channelReregister',
  YOUTUBE_QUOTA_DEFERRED: 'youtubeUnavailable',
  YOUTUBE_QUOTA_OR_FORBIDDEN: 'youtubeUnavailable',
  YOUTUBE_API_TIMEOUT: 'youtubeUnavailable',
  YOUTUBE_API_UNAVAILABLE: 'youtubeUnavailable',
  YOUTUBE_API_ERROR: 'youtubeUnavailable',
  YOUTUBE_FETCH_DEFERRED: 'youtubeUnavailable',
  GOOGLE_REAUTH_REQUIRED: 'googleReauth',
  GOOGLE_RECONSENT_REQUIRED: 'googleReauth',
  GOOGLE_TOKEN_TIMEOUT: 'googleUnavailable',
  GOOGLE_TOKEN_ERROR: 'googleUnavailable',
  GOOGLE_CALENDAR_TIMEOUT: 'googleUnavailable',
  GOOGLE_CALENDAR_UNAVAILABLE: 'googleUnavailable',
  GOOGLE_CALENDAR_RATE_LIMIT: 'calendarBusy',
  GOOGLE_CALENDAR_ERROR: 'calendarFailed',
  GOOGLE_CALENDAR_CREATE_FAILED: 'calendarFailed',
  GOOGLE_CALENDAR_CHECK_FAILED: 'calendarFailed',
  GOOGLE_EVENT_CHECK_FAILED: 'calendarFailed',
  GOOGLE_EVENT_UPDATE_FAILED: 'calendarFailed',
  GOOGLE_EVENT_CREATE_FAILED: 'calendarFailed',
  GOOGLE_EVENT_DELETE_FAILED: 'calendarFailed',
  GOOGLE_CALENDAR_DELETE_FAILED: 'calendarDeleteFailed',
  CALENDAR_CLEANUP_PENDING: 'calendarCleanupPending',
  SYNC_COOLDOWN: 'syncCooldown',
  SYNC_ALREADY_RUNNING: 'syncAlreadyRunning',
  SUBSCRIPTION_PAUSED: 'subscriptionPaused',
  SYNC_DISPATCH_FAILED: 'syncStartFailed',
  ACCOUNT_DELETION_IN_PROGRESS: 'accountDeletionPending',
  ACCOUNT_DELETION_LEASE_LOST: 'accountDeletionPending',
  ACCOUNT_DELETED: 'accountDeleted',
  AUTH_DELETE_FAILED: 'deleteAccountFailed',
  AUTH_DELETE_UNAVAILABLE: 'deleteAccountFailed',
  AUTH_DELETE_TIMEOUT: 'deleteAccountFailed',
  GOOGLE_REVOKE_FAILED: 'deleteAccountFailed',
  GOOGLE_REVOKE_TIMEOUT: 'deleteAccountFailed',
};

const httpErrorKeys: Partial<Record<number, ErrorMessageKey>> = {
  401: 'signInRequired',
  403: 'accessDenied',
  404: 'resourceNotFound',
  413: 'payloadTooLarge',
  429: 'rateLimited',
};

export function apiCodeErrorKey(code: string, fallback: ErrorMessageKey): ErrorMessageKey {
  return Object.hasOwn(apiErrorKeys, code) ? (apiErrorKeys[code] ?? fallback) : fallback;
}

export function errorMessageKey(
  error: unknown,
  fallback: ErrorMessageKey = 'unexpected',
  validation: ErrorMessageKey = 'validation',
): ErrorMessageKey {
  if (
    error instanceof ApiNetworkError ||
    (error instanceof Error && error.name === 'AuthRetryableFetchError')
  )
    return 'network';
  if (!(error instanceof ApiClientError)) return fallback;
  if (error.code === null) return httpErrorKeys[error.status] ?? fallback;
  if (error.code === 'VALIDATION_ERROR') return validation;
  return apiCodeErrorKey(error.code, fallback);
}
