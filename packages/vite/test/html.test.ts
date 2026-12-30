import { describe, expect, it } from 'vitest';
import { parse } from 'parse5';
import { createI18nRuntime } from '@ai-i18n/core';
import {
  html,
  htmlBridgeCode,
  isTransformedHtml,
  transformHtml,
} from '../src/html/html';
import { extractHtmlExpression } from '../src/html/expression';
import { aiI18nPluginApi } from '../src/plugin/api';
import { aiI18n } from '../src/plugin/plugin';
import type { ResolvedConfig } from 'vite';
import { callHook, setupPlugin } from './plugin-test-utils';

describe('HTML extractor', () => {
  it('extracts complete text nodes and whitelisted attributes with escaping', () => {
    const source = `<!doctype html>
<html><head><title>t('控制台')</title></head><body>
  <div>普通文本</div>
  <div>t('<保存 &>')</div>
  <input placeholder="t('请输入', { comment: '表单' })" title="普通" />
  <script type="module">t('脚本不处理')</script>
</body></html>`;
    const result = transformHtml(source, '/workspace/index.html', html());

    expect(result.messages.map((message) => message.id)).toEqual([
      '控制台',
      '<保存 &>',
      '请输入#表单',
    ]);
    expect(result.code).toContain('<title data-ai-i18n-text="');
    expect(result.code).toContain('&lt;保存 &amp;&gt;');
    expect(result.code).toMatch(
      /<input placeholder="请输入" title="普通"\s+data-ai-i18n-attr-placeholder=/,
    );
    expect(result.code).toContain(
      '<script type="module">t(\'脚本不处理\')</script>',
    );
    expect(result.code).toContain('<div>普通文本</div>');
    expect(result.warnings).toEqual([]);
  });

  it('uses comment markers for a text node among sibling nodes', () => {
    const result = transformHtml(
      `<div><span>前缀</span>t('尾部')</div>`,
      '/workspace/index.html',
      html(),
    );

    expect(result.code).toContain('<!--ai-i18n:0-->尾部');
    expect(result.bindings).toMatchObject([
      { kind: 'comment', messageId: '尾部', marker: '0' },
    ]);
  });

  it('renders provided initial translations with HTML escaping', () => {
    const result = transformHtml(
      `<title>t('标题')</title><input title="t('提示')">`,
      '/workspace/index.html',
      html(),
      { 标题: '<Home &>', 提示: 'Say "hi"' },
    );

    expect(result.code).toContain('&lt;Home &amp;&gt;');
    expect(result.code).toContain('title="Say &quot;hi&quot;"');
  });

  it('tracks both locations while sharing their global translation', () => {
    const source = `<p>t('保存')</p><p>t('保存')</p>`;
    const extracted = transformHtml(source, '/workspace/index.html', html());
    const result = transformHtml(source, '/workspace/index.html', html(), {
      保存: 'Save',
    });

    expect(extracted.messages[0]?.locations).toHaveLength(2);
    expect(extracted.messages[0]?.locations[0]).not.toEqual(
      extracted.messages[0]?.locations[1],
    );
    expect(extracted.bindings).toHaveLength(1);
    expect(result.code).toContain('>Save</p><p');
    expect(result.code).toContain('>Save</p>');
  });

  it('renders placeholder-shaped HTML text literally', () => {
    const result = transformHtml(
      `<p>t('示例 {{0}}')</p>`,
      '/workspace/index.html',
      html(),
      { '示例 {{=0}}': 'Example {{=0}}' },
    );

    expect(result.messages).toMatchObject([
      { id: '示例 {{=0}}', source: '示例 {{=0}}' },
    ]);
    expect(result.code).toContain('>Example {{0}}</p>');
  });

  it('leaves ordinary, mixed and invalid expressions unchanged', () => {
    const source = `<main>
      <p>前缀 t('不提取')</p>
      <p>t(props.title)</p>
      <input value="t('不在白名单')" />
    </main>`;
    const result = transformHtml(source, '/workspace/index.html', html());

    expect(result.code).toBe(source);
    expect(result.messages).toEqual([]);
    expect(result.warnings).toMatchObject([
      { message: 'HTML t() arguments must be statically extractable strings.' },
    ]);
  });

  it('extracts meta content attributes with t() by default while leaving ordinary meta content untouched', () => {
    const source = `<!doctype html>
<html><head>
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta name="description" content="t('页面简介')">
</head><body></body></html>`;
    const result = transformHtml(source, '/workspace/index.html', html(), {
      页面简介: 'Page summary',
    });

    expect(result.messages.map((message) => message.id)).toEqual(['页面简介']);
    expect(result.code).toContain(
      '<meta name="viewport" content="width=device-width, initial-scale=1.0">',
    );
    expect(result.code).toContain('content="Page summary"');
    expect(result.code).toContain('data-ai-i18n-attr-content="');
    expect(result.warnings).toEqual([]);
  });

  it('escapes apostrophes in single-quoted attributes and quotes unquoted attributes cleanly', () => {
    const singleQuoted = transformHtml(
      `<input placeholder='t("别担心")' />`,
      '/workspace/index.html',
      html(),
      { 别担心: "Don't worry" },
    );
    expect(singleQuoted.code).toContain("placeholder='Don&#39;t worry'");
    const singleDoc = parse(singleQuoted.code);
    const singleInput = (
      singleDoc.childNodes[0] as {
        childNodes: Array<{
          childNodes?: Array<{
            tagName?: string;
            attrs?: Array<{ name: string; value: string }>;
          }>;
        }>;
      }
    ).childNodes[1]?.childNodes?.find((node) => node.tagName === 'input');
    expect(
      singleInput?.attrs?.find((attr) => attr.name === 'placeholder')?.value,
    ).toBe("Don't worry");

    const unquoted = transformHtml(
      `<input title=t("提示") />`,
      '/workspace/index.html',
      html(),
      { 提示: "Don't worry" },
    );
    expect(unquoted.code).toContain('title="Don&#39;t worry"');
  });

  it('treats attribute-only transformed HTML as already transformed and keeps ProjectState intact', async () => {
    const source = `<input placeholder="t('搜索')" />`;
    const first = transformHtml(source, '/workspace/index.html', html());
    expect(isTransformedHtml(first.code)).toBe(true);

    const { plugin } = setupPlugin();
    const firstPass = await callHook<
      Promise<{ html: string; tags?: unknown[] } | void>
    >(plugin.transformIndexHtml, source, {
      filename: '/workspace/index.html',
    });
    expect(firstPass && 'html' in firstPass).toBe(true);
    const transformedHtml = (firstPass as { html: string }).html;
    const api = aiI18nPluginApi(plugin)!;
    expect(
      api
        .state()
        .snapshot()
        .extracted['index.html']?.messages.map((m) => m.id),
    ).toEqual(['搜索']);

    // 第二轮 transformIndexHtml 不应清空仅有属性翻译的 HTML 提取结果。
    await callHook<Promise<unknown>>(
      plugin.transformIndexHtml,
      transformedHtml,
      { filename: '/workspace/index.html' },
    );
    expect(
      api
        .state()
        .snapshot()
        .extracted['index.html']?.messages.map((m) => m.id),
    ).toEqual(['搜索']);
  });

  it('applies the Build language and updates HTML bindings after setLang', async () => {
    const extracted = transformHtml(
      `<title>t('标题')</title><input placeholder="t('提示')"><div><b></b>t('正文')</div>`,
      '/workspace/index.html',
      html(),
      { 标题: 'Title', 提示: 'Hint', 正文: 'Body' },
    );
    const bridge = htmlBridgeCode('index.html', extracted.bindings);
    expect(bridge).not.toContain('__registerModule');
    expect(bridge).not.toContain('__unregisterModule');
    expect(bridge).not.toContain('ai-i18n.review');
    const runtime = createI18nRuntime({
      sourceLang: 'zh-CN',
      defaultLang: 'en-US',
      locales: [
        { value: 'zh-CN', label: '中文' },
        { value: 'en-US', label: 'English' },
      ],
      loadActiveLocale: () => ({
        标题: 'Title',
        提示: 'Hint',
        正文: 'Body',
      }),
    });
    await runtime.ready;
    const text = { textContent: '' };
    const attribute = {
      value: '',
      setAttribute: (_name: string, value: string) => {
        attribute.value = value;
      },
    };
    const commentText = { nodeType: 3, nodeValue: '' };
    const commentBinding = extracted.bindings.find(
      (binding) => binding.kind === 'comment',
    )!;
    const comments = [
      {
        data: `ai-i18n:${commentBinding.marker}`,
        nextSibling: commentText,
      },
    ];
    const document = {
      querySelectorAll(selector: string) {
        if (selector.includes('data-ai-i18n-text')) return [text];
        if (selector.includes('data-ai-i18n-attr-placeholder'))
          return [attribute];
        return [];
      },
      createTreeWalker() {
        let index = 0;
        return { nextNode: () => comments[index++] ?? null };
      },
    };
    const executable = bridge
      .replace(
        /^import \{[^}]+\} from "virtual:ai-i18n\/internal";/m,
        'const { subscribe, __translate } = runtime;',
      )
      .replace(/if \(import\.meta\.hot\) \{[\s\S]*\}\s*$/, '');
    const execute = new Function(
      'runtime',
      'document',
      'NodeFilter',
      'Node',
      executable,
    );
    execute(
      {
        subscribe: runtime.subscribe,
        __translate: (_moduleId: string, messageId: string, source: string) =>
          runtime.translate(messageId, source),
      },
      document,
      { SHOW_COMMENT: 128 },
      { TEXT_NODE: 3 },
    );

    expect([text.textContent, attribute.value, commentText.nodeValue]).toEqual([
      'Title',
      'Hint',
      'Body',
    ]);
    await runtime.setLang('zh-CN');
    expect([text.textContent, attribute.value, commentText.nodeValue]).toEqual([
      '标题',
      '提示',
      '正文',
    ]);
  });

  it('distinguishes mixed t() text from dynamic args, validates attributes, and avoids prototype lookup', () => {
    const mixed = transformHtml(
      `<p>t('Hi') world</p><input title="t('A') + 'B'" />`,
      '/workspace/index.html',
      html(),
    );
    expect(mixed.messages).toEqual([]);
    expect(mixed.warnings).toHaveLength(2);
    expect(mixed.warnings[0]?.message).toContain('standalone t()');
    expect(mixed.warnings[1]?.message).toContain('standalone t()');

    // 原型键（如 toString）不应被误当作初始译文。
    const protoSafe = transformHtml(
      `<p>t('toString')</p>`,
      '/workspace/index.html',
      html(),
      {},
    );
    expect(protoSafe.code).toContain('>toString</p>');

    expect(() => html({ attributes: 'title' as never })).toThrow(
      /html\.attributes/u,
    );
  });

  it('extractHtmlExpression handles parentheses in comments and classifies mixed trailing text accurately', () => {
    const commented = extractHtmlExpression(
      "t('Hi', /* ) */ { comment: 'nav' })",
      '/workspace/index.html',
    );
    expect(commented.reason).toBeUndefined();
    expect(commented.message).toMatchObject({
      id: 'Hi#nav',
      source: 'Hi',
      comment: 'nav',
    });

    expect(
      extractHtmlExpression("t('Hi') world", '/workspace/index.html'),
    ).toEqual({ message: null, reason: 'mixed' });
    expect(
      extractHtmlExpression(
        "t('Hi', /* ) */ { comment: 'nav' }) world",
        '/workspace/index.html',
      ),
    ).toEqual({ message: null, reason: 'mixed' });
    expect(
      extractHtmlExpression("t('A') + 'B'", '/workspace/index.html'),
    ).toEqual({ message: null, reason: 'mixed' });
    expect(
      extractHtmlExpression('t(props.title)', '/workspace/index.html'),
    ).toEqual({ message: null, reason: 'invalid-args' });
  });

  it('omits await __activateModule in HTML bridge when splitChunk is false', async () => {
    const runBuildHtml = async (splitChunk?: false) => {
      const [plugin] = aiI18n({ dts: false, splitChunk });
      callHook<void>(plugin.configResolved, {
        root: '/workspace',
        command: 'build',
        build: { watch: null },
        plugins: [],
        logger: { info: () => {} },
      } as unknown as ResolvedConfig);
      const result = await callHook<
        Promise<{ html: string; tags?: Array<{ children?: string }> } | void>
      >(plugin.transformIndexHtml, `<title>t('标题')</title>`, {
        filename: '/workspace/index.html',
      });
      return result && 'tags' in result
        ? (result.tags?.find((tag) => typeof tag.children === 'string')
            ?.children ?? '')
        : '';
    };

    const singleScript = await runBuildHtml(false);
    expect(singleScript).toBeTruthy();
    expect(singleScript).not.toContain('__activateModule');
    expect(singleScript).toContain('CSS.escape');

    const splitScript = await runBuildHtml();
    expect(splitScript).toContain('await __activateModule(');
  });
});
