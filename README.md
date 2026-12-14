<p align="center">
  <img src="./assets/poster.jpg" alt="ai-i18n — AI-Agent-first i18n for Vite 8+" width="100%" />
</p>

<h1 align="center">ai-i18n</h1>

<p align="center">
  AI-Agent-first internationalization toolkit for Vite 8+ browser applications.
</p>

<p align="center">
  <a href="./README.zh-CN.md">简体中文</a> ·
  <a href="./.agents/skills/integrate-ai-i18n/SKILL.md">Integrate Skill</a> ·
  <a href="./.agents/skills/use-ai-i18n-cli/SKILL.md">CLI Skill</a> ·
  <a href="./docs/PRD.md">PRD</a> ·
  <a href="./LICENSE">MIT License</a>
</p>

## Why ai-i18n

Traditional frontend i18n forces teams to invent and maintain abstract keys (`home.header.title`), jump between source files and nested JSON trees, wire async locale chunking by hand, and guard manual edits from being overwritten by automated translation runs.

`ai-i18n` flips that workflow for the AI coding era: write source text directly in `t()`, keep translations in two flat JSON layers, and let your AI Agent handle setup, scanning, translation, and verification through bundled Skills.

## Core Capabilities & Scope

- **Source text as key + semantic disambiguation**: Extracts explicit `t()`, tagged templates, static message trees (`defineI18nMessages`), Vue `tRef()` / `tComputed()`, and HTML expressions via unified `yuku` static analysis. Same source text can be separated with `{ comment }`, while falling back to the global translation at runtime when untranslated.
- **Two-layer flat JSON**: Stores base translations in `i18n/locales/<locale>.json` and human edits in `<locale>.manual.json`. Manual overrides always win and are never overwritten by automated adapters or default Agent writes.
- **Zero-boilerplate production chunking**: Dev stays fast with in-memory merging and HMR; production builds emit content-hashed `dist/locales/<locale>/<chunk>.<hash>.json` assets and defer async activation past code-splitting routers (such as TanStack Router and Vue split routes).
- **Static guardrails & Dev review**: Ships `@ai-i18n/eslint-plugin` for compile-time static checks, `@ai-i18n/review` (plus open HTTP protocol) for local Dev proofreading, and zero-config `aiI18nVitest()` for Vitest.
- **Boundary**: Targets Vite 8+ browser ESM apps (Vanilla, Vue 3, React 18+; Node.js `20.19+` or `22.12+`). Does not rewrite plain text implicitly or target SSR / CommonJS / `node_modules`.

## Quick Start (AI-Agent-first)

### 1. Install packages & official Skills

```bash
# Install the Vite plugin (plus optional ESLint and Dev Review packages)
pnpm add -D @ai-i18n/vite
pnpm add -D @ai-i18n/eslint-plugin @ai-i18n/review

# Install the official Agent Skills (Codex, Claude Code, Cursor, Antigravity, etc.)
npx skills add bosens-China/ai-i18n
```

### 2. Hand it to your AI Agent

**Integrate into a Vite app** ([`integrate-ai-i18n`](./.agents/skills/integrate-ai-i18n/SKILL.md)):

```text
Use integrate-ai-i18n to set up ai-i18n in this Vite app.
Source language is zh-CN and target locale is en-US. Preserve existing framework plugins and verify build.
```

**Scan and translate missing messages** ([`use-ai-i18n-cli`](./.agents/skills/use-ai-i18n-cli/SKILL.md)):

```text
Use use-ai-i18n-cli to scan this app, fill in missing en-US base translations,
preserve manual overrides and placeholders, then run check and report changed files.
```

**Optional static lint & Dev review**:

```text
Add @ai-i18n/eslint-plugin for static i18n checks and @ai-i18n/review for local Dev translation review.
```

## References & Packages

- **Agent Skills (authoritative guide)**: [`integrate-ai-i18n`](./.agents/skills/integrate-ai-i18n/SKILL.md) · [`use-ai-i18n-cli`](./.agents/skills/use-ai-i18n-cli/SKILL.md)
- **Packages**: [`@ai-i18n/vite`](./packages/vite/README.md) · [`@ai-i18n/core`](./packages/core/README.md) · [`@ai-i18n/analyzer`](./packages/analyzer/README.md) · [`@ai-i18n/eslint-plugin`](./packages/eslint/README.md) · [`@ai-i18n/review`](./packages/review/README.md)
- **Integration fixtures**: [`examples/`](./examples/README.md) (Vanilla, Vue 3, React 18+)
- **Product decisions & index**: [`docs/PRD.md`](./docs/PRD.md) · [`docs/index.md`](./docs/index.md)

## License

[MIT](./LICENSE)
