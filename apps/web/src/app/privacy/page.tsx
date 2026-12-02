import type { Metadata } from 'next';
import { LegalDocument } from '@/components/legal-document';
import { legalDocuments } from '@/lib/legal-content';
import { messages } from '@/lib/messages';
import { getLocale } from '@/lib/request-locale';

export async function generateMetadata(): Promise<Metadata> {
  const { common } = messages[await getLocale()];
  return { title: `${common.privacy} | ${common.appName}` };
}

export default async function PrivacyPage() {
  const locale = await getLocale();
  return (
    <LegalDocument
      locale={locale}
      title={messages[locale].common.privacy}
      sections={legalDocuments[locale].privacy}
    />
  );
}
