import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { build, preview } from 'vite';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { expect, test } from 'vitest';
import { aiI18n } from '../src/plugin/plugin';
import { readLocale, writeLocale } from '../src/store/manual-translations';
import { createLocalePackets } from '../src/runtime/packets';
import type { AiI18nOptions } from '../src/config/options';

const runtimeResolve = {
  alias: {
    '@ai-i18n/vite/runtime': path.resolve('packages/vite/src/runtime.ts'),
  },
};

async function readJsFiles(dir: string) {
  const files = (await fs.readdir(dir)).filter((file) => file.endsWith('.js'));
  return (
    await Promise.all(
      files.map((file) => fs.readFile(path.join(dir, file), 'utf8')),
    )
  ).join('\n');
}

test.each(['auto', 'single', 'custom'])(
  'emits merged locale JSON and embeds the %s loading plan',
  async (mode) => {
    const root = await fs.mkdtemp(path.join(os.tmpdir(), 'ai-i18n-build-'));
    try {
      await fs.writeFile(
        path.join(root, 'index.html'),
        `<p>t('title')</p><script type="module" src="/main.ts"></script>`,
      );
      await fs.writeFile(
        path.join(root, 'main.ts'),
        `import { t } from 'virtual:ai-i18n'; document.title=t('home'); document.onclick=()=>import('./lazy').then(m=>m.show());`,
      );
      await fs.writeFile(
        path.join(root, 'lazy.ts'),
        `import {t} from 'virtual:ai-i18n';export function show(){document.title=t('save',{comment:'git'})}`,
      );
      const directory = path.join(root, 'i18n');
      await writeLocale(directory, 'en-US', {
        home: 'Home',
        save: 'Save',
        title: 'Title',
        'retired {{0}}': 'Retired',
      });
      await writeLocale(directory, 'en-US', { home: 'Manual' }, true);
      const run = (options: AiI18nOptions) =>
        build({
          root,
          base: './',
          configFile: false,
          logLevel: 'silent',
          resolve: runtimeResolve,
          plugins: [aiI18n({ dts: false, ...options })],
          build: { minify: true },
        });
      await expect(run({ failOnMissingTranslations: true })).rejects.toThrow(
        /save#git/,
      );
      if (mode === 'single') {
        await writeLocale(directory, 'en-US', {
          'save#git': 'Commit',
          home: 'Home',
          title: 'Title',
        });
        await expect(
          run({
            failOnMissingTranslations: true,
            transformLocale: ({ messages }) => {
              delete messages.title;
              return messages;
            },
          }),
        ).rejects.toThrow(/title/);
        await writeLocale(directory, 'en-US', {
          home: 'Home',
          save: 'Save',
          title: 'Title',
        });
      }
      await run({
        failOnMissingTranslations: true,
        splitChunk:
          mode === 'single'
            ? false
            : mode === 'custom'
              ? ({ key, files }) =>
                  files.includes('lazy.ts') && key.startsWith('save')
                    ? 'pages/git'
                    : 'common'
              : undefined,
        transformLocale: ({ messages }) => ({
          ...messages,
          home: messages.home + '!',
          'save#git': '',
        }),
      });
      const folder = path.join(root, 'dist', 'locales', 'en-US');
      const findHashed = async (group: string) => {
        const dir = path.join(folder, path.dirname(group));
        const baseName = path.basename(group);
        const matches = (await fs.readdir(dir)).filter((file) =>
          new RegExp(`^${baseName}\\.[0-9a-f]{8}\\.json$`).test(file),
        );
        expect(matches).toHaveLength(1);
        return path.join(dir, matches[0]!);
      };
      const load = async (group: string) =>
        JSON.parse(await fs.readFile(await findHashed(group), 'utf8'));
      expect(await load('common')).toMatchObject({
        home: 'Manual!',
        title: 'Title',
      });
      expect(await load('common')).not.toHaveProperty('retired {{0}}');
      expect(
        await load(
          mode === 'single'
            ? 'common'
            : mode === 'custom'
              ? 'pages/git'
              : 'async/lazy',
        ),
      ).toMatchObject({ save: 'Save', 'save#git': '' });
      expect(await readLocale(directory, 'en-US')).toMatchObject({
        home: 'Home',
      });
      const js = await readJsFiles(path.join(root, 'dist/assets'));
      expect(js).not.toContain('__AI_I18N_LOCALE_');
      expect(js).toContain('../locales/');
      expect(js).not.toContain('Manual!');
      expect(await fs.readdir(path.join(directory, 'locales'))).toEqual([
        'en-US.json',
        'en-US.manual.json',
      ]);
    } finally {
      await fs.rm(root, { recursive: true, force: true });
    }
  },
  30_000,
);

