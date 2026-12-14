import path from 'node:path';
import {
  normalizePath,
  type HookHandler,
  type Plugin,
  type ResolvedConfig,
} from 'vite';
import { resolveAnalysisDependencies } from './analysis-dependencies.js';
import type { DevStateTaskRunner } from '../state/dev-state-queue.js';
import type {
  SourceExtraction,
  TranslationHookBinding,
} from '../shared/extractor.js';
import {
  extractFrameworkSource,
  frameworkAutoImports,
  frameworkTranslationAutoImports,
  type AiI18nFramework,
} from '../framework/framework.js';
import { shouldIgnoreSource, sourceUpdateOptions } from './source-utils.js';
import type { ProjectState, ProjectUpdate } from '../state/project-state.js';
import { ssrWarningMessage } from '../shared/ssr-warning.js';
import {
  assertDirectDefineI18nMessagesCalls,
  sourceRegistration,
  transformDefineI18nMessages,
} from './source-registration.js';
import {
  analyzeModule,
  findDefineI18nMessagesCalls,
  findUnboundReferences,
  type Module,
} from '../shared/yuku-analyzer.js';

interface SourceTransformDependencies {
  registerPrefix: string;
  splitChunk?: false | unknown;
  config(): ResolvedConfig | undefined;
  ready(): Promise<void>;
  state(): ProjectState;
  scanning(): boolean;
  framework(): AiI18nFramework;
  autoImport(): boolean;
  translationHooks(): readonly TranslationHookBinding[];
  runStateTask: DevStateTaskRunner;
  warnSsrOnce(warn: () => void): void;
}

type SourceTransformHandler = HookHandler<NonNullable<Plugin['transform']>>;

function resolveAutoAndTemplateImports(
  module: Module,
  extraction: SourceExtraction | undefined,
  id: string,
  framework: AiI18nFramework,
  autoImport: boolean,
) {
  const supported = frameworkAutoImports(framework);
  // 只注入没有本地 symbol 的值引用，避免覆盖用户自己的同名函数或变量。
  const autoImportModule =
    !autoImport || extraction?.autoImportCode === undefined
      ? module
      : analyzeModule(
          extraction.autoImportCode,
          `${id.split('?')[0] ?? id}?auto-import`,
          undefined,
          extraction.autoImportLang,
        );
  const unboundReferences = autoImport
    ? new Set(findUnboundReferences(autoImportModule, new Set(supported)))
    : new Set<string>();
  const autoImports = autoImport
    ? supported.filter((name) => unboundReferences.has(name))
    : [];
  const templateImports = [
    ...(extraction?.templateImports ?? []),
    ...(autoImport ? (extraction?.templateAutoImportCandidates ?? []) : []),
  ];
  return { autoImports, templateImports };
}

