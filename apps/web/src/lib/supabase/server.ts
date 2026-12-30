import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';
import { requireSupabasePublicEnv } from '../env';
import { authCookieOptions } from './cookie-options';
import { safeCookieWrites, SESSION_COOKIE } from './session-cookies';

export async function createSupabaseServerClient() {
  const store = await cookies();
  const env = requireSupabasePublicEnv();
  return createServerClient(env.supabaseUrl, env.supabasePublishableKey, {
    cookieOptions: {
      ...authCookieOptions(process.env.NODE_ENV === 'production'),
      name: SESSION_COOKIE,
    },
    cookies: {
      getAll: () => store.getAll(),
      setAll: (values) => {
        safeCookieWrites(store.getAll(), values, process.env.NODE_ENV === 'production').forEach(
          ({ name, value, options }) => store.set(name, value, options),
        );
      },
    },
  });
}
