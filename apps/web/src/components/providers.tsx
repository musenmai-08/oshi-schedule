'use client';
import { CssBaseline, ThemeProvider, createTheme } from '@mui/material';
import { AppRouterCacheProvider } from '@mui/material-nextjs/v15-appRouter';
import { createContext, useContext, type ReactNode } from 'react';
import { COLORS } from '@/lib/design-tokens';
import type { Locale } from '@/lib/locale';

const LocaleContext = createContext<Locale>('ja');

export const useLocale = () => useContext(LocaleContext);

const theme = createTheme({
  palette: {
    primary: { main: COLORS.cobalt, dark: COLORS.cobaltDark, contrastText: '#fff' },
    error: { main: '#C4264B' },
    background: { default: COLORS.ground, paper: COLORS.paper },
    text: { primary: COLORS.ink, secondary: COLORS.inkSoft },
    divider: COLORS.line,
  },
  shape: { borderRadius: 10 },
  typography: {
    fontFamily: 'var(--font-m-plus-2), "Hiragino Sans", "Yu Gothic", system-ui, sans-serif',
    h1: { fontWeight: 800, lineHeight: 1.25, fontFeatureSettings: '"palt"' },
    h2: { fontSize: '1.25rem', fontWeight: 700, lineHeight: 1.5, fontFeatureSettings: '"palt"' },
    h3: { fontSize: '1.0625rem', fontWeight: 700, lineHeight: 1.5 },
    body1: { lineHeight: 1.75 },
    body2: { lineHeight: 1.7 },
    button: { fontWeight: 700, textTransform: 'none' },
  },
  components: {
    MuiButton: {
      defaultProps: { disableElevation: true },
      styleOverrides: { root: { minHeight: 44, paddingInline: 18 }, sizeSmall: { minHeight: 36 } },
    },
    MuiIconButton: { styleOverrides: { root: { borderRadius: 10, width: 44, height: 44 } } },
    MuiPaper: { defaultProps: { elevation: 0 } },
    MuiAlert: { styleOverrides: { root: { alignItems: 'center' } } },
    MuiDialog: {
      styleOverrides: {
        paper: { borderRadius: 16, boxShadow: '0 24px 64px rgba(19, 26, 58, .24)' },
      },
    },
    MuiDialogTitle: {
      styleOverrides: { root: { padding: '28px 28px 12px', fontSize: '1.25rem', fontWeight: 700 } },
    },
    MuiDialogContent: { styleOverrides: { root: { padding: '0 28px 8px' } } },
    MuiDialogActions: { styleOverrides: { root: { padding: '20px 28px 28px' } } },
    MuiBackdrop: {
      styleOverrides: {
        root: { '&:not(.MuiBackdrop-invisible)': { backgroundColor: 'rgba(19, 26, 58, .48)' } },
      },
    },
    MuiTooltip: {
      styleOverrides: { tooltip: { backgroundColor: COLORS.ink, fontSize: '.75rem' } },
    },
    MuiSnackbarContent: { styleOverrides: { root: { backgroundColor: COLORS.ink } } },
  },
});
export function Providers({ children, locale }: { children: ReactNode; locale: Locale }) {
  return (
    <AppRouterCacheProvider>
      <ThemeProvider theme={theme}>
        <CssBaseline />
        <LocaleContext.Provider value={locale}>{children}</LocaleContext.Provider>
      </ThemeProvider>
    </AppRouterCacheProvider>
  );
}
