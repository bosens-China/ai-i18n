import fs from 'node:fs/promises';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';

// 选定应用前无法加载插件，这里的优先级须与 Vite 插件一致。
const configNames = ['ts', 'mts', 'cts', 'js', 'mjs', 'cjs'].map(
  (extension) => `ai-i18n.config.${extension}`,
);
const ignoredDirectories = new Set([
  'node_modules',
  'dist',
  'build',
  'coverage',
]);

// 目标尚未确定时，脚本还不能调用目标应用的诊断接口。
export function cliError(zh, en, details = '') {
  return new Error(`[ai-i18n] ${zh} / ${en}${details}`);
}

function isGitIgnored(targetPath, cwd) {
  try {
    // 传入 --no-index，即使文件曾被 git add -f 跟踪也能识别 .gitignore 风险。
    execFileSync('git', ['check-ignore', '-q', '--no-index', targetPath], {
      cwd,
      stdio: 'ignore',
      timeout: 2000,
    });
    return true;
  } catch {
    return false;
  }
}

// 检查译文目录或样本译文是否被 .gitignore 忽略；非 Git 仓库或缺少 git 命令时静默跳过。
export function checkLocalesGitignore(localesDir, cwd, sampleLocales) {
  const targets = sampleLocales.length ? sampleLocales : ['en-US'];
  const ignored =
    isGitIgnored(`${localesDir}${path.sep}`, cwd) ||
    targets.some((locale) =>
      isGitIgnored(
        path.join(localesDir, `${encodeURIComponent(locale)}.json`),
        cwd,
      ),
    );
  if (!ignored) return [];
  const relativeDir =
    path.relative(cwd, localesDir).split(path.sep).join('/') || 'i18n/locales';
  return [
    `[ai-i18n] 警告：${relativeDir}/ 当前被 .gitignore 忽略。i18n/locales/ 是译文唯一真实来源（source-of-truth），不应加入 .gitignore。 / Warning: ${relativeDir}/ is ignored by .gitignore. i18n/locales/ is the translation source-of-truth and should NOT be gitignored.`,
  ];
}

async function isConfigFile(file) {
  const stat = await fs.stat(file).catch((error) => {
    if (error.code !== 'ENOENT' && error.code !== 'ENOTDIR') throw error;
  });
  return stat?.isFile();
}

async function discoverConfigs(rootDirectory) {
  const candidates = [];
  let wave = [rootDirectory];
  // 并行按层扫描目录并限制并发，避免大型工作区串行阻塞或触发文件句柄上限。
  const concurrency = 32;
  while (wave.length) {
    const next = [];
    let cursor = 0;
    await Promise.all(
      Array.from({ length: Math.min(concurrency, wave.length) }, async () => {
        while (cursor < wave.length) {
          const directory = wave[cursor++];
          const entries = await fs.readdir(directory, { withFileTypes: true });
          const files = new Set(
            entries
              .filter((entry) => entry.isFile())
              .map((entry) => entry.name),
          );
          const config = configNames.find((name) => files.has(name));
          if (config) candidates.push(path.join(directory, config));
          for (const entry of entries) {
            if (
              entry.isDirectory() &&
              !entry.name.startsWith('.') &&
              !ignoredDirectories.has(entry.name)
            ) {
              next.push(path.join(directory, entry.name));
            }
          }
        }
      }),
    );
    wave = next;
  }
  return candidates.sort();
}

export async function selectConfig(input, invocationDirectory) {
  if (input !== undefined) {
    const file = path.resolve(invocationDirectory, input);
    if (await isConfigFile(file)) return fs.realpath(file);
    throw cliError(
      `找不到配置文件：${file}。`,
      `Config file not found: ${file}.`,
    );
  }
  for (const name of configNames) {
    const file = path.join(invocationDirectory, name);
    if (await isConfigFile(file)) return fs.realpath(file);
  }

  // 只枚举文件名，选定应用之前不执行任何应用配置。
  const candidates = await discoverConfigs(invocationDirectory);
  if (candidates.length === 1) return fs.realpath(candidates[0]);
  if (!candidates.length)
    throw cliError(
      '未找到 ai-i18n 配置文件。请进入目标应用目录或通过 --config 指定文件。',
      'No ai-i18n config found. Run from the target app directory or pass --config.',
    );
  const choices = candidates
    .map((candidate) => path.relative(invocationDirectory, candidate))
    .sort()
    .map((candidate) => `- ${candidate}`)
    .join('\n');
  throw cliError(
    '找到多个应用配置，请通过 --config 指定一个。',
    'Multiple app configs found. Select one with --config.',
    `\n${choices}`,
  );
}

export async function loadAgentApi(appDirectory) {
  const require = createRequire(path.join(appDirectory, 'package.json'));
  let api;
  try {
    // 只接受应用及其上级目录安装的插件，避免回退到全局 NODE_PATH。
    let directory = appDirectory;
    while (true) {
      try {
        await fs.access(
          path.join(directory, 'node_modules/@ai-i18n/vite/package.json'),
        );
        break;
      } catch (error) {
        const parent = path.dirname(directory);
        if (parent === directory) throw error;
        directory = parent;
      }
    }
    api = await import(
      pathToFileURL(require.resolve('@ai-i18n/vite/internal/agent')).href
    );
  } catch (cause) {
    throw new Error(
      '无法加载目标应用的 @ai-i18n/vite Agent 接口，请确认插件已安装且版本与 Skill 匹配。 / Cannot load the target app’s @ai-i18n/vite Agent interface; install a compatible plugin version.',
      { cause },
    );
  }
  if (api.agentContractVersion !== 1)
    throw cliError(
      'Skill 与 @ai-i18n/vite 版本不兼容。',
      'Skill and @ai-i18n/vite versions are incompatible.',
    );
  return api;
}
