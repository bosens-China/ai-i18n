import path from 'node:path';
import fs from 'node:fs/promises';
import { normalizePath, type HookHandler, type Plugin } from 'vite';
import { diagnosticMessage } from '@ai-i18n/core/diagnostics';
import {
  findAiI18nConfigFile,
  loadAiI18nConfig,
  type LoadedAiI18nConfig,
} from '../config/loader.js';
import { RUNTIME_PLAN_RE } from '../locale/runtime-code.js';
import { aiI18n as createPlugin, SOURCE_TRANSFORM_FILTER } from './plugin.js';
import { ACTIVATION_TRANSFORM_FILTER } from '../transform/activation-transform.js';
import {
  AI_I18N_PLUGIN_API,
  aiI18nPluginApi,
  type AiI18nPlugin,
  type AiI18nScanConfig,
} from './api.js';
import { RESOLVED_VIRTUAL_RE, VIRTUAL_RE } from './virtual-hooks.js';

async function findConfig(root: string) {
  const file = await findAiI18nConfigFile(root);
  if (file) return file;
  throw new Error(
    diagnosticMessage(
      `[ai-i18n] 在 ${root} 未找到配置文件。请创建 ai-i18n.config.ts。`,
      `[ai-i18n] No ai-i18n config found in ${root}. Create ai-i18n.config.ts.`,
    ),
  );
}

async function canReusePreloadedConfig(
  preloaded: LoadedAiI18nConfig,
  targetFile: string,
): Promise<boolean> {
  if (preloaded.configFile === targetFile) return true;
  const resolved = await fs.realpath(targetFile).catch(() => undefined);
  return resolved === preloaded.configFile;
}

function unwrapHook<H>(
  hook: H | undefined,
): HookHandler<NonNullable<H>> | undefined {
  if (!hook) return undefined;
  return (
    typeof hook === 'function'
      ? hook
      : (hook as unknown as { handler: HookHandler<NonNullable<H>> }).handler
  ) as HookHandler<NonNullable<H>>;
}

export interface AiI18nPluginOptions {
  /**
   * 显式指定 `ai-i18n.config.*` 路径（相对于 Vite root）。
   * Explicit path to `ai-i18n.config.*` (resolved against Vite root).
   * @default 自动按 ts/mts/cts/js/mjs/cjs 优先级在 Vite root 中查找 / Auto-discovered in Vite root
   */
  configFile?: string;
}

