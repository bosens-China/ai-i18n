import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import type { ConfigEnv, Plugin, ResolvedConfig, UserConfig } from 'vite';
import { parse } from '@vue/compiler-sfc';
import { afterEach, expect, test } from 'vitest';
import { aiI18nVitest } from '../src/vitest';

const tempDirs: string[] = [];
afterEach(async () => {
  await Promise.all(
    tempDirs
      .splice(0)
      .map((dir) => fs.rm(dir, { recursive: true, force: true })),
  );
});

test('Vitest plugin resolves a React-compatible in-memory runtime', () => {
  const plugin = aiI18nVitest({
    sourceLang: 'zh-CN',
    locales: [
      { value: 'zh-CN', label: '中文' },
      { value: 'en-US', label: 'English' },
    ],
  });
  callHook<void>(plugin.configResolved, {
    plugins: [plugin, { name: 'vite:react-babel' }],
  } as unknown as ResolvedConfig);
  const id = callHook<string>(plugin.resolveId, 'virtual:ai-i18n');
  const code = callHook<string>(plugin.load, id);

  expect(id).toBe('\0virtual:ai-i18n:vitest');
  expect(code).toContain("from '@ai-i18n/vite/react'");
  expect(code).toContain('export const useI18n = createReactI18n(runtime)');
  expect(code).not.toContain('tRef');
  expect(code).toContain(
    'export const getLangLoadState = runtime.getLangLoadState',
  );
  expect(code).not.toContain('FileStore');
});

test('Vitest plugin erases defineI18nMessages without a runtime import', async () => {
  const plugin = aiI18nVitest({
    sourceLang: 'zh-CN',
    locales: [{ value: 'zh-CN', label: '中文' }],
  });
  callHook<void>(plugin.configResolved, {
    plugins: [plugin],
  } as unknown as ResolvedConfig);

  const result = await callHook<Promise<{ code: string; map: unknown } | null>>(
    plugin.transform,
    "const messages = defineI18nMessages({ save: '保存' })",
    '/workspace/src/messages.ts',
  );

  expect(result?.code).toBe("const messages = ({ save: '保存' })");
});

test.each([
  {
    expected: 'import { t, getLangLoadState } from "virtual:ai-i18n";',
    framework: 'vanilla' as const,
    source: "t('Vanilla'); getLangLoadState()",
  },
  {
    expected:
      'import { useI18n, t, setLang, getLang, getLangs, getLangLoadState, subscribe, tRef, i18nComputed, tComputed } from "virtual:ai-i18n";',
    framework: 'vue' as const,
    source:
      "useI18n(); t('Vue'); setLang('en-US'); getLang(); getLangs(); getLangLoadState(); subscribe(listener); tRef('Vue Ref'); i18nComputed(); tComputed('Options')",
  },
  {
    expected:
      'import { useI18n, t, setLang, getLang, getLangs, getLangLoadState, subscribe } from "virtual:ai-i18n";',
    framework: 'react' as const,
    source:
      "useI18n(); t('React'); setLang('en-US'); getLang(); getLangs(); getLangLoadState(); subscribe(listener)",
  },
])(
  'Vitest plugin injects $framework auto imports when enabled',
  async ({ expected, framework, source }) => {
    const plugin = aiI18nVitest({
      sourceLang: 'zh-CN',
      locales: [{ value: 'zh-CN', label: '中文' }],
      framework,
      autoImport: true,
    });
    const result = await callHook<
      Promise<{ code: string; map: unknown } | null>
    >(plugin.transform, source, '/workspace/src/auto-import.ts');

    expect(result?.code).toContain(expected);
  },
);

test('Vitest plugin injects auto-imported APIs used as values', async () => {
  const plugin = aiI18nVitest({
    sourceLang: 'zh-CN',
    locales: [{ value: 'zh-CN', label: '中文' }],
    framework: 'react',
    autoImport: true,
  });
  const result = await callHook<Promise<{ code: string; map: unknown } | null>>(
    plugin.transform,
    'const switchLanguage = setLang; const runtime = { getLang }',
    '/workspace/src/runtime.ts',
  );

  expect(result?.code).toContain(
    'import { setLang, getLang } from "virtual:ai-i18n";',
  );
});

