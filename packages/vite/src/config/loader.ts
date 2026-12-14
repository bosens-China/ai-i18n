import fs from 'node:fs/promises';
import path from 'node:path';
import { loadConfigFromFile, type ConfigEnv } from 'vite';
import { diagnosticMessage } from '@ai-i18n/core/diagnostics';
import type { AiI18nOptions } from './options.js';
import { normalizeOptions, rejectRemovedOptions } from './normalize.js';

// Skill、Vite 插件与 Vitest 插件共用同一后缀发现顺序。
export const AI_I18N_CONFIG_NAMES = [
  'ts',
  'mts',
  'cts',
  'js',
  'mjs',
  'cjs',
].map((extension) => `ai-i18n.config.${extension}`);

/** 按固定后缀优先级在指定目录下查找 ai-i18n.config.*；不存在时返回 undefined。 */
export async function findAiI18nConfigFile(
  root: string,
): Promise<string | undefined> {
  for (const name of AI_I18N_CONFIG_NAMES) {
    const file = path.join(root, name);
    const stat = await fs.stat(file).catch((error: NodeJS.ErrnoException) => {
      if (error.code !== 'ENOENT' && error.code !== 'ENOTDIR') throw error;
    });
    if (stat?.isFile()) return file;
  }
  return undefined;
}

export interface AiI18nConfig extends AiI18nOptions {
  /**
   * 应用的 Vite root 路径，相对于本配置文件解析。
   * Vite root directory of the application, resolved relative to this config file.
   * @default '.'
   */
  root?: string;
}
export type AiI18nConfigExport =
  AiI18nConfig | ((env: ConfigEnv) => AiI18nConfig | Promise<AiI18nConfig>);
export function defineConfig(config: AiI18nConfigExport): AiI18nConfigExport {
  return config;
}

