import { describe, expect, it } from 'vitest';
import {
  LEGAL_CONTACT_EMAIL,
  LEGAL_EFFECTIVE_DATE,
  LEGAL_LAST_UPDATED_DATE,
  LEGAL_OPERATOR,
  legalDocuments,
  type LegalSectionContent,
} from './legal-content';

const termsSections: readonly LegalSectionContent[] = legalDocuments.ja.terms;
const privacySections: readonly LegalSectionContent[] = legalDocuments.ja.privacy;

const contentOf = (sections: ReadonlyArray<{ content: string }>) =>
  sections.map((section) => section.content).join('\n');

describe('formal legal content', () => {
  it.each(['terms', 'privacy'] as const)(
    'keeps the %s translations aligned in order and preserves their link destinations',
    (document) => {
      const japanese: readonly LegalSectionContent[] = legalDocuments.ja[document];
      const english: readonly LegalSectionContent[] = legalDocuments.en[document];
      expect(japanese).toHaveLength(12);
      expect(english).toHaveLength(japanese.length);
      for (const [index, section] of english.entries()) {
        expect(section.title).toMatch(new RegExp(`^${index + 1}\\. \\S`));
        expect(section.content.trim()).not.toBe('');
        expect(section.content).not.toMatch(/[\u3040-\u30ff\u3400-\u9fff]/u);
        expect(section.link?.href).toBe(japanese[index]?.link?.href);
        if (section.link) expect(section.link.label.trim()).not.toBe('');
      }
      expect(contentOf(english)).toContain(LEGAL_CONTACT_EMAIL);
    },
  );

  it('identifies the operator, contact address and effective date', () => {
    expect(LEGAL_OPERATOR).toBe('推しスケジュール運営者');
    expect(LEGAL_CONTACT_EMAIL).toBe('oshi.schedule@gmail.com');
    expect(LEGAL_EFFECTIVE_DATE).toBe('2026-08-30');
    expect(LEGAL_LAST_UPDATED_DATE).toBe('2026-10-21');
    expect(contentOf(termsSections)).toContain(LEGAL_CONTACT_EMAIL);
    expect(contentOf(privacySections)).toContain(LEGAL_CONTACT_EMAIL);
  });

  it('states Google data limits and does not retain demo copy', () => {
    const privacy = contentOf(privacySections);
    expect(privacy).toContain('作成・更新・削除');
    expect(privacy).toContain('既存のカレンダー一覧');
    expect(privacy).toContain('広告のために利用・共有せず');
    expect(privacy).toContain('販売せず');
    expect(privacy).toContain('AIモデルの学習にも利用しません');
    expect(privacy).toContain('Limited Use');
    expect(privacySections.find((section) => section.title.startsWith('10.'))?.link?.href).toBe(
      'https://developers.google.com/terms/api-services-user-data-policy',
    );
    expect(termsSections.find((section) => section.title.startsWith('5.'))?.link?.href).toBe(
      'https://www.youtube.com/t/terms',
    );
    expect(privacySections.find((section) => section.title.startsWith('3.'))?.link?.href).toBe(
      'https://www.google.com/policies/privacy',
    );
    expect(privacySections.find((section) => section.title.startsWith('11.'))?.link?.href).toBe(
      'https://myaccount.google.com/connections?filters=3,4&hl=en',
    );

    for (const content of [contentOf(termsSections), privacy]) {
      expect(content).not.toMatch(/開発・動作確認用|本番公開前に記載|未定/);
    }
  });

  it('documents the implemented retention and deletion behavior', () => {
    const privacy = contentOf(privacySections);
    expect(privacy).toContain('90日');
    expect(privacy).toContain('完了から30日');
    expect(privacy).toContain('原則1日1回');
    expect(privacy).toContain('7日後に削除対象');
    expect(privacy).toContain('Supabase Authの認証データはこのアプリ独自バックアップの対象外');
    expect(privacy).toContain('IaC上30日保持');
    expect(privacy).toContain('法令上保持が必要な情報');
  });

  it('preserves the review language and retention exceptions in English', () => {
    const { terms, privacy } = legalDocuments.en;
    expect(terms[2].content).toContain('create, update, and delete the dedicated calendar');
    expect(terms[4].content).toContain('agree to also be bound by the YouTube Terms of Service');
    expect(privacy[2].content).toContain('sharing settings, event lists, or free/busy information');
    expect(privacy[4].content).toContain('more than 90 days');
    expect(privacy[4].content).toContain('including the channel ID');
    expect(privacy[4].content).toContain('more than 22 days old');
    expect(privacy[4].content).toContain('Incidents may delay deletion');
    expect(privacy[6].content).toContain('30 days (14 days in staging)');
    expect(privacy[5].content).toContain('more than 30 days');
    expect(privacy[5].content).toContain('eligible for deletion 7 days after creation');
    expect(privacy[5].content).toContain('asynchronous processing may delay actual deletion');
    expect(privacy[5].content).toContain('excluded from these app-managed backups');
    expect(privacy[8].content).toContain(
      'not used or shared for advertising, sold, or used to train AI models',
    );
    expect(privacy[9].content).toContain('including the Limited Use requirements');
    expect(privacy[10].content).toContain('including past events');
    expect(privacy[10].content).toContain('These actions do not affect data on YouTube');
  });

  it('states the approved Japan-only, free-service, and jurisdiction terms', () => {
    const terms = contentOf(termsSections);
    const privacy = contentOf(privacySections);
    expect(terms).toContain('日本国内の利用者向け');
    expect(terms).toContain('現時点では無料');
    expect(terms).toContain('将来有料機能を追加する場合があります');
    expect(terms).toContain('料金、支払条件');
    expect(terms).toContain('日本法');
    expect(terms).toContain('東京地方裁判所');
    expect(terms).toContain('13歳未満の方は利用できません');
    expect(privacy).toContain('日本国内の利用者向け');
  });
});
