'use client';
import DeleteForeverOutlinedIcon from '@mui/icons-material/DeleteForeverOutlined';
import ArrowBackRoundedIcon from '@mui/icons-material/ArrowBackRounded';
import GoogleIcon from '@mui/icons-material/Google';
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import type { MeView } from '@oshi-schedule/shared';
import { useEffect, useState } from 'react';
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
    <Stack spacing={4} maxWidth={760}>
      <Button
        component={Link}
        href={APP_ROUTES.dashboard}
        startIcon={<ArrowBackRoundedIcon />}
        sx={{ alignSelf: 'flex-start' }}
      >
        {copy.back}
      </Button>
      <Box>
        <Typography variant="h3" component="h1" sx={{ fontSize: { xs: '2rem', md: '2.6rem' } }}>
          {copy.title}
        </Typography>
        <Typography color="text.secondary" mt={1}>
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
      <Card>
        <CardContent>
          <Stack spacing={2.5}>
            <Stack direction="row" justifyContent="space-between" alignItems="center">
              <Typography variant="h6">{copy.googleConnection}</Typography>
              <Chip color={connectionView.chipColor} label={connectionView.chipLabel} />
            </Stack>
            <Divider />
            <Box>
              <Typography variant="caption" color="text.secondary">
                {copy.email}
              </Typography>
              <Typography>{me?.email ?? copy.loading}</Typography>
            </Box>
            <Box>
              <Typography variant="caption" color="text.secondary">
                {copy.dedicatedCalendar}
              </Typography>
              <Typography>{connectionView.calendarLabel}</Typography>
            </Box>
            <Box>
              <Typography variant="subtitle2">{common.calendarPermissionTitle}</Typography>
              <Typography variant="body2" color="text.secondary" sx={{ lineHeight: 1.7 }}>
                {common.calendarPermissionNotice}
              </Typography>
            </Box>
            <Button
              variant="outlined"
              startIcon={<GoogleIcon />}
              onClick={() => void reconnect()}
              sx={{ ...GOOGLE_BRANDED_BUTTON_SX, alignSelf: 'flex-start' }}
            >
              {common.reconnectGoogle}
            </Button>
          </Stack>
        </CardContent>
      </Card>
      <Card sx={{ borderColor: '#ffc7d3' }}>
        <CardContent>
          <Stack spacing={2}>
            <Typography variant="h6" color="error">
              {copy.deletionTitle}
            </Typography>
            <Typography color="text.secondary">{copy.deletionDescription}</Typography>
            <Button
              color="error"
              variant="outlined"
              startIcon={<DeleteForeverOutlinedIcon />}
              onClick={() => setOpen(true)}
              sx={{ alignSelf: 'flex-start' }}
            >
              {copy.deleteAccount}
            </Button>
          </Stack>
        </CardContent>
      </Card>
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
