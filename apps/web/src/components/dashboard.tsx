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
  ButtonBase,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  IconButton,
  Link,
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
import { COLORS, OSHI_COLORS, oshiColor } from '@/lib/design-tokens';
import { APP_ROUTES } from '@/lib/routes';
import { createSupabaseBrowserClient } from '@/lib/supabase/client';
import { publicEnv } from '@/lib/env';
import { messages, type ErrorMessageKey } from '@/lib/messages';
import { useLocale } from './providers';

const SLOT_GRID_SX = {
  display: 'grid',
  gridTemplateColumns: {
    xs: 'minmax(0, 1fr)',
    sm: 'repeat(2, minmax(0, 1fr))',
    md: 'repeat(3, minmax(0, 1fr))',
  },
  gap: 2.5,
} as const;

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
  const [removalTarget, setRemovalTarget] = useState<SubscriptionView | null>(null);
  const [removalOpen, setRemovalOpen] = useState(false);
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
  const confirmRemoval = () => {
    if (!removalTarget) return;
    setRemovalOpen(false);
    void act(
      `delete-${removalTarget.subscriptionId}`,
      () => apiClient.remove(removalTarget.subscriptionId),
      'channelRemoved',
    );
  };
  const closeDialog = () => {
    setDialogOpen(false);
    setDialogError(null);
    setPreview(null);
    setHandle('');
  };

  return (
    <Stack spacing={4}>
      <Box>
        <Typography component="h1" variant="h1" sx={{ fontSize: { xs: '1.75rem', md: '2.5rem' } }}>
          {copy.welcome}
        </Typography>
        <Typography color="text.secondary" sx={{ mt: 1 }}>
          {copy.description}
        </Typography>
      </Box>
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
      <Box component="section">
        <Stack direction="row" spacing={1.5} sx={{ mb: 2, alignItems: 'center' }}>
          <Typography component="h2" variant="h2">
            {copy.registeredChannels}
          </Typography>
          <Typography
            color="text.secondary"
            sx={{ fontWeight: 500, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' }}
          >
            {`${channels.length} / ${MAX_CHANNELS_PER_USER}`}
          </Typography>
          <Box sx={{ flex: 1 }} />
          <Button startIcon={<RefreshRoundedIcon />} onClick={() => void load()}>
            {copy.refresh}
          </Button>
        </Stack>
        {loading ? (
          <Box role="status" aria-label={copy.loadingChannels} sx={SLOT_GRID_SX}>
            {Array.from({ length: MAX_CHANNELS_PER_USER }, (_, index) => (
              <Skeleton key={index} variant="rounded" height={328} sx={{ borderRadius: '16px' }} />
            ))}
          </Box>
        ) : channels.length === 0 ? (
          <Box
            sx={{
              px: 3,
              py: { xs: 7, md: 10 },
              textAlign: 'center',
              bgcolor: 'background.paper',
              borderRadius: '16px',
              border: '1px solid',
              borderColor: 'divider',
            }}
          >
            <Box
              aria-hidden="true"
              sx={{ display: 'flex', justifyContent: 'center', gap: 1.5, mb: 3 }}
            >
              {OSHI_COLORS.map((color) => (
                <Box
                  key={color}
                  sx={{ width: 44, height: 44, borderRadius: '50%', bgcolor: color }}
                />
              ))}
            </Box>
            <Typography component="h3" variant="h2">
              {copy.firstChannel}
            </Typography>
            <Typography color="text.secondary" sx={{ mt: 1, mb: 3 }}>
              {copy.firstChannelHelp}
            </Typography>
            <Button variant="contained" startIcon={<AddRoundedIcon />} onClick={openDialog}>
              {copy.addChannel}
            </Button>
          </Box>
        ) : (
          <Box sx={SLOT_GRID_SX}>
            {channels.map((channel, index) => {
              const syncState = syncStates[channel.subscriptionId] ?? channel.lastSyncStatus;
              const syncActive = syncState === 'QUEUED' || syncState === 'RUNNING';
              const paused = channel.status === 'PAUSED';
              const color = oshiColor(index);
              return (
                <Box
                  component="article"
                  key={channel.subscriptionId}
                  sx={{
                    display: 'flex',
                    flexDirection: 'column',
                    minWidth: 0,
                    bgcolor: 'background.paper',
                    borderRadius: '16px',
                    border: '1px solid',
                    borderColor: 'divider',
                    overflow: 'hidden',
                  }}
                >
                  <Box
                    sx={{
                      height: 72,
                      p: 1.5,
                      display: 'flex',
                      justifyContent: 'flex-end',
                      alignItems: 'flex-start',
                      bgcolor: paused ? 'divider' : color,
                      transition: 'background-color .2s',
                    }}
                  >
                    <Box
                      component="span"
                      sx={{
                        px: 1.25,
                        py: 0.25,
                        borderRadius: '8px',
                        bgcolor: 'background.paper',
                        fontSize: '.75rem',
                        fontWeight: 700,
                      }}
                    >
                      {syncState === 'QUEUED'
                        ? copy.queued
                        : syncState === 'RUNNING'
                          ? copy.syncing
                          : paused
                            ? copy.paused
                            : copy.active}
                    </Box>
                  </Box>
                  <Box sx={{ px: 2.5, flex: 1 }}>
                    <Avatar
                      src={channel.thumbnailUrl ?? undefined}
                      alt=""
                      sx={{
                        width: 76,
                        height: 76,
                        mt: '-38px',
                        border: '4px solid #fff',
                        bgcolor: paused ? 'divider' : color,
                        color: 'text.primary',
                        fontWeight: 800,
                        filter: paused ? 'grayscale(1)' : 'none',
                      }}
                    >
                      {Array.from(channel.title)[0]}
                    </Avatar>
                    <Typography component="h3" variant="h3" noWrap sx={{ mt: 1.5 }}>
                      {channel.title}
                    </Typography>
                    <Typography variant="body2" color="text.secondary" noWrap>
                      {channel.handle}
                    </Typography>
                    <Box component="dl" sx={{ my: 2.5, display: 'grid', gap: 0.75 }}>
                      {[
                        [copy.lastSync, formatDate(channel.lastCalendarSyncAt)],
                        [copy.lastFetch, formatDate(channel.lastFetchedAt)],
                      ].map(([term, value]) => (
                        <Box
                          key={term}
                          sx={{
                            display: 'flex',
                            flexWrap: 'wrap',
                            justifyContent: 'space-between',
                            columnGap: 2,
                          }}
                        >
                          <Typography component="dt" variant="body2" color="text.secondary">
                            {term}
                          </Typography>
                          <Typography
                            component="dd"
                            variant="body2"
                            sx={{ m: 0, ml: 'auto', fontVariantNumeric: 'tabular-nums' }}
                          >
                            {value}
                          </Typography>
                        </Box>
                      ))}
                    </Box>
                    {channel.lastErrorMessage && (
                      <Alert severity="warning" sx={{ mb: 2.5 }}>
                        {errors.lastSyncFailed}
                      </Alert>
                    )}
                  </Box>
                  <Stack
                    direction="row"
                    sx={{
                      px: 1.5,
                      py: 1,
                      alignItems: 'center',
                      borderTop: '1px solid',
                      borderColor: 'divider',
                    }}
                  >
                    <Button
                      aria-label={copy.syncChannel(channel.title)}
                      disabled={busy !== null || paused || syncActive}
                      onClick={() => void requestSync(channel.subscriptionId)}
                      startIcon={
                        busy === `sync-${channel.subscriptionId}` || syncActive ? (
                          <CircularProgress size={18} color="inherit" aria-label={copy.syncing} />
                        ) : (
                          <SyncRoundedIcon />
                        )
                      }
                      sx={{ px: 1.5 }}
                    >
                      {copy.syncAgain}
                    </Button>
                    <Box sx={{ flex: 1 }} />
                    <Tooltip title={paused ? copy.resume : copy.pause}>
                      <span>
                        <IconButton
                          aria-label={
                            paused
                              ? copy.resumeChannel(channel.title)
                              : copy.pauseChannel(channel.title)
                          }
                          disabled={busy !== null}
                          onClick={() =>
                            void act(
                              `status-${channel.subscriptionId}`,
                              () =>
                                apiClient.status(
                                  channel.subscriptionId,
                                  paused ? 'ACTIVE' : 'PAUSED',
                                ),
                              paused ? 'syncResumed' : 'channelPaused',
                            )
                          }
                        >
                          {paused ? <PlayArrowRoundedIcon /> : <PauseRoundedIcon />}
                        </IconButton>
                      </span>
                    </Tooltip>
                    <Tooltip title={copy.remove}>
                      <span>
                        <IconButton
                          aria-label={copy.removeChannel(channel.title)}
                          disabled={busy !== null}
                          onClick={() => {
                            setRemovalTarget(channel);
                            setRemovalOpen(true);
                          }}
                          sx={{ '&:hover': { color: 'error.main' } }}
                        >
                          <DeleteOutlineRoundedIcon />
                        </IconButton>
                      </span>
                    </Tooltip>
                  </Stack>
                </Box>
              );
            })}
            {channels.length < MAX_CHANNELS_PER_USER && (
              <ButtonBase
                onClick={openDialog}
                sx={{
                  minHeight: { xs: 120, md: 328 },
                  flexDirection: 'column',
                  gap: 1,
                  borderRadius: '16px',
                  border: '2px dashed',
                  borderColor: '#BFC7E2',
                  color: 'primary.main',
                  fontWeight: 700,
                  transition: 'background-color .2s, border-color .2s',
                  '&:hover': { bgcolor: COLORS.cobaltTint, borderColor: 'primary.main' },
                }}
              >
                <AddRoundedIcon />
                {copy.addChannel}
              </ButtonBase>
            )}
          </Box>
        )}
      </Box>
      <Dialog open={removalOpen} onClose={() => setRemovalOpen(false)} fullWidth maxWidth="xs">
        <DialogTitle>{copy.remove}</DialogTitle>
        <DialogContent>
          <Typography>{removalTarget && copy.confirmRemove(removalTarget.title)}</Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setRemovalOpen(false)}>{common.cancel}</Button>
          <Button color="error" variant="contained" onClick={confirmRemoval}>
            {copy.confirmRemoveAction}
          </Button>
        </DialogActions>
      </Dialog>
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
              <Stack
                direction="row"
                spacing={2}
                sx={{
                  p: 2,
                  alignItems: 'center',
                  borderRadius: '12px',
                  bgcolor: COLORS.cobaltTint,
                }}
              >
                <Avatar
                  src={preview.thumbnailUrl ?? undefined}
                  alt=""
                  sx={{
                    width: 60,
                    height: 60,
                    bgcolor: oshiColor(channels.length),
                    color: 'text.primary',
                    fontWeight: 800,
                  }}
                >
                  {Array.from(preview.title)[0]}
                </Avatar>
                <Box sx={{ minWidth: 0 }}>
                  <Typography sx={{ fontWeight: 700 }}>{preview.title}</Typography>
                  <Typography variant="body2" color="text.secondary">
                    {preview.handle}
                  </Typography>
                  <Link href={preview.channelUrl} target="_blank" rel="noreferrer" variant="body2">
                    {copy.viewOnYouTube}
                  </Link>
                </Box>
              </Stack>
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
