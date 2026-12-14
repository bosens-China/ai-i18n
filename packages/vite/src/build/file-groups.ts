import path from 'node:path';
import { normalizeProjectId } from '../state/project-paths.js';

type Info = {
  isEntry: boolean;
  importedIds: readonly string[];
  dynamicallyImportedIds: readonly string[];
};

/** 入口静态依赖与跨异步入口共享的模块进入 common；只遍历一次每个入口的静态闭包。 */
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
      const file = normalizeProjectId(root, id);
      if (file)
        groups.set(
          file,
          groups.has(file) && groups.get(file) !== group ? 'common' : group,
        );
      queue.push(...(info(id)?.importedIds ?? []));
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
