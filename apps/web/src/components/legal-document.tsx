import ArrowBackRoundedIcon from '@mui/icons-material/ArrowBackRounded';
import { Box, Button, Container, Link as MuiLink, Typography } from '@mui/material';
import Link from 'next/link';
import { APP_ROUTES } from '@/lib/routes';
import type { Locale } from '@/lib/locale';
import { messages } from '@/lib/messages';
import {
  LEGAL_EFFECTIVE_DATE,
  LEGAL_LAST_UPDATED_DATE,
  type LegalSectionContent,
} from '@/lib/legal-content';
import { SiteHeader } from './site-header';

export function LegalDocument({
  locale,
  title,
  sections,
}: {
  locale: Locale;
  title: string;
  sections: readonly LegalSectionContent[];
}) {
  const { legal } = messages[locale];
  const dates = new Intl.DateTimeFormat(locale, { dateStyle: 'long', timeZone: 'UTC' });
  return (
    <>
      <SiteHeader locale={locale} homeHref={APP_ROUTES.root} />
      <Box component="main" sx={{ flex: 1, bgcolor: 'background.paper' }}>
        <Container maxWidth="lg" sx={{ pt: { xs: 3, md: 5 }, pb: { xs: 8, md: 12 } }}>
          <Button
            component={Link}
            href={APP_ROUTES.root}
            startIcon={<ArrowBackRoundedIcon />}
            sx={{ ml: -1.5, px: 1.5 }}
          >
            {legal.back}
          </Button>
          <Box
            sx={{
              mt: { xs: 3, md: 5 },
              display: 'grid',
              gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: 'minmax(0, 1fr) 280px' },
              gap: { md: 10 },
            }}
          >
            <Box component="article" lang={locale} sx={{ maxWidth: '44em' }}>
              <Typography
                component="h1"
                variant="h1"
                sx={{ fontSize: { xs: '1.75rem', md: '2.5rem' } }}
              >
                {title}
              </Typography>
              <Typography variant="body2" color="text.secondary" sx={{ mt: 1.5 }}>
                {legal.dates(
                  dates.format(new Date(LEGAL_EFFECTIVE_DATE)),
                  dates.format(new Date(LEGAL_LAST_UPDATED_DATE)),
                )}
              </Typography>
              {sections.map((section, index) => (
                <Box
                  component="section"
                  id={`section-${index + 1}`}
                  key={section.title}
                  sx={{ mt: 5, scrollMarginTop: 88 }}
                >
                  <Typography component="h2" variant="h2">
                    {section.title}
                  </Typography>
                  <Typography component="div" sx={{ mt: 1, lineHeight: 2 }}>
                    {section.content}
                  </Typography>
                  {section.link && (
                    <MuiLink
                      href={section.link.href}
                      target="_blank"
                      rel="noreferrer"
                      sx={{ display: 'inline-block', mt: 1 }}
                    >
                      {section.link.label}
                    </MuiLink>
                  )}
                </Box>
              ))}
            </Box>
            <Box
              component="nav"
              aria-label={legal.contents}
              sx={{
                display: { xs: 'none', md: 'block' },
                position: 'sticky',
                top: 96,
                alignSelf: 'start',
                maxHeight: 'calc(100dvh - 120px)',
                overflowY: 'auto',
              }}
            >
              <Typography variant="body2" sx={{ fontWeight: 700, mb: 1 }}>
                {legal.contents}
              </Typography>
              {sections.map((section, index) => (
                <MuiLink
                  key={section.title}
                  href={`#section-${index + 1}`}
                  underline="hover"
                  variant="body2"
                  color="text.secondary"
                  sx={{ display: 'block', py: 0.5, '&:hover': { color: 'primary.main' } }}
                >
                  {section.title}
                </MuiLink>
              ))}
            </Box>
          </Box>
        </Container>
      </Box>
    </>
  );
}
