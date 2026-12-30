import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import { createServer } from 'vite';
import { expect, test } from 'vitest';
import {
  createReviewApiMiddleware,
  resolveAiI18nReviewService,
  type ReviewSnapshot,
} from '@ai-i18n/vite/review-protocol';
import { aiI18n } from '../src/plugin/plugin.js';
import { ExtractionIndex } from '../src/store/extraction-index.js';

test('scanReviewLocations matches HTML and JS entries when root and input use symlinked paths', async () => {
  const base = await fs.realpath(
    await fs.mkdtemp(path.join(os.tmpdir(), 'ai-i18n-review-symlink-')),
  );
  const realRoot = path.join(base, 'real-app');
  const linkRoot = path.join(base, 'linked-app');
  await fs.mkdir(realRoot, { recursive: true });
  await fs.symlink(realRoot, linkRoot);
  await fs.writeFile(
    path.join(realRoot, 'index.html'),
    '<p>t(\'页眉标题\')</p><script type="module" src="/main.ts"></script>',
  );
  await fs.writeFile(
    path.join(realRoot, 'main.ts'),
    "import { t } from 'virtual:ai-i18n'; console.log(t('正文内容'));",
  );
  const server = await createServer({
    root: linkRoot,
    // 显式传入符号链接入口路径，复现符号链接根目录下的入口对齐问题。
    input: path.join(linkRoot, 'index.html'),
    configFile: false,
    logLevel: 'silent',
    server: { host: '127.0.0.1', port: 0, watch: null },
    resolve: {
      alias: {
        '@ai-i18n/vite/runtime': path.resolve('packages/vite/src/runtime.ts'),
      },
    },
    plugins: [
      aiI18n({
        sourceLang: 'zh-CN',
        locales: [
          { value: 'zh-CN', label: '中文' },
          { value: 'en-US', label: 'English' },
        ],
      }),
      {
        name: 'review-symlink-test',
        configureServer(devServer) {
          devServer.middlewares.use(
            createReviewApiMiddleware(resolveAiI18nReviewService(devServer)),
          );
        },
      },
    ],
  });
  try {
    await server.listen();
    const origin = `http://127.0.0.1:${(server.httpServer!.address() as AddressInfo).port}`;
    const response = await fetch(`${origin}/__ai-i18n/api/scan`, {
      method: 'POST',
      headers: { origin, 'content-type': 'application/json' },
      body: '{}',
    });
    expect(response.status).toBe(200);
    const snapshot = (await response.json()) as ReviewSnapshot;
    expect(snapshot.files).toEqual(['index.html', 'main.ts']);
    expect(snapshot.entries.map((entry) => entry.key).sort()).toEqual([
      '正文内容',
      '页眉标题',
    ]);
    const index = await new ExtractionIndex(realRoot).load();
    expect(Object.keys(index).sort()).toEqual(['正文内容', '页眉标题']);
  } finally {
    await server.close();
    await fs.rm(base, { recursive: true, force: true });
  }
});

test('ExtractionIndex.loadOptional returns undefined when the index file does not exist', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'ai-i18n-missing-idx-'));
  try {
    expect(await new ExtractionIndex(root).loadOptional()).toBeUndefined();
  } finally {
    await fs.rm(root, { recursive: true, force: true });
  }
});
