import type { Plugin } from 'vite';
import type { DevStateTaskRunner } from '../state/dev-state-queue.js';
import type { FileStore } from '../store/file-store.js';
import type {
  NormalizedAiI18nOptions,
  ProjectState,
} from '../state/project-state.js';
import type { AiI18nOptions } from '../config/options.js';
import type { LoadedAiI18nConfig } from '../config/loader.js';
import type { TranslationAdapter } from '../store/translation-adapter.js';

export const AI_I18N_PLUGIN_API = Symbol.for('ai-i18n.vite.plugin-api');

/** 扫描把选定的配置（及已预加载结果）传给使用默认发现规则的 Vite 插件。 */
export type AiI18nScanConfig = {
  __aiI18nScanConfigFile?: string;
  __aiI18nScanLoadedConfig?: LoadedAiI18nConfig;
};

export interface AiI18nPluginApi {
  adapter?: TranslationAdapter;
  configFile?: string;
  /** Skill 扫描在配置解析前启用；不属于应用配置。 */
  scanMode: boolean;
  scanning?: boolean;
  scanned?: boolean;
  scanPending?: Promise<unknown> | undefined;
  readonly options: NormalizedAiI18nOptions;
  ready(): Promise<void>;
  state(): ProjectState;
  replaceState(state: ProjectState): void;
  settleTransforms(task?: () => void): Promise<void>;
  store(): FileStore;
  runStateTask: DevStateTaskRunner;
}

export type AiI18nPlugin = Plugin & {
  [AI_I18N_PLUGIN_API]: AiI18nPluginApi;
};

export function createPluginApi(
  options: AiI18nOptions,
  normalized: NormalizedAiI18nOptions,
  lifecycle: Omit<AiI18nPluginApi, 'scanMode' | 'options'>,
): AiI18nPluginApi {
  return {
    ...(options.adapter ? { adapter: options.adapter } : {}),
    scanMode: false,
    options: normalized,
    ...lifecycle,
  };
}

export function aiI18nPluginApi(plugin: Plugin): AiI18nPluginApi | undefined {
  return (plugin as Partial<AiI18nPlugin>)[AI_I18N_PLUGIN_API];
}

/** 切换扫描状态前等在途转换结束，避免旧任务把结果写回已替换的 Analyzer。 */
export function trackPluginTransforms() {
  const pending = new Set<Promise<unknown>>();
  return {
    track<T>(task: T | Promise<T>): Promise<T> {
      const result = Promise.resolve(task);
      pending.add(result);
      void result.finally(() => pending.delete(result)).catch(() => undefined);
      return result;
    },
    async settle(task?: () => void) {
      while (pending.size) await Promise.allSettled([...pending]);
      task?.();
    },
  };
}
