import fs from 'node:fs/promises';
import { parseArgs } from 'node:util';
import {
  createMessageId,
  hasSameTemplateTokens,
  parseMessageId,
} from '@ai-i18n/core';
import { diagnosticMessage } from '@ai-i18n/core/diagnostics';
import { parseProtocolJson } from '@ai-i18n/core/internal/files';
import { loadAiI18nConfig } from './config.js';
import { ExtractionIndex } from './extraction-index.js';
import { normalizeOptions } from './plugin-utils.js';
import {
  readLocaleLayers,
  validateMessages,
  writeLocale,
} from './manual-translations.js';
import { scanConfiguredProject } from './scan.js';

const flags = {
  scan: ['no-adapter'],
  list: ['locale', 'missing', 'search'],
  set: ['locale', 'manual', 'overwrite', 'input', 'key', 'value'],
  remove: ['locale', 'manual', 'input', 'key'],
  check: ['locale'],
  prune: ['locale', 'manual', 'dry-run'],
} as const;
type Command = keyof typeof flags;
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
} as const;
function invalid(zh: string, en: string): never {
  throw new Error(diagnosticMessage(`[ai-i18n] ${zh}`, `[ai-i18n] ${en}`));
}

async function payload(file: string) {
  let text: string;
  if (file === '-') {
    const chunks: Buffer[] = [];
    for await (const chunk of process.stdin) chunks.push(Buffer.from(chunk));
    text = Buffer.concat(chunks).toString('utf8');
  } else text = await fs.readFile(file, 'utf8');
  return parseProtocolJson(text, file).value;
}

export async function runCli(args: string[]) {
  const [name, ...rest] = args;
  if (!name || !Object.hasOwn(flags, name))
    invalid(
      '请指定 scan、list、set、remove、check 或 prune。',
      'Specify scan, list, set, remove, check or prune.',
    );
  const command = name as Command;
  const { values } = parseArgs({ args: rest, options: spec });
  const allowed = new Set<string>(['config', 'json', ...flags[command]]);
  for (const key of Object.keys(values))
    if (!allowed.has(key))
      invalid(
        `命令 ${command} 不支持 --${key}。`,
        `Command ${command} does not support --${key}.`,
      );
  const config = values.config ?? 'ai-i18n.config.ts';
  const success = (data: unknown) => ({ ok: true, command, data });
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
    invalid(`未知目标语言“${locale}”。`, `Unknown target locale "${locale}".`);
  const directory = loaded.options.directory!;
  const index = new ExtractionIndex(loaded.root);
  // prune 重新扫描可达入口，防止旧索引导致误删；扫描期间关闭适配器。
  if (command === 'prune')
    await scanConfiguredProject(
      config,
      { logLevel: 'silent' },
      undefined,
      false,
    );
  const active = await index.load();
  if (command === 'set' || command === 'remove') {
    if (!locale)
      invalid(
        '请通过 --locale 指定目标语言。',
        'Specify a target with --locale.',
      );
    const { base, manual } = await readLocaleLayers(directory, locale);
    const messages = values.manual ? manual : base;
    const layer = values.manual ? 'manual' : 'base';
    if (values.input && (values.key || values.value !== undefined))
      invalid(
        '--input 与 --key/--value 不能同时使用。',
        'Use --input separately from --key/--value.',
      );
    const input = values.input ? await payload(values.input) : undefined;
    let keys: string[];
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
          : Object.fromEntries([[values.key![0], values.value]]),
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
      keys = [...new Set<string>(selection)].filter((k) =>
        Object.hasOwn(messages, k),
      );
      for (const key of keys) delete messages[key];
    }
    if (keys.length)
      await writeLocale(directory, locale, messages, values.manual);
    return success({ locale, layer, keys });
  }
  const entries = [];
  const issues: {
    locale: string;
    key: string;
    kind: 'missing' | 'placeholder';
    layer?: 'manual' | 'base';
  }[] = [];
  const removed = [];
  const retained = new Set(Object.keys(active));
  for (const key of Object.keys(active))
    retained.add(createMessageId(parseMessageId(key).source));
  for (const target of locale ? [locale] : targets) {
    const { base, manual, merged } = await readLocaleLayers(directory, target);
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
    ] as const) {
      if (command === 'check')
        for (const [key, value] of Object.entries(messages)) {
          if (!hasSameTemplateTokens(parseMessageId(key).source, value))
            issues.push({ locale: target, key, layer, kind: 'placeholder' });
        }
      if (command === 'prune' && (layer === 'base' || values.manual)) {
        const keys = Object.keys(messages).filter((key) => !retained.has(key));
        removed.push({ locale: target, layer, keys });
        if (keys.length && !values['dry-run']) {
          for (const key of keys) delete messages[key];
          await writeLocale(directory, target, messages, layer === 'manual');
        }
      }
    }
  }
  if (command === 'check')
    return { ok: !issues.length, command, data: { issues } };
  return command === 'list'
    ? success({ entries })
    : success({ dryRun: !!values['dry-run'], removed });
}
