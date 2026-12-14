import type {
  HtmlTagDescriptor,
  IndexHtmlTransformContext,
  IndexHtmlTransformResult,
  MinimalPluginContextWithoutEnvironment,
  ResolvedConfig,
} from 'vite';
import type { DevStateTaskRunner } from '../state/dev-state-queue.js';
import type { FileStore } from '../store/file-store.js';
import {
  htmlBridgeCode,
  isTransformedHtml,
  transformHtml,
  type HtmlExtractor,
} from '../html/html.js';
import { localeHintTags } from '../locale/loading.js';
import type {
  NormalizedAiI18nOptions,
  ProjectState,
} from '../state/project-state.js';

interface HtmlTransformDependencies {
  extractor?: HtmlExtractor;
  options: NormalizedAiI18nOptions;
  config(): ResolvedConfig | undefined;
  ready(): Promise<void>;
  state(): ProjectState;
  store(): FileStore;
  runStateTask: DevStateTaskRunner;
}

export function createHtmlTransformHandler(
  dependencies: HtmlTransformDependencies,
) {
  return async function transformIndexHtml(
    this: MinimalPluginContextWithoutEnvironment,
    source: string,
    context: IndexHtmlTransformContext,
  ): Promise<IndexHtmlTransformResult | void> {
    const config = dependencies.config();
    const hintTags = config ? localeHintTags(config, dependencies.options) : [];
    const pageTags = hintTags;
    const extractor = dependencies.extractor;
    // Vite Build 会对同一份 HTML 再跑一次钩子；第二轮只补最终 hash 资源提示。
    if (!extractor || isTransformedHtml(source)) {
      return withTags(source, pageTags);
    }

    await dependencies.ready();
    let result = transformHtml(source, context.filename, extractor);
    for (const warning of result.warnings) {
      this.warn({
        message: warning.message,
        id: context.filename,
        loc: { line: warning.line, column: warning.column },
      });
    }

    const committed = await dependencies.runStateTask(async () => {
      const project = dependencies.state();
      const update = project.updateExtracted(
        source,
        context.filename,
        result.messages,
      );
      if (!update) return null;
      const registrationLocale = dependencies.options.loading
        ? dependencies.options.sourceLang
        : undefined;
      return {
        moduleId: update.moduleId,
        messages: project.registration(update.moduleId, registrationLocale),
      };
    });
    if (!committed) return withTags(result.code, pageTags);
    const { messages, moduleId } = committed;
    if (!messages) return withTags(result.code, pageTags);
    if (config?.command === 'build') {
      const initialLocale = dependencies.options.loading
        ? dependencies.options.sourceLang
        : dependencies.options.defaultLang;
      result = transformHtml(
        source,
        context.filename,
        extractor,
        messages[initialLocale],
      );
    }

    return {
      html: result.code,
      tags: [
        ...pageTags,
        {
          tag: 'script',
          attrs: { type: 'module' },
          children: htmlBridgeCode(
            moduleId,
            messages,
            result.bindings,
            config?.command === 'build',
          ),
          injectTo: 'body',
        },
      ],
    };
  };
}

function withTags(
  html: string,
  tags: HtmlTagDescriptor[],
): IndexHtmlTransformResult | void {
  return tags.length ? { html, tags } : undefined;
}
