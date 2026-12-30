import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { Toaster, toast } from 'sonner';
import { EntryList, type ListRow } from './components/entry-list.js';
import { FileTree } from './components/file-tree.js';
import { Toolbar } from './components/toolbar.js';
import {
  ALL_LOCALES,
  useReviewSession,
  type LocaleSelection,
} from './hooks/use-review-session.js';
import { isChineseLocale } from './lib/i18n.js';
import {
  buildMultiEntries,
  filterMultiEntries,
  missingLocaleCount,
  scopeToLocale,
  summarizeMulti,
  type MultiEntry,
  type MultiStatusFilter,
} from './lib/multi.js';
import {
  applyTheme,
  nextTheme,
  readTheme,
  storeTheme,
  watchSystemTheme,
} from './lib/theme.js';
import { buildFileTree, getEntryFiles } from './lib/tree.js';
import type { ReviewLayer } from './lib/types.js';

const LAYER_STORAGE_KEY = 'ai-i18n:review-layer';
const SELECTION_STORAGE_KEY = 'ai-i18n:review-selection';

function createQueryClient() {
  return new QueryClient({
    defaultOptions: {
      // 开发服务器数据变化频繁，不做长时间缓存，也不在切窗时静默刷新。
      queries: { retry: false, refetchOnWindowFocus: false, staleTime: 0 },
    },
  });
}

type ViewMode = 'entry' | 'locale';

function readStoredLayer(): ReviewLayer {
  try {
    return localStorage.getItem(LAYER_STORAGE_KEY) === 'manual'
      ? 'manual'
      : 'base';
  } catch {
    return 'base';
  }
}

function readStoredSelection(): LocaleSelection {
  try {
    return localStorage.getItem(SELECTION_STORAGE_KEY) ?? ALL_LOCALES;
  } catch {
    return ALL_LOCALES;
  }
}

function writeStorage(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    // 隐私模式或禁用存储不应阻断审校操作。
  }
}

export function App() {
  const [queryClient] = useState(createQueryClient);
  return (
    <QueryClientProvider client={queryClient}>
      <Workspace />
    </QueryClientProvider>
  );
}

