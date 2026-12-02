import type { LangOption } from './schema.js';

export interface ReviewEntry {
  key: string;
  source: string;
  comment?: string;
  /** 相对项目根目录的位置，格式为 relativePath:line:column。 */
  locations: readonly string[];
  base: string | null;
  manual: string | null;
  /** 仅在带注释的文案缺译时出现，优先使用全局人工译文。 */
  fallback?: string | null;
}

export interface ReviewSnapshot {
  sourceLang: string;
  locales: readonly LangOption[];
  files: readonly string[];
  entries: readonly ReviewEntry[];
}

export interface ReviewMutationInput {
  locale: string;
  key: string;
  layer: 'base' | 'manual';
}

export interface ReviewService {
  getSnapshot(locale?: string): Promise<ReviewSnapshot>;
  /** 重新扫描可达入口；locale 决定返回快照使用哪一层译文。 */
  scan(locale?: string): Promise<ReviewSnapshot>;
  set(input: ReviewMutationInput & { value: string }): Promise<ReviewSnapshot>;
  remove(input: ReviewMutationInput): Promise<ReviewSnapshot>;
}
