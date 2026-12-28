'use client';
import ArrowBackRoundedIcon from '@mui/icons-material/ArrowBackRounded';
import {
  Alert,
  Box,
  Button,
  Chip,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import type { MeView } from '@oshi-schedule/shared';
import { type ReactNode, useEffect, useState } from 'react';
import Link from 'next/link';
import { apiClient } from '@/lib/api';
import { errorMessageKey } from '@/lib/error-messages';
import { settingsConnectionView, type GoogleConnectionState } from '@/lib/google-connection';
import { startGoogleOAuth } from '@/lib/google-oauth';
import { createSupabaseBrowserClient } from '@/lib/supabase/client';
import { APP_ROUTES } from '@/lib/routes';
import { publicEnv } from '@/lib/env';
import { messages, type ErrorMessageKey } from '@/lib/messages';
import { GOOGLE_BRANDED_BUTTON_SX } from './google-brand';
import { GoogleMark } from './google-mark';
import { useLocale } from './providers';

export function AccountSettings() {
  const locale = useLocale();
  const { common, settings: copy, errors } = messages[locale];
  const [connection, setConnection] = useState<GoogleConnectionState>({ status: 'loading' });
  const [error, setError] = useState<ErrorMessageKey | null>(null);
  const [confirmation, setConfirmation] = useState('');
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const loadConnection = async () => {
    setConnection({ status: 'loading' });
    try {
      setConnection({ status: 'ready', me: await apiClient.me() });
    } catch (caught) {
      setConnection({ status: 'error', error: errorMessageKey(caught, 'connectionCheckFailed') });
    }
  };
  useEffect(() => {
    void loadConnection();
  }, []);
  const reconnect = async () => {
    if (publicEnv.demoMode) {
      setError('reconnectDemo');
      return;
    }
    try {
      await startGoogleOAuth(createSupabaseBrowserClient(), window.location.origin);
    } catch (caught) {
      setError(errorMessageKey(caught, 'reconnectFailed'));
    }
  };
  const deleteAccount = async () => {
    setBusy(true);
    try {
      await apiClient.deleteAccount();
      if (!publicEnv.demoMode) await createSupabaseBrowserClient().auth.signOut();
      window.location.href = '/';
    } catch (caught) {
      setError(errorMessageKey(caught, 'deleteAccountFailed'));
      setBusy(false);
      setOpen(false);
    }
  };
  const me: MeView | null = connection.status === 'ready' ? connection.me : null;
  const connectionView = settingsConnectionView(connection, locale);
  return (
    <Stack spacing={4} sx={{ maxWidth: 960 }}>
      <Box>
        <Button
          component={Link}
          href={APP_ROUTES.dashboard}
          startIcon={<ArrowBackRoundedIcon />}
          sx={{ ml: -1.5, mb: 2, px: 1.5 }}
        >
          {copy.back}
        </Button>
        <Typography component="h1" variant="h1" sx={{ fontSize: { xs: '1.75rem', md: '2.5rem' } }}>
          {copy.title}
        </Typography>
        <Typography color="text.secondary" sx={{ mt: 1 }}>
          {copy.description}
        </Typography>
      </Box>
      {error && (
        <Alert severity="warning" onClose={() => setError(null)} closeText={common.close}>
          {errors[error]}
        </Alert>
      )}
      {connectionView.notice && (
        <Alert
          severity={connectionView.notice.severity}
          role={connectionView.notice.severity === 'info' ? 'status' : 'alert'}
          action={
            connectionView.notice.action === 'retry' ? (
              <Button color="inherit" size="small" onClick={() => void loadConnection()}>
                {copy.retry}
              </Button>
            ) : connectionView.notice.action === 'reconnect' ? (
              <Button color="inherit" size="small" onClick={() => void reconnect()}>
                {common.reconnectGoogle}
              </Button>
            ) : undefined
          }
        >
          {connectionView.notice.message}
        </Alert>
      )}
      <Box>
        <SettingsSection
          title={copy.googleConnection}
          aside={
            <Chip
              color={connectionView.chipColor}
              label={connectionView.chipLabel}
              size="small"
              variant="outlined"
            />
          }
        >
          <Box component="dl" sx={{ m: 0, display: 'grid', gap: 2.5 }}>
            {[
              [copy.email, me?.email ?? copy.loading],
              [copy.dedicatedCalendar, connectionView.calendarLabel],
            ].map(([term, value]) => (
              <Box key={term}>
                <Typography component="dt" variant="body2" color="text.secondary">
                  {term}
                </Typography>
                <Typography component="dd" sx={{ m: 0, fontWeight: 500, overflowWrap: 'anywhere' }}>
                  {value}
                </Typography>
              </Box>
            ))}
          </Box>
          <Button
            variant="outlined"
            startIcon={<GoogleMark />}
            onClick={() => void reconnect()}
            sx={{ ...GOOGLE_BRANDED_BUTTON_SX, mt: 3 }}
          >
            {common.reconnectGoogle}
          </Button>
          <Typography variant="body2" sx={{ mt: 4, fontWeight: 700 }}>
            {common.calendarPermissionTitle}
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
            {common.calendarPermissionNotice}
          </Typography>
        </SettingsSection>
        <SettingsSection title={copy.deletionTitle}>
          <Typography variant="body2" color="text.secondary">
            {copy.deletionDescription}
          </Typography>
          <Button color="error" variant="outlined" onClick={() => setOpen(true)} sx={{ mt: 3 }}>
            {copy.deleteAccount}
          </Button>
        </SettingsSection>
      </Box>
      <Dialog open={open} onClose={() => !busy && setOpen(false)} fullWidth maxWidth="sm">
        <DialogTitle>{copy.confirmTitle}</DialogTitle>
        <DialogContent>
          <Alert severity="error" sx={{ mb: 3 }}>
            {copy.confirmWarning}
          </Alert>
          <Typography mb={1}>
            {copy.confirmBefore}
            <strong>DELETE</strong>
            {copy.confirmAfter}
          </Typography>
          <TextField
            fullWidth
            value={confirmation}
            onChange={(event) => setConfirmation(event.target.value)}
            inputProps={{ 'aria-label': copy.confirmInput }}
          />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setOpen(false)}>{common.cancel}</Button>
          <Button
            color="error"
            variant="contained"
            disabled={confirmation !== 'DELETE' || busy}
            onClick={() => void deleteAccount()}
          >
            {busy ? (
              <CircularProgress size={22} color="inherit" aria-label={copy.deleting} />
            ) : (
              copy.deletePermanently
            )}
          </Button>
        </DialogActions>
      </Dialog>
    </Stack>
  );
}

function SettingsSection({
  title,
  aside,
  children,
}: {
  title: string;
  aside?: ReactNode;
  children: ReactNode;
}) {
  return (
    <Box
      component="section"
      sx={{
        display: 'grid',
        gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: '260px minmax(0, 1fr)' },
        gap: { xs: 3, md: 6 },
        py: { xs: 4, md: 5 },
        borderTop: '1px solid',
        borderColor: 'divider',
      }}
    >
      <Stack
        direction={{ xs: 'row', md: 'column' }}
        spacing={1.5}
        sx={{ alignItems: { xs: 'center', md: 'flex-start' } }}
      >
        <Typography component="h2" variant="h2">
          {title}
        </Typography>
        {aside}
      </Stack>
      <Box>{children}</Box>
    </Box>
  );
}
