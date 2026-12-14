import { createRequire } from 'node:module';
import path from 'node:path';
import { diagnosticMessage } from '@ai-i18n/analyzer';
import {
  analyzeVueSource,
  type VueAnalysisSource,
  type VueCompiler,
} from '@ai-i18n/analyzer/vue';

interface VueParserServices {
  getDocumentFragment?: () => unknown;
}

type Require = ReturnType<typeof createRequire>;
type NodeVueCompiler = VueCompiler & {
  registerTS?: (loadTypeScript: () => unknown) => void;
};

const packageRequire = createRequire(import.meta.url);
const MAX_COMPILER_CACHE_ENTRIES = 1_000;
const compilerCache = new Map<string, VueCompiler>();

export function createVueAnalysisSource(
  source: string,
  filename: string,
  parserServices: VueParserServices,
  options: { autoImport?: boolean } = {},
): VueAnalysisSource {
  if (!parserServices.getDocumentFragment?.()) {
    throw new Error(
      diagnosticMessage(
        '检查 .vue 文件需要配置 vue-eslint-parser。',
        'Configure vue-eslint-parser to lint .vue files.',
      ),
    );
  }

  try {
    // Vue preset 真正处理 SFC 时才加载编译器，不影响 React/Vanilla 项目。
    const compiler = loadVueCompiler(filename);
    return analyzeVueSource(source, filename, compiler, {
      autoImport: options.autoImport ?? false,
    });
  } catch (error) {
    if (isMissingVueCompiler(error)) {
      throw new Error(
        diagnosticMessage(
          '检查 .vue 文件需要安装 @vue/compiler-sfc。',
          'Install @vue/compiler-sfc to lint .vue files.',
        ),
      );
    }
    throw error;
  }
}

function loadVueCompiler(filename: string): VueCompiler {
  const resolved = path.resolve(filename);
  const directory = path.dirname(resolved);
  const cached = compilerCache.get(directory);
  if (cached) return cached;
  const hostRequire = createRequire(resolved);
  // 优先复用宿主 Vue 的 Node wrapper，它会为 imported types 注册 TypeScript。
  const compiler = (tryRequire(hostRequire, 'vue/compiler-sfc') ??
    tryRequire(packageRequire, 'vue/compiler-sfc') ??
    tryRequire(hostRequire, '@vue/compiler-sfc') ??
    packageRequire('@vue/compiler-sfc')) as NodeVueCompiler;
  compiler.registerTS?.(() => {
    const typescript =
      tryResolve(hostRequire, 'typescript') ??
      tryResolve(packageRequire, 'typescript');
    return packageRequire(typescript ?? 'typescript');
  });
  if (compilerCache.size >= MAX_COMPILER_CACHE_ENTRIES) {
    compilerCache.clear();
  }
  compilerCache.set(directory, compiler);
  return compiler;
}

function tryRequire(require: Require, id: string): unknown {
  const resolved = tryResolve(require, id);
  return resolved ? require(resolved) : null;
}

function tryResolve(require: Require, id: string): string | null {
  try {
    return require.resolve(id);
  } catch (error) {
    if (isMissingVueCompiler(error)) return null;
    throw error;
  }
}

function isMissingVueCompiler(error: unknown): boolean {
  return (
    error instanceof Error &&
    'code' in error &&
    (error.code === 'MODULE_NOT_FOUND' ||
      error.code === 'ERR_PACKAGE_PATH_NOT_EXPORTED')
  );
}
