import { resolveWebOrigin } from './server-web-origin';

export const noStoreHeaders = {
  'Cache-Control': 'private, no-store, max-age=0',
  Pragma: 'no-cache',
};

export function isSameOriginMutation(request: Request, origin = resolveWebOrigin()) {
  return (
    request.headers.get('origin') === origin &&
    request.headers.get('sec-fetch-site') !== 'cross-site'
  );
}
