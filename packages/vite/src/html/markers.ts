export const TEXT_MARKER = 'data-ai-i18n-text';
export const ATTRIBUTE_MARKER_PREFIX = 'data-ai-i18n-attr-';
export const COMMENT_MARKER_PREFIX = 'ai-i18n:';

export interface HtmlBinding {
  kind: 'text' | 'comment' | 'attribute';
  messageId: string;
  source: string;
  comment?: string;
  marker: string;
  attribute?: string;
}
