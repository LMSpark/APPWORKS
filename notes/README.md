# notes 收录规则

## 项目主入口与执行记录

- **AppWorks 现行主计划**从[新项目计划树](../docs/architecture/appworks-project-planning/project-governance-plan-tree.md)进入。
- **实施和专项取证**从[唯一实施台账](data-space-retirement-ledger.md)接续，按[逐项承接索引](../docs/architecture/appworks-project-planning/legacy-acceptance-crosswalk.md)直达对应的原章节。
- **历史归档**查[计划留存与归档清单](../docs/architecture/appworks-project-planning/plan-retention-review.md)，其中逐份登记实体位置和留存理由。

## 文件收录与用途

`notes/` 保存过程证据，不是产品真源。合同、规约和架构事实见 [docs/README.md](../docs/README.md)。

| 类别 | 命名 | 生命周期 |
|---|---|---|
| 实施台账 | `data-space-retirement-ledger.md` | 长期。只保留长期目标、推进看板和归档索引；新批次与交接写在看板里，已收口的历史证据在 [archive/ledger/](archive/ledger/ledger-history-part-01.md)（共 12 块，原文切出） |
| 计划 | `plan-<主题>.md`，首行 `状态：draft / approved / implementing / blocked / superseded / 完成` | 完成并记入度量后按 [AGENTS.md](../AGENTS.md) 第 8 节清理 |
| 研读 | `research-<主题>.md`，首行 `状态：research`（或 `完成` / `superseded`） | 结论迁入合同或知识库后归档 |
| 度量 | `ai-code-metrics.md` | 长期。条目目前不按时间顺序排列，按季度滚动前须先整理顺序 |
| 归档 | `archive/**` | 不再更新的原文切片，仍可作历史证据引用，是否现行以当前源码与实服回读为准 |

文件名不带日期；日期写入正文。新增研读和计划必须写状态行。
