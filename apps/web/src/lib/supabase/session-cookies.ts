import {
  createChunks,
  isChunkLike,
  stringFromBase64URL,
  stringToBase64URL,
  type CookieOptions,
} from '@supabase/ssr';
import { authCookieOptions } from './cookie-options';

// A new key forces a one-time re-login for sessions which previously exposed provider tokens.
export const SESSION_COOKIE = 'oshi-server-auth-v1';
const PREFIX = 'base64-';
type Entry = { name: string; value: string };
type Write = Entry & { options: CookieOptions };

export function legacyCookieNames(cookies: Entry[], supabaseUrl: string) {
  const key = `sb-${new URL(supabaseUrl).hostname.split('.')[0]}-auth-token`;
  return cookies
    .filter(({ name }) =>
      [key, `${key}-code-verifier`, `${key}-user`].some((base) => isChunkLike(name, base)),
    )
    .map(({ name }) => name);
}

// SSR writes can omit unchanged chunks. Reassemble the complete outgoing session first,
// strip provider credentials, then re-chunk and remove any obsolete pieces.
export function safeCookieWrites(current: Entry[], writes: Write[], production: boolean): Write[] {
  const options = authCookieOptions(production);
  const harden = (write: Write): Write => ({
    ...write,
    options: {
      ...write.options,
      ...options,
      maxAge:
        write.options.maxAge === 0 || !write.value
          ? 0
          : Math.min(write.options.maxAge ?? 2592000, 2592000),
    },
  });
  const sessionWrites = writes.filter(({ name }) => isChunkLike(name, SESSION_COOKIE));
  const others = writes.filter(({ name }) => !isChunkLike(name, SESSION_COOKIE)).map(harden);
  if (!sessionWrites.length) return others;
  const merged = new Map(
    current
      .filter(({ name }) => isChunkLike(name, SESSION_COOKIE))
      .map(({ name, value }) => [name, value]),
  );
  const allNames = new Set(merged.keys());
  for (const { name, value } of sessionWrites) {
    allNames.add(name);
    if (value) merged.set(name, value);
    else merged.delete(name);
  }
  let raw = merged.get(SESSION_COOKIE) ?? '';
  if (!raw)
    for (let index = 0; merged.has(`${SESSION_COOKIE}.${index}`); index++)
      raw += merged.get(`${SESSION_COOKIE}.${index}`);
  let chunks: Entry[] = [];
  if (raw) {
    try {
      const session = JSON.parse(
        raw.startsWith(PREFIX) ? stringFromBase64URL(raw.slice(PREFIX.length)) : raw,
      );
      if (
        !session ||
        typeof session !== 'object' ||
        Array.isArray(session) ||
        typeof session.access_token !== 'string' ||
        typeof session.refresh_token !== 'string'
      )
        throw new Error('Invalid session');
      delete session.provider_token;
      delete session.provider_refresh_token;
      chunks = createChunks(SESSION_COOKIE, PREFIX + stringToBase64URL(JSON.stringify(session)));
    } catch {
      // Never write an unparseable session back to the browser.
    }
  }
  const written = new Set(chunks.map(({ name }) => name));
  return [
    ...others,
    ...[...allNames]
      .filter((name) => !written.has(name))
      .map((name) => harden({ name, value: '', options: { maxAge: 0 } })),
    ...chunks.map((chunk) =>
      harden({ ...chunk, options: sessionWrites.find((write) => write.value)?.options ?? {} }),
    ),
  ];
}
