import type { Metadata } from 'next';
import './globals.css';
import { Providers } from '@/components/providers';
import { LanguageSwitch } from '@/components/language-switch';
import { getLocale } from '@/lib/request-locale';
import { messages } from '@/lib/messages';

export async function generateMetadata(): Promise<Metadata> {
  const { common, login } = messages[await getLocale()];
  return { title: common.appName, description: login.siteDescription };
}
export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const locale = await getLocale();
  return (
    <html lang={locale}>
      <body>
        <Providers locale={locale}>
          <div className="app-frame">
            <LanguageSwitch locale={locale} />
            {children}
          </div>
        </Providers>
      </body>
    </html>
  );
}
