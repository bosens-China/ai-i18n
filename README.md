# ai-i18n

[简体中文](./README.zh-CN.md) · [MIT License](./LICENSE)

AI-Agent-first internationalization toolkit for Vite 8+ browser applications (Vanilla, Vue 3, React 18+; Node.js `20.19+` or `22.12+`).

Extract explicit `t()` calls, manage translations in two flat JSON layers (`i18n/locales/<locale>.json` + `<locale>.manual.json`), split production locale chunks automatically, and delegate setup, scanning, translation, and quality checks to your AI Agent via bundled Skills.

## Install

```bash
# 1. Install the Vite plugin (and optional ESLint / Dev Review packages)
pnpm add -D @ai-i18n/vite
pnpm add -D @ai-i18n/eslint-plugin @ai-i18n/review

# 2. Install the official Agent Skills (Codex, Claude Code, Cursor, etc.)
npx skills add bosens-China/ai-i18n
```

## Hand It to Your AI Agent

**Integrate into a Vite app** (uses [`integrate-ai-i18n`](./.agents/skills/integrate-ai-i18n/SKILL.md)):

```text
Use integrate-ai-i18n to set up ai-i18n in this Vite app.
Source language is zh-CN and target locale is en-US. Preserve existing framework plugins and verify build.
```

**Scan and translate missing messages** (uses [`use-ai-i18n-cli`](./.agents/skills/use-ai-i18n-cli/SKILL.md)):

```text
Use use-ai-i18n-cli to scan this app, fill in missing en-US base translations,
preserve manual overrides and placeholders, then run check and report changed files.
```

**Add optional static lint or Dev review**:

```text
Add @ai-i18n/eslint-plugin for static i18n checks and @ai-i18n/review for local Dev translation review.
```

## Where Everything Lives

- **Agent Skills (authoritative guide)**: [`integrate-ai-i18n`](./.agents/skills/integrate-ai-i18n/SKILL.md) (setup, config, frameworks, Review) · [`use-ai-i18n-cli`](./.agents/skills/use-ai-i18n-cli/SKILL.md) (scan, list, set, remove, check)
- **Packages**: [`@ai-i18n/vite`](./packages/vite/README.md) · [`@ai-i18n/core`](./packages/core/README.md) · [`@ai-i18n/analyzer`](./packages/analyzer/README.md) · [`@ai-i18n/eslint-plugin`](./packages/eslint/README.md) · [`@ai-i18n/review`](./packages/review/README.md)
- **Integration fixtures**: [`examples/`](./examples/README.md) (Vanilla, Vue 3, React 18+)
- **Maintainer decisions**: [`docs/index.md`](./docs/index.md)
