状态：implementing

# 宿主超长文件拆分与行数棘轮（仓库架构梳理 迭代 5）

父计划：`notes/plan-repo-architecture-consolidation.md`。基线与度量：`notes/research-repo-architecture-baseline.md`。

## 目标

1. 新增 `verify:file-size` 行数棘轮：生产源文件上限 1200 行，13 个存量登记在 `tools/file-size-baseline.json`，只减不增。（已完成）
2. 拆分宿主内三个可按职责簇独立抽取的超长文件，使其低于上限并从基线移除。

## 范围

| 文件 | 行数 | 拆分方式 |
|---|---|---|
| `src/views/features/application/application-function-management/ui/blueprint-state/useDevState.ts` | 2253 | 把纯函数、类型、常量按职责抽到同目录兄弟模块；`useDevState` 保留编排并保持导出不变 |
| `src/platform-adapters/data-space/view-design/lowcode-data-space-view-design.ts` | 1965 | 同上，原文件保留全部现有导出 |
| `src/platform-adapters/data-space/model-source/source/lowcode-data-space-model-source-edit-session.ts` | 1424 | 同上 |

不在本迭代：两个 1700+ 行的 `.vue` 页面（脚本与模板耦合，需先设计子组件边界，留在基线）；`blueprint-workspace-dataview.ts`（已在迭代 4 下沉，与其 command-status 存量一并后续处理）。

## 约束

- 零行为变化：不改函数体逻辑，只搬移；原模块路径与全部命名导出不变（原文件对外 `export { ... } from './x'` 具名转发，不用 `export *`）。
- 新文件按职责命名（kebab-case），放在原文件同目录；不新增跨包导入、不新增 `interface`、不放宽任何基线。
- 每个文件拆分后：该文件相关的现有测试必须通过；`pnpm run typecheck`、`verify:file-size`、`verify:arch`、`verify:page-thin` 通过；ClassModel 若涉及 `@module` 标签则重新生成。
- 不暂存、不提交。

## 验证

- 定向：`pnpm exec vitest run <引用该文件的测试>`。
- 阶段：`pnpm run typecheck`、`pnpm run verify`、全量 `pnpm run test:run`（一次）。
- 收尾：`node tools/verify-file-size.mjs --update` 收紧基线。

## 风险

- 抽取时漏带被闭包捕获的状态：只抽“不引用模块级可变状态/组件内 ref”的函数；有依赖的留在原文件。
- 循环导入：新模块只被原文件导入，不反向导入原文件。
