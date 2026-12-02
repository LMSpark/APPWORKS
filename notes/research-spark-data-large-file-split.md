状态：research（研读记录；不是已批准计划，是否现行以当前源码为准）

# spark-data 超长文件拆分研读

父任务：`notes/plan-repo-architecture-consolidation.md` 迭代 6 延后项。基线：`tools/file-size-baseline.json`。

## 已证事实（来自当前源码行号，2026-12-03）

| 文件 | 行数 | 结构 |
|---|---|---|
| `packages/spark-data/src/data-view.ts` | 5353 | 第 66–490 行是类型与小函数（约 420 行）；第 492 行起是单个 `DataView` 类，约 4860 行、484 个成员。类内已有 `_crudDelegate`、`_cascadeDelegate`、`_selectionDelegate`、`_localMutationDelegate`、`_dirtyTrackingDelegate`、`_aggregateDelegate` 等委托，说明部分职责已拆出。 |
| `packages/spark-data/src/dataset.ts` | 3014 | 第 34–440 行为保存日志相关类型/类；`DataSet` 类约 2570 行、179 个成员。 |
| `packages/spark-data/src/node-tree/spark-node-tree.ts` | 2084 | 第 60–520 行为类型；`SparkNodeTree` 类后接大量模块级纯函数（约 1000 行）。 |
| `packages/spark-data/src/types.ts` | 1841 | 约 90 个 `export type/enum/const`，按主题可分：列与表（DataColumn/TableMetadata）、视图与查询（ViewMetadata/Sort/Aggregate）、树、资源关系与级联、DataSet 保存与保存日志、DataSource 合同。 |
| `packages/spark-data/src/dataset-crud-tool.ts` | 1764 | 第 72–315 行为工具参数类型；`DatasetCrudTool` 类约 1430 行、128 个成员，按表/列/视图/聚合/行/关系/级联分组。 |

### `DataView` 内部可识别的职责簇（行号为当前近似）

- 类型与常量：66–490（纯类型，最容易移出）。
- 源版本与生命周期：725–780。
- 选项查询：783–920。
- 查询保存（捕获、预检、回执校验、重放基线）：3815–4740，约 930 行，内部互相调用密集。
- 编辑行（editing patch/checkpoint/apply/discard）：2897–3350。
- 本地过滤：1437–1540。
- 树：4794–4890。
- 分页/排序/过滤设置、生命周期销毁：5009–5160。

## 目标要求（来自 AGENTS.md）

- 保存合同：`saveChanges()` 的 success/目标/分项结果、unknown 不自动重发、精确回读，必须保持。拆分不能改变保存、回执和恢复的语义。
- `spark-data` 不得导入 Vue/Router/Element Plus/VueUse/Pinia；跨包只走公共入口；`export *` 禁用；公共面（`package.json exports`、入口导出名）改动要同步 TS paths、Vite/Vitest alias 和 import smoke test。
- 公共包变更要补包级 typecheck 与 test:run，并覆盖受影响消费者；ClassModel 声明变化要正式重新生成。

## 已知风险

- `DataView` 类内私有字段（`#queryExecutor`、`#unconfirmedQuerySave` 等）被各簇共享。外移需要先决定是用“委托对象 + 显式依赖”还是“mixin/继承”，否则会削弱封装或引入大量穿透。
- `data-view.ts` 与 `dataset.ts`、`data-table.ts` 之间存在互相引用，外移新模块时要防循环导入。
- 公共 `DataView` 的方法顺序与 `toJSON`/事件语义测试很多，行为回归面大。

## 待核合同 / 未验证

- 外部消费者是否直接依赖 `DataView` 的某些内部类型（目前只看了包内导出，没有逐个核对宿主调用）。
- 各簇是否有现成的单元测试，能在拆分前后做特征对照。
