import { describe, expect, it } from 'vitest';
import { ApiClientError } from './api';
import { apiCodeErrorKey, errorMessageKey } from './error-messages';
import { messages } from './messages';

describe('error messages', () => {
  it.each([
    ['NOT_INVITED', 'notInvited'],
    ['SYNC_COOLDOWN', 'syncCooldown'],
    ['GOOGLE_RECONSENT_REQUIRED', 'googleReauth'],
    ['CALENDAR_CLEANUP_PENDING', 'calendarCleanupPending'],
    ['ACCOUNT_DELETION_IN_PROGRESS', 'accountDeletionPending'],
  ] as const)('maps %s to a bilingual message', (code, key) => {
    const resolvedKey = errorMessageKey(new ApiClientError(code, 'raw error', 409));
    expect(resolvedKey).toBe(key);
    expect(messages.en.errors[resolvedKey]).not.toBe(messages.ja.errors[resolvedKey]);
  });

  it('uses channel-specific validation only when resolving a handle', () => {
    const error = new ApiClientError('VALIDATION_ERROR', 'Zod output', 400);
    expect(errorMessageKey(error, 'findChannelFailed', 'invalidHandle')).toBe('invalidHandle');
    expect(errorMessageKey(error, 'deleteAccountFailed')).toBe('validation');
  });

  it.each(['NEW_CODE', 'constructor', '__proto__'])('falls back safely for %s', (code) => {
    expect(errorMessageKey(new ApiClientError(code, 'raw error', 500))).toBe('unexpected');
    expect(apiCodeErrorKey(code, 'syncFailed')).toBe('syncFailed');
  });
});
