import { expect, it } from 'vitest';
import { analyzeModule, extractMessages } from '../src/index';

it('skips blank static messages and reports each affected call once', () => {
  const file = 'blank.ts';
  const module = analyzeModule(
    [
      "import { t, tRef, tComputed } from 'virtual:ai-i18n'",
      "t('')",
      "t('   ')",
      't(``)',
      't``',
      't` \\t `',
      "tRef('')",
      "tComputed('\\n')",
      "t({ nested: ['', '\\t', ' 保存 '] })",
      "t(ok ? '保留' : '', { comment: terse ? 'a' : 'b' })",
      't`${name}`',
    ].join('\n'),
    file,
  );

  const { messages, warnings, pending } = extractMessages(module);
  expect(pending).toBe(false);
  expect(messages.map(({ source }) => source)).toEqual([
    ' 保存 ',
    '保留',
    '保留',
    '{{0}}',
  ]);
  expect(warnings).toMatchObject(
    [2, 3, 4, 5, 6, 7, 8, 9, 10].map((line) => ({
      code: 'empty-message',
      file,
      line,
      column: 0,
    })),
  );
});
