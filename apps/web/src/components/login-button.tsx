'use client';
import { Alert, Button, Stack } from '@mui/material';
import { useState } from 'react';
import { createSupabaseBrowserClient } from '@/lib/supabase/client';
import { startGoogleOAuth } from '@/lib/google-oauth';
import { publicEnv } from '@/lib/env';
import { APP_ROUTES, DEMO_AUTH_COOKIE } from '@/lib/routes';
import { errorMessageKey } from '@/lib/error-messages';
import { messages, type ErrorMessageKey } from '@/lib/messages';
import { GOOGLE_BRANDED_BUTTON_SX } from './google-brand';
import { GoogleMark } from './google-mark';
import { useLocale } from './providers';

export function LoginButton({ label, oauthFailed }: { label: string; oauthFailed: boolean }) {
  const { errors } = messages[useLocale()];
  const [error, setError] = useState<ErrorMessageKey | null>(oauthFailed ? 'signInFailed' : null);
  const login = async () => {
    setError(null);
    if (publicEnv.demoMode) {
      document.cookie = `${DEMO_AUTH_COOKIE}=1; Path=/; SameSite=Lax`;
      window.location.href = APP_ROUTES.dashboard;
      return;
    }
    try {
      await startGoogleOAuth(createSupabaseBrowserClient(), window.location.origin);
    } catch (caught) {
      setError(errorMessageKey(caught, 'signInFailed'));
    }
  };
  return (
    <Stack spacing={1.25}>
      {error && <Alert severity="error">{errors[error]}</Alert>}
      <Button
        onClick={login}
        variant="outlined"
        size="large"
        startIcon={<GoogleMark />}
        sx={{ ...GOOGLE_BRANDED_BUTTON_SX, minHeight: 52, minWidth: 260, alignSelf: 'flex-start' }}
      >
        {label}
      </Button>
    </Stack>
  );
}
