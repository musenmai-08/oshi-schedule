import { createSupabaseServerClient } from '@/lib/supabase/server';
import { isSameOriginMutation, noStoreHeaders } from '@/lib/server-auth-request';
import { publicEnv } from '@/lib/env';

export async function POST(request: Request) {
  const headers = noStoreHeaders;
  if (publicEnv.demoMode || !isSameOriginMutation(request))
    return new Response(null, { status: 403, headers });
  try {
    const client = await createSupabaseServerClient();
    const { error } = await client.auth.signOut();
    return new Response(null, { status: error ? 502 : 204, headers });
  } catch {
    return new Response(null, { status: 502, headers });
  }
}
