import type { ReviewEntry } from '@ai-i18n/vite/review-protocol';
import { expect, test } from 'vitest';
import {
  buildFileTree,
  getEntryFiles,
  getEntryLinesForFile,
  isEntryManual,
  isEntryMissing,
  parseLocation,
} from '../ui/lib/tree.js';

function entry(
  key: string,
  locations: string[],
  base: string | null = null,
  manual: string | null = null,
): ReviewEntry {
  return { key, source: key, locations, base, manual };
}

test('parses relative file locations and keeps bare paths intact', () => {
  expect(parseLocation('src/pages/home.ts:12:3')).toEqual({
    file: 'src/pages/home.ts',
    line: 12,
    column: 3,
  });
  expect(parseLocation('src/pages/home.ts')).toEqual({
    file: 'src/pages/home.ts',
  });
  // Windows 盘符中的冒号不能被当作行列分隔符。
  expect(parseLocation('C:/app/index.html:4:1')).toEqual({
    file: 'C:/app/index.html',
    line: 4,
    column: 1,
  });
});

test('deduplicates files and sorts line numbers for one file', () => {
  const item = entry('save', [
    'src/a.vue:20:3',
    'src/a.vue:4:1',
    'src/b.ts:1:1',
    'src/a.vue:20:9',
  ]);
  expect(getEntryFiles(item)).toEqual(['src/a.vue', 'src/b.ts']);
  expect(getEntryLinesForFile(item, 'src/a.vue')).toEqual([4, 20]);
  expect(getEntryLinesForFile(item, 'src/missing.ts')).toEqual([]);
});

test('classifies missing and calibrated entries', () => {
  expect(isEntryMissing(entry('a', []))).toBe(true);
  // 空字符串是有效译文，人工校准层写入空串同样算已校准。
  expect(isEntryMissing(entry('a', [], '', null))).toBe(false);
  expect(isEntryManual(entry('a', [], null, 'value'))).toBe(true);
  expect(isEntryManual(entry('a', [], '', ''))).toBe(true);
});

test('builds a nested tree that aggregates counts per directory and file', () => {
  const tree = buildFileTree(
    [
      entry('a', ['src/pages/home.vue:1:1']),
      entry('b', ['src/pages/home.vue:9:1'], 'B'),
      entry('c', ['src/components/button.vue:2:1']),
      entry('d', ['index.html:3:1']),
    ],
    (item) => (isEntryMissing(item) ? 1 : 0),
  );
  expect(tree.map((node) => node.name)).toEqual(['src', 'index.html']);
  const src = tree[0]!;
  expect(src).toMatchObject({
    type: 'dir',
    path: 'src',
    totalCount: 3,
    missingCount: 2,
  });
  expect(src.children.map((node) => node.name)).toEqual([
    'components',
    'pages',
  ]);
  expect(src.children[1]).toMatchObject({
    type: 'dir',
    path: 'src/pages',
    totalCount: 2,
    missingCount: 1,
  });
  expect(src.children[1]!.children[0]).toMatchObject({
    type: 'file',
    name: 'home.vue',
    path: 'src/pages/home.vue',
    totalCount: 2,
    missingCount: 1,
  });
  expect(tree[1]).toMatchObject({
    type: 'file',
    path: 'index.html',
    totalCount: 1,
    missingCount: 1,
  });
});

test('counts one entry once per file even when it appears twice', () => {
  const tree = buildFileTree(
    [entry('a', ['src/a.ts:1:1', 'src/a.ts:9:1'])],
    (item) => (isEntryMissing(item) ? 1 : 0),
  );
  expect(tree[0]!.children[0]).toMatchObject({
    totalCount: 1,
    missingCount: 1,
  });
});
