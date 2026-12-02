import type {
  ApiFailure,
  ApiSuccess,
  ChannelRegistrationResult,
  ChannelSummary,
  MeView,
  SyncRunAccepted,
  SyncRunView,
  SubscriptionView,
} from '@oshi-schedule/shared';
import { publicEnv } from './env';

export class ApiClientError extends Error {
  constructor(
    readonly code: string | null,
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

export class ApiNetworkError extends Error {
  constructor(cause: unknown) {
    super('API request could not reach the server', { cause });
  }
}

async function sessionToken() {
  if (publicEnv.demoMode) return 'demo-token';
  const { createSupabaseBrowserClient } = await import('./supabase/client');
  const { data } = await createSupabaseBrowserClient().auth.getSession();
  return data.session?.access_token ?? null;
}
export async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = await sessionToken();
  const response = await fetch(`${publicEnv.apiUrl}${path}`, {
    ...init,
    headers: {
      'content-type': 'application/json',
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      ...init.headers,
    },
  }).catch((cause: unknown) => {
    throw new ApiNetworkError(cause);
  });
  if (!response.ok) {
    const body = (await response.json().catch(() => null)) as ApiFailure | null;
    const code = body?.error?.code;
    const message = body?.error?.message;
    throw new ApiClientError(
      typeof code === 'string' ? code : null,
      typeof message === 'string' ? message : `HTTP ${response.status}`,
      response.status,
    );
  }
  if (response.status === 204) return undefined as T;
  return ((await response.json()) as ApiSuccess<T>).data;
}
export async function pollSyncRun(
  id: string,
  {
    intervalMs = 3_000,
    maxAttempts = 40,
    wait = (milliseconds: number) => new Promise((resolve) => setTimeout(resolve, milliseconds)),
    read = () => apiClient.syncRun(id),
    onUpdate,
  }: {
    intervalMs?: number;
    maxAttempts?: number;
    wait?: (milliseconds: number) => Promise<unknown>;
    read?: () => Promise<SyncRunView>;
    onUpdate?: (run: SyncRunView) => void;
  } = {},
) {
  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    const run = await read();
    onUpdate?.(run);
    if (run.status !== 'QUEUED' && run.status !== 'RUNNING') return run;
    if (attempt + 1 < maxAttempts) await wait(intervalMs);
  }
  return null;
}
export const apiClient = {
  me: () => api<MeView>('/api/v1/me'),
  channels: () => api<SubscriptionView[]>('/api/v1/channels'),
  resolve: (handle: string) =>
    api<ChannelSummary>('/api/v1/channels/resolve', {
      method: 'POST',
      body: JSON.stringify({ handle }),
    }),
  register: (youtubeChannelId: string) =>
    api<ChannelRegistrationResult>('/api/v1/channels', {
      method: 'POST',
      body: JSON.stringify({ youtubeChannelId }),
    }),
  status: (id: string, status: 'ACTIVE' | 'PAUSED') =>
    api(`/api/v1/channels/${id}`, { method: 'PATCH', body: JSON.stringify({ status }) }),
  remove: (id: string) => api<void>(`/api/v1/channels/${id}`, { method: 'DELETE' }),
  sync: (id: string) => api<SyncRunAccepted>(`/api/v1/channels/${id}/sync`, { method: 'POST' }),
  syncRun: (id: string) => api<SyncRunView>(`/api/v1/sync-runs/${id}`),
  deleteAccount: () =>
    api<void>('/api/v1/account', {
      method: 'DELETE',
      body: JSON.stringify({ confirmation: 'DELETE' }),
    }),
};
