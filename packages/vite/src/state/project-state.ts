import type { ModuleMessages, TranslationValue } from '@ai-i18n/core';
import {
  Analyzer,
  analyzeModule,
  extractMessages,
  type ExtractResult,
  type ExtractedMessage,
  type TranslationAutoImports,
} from '@ai-i18n/analyzer';
import type {
  SourceExtraction,
  SourceLocation,
  TranslationHookBinding,
} from '../shared/extractor.js';
import {
  createProjectSnapshot,
  fingerprint,
  fingerprintPrefix,
  mapResultLocations,
  type ProjectSnapshot,
} from './project-snapshot.js';
import type {
  NormalizedAiI18nOptions,
  ProjectUpdate,
  ProjectStateUpdateOptions,
} from './project-state-types.js';
import { normalizeProjectId, resolutionKey } from './project-paths.js';
import {
  buildModuleRegistration,
  hasResolvableImports,
  hasValueExports,
} from './project-module-helpers.js';

export type { ProjectSnapshot } from './project-snapshot.js';
export type {
  NormalizedAiI18nOptions,
  ProjectUpdate,
} from './project-state-types.js';
export { hasValueExports } from './project-module-helpers.js';

export interface CachedSourceState {
  moduleId: string;
  result: ExtractResult;
  extraction: SourceExtraction | undefined;
}

export class ProjectState {
  readonly analyzer: Analyzer;
  readonly modules = new Map<string, ExtractResult>();
  readonly seen = new Set<string>();
  private readonly configFingerprintPrefix: string;
  private readonly resolutions = new Map<string, string>();
  private readonly fingerprints = new Map<string, string>();
  private readonly extractions = new Map<
    string,
    SourceExtraction | undefined
  >();
  private readonly valueExportModules = new Set<string>();
  private readonly locationMappers = new Map<
    string,
    (location: SourceLocation) => SourceLocation
  >();
  private readonly translationHooks = new Map<
    string,
    readonly TranslationHookBinding[]
  >();
  private readonly autoImportRuntime = new Map<
    string,
    TranslationAutoImports
  >();
  private readonly repositoryLocales = new Map<
    string,
    Record<string, string>
  >();
  private resolutionsDirty = false;

  constructor(
    readonly root: string,
    readonly options: NormalizedAiI18nOptions,
    public deferAnalysis = false,
  ) {
    this.configFingerprintPrefix = fingerprintPrefix(options);
    this.analyzer = new Analyzer({
      resolve: (specifier, importer) =>
        this.resolutions.get(resolutionKey(importer, specifier)) ?? null,
    });
  }

  normalizeId(id: string): string | null {
    return normalizeProjectId(this.root, id);
  }

  fingerprintOf(code: string): string {
    return fingerprint(code, this.configFingerprintPrefix);
  }

  /** 在框架源码预处理前按源码指纹查缓存，未变更时跳过重复 SFC/AST 解析。 */
  getCachedSource(id: string, sourceCode: string): CachedSourceState | null {
    const moduleId = this.normalizeId(id);
    if (!moduleId) return null;
    const current = this.modules.get(moduleId);
    if (!current || !this.extractions.has(moduleId)) return null;
    if (this.fingerprints.get(moduleId) !== this.fingerprintOf(sourceCode)) {
      return null;
    }
    return {
      moduleId,
      result: current,
      extraction: this.extractions.get(moduleId),
    };
  }