/** 逐项校验配置文件顶层字段，精确定位出错字段名或数组索引。 */
function validateConfigValue(
  value: unknown,
  configFile: string,
): asserts value is AiI18nConfig {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error(
      diagnosticMessage(
        `[ai-i18n] 配置文件 ${configFile} 必须默认导出配置对象（例如 export default defineConfig({ ... })）。`,
        `[ai-i18n] Config file ${configFile} must default-export a config object (e.g. export default defineConfig({ ... })).`,
      ),
    );
  }
  const config = value as Record<string, unknown>;
  if (
    config.sourceLang !== undefined &&
    typeof config.sourceLang !== 'string'
  ) {
    throw new Error(
      diagnosticMessage(
        '[ai-i18n] 配置项 sourceLang 必须是字符串。',
        '[ai-i18n] Config option "sourceLang" must be a string.',
      ),
    );
  }
  if (
    config.defaultLang !== undefined &&
    typeof config.defaultLang !== 'string'
  ) {
    throw new Error(
      diagnosticMessage(
        '[ai-i18n] 配置项 defaultLang 必须是字符串。',
        '[ai-i18n] Config option "defaultLang" must be a string.',
      ),
    );
  }
  if (config.locales !== undefined) {
    if (!Array.isArray(config.locales)) {
      throw new Error(
        diagnosticMessage(
          '[ai-i18n] 配置项 locales 必须是语言选项数组。',
          '[ai-i18n] Config option "locales" must be an array of locale options.',
        ),
      );
    }
    for (let index = 0; index < config.locales.length; index++) {
      const locale = config.locales[index] as Record<string, unknown> | null;
      if (!locale || typeof locale !== 'object' || Array.isArray(locale)) {
        throw new Error(
          diagnosticMessage(
            `[ai-i18n] 配置项 locales[${index}] 必须是包含 value 与 label 字符串的对象。`,
            `[ai-i18n] Config option "locales[${index}]" must be an object with string "value" and "label".`,
          ),
        );
      }
      if (typeof locale.value !== 'string') {
        throw new Error(
          diagnosticMessage(
            `[ai-i18n] 配置项 locales[${index}].value 必须是字符串。`,
            `[ai-i18n] Config option "locales[${index}].value" must be a string.`,
          ),
        );
      }
      if (typeof locale.label !== 'string') {
        throw new Error(
          diagnosticMessage(
            `[ai-i18n] 配置项 locales[${index}].label 必须是字符串。`,
            `[ai-i18n] Config option "locales[${index}].label" must be a string.`,
          ),
        );
      }
    }
  }
  if (config.loading !== undefined) {
    if (
      !config.loading ||
      typeof config.loading !== 'object' ||
      Array.isArray(config.loading)
    ) {
      throw new Error(
        diagnosticMessage(
          '[ai-i18n] 配置项 loading 必须是对象。',
          '[ai-i18n] Config option "loading" must be an object.',
        ),
      );
    }
    const loading = config.loading as Record<string, unknown>;
    for (const key of ['preload', 'prefetch'] as const) {
      const list = loading[key];
      if (list === undefined) continue;
      if (!Array.isArray(list)) {
        throw new Error(
          diagnosticMessage(
            `[ai-i18n] 配置项 loading.${key} 必须是字符串数组。`,
            `[ai-i18n] Config option "loading.${key}" must be an array of strings.`,
          ),
        );
      }
      for (let index = 0; index < list.length; index++) {
        if (typeof list[index] !== 'string') {
          throw new Error(
            diagnosticMessage(
              `[ai-i18n] 配置项 loading.${key}[${index}] 必须是字符串。`,
              `[ai-i18n] Config option "loading.${key}[${index}]" must be a string.`,
            ),
          );
        }
      }
    }
  }
  for (const field of ['root', 'directory'] as const) {
    const item = config[field];
    if (item !== undefined && (typeof item !== 'string' || !item.trim())) {
      throw new Error(
        diagnosticMessage(
          `[ai-i18n] 配置项 ${field} 必须是非空字符串。`,
          `[ai-i18n] Config option "${field}" must be a non-empty string.`,
        ),
      );
    }
  }
  if (
    config.dts !== undefined &&
    config.dts !== false &&
    (typeof config.dts !== 'string' || !config.dts.trim())
  ) {
    throw new Error(
      diagnosticMessage(
        '[ai-i18n] 配置项 dts 必须是非空字符串或 false。',
        '[ai-i18n] Config option "dts" must be a non-empty string or false.',
      ),
    );
  }
}

/** 只加载明确选定的配置，不执行 vite.config。 */
export async function loadAiI18nConfig(
  configFile: string,
  env: ConfigEnv = { command: 'serve', mode: 'development' },
) {
  const file = await fs.realpath(configFile).catch(() => {
    throw new Error(
      diagnosticMessage(
        `[ai-i18n] 找不到配置文件：${configFile}。请创建 ai-i18n.config.ts。`,
        `[ai-i18n] Config file not found: ${configFile}. Create ai-i18n.config.ts.`,
      ),
    );
  });
  const base = path.dirname(file);
  const loaded = await loadConfigFromFile(env, file, base, 'silent');
  const value: unknown = loaded?.config;
  validateConfigValue(value, file);
  rejectRemovedOptions(value);
  const normalized = normalizeOptions(value);
  const root = await fs.realpath(path.resolve(base, value.root ?? '.'));
  const options: AiI18nOptions = {
    ...value,
    sourceLang: normalized.sourceLang,
    locales: normalized.locales,
    directory: path.resolve(base, value.directory ?? 'i18n'),
    dts:
      value.dts === false
        ? false
        : path.resolve(base, value.dts ?? 'src/ai-i18n.d.ts'),
  };
  return {
    configFile: file,
    root,
    options,
    dependencies: [...new Set([file, ...(loaded?.dependencies ?? [])])],
  };
}

export type LoadedAiI18nConfig = Awaited<ReturnType<typeof loadAiI18nConfig>>;
