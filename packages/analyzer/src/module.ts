import {
  parse,
  Project,
  walk,
  type Binding,
  type Comment,
  type Diagnostic,
  type Export,
  type FileOptions,
  type Import,
  type Location,
  type Node,
  type Program,
  type ProjectOptions,
  type Reference,
  type SourceFile,
  type Visitors,
} from 'yuku';

export type AnalysisLanguage = 'js' | 'jsx' | 'ts' | 'tsx';

export interface AnalyzerOptions {
  resolve?: ProjectOptions['resolve'];
}

/**
 * 封装 yuku SourceFile，保留 ast/path/walk 等下游契约，同时直接暴露底层 Semantic API。
 */
export class Module {
  readonly path: string;

  constructor(readonly file: SourceFile) {
    this.path = file.path ?? '';
  }

  get source(): string {
    return this.file.source;
  }

  /** 兼容 source-registration 等既有调用方对 `module.ast.body` 的只读访问。 */
  get ast(): Program {
    return this.file.program;
  }

  get program(): Program {
    return this.file.program;
  }

  get diagnostics(): readonly Diagnostic[] {
    return this.file.diagnostics;
  }

  get comments(): readonly Comment[] {
    return this.file.comments;
  }

  get imports(): readonly Import[] {
    return this.file.imports;
  }

  get exports(): readonly Export[] {
    return this.file.exports;
  }

  get references(): readonly Reference[] {
    return this.file.references;
  }

  get dependents(): readonly SourceFile[] {
    return this.file.dependents;
  }

  get dependencies(): readonly SourceFile[] {
    return this.file.dependencies;
  }

  walk(visitors: Visitors | readonly Visitors[]): void {
    walk(this.file.program, visitors);
  }

  bindingOf(node: Node): Binding | null {
    return this.file.bindingOf(node);
  }

  referenceOf(node: Node): Reference | null {
    return this.file.referenceOf(node);
  }

  parentOf(node: Node): Node | null {
    return this.file.parentOf(node);
  }

  locate(offset: number): Location {
    return this.file.locate(offset);
  }
}

const moduleCache = new WeakMap<SourceFile, Module>();

/** 同一 SourceFile 复用同一个 Module 包装实例，保留引用稳定性。 */
export function wrapSourceFile(file: SourceFile): Module {
  let module = moduleCache.get(file);
  if (!module) {
    module = new Module(file);
    moduleCache.set(file, module);
  }
  return module;
}

/**
 * 基于 yuku Project 管理多文件语义分析与跨文件增量链接。
 */
export class Analyzer {
  readonly project: Project;

  constructor(options?: AnalyzerOptions) {
    this.project = new Project({ resolve: options?.resolve });
  }

  addFile(
    path: string,
    source: string | Uint8Array,
    options?: FileOptions,
  ): Module {
    return wrapSourceFile(
      this.project.set(path, source, inferFileOptions(path, options)),
    );
  }

  removeFile(path: string): boolean {
    return this.project.delete(path);
  }

  module(path: string): Module | undefined {
    const file = this.project.files.get(path);
    return file ? wrapSourceFile(file) : undefined;
  }

  get modules(): ReadonlyMap<string, Module> {
    const entries = new Map<string, Module>();
    for (const [filePath, file] of this.project.files) {
      entries.set(filePath, wrapSourceFile(file));
    }
    return entries;
  }

  link(): void {
    // yuku Project 默认按 dirty 标记懒链接；当外部解析映射表变更时可显式重建跨文件绑定。
    (this.project as unknown as { link(): void }).link();
  }
}

export function analyzeModule(
  code: string,
  id: string,
  analyzer?: Analyzer,
  lang?: AnalysisLanguage,
): Module {
  const options: FileOptions | undefined = lang
    ? { lang }
    : inferFileOptions(id);
  return analyzer
    ? analyzer.addFile(id, code, options)
    : wrapSourceFile(parse(code, { path: id, analyze: true, ...options }));
}

function inferFileOptions(
  id: string,
  options?: FileOptions,
): FileOptions | undefined {
  if (options?.lang) return options;
  const queryIndex = id.indexOf('?');
  if (queryIndex === -1 || /\.(?:[cm]?[jt]sx?)$/i.test(id)) return options;
  // yuku 直接按完整 path 尾部识别扩展名，带 ?query 且无后缀时需剥离查询串以保留 TS/JSX 解析模式。
  const cleanId = id.slice(0, queryIndex);
  const match = /\.(ts|tsx|jsx|mts|cts|cjs)$/i.exec(cleanId);
  if (!match) return options;
  const ext = match[1]!.toLowerCase();
  if (ext === 'ts' || ext === 'mts') return { ...options, lang: 'ts' };
  if (ext === 'tsx') return { ...options, lang: 'tsx' };
  if (ext === 'jsx') return { ...options, lang: 'jsx' };
  if (ext === 'cts') {
    return { sourceType: 'commonjs', ...options, lang: 'ts' };
  }
  return { sourceType: 'commonjs', ...options, lang: 'js' };
}
