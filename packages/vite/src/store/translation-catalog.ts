import { createMessageId, type ExtractedFile } from '@ai-i18n/core';
import { diagnosticMessage } from '@ai-i18n/core/diagnostics';
import type {
  TranslationCatalog,
  TranslationCatalogEntry,
} from './translation-adapter.js';

export function buildTranslationCatalog(
  sourceLang: string,
  locales: readonly string[],
  files: readonly ExtractedFile[],
): TranslationCatalog {
  const messages = new Map<
    string,
    { entry: Omit<TranslationCatalogEntry, 'files'>; files: Set<string> }
  >();
  for (const file of files) {
    for (const message of file.messages) {
      if (createMessageId(message.source, message) !== message.id)
        throw new Error(
          diagnosticMessage(
            `[ai-i18n] 文案“${file.source}”的身份与原文不一致。`,
            `[ai-i18n] Message identity in "${file.source}" does not match its source.`,
          ),
        );
      let item = messages.get(message.id);
      if (!item) {
        item = {
          entry: {
            key: message.id,
            source: message.source,
            ...(message.comment ? { comment: message.comment } : {}),
          },
          files: new Set<string>(),
        };
        messages.set(message.id, item);
      }
      item.files.add(file.source);
    }
  }
  return {
    sourceLang,
    locales,
    messages: [...messages.values()]
      .map(({ entry, files }) => ({ ...entry, files: [...files] }))
      .sort((a, b) => a.key.localeCompare(b.key)),
  };
}
