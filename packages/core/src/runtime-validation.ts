import { diagnosticMessage } from './diagnostics.js';
import {
  TranslationConflictError,
  type LangOption,
  type TranslationValue,
} from './schema.js';
import type {
  LocaleLoader,
  LocaleMessages,
  ModuleMessages,
} from './runtime.js';

export function assertModuleId(moduleId: string): void {
  if (!moduleId) {
    throw new Error(
      diagnosticMessage(
        '[ai-i18n] moduleId 不能为空。',
        '[ai-i18n] moduleId must not be empty.',
      ),
    );
  }
}

export function applyModuleMessages(
  targetCatalog: Map<string, Map<string, TranslationValue>>,
  moduleId: string,
  moduleMessages: ModuleMessages,
  allowedLocales: Set<string>,
  localeCount: number,
  atomic = false,
): void {
  validateModule(moduleId, moduleMessages, allowedLocales, localeCount);
  const pending: [Map<string, TranslationValue>, string, TranslationValue][] =
    [];
  for (const [locale, messages] of Object.entries(moduleMessages)) {
    const localeMessages = targetCatalog.get(locale)!;
    for (const [id, value] of Object.entries(messages)) {
      const previous = localeMessages.get(id);
      if (previous != null && value != null && previous !== value) {
        throw new TranslationConflictError(id, locale);
      }
      if (previous == null || value !== null) {
        if (atomic) pending.push([localeMessages, id, value]);
        else localeMessages.set(id, value);
      }
    }
  }
  for (const [localeMessages, id, value] of pending) {
    localeMessages.set(id, value);
  }
}

export function validateRuntimeOptions(
  locales: readonly LangOption[],
  sourceLang: string,
  defaultLang: string,
): Set<string> {
  const localeValues = new Set(locales.map((locale) => locale.value));
  if (localeValues.size !== locales.length) {
    throw new Error(
      diagnosticMessage(
        '[ai-i18n] locale 的 value 不能重复。',
        '[ai-i18n] locale values must be unique.',
      ),
    );
  }
  if (!localeValues.has(sourceLang)) {
    throw new Error(
      diagnosticMessage(
        '[ai-i18n] sourceLang 必须匹配 locales 中的某个 value。',
        '[ai-i18n] sourceLang must match a value in locales.',
      ),
    );
  }
  if (!localeValues.has(defaultLang)) {
    throw new Error(
      diagnosticMessage(
        '[ai-i18n] defaultLang 必须匹配 locales 中的某个 value。',
        '[ai-i18n] defaultLang must match a value in locales.',
      ),
    );
  }
  return localeValues;
}

export function validateLocaleMessages(
  locale: string,
  messages: LocaleMessages,
): void {
  for (const [id, value] of Object.entries(messages)) {
    if (typeof value !== 'string' && value !== null) {
      throw new Error(
        diagnosticMessage(
          `[ai-i18n] locale“${locale}”的消息“${id}”必须是字符串或 null。`,
          `[ai-i18n] locale "${locale}" message "${id}" must be a string or null.`,
        ),
      );
    }
  }
}

export function validateModule(
  moduleId: string,
  messages: ModuleMessages,
  locales: Set<string>,
  localeCount: number,
): void {
  const entries = Object.entries(messages);
  if (entries.length !== localeCount) {
    throw new Error(
      diagnosticMessage(
        `[ai-i18n] 模块“${moduleId}”必须注册每个 locale。`,
        `[ai-i18n] module "${moduleId}" must register every locale.`,
      ),
    );
  }
  for (const [locale, localeMessages] of entries) {
    if (!locales.has(locale)) {
      throw new Error(
        diagnosticMessage(
          `[ai-i18n] 模块“${moduleId}”注册了未知 locale“${locale}”。`,
          `[ai-i18n] module "${moduleId}" registered unknown locale "${locale}".`,
        ),
      );
    }
    for (const [id, value] of Object.entries(localeMessages)) {
      if (typeof value !== 'string' && value !== null) {
        throw new Error(
          diagnosticMessage(
            `[ai-i18n] 模块“${moduleId}”的消息“${id}”必须是字符串或 null。`,
            `[ai-i18n] module "${moduleId}" message "${id}" must be a string or null.`,
          ),
        );
      }
    }
  }
}

export function validateLocaleLoaders(
  localeLoaders: Readonly<Record<string, LocaleLoader>> | undefined,
  localeValues: Set<string>,
  sourceLang: string,
) {
  if (localeLoaders) {
    for (const locale of localeValues) {
      if (locale === sourceLang) {
        if (Object.hasOwn(localeLoaders, locale)) {
          throw new Error(
            diagnosticMessage(
              '[ai-i18n] 源 locale 不能配置 loader。',
              '[ai-i18n] source locale must not have a loader.',
            ),
          );
        }
      } else if (typeof localeLoaders[locale] !== 'function') {
        throw new Error(
          diagnosticMessage(
            `[ai-i18n] 目标 locale“${locale}”必须配置 loader。`,
            `[ai-i18n] target locale "${locale}" must have a loader.`,
          ),
        );
      }
    }
    for (const locale of Object.keys(localeLoaders)) {
      if (!localeValues.has(locale)) {
        throw new Error(
          diagnosticMessage(
            `[ai-i18n] locale“${locale}”的 loader 不存在于 locales 中。`,
            `[ai-i18n] unknown locale loader "${locale}".`,
          ),
        );
      }
    }
  }
}
