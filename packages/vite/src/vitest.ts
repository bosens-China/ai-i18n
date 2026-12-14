import path from 'node:path';
import { normalizePath, type ConfigEnv, type Plugin } from 'vite';
import {
  extractFrameworkSource,
  frameworkAutoImports,
  resolveFramework,
  SOURCE_RE,
  type AiI18nFramework,
} from './framework/framework.js';
import { findAiI18nConfigFile, loadAiI18nConfig } from './config/loader.js';
import type { AiI18nOptions } from './config/options.js';
import { normalizeOptions } from './config/normalize.js';
import { shouldIgnoreSource } from './transform/source-utils.js';
import {
  assertDirectDefineI18nMessagesCalls,
  sourceRegistration,
  transformDefineI18nMessages,
} from './transform/source-registration.js';
import type { NormalizedAiI18nOptions } from './state/project-state.js';
import {
  AI_I18N_VIRTUAL_MODULE_ID,
  analyzeModule,
  findDefineI18nMessagesCalls,
  findUnboundReferences,
} from './shared/yuku-analyzer.js';

const TEST_RUNTIME_ID = '\0virtual:ai-i18n:vitest';
const VITEST_VIRTUAL_RE = /^virtual:ai-i18n$/;
const VITEST_RESOLVED_RE = /^\0virtual:ai-i18n:vitest$/;
const VITEST_TRANSFORM_FILTER = {
  id: {
    include: SOURCE_RE,
    exclude: [/[/\\]node_modules[/\\]/, /[?&]html-proxy(?:&|$)/],
  },
};

type VitestRuntimeConfig = Pick<
  AiI18nOptions,
  | 'sourceLang'
  | 'defaultLang'
  | 'locales'
  | 'framework'
  | 'persist'
  | 'autoImport'
>;

export interface AiI18nVitestOptions extends VitestRuntimeConfig {
  /**
   * 显式指定 `ai-i18n.config.*` 路径（相对于 Vite root）；省略时自动发现，未找到则回退默认配置。
   * Explicit path to `ai-i18n.config.*` (resolved against Vite root); auto-discovered when omitted, falling back to defaults if absent.
   */
  configFile?: string;
}

function pickVitestOptions(
  source: Partial<AiI18nOptions>,
): VitestRuntimeConfig {
  const picked: VitestRuntimeConfig = {};
  if (source.sourceLang !== undefined) picked.sourceLang = source.sourceLang;
  if (source.defaultLang !== undefined) picked.defaultLang = source.defaultLang;
  if (source.locales !== undefined) picked.locales = source.locales;
  if (source.framework !== undefined) picked.framework = source.framework;
  if (source.persist !== undefined) picked.persist = source.persist;
  if (source.autoImport !== undefined) picked.autoImport = source.autoImport;
  return picked;
}

