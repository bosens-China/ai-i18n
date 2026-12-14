import type { TranslationAutoImports } from '@ai-i18n/analyzer';
import type {
  SourceExtraction,
  TranslationHookBinding,
} from '../shared/extractor.js';

export function registrationImportOffset(
  code: string,
  body: ReadonlyArray<{ type: string; end: number; expression?: unknown }>,
): number {
  let offset = code.startsWith('#!') ? code.indexOf('\n') + 1 : 0;
  for (const node of body) {
    if (
      node.type !== 'ExpressionStatement' ||
      !node.expression ||
      typeof node.expression !== 'object' ||
      !('type' in node.expression) ||
      node.expression.type !== 'Literal' ||
      !('value' in node.expression) ||
      typeof node.expression.value !== 'string'
    ) {
      break;
    }
    offset = node.end;
  }
  for (const node of body) {
    if (node.type === 'ImportDeclaration') offset = Math.max(offset, node.end);
  }
  return offset;
}

export function shouldIgnoreSource(id: string): boolean {
  const query = id.includes('?')
    ? new URLSearchParams(id.slice(id.indexOf('?') + 1))
    : null;
  // definePage 请求承载的是 Vue Router 已提取出的 TS/TSX，不再是原始 SFC。
  const isDefinePageSubmodule = Boolean(query?.has('definePage'));
  const isAssetRequest = Boolean(query?.has('raw') || query?.has('url'));
  const isVueSubmodule = Boolean(query?.has('vue') && query.has('type'));
  const isExternalVueScript =
    isVueSubmodule &&
    query?.get('type') === 'script' &&
    query.get('src') === 'true';
  return (
    id.includes('/node_modules/') ||
    id.includes('?html-proxy') ||
    isDefinePageSubmodule ||
    isAssetRequest ||
    (isVueSubmodule && !isExternalVueScript)
  );
}

/** 激活注入阶段仅跳过虚拟模块、依赖目录和静态资源/HTML 代理，保留拆分模块与 Vue 编译子模块。 */
export function shouldIgnoreActivationSource(id: string): boolean {
  if (
    id.startsWith('\0') ||
    id.includes('/node_modules/') ||
    id.includes('\\node_modules\\')
  ) {
    return true;
  }
  const query = id.includes('?')
    ? new URLSearchParams(id.slice(id.indexOf('?') + 1))
    : null;
  return Boolean(
    query?.has('html-proxy') || query?.has('raw') || query?.has('url'),
  );
}

export function sourceUpdateOptions(
  extraction: SourceExtraction | undefined,
  sourceCode: string,
  translationHooks: readonly TranslationHookBinding[] = [],
  autoImportRuntime: TranslationAutoImports = false,
) {
  return {
    sourceCode,
    extraction,
    analysisLang: extraction?.analysisLang,
    mapLocation: extraction?.mapLocation,
    translationHooks,
    autoImportRuntime,
  };
}
