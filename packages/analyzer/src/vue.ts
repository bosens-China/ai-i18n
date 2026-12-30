import type {
  compileTemplate as compileVueTemplate,
  compileScript as compileVueScript,
  parse as parseVue,
  SFCDescriptor,
} from '@vue/compiler-sfc';
import type { RawSourceMap } from 'source-map-js';
import {
  analyzeModule,
  findDefineI18nMessagesCalls,
  type AnalysisLanguage,
  type DefineI18nMessagesCall,
  type Module,
  type RuntimeImportDeclaration,
  type SourceLocation,
} from './index.js';
import { diagnosticMessage } from '@ai-i18n/core/diagnostics';
import {
  analyzableTemplate,
  createRegistrationTarget,
  createTemplateOnlyLocationMapper,
  templateImportMetadata,
  vueCompileError,
} from './vue-analysis-support.js';
import { createVueDefaultLocationMapper } from './vue-default-locations.js';
import {
  countLines,
  createBlockLocationMapper,
  createBlockSourceMapLocationMapper,
  createCombinedLocationMapper,
  createSourceMapLocationMapper,
  identityLocation,
} from './vue-location-mappers.js';
import { findHoistedAutoImportCandidates } from './vue-hoisted-auto-imports.js';
import { findVueTemplateRuntimeBinding } from './vue-runtime-template-bindings.js';
import {
  findVueRuntimeImports,
  type ParsedVueScriptBlock,
} from './vue-runtime-imports.js';
import {
  createInlineTemplateRuntimeAnalysis,
  createOrdinarySetupTemplateAnalysis,
} from './vue-setup-template.js';

export interface VueCompiler {
  parse: typeof parseVue;
  compileScript: typeof compileVueScript;
  compileTemplate: typeof compileVueTemplate;
}

export interface VueRegistrationInsertion {
  offset: number;
  prefix?: string;
  suffix?: string;
}

export interface VueAnalysisSource {
  code: string;
  lang: AnalysisLanguage;
  autoImportCode: string;
  autoImportLang: AnalysisLanguage;
  hoistedAutoImportCandidates: readonly string[];
  runtimeImports: RuntimeImportDeclaration[];
  mapLocation(location: SourceLocation): SourceLocation;
  registration: VueRegistrationInsertion;
  templateRegistration?: VueRegistrationInsertion;
  macroCalls: DefineI18nMessagesCall[];
  templateAutoImportCandidates?: readonly string[];
  templateImports?: readonly string[];
}

