import { isSameOriginMutation, noStoreHeaders } from './server-auth-request';

const allowedMethods: [RegExp, string[]][] = [
  [/^me$/, ['GET']],
  [/^channels$/, ['GET', 'POST']],
  [/^channels\/resolve$/, ['POST']],
  [/^channels\/[a-zA-Z0-9_-]+$/, ['PATCH', 'DELETE']],
  [/^channels\/[a-zA-Z0-9_-]+\/sync$/, ['POST']],
  [/^sync-runs\/[a-zA-Z0-9_-]+$/, ['GET']],
  [/^account$/, ['DELETE']],
];

export async function proxyAuthenticatedApi(
  request: Request,
  parts: string[],
  deps: {
    origin: string;
    apiUrl: string;
    getToken: () => Promise<string | null>;
    fetch: typeof fetch;
  },
) {
  const respond = (status: number) => new Response(null, { status, headers: noStoreHeaders });
  const path = parts.join('/');
  if (
    parts.some((part) => !/^[a-zA-Z0-9_-]+$/.test(part)) ||
    !allowedMethods.some(
      ([pattern, methods]) => pattern.test(path) && methods.includes(request.method),
    )
  )
    return respond(404);
  if (
    request.method !== 'GET' &&
    (!isSameOriginMutation(request, deps.origin) ||
      request.headers.get('content-type')?.split(';')[0] !== 'application/json')
  )
    return respond(403);
  try {
    const token = await deps.getToken();
    if (!token) return respond(401);
    const body = request.method === 'GET' ? undefined : await request.text();
    if (body && new TextEncoder().encode(body).length > 16384) return respond(413);
    const response = await deps.fetch(`${deps.apiUrl.replace(/\/$/, '')}/api/v1/${path}`, {
      method: request.method,
      headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
      ...(body === undefined ? {} : { body }),
      cache: 'no-store',
      redirect: 'error',
    });
    return new Response([204, 205, 304].includes(response.status) ? null : response.body, {
      status: response.status,
      headers: { ...noStoreHeaders, 'Content-Type': 'application/json' },
    });
  } catch {
    return respond(502);
  }
}
