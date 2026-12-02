import { Button, Container, Stack, Typography } from '@mui/material';
import Link from 'next/link';
import { messages } from '@/lib/messages';
import { getLocale } from '@/lib/request-locale';
import { APP_ROUTES } from '@/lib/routes';

export default async function NotFound() {
  const { errors } = messages[await getLocale()];
  return (
    <Container component="main" maxWidth="sm" sx={{ py: 6 }}>
      <Stack spacing={2} alignItems="flex-start">
        <Typography component="h1" variant="h4">
          {errors.notFoundTitle}
        </Typography>
        <Typography>{errors.notFoundDescription}</Typography>
        <Button component={Link} href={APP_ROUTES.root}>
          {errors.backHome}
        </Button>
      </Stack>
    </Container>
  );
}
