import { diagnosticMessage, type TranslationCall } from '@ai-i18n/analyzer';
import type { Rule } from 'eslint';
import {
  isImmediateConsoleEffect,
  nearestFunction,
  type ParentNode,
} from '../common/ast-context.js';

export function reportReactUnsubscribedT(
  context: Rule.RuleContext,
  call: TranslationCall,
  node: Rule.Node,
  jsxOwners: ReadonlySet<ParentNode>,
): void {
  if (call.origin !== 'runtime') return;
  // React 只能通过 useI18n() 订阅，因此只检查 JSX 渲染拥有者。
  const owner = nearestFunction(node);
  if (!owner || !jsxOwners.has(owner) || isImmediateConsoleEffect(node)) {
    return;
  }
  context.report({
    node,
    messageId: 'unsubscribedT',
    data: {
      message: diagnosticMessage(
        '组件渲染期间使用顶层 t 不会订阅语言状态，语言切换不会主动刷新，缓存的渲染结果也可能继续使用旧译文。请在组件内改用 const { t } = useI18n()。',
        'Top-level t does not subscribe the component to language updates, so language changes do not trigger a render and cached render results may remain stale. Use const { t } = useI18n() inside the component.',
      ),
    },
  });
}
