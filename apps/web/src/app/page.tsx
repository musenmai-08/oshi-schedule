import AutoAwesomeIcon from '@mui/icons-material/AutoAwesome';
import CalendarMonthIcon from '@mui/icons-material/CalendarMonth';
import SyncIcon from '@mui/icons-material/Sync';
import { Box, Chip, Container, Link, Paper, Stack, Typography } from '@mui/material';
import NextLink from 'next/link';
import { LoginButton } from '@/components/login-button';
import { APP_ROUTES } from '@/lib/routes';
import { messages } from '@/lib/messages';
import { getLocale } from '@/lib/request-locale';

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string | string[] }>;
}) {
  const { login, common } = messages[await getLocale()];
  const oauthFailed = (await searchParams).error === 'oauth';
  return (
    <Box
      component="main"
      sx={{
        display: 'grid',
        gridTemplateRows: '1fr auto',
        overflow: 'hidden',
        background:
          'radial-gradient(circle at 85% 15%, #ffe2eb 0, transparent 34%), radial-gradient(circle at 10% 85%, #eee7ff 0, transparent 35%)',
      }}
    >
      <Container maxWidth="lg" sx={{ display: 'grid', alignItems: 'center', py: 5 }}>
        <Stack
          direction={{ xs: 'column', md: 'row' }}
          spacing={{ xs: 7, md: 12 }}
          alignItems="center"
        >
          <Stack spacing={3} flex={1}>
            <Chip
              icon={<AutoAwesomeIcon />}
              label={login.tagline}
              color="secondary"
              variant="outlined"
              sx={{ alignSelf: 'flex-start', bgcolor: '#fff' }}
            />
            <Typography
              component="h1"
              variant="h1"
              sx={{
                fontSize: { xs: '2.8rem', md: '4.5rem' },
                lineHeight: 1.08,
                letterSpacing: '-.05em',
              }}
            >
              {login.headline}
              <Box component="span" sx={{ color: 'primary.main' }}>
                {login.headlineHighlight}
              </Box>
            </Typography>
            <Typography
              color="text.secondary"
              sx={{ fontSize: { xs: '1.05rem', md: '1.2rem' }, lineHeight: 1.9, maxWidth: 570 }}
            >
              {login.description}
            </Typography>
            <Stack spacing={1.25}>
              <LoginButton label={login.signIn} oauthFailed={oauthFailed} />
              <Box>
                <Typography variant="subtitle2">{common.calendarPermissionTitle}</Typography>
                <Typography variant="body2" color="text.secondary" sx={{ lineHeight: 1.7 }}>
                  {common.calendarPermissionNotice}
                </Typography>
              </Box>
            </Stack>
            <Typography variant="caption" color="text.secondary">
              {login.agreement}
            </Typography>
          </Stack>
          <Paper
            elevation={0}
            sx={{
              width: { xs: '100%', md: 420 },
              p: { xs: 3, md: 4 },
              borderRadius: 6,
              transform: { md: 'rotate(2deg)' },
              border: '1px solid #f3dce5',
            }}
          >
            <Stack spacing={3}>
              <Typography variant="h5" fontWeight={800}>
                {login.upcoming}
              </Typography>
              <Box
                sx={{
                  p: 2.5,
                  borderRadius: 3,
                  bgcolor: '#fff1f5',
                  borderLeft: '5px solid #e63e6d',
                }}
              >
                <Typography variant="overline" color="primary">
                  {login.youtubeLive}
                </Typography>
                <Typography fontWeight={800}>{login.sampleTitle}</Typography>
                <Typography variant="body2" color="text.secondary">
                  {login.sampleDate}
                </Typography>
              </Box>
              <Stack direction="row" spacing={2}>
                <CalendarMonthIcon color="secondary" />
                <Typography>{login.sampleCalendar}</Typography>
              </Stack>
              <Stack direction="row" spacing={2}>
                <SyncIcon color="secondary" />
                <Typography>{login.sampleUpdated}</Typography>
              </Stack>
            </Stack>
          </Paper>
        </Stack>
      </Container>
      <Stack
        component="footer"
        direction="row"
        spacing={3}
        sx={{ pb: 2.5, justifyContent: 'center' }}
      >
        <Link component={NextLink} href={APP_ROUTES.terms} color="text.secondary">
          {common.terms}
        </Link>
        <Link component={NextLink} href={APP_ROUTES.privacy} color="text.secondary">
          {common.privacy}
        </Link>
      </Stack>
    </Box>
  );
}