export function createSourceTransformHandler(
  dependencies: SourceTransformDependencies,
): SourceTransformHandler {
  const transformSource: SourceTransformHandler = async function (
    code,
    id,
    transformOptions,
  ) {
    if (shouldIgnoreSource(id)) return null;
    const framework = dependencies.framework();
    const autoImport = dependencies.autoImport();
    if (transformOptions?.ssr || this.environment.name !== 'client') {
      const extraction = await extractFrameworkSource(
        code,
        id,
        framework,
        autoImport,
      );
      if (extraction === null) return null;
      dependencies.warnSsrOnce(() => {
        this.warn(ssrWarningMessage('transformation'));
      });
      const ssrModule = analyzeModule(
        extraction?.analysisCode ?? code,
        id.split('?')[0] ?? id,
        undefined,
        extraction?.analysisLang,
      );
      assertDirectDefineI18nMessagesCalls(ssrModule);
      const macroCalls =
        extraction?.macroCalls ?? findDefineI18nMessagesCalls(ssrModule);
      const { autoImports, templateImports } = resolveAutoAndTemplateImports(
        ssrModule,
        extraction,
        id,
        framework,
        autoImport,
      );
      if (!autoImports.length && !templateImports.length) {
        return transformDefineI18nMessages(code, id, macroCalls);
      }
      return sourceRegistration({
        code,
        id,
        moduleId: '',
        registerPrefix: '',
        module: ssrModule,
        ...(extraction?.registration
          ? { registration: extraction.registration }
          : {}),
        ...(extraction?.templateRegistration
          ? { templateRegistration: extraction.templateRegistration }
          : {}),
        autoImports,
        templateImports,
        needsRegistration: false,
        macroCalls,
      });
    }

    const config = dependencies.config();
    await dependencies.ready();
    const project = dependencies.state();
    const scanning = dependencies.scanning();
    const translationAutoImports = autoImport
      ? frameworkTranslationAutoImports(framework)
      : false;
    const translationHooks = dependencies.translationHooks();

    // 先按源码指纹查缓存，未变动时跳过 Vue SFC 编译与重复 AST 提取。
    const cached = await dependencies.runStateTask(() =>
      project.getCachedSource(id, code),
    );
    let extraction: SourceExtraction | undefined;
    let initialUpdate: ProjectUpdate | null;
    if (cached) {
      extraction = cached.extraction;
      initialUpdate = {
        moduleId: cached.moduleId,
        result: cached.result,
        affectedModuleIds: [],
      };
    } else {
      const extracted = await extractFrameworkSource(
        code,
        id,
        framework,
        autoImport,
      );
      if (extracted === null) return null;
      extraction = extracted;
      initialUpdate = await dependencies.runStateTask(() =>
        project.update(
          extraction?.analysisCode ?? code,
          id,
          sourceUpdateOptions(
            extraction,
            code,
            translationHooks,
            translationAutoImports,
          ),
        ),
      );
      if (!initialUpdate) return null;
    }

    let update = initialUpdate;
    const { moduleId } = update;
    const analysisChanged = await resolveAnalysisDependencies(
      this,
      project,
      id,
      moduleId,
      update.result.pending,
      dependencies.runStateTask,
    );
    return dependencies.runStateTask(async () => {
      if (analysisChanged) {
        update = project.refreshModule(moduleId) ?? update;
      }
      const currentModule = project.analyzer.module(moduleId)!;
      assertDirectDefineI18nMessagesCalls(currentModule);
      const { result } = update;
      // 仅对 t() 静态求值真实依赖的跨文件模块注册监听，避免 import type 引入伪 HMR 循环。
      for (const dependency of result.dependencies) {
        this.addWatchFile(
          normalizePath(path.resolve(project.root, dependency)),
        );
      }
      for (const warning of result.warnings) {
        this.warn({
          message: warning.message,
          id,
          loc: { line: warning.line, column: warning.column },
        });
      }
      const { autoImports, templateImports } = resolveAutoAndTemplateImports(
        currentModule,
        extraction,
        id,
        framework,
        autoImport,
      );
      // 仅生产分包构建需要按模块激活译文包；Dev 模式由 locale 虚拟模块统一加载，无需注入空操作注册。
      const needsRegistration = Boolean(
        config?.command === 'build' &&
        dependencies.splitChunk !== false &&
        !scanning &&
        (result.messages.length || result.pending),
      );
      const macroCalls =
        extraction?.macroCalls ?? findDefineI18nMessagesCalls(currentModule);
      if (
        !needsRegistration &&
        !autoImports.length &&
        !templateImports.length &&
        !macroCalls.length
      ) {
        return null;
      }

      return sourceRegistration({
        code,
        id,
        moduleId,
        registerPrefix: dependencies.registerPrefix,
        module: currentModule,
        ...(extraction?.registration
          ? { registration: extraction.registration }
          : {}),
        ...(extraction?.templateRegistration
          ? { templateRegistration: extraction.templateRegistration }
          : {}),
        autoImports,
        templateImports,
        needsRegistration,
        macroCalls,
      });
    });
  };
  return transformSource;
}
