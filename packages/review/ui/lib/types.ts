import type { ReviewSnapshot } from '@ai-i18n/vite/review-protocol';

/** 快照里的语言项，避免依赖 `@ai-i18n/core` 的具体类型。 */
export type LangOption = ReviewSnapshot['locales'][number];

/** 译文分层：base 写入 <locale>.json，manual 写入 <locale>.manual.json。 */
export type ReviewLayer = 'base' | 'manual';

/** 请求中状态：保存或清空。 */
export type PendingAction = 'save' | 'remove';

/** 未保存草稿，键为 `locale\u0000key\u0000layer`。 */
export type Drafts = Readonly<Record<string, string>>;

/** 进行中的写请求，键同草稿。 */
export type Pending = Readonly<Record<string, PendingAction>>;
