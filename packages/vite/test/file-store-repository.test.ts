import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { expect, test } from 'vitest';
import { FileStore } from '../src/store/file-store.js';
import { readLocale } from '../src/store/manual-translations.js';
import { RepositoryStore } from '../src/store/repository-store.js';

test('repository mode does not write extraction or translation data during Dev sync', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'ai-i18n-dev-'));
  try {
    const store = new FileStore({
      root,
      sourceLang: 'zh-CN',
      locales: [
        { value: 'zh-CN', label: '中文' },
        { value: 'en-US', label: 'English' },
      ],
    });
    await expect(fs.access(path.join(root, 'i18n'))).rejects.toMatchObject({
      code: 'ENOENT',
    });
    await expect(
      fs.access(store.repository.index.filename),
    ).rejects.toMatchObject({ code: 'ENOENT' });
    await store.close();
  } finally {
    await fs.rm(root, { recursive: true, force: true });
  }
});

test('devWatchTargets includes i18n directory when locales folder does not yet exist', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'ai-i18n-watch-'));
  try {
    const store = new FileStore({
      root,
      sourceLang: 'zh-CN',
      locales: [
        { value: 'zh-CN', label: '中文' },
        { value: 'en-US', label: 'English' },
      ],
    });
    const localesDir = path.join(store.directory, 'locales');
    expect(store.devWatchTargets()).toEqual([localesDir]);

    await fs.mkdir(store.directory, { recursive: true });
    expect(store.devWatchTargets()).toEqual([store.directory, localesDir]);

    await fs.mkdir(localesDir, { recursive: true });
    expect(store.devWatchTargets()).toEqual([localesDir]);
    await store.close();
  } finally {
    await fs.rm(root, { recursive: true, force: true });
  }
});

test('RepositoryStore.prepare executes multi-locale adapters concurrently and preserves deterministic locale order', async () => {
  const root = await fs.mkdtemp(
    path.join(os.tmpdir(), 'ai-i18n-repo-concurrent-'),
  );
  try {
    const store = new RepositoryStore(root);
    const files = [
      {
        version: 1 as const,
        source: 'main.ts',
        messages: [
          {
            id: '保存',
            source: '保存',
            locations: [{ line: 1, column: 0 }],
          },
        ],
      },
    ];
    const targetLocales = ['en-US', 'ja-JP', 'fr-FR'] as const;
    const expected: Record<string, string> = {
      'en-US': 'Save',
      'ja-JP': '保存',
      'fr-FR': 'Enregistrer',
    };
    let active = 0;
    let maxActive = 0;
    const resolvers = new Map<string, () => void>();
    let markStarted: (() => void) | undefined;
    // 等待全部目标语言并发进入适配器后再释放。
    const startedGate = new Promise<void>((resolve) => {
      markStarted = resolve;
    });

    const preparePromise = store.prepare(
      files,
      'zh-CN',
      ['zh-CN', ...targetLocales],
      async (request) => {
        const locale = request.locales[0]!;
        active++;
        maxActive = Math.max(maxActive, active);
        await new Promise<void>((resolve) => {
          resolvers.set(locale, resolve);
          if (resolvers.size === targetLocales.length) markStarted?.();
        });
        active--;
        return { [locale]: { 保存: expected[locale]! } };
      },
    );

    await startedGate;
    expect(maxActive).toBe(targetLocales.length);
    // 故意按逆序完成各语言请求，验证返回 Map 仍按配置顺序排列。
    for (const locale of [...targetLocales].reverse()) {
      resolvers.get(locale)?.();
      await new Promise((resolve) => setTimeout(resolve, 10));
    }

    const prepared = await preparePromise;
    expect([...prepared.translations.keys()]).toEqual([...targetLocales]);
    for (const locale of targetLocales) {
      expect(prepared.translations.get(locale)).toEqual({
        保存: expected[locale],
      });
      expect(await readLocale(store.directory, locale)).toEqual({
        保存: expected[locale],
      });
    }
  } finally {
    await fs.rm(root, { recursive: true, force: true });
  }
});