export function analyzeVueSource(
  source: string,
  id: string,
  compiler: VueCompiler,
  options: { autoImport?: boolean } = {},
): VueAnalysisSource {
  const { descriptor, errors } = compiler.parse(source, {
    filename: id,
    sourceMap: true,
  });
  if (errors.length) {
    throw new Error(
      diagnosticMessage(
        `[ai-i18n] 解析 ${id} 失败：${errors.map(formatError).join('；')}`,
        `[ai-i18n] Failed to parse ${id}: ${errors.map(formatError).join('; ')}`,
      ),
    );
  }

  // 每个内联脚本块只解析一次 AST，供宏调用、运行时导入和提升候选共享复用。
  const parsedBlocks = parseVueScriptBlocks(descriptor, id);
  const setupBlock = parsedBlocks.find((item) => item.placement === 'setup');
  const macroCalls = findMacroCalls(parsedBlocks);
  const runtimeImports = findVueRuntimeImports(parsedBlocks);
  const registrationTarget = createRegistrationTarget(descriptor);
  const registrationMetadata = {
    registration: registrationTarget.insertion,
    ...(registrationTarget.templateInsertion
      ? { templateRegistration: registrationTarget.templateInsertion }
      : {}),
  };
  const autoImportMetadata = {
    autoImportCode: parsedBlocks.map((item) => item.block.content).join('\n'),
    autoImportLang: scriptLanguage(
      descriptor.scriptSetup?.lang ?? descriptor.script?.lang,
    ),
    hoistedAutoImportCandidates: setupBlock
      ? findHoistedAutoImportCandidates(setupBlock.module)
      : [],
    runtimeImports,
  };

  if (!descriptor.scriptSetup || descriptor.scriptSetup.src) {
    const script = descriptor.script;
    const externalScript = Boolean(script?.src || descriptor.scriptSetup?.src);
    const templateBlock = analyzableTemplate(descriptor);
    // 仅有 <template> 或外部 <script src> / <script setup src> 搭配 <template> 时仍需编译模板，
    // 避免丢失模板内的 t() 提取；外部脚本不能注入合成 <script setup>，仅用于静态分析提取。
    if ((!script || script.src) && templateBlock) {
      try {
        const templateScriptLang = descriptor.scriptSetup?.lang ?? script?.lang;
        const templateLang = scriptLanguage(templateScriptLang);
        const compiledTemplate = compiler.compileTemplate({
          source: templateBlock.content,
          filename: id,
          id,
          preprocessLang:
            templateBlock.lang === 'html' ? undefined : templateBlock.lang,
          compilerOptions: {
            expressionPlugins: /tsx?$/.test(templateScriptLang ?? '')
              ? ['typescript']
              : undefined,
            sourceMap: true,
          },
        });
        if (compiledTemplate.errors.length) {
          throw new Error(compiledTemplate.errors.map(formatError).join('; '));
        }
        const analysis =
          compiledTemplate.map &&
          (registrationTarget.exposesTemplateBindings || externalScript)
            ? createOrdinarySetupTemplateAnalysis(
                '',
                [],
                compiledTemplate.code,
                'auto-import',
                templateLang,
              )
            : null;
        if (analysis) {
          const scope = uniqueAnalysisName(
            '__aiI18nTemplate',
            compiledTemplate.code,
          );
          const prefix = `function ${scope}() {\n`;
          return {
            code: `${prefix}${analysis.templateCode}\n}\n${analysis.bridgeCode}`,
            lang: templateLang,
            ...autoImportMetadata,
            mapLocation: createTemplateOnlyLocationMapper(
              createBlockSourceMapLocationMapper(
                templateBlock,
                compiledTemplate.map as unknown as RawSourceMap,
              ),
              countLines(prefix) - 1,
              countLines(analysis.templateCode),
            ),
            ...registrationMetadata,
            macroCalls,
            ...(externalScript
              ? {}
              : templateImportMetadata(analysis.runtimeBinding)),
          };
        }
      } catch (error) {
        throw vueCompileError(id, error);
      }
    }
    if (!script || script.src || !templateBlock) {
      return {
        code: script && !script.src ? script.content : '',
        lang: scriptLanguage(script?.lang),
        ...autoImportMetadata,
        mapLocation:
          script && !script.src
            ? createBlockLocationMapper(script)
            : identityLocation,
        ...registrationMetadata,
        macroCalls,
      };
    }
    try {
      const compiledScript = compiler.compileScript(descriptor, {
        id,
        sourceMap: true,
      });
      const compiledTemplate = compiler.compileTemplate({
        source: templateBlock.content,
        filename: id,
        id,
        preprocessLang:
          templateBlock.lang === 'html' ? undefined : templateBlock.lang,
        compilerOptions: {
          bindingMetadata: compiledScript.bindings,
          expressionPlugins: /tsx?$/.test(script.lang ?? '')
            ? ['typescript']
            : undefined,
          sourceMap: true,
        },
      });
      if (compiledTemplate.errors.length) {
        throw new Error(compiledTemplate.errors.map(formatError).join('; '));
      }
      // 普通 script 只在编译器能提供模板源码映射时扩展分析，避免产生错误诊断位置。
      const scriptAst = compiledScript.scriptAst ?? [];
      const runtimeBinding = registrationTarget.exposesTemplateBindings
        ? findVueTemplateRuntimeBinding([scriptAst])
        : null;
      const templateAnalysis = compiledTemplate.map
        ? createOrdinarySetupTemplateAnalysis(
            script.content,
            scriptAst,
            compiledTemplate.code,
            runtimeBinding,
            scriptLanguage(script.lang),
          )
        : null;
      if (templateAnalysis) {
        const scope = uniqueAnalysisName(
          '__aiI18nTemplate',
          script.content,
          compiledTemplate.code,
        );
        const prefix = `${script.content}\nfunction ${scope}() {\n`;
        const code = `${prefix}${templateAnalysis.templateCode}\n}\n${templateAnalysis.bridgeCode}`;
        const templateMapper = createBlockSourceMapLocationMapper(
          templateBlock,
          compiledTemplate.map as unknown as RawSourceMap,
        );
        return {
          code,
          lang: scriptLanguage(script.lang),
          ...autoImportMetadata,
          mapLocation: createCombinedLocationMapper(
            script,
            templateMapper,
            countLines(prefix) - 1,
            countLines(templateAnalysis.templateCode),
          ),
          ...registrationMetadata,
          macroCalls,
          ...templateImportMetadata(templateAnalysis.runtimeBinding),
        };
      }
    } catch (error) {
      throw vueCompileError(id, error);
    }
    return {
      code: script.content,
      lang: scriptLanguage(script.lang),
      ...autoImportMetadata,
      mapLocation: createBlockLocationMapper(script),
      ...registrationMetadata,
      macroCalls,
    };
  }

  try {
    // compiler-sfc 同时保留 setup、模板局部作用域和双 script 的真实语义。
    const compiled = compiler.compileScript(descriptor, {
      id,
      inlineTemplate: true,
      sourceMap: true,
    });
    // 自动导入分析必须保留普通 script 的模块作用域与 setup 的函数作用域，
    // 否则 setup 局部变量会错误遮蔽普通 script 中同名的未绑定 Runtime API。
    // 未启用自动导入时跳过额外编译；无 <template> 时直接复用主编译结果。
    const autoImportCompiled =
      options.autoImport === false
        ? undefined
        : descriptor.template
          ? compiler.compileScript(descriptor, { id })
          : compiled;
    const compiledLang = scriptLanguage(compiled.lang);
    let compiledModule: Module | undefined;
    const getCompiledModule = () =>
      (compiledModule ??= analyzeModule(
        compiled.content,
        `ai-i18n-vue-compiled.${compiledLang}`,
        undefined,
        compiledLang,
      ));
    const scriptAst = compiled.scriptAst ?? [];
    const runtimeBinding = registrationTarget.exposesTemplateBindings
      ? findVueTemplateRuntimeBinding([
          scriptAst,
          compiled.scriptSetupAst ?? [],
        ])
      : null;
    const analysis = createInlineTemplateRuntimeAnalysis(
      compiled.content,
      runtimeBinding,
      compiledLang,
      getCompiledModule,
    );
    return {
      code: analysis.code,
      lang: compiledLang,
      ...autoImportMetadata,
      autoImportCode: autoImportCompiled?.content ?? '',
      autoImportLang: scriptLanguage(autoImportCompiled?.lang),
      mapLocation: compiled.map
        ? createSourceMapLocationMapper(
            compiled.map as unknown as RawSourceMap,
            createVueDefaultLocationMapper(
              source,
              descriptor.scriptSetup,
              compiled.scriptSetupAst ?? [],
              compiled.content,
              compiledLang,
              getCompiledModule,
            ),
          )
        : identityLocation,
      ...registrationMetadata,
      macroCalls,
      ...templateImportMetadata(analysis.runtimeBinding),
    };
  } catch (error) {
    throw vueCompileError(id, error);
  }
}

