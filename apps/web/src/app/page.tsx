import { Box, Link, Stack, Typography } from '@mui/material';
import NextLink from 'next/link';
import { LoginButton } from '@/components/login-button';
import { SiteHeader } from '@/components/site-header';
import { WeekProgram } from '@/components/week-program';
import { APP_ROUTES } from '@/lib/routes';
import { messages } from '@/lib/messages';
import { getLocale } from '@/lib/request-locale';

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string | string[] }>;
}) {
  const locale = await getLocale();
  const { login, common } = messages[locale];
  const oauthFailed = (await searchParams).error === 'oauth';
  return (
    <>
      <SiteHeader locale={locale} homeHref={APP_ROUTES.root} />
      <Box
        component="main"
        sx={{
          flex: 1,
          display: 'grid',
          gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: 'minmax(0, 1fr) minmax(0, 1fr)' },
          bgcolor: 'background.paper',
        }}
      >
        <Box
          sx={{
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'center',
            justifySelf: { md: 'end' },
            width: '100%',
            maxWidth: { md: 600 },
            px: { xs: 2, sm: 3, md: 6 },
            pl: { md: 3 },
            py: { xs: 6, md: 8 },
          }}
        >
          <Typography sx={{ color: 'primary.main', fontWeight: 700 }}>{login.tagline}</Typography>
          <Typography
            component="h1"
            variant="h1"
            sx={{
              mt: 1.5,
              fontSize:
                locale === 'ja'
                  ? { xs: 'clamp(2.25rem, 11.5vw, 3.25rem)', md: 'clamp(3rem, 4.6vw, 4.25rem)' }
                  : { xs: '2.25rem', md: 'clamp(2.5rem, 3.6vw, 3.25rem)' },
              textWrap: 'balance',
              lineHeight: locale === 'ja' ? 1.25 : 1.1,
              letterSpacing: '-.02em',
              wordBreak: 'keep-all',
              overflowWrap: 'anywhere',
            }}
          >
            {login.headline}
            <wbr />
            {login.headlineHighlight}
          </Typography>
          <Typography
            sx={{ mt: 3, mb: 4, maxWidth: '32em', fontSize: '1.0625rem', lineHeight: 1.9 }}
          >
            {login.description}
          </Typography>
          <LoginButton label={login.signIn} oauthFailed={oauthFailed} />
          <Typography variant="body2" color="text.secondary" sx={{ mt: 2, maxWidth: '40em' }}>
            {login.agreement}
          </Typography>
          <Box sx={{ mt: 4, pt: 3, borderTop: '1px solid', borderColor: 'divider' }}>
            <Typography variant="body2" sx={{ fontWeight: 700 }}>
              {common.calendarPermissionTitle}
            </Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5, maxWidth: '40em' }}>
              {common.calendarPermissionNotice}
            </Typography>
          </Box>
          <Stack component="footer" direction="row" spacing={3} sx={{ mt: 3 }}>
            <Link component={NextLink} href={APP_ROUTES.terms} variant="body2">
              {common.terms}
            </Link>
            <Link component={NextLink} href={APP_ROUTES.privacy} variant="body2">
              {common.privacy}
            </Link>
          </Stack>
        </Box>
        <Box
          sx={{
            display: 'grid',
            alignItems: 'center',
            px: { xs: 2, sm: 3, md: 6 },
            py: { xs: 5, md: 8 },
            bgcolor: 'primary.main',
          }}
        >
          <WeekProgram locale={locale} />
        </Box>
      </Box>
    </>
  );
}
