import { NextResponse } from 'next/server';
import { handleAuthCallback } from '@/lib/auth-callback';
import { publicEnv } from '@/lib/env';
import { messages } from '@/lib/messages';
import { getLocale } from '@/lib/request-locale';
import { resolveWebOrigin } from '@/lib/server-web-origin';
import { createSupabaseServerClient } from '@/lib/supabase/server';

export async function GET(request: Request) {
  try {
    const webOrigin = resolveWebOrigin();
    const supabase = await createSupabaseServerClient();
    return await handleAuthCallback(request, {
      webOrigin,
      apiUrl: publicEnv.apiUrl,
      exchangeCodeForSession: (code) => supabase.auth.exchangeCodeForSession(code),
      fetch,
    });
  } catch {
    return NextResponse.json(
      { error: messages[await getLocale()].errors.unexpected },
      { status: 500 },
    );
  }
}
