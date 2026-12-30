import path from 'node:path';
import {
  AI_I18N_VIRTUAL_MODULE_ID,
  Analyzer,
  extractMessages,
  findInvalidDefineI18nMessagesReferences,
  findRuntimeTypedLocalTranslationCalls,
  findTranslationArgumentImports,
  findTranslationCalls,
  findUnboundCalls,
  validateRecommendedUsage,
  type Module,
  type ExtractResult,
  type ExtractWarningCode,
  type ExtractedMessage,
  type RecommendedUsageCode,
  type AnalysisLanguage,
  type TranslationCall,
  type TranslationHookBinding,
  type TranslationRuntimeApi,
} from '@ai-i18n/analyzer';
import {
  isAnalyzableScriptPath,
  VIRTUAL_RUNTIME_SOURCE,
  withDependencyAnalyzer,
} from './dependency-cache.js';
import { createImportResolver, type ImportAlias } from './resolve-import.js';
import { filterUncoveredDynamicWarnings } from './warning-dedupe.js';

export interface StaticArgsWarning {
  code: ExtractWarningCode | RecommendedUsageCode;
  line: number;
  column: number;
  message: string;
}

export interface StaticAnalysisResult {
  warnings: StaticArgsWarning[];
  translationCalls: TranslationCall[];
  messages: ExtractedMessage[];
}

export type AutoImportApi = 't' | 'tRef' | 'tComputed' | 'useI18n';
export type AutoImportOption = boolean | readonly AutoImportApi[];

interface AutoImportBindings {
  t: boolean;
  tRef: boolean;
  tComputed: boolean;
  useI18n: boolean;
}

const POTENTIAL_TRANSLATION_RE =
  /virtual:ai-i18n|\b(?:t|tRef|tComputed|useI18n|defineI18nMessages)\b/;

export function analyzeStaticArgs(
  code: string,
  filename: string,
  tsconfigPath?: string,
  lang?: AnalysisLanguage,
  autoImport: AutoImportOption = false,
  maxStaticCandidates = Number.POSITIVE_INFINITY,
  alias?: ImportAlias,
): StaticArgsWarning[] {
  return analyzeStaticSource(
    code,
    filename,
    tsconfigPath,
    lang,
    autoImport,
    maxStaticCandidates,
    alias,
  ).warnings;
}

