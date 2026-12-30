import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, expect, it, vi } from 'vitest';
import { build, createServer } from 'vite';
import { aiI18n } from '../src/plugin/config-plugin';
import { loadAiI18nConfig } from '../src/config';
import { aiI18nPluginApi } from '../src/plugin/api';
import { scanProject, scanConfiguredProject } from '../src/scan';

const roots: string[] = [];
afterEach(async () => {
  await Promise.all(
    roots
      .splice(0)
      .map((root) => fs.rm(root, { recursive: true, force: true })),
  );
});
async function fixture() {
  const root = await fs.realpath(
    await fs.mkdtemp(path.join(os.tmpdir(), 'ai-i18n-config-')),
  );
  roots.push(root);
  await fs.writeFile(
    path.join(root, 'copy.ts'),
    "export const language = 'en';",
  );
  await fs.writeFile(
    path.join(root, 'ai-i18n.config.ts'),
    `import {language} from './copy';
export default {sourceLang:'zh',locales:[{value:'zh',label:'中文'},{value:language,label:'Target'}],autoImport:true,dts:false};`,
  );
  await fs.writeFile(
    path.join(root, 'index.html'),
    '<script type="module" src="/main.ts"></script>',
  );
  await fs.writeFile(path.join(root, 'main.ts'), "console.log(t('保存')); ");
  return root;
}
function options(root: string) {
  return {
    root,
    configFile: false as const,
    logLevel: 'silent' as const,
    plugins: [aiI18n()],
    resolve: {
      alias: {
        '@ai-i18n/vite/runtime': path.resolve('packages/vite/src/runtime.ts'),
      },
    },
  };
}

it('uses a custom root and config-relative directories consistently for build and selected scanning', async () => {
  const base = await fixture();
  const root = path.join(base, 'client');
  await fs.mkdir(root);
  for (const file of ['index.html', 'main.ts'])
    await fs.copyFile(path.join(base, file), path.join(root, file));
  const file = path.join(base, 'ai-i18n.config.ts');
  const text = await fs.readFile(file, 'utf8');
  await fs.writeFile(
    file,
    text.replace(
      'sourceLang:',
      "root:'client', directory:'custom-i18n', sourceLang:",
    ),
  );
  const input = { ...options(root), plugins: [aiI18n({ configFile: file })] };
  await build({ ...input, build: { write: false } });
  expect((await scanConfiguredProject(file, input)).i18n_directory).toBe(
    path.join(base, 'custom-i18n'),
  );
  await expect(fs.access(path.join(root, 'i18n'))).rejects.toMatchObject({
    code: 'ENOENT',
  });
});

it('loads shared TS imports and resolves paths relative to the config, independent of cwd', async () => {
  const root = await fixture();
  const result = await loadAiI18nConfig(path.join(root, 'ai-i18n.config.ts'));
  expect(result.options.directory).toBe(path.join(root, 'i18n'));
  expect(result.dependencies.map((file) => path.basename(file))).toContain(
    'copy.ts',
  );
  expect(result.options.locales?.[1]?.value).toBe('en');
});
it('builds and scans through the public file-config plugin', async () => {
  const root = await fixture();
  await build({ ...options(root), build: { write: false, minify: false } });
  expect((await scanProject(options(root))).message_count).toBe(1);
});

it('selects the first supported config extension in order', async () => {
  const root = await fixture();
  const extensions = ['ts', 'mts', 'cts', 'js', 'mjs', 'cjs'];
  for (const extension of extensions) {
    const declaration = ['cts', 'js', 'cjs'].includes(extension)
      ? 'module.exports ='
      : 'export default';
    await fs.writeFile(
      path.join(root, `ai-i18n.config.${extension}`),
      `${declaration} {autoImport:true,dts:false,directory:'${extension}'};`,
    );
  }
  for (const extension of extensions) {
    expect((await scanProject(options(root))).i18n_directory).toBe(
      path.join(root, extension),
    );
    await fs.unlink(path.join(root, `ai-i18n.config.${extension}`));
  }
});
it('reloads imported configuration on Dev restart', async () => {
  const root = await fixture();
  const server = await createServer({
    ...options(root),
    server: { middlewareMode: true },
    optimizeDeps: { noDiscovery: true, include: [] },
  });
  try {
    const initial = server.config;
    // 文件监听可能在 createServer 返回后仍在初始化；重复写入直到重启被观察到。
    await vi.waitFor(
      async () => {
        await fs.writeFile(
          path.join(root, 'copy.ts'),
          "export const language = 'ja';",
        );
        expect(server.config).not.toBe(initial);
        const api = server.config.plugins.map(aiI18nPluginApi).find(Boolean);
        expect(api?.options.locales[1]?.value).toBe('ja');
      },
      { timeout: 15000, interval: 500 },
    );
  } finally {
    await server.close();
  }
}, 20000);
it('rejects missing configs, inline options, and a mismatched Vite root', async () => {
  const root = await fixture();
  expect(() => aiI18n({ sourceLang: 'zh' } as never)).toThrow(
    /ai-i18n.config.ts/,
  );
  await expect(loadAiI18nConfig(path.join(root, 'missing.ts'))).rejects.toThrow(
    /missing.ts/,
  );
  await fs.mkdir(path.join(root, 'nested'));
  await expect(
    build({
      ...options(path.join(root, 'nested')),
      plugins: [aiI18n({ configFile: '../ai-i18n.config.ts' })],
    }),
  ).rejects.toThrow(/root.*(?:ai-i18n\.config\.ts|Vite root)/u);
});

