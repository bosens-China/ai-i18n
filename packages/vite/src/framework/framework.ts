import fs from 'node:fs';
import path from 'node:path';
import {
  diagnosticMessage,
  type TranslationRuntimeApi,
} from '@ai-i18n/analyzer';
import { analyzeVueSource } from '@ai-i18n/analyzer/vue';
import type { Plugin } from 'vite';
import type {
  SourceExtraction,
  TranslationHookBinding,
} from '../shared/extractor.js';
import { FRAMEWORK_AUTO_IMPORTS, type AiI18nFramework } from './dts.js';
import { AI_I18N_VIRTUAL_MODULE_ID } from '../shared/yuku-analyzer.js';

export type { AiI18nFramework } from './dts.js';
export { writeFrameworkTypes } from './dts.js';

export const SOURCE_RE = /\.(?:js|mjs|ts|mts|jsx|tsx|vue)(?:\?.*)?$/;
const PLAIN_SOURCE_RE = /\.(?:js|mjs|ts|mts)$/;
const JSX_SOURCE_RE = /\.[jt]sx$/;
const TRANSLATION_AUTO_IMPORTS = {
  vanilla: new Set<TranslationRuntimeApi>(['t']),
  vue: new Set<TranslationRuntimeApi>(['t', 'tRef', 'tComputed']),
  react: new Set<TranslationRuntimeApi>(['t']),
} satisfies Record<AiI18nFramework, ReadonlySet<TranslationRuntimeApi>>;

const DEPENDENCY_SECTIONS = [
  'dependencies',
  'devDependencies',
  'peerDependencies',
] as const;

function hasDependency(pkg: Record<string, unknown>, name: string): boolean {
  return DEPENDENCY_SECTIONS.some((section) => {
    const record = pkg[section];
    return Boolean(
      record && typeof record === 'object' && Object.hasOwn(record, name),
    );
  });
}

/** 从 Vite root 向上查找最近的 package.json，在无框架插件时兜底识别 React 或 Vue。 */
export function detectFrameworkFromPackageJson(root: string): AiI18nFramework {
  let current = path.resolve(root);
  while (true) {
    const manifestPath = path.join(current, 'package.json');
    if (fs.existsSync(manifestPath)) {
      try {
        const parsed = JSON.parse(
          fs.readFileSync(manifestPath, 'utf8'),
        ) as unknown;
        if (parsed && typeof parsed === 'object') {
          const pkg = parsed as Record<string, unknown>;
          const hasReact = hasDependency(pkg, 'react');
          const hasVue = hasDependency(pkg, 'vue');
          if (hasReact && !hasVue) return 'react';
          if (hasVue && !hasReact) return 'vue';
        }
      } catch {
        // 忽略损坏的 package.json，安全回退 vanilla。
      }
      return 'vanilla';
    }
    const parent = path.dirname(current);
    if (parent === current) break;
    current = parent;
  }
  return 'vanilla';
}

export function resolveFramework(
  plugins: readonly Plugin[],
  configured?: AiI18nFramework,
  packageJsonRoot?: string,
): AiI18nFramework {
  if (
    configured !== undefined &&
    configured !== 'vanilla' &&
    configured !== 'vue' &&
    configured !== 'react'
  ) {
    throw new TypeError(
      diagnosticMessage(
        '[ai-i18n] framework 必须是“vanilla”、“vue”或“react”。',
        '[ai-i18n] framework must be "vanilla", "vue", or "react".',
      ),
    );
  }
  // configResolved 提供最终插件名，避免要求用户重复声明宿主框架。
  const names = plugins.map((plugin) => plugin.name);
  const hasVue = names.some(
    (name) => name === 'vite:vue' || name === 'vite:vue-jsx',
  );
  const hasReact = names.some((name) => name.startsWith('vite:react'));

  if (hasVue && hasReact) {
    throw new Error(
      diagnosticMessage(
        '[ai-i18n] 同一次构建不能同时使用 Vue 和 React 的 Vite 插件。',
        '[ai-i18n] Vue and React Vite plugins cannot be used in the same build.',
      ),
    );
  }

  const detected: AiI18nFramework = hasVue
    ? 'vue'
    : hasReact
      ? 'react'
      : packageJsonRoot
        ? detectFrameworkFromPackageJson(packageJsonRoot)
        : 'vanilla';
  return configured ?? detected;
}

export function frameworkAutoImports(
  framework: AiI18nFramework,
): readonly string[] {
  return FRAMEWORK_AUTO_IMPORTS[framework];
}

export function frameworkTranslationAutoImports(
  framework: AiI18nFramework,
): ReadonlySet<TranslationRuntimeApi> {
  return TRANSLATION_AUTO_IMPORTS[framework];
}

export function frameworkTranslationHooks(
  framework: AiI18nFramework,
  autoImport: boolean,
): readonly TranslationHookBinding[] {
  return framework === 'vanilla'
    ? []
    : [
        {
          module: AI_I18N_VIRTUAL_MODULE_ID,
          hook: 'useI18n',
          property: 't',
          autoImport,
        },
      ];
}

export async function extractFrameworkSource(
  source: string,
  id: string,
  framework: AiI18nFramework,
  autoImport = true,
): Promise<SourceExtraction | null | undefined> {
  const filename = id.split('?')[0]!;
  if (!supportsSource(filename, framework)) return null;
  if (!filename.endsWith('.vue')) return undefined;

  // Vue 的 Node 入口会注册宿主 TypeScript，支持解析宏中引用的外部类型。
  const { compileScript, compileTemplate, parse } =
    await import('vue/compiler-sfc');
  const analysis = analyzeVueSource(
    source,
    id,
    {
      parse,
      compileScript,
      compileTemplate,
    },
    { autoImport },
  );
  return {
    analysisCode: analysis.code,
    analysisLang: analysis.lang,
    autoImportCode: analysis.autoImportCode,
    autoImportLang: analysis.autoImportLang,
    hoistedAutoImportCandidates: analysis.hoistedAutoImportCandidates,
    runtimeImports: analysis.runtimeImports,
    mapLocation: analysis.mapLocation,
    registration: analysis.registration,
    templateRegistration: analysis.templateRegistration,
    macroCalls: analysis.macroCalls,
    templateAutoImportCandidates: analysis.templateAutoImportCandidates,
    templateImports: analysis.templateImports,
  };
}

function supportsSource(filename: string, framework: AiI18nFramework): boolean {
  if (PLAIN_SOURCE_RE.test(filename)) return true;
  if (framework === 'vanilla') return false;
  if (JSX_SOURCE_RE.test(filename)) return true;
  return framework === 'vue' && filename.endsWith('.vue');
}
