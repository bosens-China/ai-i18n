import { describe, expect, it } from 'vitest';
import {
  AI_I18N_VIRTUAL_MODULE_ID,
  Analyzer,
  analyzeModule,
  extractMessages,
} from '../src/index';
import { sourceLocation } from '../src/static-values';

describe('static evaluation memoization and line index lookup', () => {
  it('memoizes repeated const tree reads while preserving cross-file dependencies and limits', () => {
    const analyzer = new Analyzer({
      resolve(specifier) {
        if (specifier === AI_I18N_VIRTUAL_MODULE_ID) return specifier;
        if (specifier === './base') return '/base.ts';
        if (specifier === './messages') return '/messages.ts';
        return null;
      },
    });
    analyzer.addFile(
      AI_I18N_VIRTUAL_MODULE_ID,
      'export function t(source) { return source }',
    );
    analyzer.addFile('/base.ts', `export const PREFIX = '前缀';`);
    analyzer.addFile(
      '/messages.ts',
      `import { PREFIX } from './base';
export const MSGS = defineI18nMessages({
  a: PREFIX + '一',
  b: PREFIX + '二',
  c: PREFIX + '三',
});`,
    );
    const entry = analyzer.addFile(
      '/App.ts',
      `import { t } from 'virtual:ai-i18n';
import { MSGS } from './messages';
t(MSGS.a);
t(MSGS.b);
t(MSGS.c);`,
    );
    analyzer.link();

    const extracted = extractMessages(entry);
    expect(extracted.warnings).toEqual([]);
    expect(extracted.messages.map((item) => item.source)).toEqual([
      '前缀一',
      '前缀二',
      '前缀三',
    ]);
    expect(extracted.dependencies).toEqual(['/base.ts', '/messages.ts']);
  });

  it('does not poison memoized results across mutually recursive bindings', () => {
    const module = analyzeModule(
      `import { t } from 'virtual:ai-i18n';
const A = cond ? B : '回退文案';
const B = A;
t(A);
t(B);`,
      '/Cycle.ts',
    );

    const extracted = extractMessages(module);
    expect(extracted.warnings).toEqual([]);
    expect(extracted.messages).toMatchObject([
      {
        source: '回退文案',
        locations: [
          { line: 4, column: 0 },
          { line: 5, column: 0 },
        ],
      },
    ]);
  });

  it('computes exact line and column offsets via binary search', () => {
    const text = 'first\nsecond\n\nfourth';
    expect(sourceLocation(text, 0)).toEqual({ line: 1, column: 0 });
    expect(sourceLocation(text, 5)).toEqual({ line: 1, column: 5 });
    expect(sourceLocation(text, 6)).toEqual({ line: 2, column: 0 });
    expect(sourceLocation(text, 12)).toEqual({ line: 2, column: 6 });
    expect(sourceLocation(text, 13)).toEqual({ line: 3, column: 0 });
    expect(sourceLocation(text, 14)).toEqual({ line: 4, column: 0 });
    expect(sourceLocation(text, text.length + 5)).toEqual({
      line: 4,
      column: 6,
    });
  });
});
