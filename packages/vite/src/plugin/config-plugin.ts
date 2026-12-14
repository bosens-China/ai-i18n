import path from 'node:path';
import fs from 'node:fs/promises';
import { normalizePath, type Plugin } from 'vite';
import { diagnosticMessage } from '@ai-i18n/core/diagnostics';
import { loadAiI18nConfig } from '../config/loader.js';
import { aiI18n as createPlugin } from './plugin.js';
import { aiI18nPluginApi, type AiI18nScanConfig } from './api.js';

// Skill 在加载插件前发现目标应用，双方使用相同的后缀优先级。
const configNames = ['ts', 'mts', 'cts', 'js', 'mjs', 'cjs'].map(
  (extension) => `ai-i18n.config.${extension}`,
);

async function findConfig(root: string) {
  for (const name of configNames) {
    const file = path.join(root, name);
    const stat = await fs.stat(file).catch((error) => {
      if (error.code !== 'ENOENT' && error.code !== 'ENOTDIR') throw error;
    });
    if (stat?.isFile()) return file;
  }
  throw new Error(
    diagnosticMessage(
      `[ai-i18n] 在 ${root} 未找到配置文件。请创建 ai-i18n.config.ts。`,
      `[ai-i18n] No ai-i18n config found in ${root}. Create ai-i18n.config.ts.`,
    ),
  );
}

export interface AiI18nPluginOptions {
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
              `[ai-i18n] 配置 root 与 Vite root 不一致：${loaded.root} / ${resolved.root}。`,
              `[ai-i18n] Config root does not match Vite root: ${loaded.root} / ${resolved.root}.`,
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
