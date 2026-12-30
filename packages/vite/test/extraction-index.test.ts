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

    // 损坏的缓存文件应可直接被重建覆盖，不再阻塞 scan/build。
    await fs.writeFile(a.filename, '{broken json');
    await a.write(files);
    expect(await a.load()).toEqual({ '提交#Git': ['src/view.ts:2:0'] });

    // 符号链接根目录应与真实路径映射到同一缓存文件。
    await fs.mkdir(path.join(root, 'a'), { recursive: true });
    const link = path.join(root, 'a-link');
    await fs.symlink(path.join(root, 'a'), link);
    expect(new ExtractionIndex(link).filename).toBe(
      new ExtractionIndex(path.join(root, 'a')).filename,
    );
  } finally {
    await fs.rm(root, { recursive: true, force: true });
  }
});
