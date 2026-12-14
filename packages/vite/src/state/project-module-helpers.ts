import type { ModuleMessages } from '@ai-i18n/core';
import {
  AI_I18N_VIRTUAL_MODULE_ID,
  type ExtractResult,
  type Module,
} from '../shared/yuku-analyzer.js';
import type { NormalizedAiI18nOptions } from './project-state-types.js';

/** 判断模块是否存在可能影响跨文件静态求值的值导出（变量、重导出或匿名默认导出）。 */
export function hasValueExports(module: Module): boolean {
  return module.exports.some((exported) => {
    if (exported.typeOnly) return false;
    if (exported.specifier !== null || exported.local === null) return true;
    const declaration = exported.local.declarations[0];
    if (!declaration) return true;
    const parent = module.parentOf(declaration);
    return (
      parent?.type === 'VariableDeclarator' ||
      parent?.type === 'ImportSpecifier' ||
      parent?.type === 'ImportDefaultSpecifier' ||
      parent?.type === 'ImportNamespaceSpecifier'
    );
  });
}

/** 判断模块是否包含除虚拟运行时外的可解析值导入或重导出。 */
export function hasResolvableImports(module: Module): boolean {
  for (const imported of module.imports) {
    if (imported.typeOnly || imported.kind === 'sideEffect') continue;
    if (
      imported.specifier !== AI_I18N_VIRTUAL_MODULE_ID &&
      !imported.specifier.startsWith(`${AI_I18N_VIRTUAL_MODULE_ID}/`)
    ) {
      return true;
    }
  }
  for (const exported of module.exports) {
    if (!exported.typeOnly && exported.specifier !== null) return true;
  }
  return false;
}

export function buildModuleRegistration(
  result: ExtractResult | undefined,
  options: NormalizedAiI18nOptions,
  repositoryLocales: ReadonlyMap<string, Record<string, string>>,
  localeValue?: string,
): ModuleMessages | null {
  if (!result?.messages.length) return null;
  return Object.fromEntries(
    options.locales
      .filter((locale) => !localeValue || locale.value === localeValue)
      .map((locale) => {
        const catalog = repositoryLocales.get(locale.value) ?? {};
        return [
          locale.value,
          Object.fromEntries(
            result.messages.map((message) => {
              const key = message.id;
              const ownValue = Object.hasOwn(catalog, key)
                ? catalog[key]
                : undefined;
              const value =
                locale.value === options.sourceLang
                  ? message.source
                  : (ownValue ?? null);
              return [key, value];
            }),
          ),
        ];
      }),
  );
}
