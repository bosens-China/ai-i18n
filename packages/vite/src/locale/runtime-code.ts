import path from 'node:path';
import type { AiI18nFramework } from '../framework/framework.js';
import { localeLoadersCode } from './loading.js';
import type { NormalizedAiI18nOptions } from '../state/project-state.js';
import type { LocalePlan } from './output.js';

const PLAN = '__AI_I18N_LOCALE_PLAN__';
const BASE = '__AI_I18N_LOCALE_BASE__';

export function fillRuntimePlan(
  code: string,
  chunkFileName: string,
  plan: Pick<LocalePlan, 'groups' | 'hashes'>,
): string | null {
  if (!code.includes(PLAN) && !code.includes(BASE)) return null;
  const relative =
    path.posix.relative(path.posix.dirname(chunkFileName), 'locales') || '.';
  const runtimePlan = { groups: plan.groups, hashes: plan.hashes };
  // renderChunk 在最终内容哈希生成之前替换标记，同时支持多层相对 base。
  return code
    .replace(/(["'`])__AI_I18N_LOCALE_PLAN__\1/g, () =>
      JSON.stringify(JSON.stringify(runtimePlan)),
    )
    .replace(
      /(["'`])__AI_I18N_LOCALE_BASE__\1/g,
      () => `new URL(${JSON.stringify(`${relative}/`)}, import.meta.url).href`,
    );
}

export function repositoryRuntimeCode(
  options: NormalizedAiI18nOptions,
  framework: AiI18nFramework,
  build: boolean,
  base: string,
): string {
  const adapter =
    framework === 'vue'
      ? `import { createVueI18nAdapter } from '@ai-i18n/vite/vue';`
      : framework === 'react'
        ? `import { createReactI18n } from '@ai-i18n/vite/react';`
        : '';
  const exports =
    framework === 'vue'
      ? 'export const {t, useI18n, tRef, i18nComputed, tComputed} = createVueI18nAdapter(runtime);'
      : framework === 'react'
        ? 'export const t = runtime.t; export const useI18n = createReactI18n(runtime);'
        : 'export const t = runtime.t;';
  const loader = build
    ? `const packets = createLocalePackets(JSON.parse(${JSON.stringify(PLAN)}), ${JSON.stringify(base === './' || !base ? BASE : `${base.replace(/\/?$/, '/')}locales/`)});\nconst runtime = createI18nRuntime({...options, loadActiveLocale: packets.load});\nexport function __activateModule(id) { if (packets.activate(id)) return runtime.refreshLang(); }`
    : `const runtime = createI18nRuntime({...options, localeLoaders: ${localeLoadersCode(options, false, base)}});\nif (import.meta.hot) import.meta.hot.on('ai-i18n:locale-update', ({locale,messages}) => runtime.replaceLocale(locale,messages));`;
  return `import { createI18nRuntime, formatTemplateMessage${build ? ', createLocalePackets' : ''} } from '@ai-i18n/vite/runtime';
${adapter}
const options = ${JSON.stringify(options)};
${loader}
await runtime.ready;
${exports}
export const {setLang,getLang,getLangs,getLangLoadState,subscribe} = runtime;
export const __translate = (_moduleId, id, source) => formatTemplateMessage(runtime.translate(id,source), []);
export const __registerModule = () => {};
export const __unregisterModule = () => {};
`;
}