test('Vitest plugin leaves unbound runtime calls alone when auto import is disabled', async () => {
  const plugin = aiI18nVitest({
    sourceLang: 'zh-CN',
    locales: [{ value: 'zh-CN', label: '中文' }],
    framework: 'vue',
  });

  await expect(
    callHook<Promise<unknown>>(
      plugin.transform,
      "useI18n(); t('显式导入')",
      '/workspace/src/explicit.ts',
    ),
  ).resolves.toBeNull();
});

test('Vitest plugin injects Vue auto imports inside script setup', async () => {
  const plugin = aiI18nVitest({
    sourceLang: 'zh-CN',
    locales: [{ value: 'zh-CN', label: '中文' }],
    framework: 'vue',
    autoImport: true,
  });
  const result = await callHook<Promise<{ code: string; map: unknown } | null>>(
    plugin.transform,
    [
      '<script setup lang="ts">',
      'const { t } = useI18n()',
      '</script>',
      "<template>{{ t('测试') }}</template>",
    ].join('\n'),
    '/workspace/src/App.vue',
  );

  expect(result).not.toBeNull();
  const transformed = result!.code;
  expect(transformed).toContain('import { useI18n } from "virtual:ai-i18n";');
  expect(transformed.indexOf('import { useI18n }')).toBeLessThan(
    transformed.indexOf('const { t }'),
  );
});

test('Vitest plugin injects Options API helpers into ordinary Vue scripts', async () => {
  const plugin = aiI18nVitest({
    sourceLang: 'zh-CN',
    locales: [{ value: 'zh-CN', label: '中文' }],
    framework: 'vue',
    autoImport: true,
  });
  const result = await callHook<Promise<{ code: string; map: unknown } | null>>(
    plugin.transform,
    [
      '<script lang="ts">',
      'export default {',
      '  computed: {',
      '    ...i18nComputed(),',
      "    label: tComputed('保存'),",
      '  },',
      '}',
      '</script>',
      '<template>{{ label }} · {{ currentLang }}</template>',
    ].join('\n'),
    '/workspace/src/OptionsPanel.vue',
  );

  expect(result?.code).toContain(
    'import { i18nComputed, tComputed } from "virtual:ai-i18n";',
  );
});

test('Vitest plugin preserves dual-script scopes for auto imports', async () => {
  const plugin = aiI18nVitest({
    sourceLang: 'zh-CN',
    locales: [{ value: 'zh-CN', label: '中文' }],
    framework: 'vue',
    autoImport: true,
  });
  const result = await callHook<Promise<{ code: string; map: unknown } | null>>(
    plugin.transform,
    [
      '<script>',
      "const result = setLang('en-US')",
      'export default { data: () => ({ result }) }',
      '</script>',
      '<script setup>',
      'const setLang = (value) => value',
      '</script>',
      "<template>{{ result }} {{ setLang('local') }}</template>",
    ].join('\n'),
    '/workspace/src/DualShadow.vue',
  );
  const descriptor = parse(result!.code, {
    filename: 'DualShadow.vue',
  }).descriptor;

  expect(descriptor.script?.content).toContain(
    'import { setLang } from "virtual:ai-i18n";',
  );
  expect(descriptor.scriptSetup?.content).not.toContain(
    'import { setLang } from "virtual:ai-i18n";',
  );
});

test('Vitest plugin exposes Vue-only reactive helpers in the Vue runtime', () => {
  const plugin = aiI18nVitest({
    sourceLang: 'zh-CN',
    locales: [{ value: 'zh-CN', label: '中文' }],
    framework: 'vue',
  });
  const id = callHook<string>(plugin.resolveId, 'virtual:ai-i18n');
  const code = callHook<string>(plugin.load, id);

  expect(code).toContain("from '@ai-i18n/vite/vue'");
  expect(code).toContain(
    'export const { t, useI18n, tRef, i18nComputed, tComputed } = createVueI18nAdapter(runtime)',
  );
});

