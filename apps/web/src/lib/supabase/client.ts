'use client';
import { createBrowserClient } from '@supabase/ssr';
import { requireSupabasePublicEnv } from '../env';
import { authCookieOptions } from './cookie-options';

export const createSupabaseBrowserClient = () => {
  const env = requireSupabasePublicEnv();
  return createBrowserClient(env.supabaseUrl, env.supabasePublishableKey, {
    cookieOptions: authCookieOptions(process.env.NODE_ENV === 'production'),
  });
};
