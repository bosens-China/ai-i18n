import type { ReviewEntry } from '@ai-i18n/vite/review-protocol';
import { Check, Pencil, X } from 'lucide-react';
import { useRef, useState } from 'react';
import type { ReviewMessages } from '../lib/i18n.js';
import { layerValue } from '../lib/drafts.js';
import { validatePlaceholders } from '../lib/placeholders.js';
import type { Drafts, Pending, ReviewLayer } from '../lib/types.js';
import { cn } from '../lib/utils.js';
import { Badge } from './ui/badge.js';
import { Button } from './ui/button.js';
import { Textarea } from './ui/textarea.js';

export interface LayerRowProps {
  entry: ReviewEntry;
  layer: ReviewLayer;
  locale: string;
  /** 多语言视图下显示语言代码，单语言视图下显示文件名。 */
  showLocale: boolean;
  /** 另一层已有译文时的提示值（多语言视图用徽标展示）。 */
  overrideValue?: string | null;
  messages: ReviewMessages;
  drafts: Drafts;
  pending: Pending;
  busy: boolean;
  draft: string | undefined;
  pendingAction: 'save' | 'remove' | null;
  onDraftChange: (
    key: string,
    layer: ReviewLayer,
    value: string,
    reset?: boolean,
  ) => void;
  onSave: (entry: ReviewEntry, layer: ReviewLayer, value: string) => void;
  onRemove: (entry: ReviewEntry, layer: ReviewLayer) => void;
  onBlocked: (reason: 'unchanged' | 'invalid') => void;
}

function effectiveLayer(entry: ReviewEntry): ReviewLayer | null {
  if (entry.manual !== null) return 'manual';
  if (entry.base !== null) return 'base';
  return null;
}

