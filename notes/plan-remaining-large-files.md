状态：implementing

# 架构收尾：剩余大文件与度量

研读：`notes/research-remaining-large-files.md`。批准依据：用户“Implement the plan as specified”（Cursor 计划《架构收尾：剩余大文件与度量》，不可编辑）。

## 范围与迭代

1. `packages/spark-data/src/dataset-crud-tool.ts`（1555）：按领域拆委托到 `strategies/crud-tool/`，历史由单一委托持有。
2. `packages/spark-data/src/dataset.ts`（2650）：先补特征测试，再迁出保存日志、保存执行、级联与关系索引、视图订阅。
3. `packages/spark-data/src/data-view.ts`（3654）：先补竞态特征测试，再迁出请求与刷新调度等簇。
4. `src/platform-adapters/project/blueprint-workspace-dataview.ts`（1645）与 `tools/page-thin-baseline.json` 的 `command-status` 存量。
5. 两个超限 `.vue` 页面：只把 `<script setup>` 抽成同目录 composable，入口文件不搬迁。
6. 收尾：`notes/ai-code-metrics.md`、基线收紧、`verify:dist`、`test:all`、`build`。

## 不变量

公共成员、签名、事件、保存合同不变；`package.json exports`、`src/index.ts` 不变；不放宽门禁基线（只收紧）；硬规则（无 `interface`、非 `as const` 断言、`!`、`import()` 类型、eslint-disable，位置参数不超过 3，新导出名全局唯一）。不暂存、不提交、不推送，除非用户另行要求。

## 验证

每个簇：对应包 typecheck 与 test:run、`pnpm exec eslint`、`pnpm run verify:ai-codegen`、`node tools/verify-architecture.mjs`。每个迭代末：`generate:class-model-surface` + `verify:class-model`（公共包变更时）、`generate:lowcode-contracts`（源位置变化时）、`node tools/verify-file-size.mjs --update`。终验：`verify:dist`、`test:all`、`build`。

## 实施结果（2026-12-03）

| 文件 | 之前 | 之后 | 说明 |
|---|---|---|---|
| `dataset-crud-tool.ts` | 1555 | 990 | 五个领域委托在 `strategies/crud-tool/` |
| `dataset.ts` | 2650 | 1024 | 链接、订阅、保存状态与五个保存委托在 `strategies/dataset/`；根测试抓到绕过 `saveJournal` getter 的回归，已改为经宿主调用 |
| `data-view.ts` | 3654 | 2993 | 先补 98 个特征测试，再迁出请求、刷新、保存行、丢弃、视图配置（`strategies/request/`）；仍未达 1200，原因同上一轮 |
| `blueprint-workspace-dataview.ts` | 1645 | 709 | 协作类在 `src/platform-adapters/project/blueprint-workspace/`；`page-thin` 的 `command-status` 键随两个状态联合类型移到 `blueprint-workspace-child-receipt.ts`，计数不变 |
| `data-set-design-page.vue` | 1732 | 598 | 十个 composable，入口与模板不变 |
| `table-and-view-page.vue` | 1788 | 373 | 十三个 composable，入口与模板不变 |

`tools/file-size-baseline.json` 只剩 `data-view.ts`（2993）。

未做：`tools/page-thin-baseline.json` 里 28 个文件、47 处 `command-status` 的缩减。规则要求命令状态由 spark-data 公共能力承接，而这个能力目前不存在；补它是新增公共 API，属于本方案的停止条件，需要单独方案。

## 停止条件

需要改变保存、回执、unknown、回读语义，新增公共 API 或放宽基线时停止，回到方案修订。做不到 1200 行的文件记录原因并收紧基线。
