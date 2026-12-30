import type { ExtractWarningCode, Module } from '@ai-i18n/analyzer';

/** 仅保留未被推荐用法诊断覆盖的 dynamic/unresolved 参数警告，避免整批丢弃。 */
export function filterUncoveredDynamicWarnings(
  entry: Module,
  dynamicWarnings: readonly {
    code: ExtractWarningCode;
    line: number;
    column: number;
    message: string;
  }[],
  recommended: readonly { line: number; column: number }[],
) {
  if (!dynamicWarnings.length) return [];
  const warningKeys = new Set(
    dynamicWarnings.map((w) => `${w.line}:${w.column}`),
  );
  const covered = new Set<string>();
  entry.walk({
    CallExpression(node) {
      const start = entry.locate(node.start);
      const key = `${start.line}:${start.column}`;
      if (!warningKeys.has(key)) return;
      const end = entry.locate(node.end);
      const inRange = recommended.some((r) => {
        const afterStart =
          r.line > start.line ||
          (r.line === start.line && r.column >= start.column);
        const beforeEnd =
          r.line < end.line || (r.line === end.line && r.column <= end.column);
        return afterStart && beforeEnd;
      });
      if (inRange) covered.add(key);
    },
  });
  return dynamicWarnings.filter((w) => !covered.has(`${w.line}:${w.column}`));
}