export function analyzeStaticSource(
  code: string,
  filename: string,
  tsconfigPath?: string,
  lang?: AnalysisLanguage,
  autoImport: AutoImportOption = false,
  maxStaticCandidates = Number.POSITIVE_INFINITY,
  alias?: ImportAlias,
): StaticAnalysisResult {
  if (!hasPotentialTranslationCandidate(code)) {
    return { warnings: [], translationCalls: [], messages: [] };
  }
  const autoImports = normalizeAutoImports(autoImport);
  const translationAutoImports = runtimeAutoImports(autoImports);
  const resolve = createImportResolver(tsconfigPath, alias);
  const localAnalyzer = new Analyzer({ resolve });
  localAnalyzer.addFile(AI_I18N_VIRTUAL_MODULE_ID, VIRTUAL_RUNTIME_SOURCE);
  const entryPath = normalizeFilename(filename);
  const entry = localAnalyzer.addFile(
    entryPath,
    code,
    lang ? { lang } : undefined,
  );
  if (!hasTranslationCandidate(entry, autoImports)) {
    return { warnings: [], translationCalls: [], messages: [] };
  }
  const hooks = translationHooks(autoImports);
  const reexportedRuntimeSpecifiers = findLocalSpecifiers(
    entry.imports
      .filter(
        (item) =>
          !item.typeOnly &&
          item.specifier !== AI_I18N_VIRTUAL_MODULE_ID &&
          (item.name === 't' ||
            item.name === 'tRef' ||
            item.name === 'tComputed' ||
            item.name === 'useI18n'),
      )
      .map((item) => item.specifier),
    entryPath,
    resolve,
  );

  // 先做单文件提取：绝大多数仅传字面量/局部常量的文件无需碰磁盘或加载依赖图。
  if (!reexportedRuntimeSpecifiers.length) {
    localAnalyzer.link();
    const extraction = extractMessages(
      entry,
      AI_I18N_VIRTUAL_MODULE_ID,
      hooks,
      translationAutoImports,
      maxStaticCandidates,
    );
    const argumentSpecifiers = findLocalSpecifiers(
      findTranslationArgumentImports(
        entry,
        AI_I18N_VIRTUAL_MODULE_ID,
        hooks,
        translationAutoImports,
      ),
      entryPath,
      resolve,
    );
    if (!extraction.pending && !argumentSpecifiers.length) {
      return buildAnalysisResult(
        entry,
        extraction,
        hooks,
        translationAutoImports,
      );
    }
    const seedSpecifiers = argumentSpecifiers.length
      ? argumentSpecifiers
      : collectLocalRuntimeSpecifiers(entry, entryPath, resolve);
    if (!seedSpecifiers.length) {
      return buildAnalysisResult(
        entry,
        extraction,
        hooks,
        translationAutoImports,
      );
    }
    return withDependencyAnalyzer(
      tsconfigPath,
      alias,
      entryPath,
      code,
      lang,
      ({ entry: linkedEntry, loadFromSpecifiers, link }) => {
        loadFromSpecifiers(seedSpecifiers);
        link();
        const linkedExtraction = extractMessages(
          linkedEntry,
          AI_I18N_VIRTUAL_MODULE_ID,
          hooks,
          translationAutoImports,
          maxStaticCandidates,
        );
        return buildAnalysisResult(
          linkedEntry,
          linkedExtraction,
          hooks,
          translationAutoImports,
        );
      },
    );
  }

  return withDependencyAnalyzer(
    tsconfigPath,
    alias,
    entryPath,
    code,
    lang,
    ({ entry: linkedEntry, loadFromSpecifiers, link }) => {
      // 先只加载可能重导出 virtual:ai-i18n 的模块，再按需加载翻译参数引用的依赖。
      loadFromSpecifiers(reexportedRuntimeSpecifiers);
      link();
      let extraction = extractMessages(
        linkedEntry,
        AI_I18N_VIRTUAL_MODULE_ID,
        hooks,
        translationAutoImports,
        maxStaticCandidates,
      );
      const argumentSpecifiers = findLocalSpecifiers(
        findTranslationArgumentImports(
          linkedEntry,
          AI_I18N_VIRTUAL_MODULE_ID,
          hooks,
          translationAutoImports,
        ),
        entryPath,
        resolve,
      );
      if (extraction.pending || argumentSpecifiers.length) {
        const extraSpecifiers = argumentSpecifiers.length
          ? argumentSpecifiers
          : collectLocalRuntimeSpecifiers(linkedEntry, entryPath, resolve);
        if (extraSpecifiers.length) {
          loadFromSpecifiers(extraSpecifiers);
          link();
          extraction = extractMessages(
            linkedEntry,
            AI_I18N_VIRTUAL_MODULE_ID,
            hooks,
            translationAutoImports,
            maxStaticCandidates,
          );
        }
      }
      return buildAnalysisResult(
        linkedEntry,
        extraction,
        hooks,
        translationAutoImports,
      );
    },
  );
}

function buildAnalysisResult(
  entry: Module,
  extraction: ExtractResult,
  hooks: readonly TranslationHookBinding[],
  translationAutoImports: ReadonlySet<TranslationRuntimeApi>,
): StaticAnalysisResult {
  const recommended = validateRecommendedUsage(
    entry,
    AI_I18N_VIRTUAL_MODULE_ID,
    hooks,
    translationAutoImports,
  );
  // 仅去重已被推荐用法诊断覆盖的调用，避免整批丢弃动态/未解析参数警告。
  const dynamicWarnings = extraction.warnings.filter(
    (w) => w.code === 'dynamic-argument' || w.code === 'unresolved-argument',
  );
  const uncovered = recommended.length
    ? filterUncoveredDynamicWarnings(entry, dynamicWarnings, recommended)
    : dynamicWarnings;
  const warnings = recommended.length
    ? [
        ...extraction.warnings.filter(
          (w) =>
            w.code === 'parse-error' ||
            w.code === 'empty-message' ||
            w.code === 'static-candidate-limit' ||
            w.code === 'unrecognized-runtime-t-binding',
        ),
        ...recommended,
        ...uncovered,
      ]
    : extraction.warnings;
  return {
    warnings: warnings.map(({ code: warningCode, line, column, message }) => ({
      code: warningCode,
      line,
      column,
      message,
    })),
    translationCalls: findTranslationCalls(
      entry,
      AI_I18N_VIRTUAL_MODULE_ID,
      hooks,
      translationAutoImports,
    ),
    messages: extraction.messages,
  };
}

