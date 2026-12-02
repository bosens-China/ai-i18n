import {
  createMessageId,
  hasSameTemplateTokens,
  parseMessageId,
} from '@ai-i18n/core';
import { diagnosticMessage } from '@ai-i18n/core/diagnostics';
import { validateMessages, type Messages } from './manual-translations.js';
import type { PreparedRepository } from './repository-store.js';
import type { AiI18nOptions } from './options.js';
import { localePacketFile } from './locale-packet-path.js';

export interface LocalePlan {
  assets: Map<string, Messages>;
  groups: Record<string, Record<string, string[]>>;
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
  const assets = new Map<string, Messages>();
  const groups: LocalePlan['groups'] = Object.create(null);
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
      [...byFile].map(([file, list]) => [file, [...list].sort()]),
    );
    for (const [group, packet] of packets)
      assets.set(`locales/${localePacketFile(locale, group)}`, packet);
  }
  return { assets, groups };
}
