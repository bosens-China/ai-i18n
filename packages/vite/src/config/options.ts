import type { LangOption } from '@ai-i18n/core';
import type { AiI18nFramework } from '../framework/framework.js';
import type { HtmlExtractorOptions } from '../html/html.js';
import type { TranslationAdapter } from '../store/translation-adapter.js';

export interface AiI18nLocaleLoadingOptions {
  preload?: readonly string[];
  prefetch?: readonly string[];
}
export interface AiI18nPersistOptions {
  key: string;
}
export interface AiI18nDiagnosticsOptions {
  buildSummary?: boolean;
}
export interface AiI18nOptions {
  adapter?: TranslationAdapter;
  framework?: AiI18nFramework;
  autoImport?: boolean;
  dts?: string | false;
  sourceLang?: string;
  defaultLang?: string;
  locales?: readonly LangOption[];
  persist?: boolean | AiI18nPersistOptions;
  loading?: AiI18nLocaleLoadingOptions;
  failOnMissingTranslations?: boolean;
  directory?: string;
  diagnostics?: AiI18nDiagnosticsOptions;
  html?: boolean | HtmlExtractorOptions;
  splitChunk?:
    | false
    | ((ctx: {
        key: string;
        files: readonly string[];
        value: string;
      }) => string);
  transformLocale?: (ctx: {
    locale: string;
    messages: Record<string, string>;
  }) => Record<string, string> | Promise<Record<string, string>>;
}
