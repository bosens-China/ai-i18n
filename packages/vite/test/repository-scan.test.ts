import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { expect, test, vi } from 'vitest';
import { aiI18n } from '../src/plugin/plugin.js';
import { scanProject } from '../src/scan.js';

test('explicit scan refreshes the index and locales without writing extracted shards', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'ai-i18n-scan-new-'));
  try {
    await fs.writeFile(path.join(root, '.git'), 'gitdir: local');
    await fs.writeFile(
      path.join(root, 'index.html'),
      '<script type="module" src="/main.ts"></script>',
    );
    await fs.writeFile(
      path.join(root, 'main.ts'),
      `import { t } from 'virtual:ai-i18n'; console.log(t('首页'));`,
    );
    const adapter = vi.fn(async () => ({ 'en-US': { 首页: 'Home' } }));
    const result = await scanProject({
      root,
      configFile: false,
      logLevel: 'silent',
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
          adapter,
        }),
      ],
    });
    expect(result).toMatchObject({
      file_count: 1,
      message_count: 1,
      reused: false,
      locales: [{ locale: 'en-US', translated: 1, missing: 0 }],
    });
    expect(adapter).toHaveBeenCalledOnce();
    expect(
      JSON.parse(
        await fs.readFile(
          path.join(root, 'i18n', 'locales', 'en-US.json'),
          'utf8',
        ),
      ),
    ).toEqual({ 首页: 'Home' });
    const { ExtractionIndex } = await import('../src/store/extraction-index');
    expect(await new ExtractionIndex(root).load()).toEqual({
      首页: [expect.stringMatching(/^main\.ts:1:\d+$/)],
    });
    await expect(
      fs.access(path.join(root, 'i18n', 'extracted')),
    ).rejects.toMatchObject({ code: 'ENOENT' });
  } finally {
    await fs.rm(root, { recursive: true, force: true });
  }
});

test('scan allows /* @vite-ignore */ dynamic imports and static assets while rejecting unannotated dynamic imports', async () => {
  const root = await fs.mkdtemp(
    path.join(os.tmpdir(), 'ai-i18n-scan-vite-ignore-'),
  );
  try {
    await fs.writeFile(
      path.join(root, 'index.html'),
      '<script type="module" src="/main.ts"></script>',
    );
    await fs.writeFile(path.join(root, 'logo.svg'), '<svg></svg>');
    await fs.writeFile(path.join(root, 'style.css'), 'body { color: red; }');
    await fs.writeFile(
      path.join(root, 'main.ts'),
      [
        "import { t } from 'virtual:ai-i18n';",
        "import logo from './logo.svg';",
        "import './style.css';",
        'export async function loadRemote(url: string) {',
        '  return import(/* @vite-ignore */ url);',
        '}',
        "console.log(logo, t('远程模块'));",
      ].join('\n'),
    );
    const runScan = () =>
      scanProject({
        root,
        configFile: false,
        logLevel: 'silent',
        resolve: {
          alias: {
            '@ai-i18n/vite/runtime': path.resolve(
              'packages/vite/src/runtime.ts',
            ),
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
        ],
      });
    const result = await runScan();
    expect(result).toMatchObject({
      file_count: 1,
      message_count: 1,
    });

    // 未标注或位置错误的动态导入（包括带行注释的 import 和属性内注释）仍应拒绝。
    await fs.writeFile(
      path.join(root, 'index.html'),
      '<script type="module" src="/main.js"></script>',
    );
    for (const invalidSource of [
      "import { t } from 'virtual:ai-i18n';\nexport const load = (url) => import(url);\nconsole.log(t('远程模块'));",
      "import { t } from 'virtual:ai-i18n';\nexport const load = (url) => import // comment\n(url);\nconsole.log(t('远程模块'));",
      "import { t } from 'virtual:ai-i18n';\nexport const load = (url) => import(url, { with: { /* @vite-ignore */ type: 'json' } });\nconsole.log(t('远程模块'));",
    ]) {
      await fs.writeFile(path.join(root, 'main.js'), invalidSource);
      await expect(runScan()).rejects.toThrow(/dynamic import|动态 import/);
    }
  } finally {
    await fs.rm(root, { recursive: true, force: true });
  }
});
