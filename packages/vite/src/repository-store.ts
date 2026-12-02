import path from 'node:path';
import type { ExtractedFile } from '@ai-i18n/core';
import { ExtractionIndex } from './extraction-index.js';
import {
  readLocaleLayers,
  writeLocale,
  type Messages,
} from './manual-translations.js';
import { buildTranslationCatalog } from './translation-catalog.js';
import {
  validateTranslationSnapshot,
  type TranslationAdapter,
} from './translation-adapter.js';

export type PreparedRepository = Awaited<
  ReturnType<RepositoryStore['prepare']>
>;

export class RepositoryStore {
  readonly directory: string;
  readonly index: ExtractionIndex;
  constructor(
    readonly root: string,
    directory = 'i18n',
  ) {
    this.directory = path.resolve(root, directory);
    this.index = new ExtractionIndex(root);
  }

  async prepare(
    files: readonly ExtractedFile[],
    sourceLang: string,
    locales: readonly string[],
    adapter?: TranslationAdapter,
  ) {
    const catalog = buildTranslationCatalog(sourceLang, locales, files);
    const translations = new Map<string, Messages>();
    // 各语言的过滤基线不同，按目标语言调用，避免把已翻译项送入适配器。
    for (const locale of locales.filter((value) => value !== sourceLang)) {
      const layers = await readLocaleLayers(this.directory, locale);
      const missing = catalog.messages.filter(
        (message) => !Object.hasOwn(layers.merged, message.key),
      );
      let merged = layers.merged;
      if (adapter && missing.length) {
        const request = { ...catalog, locales: [locale], messages: missing };
        const result = validateTranslationSnapshot(
          request,
          await adapter(request),
        );
        // 等待外部服务期间文件可能被人工编辑；提交前再读一次并保留现有值。
        const current = await readLocaleLayers(this.directory, locale);
        let changed = false;
        for (const [key, value] of Object.entries(result[locale] ?? {})) {
          if (value !== null && !Object.hasOwn(current.merged, key)) {
            current.base[key] = value;
            changed = true;
          }
        }
        if (changed) await writeLocale(this.directory, locale, current.base);
        merged = { ...current.base, ...current.manual };
      }
      translations.set(locale, merged);
    }
    return { files, catalog, translations };
  }
}