export function aiI18n(input: AiI18nPluginOptions = {}): Plugin[] {
  if (Object.keys(input).some((key) => key !== 'configFile'))
    throw new Error(
      diagnosticMessage(
        '[ai-i18n] 请将业务配置移到 ai-i18n.config.ts；aiI18n() 仅接受 configFile。',
        '[ai-i18n] Move options to ai-i18n.config.ts; aiI18n() only accepts configFile.',
      ),
    );
  if (
    input.configFile !== undefined &&
    (typeof input.configFile !== 'string' || !input.configFile.trim())
  ) {
    throw new Error(
      diagnosticMessage(
        '[ai-i18n] aiI18n({ configFile }) 中的 configFile 必须是非空文件路径字符串。',
        '[ai-i18n] "configFile" in aiI18n({ configFile }) must be a non-empty file path string.',
      ),
    );
  }

  // 保持静态 Plugin 对象数组，所有钩子与 filter 在创建时声明，仅在内部切换配置实例，避免破坏 Vite 8 filter 缓存语义。
  let current: [AiI18nPlugin, Plugin] | undefined;
  let loadedConfig: LoadedAiI18nConfig | undefined;

  const plugin: Plugin = {
    name: 'ai-i18n',
    enforce: 'pre',
    config: {
      order: 'pre',
      async handler(config, env) {
        const root = path.resolve(config.root ?? process.cwd());
        const scanConfig = config as AiI18nScanConfig;
        const selected = input.configFile ?? scanConfig.__aiI18nScanConfigFile;
        const targetFile =
          selected === undefined
            ? await findConfig(root)
            : path.resolve(root, selected);
        const preloaded = scanConfig.__aiI18nScanLoadedConfig;
        const loaded =
          preloaded && (await canReusePreloadedConfig(preloaded, targetFile))
            ? preloaded
            : await loadAiI18nConfig(targetFile, env);
        const [inner, activation] = createPlugin(loaded.options);
        aiI18nPluginApi(inner)!.configFile = loaded.configFile;
        current = [inner, activation];
        loadedConfig = loaded;
        return unwrapHook(inner.config)?.call(this, config, env);
      },
    },
    async configResolved(resolved) {
      if (!current || !loadedConfig) return;
      if ((await fs.realpath(resolved.root)) !== loadedConfig.root)
        throw new Error(
          diagnosticMessage(
            `[ai-i18n] 配置 root 与 Vite root 不一致：${loadedConfig.root} / ${resolved.root}。请在 ${loadedConfig.configFile} 中设置 root 指向 Vite root，或将配置文件移动到 Vite root 目录。`,
            `[ai-i18n] Config root does not match Vite root: ${loadedConfig.root} / ${resolved.root}. Set "root" in ${loadedConfig.configFile} to point to Vite root, or move the config file to Vite root.`,
          ),
        );
      resolved.configFileDependencies.push(
        ...loadedConfig.dependencies.map(normalizePath),
      );
      await unwrapHook(current[0].configResolved)?.call(this, resolved);
    },
    configureServer(server) {
      return unwrapHook(current?.[0].configureServer)?.call(this, server);
    },
    buildStart(options) {
      return unwrapHook(current?.[0].buildStart)?.call(this, options);
    },
    buildEnd: {
      order: 'post',
      sequential: true,
      handler(error) {
        return unwrapHook(current?.[0].buildEnd)?.call(this, error);
      },
    },
    watchChange(id, change) {
      return unwrapHook(current?.[0].watchChange)?.call(this, id, change);
    },
    renderChunk: {
      filter: { code: RUNTIME_PLAN_RE },
      handler(code, chunk, options, meta) {
        return unwrapHook(current?.[0].renderChunk)?.call(
          this,
          code,
          chunk,
          options,
          meta,
        );
      },
    },
    generateBundle: {
      order: 'post',
      handler(options, bundle, isWrite) {
        return unwrapHook(current?.[0].generateBundle)?.call(
          this,
          options,
          bundle,
          isWrite,
        );
      },
    },
    resolveId: {
      filter: { id: VIRTUAL_RE },
      handler(source, importer, options) {
        return unwrapHook(current?.[0].resolveId)?.call(
          this,
          source,
          importer,
          options,
        );
      },
    },
    load: {
      filter: { id: RESOLVED_VIRTUAL_RE },
      handler(id, options) {
        return unwrapHook(current?.[0].load)?.call(this, id, options);
      },
    },
    transform: {
      order: 'pre',
      filter: SOURCE_TRANSFORM_FILTER,
      handler(code, id, options) {
        return unwrapHook(current?.[0].transform)?.call(
          this,
          code,
          id,
          options,
        );
      },
    },
    transformIndexHtml: {
      order: 'pre',
      handler(html, context) {
        return unwrapHook(current?.[0].transformIndexHtml)?.call(
          this,
          html,
          context,
        );
      },
    },
    hotUpdate(context) {
      return unwrapHook(current?.[0].hotUpdate)?.call(this, context);
    },
  };
  const activationPlugin: Plugin = {
    name: 'ai-i18n:activation',
    enforce: 'post',
    transform: {
      order: 'post',
      filter: ACTIVATION_TRANSFORM_FILTER,
      handler(code, id, options) {
        return unwrapHook(current?.[1].transform)?.call(
          this,
          code,
          id,
          options,
        );
      },
    },
  };
  Object.defineProperty(plugin, AI_I18N_PLUGIN_API, {
    enumerable: false,
    configurable: false,
    get() {
      return current ? aiI18nPluginApi(current[0]) : undefined;
    },
  });
  return [plugin, activationPlugin];
}
