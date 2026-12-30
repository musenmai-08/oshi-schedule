import { proxyAuthenticatedApi } from '@/lib/api-proxy';
import { publicEnv } from '@/lib/env';
import { resolveWebOrigin } from '@/lib/server-web-origin';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { noStoreHeaders } from '@/lib/server-auth-request';

async function handle(request: Request, { params }: { params: Promise<{ path: string[] }> }) {
  if (publicEnv.demoMode) return new Response(null, { status: 404, headers: noStoreHeaders });
  return proxyAuthenticatedApi(request, (await params).path, {
    origin: resolveWebOrigin(),
    apiUrl: publicEnv.apiUrl,
    fetch,
    getToken: async () => {
      const client = await createSupabaseServerClient();
      // The API verifies the JWT independently; the server also validates the user.
      const { data, error } = await client.auth.getUser();
      if (error || !data.user) return null;
      return (await client.auth.getSession()).data.session?.access_token ?? null;
    },
  });
}
export { handle as GET, handle as POST, handle as PATCH, handle as DELETE };
