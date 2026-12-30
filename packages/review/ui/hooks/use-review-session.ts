import type { ReviewSnapshot } from '@ai-i18n/vite/review-protocol';
import {
  useMutation,
  useQueries,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { useState } from 'react';
import { toast } from 'sonner';
import {
  fetchSnapshot,
  removeTranslation,
  ReviewApiError,
  scanEntries,
  setTranslation,
} from '../lib/api.js';
import { fieldId, layerValue, removeDraft, writeDraft } from '../lib/drafts.js';
import { getMessages } from '../lib/i18n.js';
import type {
  Drafts,
  LangOption,
  Pending,
  PendingAction,
  ReviewLayer,
} from '../lib/types.js';

/** 语言选择：具体语言代码，或一次查看/编辑全部目标语言。 */
export const ALL_LOCALES = 'all';
export type LocaleSelection = typeof ALL_LOCALES | string;

const snapshotKey = (locale: string) => ['snapshot', locale] as const;
const META_KEY = ['snapshot', 'meta'] as const;

export function targetLocales(snapshot: ReviewSnapshot | null): LangOption[] {
  if (!snapshot) return [];
  return snapshot.locales.filter(
    (option) => option.value !== snapshot.sourceLang,
  );
}

function formatError(cause: unknown, fallback: string): string {
  if (cause instanceof ReviewApiError) return cause.message;
  if (cause instanceof Error && cause.message) return cause.message;
  return fallback;
}

/**
 * 审校会话：用 TanStack Query 管理多语言快照与写操作。
 *
 * 每种语言一个 query key，写入成功后直接回填该语言的缓存；重新扫描时整体失效。
 */
export function useReviewSession(
  initialSelection: LocaleSelection | (() => LocaleSelection) = ALL_LOCALES,
) {
  const messages = getMessages();
  const client = useQueryClient();
  const [selection, setSelection] = useState<LocaleSelection>(initialSelection);
  const [drafts, setDrafts] = useState<Drafts>({});
  const [pending, setPending] = useState<Pending>({});
  const [scanning, setScanning] = useState(false);

  // 先用默认语言的快照拿到语言列表，并直接回填首个目标语言缓存避免重复请求。
  const meta = useQuery({
    queryKey: META_KEY,
    queryFn: async () => {
      const data = await fetchSnapshot();
      const firstLocale = targetLocales(data)[0]?.value;
      if (firstLocale) client.setQueryData(snapshotKey(firstLocale), data);
      return data;
    },
    staleTime: 0,
  });
  const locales = targetLocales(meta.data ?? null);
  // 等 meta 返回后再校验持久化选择，避免冷启动时 locales 为空误重置为全部语言。
  const effectiveSelection: LocaleSelection =
    selection === ALL_LOCALES || !meta.data
      ? selection
      : locales.some((item) => item.value === selection)
        ? selection
        : ALL_LOCALES;
  const codes = !meta.data
    ? []
    : effectiveSelection === ALL_LOCALES
      ? locales.map((item) => item.value)
      : [effectiveSelection];

  const snapshotQueries = useQueries({
    queries: codes.map((code) => ({
      queryKey: snapshotKey(code),
      queryFn: () => fetchSnapshot(code),
      staleTime: 0,
      // 配合 meta 回填与写入直填，挂载时不立即重复拉取已缓存快照；失效仍会主动刷新。
      refetchOnMount: false,
    })),
  });

  const snapshots: Record<string, ReviewSnapshot> = {};
  for (const [index, code] of codes.entries()) {
    const data = snapshotQueries[index]?.data;
    if (data) snapshots[code] = data;
  }
  const primary = Object.values(snapshots)[0] ?? meta.data ?? null;
  const loading =
    meta.isLoading || snapshotQueries.some((query) => query.isLoading);
  const failure =
    meta.error ?? snapshotQueries.find((query) => query.error)?.error ?? null;
  const loadError = failure
    ? formatError(failure, messages.networkError)
    : null;
  const busy = loading || scanning || Object.keys(pending).length > 0;

  /** 切换语言选择：新语言由 query 自动拉取，已缓存的立即可见。 */
  function load(next: LocaleSelection) {
    setSelection(
      next === ALL_LOCALES || locales.some((item) => item.value === next)
        ? next
        : ALL_LOCALES,
    );
  }

  function retry() {
    return client.refetchQueries({
      queryKey: ['snapshot'],
      type: 'active',
      predicate: (query) => query.state.status === 'error',
    });
  }

  async function rescan() {
    if (busy) return;
    setScanning(true);
    try {
      const code =
        effectiveSelection === ALL_LOCALES
          ? locales[0]?.value
          : effectiveSelection;
      const scanned = await scanEntries(code);
      const isDefaultLocale = code !== undefined && code === locales[0]?.value;
      // 扫描响应已包含当前语言快照，直接回填缓存并仅失效其余语言，避免重复请求。
      if (code) client.setQueryData(snapshotKey(code), scanned);
      if (isDefaultLocale) client.setQueryData(META_KEY, scanned);
      await client.invalidateQueries({
        queryKey: ['snapshot'],
        predicate: (query) => {
          const key = query.queryKey[1];
          if (key === code) return false;
          if (key === 'meta' && isDefaultLocale) return false;
          return true;
        },
      });
      toast.success(messages.toastScanned(scanned.entries.length));
    } catch (cause) {
      toast.error(formatError(cause, messages.networkError));
    } finally {
      setScanning(false);
    }
  }

  const write = useMutation({
    mutationFn: (input: {
      locale: string;
      key: string;
      layer: ReviewLayer;
      value?: string;
    }) =>
      input.value === undefined
        ? removeTranslation({
            locale: input.locale,
            key: input.key,
            layer: input.layer,
          })
        : setTranslation({
            locale: input.locale,
            key: input.key,
            layer: input.layer,
            value: input.value,
          }),
  });

  function setDraft(
    locale: string,
    key: string,
    layer: ReviewLayer,
    value: string,
    reset = false,
  ) {
    const entry = snapshots[locale]?.entries.find((item) => item.key === key);
    const serverValue = entry ? layerValue(entry, layer) : null;
    setDrafts((current) =>
      writeDraft(current, locale, key, layer, value, serverValue, reset),
    );
  }

  async function mutate(
    locale: string,
    key: string,
    layer: ReviewLayer,
    action: PendingAction,
    value: string | undefined,
    successMessage: string,
  ) {
    if (busy) return;
    const id = fieldId(locale, key, layer);
    setPending((current) => ({ ...current, [id]: action }));
    try {
      const snapshot = await write.mutateAsync({ locale, key, layer, value });
      setDrafts((current) => removeDraft(current, locale, key, layer));
      // 写入接口本身返回该语言的最新快照，直接回填缓存，省一次请求。
      client.setQueryData(snapshotKey(locale), snapshot);
      toast.success(successMessage);
    } catch (cause) {
      toast.error(formatError(cause, messages.networkError));
      // 以服务端为准重新取快照，避免界面停留在未落盘的输入。
      await client.invalidateQueries({ queryKey: snapshotKey(locale) });
    } finally {
      setPending((current) => {
        const next = { ...current };
        delete next[id];
        return next;
      });
    }
  }

  function save(
    locale: string,
    key: string,
    layer: ReviewLayer,
    value: string,
  ): void {
    void mutate(locale, key, layer, 'save', value, messages.toastSaved);
  }

  function remove(locale: string, key: string, layer: ReviewLayer): void {
    void mutate(locale, key, layer, 'remove', undefined, messages.toastCleared);
  }

  return {
    messages,
    selection: effectiveSelection,
    snapshots,
    primary,
    locales,
    loading,
    scanning,
    loadError,
    drafts,
    pending,
    busy,
    load,
    retry,
    rescan,
    save,
    remove,
    setDraft,
  };
}

export type ReviewSession = ReturnType<typeof useReviewSession>;
