import type { ReviewEntry } from '@ai-i18n/vite/review-protocol';
import { useVirtualizer } from '@tanstack/react-virtual';
import { RefreshCw } from 'lucide-react';
import { useRef } from 'react';
import type { ReviewMessages } from '../lib/i18n.js';
import type { MultiEntry } from '../lib/multi.js';
import type { Drafts, Pending, ReviewLayer } from '../lib/types.js';
import { cn } from '../lib/utils.js';
import { EntryCard } from './entry-card.js';
import { Button } from './ui/button.js';

/** 列表行：文案卡片，或「按语言」视图里的语言分组标题。 */
export type ListRow =
  | { kind: 'card'; id: string; entry: MultiEntry }
  | {
      kind: 'heading';
      id: string;
      locale: string;
      label: string;
      total: number;
      missing: number;
    };

export interface EntryListProps {
  messages: ReviewMessages;
  rows: readonly ListRow[];
  /** 命中的文案条数（按语言视图下 rows 会翻倍，标题仍按文案计数）。 */
  entryCount: number;
  scopeTotal: number;
  scopeMissing: number;
  selectedFile: string | null;
  layer: ReviewLayer;
  onLayerChange: (layer: ReviewLayer) => void;
  totalProjectEntries: number;
  otherFilesMatches: number;
  hasActiveFilter: boolean;
  busy: boolean;
  drafts: Drafts;
  pending: Pending;
  onSelectFile: (file: string | null) => void;
  onResetFilters: () => void;
  onRescan: () => void;
  onDraftChange: (
    locale: string,
    key: string,
    layer: ReviewLayer,
    value: string,
    reset?: boolean,
  ) => void;
  onSave: (
    locale: string,
    entry: ReviewEntry,
    layer: ReviewLayer,
    value: string,
  ) => void;
  onRemove: (locale: string, entry: ReviewEntry, layer: ReviewLayer) => void;
  onBlocked: (reason: 'unchanged' | 'invalid') => void;
}

function EmptyState({
  title,
  description,
  children,
}: {
  title?: string;
  description: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="m-auto flex max-w-sm flex-col items-center gap-2 px-6 py-12 text-center">
      {title ? <h3 className="text-sm font-semibold">{title}</h3> : null}
      <p className="text-xs leading-relaxed text-muted-foreground">
        {description}
      </p>
      {children ? <div className="mt-1 flex gap-2">{children}</div> : null}
    </div>
  );
}

function ListHeader({
  title,
  stats,
  pathMode,
}: {
  title: string;
  stats: React.ReactNode;
  pathMode?: boolean;
}) {
  return (
    <div className="flex h-11 flex-none items-center gap-3 border-b border-border px-4">
      <h2
        title={title}
        className={cn(
          'min-w-0 truncate text-[13px] font-semibold',
          pathMode && 'font-mono text-[12.5px]',
        )}
      >
        {title}
      </h2>
      <span className="flex-1" />
      <div className="flex flex-none items-center gap-2">{stats}</div>
    </div>
  );
}

