import path from 'node:path';
import fs from 'node:fs/promises';
import { normalizePath, type Plugin } from 'vite';
import { diagnosticMessage } from '@ai-i18n/core/diagnostics';
import { findAiI18nConfigFile, loadAiI18nConfig } from '../config/loader.js';
import { aiI18n as createPlugin } from './plugin.js';
import { aiI18nPluginApi, type AiI18nScanConfig } from './api.js';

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

export interface AiI18nPluginOptions {
  /**
   * 显式指定 `ai-i18n.config.*` 路径（相对于 Vite root）。
   * Explicit path to `ai-i18n.config.*` (resolved against Vite root).
   * @default 自动按 ts/mts/cts/js/mjs/cjs 优先级在 Vite root 中查找 / Auto-discovered in Vite root
   */
  configFile?: string;
}

export function aiI18n(input: AiI18nPluginOptions = {}): Plugin {
  if (Object.keys(input).some((key) => key !== 'configFile'))
    throw new Error(
      diagnosticMessage(
        '[ai-i18n] 请将业务配置移到 ai-i18n.config.ts；aiI18n() 仅接受 configFile。',
        '[ai-i18n] Move options to ai-i18n.config.ts; aiI18n() only accepts configFile.',
      ),
    );
  const configure: Plugin['config'] = {
    order: 'pre',
    async handler(config, env) {
      const root = path.resolve(config.root ?? process.cwd());
      const selected =
        input.configFile ?? (config as AiI18nScanConfig).__aiI18nScanConfigFile;
      const loaded = await loadAiI18nConfig(
        selected === undefined
          ? await findConfig(root)
          : path.resolve(root, selected),
        env,
      );
      const inner = createPlugin(loaded.options);
      aiI18nPluginApi(inner)!.configFile = loaded.configFile;
      // 在 config 阶段安装实际 hooks，保留加载入口以支持同实例重启。
      Object.assign(plugin, inner, { config: configure });
      plugin.configResolved = async function (resolved) {
        if ((await fs.realpath(resolved.root)) !== loaded.root)
          throw new Error(
            diagnosticMessage(
              `[ai-i18n] 配置 root 与 Vite root 不一致：${loaded.root} / ${resolved.root}。请在 ${loaded.configFile} 中设置 root 指向 Vite root，或将配置文件移动到 Vite root 目录。`,
              `[ai-i18n] Config root does not match Vite root: ${loaded.root} / ${resolved.root}. Set "root" in ${loaded.configFile} to point to Vite root, or move the config file to Vite root.`,
            ),
          );
        resolved.configFileDependencies.push(
          ...loaded.dependencies.map(normalizePath),
        );
        if (typeof inner.configResolved === 'function')
          await inner.configResolved.call(this, resolved);
      };
      if (typeof inner.config === 'function')
        return inner.config.call(this, config, env);
    },
  };
  const plugin: Plugin = { name: 'ai-i18n', enforce: 'pre', config: configure };
  return plugin;
}
