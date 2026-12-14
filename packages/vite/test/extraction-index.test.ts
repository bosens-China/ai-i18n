import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { expect, test } from 'vitest';
import { ExtractionIndex } from '../src/store/extraction-index';

test('isolates app indices and fully replaces stale locations', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'ai-i18n-index-'));
  try {
    await fs.mkdir(path.join(root, '.git'));
    const a = new ExtractionIndex(path.join(root, 'a'));
    const b = new ExtractionIndex(path.join(root, 'b'));
    const files = [
      {
        version: 1 as const,
        source: 'src/view.ts',
        messages: [
          {
            id: '提交#Git',
            source: '提交',
            comment: 'Git',
            locations: [{ line: 2, column: 0 }],
          },
        ],
      },
    ];
    await Promise.all([a.write(files), b.write(files)]);
    expect(a.filename).not.toBe(b.filename);
    expect(JSON.parse(await fs.readFile(a.filename, 'utf8'))).toEqual({
      '提交#Git': ['src/view.ts:2:0'],
    });
    await a.write([]);
    expect(await a.load()).toEqual({});
    expect(await b.load()).toEqual({ '提交#Git': ['src/view.ts:2:0'] });
  } finally {
    await fs.rm(root, { recursive: true, force: true });
  }
});
