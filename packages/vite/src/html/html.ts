import MagicString from 'magic-string';
import { parse, type DefaultTreeAdapterTypes } from 'parse5';
import type { ExtractedMessage } from '@ai-i18n/analyzer';
import { formatTemplateMessage } from '@ai-i18n/core';
import { escapeHtmlAttribute, escapeHtmlText } from '../shared/html-escape.js';
import {
  ATTRIBUTE_MARKER_PREFIX,
  COMMENT_MARKER_PREFIX,
  TEXT_MARKER,
  type HtmlBinding,
} from './markers.js';
import {
  extractHtmlExpression,
  htmlWarning,
  ownInitialValue,
} from './expression.js';
import type { HtmlExtractor } from './options.js';

export { htmlBridgeCode } from './bridge.js';
export {
  html,
  type HtmlExtractor,
  type HtmlExtractorOptions,
} from './options.js';

export interface HtmlTransformResult {
  code: string;
  messages: ExtractedMessage[];
  warnings: Array<{ line: number; column: number; message: string }>;
  bindings: HtmlBinding[];
}

export type { HtmlBinding } from './markers.js';

export function isTransformedHtml(source: string): boolean {
  return (
    source.includes(TEXT_MARKER) ||
    source.includes(COMMENT_MARKER_PREFIX) ||
    source.includes(ATTRIBUTE_MARKER_PREFIX)
  );
}

export function transformHtml(
  source: string,
  filename: string,
  extractor: HtmlExtractor,
  initialValues?: Readonly<Record<string, string | null>>,
): HtmlTransformResult {
  const document = parse(source, { sourceCodeLocationInfo: true });
  const transformed = new MagicString(source);
  const messages = new Map<string, ExtractedMessage>();
  const warnings: HtmlTransformResult['warnings'] = [];
  const bindings: HtmlBinding[] = [];
  const seenBindings = new Set<string>();
  let lineStarts: number[] | undefined;
  let commentMarker = 0;
  const locate = (offset: number) => {
    lineStarts ??= buildLineStarts(source);
    return sourcePosition(lineStarts, offset);
  };

  walk(document, (node) => {
    if (isTextNode(node)) {
      const location = node.sourceCodeLocation;
      const parent = node.parentNode;
      if (!location || !isElement(parent) || shouldSkipElement(parent)) return;
      const expression = node.value.trim();
      if (!looksLikeTranslation(expression)) return;
      const extracted = extractHtmlExpression(expression, filename);
      const position = locate(location.startOffset + leading(node.value));
      if (!extracted.message) {
        warnings.push({ ...position, message: htmlWarning(extracted.reason) });
        return;
      }
      const { message } = extracted;
      addMessage(messages, message, position);
      const initialValue = formatTemplateMessage(
        ownInitialValue(initialValues, message.id) ?? message.source,
        [],
      );
      const before = node.value.slice(0, leading(node.value));
      const after = node.value.slice(node.value.length - trailing(node.value));
      const replacement = `${before}${escapeHtmlText(initialValue)}${after}`;
      if (
        parent.childNodes.length === 1 &&
        parent.sourceCodeLocation?.startTag
      ) {
        const marker = encodeURIComponent(message.id);
        insertAttribute(
          transformed,
          source,
          parent,
          `${TEXT_MARKER}="${marker}"`,
        );
        const bindingKey = `text\0${marker}`;
        if (!seenBindings.has(bindingKey)) {
          seenBindings.add(bindingKey);
          bindings.push({
            kind: 'text',
            messageId: message.id,
            source: message.source,
            ...(message.comment ? { comment: message.comment } : {}),
            marker,
          });
        }
        transformed.overwrite(
          location.startOffset,
          location.endOffset,
          replacement,
        );
      } else {
        const marker = String(commentMarker++);
        bindings.push({
          kind: 'comment',
          messageId: message.id,
          source: message.source,
          ...(message.comment ? { comment: message.comment } : {}),
          marker,
        });
        transformed.overwrite(
          location.startOffset,
          location.endOffset,
          `<!--${COMMENT_MARKER_PREFIX}${marker}-->${replacement}`,
        );
      }
      return;
    }

    if (!isElement(node) || shouldSkipElement(node)) return;
    for (const attribute of node.attrs) {
      if (!extractor.attributes.includes(attribute.name)) continue;
      const expression = attribute.value.trim();
      if (!looksLikeTranslation(expression)) continue;
      const location = node.sourceCodeLocation?.attrs?.[attribute.name];
      if (!location) continue;
      const valueRange = attributeValueRange(
        source,
        location.startOffset,
        location.endOffset,
      );
      const position = locate(valueRange.start);
      const extracted = extractHtmlExpression(expression, filename);
      if (!extracted.message) {
        warnings.push({ ...position, message: htmlWarning(extracted.reason) });
        continue;
      }
      const { message } = extracted;
      addMessage(messages, message, position);
      const marker = encodeURIComponent(message.id);
      insertAttribute(
        transformed,
        source,
        node,
        `${ATTRIBUTE_MARKER_PREFIX}${attribute.name}="${marker}"`,
      );
      const escapedValue = escapeHtmlAttribute(
        formatTemplateMessage(
          ownInitialValue(initialValues, message.id) ?? message.source,
          [],
        ),
      );
      transformed.overwrite(
        valueRange.start,
        valueRange.end,
        // 无引号属性统一补双引号，避免译文含空格或特殊字符破坏 HTML 结构。
        valueRange.quoted ? escapedValue : `"${escapedValue}"`,
      );
      const bindingKey = `attribute\0${attribute.name}\0${marker}`;
      if (!seenBindings.has(bindingKey)) {
        seenBindings.add(bindingKey);
        bindings.push({
          kind: 'attribute',
          messageId: message.id,
          source: message.source,
          ...(message.comment ? { comment: message.comment } : {}),
          marker,
          attribute: attribute.name,
        });
      }
    }
  });

  return {
    code: transformed.toString(),
    messages: [...messages.values()],
    warnings,
    bindings,
  };
}