test('Vitest plugin rejects referencing the defineI18nMessages macro function', async () => {
  const plugin = aiI18nVitest({
    sourceLang: 'zh-CN',
    locales: [{ value: 'zh-CN', label: '中文' }],
  });
  callHook<void>(plugin.configResolved, {
    plugins: [plugin],
  } as unknown as ResolvedConfig);

  await expect(
    callHook<Promise<unknown>>(
      plugin.transform,
      'const macro = defineI18nMessages',
      '/workspace/src/invalid-macro.ts',
    ),
  ).rejects.toThrow('do not reference, pass, or store the macro function');
});

test('Vitest plugin skips definePage submodules but transforms external Vue scripts', async () => {
  const plugin = aiI18nVitest({
    sourceLang: 'zh-CN',
    locales: [{ value: 'zh-CN', label: '中文' }],
    framework: 'vue',
  });

  await expect(
    callHook<Promise<unknown>>(
      plugin.transform,
      'export default () => <main />',
      '/workspace/src/Page.vue?definePage&vue&lang.tsx',
    ),
  ).resolves.toBeNull();
  await expect(
    callHook<Promise<unknown>>(
      plugin.transform,
      "<template>{{ t('raw') }}</template>",
      '/workspace/src/Page.vue?raw',
    ),
  ).resolves.toBeNull();

  const external = await callHook<
    Promise<{ code: string; map: unknown } | null>
  >(
    plugin.transform,
    "const messages = defineI18nMessages({ save: '保存' })",
    '/workspace/src/page.ts?vue&type=script&src=true&lang.ts',
  );
  expect(external?.code).toBe("const messages = ({ save: '保存' })");
});

test('aiI18nVitest() works with zero arguments and falls back to defaults when no config exists', async () => {
  const root = await fs.realpath(
    await fs.mkdtemp(path.join(os.tmpdir(), 'ai-i18n-vitest-empty-')),
  );
  tempDirs.push(root);
  const plugin = aiI18nVitest();
  await callHook<Promise<void>>(
    plugin.config,
    { root } as UserConfig,
    { command: 'serve', mode: 'test' } as ConfigEnv,
  );
  await callHook<Promise<void>>(plugin.configResolved, {
    root,
    plugins: [plugin],
    configFileDependencies: [],
  } as unknown as ResolvedConfig);

  const id = callHook<string>(plugin.resolveId, 'virtual:ai-i18n');
  const code = callHook<string>(plugin.load, id);
  expect(code).toContain('"sourceLang":"zh-CN"');
  expect(code).toContain('"value":"en-US"');
  await expect(
    callHook<Promise<unknown>>(
      plugin.transform,
      "t('默认关闭自动导入')",
      path.join(root, 'src/index.ts'),
    ),
  ).resolves.toBeNull();
});

test('aiI18nVitest() auto-loads ai-i18n.config.ts from Vite root', async () => {
  const root = await fs.realpath(
    await fs.mkdtemp(path.join(os.tmpdir(), 'ai-i18n-vitest-auto-')),
  );
  tempDirs.push(root);
  await fs.writeFile(
    path.join(root, 'ai-i18n.config.ts'),
    `export default {
      sourceLang: 'en-US',
      defaultLang: 'ja-JP',
      locales: [
        { value: 'en-US', label: 'English' },
        { value: 'ja-JP', label: '日本語' },
      ],
      framework: 'vue',
      autoImport: true,
    };`,
  );

  const plugin = aiI18nVitest();
  const configFileDependencies: string[] = [];
  await callHook<Promise<void>>(
    plugin.config,
    { root } as UserConfig,
    { command: 'serve', mode: 'test' } as ConfigEnv,
  );
  await callHook<Promise<void>>(plugin.configResolved, {
    root,
    plugins: [plugin],
    configFileDependencies,
  } as unknown as ResolvedConfig);

  const id = callHook<string>(plugin.resolveId, 'virtual:ai-i18n');
  const code = callHook<string>(plugin.load, id);
  expect(code).toContain('"sourceLang":"en-US"');
  expect(code).toContain('"defaultLang":"ja-JP"');
  expect(code).toContain("from '@ai-i18n/vite/vue'");
  expect(configFileDependencies).toHaveLength(1);

  const transformed = await callHook<
    Promise<{ code: string; map: unknown } | null>
  >(plugin.transform, "t('Hello')", path.join(root, 'src/hello.ts'));
  expect(transformed?.code).toContain('import { t } from "virtual:ai-i18n";');
});