it('reports exact invalid field names/indices while accepting export default {}', async () => {
  const root = await fixture();
  const emptyFile = path.join(root, 'empty.config.ts');
  await fs.writeFile(emptyFile, 'export default {};');
  const loadedEmpty = await loadAiI18nConfig(emptyFile);
  expect(loadedEmpty.options.sourceLang).toBe('zh-CN');

  const cases: Array<[string, RegExp]> = [
    ['export default { sourceLang: 123 };', /sourceLang/],
    [
      "export default { locales: [{ value: 'zh-CN', label: '中文' }, { value: 'en-US', label: 42 }] };",
      /locales\[1\]\.label/,
    ],
    [
      "export default { loading: { prefetch: ['en-US', 99] } };",
      /loading\.prefetch\[1\]/,
    ],
    ['export default { dts: true };', /\bdts\b/],
    ["export default { persist: 'my-key' };", /\bpersist\b/],
    ['export default { persist: {} };', /\bpersist\b/],
    ["export default { framework: 'svelte' };", /\bframework\b/],
    ["export default { autoImport: 'true' };", /\bautoImport\b/],
    [
      "export default { failOnMissingTranslations: 'false' };",
      /\bfailOnMissingTranslations\b/,
    ],
    ['export default { splitChunk: true };', /\bsplitChunk\b/],
    ['export default { adapter: {} };', /\badapter\b/],
    ['export default { transformLocale: 1 };', /\btransformLocale\b/],
    [
      "export default { diagnostics: { buildSummary: 'yes' } };",
      /diagnostics\.buildSummary/,
    ],
    ["export default { html: { attributes: 'title' } };", /html\.attributes/],
    ["export default { root: './does-not-exist-dir' };", /\broot\b/],
  ];
  for (const [index, [content, pattern]] of cases.entries()) {
    const file = path.join(root, `invalid-${index}.config.ts`);
    await fs.writeFile(file, content);
    await expect(loadAiI18nConfig(file)).rejects.toThrow(pattern);
  }

  expect(() => aiI18n({ configFile: '' })).toThrow(/configFile/);
  expect(() => aiI18n({ configFile: '   ' })).toThrow(/configFile/);
});

it('declares static hooks upfront and reuses preloaded scan config without reloading', async () => {
  const root = await fixture();
  const plugins = aiI18n();
  const [plugin, activationPlugin] = plugins;
  // 静态 Plugin 对象在 config 钩子执行前即声明好核心钩子与 filter。
  expect(plugin.transform).toMatchObject({ order: 'pre' });
  expect(plugin.renderChunk).toHaveProperty('filter');
  expect(plugin.resolveId).toHaveProperty('filter');
  expect(plugin.load).toHaveProperty('filter');
  expect(activationPlugin.transform).toMatchObject({ order: 'post' });
  expect(activationPlugin.transform).toHaveProperty('filter');

  const configFile = path.join(root, 'ai-i18n.config.ts');
  const preloaded = await loadAiI18nConfig(configFile);
  // 破坏磁盘上的配置文件以证明插件确实复用了 __aiI18nScanLoadedConfig 而非重新加载。
  await fs.writeFile(configFile, 'export default { sourceLang: 999 };');

  const server = await createServer({
    ...options(root),
    plugins,
    server: { middlewareMode: true, watch: null },
    optimizeDeps: { noDiscovery: true, include: [] },
    __aiI18nScanConfigFile: configFile,
    __aiI18nScanLoadedConfig: preloaded,
  } as Parameters<typeof createServer>[0]);
  try {
    const api = server.config.plugins.map(aiI18nPluginApi).find(Boolean);
    expect(api?.configFile).toBe(preloaded.configFile);
    expect(api?.options.locales[1]?.value).toBe('en');
  } finally {
    await server.close();
  }
});
