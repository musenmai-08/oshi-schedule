import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import { APP_ROUTES, DEMO_AUTH_COOKIE } from '@/lib/routes';
import { publicEnv, requireSupabasePublicEnv } from '@/lib/env';
import { authCookieOptions } from '@/lib/supabase/cookie-options';
import {
  legacyCookieNames,
  safeCookieWrites,
  SESSION_COOKIE,
} from '@/lib/supabase/session-cookies';

const redirectWithoutCache = (path: string, request: NextRequest) => {
  const response = NextResponse.redirect(new URL(path, request.url));
  response.headers.set('Cache-Control', 'private, no-store');
  return response;
};

export async function middleware(request: NextRequest) {
  const protectedRoute =
    request.nextUrl.pathname === APP_ROUTES.dashboard ||
    request.nextUrl.pathname.startsWith(`${APP_ROUTES.dashboard}/`) ||
    request.nextUrl.pathname === APP_ROUTES.settings ||
    request.nextUrl.pathname.startsWith(`${APP_ROUTES.settings}/`);
  if (publicEnv.demoMode) {
    const authenticated = request.cookies.get(DEMO_AUTH_COOKIE)?.value === '1';
    if (request.nextUrl.pathname === APP_ROUTES.root && authenticated)
      return redirectWithoutCache(APP_ROUTES.dashboard, request);
    if (protectedRoute && !authenticated) return redirectWithoutCache(APP_ROUTES.root, request);
    return NextResponse.next();
  }
  const env = requireSupabasePublicEnv();
  const production = process.env.NODE_ENV === 'production';
  let response = NextResponse.next({ request });
  const legacy = legacyCookieNames(request.cookies.getAll(), env.supabaseUrl);
  const clearLegacy = (result: NextResponse) => {
    for (const name of legacy)
      result.cookies.set(name, '', { ...authCookieOptions(production), maxAge: 0 });
    result.headers.set('Cache-Control', 'private, no-store');
    return result;
  };
  const supabase = createServerClient(env.supabaseUrl, env.supabasePublishableKey, {
    cookieOptions: { ...authCookieOptions(production), name: SESSION_COOKIE },
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (writes, headers) => {
        const cookies = safeCookieWrites(request.cookies.getAll(), writes, production);
        cookies.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookies.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        Object.entries(headers).forEach(([key, value]) => response.headers.set(key, value));
      },
    },
  });
  const { data } = await supabase.auth.getUser();
  const redirect =
    request.nextUrl.pathname === APP_ROUTES.root && data.user
      ? APP_ROUTES.dashboard
      : protectedRoute && !data.user
        ? APP_ROUTES.root
        : null;
  if (redirect) {
    const result = redirectWithoutCache(redirect, request);
    for (const cookie of response.cookies.getAll()) result.cookies.set(cookie);
    return clearLegacy(result);
  }
  return clearLegacy(response);
}
export const config = { matcher: ['/', '/dashboard/:path*', '/settings/:path*'] };
