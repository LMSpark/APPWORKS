# notes 收录规则

## 项目主入口与执行记录

- **新方案**从唯一的[编号计划树](plan-tree/00-appworks-plan.md)进入，按平台、企业、应用、页面和标准组件展开。组合宿主、应用项目和包项目都归入相应的业务任务。
- **合并前的文件**由 Git 保存。计划树迁入本目录前的项目策划、SmartBid 任务书和 ClassModel 路线图，可从[迁移前提交](https://github.com/LMSpark/spark-view-vue/tree/9ebd807acf21d1b12e6e196d94bd0fcf4702367e)回查。用 `git ls-tree -r --name-only 9ebd807acf21d1b12e6e196d94bd0fcf4702367e -- docs/architecture/appworks-project-planning docs/smart-bid packages/spark-ai/docs/class-model` 查原路径。
- **既有执行与取证**从[唯一实施台账](data-space-retirement-ledger.md)接续。按[工作包承接索引](../docs/architecture/appworks-project-planning/legacy-acceptance-crosswalk.md#5-既有执行与取证资料)定位仍在使用的原章节。
- **正在使用的规程**由[计划树核验](verify-appworks-plan-tree.md)和[A–F 正式验收接续](formal-acceptance-recovery.md)维护。后者标为草案，只用于定位取证步骤。验收条件按[业务验收与回归](../docs/architecture/appworks-project-planning/project-governance-regression.md)核实，按现行工作包和实施台账接续。
- **旧编号取证正文**从[发布基线 8a21ca4c7](https://github.com/LMSpark/spark-view-vue/tree/8a21ca4c7540e838ef8d77d273131dfc6eb304cb/notes)回查，原章节由承接索引逐条直达。
- **旧专题计划和研读**通过[工作包承接索引](../docs/architecture/appworks-project-planning/legacy-acceptance-crosswalk.md#5-既有执行与取证资料)查原文及待验事项。实施按现行编号计划树和台账推进。
- **退役编号计划与历史台账**从[已推送的 Git 保底提交](https://github.com/LMSpark/spark-view-vue/commit/492238393258a6ed01c0599d993687de73f97a89)回查。可用 `git show <提交>:<原路径>` 在主仓读取原文。

## 文件收录与用途

`notes/` 保存现行执行与过程证据。合同、规约和架构事实见 [docs/README.md](../docs/README.md)，文件留存和历史恢复遵循[工作区与 Git 安全](../AGENTS.md#3-工作区与-git-安全)。历史文档中的本机产物路径用于定位已留存的原件。

| 类别 | 命名 | 生命周期 |
|---|---|---|
| 实施台账 | `data-space-retirement-ledger.md` | 继续维护长期目标、推进看板和正式取证。已收口的 12 卷历史原文从[固定 Git 提交](https://github.com/LMSpark/spark-view-vue/tree/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger)查阅。 |
| 计划 | `plan-tree/` 直属数字节点，按完整前缀表示归属 | 共用一套 WBS，交付时核需求、源码、接收方和缺证范围。保留现行节点，旧版本由 Git 恢复 |
| 研读 | `research-<主题>.md`，首行 `状态：research`（或 `完成` / `superseded`） | 结论已有正式承接且原文完成 Git 保底后，按需要清理当前文件。 |
| 度量 | `ai-code-metrics.md` | 长期。条目目前不按时间顺序排列，按季度滚动前须先整理顺序 |

文件名不带日期；日期写入正文。新增研读写状态行。计划节点按[统一模板](../docs/architecture/appworks-project-planning/README.md#节点格式)编制，工作令及实证状态按实施台账维护。
