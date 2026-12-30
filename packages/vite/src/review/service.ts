import {
  createMessageId,
  hasSameTemplateTokens,
  parseMessageId,
} from '@ai-i18n/core';
import type {
  ReviewEntry,
  ReviewMutationInput,
  ReviewService,
  ReviewSnapshot,
} from '@ai-i18n/core';
import type { ViteDevServer } from 'vite';
import { createDevStateQueue } from '../state/dev-state-queue.js';
import type { AiI18nPluginApi } from '../plugin/api.js';
import {
  readLocale,
  readLocaleLayers,
  withLocaleWriteLock,
  writeLocale,
} from '../store/manual-translations.js';
import {
  locationFile,
  refreshReviewFiles,
  reviewLocations,
  scanReviewLocations,
} from './locations.js';
import { assertMutation, assertUpdate, ReviewProblem } from './validation.js';

export function createRepositoryReviewService(
  server: ViteDevServer,
  api: AiI18nPluginApi,
): ReviewService {
  const { sourceLang } = api.options;
  const locales = api.options.locales.filter(
    (locale) => locale.value !== sourceLang,
  );
  const run = createDevStateQueue();
  let excluded = new Set<string>();
  function validateLocale(locale: string) {
    if (!locales.some((option) => option.value === locale))
      throw new ReviewProblem(
        'UNKNOWN_LOCALE',
        400,
        '目标语言不存在。',
        'Unknown target locale.',
      );
  }

  async function snapshot(locale = locales[0]?.value): Promise<ReviewSnapshot> {
    await api.ready();
    if (locale !== undefined) validateLocale(locale);
    const layers =
      locale === undefined
        ? undefined
        : await readLocaleLayers(api.store().directory, locale);
    const entries: ReviewEntry[] = [];
    const files = new Set<string>();
    for (const [key, locations] of await reviewLocations(api, excluded)) {
      const message = parseMessageId(key);
      const base = layers?.base[key] ?? null;
      const manual = layers?.manual[key] ?? null;
      const entry: ReviewEntry = { key, ...message, locations, base, manual };
      if (message.comment && base === null && manual === null) {
        const globalKey = createMessageId(message.source);
        entry.fallback =
          layers?.manual[globalKey] ?? layers?.base[globalKey] ?? null;
      }
      entries.push(entry);
      for (const location of locations) files.add(locationFile(location));
    }
    return {
      sourceLang,
      locales: locales.map((locale) => ({ ...locale })),
      files: [...files].sort(),
      entries: entries.sort((a, b) => a.key.localeCompare(b.key)),
    };
  }

  async function mutate(input: ReviewMutationInput, value?: string) {
    validateLocale(input.locale);
    if (
      value !== undefined &&
      !hasSameTemplateTokens(parseMessageId(input.key).source, value)
    ) {
      throw new ReviewProblem(
        'TEMPLATE_TOKEN_MISMATCH',
        400,
        '译文必须保留原文中的全部模板占位符。',
        'The translation must preserve every template token from the source.',
      );
    }
    await api.ready();
    const locations =
      (await reviewLocations(api, excluded)).get(input.key) ?? [];
    await refreshReviewFiles(server, api, locations);
    // 刷新后的内存提取结果决定写入资格，避免把失效的磁盘索引当作有效文案。
    const wrote = await api.runStateTask(async () => {
      const active = Object.values(api.state().snapshot().extracted).some(
        (file) =>
          !excluded.has(file.source) &&
          file.messages.some((message) => message.id === input.key),
      );
      if (!active)
        throw new ReviewProblem(
          'UNKNOWN_MESSAGE',
          400,
          '文案已不存在，请重新扫描。',
          'The message is no longer active. Scan again.',
        );
      const directory = api.store().directory;
      const manual = input.layer === 'manual';
      return withLocaleWriteLock(directory, input.locale, async () => {
        const messages = await readLocale(directory, input.locale, manual);
        if (messages[input.key] === value) return false;
        if (value === undefined) delete messages[input.key];
        else messages[input.key] = value;
        await writeLocale(directory, input.locale, messages, manual, {
          validated: true,
        });
        return true;
      });
    });
    try {
      return await snapshot(input.locale);
    } catch (cause) {
      // 只有本次请求已写盘，才提示客户端通过读快照恢复。
      if (!wrote) throw cause;
      throw new ReviewProblem(
        'WRITE_COMMITTED_SNAPSHOT_FAILED',
        500,
        '更改已写入，但审校快照刷新失败。请重新获取该语言的快照，无需重复提交。',
        'Your changes were saved, but the review snapshot could not be refreshed. Fetch the snapshot for this locale again without resubmitting the change.',
      );
    }
  }

  return {
    getSnapshot: (locale) => run(() => snapshot(locale)),
    scan: (locale) =>
      run(async () => {
        await api.ready();
        excluded = await scanReviewLocations(server, api);
        return snapshot(locale);
      }),
    set: (input) =>
      run(() => {
        assertUpdate(input);
        return mutate(input, input.value);
      }),
    remove: (input) =>
      run(() => {
        assertMutation(input);
        return mutate(input);
      }),
  };
}
