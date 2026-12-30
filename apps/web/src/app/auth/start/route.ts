import { createSupabaseServerClient } from '@/lib/supabase/server';
import { googleOAuthOptions } from '@/lib/google-oauth';
import { publicEnv, requireSupabasePublicEnv } from '@/lib/env';
import { resolveWebOrigin } from '@/lib/server-web-origin';
import { isSameOriginMutation, noStoreHeaders } from '@/lib/server-auth-request';

export async function POST(request: Request) {
  const headers = noStoreHeaders;
  try {
    if (publicEnv.demoMode || !isSameOriginMutation(request))
      return new Response(null, { status: 403, headers });
    const client = await createSupabaseServerClient();
    const { data, error } = await client.auth.signInWithOAuth({
      provider: 'google',
      options: { ...googleOAuthOptions(resolveWebOrigin()), skipBrowserRedirect: true },
    });
    if (
      error ||
      !data.url ||
      new URL(data.url).origin !== new URL(requireSupabasePublicEnv().supabaseUrl).origin
    )
      return new Response(null, { status: 502, headers });
    return Response.json({ url: data.url }, { headers });
  } catch {
    return new Response(null, { status: 502, headers });
  }
}
