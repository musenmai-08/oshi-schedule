import { Button } from '@mui/material';
import Link from 'next/link';
import { StatusPage } from '@/components/status-page';
import { messages } from '@/lib/messages';
import { getLocale } from '@/lib/request-locale';
import { APP_ROUTES } from '@/lib/routes';

export default async function NotFound() {
  const locale = await getLocale();
  const { errors } = messages[locale];
  return (
    <StatusPage
      locale={locale}
      title={errors.notFoundTitle}
      message={errors.notFoundDescription}
      action={
        <Button component={Link} href={APP_ROUTES.root} variant="contained">
          {errors.backHome}
        </Button>
      }
    />
  );
}
