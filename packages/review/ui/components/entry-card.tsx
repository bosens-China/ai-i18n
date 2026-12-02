import type { ReviewEntry } from '@ai-i18n/vite/review-protocol';
import { AlertTriangle, ArrowLeftRight } from 'lucide-react';
import { fieldId } from '../lib/drafts.js';
import {
  entryForLocale,
  isCalibratedAnywhere,
  isMissingAnywhere,
  type MultiEntry,
} from '../lib/multi.js';
import type { ReviewMessages } from '../lib/i18n.js';
import { splitTemplateSegments } from '../lib/placeholders.js';
import {
  getEntryFiles,
  getEntryLinesForFile,
  parseLocation,
} from '../lib/tree.js';
import type { Drafts, Pending, ReviewLayer } from '../lib/types.js';
import { cn } from '../lib/utils.js';
import { LayerRow } from './layer-row.js';
import { Badge } from './ui/badge.js';

export interface EntryCardProps {
  entry: MultiEntry;
  messages: ReviewMessages;
  drafts: Drafts;
  pending: Pending;
  busy: boolean;
  layer: ReviewLayer;
  onLayerChange: (layer: ReviewLayer) => void;
  selectedFile: string | null;
  onSelectFile: (file: string | null) => void;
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

function SourceText({ source }: { source: string }) {
  return (
    <span className="text-[12.5px] leading-relaxed break-words text-muted-foreground">
      {splitTemplateSegments(source).map((segment, index) =>
        segment.isToken ? (
          <code
            key={`${segment.text}-${index}`}
            className="mx-px rounded border border-ring/30 bg-primary/10 px-1 font-mono text-[11.5px] font-semibold text-primary"
          >
            {segment.text}
          </code>
        ) : (
          <span key={`text-${index}`}>{segment.text}</span>
        ),
      )}
    </span>
  );
}

function LocationChips({
  entry,
  selectedFile,
  messages,
  onSelectFile,
}: Pick<
  EntryCardProps,
  'entry' | 'selectedFile' | 'messages' | 'onSelectFile'
>) {
  const files = getEntryFiles(entry);
  const title = entry.locations.join('\n');
  const shared =
    files.length > 1 ? (
      <Badge variant="default" title={title}>
        {messages.sharedFiles(files.length)}
      </Badge>
    ) : null;

  if (selectedFile !== null) {
    const lines = getEntryLinesForFile(entry, selectedFile);
    return (
      <div className="flex flex-wrap items-center justify-end gap-1.5">
        {lines.length > 0 ? (
          <Badge
            variant="secondary"
            className="font-mono font-normal"
            title={title}
          >
            {lines.map((line) => `${messages.linePrefix}${line}`).join(', ')}
          </Badge>
        ) : null}
        {shared}
      </div>
    );
  }

  const first = entry.locations[0];
  if (!first) return <div className="flex gap-1.5">{shared}</div>;
  const parsed = parseLocation(first);
  const label =
    parsed.line === undefined ? parsed.file : `${parsed.file}:${parsed.line}`;
  return (
    <div className="flex flex-wrap items-center justify-end gap-1.5">
      <button
        type="button"
        title={title}
        onClick={() => onSelectFile(parsed.file)}
        className="cursor-pointer rounded-full border border-border bg-secondary px-1.5 py-px font-mono text-[11px] text-muted-foreground transition-colors hover:border-ring/40 hover:text-primary"
      >
        {label}
      </button>
      {shared}
    </div>
  );
}

/** 一条文案：key 优先展示，按语言列出当前编辑层的译文。 */
export function EntryCard(props: EntryCardProps) {
  const { entry, messages, drafts, pending, busy, layer } = props;
  const missing = isMissingAnywhere(entry);
  const calibrated = isCalibratedAnywhere(entry);
  const multiLocale = entry.values.length > 1;
  const otherLayer: ReviewLayer = layer === 'base' ? 'manual' : 'base';

  // 单语言视图下，把另一层已有译文作为可点击提示；多语言视图改用行内徽标。
  const single = entry.values[0];
  const otherValue =
    !multiLocale && single
      ? otherLayer === 'manual'
        ? single.manual
        : single.base
      : null;
  const otherLabel =
    otherLayer === 'manual' ? messages.manualLabel : messages.baseLabel;

  return (
    <article
      data-slot="entry-card"
      data-missing={missing || undefined}
      className={cn(
        'flex flex-col gap-1.5 rounded-lg border border-border bg-card px-3.5 py-2.5 shadow-xs',
        missing && 'border-l-[3px] border-l-destructive',
        !missing && calibrated && 'border-l-[3px] border-l-manual',
      )}
    >
      <header className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-0.5">
          <code className="font-mono text-[13px] leading-snug font-semibold break-words">
            {entry.key}
          </code>
          {entry.comment ? (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] text-muted-foreground">原文</span>
              <SourceText source={entry.source} />
            </div>
          ) : null}
        </div>
        <div className="flex flex-none flex-wrap items-center justify-end gap-1.5">
          {missing ? (
            <Badge variant="missing">{messages.statusMissing}</Badge>
          ) : null}
          <LocationChips {...props} />
        </div>
      </header>

      {entry.comment && missing && entry.values[0]?.fallback ? (
        <div className="flex items-start gap-1.5 rounded-md border border-amber-500/30 bg-amber-500/10 px-2.5 py-1.5 text-[12px] text-amber-700 dark:text-amber-300">
          <AlertTriangle className="mt-0.5 size-3.5 flex-none" />
          <span>{messages.fallbackNotice(entry.values[0].fallback)}</span>
        </div>
      ) : null}

      <div className="flex flex-col divide-y divide-border border-t border-border">
        {entry.values.map((value) => {
          const localeEntry = entryForLocale(entry, value);
          const overrideValue =
            multiLocale && layer === 'base' && value.manual !== null
              ? value.manual
              : null;
          return (
            <LayerRow
              // 切换语言或编辑层时重建，避免沿用上一层的本地输入状态。
              key={`${value.code}:${layer}`}
              entry={localeEntry}
              layer={layer}
              locale={value.code}
              showLocale={multiLocale}
              overrideValue={overrideValue}
              messages={messages}
              drafts={drafts}
              pending={pending}
              busy={busy}
              draft={drafts[fieldId(value.code, entry.key, layer)]}
              pendingAction={
                pending[fieldId(value.code, entry.key, layer)] ?? null
              }
              onDraftChange={(key, target, text, reset) =>
                props.onDraftChange(value.code, key, target, text, reset)
              }
              onSave={(localeEntry, target, text) =>
                props.onSave(value.code, localeEntry, target, text)
              }
              onRemove={(localeEntry, target) =>
                props.onRemove(value.code, localeEntry, target)
              }
              onBlocked={props.onBlocked}
            />
          );
        })}
      </div>

      {otherValue !== null && single ? (
        <button
          type="button"
          title={messages.switchLayer(otherLabel)}
          onClick={() => props.onLayerChange(otherLayer)}
          className="flex items-center gap-1.5 self-start rounded-md px-1 py-0.5 text-[11.5px] text-muted-foreground transition-colors hover:bg-accent/60 hover:text-foreground"
        >
          <ArrowLeftRight className="size-3 flex-none" />
          <span className="max-w-full truncate">
            {otherLayer === 'manual'
              ? messages.manualNotice(otherValue)
              : messages.baseNotice(otherValue)}
          </span>
        </button>
      ) : null}
    </article>
  );
}
