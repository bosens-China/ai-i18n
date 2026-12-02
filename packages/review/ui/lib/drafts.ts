import type { ReviewEntry } from '@ai-i18n/vite/review-protocol';
import type { Drafts, ReviewLayer } from './types.js';

const LAYERS: readonly ReviewLayer[] = ['base', 'manual'];

export function fieldId(
  locale: string,
  key: string,
  layer: ReviewLayer,
): string {
  return `${locale}\u0000${key}\u0000${layer}`;
}

export function layerValue(
  entry: Pick<ReviewEntry, 'base' | 'manual'>,
  layer: ReviewLayer,
): string | null {
  return layer === 'base' ? entry.base : entry.manual;
}

/**
 * 写入或清除一条草稿：值与服务端一致（或显式还原）时立即移除，
 * 保证快照刷新后不会留下过期输入。
 */
export function writeDraft(
  drafts: Drafts,
  locale: string,
  key: string,
  layer: ReviewLayer,
  value: string,
  serverValue: string | null,
  reset = false,
): Drafts {
  const id = fieldId(locale, key, layer);
  const next = { ...drafts };
  if (reset || (serverValue !== null && value === serverValue)) delete next[id];
  else next[id] = value;
  return next;
}

export function removeDraft(
  drafts: Drafts,
  locale: string,
  key: string,
  layer: ReviewLayer,
): Drafts {
  const next = { ...drafts };
  delete next[fieldId(locale, key, layer)];
  return next;
}

/** 丢弃已经与最新服务端值一致的残留草稿。 */
export function pruneSynced(
  drafts: Drafts,
  entries: readonly ReviewEntry[],
  locale: string,
): Drafts {
  const next = { ...drafts };
  for (const entry of entries) {
    for (const layer of LAYERS) {
      const serverValue = layerValue(entry, layer);
      const id = fieldId(locale, entry.key, layer);
      if (serverValue !== null && next[id] === serverValue) delete next[id];
    }
  }
  return next;
}