test('aiI18nVitest({ configFile }) loads explicit config and throws if missing, with inline overrides', async () => {
  const root = await fs.realpath(
    await fs.mkdtemp(path.join(os.tmpdir(), 'ai-i18n-vitest-override-')),
  );
  tempDirs.push(root);
  await fs.writeFile(
    path.join(root, 'custom.i18n.ts'),
    `export default {
      sourceLang: 'en-US',
      defaultLang: 'en-US',
      locales: [
        { value: 'en-US', label: 'English' },
        { value: 'fr-FR', label: 'Français' },
      ],
      framework: 'vue',
      autoImport: true,
    };`,
  );

  const missingPlugin = aiI18nVitest({ configFile: 'does-not-exist.ts' });
  await expect(
    callHook<Promise<void>>(
      missingPlugin.config,
      { root } as UserConfig,
      { command: 'serve', mode: 'test' } as ConfigEnv,
    ),
  ).rejects.toThrow(/does-not-exist\.ts/);

  const plugin = aiI18nVitest({
    configFile: './custom.i18n.ts',
    defaultLang: 'fr-FR',
    framework: 'react',
    autoImport: false,
  });
  await callHook<Promise<void>>(
    plugin.config,
    { root } as UserConfig,
    { command: 'serve', mode: 'test' } as ConfigEnv,
  );
  await callHook<Promise<void>>(plugin.configResolved, {
    root,
    plugins: [plugin],
    configFileDependencies: [],
  } as unknown as ResolvedConfig);

  const id = callHook<string>(plugin.resolveId, 'virtual:ai-i18n');
  const code = callHook<string>(plugin.load, id);
  expect(code).toContain('"sourceLang":"en-US"');
  expect(code).toContain('"defaultLang":"fr-FR"');
  expect(code).toContain("from '@ai-i18n/vite/react'");
  await expect(
    callHook<Promise<unknown>>(
      plugin.transform,
      "t('Inline disabled')",
      path.join(root, 'src/inline.ts'),
    ),
  ).resolves.toBeNull();
});

