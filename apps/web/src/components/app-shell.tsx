'use client';
import LogoutRoundedIcon from '@mui/icons-material/LogoutRounded';
import SettingsOutlinedIcon from '@mui/icons-material/SettingsOutlined';
import { Alert, Box, Button, CircularProgress, Container, Snackbar } from '@mui/material';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { type ReactNode, useRef, useState } from 'react';
import { signOutSession } from '@/lib/auth-actions';
import { createSupabaseBrowserClient } from '@/lib/supabase/client';
import { APP_ROUTES, DEMO_AUTH_COOKIE } from '@/lib/routes';
import { publicEnv } from '@/lib/env';
import { errorMessageKey } from '@/lib/error-messages';
import { messages, type ErrorMessageKey } from '@/lib/messages';
import { useLocale } from './providers';
import { SiteHeader } from './site-header';

export function AppShell({ children }: { children: ReactNode }) {
  const locale = useLocale();
  const { common, errors } = messages[locale];
  const router = useRouter();
  const logoutInFlight = useRef(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [logoutError, setLogoutError] = useState<ErrorMessageKey | null>(null);
  const logout = async () => {
    if (logoutInFlight.current) return;
    logoutInFlight.current = true;
    setLoggingOut(true);
    setLogoutError(null);
    try {
      if (publicEnv.demoMode) {
        document.cookie = `${DEMO_AUTH_COOKIE}=; Path=/; Max-Age=0; SameSite=Lax`;
      } else {
        const supabase = createSupabaseBrowserClient();
        await signOutSession(() => supabase.auth.signOut());
      }
      router.replace(APP_ROUTES.root);
      router.refresh();
    } catch (caught) {
      setLogoutError(errorMessageKey(caught, 'signOutFailed'));
    } finally {
      logoutInFlight.current = false;
      setLoggingOut(false);
    }
  };
  const collapsibleButton = {
    minWidth: 44,
    px: { xs: 1, sm: 1.5 },
    '& .MuiButton-startIcon': { ml: { xs: 0, sm: '-4px' }, mr: { xs: 0, sm: 1 } },
  };
  const label = (text: string) => (
    <Box component="span" sx={{ display: { xs: 'none', sm: 'inline' } }}>
      {text}
    </Box>
  );
  return (
    <>
      <SiteHeader locale={locale} homeHref={APP_ROUTES.dashboard}>
        <Button
          component={Link}
          href={APP_ROUTES.settings}
          color="inherit"
          aria-label={common.settings}
          startIcon={<SettingsOutlinedIcon />}
          sx={collapsibleButton}
        >
          {label(common.settings)}
        </Button>
        <Button
          color="inherit"
          aria-label={loggingOut ? common.signingOut : common.signOut}
          startIcon={loggingOut ? <CircularProgress size={18} /> : <LogoutRoundedIcon />}
          disabled={loggingOut}
          onClick={() => void logout()}
          sx={collapsibleButton}
        >
          {label(loggingOut ? common.signingOut : common.signOut)}
        </Button>
      </SiteHeader>
      <Container component="main" maxWidth="lg" sx={{ py: { xs: 4, md: 7 } }}>
        {children}
      </Container>
      <Snackbar
        open={Boolean(logoutError)}
        autoHideDuration={5000}
        onClose={() => setLogoutError(null)}
      >
        <Alert
          severity="error"
          onClose={() => setLogoutError(null)}
          closeText={common.close}
          role="alert"
        >
          {logoutError && errors[logoutError]}
        </Alert>
      </Snackbar>
    </>
  );
}
