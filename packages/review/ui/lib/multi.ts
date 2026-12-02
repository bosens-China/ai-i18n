import type {
  ReviewEntry,
  ReviewSnapshot,
} from '@ai-i18n/vite/review-protocol';
import {
  getEntryFiles,
  getEntryLinesForFile,
  isEntryManual,
  isEntryMissing,
} from './tree.js';

/** 一个文案在单个目标语言下的译文状态。 */
export interface LocaleValue {
  code: string;
  base: string | null;
  manual: string | null;
  fallback: string | null;
}

/** 跨语言合并后的一条文案：元信息来自任一份快照，译文按语言展开。 */
export interface MultiEntry {
  key: string;
  source: string;
  comment?: string;
  locations: readonly string[];
  values: readonly LocaleValue[];
}

export type MultiStatusFilter = 'all' | 'missing' | 'manual';

/** 把多份单语言快照按 key 合并成跨语言视图。 */
export function buildMultiEntries(
  primary: ReviewSnapshot,
  snapshots: Readonly<Record<string, ReviewSnapshot>>,
  codes: readonly string[],
): MultiEntry[] {
  // 每个语言建一次索引，避免 O(entries × locales) 的重复查找。
  const indexes = codes.map((code) => ({
    code,
    byKey: new Map(
      (snapshots[code]?.entries ?? []).map((entry) => [entry.key, entry]),
    ),
  }));

  return primary.entries.map((entry) => ({
    key: entry.key,
    source: entry.source,
    ...(entry.comment === undefined ? {} : { comment: entry.comment }),
    locations: entry.locations,
    values: indexes.map(({ code, byKey }) => {
      const match = byKey.get(entry.key);
      return {
        code,
        base: match?.base ?? null,
        manual: match?.manual ?? null,
        fallback: match?.fallback ?? null,
      };
    }),
  }));
}

/** 还原成某一语言的 `ReviewEntry`，供分层编辑器复用。 */
export function entryForLocale(
  entry: MultiEntry,
  value: LocaleValue,
): ReviewEntry {
  return {
    key: entry.key,
    source: entry.source,
    ...(entry.comment === undefined ? {} : { comment: entry.comment }),
    locations: entry.locations,
    base: value.base,
    manual: value.manual,
    ...(value.fallback === null ? {} : { fallback: value.fallback }),
  };
}

/** 该文案缺译的语言数量（多语言累加统计的基础）。 */
export function missingLocaleCount(entry: MultiEntry): number {
  return entry.values.filter(
    (value) => value.base === null && value.manual === null,
  ).length;
}

/** 任一语言缺译即视为需要处理。 */
export function isMissingAnywhere(entry: MultiEntry): boolean {
  return missingLocaleCount(entry) > 0;
}

/** 任一语言存在人工校准。 */
export function isCalibratedAnywhere(entry: MultiEntry): boolean {
  return entry.values.some((value) => value.manual !== null);
}

export function matchesMultiSearch(entry: MultiEntry, rawQuery: string) {
  const query = rawQuery.trim().toLowerCase();
  if (!query) return true;
  if (entry.source.toLowerCase().includes(query)) return true;
  if (entry.key.toLowerCase().includes(query)) return true;
  if (entry.comment && `#${entry.comment}`.toLowerCase().includes(query)) {
    return true;
  }
  if (
    entry.locations.some((location) => location.toLowerCase().includes(query))
  ) {
    return true;
  }
  return entry.values.some(
    (value) =>
      (value.base ?? '').toLowerCase().includes(query) ||
      (value.manual ?? '').toLowerCase().includes(query) ||
      (value.fallback ?? '').toLowerCase().includes(query),
  );
}

function matchesStatus(entry: MultiEntry, status: MultiStatusFilter): boolean {
  if (status === 'missing') return isMissingAnywhere(entry);
  if (status === 'manual') return isCalibratedAnywhere(entry);
  return true;
}

export function filterMultiEntries(
  entries: readonly MultiEntry[],
  options: {
    selectedFile: string | null;
    status: MultiStatusFilter;
    query: string;
  },
): MultiEntry[] {
  const filtered = entries.filter((entry) => {
    if (
      options.selectedFile !== null &&
      !getEntryFiles(entry).includes(options.selectedFile)
    ) {
      return false;
    }
    return (
      matchesStatus(entry, options.status) &&
      matchesMultiSearch(entry, options.query)
    );
  });

  if (options.selectedFile === null) return filtered;

  const file = options.selectedFile;
  return filtered.sort((a, b) => {
    const lineA = getEntryLinesForFile(a, file)[0] ?? Number.MAX_SAFE_INTEGER;
    const lineB = getEntryLinesForFile(b, file)[0] ?? Number.MAX_SAFE_INTEGER;
    if (lineA !== lineB) return lineA - lineB;
    return a.key.localeCompare(b.key);
  });
}

/** 「缺译」按语言累加（语言 × 文案），人工校准按文案计数。 */
export function summarizeMulti(entries: readonly MultiEntry[]) {
  let missing = 0;
  let manual = 0;
  for (const entry of entries) {
    missing += missingLocaleCount(entry);
    if (isCalibratedAnywhere(entry)) manual += 1;
  }
  return { total: entries.length, missing, manual };
}

/** 只保留某个语言的译文，用于「按语言」分组视图。 */
export function scopeToLocale(entry: MultiEntry, code: string): MultiEntry {
  const value = entry.values.find((item) => item.code === code);
  return value ? { ...entry, values: [value] } : entry;
}

/** 单语言快照的缺译判断，供树与统计在合并视图外复用。 */
export { isEntryManual, isEntryMissing };
