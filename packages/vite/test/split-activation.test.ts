import fs from 'node:fs/promises';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import reactPlugin from '@vitejs/plugin-react';
import vuePlugin from '@vitejs/plugin-vue';
import { build, type Plugin } from 'vite';
import { afterEach, describe, expect, it } from 'vitest';
import { buildFileGroups } from '../src/build/file-groups';
import { aiI18n } from '../src/plugin/plugin';
import { writeLocale } from '../src/store/manual-translations';
import { buildOutputItems } from './build-output';

const require = createRequire(import.meta.url);

const sharedAliases = {
  '@ai-i18n/vite/runtime': path.resolve('packages/vite/src/runtime.ts'),
  '@ai-i18n/vite/react': path.resolve('packages/vite/src/react.ts'),
  '@ai-i18n/vite/vue': path.resolve('packages/vite/src/vue.ts'),
  react: path.dirname(require.resolve('react/package.json')),
  'react/jsx-runtime': require.resolve('react/jsx-runtime'),
  vue: require.resolve('vue'),
};

const tempDirs: string[] = [];
afterEach(async () => {
  await Promise.all(
    tempDirs
      .splice(0)
      .map((directory) => fs.rm(directory, { recursive: true, force: true })),
  );
});

async function makeTempRoot(prefix: string) {
  const root = await fs.realpath(
    await fs.mkdtemp(path.join(os.tmpdir(), prefix)),
  );
  tempDirs.push(root);
  return root;
}

async function readLocaleJsonByGroup(
  root: string,
  locale: string,
  group: string,
) {
  const dir = path.join(root, 'dist', 'locales', locale, path.dirname(group));
  const baseName = path.basename(group);
  const files = await fs.readdir(dir);
  const match = files.find((file) =>
    new RegExp(`^${baseName}\\.[0-9a-f]{8}\\.json$`).test(file),
  );
  expect(match, `expected locale chunk ${group} in ${dir}`).toBeDefined();
  return JSON.parse(
    await fs.readFile(path.join(dir, match!), 'utf8'),
  ) as Record<string, string>;
}

