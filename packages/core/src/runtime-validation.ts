import { diagnosticMessage } from './diagnostics.js';
import type {
  LocaleLoader,
  LocaleMessages,
  ModuleMessages,
} from './runtime.js';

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
