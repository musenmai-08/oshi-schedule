import { Box, ButtonBase } from '@mui/material';
import { setLocale } from '@/lib/locale-actions';
import type { Locale } from '@/lib/locale';
import { languageNames, messages } from '@/lib/messages';

const shortNames: Record<Locale, string> = { ja: 'JA', en: 'EN' };

export function LanguageSwitch({ locale }: { locale: Locale }) {
  return (
    <form action={setLocale}>
      <Box
        role="group"
        aria-label={messages[locale].common.language}
        sx={{ display: 'flex', p: '3px', borderRadius: '10px', bgcolor: 'background.default' }}
      >
        {(Object.keys(languageNames) as Locale[]).map((language) => (
          <ButtonBase
            key={language}
            type="submit"
            name="locale"
            value={language}
            lang={language}
            aria-label={languageNames[language]}
            aria-pressed={locale === language}
            sx={{
              minWidth: 38,
              height: 34,
              borderRadius: '8px',
              fontSize: '.75rem',
              fontWeight: 700,
              color: 'text.secondary',
              '&:hover': { color: 'text.primary' },
              '&[aria-pressed="true"]': {
                bgcolor: 'background.paper',
                color: 'primary.main',
                boxShadow: '0 1px 3px rgba(19, 26, 58, .14)',
              },
            }}
          >
            {shortNames[language]}
          </ButtonBase>
        ))}
      </Box>
    </form>
  );
}
