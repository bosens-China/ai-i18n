import type { Rule } from 'eslint';
import { reportAnalysisFailureOnce } from '../../rule-analysis.js';
import {
  matchTranslationCalls,
  type TranslationCandidate,
  type TranslationRuleOptions,
} from './translation-call.js';
import { nearestFunction, type ParentNode } from './ast-context.js';
import { reportReactUnsubscribedT } from '../react/no-unsubscribed-t.js';
import {
  reportUnsupportedVueInstanceTranslation,
  reportVueTranslationLifecycle,
} from '../vue/no-unsubscribed-t.js';

interface RuleOptions extends TranslationRuleOptions {
  framework?: 'react' | 'vue';
}

export const noUnsubscribedT: Rule.RuleModule = {
  meta: {
    type: 'problem',
    docs: {
      description:
        '检查组件渲染路径中的翻译 API 生命周期 / Validate translation API lifecycle inside component render paths',
    },
    schema: [
      {
        type: 'object',
        properties: {
          tsconfigPath: { type: 'string' },
          autoImport: {
            anyOf: [
              { type: 'boolean' },
              {
                type: 'array',
                items: { enum: ['t', 'tRef', 'tComputed', 'useI18n'] },
                uniqueItems: true,
              },
            ],
          },
          framework: { enum: ['react', 'vue'] },
        },
        additionalProperties: false,
      },
    ],
    messages: {
      unsubscribedT: '{{message}}',
      renderTRef: '{{message}}',
      misplacedTComputed: '{{message}}',
      optionsTRef: '{{message}}',
      unsupportedInstanceTranslation: '{{message}}',
    },
  },
  create(context) {
    const options = (context.options[0] ?? {}) as RuleOptions;
    const candidates: TranslationCandidate[] = [];
    const jsxOwners = new Set<ParentNode>();
    const templateNodes = new Set<Rule.Node>();
    const collectJsxOwner = (node: Rule.Node) => {
      const owner = nearestFunction(node);
      if (owner) jsxOwners.add(owner);
    };
    const scriptVisitor: Rule.RuleListener = {
      CallExpression(node) {
        candidates.push({ kind: 'call', node });
      },
      TaggedTemplateExpression(node) {
        candidates.push({ kind: 'tagged-template', node });
      },
      MemberExpression(node) {
        reportUnsupportedVueInstanceTranslation(
          context,
          node,
          options.framework === 'vue',
          false,
        );
      },
      JSXElement: collectJsxOwner,
      JSXFragment: collectJsxOwner,
      'Program:exit'(program) {
        let matches;
        try {
          matches = matchTranslationCalls(context, options, candidates);
        } catch (error) {
          reportAnalysisFailureOnce(context, program as Rule.Node, error);
          return;
        }
        for (const { call, node } of matches) {
          if (
            reportVueTranslationLifecycle(
              context,
              call,
              node,
              templateNodes,
              jsxOwners,
            )
          ) {
            continue;
          }
          if (call.origin !== 'runtime') continue;
          if (options.framework === 'vue') continue;
          if (templateNodes.has(node)) {
            // Vue 模式的顶层 t 会读取 adapter revision，模板渲染时会建立响应式依赖。
            continue;
          }
          reportReactUnsubscribedT(context, call, node, jsxOwners);
        }
      },
    };
    const parserServices = context.sourceCode
      .parserServices as VueParserServices;
    if (!parserServices.defineTemplateBodyVisitor) return scriptVisitor;
    return parserServices.defineTemplateBodyVisitor(
      {
        CallExpression(node) {
          candidates.push({ kind: 'call', node });
          templateNodes.add(node);
        },
        TaggedTemplateExpression(node) {
          candidates.push({ kind: 'tagged-template', node });
          templateNodes.add(node);
        },
        MemberExpression(node) {
          reportUnsupportedVueInstanceTranslation(
            context,
            node,
            options.framework === 'vue',
            true,
          );
        },
      },
      scriptVisitor,
      // 模板默认在 Program:exit 才遍历；提前到 Program，确保汇总前已收集候选。
      { templateBodyTriggerSelector: 'Program' },
    );
  },
};

interface VueParserServices {
  defineTemplateBodyVisitor?(
    templateBodyVisitor: Record<string, (node: Rule.Node) => void>,
    scriptVisitor: Rule.RuleListener,
    options: { templateBodyTriggerSelector: 'Program' | 'Program:exit' },
  ): Rule.RuleListener;
}
