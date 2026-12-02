import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { build, preview } from 'vite';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { expect, test } from 'vitest';
import { aiI18n } from '../src/plugin';
import { readLocale, writeLocale } from '../src/manual-translations';
import { createLocalePackets } from '../src/locale-packets';
import type { AiI18nOptions } from '../src/options';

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
          resolve: {
            alias: {
              '@ai-i18n/vite/runtime': path.resolve(
                'packages/vite/src/runtime.ts',
              ),
            },
          },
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
      const load = async (name: string) =>
        JSON.parse(
          await fs.readFile(path.join(folder, `${name}.json`), 'utf8'),
        );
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
      const assets = path.join(root, 'dist/assets');
      const js = (
        await Promise.all(
          (await fs.readdir(assets))
            .filter((f) => f.endsWith('.js'))
            .map((f) => fs.readFile(path.join(assets, f), 'utf8')),
        )
      ).join('\n');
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
      resolve: {
        alias: {
          '@ai-i18n/vite/runtime': path.resolve('packages/vite/src/runtime.ts'),
        },
      },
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
    expect(JSON.parse(stdout)).toEqual({
      state: 'loading',
      home: 'Home',
      label: 'Save',
      before: ['en-US/common.json'],
      requests: ['en-US/common.json', 'en-US/async/lazy.json'],
    });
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
      resolve: {
        alias: {
          '@ai-i18n/vite/runtime': path.resolve('packages/vite/src/runtime.ts'),
        },
      },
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
      expect(href).toBeTruthy();
      const preloaded = await fetch(new URL(href!, address));
      expect(preloaded.ok).toBe(true);
      expect(await preloaded.json()).toEqual({ title: '标题' });
      const packets = createLocalePackets(
        {},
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
