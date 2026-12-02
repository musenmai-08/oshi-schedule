'use client';
import AddRoundedIcon from '@mui/icons-material/AddRounded';
import PauseRoundedIcon from '@mui/icons-material/PauseRounded';
import PlayArrowRoundedIcon from '@mui/icons-material/PlayArrowRounded';
import RefreshRoundedIcon from '@mui/icons-material/RefreshRounded';
import SyncRoundedIcon from '@mui/icons-material/SyncRounded';
import DeleteOutlineRoundedIcon from '@mui/icons-material/DeleteOutlineRounded';
import {
  Alert,
  AlertTitle,
  Avatar,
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
  IconButton,
  Skeleton,
  Snackbar,
  Stack,
  TextField,
  Tooltip,
  Typography,
} from '@mui/material';
import type {
  ChannelSummary,
  SubscriptionView,
  SyncRunAccepted,
  SyncRunStatus,
} from '@oshi-schedule/shared';
import { MAX_CHANNELS_PER_USER, channelHandleSchema } from '@oshi-schedule/shared';
import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { apiClient, pollSyncRun } from '@/lib/api';
import { apiCodeErrorKey, errorMessageKey } from '@/lib/error-messages';
import {
  dashboardConnectionNotice,
  type GoogleConnectionState,
  type SetupRecovery,
} from '@/lib/google-connection';
import { startGoogleOAuth } from '@/lib/google-oauth';
import { APP_ROUTES } from '@/lib/routes';
import { createSupabaseBrowserClient } from '@/lib/supabase/client';
import { publicEnv } from '@/lib/env';
import { messages, type ErrorMessageKey } from '@/lib/messages';
import { useLocale } from './providers';

type Notice = keyof typeof messages.en.dashboard.notice;

