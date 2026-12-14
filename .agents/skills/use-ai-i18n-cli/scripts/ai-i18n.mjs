#!/usr/bin/env node
import fs from 'node:fs/promises';
import path from 'node:path';
import { createRequire } from 'node:module';
import { parseArgs } from 'node:util';
import { pathToFileURL } from 'node:url';

const args = process.argv.slice(2);
const json = args.includes('--json');
const invocationDirectory = process.cwd();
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
function cliError(zh, en, details = '') {
  return new Error(`[ai-i18n] ${zh} / ${en}${details}`);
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

async function selectConfig(input) {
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

async function loadAgentApi(appDirectory) {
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

if (json)
  console.log =
    console.info =
    console.debug =
      (...values) => console.error(...values);
try {
  const flags = {
    scan: ['no-adapter'],
    list: ['locale', 'missing', 'search'],
    set: ['locale', 'manual', 'overwrite', 'input', 'key', 'value'],
    remove: ['locale', 'manual', 'input', 'key'],
    check: ['locale'],
    prune: ['locale', 'manual', 'dry-run'],
  };
  const spec = {
    config: { type: 'string' },
    json: { type: 'boolean' },
    locale: { type: 'string' },
    manual: { type: 'boolean' },
    missing: { type: 'boolean' },
    overwrite: { type: 'boolean' },
    'no-adapter': { type: 'boolean' },
    'dry-run': { type: 'boolean' },
    input: { type: 'string' },
    key: { type: 'string', multiple: true },
    value: { type: 'string' },
    search: { type: 'string' },
  };
  async function runCli(args) {
    const [name, ...rest] = args;
    if (!name || !Object.hasOwn(flags, name))
      throw cliError(
        '请指定 scan、list、set、remove、check 或 prune。',
        'Specify scan, list, set, remove, check or prune.',
      );
    const command = name;
    const { values } = parseArgs({ args: rest, options: spec });
    const allowed = new Set(['config', 'json', ...flags[command]]);
    for (const key of Object.keys(values))
      if (!allowed.has(key))
        throw cliError(
          `命令 ${command} 不支持 --${key}。`,
          `Command ${command} does not support --${key}.`,
        );
    // 配置文件和第三方插件本身可以写盘，因此预览也必须在加载项目之前退出。
    if (command === 'prune')
      throw cliError(
        'prune 及其预览已禁用：CLI 无法验证所有生产构建参数和入口。请核实文案已停用，再使用 Skill 脚本的 remove 命令逐项删除。删除人工校准译文时请加 --manual。',
        'Prune and its preview are disabled because the CLI cannot verify all production build options and entries. After confirming a key is unused, use the Skill script’s remove command for each key. Add --manual to remove a reviewed translation.',
      );
    const config = await selectConfig(values.config);
    const appDirectory = path.dirname(config);
    // 配置和插件中的相对操作应与从应用目录执行 Vite 时一致。
    process.chdir(appDirectory);
    const {
      hasSameTemplateTokens,
      parseMessageId,
      diagnosticMessage,
      parseProtocolJson,
      loadAiI18nConfig,
      ExtractionIndex,
      normalizeOptions,
      readLocaleLayers,
      validateMessages,
      withLocaleWriteLock,
      writeLocale,
      scanConfiguredProject,
    } = await loadAgentApi(appDirectory);
    function invalid(zh, en) {
      throw new Error(diagnosticMessage(`[ai-i18n] ${zh}`, `[ai-i18n] ${en}`));
    }
    async function payload(file) {
      let text;
      if (file === '-') {
        const chunks = [];
        for await (const chunk of process.stdin)
          chunks.push(Buffer.from(chunk));
        text = Buffer.concat(chunks).toString('utf8');
      } else
        text = await fs.readFile(
          path.resolve(invocationDirectory, file),
          'utf8',
        );
      return parseProtocolJson(text, file).value;
    }
    const success = (data) => ({ ok: true, command, data });
    if (command === 'scan')
      return success(
        await scanConfiguredProject(
          config,
          { logLevel: 'silent' },
          undefined,
          !values['no-adapter'],
        ),
      );
    const loaded = await loadAiI18nConfig(config);
    const { sourceLang, locales } = normalizeOptions(loaded.options);
    const targets = locales
      .map((l) => l.value)
      .filter((value) => value !== sourceLang);
    const locale = values.locale;
    if (locale !== undefined && !targets.includes(locale))
      invalid(
        `未知目标语言“${locale}”。`,
        `Unknown target locale "${locale}".`,
      );
    const directory = loaded.options.directory;
    // remove 允许删除已停用或旧版 key，不应依赖本地提取缓存索引。
    const active =
      command === 'remove'
        ? undefined
        : await new ExtractionIndex(loaded.root).load();
    if (command === 'set' || command === 'remove') {
      if (!locale)
        invalid(
          '请通过 --locale 指定目标语言。',
          'Specify a target with --locale.',
        );
      const layer = values.manual ? 'manual' : 'base';
      if (values.input && (values.key || values.value !== undefined))
        invalid(
          '--input 与 --key/--value 不能同时使用。',
          'Use --input separately from --key/--value.',
        );
      const input = values.input ? await payload(values.input) : undefined;
      return withLocaleWriteLock(directory, locale, async () => {
        const { base, manual } = await readLocaleLayers(directory, locale);
        const messages = values.manual ? manual : base;
        let keys;
        if (command === 'set') {
          if (
            !values.input &&
            (values.key?.length !== 1 || values.value === undefined)
          )
            invalid(
              'set 需要 --input 或一组 --key 与 --value。',
              'set requires --input or a single --key and --value pair.',
            );
          const entries = validateMessages(
            values.input
              ? input
              : Object.fromEntries([[values.key[0], values.value]]),
            'set',
          );
          keys = [];
          for (const [key, value] of Object.entries(entries)) {
            if (!Object.hasOwn(active, key))
              invalid(`未知文案“${key}”。`, `Unknown key "${key}".`);
            if (!hasSameTemplateTokens(parseMessageId(key).source, value))
              invalid(
                `文案“${key}”占位符不一致。`,
                `Placeholder mismatch for "${key}".`,
              );
            if (messages[key] === value) continue;
            if (Object.hasOwn(messages, key) && !values.overwrite)
              invalid(
                `更新已有译文“${key}”需要 --overwrite。`,
                `Updating existing translation "${key}" requires --overwrite.`,
              );
            messages[key] = value;
            keys.push(key);
          }
        } else {
          const selection = values.input ? input : values.key;
          if (
            !Array.isArray(selection) ||
            !selection.length ||
            selection.some((k) => typeof k !== 'string')
          )
            invalid(
              'remove 需要 --key 或包含 key 数组的 --input。',
              'remove requires --key or --input containing an array of keys.',
            );
          keys = [...new Set(selection)].filter((k) =>
            Object.hasOwn(messages, k),
          );
          for (const key of keys) delete messages[key];
        }
        if (keys.length)
          await writeLocale(directory, locale, messages, values.manual);
        return success({ locale, layer, keys });
      });
    }
    const entries = [];
    const issues = [];
    for (const target of locale ? [locale] : targets) {
      const { base, manual, merged } = await readLocaleLayers(
        directory,
        target,
      );
      for (const [key, locations] of Object.entries(active)) {
        const layer = Object.hasOwn(manual, key)
          ? 'manual'
          : Object.hasOwn(base, key)
            ? 'base'
            : 'missing';
        if (
          command === 'list' &&
          (!values.missing || layer === 'missing') &&
          (!values.search || key.includes(values.search))
        )
          entries.push({
            locale: target,
            key,
            ...parseMessageId(key),
            locations,
            layer,
            value: layer === 'missing' ? null : merged[key],
          });
        if (command === 'check' && layer === 'missing')
          issues.push({ locale: target, key, kind: 'missing' });
      }
      for (const [layer, messages] of [
        ['base', base],
        ['manual', manual],
      ]) {
        if (command === 'check')
          for (const [key, value] of Object.entries(messages)) {
            if (!hasSameTemplateTokens(parseMessageId(key).source, value))
              issues.push({ locale: target, key, layer, kind: 'placeholder' });
          }
      }
    }
    if (command === 'check')
      return { ok: !issues.length, command, data: { issues } };
    return success({ entries });
  }

  const result = await runCli(args);
  process.stdout.write(
    `${JSON.stringify(result, null, json ? undefined : 2)}\n`,
  );
  if (!result.ok) process.exitCode = 1;
} catch (cause) {
  const detail = cause instanceof Error ? cause.message : String(cause);
  if (json)
    process.stdout.write(
      `${JSON.stringify({ ok: false, command: args[0] ?? null, error: detail })}\n`,
    );
  else console.error(detail);
  process.exitCode = 1;
}
