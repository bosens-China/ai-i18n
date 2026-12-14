import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { once } from 'node:events';
import { promisify } from 'node:util';
import { pathToFileURL } from 'node:url';
import { expect, test } from 'vitest';
import { cliScript, installPlugin, runCli } from './cli-fixture.js';
import { ExtractionIndex } from '../src/store/extraction-index.js';

const exec = promisify(execFile);
const plugin = pathToFileURL(path.resolve('packages/vite/dist/index.js')).href;

test('scans a top-level input and validates a complete batch before writing', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'ai-i18n-cli-'));
  try {
    await installPlugin(root);
    const config = path.join(root, 'settings.mjs');
    await fs.writeFile(
      config,
      `export default {autoImport:true,dts:'generated.d.ts',adapter:async () => {throw Error('adapter called')}}`,
    );
    await fs.writeFile(
      path.join(root, 'vite.config.mjs'),
      `import { aiI18n } from ${JSON.stringify(plugin)};
       export default {
         input: { app: 'app.html' },
         plugins: [aiI18n({ configFile: 'settings.mjs' })],
         resolve: { alias: { '@ai-i18n/vite/runtime': ${JSON.stringify(path.resolve('packages/vite/dist/runtime.js'))} } },
       };`,
    );
    await fs.writeFile(
      path.join(root, 'app.html'),
      '<script type="module" src="/main.ts"></script>',
    );
    await fs.writeFile(
      path.join(root, 'main.ts'),
      "const name='A'; console.log(t('提交',{comment:'Git'}),t`你好 ${name}`);",
    );
    const cli = (...args: string[]) => runCli(root, config, args);
    expect(await cli('scan', '--no-adapter')).toMatchObject({
      ok: true,
      data: { entries: ['app.html'], message_count: 2 },
    });
    const en = ['--locale', 'en-US'];
    const keys = (await cli('list', '--missing', ...en)).data.entries.map(
      (item: { key: string }) => item.key,
    );
    expect(keys.sort()).toEqual(['你好 {{0}}', '提交#Git']);
    const input = path.join(root, 'batch.json');
    await fs.writeFile(
      input,
      JSON.stringify({ '提交#Git': 'Commit', '你好 {{0}}': 'Hello' }),
    );
    expect(await cli('set', ...en, '--input', input)).toMatchObject({
      ok: false,
      error: expect.stringContaining('你好'),
    });
    expect((await cli('check')).data.issues).toHaveLength(2);
    await fs.writeFile(
      input,
      JSON.stringify({ '提交#Git': 'Commit', '你好 {{0}}': 'Hello {{0}}' }),
    );
    expect(await cli('set', ...en, '--input', input)).toMatchObject({
      ok: true,
      data: { layer: 'base' },
    });
    expect(
      await cli(
        'set',
        ...en,
        '--key',
        '提交#Git',
        '--value',
        'Review',
        '--manual',
      ),
    ).toMatchObject({ ok: true, data: { layer: 'manual' } });
    expect(await cli('remove', ...en, '--key', '提交#Git')).toMatchObject({
      ok: true,
      data: { layer: 'base' },
    });
    expect(await cli('list', ...en, '--search', 'Git')).toMatchObject({
      data: { entries: [{ layer: 'manual', value: 'Review' }] },
    });
    expect(await cli('check')).toMatchObject({
      ok: true,
      data: { issues: [] },
    });
    for (const file of ['dist', 'generated.d.ts'])
      await expect(fs.access(path.join(root, file))).rejects.toMatchObject({
        code: 'ENOENT',
      });
    await fs.writeFile(path.join(root, 'i18n/locales/en-US.json'), '{"bad":');
    expect(await cli('check')).toMatchObject({
      ok: false,
      error: expect.stringContaining('en-US.json'),
    });
  } finally {
    await fs.rm(root, { recursive: true, force: true });
  }
}, 30_000);

