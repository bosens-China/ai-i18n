import fs from 'node:fs/promises';
import path from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { expect } from 'vitest';

const exec = promisify(execFile);
export const cliScript = path.resolve(
  '.agents/skills/use-ai-i18n-cli/scripts/ai-i18n.mjs',
);

export async function installPlugin(root: string) {
  const scope = path.join(root, 'node_modules', '@ai-i18n');
  await fs.mkdir(scope, { recursive: true });
  await fs.symlink(
    path.resolve('packages/vite'),
    path.join(scope, 'vite'),
    'junction',
  );
}

export async function runCli(
  root: string,
  config: string | undefined,
  args: string[],
  diagnosticLocale = 'en-US',
  script = cliScript,
) {
  try {
    return JSON.parse(
      (
        await exec(
          process.execPath,
          [
            script,
            ...args,
            ...(config !== undefined ? ['--config', config] : []),
            '--json',
          ],
          {
            cwd: root,
            env: {
              ...process.env,
              AI_I18N_DIAGNOSTIC_LOCALE: diagnosticLocale,
            },
          },
        )
      ).stdout,
    );
  } catch (error) {
    const { stdout, code } = error as { stdout: string; code: number };
    expect(code).toBe(1);
    return JSON.parse(stdout);
  }
}
