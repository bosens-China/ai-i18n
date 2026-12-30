import path from 'node:path';
import { normalizePath, type Plugin, type ResolvedConfig } from 'vite';
import { diagnosticMessage } from '@ai-i18n/core/diagnostics';
import { createBuildWatchState } from './watch.js';
import { buildTiming } from './timing.js';
import type { FileStore } from '../store/file-store.js';
import { localePath } from '../store/file-store-paths.js';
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
import { fillRuntimePlan, RUNTIME_PLAN_RE } from '../locale/runtime-code.js';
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
        watch.reconcile(this.getModuleIds());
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
        const incompleteLocales: Array<{
          locale: string;
          missingCount: number;
          keys: string[];
          file: string;
        }> = [];
        for (const coverage of summarizeRepository(prepared).locales) {
          total += coverage.translated + coverage.missing;
          translated += coverage.translated;
          if (coverage.missing && options.failOnMissingTranslations) {
            const values = prepared.translations.get(coverage.locale)!;
            const keys = prepared.catalog.messages
              .filter((m) => !Object.hasOwn(values, m.key))
              .map((m) => m.key);
            const targetPath = localePath(
              options.store().directory,
              coverage.locale,
            );
            const relative = path.relative(config.root, targetPath);
            const file = normalizePath(
              relative && !relative.startsWith('..') ? relative : targetPath,
            );
            incompleteLocales.push({
              locale: coverage.locale,
              missingCount: coverage.missing,
              keys,
              file,
            });
          }
        }
        // 汇总全部缺译语言后一次抛出，避免多语言项目逐个语言重复构建排查。
        if (incompleteLocales.length) {
          const linesZh = incompleteLocales.map(
            ({ locale, missingCount, keys, file }) => {
              const preview = keys.slice(0, 10).join(', ');
              const extra = keys.length - 10;
              const suffix = extra > 0 ? ` ... (+${extra} 条)` : '';
              return `- ${locale}（缺少 ${missingCount} 条，请补齐 ${file}）：${preview}${suffix}`;
            },
          );
          const linesEn = incompleteLocales.map(
            ({ locale, missingCount, keys, file }) => {
              const preview = keys.slice(0, 10).join(', ');
              const extra = keys.length - 10;
              const suffix = extra > 0 ? ` ... (+${extra} more)` : '';
              return `- ${locale} (missing ${missingCount}, fill in ${file}): ${preview}${suffix}`;
            },
          );
          throw new Error(
            diagnosticMessage(
              `[ai-i18n] 共有 ${incompleteLocales.length} 个目标语言缺少译文：\n${linesZh.join('\n')}\n提示：可使用 use-ai-i18n-cli（list --missing / set）补齐译文并运行 check 校验。`,
              `[ai-i18n] Missing translations in ${incompleteLocales.length} target locale(s):\n${linesEn.join('\n')}\nTip: Use use-ai-i18n-cli (list --missing / set) to fill missing translations and verify with check.`,
            ),
          );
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
    renderChunk: {
      filter: { code: RUNTIME_PLAN_RE },
      handler(code, chunk) {
        if (!plan || this.environment.name !== 'client') return null;
        return fillRuntimePlan(code, chunk.fileName, plan);
      },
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
        // 非 watch 构建完成后释放 Analyzer AST 缓存，避免长期驻留内存。
        if (!this.meta.watchMode) {
          options.state().reset();
        }
      },
    },
  };
  return hooks;
}