export function hasPotentialTranslationCandidate(code: string): boolean {
  return POTENTIAL_TRANSLATION_RE.test(code);
}

export function normalizeAutoImports(
  autoImport: AutoImportOption | undefined,
): AutoImportBindings {
  if (typeof autoImport === 'boolean') {
    // boolean 保留跨框架语义；Vue-only API 由 Vue preset 显式声明。
    return {
      t: autoImport,
      tRef: false,
      tComputed: false,
      useI18n: autoImport,
    };
  }
  return {
    t: autoImport?.includes('t') ?? false,
    tRef: autoImport?.includes('tRef') ?? false,
    tComputed: autoImport?.includes('tComputed') ?? false,
    useI18n: autoImport?.includes('useI18n') ?? false,
  };
}

function hasTranslationCandidate(
  module: Module,
  autoImports: AutoImportBindings,
): boolean {
  const unbound = ['defineI18nMessages'];
  if (autoImports.t) unbound.push('t');
  if (autoImports.tRef) unbound.push('tRef');
  if (autoImports.tComputed) unbound.push('tComputed');
  if (autoImports.useI18n) unbound.push('useI18n');
  return (
    module.imports.some(
      (item) =>
        !item.typeOnly &&
        (item.specifier === AI_I18N_VIRTUAL_MODULE_ID ||
          item.name === 't' ||
          item.name === 'tRef' ||
          item.name === 'tComputed' ||
          item.name === 'useI18n'),
    ) ||
    findInvalidDefineI18nMessagesReferences(module).length > 0 ||
    findRuntimeTypedLocalTranslationCalls(module).length > 0 ||
    findUnboundCalls(module, new Set(unbound)).length > 0
  );
}

function translationHooks(
  autoImports: AutoImportBindings,
): readonly TranslationHookBinding[] {
  return [
    {
      module: AI_I18N_VIRTUAL_MODULE_ID,
      hook: 'useI18n',
      property: 't',
      autoImport: autoImports.useI18n,
    },
  ];
}

function runtimeAutoImports(
  autoImports: AutoImportBindings,
): ReadonlySet<TranslationRuntimeApi> {
  const names = new Set<TranslationRuntimeApi>();
  if (autoImports.t) names.add('t');
  if (autoImports.tRef) names.add('tRef');
  if (autoImports.tComputed) names.add('tComputed');
  return names;
}

function findLocalSpecifiers(
  specifiers: readonly string[],
  entryPath: string,
  resolve: (specifier: string, importer: string) => string | null,
): string[] {
  const local: string[] = [];
  const seen = new Set<string>();
  for (const specifier of specifiers) {
    if (seen.has(specifier) || specifier === AI_I18N_VIRTUAL_MODULE_ID) {
      continue;
    }
    seen.add(specifier);
    const resolved = resolve(specifier, entryPath);
    if (
      resolved &&
      resolved !== AI_I18N_VIRTUAL_MODULE_ID &&
      isAnalyzableScriptPath(resolved)
    ) {
      local.push(specifier);
    }
  }
  return local;
}

function collectLocalRuntimeSpecifiers(
  entry: Module,
  entryPath: string,
  resolve: (specifier: string, importer: string) => string | null,
): string[] {
  return findLocalSpecifiers(
    entry.imports
      .filter((item) => !item.typeOnly)
      .map((item) => item.specifier),
    entryPath,
    resolve,
  );
}

function normalizeFilename(filename: string) {
  return filename.startsWith('<')
    ? path.resolve('eslint-input.ts')
    : path.resolve(filename);
}
