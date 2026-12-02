import { expect, it } from 'vitest';
import { normalizeOptions } from '../src/plugin-utils';

it('provides default languages, persistence and loading hints', () => {
  const options = normalizeOptions({});
  expect(options).toMatchObject({
    sourceLang: 'zh-CN',
    defaultLang: 'zh-CN',
    locales: [
      { value: 'zh-CN', label: '中文' },
      { value: 'en-US', label: 'English' },
    ],
    persist: { key: 'ai-i18n:lang' },
    loading: { preload: [], prefetch: [] },
  });
  expect(normalizeOptions({ sourceLang: 'de', persist: false })).toMatchObject({
    locales: [{ value: 'de', label: 'de' }],
  });
  expect(
    normalizeOptions({ sourceLang: 'de', persist: false }).persist,
  ).toBeUndefined();
  expect(
    normalizeOptions({ defaultLang: 'en-US', loading: {} }).loading?.preload,
  ).toEqual(['en-US']);
});
