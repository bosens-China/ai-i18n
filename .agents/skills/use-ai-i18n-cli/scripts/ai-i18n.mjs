#!/usr/bin/env node
import fs from 'node:fs/promises';
import path from 'node:path';
import { parseArgs } from 'node:util';
import {
  checkLocalesGitignore,
  cliError,
  loadAgentApi,
  selectConfig,
} from './cli-helpers.mjs';

const args = process.argv.slice(2);
const json = args.includes('--json');
const invocationDirectory = process.cwd();

if (json)
  console.log =
    console.info =
    console.debug =
      (...values) => console.error(...values);
try {
  const flags = {
    scan: ['no-adapter'],
    list: ['locale', 'missing', 'unused', 'search'],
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
    unused: { type: 'boolean' },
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
    if (command === 'list' && values.missing && values.unused)
      throw cliError(
        '--missing 与 --unused 不能同时使用。',
        '--missing and --unused cannot be used together.',
      );
    // 配置文件和第三方插件本身可以写盘，因此预览也必须在加载项目之前退出。
    if (command === 'prune')
      throw cliError(
        'prune 及其预览已禁用：CLI 无法验证所有生产构建参数和入口。请核实文案已停用，再使用 Skill 脚本的 remove 命令逐项删除。删除人工校准译文时请加 --manual。',
        'Prune and its preview are disabled because the CLI cannot verify all production build options and entries. After confirming a key is unused, use the Skill script’s remove command for each key. Add --manual to remove a reviewed translation.',
      );
    const config = await selectConfig(values.config, invocationDirectory);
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
    if (command === 'scan') {
      const scanData = await scanConfiguredProject(
        config,
        { logLevel: 'silent' },
        undefined,
        !values['no-adapter'],
      );
      const warnings = checkLocalesGitignore(
        path.join(scanData.i18n_directory, 'locales'),
        appDirectory,
        scanData.locales?.map((item) => item.locale) ?? [],
      );
      if (warnings.length) scanData.warnings = warnings;
      return success(scanData);
    }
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
      if (command === 'list' && values.unused) {
        // 未单独翻译的带 comment 活跃文案会在运行时借用同原文全局译文兜底，不能将该全局键判为 unused。
        const fallbackKeys = new Set();
        for (const activeKey of Object.keys(active)) {
          const parsed = parseMessageId(activeKey);
          if (parsed.comment !== undefined && !Object.hasOwn(merged, activeKey))
            fallbackKeys.add(
              parsed.source.replaceAll('\\', '\\\\').replaceAll('#', '\\#'),
            );
        }
        for (const key of Object.keys(merged).sort()) {
          if (Object.hasOwn(active, key) || fallbackKeys.has(key)) continue;
          if (values.search && !key.includes(values.search)) continue;
          const inBase = Object.hasOwn(base, key);
          const inManual = Object.hasOwn(manual, key);
          entries.push({
            locale: target,
            key,
            ...parseMessageId(key),
            locations: [],
            layer: inManual ? 'manual' : 'base',
            layers: [
              ...(inBase ? ['base'] : []),
              ...(inManual ? ['manual'] : []),
            ],
            value: merged[key],
          });
        }
        continue;
      }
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
    if (command === 'check') {
      const warnings = checkLocalesGitignore(
        path.join(directory, 'locales'),
        appDirectory,
        locale ? [locale] : targets,
      );
      return {
        ok: !issues.length,
        command,
        data: {
          issues,
          ...(warnings.length ? { warnings } : {}),
        },
      };
    }
    return success({ entries });
  }

  const result = await runCli(args);
  if (!json && result.data?.warnings?.length) {
    for (const warning of result.data.warnings) console.warn(warning);
  }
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
