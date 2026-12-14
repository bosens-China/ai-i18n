import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { expect, it } from 'vitest';
import { RepositoryStore } from '../src/store/repository-store.js';
import { readLocale, writeLocale } from '../src/store/manual-translations.js';

it.each(['constructor', 'toString', '__proto__'])(
  'preserves the message key %s in manual and generated locales',
  async (key) => {
    const root = await fs.mkdtemp(path.join(os.tmpdir(), 'ai-i18n-key-'));
    try {
      const directory = path.join(root, 'i18n');
      const manual = Object.fromEntries([[key, 'Translated']]);
      await writeLocale(directory, 'en-US', manual, true);
      expect(
        Object.hasOwn(await readLocale(directory, 'en-US', true), key),
      ).toBe(true);
      const store = new RepositoryStore(root);
      const prepared = await store.prepare(
        [
          {
            version: 1,
            source: 'src/a.ts',
            messages: [
              { id: key, source: key, locations: [{ line: 1, column: 0 }] },
            ],
          },
        ],
        'zh-CN',
        ['zh-CN', 'en-US'],
      );
      const output = prepared.translations.get('en-US')!;
      expect(Object.hasOwn(output, key)).toBe(true);
      expect(output[key]).toBe('Translated');
      expect(Object.prototype).not.toHaveProperty('translations');
    } finally {
      await fs.rm(root, { recursive: true, force: true });
    }
  },
);
