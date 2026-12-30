import fs from 'node:fs/promises';
import path from 'node:path';
import { parse, type DefaultTreeAdapterTypes } from 'parse5';
import {
  analyzeModule,
  diagnosticMessage,
  findRuntimeImportDeclarations,
  findUnboundReferences,
} from '@ai-i18n/analyzer';
import { normalizePath, type ResolvedConfig, type ViteDevServer } from 'vite';

export function assertScanDiagnostics(
  modules: Iterable<{
    warnings: readonly {
      file: string;
      line: number;
      column: number;
      message: string;
    }[];
  }>,
): void {
  const warnings = [...modules].flatMap((module) => module.warnings);
  if (warnings.length) {
    const details = warnings
      .map((item) => `${item.file}:${item.line}:${item.column} ${item.message}`)
      .join('\n');
    throw new Error(
      diagnosticMessage(
        `[ai-i18n] 扫描存在提取诊断：\n${details}`,
        `[ai-i18n] Extraction diagnostics during scan:\n${details}`,
      ),
    );
  }
}

export function scanEntries(
  config: ResolvedConfig,
  entries?: readonly string[],
): string[] {
  const client = config.environments.client;
  const build = client?.build ?? config.build;
  const input =
    entries ??
    build.rolldownOptions.input ??
    (build.lib ? build.lib.entry : undefined) ??
    client?.input ??
    config.input ??
    'index.html';
  const values =
    typeof input === 'string'
      ? [input]
      : Array.isArray(input)
        ? input
        : Object.values(input);
  if (
    !values.length ||
    values.some((entry) => typeof entry !== 'string' || !entry.trim())
  ) {
    throw new Error(
      diagnosticMessage(
        '[ai-i18n] 扫描入口不能为空。',
        '[ai-i18n] Scan entries must not be empty.',
      ),
    );
  }
  return [...new Set(values.map((entry) => path.resolve(config.root, entry)))];
}

const SCAN_CONCURRENCY = 16;
const NON_JS_ASSET_RE =
  /\.(?:css|less|sass|scss|styl|stylus|pcss|postcss|sss|png|jpe?g|gif|svg|ico|webp|avif|bmp|tiff?|woff2?|eot|ttf|otf|mp4|webm|ogg|mp3|wav|flac|aac|wasm|json)$/i;
