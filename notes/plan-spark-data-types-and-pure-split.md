状态：implementing

# spark-data 类型与纯函数外移（仓库架构梳理 迭代 6 延后项）

研读：`notes/research-spark-data-large-file-split.md`。父计划：`notes/plan-repo-architecture-consolidation.md`、`notes/plan-package-large-file-split.md`。

## 已确认范围（用户回答）

1. 只搬移类型与模块级纯函数，不动任何类的成员。
2. `types.ts` 按主题拆文件；`types.ts` 保留为入口，用具名 `export type { … } from './types/…'`（及 enum/const 的具名 `export {…}`）转发全部现有名字，包内 81 个导入方不改；不使用 `export *`。
3. 验收：`types.ts` 与 `spark-node-tree.ts` 低于 1200 行并移出基线；`data-view.ts`、`dataset.ts`、`dataset-crud-tool.ts` 不要求低于 1200，只收紧基线数字。
4. 验证：包级 typecheck + spark-data 包测试 + 相关宿主定向测试；全部文件完成后各跑一次 `verify:dist`、`test:all`、`build`。

## 业务输入输出

无业务行为变化。`spark-data` 的公共面（`package.json exports`、`src/index.ts` 导出名、类型形状、运行时行为）保持不变；保存、回执、unknown、回读语义因为不动类成员而不受影响。

## 分文件改动

| 文件 | 改动 |
|---|---|
| `packages/spark-data/src/types.ts` | 拆成 `types/` 下按主题的文件：列与表（`DataColumn`/`TableMetadata`/资源与语义元数据）、视图与查询（`ViewMetadata`/排序/聚合/查询上下文）、树、资源关系与级联、请求状态与 DataSource 合同、DataSet 保存与保存日志。原文件只留具名转发。 |
| `packages/spark-data/src/node-tree/spark-node-tree.ts` | 第 60–520 行类型与类后约 1000 行模块级纯函数移到 `node-tree/` 下按职责命名的兄弟文件；类保持原样。 |
| `packages/spark-data/src/data-view.ts` | 第 66–490 行类型、常量、纯函数（`dataRowFromRecord` 等）移到 `data-view-*.ts` 兄弟文件；`DataView` 类不动。 |
| `packages/spark-data/src/dataset.ts` | 第 34–440 行保存日志相关类型与纯辅助移到 `dataset-*.ts` 兄弟文件；`DataSet` 类不动。 |
| `packages/spark-data/src/dataset-crud-tool.ts` | 第 72–315 行参数类型与常量移到兄弟文件；类不动。 |
| `tools/file-size-baseline.json` | 用 `--update` 收紧；`types.ts`、`spark-node-tree.ts` 移出。 |

## 约束与风险

- 零行为变化，只搬移；原模块路径与全部命名导出不变；不改 `exports`、TS paths、alias。
- 新模块只被原文件（或同主题新模块）导入，不反向导入；不引入循环。
- 原文件里私有的 `type`（未导出）移出后必须导出才能被原文件使用。`spark-data` 在 ClassModel 发射范围内，公共类型名必须全局唯一；重名要改名（上次 `FormalModel` 就因此出错）。每个文件完成后重新生成 ClassModel 并 `verify:class-model`。
- 仓库硬规则：不用 `interface`、`namespace`、非 `as const` 断言、`!`、`import()` 类型、eslint-disable；位置参数不超过 3 个；不用 `Impl`/`Interface` 命名；类型导入用 `import type`。
- 不手改 `generated/`，不暂存、不提交。
- 子智能体自报结果不可信，一律以 `verify:file-size`、typecheck、lint、`verify:ai-codegen`、测试实测为准。

## 验证计划

- 每个文件：`pnpm --filter @spark-appworks/spark-data run typecheck`、`run test:run`、`pnpm exec eslint packages/spark-data/src`、`pnpm run verify:ai-codegen`、`node tools/verify-architecture.mjs`、`pnpm run generate:class-model-surface` + `pnpm run verify:class-model`。
- 全部完成后：`pnpm run verify:dist`、`pnpm run test:all`、`pnpm run build`；`node tools/verify-file-size.mjs --update`。

## 未验证项 / 待核

- 宿主是否深导入 spark-data 的内部文件（门禁 `verify:arch` 应已禁止，仍以实测为准）。
- 各簇是否已有测试覆盖；缺口只记录，不在本计划补。
