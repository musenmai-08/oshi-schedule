import { Button, Stack } from '@mui/material';
import { setLocale } from '@/lib/locale-actions';
import type { Locale } from '@/lib/locale';
import { languageNames, messages } from '@/lib/messages';

export function LanguageSwitch({ locale }: { locale: Locale }) {
  return (
    <form action={setLocale}>
      <Stack
        direction="row"
        justifyContent="flex-end"
        role="group"
        aria-label={messages[locale].common.language}
        sx={{ px: 2, bgcolor: 'background.paper', borderBottom: '1px solid #f0e6eb' }}
      >
        {(Object.keys(languageNames) as Locale[]).map((language) => (
          <Button
            key={language}
            type="submit"
            name="locale"
            value={language}
            lang={language}
            aria-pressed={locale === language}
            color={locale === language ? 'primary' : 'inherit'}
            size="small"
          >
            {languageNames[language]}
          </Button>
        ))}
      </Stack>
    </form>
  );
}
