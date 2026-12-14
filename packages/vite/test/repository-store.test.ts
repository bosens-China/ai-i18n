import path from 'node:path';
import os from 'node:os';
import fs from 'node:fs/promises';
import { expect, test, vi } from 'vitest';
import { RepositoryStore } from '../src/store/repository-store';
import { readLocale, writeLocale } from '../src/store/manual-translations';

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
