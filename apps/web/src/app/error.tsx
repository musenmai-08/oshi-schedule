'use client';

import { Button } from '@mui/material';
import { useLocale } from '@/components/providers';
import { StatusPage } from '@/components/status-page';
import { messages } from '@/lib/messages';

export default function AppError({ reset }: { reset: () => void }) {
  const locale = useLocale();
  const { common, errors } = messages[locale];
  return (
    <StatusPage
      locale={locale}
      title={errors.unexpectedTitle}
      message={errors.unexpected}
      alert
      action={
        <Button variant="contained" onClick={reset}>
          {common.retry}
        </Button>
      }
    />
  );
}
