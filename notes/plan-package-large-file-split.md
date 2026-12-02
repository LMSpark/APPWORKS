状态：implementing

# packages 超长文件拆分（仓库架构梳理 迭代 6）

父计划：`notes/plan-repo-architecture-consolidation.md`；行数棘轮见 `notes/plan-host-large-file-split.md`（`tools/verify-file-size.mjs`，上限 1200，基线只减不增）。

## 范围

只拆分 `spark-ai` 内两个可按职责抽取的文件，公共面（`package.json` exports、入口导出名）不变：

| 文件 | 行数 | 方式 |
|---|---|---|
| `packages/spark-ai/src/agent/workflow/agent-workflow-validation.ts` | 1286 | 抽出独立校验簇到同目录兄弟模块 |
| `packages/spark-ai/src/class-model/class-model/declaration/project-from-declarations.ts` | 1791 | 同上 |

**本迭代明确延后**（保留在 `file-size-baseline.json`）：`spark-data` 的 `data-view.ts`（5353）、`dataset.ts`（3014）、`node-tree/spark-node-tree.ts`（2084）、`types.ts`（1841），以及 `dataset-crud-tool.ts`（1764）。原因：它们是单类/单类型清单巨型文件，被大量成员互相引用，抽取需要先设计子职责边界（状态、查询、编辑、保存），属于需要独立方案与批准的公共包重构，不适合在机械搬移迭代里完成；按 `AGENTS.md`，公共包变更须补包级测试并覆盖消费者。

## 约束

- 零行为变化，只搬移；原模块路径与全部命名导出不变（具名转发，不用 `export *`）；不改 `exports`/paths/alias。
- 新模块只被原文件导入，不反向导入；不新增 `interface`、非 `as const` 断言、超过 3 个位置参数的函数；不用 eslint-disable。
- 不手改 `generated/`；若 ClassModel 声明源变化，用 `pnpm run generate:class-model-surface` 重新生成并 `verify:class-model`。

## 验证

- 定向：`pnpm --filter @spark-appworks/spark-ai run typecheck`、`run test:run`，以及引用这些文件的宿主测试。
- 阶段：`pnpm run verify`、`pnpm run test:run`、`pnpm run test:all`（含包测试）、`pnpm run build`、`pnpm run verify:dist`。
- 收尾：`node tools/verify-file-size.mjs --update` 收紧基线。
