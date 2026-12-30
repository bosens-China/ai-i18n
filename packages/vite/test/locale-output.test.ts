import { describe, expect, it } from 'vitest';
import type { ResolvedConfig } from 'vite';
import {
  injectBuiltLocaleHints,
  localeFromRequest,
} from '../src/locale/loading';
import { createLocalePackets } from '../src/runtime/packets';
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

  it('escapes HTML attributes, avoids replace $ expansion, and handles malformed locale URIs', () => {
    const htmlAsset = {
      type: 'asset' as const,
      fileName: 'index.html',
      source: '<html><head></head><body></body></html>',
    };
    const weirdLocale = 'en"x$&<y>';
    const options: NormalizedAiI18nOptions = {
      sourceLang: 'zh-CN',
      defaultLang: 'zh-CN',
      locales: [
        { value: 'zh-CN', label: '中文' },
        { value: weirdLocale, label: 'Weird' },
      ],
      persist: { key: 'ai-i18n:lang' },
      loading: { preload: [weirdLocale], prefetch: [] },
    };
    injectBuiltLocaleHints(
      { 'index.html': htmlAsset } as unknown as Parameters<
        typeof injectBuiltLocaleHints
      >[0],
      { base: '/$app/' } as ResolvedConfig,
      options,
      { [weirdLocale]: { common: '12345678' } },
    );
    expect(htmlAsset.source).toContain(
      'data-ai-i18n-locale="en&quot;x$&amp;&lt;y&gt;"',
    );
    expect(htmlAsset.source).not.toContain('</head><y>');
    expect(localeFromRequest('/@ai-i18n/locale/%E0%A4%A.js')).toBeUndefined();
    expect(localeFromRequest('virtual:ai-i18n/locale/%')).toBeUndefined();
  });

  it('prevents out-of-order packet loads from overwriting newer cache entries', async () => {
    const resolvers = new Map<
      string,
      (value: Record<string, string>) => void
    >();
    const originalFetch = globalThis.fetch;
    globalThis.fetch = (async (url: string) =>
      new Promise<Response>((resolve) => {
        resolvers.set(url, (payload) =>
          resolve(new Response(JSON.stringify(payload), { status: 200 })),
        );
      })) as typeof fetch;
    try {
      const packets = createLocalePackets(
        {
          groups: { 'en-US': { 'a.ts': ['async/a'], 'b.ts': ['async/b'] } },
          hashes: {
            'en-US': {
              common: '11111111',
              'async/a': '22222222',
              'async/b': '33333333',
            },
          },
        },
        '/locales/',
      );
      packets.activate('a.ts');
      const loadA = packets.load('en-US');
      packets.activate('b.ts');
      const loadAB = packets.load('en-US');
      resolvers.get('/locales/en-US/common.11111111.json')!({ c: 'C' });
      resolvers.get('/locales/en-US/async/b.33333333.json')!({ b: 'B' });
      // 先完成后发起的大集合，再完成先发起的小集合。
      await new Promise((resolve) => setTimeout(resolve, 0));
      resolvers.get('/locales/en-US/async/a.22222222.json')!({ a: 'A' });
      const [first, second] = await Promise.all([loadA, loadAB]);
      expect(first).toEqual({ c: 'C', a: 'A' });
      expect(second).toEqual({ c: 'C', a: 'A', b: 'B' });
      // 缓存必须仍为最新的 {common, a, b} 集合，直接同步命中。
      expect(packets.load('en-US')).toEqual({ c: 'C', a: 'A', b: 'B' });
    } finally {
      globalThis.fetch = originalFetch;
    }
  });
});
