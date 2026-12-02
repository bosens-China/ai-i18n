import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { pathToFileURL } from 'node:url';
import { expect, test } from 'vitest';

const exec = promisify(execFile);
const bin = path.resolve('packages/vite/dist/bin.js');

test('runs all six published CLI commands, validating a complete batch before writing', async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'ai-i18n-cli-'));
  try {
    const config = path.join(root, 'settings.mjs');
    const plugin = pathToFileURL(
      path.resolve('packages/vite/dist/index.js'),
    ).href;
    await fs.writeFile(
      config,
      `export default {autoImport:true,dts:false,adapter:async () => {throw Error('adapter called')}}`,
    );
    await fs.writeFile(
      path.join(root, 'vite.config.mjs'),
      `import {aiI18n} from ${JSON.stringify(plugin)}; export default { plugins:[aiI18n({configFile:'settings.mjs'})] };`,
    );
    await fs.writeFile(
      path.join(root, 'index.html'),
      '<script type="module" src="/main.ts"></script>',
    );
    await fs.writeFile(
      path.join(root, 'main.ts'),
      "const name='A'; console.log(t('提交',{comment:'Git'}),t`你好 ${name}`);",
    );
    const cli = async (...args: string[]) => {
      try {
        return JSON.parse(
          (
            await exec(
              process.execPath,
              [bin, ...args, '--config', config, '--json'],
              { cwd: root },
            )
          ).stdout,
        );
      } catch (error) {
        const { stdout, code } = error as { stdout: string; code: number };
        expect(code).toBe(1);
        return JSON.parse(stdout);
      }
    };
    expect(await cli('scan', '--no-adapter')).toMatchObject({
      ok: true,
      data: { message_count: 2 },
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
    await fs.writeFile(
      path.join(root, 'main.ts'),
      "console.log(t('提交',{comment:'Git'}));",
    );
    expect(await cli('prune', '--dry-run')).toMatchObject({
      ok: true,
      data: {
        dryRun: true,
        removed: [{ layer: 'base', keys: ['你好 {{0}}'] }],
      },
    });
    expect(await cli('prune')).toMatchObject({
      ok: true,
      data: { dryRun: false, removed: [{ keys: ['你好 {{0}}'] }] },
    });
    const base = path.join(root, 'i18n/locales/en-US.json');
    expect(JSON.parse(await fs.readFile(base, 'utf8'))).toEqual({});
    await fs.writeFile(base, '{"bad":');
    expect(await cli('check')).toMatchObject({
      ok: false,
      error: expect.stringContaining('en-US.json'),
    });
  } finally {
    await fs.rm(root, { recursive: true, force: true });
  }
}, 30_000);
