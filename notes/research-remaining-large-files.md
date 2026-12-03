状态：research（研读记录；是否现行以当前源码为准）

# 剩余大文件研读

前置：`notes/research-dataview-delegate-split.md`、`notes/plan-dataview-delegate-split.md`（上一轮 DataView 拆分，已完成并提交）。

## 已证事实（2026-12-03）

- `tools/file-size-baseline.json` 当前 6 项：`data-view.ts` 3654、`dataset.ts` 2650、`dataset-crud-tool.ts` 1555、`blueprint-workspace-dataview.ts` 1645、两个 `.vue` 页面 1732 与 1788。
- 上一轮经验：每个委托需要在宿主类里用对象字面量装配具名 host，装配代码抵消约一半迁出行数；因此以“把竞态或保存相关簇收成有测试的委托”为目标，不为凑行数硬拆。
- `DataSetCrudTool`（`dataset-crud-tool.ts`）83 个成员：历史（`_history`、`undo`/`redo`、`_afterWrite`、`initializeHistory`）、列（`createColumn` 到 `cascadeOptionsReferenceField`）、表、视图、聚合、计算表达式、行、资源关系、级联及内部辅助。所有公开方法为单对象参数。
- `DataSet`（`dataset.ts`）134 个成员；保存日志簇约 480 行，保存执行与事务约 600 行，级联与关系索引约 450 行，订阅约 200 行。
- `data-set-design-page.vue`：template 约 320 行、script 约 1370 行；`table-and-view-page.vue`：template 约 110 行、script 约 1660 行。两者所在目录已有子组件。

## 待核

- `page-thin` 的 `command-status` 存量规则与各文件实际使用（迭代 4 开始时读 `tools/verify-page-thin.mjs`）。
- `DataSet` 保存路径现有特征测试覆盖（迭代 2 开始时盘点，不在此处预设）。