export function Dashboard({
  initialSetup = null,
  clearSetupQuery = false,
}: {
  initialSetup?: SetupRecovery;
  clearSetupQuery?: boolean;
}) {
  const locale = useLocale();
  const { common, dashboard: copy, errors } = messages[locale];
  const dateFormat = new Intl.DateTimeFormat(locale === 'ja' ? 'ja-JP' : 'en-US', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
  const formatDate = (value: string | null) =>
    value ? dateFormat.format(new Date(value)) : copy.notYet;
  const router = useRouter();
  const [channels, setChannels] = useState<SubscriptionView[]>([]);
  const [loading, setLoading] = useState(true);
  const [connection, setConnection] = useState<GoogleConnectionState>({ status: 'loading' });
  const [setup] = useState<SetupRecovery>(initialSetup);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [handle, setHandle] = useState('');
  const [preview, setPreview] = useState<ChannelSummary | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<ErrorMessageKey | null>(null);
  const [dialogError, setDialogError] = useState<ErrorMessageKey | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [syncStates, setSyncStates] = useState<Record<string, SyncRunStatus>>({});

  const loadConnection = useCallback(async () => {
    setConnection({ status: 'loading' });
    try {
      setConnection({ status: 'ready', me: await apiClient.me() });
    } catch (caught) {
      setConnection({ status: 'error', error: errorMessageKey(caught, 'connectionCheckFailed') });
    }
  }, []);

  const load = useCallback(async () => {
    try {
      setChannels(await apiClient.channels());
    } catch (caught) {
      setError(errorMessageKey(caught, 'loadChannelsFailed'));
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    void load().then(loadConnection);
  }, [load, loadConnection]);
  useEffect(() => {
    if (clearSetupQuery) router.replace(APP_ROUTES.dashboard, { scroll: false });
  }, [clearSetupQuery, router]);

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
  const connectionNotice = dashboardConnectionNotice(connection, setup, locale);
  const act = async (key: string, action: () => Promise<unknown>, message: Notice) => {
    setBusy(key);
    setError(null);
    try {
      await action();
      setNotice(message);
      await load();
    } catch (caught) {
      setError(errorMessageKey(caught, 'operationFailed'));
    } finally {
      setBusy(null);
    }
  };
  const resolve = async () => {
    setDialogError(null);
    const result = channelHandleSchema.safeParse(handle);
    if (!result.success) {
      setDialogError('invalidHandle');
      return;
    }
    setBusy('resolve');
    try {
      setPreview(await apiClient.resolve(result.data));
    } catch (caught) {
      setDialogError(errorMessageKey(caught, 'findChannelFailed', 'invalidHandle'));
    } finally {
      setBusy(null);
    }
  };
  const register = async () => {
    if (!preview) return;
    setBusy('register');
    setDialogError(null);
    try {
      const result = await apiClient.register(preview.youtubeChannelId);
      setDialogOpen(false);
      setPreview(null);
      setHandle('');
      await load();
      await loadConnection();
      if (result.sync.status === 'FAILED') {
        setError('initialSyncFailed');
      } else {
        setNotice('channelAdded');
        void watchSync(
          {
            id: result.sync.id,
            subscriptionId: result.sync.subscriptionId,
            status: result.sync.status,
          },
          true,
        );
      }
    } catch (caught) {
      setDialogError(errorMessageKey(caught, 'addChannelFailed'));
    } finally {
      setBusy(null);
    }
  };
  const watchSync = async (accepted: SyncRunAccepted, initial = false) => {
    setSyncStates((current) => ({ ...current, [accepted.subscriptionId]: accepted.status }));
    try {
      const completed = await pollSyncRun(accepted.id, {
        onUpdate: (run) =>
          setSyncStates((current) => ({ ...current, [accepted.subscriptionId]: run.status })),
      });
      if (!completed) {
        setNotice('syncStillRunning');
        return;
      }
      await load();
      if (completed.status === 'SUCCESS')
        setNotice(initial ? 'initialSyncComplete' : 'syncComplete');
      else if (completed.status === 'DEFERRED') setNotice('syncDeferred');
      else if (completed.status === 'FAILED') {
        setError(
          completed.error ? apiCodeErrorKey(completed.error.code, 'syncFailed') : 'syncFailed',
        );
      }
    } catch (caught) {
      setError(errorMessageKey(caught, 'syncStatusFailed'));
    } finally {
      setSyncStates((current) => {
        const next = { ...current };
        delete next[accepted.subscriptionId];
        return next;
      });
    }
  };
  const requestSync = async (subscriptionId: string) => {
    setBusy(`sync-${subscriptionId}`);
    setError(null);
    try {
      const accepted = await apiClient.sync(subscriptionId);
      setNotice(accepted.status === 'RUNNING' ? 'syncInProgress' : 'syncAccepted');
      void watchSync(accepted);
    } catch (caught) {
      setError(errorMessageKey(caught, 'syncStartFailed'));
    } finally {
      setBusy(null);
    }
  };
  const openDialog = () => {
    setDialogError(null);
    setDialogOpen(true);
  };
  const closeDialog = () => {
    setDialogOpen(false);
    setDialogError(null);
    setPreview(null);
    setHandle('');
  };

  return (
    <Stack spacing={4}>
      <Stack
        direction={{ xs: 'column', sm: 'row' }}
        justifyContent="space-between"
        alignItems={{ xs: 'stretch', sm: 'center' }}
        spacing={2}
      >
        <Box>
          <Typography variant="h3" component="h1" sx={{ fontSize: { xs: '2rem', md: '2.6rem' } }}>
            {copy.welcome}
          </Typography>
          <Typography color="text.secondary" mt={1}>
            {copy.description}
          </Typography>
        </Box>
        <Button
          variant="contained"
          startIcon={<AddRoundedIcon />}
          onClick={openDialog}
          disabled={channels.length >= MAX_CHANNELS_PER_USER}
        >
          {copy.addChannel}
        </Button>
      </Stack>
      {connectionNotice && (
        <Alert
          severity={connectionNotice.severity}
          role={connectionNotice.severity === 'info' ? 'status' : 'alert'}
          action={
            connectionNotice.action ? (
              <Button
                color="inherit"
                size="small"
                onClick={() =>
                  connectionNotice.action === 'retry' ? void loadConnection() : void reconnect()
                }
              >
                {connectionNotice.action === 'retry' ? common.retry : common.reconnectGoogle}
              </Button>
            ) : undefined
          }
        >
          <AlertTitle>{connectionNotice.title}</AlertTitle>
          {connectionNotice.message}
        </Alert>
      )}
      {connection.status === 'ready' && connection.me.channelReregistrationRequired && (
        <Alert severity="warning" role="alert">
          {copy.registrationExpired}
        </Alert>
      )}
      {error && (
        <Alert severity="error" onClose={() => setError(null)} closeText={common.close}>
          {errors[error]}
        </Alert>
      )}
      <Stack direction="row" justifyContent="space-between" alignItems="center">
        <Typography variant="h6">{copy.registeredChannels}</Typography>
        <Chip
          label={`${channels.length} / ${MAX_CHANNELS_PER_USER}`}
          color={channels.length >= MAX_CHANNELS_PER_USER ? 'warning' : 'default'}
        />
      </Stack>
      {loading ? (
        <Stack spacing={2} role="status" aria-label={copy.loadingChannels}>
          {[1, 2].map((item) => (
            <Skeleton key={item} variant="rounded" height={180} />
          ))}
        </Stack>
      ) : channels.length === 0 ? (
        <Card>
          <CardContent sx={{ py: 8, textAlign: 'center' }}>
            <Box
              sx={{
                mx: 'auto',
                mb: 2,
                width: 72,
                height: 72,
                borderRadius: '50%',
                display: 'grid',
                placeItems: 'center',
                bgcolor: '#fff0f5',
              }}
            >
              <AddRoundedIcon color="primary" fontSize="large" />
            </Box>
            <Typography variant="h6">{copy.firstChannel}</Typography>
            <Typography color="text.secondary" mt={1} mb={3}>
              {copy.firstChannelHelp}
            </Typography>
            <Button variant="outlined" onClick={openDialog}>
              {copy.addChannel}
            </Button>
          </CardContent>
        </Card>
      ) : (
        <Stack spacing={2}>
          {channels.map((channel) => {
            const syncState = syncStates[channel.subscriptionId] ?? channel.lastSyncStatus;
            const syncActive = syncState === 'QUEUED' || syncState === 'RUNNING';
            return (
              <Card
                key={channel.subscriptionId}
                sx={{ opacity: channel.status === 'PAUSED' ? 0.72 : 1 }}
              >
                <CardContent>
                  <Stack
                    direction={{ xs: 'column', md: 'row' }}
                    spacing={2.5}
                    alignItems={{ xs: 'stretch', md: 'center' }}
                  >
                    <Stack direction="row" spacing={2} alignItems="center" flex={1}>
                      <Avatar src={channel.thumbnailUrl} alt="" sx={{ width: 64, height: 64 }} />
                      <Box minWidth={0}>
                        <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap">
                          <Typography variant="h6" noWrap>
                            {channel.title}
                          </Typography>
                          <Chip
                            size="small"
                            color={
                              syncActive
                                ? 'info'
                                : channel.status === 'ACTIVE'
                                  ? 'success'
                                  : 'default'
                            }
                            label={
                              syncState === 'QUEUED'
                                ? copy.queued
                                : syncState === 'RUNNING'
                                  ? copy.syncing
                                  : channel.status === 'ACTIVE'
                                    ? copy.active
                                    : copy.paused
                            }
                          />
                        </Stack>
                        <Typography color="text.secondary">{channel.handle}</Typography>
                      </Box>
                    </Stack>
                    <Stack
                      direction={{ xs: 'column', sm: 'row' }}
                      spacing={3}
                      sx={{ minWidth: { md: 350 } }}
                    >
                      <Box>
                        <Typography variant="caption" color="text.secondary">
                          {copy.lastFetch}
                        </Typography>
                        <Typography variant="body2">{formatDate(channel.lastFetchedAt)}</Typography>
                      </Box>
                      <Box>
                        <Typography variant="caption" color="text.secondary">
                          {copy.lastSync}
                        </Typography>
                        <Typography variant="body2">
                          {formatDate(channel.lastCalendarSyncAt)}
                        </Typography>
                      </Box>
                    </Stack>
                    <Stack direction="row" justifyContent="flex-end">
                      <Tooltip title={copy.syncAgain}>
                        <span>
                          <IconButton
                            aria-label={copy.syncChannel(channel.title)}
                            disabled={busy !== null || channel.status === 'PAUSED' || syncActive}
                            onClick={() => void requestSync(channel.subscriptionId)}
                          >
                            {busy === `sync-${channel.subscriptionId}` || syncActive ? (
                              <CircularProgress size={22} aria-label={copy.syncing} />
                            ) : (
                              <SyncRoundedIcon />
                            )}
                          </IconButton>
                        </span>
                      </Tooltip>
                      <Tooltip title={channel.status === 'ACTIVE' ? copy.pause : copy.resume}>
                        <span>
                          <IconButton
                            aria-label={
                              channel.status === 'ACTIVE'
                                ? copy.pauseChannel(channel.title)
                                : copy.resumeChannel(channel.title)
                            }
                            disabled={busy !== null}
                            onClick={() =>
                              void act(
                                `status-${channel.subscriptionId}`,
                                () =>
                                  apiClient.status(
                                    channel.subscriptionId,
                                    channel.status === 'ACTIVE' ? 'PAUSED' : 'ACTIVE',
                                  ),
                                channel.status === 'ACTIVE' ? 'channelPaused' : 'syncResumed',
                              )
                            }
                          >
                            {channel.status === 'ACTIVE' ? (
                              <PauseRoundedIcon />
                            ) : (
                              <PlayArrowRoundedIcon />
                            )}
                          </IconButton>
                        </span>
                      </Tooltip>
                      <Tooltip title={copy.remove}>
                        <span>
                          <IconButton
                            aria-label={copy.removeChannel(channel.title)}
                            color="error"
                            disabled={busy !== null}
                            onClick={() => {
                              if (window.confirm(copy.confirmRemove(channel.title)))
                                void act(
                                  `delete-${channel.subscriptionId}`,
                                  () => apiClient.remove(channel.subscriptionId),
                                  'channelRemoved',
                                );
                            }}
                          >
                            <DeleteOutlineRoundedIcon />
                          </IconButton>
                        </span>
                      </Tooltip>
                    </Stack>
                  </Stack>
                  {channel.lastErrorMessage && (
                    <Alert severity="warning" sx={{ mt: 2 }}>
                      {errors.lastSyncFailed}
                    </Alert>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </Stack>
      )}
      <Button
        startIcon={<RefreshRoundedIcon />}
        onClick={() => void load()}
        sx={{ alignSelf: 'center' }}
      >
        {copy.refresh}
      </Button>
      <Dialog open={dialogOpen} onClose={() => !busy && closeDialog()} fullWidth maxWidth="sm">
        <DialogTitle>{copy.addChannel}</DialogTitle>
        <DialogContent>
          <Stack spacing={3} pt={1}>
            {dialogError && (
              <Alert id="channel-dialog-error" severity="error" role="alert" aria-live="assertive">
                {errors[dialogError]}
              </Alert>
            )}
            <TextField
              autoFocus
              label={copy.handle}
              placeholder="@example"
              value={handle}
              onChange={(event) => {
                setHandle(event.target.value);
                setPreview(null);
              }}
              helperText={copy.handleHelp}
              inputProps={{
                'aria-label': copy.handle,
                'aria-describedby': dialogError ? 'channel-dialog-error' : undefined,
              }}
            />
            {preview && (
              <Card variant="outlined">
                <CardContent>
                  <Stack direction="row" spacing={2} alignItems="center">
                    <Avatar src={preview.thumbnailUrl} alt="" sx={{ width: 60, height: 60 }} />
                    <Box>
                      <Typography fontWeight={800}>{preview.title}</Typography>
                      <Typography color="text.secondary">{preview.handle}</Typography>
                      <Typography
                        component="a"
                        href={preview.channelUrl}
                        target="_blank"
                        rel="noreferrer"
                        color="primary"
                        variant="body2"
                      >
                        {copy.viewOnYouTube}
                      </Typography>
                    </Box>
                  </Stack>
                </CardContent>
              </Card>
            )}
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={closeDialog}>{common.cancel}</Button>
          {preview ? (
            <Button variant="contained" onClick={() => void register()} disabled={busy !== null}>
              {busy === 'register' ? (
                <Stack direction="row" spacing={1} alignItems="center">
                  <CircularProgress size={22} color="inherit" />
                  <span>{copy.adding}</span>
                </Stack>
              ) : (
                copy.addThisChannel
              )}
            </Button>
          ) : (
            <Button
              variant="contained"
              onClick={() => void resolve()}
              disabled={busy !== null || !handle}
            >
              {busy === 'resolve' ? (
                <CircularProgress size={22} color="inherit" aria-label={copy.finding} />
              ) : (
                copy.findChannel
              )}
            </Button>
          )}
        </DialogActions>
      </Dialog>
      <Snackbar
        open={Boolean(notice)}
        autoHideDuration={3500}
        onClose={() => setNotice(null)}
        message={notice ? copy.notice[notice] : undefined}
      />
    </Stack>
  );
}
