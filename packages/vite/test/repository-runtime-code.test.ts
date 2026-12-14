import { createI18nRuntime } from '@ai-i18n/core';
import { afterEach, expect, test, vi } from 'vitest';
import { createLocalePackets } from '../src/runtime/packets';

afterEach(() => vi.unstubAllGlobals());

test('a language change waits for a page activated while common is in flight', async () => {
  let resolveCommon!: (response: Response) => void;
  let resolvePage!: (response: Response) => void;
  const get = vi.fn(
    (url: string) =>
      new Promise<Response>((resolve) => {
        if (url.endsWith('/common.11111111.json')) resolveCommon = resolve;
        else resolvePage = resolve;
      }),
  );
  vi.stubGlobal('fetch', get);
  const packets = createLocalePackets(
    {
      groups: { en: { view: ['async/view'] } },
      hashes: { en: { common: '11111111', 'async/view': '22222222' } },
    },
    '/locales/',
  );
  const runtime = createI18nRuntime({
    sourceLang: 'zh',
    defaultLang: 'zh',
    locales: [
      { value: 'zh', label: '中文' },
      { value: 'en', label: 'English' },
    ],
    loadActiveLocale: packets.load,
  });
  const change = runtime.setLang('en');
  packets.activate('view');
  const refresh = runtime.refreshLang();
  resolveCommon(Response.json({}));
  await vi.waitFor(() => expect(get).toHaveBeenCalledTimes(2));
  expect(runtime.getLang()).toBe('zh');
  expect(runtime.getLangLoadState().status).toBe('loading');
  resolvePage(Response.json({ 保存: 'Save' }));
  await change;
  expect(runtime.t('保存')).toBe('Save');
  await refresh;
  expect(get.mock.calls.map(([url]) => url)).toEqual([
    '/locales/en/common.11111111.json',
    '/locales/en/async/view.22222222.json',
  ]);
});

test('activates hashed packets on demand, handles errors, and caches completed requests across switches', async () => {
  const get = vi.fn(async (url: string) =>
    Response.json(
      url.endsWith('common.aaaa1111.json')
        ? { 首页: 'Home' }
        : { 保存: 'Save' },
    ),
  );
  vi.stubGlobal('fetch', get);
  const packets = createLocalePackets(
    {
      groups: { en: { 'page.ts': ['page'] } },
      hashes: { en: { common: 'aaaa1111', page: 'bbbb2222' } },
    },
    '/locales/',
  );
  const runtime = createI18nRuntime({
    sourceLang: 'zh',
    defaultLang: 'zh',
    locales: [
      { value: 'zh', label: '中文' },
      { value: 'en', label: 'English' },
    ],
    loadActiveLocale: packets.load,
  });
  const states: string[] = [];
  runtime.subscribe(() => states.push(runtime.getLangLoadState().status));
  expect(get).not.toHaveBeenCalled();
  await runtime.setLang('en');
  expect(runtime.t('首页')).toBe('Home');
  expect(states).toEqual(['loading', 'idle']);
  packets.activate('page.ts');
  get.mockRejectedValueOnce(Error('offline'));
  await expect(runtime.refreshLang()).rejects.toThrow('offline');
  expect(runtime.getLangLoadState().status).toBe('error');
  await runtime.refreshLang();
  expect(runtime.t('保存', { comment: 'missing' })).toBe('Save');
  expect(runtime.getLangLoadState().status).toBe('idle');
  await runtime.setLang('zh');
  await runtime.setLang('en');
  expect(get.mock.calls.map(([url]) => url)).toEqual([
    '/locales/en/common.aaaa1111.json',
    '/locales/en/page.bbbb2222.json',
    '/locales/en/page.bbbb2222.json',
  ]);
});
