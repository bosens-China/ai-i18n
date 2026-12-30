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
const VALUE_FLAGS = new Set([
  '--config',
  '--locale',
  '--input',
  '--key',
  '--value',
  '--search',
  '--layer',
]);

export class CliError extends Error {
  constructor(code, message, extras = {}) {
    super(message);
    this.name = 'CliError';
    this.code = code;
    if (extras.candidates) this.candidates = extras.candidates;
    if (extras.hint) this.hint = extras.hint;
    if (extras.errors) this.errors = extras.errors;
  }
}

// 目标尚未确定时，脚本还不能调用目标应用的诊断接口。
export function cliError(code, zh, en, extras = {}) {
  const details = extras.details ?? '';
  return new CliError(code, `[ai-i18n] ${zh} / ${en}${details}`, extras);
}

/** 严格按选项语义检测布尔 flag，避免 --value/--search 的参数值误触发 --json 或 --help/-h。 */
function hasBooleanFlag(argv, targets) {
  for (let index = 0; index < argv.length; index++) {
    const token = argv[index];
    if (token === '--') break;
    if (targets.has(token)) return true;
    if (VALUE_FLAGS.has(token)) index++;
  }
  return false;
}

export function detectJsonFlag(argv) {
  return hasBooleanFlag(argv, new Set(['--json']));
}

export function detectHelpFlag(argv) {
  return hasBooleanFlag(argv, new Set(['--help', '-h']));
}

export function buildHelpPayload() {
  return {
    usage: 'node "$SKILL_DIR/scripts/ai-i18n.mjs" <command> [flags...] [--json]',
    note: 'Command must precede flags. Pass --help or -h for usage.',
    commands: {
      scan: {
        flags: ['--config <file>', '--no-adapter', '--json'],
        summary: 'Traverse Vite entries and rebuild ExtractionIndex cache.',
      },
      list: {
        flags: [
          '--config <file>',
          '--locale <locale>',
          '--missing | --unused',
          '--layer <base|manual>',
          '--search <text>',
          '--json',
        ],
        summary: 'List active or unused keys with base/manual layer details.',
      },
      set: {
        flags: [
          '--config <file>',
          '--locale <locale>',
          '--key <key> --value <val> | --input <file|->',
          '--manual',
          '--overwrite',
          '--json',
        ],
        summary: 'Validate full batch and write translations (default: base layer).',
      },
      remove: {
        flags: [
          '--config <file>',
          '--locale <locale>',
          '--key <key>... | --input <file|->',
          '--manual',
          '--json',
        ],
        summary: 'Remove explicitly named keys without requiring an index cache.',
      },
      check: {
        flags: ['--config <file>', '--locale <locale>', '--scan', '--json'],
        summary:
          'Verify missing translations, placeholders, and .gitignore safety (--scan runs a read-only scan with adapter disabled first).',
      },
      prune: {
        flags: ['--config <file>', '--locale <locale>', '--manual', '--dry-run'],
        summary: 'Disabled; use list --unused and confirmed remove instead.',
      },
    },
  };
}

export function classifyError(cause) {
  if (cause instanceof CliError) {
    return {
      code: cause.code,
      error: cause.message,
      ...(cause.candidates ? { candidates: cause.candidates } : {}),
      ...(cause.errors ? { errors: cause.errors } : {}),
      ...(cause.hint ? { hint: cause.hint } : {}),
    };
  }
  const error = cause instanceof Error ? cause.message : String(cause);
  if (cause?.name === 'DuplicateJsonKeyError') {
    return {
      code: 'DUPLICATE_JSON_KEY',
      error,
      hint: 'Deduplicate keys in the reported JSON file and retry.',
    };
  }
  if (/Location index missing|未找到位置索引/u.test(error)) {
    return {
      code: 'INDEX_MISSING',
      error,
      hint: 'Run: scan --json (or check --scan --json) first.',
    };
  }
  if (/Invalid location index|位置索引无效/u.test(error)) {
    return {
      code: 'INDEX_INVALID',
      error,
      hint: 'Run: scan --json to rebuild the extraction index.',
    };
  }
  if (/Invalid JSON file|JSON 文件.*无效/u.test(error)) {
    return {
      code: 'INVALID_JSON',
      error,
      hint: 'Fix the malformed JSON file and retry.',
    };
  }
  if (/Could not lock|无法锁定/u.test(error)) {
    return {
      code: 'WRITE_LOCK_FAILED',
      error,
      hint: 'Wait for concurrent CLI/Review/adapter writers and retry.',
    };
  }
  return { code: 'CLI_ERROR', error };
}

function isGitIgnored(targetPath, cwd) {
  try {
    // 传入 --no-index 与 --，避免路径以连字符开头并识别曾被强制跟踪的忽略风险。
    execFileSync('git', ['check-ignore', '-q', '--no-index', '--', targetPath], {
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
          let entries;
          try {
            entries = await fs.readdir(directory, { withFileTypes: true });
          } catch (error) {
            if (
              error?.code === 'EACCES' ||
              error?.code === 'EPERM' ||
              error?.code === 'ENOENT'
            )
              continue;
            throw error;
          }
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
      'CONFIG_NOT_FOUND',
      `找不到配置文件：${file}。`,
      `Config file not found: ${file}.`,
      { hint: 'Verify the path passed to --config.' },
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
      'NO_CONFIG_FOUND',
      '未找到 ai-i18n 配置文件。请进入目标应用目录或通过 --config 指定文件。',
      'No ai-i18n config found. Run from the target app directory or pass --config.',
      { hint: 'Run from the Vite app root or pass --config <file> after <command>.' },
    );
  const relativeCandidates = candidates
    .map((candidate) => path.relative(invocationDirectory, candidate))
    .sort();
  const choices = relativeCandidates.map((candidate) => `- ${candidate}`).join('\n');
  throw cliError(
    'MULTIPLE_CONFIGS',
    '找到多个应用配置，请通过 --config 指定一个。',
    'Multiple app configs found. Select one with --config.',
    {
      details: `\n${choices}`,
      candidates: relativeCandidates,
      hint: `Retry with: <command> --config ${relativeCandidates[0]} --json`,
    },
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
  } catch {
    throw new CliError(
      'AGENT_API_UNAVAILABLE',
      '无法加载目标应用的 @ai-i18n/vite Agent 接口，请确认插件已安装且版本与 Skill 匹配。 / Cannot load the target app’s @ai-i18n/vite Agent interface; install a compatible plugin version.',
      { hint: 'Install a compatible @ai-i18n/vite version in the target app.' },
    );
  }
  if (api.agentContractVersion !== 1)
    throw cliError(
      'INCOMPATIBLE_CONTRACT',
      'Skill 与 @ai-i18n/vite 版本不兼容。',
      'Skill and @ai-i18n/vite versions are incompatible.',
      { hint: 'Upgrade @ai-i18n/vite or the use-ai-i18n-cli Skill to match contract v1.' },
    );
  return api;
}
