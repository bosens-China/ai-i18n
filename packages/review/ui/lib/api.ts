import type {
  ReviewMutationInput,
  ReviewSnapshot,
} from '@ai-i18n/vite/review-protocol';
import { getMessages, isChineseLocale } from './i18n.js';

interface ApiErrorPayload {
  error?: {
    code?: string;
    zh?: string;
    en?: string;
  };
}

export class ReviewApiError extends Error {
  constructor(
    message: string,
    readonly code?: string,
    readonly status?: number,
  ) {
    super(message);
    this.name = 'ReviewApiError';
  }
}

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(url, init);
  } catch {
    throw new ReviewApiError(getMessages().networkError, 'NETWORK_ERROR');
  }
  const text = await response.text();
  let data: unknown;
  if (text) {
    try {
      data = JSON.parse(text) as unknown;
    } catch {
      data = undefined;
    }
  }
  if (!response.ok) {
    const payload = data as ApiErrorPayload | undefined;
    const error = payload?.error;
    const localized = error
      ? isChineseLocale()
        ? (error.zh ?? error.en)
        : (error.en ?? error.zh)
      : undefined;
    throw new ReviewApiError(
      localized ?? `HTTP ${response.status}`,
      error?.code,
      response.status,
    );
  }
  return data as T;
}

export function fetchSnapshot(locale?: string): Promise<ReviewSnapshot> {
  const query = locale ? `?locale=${encodeURIComponent(locale)}` : '';
  return requestJson<ReviewSnapshot>(`api/snapshot${query}`, {
    method: 'GET',
    cache: 'no-store',
  });
}

/** 触发全量扫描，并按当前语言返回扫描后的快照。 */
export function scanEntries(locale?: string): Promise<ReviewSnapshot> {
  const query = locale ? `?locale=${encodeURIComponent(locale)}` : '';
  return requestJson<ReviewSnapshot>(`api/scan${query}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: '{}',
  });
}

export function setTranslation(
  input: ReviewMutationInput & { value: string },
): Promise<ReviewSnapshot> {
  return requestJson<ReviewSnapshot>('api/set', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
}

export function removeTranslation(
  input: ReviewMutationInput,
): Promise<ReviewSnapshot> {
  return requestJson<ReviewSnapshot>('api/remove', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
}
