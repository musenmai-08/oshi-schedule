import { describe, expect, it, vi } from 'vitest';
import { proxyAuthenticatedApi } from './api-proxy';

const origin = 'https://web.example';
const dependencies = () => ({
  origin,
  apiUrl: 'https://api.example',
  getToken: vi.fn(async () => 'server-token'),
  fetch: vi.fn(async () => Response.json({ data: [] })),
});
const request = (method = 'GET', requestOrigin = origin) =>
  new Request(`${origin}/api/session/channels`, {
    method,
    headers: {
      origin: requestOrigin,
      'content-type': 'application/json',
      authorization: 'Bearer forged',
    },
    ...(method === 'GET' ? {} : { body: '{}' }),
  });

describe('authenticated API proxy', () => {
  it('forwards only the server session token and disables caching', async () => {
    const deps = dependencies();
    const response = await proxyAuthenticatedApi(request('POST'), ['channels'], deps);
    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toContain('no-store');
    expect(deps.fetch).toHaveBeenCalledWith(
      'https://api.example/api/v1/channels',
      expect.objectContaining({
        headers: { authorization: 'Bearer server-token', 'content-type': 'application/json' },
        redirect: 'error',
      }),
    );
  });
  it('rejects foreign origins, unlisted paths and unauthenticated requests', async () => {
    const deps = dependencies();
    expect(
      (await proxyAuthenticatedApi(request('POST', 'https://attacker.example'), ['channels'], deps))
        .status,
    ).toBe(403);
    expect((await proxyAuthenticatedApi(request(), ['..', 'health'], deps)).status).toBe(404);
    expect((await proxyAuthenticatedApi(request('POST'), ['onboarding'], deps)).status).toBe(404);
    expect(
      (await proxyAuthenticatedApi(request(), ['me'], { ...deps, getToken: async () => null }))
        .status,
    ).toBe(401);
    expect(deps.fetch).not.toHaveBeenCalled();
  });
  it('preserves bodyless successful deletes', async () => {
    const response = await proxyAuthenticatedApi(request('DELETE'), ['account'], {
      ...dependencies(),
      fetch: async () => new Response(null, { status: 204 }),
    });
    expect(response.status).toBe(204);
  });
});
