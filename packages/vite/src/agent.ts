// Agent Skill 使用此版本化入口复用与构建和校对相同的扫描及写入逻辑。
export const agentContractVersion = 1;
export {
  createMessageId,
  hasSameTemplateTokens,
  parseMessageId,
  templateTokens,
} from '@ai-i18n/core';
export { diagnosticMessage } from '@ai-i18n/core/diagnostics';
export { parseProtocolJson } from '@ai-i18n/core/internal/files';
export { loadAiI18nConfig } from './config/loader.js';
export { ExtractionIndex } from './store/extraction-index.js';
export { normalizeOptions } from './config/normalize.js';
export {
  readLocaleLayers,
  validateMessages,
  withLocaleWriteLock,
  writeLocale,
} from './store/manual-translations.js';
export { scanConfiguredProject } from './scan.js';