test('aiI18nVitest() detects framework from nearest package.json when no Vite framework plugin is present', async () => {
  const resolveWithManifest = async (
    manifest: Record<string, unknown>,
    vitestOptions: Parameters<typeof aiI18nVitest>[0] = {},
    subDir = '',
  ) => {
    const base = await fs.realpath(
      await fs.mkdtemp(path.join(os.tmpdir(), 'ai-i18n-vitest-pkg-')),
    );
    tempDirs.push(base);
    await fs.writeFile(
      path.join(base, 'package.json'),
      JSON.stringify(manifest),
    );
    const root = subDir ? path.join(base, subDir) : base;
    if (subDir) await fs.mkdir(root, { recursive: true });
    const plugin = aiI18nVitest(vitestOptions);
    await callHook<Promise<void>>(
      plugin.config,
      { root } as UserConfig,
      { command: 'serve', mode: 'test' } as ConfigEnv,
    );
    await callHook<Promise<void>>(plugin.configResolved, {
      root,
      plugins: [plugin],
      configFileDependencies: [],
    } as unknown as ResolvedConfig);
    const id = callHook<string>(plugin.resolveId, 'virtual:ai-i18n');
    return callHook<string>(plugin.load, id);
  };

  const reactCode = await resolveWithManifest(
    { dependencies: { react: '^19.0.0' } },
    {},
    'packages/web',
  );
  expect(reactCode).toContain("from '@ai-i18n/vite/react'");
  expect(reactCode).toContain(
    'export const useI18n = createReactI18n(runtime)',
  );

  const vueCode = await resolveWithManifest({
    peerDependencies: { vue: '^3.5.0' },
  });
  expect(vueCode).toContain("from '@ai-i18n/vite/vue'");
  expect(vueCode).toContain('createVueI18nAdapter(runtime)');

  const bothCode = await resolveWithManifest({
    dependencies: { react: '^19.0.0' },
    devDependencies: { vue: '^3.5.0' },
  });
  expect(bothCode).not.toContain('@ai-i18n/vite/react');
  expect(bothCode).not.toContain('@ai-i18n/vite/vue');
  expect(bothCode).toContain('export const t = runtime.t;');

  const overrideCode = await resolveWithManifest(
    { dependencies: { react: '^19.0.0' } },
    { framework: 'vanilla' },
  );
  expect(overrideCode).not.toContain('@ai-i18n/vite/react');
  expect(overrideCode).toContain('export const t = runtime.t;');
});

test('aiI18nVitest() defaults persist to false and reconciles inline sourceLang/locales overrides', async () => {
  const root = await fs.realpath(
    await fs.mkdtemp(path.join(os.tmpdir(), 'ai-i18n-vitest-persist-')),
  );
  tempDirs.push(root);
  await fs.writeFile(
    path.join(root, 'ai-i18n.config.ts'),
    `export default {
      sourceLang: 'zh-CN',
      defaultLang: 'en-US',
      persist: true,
      locales: [
        { value: 'zh-CN', label: '中文' },
        { value: 'en-US', label: 'English' },
      ],
    };`,
  );

  const loadCode = async (options?: Parameters<typeof aiI18nVitest>[0]) => {
    const plugin = aiI18nVitest(options);
    await callHook<Promise<void>>(
      plugin.config,
      { root } as UserConfig,
      { command: 'serve', mode: 'test' } as ConfigEnv,
    );
    await callHook<Promise<void>>(plugin.configResolved, {
      root,
      plugins: [plugin],
      configFileDependencies: [],
    } as unknown as ResolvedConfig);
    return callHook<string>(
      plugin.load,
      callHook<string>(plugin.resolveId, 'virtual:ai-i18n'),
    );
  };

  // 默认关闭 persist，避免跨用例污染 localStorage。
  const defaultCode = await loadCode();
  expect(defaultCode).not.toContain('"persist"');

  // 显式开启 persist 时予以尊重。
  const explicitPersist = await loadCode({ persist: true });
  expect(explicitPersist).toContain('"persist":{"key":"ai-i18n:lang"}');

  // 覆盖 sourceLang 且未传 locales 时自动回退到新 sourceLang，不因旧 locales 抛错。
  const overriddenSource = await loadCode({ sourceLang: 'fr-FR' });
  expect(overriddenSource).toContain('"sourceLang":"fr-FR"');
  expect(overriddenSource).toContain('"defaultLang":"fr-FR"');
  expect(overriddenSource).toContain('"value":"fr-FR"');

  // 覆盖 locales 且未传 defaultLang 时自动清理不在列表内的继承 defaultLang。
  const overriddenLocales = await loadCode({
    locales: [{ value: 'zh-CN', label: '中文' }],
  });
  expect(overriddenLocales).toContain('"sourceLang":"zh-CN"');
  expect(overriddenLocales).toContain('"defaultLang":"zh-CN"');
});

function callHook<T>(hook: Plugin[keyof Plugin], ...args: unknown[]): T {
  const handler =
    typeof hook === 'function'
      ? hook
      : (hook as { handler: (...values: unknown[]) => T }).handler;
  return handler.apply({}, args) as T;
}
