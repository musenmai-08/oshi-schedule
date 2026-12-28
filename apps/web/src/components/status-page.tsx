import { Box, Container, Typography } from '@mui/material';
import type { ReactNode } from 'react';
import type { Locale } from '@/lib/locale';
import { APP_ROUTES } from '@/lib/routes';
import { SiteHeader } from './site-header';

/** 404と予期しないエラーに共通する、案内と次の操作だけの画面。 */
export function StatusPage({
  locale,
  title,
  message,
  alert = false,
  action,
}: {
  locale: Locale;
  title: string;
  message: string;
  alert?: boolean;
  action: ReactNode;
}) {
  return (
    <>
      <SiteHeader locale={locale} homeHref={APP_ROUTES.root} />
      <Container component="main" maxWidth="lg" sx={{ py: { xs: 8, md: 14 } }}>
        <Typography component="h1" variant="h1" sx={{ fontSize: { xs: '1.75rem', md: '2.5rem' } }}>
          {title}
        </Typography>
        <Typography
          role={alert ? 'alert' : undefined}
          color="text.secondary"
          sx={{ mt: 2, maxWidth: '36em' }}
        >
          {message}
        </Typography>
        <Box sx={{ mt: 4 }}>{action}</Box>
      </Container>
    </>
  );
}