test('preserves both updates when one CLI writer waits on stdin', async () => {
  const root = await fs.realpath(
    await fs.mkdtemp(path.join(os.tmpdir(), 'ai-i18n-cli-concurrent-')),
  );
  try {
    await installPlugin(root);
    const config = path.join(root, 'settings.mjs');
    await fs.writeFile(
      config,
      `if (process.argv.includes('--input')) {
        process.stdin.on('newListener', (event) => {
          if (event === 'readable') process.stderr.write('waiting for input');
        });
      }
      export default {};`,
    );
    const index = new ExtractionIndex(root);
    await fs.mkdir(path.dirname(index.filename), { recursive: true });
    await fs.writeFile(
      index.filename,
      JSON.stringify({ first: ['main.ts:1:1'], second: ['main.ts:2:1'] }),
    );
    const args = ['set', '--locale', 'en-US'];
    const first = exec(
      process.execPath,
      [cliScript, ...args, '--input', '-', '--config', config, '--json'],
      { cwd: root, timeout: 10_000 },
    );
    try {
      // 确认第一条命令已进入 stdin 读取，再让第二条命令落盘。
      await Promise.race([
        once(first.child.stderr!, 'data'),
        first.then(() => {
          throw new Error('Expected the CLI to wait for stdin.');
        }),
      ]);
      expect(
        await runCli(root, config, [
          ...args,
          '--key',
          'second',
          '--value',
          'Second',
        ]),
      ).toMatchObject({ ok: true });
      first.child.stdin!.end(JSON.stringify({ first: 'First' }));
      expect(JSON.parse((await first).stdout)).toMatchObject({ ok: true });
      const json = await fs.readFile(
        path.join(root, 'i18n/locales/en-US.json'),
        'utf8',
      );
      expect(JSON.parse(json)).toEqual({ first: 'First', second: 'Second' });
    } finally {
      first.child.kill();
      await first.catch(() => undefined);
    }
  } finally {
    await fs.rm(root, { recursive: true, force: true });
  }
}, 15_000);

test('prune refuses before loading project code and preserves production-only keys and build outputs', async () => {
  const root = await fs.realpath(
    await fs.mkdtemp(path.join(os.tmpdir(), 'ai-i18n-prune-')),
  );
  try {
    await installPlugin(root);
    const config = path.join(root, 'settings.mjs');
    await fs.writeFile(
      config,
      `import { appendFileSync } from 'node:fs';
      appendFileSync('config-loads', 'i18n\\n'); export default {};`,
    );
    await fs.writeFile(
      path.join(root, 'vite.config.mjs'),
      `
      import { appendFileSync } from 'node:fs';
      import { aiI18n } from ${JSON.stringify(plugin)};
      appendFileSync('config-loads', 'vite\\n');
      export default { build: { emptyOutDir: false }, plugins: [
        aiI18n({ configFile: 'settings.mjs' }), {
          name: 'production-page',
          config(config, { command }) {
            if (command === 'build' && config.base === './')
              return { input: ['index.html', 'extra.html'] };
          },
          buildEnd() { appendFileSync('dist/report.jsonl', '{}\\n'); },
        }],
        resolve: { alias: { '@ai-i18n/vite/runtime': ${JSON.stringify(path.resolve('packages/vite/dist/runtime.js'))} } },
      };`,
    );
    await fs.writeFile(path.join(root, 'index.html'), '<p>Home</p>');
    await fs.writeFile(path.join(root, 'extra.html'), "<p>t('extra')</p>");
    const locales = path.join(root, 'i18n/locales');
    await fs.mkdir(locales, { recursive: true });
    const base = path.join(locales, 'en-US.json');
    const manual = path.join(locales, 'en-US.manual.json');
    await fs.writeFile(base, JSON.stringify({ extra: 'Extra', old: 'Old' }));
    await fs.writeFile(manual, JSON.stringify({ extra: 'Reviewed' }));
    await fs.mkdir(path.join(root, 'dist'));
    await exec(
      process.execPath,
      [path.resolve('node_modules/vite/bin/vite.js'), 'build', '--base=./'],
      { cwd: root },
    );
    const index = new ExtractionIndex(root);
    expect(await index.load()).toHaveProperty('extra');
    const report = path.join(root, 'dist/report.jsonl');
    expect(await fs.readFile(report, 'utf8')).toContain('{}');
    const files = [
      base,
      manual,
      index.filename,
      report,
      path.join(root, 'config-loads'),
      path.join(root, 'dist/extra.html'),
    ];
    const readFiles = () =>
      Promise.all(files.map((file) => fs.readFile(file, 'utf8')));
    const before = await readFiles();
    for (const [args, language, expected] of [
      [[], 'en-US', 'Prune and its preview are disabled'],
      [['--locale', 'zh-CN', '--manual'], 'zh-CN', 'prune 及其预览已禁用'],
      [
        ['--dry-run', '--manual'],
        'en-US',
        'Prune and its preview are disabled',
      ],
    ] as const) {
      expect(await runCli(root, config, ['prune', ...args], language)).toEqual({
        ok: false,
        command: 'prune',
        error: expect.stringContaining(expected),
      });
      expect(await readFiles()).toEqual(before);
    }
  } finally {
    await fs.rm(root, { recursive: true, force: true });
  }
}, 30_000);

