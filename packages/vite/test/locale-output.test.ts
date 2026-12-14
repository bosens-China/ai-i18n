import { describe, expect, it } from 'vitest';
import type { ResolvedConfig } from 'vite';
import { injectBuiltLocaleHints } from '../src/locale/loading';
import { planLocaleOutput } from '../src/locale/output';
import { localePacketFile, localePacketUrl } from '../src/runtime/packet-path';
import { fillRuntimePlan } from '../src/locale/runtime-code';
import type { PreparedRepository } from '../src/store/repository-store';
import type { NormalizedAiI18nOptions } from '../src/state/project-state';

function createPrepared(messages: Record<string, string>): PreparedRepository {
  return {
    files: [],
    catalog: {
      sourceLang: 'zh-CN',
      locales: ['zh-CN', 'en-US'],
      messages: [
        { key: 'home', source: 'home', files: ['main.ts'] },
        { key: 'save', source: 'save', files: ['lazy.ts'] },
      ],
    },
    translations: new Map([['en-US', messages]]),
  };
}

describe('locale packet content hashing', () => {
  it('computes deterministic 8-char hashes and preserves nested group paths', () => {
    const fileGroups = new Map([
      ['main.ts', 'common'],
      ['lazy.ts', 'async/page'],
    ]);
    const first = planLocaleOutput(
      createPrepared({ save: 'Save', home: 'Home' }),
      fileGroups,
      {},
    );
    const reordered = planLocaleOutput(
      createPrepared({ home: 'Home', save: 'Save' }),
      fileGroups,
      {},
    );
    const commonHash = first.hashes['en-US']!.common!;
    const lazyHash = first.hashes['en-US']!['async/page']!;

    expect(commonHash).toMatch(/^[0-9a-f]{8}$/);
    expect(lazyHash).toMatch(/^[0-9a-f]{8}$/);
    expect(reordered.hashes).toEqual(first.hashes);
    expect([...first.assets.keys()].sort()).toEqual([
      `locales/en-US/async/page.${lazyHash}.json`,
      `locales/en-US/common.${commonHash}.json`,
    ]);

    // 仅改动异步分包译文时，common 哈希保持不变，异步分包哈希更新。
    const updatedLazy = planLocaleOutput(
      createPrepared({ home: 'Home', save: 'Commit' }),
      fileGroups,
      {},
    );
    expect(updatedLazy.hashes['en-US']!.common).toBe(commonHash);
    expect(updatedLazy.hashes['en-US']!['async/page']).not.toBe(lazyHash);
  });

  it('encodes custom locales consistently for hashed files and URLs', () => {
    expect(localePacketFile('中文', 'async/page', 'a1b2c3d4')).toBe(
      '%E4%B8%AD%E6%96%87/async/page.a1b2c3d4.json',
    );
    expect(localePacketUrl('中文', 'async/page', 'a1b2c3d4')).toBe(
      '%25E4%25B8%25AD%25E6%2596%2587/async/page.a1b2c3d4.json',
    );
  });

  it('embeds groups and hashes in runtime plan placeholders', () => {
    const expectedPlan = {
      groups: { 'en-US': { 'lazy.ts': ['async/lazy'] } },
      hashes: {
        'en-US': { common: '11111111', 'async/lazy': '22222222' },
      },
    };
    const filled = fillRuntimePlan(
      `const p = JSON.parse("__AI_I18N_LOCALE_PLAN__"); const b = "__AI_I18N_LOCALE_BASE__";`,
      'assets/nested/runtime.js',
      expectedPlan,
    );
    expect(filled?.code).toContain(
      `JSON.parse(${JSON.stringify(JSON.stringify(expectedPlan))})`,
    );
    expect(filled?.code).toContain(
      'new URL("../../locales/", import.meta.url).href',
    );
    expect(filled?.map).toMatchObject({ version: 3 });
  });

  it.each([
    {
      base: '/',
      htmlFile: 'index.html',
      enHref: '/locales/en-US/common.aaaaaaaa.json',
      jaHref: '/locales/ja-JP/common.bbbbbbbb.json',
    },
    {
      base: './',
      htmlFile: 'index.html',
      enHref: './locales/en-US/common.aaaaaaaa.json',
      jaHref: './locales/ja-JP/common.bbbbbbbb.json',
    },
    {
      base: './',
      htmlFile: 'pages/about/index.html',
      enHref: '../../locales/en-US/common.aaaaaaaa.json',
      jaHref: '../../locales/ja-JP/common.bbbbbbbb.json',
    },
    {
      base: '/app/',
      htmlFile: 'index.html',
      enHref: '/app/locales/en-US/common.aaaaaaaa.json',
      jaHref: '/app/locales/ja-JP/common.bbbbbbbb.json',
    },
  ])(
    'injects hashed preload and prefetch hints for base=$base ($htmlFile)',
    ({ base, htmlFile, enHref, jaHref }) => {
      const htmlAsset = {
        type: 'asset' as const,
        fileName: htmlFile,
        source: '<html><head></head><body></body></html>',
      };
      const options: NormalizedAiI18nOptions = {
        sourceLang: 'zh-CN',
        defaultLang: 'zh-CN',
        locales: [
          { value: 'zh-CN', label: '中文' },
          { value: 'en-US', label: 'English' },
          { value: 'ja-JP', label: '日本語' },
        ],
        persist: { key: 'ai-i18n:lang' },
        loading: { preload: ['en-US'], prefetch: ['ja-JP'] },
      };
      injectBuiltLocaleHints(
        { [htmlFile]: htmlAsset } as unknown as Parameters<
          typeof injectBuiltLocaleHints
        >[0],
        { base } as ResolvedConfig,
        options,
        {
          'en-US': { common: 'aaaaaaaa' },
          'ja-JP': { common: 'bbbbbbbb' },
        },
      );
      expect(htmlAsset.source).toContain(
        `<link rel="preload" as="fetch" crossorigin href="${enHref}" data-ai-i18n-locale="en-US">`,
      );
      expect(htmlAsset.source).toContain(
        `<link rel="prefetch" as="fetch" crossorigin href="${jaHref}" data-ai-i18n-locale="ja-JP">`,
      );
    },
  );
});
