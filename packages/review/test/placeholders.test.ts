import { expect, test } from 'vitest';
import {
  extractTemplateTokens,
  splitTemplateSegments,
  validatePlaceholders,
} from '../ui/lib/placeholders.js';

test('extracts numbered template tokens in source order', () => {
  expect(extractTemplateTokens('共 {{0}} 项，已完成 {{1}}')).toEqual([
    '{{0}}',
    '{{1}}',
  ]);
  expect(extractTemplateTokens('{{=0}} of {{=1}}')).toEqual([
    '{{=0}}',
    '{{=1}}',
  ]);
  expect(extractTemplateTokens('没有占位符')).toEqual([]);
  expect(extractTemplateTokens('{0} 与 {{ 1 }}')).toEqual([]);
});

test('accepts translations that keep the same tokens in any order', () => {
  const result = validatePlaceholders('共 {{0}} 项', '{{0}} items');
  expect(result).toMatchObject({ valid: true, missing: [], extra: [] });
  expect(result.sourceTokens).toEqual(['{{0}}']);
  expect(validatePlaceholders('{{0}} / {{1}}', '{{1}} / {{0}}')).toMatchObject({
    valid: true,
    missing: [],
    extra: [],
  });
});

test('reports missing and extra tokens', () => {
  expect(validatePlaceholders('共 {{0}} 项', 'items')).toMatchObject({
    valid: false,
    missing: ['{{0}}'],
    extra: [],
  });
  expect(
    validatePlaceholders('共 {{0}} 项', '{{0}} {{1}} items'),
  ).toMatchObject({
    valid: false,
    missing: [],
    extra: ['{{1}}'],
  });
});

test('compares token counts instead of only presence', () => {
  expect(validatePlaceholders('{{0}}', '{{0}} {{0}}')).toMatchObject({
    valid: false,
    missing: [],
    extra: ['{{0}}'],
  });
  expect(validatePlaceholders('{{0}} {{0}}', '{{0}}')).toMatchObject({
    valid: false,
    missing: ['{{0}}'],
    extra: [],
  });
  expect(validatePlaceholders('{{0}}', '{{0}} {{0}} {{0}}')).toMatchObject({
    valid: false,
    extra: ['{{0}} ×2'],
  });
});

test('splits source text into plain and token segments', () => {
  expect(splitTemplateSegments('共 {{0}} 项')).toEqual([
    { text: '共 ', isToken: false },
    { text: '{{0}}', isToken: true },
    { text: ' 项', isToken: false },
  ]);
  expect(splitTemplateSegments('{{0}}')).toEqual([
    { text: '{{0}}', isToken: true },
  ]);
  expect(splitTemplateSegments('无占位符')).toEqual([
    { text: '无占位符', isToken: false },
  ]);
  expect(splitTemplateSegments('')).toEqual([]);
});