test('reports a missing or incompatible target project Agent interface', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'ai-i18n-no-plugin-'));
  try {
    const config = path.join(root, 'settings.mjs');
    await fs.writeFile(config, 'export default {};');
    const missing = await runCli(root, config, ['check']);
    expect(missing).toMatchObject({
      ok: false,
      error: expect.stringContaining('Cannot load the target app'),
    });
    const pluginDir = path.join(root, 'node_modules', '@ai-i18n', 'vite');
    await fs.mkdir(pluginDir, { recursive: true });
    await fs.writeFile(
      path.join(pluginDir, 'package.json'),
      JSON.stringify({
        type: 'module',
        exports: { './internal/agent': './agent.js' },
      }),
    );
    await fs.writeFile(
      path.join(pluginDir, 'agent.js'),
      'export const agentContractVersion = 2;',
    );
    const incompatible = await runCli(root, config, ['check']);
    expect(incompatible).toMatchObject({
      ok: false,
      error: expect.stringContaining('versions are incompatible'),
    });
  } finally {
    await fs.rm(root, { recursive: true, force: true });
  }
});

test('removes obsolete keys without requiring an existing ExtractionIndex cache file', async () => {
  const root = await fs.realpath(
    await fs.mkdtemp(path.join(os.tmpdir(), 'ai-i18n-cli-remove-')),
  );
  try {
    await installPlugin(root);
    const config = path.join(root, 'settings.mjs');
    await fs.writeFile(config, 'export default {};');
    const localesDir = path.join(root, 'i18n/locales');
    await fs.mkdir(localesDir, { recursive: true });
    const baseFile = path.join(localesDir, 'en-US.json');
    const manualFile = path.join(localesDir, 'en-US.manual.json');
    await fs.writeFile(
      baseFile,
      JSON.stringify({ obsolete: 'Old', keep: 'Keep' }),
    );
    await fs.writeFile(manualFile, JSON.stringify({ obsolete: 'Manual Old' }));

    // 确认本地提取索引尚不存在，remove 依然可以独立删除过时 key。
    const index = new ExtractionIndex(root);
    await expect(fs.access(index.filename)).rejects.toMatchObject({
      code: 'ENOENT',
    });

    const removeBase = await runCli(root, config, [
      'remove',
      '--locale',
      'en-US',
      '--key',
      'obsolete',
      '--key',
      'absent',
    ]);
    expect(removeBase).toEqual({
      ok: true,
      command: 'remove',
      data: { locale: 'en-US', layer: 'base', keys: ['obsolete'] },
    });
    expect(JSON.parse(await fs.readFile(baseFile, 'utf8'))).toEqual({
      keep: 'Keep',
    });
    expect(JSON.parse(await fs.readFile(manualFile, 'utf8'))).toEqual({
      obsolete: 'Manual Old',
    });

    const removeManual = await runCli(root, config, [
      'remove',
      '--locale',
      'en-US',
      '--key',
      'obsolete',
      '--manual',
    ]);
    expect(removeManual).toEqual({
      ok: true,
      command: 'remove',
      data: { locale: 'en-US', layer: 'manual', keys: ['obsolete'] },
    });
    expect(JSON.parse(await fs.readFile(manualFile, 'utf8'))).toEqual({});

    const removeAbsent = await runCli(root, config, [
      'remove',
      '--locale',
      'en-US',
      '--key',
      'absent',
    ]);
    expect(removeAbsent).toEqual({
      ok: true,
      command: 'remove',
      data: { locale: 'en-US', layer: 'base', keys: [] },
    });
  } finally {
    await fs.rm(root, { recursive: true, force: true });
  }
});