function Workspace() {
  const session = useReviewSession(readStoredSelection);
  const { messages, primary, locales, selection } = session;
  const [selectedFile, setSelectedFile] = useState<string | null>(null);
  const [status, setStatus] = useState<MultiStatusFilter>('all');
  const [query, setQuery] = useState('');
  // 默认编辑基础译文；需要覆盖时切到人工校准，选择会被记住。
  const [layer, setLayer] = useState<ReviewLayer>(readStoredLayer);
  const [view, setView] = useState<ViewMode>('entry');
  const [theme, setTheme] = useState(readTheme);
  const [collapsedDirs, setCollapsedDirs] = useState<ReadonlySet<string>>(
    new Set(),
  );

  useEffect(() => {
    document.documentElement.lang = isChineseLocale() ? 'zh-CN' : 'en';
    document.title = messages.title;
  }, [messages.title]);

  // 主题：auto 时跟随系统，切换系统设置立即生效。
  useEffect(() => {
    applyTheme(theme);
    if (theme !== 'auto') return;
    return watchSystemTheme(() => applyTheme('auto'));
  }, [theme]);

  function changeLayer(next: ReviewLayer) {
    setLayer(next);
    writeStorage(LAYER_STORAGE_KEY, next);
  }

  function changeSelection(next: LocaleSelection) {
    writeStorage(SELECTION_STORAGE_KEY, next);
    session.load(next);
  }

  function toggleTheme() {
    const next = nextTheme(theme);
    setTheme(next);
    storeTheme(next);
  }

  // 重新扫描后选中的文件可能已不存在：按快照派生，避免在 effect 里同步状态。
  const currentFile =
    selectedFile !== null && primary?.files.includes(selectedFile)
      ? selectedFile
      : null;

  const codes =
    selection === ALL_LOCALES
      ? locales.map((item) => item.value)
      : [selection].filter((code) => Object.hasOwn(session.snapshots, code));
  const allEntries = primary
    ? buildMultiEntries(primary, session.snapshots, codes)
    : [];
  const summary = summarizeMulti(allEntries);
  const entries = filterMultiEntries(allEntries, {
    selectedFile: currentFile,
    status,
    query,
  });
  const scopeEntries =
    currentFile === null
      ? allEntries
      : allEntries.filter((entry) =>
          getEntryFiles(entry).includes(currentFile),
        );
  const scopeMissing = scopeEntries.reduce(
    (total, entry) => total + missingLocaleCount(entry),
    0,
  );
  const otherFilesMatches =
    currentFile !== null && entries.length === 0
      ? filterMultiEntries(allEntries, {
          selectedFile: null,
          status,
          query,
        }).length
      : 0;
  const ready = Boolean(primary) && codes.length > 0;
  const rows = buildRows(entries, codes, locales, view);
  const toggleView = locales.length > 1 ? view : 'entry';

  return (
    <div className="flex h-full flex-col">
      <Toolbar
        messages={messages}
        locales={locales}
        selection={selection}
        query={query}
        status={status}
        layer={layer}
        view={toggleView}
        theme={theme}
        counts={summary}
        scanning={session.scanning}
        busy={session.busy}
        onSelectionChange={changeSelection}
        onQueryChange={setQuery}
        onStatusChange={setStatus}
        onLayerChange={changeLayer}
        onViewChange={setView}
        onThemeToggle={toggleTheme}
        onRescan={() => void session.rescan()}
      />

      {ready ? (
        <div className="flex min-h-0 flex-1">
          <aside className="w-72 flex-none overflow-y-auto border-r border-sidebar-border bg-sidebar p-2">
            <FileTree
              nodes={buildFileTree(allEntries, missingLocaleCount)}
              collapsedDirs={collapsedDirs}
              selectedFile={currentFile}
              messages={messages}
              onSelectFile={setSelectedFile}
              onToggleDir={(path) =>
                setCollapsedDirs((current) => {
                  const next = new Set(current);
                  if (next.has(path)) next.delete(path);
                  else next.add(path);
                  return next;
                })
              }
            />
          </aside>
          <main className="flex min-w-0 flex-1 flex-col">
            <EntryList
              messages={messages}
              rows={rows}
              entryCount={entries.length}
              scopeTotal={scopeEntries.length}
              scopeMissing={scopeMissing}
              selectedFile={currentFile}
              layer={layer}
              onLayerChange={changeLayer}
              totalProjectEntries={allEntries.length}
              otherFilesMatches={otherFilesMatches}
              hasActiveFilter={status !== 'all' || query.trim().length > 0}
              busy={session.busy}
              drafts={session.drafts}
              pending={session.pending}
              onSelectFile={setSelectedFile}
              onResetFilters={() => {
                setStatus('all');
                setQuery('');
              }}
              onRescan={() => void session.rescan()}
              onDraftChange={session.setDraft}
              onSave={(locale, entry, target, value) =>
                session.save(locale, entry.key, target, value)
              }
              onRemove={(locale, entry, target) =>
                session.remove(locale, entry.key, target)
              }
              onBlocked={(reason) =>
                reason === 'invalid'
                  ? toast.error(messages.toastPlaceholderError)
                  : toast.info(messages.toastNoChanges)
              }
            />
          </main>
        </div>
      ) : (
        <StatusView
          title={
            session.loadError
              ? messages.loadFailed
              : primary
                ? messages.noTargetLocale
                : undefined
          }
          description={
            session.loadError ??
            (primary
              ? messages.noTargetLocaleDesc(primary.sourceLang)
              : messages.loading)
          }
          onRetry={session.loadError ? () => void session.retry() : undefined}
          retryLabel={messages.retry}
        />
      )}

      <Toaster
        position="bottom-right"
        richColors
        closeButton
        toastOptions={{ className: 'text-xs' }}
      />
    </div>
  );
}

/** 按文案或按语言两种组织的列表行。 */
function buildRows(
  entries: readonly MultiEntry[],
  codes: readonly string[],
  locales: readonly { value: string; label: string }[],
  view: ViewMode,
): ListRow[] {
  if (view === 'entry' || codes.length <= 1) {
    return entries.map((entry) => ({
      kind: 'card',
      id: entry.key,
      entry,
    }));
  }

  return codes.flatMap((code) => {
    const label = locales.find((item) => item.value === code)?.label ?? code;
    const scoped = entries.map((entry) => scopeToLocale(entry, code));
    const missing = scoped.reduce(
      (total, entry) => total + missingLocaleCount(entry),
      0,
    );
    return [
      {
        kind: 'heading' as const,
        id: `heading:${code}`,
        locale: code,
        label,
        total: scoped.length,
        missing,
      },
      ...scoped.map((entry) => ({
        kind: 'card' as const,
        id: `${code}:${entry.key}`,
        entry,
      })),
    ];
  });
}

function StatusView({
  title,
  description,
  onRetry,
  retryLabel,
}: {
  title?: string;
  description: string;
  onRetry?: () => void;
  retryLabel: string;
}) {
  return (
    <div className="m-auto flex max-w-sm flex-col items-center gap-2 px-6 py-12 text-center">
      {title ? <h3 className="text-sm font-semibold">{title}</h3> : null}
      <p className="text-xs leading-relaxed text-muted-foreground">
        {description}
      </p>
      {onRetry ? (
        <button
          type="button"
          onClick={onRetry}
          className="mt-1 rounded-md bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground hover:bg-primary/90"
        >
          {retryLabel}
        </button>
      ) : null}
    </div>
  );
}
