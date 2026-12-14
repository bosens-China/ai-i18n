import fs from 'node:fs';
import type { LangOption } from '@ai-i18n/core';
import { diagnosticMessage } from '@ai-i18n/analyzer';
import { normalizePath } from 'vite';
import { localePath } from '../store/file-store-paths.js';
import type { NormalizedAiI18nOptions } from '../state/project-state-types.js';
import type { AiI18nLocaleLoadingOptions } from './options.js';

export function rejectRemovedOptions(options: object): void {
  for (const name of ['provider', 'remote', 'translationMemory', 'cleanup']) {
    if (name in options) {
      throw new TypeError(
        diagnosticMessage(
          `[ai-i18n] ${name} 已移除，请使用一次性 adapter 与 locales/*.manual.json。`,
          `[ai-i18n] ${name} has been removed. Use the one-shot adapter and locales/*.manual.json.`,
        ),
      );
    }
  }
  if ('cache' in options) {
    throw new TypeError(
      diagnosticMessage(
        '[ai-i18n] 顶层 cache 已移除；人工译文请写入 locales/*.manual.json，外部翻译请使用 adapter。',
        '[ai-i18n] Top-level cache has been removed. Write manual translations to locales/*.manual.json or use an adapter for external translations.',
      ),
    );
  }
  if ('review' in options) {
    throw new TypeError(
      diagnosticMessage(
        '[ai-i18n] review 配置已移除，请在 Vite plugins 中单独注册 aiI18nReview()。',
        '[ai-i18n] The review option has been removed; register aiI18nReview() separately in Vite plugins.',
      ),
    );
  }
}

export function normalizeOptions(options: {
  sourceLang?: string;
  defaultLang?: string;
  locales?: readonly LangOption[];
  persist?: boolean | { key: string };
  loading?: AiI18nLocaleLoadingOptions;
}): NormalizedAiI18nOptions {
  const sourceLang = options.sourceLang ?? 'zh-CN';
  const defaults =
    sourceLang === 'zh-CN'
      ? [
          { value: 'zh-CN', label: '中文' },
          { value: 'en-US', label: 'English' },
        ]
      : [{ value: sourceLang, label: sourceLang }];
  const locales = (options.locales ?? defaults).map((locale) => ({
    ...locale,
  }));
  const values = new Set(locales.map((locale) => locale.value));
  const defaultLang = options.defaultLang ?? sourceLang;
  if (!locales.length) {
    throw new Error(
      diagnosticMessage(
        '[ai-i18n] locales 不能为空。',
        '[ai-i18n] locales must not be empty.',
      ),
    );
  }
  // 按实际编码后的文件名比较，两层在大小写不敏感的文件系统上也必须唯一。
  const paths = [...values].flatMap((locale) =>
    [false, true].map((manual) => localePath('', locale, manual).toLowerCase()),
  );
  if (
    new Set(paths).size !== paths.length ||
    [...values].some(
      (value) => !value.trim() || value === '.' || value === '..',
    )
  ) {
    throw new Error(
      diagnosticMessage(
        '[ai-i18n] 语言标识不能与其他译文路径冲突。',
        '[ai-i18n] Locale identifiers must map to distinct, valid file paths.',
      ),
    );
  }
  if (values.size !== locales.length) {
    throw new Error(
      diagnosticMessage(
        '[ai-i18n] locales 中的 value 不能重复。',
        '[ai-i18n] locale values must be unique.',
      ),
    );
  }
  if (!values.has(sourceLang)) {
    throw new Error(
      diagnosticMessage(
        '[ai-i18n] sourceLang 必须匹配 locales 中的某个 value。',
        '[ai-i18n] sourceLang must match a value in locales.',
      ),
    );
  }
  if (!values.has(defaultLang)) {
    throw new Error(
      diagnosticMessage(
        '[ai-i18n] defaultLang 必须匹配 locales 中的某个 value。',
        '[ai-i18n] defaultLang must match a value in locales.',
      ),
    );
  }
  const persist = normalizePersist(options.persist ?? true);
  const loading = normalizeLoading(
    options.loading ?? {},
    values,
    sourceLang,
    defaultLang,
  );
  return {
    sourceLang,
    defaultLang,
    locales,
    ...(persist ? { persist } : {}),
    loading,
  };
}

function normalizePersist(
  persist: boolean | { key: string } | undefined,
): { key: string } | undefined {
  if (!persist) return undefined;
  if (persist === true) return { key: 'ai-i18n:lang' };
  const key = persist.key.trim();
  if (!key) {
    throw new Error(
      diagnosticMessage(
        '[ai-i18n] persist.key 不能为空。',
        '[ai-i18n] persist.key must not be empty.',
      ),
    );
  }
  return { key };
}

function normalizeLoading(
  loading: AiI18nLocaleLoadingOptions,
  locales: ReadonlySet<string>,
  sourceLang: string,
  defaultLang: string,
) {
  const explicitPreload = new Set(loading.preload ?? []);
  const preload = new Set(explicitPreload);
  const prefetch = new Set(loading.prefetch ?? []);
  if (defaultLang !== sourceLang) preload.add(defaultLang);
  for (const [kind, values] of [
    ['preload', preload],
    ['prefetch', prefetch],
  ] as const) {
    for (const locale of values) {
      if (!locales.has(locale)) {
        throw new Error(
          diagnosticMessage(
            `[ai-i18n] loading.${kind} 包含未知 locale“${locale}”。`,
            `[ai-i18n] loading.${kind} contains unknown locale "${locale}".`,
          ),
        );
      }
      if (locale === sourceLang) {
        throw new Error(
          diagnosticMessage(
            `[ai-i18n] 源 locale“${locale}”不能加入 loading.${kind}。`,
            `[ai-i18n] source locale "${locale}" cannot be ${kind}ed.`,
          ),
        );
      }
    }
  }
  // defaultLang 会被自动预加载，若用户将其放入 prefetch，给出明确说明避免误解。
  if (
    defaultLang !== sourceLang &&
    prefetch.has(defaultLang) &&
    !explicitPreload.has(defaultLang)
  ) {
    throw new Error(
      diagnosticMessage(
        `[ai-i18n] defaultLang “${defaultLang}” 会自动加入 preload，不能配置到 loading.prefetch 中。`,
        `[ai-i18n] defaultLang "${defaultLang}" is preloaded automatically and cannot be placed in loading.prefetch.`,
      ),
    );
  }
  for (const locale of preload) {
    if (prefetch.has(locale)) {
      throw new Error(
        diagnosticMessage(
          `[ai-i18n] locale“${locale}”不能同时 preload 和 prefetch。`,
          `[ai-i18n] locale "${locale}" cannot be both preloaded and prefetched.`,
        ),
      );
    }
  }
  return {
    preload: [...preload],
    prefetch: [...prefetch],
  };
}

export function normalizeRoot(root: string): string {
  try {
    return normalizePath(fs.realpathSync.native(root));
  } catch {
    return normalizePath(root);
  }
}
