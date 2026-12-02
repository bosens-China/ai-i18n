// Agent Skill 使用此版本化入口复用与构建和校对相同的扫描及写入逻辑。
export const agentContractVersion = 1;
export { hasSameTemplateTokens, parseMessageId } from '@ai-i18n/core';
export { diagnosticMessage } from '@ai-i18n/core/diagnostics';
export { parseProtocolJson } from '@ai-i18n/core/internal/files';
export { loadAiI18nConfig } from './config.js';
export { ExtractionIndex } from './extraction-index.js';
export { normalizeOptions } from './plugin-utils.js';
export {
  readLocaleLayers,
  validateMessages,
  withLocaleWriteLock,
  writeLocale,
} from './manual-translations.js';
export { scanConfiguredProject } from './scan.js';
