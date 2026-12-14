import { compileScript, compileTemplate, parse } from '@vue/compiler-sfc';
import { describe, expect, it, vi } from 'vitest';
import { analyzeModule, extractMessages } from '../src/index';
import { analyzeVueSource } from '../src/vue';

describe('Vue <script src> template extraction and compile reuse', () => {
  it('extracts template translations with accurate locations when <script src> is used', () => {
    const source = `<script src="./external.ts"></script>
<template>
  <section>
    <p>{{ t('外部脚本模板文案') }}</p>
  </section>
</template>`;
    const result = analyzeVueSource(source, '/ExternalScript.vue', {
      parse,
      compileScript,
      compileTemplate,
    });

    expect(result.code).not.toBe('');
    expect(result.templateRegistration).toBeUndefined();
    expect(result.templateAutoImportCandidates).toBeUndefined();
    expect(result.templateImports).toBeUndefined();

    const module = analyzeModule(
      result.code,
      '/ExternalScript.vue',
      undefined,
      result.lang,
    );
    const extracted = extractMessages(module, undefined, [], new Set(['t']));
    expect(extracted.warnings).toEqual([]);
    expect(extracted.messages).toHaveLength(1);
    expect(extracted.messages[0]).toMatchObject({
      id: '外部脚本模板文案',
      source: '外部脚本模板文案',
    });

    const mapped = result.mapLocation(extracted.messages[0]!.locations[0]!);
    expect(mapped.line).toBe(4);
    expect(mapped.column).toBeGreaterThanOrEqual(10);
  });

  it('supports TypeScript expressions in <template> alongside <script src lang="ts">', () => {
    const source = `<script src="./external.ts" lang="ts"></script>
<template>
  <p>{{ (t('TS 外部脚本') as string) }}</p>
</template>`;
    const result = analyzeVueSource(source, '/ExternalTs.vue', {
      parse,
      compileScript,
      compileTemplate,
    });

    expect(result.lang).toBe('ts');
    expect(result.templateRegistration).toBeUndefined();
    expect(result.templateAutoImportCandidates).toBeUndefined();
    const module = analyzeModule(
      result.code,
      '/ExternalTs.vue',
      undefined,
      result.lang,
    );
    const extracted = extractMessages(module, undefined, [], new Set(['t']));
    expect(extracted.warnings).toEqual([]);
    expect(extracted.messages.map((item) => item.source)).toEqual([
      'TS 外部脚本',
    ]);
    expect(result.mapLocation(extracted.messages[0]!.locations[0]!).line).toBe(
      3,
    );
  });

  it('preserves synthetic <script setup> injection for template-only SFCs without <script src>', () => {
    const source = `<template>
  <p>{{ t('纯模板文案') }}</p>
</template>`;
    const result = analyzeVueSource(source, '/TemplateOnly.vue', {
      parse,
      compileScript,
      compileTemplate,
    });

    expect(result.templateRegistration).toBeDefined();
    expect(result.templateAutoImportCandidates).toEqual(['t']);
  });

  it('rejects <script setup src> from @vue/compiler-sfc parse and handles defensive scriptSetup.src descriptors', () => {
    const source = `<script setup src="./external.ts" lang="ts"></script>
<template>
  <p>{{ (t('外部 Setup 模板文案') as string) }}</p>
</template>`;
    expect(() =>
      analyzeVueSource(source, '/ExternalSetup.vue', {
        parse,
        compileScript,
        compileTemplate,
      }),
    ).toThrow(/src/);

    const templateParsed = parse(
      `<template>\n  <p>{{ (t('外部 Setup 模板文案') as string) }}</p>\n</template>`,
      { filename: '/ExternalSetup.vue', sourceMap: true },
    );
    const result = analyzeVueSource(source, '/ExternalSetup.vue', {
      parse: () => ({
        ...templateParsed,
        errors: [],
        descriptor: {
          ...templateParsed.descriptor,
          scriptSetup: {
            type: 'script',
            setup: true,
            src: './external.ts',
            lang: 'ts',
            content: '',
            attrs: { setup: true, src: './external.ts', lang: 'ts' },
            loc: templateParsed.descriptor.template!.loc,
          },
        },
      }),
      compileScript,
      compileTemplate,
    });

    expect(result.lang).toBe('ts');
    expect(result.templateRegistration).toBeUndefined();
    expect(result.templateAutoImportCandidates).toBeUndefined();
    expect(result.templateImports).toBeUndefined();
    const module = analyzeModule(
      result.code,
      '/ExternalSetup.vue',
      undefined,
      result.lang,
    );
    const extracted = extractMessages(module, undefined, [], new Set(['t']));
    expect(extracted.warnings).toEqual([]);
    expect(extracted.messages.map((item) => item.source)).toEqual([
      '外部 Setup 模板文案',
    ]);
  });

  it('returns empty analysis code when <script src> template has no translation calls', () => {
    const source = `<script src="./external.ts"></script>
<template><p>纯静态文案</p></template>`;
    const result = analyzeVueSource(source, '/StaticExternal.vue', {
      parse,
      compileScript,
      compileTemplate,
    });

    expect(result.code).toBe('');
  });

  it('reuses compileScript output when <script setup> has no <template>', () => {
    const compile = vi.fn(compileScript);
    const source = `<script setup lang="ts">
const label = t('无模板组件');
</script>`;
    const result = analyzeVueSource(source, '/NoTemplate.vue', {
      parse,
      compileScript: compile,
      compileTemplate,
    });

    expect(compile).toHaveBeenCalledTimes(1);
    expect(result.autoImportCode).not.toBe('');
    expect(result.code).toContain("t('无模板组件')");
  });
});