test('executes the built entry and activates the JSON packet before the lazy module evaluates', async () => {
  const root = await fs.mkdtemp(
    path.join(os.tmpdir(), 'ai-i18n-runtime-build-'),
  );
  try {
    await fs.writeFile(path.join(root, 'package.json'), '{"type":"module"}');
    await fs.writeFile(
      path.join(root, 'main.ts'),
      `import { t } from 'virtual:ai-i18n'; export {setLang,getLangLoadState} from 'virtual:ai-i18n'; export const home = () => t('首页'); export const open = () => import('./lazy');`,
    );
    await fs.writeFile(
      path.join(root, 'lazy.ts'),
      `import {t} from 'virtual:ai-i18n';export const label=t('保存',{comment:'Git'});`,
    );
    await writeLocale(path.join(root, 'i18n'), 'en-US', {
      首页: 'Home',
      保存: 'Save',
    });
    await build({
      root,
      configFile: false,
      base: './',
      logLevel: 'silent',
      resolve: runtimeResolve,
      plugins: [aiI18n({ dts: false })],
      build: {
        modulePreload: false,
        lib: {
          entry: path.join(root, 'main.ts'),
          formats: ['es'],
          fileName: () => 'index.js',
        },
      },
    });
    const script = `import fs from 'node:fs/promises'; const requests=[]; globalThis.fetch=async url=>{requests.push(new URL(url).pathname.split('/locales/')[1]);return Response.json(JSON.parse(await fs.readFile(new URL(url),'utf8')))}; const app=await import('./dist/index.js'); if(requests.length) throw Error('source fetched'); const change=app.setLang('en-US'); const state=app.getLangLoadState().status; await change; const before=[...requests]; const lazy=await app.open(); await app.setLang('zh-CN');await app.setLang('en-US'); console.log(JSON.stringify({state,home:app.home(),label:lazy.label,before,requests}));`;
    const { stdout } = await promisify(execFile)(
      process.execPath,
      ['--input-type=module', '-e', script],
      { cwd: root },
    );
    const result = JSON.parse(stdout) as {
      state: string;
      home: string;
      label: string;
      before: string[];
      requests: string[];
    };
    expect(result).toEqual({
      state: 'loading',
      home: 'Home',
      label: 'Save',
      before: [expect.stringMatching(/^en-US\/common\.[0-9a-f]{8}\.json$/)],
      requests: [
        expect.stringMatching(/^en-US\/common\.[0-9a-f]{8}\.json$/),
        expect.stringMatching(/^en-US\/async\/lazy\.[0-9a-f]{8}\.json$/),
      ],
    });
    expect(result.before[0]).toBe(result.requests[0]);
  } finally {
    await fs.rm(root, { recursive: true, force: true });
  }
});

