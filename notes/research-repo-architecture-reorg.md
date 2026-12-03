状态：research（研读记录；不是已批准计划，是否现行以当前源码为准；计划见 [plan-repo-architecture-reorg.md](plan-repo-architecture-reorg.md)）

# 全仓架构梳理（第二轮）研读

2026-12-03 只读核对。上一轮 [plan-repo-architecture-consolidation.md](plan-repo-architecture-consolidation.md) 已建立文档真源、宿主层向门禁、行数棘轮；本轮针对“文件该放哪里没有统一答案、也没有机器检查”。

## 已证事实

| 面 | 事实 | 来源 |
|---|---|---|
| 包边界 | `packages/*` 无 `export *`；`spark-utils`、`spark-data`、`spark-project-model` 无 Vue 系导入；无跨包相对导入；深导入只用已声明的 `spark-utils/internal`、`spark-ai/agent` | 全仓 rg |
| 宿主规模 | `src` 1091 个文件：`views` 517、`platform-adapters` 386、`services` 162（`smart-bid` 占 136）、`layout` 11、`components` 4、`composables` 4、`registries` 2 | 文件计数 |
| smart-bid | `src/services/smart-bid` 136 个文件，对 `platform-adapters`、`@/views` 零导入；`src/views/features/application/smart-bid` 152 个文件；外部 203 个文件引用 `services/smart-bid`，其中 `src/views` 92 个 | rg |
| services 其余 | 10 个文件导入 `platform-adapters`（`sse-events`、`project/*`、`workflow-designs`、`ai/*`、`page-design/*`、`project-planning/*`），0 个导入 `views` | rg |
| api 与 resources | `resources` 导入 `api` 的文件 53 个，`api` 导入 `resources` 0 个；`views` 直接导入 `api` 的文件 15 个，导入 `resources` 的 85 个，导入 `data-space` 的 41 个 | rg |
| 命名 | `views` 顶层 `DataBaseManage`、`FileDataManager` 为 PascalCase；`platform-adapters/data-space` 下 68 个文件带 `lowcode-data-space-` 前缀 | 文件列表 |
| 平铺目录 | `spark-data/src` 根 24 个文件；`spark-data/src/query/formal-owner` 23 个；宿主最多 25 个（`data-space/view-design`） | 文件计数 |
| 测试位置 | `spark-project-model` 在包根 `tests/`；`spark-ai` 在 `src/tests`、`src/class-model/tests`、`src/agent/**` 三处；`spark-component` 有一个同目录测试；`spark-app` 有 `__tests__` 目录 | 文件列表 |
| 大文件 | 宿主 `src` 超 600 行 22 个；`file-size` 基线只剩 `data-view.ts` | 调研与门禁 |
| notes | 32 个 plan：22 个 `implementing`（其中 6 个是本人已完成并推送的）、6 个 `完成`、2 个 `blocked`、2 个 `draft` | 逐文件首行 |

## 对计划的修正（核对后推翻或收窄原假设）

1. **services 可以导入 `platform-adapters`**。上一轮目标依赖方向是 `views -> services -> platform-adapters -> packages`，现有 10 个文件符合该方向；`verify:arch` 只禁止 `platform-adapters` 反向导入 `services`。因此新门禁**不**禁止 `services -> platform-adapters`，只禁止 `services -> views`（现状 0），并对 smart-bid 领域层（迁移后的 `domain/**`）单独禁止导入 `platform-adapters` 与页面文件。
2. **`config/history/scenarios` 不是孤儿**。`tools/repository-scenario-store.ts` 引用它（开发期仓库场景存储的历史快照）。保留，不删除，不归档。
3. 当前所有 plan 状态以下表为准：22 个 `implementing`，其中本人已完成的 6 个，其余 16 个来源不明。

## plan 状态盘点

| 类别 | 文件 | 处置 |
|---|---|---|
| 本人已完成并推送，已标 `完成` | `plan-host-large-file-split`、`plan-package-large-file-split`、`plan-dataview-delegate-split`、`plan-remaining-large-files`、`plan-spark-data-types-and-pure-split`、`plan-repo-architecture-consolidation` | 迭代 0 改状态为 `完成`；度量在迭代 6 补记后归档 |
| 已 `完成`，度量已存在，无外部引用 | `plan-blueprint-owner-lease`、`plan-blueprint-page-file-binding`、`plan-blueprint-workspace-split`、`plan-design-session-split`、`plan-lowcode-runtime-split`、`plan-smartbid-ai-comparison` | 迭代 6 归档（不可逆动作，列清单经用户确认后执行） |
| 他人或来源不明 `implementing` | `application-manager-url-edit`、`application-navigation-scope-recovery`、`data-space-save-follow-up-receipt`、`enterprise-app-auth-save-receipt`、`flow-monitor-creator-query`、`page-publication-scenario-proof`、`platform-session-generation`、`project-tool-file-owner`、`smart-bid-agent-command-capture`、`smart-bid-authoring-host-selection`、`smart-bid-candidate-production-input`、`smart-bid-standard-action-receipt`、`spark-data-save-batch-recovery`、`system-page-scenario-identity`、`workflow-design-row-identity`、`workflow-editor-plan-resources` | 只列清单，保持原状，由用户确认 |
| `blocked` | `interface-source-parameter-type`、`smartbid-frontend-agent-connectivity` | 保持 |
| `draft` | `layer2-application-design`、`organization-person-selector-scope` | 保持 |

## 已证与未证

- 已证：上述数字来自只读命令与子代理汇报，关键数字（services 导入方向、`config/history` 引用、smart-bid 导入面）已用 rg 复核。
- 未证：他人 plan 的真实完成度；`tests/` 根目录哪些测试可无损迁入包内（迭代 6 逐个核对）。
