import MagicString from 'magic-string';
import type { HookHandler, Plugin, ResolvedConfig } from 'vite';
import type { DevStateTaskRunner } from '../state/dev-state-queue.js';
import type { ProjectState } from '../state/project-state.js';
import {
  AI_I18N_VIRTUAL_MODULE_ID,
  analyzeModule,
  type Module,
} from '../shared/yuku-analyzer.js';
import {
  registrationImportOffset,
  shouldIgnoreActivationSource,
} from './source-utils.js';

const INTERNAL_RUNTIME_ID = `${AI_I18N_VIRTUAL_MODULE_ID}/internal`;
const KNOWN_SCRIPT_EXTENSIONS = new Set([
  '.js',
  '.mjs',
  '.cjs',
  '.ts',
  '.mts',
  '.cts',
  '.jsx',
  '.tsx',
]);

export const ACTIVATION_TRANSFORM_FILTER = {
  id: {
    exclude: [/^\0/, /[/\\]node_modules[/\\]/, /[?&]html-proxy(?:&|$)/],
  },
  code: /virtual:ai-i18n(?:\/internal)?/,
};

interface ActivationTransformDependencies {
  registerPrefix: string;
  splitChunk?: false | unknown;
  config(): ResolvedConfig | undefined;
  ready(): Promise<void>;
  state(): ProjectState;
  scanning(): boolean;
  runStateTask: DevStateTaskRunner;
}

type ActivationTransformHandler = HookHandler<NonNullable<Plugin['transform']>>;

function activationParseLang(baseId: string): 'js' | undefined {
  const dotIndex = baseId.lastIndexOf('.');
  const extension = dotIndex >= 0 ? baseId.slice(dotIndex).toLowerCase() : '';
  return KNOWN_SCRIPT_EXTENSIONS.has(extension) ? undefined : 'js';
}

function inspectActivationImports(module: Module, registerPrefix: string) {
  let hasRuntimeImport = false;
  let hasRegisterImport = false;
  for (const node of module.ast.body) {
    if (node.type !== 'ImportDeclaration') continue;
    const declaration = node as {
      importKind?: string;
      source?: { value?: unknown };
      specifiers?: Array<{ importKind?: string }>;
    };
    if (declaration.importKind === 'type') continue;
    const source = declaration.source?.value;
    if (typeof source !== 'string') continue;
    if (source.startsWith(registerPrefix)) {
      hasRegisterImport = true;
      continue;
    }
    if (
      source !== AI_I18N_VIRTUAL_MODULE_ID &&
      source !== INTERNAL_RUNTIME_ID
    ) {
      continue;
    }
    const specifiers = declaration.specifiers ?? [];
    if (
      !specifiers.length ||
      specifiers.some((specifier) => specifier.importKind !== 'type')
    ) {
      hasRuntimeImport = true;
    }
  }
  return { hasRuntimeImport, hasRegisterImport };
}

/**
 * 在框架编译和路由代码分割之后，仅向最终仍保留运行时导入且存在提取译文的构建模块注入激活导入。
 */
export function createActivationTransformHandler(
  dependencies: ActivationTransformDependencies,
): ActivationTransformHandler {
  return async function transformActivation(code, id, transformOptions) {
    if (
      transformOptions?.ssr ||
      this.environment.name !== 'client' ||
      shouldIgnoreActivationSource(id)
    ) {
      return null;
    }
    const config = dependencies.config();
    if (
      config?.command !== 'build' ||
      dependencies.splitChunk === false ||
      dependencies.scanning()
    ) {
      return null;
    }
    await dependencies.ready();
    const project = dependencies.state();
    const moduleId = project.normalizeId(id);
    if (!moduleId) return null;
    const extracted = await dependencies.runStateTask(() =>
      project.modules.get(moduleId),
    );
    if (!extracted || (!extracted.messages.length && !extracted.pending)) {
      return null;
    }
    const baseId = id.split('?')[0] ?? id;
    const analyzed = analyzeModule(
      code,
      baseId,
      undefined,
      activationParseLang(baseId),
    );
    const { hasRuntimeImport, hasRegisterImport } = inspectActivationImports(
      analyzed,
      dependencies.registerPrefix,
    );
    if (!hasRuntimeImport || hasRegisterImport) return null;

    const offset = registrationImportOffset(code, analyzed.ast.body);
    const transformed = new MagicString(code, { filename: id });
    const leading = offset > 0 ? '\n' : '';
    transformed.appendLeft(
      offset,
      `${leading}import ${JSON.stringify(`${dependencies.registerPrefix}${encodeURIComponent(moduleId)}`)};\n`,
    );
    return {
      code: transformed.toString(),
      map: transformed.generateMap({
        source: id,
        includeContent: true,
        hires: true,
      }),
    };
  };
}
