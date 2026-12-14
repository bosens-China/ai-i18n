import type { Plugin, ResolvedConfig } from 'vite';
import { diagnosticMessage } from '@ai-i18n/core/diagnostics';
import { createBuildWatchState } from './watch.js';
import { buildTiming } from './timing.js';
import type { FileStore } from '../store/file-store.js';
import { SOURCE_RE } from '../framework/framework.js';
import { injectBuiltLocaleHints } from '../locale/loading.js';
import type {
  NormalizedAiI18nOptions,
  ProjectState,
} from '../state/project-state.js';
import { buildFileGroups } from './file-groups.js';
import {
  planLocaleOutput,
  transformLocaleMessages,
  type LocalePlan,
} from '../locale/output.js';
import { summarizeRepository } from '../store/repository-coverage.js';
import { fillRuntimePlan } from '../locale/runtime-code.js';
import type { AiI18nOptions } from '../config/options.js';

interface BuildDependencies extends Pick<
  AiI18nOptions,
  'adapter' | 'splitChunk' | 'transformLocale'
> {
  config(): ResolvedConfig | undefined;
  ready(): Promise<void>;
  state(): ProjectState;
  store(): FileStore;
  normalized: NormalizedAiI18nOptions;
  summary: boolean;
  failOnMissingTranslations: boolean;
}

export function createPluginBuildHooks(options: BuildDependencies) {
  const watch = createBuildWatchState({ sourcePattern: SOURCE_RE, ...options });
  const timing = buildTiming(options.config);
  let plan: LocalePlan | undefined;
  let total = 0;
  let translated = 0;
  const hooks: Plugin = {
    name: 'ai-i18n',
    async buildStart() {
      if (
        options.config()?.command !== 'build' ||
        this.environment.name !== 'client'
      )
        return;
      timing.start();
      plan = undefined;
      total = translated = 0;
      await watch.buildStart(this.meta.watchMode);
      for (const file of options.store().watchFiles()) this.addWatchFile(file);
    },
    buildEnd: {
      order: 'post',
      sequential: true,
      async handler(error) {
        const config = options.config();
        if (
          error ||
          config?.command !== 'build' ||
          this.environment.name !== 'client'
        )
          return;
        await watch.reconcile(this.getModuleIds(), true);
        const files = Object.values(options.state().snapshot().extracted);
        timing.stage('提取', 'Extraction');
        const repository = options.store().repository;
        const merged = await repository.prepare(
          files,
          options.normalized.sourceLang,
          options.normalized.locales.map((l) => l.value),
          options.adapter,
        );
        await repository.index.write(files);
        const prepared = await transformLocaleMessages(
          merged,
          options.transformLocale,
        );
        for (const coverage of summarizeRepository(prepared).locales) {
          total += coverage.translated + coverage.missing;
          translated += coverage.translated;
          if (coverage.missing && options.failOnMissingTranslations) {
            const values = prepared.translations.get(coverage.locale)!;
            const missing = prepared.catalog.messages
              .filter((m) => !Object.hasOwn(values, m.key))
              .slice(0, 10)
              .map((m) => m.key)
              .join(', ');
            throw new Error(
              diagnosticMessage(
                `[ai-i18n] 语言“${coverage.locale}”缺少 ${coverage.missing} 条译文：${missing}。`,
                `[ai-i18n] Locale "${coverage.locale}" is missing ${coverage.missing} translations: ${missing}.`,
              ),
            );
          }
        }
        timing.stage('合并译文', 'Translation merge');
        const groups = buildFileGroups(config.root, this.getModuleIds(), (id) =>
          this.getModuleInfo(id),
        );
        plan = planLocaleOutput(prepared, groups, options);
        timing.stage('规划分包', 'Locale chunk planning');
      },
    },
    async watchChange(id, change) {
      if (options.config()?.command === 'build' && this.meta.watchMode)
        await watch.watchChange(id, change.event);
    },
    renderChunk(code, chunk) {
      if (plan) return fillRuntimePlan(code, chunk.fileName, plan);
    },
    generateBundle: {
      order: 'post',
      handler(_output, bundle) {
        if (!plan || this.environment.name !== 'client') return;
        for (const [fileName, source] of plan.assets)
          this.emitFile({
            type: 'asset',
            fileName,
            source,
          });
        injectBuiltLocaleHints(
          bundle,
          options.config()!,
          options.normalized,
          plan.hashes,
        );
        timing.stage('输出', 'Emit');
        if (options.summary) timing.summary(translated, total);
      },
    },
  };
  return hooks;
}
