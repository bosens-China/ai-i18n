import { type Plugin, type ResolvedConfig, type ViteDevServer } from 'vite';
import { createPluginBuildHooks } from '../build/hooks.js';
import { optimizeDevRuntimeDependencies } from '../dev/optimize-deps.js';
import {
  createDevStateQueue,
  type DevStateTaskRunner,
} from '../state/dev-state-queue.js';
import { initializeProject, initializeDevServer } from './initialization.js';
import type { FileStore } from '../store/file-store.js';
import {
  frameworkTranslationHooks,
  SOURCE_RE,
  type AiI18nFramework,
} from '../framework/framework.js';
import { html as createHtmlExtractor } from '../html/html.js';
import { createHtmlTransformHandler } from '../transform/html-transform.js';
import { createHotUpdateHandler, wrapHotUpdate } from '../dev/hot-update.js';
import type { ProjectState } from '../state/project-state.js';
import type { AiI18nOptions } from '../config/options.js';
import {
  AI_I18N_PLUGIN_API,
  createPluginApi,
  trackPluginTransforms,
  type AiI18nPlugin,
} from './api.js';
import { createPluginStateAccessors } from './state-accessors.js';
import { createVirtualModuleHooks, REGISTER_PREFIX } from './virtual-hooks.js';
import { normalizeOptions, rejectRemovedOptions } from '../config/normalize.js';
import { createSourceTransformHandler } from '../transform/source-transform.js';
import {
  ACTIVATION_TRANSFORM_FILTER,
  createActivationTransformHandler,
} from '../transform/activation-transform.js';
import { resolvedLocaleModuleId } from '../locale/loading.js';
const LOCALE_UPDATE_EVENT = 'ai-i18n:locale-update';
export const SOURCE_TRANSFORM_FILTER = {
  id: {
    include: SOURCE_RE,
    exclude: [/[/\\]node_modules[/\\]/, /[?&]html-proxy(?:&|$)/],
  },
};

export function aiI18n(options: AiI18nOptions): [AiI18nPlugin, Plugin] {
  rejectRemovedOptions(options);
  const normalized = normalizeOptions(options);
  const htmlExtractor =
    options.html === false
      ? undefined
      : createHtmlExtractor(options.html === true ? undefined : options.html);
  const autoImport = options.autoImport ?? false;
  let framework: AiI18nFramework = options.framework ?? 'vanilla';
  let translationHooks = frameworkTranslationHooks(framework, autoImport);
  let config: ResolvedConfig | undefined;
  let state: ProjectState | undefined;
  let store: FileStore | undefined;
  let ready: Promise<void> = Promise.resolve();
  let devServer: ViteDevServer | undefined;
  let warnedSsr = false;
  const warnSsrOnce = (warn: () => void) => {
    if (warnedSsr) return;
    warnedSsr = true;
    warn();
  };
  const transforms = trackPluginTransforms();
  const { currentState, currentStore } = createPluginStateAccessors(
    () => state,
    () => store,
  );
  const queueDevStateTask = createDevStateQueue();
  const runStateTask: DevStateTaskRunner = (task) =>
    config?.command === 'build'
      ? Promise.resolve().then(task)
      : queueDevStateTask(task);

  function sendLocaleUpdates(locales: readonly string[]) {
    const client = devServer?.environments.client;
    for (const locale of locales) {
      const graph = client?.moduleGraph;
      const node = graph?.getModuleById(resolvedLocaleModuleId(locale));
      if (node) graph!.invalidateModule(node);
      client?.hot.send(LOCALE_UPDATE_EVENT, {
        locale,
        messages: currentState().localeMessages(locale),
      });
    }
  }
  const buildHooks = createPluginBuildHooks({
    adapter: options.adapter,
    config: () => config,
    ready: () => ready,
    state: currentState,
    store: currentStore,
    normalized,
    summary: options.diagnostics?.buildSummary !== false,
    failOnMissingTranslations: options.failOnMissingTranslations ?? false,
    splitChunk: options.splitChunk,
    transformLocale: options.transformLocale,
  });

  const handleHotUpdate = createHotUpdateHandler({
    sourcePattern: SOURCE_RE,
    ready: () => ready,
    state: currentState,
    store: currentStore,
    framework: () => framework,
    autoImport: () => autoImport,
    translationHooks: () => translationHooks,
    sendLocaleUpdates,
    runStateTask,
  });

  const handleTransformSource = createSourceTransformHandler({
    ready: () => ready,
    state: currentState,
    framework: () => framework,
    autoImport: () => autoImport,
    translationHooks: () => translationHooks,
    warnSsrOnce,
    runStateTask,
  });
  const handleActivationTransform = createActivationTransformHandler({
    registerPrefix: REGISTER_PREFIX,
    splitChunk: options.splitChunk,
    config: () => config,
    ready: () => ready,
    state: currentState,
    scanning: () => api.scanMode && Boolean(api.scanning),
    runStateTask,
  });
  const transformIndexHtml = createHtmlTransformHandler({
    ...(htmlExtractor ? { extractor: htmlExtractor } : {}),
    options: normalized,
    splitChunk: options.splitChunk,
    config: () => config,
    ready: () => ready,
    state: currentState,
    runStateTask,
  });

  const virtualModuleHooks = createVirtualModuleHooks({
    normalized,
    splitChunk: options.splitChunk,
    config: () => config,
    framework: () => framework,
    ready: () => ready,
    state: currentState,
    warnSsrOnce,
  });

  const api = createPluginApi(options, normalized, {
    ready: () => ready,
    state: currentState,
    replaceState(next) {
      state = next;
    },
    settleTransforms: transforms.settle,
    store: currentStore,
    runStateTask,
  });

  const plugin: AiI18nPlugin = {
    enforce: 'pre',
    config: (_userConfig, environment) =>
      optimizeDevRuntimeDependencies(environment),

    configResolved(resolved) {
      config = resolved;
      const initialized = initializeProject(resolved, options, normalized, api);
      framework = initialized.framework;
      translationHooks = frameworkTranslationHooks(framework, autoImport);
      state = initialized.state;
      store = initialized.store;
      ready = initialized.ready.then(() => undefined);
      void ready.catch(() => undefined);
    },

    async configureServer(server) {
      devServer = server;
      await initializeDevServer(server, currentStore(), ready);
    },
    ...buildHooks,
    ...virtualModuleHooks,
    transform: {
      order: 'pre',
      filter: SOURCE_TRANSFORM_FILTER,
      handler(...args) {
        return transforms.track(handleTransformSource.apply(this, args));
      },
    },

    transformIndexHtml: {
      order: 'pre',
      handler(html, context) {
        return transforms.track(transformIndexHtml.call(this, html, context));
      },
    },

    hotUpdate: wrapHotUpdate(handleHotUpdate, {
      store: currentStore,
      scanPending: () => api.scanPending,
    }),
    [AI_I18N_PLUGIN_API]: api,
  };
  const activationPlugin: Plugin = {
    name: 'ai-i18n:activation',
    enforce: 'post',
    transform: {
      order: 'post',
      filter: ACTIVATION_TRANSFORM_FILTER,
      handler(...args) {
        return transforms.track(handleActivationTransform.apply(this, args));
      },
    },
  };
  return [plugin, activationPlugin];
}
