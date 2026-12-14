import { BindingFlags, type NodeOfType, type NodeType } from 'yuku';
import { wrapSourceFile, type Module } from './module.js';
import {
  isDefineI18nMessagesCall,
  isVueUnrefCall,
} from './static-call-detection.js';
import {
  evaluateArray,
  evaluateMember,
  evaluateObject,
  type CollectionEvaluator,
} from './static-evaluator-collections.js';

type Node = NodeOfType<NodeType>;
type Primitive = string | number | boolean | bigint | null | undefined;
export type StaticResult = StaticValue[] | null | undefined;
export type StaticValue =
  | { kind: 'primitive'; value: Primitive }
  | { kind: 'array'; items: StaticResult[] }
  | { kind: 'object'; properties: Map<string, StaticResult> };

interface MemoizedStaticValue {
  result: StaticResult;
  dependencies: string[];
  limitExceeded: boolean;
}

export type StaticEvaluationCache = Map<string, MemoizedStaticValue>;

export function createStaticEvaluationCache(): StaticEvaluationCache {
  return new Map();
}

interface EvaluationContext {
  stack: Map<string, number>;
  dependencies: Set<string>;
  maxCandidates: number;
  onLimitExceeded: () => void;
  memo?: StaticEvaluationCache;
  activeCycleDepth: number;
}

export function evaluateStaticValues(
  node: Node | undefined,
  module: Module,
  seen: Set<string>,
  dependencies: Set<string>,
  maxCandidates: number,
  onLimitExceeded: () => void,
  memo?: StaticEvaluationCache,
): StaticResult {
  const stack = new Map<string, number>();
  for (const key of seen) stack.set(key, stack.size);
  return evaluateValue(node, module, {
    stack,
    dependencies,
    maxCandidates,
    onLimitExceeded,
    memo,
    activeCycleDepth: Number.POSITIVE_INFINITY,
  });
}

function evaluateValue(
  node: Node | undefined,
  module: Module,
  context: EvaluationContext,
): StaticResult {
  if (!node) return null;

  switch (node.type) {
    case 'Literal':
      return isPrimitive(node.value)
        ? [{ kind: 'primitive', value: node.value }]
        : null;
    case 'TemplateLiteral':
      return evaluateTemplate(node, module, context);
    case 'ParenthesizedExpression':
    case 'TSAsExpression':
    case 'TSSatisfiesExpression':
    case 'TSTypeAssertion':
    case 'TSNonNullExpression':
    case 'TSInstantiationExpression':
    case 'ChainExpression':
      return evaluateValue(node.expression, module, context);
    case 'ConditionalExpression':
    case 'LogicalExpression':
      return mergeResults(
        evaluateValue(
          node.type === 'ConditionalExpression' ? node.consequent : node.left,
          module,
          context,
        ),
        evaluateValue(
          node.type === 'ConditionalExpression' ? node.alternate : node.right,
          module,
          context,
        ),
        context,
      );
    case 'SequenceExpression':
      return evaluateValue(node.expressions.at(-1), module, context);
    case 'BinaryExpression':
      return node.operator === '+'
        ? evaluateAddition(node.left, node.right, module, context)
        : null;
    case 'Identifier':
      return evaluateIdentifier(node, module, context);
    case 'ArrayExpression':
      return evaluateArray(node, module, collectionEvaluator(context));
    case 'ObjectExpression':
      return evaluateObject(node, module, collectionEvaluator(context));
    case 'MemberExpression':
      return evaluateMember(node, module, collectionEvaluator(context));
    case 'CallExpression':
      return (isDefineI18nMessagesCall(node, module) ||
        isVueUnrefCall(node, module)) &&
        node.arguments.length === 1 &&
        node.arguments[0]?.type !== 'SpreadElement'
        ? evaluateValue(node.arguments[0], module, context)
        : null;
    default:
      return null;
  }
}

