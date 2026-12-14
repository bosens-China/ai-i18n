import { normalizePath, type Environment } from 'vite';
import { SOURCE_RE } from '../framework/framework.js';
import { AI_I18N_VIRTUAL_MODULE_ID } from '../shared/yuku-analyzer.js';
import type { DevStateTaskRunner } from '../state/dev-state-queue.js';
import { hasValueExports, type ProjectState } from '../state/project-state.js';
import { shouldIgnoreSource } from './source-utils.js';

const STATIC_ASSET_RE =
  /\.(?:css|less|sass|scss|styl|stylus|pcss|postcss|sss|png|jpe?g|gif|webp|avif|svg|ico|bmp|woff2?|eot|ttf|otf|mp4|webm|ogg|mp3|wav|flac|aac|pdf|wasm)(?:[?#].*)?$/i;

interface AnalysisPluginContext {
  environment: Environment;
  resolve(
    source: string,
    importer: string,
    options: { skipSelf: true },
  ): Promise<{ id: string; external?: boolean | string } | null>;
  addWatchFile?(id: string): void;
  load(options: { id: string }): Promise<unknown>;
}

export async function resolveAnalysisDependencies(
  context: AnalysisPluginContext,
  project: ProjectState,
  importer: string,
  moduleId: string,
  pending: boolean,
  runStateTask: DevStateTaskRunner,
): Promise<boolean> {
  let changed = false;
  const specifiers = await runStateTask(() => {
    const analyzed = project.analyzer.module(moduleId);
    if (!analyzed) return null;
    const current = project.modules.get(moduleId);
    // 非延迟分析模式下，仅在存在待解析参数、已记录跨文件依赖或值导出时才需要调用 Vite resolve。
    const needsResolution =
      project.deferAnalysis ||
      pending ||
      Boolean(current?.pending) ||
      Boolean(current?.dependencies.length) ||
      hasValueExports(analyzed);
    if (!needsResolution) return null;

    const list: string[] = [];
    const seen = new Set<string>();
    // re-export 也需要 Vite 的解析结果，不能依赖 Analyzer 猜测别名路径；跳过 typeOnly、副作用与静态资源。
    for (const imported of [...analyzed.imports, ...analyzed.exports]) {
      if (imported.typeOnly) continue;
      if ('kind' in imported && imported.kind === 'sideEffect') continue;
      const specifier = imported.specifier;
      if (
        specifier === null ||
        seen.has(specifier) ||
        specifier === AI_I18N_VIRTUAL_MODULE_ID ||
        specifier.startsWith(`${AI_I18N_VIRTUAL_MODULE_ID}/`) ||
        STATIC_ASSET_RE.test(specifier)
      ) {
        continue;
      }
      seen.add(specifier);
      list.push(specifier);
    }
    return list;
  });
  if (!specifiers?.length) return changed;

  for (const specifier of specifiers) {
    const resolved = await context.resolve(specifier, importer, {
      skipSelf: true,
    });
    if (!resolved || resolved.external || resolved.id.startsWith('\0')) {
      continue;
    }
    // Vite 的 normalizePath 仅在 win32 会 slash；CI/Linux 上需先替换反斜杠。
    const resolvedId = normalizePath(resolved.id.replaceAll('\\', '/'));
    if (!SOURCE_RE.test(resolvedId) || shouldIgnoreSource(resolvedId)) {
      continue;
    }
    changed =
      (await runStateTask(() => {
        if (project.deferAnalysis) {
          project.setResolution(importer, specifier, resolvedId);
          return false;
        }
        const previousTarget = project.resolvedModule(importer, specifier);
        const resolutionChanged = project.setResolution(
          importer,
          specifier,
          resolvedId,
        );
        const targetId = project.normalizeId(resolvedId);
        // 仅记录未加载的路径不会改变分析图；目标加载后再刷新。
        return (
          resolutionChanged &&
          Boolean(
            previousTarget || (targetId && project.analyzer.module(targetId)),
          )
        );
      })) || changed;
    const targetId = project.normalizeId(resolvedId);
    const shouldLoad = await runStateTask(
      () => pending && Boolean(targetId && !project.analyzer.module(targetId)),
    );
    if (shouldLoad) {
      // Dev 必须走完整环境转换管线，确保依赖在 importer 返回前进入 Analyzer。
      if (context.environment.mode === 'dev') {
        await context.environment.transformRequest(resolvedId);
      } else {
        await context.load({ id: resolvedId });
      }
      changed = true;
    }
  }
  return changed;
}
