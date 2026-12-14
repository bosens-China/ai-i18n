import path from 'node:path';
import fs from 'node:fs/promises';
import { createServer, type InlineConfig, type PluginOption } from 'vite';
import { diagnosticMessage } from '@ai-i18n/analyzer';
import { aiI18nPluginApi, type AiI18nScanConfig } from './plugin/api.js';
import { ensureScan } from './scan/catalog.js';
import { loadAiI18nConfig } from './config/loader.js';
import {
  analyzeModule,
  findRuntimeImportDeclarations,
  findUnboundReferences,
} from './shared/yuku-analyzer.js';

type LoadedAiI18nConfig = Awaited<ReturnType<typeof loadAiI18nConfig>>;

/** Skill 脚本入口：只转换入口依赖，不调用 Vite Build 或执行页面代码。 */
export async function scanProject(
  config: InlineConfig = {},
  entries?: readonly string[],
  selectedConfigFile?: string,
  useAdapter = true,
  preloadedConfig?: LoadedAiI18nConfig,
) {
  const inlineConfig: InlineConfig &
    AiI18nScanConfig & { __aiI18nScanLoadedConfig?: LoadedAiI18nConfig } = {
    ...config,
    __aiI18nScanConfigFile: selectedConfigFile,
    // 透传已加载的 ai-i18n 配置，供插件复用来避免扫描阶段二次打包配置文件。
    ...(preloadedConfig ? { __aiI18nScanLoadedConfig: preloadedConfig } : {}),
    plugins: [
      ...(config.plugins ?? []),
      {
        name: 'ai-i18n:scan',
        enforce: 'pre',
        config: {
          order: 'post',
          async handler(config) {
            // config hooks 先于全部 configResolved；必须在初始化存储前切换扫描模式。
            const plugins = await flattenPlugins(config.plugins ?? []);
            for (const plugin of plugins) {
              const api = aiI18nPluginApi(plugin);
              if (
                api &&
                selectedConfigFile &&
                api.configFile !== selectedConfigFile
              )
                throw new Error(
                  diagnosticMessage(
                    '[ai-i18n] Vite 注册的配置与选定配置不一致。',
                    '[ai-i18n] Vite registered a different ai-i18n config than the selected file.',
                  ),
                );
              if (api) api.scanMode = true;
            }
            // 合并配置中的数组会追加，必须先清空已有的预热/预打包入口。
            if (config.optimizeDeps) config.optimizeDeps.include = [];
            if (config.server) config.server.warmup = {};
            return {
              root: await fs.realpath(
                path.resolve(config.root ?? process.cwd()),
              ),
              server: {
                middlewareMode: true,
                watch: null,
                hmr: false,
                ws: false,
                preTransformRequests: false,
                warmup: { clientFiles: [], ssrFiles: [] },
              },
              optimizeDeps: { noDiscovery: true, include: [] },
            };
          },
        },
        transform: {
          filter: { id: /[?&]html-proxy(?:&|$)/ },
          handler(code, id) {
            if (!id.endsWith('.js')) return;
            const module = analyzeModule(code, `${id}.js`);
            if (
              findRuntimeImportDeclarations(module).length ||
              findUnboundReferences(
                module,
                new Set([
                  't',
                  'tRef',
                  'tComputed',
                  'useI18n',
                  'defineI18nMessages',
                ]),
              ).length
            ) {
              throw new Error(
                diagnosticMessage(
                  `[ai-i18n] 内联 HTML 脚本的翻译调用暂不参与源码提取，请将 ai-i18n 调用移到独立 JS/TS 模块：${id}。清单未提交。`,
                  `[ai-i18n] Inline HTML script translation calls are not extracted. Move ai-i18n calls to a separate JS/TS module: ${id}. Catalog was not committed.`,
                ),
              );
            }
          },
        },
        configResolved(resolved) {
          for (const environment of Object.values(resolved.environments)) {
            environment.optimizeDeps.noDiscovery = true;
            environment.optimizeDeps.include = [];
            environment.dev.warmup = [];
            environment.dev.preTransformRequests = false;
          }
        },
      },
    ],
  };
  const server = await createServer(inlineConfig);
  try {
    const candidates = server.config.plugins.flatMap((plugin) => {
      const api = aiI18nPluginApi(plugin);
      return api ? [api] : [];
    });
    if (candidates.length !== 1 || !candidates[0]!.scanMode) {
      throw new Error(
        diagnosticMessage(
          '[ai-i18n] 扫描需要目标应用注册且只注册一个 aiI18n() 插件。',
          '[ai-i18n] Scanning requires exactly one aiI18n() plugin in the target app.',
        ),
      );
    }
    return await ensureScan(server, candidates[0]!, entries, useAdapter);
  } finally {
    await server.close();
  }
}

async function flattenPlugins(
  options: PluginOption[],
): Promise<import('vite').Plugin[]> {
  const result: import('vite').Plugin[] = [];
  for (const option of options) {
    const plugin = await option;
    if (Array.isArray(plugin)) result.push(...(await flattenPlugins(plugin)));
    else if (plugin) result.push(plugin);
  }
  return result;
}

export async function scanConfiguredProject(
  configFile: string,
  config: InlineConfig = {},
  entries?: readonly string[],
  useAdapter = true,
) {
  const loaded = await loadAiI18nConfig(configFile, {
    command: 'serve',
    mode: config.mode ?? 'development',
  });
  return scanProject(
    {
      ...config,
      configFile:
        config.configFile ?? (await findViteConfig(loaded.configFile)),
      root: loaded.root,
    },
    entries,
    loaded.configFile,
    useAdapter,
    loaded,
  );
}

async function findViteConfig(configFile: string) {
  for (const extension of ['js', 'mjs', 'ts', 'cjs', 'mts', 'cts']) {
    const candidate = path.join(
      path.dirname(configFile),
      `vite.config.${extension}`,
    );
    if (
      await fs.stat(candidate).then(
        (stat) => stat.isFile(),
        () => false,
      )
    )
      return candidate;
  }
}