function evaluateIdentifier(
  node: NodeOfType<'Identifier'>,
  module: Module,
  context: EvaluationContext,
): StaticResult {
  const binding = module.bindingOf(node);
  if (!binding) {
    return node.name === 'undefined'
      ? [{ kind: 'primitive', value: undefined }]
      : null;
  }
  const isImport = binding.has(BindingFlags.Import);
  const definition = isImport ? binding.definition() : null;
  if (isImport && !definition) return undefined;
  const target = definition?.binding ?? binding;
  if (
    !target.has(BindingFlags.Const) &&
    target.references.some((item) => item.isWrite)
  ) {
    return null;
  }
  const targetModule = wrapSourceFile(target.file);
  if (targetModule.path !== module.path) {
    context.dependencies.add(targetModule.path);
  }
  const key = `${targetModule.path}:${target.id}`;
  const cycleDepth = context.stack.get(key);
  if (cycleDepth !== undefined) {
    context.activeCycleDepth = Math.min(context.activeCycleDepth, cycleDepth);
    return null;
  }
  const cached = context.memo?.get(key);
  if (cached) {
    for (const dependency of cached.dependencies) {
      context.dependencies.add(dependency);
    }
    if (cached.limitExceeded) context.onLimitExceeded();
    return cached.result;
  }
  const declaration = target.declarations[0];
  const parent = declaration ? targetModule.parentOf(declaration) : null;
  if (parent?.type !== 'VariableDeclarator') return null;

  // 使用回溯栈替代按节点克隆 Set，并在未受外层环污染时记忆化同一分析轮次的常量求值。
  const depth = context.stack.size;
  context.stack.set(key, depth);
  const localDependencies = new Set<string>();
  let localLimitExceeded = false;
  const childContext: EvaluationContext = {
    ...context,
    dependencies: localDependencies,
    activeCycleDepth: Number.POSITIVE_INFINITY,
    onLimitExceeded: () => {
      localLimitExceeded = true;
      context.onLimitExceeded();
    },
  };
  try {
    const result = evaluateValue(
      parent.init ?? undefined,
      targetModule,
      childContext,
    );
    context.activeCycleDepth = Math.min(
      context.activeCycleDepth,
      childContext.activeCycleDepth,
    );
    for (const dependency of localDependencies) {
      context.dependencies.add(dependency);
    }
    if (context.memo && childContext.activeCycleDepth >= depth) {
      context.memo.set(key, {
        result,
        dependencies: [...localDependencies],
        limitExceeded: localLimitExceeded,
      });
    }
    return result;
  } finally {
    context.stack.delete(key);
  }
}

function evaluateTemplate(
  node: NodeOfType<'TemplateLiteral'>,
  module: Module,
  context: EvaluationContext,
): StaticResult {
  let values = [''];
  for (let index = 0; index < node.quasis.length; index += 1) {
    values = values.map(
      (value) =>
        value +
        (node.quasis[index]!.value.cooked ?? node.quasis[index]!.value.raw),
    );
    const expression = node.expressions[index];
    if (!expression) continue;
    const candidates = evaluateValue(expression, module, context);
    if (!candidates) return candidates;
    const primitives = candidates.flatMap((candidate) =>
      candidate.kind === 'primitive' ? [String(candidate.value)] : [],
    );
    if (
      !primitives.length ||
      exceedsLimit(context, values.length * primitives.length)
    ) {
      return null;
    }
    values = values.flatMap((value) =>
      primitives.map((primitive) => value + primitive),
    );
  }
  return values.map((value) => ({ kind: 'primitive', value }));
}

function evaluateAddition(
  leftNode: Node,
  rightNode: Node,
  module: Module,
  context: EvaluationContext,
): StaticResult {
  const left = evaluateValue(leftNode, module, context);
  const right = evaluateValue(rightNode, module, context);
  if (!left || !right) {
    return left === undefined || right === undefined ? undefined : null;
  }
  if (exceedsLimit(context, left.length * right.length)) return null;
  const values: StaticValue[] = [];
  for (const a of left) {
    for (const b of right) {
      if (a.kind !== 'primitive' || b.kind !== 'primitive') continue;
      if (typeof a.value === 'string' || typeof b.value === 'string') {
        values.push({
          kind: 'primitive',
          value: String(a.value) + String(b.value),
        });
      } else if (typeof a.value === 'number' && typeof b.value === 'number') {
        values.push({ kind: 'primitive', value: a.value + b.value });
      }
    }
  }
  return values.length ? values : null;
}

function collectionEvaluator(context: EvaluationContext): CollectionEvaluator {
  return {
    evaluate: (node, module) => evaluateValue(node, module, context),
    exceedsLimit: (count) => exceedsLimit(context, count),
    mergeMany: (results) => mergeMany(results, context),
  };
}

function mergeResults(
  left: StaticResult,
  right: StaticResult,
  context: EvaluationContext,
): StaticResult {
  return mergeMany([left, right], context);
}

function mergeMany(
  results: StaticResult[],
  context: EvaluationContext,
): StaticResult {
  const values = results.flatMap((result) => result ?? []);
  if (values.length) {
    return exceedsLimit(context, values.length) ? null : values;
  }
  return results.some((result) => result === undefined) ? undefined : null;
}

function exceedsLimit(context: EvaluationContext, count: number): boolean {
  if (count <= context.maxCandidates) return false;
  context.onLimitExceeded();
  return true;
}

function isPrimitive(value: unknown): value is Primitive {
  return (
    value == null ||
    typeof value === 'string' ||
    typeof value === 'number' ||
    typeof value === 'boolean' ||
    typeof value === 'bigint'
  );
}
