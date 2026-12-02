import { describe, expect, it } from 'vitest';
import { protectReleaseNotes } from '../release-pr-notes.js';

const releaseBody = (notes: string, after = '') =>
  `Release Please\n---\n\n${notes}\n\n---\n${after}`;

describe('protecting Release Please notes', () => {
  it('protects notes like PR #47 and preserves every component summary', () => {
    const components = [
      ['analyzer', '2.0.0'],
      ['core', '3.0.0'],
      ['eslint-plugin', '3.0.0'],
      ['review', '1.0.0'],
      ['vite', '3.0.0'],
    ];
    const notes = components
      .map(
        ([name, version]) =>
          `<details><summary>${name}: ${version}</summary>\n\n配置文件 <locale>.json 和 <locale>.manual.json。\n</details>`,
      )
      .join('\n\n');
    const original = releaseBody(notes, 'Extra footer <example>');
    const fixed = protectReleaseNotes(original);

    expect(fixed).toBe(
      releaseBody(
        notes.replaceAll('<locale>', '&amp;amp;lt;locale>'),
        'Extra footer <example>',
      ),
    );
    expect(protectReleaseNotes(fixed)).toBe(fixed);
  });

  it('protects pre-escaped brackets and literal tags in code examples', () => {
    const notes = [
      '<details><summary>vite: 3.0.1-alpha.1+build</summary>',
      '',
      'Aliases &lt;locale&gt; / &#60;locale> / &#x3c;locale>.',
      '```html',
      '<details>',
      '</details>',
      '```',
      '</details>',
    ].join('\r\n');
    const original = releaseBody(notes);
    const fixed = protectReleaseNotes(original);
    expect(fixed).toContain(
      'Aliases &amp;amp;lt;locale&gt; / &amp;amp;lt;locale> / &amp;amp;lt;locale>.',
    );
    expect(fixed).toContain(
      '```html\r\n&amp;amp;lt;details>\r\n&amp;amp;lt;/details>\r\n```',
    );
    expect(fixed).toContain(
      '<details><summary>vite: 3.0.1-alpha.1+build</summary>',
    );
    expect(fixed).toContain('\r\n</details>\n\n---');
  });

  it('handles a single release and leaves ordinary Markdown and other PRs intact', () => {
    const original = releaseBody('## 3.0.1\n\nUse <locale> or 1 < 2.\n> Quote');
    expect(protectReleaseNotes(original)).toBe(
      releaseBody('## 3.0.1\n\nUse &amp;amp;lt;locale> or 1 < 2.\n> Quote'),
    );
    expect(protectReleaseNotes('An ordinary PR with <locale>.')).toBe(
      'An ordinary PR with <locale>.',
    );
  });
});
