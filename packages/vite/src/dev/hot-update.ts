import type {
  DevEnvironment,
  EnvironmentModuleNode,
  HotUpdateOptions,
  MinimalPluginContextWithoutEnvironment,
} from 'vite';
import type { TranslationHookBinding } from '../shared/extractor.js';
import type { DevStateTaskRunner } from '../state/dev-state-queue.js';
import type { FileStore } from '../store/file-store.js';
import {
  extractFrameworkSource,
  frameworkTranslationAutoImports,
  type AiI18nFramework,
} from '../framework/framework.js';
import { sourceUpdateOptions } from '../transform/source-utils.js';
import type { ProjectState } from '../state/project-state.js';

interface HotUpdateDependencies {
  sourcePattern: RegExp;
  ready(): Promise<void>;
  state(): ProjectState;
  store(): FileStore;
  framework(): AiI18nFramework;
  autoImport(): boolean;
  translationHooks(): readonly TranslationHookBinding[];
  sendLocaleUpdates(locales: readonly string[]): void;
  runStateTask: DevStateTaskRunner;
}

type HotUpdateContext = MinimalPluginContextWithoutEnvironment & {
  environment: DevEnvironment;
};

export function wrapHotUpdate(
  handler: ReturnType<typeof createHotUpdateHandler>,
  options: {
    store(): FileStore;
    scanPending(): Promise<unknown> | undefined;
  },
) {
  return async function hotUpdate(
    this: HotUpdateContext,
    update: HotUpdateOptions,
  ) {
    // 文件事件合并后再读，避免读到外部连续写入的中间状态。
    if (options.store().manages(update.file))
      await new Promise<void>((resolve) => setTimeout(resolve, 50));
    await options.scanPending()?.catch(() => undefined);
    return handler.call(this, update);
  };
}

export function createHotUpdateHandler(dependencies: HotUpdateDependencies) {
  return async function hotUpdate(
    this: HotUpdateContext,
    options: HotUpdateOptions,
  ): Promise<EnvironmentModuleNode[] | undefined> {
    if (this.environment.name !== 'client') return;
    await dependencies.ready();
    return dependencies.runStateTask(async () => {
      const project = dependencies.state();
      const fileStore = dependencies.store();
      const locale = fileStore.managedLocale(options.file);
      if (locale) {
        project.setRepositoryLocale(
          locale,
          await fileStore.loadGeneratedLocale(locale),
        );
        dependencies.sendLocaleUpdates([locale]);
        return [];
      }
      if (!dependencies.sourcePattern.test(options.file)) return;
      const moduleId = project.normalizeId(options.file);
      if (!moduleId) return;

      const code = options.type === 'delete' ? undefined : await options.read();
      const framework = dependencies.framework();
      const translationAutoImports = dependencies.autoImport()
        ? frameworkTranslationAutoImports(framework)
        : false;
      const extraction =
        code === undefined
          ? undefined
          : await extractFrameworkSource(
              code,
              options.file,
              framework,
              dependencies.autoImport(),
            );
      if (extraction === null) return;
      if (code === undefined) project.remove(options.file);
      else
        project.update(
          extraction?.analysisCode ?? code,
          options.file,
          sourceUpdateOptions(
            extraction,
            code,
            dependencies.translationHooks(),
            translationAutoImports,
          ),
        );
      // 注册数据已经随源码模块内联；返回 undefined 让 Vite 和框架处理正常源码 HMR。
      return undefined;
    });
  };
}
