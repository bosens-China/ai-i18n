# @ai-i18n/vite

## [4.2.0](https://github.com/bosens-China/ai-i18n/compare/vite-v4.1.0...vite-v4.2.0) (2026-12-30)


### Features

* **cli,skills:** 升级 Agent CLI 结构化错误与校验上下文并同步官方 Skill ([91c67ee](https://github.com/bosens-China/ai-i18n/commit/91c67eed51059548dee772acc71696ce30ea78c4))


### Bug Fixes

* **vite:** 修复缓存损坏死锁、配置校验、HTML 解析与审校跨源防护并移除 picocolors ([f0e6cab](https://github.com/bosens-China/ai-i18n/commit/f0e6cab6260ee7a7a590ee49f1907937d82c0021))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @ai-i18n/analyzer bumped to 2.1.1
    * @ai-i18n/core bumped to 3.0.2

## [4.1.0](https://github.com/bosens-China/ai-i18n/compare/vite-v4.0.0...vite-v4.1.0) (2026-12-14)


### Features

* **analyzer:** migrate from deprecated yuku-analyzer to unified yuku ([9306acc](https://github.com/bosens-China/ai-i18n/commit/9306accf79ec1676bfdf0c22f7b30cbec7accbbd))
* **cli,skills:** add list --unused, gitignore warning, and sync docs ([48f8fac](https://github.com/bosens-China/ai-i18n/commit/48f8fac2b3cb0a1b0d1a7f4795fd0b1faf8d5f3f))
* **vite,eslint,review:** improve onboarding DX, dev dts generation, vitest config loading, and diagnostics ([9ac1a75](https://github.com/bosens-China/ai-i18n/commit/9ac1a758db6a3c7016d3d2edb4eaad8362a4d621))
* **vite:** content-hash built locale packets ([a54ded2](https://github.com/bosens-China/ai-i18n/commit/a54ded2511940a6e40e2d4442c5dd0fcb9e3f0e7))
* **vite:** defer locale activation past code-splitting, auto-detect vitest framework, and default HTML content attr ([e332f17](https://github.com/bosens-China/ai-i18n/commit/e332f17de8485794127a9a7b8c58a075c8083c65))


### Bug Fixes

* **vite:** fix P0 AST/HTML/SSR bugs and optimize Vite 8 plugin & build pipeline ([aceeebf](https://github.com/bosens-China/ai-i18n/commit/aceeebfb56be345cf85ad780071ec9f02ab6092c))


### Performance Improvements

* **vite,cli:** fix scan @vite-ignore/symlink bugs and parallelize scan & adapters ([ab241cb](https://github.com/bosens-China/ai-i18n/commit/ab241cb073e85067ff8db8439828cf3a8711d666))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @ai-i18n/analyzer bumped to 2.1.0
    * @ai-i18n/core bumped to 3.0.1

## [4.0.0](https://github.com/bosens-China/ai-i18n/compare/vite-v3.0.0...vite-v4.0.0) (2026-12-02)


### ⚠ BREAKING CHANGES

* **vite:** 移除 @ai-i18n/vite 内置的 ai-i18n 命令，改用 use-ai-i18n-cli Skill 自带脚本。

### Features

* **vite:** 将补译脚本迁移到 Skill 并发现应用配置 ([36b2486](https://github.com/bosens-China/ai-i18n/commit/36b2486ef9e1e88647ceddeac33aabae4aaa9936))

## [3.0.0](https://github.com/bosens-China/ai-i18n/compare/vite-v2.0.0...vite-v3.0.0) (2026-12-02)


### ⚠ BREAKING CHANGES

* **review:** 拆出 @ai-i18n/review 并公开审校协议
* **vite:** 按 Vite 8 契约解析扫描入口
* **vite:** 停用 prune 命令与预览
* 移除 node:sqlite 索引、scope: 'file' 文件级身份及 diagnostics.performance/timing 配置；源码区收敛为 <locale>.json 与 <locale>.manual.json 两份纯 JSON，生产构建支持默认自动拆包与 splitChunk/transformLocale，并随 @ai-i18n/vite 提供内置 ai-i18n CLI。
* Remove legacy translation memory, provider, occurrence-scoped translation and runtime APIs. Use repository keys, manual locale files and the translation adapter instead.
* 最低 Node.js 升至 22.13.0；t() 默认全局并使用第二参数对象；提取索引改用内置 SQLite；翻译资源改为 manual 与极简 locales；移除内置 Provider、远程覆盖及旧 SQLite 包。

### Features

* **review-ui:** 建立 CSS Token 分层 ([4104b7c](https://github.com/bosens-China/ai-i18n/commit/4104b7cf05ded8738898b5e81277ee7ad2328fbf))
* **review:** 拆出 @ai-i18n/review 并公开审校协议 ([95f4249](https://github.com/bosens-China/ai-i18n/commit/95f4249fe064d9ad29575fe4a336464655610ad9))
* **vite:** 按 Vite 8 契约解析扫描入口 ([d7e83d9](https://github.com/bosens-China/ai-i18n/commit/d7e83d9fbb9eb1da0cb060a1d90367d86a9fd32d))
* 精简核心存储与文案身份，新增内置 CLI 与自定义拆包 ([fd57869](https://github.com/bosens-China/ai-i18n/commit/fd5786913030788178da36b05e56d2097ee8b06b))
* 重构仓库级翻译资源与构建扫描 ([c543125](https://github.com/bosens-China/ai-i18n/commit/c5431259c7b4c016ae5ead6ade800363cf222f9d))


### Bug Fixes

* migrate translation APIs to repository model ([c4e4681](https://github.com/bosens-China/ai-i18n/commit/c4e4681bce20f3bfb47701ad447174100394ce34))
* **vite:** 停用 prune 命令与预览 ([35207e4](https://github.com/bosens-China/ai-i18n/commit/35207e4672b33fe2ee8ac21f7f5b704fef6677d1))
* **vite:** 拒绝大小写冲突的语言文件名 ([e5de51e](https://github.com/bosens-China/ai-i18n/commit/e5de51e56af48bc4e47c4b1b4e8e0054aabd7c4d))
* **vite:** 让 transformLocale 在缺译校验与统计前生效 ([31fc258](https://github.com/bosens-China/ai-i18n/commit/31fc258c473bf365e76a0d8969d3f7e64f504017))
* **vite:** 防止并发补译丢失并修复生产分包 ([8aac563](https://github.com/bosens-China/ai-i18n/commit/8aac563feb6d65baf88d71353f0876045490b7a2))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @ai-i18n/analyzer bumped to 2.0.0
    * @ai-i18n/core bumped to 3.0.0

## [2.0.0](https://github.com/bosens-China/ai-i18n/compare/vite-v1.1.0...vite-v2.0.0) (2026-11-03)


### ⚠ BREAKING CHANGES

* 引入独立配置并调整翻译持久化与构建诊断

### Features

* 引入独立配置并调整翻译持久化与构建诊断 ([cb8ea57](https://github.com/bosens-China/ai-i18n/commit/cb8ea57dd631d2fba3ad755c895c91931acc83a2))


### Bug Fixes

* **vite:** 统一项目与翻译校对图标 ([b96eaa4](https://github.com/bosens-China/ai-i18n/commit/b96eaa4fe43231baed94a848c5f9f1edfeac8769))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @ai-i18n/analyzer bumped to 1.0.1
    * @ai-i18n/core bumped to 2.0.0
  * devDependencies
    * @ai-i18n/sqlite bumped to 2.0.0

## [1.1.0](https://github.com/bosens-China/ai-i18n/compare/vite-v1.0.0...vite-v1.1.0) (2026-10-30)


### Features

* **vite:** 支持远程译文快照与叠加模式 ([313f9f6](https://github.com/bosens-China/ai-i18n/commit/313f9f6e7a0a285490a3798ecf9fe4fcd2cc06d9))

## [1.0.0](https://github.com/bosens-China/ai-i18n/compare/vite-v1.0.0-alpha.39...vite-v1.0.0) (2026-10-10)


### Features

* **sqlite:** 保留翻译缓存并提供 MCP 项目候选 ([70d0d0b](https://github.com/bosens-China/ai-i18n/commit/70d0d0b0b8180d4bb264e5b278eb40497679e0a7))
* **sqlite:** 支持项目候选同步、自动复用与审查选择 ([38818e3](https://github.com/bosens-China/ai-i18n/commit/38818e32fc83d7d92d3746d26f03b0e45b7d7e68))
* **vite:** 默认提取 HTML 并简化语言分包配置 ([653af79](https://github.com/bosens-China/ai-i18n/commit/653af797f09b195e72a9b72ec945b3a51532f5d4))
* **vite:** 默认清理构建中的孤儿译文 ([35f08f5](https://github.com/bosens-China/ai-i18n/commit/35f08f5c93050d6943afdf148076dfc8eabfd8ab))
* 发布首个正式版本 ([d03393c](https://github.com/bosens-China/ai-i18n/commit/d03393c23d860343df8bc1f7587a6cbad2810e2d))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @ai-i18n/analyzer bumped to 1.0.0
    * @ai-i18n/core bumped to 1.0.0
  * devDependencies
    * @ai-i18n/sqlite bumped to 1.0.0

## [1.0.0-alpha.39](https://github.com/bosens-China/ai-i18n/compare/vite-v1.0.0-alpha.38...vite-v1.0.0-alpha.39) (2026-09-24)


### Bug Fixes

* **vite:** 修复 Dev 重启时扫描服务误判占用 ([90df070](https://github.com/bosens-China/ai-i18n/commit/90df070682ebc5360592735b5702eed76cf70716))

## [1.0.0-alpha.38](https://github.com/bosens-China/ai-i18n/compare/vite-v1.0.0-alpha.37...vite-v1.0.0-alpha.38) (2026-09-24)


### Features

* **vite:** 支持构建缺译时失败 ([880ff44](https://github.com/bosens-China/ai-i18n/commit/880ff44efe84c52952ac89eaa579f89d486b90d1))

## [1.0.0-alpha.37](https://github.com/bosens-China/ai-i18n/compare/vite-v1.0.0-alpha.36...vite-v1.0.0-alpha.37) (2026-09-20)


### Bug Fixes

* **analyzer:** 修复 Vue 默认值文案的源码位置映射 ([10f2ea3](https://github.com/bosens-China/ai-i18n/commit/10f2ea3db1ddaae65bdc0079538ff6f9a5b2dd92))


### Performance Improvements

* **vite:** 合并扫描分析并省略浏览器注册工作 ([2ae3ee8](https://github.com/bosens-China/ai-i18n/commit/2ae3ee85e51e21036b74eec6da2a5c9f52fa5081))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @ai-i18n/analyzer bumped to 1.0.0-alpha.30

## [1.0.0-alpha.36](https://github.com/bosens-China/ai-i18n/compare/vite-v1.0.0-alpha.35...vite-v1.0.0-alpha.36) (2026-09-20)


### Bug Fixes

* **vite:** 修复入口扫描兼容性并透传配置加载器 ([a56c9b1](https://github.com/bosens-China/ai-i18n/commit/a56c9b1d961cac50fd6ba2597ba6e3802cf50c83))

## [1.0.0-alpha.35](https://github.com/bosens-China/ai-i18n/compare/vite-v1.0.0-alpha.34...vite-v1.0.0-alpha.35) (2026-09-17)


### Features

* **agent:** 打包三平台插件并同步 Skills 与使用文档 ([91da2af](https://github.com/bosens-China/ai-i18n/commit/91da2afdf87ae226d7b6aa5d8c53fe884ced48a1))
* **vite:** 增加入口扫描缓存、构建统计与校对同步 ([350492f](https://github.com/bosens-China/ai-i18n/commit/350492fb41977fa9fb983fc8f7667d498e6e4b64))


### Bug Fixes

* **core:** 防止译文 JSON 重复键静默覆盖 ([d9e3bed](https://github.com/bosens-China/ai-i18n/commit/d9e3bedbd831f86a9ae11d40fbf17cc0ae1ea32c))
* **vite:** 修复连续写入译文时丢失 Dev 更新 ([946aad4](https://github.com/bosens-China/ai-i18n/commit/946aad4c7bafbba76091be05653c9e4946135806))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @ai-i18n/analyzer bumped to 1.0.0-alpha.29
    * @ai-i18n/core bumped to 1.0.0-alpha.20
  * devDependencies
    * @ai-i18n/sqlite bumped to 1.0.0-alpha.9

## [1.0.0-alpha.34](https://github.com/bosens-China/ai-i18n/compare/vite-v1.0.0-alpha.33...vite-v1.0.0-alpha.34) (2026-09-16)


### Bug Fixes

* **vite:** 修复 Dev 译文缓存与缺失统计 ([d0351d5](https://github.com/bosens-China/ai-i18n/commit/d0351d520f9b22ba09d5145205f0ee45b64291a1))

## [1.0.0-alpha.33](https://github.com/bosens-China/ai-i18n/compare/vite-v1.0.0-alpha.32...vite-v1.0.0-alpha.33) (2026-09-11)


### Features

* **vite:** 增加启动与转换性能诊断及演示对照 ([08eccc9](https://github.com/bosens-China/ai-i18n/commit/08eccc90326629963a89aed3546df171b954f2a9))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @ai-i18n/analyzer bumped to 1.0.0-alpha.28

## [1.0.0-alpha.32](https://github.com/bosens-China/ai-i18n/compare/vite-v1.0.0-alpha.31...vite-v1.0.0-alpha.32) (2026-09-11)


### Bug Fixes

* **vite:** 过滤内部存储文件事件并修复热更新读取竞态 ([4bea537](https://github.com/bosens-China/ai-i18n/commit/4bea5372bc48952ddee0e2ca7eda3a7014c7c39c))

## [1.0.0-alpha.31](https://github.com/bosens-China/ai-i18n/compare/vite-v1.0.0-alpha.30...vite-v1.0.0-alpha.31) (2026-09-07)


### Bug Fixes

* **core:** 修复原型同名文案的提取与持久化 ([7ce33c6](https://github.com/bosens-China/ai-i18n/commit/7ce33c6ad2ed66b488820f60983b47b26d0cbc4e))
* **vite:** 修复出现位置校对的热更新 ([45ddbe5](https://github.com/bosens-China/ai-i18n/commit/45ddbe5f1132a60c98a5c341821e55fd9878785c))
* **vite:** 防止 Provider 旧结果覆盖外部译文修改 ([7a53568](https://github.com/bosens-China/ai-i18n/commit/7a535684d98dd59755894c259cd7bf1326b104a0))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @ai-i18n/analyzer bumped to 1.0.0-alpha.27
    * @ai-i18n/core bumped to 1.0.0-alpha.19
  * devDependencies
    * @ai-i18n/sqlite bumped to 1.0.0-alpha.8

## [1.0.0-alpha.30](https://github.com/bosens-China/ai-i18n/compare/vite-v1.0.0-alpha.29...vite-v1.0.0-alpha.30) (2026-09-01)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @ai-i18n/analyzer bumped to 1.0.0-alpha.26
    * @ai-i18n/core bumped to 1.0.0-alpha.18
  * devDependencies
    * @ai-i18n/sqlite bumped to 1.0.0-alpha.7

## [1.0.0-alpha.29](https://github.com/bosens-China/ai-i18n/compare/vite-v1.0.0-alpha.28...vite-v1.0.0-alpha.29) (2026-08-31)


### Bug Fixes

* **diagnostics:** 按当前语言选择诊断文案 ([d709ebb](https://github.com/bosens-China/ai-i18n/commit/d709ebbce590626e68ce1a28b2472ed08c2d795b))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @ai-i18n/analyzer bumped to 1.0.0-alpha.25
    * @ai-i18n/core bumped to 1.0.0-alpha.17
  * devDependencies
    * @ai-i18n/sqlite bumped to 1.0.0-alpha.6

## [1.0.0-alpha.28](https://github.com/bosens-China/ai-i18n/compare/vite-v1.0.0-alpha.27...vite-v1.0.0-alpha.28) (2026-08-31)


### Bug Fixes

* **vite:** 改进静态提取诊断与宏声明 ([a447ff6](https://github.com/bosens-China/ai-i18n/commit/a447ff6b057361b45b826db853fd945b58682e99))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @ai-i18n/analyzer bumped to 1.0.0-alpha.24

## [1.0.0-alpha.27](https://github.com/bosens-China/ai-i18n/compare/vite-v1.0.0-alpha.26...vite-v1.0.0-alpha.27) (2026-08-29)


### Features

* **review-ui:** 支持切换界面语言 ([aad5ac0](https://github.com/bosens-China/ai-i18n/commit/aad5ac073f5657bbb2e942554328f7e4cb26fc40))
* **vite:** 优化控制台诊断配色 ([82485a5](https://github.com/bosens-China/ai-i18n/commit/82485a5273a30182055fd8e6312b6a3d2f332dd2))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @ai-i18n/analyzer bumped to 1.0.0-alpha.23
    * @ai-i18n/core bumped to 1.0.0-alpha.16
  * devDependencies
    * @ai-i18n/sqlite bumped to 1.0.0-alpha.5

## [1.0.0-alpha.26](https://github.com/bosens-China/ai-i18n/compare/vite-v1.0.0-alpha.25...vite-v1.0.0-alpha.26) (2026-08-28)


### Features

* **core:** 使用固定哈希桶存储项目译文 ([e76f40a](https://github.com/bosens-China/ai-i18n/commit/e76f40a199b05ec9ca484190bbc2896ae54cfa44))


### Bug Fixes

* **diagnostics:** 统一开发者诊断语言 ([230cebb](https://github.com/bosens-China/ai-i18n/commit/230cebb121b4ac99fe14596bedaf591ff568c59d))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @ai-i18n/analyzer bumped to 1.0.0-alpha.22
    * @ai-i18n/core bumped to 1.0.0-alpha.15
  * devDependencies
    * @ai-i18n/sqlite bumped to 1.0.0-alpha.4

## [1.0.0-alpha.25](https://github.com/bosens-China/ai-i18n/compare/vite-v1.0.0-alpha.24...vite-v1.0.0-alpha.25) (2026-08-28)


### Features

* **core:** 重构项目译文分片存储 ([5e21b26](https://github.com/bosens-China/ai-i18n/commit/5e21b26b9f47dfa0027b68a0141fb99115c42bb5))
* **review-ui:** 优化独立校对页桌面体验 ([e243aa8](https://github.com/bosens-China/ai-i18n/commit/e243aa84022f09bc65d9baf5233cd42d25b9ba2c))
* **vite:** 恢复 Review 独立入口 ([76644db](https://github.com/bosens-China/ai-i18n/commit/76644dbe170b888facc3e4db531fc30e6009e777))


### Bug Fixes

* **vite:** 修复 Vue 模板属性 occurrence 注入 ([527fd3f](https://github.com/bosens-China/ai-i18n/commit/527fd3fb82aaa5fb8f2e301707f945eb2434c8ef))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @ai-i18n/analyzer bumped to 1.0.0-alpha.21
    * @ai-i18n/core bumped to 1.0.0-alpha.14
  * devDependencies
    * @ai-i18n/sqlite bumped to 1.0.0-alpha.3

## [1.0.0-alpha.24](https://github.com/bosens-China/ai-i18n/compare/vite-v1.0.0-alpha.23...vite-v1.0.0-alpha.24) (2026-08-21)


### Features

* **vite:** 重构 Review 工作台与存储适配器 ([424a005](https://github.com/bosens-China/ai-i18n/commit/424a00563bcc8abd4bf976a23eae75bc48569b8a))
* **vite:** 重构 Review 工作台布局与定位体验 ([e500079](https://github.com/bosens-China/ai-i18n/commit/e500079a380840ee938f446aeaf8ccd981458925))


### Bug Fixes

* **vite:** 修复 Dev 跨文件静态分析冷启动 ([4f70fe5](https://github.com/bosens-China/ai-i18n/commit/4f70fe5d949f88e19bcaf69d20ffb9370da2338d))
* **vite:** 修复 Review 工作台资源加载与样式隔离 ([f7da055](https://github.com/bosens-China/ai-i18n/commit/f7da055fa7bff2141c0e2181a55f8a03617b51b0))
* **vite:** 修复 Vue Options 模板自动导入绑定 ([3c5e02a](https://github.com/bosens-China/ai-i18n/commit/3c5e02ac10957a1c9fed84283cd7c0a2d2ba6f0e))
* **vite:** 清理旧版 extracted 文件命名 ([e2b45d4](https://github.com/bosens-China/ai-i18n/commit/e2b45d46cf897a4feeeb09734f03c5f1b15a5ec4))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @ai-i18n/analyzer bumped to 1.0.0-alpha.20
    * @ai-i18n/core bumped to 1.0.0-alpha.13
  * devDependencies
    * @ai-i18n/sqlite bumped to 1.0.0-alpha.2

## [1.0.0-alpha.23](https://github.com/bosens-China/ai-i18n/compare/vite-v1.0.0-alpha.22...vite-v1.0.0-alpha.23) (2026-08-18)


### Bug Fixes

* **vite:** 优化 Dev 模块加载与状态同步 ([82f06ca](https://github.com/bosens-China/ai-i18n/commit/82f06ca42cbaf4c0fd9eed6bffc2dfc5c82040b0))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @ai-i18n/analyzer bumped to 1.0.0-alpha.19

## [1.0.0-alpha.22](https://github.com/bosens-China/ai-i18n/compare/vite-v1.0.0-alpha.21...vite-v1.0.0-alpha.22) (2026-08-18)


### Bug Fixes

* **vite:** 优化 Dev 持久化与冷启动链路 ([8c69c8a](https://github.com/bosens-China/ai-i18n/commit/8c69c8aef6ae24edfb2446e451a6a1e24d5749fe))

## [1.0.0-alpha.21](https://github.com/bosens-China/ai-i18n/compare/vite-v1.0.0-alpha.20...vite-v1.0.0-alpha.21) (2026-08-17)


### Features

* **vite:** 优化 Dev 管线可靠性与诊断 ([0940ce0](https://github.com/bosens-China/ai-i18n/commit/0940ce02b5c6d018725804300ccd0e665d204d75))


### Bug Fixes

* **deps:** 升级 Vite 插件运行时依赖 ([f7920d4](https://github.com/bosens-China/ai-i18n/commit/f7920d42d312181690214b761fa7873287d4f693))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @ai-i18n/analyzer bumped to 1.0.0-alpha.18
    * @ai-i18n/core bumped to 1.0.0-alpha.12

## [1.0.0-alpha.20](https://github.com/bosens-China/ai-i18n/compare/vite-v1.0.0-alpha.19...vite-v1.0.0-alpha.20) (2026-08-13)


### Features

* **vite:** 完善翻译校对开发服务 ([d3706a0](https://github.com/bosens-China/ai-i18n/commit/d3706a07a32b7366ba5c96436aae24f206f71831))

## [1.0.0-alpha.19](https://github.com/bosens-China/ai-i18n/compare/vite-v1.0.0-alpha.18...vite-v1.0.0-alpha.19) (2026-08-11)


### Features

* **vite:** 添加翻译校对页面 ([2dabbea](https://github.com/bosens-China/ai-i18n/commit/2dabbea82aed4f511095386b3872d814906b402d))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @ai-i18n/analyzer bumped to 1.0.0-alpha.17
    * @ai-i18n/core bumped to 1.0.0-alpha.11

## [1.0.0-alpha.18](https://github.com/bosens-China/ai-i18n/compare/vite-v1.0.0-alpha.17...vite-v1.0.0-alpha.18) (2026-08-08)


### Bug Fixes

* **deps:** 升级主流程依赖 ([f21ed32](https://github.com/bosens-China/ai-i18n/commit/f21ed3228e7c6cf5b5270c186191b823b56dad48))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @ai-i18n/analyzer bumped to 1.0.0-alpha.16

## [1.0.0-alpha.17](https://github.com/bosens-China/ai-i18n/compare/vite-v1.0.0-alpha.16...vite-v1.0.0-alpha.17) (2026-08-07)


### Features

* 支持文件级人工译文覆盖 ([2b78e41](https://github.com/bosens-China/ai-i18n/commit/2b78e414c04df136d5d9a379459bb9678cec1dc8))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @ai-i18n/analyzer bumped to 1.0.0-alpha.15
    * @ai-i18n/core bumped to 1.0.0-alpha.10

## [1.0.0-alpha.16](https://github.com/bosens-China/ai-i18n/compare/vite-v1.0.0-alpha.15...vite-v1.0.0-alpha.16) (2026-08-07)


### Bug Fixes

* **core:** 打开存储时迁移旧翻译文件 ([40d33a3](https://github.com/bosens-China/ai-i18n/commit/40d33a3d3cb8b26807a425a962138ea5f2cd191b))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @ai-i18n/analyzer bumped to 1.0.0-alpha.14
    * @ai-i18n/core bumped to 1.0.0-alpha.9

## [1.0.0-alpha.15](https://github.com/bosens-China/ai-i18n/compare/vite-v1.0.0-alpha.14...vite-v1.0.0-alpha.15) (2026-08-06)


### Features

* **core:** 默认 JSON 省略存储标记 ([d09dad7](https://github.com/bosens-China/ai-i18n/commit/d09dad722b62304c9914ebb64a98163bb88b68eb))
* **vite:** 支持 Translation Memory 配置与 Provider 缓存刷新 ([70e9d59](https://github.com/bosens-China/ai-i18n/commit/70e9d5978d90308659c3159667238e9ad01abfd2))
* **vite:** 收紧配置与 Provider 事件契约 ([b8c3661](https://github.com/bosens-China/ai-i18n/commit/b8c36610e50275759888af07c6eaafe0c7a91652))
* 支持可审查的 LLM 日志 ([395d778](https://github.com/bosens-China/ai-i18n/commit/395d778cc256acda757a42e2d954bb0c625a5acb))


### Bug Fixes

* **vite:** 提示 Vitest 使用专用适配器 ([8cefe17](https://github.com/bosens-China/ai-i18n/commit/8cefe1756994c13778508f2f1c551f3b6c6e14d4))
* **vite:** 统一生成声明文件头 ([f11d6f2](https://github.com/bosens-China/ai-i18n/commit/f11d6f208572445b422c153712c1d310cd6a5216))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @ai-i18n/analyzer bumped to 1.0.0-alpha.13
    * @ai-i18n/core bumped to 1.0.0-alpha.8

## [1.0.0-alpha.14](https://github.com/bosens-China/ai-i18n/compare/vite-v1.0.0-alpha.13...vite-v1.0.0-alpha.14) (2026-08-03)


### Bug Fixes

* **release:** 稳定内部包发布依赖 ([1734156](https://github.com/bosens-China/ai-i18n/commit/1734156fd4cf0926aa2480676f60861da59fd9c1))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @ai-i18n/analyzer bumped to 1.0.0-alpha.12
    * @ai-i18n/core bumped to 1.0.0-alpha.7

## [1.0.0-alpha.13](https://github.com/bosens-China/ai-i18n/compare/vite-v1.0.0-alpha.12...vite-v1.0.0-alpha.13) (2026-08-03)


### Bug Fixes

* **deps:** 升级发布包依赖 ([f5526a2](https://github.com/bosens-China/ai-i18n/commit/f5526a2bfd5875929ad8f109c4afcd3129cf0765))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @ai-i18n/analyzer bumped to 1.0.0-alpha.11

## [1.0.0-alpha.12](https://github.com/bosens-China/ai-i18n/compare/vite-v1.0.0-alpha.11...vite-v1.0.0-alpha.12) (2026-07-31)


### Features

* **vite:** 完善 Vue Runtime 与类型桥接 ([3280399](https://github.com/bosens-China/ai-i18n/commit/32803999b5f05e09e57097b1905d712b5a883fc0))
* **vite:** 完善 Vue 与 monorepo 源码提取 ([666dc15](https://github.com/bosens-China/ai-i18n/commit/666dc150a1cb9a5334cdf2b8106eaf3d963e7de6))


### Bug Fixes

* **vite:** 串行化 Dev 状态事务 ([fe29e5a](https://github.com/bosens-China/ai-i18n/commit/fe29e5a74eca7a383d441635f10ede3143c2c323))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @ai-i18n/analyzer bumped to 1.0.0-alpha.10

## [1.0.0-alpha.11](https://github.com/bosens-China/ai-i18n/compare/vite-v1.0.0-alpha.10...vite-v1.0.0-alpha.11) (2026-07-30)


### Features

* **vite:** auto-import Runtime APIs in framework modes ([36bac00](https://github.com/bosens-China/ai-i18n/commit/36bac0025f5a145e4af3f32f5dc03fcea5f647c0))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @ai-i18n/analyzer bumped to 1.0.0-alpha.9

## [1.0.0-alpha.10](https://github.com/bosens-China/ai-i18n/compare/vite-v1.0.0-alpha.9...vite-v1.0.0-alpha.10) (2026-07-30)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @ai-i18n/analyzer bumped to 1.0.0-alpha.8

## [1.0.0-alpha.9](https://github.com/bosens-China/ai-i18n/compare/vite-v1.0.0-alpha.8...vite-v1.0.0-alpha.9) (2026-07-29)


### Features

* **vite:** 完善生成声明的 API 说明 ([3d252dc](https://github.com/bosens-China/ai-i18n/commit/3d252dcdc4c5defc5e84d61824a783cd5e1e58e3))
* **vite:** 提示 Dev 未翻译文案 ([1d806b8](https://github.com/bosens-China/ai-i18n/commit/1d806b840ddc3ec5631d379425abcf4adf36f0f0))
* 支持静态文案树翻译 ([7f5fb09](https://github.com/bosens-China/ai-i18n/commit/7f5fb09b9bc0e8313f5115dfb828fe3259b2264b))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @ai-i18n/analyzer bumped to 1.0.0-alpha.7
    * @ai-i18n/core bumped to 1.0.0-alpha.6

## [1.0.0-alpha.8](https://github.com/bosens-China/ai-i18n/compare/vite-v1.0.0-alpha.7...vite-v1.0.0-alpha.8) (2026-07-29)


### Features

* 新增 Vue tRef 响应式翻译 API ([e03a48b](https://github.com/bosens-China/ai-i18n/commit/e03a48b75a2b94c80f22af90598ab02b6acb5076))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @ai-i18n/analyzer bumped to 1.0.0-alpha.6

## [1.0.0-alpha.7](https://github.com/bosens-China/ai-i18n/compare/vite-v1.0.0-alpha.6...vite-v1.0.0-alpha.7) (2026-07-29)


### Features

* 完善框架运行时与 ESLint 生命周期诊断 ([b2f51a9](https://github.com/bosens-China/ai-i18n/commit/b2f51a92b2254cd8387d2dee6ba5d2b3013da36a))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @ai-i18n/analyzer bumped to 1.0.0-alpha.5
    * @ai-i18n/core bumped to 1.0.0-alpha.5

## [1.0.0-alpha.6](https://github.com/bosens-China/ai-i18n/compare/vite-v1.0.0-alpha.5...vite-v1.0.0-alpha.6) (2026-07-27)


### Features

* **vite:** 导出公开 Translator 契约类型 ([64e6c1a](https://github.com/bosens-China/ai-i18n/commit/64e6c1aee317b8254e6cc8626b4e6b029479c0dc))


### Bug Fixes

* **vite:** 改为显式开启自动导入 ([afd6044](https://github.com/bosens-China/ai-i18n/commit/afd60447690afece9ca1f9cc43e19c09832f2e4b))

## [1.0.0-alpha.5](https://github.com/bosens-China/ai-i18n/compare/vite-v1.0.0-alpha.4...vite-v1.0.0-alpha.5) (2026-07-26)


### ⚠ BREAKING CHANGES

* 统一消息标识与 Translator 契约
* 精简 Runtime、Vite 与 MCP 接口

### Features

* **openai:** 按语言集合合并翻译请求 ([8521bcb](https://github.com/bosens-China/ai-i18n/commit/8521bcbd87b604f076278a6ffa50e8bfb91fbaee))
* 支持并发安全的翻译内存与人工审校 ([8dfcc94](https://github.com/bosens-China/ai-i18n/commit/8dfcc94b4f2986b8b9c71c7596726e5f3d2a1430))
* 支持开发者诊断中英文切换 ([3c6fb8f](https://github.com/bosens-China/ai-i18n/commit/3c6fb8f2c2181417774a787abeb035a89110c456))
* 支持静态消息集合宏与推荐语法检查 ([5ddfc49](https://github.com/bosens-China/ai-i18n/commit/5ddfc49968dffc5c93b0c78035f1b33b9841b242))
* 收紧翻译协议与消息参数契约 ([b5e51b8](https://github.com/bosens-China/ai-i18n/commit/b5e51b87b98623035acf852cb28a2ce6852e2644))
* 精简 Runtime、Vite 与 MCP 接口 ([d724b0a](https://github.com/bosens-China/ai-i18n/commit/d724b0a4066dfb82eb81398f2623f423039f26db))
* 统一消息标识与 Translator 契约 ([8468555](https://github.com/bosens-China/ai-i18n/commit/8468555daa4f0ed2acd08a7ec0df65d20bb8266d))


### Bug Fixes

* **vite:** 避免写入过期的 Provider 结果 ([c2316f8](https://github.com/bosens-China/ai-i18n/commit/c2316f89b01de12b40ed7291d4fdb8eb92aeb39f))
* 统一跨平台稳定排序 ([af47704](https://github.com/bosens-China/ai-i18n/commit/af4770412012f8e15d652047c5b1938656d59013))
* 避免模板占位符字面量冲突 ([bea949f](https://github.com/bosens-China/ai-i18n/commit/bea949fca30cef02c5058641c708c33e23216411))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @ai-i18n/analyzer bumped to 1.0.0-alpha.4
    * @ai-i18n/core bumped to 1.0.0-alpha.4

## [1.0.0-alpha.4](https://github.com/bosens-China/ai-i18n/compare/vite-v1.0.0-alpha.3...vite-v1.0.0-alpha.4) (2026-07-25)


### Bug Fixes

* **vite:** 在非 Windows 平台也归一化依赖路径反斜杠 ([8e8e618](https://github.com/bosens-China/ai-i18n/commit/8e8e6184144ded7dbf7faf033cdf51b2d95e343d))

## [1.0.0-alpha.3](https://github.com/bosens-China/ai-i18n/compare/vite-v1.0.0-alpha.2...vite-v1.0.0-alpha.3) (2026-07-25)


### Features

* **vite:** improve runtime and extraction reliability ([926734c](https://github.com/bosens-China/ai-i18n/commit/926734cc8a5482a94c685abeca0939b927edc865))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @ai-i18n/analyzer bumped to 1.0.0-alpha.3
    * @ai-i18n/core bumped to 1.0.0-alpha.3

## [1.0.0-alpha.2](https://github.com/bosens-China/ai-i18n/compare/vite-v1.0.0-alpha.1...vite-v1.0.0-alpha.2) (2026-07-24)


### Features

* **vite:** 支持单层 extracted 路径、缓存优化与 React t 引用同步 ([bc2012d](https://github.com/bosens-China/ai-i18n/commit/bc2012d8fd7562d69ad72a6f9c533c0e6e8715ad))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @ai-i18n/analyzer bumped to 1.0.0-alpha.2
    * @ai-i18n/core bumped to 1.0.0-alpha.2

## [1.0.0-alpha.1](https://github.com/bosens-China/ai-i18n/compare/vite-v1.0.0-alpha.0...vite-v1.0.0-alpha.1) (2026-07-24)


### Features

* **vite:** 完成 Phase 2 增量构建、按语言加载与有界缓存 ([b4e59d5](https://github.com/bosens-China/ai-i18n/commit/b4e59d50316eb0525b1d9426b6c2d53cd1e5bf18))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @ai-i18n/analyzer bumped to 1.0.0-alpha.1
    * @ai-i18n/core bumped to 1.0.0-alpha.1

## 1.0.0-alpha.0

### Major Changes

- 47504fb: 发布首个 Vite 8 浏览器 Runtime alpha，包含 Vanilla/Vue/React 三种互斥模式、HTML、自动导入、OpenAI-compatible Provider、ESLint 静态检查和独立 MCP 服务。

### Patch Changes

- Updated dependencies [47504fb]
  - @ai-i18n/analyzer@1.0.0-alpha.0
  - @ai-i18n/core@1.0.0-alpha.0