const ASSET_QUERY_RE = /(?:^|&)(?:url|raw|inline|type=style)(?:=|&|$)/;
const DYNAMIC_IMPORT_SYNTAX_RE =
  /\bimport(?:\s|\/\*[\s\S]*?\*\/|\/\/[^\n]*)*\(/;
const VITE_IGNORE_COMMENT_RE = /^\s*@vite-ignore\s*$/;

function isSkippableScanAsset(
  server: ViteDevServer,
  id: string,
  nodeType: string,
): boolean {
  if (nodeType === 'css') return true;
  const queryIndex = id.indexOf('?');
  const cleanId = queryIndex === -1 ? id : id.slice(0, queryIndex);
  const query = queryIndex === -1 ? '' : id.slice(queryIndex + 1);
  if (query && ASSET_QUERY_RE.test(query)) return true;
  if (NON_JS_ASSET_RE.test(cleanId)) return true;
  return Boolean(cleanId && server.config.assetsInclude(cleanId));
}

function hasDynamicImportSyntax(code: string): boolean {
  if (code.includes('import(')) return true;
  return code.includes('import') && DYNAMIC_IMPORT_SYNTAX_RE.test(code);
}

function assertStaticDynamicImports(
  code: string,
  id: string,
  url: string,
): void {
  // 检查转换后的 import，允许 Vite 将 glob/变量路由展开后再遍历。
  const module = analyzeModule(code, `${id}.js`);
  module.walk({
    ImportExpression(expression) {
      if (
        expression.source.type === 'Literal' &&
        typeof expression.source.value === 'string'
      ) {
        return;
      }
      // 仅允许位于 import( 与 specifier 之间的 /* @vite-ignore */ 块注释，避免属性/嵌套表达式误放行。
      const ignored = module.comments.some(
        (comment) =>
          comment.type === 'Block' &&
          comment.start >= expression.start &&
          comment.end <= expression.source.start &&
          VITE_IGNORE_COMMENT_RE.test(comment.value),
      );
      if (ignored) return;
      throw new Error(
        diagnosticMessage(
          `[ai-i18n] 扫描无法确定动态 import 的目标：${url}。请使用静态 import 或可展开的 import.meta.glob。清单未提交。`,
          `[ai-i18n] Scan cannot determine a dynamic import target in ${url}. Use static imports or resolvable import.meta.glob. Catalog was not committed.`,
        ),
      );
    },
  });
}

async function mapWithConcurrency<T, R>(
  items: readonly T[],
  concurrency: number,
  worker: (item: T) => Promise<R>,
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let cursor = 0;
  let hasError = false;
  let firstError: unknown;
  const limit = Math.min(concurrency, items.length);
  await Promise.all(
    Array.from({ length: limit }, async () => {
      while (!hasError) {
        const index = cursor++;
        if (index >= items.length) return;
        try {
          results[index] = await worker(items[index]!);
        } catch (error) {
          if (!hasError) {
            hasError = true;
            firstError = error;
          }
          return;
        }
      }
    }),
  );
  if (hasError) throw firstError;
  return results;
}

export async function walkScanGraph(
  server: ViteDevServer,
  entries: readonly string[],
  trackFile?: (file: string) => Promise<void>,
) {
  const environment = server.environments.client;
  if (!environment)
    throw new Error(
      diagnosticMessage(
        '[ai-i18n] 扫描需要 Vite client 环境。',
        '[ai-i18n] Scanning requires a Vite client environment.',
      ),
    );
  const root = await fs
    .realpath(server.config.root)
    .catch(() => server.config.root);
  const initialUrls: string[] = [];
  const visited = new Set<string>();
  const files = new Set<string>(entries);
  for (const file of entries) {
    await trackFile?.(file);
    if (!file.endsWith('.html')) {
      initialUrls.push(`/@fs/${normalizePath(file)}`);
      continue;
    }
    const url = '/' + normalizePath(path.relative(root, file));
    const source = await fs.readFile(file, 'utf8');
    validateInlineScripts(parse(source), file);
    const html = await server.transformIndexHtml(url, source);
    const document = parse(html);
    validateInlineScripts(document, file);
    const collect = (node: DefaultTreeAdapterTypes.Node) => {
      if ('tagName' in node && node.tagName === 'script') {
        const type = node.attrs.find((attr) => attr.name === 'type')?.value;
        const src = node.attrs.find((attr) => attr.name === 'src')?.value;
        if (type === 'module' && src) {
          if (/^(?:https?:)?\/\//.test(src)) return;
          initialUrls.push(
            src.startsWith('/')
              ? src
              : path.posix.join(path.posix.dirname(url), src),
          );
        }
      }
      if ('childNodes' in node) node.childNodes.forEach(collect);
    };
    collect(document);
  }
  const base = server.config.base;
  const cachePrefix = normalizePath(server.config.cacheDir) + '/';
  let wave = initialUrls;
  while (wave.length) {
    const batch: string[] = [];
    for (const rawUrl of wave) {
      // transformRequest 接收去除部署 base 的模块 URL（HTTP 中间件通常负责此步）。
      const url =
        base !== '/' && rawUrl.startsWith(base)
          ? '/' + rawUrl.slice(base.length)
          : rawUrl;
      if (visited.has(url)) continue;
      visited.add(url);
      batch.push(url);
    }
    if (!batch.length) break;
    // 按 BFS 波次限制并发抓取模块，避免纯串行遍历拖慢大型应用扫描。
    const nextWaves = await mapWithConcurrency(
      batch,
      SCAN_CONCURRENCY,
      async (url) => {
        const node = await environment.moduleGraph.ensureEntryFromUrl(url);
        const id = node.id ?? '';
        if (
          id.includes('/node_modules/') ||
          id.includes('virtual:ai-i18n') ||
          id.includes('/@vite/') ||
          // React Refresh 自带运行时动态导入，不属于应用文案依赖。
          id === '/@react-refresh' ||
          isSkippableScanAsset(server, id, node.type)
        )
          return [];
        if (path.isAbsolute(id)) {
          const file = id.split('?')[0]!;
          files.add(file);
          // 仍转换以完成 Dev 预打包调度，但预打包输出不属于需要冻结的应用源码。
          if (!id.startsWith(cachePrefix)) await trackFile?.(file);
        }
        const result = await environment.transformRequest(url);
        if (!result)
          throw new Error(
            diagnosticMessage(
              `[ai-i18n] 无法转换扫描模块：${url}`,
              `[ai-i18n] Cannot transform scan module: ${url}`,
            ),
          );
        // 仅在编译产物包含动态 import 语法时解析 AST，避免对纯静态模块重复解析。
        if (hasDynamicImportSyntax(result.code)) {
          assertStaticDynamicImports(result.code, id, url);
        }
        return [...node.importedModules].map((imported) => imported.url);
      },
    );
    wave = nextWaves.flat();
  }
  return files;
}

const INLINE_SCRIPT_IDENTIFIERS = new Set([
  't',
  'tRef',
  'tComputed',
  'useI18n',
  'defineI18nMessages',
]);

/** 校验内联 HTML 模块脚本不含 ai-i18n 翻译调用，避免静默漏提。 */
export function assertNoInlineScriptTranslation(
  code: string,
  source: string,
): void {
  const module = analyzeModule(code, `${source}.js`);
  if (
    findRuntimeImportDeclarations(module).length ||
    findUnboundReferences(module, INLINE_SCRIPT_IDENTIFIERS).length
  ) {
    throw new Error(
      diagnosticMessage(
        `[ai-i18n] 内联 HTML 脚本的翻译调用暂不参与源码提取，请将 ai-i18n 调用移到独立 JS/TS 模块：${source}。清单未提交。`,
        `[ai-i18n] Inline HTML script translation calls are not extracted. Move ai-i18n calls to a separate JS/TS module: ${source}. Catalog was not committed.`,
      ),
    );
  }
}

function validateInlineScripts(
  node: DefaultTreeAdapterTypes.Node,
  file: string,
): void {
  if (
    'tagName' in node &&
    node.tagName === 'script' &&
    !node.attrs.some((attr) => attr.name === 'src') &&
    node.attrs.some((attr) => attr.name === 'type' && attr.value === 'module')
  ) {
    const code = node.childNodes
      .filter((child) => child.nodeName === '#text')
      .map((child) => (child as DefaultTreeAdapterTypes.TextNode).value)
      .join('');
    assertNoInlineScriptTranslation(code, file);
  }
  if ('childNodes' in node)
    node.childNodes.forEach((child) => validateInlineScripts(child, file));
}
