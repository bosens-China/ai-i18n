import { existsSync, realpathSync } from 'node:fs';
import path from 'node:path';

/** 解析真实路径（不存在时回退 path.resolve），避免符号链接导致路径失配。 */
export function canonicalPath(target: string): string {
  const resolved = path.resolve(target);
  try {
    return realpathSync.native(resolved);
  } catch {
    return resolved;
  }
}

export function repositoryRoot(root: string): string {
  let current = canonicalPath(root);
  while (true) {
    if (existsSync(path.join(current, '.git'))) return current;
    const parent = path.dirname(current);
    if (parent === current) return canonicalPath(root);
    current = parent;
  }
}
