import { afterEach, describe, expect, it, vi } from 'vitest';
import type { SyncRunView } from '@oshi-schedule/shared';
import { ApiNetworkError, apiClient, pollSyncRun } from './api';
import { errorMessageKey } from './error-messages';

vi.mock('./env', () => ({
  publicEnv: { demoMode: true, apiUrl: 'https://api.test.invalid' },
}));
afterEach(() => vi.unstubAllGlobals());

describe('API failures', () => {
  it('preserves the API code for classification without using the response message as UI copy', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        Response.json(
          { error: { code: 'CHANNEL_NOT_FOUND', message: 'provider details' } },
          { status: 404 },
        ),
      ),
    );
    const error: unknown = await apiClient.resolve('@missing').catch((error: unknown) => error);
    expect(error).toMatchObject({ status: 404, code: 'CHANNEL_NOT_FOUND' });
    expect(errorMessageKey(error)).toBe('channelNotFound');
  });

  it('uses an HTTP status when the gateway returns a non-JSON error', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('<html>Gateway</html>', { status: 401 })),
    );
    const error: unknown = await apiClient.me().catch((error: unknown) => error);
    expect(error).toMatchObject({ status: 401, code: null });
    expect(errorMessageKey(error)).toBe('signInRequired');
  });

  it('distinguishes a failed network connection from a returned HTTP error', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
    const error: unknown = await apiClient.me().catch((error: unknown) => error);
    expect(error).toBeInstanceOf(ApiNetworkError);
    expect(errorMessageKey(error)).toBe('network');
  });
});

const run = (status: SyncRunView['status']): SyncRunView => ({
  id: 'cm0wz73bk0000qzrmn831i7rn',
  subscriptionId: 'cm0wz73bk0000qzrmn831i7ro',
  trigger: 'MANUAL',
  status,
  queuedAt: '2026-08-12T00:00:00.000Z',
  startedAt: status === 'QUEUED' ? null : '2026-08-12T00:00:01.000Z',
  finishedAt: status === 'SUCCESS' ? '2026-08-12T00:00:02.000Z' : null,
  error: null,
  result: {
    youtubeFetch: status === 'SUCCESS' ? 'SUCCESS' : 'NOT_STARTED',
    databaseUpdate: status === 'SUCCESS' ? 'SUCCESS' : 'NOT_STARTED',
    calendarSync: status === 'SUCCESS' ? 'SUCCESS' : 'NOT_STARTED',
    snapshotVersion: status === 'SUCCESS' ? 1 : null,
  },
});

describe('pollSyncRun', () => {
  it('reports queued and running states before terminating on success', async () => {
    const states = [run('QUEUED'), run('RUNNING'), run('SUCCESS')];
    const read = vi.fn(async () => states.shift()!);
    const wait = vi.fn(async () => undefined);
    const updates: string[] = [];
    expect(
      await pollSyncRun('cm0wz73bk0000qzrmn831i7rn', {
        read,
        wait,
        onUpdate: ({ status }) => updates.push(status),
      }),
    ).toMatchObject({ status: 'SUCCESS' });
    expect(updates).toEqual(['QUEUED', 'RUNNING', 'SUCCESS']);
    expect(wait).toHaveBeenCalledTimes(2);
  });

  it('terminates after the configured attempt limit instead of polling forever', async () => {
    const read = vi.fn(async () => run('RUNNING'));
    expect(
      await pollSyncRun('cm0wz73bk0000qzrmn831i7rn', {
        read,
        wait: async () => undefined,
        maxAttempts: 3,
      }),
    ).toBeNull();
    expect(read).toHaveBeenCalledTimes(3);
  });

  it.each(['FAILED', 'DEFERRED'] as const)(
    'stops immediately on %s so the UI can offer retry',
    async (status) => {
      const read = vi.fn(async () => run(status));
      expect(
        await pollSyncRun('cm0wz73bk0000qzrmn831i7rn', {
          read,
          wait: async () => undefined,
        }),
      ).toMatchObject({ status });
      expect(read).toHaveBeenCalledOnce();
    },
  );
});
