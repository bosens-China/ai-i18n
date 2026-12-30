import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { pathToFileURL } from 'node:url';
import { expect, test } from 'vitest';
import { cliScript, installPlugin, runCli } from './cli-fixture.js';

const exec = promisify(execFile);
const plugin = pathToFileURL(path.resolve('packages/vite/dist/index.js')).href;

test('supports --help --json, structured INVALID_ARGS, and strict --json flag parsing', async () => {
  const help = await exec(process.execPath, [cliScript, '--help', '--json']);
  const helpJson = JSON.parse(help.stdout);
  expect(helpJson).toMatchObject({
    ok: true,
    command: 'help',
    data: {
      commands: {
        scan: expect.any(Object),
        list: expect.any(Object),
        set: expect.any(Object),
        remove: expect.any(Object),
        check: expect.any(Object),
        prune: expect.any(Object),
      },
    },
  });

  const runExpectExit = (args: string[]) =>
    exec(process.execPath, [cliScript, ...args], { env: process.env }).then(
      (res) => ({ ...res, code: 0 }),
      (error: { stdout: string; stderr: string; code: number }) => error,
    );

  // --json 作为 --search 的值时不应误开启 JSON 模式。
  const badArg = await runExpectExit(['list', '--search', '--json']);
  expect(badArg.code).toBe(1);
  expect(badArg.stdout).toBe('');
  expect(badArg.stderr).toContain('ai-i18n');

  const jsonBadArg = await runExpectExit(['list', '--unknown-flag', '--json']);
  expect(jsonBadArg.code).toBe(1);
  expect(JSON.parse(jsonBadArg.stdout)).toMatchObject({
    ok: false,
    command: 'list',
    code: 'INVALID_ARGS',
    hint: expect.any(String),
  });

  // -h / --help 作为 --value / --search 的值时不应误触发 help 输出。
  for (const args of [
    ['set', '--locale', 'en-US', '--key', 'k', '--value', '-h', '--json'],
    ['list', '--search', '--help', '--json'],
  ]) {
    const res = await runExpectExit(args);
    expect(res.code).toBe(1);
    const parsed = JSON.parse(res.stdout);
    expect(parsed.command).not.toBe('help');
    expect(parsed.ok).toBe(false);
  }
});

test('supports batch validation errors, unchanged count, --layer base inspection, and check --scan', async () => {
  const root = await fs.realpath(
    await fs.mkdtemp(path.join(os.tmpdir(), 'ai-i18n-cli-ux-')),
  );
  try {
    await installPlugin(root);
    const config = path.join(root, 'settings.mjs');
    await fs.writeFile(
      config,
      `export default { autoImport: true, dts: false, adapter: async () => { throw new Error('adapter should not run'); } };`,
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
      "const name='A'; console.log(t('提交'), t`你好 ${name}`);",
    );
    const localesDir = path.join(root, 'i18n/locales');
    await fs.mkdir(localesDir, { recursive: true });
    await fs.writeFile(
      path.join(localesDir, 'en-US.json'),
      JSON.stringify({ 提交: 'Submit', '你好 {{0}}': 'Broken' }),
    );
    await fs.writeFile(
      path.join(localesDir, 'en-US.manual.json'),
      JSON.stringify({ '你好 {{0}}': 'Hello {{0}}' }),
    );

    const cli = (...args: string[]) => runCli(root, config, args);

    // check --scan 跳过 adapter 并返回丰富的占位符修复上下文与索引新鲜度信息。
    const checkResult = await cli('check', '--scan');
    expect(checkResult).toMatchObject({
      ok: false,
      command: 'check',
      data: {
        index: { scannedAt: expect.any(String), keyCount: 2 },
        issues: [
          {
            locale: 'en-US',
            key: '你好 {{0}}',
            layer: 'base',
            kind: 'placeholder',
            source: '你好 {{0}}',
            currentValue: 'Broken',
            expectedTokens: ['{{0}}'],
            actualTokens: [],
          },
        ],
      },
    });

    // --layer base 可读取被 manual 覆盖的底层损坏值，同时保留 baseValue/manualValue。
    const baseList = await cli('list', '--locale', 'en-US', '--layer', 'base');
    expect(baseList.data.entries).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          key: '你好 {{0}}',
          layer: 'base',
          value: 'Broken',
          baseValue: 'Broken',
          manualValue: 'Hello {{0}}',
        }),
      ]),
    );

    // set 批量校验应一次性返回所有错误条目。
    const badBatch = path.join(root, 'bad-batch.json');
    await fs.writeFile(
      badBatch,
      JSON.stringify({
        unknownKey: 'X',
        '你好 {{0}}': 'Bad placeholder',
        提交: 'New Submit',
      }),
    );
    const batchError = await cli(
      'set',
      '--locale',
      'en-US',
      '--input',
      badBatch,
    );
    expect(batchError).toMatchObject({
      ok: false,
      code: 'BATCH_VALIDATION_FAILED',
      errors: [
        expect.objectContaining({ key: 'unknownKey', code: 'UNKNOWN_KEY' }),
        expect.objectContaining({
          key: '你好 {{0}}',
          code: 'PLACEHOLDER_MISMATCH',
          expectedTokens: ['{{0}}'],
          actualTokens: [],
        }),
        expect.objectContaining({
          key: '提交',
          code: 'OVERWRITE_REQUIRED',
          existingValue: 'Submit',
        }),
      ],
    });

    // 幂等值计入 unchanged，修复后 check --json 通过。
    const goodBatch = path.join(root, 'good-batch.json');
    await fs.writeFile(
      goodBatch,
      JSON.stringify({ 提交: 'Submit', '你好 {{0}}': 'Hi {{0}}' }),
    );
    expect(
      await cli(
        'set',
        '--locale',
        'en-US',
        '--input',
        goodBatch,
        '--overwrite',
      ),
    ).toMatchObject({
      ok: true,
      data: {
        locale: 'en-US',
        layer: 'base',
        keys: ['你好 {{0}}'],
        unchanged: 1,
      },
    });
    expect(await cli('check')).toMatchObject({
      ok: true,
      data: { issues: [], index: { keyCount: 2 } },
    });
  } finally {
    await fs.rm(root, { recursive: true, force: true });
  }
}, 30_000);
