import { expect, it, vi } from 'vitest';
import { resolveAnalysisDependencies } from '../src/transform/analysis-dependencies';
import { ProjectState } from '../src/state/project-state';
import { options, setupPlugin } from './plugin-test-utils';

it('defers refresh for an unloaded target but refreshes loaded and redirected dependencies', async () => {
  const project = new ProjectState('/workspace', {
    sourceLang: 'zh-CN',
    defaultLang: 'zh-CN',
    locales: [{ value: 'en', label: 'English' }],
  });
  const importer = '/workspace/main.ts';
  const code =
    "import { t } from 'virtual:ai-i18n'; import { label } from './label'; t(label)";
  project.update(code, importer);
  let target = '/workspace/label.ts';
  const transformRequest = vi.fn(async () => {
    project.update("export const label = '已加载'", target);
    return null;
  });
  const context = {
    environment: { mode: 'dev', transformRequest },
    resolve: async (specifier: string) =>
      specifier === './label' ? { id: target } : null,
    addWatchFile: vi.fn(),
    load: vi.fn(),
  } as unknown as Parameters<typeof resolveAnalysisDependencies>[0];
  const resolve = (pending: boolean) =>
    resolveAnalysisDependencies(
      context,
      project,
      importer,
      'main.ts',
      pending,
      (task) => Promise.resolve().then(task),
    );

  expect(await resolve(false)).toBe(false);
  expect(transformRequest).not.toHaveBeenCalled();
  // 路径仍然被记住，依赖首次加载后必须刷新 importer 的文案。
  expect(await resolve(true)).toBe(true);
  expect(transformRequest).toHaveBeenCalledOnce();
  expect(
    project.modules.get('main.ts')?.messages.map(({ source }) => source),
  ).toEqual(['已加载']);
  expect(await resolve(false)).toBe(false);

  target = '/workspace/replacement.ts';
  expect(await resolve(false)).toBe(true);
  project.update(code, importer, { force: true });
  expect(project.modules.get('main.ts')).toMatchObject({
    messages: [],
    pending: true,
  });
  project.update("export const label = '新目标'", target);
  expect(
    project.modules.get('main.ts')?.messages.map(({ source }) => source),
  ).toEqual(['新目标']);

  target = '/workspace/label.ts';
  expect(await resolve(false)).toBe(true);
  project.update(code, importer, { force: true });
  expect(
    project.modules.get('main.ts')?.messages.map(({ source }) => source),
  ).toEqual(['已加载']);
});

it('skips import type, export type, and CSS imports without calling resolve or addWatchFile', async () => {
  const project = new ProjectState('/workspace', {
    sourceLang: 'zh-CN',
    defaultLang: 'zh-CN',
    locales: [{ value: 'en', label: 'English' }],
  });
  const importer = '/workspace/src/Child.tsx';
  project.update(
    `import type { ParentProps } from './Parent';
export type { ParentProps } from './Parent';
import './Child.css';
import { t } from 'virtual:ai-i18n';
export const title = t('子组件');`,
    importer,
  );
  const resolveSpy = vi.fn(async (specifier: string) => ({
    id: `/workspace/src/${specifier.replace(/^\.\//, '')}`,
  }));
  const addWatchFile = vi.fn();
  const context = {
    environment: { mode: 'dev', transformRequest: vi.fn() },
    resolve: resolveSpy,
    addWatchFile,
    load: vi.fn(),
  } as unknown as Parameters<typeof resolveAnalysisDependencies>[0];

  await resolveAnalysisDependencies(
    context,
    project,
    importer,
    'src/Child.tsx',
    false,
    (task) => Promise.resolve().then(task),
  );

  expect(resolveSpy).not.toHaveBeenCalled();
  expect(addWatchFile).not.toHaveBeenCalled();
});

it('calls addWatchFile only for cross-file const dependencies actually used by t()', async () => {
  const { transform, addWatchFile } = setupPlugin(
    [],
    async (specifier) => {
      if (specifier === './Parent') return { id: '/workspace/src/Parent.tsx' };
      if (specifier === './helper') return { id: '/workspace/src/helper.ts' };
      if (specifier === './labels') return { id: '/workspace/src/labels.ts' };
      return null;
    },
    { ...options, autoImport: true },
    [{ name: 'vite:react-babel' }],
  );

  await transform(
    "export const LABEL = '按钮文案'",
    '/workspace/src/labels.ts',
  );
  await transform(
    'export function helper() { return 1 }',
    '/workspace/src/helper.ts',
  );
  addWatchFile.mockClear();

  await transform(
    `import type { ParentProps } from './Parent';
import { helper } from './helper';
import { LABEL } from './labels';
export function Child(props: ParentProps) {
  helper();
  return t(LABEL);
}`,
    '/workspace/src/Child.tsx',
  );

  expect(addWatchFile.mock.calls.flat()).toEqual(['/workspace/src/labels.ts']);
});
