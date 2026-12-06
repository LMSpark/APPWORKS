状态：implementing

# DataView 委托拆分（仓库架构梳理 延后项）

研读：`notes/research-dataview-delegate-split.md`。前置：`notes/plan-spark-data-types-and-pure-split.md`（已完成）。

## 已确认

- 范围：DataView 的可识别职责簇，目标 `packages/spark-data/src/data-view.ts` 低于 1200 行；`DataSet`、`DatasetCrudTool` 不在本计划。无法在语义不变前提下继续拆的，记录原因而不是硬拆。
- 原则：语义正确优先于改动最小。保存相关真私有字段收成状态对象，由 `QuerySaveDelegate` 持有；不放宽可见性、不为过类型检查改 public。
- 沿用 `strategies/` 的委托先例，委托通过具名 host 类型拿到所需入口。

## 阶段

0. 研读与特征测试：覆盖矩阵见研读记录；保存簇已有强回归网，只为被移动代码的缺口补测。
1. 低风险簇：源版本与生命周期、选项查询、本地过滤、树、编辑行。
2. 查询保存簇：`QuerySaveDelegate` + `QuerySaveState`；静态入口 `saveQueryViews`、`resolveQuerySaves`、`prepareQuerySaveDomainReferences` 在 `DataView` 上保持，内部转发。
3. 收尾：剩余簇评估、行数基线收紧、终验。

## 不变量

- `DataView` 公共成员、签名、事件、`value` 序列化合同不变；`package.json exports`、`src/index.ts` 不变。
- 保存语义不变：`saveChanges()` 的 success 与分项结果、unknown 只核验原提交不自动重发、回读对账、取消只撤本地编辑。
- 仓库硬规则：无 `interface`、`namespace`、非 `as const` 断言、`!`、`import()` 类型、eslint-disable；位置参数不超过 3 个；无 `Impl`/`Interface` 命名；spark-data 不导入 Vue 等。
- 新导出名在 ClassModel 中全局唯一，冲突加前缀；不手改 `generated/`。

## 验证

- 每簇：`pnpm --filter @spark-appworks/spark-data run typecheck`、`run test:run`、`pnpm exec eslint packages/spark-data/src`、`pnpm run verify:ai-codegen`、`node tools/verify-architecture.mjs`。
- 每阶段末：`pnpm run generate:class-model-surface` + `pnpm run verify:class-model`；源位置变化时 `pnpm run generate:lowcode-contracts`。
- 终验：`pnpm run verify:dist`、`pnpm run test:all`、`pnpm run build`。

## 实施结果（2026-12-03）

`data-view.ts` 4980 → 3654 行，未达 1200 行目标；`tools/file-size-baseline.json` 收紧为 3654，仍在基线内。

已迁出的委托：

- 来源生命周期、选项查询、本地过滤（`strategies/query/`）、树（`strategies/tree/`）、编辑行（`strategies/editing/`，接管 `_editingPatches` 等三个状态）。
- 查询保存簇（`strategies/query-save/`，七个文件）：`QuerySaveState` 独占五个 `#` 私有字段，`QuerySaveDelegate` 持有未确认提交状态机，捕获、校验、回执、跨视图派发各为独立委托；跨视图静态入口仍留在 `DataView` 上并转发。
- 字段访问、读取结果（`strategies/query/`）、新增行（`NewRowDelegate`，接管 `#explicitNewRowIds`、`#childCreateParents`）。

未达 1200 行的原因：每个委托都要在 `DataView` 内用对象字面量装配具名 host（箭头函数闭包 `#私有字段`），装配代码抵消约一半的迁出行数；`saveChanges` 查询分支、请求/刷新调度、`loadFromServer`、`ingestQueryResult`、`discardPendingChanges` 与 `#queryResult`、`#queryExecutor`、各缓存强耦合，且依赖 await 次序与“旧响应不得覆盖新输入”的竞态处理。继续迁出要改变这些状态的所有权或引入新的写入通道，属于语义改动，留待单独方案。

遗留的疑似既有缺陷（未修复，仅记录）：

- `acceptNewRow` 在 `appendRow` 后 `trackCreate` 抛错时，行保留但无待创建记录。
- `removeRow` 与 `discardPendingChanges` 总是清显式新增身份，却在存在未确认提交时保留子行父级证明，不对称是否有意待核。
- `acceptNewRow` 仅在设置 `newRowFields` 时记录子行父级证明，否则删除记录。
- `captureReadResult`/`captureReadRow` 通过 `currentQueryResult()` 校验，身份错误可能先于 `DATA_VIEW_READ_RESULT`/`DATA_VIEW_READ_ROW` 抛出。
- `prepareQuerySave` 在已销毁视图上抛错而不是返回 `undefined`。

## 风险与停止条件

- 特征测试暴露拆前已有的不一致：先记录，不在拆分中修。
- 任何改变保存、回执、unknown、回读语义的需要：停止并回到方案修订。
- 子智能体自报不采信，以实测为准。

## 2026-12-06 查询加载、刷新与结果接纳

列表、独立树和本地级联的结果接纳统一由查询加载委托负责。`setPage`、`setPageSize`、`setSort`、`setFilter`、`executeFilter` 维持原公共调用，由刷新委托处理输入与重读。树委托保留原 TreeManager 身份并返回复核入口。DataView 自身继续持有运行代次、结果、原行及保存状态。

改前分别验证列表子行值、独立树根行值、同序父子关系在查询等待时被新结果覆盖。列表与独立树共用一个请求期原展示证明，覆盖根行次序、树关系与声明非派生字段。接纳失败保留原行，完成动作零派发，明确重读后正常消费。既有本地级联、过滤、保存和权限的责任边界沿原合同。DataView 的行数基线收紧到 2,895，继续按剩余职责完成迭代。 [本批验收与后续限制](../artifacts/.responsibility-layout-implementation/a-dataview-query-load-owner-release/stage-log.md)
