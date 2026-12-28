import { Box, Typography } from '@mui/material';
import { COLORS, oshiColor } from '@/lib/design-tokens';
import type { Locale } from '@/lib/locale';
import { messages } from '@/lib/messages';

const FIRST_HOUR = 18;
const LAST_HOUR = 24;
const HOUR_HEIGHT = 56;
/** スマートフォンでは週の後半だけを表示する。 */
const FIRST_MOBILE_DAY = 3;

const STREAMS = [
  { day: 0, start: 21, hours: 1.5, channel: 1, title: 0 },
  { day: 1, start: 20, hours: 1, channel: 0, title: 1 },
  { day: 2, start: 22, hours: 1.5, channel: 2, title: 2 },
  { day: 3, start: 19, hours: 1.5, channel: 1, title: 3 },
  { day: 4, start: 21, hours: 2, channel: 0, title: 2 },
  { day: 5, start: 18.5, hours: 1.5, channel: 2, title: 0 },
  { day: 5, start: 21, hours: 1.5, channel: 1, title: 2 },
  { day: 6, start: 20, hours: 2, channel: 0, title: 4 },
] as const;

const clock = (hour: number) => `${Math.floor(hour)}:${hour % 1 ? '30' : '00'}`;
const top = (hour: number) => (hour - FIRST_HOUR) * HOUR_HEIGHT;

export function WeekProgram({ locale }: { locale: Locale }) {
  const { login } = messages[locale];
  const hours = Array.from({ length: LAST_HOUR - FIRST_HOUR }, (_, index) => FIRST_HOUR + index);
  return (
    <Box component="figure" sx={{ m: 0, width: '100%', maxWidth: 640 }}>
      <Box
        aria-hidden="true"
        sx={{
          bgcolor: 'background.paper',
          color: 'text.primary',
          borderRadius: '16px',
          overflow: 'hidden',
          display: 'grid',
          gridTemplateColumns: {
            xs: '40px repeat(4, minmax(0, 1fr))',
            sm: '48px repeat(7, minmax(0, 1fr))',
          },
        }}
      >
        <Box sx={{ pt: '48px' }}>
          {hours.map((hour) => (
            <Typography
              key={hour}
              sx={{
                height: HOUR_HEIGHT,
                pr: 1,
                textAlign: 'right',
                fontSize: '.6875rem',
                lineHeight: 1,
                color: 'text.secondary',
                fontVariantNumeric: 'tabular-nums',
              }}
            >
              {hour}
            </Typography>
          ))}
        </Box>
        {login.sampleDays.map((day, dayIndex) => (
          <Box
            key={day}
            sx={{ display: { xs: dayIndex < FIRST_MOBILE_DAY ? 'none' : 'block', sm: 'block' } }}
          >
            <Typography
              sx={{
                height: 48,
                display: 'grid',
                placeItems: 'center',
                fontSize: '.8125rem',
                fontWeight: 700,
              }}
            >
              {day}
            </Typography>
            <Box
              sx={{
                position: 'relative',
                height: hours.length * HOUR_HEIGHT,
                borderLeft: `1px solid ${COLORS.line}`,
                backgroundImage: `linear-gradient(${COLORS.line} 1px, transparent 1px)`,
                backgroundSize: `100% ${HOUR_HEIGHT}px`,
              }}
            >
              {STREAMS.map((stream, order) =>
                stream.day === dayIndex ? (
                  <Box
                    key={order}
                    sx={{
                      position: 'absolute',
                      insetInline: '3px',
                      top: top(stream.start) + 3,
                      height: stream.hours * HOUR_HEIGHT - 5,
                      p: '7px 7px 0',
                      borderRadius: '8px',
                      overflow: 'hidden',
                      bgcolor: oshiColor(stream.channel),
                      color: COLORS.ink,
                      animation: 'program-in .5s cubic-bezier(.2, .8, .3, 1) backwards',
                      animationDelay: `${200 + order * 90}ms`,
                    }}
                  >
                    <Typography
                      sx={{
                        fontSize: '.6875rem',
                        lineHeight: 1.2,
                        fontVariantNumeric: 'tabular-nums',
                      }}
                    >
                      {clock(stream.start)}
                    </Typography>
                    <Typography
                      sx={{ mt: '2px', fontSize: '.75rem', fontWeight: 700, lineHeight: 1.3 }}
                    >
                      {login.sampleStreams[stream.title]}
                    </Typography>
                  </Box>
                ) : null,
              )}
            </Box>
          </Box>
        ))}
      </Box>
      <Box component="figcaption" sx={{ mt: 2.5, color: '#fff' }}>
        <Typography sx={{ fontWeight: 700 }}>{login.sampleCalendar}</Typography>
        <Typography variant="body2" sx={{ mt: 0.5, color: '#D5DBFF' }}>
          {login.sampleUpdated}
        </Typography>
      </Box>
    </Box>
  );
}
