import type { NodeOfType } from 'yuku';
import type { Module } from './module.js';

export function isDefineI18nMessagesCall(
  node: NodeOfType<'CallExpression'>,
  module: Module,
): boolean {
  return (
    node.callee.type === 'Identifier' &&
    node.callee.name === 'defineI18nMessages' &&
    !module.bindingOf(node.callee)
  );
}

export function isVueUnrefCall(
  node: NodeOfType<'CallExpression'>,
  module: Module,
): boolean {
  if (node.callee.type !== 'Identifier') return false;
  const symbol = module.bindingOf(node.callee);
  return Boolean(
    symbol &&
    module.imports.some(
      (item) =>
        item.local === symbol &&
        item.name === 'unref' &&
        item.specifier === 'vue',
    ),
  );
}
