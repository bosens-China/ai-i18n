import { expect, test } from 'vitest';
import {
  validateTranslationSnapshot,
  type TranslationCatalog,
} from '../src/store/translation-adapter.js';

const catalog: TranslationCatalog = {
  sourceLang: 'zh-CN',
  locales: ['zh-CN', 'en-US'],
  messages: [
    { key: '保存', source: '保存', files: [] },
    { key: '保存#按钮', source: '保存', comment: '按钮', files: [] },
  ],
};

test('rejects unknown and invalid adapter values before applying a snapshot', () => {
  expect(validateTranslationSnapshot(catalog, null)).toEqual({});
  expect(() =>
    validateTranslationSnapshot(catalog, { 'en-US': { missing: 'x' } }),
  ).toThrow();
  expect(() => validateTranslationSnapshot(catalog, { 'fr-FR': {} })).toThrow();
  expect(() =>
    validateTranslationSnapshot(catalog, { 'en-US': { 保存: 3 as never } }),
  ).toThrow();
  expect(() =>
    validateTranslationSnapshot(
      {
        ...catalog,
        messages: [{ key: '你好 {{0}}', source: '你好 {{0}}', files: [] }],
      },
      { 'en-US': { '你好 {{0}}': 'Hello' } },
    ),
  ).toThrow();
});