describe('split route activation & file grouping', () => {
  it('ignores split static shells without virtual:ai-i18n imports in buildFileGroups', () => {
    const root = '/app';
    const graph = new Map([
      [
        '/app/src/main.ts',
        {
          isEntry: true,
          importedIds: [
            '/app/src/routes/room.$roomId.tsx',
            '/app/src/shared.ts',
            '\0virtual:ai-i18n/register?module=src%2Fmain.ts',
          ],
          dynamicallyImportedIds: [],
        },
      ],
      [
        '/app/src/shared.ts',
        {
          isEntry: false,
          importedIds: ['\0virtual:ai-i18n/register?module=src%2Fshared.ts'],
          dynamicallyImportedIds: [],
        },
      ],
      [
        '/app/src/routes/room.$roomId.tsx',
        {
          isEntry: false,
          importedIds: [],
          dynamicallyImportedIds: [
            '/app/src/routes/room.$roomId.tsx?split=component',
          ],
        },
      ],
      [
        '/app/src/routes/room.$roomId.tsx?split=component',
        {
          isEntry: false,
          importedIds: [
            '\0virtual:ai-i18n',
            '\0virtual:ai-i18n/register?module=src%2Froutes%2Froom.%24roomId.tsx',
          ],
          dynamicallyImportedIds: [],
        },
      ],
    ]);

    const groups = buildFileGroups(
      root,
      graph.keys(),
      (id) => graph.get(id) ?? null,
    );
    expect(groups.get('src/main.ts')).toBe('common');
    expect(groups.get('src/shared.ts')).toBe('common');
    expect(groups.get('src/routes/room.$roomId.tsx')).toBe(
      'async/room__roomId',
    );
  });

  it('defers activation past React route code splitting and keeps lazy messages out of common', async () => {
    const root = await makeTempRoot('ai-i18n-react-split-');
    const routeFile = path.join(root, 'src', 'routes', 'room.$roomId.tsx');
    await fs.mkdir(path.dirname(routeFile), { recursive: true });
    await fs.writeFile(
      path.join(root, 'index.html'),
      '<script type="module" src="/src/main.tsx"></script>',
    );
    await fs.writeFile(
      path.join(root, 'src', 'main.tsx'),
      [
        "import { useI18n } from 'virtual:ai-i18n';",
        "import { Route as RoomRoute } from './routes/room.$roomId';",
        'export function App() {',
        '  const { t } = useI18n();',
        "  return <div>{t('首页')}{RoomRoute.path}</div>;",
        '}',
        'Object.assign(globalThis, { App, loadRoom: RoomRoute.component });',
      ].join('\n'),
    );
    await fs.writeFile(
      routeFile,
      [
        "import { useI18n } from 'virtual:ai-i18n';",
        'export function RoomPage() {',
        '  const { t } = useI18n();',
        "  return <section>{t('房间详情')}</section>;",
        '}',
        'export const Route = {',
        "  path: '/room/$roomId',",
        '  component: RoomPage,',
        '};',
      ].join('\n'),
    );
    await writeLocale(path.join(root, 'i18n'), 'en-US', {
      首页: 'Home',
      房间详情: 'Room Details',
    });

    const reactSplitPlugin: Plugin = {
      name: 'test:react-route-split',
      transform(code, id) {
        if (id === routeFile) {
          return [
            'export const Route = {',
            "  path: '/room/$roomId',",
            `  component: () => import(${JSON.stringify(`${routeFile}?split=component`)}),`,
            '};',
          ].join('\n');
        }
        if (id === `${routeFile}?split=component`) {
          return code.replace(/export const Route = \{[\s\S]*\};/m, '');
        }
      },
    };

    const result = await build({
      root,
      base: './',
      configFile: false,
      logLevel: 'silent',
      resolve: { alias: sharedAliases },
      plugins: [
        aiI18n({ dts: false, framework: 'react' }),
        reactSplitPlugin,
        reactPlugin(),
      ],
      build: { minify: false },
    });

    const outputs = buildOutputItems(result);
    const entryChunk = outputs.find(
      (item) => item.type === 'chunk' && item.isEntry,
    );
    const lazyChunk = outputs.find(
      (item) =>
        item.type === 'chunk' &&
        !item.isEntry &&
        item.code.includes('Room Details') === false &&
        item.code.includes('房间详情'),
    );
    const html = await fs.readFile(
      path.join(root, 'dist', 'index.html'),
      'utf8',
    );

    expect(entryChunk?.type).toBe('chunk');
    if (entryChunk?.type === 'chunk') {
      expect(entryChunk.code).toContain('__activateModule("src/main.tsx")');
      expect(entryChunk.code).not.toContain(
        '__activateModule("src/routes/room.$roomId.tsx")',
      );
    }
    expect(lazyChunk?.type).toBe('chunk');
    if (lazyChunk?.type === 'chunk') {
      expect(lazyChunk.code).toContain(
        '__activateModule("src/routes/room.$roomId.tsx")',
      );
      expect(html).not.toContain(lazyChunk.fileName);
    }
    expect(html).not.toContain('register');

    expect(await readLocaleJsonByGroup(root, 'en-US', 'common')).toEqual({
      首页: 'Home',
    });
    expect(
      await readLocaleJsonByGroup(root, 'en-US', 'async/room__roomId'),
    ).toEqual({
      房间详情: 'Room Details',
    });
  }, 30_000);

  it('defers activation past Vue route code splitting and keeps lazy messages out of common', async () => {
    const root = await makeTempRoot('ai-i18n-vue-split-');
    const routeFile = path.join(root, 'src', 'routes', 'Profile.vue');
    await fs.mkdir(path.dirname(routeFile), { recursive: true });
    await fs.writeFile(
      path.join(root, 'index.html'),
      '<script type="module" src="/src/main.ts"></script>',
    );
    await fs.writeFile(
      path.join(root, 'src', 'main.ts'),
      [
        "import { t } from 'virtual:ai-i18n';",
        "import { route } from './routes/Profile.vue';",
        "const nav = () => t('导航');",
        'Object.assign(globalThis, { nav, path: route.path, loadProfile: route.component });',
      ].join('\n'),
    );
    await fs.writeFile(
      routeFile,
      [
        '<script setup lang="ts">',
        "const title = 'Profile';",
        '</script>',
        '<template>',
        '  <section :data-title="title">{{ t(\'个人中心\') }}</section>',
        '</template>',
      ].join('\n'),
    );
    await writeLocale(path.join(root, 'i18n'), 'en-US', {
      导航: 'Nav',
      个人中心: 'Profile',
    });

    const vueSplitPlugin: Plugin = {
      name: 'test:vue-route-split',
      transform(code, id) {
        if (id === routeFile) {
          return [
            '<script lang="ts">',
            'export const route = {',
            "  path: '/profile',",
            `  component: () => import(${JSON.stringify(`${routeFile}?split=component`)}),`,
            '};',
            'export default {};',
            '</script>',
          ].join('\n');
        }
        if (id === `${routeFile}?split=component`) {
          return code;
        }
      },
    };

    const result = await build({
      root,
      base: './',
      configFile: false,
      logLevel: 'silent',
      resolve: { alias: sharedAliases },
      plugins: [
        aiI18n({ dts: false, framework: 'vue', autoImport: true }),
        vueSplitPlugin,
        vuePlugin(),
      ],
      build: { minify: false },
    });

    const outputs = buildOutputItems(result);
    const entryChunk = outputs.find(
      (item) => item.type === 'chunk' && item.isEntry,
    );
    const lazyChunk = outputs.find(
      (item) =>
        item.type === 'chunk' &&
        !item.isEntry &&
        item.code.includes('个人中心'),
    );
    const html = await fs.readFile(
      path.join(root, 'dist', 'index.html'),
      'utf8',
    );

    expect(entryChunk?.type).toBe('chunk');
    if (entryChunk?.type === 'chunk') {
      expect(entryChunk.code).toContain('__activateModule("src/main.ts")');
      expect(entryChunk.code).not.toContain(
        '__activateModule("src/routes/Profile.vue")',
      );
    }
    expect(lazyChunk?.type).toBe('chunk');
    if (lazyChunk?.type === 'chunk') {
      expect(lazyChunk.code).toContain(
        '__activateModule("src/routes/Profile.vue")',
      );
      expect(html).not.toContain(lazyChunk.fileName);
    }

    expect(await readLocaleJsonByGroup(root, 'en-US', 'common')).toEqual({
      导航: 'Nav',
    });
    expect(await readLocaleJsonByGroup(root, 'en-US', 'async/Profile')).toEqual(
      {
        个人中心: 'Profile',
      },
    );
  }, 30_000);

  it('keeps regular non-split Vanilla, React, and Vue dynamic imports working identically', async () => {
    const root = await makeTempRoot('ai-i18n-regular-dynamic-');
    await fs.mkdir(path.join(root, 'src'), { recursive: true });
    await fs.writeFile(
      path.join(root, 'index.html'),
      '<script type="module" src="/src/main.ts"></script>',
    );
    await fs.writeFile(
      path.join(root, 'src', 'main.ts'),
      [
        "import { t } from 'virtual:ai-i18n';",
        "export const home = () => t('入口');",
        "export const openVanilla = () => import('./vanillaLazy');",
        "export const openReact = () => import('./ReactLazy');",
        "export const openVue = () => import('./VueLazy.vue');",
      ].join('\n'),
    );
    await fs.writeFile(
      path.join(root, 'src', 'vanillaLazy.ts'),
      "import { t } from 'virtual:ai-i18n'; export const label = () => t('原生懒加载');",
    );
    await fs.writeFile(
      path.join(root, 'src', 'ReactLazy.tsx'),
      [
        "import { useI18n } from 'virtual:ai-i18n';",
        'export function ReactLazy() {',
        '  const { t } = useI18n();',
        "  return <span>{t('React 懒加载')}</span>;",
        '}',
      ].join('\n'),
    );
    await fs.writeFile(
      path.join(root, 'src', 'VueLazy.vue'),
      [
        '<script setup lang="ts">',
        "import { useI18n } from 'virtual:ai-i18n';",
        'const { t } = useI18n();',
        '</script>',
        "<template><p>{{ t('Vue 懒加载') }}</p></template>",
      ].join('\n'),
    );
    await writeLocale(path.join(root, 'i18n'), 'en-US', {
      入口: 'Entry',
      原生懒加载: 'Vanilla Lazy',
      'React 懒加载': 'React Lazy',
      'Vue 懒加载': 'Vue Lazy',
    });

    // Vanilla + React 动态分包（以 vanilla/react 模式分别构建以匹配单框架构建限制）
    const reactRoot = await makeTempRoot('ai-i18n-regular-react-');
    await fs.cp(root, reactRoot, { recursive: true });
    await fs.writeFile(
      path.join(reactRoot, 'src', 'main.ts'),
      [
        "import { t } from 'virtual:ai-i18n';",
        "const home = () => t('入口');",
        'Object.assign(globalThis, {',
        '  home,',
        "  openVanilla: () => import('./vanillaLazy'),",
        "  openReact: () => import('./ReactLazy'),",
        '});',
      ].join('\n'),
    );
    await writeLocale(path.join(reactRoot, 'i18n'), 'en-US', {
      入口: 'Entry',
      原生懒加载: 'Vanilla Lazy',
      'React 懒加载': 'React Lazy',
    });
    await build({
      root: reactRoot,
      base: './',
      configFile: false,
      logLevel: 'silent',
      resolve: { alias: sharedAliases },
      plugins: [aiI18n({ dts: false, framework: 'react' }), reactPlugin()],
      build: { minify: false },
    });
    expect(await readLocaleJsonByGroup(reactRoot, 'en-US', 'common')).toEqual({
      入口: 'Entry',
    });
    expect(
      await readLocaleJsonByGroup(reactRoot, 'en-US', 'async/vanillaLazy'),
    ).toEqual({
      原生懒加载: 'Vanilla Lazy',
    });
    expect(
      await readLocaleJsonByGroup(reactRoot, 'en-US', 'async/ReactLazy'),
    ).toEqual({
      'React 懒加载': 'React Lazy',
    });

    // Vue 动态分包
    await fs.writeFile(
      path.join(root, 'src', 'main.ts'),
      [
        "import { t } from 'virtual:ai-i18n';",
        "const home = () => t('入口');",
        'Object.assign(globalThis, {',
        '  home,',
        "  openVue: () => import('./VueLazy.vue'),",
        '});',
      ].join('\n'),
    );
    await writeLocale(path.join(root, 'i18n'), 'en-US', {
      入口: 'Entry',
      'Vue 懒加载': 'Vue Lazy',
    });
    await build({
      root,
      base: './',
      configFile: false,
      logLevel: 'silent',
      resolve: { alias: sharedAliases },
      plugins: [aiI18n({ dts: false, framework: 'vue' }), vuePlugin()],
      build: { minify: false },
    });
    expect(await readLocaleJsonByGroup(root, 'en-US', 'common')).toEqual({
      入口: 'Entry',
    });
    expect(await readLocaleJsonByGroup(root, 'en-US', 'async/VueLazy')).toEqual(
      {
        'Vue 懒加载': 'Vue Lazy',
      },
    );
  }, 30_000);
});
