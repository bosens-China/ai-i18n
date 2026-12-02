import { RefreshCw, Search, X } from 'lucide-react';
import { ALL_LOCALES } from '../hooks/use-review-session.js';
import type { ReviewMessages } from '../lib/i18n.js';
import type { ThemeMode } from '../lib/theme.js';
import type { LangOption, ReviewLayer } from '../lib/types.js';
import { cn } from '../lib/utils.js';
import { ThemeToggle } from './theme-toggle.js';
import { Button } from './ui/button.js';
import { Input } from './ui/input.js';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from './ui/select.js';

export type StatusFilter = 'all' | 'missing' | 'manual';

export interface ToolbarProps {
  messages: ReviewMessages;
  locales: readonly LangOption[];
  selection: string;
  query: string;
  status: StatusFilter;
  layer: ReviewLayer;
  view: 'entry' | 'locale';
  theme: ThemeMode;
  counts: { total: number; missing: number; manual: number };
  scanning: boolean;
  busy: boolean;
  onSelectionChange: (selection: string) => void;
  onQueryChange: (query: string) => void;
  onStatusChange: (status: StatusFilter) => void;
  onLayerChange: (layer: ReviewLayer) => void;
  onViewChange: (view: 'entry' | 'locale') => void;
  onThemeToggle: () => void;
  onRescan: () => void;
}

const FILTERS: readonly StatusFilter[] = ['all', 'missing', 'manual'];

/** 顶部工具栏：语言切换、搜索、状态筛选与重新扫描。 */
export function Toolbar({
  messages,
  locales,
  selection,
  query,
  status,
  layer,
  view,
  theme,
  counts,
  scanning,
  busy,
  onSelectionChange,
  onQueryChange,
  onStatusChange,
  onLayerChange,
  onViewChange,
  onThemeToggle,
  onRescan,
}: ToolbarProps) {
  const labels: Record<StatusFilter, string> = {
    all: messages.filterAll,
    missing: messages.filterMissing,
    manual: messages.filterManual,
  };

  return (
    <header className="flex h-14 flex-none items-center gap-3 border-b border-border bg-card/80 px-4 backdrop-blur">
      <div className="flex flex-none items-center gap-2">
        <span className="size-2 rounded-full bg-primary" aria-hidden="true" />
        <h1 className="text-[13px] font-semibold tracking-tight">
          {messages.title}
        </h1>
      </div>

      <div className="ml-auto flex flex-1 items-center justify-end gap-2">
        <Select
          value={selection}
          onValueChange={onSelectionChange}
          disabled={locales.length === 0 || busy}
        >
          <SelectTrigger className="w-44" aria-label={messages.localeLabel}>
            <SelectValue placeholder={messages.noTargetLocale} />
          </SelectTrigger>
          <SelectContent>
            {locales.length > 1 ? (
              <SelectItem value={ALL_LOCALES}>{messages.allLocales}</SelectItem>
            ) : null}
            {locales.map((option) => (
              <SelectItem key={option.value} value={option.value}>
                {option.label && option.label !== option.value
                  ? `${option.label} (${option.value})`
                  : option.value}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <div className="relative w-72">
          <Search className="pointer-events-none absolute top-1/2 left-2 size-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input
            type="search"
            value={query}
            placeholder={messages.searchPlaceholder}
            aria-label={messages.searchPlaceholder}
            autoComplete="off"
            className="pr-7 pl-7"
            onChange={(event) => onQueryChange(event.target.value)}
          />
          {query ? (
            <button
              type="button"
              aria-label={messages.clearSearch}
              title={messages.clearSearch}
              onClick={() => onQueryChange('')}
              className="absolute top-1/2 right-1.5 -translate-y-1/2 rounded-sm p-0.5 text-muted-foreground hover:text-foreground"
            >
              <X className="size-3.5" />
            </button>
          ) : null}
        </div>

        <div
          data-slot="layer-switch"
          role="group"
          aria-label={messages.editLayer}
          title={messages.editLayer}
          className="flex items-center gap-0.5 rounded-md border border-border bg-secondary/60 p-0.5"
        >
          {(['base', 'manual'] as const).map((item) => (
            <button
              key={item}
              type="button"
              aria-pressed={layer === item}
              onClick={() => onLayerChange(item)}
              className={cn(
                'rounded-sm px-2 py-1 text-[11.5px] font-medium transition-colors',
                layer === item
                  ? item === 'manual'
                    ? 'bg-card text-manual shadow-xs'
                    : 'bg-card text-foreground shadow-xs'
                  : 'text-muted-foreground hover:text-foreground',
              )}
            >
              {item === 'base' ? messages.baseLabel : messages.manualLabel}
            </button>
          ))}
        </div>

        <span className="mx-0.5 h-5 w-px bg-border" aria-hidden="true" />

        <div
          data-slot="status-filter"
          role="group"
          aria-label={messages.filterAll}
          className="flex items-center gap-0.5 rounded-md border border-border bg-secondary/60 p-0.5"
        >
          {FILTERS.map((item) => (
            <button
              key={item}
              type="button"
              aria-pressed={status === item}
              onClick={() => onStatusChange(item)}
              className={cn(
                'flex items-center gap-1 rounded-sm px-2 py-1 text-[11.5px] font-medium transition-colors',
                status === item
                  ? 'bg-card text-foreground shadow-xs'
                  : 'text-muted-foreground hover:text-foreground',
              )}
            >
              {labels[item]}
              <span
                className={cn(
                  'font-mono text-[10.5px]',
                  item === 'missing' && counts.missing > 0
                    ? 'text-destructive'
                    : 'text-muted-foreground/80',
                )}
              >
                {item === 'all' ? counts.total : counts[item]}
              </span>
            </button>
          ))}
        </div>

        {locales.length > 1 ? (
          <div
            data-slot="view-switch"
            role="group"
            aria-label={messages.viewByEntry}
            className="flex items-center gap-0.5 rounded-md border border-border bg-secondary/60 p-0.5"
          >
            {(['entry', 'locale'] as const).map((item) => (
              <button
                key={item}
                type="button"
                aria-pressed={view === item}
                onClick={() => onViewChange(item)}
                className={cn(
                  'rounded-sm px-2 py-1 text-[11.5px] font-medium transition-colors',
                  view === item
                    ? 'bg-card text-foreground shadow-xs'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                {item === 'entry'
                  ? messages.viewByEntry
                  : messages.viewByLocale}
              </button>
            ))}
          </div>
        ) : null}

        <ThemeToggle
          mode={theme}
          messages={messages}
          onToggle={onThemeToggle}
        />

        <Button
          variant="secondary"
          size="sm"
          disabled={busy}
          onClick={onRescan}
        >
          <RefreshCw className={cn(scanning && 'animate-spin')} />
          {scanning ? messages.rescanning : messages.rescan}
        </Button>
      </div>
    </header>
  );
}
