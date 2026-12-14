import { createHash } from 'node:crypto';
import {
  createMessageId,
  hasSameTemplateTokens,
  parseMessageId,
} from '@ai-i18n/core';
import { diagnosticMessage } from '@ai-i18n/core/diagnostics';
import {
  validateMessages,
  type Messages,
} from '../store/manual-translations.js';
import type { PreparedRepository } from '../store/repository-store.js';
import type { AiI18nOptions } from '../config/options.js';
import { localePacketFile } from '../runtime/packet-path.js';

export interface LocalePlan {
  /** 待输出的语言包静态资源：资源路径 -> 最终 JSON 文本 */
  assets: Map<string, string>;
  /** 每个语言下非 common 模块关联的分包列表 */
  groups: Record<string, Record<string, string[]>>;
  /** 每个语言下各分包的 8 位内容哈希 */
  hashes: Record<string, Record<string, string>>;
}

export async function transformLocaleMessages(
  prepared: PreparedRepository,
  transform: AiI18nOptions['transformLocale'],
): Promise<PreparedRepository> {
  if (!transform) return prepared;
  const translations = new Map<string, Messages>();
  for (const [locale, merged] of prepared.translations) {
    const messages = await transform({ locale, messages: { ...merged } });
    translations.set(locale, validateMessages(messages, 'transformLocale'));
  }
  return { ...prepared, translations };
}

export function planLocaleOutput(
  prepared: PreparedRepository,
  fileGroups: Map<string, string>,
  options: Pick<AiI18nOptions, 'splitChunk'>,
): LocalePlan {
  const assets = new Map<string, string>();
  const groups: LocalePlan['groups'] = Object.create(null);
  const hashes: LocalePlan['hashes'] = Object.create(null);
  const filesByKey = new Map<string, Set<string>>();
  for (const message of prepared.catalog.messages) {
    // 注解 key 的兜底全局译文也需要跟随使用它的模块加载。
    for (const key of new Set([message.key, createMessageId(message.source)])) {
      const files = filesByKey.get(key) ?? new Set();
      for (const file of message.files) files.add(file);
      filesByKey.set(key, files);
    }
  }
  for (const [locale, messages] of prepared.translations) {
    const packets = new Map<string, Messages>([
      ['common', Object.create(null)],
    ]);
    const byFile = new Map<string, Set<string>>();
    for (const [key, value] of Object.entries(messages)) {
      const sources = filesByKey.get(key);
      if (!sources) continue;
      if (!hasSameTemplateTokens(parseMessageId(key).source, value))
        throw new Error(
          diagnosticMessage(
            `[ai-i18n] 译文“${locale}/${key}”的占位符与原文不一致。`,
            `[ai-i18n] Translation placeholders differ from the source for "${locale}/${key}".`,
          ),
        );
      const files = [...sources].sort();
      const group =
        typeof options.splitChunk === 'function'
          ? options.splitChunk({ key, files, value })
          : options.splitChunk === false || files.length !== 1
            ? 'common'
            : (fileGroups.get(files[0]!) ?? 'common');
      if (
        typeof group !== 'string' ||
        !group
          .split('/')
          .every((part) => /^[\p{L}\p{N}_-][\p{L}\p{N}._-]*$/u.test(part))
      )
        throw new Error(
          diagnosticMessage(
            `[ai-i18n] 无效的译文分包路径“${group}”。`,
            `[ai-i18n] Invalid locale chunk path "${group}".`,
          ),
        );
      const packet = packets.get(group) ?? (Object.create(null) as Messages);
      packet[key] = value;
      packets.set(group, packet);
      if (group !== 'common')
        for (const file of files) {
          const list = byFile.get(file) ?? new Set<string>();
          list.add(group);
          byFile.set(file, list);
        }
    }
    groups[locale] = Object.fromEntries(
      [...byFile]
        .sort(([left], [right]) => (left < right ? -1 : left > right ? 1 : 0))
        .map(([file, list]) => [file, [...list].sort()]),
    );
    const localeHashes: Record<string, string> = Object.create(null);
    for (const [group, packet] of [...packets.entries()].sort(
      ([left], [right]) => (left < right ? -1 : left > right ? 1 : 0),
    )) {
      // 按稳定键序序列化并基于最终 JSON 文本计算短哈希，避免相同内容因键序波动导致缓存失效。
      const source = `${JSON.stringify(sortMessages(packet))}\n`;
      const hash = createHash('sha256')
        .update(source)
        .digest('hex')
        .slice(0, 8);
      localeHashes[group] = hash;
      assets.set(`locales/${localePacketFile(locale, group, hash)}`, source);
    }
    hashes[locale] = localeHashes;
  }
  return { assets, groups, hashes };
}

function sortMessages(messages: Messages): Messages {
  const sorted = Object.create(null) as Messages;
  for (const key of Object.keys(messages).sort()) {
    sorted[key] = messages[key]!;
  }
  return sorted;
}