function parseVueScriptBlocks(
  descriptor: SFCDescriptor,
  id: string,
): ParsedVueScriptBlock[] {
  const blocks: ParsedVueScriptBlock[] = [];
  const entries: Array<
    [SFCDescriptor['script'] | SFCDescriptor['scriptSetup'], 'module' | 'setup']
  > = [
    [descriptor.script, 'module'],
    [descriptor.scriptSetup, 'setup'],
  ];
  for (const [index, [block, placement]] of entries.entries()) {
    if (!block || block.src) continue;
    blocks.push({
      block,
      placement,
      module: analyzeModule(
        block.content,
        `${id}?script=${index}`,
        undefined,
        scriptLanguage(block.lang),
      ),
    });
  }
  return blocks;
}

function findMacroCalls(
  blocks: readonly ParsedVueScriptBlock[],
): DefineI18nMessagesCall[] {
  return blocks.flatMap(({ block, module }) =>
    findDefineI18nMessagesCalls(module).map((call) => ({
      start: call.start + block.loc.start.offset,
      end: call.end + block.loc.start.offset,
      argument: call.argument
        ? {
            start: call.argument.start + block.loc.start.offset,
            end: call.argument.end + block.loc.start.offset,
          }
        : null,
    })),
  );
}

function scriptLanguage(lang: string | undefined): AnalysisLanguage {
  return lang === 'ts' || lang === 'tsx' || lang === 'jsx' ? lang : 'js';
}

function uniqueAnalysisName(
  base: string,
  ...sources: readonly string[]
): string {
  let name = base;
  let index = 0;
  while (sources.some((source) => source.includes(name))) {
    name = `${base}${++index}`;
  }
  return name;
}

function formatError(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