function walk(
  node: DefaultTreeAdapterTypes.Node,
  visit: (node: DefaultTreeAdapterTypes.Node) => void,
): void {
  visit(node);
  if ('childNodes' in node) {
    for (const child of node.childNodes) walk(child, visit);
  }
}

function isElement(
  node: DefaultTreeAdapterTypes.Node | null,
): node is DefaultTreeAdapterTypes.Element {
  return Boolean(node && 'tagName' in node);
}

function isTextNode(
  node: DefaultTreeAdapterTypes.Node,
): node is DefaultTreeAdapterTypes.TextNode {
  return node.nodeName === '#text' && 'value' in node;
}

function shouldSkipElement(element: DefaultTreeAdapterTypes.Element): boolean {
  return (
    element.tagName === 'script' ||
    element.tagName === 'style' ||
    element.tagName === 'template'
  );
}

function insertAttribute(
  transformed: MagicString,
  source: string,
  element: DefaultTreeAdapterTypes.Element,
  attribute: string,
): void {
  const startTag = element.sourceCodeLocation?.startTag;
  if (!startTag) return;
  const offset =
    startTag.endOffset - (source[startTag.endOffset - 2] === '/' ? 2 : 1);
  transformed.appendLeft(offset, ` ${attribute}`);
}

function attributeValueRange(source: string, start: number, end: number) {
  const raw = source.slice(start, end);
  const equals = raw.indexOf('=');
  if (equals < 0) return { start: end, end, quoted: false };
  let valueStart = equals + 1;
  while (/\s/.test(raw[valueStart] ?? '')) valueStart += 1;
  const quote = raw[valueStart];
  if (quote === '"' || quote === "'") {
    return {
      start: start + valueStart + 1,
      end: start + raw.lastIndexOf(quote),
      quoted: true,
    };
  }
  let valueEnd = valueStart;
  while (valueEnd < raw.length && !/\s/.test(raw[valueEnd]!)) valueEnd += 1;
  return {
    start: start + valueStart,
    end: start + valueEnd,
    quoted: false,
  };
}

function addMessage(
  messages: Map<string, ExtractedMessage>,
  message: ExtractedMessage,
  location: { line: number; column: number },
): void {
  const key = message.id;
  const previous = messages.get(key);
  if (previous) previous.locations.push(location);
  else messages.set(key, { ...message, locations: [location] });
}

function buildLineStarts(source: string): number[] {
  const starts = [0];
  for (let index = 0; index < source.length; index += 1) {
    if (source.charCodeAt(index) === 10) starts.push(index + 1);
  }
  return starts;
}

function sourcePosition(lineStarts: readonly number[], offset: number) {
  let low = 0;
  let high = lineStarts.length - 1;
  while (low < high) {
    const mid = (low + high + 1) >> 1;
    if (lineStarts[mid]! <= offset) low = mid;
    else high = mid - 1;
  }
  return { line: low + 1, column: offset - lineStarts[low]! };
}

function leading(value: string): number {
  return value.length - value.trimStart().length;
}

function trailing(value: string): number {
  return value.length - value.trimEnd().length;
}

function looksLikeTranslation(value: string): boolean {
  return /^t\s*\(/.test(value);
}
