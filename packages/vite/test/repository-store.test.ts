import path from 'node:path';
import os from 'node:os';
import fs from 'node:fs/promises';
import { expect, test, vi } from 'vitest';
import { RepositoryStore } from '../src/store/repository-store';
import {
  readLocale,
  withLocaleWriteLock,
  writeLocale,
} from '../src/store/manual-translations';
import { writeProtocolJson } from '../src/store/file-store-io';
import { localePath } from '../src/store/file-store-paths';

test('filters both layers before requesting each target and reuses persisted results', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'ai-i18n-adapter-'));
  try {
    const store = new RepositoryStore(root);
    await writeLocale(store.directory, 'en', { Save: 'saved' });
    await writeLocale(
      store.directory,
      'en',
      { Save: 'manual', Cancel: '' },
      true,
    );
    const files = [
      {
        version: 1 as const,
        source: 'page.ts',
        messages: ['Save', 'Save#git', 'Cancel'].map((id) => ({
          id,
          source: id.split('#')[0]!,
          ...(id.includes('#') ? { comment: 'git' } : {}),
          locations: [{ line: 1, column: 0 }],
        })),
      },
    ];
    const adapter = vi.fn(async () => ({ en: { 'Save#git': 'commit' } }));
    const prepared = await store.prepare(files, 'src', ['src', 'en'], adapter);
    expect(adapter).toHaveBeenCalledWith({
      sourceLang: 'src',
      locales: ['en'],
      messages: [
        { key: 'Save#git', source: 'Save', comment: 'git', files: ['page.ts'] },
      ],
    });
    expect(prepared.translations.get('en')).toEqual({
      Save: 'manual',
      'Save#git': 'commit',
      Cancel: '',
    });
    expect(await readLocale(store.directory, 'en')).toEqual({
      Save: 'saved',
      'Save#git': 'commit',
    });
    await store.prepare(files, 'src', ['src', 'en'], adapter);
    expect(adapter).toHaveBeenCalledOnce();
  } finally {
    await fs.rm(root, { recursive: true, force: true });
  }
});

test('withLocaleWriteLock serializes concurrent updates without losing keys', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'ai-i18n-lock-'));
  try {
    const directory = path.join(root, 'i18n');
    await Promise.all([
      withLocaleWriteLock(directory, 'en', async () => {
        const current = await readLocale(directory, 'en');
        await new Promise((resolve) => setTimeout(resolve, 25));
        await writeLocale(directory, 'en', { ...current, a: 'A' }, false, {
          validated: true,
        });
      }),
      withLocaleWriteLock(directory, 'en', async () => {
        const current = await readLocale(directory, 'en');
        await writeLocale(directory, 'en', { ...current, b: 'B' }, false, {
          validated: true,
        });
      }),
    ]);
    expect(await readLocale(directory, 'en')).toEqual({ a: 'A', b: 'B' });
  } finally {
    await fs.rm(root, { recursive: true, force: true });
  }
});

test('RepositoryStore.prepare skips locking and writing when adapter returns no new entries', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'ai-i18n-empty-'));
  try {
    const store = new RepositoryStore(root);
    const files = [
      {
        version: 1 as const,
        source: 'page.ts',
        messages: [
          {
            id: 'Save',
            source: 'Save',
            locations: [{ line: 1, column: 0 }],
          },
        ],
      },
    ];
    const prepared = await store.prepare(
      files,
      'src',
      ['src', 'en'],
      async () => ({
        en: {},
      }),
    );
    expect(prepared.translations.get('en')).toEqual({});
    await expect(
      fs.access(localePath(store.directory, 'en')),
    ).rejects.toMatchObject({
      code: 'ENOENT',
    });
  } finally {
    await fs.rm(root, { recursive: true, force: true });
  }
});

test('writeProtocolJson skips duplicate validation when caller opted in and still skips identical writes', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'ai-i18n-write-'));
  try {
    const file = path.join(root, 'en.json');
    await fs.writeFile(file, '{"a":"1","a":"2"}');
    const written = await writeProtocolJson(
      file,
      { a: '2' },
      { skipValidation: true },
    );
    expect(written).toBeDefined();
    expect(JSON.parse(await fs.readFile(file, 'utf8'))).toEqual({ a: '2' });
    const unchanged = await writeProtocolJson(
      file,
      { a: '2' },
      { skipValidation: true },
    );
    expect(unchanged).toBeUndefined();
  } finally {
    await fs.rm(root, { recursive: true, force: true });
  }
});
