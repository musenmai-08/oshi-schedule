import { Box, Container } from '@mui/material';
import Link from 'next/link';
import type { ReactNode } from 'react';
import type { Locale } from '@/lib/locale';
import { messages } from '@/lib/messages';
import { Brand } from './brand';
import { LanguageSwitch } from './language-switch';

export function SiteHeader({
  locale,
  homeHref,
  children,
}: {
  locale: Locale;
  homeHref: string;
  children?: ReactNode;
}) {
  return (
    <Box
      component="header"
      sx={{
        position: 'sticky',
        top: 0,
        zIndex: 'appBar',
        bgcolor: 'background.paper',
        borderBottom: '1px solid',
        borderColor: 'divider',
      }}
    >
      <Container
        maxWidth="lg"
        sx={{ display: 'flex', alignItems: 'center', gap: { xs: 0, sm: 1.5 }, height: 64 }}
      >
        <Link href={homeHref} style={{ display: 'flex' }}>
          <Brand name={messages[locale].common.appName} />
        </Link>
        <Box sx={{ flex: 1 }} />
        {children}
        <LanguageSwitch locale={locale} />
      </Container>
    </Box>
  );
}
