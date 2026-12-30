import fs from 'node:fs';
import {
  AI_I18N_VIRTUAL_MODULE_ID,
  Analyzer,
  type AnalysisLanguage,
  type Module,
} from '@ai-i18n/analyzer';
import { readFileStamp } from './file-stamp.js';
import { createImportResolver, type ImportAlias } from './resolve-import.js';

export const VIRTUAL_RUNTIME_SOURCE =
  'export function t(source) { return source } export function tRef(source) { return source } export function tComputed(source) { return source }';

const DEPENDENCY_CACHE_TTL_MS = 250;
const MAX_ANALYZER_CACHES = 32;
const MAX_CACHED_DEPENDENCIES = 500;
const ANALYZABLE_SCRIPT_RE = /\.(?:[jt]sx?|m[jt]s)$/i;
const DECLARATION_FILE_RE = /\.d\.[cm]?ts$/i;

interface CachedDependencyStamp {
  stamp: string;
  expiresAt: number;
}

interface DependencyAnalyzerCache {
  analyzer: Analyzer;
  resolve: (specifier: string, importer: string) => string | null;
  stamps: Map<string, CachedDependencyStamp>;
}

const analyzerCaches = new Map<string, DependencyAnalyzerCache>();

export function isAnalyzableScriptPath(filePath: string): boolean {
  return (
    ANALYZABLE_SCRIPT_RE.test(filePath) && !DECLARATION_FILE_RE.test(filePath)
  );
}

/**
 * 复用跨文件的依赖 Analyzer 缓存（带 250ms TTL 与文件时间戳校验），
 * 仅在本次回调期间临时挂载当前入口文件，避免未保存缓冲污染共享依赖图。
 */
export function withDependencyAnalyzer<T>(
  tsconfigPath: string | undefined,
  alias: ImportAlias | undefined,
  entryPath: string,
  code: string,
  lang: AnalysisLanguage | undefined,
  callback: (session: {
    entry: Module;
    loadFromSpecifiers: (specifiers: readonly string[]) => void;
    link: () => void;
  }) => T,
): T {
  const cache = getDependencyAnalyzerCache(tsconfigPath, alias);
  if (cache.stamps.size > MAX_CACHED_DEPENDENCIES) {
    resetCache(cache);
  }
  const entry = cache.analyzer.addFile(
    entryPath,
    code,
    lang ? { lang } : undefined,
  );
  const visited = new Set<string>([entryPath]);
  const loadFromSpecifiers = (specifiers: readonly string[]) => {
    loadTransitiveDependencies(cache, entry, specifiers, visited);
  };
  try {
    return callback({
      entry,
      loadFromSpecifiers,
      link: () => cache.analyzer.link(),
    });
  } finally {
    cache.analyzer.removeFile(entryPath);
    cache.stamps.delete(entryPath);
  }
}

function getDependencyAnalyzerCache(
  tsconfigPath: string | undefined,
  alias: ImportAlias | undefined,
): DependencyAnalyzerCache {
  const key = JSON.stringify([
    tsconfigPath ?? null,
    Object.entries(alias ?? {}),
  ]);
  const existing = analyzerCaches.get(key);
  if (existing) return existing;
  const resolve = createImportResolver(tsconfigPath, alias);
  const cache: DependencyAnalyzerCache = {
    analyzer: createVirtualAnalyzer(resolve),
    resolve,
    stamps: new Map(),
  };
  if (analyzerCaches.size >= MAX_ANALYZER_CACHES) {
    analyzerCaches.clear();
  }
  analyzerCaches.set(key, cache);
  return cache;
}

function resetCache(cache: DependencyAnalyzerCache): void {
  cache.analyzer = createVirtualAnalyzer(cache.resolve);
  cache.stamps.clear();
}

function createVirtualAnalyzer(
  resolve: (specifier: string, importer: string) => string | null,
): Analyzer {
  const analyzer = new Analyzer({ resolve });
  analyzer.addFile(AI_I18N_VIRTUAL_MODULE_ID, VIRTUAL_RUNTIME_SOURCE);
  return analyzer;
}

function loadTransitiveDependencies(
  cache: DependencyAnalyzerCache,
  entry: Module,
  seedSpecifiers: readonly string[],
  visited: Set<string>,
): void {
  const queue: Array<{ module: Module; specifiers: readonly string[] }> = [
    { module: entry, specifiers: seedSpecifiers },
  ];
  let cursor = 0;
  while (cursor < queue.length) {
    const { module, specifiers } = queue[cursor++]!;
    for (const specifier of specifiers) {
      const resolved = cache.resolve(specifier, module.path);
      if (
        !resolved ||
        resolved === AI_I18N_VIRTUAL_MODULE_ID ||
        visited.has(resolved) ||
        !isAnalyzableScriptPath(resolved)
      ) {
        continue;
      }
      visited.add(resolved);
      const dependency = loadCachedDependency(cache, resolved);
      if (!dependency) continue;
      const nextSpecifiers = collectRuntimeDependencySpecifiers(dependency);
      if (nextSpecifiers.length) {
        queue.push({ module: dependency, specifiers: nextSpecifiers });
      }
    }
  }
}

function loadCachedDependency(
  cache: DependencyAnalyzerCache,
  resolved: string,
): Module | null {
  const now = Date.now();
  const cached = cache.stamps.get(resolved);
  const existing = cache.analyzer.module(resolved);
  // 250ms TTL 内直接命中内存缓存，避免触发磁盘 statSync。
  if (existing && cached && cached.expiresAt > now) {
    return existing;
  }
  const stamp = readFileStamp(resolved);
  if (stamp === null) {
    cache.analyzer.removeFile(resolved);
    cache.stamps.delete(resolved);
    return null;
  }
  // TTL 过期后先比对文件时间戳，未变化则仅续期 TTL，跳过 readFileSync 与重新解析。
  if (existing && cached && cached.stamp === stamp) {
    cached.expiresAt = now + DEPENDENCY_CACHE_TTL_MS;
    return existing;
  }
  try {
    const dependency = cache.analyzer.addFile(
      resolved,
      fs.readFileSync(resolved, 'utf8'),
    );
    cache.stamps.set(resolved, {
      stamp,
      expiresAt: now + DEPENDENCY_CACHE_TTL_MS,
    });
    return dependency;
  } catch {
    return null;
  }
}

function collectRuntimeDependencySpecifiers(module: Module): string[] {
  const specifiers = new Set<string>();
  // 跳过 import type / export type 及副作用导入，避免把纯类型或样式依赖读盘解析进静态求值图。
  for (const item of module.imports) {
    if (
      !item.typeOnly &&
      item.kind !== 'sideEffect' &&
      item.specifier !== AI_I18N_VIRTUAL_MODULE_ID
    ) {
      specifiers.add(item.specifier);
    }
  }
  for (const item of module.exports) {
    if (
      !item.typeOnly &&
      item.specifier &&
      item.specifier !== AI_I18N_VIRTUAL_MODULE_ID
    ) {
      specifiers.add(item.specifier);
    }
  }
  return [...specifiers];
}
