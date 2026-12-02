import { createMessageId, hasSameTemplateTokens } from '@ai-i18n/core';
import type { LangOption, ReviewMessage, ReviewSnapshot } from '@ai-i18n/core';
import { indexLocations } from './extraction-index.js';
import { fileExists } from './json-files.js';
import {
  readLocale,
  readLocaleLayers,
  writeLocale,
} from './manual-translations.js';
import { parseMessageId } from '@ai-i18n/core';
import { ReviewProblem } from './review-problem.js';
import type {
  ReviewOverrideTarget,
  ReviewOverrideUpdate,
  ReviewService,
} from './review-service.js';
import type { ProjectState } from './project-state.js';
import type { FileStore } from './file-store.js';
import type { DevStateTaskRunner } from './dev-state-queue.js';

interface Options {
  sourceLang: string;
  locales: readonly LangOption[];
  ready(): Promise<void>;
  refreshTarget?(files: readonly string[]): Promise<void>;
  state(): ProjectState;
  store(): FileStore;
  runStateTask: DevStateTaskRunner;
}

function problem(code: string, zh: string, en: string): ReviewProblem {
  return new ReviewProblem(code, 400, zh, en);
}

export function createRepositoryReviewService(options: Options): ReviewService {
  const targetLocales = options.locales.filter(
    (locale) => locale.value !== options.sourceLang,
  );
  async function activeLocations(full = false) {
    const snapshot = options.state().snapshot();
    const index = options.store().repository.index;
    const locations = indexLocations(Object.values(snapshot.extracted));
    if (full && (await fileExists(index.filename))) {
      for (const [key, list] of Object.entries(await index.load())) {
        const other = list.filter(
          (item) => !snapshot.seen.includes(item.replace(/:\d+:\d+$/, '')),
        );
        if (other.length)
          Object.defineProperty(locations, key, {
            value: [
              ...(Object.hasOwn(locations, key) ? locations[key]! : []),
              ...other,
            ],
            enumerable: true,
            configurable: true,
          });
      }
    }
    return locations;
  }

  async function snapshot(full = false): Promise<ReviewSnapshot> {
    await options.ready();
    const active = await activeLocations(full);
    const messages = new Map<string, ReviewMessage>();
    for (const [key, locations] of Object.entries(active)) {
      const item: ReviewMessage = {
        message: parseMessageId(key),
        translations: Object.create(null),
        overrides: [],
        occurrences: [],
      };
      for (const location of locations) {
        const [, sourceFile, line, column] = /^(.*):(\d+):(\d+)$/u.exec(
          location,
        )!;
        let occurrence = item.occurrences.find(
          (o) => o.sourceFile === sourceFile,
        );
        if (!occurrence) {
          occurrence = { sourceFile: sourceFile!, locations: [] };
          item.occurrences.push(occurrence);
        }
        occurrence.locations.push({
          line: Number(line),
          column: Number(column),
        });
      }
      messages.set(key, item);
    }
    for (const { value: locale } of targetLocales) {
      const { base, manual } = await readLocaleLayers(
        options.store().directory,
        locale,
      );
      for (const [key, item] of messages) {
        item.translations[locale] = base[key] ?? null;
        if (Object.hasOwn(manual, key))
          item.overrides.push({ locale, value: manual[key]! });
      }
    }
    return {
      sourceLang: options.sourceLang,
      locales: targetLocales.map((locale) => ({ ...locale })),
      messages: [...messages.values()].sort((a, b) =>
        createMessageId(a.message.source, a.message).localeCompare(
          createMessageId(b.message.source, b.message),
        ),
      ),
    };
  }

  async function mutate(
    target: ReviewOverrideTarget,
    value: string | undefined,
  ) {
    await options.ready();
    const key = createMessageId(target.message.source, target.message);
    if (options.refreshTarget) {
      const indexed = await activeLocations(true);
      const locations = Object.hasOwn(indexed, key) ? indexed[key]! : [];
      await options.refreshTarget([
        ...new Set(locations.map((item) => item.replace(/:\d+:\d+$/, ''))),
      ]);
    }
    return options.runStateTask(async () => {
      if (target.location || target.file)
        throw problem(
          'UNSUPPORTED_SCOPE',
          '校准作用于完整文案 key。',
          'Calibration applies to the complete message key.',
        );
      if (!targetLocales.some((locale) => locale.value === target.locale))
        throw problem(
          'UNKNOWN_LOCALE',
          '目标语言不存在。',
          'Unknown target locale.',
        );
      if (
        value !== undefined &&
        !hasSameTemplateTokens(target.message.source, value)
      )
        throw problem(
          'TEMPLATE_TOKEN_MISMATCH',
          '人工译文必须保留原文中的全部模板占位符。',
          'The reviewed translation must preserve every template token from the source.',
        );
      const found = Object.hasOwn(
        await activeLocations(!options.refreshTarget),
        key,
      );
      if (!found)
        throw problem(
          'UNKNOWN_MESSAGE',
          '目标文案或文件范围已不存在，请重新扫描后重试。',
          'The message or file scope is no longer active. Scan again and retry.',
        );
      const directory = options.store().directory;
      const current = await readLocale(directory, target.locale, true);
      const changed =
        value === undefined
          ? Object.hasOwn(current, key)
          : current[key] !== value;
      if (!changed) return { changed: false, affectedModuleCount: 0 };
      if (value === undefined) delete current[key];
      else current[key] = value;
      await writeLocale(directory, target.locale, current, true);
      return { changed: true, affectedModuleCount: 0 };
    });
  }

  return {
    snapshot,
    setOverride: (update: ReviewOverrideUpdate) => mutate(update, update.value),
    deleteOverride: (target: ReviewOverrideTarget) => mutate(target, undefined),
  };
}
