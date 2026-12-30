import path from 'node:path';
import type { ExtractedFile } from '@ai-i18n/core';
import { ExtractionIndex } from './extraction-index.js';
import {
  readLocaleLayers,
  withLocaleWriteLock,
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
    const targetLocales = [
      ...new Set(locales.filter((value) => value !== sourceLang)),
    ];
    // 各语言的过滤基线与写锁相互独立，并行调用适配器并按目标语言顺序组装结果。
    const entries = await Promise.all(
      targetLocales.map(async (locale): Promise<[string, Messages]> => {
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
          const incoming = result[locale];
          // 适配器没有返回新译文时，跳过写锁与重读两层 JSON。
          if (
            !incoming ||
            !Object.entries(incoming).some(
              ([key, value]) =>
                value !== null && !Object.hasOwn(layers.merged, key),
            )
          ) {
            return [locale, merged];
          }
          // 外部请求不占用锁；提交时在锁内重读并保留已经存在的译文。
          merged = await withLocaleWriteLock(
            this.directory,
            locale,
            async () => {
              const current = await readLocaleLayers(this.directory, locale);
              let changed = false;
              for (const [key, value] of Object.entries(incoming)) {
                if (value !== null && !Object.hasOwn(current.merged, key)) {
                  current.base[key] = value;
                  changed = true;
                }
              }
              if (changed)
                await writeLocale(this.directory, locale, current.base, false, {
                  validated: true,
                });
              return { ...current.base, ...current.manual };
            },
          );
        }
        return [locale, merged];
      }),
    );
    const translations = new Map<string, Messages>(entries);
    return { files, catalog, translations };
  }
}
