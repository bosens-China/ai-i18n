import type { LangOption } from '@ai-i18n/core';
import { diagnosticMessage } from '@ai-i18n/core/diagnostics';
import { normalizePath } from 'vite';
import { localePath } from '../store/file-store-paths.js';
import { canonicalPath } from '../store/repository-paths.js';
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

/** 校验并规范化核心语言、持久化与按需加载选项（单一权威校验入口）。 */
export function normalizeOptions(options: {
  sourceLang?: string;
  defaultLang?: string;
  locales?: readonly LangOption[];
  persist?: boolean | { key: string };
  loading?: AiI18nLocaleLoadingOptions;
}): NormalizedAiI18nOptions {
  if (
    options.sourceLang !== undefined &&
    typeof options.sourceLang !== 'string'
  ) {
    throw new TypeError(
      diagnosticMessage(
        '[ai-i18n] 配置项 sourceLang 必须是字符串。',
        '[ai-i18n] Config option "sourceLang" must be a string.',
      ),
    );
  }
  if (
    options.defaultLang !== undefined &&
    typeof options.defaultLang !== 'string'
  ) {
    throw new TypeError(
      diagnosticMessage(
        '[ai-i18n] 配置项 defaultLang 必须是字符串。',
        '[ai-i18n] Config option "defaultLang" must be a string.',
      ),
    );
  }
  const sourceLang = options.sourceLang ?? 'zh-CN';
  const defaults =
    sourceLang === 'zh-CN'
      ? [
          { value: 'zh-CN', label: '中文' },
          { value: 'en-US', label: 'English' },
        ]
      : [{ value: sourceLang, label: sourceLang }];
  const rawLocales = options.locales ?? defaults;
  if (!Array.isArray(rawLocales)) {
    throw new TypeError(
      diagnosticMessage(
        '[ai-i18n] 配置项 locales 必须是语言选项数组。',
        '[ai-i18n] Config option "locales" must be an array of locale options.',
      ),
    );
  }
  const locales = rawLocales.map((entry, index) => {
    const locale = entry as unknown as Record<string, unknown> | null;
    if (!locale || typeof locale !== 'object' || Array.isArray(locale)) {
      throw new TypeError(
        diagnosticMessage(
          `[ai-i18n] 配置项 locales[${index}] 必须是包含 value 与 label 字符串的对象。`,
          `[ai-i18n] Config option "locales[${index}]" must be an object with string "value" and "label".`,
        ),
      );
    }
    if (typeof locale.value !== 'string') {
      throw new TypeError(
        diagnosticMessage(
          `[ai-i18n] 配置项 locales[${index}].value 必须是字符串。`,
          `[ai-i18n] Config option "locales[${index}].value" must be a string.`,
        ),
      );
    }
    if (typeof locale.label !== 'string') {
      throw new TypeError(
        diagnosticMessage(
          `[ai-i18n] 配置项 locales[${index}].label 必须是字符串。`,
          `[ai-i18n] Config option "locales[${index}].label" must be a string.`,
        ),
      );
    }
    return { ...entry };
  });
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
  if (persist === false) return undefined;
  if (persist === undefined || persist === true) return { key: 'ai-i18n:lang' };
  if (
    !persist ||
    typeof persist !== 'object' ||
    Array.isArray(persist) ||
    typeof persist.key !== 'string'
  ) {
    throw new TypeError(
      diagnosticMessage(
        '[ai-i18n] 配置项 persist 必须是布尔值或 { key: string } 对象。',
        '[ai-i18n] Config option "persist" must be a boolean or an object like { key: string }.',
      ),
    );
  }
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

function readLoadingList(
  loading: Record<string, unknown>,
  key: 'preload' | 'prefetch',
): readonly string[] {
  const list = loading[key];
  if (list === undefined) return [];
  if (!Array.isArray(list)) {
    throw new TypeError(
      diagnosticMessage(
        `[ai-i18n] 配置项 loading.${key} 必须是字符串数组。`,
        `[ai-i18n] Config option "loading.${key}" must be an array of strings.`,
      ),
    );
  }
  for (let index = 0; index < list.length; index++) {
    if (typeof list[index] !== 'string') {
      throw new TypeError(
        diagnosticMessage(
          `[ai-i18n] 配置项 loading.${key}[${index}] 必须是字符串。`,
          `[ai-i18n] Config option "loading.${key}[${index}]" must be a string.`,
        ),
      );
    }
  }
  return list as readonly string[];
}

function normalizeLoading(
  loading: AiI18nLocaleLoadingOptions,
  locales: ReadonlySet<string>,
  sourceLang: string,
  defaultLang: string,
) {
  if (!loading || typeof loading !== 'object' || Array.isArray(loading)) {
    throw new TypeError(
      diagnosticMessage(
        '[ai-i18n] 配置项 loading 必须是对象。',
        '[ai-i18n] Config option "loading" must be an object.',
      ),
    );
  }
  const record = loading as Record<string, unknown>;
  const explicitPreload = new Set(readLoadingList(record, 'preload'));
  const preload = new Set(explicitPreload);
  const prefetch = new Set(readLoadingList(record, 'prefetch'));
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
  return normalizePath(canonicalPath(root));
}
