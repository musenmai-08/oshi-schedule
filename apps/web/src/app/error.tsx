'use client';

import { Button, Container, Stack, Typography } from '@mui/material';
import { useLocale } from '@/components/providers';
import { messages } from '@/lib/messages';

export default function AppError({ reset }: { reset: () => void }) {
  const { common, errors } = messages[useLocale()];
  return (
    <Container component="main" maxWidth="sm" sx={{ py: 6 }}>
      <Stack spacing={2} alignItems="flex-start">
        <Typography component="h1" variant="h4">
          {errors.unexpectedTitle}
        </Typography>
        <Typography role="alert">{errors.unexpected}</Typography>
        <Button onClick={reset}>{common.retry}</Button>
      </Stack>
    </Container>
  );
}
