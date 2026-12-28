import { Box, Typography } from '@mui/material';
import { COLORS, OSHI_COLORS } from '@/lib/design-tokens';

export function Brand({ name }: { name: string }) {
  return (
    <Box
      component="span"
      sx={{ display: 'inline-flex', alignItems: 'center', gap: { xs: 1, sm: 1.25 } }}
    >
      <svg width="30" height="30" viewBox="0 0 32 32" aria-hidden="true" style={{ flexShrink: 0 }}>
        <rect width="32" height="32" rx="8" fill={COLORS.cobalt} />
        <g strokeWidth="4.5" strokeLinecap="round">
          <path d="M12.6 22 8.6 11" stroke={OSHI_COLORS[0]} />
          <path d="M16 22V8" stroke={OSHI_COLORS[1]} />
          <path d="m19.4 22 4-11" stroke={OSHI_COLORS[2]} />
        </g>
      </svg>
      <Typography
        component="span"
        sx={{ fontWeight: 800, fontSize: { xs: '.875rem', sm: '1.05rem' }, whiteSpace: 'nowrap' }}
      >
        {name}
      </Typography>
    </Box>
  );
}
