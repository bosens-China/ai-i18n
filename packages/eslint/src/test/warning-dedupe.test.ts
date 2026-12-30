import { analyzeModule } from '@ai-i18n/analyzer';
import { describe, expect, it } from 'vitest';
import { filterUncoveredDynamicWarnings } from '../warning-dedupe';

describe('filterUncoveredDynamicWarnings', () => {
  it('removes dynamic warnings covered by recommended diagnostics while preserving uncovered ones', () => {
    const code = `t(cond ? 'a' : dynamicLabel);
t(otherDynamicLabel);`;
    const entry = analyzeModule(code, 'entry.ts');

    const dynamicWarnings = [
      {
        code: 'dynamic-argument' as const,
        line: 1,
        column: 0,
        message: 'covered warning',
      },
      {
        code: 'unresolved-argument' as const,
        line: 2,
        column: 0,
        message: 'uncovered warning',
      },
    ];
    // 推荐用法诊断落在第一行 t(...) 调用区间内，未覆盖第二行调用。
    const recommended = [{ line: 1, column: 3 }];

    expect(
      filterUncoveredDynamicWarnings(entry, dynamicWarnings, recommended),
    ).toEqual([dynamicWarnings[1]]);
    expect(filterUncoveredDynamicWarnings(entry, [], recommended)).toEqual([]);
  });
});