/** 一层译文：默认只读一行，点「编辑」后就地展开输入框。 */
export function LayerRow({
  entry,
  layer,
  locale,
  showLocale,
  overrideValue = null,
  messages,
  busy,
  draft,
  pendingAction,
  onDraftChange,
  onSave,
  onRemove,
  onBlocked,
}: LayerRowProps) {
  const serverValue = layerValue(entry, layer);
  const isEffective = effectiveLayer(entry) === layer;
  const [editing, setEditing] = useState(draft !== undefined);
  const [value, setValue] = useState(draft ?? serverValue ?? '');
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const disabled = busy || pendingAction !== null;
  const check = validatePlaceholders(entry.source, value);
  const dirty = value !== (serverValue ?? '');
  const showInvalid = !check.valid && value.length > 0;
  const isManual = layer === 'manual';
  const label = isManual ? messages.manualLabel : messages.baseLabel;
  // 只有两层都有值时，"当前生效"才有信息量；否则唯一的值显然就是生效值。
  const otherHasValue = isManual ? entry.base !== null : entry.manual !== null;
  // 整条文案缺译时，把基础层的入口做成主按钮，指向"补一条译文"这个动作。
  const needsTranslation =
    serverValue === null &&
    entry.base === null &&
    entry.manual === null &&
    layer === 'base';

  function startEditing() {
    if (disabled) return;
    setValue(draft ?? serverValue ?? '');
    setEditing(true);
    requestAnimationFrame(() => {
      const node = textareaRef.current;
      if (!node) return;
      autoResize(node);
      node.focus();
      node.setSelectionRange(node.value.length, node.value.length);
    });
  }

  function stopEditing(reset: boolean) {
    setEditing(false);
    if (reset) {
      setValue(serverValue ?? '');
      onDraftChange(entry.key, layer, serverValue ?? '', true);
    }
  }

  function submit() {
    if (disabled || !dirty || !check.valid) return;
    onSave(entry, layer, value);
  }

  return (
    <div
      data-slot="layer-row"
      data-layer={layer}
      data-editing={editing || undefined}
      data-effective={isEffective || undefined}
      data-invalid={showInvalid || undefined}
      className={cn(
        'flex flex-col gap-1 border-l-2 border-transparent py-1.5 pl-3',
        editing && 'border-l-primary',
        !editing && showInvalid && 'border-l-destructive',
        !editing && !showInvalid && isEffective && 'border-l-border',
        !editing &&
          !showInvalid &&
          isManual &&
          isEffective &&
          'border-l-manual',
      )}
    >
      <div className="flex min-h-6 items-center gap-2">
        {showLocale ? null : (
          <span
            className={cn(
              'text-xs font-semibold text-muted-foreground',
              isManual && isEffective && 'text-manual',
            )}
          >
            {label}
          </span>
        )}
        {showLocale ? (
          <code className="rounded bg-secondary px-1 font-mono text-[10.5px] text-muted-foreground">
            {locale}
          </code>
        ) : (
          <code className="font-mono text-[10.5px] text-muted-foreground/80">
            {isManual ? `${locale}.manual.json` : `${locale}.json`}
          </code>
        )}
        {!editing && serverValue === null ? (
          <span className="text-[12px] text-muted-foreground/70 italic">
            {messages.notFilled}
          </span>
        ) : null}
        {showLocale && overrideValue !== null ? (
          <>
            <Badge variant="manual">{messages.overridden}</Badge>
            <span
              className="min-w-0 max-w-[18rem] truncate text-[11.5px] text-muted-foreground"
              title={overrideValue}
            >
              {overrideValue}
            </span>
          </>
        ) : null}
        {isEffective && otherHasValue && !editing ? (
          <Badge variant="outline" className="font-normal">
            {messages.effective}
          </Badge>
        ) : null}
        {dirty && !editing ? (
          <span className="inline-flex items-center gap-1 text-[11px] text-primary">
            <span className="size-1.5 rounded-full bg-primary" />
            {messages.unsaved}
          </span>
        ) : null}
        <span className="flex-1" />
        {editing ? null : (
          <Button
            data-slot="layer-edit"
            variant={needsTranslation ? 'default' : 'ghost'}
            size="xs"
            className={
              needsTranslation
                ? undefined
                : 'text-muted-foreground opacity-70 hover:opacity-100'
            }
            onClick={startEditing}
            disabled={disabled}
          >
            <Pencil />
            {needsTranslation ? messages.fillTranslation : messages.edit}
          </Button>
        )}
      </div>

      {editing ? (
        <div className="flex flex-col gap-1.5">
          <Textarea
            ref={textareaRef}
            aria-label={label}
            value={value}
            disabled={disabled}
            placeholder={
              isManual ? messages.manualPlaceholder : messages.basePlaceholder
            }
            className={cn(
              showInvalid &&
                'border-destructive focus-visible:ring-destructive/25',
            )}
            onInput={(event) => autoResize(event.currentTarget)}
            onChange={(event) => {
              setValue(event.target.value);
              onDraftChange(entry.key, layer, event.target.value);
            }}
            onKeyDown={(event) => {
              if (
                (event.metaKey || event.ctrlKey) &&
                event.key.toLowerCase() === 's'
              ) {
                event.preventDefault();
                if (disabled) return;
                if (!dirty) return onBlocked('unchanged');
                if (!check.valid) return onBlocked('invalid');
                submit();
                return;
              }
              if (event.key === 'Escape') {
                event.preventDefault();
                stopEditing(true);
              }
            }}
          />
          {showInvalid ? (
            <p className="font-mono text-[11.5px] font-medium text-destructive">
              {messages.placeholderMismatch(check.missing, check.extra)}
            </p>
          ) : null}
          <div className="flex items-center gap-1.5">
            <span className="text-[11px] text-muted-foreground">
              {messages.shortcutHint}
            </span>
            <span className="flex-1" />
            {serverValue !== null ? (
              <Button
                data-slot="layer-clear"
                variant="ghost"
                size="xs"
                className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                disabled={disabled}
                onClick={() => onRemove(entry, layer)}
              >
                {pendingAction === 'remove'
                  ? messages.clearing
                  : messages.clear}
              </Button>
            ) : null}
            <Button
              data-slot="layer-cancel"
              variant="ghost"
              size="xs"
              disabled={disabled}
              onClick={() => stopEditing(true)}
            >
              <X />
              {messages.cancel}
            </Button>
            <Button
              data-slot="layer-save"
              size="xs"
              disabled={disabled || !dirty || !check.valid}
              onClick={submit}
            >
              <Check />
              {pendingAction === 'save' ? messages.saving : messages.save}
            </Button>
          </div>
        </div>
      ) : serverValue === null ? null : (
        <p className="text-[13px] leading-relaxed whitespace-pre-wrap break-words">
          {serverValue}
        </p>
      )}
    </div>
  );
}

function autoResize(node: HTMLTextAreaElement) {
  node.style.height = 'auto';
  node.style.height = `${Math.min(node.scrollHeight, 260)}px`;
}
