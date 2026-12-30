import { expect, it } from 'vitest';
import { normalizeOptions } from '../src/config/normalize';

it.each([
  ['en-US', 'en-us'],
  ['en-US', 'en-us.MANUAL'],
  ['en-us.Manual', 'en-US'],
])('rejects overlapping locale files for %s and %s', (a, b) => {
  expect(() =>
    normalizeOptions({
      locales: ['zh-CN', a, b].map((value) => ({ value, label: value })),
    }),
  ).toThrow(/file paths/u);
});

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

it('explains that defaultLang is automatically preloaded when placed in loading.prefetch', () => {
  expect(() =>
    normalizeOptions({
      sourceLang: 'zh-CN',
      defaultLang: 'en-US',
      locales: [
        { value: 'zh-CN', label: '中文' },
        { value: 'en-US', label: 'English' },
      ],
      loading: { prefetch: ['en-US'] },
    }),
  ).toThrow(/defaultLang.*preload.*loading\.prefetch/u);
});

it('rejects malformed persist options with clear bilingual errors', () => {
  expect(() => normalizeOptions({ persist: 'my-key' as never })).toThrow(
    /persist.*\{ key: string \}/u,
  );
  expect(() => normalizeOptions({ persist: {} as never })).toThrow(
    /persist.*\{ key: string \}/u,
  );
  expect(() => normalizeOptions({ persist: { key: '   ' } })).toThrow(
    /persist\.key/u,
  );
});
