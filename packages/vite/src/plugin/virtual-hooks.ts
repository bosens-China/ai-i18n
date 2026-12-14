import type { Plugin, ResolvedConfig } from 'vite';
import type { AiI18nOptions } from '../config/options.js';
import type { NormalizedAiI18nOptions } from '../state/project-state.js';
import type { ProjectState } from '../state/project-state.js';
import type { FileStore } from '../store/file-store.js';
import type { AiI18nFramework } from '../framework/framework.js';
import type { DevStateTaskRunner } from '../state/dev-state-queue.js';
import {
  localeFromRequest,
  RESOLVED_LOCALE_PREFIX,
  resolvedLocaleRequestId,
} from '../locale/loading.js';
import { loadLocaleModule } from '../locale/module-loader.js';
import { loadRegistration } from '../transform/registration-loader.js';
import { ssrWarningMessage } from '../shared/ssr-warning.js';
import { runtimeCode, runtimeStubCode } from '../transform/virtual-modules.js';
import { AI_I18N_VIRTUAL_MODULE_ID } from '../shared/yuku-analyzer.js';

const RESOLVED_RUNTIME_ID = `\0${AI_I18N_VIRTUAL_MODULE_ID}`;
const INTERNAL_RUNTIME_ID = `${AI_I18N_VIRTUAL_MODULE_ID}/internal`;
export const REGISTER_PREFIX = `${AI_I18N_VIRTUAL_MODULE_ID}/register?module=`;
export const RESOLVED_REGISTER_PREFIX = `\0${REGISTER_PREFIX}`;
const VIRTUAL_RE =
  /^(?:virtual:ai-i18n(?:\/internal|\/register\?module=.+|\/locale\/[^?]+)?|.*\/@ai-i18n\/locale\/[^?]+\.js(?:\?.*)?)$/;
const RESOLVED_VIRTUAL_RE =
  /^\0virtual:ai-i18n(?:\/register\?module=.+|\/locale\/[^?]+)?$/;

interface CreateVirtualModuleHooksOptions {
  normalized: NormalizedAiI18nOptions;
  splitChunk?: AiI18nOptions['splitChunk'];
  config(): ResolvedConfig | undefined;
  framework(): AiI18nFramework;
  ready(): Promise<void>;
  state(): ProjectState;
  store(): FileStore;
  runStateTask: DevStateTaskRunner;
  warnSsrOnce(warn: () => void): void;
}

export function createVirtualModuleHooks(
  options: CreateVirtualModuleHooksOptions,
): Pick<Plugin, 'resolveId' | 'load'> {
  return {
    resolveId: {
      filter: { id: VIRTUAL_RE },
      handler(id) {
        if (id === INTERNAL_RUNTIME_ID) return RESOLVED_RUNTIME_ID;
        if (id === AI_I18N_VIRTUAL_MODULE_ID) return RESOLVED_RUNTIME_ID;
        if (id.startsWith(REGISTER_PREFIX)) return `\0${id}`;
        const locale = localeFromRequest(id);
        if (
          locale &&
          options.normalized.locales.some(
            (candidate) =>
              candidate.value === locale &&
              locale !== options.normalized.sourceLang,
          )
        ) {
          return resolvedLocaleRequestId(id, locale);
        }
      },
    },

    load: {
      filter: { id: RESOLVED_VIRTUAL_RE },
      async handler(id, loadOptions) {
        const config = options.config();
        const framework = options.framework();
        if (loadOptions?.ssr || this.environment.name !== 'client') {
          options.warnSsrOnce(() => this.warn(ssrWarningMessage('injection')));
          if (id === RESOLVED_RUNTIME_ID) return runtimeStubCode(framework);
          return id.startsWith(RESOLVED_LOCALE_PREFIX)
            ? 'export default {};'
            : 'export {};';
        }
        if (id === RESOLVED_RUNTIME_ID) {
          return runtimeCode(
            options.normalized,
            framework,
            config?.command === 'build',
            config?.base,
          );
        }
        await options.ready();
        const localeModule = loadLocaleModule(id, options.state());
        if (localeModule !== undefined) return localeModule;
        const moduleId = decodeURIComponent(
          id.slice(RESOLVED_REGISTER_PREFIX.length),
        );
        if (config?.command === 'build') {
          // splitChunk === false 时所有译文都在 common，无需为单模块注入顶层 await 激活调用。
          if (options.splitChunk === false) return 'export {};';
          return `import { __activateModule } from "virtual:ai-i18n/internal"; await __activateModule(${JSON.stringify(moduleId)});`;
        }
        return loadRegistration(this, {
          moduleId,
          build: false,
          project: options.state(),
          store: options.store(),
          ...(options.normalized.loading
            ? { locale: options.normalized.sourceLang }
            : {}),
          runStateTask: options.runStateTask,
        });
      },
    },
  };
}
