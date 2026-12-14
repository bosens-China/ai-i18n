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
  const messages = new Map<string, TranslationCatalogEntry>();
  for (const file of files) {
    for (const message of file.messages) {
      if (createMessageId(message.source, message) !== message.id)
        throw new Error(
          diagnosticMessage(
            `[ai-i18n] 文案“${file.source}”的身份与原文不一致。`,
            `[ai-i18n] Message identity in "${file.source}" does not match its source.`,
          ),
        );
      const entry = messages.get(message.id) ?? {
        key: message.id,
        source: message.source,
        ...(message.comment ? { comment: message.comment } : {}),
        files: [],
      };
      if (!entry.files.includes(file.source)) entry.files.push(file.source);
      messages.set(message.id, entry);
    }
  }
  return {
    sourceLang,
    locales,
    messages: [...messages.values()].sort((a, b) => a.key.localeCompare(b.key)),
  };
}
