import type { ResolvedConfig, ViteDevServer } from 'vite';
import { diagnosticMessage } from '@ai-i18n/analyzer';
import { FileStore } from './file-store.js';
import type { FileStoreOptions } from './file-store-types.js';
import { formatTerminalDiagnostic } from './terminal-format.js';
import type { AiI18nOptions } from './options.js';
import { ProjectState, type NormalizedAiI18nOptions } from './project-state.js';
import { normalizeRoot } from './plugin-utils.js';
import type { AiI18nPluginApi } from './plugin-api.js';
import { writeFrameworkTypes, resolveFramework } from './framework.js';

export function initializeProject(
  config: ResolvedConfig,
  options: AiI18nOptions,
  normalized: NormalizedAiI18nOptions,
  api: AiI18nPluginApi,
) {
  const framework = resolveFramework(config.plugins, options.framework);
  const state = new ProjectState(normalizeRoot(config.root), normalized);
  const store = createPluginStore(config, {
    root: state.root,
    sourceLang: normalized.sourceLang,
    locales: normalized.locales,
    ...(options.directory ? { directory: options.directory } : {}),
  });
  const ready =
    config.command === 'build'
      ? writeFrameworkTypes(
          config.root,
          framework,
          options.autoImport ?? false,
          options.dts,
        )
      : api.scanMode
        ? Promise.resolve()
        : Promise.all(
            normalized.locales
              .filter((l) => l.value !== normalized.sourceLang)
              .map(async ({ value }) =>
                state.setRepositoryLocale(
                  value,
                  await store.loadGeneratedLocale(value),
                ),
              ),
          );
  // 某些调用方只解析配置；保留 rejection 给后续 hook，同时避免未观察的异步错误。
  void ready.catch(() => undefined);
  return { state, store, ready, framework };
}

export async function initializeDevServer(
  server: ViteDevServer,
  store: FileStore,
  ready: Promise<void>,
) {
  await ready;
  server.watcher.add(store.devWatchTargets());
}

export function createPluginStore(
  config: ResolvedConfig,
  storeOptions: FileStoreOptions,
): FileStore {
  if (config.command === 'build' && config.build.watch) {
    config.logger.info(
      formatTerminalDiagnostic(
        diagnosticMessage(
          '[ai-i18n] Build Watch 已启用。修改 Vite 配置、插件、提取规则或协议 Schema 后，请重新启动。',
          '[ai-i18n] Build Watch is enabled. Restart after changing Vite config, plugins, extraction rules, or the protocol schema.',
        ),
        'info',
      ),
    );
  }
  return new FileStore(storeOptions);
}
