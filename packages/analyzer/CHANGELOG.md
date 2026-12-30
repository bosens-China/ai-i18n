# @ai-i18n/analyzer

## [2.1.1](https://github.com/bosens-China/ai-i18n/compare/analyzer-v2.1.0...analyzer-v2.1.1) (2026-12-30)


### Bug Fixes

* **analyzer:** 补充动态 comment 参数校验并清理内部透传文件 ([da09432](https://github.com/bosens-China/ai-i18n/commit/da09432db3d2bc51e3d351899f544bb8ebdc7cb2))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @ai-i18n/core bumped to 3.0.2

## [2.1.0](https://github.com/bosens-China/ai-i18n/compare/analyzer-v2.0.0...analyzer-v2.1.0) (2026-12-14)


### Features

* **analyzer:** migrate from deprecated yuku-analyzer to unified yuku ([9306acc](https://github.com/bosens-China/ai-i18n/commit/9306accf79ec1676bfdf0c22f7b30cbec7accbbd))


### Performance Improvements

* **analyzer,eslint,core:** fix Vue script-src extraction and optimize AST/ESLint analysis ([6c7fe77](https://github.com/bosens-China/ai-i18n/commit/6c7fe77d9df9c9cd667c683127db178734873085))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @ai-i18n/core bumped to 3.0.1

## [2.0.0](https://github.com/bosens-China/ai-i18n/compare/analyzer-v1.0.1...analyzer-v2.0.0) (2026-12-02)


### ⚠ BREAKING CHANGES

* 支持 Node.js 20.19
* 移除 node:sqlite 索引、scope: 'file' 文件级身份及 diagnostics.performance/timing 配置；源码区收敛为 <locale>.json 与 <locale>.manual.json 两份纯 JSON，生产构建支持默认自动拆包与 splitChunk/transformLocale，并随 @ai-i18n/vite 提供内置 ai-i18n CLI。
* 最低 Node.js 升至 22.13.0；t() 默认全局并使用第二参数对象；提取索引改用内置 SQLite；翻译资源改为 manual 与极简 locales；移除内置 Provider、远程覆盖及旧 SQLite 包。

### Features

* **eslint:** 自动导入预设默认启用冗余导入警告并拦截空白文案 ([ab6e69c](https://github.com/bosens-China/ai-i18n/commit/ab6e69c021c20c9844d1e14c32e84aa7b632b67b))
* 支持 Node.js 20.19 ([df2ec67](https://github.com/bosens-China/ai-i18n/commit/df2ec67c9871872044050fca67153a0aaa9e0bac))
* 精简核心存储与文案身份，新增内置 CLI 与自定义拆包 ([fd57869](https://github.com/bosens-China/ai-i18n/commit/fd5786913030788178da36b05e56d2097ee8b06b))
* 重构仓库级翻译资源与构建扫描 ([c543125](https://github.com/bosens-China/ai-i18n/commit/c5431259c7b4c016ae5ead6ade800363cf222f9d))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @ai-i18n/core bumped to 3.0.0

## [1.0.1](https://github.com/bosens-China/ai-i18n/compare/analyzer-v1.0.0...analyzer-v1.0.1) (2026-11-03)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @ai-i18n/core bumped to 2.0.0

## [1.0.0](https://github.com/bosens-China/ai-i18n/compare/analyzer-v1.0.0-alpha.30...analyzer-v1.0.0) (2026-10-10)


### Features

* 发布首个正式版本 ([d03393c](https://github.com/bosens-China/ai-i18n/commit/d03393c23d860343df8bc1f7587a6cbad2810e2d))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @ai-i18n/core bumped to 1.0.0

## [1.0.0-alpha.30](https://github.com/bosens-China/ai-i18n/compare/analyzer-v1.0.0-alpha.29...analyzer-v1.0.0-alpha.30) (2026-09-20)


### Bug Fixes

* **analyzer:** 修复 Vue 默认值文案的源码位置映射 ([10f2ea3](https://github.com/bosens-China/ai-i18n/commit/10f2ea3db1ddaae65bdc0079538ff6f9a5b2dd92))

## [1.0.0-alpha.29](https://github.com/bosens-China/ai-i18n/compare/analyzer-v1.0.0-alpha.28...analyzer-v1.0.0-alpha.29) (2026-09-17)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @ai-i18n/core bumped to 1.0.0-alpha.20

## [1.0.0-alpha.28](https://github.com/bosens-China/ai-i18n/compare/analyzer-v1.0.0-alpha.27...analyzer-v1.0.0-alpha.28) (2026-09-11)


### Features

* **vite:** 增加启动与转换性能诊断及演示对照 ([08eccc9](https://github.com/bosens-China/ai-i18n/commit/08eccc90326629963a89aed3546df171b954f2a9))

## [1.0.0-alpha.27](https://github.com/bosens-China/ai-i18n/compare/analyzer-v1.0.0-alpha.26...analyzer-v1.0.0-alpha.27) (2026-09-07)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @ai-i18n/core bumped to 1.0.0-alpha.19

## [1.0.0-alpha.26](https://github.com/bosens-China/ai-i18n/compare/analyzer-v1.0.0-alpha.25...analyzer-v1.0.0-alpha.26) (2026-09-01)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @ai-i18n/core bumped to 1.0.0-alpha.18

## [1.0.0-alpha.25](https://github.com/bosens-China/ai-i18n/compare/analyzer-v1.0.0-alpha.24...analyzer-v1.0.0-alpha.25) (2026-08-31)


### Bug Fixes

* **diagnostics:** 按当前语言选择诊断文案 ([d709ebb](https://github.com/bosens-China/ai-i18n/commit/d709ebbce590626e68ce1a28b2472ed08c2d795b))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @ai-i18n/core bumped to 1.0.0-alpha.17

## [1.0.0-alpha.24](https://github.com/bosens-China/ai-i18n/compare/analyzer-v1.0.0-alpha.23...analyzer-v1.0.0-alpha.24) (2026-08-31)


### Bug Fixes

* **vite:** 改进静态提取诊断与宏声明 ([a447ff6](https://github.com/bosens-China/ai-i18n/commit/a447ff6b057361b45b826db853fd945b58682e99))

## [1.0.0-alpha.23](https://github.com/bosens-China/ai-i18n/compare/analyzer-v1.0.0-alpha.22...analyzer-v1.0.0-alpha.23) (2026-08-29)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @ai-i18n/core bumped to 1.0.0-alpha.16

## [1.0.0-alpha.22](https://github.com/bosens-China/ai-i18n/compare/analyzer-v1.0.0-alpha.21...analyzer-v1.0.0-alpha.22) (2026-08-28)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @ai-i18n/core bumped to 1.0.0-alpha.15

## [1.0.0-alpha.21](https://github.com/bosens-China/ai-i18n/compare/analyzer-v1.0.0-alpha.20...analyzer-v1.0.0-alpha.21) (2026-08-28)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @ai-i18n/core bumped to 1.0.0-alpha.14

## [1.0.0-alpha.20](https://github.com/bosens-China/ai-i18n/compare/analyzer-v1.0.0-alpha.19...analyzer-v1.0.0-alpha.20) (2026-08-21)


### Bug Fixes

* **vite:** 修复 Vue Options 模板自动导入绑定 ([3c5e02a](https://github.com/bosens-China/ai-i18n/commit/3c5e02ac10957a1c9fed84283cd7c0a2d2ba6f0e))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @ai-i18n/core bumped to 1.0.0-alpha.13

## [1.0.0-alpha.19](https://github.com/bosens-China/ai-i18n/compare/analyzer-v1.0.0-alpha.18...analyzer-v1.0.0-alpha.19) (2026-08-18)


### Bug Fixes

* **vite:** 优化 Dev 模块加载与状态同步 ([82f06ca](https://github.com/bosens-China/ai-i18n/commit/82f06ca42cbaf4c0fd9eed6bffc2dfc5c82040b0))

## [1.0.0-alpha.18](https://github.com/bosens-China/ai-i18n/compare/analyzer-v1.0.0-alpha.17...analyzer-v1.0.0-alpha.18) (2026-08-17)


### Bug Fixes

* **deps:** 升级 Vite 插件运行时依赖 ([f7920d4](https://github.com/bosens-China/ai-i18n/commit/f7920d42d312181690214b761fa7873287d4f693))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @ai-i18n/core bumped to 1.0.0-alpha.12

## [1.0.0-alpha.17](https://github.com/bosens-China/ai-i18n/compare/analyzer-v1.0.0-alpha.16...analyzer-v1.0.0-alpha.17) (2026-08-11)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @ai-i18n/core bumped to 1.0.0-alpha.11

## [1.0.0-alpha.16](https://github.com/bosens-China/ai-i18n/compare/analyzer-v1.0.0-alpha.15...analyzer-v1.0.0-alpha.16) (2026-08-08)


### Bug Fixes

* **deps:** 升级主流程依赖 ([f21ed32](https://github.com/bosens-China/ai-i18n/commit/f21ed3228e7c6cf5b5270c186191b823b56dad48))

## [1.0.0-alpha.15](https://github.com/bosens-China/ai-i18n/compare/analyzer-v1.0.0-alpha.14...analyzer-v1.0.0-alpha.15) (2026-08-07)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @ai-i18n/core bumped to 1.0.0-alpha.10

## [1.0.0-alpha.14](https://github.com/bosens-China/ai-i18n/compare/analyzer-v1.0.0-alpha.13...analyzer-v1.0.0-alpha.14) (2026-08-07)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @ai-i18n/core bumped to 1.0.0-alpha.9

## [1.0.0-alpha.13](https://github.com/bosens-China/ai-i18n/compare/analyzer-v1.0.0-alpha.12...analyzer-v1.0.0-alpha.13) (2026-08-06)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @ai-i18n/core bumped to 1.0.0-alpha.8

## [1.0.0-alpha.12](https://github.com/bosens-China/ai-i18n/compare/analyzer-v1.0.0-alpha.11...analyzer-v1.0.0-alpha.12) (2026-08-03)


### Bug Fixes

* **release:** 稳定内部包发布依赖 ([1734156](https://github.com/bosens-China/ai-i18n/commit/1734156fd4cf0926aa2480676f60861da59fd9c1))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @ai-i18n/core bumped to 1.0.0-alpha.7

## [1.0.0-alpha.11](https://github.com/bosens-China/ai-i18n/compare/analyzer-v1.0.0-alpha.10...analyzer-v1.0.0-alpha.11) (2026-08-03)


### Bug Fixes

* **deps:** 升级发布包依赖 ([f5526a2](https://github.com/bosens-China/ai-i18n/commit/f5526a2bfd5875929ad8f109c4afcd3129cf0765))

## [1.0.0-alpha.10](https://github.com/bosens-China/ai-i18n/compare/analyzer-v1.0.0-alpha.9...analyzer-v1.0.0-alpha.10) (2026-07-31)


### Features

* **analyzer:** 完善 Vue 模板与运行时绑定分析 ([7995473](https://github.com/bosens-China/ai-i18n/commit/799547390f6eecc4293ddbe04cc31feee7834bdc))
* **analyzer:** 支持 Vue 普通脚本模板绑定 ([6f30456](https://github.com/bosens-China/ai-i18n/commit/6f304562f9946647dc86b76ebfe7265801c6f115))

## [1.0.0-alpha.9](https://github.com/bosens-China/ai-i18n/compare/analyzer-v1.0.0-alpha.8...analyzer-v1.0.0-alpha.9) (2026-07-30)


### Features

* **vite:** auto-import Runtime APIs in framework modes ([36bac00](https://github.com/bosens-China/ai-i18n/commit/36bac0025f5a145e4af3f32f5dc03fcea5f647c0))

## [1.0.0-alpha.8](https://github.com/bosens-China/ai-i18n/compare/analyzer-v1.0.0-alpha.7...analyzer-v1.0.0-alpha.8) (2026-07-30)


### Bug Fixes

* **analyzer:** 支持 Vue 编译器 unref 文案引用 ([de1d574](https://github.com/bosens-China/ai-i18n/commit/de1d57428f7a37563b8bf013db3ff97902458536))

## [1.0.0-alpha.7](https://github.com/bosens-China/ai-i18n/compare/analyzer-v1.0.0-alpha.6...analyzer-v1.0.0-alpha.7) (2026-07-29)


### Features

* 支持静态文案树翻译 ([7f5fb09](https://github.com/bosens-China/ai-i18n/commit/7f5fb09b9bc0e8313f5115dfb828fe3259b2264b))


### Bug Fixes

* **analyzer:** 明确编译宏无需导入 ([5028a3a](https://github.com/bosens-China/ai-i18n/commit/5028a3a2f348592bf57d26b16410ac1f454eff4c))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @ai-i18n/core bumped to 1.0.0-alpha.6

## [1.0.0-alpha.6](https://github.com/bosens-China/ai-i18n/compare/analyzer-v1.0.0-alpha.5...analyzer-v1.0.0-alpha.6) (2026-07-29)


### Features

* 新增 Vue tRef 响应式翻译 API ([e03a48b](https://github.com/bosens-China/ai-i18n/commit/e03a48b75a2b94c80f22af90598ab02b6acb5076))

## [1.0.0-alpha.5](https://github.com/bosens-China/ai-i18n/compare/analyzer-v1.0.0-alpha.4...analyzer-v1.0.0-alpha.5) (2026-07-29)


### Features

* 完善框架运行时与 ESLint 生命周期诊断 ([b2f51a9](https://github.com/bosens-China/ai-i18n/commit/b2f51a92b2254cd8387d2dee6ba5d2b3013da36a))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @ai-i18n/core bumped to 1.0.0-alpha.5

## [1.0.0-alpha.4](https://github.com/bosens-China/ai-i18n/compare/analyzer-v1.0.0-alpha.3...analyzer-v1.0.0-alpha.4) (2026-07-26)


### ⚠ BREAKING CHANGES

* 统一消息标识与 Translator 契约

### Features

* **analyzer:** 支持可配置的静态候选警告 ([4d76ef8](https://github.com/bosens-China/ai-i18n/commit/4d76ef8005a464a76f4fd77173e4df9c390f8cef))
* 支持并发安全的翻译内存与人工审校 ([8dfcc94](https://github.com/bosens-China/ai-i18n/commit/8dfcc94b4f2986b8b9c71c7596726e5f3d2a1430))
* 支持开发者诊断中英文切换 ([3c6fb8f](https://github.com/bosens-China/ai-i18n/commit/3c6fb8f2c2181417774a787abeb035a89110c456))
* 支持静态消息集合宏与推荐语法检查 ([5ddfc49](https://github.com/bosens-China/ai-i18n/commit/5ddfc49968dffc5c93b0c78035f1b33b9841b242))
* 收紧翻译协议与消息参数契约 ([b5e51b8](https://github.com/bosens-China/ai-i18n/commit/b5e51b87b98623035acf852cb28a2ce6852e2644))
* 统一消息标识与 Translator 契约 ([8468555](https://github.com/bosens-China/ai-i18n/commit/8468555daa4f0ed2acd08a7ec0df65d20bb8266d))


### Bug Fixes

* **analyzer:** 修正静态候选分析边界 ([1691365](https://github.com/bosens-China/ai-i18n/commit/16913659e04d1bfb7427dc81057e7ac1f7e53b74))
* 适配非法诊断语言配置的中英文报错 ([981266b](https://github.com/bosens-China/ai-i18n/commit/981266b5b995be2274dc10086887a208b099dc98))
* 避免模板占位符字面量冲突 ([bea949f](https://github.com/bosens-China/ai-i18n/commit/bea949fca30cef02c5058641c708c33e23216411))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @ai-i18n/core bumped to 1.0.0-alpha.4

## [1.0.0-alpha.3](https://github.com/bosens-China/ai-i18n/compare/analyzer-v1.0.0-alpha.2...analyzer-v1.0.0-alpha.3) (2026-07-25)


### Features

* **vite:** improve runtime and extraction reliability ([926734c](https://github.com/bosens-China/ai-i18n/commit/926734cc8a5482a94c685abeca0939b927edc865))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @ai-i18n/core bumped to 1.0.0-alpha.3

## [1.0.0-alpha.2](https://github.com/bosens-China/ai-i18n/compare/analyzer-v1.0.0-alpha.1...analyzer-v1.0.0-alpha.2) (2026-07-24)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @ai-i18n/core bumped to 1.0.0-alpha.2

## [1.0.0-alpha.1](https://github.com/bosens-China/ai-i18n/compare/analyzer-v1.0.0-alpha.0...analyzer-v1.0.0-alpha.1) (2026-07-24)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @ai-i18n/core bumped to 1.0.0-alpha.1

## 1.0.0-alpha.0

### Major Changes

- 47504fb: 发布首个 Vite 8 浏览器 Runtime alpha，包含 Vanilla/Vue/React 三种互斥模式、HTML、自动导入、OpenAI-compatible Provider、ESLint 静态检查和独立 MCP 服务。

### Patch Changes

- Updated dependencies [47504fb]
  - @ai-i18n/core@1.0.0-alpha.0
