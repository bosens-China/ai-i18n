import type { NodeOfType, NodeType } from 'yuku';
import type { Module } from './module.js';
import type { StaticResult, StaticValue } from './static-evaluator.js';

type Node = NodeOfType<NodeType>;

export interface CollectionEvaluator {
  evaluate(node: Node | undefined, module: Module): StaticResult;
  exceedsLimit(count: number): boolean;
  mergeMany(results: StaticResult[]): StaticResult;
}

export function evaluateArray(
  node: NodeOfType<'ArrayExpression'>,
  module: Module,
  evaluator: CollectionEvaluator,
): StaticResult {
  let arrays: Extract<StaticValue, { kind: 'array' }>[] = [
    { kind: 'array', items: [] },
  ];
  for (const element of node.elements) {
    if (!element) {
      arrays.forEach((array) => array.items.push([]));
      continue;
    }
    if (element.type !== 'SpreadElement') {
      const value = evaluator.evaluate(element, module);
      arrays.forEach((array) => array.items.push(value));
      continue;
    }
    const spread = evaluator.evaluate(element.argument, module);
    if (!spread) return spread;
    const candidates = spread.filter(
      (value): value is Extract<StaticValue, { kind: 'array' }> =>
        value.kind === 'array',
    );
    if (
      !candidates.length ||
      evaluator.exceedsLimit(arrays.length * candidates.length)
    ) {
      return null;
    }
    arrays = arrays.flatMap((array) =>
      candidates.map((candidate) => ({
        kind: 'array',
        items: [...array.items, ...candidate.items],
      })),
    );
  }
  return arrays;
}

export function evaluateObject(
  node: NodeOfType<'ObjectExpression'>,
  module: Module,
  evaluator: CollectionEvaluator,
): StaticResult {
  let objects: Extract<StaticValue, { kind: 'object' }>[] = [
    { kind: 'object', properties: new Map() },
  ];
  for (const property of node.properties) {
    if (property.type === 'SpreadElement') {
      const spread = evaluator.evaluate(property.argument, module);
      if (!spread) return spread;
      const candidates = spread.filter(
        (value): value is Extract<StaticValue, { kind: 'object' }> =>
          value.kind === 'object',
      );
      if (
        !candidates.length ||
        evaluator.exceedsLimit(objects.length * candidates.length)
      ) {
        return null;
      }
      objects = objects.flatMap((object) =>
        candidates.map((candidate) => ({
          kind: 'object',
          properties: new Map([...object.properties, ...candidate.properties]),
        })),
      );
      continue;
    }
    if (property.kind !== 'init' || property.method) return null;
    const keys = propertyKeys(property, module, evaluator);
    if (!keys) return keys;
    const value = evaluator.evaluate(property.value, module);
    for (const object of objects) {
      for (const key of keys) object.properties.set(key, value);
    }
  }
  return objects;
}

function propertyKeys(
  property: NodeOfType<'Property'>,
  module: Module,
  evaluator: CollectionEvaluator,
): string[] | null | undefined {
  if (!property.computed && property.key.type === 'Identifier') {
    return [property.key.name];
  }
  if (!property.computed && property.key.type === 'Literal') {
    return [String(property.key.value)];
  }
  const values = evaluator.evaluate(property.key, module);
  if (!values) return values;
  const keys = values.flatMap((value) =>
    value.kind === 'primitive' &&
    (typeof value.value === 'string' || typeof value.value === 'number')
      ? [String(value.value)]
      : [],
  );
  return keys.length ? [...new Set(keys)] : null;
}

export function evaluateMember(
  node: NodeOfType<'MemberExpression'>,
  module: Module,
  evaluator: CollectionEvaluator,
): StaticResult {
  const object = evaluator.evaluate(node.object, module);
  if (!object) return object;
  let keys: string[] | null | undefined;
  if (!node.computed && node.property.type === 'Identifier') {
    keys = [node.property.name];
  } else {
    const values = evaluator.evaluate(node.property, module);
    if (values === undefined) return undefined;
    keys = values
      ? values.flatMap((value) =>
          value.kind === 'primitive' &&
          (typeof value.value === 'string' || typeof value.value === 'number')
            ? [String(value.value)]
            : [],
        )
      : null;
  }
  const selected: StaticResult[] = [];
  for (const value of object) {
    if (value.kind === 'array') {
      selected.push(
        ...(keys?.length
          ? keys.map((key) =>
              /^(0|[1-9]\d*)$/.test(key)
                ? (value.items[Number(key)] ?? [])
                : [],
            )
          : value.items),
      );
    } else if (value.kind === 'object') {
      selected.push(
        ...(keys?.length
          ? keys.map((key) => value.properties.get(key) ?? [])
          : value.properties.values()),
      );
    }
  }
  return evaluator.mergeMany(selected);
}
