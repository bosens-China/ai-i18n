import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { analyzeStaticSource } from '../analyze';

const temporaryDirectories: string[] = [];

afterEach(() => {
  vi.restoreAllMocks();
  for (const directory of temporaryDirectories.splice(0)) {
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

function createTempDir(): string {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'ai-i18n-eslint-'));
  temporaryDirectories.push(directory);
  return directory;
}

describe('ESLint lazy dependency loading and caching', () => {
  it('skips import type and unrelated local modules for literal-only translation calls', () => {
    const root = createTempDir();
    const typesFile = path.join(root, 'types.ts');
    const storeFile = path.join(root, 'store.ts');
    const styleFile = path.join(root, 'style.css');
    const entryFile = path.join(root, 'Component.tsx');
    fs.writeFileSync(typesFile, 'export type Label = string;\n');
    fs.writeFileSync(storeFile, 'export const store = { ready: true };\n');
    fs.writeFileSync(styleFile, '.btn { color: red; }\n');

    const readSpy = vi.spyOn(fs, 'readFileSync');
    const result = analyzeStaticSource(
      `import type { Label } from './types';
import { store } from './store';
import './style.css';
import { t } from 'virtual:ai-i18n';
const label: Label = t('仅字面量');
console.log(store, label);`,
      entryFile,
    );

    expect(result.warnings).toEqual([]);
    expect(result.messages.map((item) => item.source)).toEqual(['仅字面量']);
    const readPaths = readSpy.mock.calls.map(([target]) => String(target));
    expect(readPaths).not.toContain(typesFile);
    expect(readPaths).not.toContain(storeFile);
    expect(readPaths).not.toContain(styleFile);
  });

  it('skips import type even when referenced as an invalid translation argument', () => {
    const root = createTempDir();
    const typesFile = path.join(root, 'types.ts');
    const entryFile = path.join(root, 'InvalidTypeArg.ts');
    fs.writeFileSync(typesFile, 'export type Msg = "不应读盘";\n');

    const readSpy = vi.spyOn(fs, 'readFileSync');
    const result = analyzeStaticSource(
      `import type { Msg } from './types';
import { t } from 'virtual:ai-i18n';
t(Msg);`,
      entryFile,
    );

    expect(result.warnings.length).toBeGreaterThan(0);
    const readPaths = readSpy.mock.calls.map(([target]) => String(target));
    expect(readPaths).not.toContain(typesFile);
  });

  it('loads cross-file static constants lazily, caches reads, and invalidates on edits', () => {
    const root = createTempDir();
    const innerFile = path.join(root, 'inner.ts');
    const barrelFile = path.join(root, 'messages.ts');
    const unrelatedFile = path.join(root, 'unrelated.ts');
    const firstEntry = path.join(root, 'First.ts');
    const secondEntry = path.join(root, 'Second.ts');
    fs.writeFileSync(
      innerFile,
      `export const MSGS = defineI18nMessages({ title: '跨文件标题' });
export const FALLBACK = '条件跨文件文案';\n`,
    );
    fs.writeFileSync(barrelFile, `export { MSGS, FALLBACK } from './inner';\n`);
    fs.writeFileSync(unrelatedFile, `export const unused = 123;\n`);

    const readSpy = vi.spyOn(fs, 'readFileSync');
    const code = `import { t } from 'virtual:ai-i18n';
import { MSGS, FALLBACK } from './messages';
import { unused } from './unrelated';
t(MSGS.title);
t(cond ? '默认' : FALLBACK);
console.log(unused);`;

    const first = analyzeStaticSource(code, firstEntry);
    expect(first.warnings).toEqual([]);
    expect(first.messages.map((item) => item.source)).toEqual([
      '跨文件标题',
      '默认',
      '条件跨文件文案',
    ]);
    const firstReads = readSpy.mock.calls.map(([target]) => String(target));
    expect(firstReads).toContain(barrelFile);
    expect(firstReads).toContain(innerFile);
    expect(firstReads).not.toContain(unrelatedFile);

    // 第二个文件复用同一依赖缓存，TTL 内不触发读盘或 statSync。
    let fakeNow = Date.now();
    vi.spyOn(Date, 'now').mockImplementation(() => fakeNow);
    const statSpy = vi.spyOn(fs, 'statSync');
    // 重新预热一次以对齐 fakeNow 基线，避免受系统时钟跳变影响。
    analyzeStaticSource(code, secondEntry);
    readSpy.mockClear();
    statSpy.mockClear();
    const second = analyzeStaticSource(code, secondEntry);
    expect(second.warnings).toEqual([]);
    expect(second.messages.map((item) => item.source)).toEqual([
      '跨文件标题',
      '默认',
      '条件跨文件文案',
    ]);
    expect(readSpy.mock.calls.map(([target]) => String(target))).not.toContain(
      innerFile,
    );
    expect(statSpy.mock.calls.map(([target]) => String(target))).not.toContain(
      innerFile,
    );

    // TTL 过期但文件未变化时应比对时间戳并续期 TTL，不重新读盘。
    fakeNow += 300;
    const renewed = analyzeStaticSource(code, secondEntry);
    expect(renewed.messages.map((item) => item.source)).toEqual([
      '跨文件标题',
      '默认',
      '条件跨文件文案',
    ]);
    expect(statSpy.mock.calls.map(([target]) => String(target))).toContain(
      innerFile,
    );
    expect(readSpy.mock.calls.map(([target]) => String(target))).not.toContain(
      innerFile,
    );

    // 续期后的 TTL 内再次命中内存，不再触发 statSync。
    statSpy.mockClear();
    fakeNow += 100;
    analyzeStaticSource(code, secondEntry);
    expect(statSpy.mock.calls.map(([target]) => String(target))).not.toContain(
      innerFile,
    );

    // 修改依赖文件且 TTL 过期后，时间戳变化应触发失效并重新读取。
    fs.writeFileSync(
      innerFile,
      `export const MSGS = defineI18nMessages({ title: '更新后的跨文件标题' });
export const FALLBACK = '更新后的条件文案';\n`,
    );
    fakeNow += 300;
    const updated = analyzeStaticSource(code, secondEntry);
    expect(updated.warnings).toEqual([]);
    expect(updated.messages.map((item) => item.source)).toEqual([
      '更新后的跨文件标题',
      '默认',
      '更新后的条件文案',
    ]);
  });
});
