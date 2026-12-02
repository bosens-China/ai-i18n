# 发布与 CI

## 工作流职责

各工作流独立维护，职责如下：

| 工作流        | 触发                                       | 职责                                                                            |
| ------------- | ------------------------------------------ | ------------------------------------------------------------------------------- |
| `ci.yml`      | PR、`main` push                            | 日常质量门禁、候选 tarball 验证，以及站点部署调度                               |
| `release.yml` | `packages/**` 等路径的 `main` push；可手动 | 发布候选验证、Release Please 版本 / GitHub Release，以及 npm Trusted Publishing |
| `pages.yml`   | `main` 的 CI check 通过后                  | 构建并部署调用方同一提交的 GitHub Pages                                         |

最低 Node 版本任务先在 Node 24 构建发布包，再分别切换到 Node 20.19.0 和 22.12.0，
导入各包构建产物并构建 Vanilla、Vue 和 React 示例。tsdown 仅是构建工具，
其 Node 要求不改变发布包的运行时兼容承诺。

每次 `main` push（包括 Release Please 的版本提交）都执行 `ci.yml` 的检查，
检查通过后由 CI 调用 Pages 部署同一提交。发版与站点部署保留各自的权限与工作流文件；
CI 通过[复用工作流](https://docs.github.com/en/actions/how-tos/reuse-automations/reuse-workflows)调度站点部署。

## 版本策略

五个 npm 包（Analyzer、Core、ESLint、Vite、Review）独立按 SemVer 升版；一次 Release PR 汇总本批需要发布的包。
不使用 `linked-versions`，也不要求无改动、无依赖影响的包陪同发布。

- 自身修复或功能按 `fix` / `feat` 生成版本；不兼容变更必须使用 `!` 或 `BREAKING CHANGE`
  明确表达，并说明迁移影响。
- Core 移除了公开的 `withFileLock`，属于不兼容变更。CLI、Review 和适配器在 Vite 内部共用译文写入锁。
- `node-workspace` 维护内部依赖联动；底层版本变化时，为受影响消费包生成依赖更新与版本。
  消费包的公开 API 若也不兼容，必须单独标记 breaking change，不能用自动依赖更新的 patch
  代替其 major 升版。独立发布的包可能版本不同，不能以版本号相同代替兼容性验证。
- 保留 `workspace:*`，打包后为精确内部依赖；用户只管理直接依赖，不手工对齐整套版本。
- 稳定版发布到 `latest`，显式预发布才使用 `alpha` 等标签。旧 alpha 记录保留，首次正式版
  发布后由新稳定版本更新 `latest`。
- 待首发的包在 `release-please-config.json` 登记，`package.json` 使用占位版本 `0.0.0`。Release Please 在首次版本 PR 中写入正式版本和 manifest 记录。

Vite 包移除 `ai-i18n` 命令入口属于不兼容变更；发布时必须使用 major 版本并说明安装更新后的 `use-ai-i18n-cli` Skill 和兼容的 Vite 版本。

本次 Vite 接入也属于不兼容变更：业务配置移入 `ai-i18n.config.ts`，`aiI18n()` 仅接受 `configFile`；相对目录基准改为独立配置所在目录。发布时明确要求迁移并保留原翻译路径，不能仅以 patch 发布。

## 发版流程

1. 影响 `packages/**` 或发布相关配置的提交合并到 `main` 后，`release.yml` 运行。纯文档、
   Agent Skill 和示例站点提交本身不会触发该 workflow。后续相关路径 push 触发工作流时，
   Release Please 只处理组件范围内符合发布规则的提交；不要假设先前的纯文档提交会自动进入
   某个包的 Release PR。
2. Linux runner 执行 `pnpm check` / `pnpm test`。Turbo 依据 workspace 依赖图安排发布包构建与
   检查；它不负责版本号和发布决策。
3. `pnpm release:verify` 在存在待升版首发包时，从同一工作区打包并验证各公开包。正式发布候选
   只包含 npm 尚无的非占位版本。Release PR 与其合并提交验证候选包时，在空 pnpm workspace
   中用本批 tarball 覆盖候选依赖，其余内部依赖从真实 npm registry 解析，并实际导入公开入口。
   验证后的 tarball、包路径和依赖优先顺序上传为保留一天的 workflow artifact。
4. 通过候选门禁后，`release` 保护待打 tag 的发布 PR 正文。Release Please 会重复解析正文，
   因此工作流先保护发布说明中的 HTML 字面量，再创建 tag 和 GitHub Release。
   待首发包在升版前由普通 CI 验证本地打包产物，升版后进入候选门禁。没有待发布版本时不上传 artifact。
5. 仅当本次确实创建 Release（或手动补发）时，最终发布 job 才下载已验证 artifact，并按
   Release Please 返回的 `paths_released` 选择包。它不重新构建或打包，不 checkout 仓库、
   不安装项目依赖，也不使用 `NODE_AUTH_TOKEN`，只由 npm CLI 按依赖拓扑通过 OIDC Trusted
   Publishing 上传。
6. `release-pr` 单独创建或更新下一版 PR。npm 发布只依赖本次 tag 与包验证，下一版 PR 的扫描失败时可单独重跑该任务。
7. Pages 由 CI 的 `check` 任务独立调度，不等待 npm 发布。

## 站点部署

每次推送到 `main` 后，只要 CI 的 `check` 任务通过，就构建并部署该提交的文档和示例；
不再按改动文件或 npm 发布结果筛选。PR 不部署，`check` 失败或被取消时也不部署。
最低 Node 版本任务独立运行，其结果不影响 Pages 调度。Pages 构建或部署失败时可重跑相应任务。

## Release PR 的 CI 审批

Release Please 当前使用仓库内置的 `GITHUB_TOKEN` 创建和更新版本 PR。GitHub 会让这类 PR 的
`pull_request` workflow 先等待具有写权限的维护者批准；这是 bot PR 的独立安全门禁，不由外部贡献者
审批策略决定。

维护者按以下顺序处理版本 PR：

1. 在 PR 的合并状态面板中选择 **Approve workflows to run**。
2. 等待普通 CI 完成，确认 `pnpm check`、`pnpm test` 和候选 tarball 验证通过。
3. 审查版本号、Changelog 与 workspace 依赖联动后再合并。
4. 合并后的 `main` 提交继续由 `release.yml` 验证并创建 tag、GitHub Release 与 npm 发布。

不要在 workflow 获批前合并版本 PR，否则尚未执行 job 的 run 会以过期失败结束。当前不为此流程新增
PAT 或 GitHub App，也不向版本提交添加 `[skip ci]`；若将来需要版本 PR 无人工介入地自动运行 CI，再
单独评估最小权限 GitHub App。

## 手动补发

新包进入自动发布前，需要在 npm 有包记录，并为 `release.yml` 配置 Trusted Publisher。维护者可先通过 [npm staged publishing](https://docs.npmjs.com/creating-and-publishing-scoped-public-packages/#staged-publishing) 为首次发布的包建立记录。

若 GitHub Release / tag 已创建但 npm 未上传（历史事故或发布步骤中断），在 Actions 里对
`Release` 使用 `workflow_dispatch`，选择 `main` 并填写 `publish_paths`，例如：

```json
["packages/analyzer", "packages/core", "packages/eslint", "packages/vite"]
```

会跳过 Release Please，在验证通过后按当前 `package.json` 版本直接 publish。工作流会拒绝
非 `main` 分支、空数组、重复路径以及未在 `release-please-config.json` 中登记的包路径；
不需要新增 Secret 或 GitHub Environment。

手动 npm 补发不会触发 Pages；站点由 main push 的 CI 部署。若站点部署失败，在对应的 CI
运行中选择 **Re-run failed jobs**，重跑失败的站点任务。

## 约定

- 五个 npm 包的 Trusted Publisher workflow 文件名保持为 `release.yml`。
- 发布包验证使用根 workspace 锁定的 `tsx`，在 `pnpm install --frozen-lockfile` 后执行。
  发布说明保护使用 Node 24 直接执行，两份脚本都纳入根 `tsc` 检查。
- 发布包之间统一使用 `workspace:*`，`pnpm pack` 后必须是当前 workspace 版本的
  精确依赖。旧的 ESLint、Vite 等消费包不能自动漂移到新 Analyzer/Core；底层版本变化由
  Release Please 的 `node-workspace` 插件生成配套消费包版本。
- 发布包的公共入口、运行行为或内部版本契约变化必须使用会触发发布的 `fix` / `feat`
  Conventional Commit；`refactor` 只允许不改变已发布契约的内部整理。前缀需符合
  `googleapis/release-please-action`，否则版本号不对或不会开 Release PR。
- 正式稳定版若恢复 `workspace:^`，必须先建立 SemVer 向后兼容和依赖范围最低版本测试；
  不能只验证范围内的最新版本。
