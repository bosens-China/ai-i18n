import path from 'node:path';
import { normalizeProjectId } from '../state/project-paths.js';
import { AI_I18N_VIRTUAL_MODULE_ID } from '../shared/yuku-analyzer.js';

type Info = {
  isEntry: boolean;
  importedIds: readonly string[];
  dynamicallyImportedIds: readonly string[];
};

const RESOLVED_RUNTIME_ID = `\0${AI_I18N_VIRTUAL_MODULE_ID}`;
const RESOLVED_INTERNAL_ID = `\0${AI_I18N_VIRTUAL_MODULE_ID}/internal`;
const RESOLVED_REGISTER_PREFIX = `\0${AI_I18N_VIRTUAL_MODULE_ID}/register?module=`;

function hasTranslationUsage(module: Info | null): boolean {
  if (!module) return false;
  return module.importedIds.some(
    (imported) =>
      imported === RESOLVED_RUNTIME_ID ||
      imported === RESOLVED_INTERNAL_ID ||
      imported.startsWith(RESOLVED_REGISTER_PREFIX) ||
      imported === AI_I18N_VIRTUAL_MODULE_ID ||
      imported === `${AI_I18N_VIRTUAL_MODULE_ID}/internal` ||
      imported.startsWith(`${AI_I18N_VIRTUAL_MODULE_ID}/register?module=`),
  );
}

/** 入口静态依赖与跨异步入口共享的模块进入 common；仅在图节点实际使用或激活译文时记录归属，避免被拆分的静态壳污染懒加载分组。 */
export function buildFileGroups(
  root: string,
  ids: Iterable<string>,
  info: (id: string) => Info | null,
): Map<string, string> {
  const entries = new Set<string>();
  const lazy = new Set<string>();
  for (const id of ids) {
    const module = info(id);
    if (module?.isEntry) entries.add(id);
    for (const target of module?.dynamicallyImportedIds ?? []) lazy.add(target);
  }
  const groups = new Map<string, string>();
  const names = new Set<string>();
  function visit(start: string, group: string) {
    const seen = new Set<string>();
    const queue = [start];
    while (queue.length) {
      const id = queue.pop()!;
      if (seen.has(id)) continue;
      seen.add(id);
      const module = info(id);
      const file = normalizeProjectId(root, id);
      if (file && hasTranslationUsage(module))
        groups.set(
          file,
          groups.has(file) && groups.get(file) !== group ? 'common' : group,
        );
      queue.push(...(module?.importedIds ?? []));
    }
  }
  for (const id of entries) visit(id, 'common');
  for (const id of [...lazy].sort()) {
    const name =
      path.parse(id.split('?')[0]!).name.replace(/[^\p{L}\p{N}_-]/gu, '_') ||
      'module';
    let group = `async/${name}`;
    for (let n = 2; names.has(group); n++) group = `async/${name}-${n}`;
    names.add(group);
    visit(id, group);
  }
  return groups;
}
