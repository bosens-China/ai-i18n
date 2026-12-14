import { describe, expect, it } from 'vitest';
import {
  createMessageId,
  hasSameTemplateTokens,
  parseExtractedFile,
  parseLocaleFile,
  templateTokens,
} from '../src/index';
import { locales } from './runtime-test-fixtures';

describe('@ai-i18n/core message IDs', () => {
  it('includes normalized comments in collision-free readable IDs', () => {
    expect(createMessageId(' 保存 ', { comment: '  按钮  ' })).toBe(
      ' 保存 #按钮',
    );
    expect(createMessageId('保存', { comment: '   ' })).toBe('保存');
    expect(createMessageId('A#B\\C', { comment: 'D#E' })).toBe(
      'A\\#B\\\\C#D\\#E',
    );
    expect(createMessageId('A#B', { comment: 'C' })).not.toBe(
      createMessageId('A', { comment: 'B#C' }),
    );
    expect(createMessageId('提交', { comment: '按钮' })).not.toBe(
      createMessageId('提交', { comment: '菜单项' }),
    );
  });
});

describe('@ai-i18n/core schemas', () => {
  it('accepts null and intentional empty translations', () => {
    expect(
      parseLocaleFile({
        version: 1,
        locale: locales[1],
        messages: { 保存: null, 省略: '' },
      }).messages,
    ).toEqual({ 保存: null, 省略: '' });
  });

  it.each([
    {
      path: 'extracted.unknown',
      parse: parseExtractedFile,
      value: {
        version: 1,
        source: 'src/app.ts',
        messages: [],
        unknown: true,
      },
    },
    {
      path: 'extracted.messages.0.unknown',
      parse: parseExtractedFile,
      value: {
        version: 1,
        source: 'src/app.ts',
        messages: [
          {
            id: '保存',
            source: '保存',
            locations: [],
            unknown: true,
          },
        ],
      },
    },
    {
      path: 'extracted.messages.0.locations.0.unknown',
      parse: parseExtractedFile,
      value: {
        version: 1,
        source: 'src/app.ts',
        messages: [
          {
            id: '保存',
            source: '保存',
            locations: [{ line: 1, column: 0, unknown: true }],
          },
        ],
      },
    },
    {
      path: 'locale.unknown',
      parse: parseLocaleFile,
      value: {
        version: 1,
        locale: locales[1],
        messages: {},
        unknown: true,
      },
    },
    {
      path: 'locale.locale.unknown',
      parse: parseLocaleFile,
      value: {
        version: 1,
        locale: { ...locales[1], unknown: true },
        messages: {},
      },
    },
  ])('rejects unknown schema field $path', ({ parse, value, path }) => {
    expect(() => parse(value)).toThrow(`${path} is not part of the schema`);
  });

  it('distinguishes runtime and escaped literal template tokens', () => {
    expect(templateTokens('当前 {{1}} / {{0}} / {{0}}')).toEqual([
      '{{0}}',
      '{{0}}',
      '{{1}}',
    ]);
    expect(
      hasSameTemplateTokens(
        '语法 {{=0}}，当前 {{0}}',
        'Current {{0}}; syntax {{=0}}',
      ),
    ).toBe(true);
    expect(
      hasSameTemplateTokens(
        '语法 {{=0}}，当前 {{0}}',
        'Syntax {{0}}; current {{0}}',
      ),
    ).toBe(false);
  });
});
