import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { createServer } from 'vite';
import { expect, test, vi } from 'vitest';
import { aiI18n } from '../src/plugin/plugin.js';
import { aiI18nPluginApi } from '../src/plugin/api.js';
import { aiI18n as aiI18nFromConfig } from '../src/plugin/config-plugin.js';
import { scanProject } from '../src/scan.js';
import { ExtractionIndex } from '../src/store/extraction-index.js';

test('Dev transforms annotated calls without writing extraction data', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'ai-i18n-dev-new-'));
  try {
    await fs.writeFile(path.join(root, '.git'), 'gitdir: local');
    await fs.mkdir(path.join(root, 'src'));
    await fs.writeFile(
      path.join(root, 'index.html'),
      '<script type="module" src="/src/main.ts"></script>',
    );
    await fs.writeFile(
      path.join(root, 'src', 'main.ts'),
      `import { t } from 'virtual:ai-i18n'; console.log(t('保存', { comment: '按钮' }));`,
    );
    const directory = path.join(root, 'i18n/locales');
    await fs.mkdir(directory, { recursive: true });
    const base = path.join(directory, 'en-US.json');
    const manual = path.join(directory, 'en-US.manual.json');
    await fs.writeFile(base, JSON.stringify({ 保存: 'Save' }));
    await fs.writeFile(manual, JSON.stringify({ 保存: 'Review' }));
    const adapter = vi.fn(async () => null);
    const plugin = aiI18n({
      sourceLang: 'zh-CN',
      locales: [
        { value: 'zh-CN', label: '中文' },
        { value: 'en-US', label: 'English' },
      ],
      adapter,
    });
    const server = await createServer({
      root,
      configFile: false,
      logLevel: 'silent',
      server: { middlewareMode: true },
      resolve: {
        alias: {
          '@ai-i18n/vite/runtime': path.resolve('packages/vite/src/runtime.ts'),
        },
      },
      plugins: [plugin],
    });
    try {
      const transformed = await server.transformRequest('/src/main.ts');
      expect(transformed?.code).not.toContain('__registerModule');
      const extracted = aiI18nPluginApi(plugin)!.state().snapshot().extracted[
        'src/main.ts'
      ];
      expect(extracted?.messages.map((message) => message.id)).toEqual([
        '保存#按钮',
      ]);
      await expect(
        fs.access(path.join(root, 'i18n', 'extracted')),
      ).rejects.toMatchObject({ code: 'ENOENT' });
      await expect(
        fs.access(new ExtractionIndex(root).filename),
      ).rejects.toMatchObject({ code: 'ENOENT' });
      const send = vi.spyOn(server.environments.client!.hot, 'send');
      const localeModule = await server.transformRequest(
        '/@ai-i18n/locale/en-US.js',
      );
      expect(localeModule?.code).toContain('en-US');
      await fs.writeFile(base, JSON.stringify({ 保存: 'Store', 返回: 'Back' }));
      await vi.waitFor(() =>
        expect(send).toHaveBeenCalledWith('ai-i18n:locale-update', {
          locale: 'en-US',
          messages: { 保存: 'Review', 返回: 'Back' },
        }),
      );
      await fs.unlink(manual);
      await vi.waitFor(() =>
        expect(send).toHaveBeenCalledWith('ai-i18n:locale-update', {
          locale: 'en-US',
          messages: { 保存: 'Store', 返回: 'Back' },
        }),
      );
      expect(adapter).not.toHaveBeenCalled();
    } finally {
      await server.close();
    }
  } finally {
    await fs.rm(root, { recursive: true, force: true });
  }
});

test('Dev generates d.ts files (and .vue.d.ts only for Vue autoImport) while scanMode skips them', async () => {
  const root = await fs.realpath(
    await fs.mkdtemp(path.join(os.tmpdir(), 'ai-i18n-dev-dts-')),
  );
  try {
    await fs.mkdir(path.join(root, 'src'), { recursive: true });
    await fs.writeFile(
      path.join(root, 'index.html'),
      '<script type="module" src="/src/main.ts"></script>',
    );
    await fs.writeFile(
      path.join(root, 'src', 'main.ts'),
      `import { t } from 'virtual:ai-i18n'; console.log(t('保存'));`,
    );
    await fs.writeFile(
      path.join(root, 'ai-i18n.config.ts'),
      `export default { sourceLang: 'zh-CN', locales: [{ value: 'zh-CN', label: '中文' }, { value: 'en-US', label: 'English' }] };`,
    );

    // scanMode 不能写入项目声明文件。
    await scanProject({
      root,
      configFile: false,
      logLevel: 'silent',
      plugins: [aiI18nFromConfig()],
    });
    await expect(
      fs.access(path.join(root, 'src', 'ai-i18n.d.ts')),
    ).rejects.toMatchObject({ code: 'ENOENT' });

    // 普通 vite dev（Vanilla）生成 src/ai-i18n.d.ts，不生成 .vue.d.ts。
    const vanillaServer = await createServer({
      root,
      configFile: false,
      logLevel: 'silent',
      server: { middlewareMode: true, watch: null },
      plugins: [aiI18nFromConfig()],
    });
    try {
      const mainDts = await fs.readFile(
        path.join(root, 'src', 'ai-i18n.d.ts'),
        'utf8',
      );
      expect(mainDts).toContain("declare module 'virtual:ai-i18n'");
      await expect(
        fs.access(path.join(root, 'src', 'ai-i18n.vue.d.ts')),
      ).rejects.toMatchObject({ code: 'ENOENT' });
    } finally {
      await vanillaServer.close();
    }

    // Vue + autoImport: true 在 vite dev 下同时生成 .vue.d.ts；关闭后自动清理。
    const vueServer = await createServer({
      root,
      configFile: false,
      logLevel: 'silent',
      server: { middlewareMode: true, watch: null },
      plugins: [
        aiI18n({
          framework: 'vue',
          autoImport: true,
        }),
      ],
    });
    try {
      const vueDts = await fs.readFile(
        path.join(root, 'src', 'ai-i18n.vue.d.ts'),
        'utf8',
      );
      expect(vueDts).toContain("declare module 'vue'");
    } finally {
      await vueServer.close();
    }

    const vueExplicitServer = await createServer({
      root,
      configFile: false,
      logLevel: 'silent',
      server: { middlewareMode: true, watch: null },
      plugins: [
        aiI18n({
          framework: 'vue',
          autoImport: false,
        }),
      ],
    });
    try {
      await expect(
        fs.access(path.join(root, 'src', 'ai-i18n.vue.d.ts')),
      ).rejects.toMatchObject({ code: 'ENOENT' });
    } finally {
      await vueExplicitServer.close();
    }
  } finally {
    await fs.rm(root, { recursive: true, force: true });
  }
});
