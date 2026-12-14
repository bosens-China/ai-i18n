# 内部文档索引

面向 Agent 与维护者。先读本文件，再按任务打开对应的现行文档。

## 权威顺序

1. 源码、公开类型与测试：最终行为与导出契约的最高权威。
2. Agent Skill：[integrate-ai-i18n](../.agents/skills/integrate-ai-i18n/SKILL.md)（接入、配置、框架与审校规范）与 [use-ai-i18n-cli](../.agents/skills/use-ai-i18n-cli/SKILL.md)（Agent 扫描、补译与质检脚本契约）。
3. 根 [README.md](../README.md) / [README.zh-CN.md](../README.zh-CN.md) 与各 `packages/*/README.md`：人类入口说明与包级简介；[examples/](../examples/README.md) 作为 Vanilla / Vue / React 集成验证夹具保留。
4. [现行产品决策](./PRD.md)：跨模块的设计原因、边界与内部工作规则。
5. [发布与 CI](./release.md)：维护者发布流程。

代码、类型、测试和可执行工作流始终优先于说明性文档。本仓库不再维护独立的人类文档站。

## 未来计划

暂无。

## 其他文档

- [发布与 CI：独立版本与补发](./release.md)

## 进行中的需求

暂无。

新需求在 `docs/work/<feature-name>/` 下创建 `PRD.md` 与 `TODO.md`：

- PRD 只记录待确认或待实现的目标、决策和边界。
- TODO 只保留未完成事项。
- 完成后，将仍然有效的长期决策合并到 [PRD.md](./PRD.md)，再删除该工作目录。
- PRD 不得超过 400 个物理行。达到 400 行时使用 file-line-audit Skill 审查；超过上限时按主题拆分。总 PRD 的主题文件放在 `docs/prd/`，根 `docs/PRD.md` 保持索引与跨主题决策。

已完成的 TODO、验收记录、Phase PRD 与 Spike 不保留在工作树中；需要追溯时使用 Git 历史。
