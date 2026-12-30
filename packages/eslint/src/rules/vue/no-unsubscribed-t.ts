import { diagnosticMessage, type TranslationCall } from '@ai-i18n/analyzer';
import type { Rule } from 'eslint';
import {
  isVueTemplateEventHandler,
  nearestFunction,
  type ParentNode,
} from '../common/ast-context.js';
import { resolveVueInstanceMemberOrigin } from './instance-member.js';
import { isOptionsComputedValue, vueOptionsSection } from './options.js';

export function reportVueTranslationLifecycle(
  context: Rule.RuleContext,
  call: TranslationCall,
  node: Rule.Node,
  templateNodes: ReadonlySet<Rule.Node>,
  jsxOwners: ReadonlySet<ParentNode>,
): boolean {
  if (call.origin === 'vue-computed') {
    if (!isOptionsComputedValue(node, context)) {
      context.report({
        node,
        messageId: 'misplacedTComputed',
        data: {
          message: diagnosticMessage(
            'tComputed() 只应直接作为纯 Options API 的 computed 属性值使用，例如 computed: { label: tComputed("保存") }。setup 中请使用 tRef()，template 或 render 中请直接使用 t()。',
            'Use tComputed() only as the direct value of a pure Options API computed property, for example computed: { label: tComputed("Save") }. Use tRef() in setup, and call t() directly in templates or render functions.',
          ),
        },
      });
    }
    return true;
  }
  if (call.origin !== 'vue-ref') return false;
  const renderTRefMessage = () =>
    diagnosticMessage(
      '不要在组件渲染或 template 中调用 tRef()，否则每次渲染都会创建新的 computed。请在 setup 中创建一次并使用返回的 Ref；Vue 渲染函数中请直接调用 t。',
      'Do not call tRef() during component rendering or in a template because each render creates a new computed. Create it once in setup and use the returned Ref; call t directly in Vue render functions.',
    );
  if (templateNodes.has(node)) {
    if (!isVueTemplateEventHandler(node)) {
      context.report({
        node,
        messageId: 'renderTRef',
        data: { message: renderTRefMessage() },
      });
    }
    return true;
  }
  const section = vueOptionsSection(node, context);
  if (section === 'computed' || section === 'data' || section === 'methods') {
    context.report({
      node,
      messageId: 'optionsTRef',
      data: {
        message: diagnosticMessage(
          '不要在纯 Options API 的 computed、data 或 methods 中调用 tRef()。computed 请直接使用 tComputed()，methods 请在执行时调用 t()；tRef() 仅用于 setup 或 composable。',
          'Do not call tRef() in pure Options API computed, data, or methods. Use tComputed() directly in computed properties, call t() when a method runs, and reserve tRef() for setup or composables.',
        ),
      },
    });
    return true;
  }
  if (section === 'render') {
    context.report({
      node,
      messageId: 'renderTRef',
      data: { message: renderTRefMessage() },
    });
    return true;
  }
  const owner = nearestFunction(node);
  if (owner && jsxOwners.has(owner)) {
    context.report({
      node,
      messageId: 'renderTRef',
      data: { message: renderTRefMessage() },
    });
  }
  return true;
}

export function reportUnsupportedVueInstanceTranslation(
  context: Rule.RuleContext,
  node: Rule.Node,
  isVueFramework: boolean,
  inTemplate: boolean,
): void {
  if (!isVueFramework) return;
  const name = vueInstanceTranslationMemberName(node);
  if (!name) return;
  const origin = resolveVueInstanceMemberOrigin(
    context,
    node,
    name,
    inTemplate,
  );
  if (
    origin === 'local' ||
    origin === 'unknown' ||
    origin === 'not-component'
  ) {
    return;
  }
  context.report({
    node,
    messageId: 'unsupportedInstanceTranslation',
    data: {
      message: diagnosticMessage(
        'ai-i18n 不支持把 Vue 组件实例成员 this.t / this.$t 当作翻译 API。请直接调用词法作用域中的 t()；开启自动导入时无需 import，关闭时请从 virtual:ai-i18n 显式导入。',
        'ai-i18n does not support Vue instance members this.t or this.$t as translation APIs. Call lexical t() directly; no import is needed with auto import enabled, otherwise import it from virtual:ai-i18n.',
      ),
    },
  });
}

function vueInstanceTranslationMemberName(node: Rule.Node): 't' | '$t' | null {
  if (
    node.type !== 'MemberExpression' ||
    node.object.type !== 'ThisExpression'
  ) {
    return null;
  }
  const name =
    !node.computed && node.property.type === 'Identifier'
      ? node.property.name
      : node.computed &&
          node.property.type === 'Literal' &&
          typeof node.property.value === 'string'
        ? node.property.value
        : null;
  return name === 't' || name === '$t' ? name : null;
}
