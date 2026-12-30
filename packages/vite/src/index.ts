export {
  AI_I18N_VIRTUAL_MODULE_ID,
  Analyzer,
  analyzeModule,
  extractMessages,
} from '@ai-i18n/analyzer';
export type {
  ExtractResult,
  ExtractWarning,
  ExtractedMessage,
} from '@ai-i18n/analyzer';
export { aiI18n, type AiI18nPluginOptions } from './plugin/config-plugin.js';
export {
  defineConfig,
  type AiI18nConfig,
  type AiI18nConfigExport,
} from './config/loader.js';
export type {
  AiI18nDiagnosticsOptions,
  AiI18nLocaleLoadingOptions,
  AiI18nOptions,
  AiI18nPersistOptions,
} from './config/options.js';
export type {
  TranslationAdapter,
  TranslationCatalog,
  TranslationCatalogEntry,
  TranslationSnapshot,
} from './store/translation-adapter.js';
export type { AiI18nFramework } from './framework/framework.js';
export type { HtmlExtractorOptions } from './html/html.js';
export type {
  I18nRuntime,
  LangLoadState,
  LangOption,
  MessageTree,
  MessageTreeValue,
  TranslatedMessageTree,
  TranslationOptions,
} from '@ai-i18n/core';
