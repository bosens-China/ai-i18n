import fs from 'node:fs/promises';
import path from 'node:path';
import { loadConfigFromFile, type ConfigEnv } from 'vite';
import { diagnosticMessage } from '@ai-i18n/core/diagnostics';
import { html as validateHtmlOptions } from '../html/options.js';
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
/**
 * 定义 `ai-i18n.config.*` 配置；推荐从 `@ai-i18n/vite/config` 导入以避免加载完整插件依赖。
 * Define an `ai-i18n.config.*` configuration; prefer importing from `@ai-i18n/vite/config` to avoid loading full plugin dependencies.
 */
export function defineConfig(config: AiI18nConfigExport): AiI18nConfigExport {
  return config;
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value));
}

function assertConfig(
  condition: boolean,
  zh: string,
  en: string,
): asserts condition {
  if (!condition) {
    throw new Error(diagnosticMessage(`[ai-i18n] ${zh}`, `[ai-i18n] ${en}`));
  }
}

/** 校验配置文件独有顶层字段；语言/持久化/加载与 HTML 选项分别委托 normalizeOptions 与 html() 单一权威校验。 */
function validateConfigValue(
  value: unknown,
  configFile: string,
): asserts value is AiI18nConfig {
  if (!isPlainRecord(value)) {
    throw new Error(
      diagnosticMessage(
        `[ai-i18n] 配置文件 ${configFile} 必须默认导出配置对象（例如 export default defineConfig({ ... })）。`,
        `[ai-i18n] Config file ${configFile} must default-export a config object (e.g. export default defineConfig({ ... })).`,
      ),
    );
  }
  const config = value;
  for (const field of ['root', 'directory'] as const) {
    const item = config[field];
    assertConfig(
      item === undefined || (typeof item === 'string' && Boolean(item.trim())),
      `配置项 ${field} 必须是非空字符串。`,
      `Config option "${field}" must be a non-empty string.`,
    );
  }
  assertConfig(
    config.dts === undefined ||
      config.dts === false ||
      (typeof config.dts === 'string' && Boolean(config.dts.trim())),
    '配置项 dts 必须是非空字符串或 false。',
    'Config option "dts" must be a non-empty string or false.',
  );
  assertConfig(
    config.framework === undefined ||
      config.framework === 'vanilla' ||
      config.framework === 'vue' ||
      config.framework === 'react',
    '配置项 framework 必须是“vanilla”、“vue”或“react”。',
    'Config option "framework" must be "vanilla", "vue", or "react".',
  );
  for (const field of ['autoImport', 'failOnMissingTranslations'] as const) {
    assertConfig(
      config[field] === undefined || typeof config[field] === 'boolean',
      `配置项 ${field} 必须是布尔值。`,
      `Config option "${field}" must be a boolean.`,
    );
  }
  assertConfig(
    config.splitChunk === undefined ||
      config.splitChunk === false ||
      typeof config.splitChunk === 'function',
    '配置项 splitChunk 必须是 false 或函数。',
    'Config option "splitChunk" must be false or a function.',
  );
  for (const field of ['adapter', 'transformLocale'] as const) {
    assertConfig(
      config[field] === undefined || typeof config[field] === 'function',
      `配置项 ${field} 必须是函数。`,
      `Config option "${field}" must be a function.`,
    );
  }
  if (config.diagnostics !== undefined) {
    assertConfig(
      isPlainRecord(config.diagnostics),
      '配置项 diagnostics 必须是对象。',
      'Config option "diagnostics" must be an object.',
    );
    assertConfig(
      config.diagnostics.buildSummary === undefined ||
        typeof config.diagnostics.buildSummary === 'boolean',
      '配置项 diagnostics.buildSummary 必须是布尔值。',
      'Config option "diagnostics.buildSummary" must be a boolean.',
    );
  }
  if (config.html !== undefined && typeof config.html !== 'boolean') {
    validateHtmlOptions(config.html as never);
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
  const resolvedRootPath = path.resolve(base, value.root ?? '.');
  const root = await fs.realpath(resolvedRootPath).catch(() => {
    throw new Error(
      diagnosticMessage(
        `[ai-i18n] 配置项 root 指向的目录不存在：${resolvedRootPath}。请检查 ${file} 中的 root 设置。`,
        `[ai-i18n] Config option "root" does not exist: ${resolvedRootPath}. Check the "root" setting in ${file}.`,
      ),
    );
  });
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
