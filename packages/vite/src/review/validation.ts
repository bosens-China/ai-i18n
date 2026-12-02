import { diagnosticMessage } from '@ai-i18n/core/diagnostics';
import type { ReviewMutationInput } from '@ai-i18n/core';

export class ReviewProblem extends Error {
  constructor(
    readonly code: string,
    readonly status: number,
    readonly zh: string,
    readonly en: string,
  ) {
    super(diagnosticMessage(zh, en));
  }
}

export function assertMutation(
  input: unknown,
): asserts input is ReviewMutationInput {
  if (
    !input ||
    typeof input !== 'object' ||
    !('locale' in input) ||
    typeof input.locale !== 'string' ||
    !input.locale ||
    !('key' in input) ||
    typeof input.key !== 'string' ||
    !input.key ||
    !('layer' in input) ||
    (input.layer !== 'manual' && input.layer !== 'base')
  ) {
    throw new ReviewProblem(
      'INVALID_INPUT',
      400,
      '请提供有效的语言、文案 key 和译文层。',
      'Provide a valid locale, message key and translation layer.',
    );
  }
}

export function assertUpdate(
  input: unknown,
): asserts input is ReviewMutationInput & { value: string } {
  assertMutation(input);
  if (!('value' in input) || typeof input.value !== 'string') {
    throw new ReviewProblem(
      'INVALID_INPUT',
      400,
      '译文必须是字符串。',
      'The translation must be a string.',
    );
  }
}