test('serves custom locale packets using the same URL in preload and runtime', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'ai-i18n-packet-url-'));
  try {
    const locale = '中文';
    await fs.writeFile(
      path.join(root, 'index.html'),
      '<script type="module" src="/main.js"></script>',
    );
    await fs.writeFile(
      path.join(root, 'main.js'),
      "import { t } from 'virtual:ai-i18n'; document.title = t('title');",
    );
    await writeLocale(path.join(root, 'i18n'), locale, { title: '标题' });
    const config = {
      root,
      base: './',
      configFile: false,
      logLevel: 'silent',
    } as const;
    await build({
      ...config,
      resolve: runtimeResolve,
      plugins: [
        aiI18n({
          dts: false,
          locales: [
            { value: 'zh-CN', label: 'Source' },
            { value: locale, label: 'Target' },
          ],
          loading: { preload: [locale] },
        }),
      ],
    });
    const server = await preview({
      ...config,
      preview: { host: '127.0.0.1', port: 0 },
    });
    try {
      const address = server.resolvedUrls!.local[0]!;
      const html = await (await fetch(address)).text();
      const href = html.match(
        /<link rel="preload" as="fetch" crossorigin href="([^"]+)"/,
      )?.[1];
      expect(href).toMatch(/common\.[0-9a-f]{8}\.json$/);
      const hash = href!.match(/common\.([0-9a-f]{8})\.json$/)![1]!;
      const preloaded = await fetch(new URL(href!, address));
      expect(preloaded.ok).toBe(true);
      expect(await preloaded.json()).toEqual({ title: '标题' });
      const packets = createLocalePackets(
        { groups: {}, hashes: { [locale]: { common: hash } } },
        new URL('locales/', address).href,
      );
      await expect(packets.load(locale)).resolves.toEqual({ title: '标题' });
    } finally {
      await server.close();
    }
  } finally {
    await fs.rm(root, { recursive: true, force: true });
  }
});

test.each(['/', './', '/app/'] as const)(
  'emits hashed HTML preload/prefetch hints and updates hashes when translations change (base=%s)',
  async (base) => {
    const root = await fs.mkdtemp(path.join(os.tmpdir(), 'ai-i18n-base-'));
    try {
      await fs.writeFile(
        path.join(root, 'index.html'),
        '<html><head></head><body><script type="module" src="/main.ts"></script></body></html>',
      );
      await fs.writeFile(
        path.join(root, 'main.ts'),
        `import { t } from 'virtual:ai-i18n'; document.title = t('home');`,
      );
      const directory = path.join(root, 'i18n');
      await writeLocale(directory, 'en-US', { home: 'Home' });
      await writeLocale(directory, 'ja-JP', { home: 'ホーム' });
      const runBuild = () =>
        build({
          root,
          base,
          configFile: false,
          logLevel: 'silent',
          resolve: runtimeResolve,
          plugins: [
            aiI18n({
              dts: false,
              locales: [
                { value: 'zh-CN', label: '中文' },
                { value: 'en-US', label: 'English' },
                { value: 'ja-JP', label: '日本語' },
              ],
              loading: { preload: ['en-US'], prefetch: ['ja-JP'] },
            }),
          ],
        });
      await runBuild();
      const firstFile = async (locale: string) =>
        (await fs.readdir(path.join(root, 'dist', 'locales', locale)))[0]!;
      const [firstEn, firstJa] = [
        await firstFile('en-US'),
        await firstFile('ja-JP'),
      ];
      expect(firstEn).toMatch(/^common\.[0-9a-f]{8}\.json$/);
      expect(firstJa).toMatch(/^common\.[0-9a-f]{8}\.json$/);
      const html = await fs.readFile(
        path.join(root, 'dist', 'index.html'),
        'utf8',
      );
      const prefix = base === './' ? './locales/' : `${base}locales/`;
      expect(html).toContain(
        `<link rel="preload" as="fetch" crossorigin href="${prefix}en-US/${firstEn}" data-ai-i18n-locale="en-US">`,
      );
      expect(html).toContain(
        `<link rel="prefetch" as="fetch" crossorigin href="${prefix}ja-JP/${firstJa}" data-ai-i18n-locale="ja-JP">`,
      );
      const builtJs = await readJsFiles(path.join(root, 'dist', 'assets'));
      expect(builtJs).toContain(
        base === './' ? '../locales/' : `${base}locales/`,
      );
      expect(builtJs).toContain(
        firstEn.match(/common\.([0-9a-f]{8})\.json$/)![1]!,
      );

      // 修改 en-US 译文后重新构建，en-US 哈希变化而 ja-JP 哈希不变。
      await writeLocale(directory, 'en-US', { home: 'Start' });
      await runBuild();
      expect(await firstFile('en-US')).not.toBe(firstEn);
      expect(await firstFile('ja-JP')).toBe(firstJa);
    } finally {
      await fs.rm(root, { recursive: true, force: true });
    }
  },
);

