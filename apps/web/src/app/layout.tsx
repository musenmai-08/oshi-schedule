import type { Metadata } from 'next';
import { M_PLUS_2 } from 'next/font/google';
import './globals.css';
import { Providers } from '@/components/providers';
import { getLocale } from '@/lib/request-locale';
import { messages } from '@/lib/messages';

const mPlus2 = M_PLUS_2({
  subsets: ['latin'],
  weight: 'variable',
  display: 'swap',
  variable: '--font-m-plus-2',
});

export async function generateMetadata(): Promise<Metadata> {
  const { common, login } = messages[await getLocale()];
  return { title: common.appName, description: login.siteDescription };
}
export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const locale = await getLocale();
  return (
    <html lang={locale} className={mPlus2.variable}>
      <body>
        <Providers locale={locale}>
          <div className="app-frame">{children}</div>
        </Providers>
      </body>
    </html>
  );
}