  update(
    code: string,
    id: string,
    options: ProjectStateUpdateOptions = {},
  ): ProjectUpdate | null {
    const moduleId = this.normalizeId(id);
    if (!moduleId) return null;
    const nextFingerprint = this.fingerprintOf(options.sourceCode ?? code);
    const current = this.modules.get(moduleId);
    if (
      !options.force &&
      current &&
      this.fingerprints.get(moduleId) === nextFingerprint
    ) {
      if ('extraction' in options && !this.extractions.has(moduleId)) {
        this.extractions.set(moduleId, options.extraction);
      }
      // Rolldown 可能重新调用 transform；源码未变时复用 AST 与提取结果。
      return { moduleId, result: current, affectedModuleIds: [] };
    }
    const analyzed = analyzeModule(
      code,
      moduleId,
      this.analyzer,
      options.analysisLang,
    );
    const hadValueExports = this.valueExportModules.has(moduleId);
    const nowHasValueExports = hasValueExports(analyzed);
    if (nowHasValueExports) this.valueExportModules.add(moduleId);
    else this.valueExportModules.delete(moduleId);
    this.seen.add(moduleId);
    this.fingerprints.set(moduleId, nextFingerprint);
    if ('extraction' in options) {
      this.extractions.set(moduleId, options.extraction);
    } else {
      this.extractions.delete(moduleId);
    }
    if (options.mapLocation) {
      this.locationMappers.set(moduleId, options.mapLocation);
    } else {
      this.locationMappers.delete(moduleId);
    }
    if (options.translationHooks?.length) {
      this.translationHooks.set(moduleId, options.translationHooks);
    } else {
      this.translationHooks.delete(moduleId);
    }
    if (options.autoImportRuntime) {
      this.autoImportRuntime.set(moduleId, options.autoImportRuntime);
    } else {
      this.autoImportRuntime.delete(moduleId);
    }
    if (this.deferAnalysis) {
      const result = {
        messages: [],
        warnings: [],
        dependencies: [],
        pending: false,
      };
      this.modules.set(moduleId, result);
      return { moduleId, result, affectedModuleIds: [] };
    }
    const affectedModuleIds = this.refresh(
      [moduleId],
      hadValueExports || nowHasValueExports,
    );
    return {
      moduleId,
      result: this.modules.get(moduleId)!,
      affectedModuleIds,
    };
  }

  /** 仅依赖映射变化时重跑提取，避免重复解析未改动的源码 AST。 */
  refreshModule(moduleId: string): ProjectUpdate | null {
    if (!this.analyzer.module(moduleId)) return null;
    const affectedModuleIds = this.refresh(
      [moduleId],
      this.valueExportModules.has(moduleId),
    );
    return {
      moduleId,
      result: this.modules.get(moduleId)!,
      affectedModuleIds,
    };
  }

  updateExtracted(
    code: string,
    id: string,
    messages: ExtractedMessage[],
  ): ProjectUpdate | null {
    const moduleId = this.normalizeId(id);
    if (!moduleId) return null;
    const result: ExtractResult = {
      messages,
      warnings: [],
      dependencies: [],
      pending: false,
    };
    this.modules.set(moduleId, result);
    this.seen.add(moduleId);
    this.fingerprints.set(moduleId, this.fingerprintOf(code));
    return { moduleId, result, affectedModuleIds: [moduleId] };
  }

  remove(id: string): string[] {
    const moduleId = this.normalizeId(id);
    if (!moduleId) return [];
    return this.removeBatch([moduleId]);
  }

  retain(ids: Iterable<string>): string[] {
    const active = new Set<string>();
    for (const id of ids) {
      const moduleId = this.normalizeId(id);
      if (moduleId) active.add(moduleId);
    }
    const stale = [...this.modules.keys()].filter(
      (moduleId) => !active.has(moduleId),
    );
    return this.removeBatch(stale);
  }

  resolvedModule(importer: string, specifier: string): string | null {
    const importerId = this.normalizeId(importer);
    if (!importerId) return null;
    const targetId = this.resolutions.get(resolutionKey(importerId, specifier));
    return targetId && this.analyzer.module(targetId) ? targetId : null;
  }

  setResolution(
    importer: string,
    specifier: string,
    resolvedId: string,
  ): boolean {
    const importerId = this.normalizeId(importer);
    const targetId = this.normalizeId(resolvedId);
    if (!importerId || !targetId) return false;
    const key = resolutionKey(importerId, specifier);
    if (this.resolutions.get(key) === targetId) return false;
    this.resolutions.set(key, targetId);
    this.resolutionsDirty = true;
    return true;
  }

