import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { expect, test } from 'vitest';
import { cliScript, installPlugin, runCli } from './cli-fixture.js';

test('selects a workspace app before loading its plugin, config and Vite environment', async () => {
  const root = await fs.realpath(
    await fs.mkdtemp(path.join(os.tmpdir(), 'ai-i18n-workspace-')),
  );
  const skill = await fs.mkdtemp(path.join(os.tmpdir(), 'ai-i18n-skill-'));
  try {
    const app = path.join(root, 'apps', 'web');
    await installPlugin(app);
    const script = path.join(skill, 'ai-i18n.mjs');
    await fs.cp(path.dirname(cliScript), skill, { recursive: true });
    const configName = 'ai-i18n.config.ts';
    const config = path.join(app, configName);
    const list = (cwd: string, selected?: string) =>
      runCli(cwd, selected, ['list', '--missing'], 'en-US', script);
    expect(await list(root)).toMatchObject({
      ok: false,
      error: expect.stringContaining('No ai-i18n config found'),
    });
    await fs.writeFile(path.join(app, 'package.json'), '{"type":"module"}');
    await fs.writeFile(config, 'export default {autoImport:true,dts:false};');
    await fs.writeFile(
      path.join(app, 'vite.config.ts'),
      `import { aiI18n } from '@ai-i18n/vite';
       export default { input: process.cwd() + '/app.html', plugins: [aiI18n()] };`,
    );
    await fs.writeFile(
      path.join(app, 'app.html'),
      '<script type="module" src="/main.ts"></script>',
    );
    await fs.writeFile(path.join(app, 'main.ts'), "console.log(t('保存'));");
    expect(
      await runCli(
        root,
        path.relative(root, config),
        ['scan', '--no-adapter'],
        'en-US',
        script,
      ),
    ).toMatchObject({
      ok: true,
      data: {
        root: expect.stringContaining('web'),
        entries: ['app.html'],
        message_count: 1,
      },
    });
    const ignored = path.join(root, 'node_modules', 'copied-app');
    await fs.mkdir(ignored, { recursive: true });
    await fs.writeFile(
      path.join(ignored, configName),
      'throw Error("ignored");',
    );
    const result = {
      ok: true,
      data: { entries: [{ key: '保存', locale: 'en-US' }] },
    };
    const alternative = path.join(app, 'ai-i18n.config.cjs');
    await fs.writeFile(
      alternative,
      'module.exports = {autoImport:true,dts:false,directory:"alt-i18n",locales:[{value:"zh-CN",label:"Chinese"},{value:"ja",label:"Japanese"}]};',
    );
    expect(await list(root)).toMatchObject(result);
    expect(await list(root, 'typo.ts')).toMatchObject({
      ok: false,
      error: expect.stringContaining('Config file not found'),
    });

    const other = path.join(app, 'nested', 'ai-i18n.config.mts');
    await fs.mkdir(path.dirname(other));
    await fs.writeFile(other, 'throw Error("unselected config executed");');
    const ambiguous = await list(root);
    expect(ambiguous).toMatchObject({
      ok: false,
      code: 'MULTIPLE_CONFIGS',
      candidates: [
        path.relative(root, config),
        path.relative(root, other),
      ].sort(),
      error: expect.stringContaining('Multiple app configs found'),
    });
    expect(ambiguous.error).toContain(path.relative(root, config));
    expect(ambiguous.error).toContain(path.relative(root, other));
    expect(ambiguous.error).not.toContain(path.relative(root, alternative));
    expect(await list(app)).toMatchObject(result);
    expect(await list(root, path.relative(root, config))).toMatchObject(result);
    const alternateScan = await runCli(
      root,
      path.relative(root, alternative),
      ['scan', '--no-adapter'],
      'en-US',
      script,
    );
    expect(alternateScan, alternateScan.error).toMatchObject({
      ok: true,
      data: { i18n_directory: path.join(app, 'alt-i18n'), message_count: 1 },
    });

    await fs.writeFile(path.join(root, 'batch.json'), '{"保存":"Save"}');
    expect(
      await runCli(
        root,
        path.relative(root, config),
        ['set', '--locale', 'en-US', '--input', 'batch.json'],
        'en-US',
        script,
      ),
    ).toMatchObject({ ok: true });
    expect(
      JSON.parse(
        await fs.readFile(path.join(app, 'i18n/locales/en-US.json'), 'utf8'),
      ),
    ).toEqual({ 保存: 'Save' });
  } finally {
    await fs.rm(root, { recursive: true, force: true });
    await fs.rm(skill, { recursive: true, force: true });
  }
}, 15_000);
