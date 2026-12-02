import { describe, expect, it } from 'vitest';
import { resolveLocale } from './locale';

describe('resolveLocale', () => {
  it('defaults to Japanese and only accepts supported locales', () => {
    expect(resolveLocale(undefined)).toBe('ja');
    expect(resolveLocale('ja')).toBe('ja');
    expect(resolveLocale('en')).toBe('en');
    expect(resolveLocale('invalid')).toBe('ja');
  });
});
