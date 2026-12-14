import type { LangOption } from '@ai-i18n/core';
import type { TranslationAutoImports } from '@ai-i18n/analyzer';
import type {
  AnalysisLanguage,
  SourceExtraction,
  TranslationHookBinding,
} from '../shared/extractor.js';
import type { ExtractResult } from '../shared/yuku-analyzer.js';

export interface NormalizedAiI18nOptions {
  sourceLang: string;
  defaultLang: string;
  locales: readonly LangOption[];
  persist?: { key: string };
  loading?: {
    preload: readonly string[];
    prefetch: readonly string[];
  };
}

export interface ProjectUpdate {
  moduleId: string;
  result: ExtractResult;
  affectedModuleIds: string[];
}

export interface ProjectStateUpdateOptions {
  sourceCode?: string;
  extraction?: SourceExtraction | undefined;
  analysisLang?: AnalysisLanguage;
  mapLocation?: (
    location: import('../shared/extractor.js').SourceLocation,
  ) => import('../shared/extractor.js').SourceLocation;
  translationHooks?: readonly TranslationHookBinding[];
  autoImportRuntime?: TranslationAutoImports;
  force?: boolean;
}
