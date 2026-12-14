import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { expect, test } from 'vitest';
import { FileStore } from '../src/store/file-store.js';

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