test('omits per-module __activateModule TLA when splitChunk is false', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'ai-i18n-single-tla-'));
  try {
    await fs.writeFile(path.join(root, 'package.json'), '{"type":"module"}');
    await fs.writeFile(
      path.join(root, 'main.ts'),
      `import { t } from 'virtual:ai-i18n'; export { setLang } from 'virtual:ai-i18n'; export const home = () => t('首页'); export const open = () => import('./lazy');`,
    );
    await fs.writeFile(
      path.join(root, 'lazy.ts'),
      `import { t } from 'virtual:ai-i18n'; export const label = t('保存');`,
    );
    await writeLocale(path.join(root, 'i18n'), 'en-US', {
      首页: 'Home',
      保存: 'Save',
    });
    await build({
      root,
      configFile: false,
      base: './',
      logLevel: 'silent',
      resolve: runtimeResolve,
      plugins: [aiI18n({ dts: false, splitChunk: false })],
      build: {
        minify: false,
        modulePreload: false,
        lib: {
          entry: path.join(root, 'main.ts'),
          formats: ['es'],
          fileName: () => 'index.js',
        },
      },
    });
    const builtJs = await readJsFiles(path.join(root, 'dist'));
    expect(builtJs).not.toContain('await __activateModule(');

    const script = `import fs from 'node:fs/promises'; const requests=[]; globalThis.fetch=async url=>{requests.push(new URL(url).pathname.split('/locales/')[1]);return Response.json(JSON.parse(await fs.readFile(new URL(url),'utf8')))}; const app=await import('./dist/index.js'); await app.setLang('en-US'); const lazy=await app.open(); console.log(JSON.stringify({home:app.home(),label:lazy.label,requests}));`;
    const { stdout } = await promisify(execFile)(
      process.execPath,
      ['--input-type=module', '-e', script],
      { cwd: root },
    );
    expect(JSON.parse(stdout)).toEqual({
      home: 'Home',
      label: 'Save',
      requests: [expect.stringMatching(/^en-US\/common\.[0-9a-f]{8}\.json$/)],
    });
  } finally {
    await fs.rm(root, { recursive: true, force: true });
  }
});

test('failOnMissingTranslations reports all incomplete locales, truncation count, and target JSON paths', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'ai-i18n-missing-all-'));
  try {
    const calls = Array.from({ length: 12 }, (_, i) => `t('k${i + 1}')`).join(
      ', ',
    );
    await fs.writeFile(
      path.join(root, 'index.html'),
      '<script type="module" src="/main.ts"></script>',
    );
    await fs.writeFile(
      path.join(root, 'main.ts'),
      `import { t } from 'virtual:ai-i18n'; console.log(${calls});`,
    );
    await writeLocale(path.join(root, 'i18n'), 'ja-JP', {
      k1: 'v1',
      k2: 'v2',
      k3: 'v3',
      k4: 'v4',
      k5: 'v5',
      k6: 'v6',
      k7: 'v7',
      k8: 'v8',
      k9: 'v9',
      k10: 'v10',
      k11: 'v11',
    });
    const runBuild = build({
      root,
      configFile: false,
      logLevel: 'silent',
      resolve: runtimeResolve,
      plugins: [
        aiI18n({
          dts: false,
          failOnMissingTranslations: true,
          locales: [
            { value: 'zh-CN', label: '中文' },
            { value: 'en-US', label: 'English' },
            { value: 'ja-JP', label: '日本語' },
          ],
        }),
      ],
      build: { write: false },
    });
    await expect(runBuild).rejects.toThrow(
      /en-US[\s\S]*i18n\/locales\/en-US\.json[\s\S]*\.\.\. \(\+2 (?:more|条)\)[\s\S]*ja-JP[\s\S]*i18n\/locales\/ja-JP\.json[\s\S]*k12[\s\S]*use-ai-i18n-cli/u,
    );
  } finally {
    await fs.rm(root, { recursive: true, force: true });
  }
});
