# 发布与 CI

## 工作流职责

各工作流独立维护，职责如下：

| 工作流        | 触发                                            | 职责                                                                            |
| ------------- | ----------------------------------------------- | ------------------------------------------------------------------------------- |
| `ci.yml`      | PR、普通 `main` push                            | 日常质量门禁、候选 tarball 验证，以及独立站点改动的部署调度                     |
| `release.yml` | `packages/**` 等路径的 `main` push；可手动      | 发布候选验证、Release Please 版本 / GitHub Release，以及 npm Trusted Publishing |
| `pages.yml`   | CI 确认独立站点改动，或 Release 成功发布 npm 后 | 构建并部署调用方同一提交的 GitHub Pages                                         |

最低 Node 版本任务先在 Node 24 构建发布包，再分别切换到 Node 20.19.0 和 22.12.0，
导入各包构建产物并构建 Vanilla、Vue 和 React 示例。tsdown 仅是构建工具，
其 Node 要求不改变发布包的运行时兼容承诺。

日常验证只需 `ci.yml`。Release Please 生成的 `chore: release main` 合并提交由
`release.yml` 对同一 SHA 执行完整门禁，因此跳过重复的日常 CI。其他 `main` push 仍执行 CI。
发版与站点部署保留各自的权限与工作流文件；CI 与 Release 通过
[复用工作流](https://docs.github.com/en/actions/how-tos/reuse-automations/reuse-workflows)统一调度。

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
7. 发版通道只有在 Release Please 创建了新 Release，且对应 npm 发布 job 成功后，才调用
   `pages.yml` 部署同一提交的站点。该通道在仅创建或更新 Release PR、npm 失败或跳过时不部署；
   不涉及可发布包改动的站点更新走下面的独立通道。

## 独立站点部署

npm 是否发版继续由 Release Please 根据组件范围与 Conventional Commits 判断。Pages 根据实际
文件改动判断，不用 `docs` / `chore` 等前缀猜测是否需要更新站点。

| 本次 push 的改动                                    | npm            | Pages                             |
| --------------------------------------------------- | -------------- | --------------------------------- |
| 公开文档、静态示例或站点资源                        | 不强制发版     | main 的 CI 通过后部署             |
| 上述站点改动，同时修改包 README 或测试              | 不强制发版     | main 的 CI 通过后部署             |
| 包实现或配置，可同时包含站点改动                    | 按正常发版流程 | 等 Release PR 合并且 npm 成功发布 |
| 仅内部文档、根 README、测试、Skill 或本地 Hono 示例 | 不强制发版     | 不部署                            |
| PR 分支、CI 失败或无法取得比较基线                  | 按既有门禁判断 | 不独立部署                        |

- 独立通道包括 `apps/docs/docs/`、`apps/docs/components/`、文档站配置和依赖清单、
  `examples/react/`、`examples/vue/`、`examples/vanilla/`、`examples/shared/` 的站点输入，
  以及 Pages 构建工作流。示例的 README 和测试不作为站点内容。
- 比较 `github.event.before` 到当前 SHA 的整次 push 差异；不用最后一条提交消息或固定的
  `HEAD~1`。删除也算改动；重命名按旧路径删除和新路径新增判断，避免漏掉包代码变化。
- `packages/` 中除 Markdown 与 `test/` 目录外的改动阻止独立部署。包行为发生变化时仍需
  使用 `fix` / `feat` 等正确发版前缀，不能靠 `docs` 前缀绕过既有版本约定。
- Pages 仍只接受复用调用；CI 和 Release 分别负责各自的条件与权限，不恢复无门禁的独立部署。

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

手动 npm 补发不会触发 Pages。若站点部署失败，在对应的 CI 或 Release 运行中选择
**Re-run failed jobs**，只重跑失败的站点任务，保留已经成功的 npm 发布结果。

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
