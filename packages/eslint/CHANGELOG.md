# @ai-i18n/eslint-plugin

## [3.1.1](https://github.com/bosens-China/ai-i18n/compare/eslint-plugin-v3.1.0...eslint-plugin-v3.1.1) (2026-12-30)


### Bug Fixes

* **eslint:** 修复动态参数警告漏报、文件缓存策略并动态化双语诊断 ([101fb8e](https://github.com/bosens-China/ai-i18n/commit/101fb8e6f022e478e8cdc4162eee154546bf52c7))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @ai-i18n/analyzer bumped to 2.1.1

## [3.1.0](https://github.com/bosens-China/ai-i18n/compare/eslint-plugin-v3.0.0...eslint-plugin-v3.1.0) (2026-12-14)


### Features

* **analyzer:** migrate from deprecated yuku-analyzer to unified yuku ([9306acc](https://github.com/bosens-China/ai-i18n/commit/9306accf79ec1676bfdf0c22f7b30cbec7accbbd))
* **vite,eslint,review:** improve onboarding DX, dev dts generation, vitest config loading, and diagnostics ([9ac1a75](https://github.com/bosens-China/ai-i18n/commit/9ac1a758db6a3c7016d3d2edb4eaad8362a4d621))


### Performance Improvements

* **analyzer,eslint,core:** fix Vue script-src extraction and optimize AST/ESLint analysis ([6c7fe77](https://github.com/bosens-China/ai-i18n/commit/6c7fe77d9df9c9cd667c683127db178734873085))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @ai-i18n/analyzer bumped to 2.1.0

## [3.0.0](https://github.com/bosens-China/ai-i18n/compare/eslint-plugin-v2.0.0...eslint-plugin-v3.0.0) (2026-12-02)


### ⚠ BREAKING CHANGES

* 支持 Node.js 20.19
* 移除 node:sqlite 索引、scope: 'file' 文件级身份及 diagnostics.performance/timing 配置；源码区收敛为 <locale>.json 与 <locale>.manual.json 两份纯 JSON，生产构建支持默认自动拆包与 splitChunk/transformLocale，并随 @ai-i18n/vite 提供内置 ai-i18n CLI。
* 最低 Node.js 升至 22.13.0；t() 默认全局并使用第二参数对象；提取索引改用内置 SQLite；翻译资源改为 manual 与极简 locales；移除内置 Provider、远程覆盖及旧 SQLite 包。

### Features

* **eslint:** 自动导入预设默认启用冗余导入警告并拦截空白文案 ([ab6e69c](https://github.com/bosens-China/ai-i18n/commit/ab6e69c021c20c9844d1e14c32e84aa7b632b67b))
* 支持 Node.js 20.19 ([df2ec67](https://github.com/bosens-China/ai-i18n/commit/df2ec67c9871872044050fca67153a0aaa9e0bac))
* 精简核心存储与文案身份，新增内置 CLI 与自定义拆包 ([fd57869](https://github.com/bosens-China/ai-i18n/commit/fd5786913030788178da36b05e56d2097ee8b06b))
* 重构仓库级翻译资源与构建扫描 ([c543125](https://github.com/bosens-China/ai-i18n/commit/c5431259c7b4c016ae5ead6ade800363cf222f9d))


### Bug Fixes

* **eslint:** 保留 TypeScript 类型查询依赖的导入 ([695cb0f](https://github.com/bosens-China/ai-i18n/commit/695cb0f95a93d5ea3ef00d132312fb4681125cba))
* **eslint:** 避免把被再导出的 import 当作冗余导入 ([35330c0](https://github.com/bosens-China/ai-i18n/commit/35330c00bb001f98486aeb29eac76ca7694a2284))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @ai-i18n/analyzer bumped to 2.0.0

## [2.0.0](https://github.com/bosens-China/ai-i18n/compare/eslint-plugin-v1.0.0...eslint-plugin-v2.0.0) (2026-11-03)


### ⚠ BREAKING CHANGES

* 引入独立配置并调整翻译持久化与构建诊断

### Features

* 引入独立配置并调整翻译持久化与构建诊断 ([cb8ea57](https://github.com/bosens-China/ai-i18n/commit/cb8ea57dd631d2fba3ad755c895c91931acc83a2))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @ai-i18n/analyzer bumped to 1.0.1

## [1.0.0](https://github.com/bosens-China/ai-i18n/compare/eslint-plugin-v1.0.0-alpha.33...eslint-plugin-v1.0.0) (2026-10-10)


### Features

* 发布首个正式版本 ([d03393c](https://github.com/bosens-China/ai-i18n/commit/d03393c23d860343df8bc1f7587a6cbad2810e2d))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @ai-i18n/analyzer bumped to 1.0.0

## [1.0.0-alpha.33](https://github.com/bosens-China/ai-i18n/compare/eslint-plugin-v1.0.0-alpha.32...eslint-plugin-v1.0.0-alpha.33) (2026-09-20)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @ai-i18n/analyzer bumped to 1.0.0-alpha.30

## [1.0.0-alpha.32](https://github.com/bosens-China/ai-i18n/compare/eslint-plugin-v1.0.0-alpha.31...eslint-plugin-v1.0.0-alpha.32) (2026-09-17)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @ai-i18n/analyzer bumped to 1.0.0-alpha.29

## [1.0.0-alpha.31](https://github.com/bosens-China/ai-i18n/compare/eslint-plugin-v1.0.0-alpha.30...eslint-plugin-v1.0.0-alpha.31) (2026-09-11)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @ai-i18n/analyzer bumped to 1.0.0-alpha.28

## [1.0.0-alpha.30](https://github.com/bosens-China/ai-i18n/compare/eslint-plugin-v1.0.0-alpha.29...eslint-plugin-v1.0.0-alpha.30) (2026-09-07)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @ai-i18n/analyzer bumped to 1.0.0-alpha.27

## [1.0.0-alpha.29](https://github.com/bosens-China/ai-i18n/compare/eslint-plugin-v1.0.0-alpha.28...eslint-plugin-v1.0.0-alpha.29) (2026-09-01)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @ai-i18n/analyzer bumped to 1.0.0-alpha.26

## [1.0.0-alpha.28](https://github.com/bosens-China/ai-i18n/compare/eslint-plugin-v1.0.0-alpha.27...eslint-plugin-v1.0.0-alpha.28) (2026-08-31)


### Bug Fixes

* **diagnostics:** 按当前语言选择诊断文案 ([d709ebb](https://github.com/bosens-China/ai-i18n/commit/d709ebbce590626e68ce1a28b2472ed08c2d795b))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @ai-i18n/analyzer bumped to 1.0.0-alpha.25

## [1.0.0-alpha.27](https://github.com/bosens-China/ai-i18n/compare/eslint-plugin-v1.0.0-alpha.26...eslint-plugin-v1.0.0-alpha.27) (2026-08-31)


### Bug Fixes

* **vite:** 改进静态提取诊断与宏声明 ([a447ff6](https://github.com/bosens-China/ai-i18n/commit/a447ff6b057361b45b826db853fd945b58682e99))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @ai-i18n/analyzer bumped to 1.0.0-alpha.24

## [1.0.0-alpha.26](https://github.com/bosens-China/ai-i18n/compare/eslint-plugin-v1.0.0-alpha.25...eslint-plugin-v1.0.0-alpha.26) (2026-08-29)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @ai-i18n/analyzer bumped to 1.0.0-alpha.23

## [1.0.0-alpha.25](https://github.com/bosens-China/ai-i18n/compare/eslint-plugin-v1.0.0-alpha.24...eslint-plugin-v1.0.0-alpha.25) (2026-08-28)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @ai-i18n/analyzer bumped to 1.0.0-alpha.22

## [1.0.0-alpha.24](https://github.com/bosens-China/ai-i18n/compare/eslint-plugin-v1.0.0-alpha.23...eslint-plugin-v1.0.0-alpha.24) (2026-08-28)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @ai-i18n/analyzer bumped to 1.0.0-alpha.21

## [1.0.0-alpha.23](https://github.com/bosens-China/ai-i18n/compare/eslint-plugin-v1.0.0-alpha.22...eslint-plugin-v1.0.0-alpha.23) (2026-08-21)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @ai-i18n/analyzer bumped to 1.0.0-alpha.20

## [1.0.0-alpha.22](https://github.com/bosens-China/ai-i18n/compare/eslint-plugin-v1.0.0-alpha.21...eslint-plugin-v1.0.0-alpha.22) (2026-08-18)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @ai-i18n/analyzer bumped to 1.0.0-alpha.19

## [1.0.0-alpha.21](https://github.com/bosens-China/ai-i18n/compare/eslint-plugin-v1.0.0-alpha.20...eslint-plugin-v1.0.0-alpha.21) (2026-08-17)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @ai-i18n/analyzer bumped to 1.0.0-alpha.18

## [1.0.0-alpha.20](https://github.com/bosens-China/ai-i18n/compare/eslint-plugin-v1.0.0-alpha.19...eslint-plugin-v1.0.0-alpha.20) (2026-08-11)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @ai-i18n/analyzer bumped to 1.0.0-alpha.17

## [1.0.0-alpha.19](https://github.com/bosens-China/ai-i18n/compare/eslint-plugin-v1.0.0-alpha.18...eslint-plugin-v1.0.0-alpha.19) (2026-08-08)


### Bug Fixes

* **deps:** 升级主流程依赖 ([f21ed32](https://github.com/bosens-China/ai-i18n/commit/f21ed3228e7c6cf5b5270c186191b823b56dad48))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @ai-i18n/analyzer bumped to 1.0.0-alpha.16

## [1.0.0-alpha.18](https://github.com/bosens-China/ai-i18n/compare/eslint-plugin-v1.0.0-alpha.17...eslint-plugin-v1.0.0-alpha.18) (2026-08-07)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @ai-i18n/analyzer bumped to 1.0.0-alpha.15

## [1.0.0-alpha.17](https://github.com/bosens-China/ai-i18n/compare/eslint-plugin-v1.0.0-alpha.16...eslint-plugin-v1.0.0-alpha.17) (2026-08-07)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @ai-i18n/analyzer bumped to 1.0.0-alpha.14

## [1.0.0-alpha.16](https://github.com/bosens-China/ai-i18n/compare/eslint-plugin-v1.0.0-alpha.15...eslint-plugin-v1.0.0-alpha.16) (2026-08-07)


### Features

* **eslint:** 检测翻译源文中的静态标记 ([2b913b1](https://github.com/bosens-China/ai-i18n/commit/2b913b1ecf4354a5eadcf7e01d8aa71dad5924cc))

## [1.0.0-alpha.15](https://github.com/bosens-China/ai-i18n/compare/eslint-plugin-v1.0.0-alpha.14...eslint-plugin-v1.0.0-alpha.15) (2026-08-06)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @ai-i18n/analyzer bumped to 1.0.0-alpha.13

## [1.0.0-alpha.14](https://github.com/bosens-China/ai-i18n/compare/eslint-plugin-v1.0.0-alpha.13...eslint-plugin-v1.0.0-alpha.14) (2026-08-05)


### Features

* **mcp:** 优化 Agent 翻译与孤立消息管理 ([d147d3a](https://github.com/bosens-China/ai-i18n/commit/d147d3adc6b3a37319f59be5c1b20a8dbaabbad6))

## [1.0.0-alpha.13](https://github.com/bosens-China/ai-i18n/compare/eslint-plugin-v1.0.0-alpha.12...eslint-plugin-v1.0.0-alpha.13) (2026-08-03)


### Bug Fixes

* **release:** 稳定内部包发布依赖 ([1734156](https://github.com/bosens-China/ai-i18n/commit/1734156fd4cf0926aa2480676f60861da59fd9c1))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @ai-i18n/analyzer bumped to 1.0.0-alpha.12

## [1.0.0-alpha.12](https://github.com/bosens-China/ai-i18n/compare/eslint-plugin-v1.0.0-alpha.11...eslint-plugin-v1.0.0-alpha.12) (2026-08-03)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @ai-i18n/analyzer bumped to 1.0.0-alpha.11

## [1.0.0-alpha.11](https://github.com/bosens-China/ai-i18n/compare/eslint-plugin-v1.0.0-alpha.10...eslint-plugin-v1.0.0-alpha.11) (2026-07-31)


### Features

* **eslint:** 支持 alias 与 jsconfig 解析 ([e53929c](https://github.com/bosens-China/ai-i18n/commit/e53929cd711953ee03b8fef4b7ffac2dc5c9efbb))
* **eslint:** 补齐 Vue setup 与 Options API 响应式边界 ([213207a](https://github.com/bosens-China/ai-i18n/commit/213207aec48853e3bba41edf8fb7491aca309c0b))
* **eslint:** 覆盖 Vue 响应式使用边界 ([eec455c](https://github.com/bosens-China/ai-i18n/commit/eec455cd17aa460b9c6bfaad044d12e78ea7e333))


### Bug Fixes

* **eslint:** 避免长期缓存未解析导入 ([401a8c1](https://github.com/bosens-China/ai-i18n/commit/401a8c1e183d65bd86ee08864a293972730fcab5))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @ai-i18n/analyzer bumped to 1.0.0-alpha.10

## [1.0.0-alpha.10](https://github.com/bosens-China/ai-i18n/compare/eslint-plugin-v1.0.0-alpha.9...eslint-plugin-v1.0.0-alpha.10) (2026-07-30)


### Features

* **eslint:** warn on unsubscribed Runtime state ([1b48321](https://github.com/bosens-China/ai-i18n/commit/1b48321918e2f7a5dee2dfd0ab1274fa0a140c50))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @ai-i18n/analyzer bumped to 1.0.0-alpha.9

## [1.0.0-alpha.9](https://github.com/bosens-China/ai-i18n/compare/eslint-plugin-v1.0.0-alpha.8...eslint-plugin-v1.0.0-alpha.9) (2026-07-30)


### Features

* **eslint:** 检测 autoImport 冗余导入 ([c3c6105](https://github.com/bosens-China/ai-i18n/commit/c3c6105b112c1dc4faff78602f1b93ca8d4e9b44))
* **eslint:** 自动发现 tsconfig 项目配置 ([38ca09c](https://github.com/bosens-China/ai-i18n/commit/38ca09c8b48f9dca6af1afb2bc773232c405ff1a))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @ai-i18n/analyzer bumped to 1.0.0-alpha.8

## [1.0.0-alpha.8](https://github.com/bosens-China/ai-i18n/compare/eslint-plugin-v1.0.0-alpha.7...eslint-plugin-v1.0.0-alpha.8) (2026-07-29)


### Features

* 支持静态文案树翻译 ([7f5fb09](https://github.com/bosens-China/ai-i18n/commit/7f5fb09b9bc0e8313f5115dfb828fe3259b2264b))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @ai-i18n/analyzer bumped to 1.0.0-alpha.7

## [1.0.0-alpha.7](https://github.com/bosens-China/ai-i18n/compare/eslint-plugin-v1.0.0-alpha.6...eslint-plugin-v1.0.0-alpha.7) (2026-07-29)


### Features

* 新增 Vue tRef 响应式翻译 API ([e03a48b](https://github.com/bosens-China/ai-i18n/commit/e03a48b75a2b94c80f22af90598ab02b6acb5076))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @ai-i18n/analyzer bumped to 1.0.0-alpha.6

## [1.0.0-alpha.6](https://github.com/bosens-China/ai-i18n/compare/eslint-plugin-v1.0.0-alpha.5...eslint-plugin-v1.0.0-alpha.6) (2026-07-29)


### Features

* 完善框架运行时与 ESLint 生命周期诊断 ([b2f51a9](https://github.com/bosens-China/ai-i18n/commit/b2f51a92b2254cd8387d2dee6ba5d2b3013da36a))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @ai-i18n/analyzer bumped to 1.0.0-alpha.5

## [1.0.0-alpha.5](https://github.com/bosens-China/ai-i18n/compare/eslint-plugin-v1.0.0-alpha.4...eslint-plugin-v1.0.0-alpha.5) (2026-07-27)


### Bug Fixes

* **vite:** 改为显式开启自动导入 ([afd6044](https://github.com/bosens-China/ai-i18n/commit/afd60447690afece9ca1f9cc43e19c09832f2e4b))

## [1.0.0-alpha.4](https://github.com/bosens-China/ai-i18n/compare/eslint-plugin-v1.0.0-alpha.3...eslint-plugin-v1.0.0-alpha.4) (2026-07-26)


### Features

* **analyzer:** 支持可配置的静态候选警告 ([4d76ef8](https://github.com/bosens-China/ai-i18n/commit/4d76ef8005a464a76f4fd77173e4df9c390f8cef))
* 支持开发者诊断中英文切换 ([3c6fb8f](https://github.com/bosens-China/ai-i18n/commit/3c6fb8f2c2181417774a787abeb035a89110c456))
* 支持静态消息集合宏与推荐语法检查 ([5ddfc49](https://github.com/bosens-China/ai-i18n/commit/5ddfc49968dffc5c93b0c78035f1b33b9841b242))
* 收紧翻译协议与消息参数契约 ([b5e51b8](https://github.com/bosens-China/ai-i18n/commit/b5e51b87b98623035acf852cb28a2ce6852e2644))


### Bug Fixes

* **analyzer:** 修正静态候选分析边界 ([1691365](https://github.com/bosens-China/ai-i18n/commit/16913659e04d1bfb7427dc81057e7ac1f7e53b74))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @ai-i18n/analyzer bumped to 1.0.0-alpha.4

## [1.0.0-alpha.3](https://github.com/bosens-China/ai-i18n/compare/eslint-plugin-v1.0.0-alpha.2...eslint-plugin-v1.0.0-alpha.3) (2026-07-25)


### Features

* **vite:** improve runtime and extraction reliability ([926734c](https://github.com/bosens-China/ai-i18n/commit/926734cc8a5482a94c685abeca0939b927edc865))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @ai-i18n/analyzer bumped to 1.0.0-alpha.3

## [1.0.0-alpha.2](https://github.com/bosens-China/ai-i18n/compare/eslint-plugin-v1.0.0-alpha.1...eslint-plugin-v1.0.0-alpha.2) (2026-07-24)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @ai-i18n/analyzer bumped to 1.0.0-alpha.2

## [1.0.0-alpha.1](https://github.com/bosens-China/ai-i18n/compare/eslint-plugin-v1.0.0-alpha.0...eslint-plugin-v1.0.0-alpha.1) (2026-07-24)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @ai-i18n/analyzer bumped to 1.0.0-alpha.1

## 1.0.0-alpha.0

### Major Changes

- 47504fb: 发布首个 Vite 8 浏览器 Runtime alpha，包含 Vanilla/Vue/React 三种互斥模式、HTML、自动导入、OpenAI-compatible Provider、ESLint 静态检查和独立 MCP 服务。

### Patch Changes

- Updated dependencies [47504fb]
  - @ai-i18n/analyzer@1.0.0-alpha.0