/** 右侧：列表头 + 虚拟滚动的文案卡片，或对应的空状态。 */
export function EntryList({
  messages,
  rows,
  entryCount,
  scopeTotal,
  scopeMissing,
  selectedFile,
  layer,
  onLayerChange,
  totalProjectEntries,
  otherFilesMatches,
  hasActiveFilter,
  busy,
  drafts,
  pending,
  onSelectFile,
  onResetFilters,
  onRescan,
  onDraftChange,
  onSave,
  onRemove,
  onBlocked,
}: EntryListProps) {
  const title = selectedFile ?? messages.allEntries;
  const stats = (
    <>
      <span className="text-xs text-muted-foreground">
        {messages.entriesCount(entryCount, scopeTotal)}
      </span>
      {scopeMissing > 0 ? (
        <span className="rounded-full bg-destructive/10 px-1.5 py-px text-[11px] font-semibold text-destructive">
          {messages.missingCount(scopeMissing)}
        </span>
      ) : null}
    </>
  );

  if (totalProjectEntries === 0) {
    return (
      <div className="flex flex-1 flex-col">
        <ListHeader title={title} stats={null} />
        <EmptyState
          title={messages.emptyProject}
          description={messages.emptyProjectDesc}
        >
          <Button size="sm" disabled={busy} onClick={onRescan}>
            <RefreshCw />
            {messages.rescan}
          </Button>
        </EmptyState>
      </div>
    );
  }

  if (rows.length === 0) {
    return (
      <div className="flex flex-1 flex-col">
        <ListHeader title={title} stats={stats} />
        <EmptyState
          description={
            selectedFile !== null && otherFilesMatches > 0
              ? messages.emptyFilterInFile(otherFilesMatches)
              : messages.emptyFilter
          }
        >
          {selectedFile !== null && otherFilesMatches > 0 ? (
            <Button size="sm" onClick={() => onSelectFile(null)}>
              {messages.showAllFiles}
            </Button>
          ) : null}
          {hasActiveFilter ? (
            <Button variant="secondary" size="sm" onClick={onResetFilters}>
              {messages.resetFilters}
            </Button>
          ) : null}
        </EmptyState>
      </div>
    );
  }

  return (
    <div className="flex flex-1 flex-col overflow-hidden">
      <ListHeader
        title={title}
        pathMode={selectedFile !== null}
        stats={stats}
      />
      <VirtualRows
        rows={rows}
        messages={messages}
        layer={layer}
        onLayerChange={onLayerChange}
        selectedFile={selectedFile}
        onSelectFile={onSelectFile}
        busy={busy}
        drafts={drafts}
        pending={pending}
        onDraftChange={onDraftChange}
        onSave={onSave}
        onRemove={onRemove}
        onBlocked={onBlocked}
      />
    </div>
  );
}

function VirtualRows({
  rows,
  messages,
  layer,
  onLayerChange,
  ...cardProps
}: Pick<
  EntryListProps,
  | 'rows'
  | 'messages'
  | 'layer'
  | 'onLayerChange'
  | 'selectedFile'
  | 'onSelectFile'
  | 'busy'
  | 'drafts'
  | 'pending'
  | 'onDraftChange'
  | 'onSave'
  | 'onRemove'
  | 'onBlocked'
>) {
  const scrollRef = useRef<HTMLDivElement>(null);
  // react-hooks 无法推断虚拟列表读取 DOM 尺寸的时机，这里是官方集成方式。
  // eslint-disable-next-line react-hooks/incompatible-library
  const virtualizer = useVirtualizer({
    count: rows.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: (index) => (rows[index]?.kind === 'heading' ? 44 : 132),
    overscan: 8,
    // 无滚动容器的场景（SSR / 测试）也能渲染出首屏。
    initialRect: { width: 900, height: 900 },
  });

  return (
    <div ref={scrollRef} className="flex-1 overflow-y-auto px-4 pb-8">
      <div
        style={{ height: virtualizer.getTotalSize(), position: 'relative' }}
        className="pt-3"
      >
        {virtualizer.getVirtualItems().map((item) => {
          const row = rows[item.index]!;
          return (
            <div
              key={row.id}
              data-index={item.index}
              ref={virtualizer.measureElement}
              className="absolute top-0 left-0 w-full pb-2.5"
              style={{ transform: `translateY(${item.start}px)` }}
            >
              {row.kind === 'heading' ? (
                <div className="flex items-center gap-2 px-0.5 pt-2 pb-1">
                  <span className="font-mono text-[12px] font-semibold">
                    {row.locale}
                  </span>
                  <span className="text-[11.5px] text-muted-foreground">
                    {row.label}
                  </span>
                  <span className="flex-1" />
                  <span className="text-[11px] text-muted-foreground">
                    {messages.entriesCount(row.total, row.total)}
                  </span>
                  {row.missing > 0 ? (
                    <span className="rounded-full bg-destructive/10 px-1.5 py-px text-[11px] font-semibold text-destructive">
                      {messages.missingCount(row.missing)}
                    </span>
                  ) : null}
                </div>
              ) : (
                <EntryCard
                  entry={row.entry}
                  messages={messages}
                  layer={layer}
                  onLayerChange={onLayerChange}
                  {...cardProps}
                />
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
