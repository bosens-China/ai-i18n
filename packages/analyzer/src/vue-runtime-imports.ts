import type { SFCScriptBlock } from '@vue/compiler-sfc';
import {
  findRuntimeImportDeclarations,
  type Module,
  type RuntimeImportDeclaration,
} from './index.js';

export interface ParsedVueScriptBlock {
  block: SFCScriptBlock;
  module: Module;
  placement: 'module' | 'setup';
}

export function findVueRuntimeImports(
  blocks: readonly ParsedVueScriptBlock[],
): RuntimeImportDeclaration[] {
  // 复用外层已解析的脚本 Module，避免对同一 SFC 块重复跑 AST 解析。
  return blocks.flatMap(({ block, module, placement }) =>
    findRuntimeImportDeclarations(module).map((declaration) => ({
      ...declaration,
      start: declaration.start + block.loc.start.offset,
      end: declaration.end + block.loc.start.offset,
      placement,
    })),
  );
}