  reset(): void {
    for (const moduleId of [...this.analyzer.project.files.keys()]) {
      this.analyzer.removeFile(moduleId);
    }
    this.modules.clear();
    this.seen.clear();
    this.resolutions.clear();
    this.fingerprints.clear();
    this.extractions.clear();
    this.valueExportModules.clear();
    this.locationMappers.clear();
    this.translationHooks.clear();
    this.autoImportRuntime.clear();
    this.repositoryLocales.clear();
    this.resolutionsDirty = false;
  }

  setRepositoryLocale(locale: string, messages: Record<string, string>): void {
    this.repositoryLocales.set(locale, { ...messages });
  }

  snapshot(): ProjectSnapshot {
    return createProjectSnapshot(this.modules, this.seen);
  }

  registration(moduleId: string, localeValue?: string): ModuleMessages | null {
    return buildModuleRegistration(
      this.modules.get(moduleId),
      this.options,
      this.repositoryLocales,
      localeValue,
    );
  }

  localeMessages(locale: string): Record<string, TranslationValue> {
    return this.repositoryLocales.get(locale) ?? {};
  }

  /** 扫描收齐入口依赖后一次关联、提取；完成后恢复 Dev 的即时更新。 */
  finishAnalysis(): void {
    this.deferAnalysis = false;
    this.syncResolutions();
    this.refresh(this.analyzer.project.files.keys(), false);
  }

  private removeBatch(moduleIds: readonly string[]): string[] {
    if (!moduleIds.length) return [];
    const removedSet = new Set(moduleIds);
    const dependents = new Set<string>();
    for (const moduleId of moduleIds) {
      if (!this.valueExportModules.has(moduleId)) continue;
      this.syncResolutions();
      for (const dependent of this.analyzer.module(moduleId)?.dependents ??
        []) {
        if (dependent.path && !removedSet.has(dependent.path)) {
          dependents.add(dependent.path);
        }
      }
    }
    for (const moduleId of moduleIds) {
      this.analyzer.removeFile(moduleId);
      this.modules.delete(moduleId);
      this.seen.delete(moduleId);
      this.fingerprints.delete(moduleId);
      this.extractions.delete(moduleId);
      this.valueExportModules.delete(moduleId);
      this.locationMappers.delete(moduleId);
      this.translationHooks.delete(moduleId);
      this.autoImportRuntime.delete(moduleId);
    }
    const affected = dependents.size ? this.refresh(dependents, true) : [];
    return [...new Set([...moduleIds, ...affected])];
  }

  private syncResolutions(): void {
    if (!this.resolutionsDirty) return;
    this.analyzer.link();
    this.resolutionsDirty = false;
  }

  private refresh(
    moduleIds: Iterable<string>,
    propagateInitialDependents = true,
  ): string[] {
    const affected: string[] = [];
    const initial = new Set(moduleIds);
    const queue = [...initial];
    const visited = new Set<string>();
    // 使用游标出队替代 queue.shift()，避免大规模依赖图 BFS 出现 O(n²) 数组搬移。
    let cursor = 0;
    while (cursor < queue.length) {
      const moduleId = queue[cursor++]!;
      if (visited.has(moduleId)) continue;
      visited.add(moduleId);
      const module = this.analyzer.module(moduleId);
      if (!module) continue;
      if (this.resolutionsDirty && hasResolvableImports(module)) {
        this.syncResolutions();
      }
      const result = extractMessages(
        module,
        undefined,
        this.translationHooks.get(moduleId),
        this.autoImportRuntime.get(moduleId) ?? false,
      );
      const mapLocation = this.locationMappers.get(moduleId);
      this.modules.set(
        moduleId,
        mapLocation ? mapResultLocations(result, mapLocation) : result,
      );
      affected.push(moduleId);
      // 仅当模块存在（或曾存在）值导出时才沿反向依赖链刷新导入方，避免无谓全图 link。
      const shouldPropagate = initial.has(moduleId)
        ? propagateInitialDependents
        : this.valueExportModules.has(moduleId);
      if (shouldPropagate) {
        this.syncResolutions();
        for (const dependent of module.dependents) {
          if (dependent.path) queue.push(dependent.path);
        }
      }
    }
    return affected;
  }
}
