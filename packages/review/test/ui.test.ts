// @vitest-environment happy-dom
import type { ReviewSnapshot } from '@ai-i18n/vite/review-protocol';
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { beforeEach, expect, test, vi } from 'vitest';
import { App } from '../ui/app.js';

function snapshot(base: string | null, manual: string | null): ReviewSnapshot {
  return {
    sourceLang: 'zh-CN',
    locales: [
      { value: 'zh-CN', label: '中文' },
      { value: 'en-US', label: 'English' },
      { value: 'ja-JP', label: '日本語' },
    ],
    files: ['src/App.vue'],
    entries: [
      {
        key: '保存',
        source: '保存',
        locations: ['src/App.vue:3:5'],
        base,
        manual,
      },
    ],
  };
}

/** 按 `?locale=` 返回不同快照，模拟真实的多语言接口。 */
function mockApi() {
  const fetchMock = vi.fn(async (input: string, init?: RequestInit) => {
    const url = new URL(String(input), 'http://localhost/__ai-i18n/');
    if (url.pathname.endsWith('/set')) {
      const body = JSON.parse(String(init?.body)) as { locale: string };
      const next = snapshot('Save', null);
      return respond(next, body.locale);
    }
    const locale = url.searchParams.get('locale') ?? 'en-US';
    return respond(
      locale === 'ja-JP' ? snapshot(null, null) : snapshot('Save', null),
      locale,
    );
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

function respond(data: ReviewSnapshot, locale: string) {
  return {
    ok: true,
    status: 200,
    text: async () => JSON.stringify({ ...data, locale }),
  };
}

async function mount(waitForCard = true) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  (globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;
  const container = document.createElement('div');
  document.body.append(container);
  let root: Root | undefined;
  await act(async () => {
    root = createRoot(container);
    root.render(createElement(App));
  });
  if (waitForCard)
    await act(async () => {
      await vi.waitFor(() =>
        expect(
          container.querySelectorAll('[data-slot="entry-card"]').length,
        ).toBe(1),
      );
    });
  return { container, root: root! };
}

function click(node: Element | null | undefined) {
  expect(node).toBeTruthy();
  node!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
}

beforeEach(() => {
  localStorage.clear();
  document.body.innerHTML = '';
  // happy-dom 没有布局：给虚拟列表一个固定可视区域，否则渲染不出行。
  const rect = {
    width: 900,
    height: 132,
    top: 0,
    left: 0,
    right: 900,
    bottom: 132,
    x: 0,
    y: 0,
  };
  Object.defineProperty(HTMLElement.prototype, 'clientHeight', {
    configurable: true,
    get: () => 900,
  });
  Object.defineProperty(HTMLElement.prototype, 'offsetHeight', {
    configurable: true,
    get: () => 132,
  });
  Object.defineProperty(HTMLElement.prototype, 'getBoundingClientRect', {
    configurable: true,
    value: () => ({ ...rect, toJSON: () => rect }),
  });
});

test('retries and recovers from a failed initial snapshot request', async () => {
  const fetchMock = mockApi().mockRejectedValueOnce(new Error('offline'));
  const { container, root } = await mount(false);
  try {
    const findRetry = () =>
      Array.from(container.querySelectorAll('button')).find((button) =>
        /^(Retry|重试)$/.test(button.textContent?.trim() ?? ''),
      );
    await act(async () => {
      await vi.waitFor(() => expect(findRetry()).toBeTruthy());
    });
    await act(async () => click(findRetry()));
    await act(async () => {
      await vi.waitFor(() =>
        expect(
          container.querySelector('[data-slot="entry-card"]'),
        ).toBeTruthy(),
      );
    });
    expect(
      fetchMock.mock.calls.filter(([url]) => url === 'api/snapshot'),
    ).toHaveLength(2);
  } finally {
    await act(async () => root.unmount());
  }
});

test('shows every target locale per card and writes to the row that was edited', async () => {
  const fetchMock = mockApi();
  const { container, root } = await mount();

  const card = container.querySelector<HTMLElement>(
    '[data-slot="entry-card"]',
  )!;
  const rows = Array.from(
    card.querySelectorAll<HTMLElement>('[data-slot="layer-row"]'),
  );
  // 默认「全部语言」：每个目标语言一行。
  expect(rows.map((row) => row.textContent?.includes('en-US'))).toEqual([
    true,
    false,
  ]);
  expect(rows.map((row) => row.textContent?.includes('ja-JP'))).toEqual([
    false,
    true,
  ]);
  // 只在 ja-JP 缺译时，整条文案仍标为缺译。
  expect(card.dataset.missing).toBe('true');

  // 点 en-US 行的「编辑」：编辑器载入该语言的当前值。
  await act(async () =>
    click(rows[0]!.querySelector('[data-slot="layer-edit"]')),
  );
  const textarea = rows[0]!.querySelector<HTMLTextAreaElement>('textarea')!;
  expect(textarea.value).toBe('Save');

  // 「清空」写请求必须带这一行的语言与层。
  await act(async () => {
    click(rows[0]!.querySelector('[data-slot="layer-clear"]'));
    await Promise.resolve();
  });
  const writeCall = fetchMock.mock.calls.find(([url]) =>
    String(url).includes('/remove'),
  );
  expect(writeCall).toBeTruthy();
  expect(JSON.parse(String(writeCall![1]?.body))).toEqual({
    locale: 'en-US',
    key: '保存',
    layer: 'base',
  });

  await act(async () => root.unmount());
});

test('can focus a single locale and switch the edited layer', async () => {
  localStorage.setItem('ai-i18n:review-selection', 'en-US');
  const fetchMock = mockApi();
  const { container, root } = await mount();

  const card = container.querySelector<HTMLElement>(
    '[data-slot="entry-card"]',
  )!;
  // 单语言视图不再逐行标注语言，改为文件名。
  expect(card.textContent).toContain('en-US.json');
  // 默认目标语言由 meta 请求直接回填缓存，冷启动不得重复拉取。
  expect(
    fetchMock.mock.calls.filter(([url]) =>
      String(url).startsWith('api/snapshot'),
    ),
  ).toHaveLength(1);

  // 切换到人工校准后，编辑的是 manual 层。
  const manualBtn = container.querySelectorAll<HTMLButtonElement>(
    '[data-slot="layer-switch"] button',
  )[1];
  await act(async () => click(manualBtn));
  const row = card.querySelector<HTMLElement>('[data-slot="layer-row"]')!;
  expect(row.dataset.layer).toBe('manual');

  await act(async () => root.unmount());
});

test('does not duplicate-fetch the default locale snapshot on initial load', async () => {
  const fetchMock = mockApi();
  const { root } = await mount();
  try {
    const urls = fetchMock.mock.calls
      .map(([url]) => String(url))
      .filter((url) => url.startsWith('api/snapshot'));
    expect(urls).toEqual(['api/snapshot', 'api/snapshot?locale=ja-JP']);
  } finally {
    await act(async () => root.unmount());
  }
});
