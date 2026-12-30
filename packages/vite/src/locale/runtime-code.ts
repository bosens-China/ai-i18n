import path from 'node:path';
import MagicString from 'magic-string';
import type { AiI18nFramework } from '../framework/framework.js';
import { localeLoadersCode } from './loading.js';
import type { NormalizedAiI18nOptions } from '../state/project-state.js';
import type { LocalePlan } from './output.js';

const PLAN = '__AI_I18N_LOCALE_PLAN__';
const BASE = '__AI_I18N_LOCALE_BASE__';
export const RUNTIME_PLAN_RE = /__AI_I18N_LOCALE_(?:PLAN|BASE)__/;
const PLAN_LITERAL_RE = /(["'`])__AI_I18N_LOCALE_PLAN__\1/g;
const BASE_LITERAL_RE = /(["'`])__AI_I18N_LOCALE_BASE__\1/g;

export function fillRuntimePlan(
  code: string,
  chunkFileName: string,
  plan: Pick<LocalePlan, 'groups' | 'hashes'>,
): { code: string; map: ReturnType<MagicString['generateMap']> } | null {
  if (!code.includes(PLAN) && !code.includes(BASE)) return null;
  const relative =
    path.posix.relative(path.posix.dirname(chunkFileName), 'locales') || '.';
  const runtimePlan = { groups: plan.groups, hashes: plan.hashes };
  const planReplacement = JSON.stringify(JSON.stringify(runtimePlan));
  const baseReplacement = `new URL(${JSON.stringify(`${relative}/`)}, import.meta.url).href`;
  const transformed = new MagicString(code);
  let changed = false;
  // renderChunk 在最终内容哈希生成之前替换标记，同时支持多层相对 base 并保留 sourcemap。
  for (const match of code.matchAll(PLAN_LITERAL_RE)) {
    const start = match.index;
    transformed.overwrite(start, start + match[0].length, planReplacement);
    changed = true;
  }
  for (const match of code.matchAll(BASE_LITERAL_RE)) {
    const start = match.index;
    transformed.overwrite(start, start + match[0].length, baseReplacement);
    changed = true;
  }
  if (!changed) return null;
  return {
    code: transformed.toString(),
    map: transformed.generateMap({ hires: true }),
  };
}

/** 生成对应框架的适配层导入与公共导出片段，供主运行时与 Vitest 运行时复用。 */
export function frameworkAdapterCode(framework: AiI18nFramework): {
  adapterImport: string;
  exports: string;
} {
  const adapterImport =
    framework === 'vue'
      ? `import { createVueI18nAdapter } from '@ai-i18n/vite/vue';`
      : framework === 'react'
        ? `import { createReactI18n } from '@ai-i18n/vite/react';`
        : '';
  const exports =
    framework === 'vue'
      ? 'export const { t, useI18n, tRef, i18nComputed, tComputed } = createVueI18nAdapter(runtime);'
      : framework === 'react'
        ? 'export const t = runtime.t;\nexport const useI18n = createReactI18n(runtime);'
        : 'export const t = runtime.t;';
  return { adapterImport, exports };
}

export function repositoryRuntimeCode(
  options: NormalizedAiI18nOptions,
  framework: AiI18nFramework,
  build = false,
  base = '/',
): string {
  const { adapterImport, exports } = frameworkAdapterCode(framework);
  const loader = build
    ? `const packets = createLocalePackets(JSON.parse(${JSON.stringify(PLAN)}), ${JSON.stringify(base === './' || !base ? BASE : `${base.replace(/\/?$/, '/')}locales/`)});\nconst runtime = createI18nRuntime({...options, loadActiveLocale: packets.load});\nexport function __activateModule(id) { if (packets.activate(id)) return runtime.refreshLang(); }`
    : `const runtime = createI18nRuntime({...options, localeLoaders: ${localeLoadersCode(options, base)}});\nif (import.meta.hot) import.meta.hot.on('ai-i18n:locale-update', ({locale,messages}) => runtime.replaceLocale(locale,messages));`;
  return `import { createI18nRuntime, formatTemplateMessage${build ? ', createLocalePackets' : ''} } from '@ai-i18n/vite/runtime';
${adapterImport}
const options = ${JSON.stringify(options)};
${loader}
await runtime.ready;
${exports}
export const {setLang,getLang,getLangs,getLangLoadState,subscribe} = runtime;
export const __translate = (_moduleId, id, source) => formatTemplateMessage(runtime.translate(id,source), []);
`;
}