export function aiI18nVitest(options: AiI18nVitestOptions = {}): Plugin {
  const inlineOverrides = pickVitestOptions(options);
  let effectiveOptions: VitestRuntimeConfig = { ...inlineOverrides };
  let normalized: NormalizedAiI18nOptions | undefined;
  let framework: AiI18nFramework = effectiveOptions.framework ?? 'vanilla';
  let loadedDependencies: string[] = [];
  let configLoaded = false;
  let configRoot: string | undefined;

  // 若显式传入 configFile 则必须存在；否则按默认优先级自动发现，找不到时静默回退默认配置。
  async function loadExternalConfig(root: string, env: ConfigEnv) {
    const selected =
      options.configFile !== undefined
        ? path.resolve(root, options.configFile)
        : await findAiI18nConfigFile(root);
    if (!selected) {
      effectiveOptions = { ...inlineOverrides };
      loadedDependencies = [];
    } else {
      const loaded = await loadAiI18nConfig(selected, env);
      effectiveOptions = {
        ...pickVitestOptions(loaded.options),
        ...inlineOverrides,
      };
      loadedDependencies = loaded.dependencies;
    }
    normalized = normalizeOptions(effectiveOptions);
    framework = effectiveOptions.framework ?? framework;
    configLoaded = true;
  }

  return {
    name: 'ai-i18n:vitest',
    enforce: 'pre',
    async config(userConfig, env) {
      const root = path.resolve(userConfig.root ?? process.cwd());
      configRoot = userConfig.root ? root : undefined;
      await loadExternalConfig(root, env);
    },
    async configResolved(config) {
      if (!configLoaded && (config.root || options.configFile !== undefined)) {
        const root = path.resolve(config.root ?? process.cwd());
        await loadExternalConfig(root, {
          command: config.command ?? 'serve',
          mode: config.mode ?? 'test',
        });
      }
      if (loadedDependencies.length && config.configFileDependencies) {
        config.configFileDependencies.push(
          ...loadedDependencies.map(normalizePath),
        );
      }
      normalized ??= normalizeOptions(effectiveOptions);
      // Vitest 4 原生使用 Oxc 编译 JSX，可能没有 @vitejs/plugin-react；无插件时回退最近 package.json 识别框架。
      framework = resolveFramework(
        config.plugins,
        effectiveOptions.framework,
        config.root ?? configRoot,
      );
    },
    resolveId: {
      filter: { id: VITEST_VIRTUAL_RE },
      handler(id) {
        if (id === AI_I18N_VIRTUAL_MODULE_ID) return TEST_RUNTIME_ID;
      },
    },
    load: {
      filter: { id: VITEST_RESOLVED_RE },
      handler(id) {
        if (id !== TEST_RUNTIME_ID) return;
        normalized ??= normalizeOptions(effectiveOptions);
        return vitestRuntimeCode(normalized, framework);
      },
    },
    transform: {
      order: 'pre',
      filter: VITEST_TRANSFORM_FILTER,
      async handler(code, id) {
        if (!SOURCE_RE.test(id) || shouldIgnoreSource(id)) return null;
        const autoImport = effectiveOptions.autoImport ?? false;
        const extraction = await extractFrameworkSource(
          code,
          id,
          framework,
          autoImport,
        );
        if (extraction === null) return null;
        const module = analyzeModule(
          extraction?.analysisCode ?? code,
          id.split('?')[0] ?? id,
          undefined,
          extraction?.analysisLang,
        );
        assertDirectDefineI18nMessagesCalls(module);
        const calls =
          extraction?.macroCalls ?? findDefineI18nMessagesCalls(module);
        const supported = frameworkAutoImports(framework);
        const autoImportModule =
          !autoImport || extraction?.autoImportCode === undefined
            ? module
            : analyzeModule(
                extraction.autoImportCode,
                `${id.split('?')[0] ?? id}?auto-import`,
                undefined,
                extraction.autoImportLang,
              );
        const unbound = autoImport
          ? new Set(findUnboundReferences(autoImportModule, new Set(supported)))
          : new Set<string>();
        const autoImports = autoImport
          ? supported.filter((name) => unbound.has(name))
          : [];
        const templateImports = [
          ...(extraction?.templateImports ?? []),
          ...(autoImport
            ? (extraction?.templateAutoImportCandidates ?? [])
            : []),
        ];
        if (!autoImport && !templateImports.length) {
          return transformDefineI18nMessages(code, id, calls);
        }
        if (!autoImports.length && !templateImports.length && !calls.length) {
          return null;
        }
        return sourceRegistration({
          code,
          id,
          moduleId: '',
          registerPrefix: '',
          module,
          ...(extraction?.registration
            ? { registration: extraction.registration }
            : {}),
          ...(extraction?.templateRegistration
            ? { templateRegistration: extraction.templateRegistration }
            : {}),
          autoImports,
          templateImports,
          needsRegistration: false,
          macroCalls: calls,
        });
      },
    },
  };
}

function vitestRuntimeCode(
  options: NormalizedAiI18nOptions,
  framework: AiI18nFramework,
): string {
  const adapter =
    framework === 'vue'
      ? `import { createVueI18nAdapter } from '@ai-i18n/vite/vue';`
      : framework === 'react'
        ? `import { createReactI18n } from '@ai-i18n/vite/react';`
        : '';
  const publicApi =
    framework === 'vue'
      ? `export const { t, useI18n, tRef, i18nComputed, tComputed } = createVueI18nAdapter(runtime);`
      : framework === 'react'
        ? `export const t = runtime.t;
export const useI18n = createReactI18n(runtime);`
        : `export const t = runtime.t;`;
  return `
import { createI18nRuntime } from '@ai-i18n/vite/runtime';
${adapter}
const runtime = createI18nRuntime(${JSON.stringify(options)});
${publicApi}
export const setLang = runtime.setLang;
export const getLang = runtime.getLang;
export const getLangs = runtime.getLangs;
export const getLangLoadState = runtime.getLangLoadState;
export const subscribe = runtime.subscribe;
`;
}
