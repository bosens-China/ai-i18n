import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { expect, test } from 'vitest';
import { FileStore } from '../src/file-store.js';
import { ProjectState } from '../src/project-state.js';
import { normalizeOptions } from '../src/plugin-utils.js';
import { createRepositoryReviewService } from '../src/repository-review-service.js';
import { writeLocale } from '../src/manual-translations';

test('review edits manual values by message key without changing generated output', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'ai-i18n-review-'));
  const locales = [
    { value: 'zh-CN', label: '中文' },
    { value: 'en-US', label: 'English' },
  ];
  const state = new ProjectState(
    root,
    normalizeOptions({ sourceLang: 'zh-CN', locales }),
  );
  const store = new FileStore({
    root,
    sourceLang: 'zh-CN',
    locales,
  });
  try {
    const source = 'src/page.ts';
    await store.repository.index.write([
      {
        version: 1,
        source,
        messages: [
          { id: '首页', source: '首页', locations: [{ line: 1, column: 0 }] },
          {
            id: '保存',
            source: '保存',
            locations: [{ line: 2, column: 0 }],
          },
        ],
      },
    ]);
    await writeLocale(store.directory, 'en-US', { 首页: 'Home', 保存: 'Save' });
    const service = createRepositoryReviewService({
      sourceLang: 'zh-CN',
      locales,
      ready: async () => {},
      state: () => state,
      store: () => store,
      runStateTask: (task) => Promise.resolve().then(task),
    });
    const first = await service.snapshot(true);
    expect(first.messages).toHaveLength(2);
    await expect(
      service.setOverride({
        message: { source: '首页' },
        locale: 'en-US',
        location: { line: 1, column: 0 },
        file: source,
        value: 'Home',
      }),
    ).rejects.toMatchObject({ code: 'UNSUPPORTED_SCOPE' });
    await expect(
      service.setOverride({
        message: { source: '首页' },
        locale: 'fr-FR',
        value: 'Accueil',
      }),
    ).rejects.toMatchObject({ code: 'UNKNOWN_LOCALE' });
    await expect(
      service.setOverride({
        message: { source: '未知' },
        locale: 'en-US',
        value: 'Unknown',
      }),
    ).rejects.toMatchObject({ code: 'UNKNOWN_MESSAGE' });
    expect(
      await service.setOverride({
        message: { source: '首页' },
        locale: 'en-US',
        value: 'Start',
      }),
    ).toMatchObject({ changed: true });
    expect(
      await service.setOverride({
        message: { source: '首页' },
        locale: 'en-US',
        value: 'Start',
      }),
    ).toMatchObject({ changed: false });
    expect(
      await service.deleteOverride({
        message: { source: '首页' },
        locale: 'en-US',
      }),
    ).toMatchObject({ changed: true });
    expect(
      await service.deleteOverride({
        message: { source: '首页' },
        locale: 'en-US',
      }),
    ).toMatchObject({ changed: false });
    expect(
      JSON.parse(
        await fs.readFile(
          path.join(root, 'i18n', 'locales', 'en-US.json'),
          'utf8',
        ),
      ),
    ).toMatchObject({ 首页: 'Home' });
  } finally {
    await store.close();
    await fs.rm(root, { recursive: true, force: true });
  }
});
