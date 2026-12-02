export {
  createMessageId,
  parseMessageId,
  normalizeComment,
  translationComment,
} from './message-id.js';
export type { TranslationOptions } from './message-id.js';
export { translateMessageTree } from './message-tree.js';
export type {
  MessageTree,
  MessageTreeValue,
  TranslatedMessageTree,
} from './message-tree.js';
export {
  atomicOverrideKey,
  atomicOverrides,
  overridesFromAtomic,
} from './override-rules.js';
export type {
  AtomicOverride,
  AtomicOverrideTarget,
  OverrideMessageReference,
} from './override-rules.js';
export type {
  ReviewEntry,
  ReviewMutationInput,
  ReviewService,
  ReviewSnapshot,
} from './review-contracts.js';
export {
  AiI18nSchemaError,
  TranslationConflictError,
  parseExtractedFile,
  parseLocaleFile,
  parseTranslationOverridesFile,
} from './schema.js';
export type {
  ExtractedFile,
  ExtractedMessage,
  LangOption,
  LocaleFileV1,
  TranslationOverrideRule,
  TranslationOverrideOccurrence,
  TranslationOverridesFile,
  TranslationValue,
} from './schema.js';
export { createI18nRuntime } from './runtime.js';
export type {
  I18nRuntime,
  I18nRuntimeOptions,
  LangLoadState,
  LocaleLoader,
  LocaleMessages,
  ModuleMessages,
} from './runtime.js';
export type { Translate } from './translate.js';
export {
  resolveTranslationOverride,
  translationOccurrenceKey,
} from './translation-override.js';
export type { TranslationOccurrence } from './translation-override.js';
export {
  createTemplateMessage,
  escapeTemplateLiteral,
  formatTemplateMessage,
  hasSameTemplateTokens,
  templateTokens,
} from './template.js';
