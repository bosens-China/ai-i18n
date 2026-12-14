import { existsSync } from 'node:fs';
import path from 'node:path';

export function repositoryRoot(root: string): string {
  let current = path.resolve(root);
  while (true) {
    if (existsSync(path.join(current, '.git'))) return current;
    const parent = path.dirname(current);
    if (parent === current) return path.resolve(root);
    current = parent;
  }
}
