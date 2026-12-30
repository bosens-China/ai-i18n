import type { ReviewEntry } from '@ai-i18n/vite/review-protocol';
import { expect, test } from 'vitest';
import {
  fieldId,
  layerValue,
  removeDraft,
  writeDraft,
} from '../ui/lib/drafts.js';
import type { Drafts } from '../ui/lib/types.js';

const empty: Drafts = {};

function entry(
  key: string,
  base: string | null = null,
  manual: string | null = null,
): ReviewEntry {
  return { key, source: key, locations: [], base, manual };
}

test('layers map to their own field ids and values', () => {
  const item = entry('save', 'Save', 'Save now');
  expect(fieldId('en-US', 'save', 'base')).not.toBe(
    fieldId('en-US', 'save', 'manual'),
  );
  expect(layerValue(item, 'base')).toBe('Save');
  expect(layerValue(item, 'manual')).toBe('Save now');
});

test('keeps a draft only while it differs from the server value', () => {
  const drafted = writeDraft(empty, 'en-US', 'save', 'base', 'Save', null);
  expect(drafted[fieldId('en-US', 'save', 'base')]).toBe('Save');
  const synced = writeDraft(drafted, 'en-US', 'save', 'base', 'Saved', 'Saved');
  expect(synced[fieldId('en-US', 'save', 'base')]).toBeUndefined();
});

test('reset drops the draft even when it matches nothing', () => {
  const drafted = writeDraft(empty, 'en-US', 'save', 'base', 'Save', null);
  const reset = writeDraft(
    drafted,
    'en-US',
    'save',
    'base',
    'Save',
    null,
    true,
  );
  expect(reset[fieldId('en-US', 'save', 'base')]).toBeUndefined();
});

test('writeDraft never mutates the input drafts', () => {
  const drafted = writeDraft(empty, 'en-US', 'save', 'base', 'Save', null);
  writeDraft(drafted, 'en-US', 'other', 'base', 'Other', null);
  expect(Object.keys(drafted)).toHaveLength(1);
  expect(removeDraft(drafted, 'en-US', 'save', 'base')).toEqual({});
});
