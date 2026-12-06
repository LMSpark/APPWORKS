# 第 4 层 数据空间

一个场景、一次调用，一个 `DataSet`。模型是 `DataTable`：字段、资源身份、多个命名 `DataView`。`DataView` 只持有这次的查询、过滤、分页、选择、编辑和结果。`resourceRelations` 与 `viewCascades` 分字段保存，不互相推导。

`packages/spark-data` 不导入 Vue。页面和脚本不另开一条业务读写通道。

## 三份状态

| 类 | 配置态 | 本次运行态 |
|---|---|---|
| `DataSet`（`dataset/dataset.ts`） | `scenarioId`、表元数据、`resourceRelations`、`viewCascades`、`saveChangesConfig` | 表实例、`#formalQueryGuard`、保存日志、级联索引 |
| `DataTable`（`data-table.ts`） | 列、`modelBinding`、`resourceType`、`api`、`crudConfig`、静态 `rows` | `views`、查询绑定、模型级保存约束 |
| `DataView`（`data-view/data-view.ts`） | 查询、过滤、排序、分页、投影、树 | `rows`、选择、编辑覆盖、dirty、`#queryResult`、`#queryExecutor`、未确认保存 |

静态表的 `DataTable.rows` 是全量源，`DataView.rows` 是过滤后的结果。

`DataTable.api` 只放端点对象：`list`、`create`、`update`、`delete`，每项可以有 `url`、`method: 'POST'`、`headers`、`params`。超时、`retryCount`（必须为 0）和 `validateData`（必须为 true）在 `crudConfig`，不在 `api`。正式场景没有自备 list 端点时，由 `DataSpaceRequestConfig.resolveQuery` 使用 `/api/DataOperation/GetData`。

`config/` 下的 `pagedata.json` 没有 `api` 键。`backend-api-contracts` 的特征夹具里有四份带 `api` 的 pagedata，它们不是运行配置。

## 装配

`LowcodeDataSpaceAssembler.assemble` 只接受已经校验过的 `ScenarioViewConfig`。缺绑定就抛错并 `dataSet.destroy()`。

| 表 | owner 绑在哪 |
|---|---|
| 正式模型 | `bindModelTable` → `table.bindQueryExecutor`。新命名视图继承表绑定 |
| 无模型绑定的逻辑视图 | 每个视图 `bindDataSetReadonlyCommandQuery`。新视图不自动继承 |
| `command` | 每个视图 `bindDataSetCommandSubmit`，`derivedQueries` 为 `bound-view-only` |
| 普通 `file` | `table.bindQueryExecutor` |
| 项目工具文件 | 每个已声明视图 `view.bindQueryExecutor`。文件操作和目录操作使用自己的命名视图 |

`DataTable.bindQueryExecutor` 先对已有视图做 `assertCanBindQueryExecutor`：视图已销毁、已绑别的 executor、已有进行中的加载、结果不允许替换，或同一 executor 换了资源，都拒绝。通过后冻结 `_queryBinding`。同表不能改绑。

正式列来自模型。`LowcodeDataSpaceViewFields.columns` 里，带 `computeExpression` 且名称不与正式字段冲突的配置才追加为本地计算列，并丢掉配置里的 `allowAIAdd`。没有计算表达式的配置名必须是已有正式输出字段；合并时不采用配置里的 `name`，`allowAIAdd` 以正式字段为准。

`assemble` 末尾调用 `runtime.validateQueryDefinitions`。关系诊断非空时，运行时装载会销毁这份 DataSet。

v1 与 v2 的装载在 `lowcode-data-space-runtime.ts` 分开。v1 走 `assemble`。v2 和原生工作区来源不走 `assemble`：读取 `{scenarioId}.dataset.json`，核对 SHA-256 和 `contentHash`，再 `assembleRuntimePlan`（`compileRuntimeDataSetPlan` → `fromJson` → 配置视图 → `bindFormalModel` → `bindResourceOwners` → `validateQueryDefinitions`）。两条路径返回前都登记模型级保存规则：接口模型、导航宿主、维度来源。

`ScenarioViewConfig` 与 Plan 的 builder、parser、compiler 对视图语义各做一套校验。发布 manifest 同时认识 v1 和 v2。两份配置都不含业务行、权限凭据和草稿。

## 查询和编辑

`refresh` 先 `prepareQueryReload`：确认结果可替换，非父结果时可清查询缓存，增加 `currentLoadRequestId`，把请求状态置回空闲。然后 `requestData` → `runRequestData`。

`runRequestData` 校验 `parentResult`，等待父级联，应用级联过滤和 `applyInputs`。静态本地过滤，或 `in []`，不再发请求。

`loadFromServer` 记下可见行，解析异步 `filterLookups`，调用 `formalQueryGuard`，再 `executeQuery`。返回后核父结果、查询身份、原行未被改写，可选的结果校验，再次核代次和守卫，然后 `ingestQueryResult`、计算列、`applyAutoFirst`、发出 `requestCompleted`。

`DataView` 的 `autoCurrentFirst` 和 `autoSelectFirst` 初始都是 true。`applyAutoFirst` 只在配置把它们设为 false 时才不选第一行。

代次比较出现在 `requestRefresh`、`loadFromServer`、`runRequestData`、`refreshSavedRowPermissions`、`appendQueryRows`。后两个不调用 `captureQueryScope` / `ownsLoadRequest`，而是直接比较 `currentLoadRequestId`、`refreshIdentity()`、`#queryResult` 和 `#queryExecutor`。

编辑分两层。`updateEditingValue` 写入 `_editingPatches`。`applyEditingRows` 再并入 dirty。`assertResultReplacementAllowed` 同时看这两层。`DirtyTrackingDelegate` 被正式的 staged 查询使用：`captureQuerySave`、`PageRuntime.isDirty` 和 `executeSaveChanges` 都读它的待增、待改、待删。

`CascadeDelegate` 订阅父视图。

没有查询 executor、且 `commitMode` 不是 `staged`、且对应操作配了 `api` 时，`addRow`、`removeRow`、`editRowById` 才走 `crudDelegate`。仅仅“没绑 owner”不足以进入这条分支。装配器不允许这种表进入正式场景。`DataSetCrudTool` 和测试仍使用旧的本地 CRUD 入口。

## 保存日志

`saveChanges` 在已有派发所有者时直接拒绝。它按选项签名复用或新建保存日志。上一轮该阶段全部是 `not-applied` 时另开一份日志。然后 `saveWithJournal`：记下草稿是否仍匹配，增加 `_saveChangesInFlight`，调用 `executeSaveChanges`，再结算日志并运行唯一的完成处理。

`executeSaveChanges` 先等选项填充结束。预检包括目标、`prepareQuerySave`、列和域引用。预检失败且当前不是在核验未知提交时，抛 `DataSetSavePreflightError`，不改写原未知结果。预检通过后才 `claimDispatch`，并暂停级联。

有 `scenarioId` 时不逐视图调用 `view.saveChanges`。活动视图收进 `querySaves`，由 `DataView.saveQueryViews` → `savePreparedQueryViews` 按 `#queryExecutor` 分批。`saveIndependently` 的 executor 一批只有一个视图。`scenarioId` 已设置时，`mode === 'transaction'` 抛 `DATA_SET_SAVE_TRANSACTION_UNSUPPORTED`。没有 `scenarioId` 的 DataSet 才在 `perView` 下逐视图 `view.saveChanges`。`saveChangesInPhases` 按阶段顺序提交，前一阶段全部确认才进入下一阶段。

只要有一个目标 `hasUnconfirmedSave`，这一轮只核验这些目标，并关掉编辑行并入。`savePreparedQueryViews` 本身不比较草稿；域引用预检提供了 `checkDomain` 时才在派发前再核。有变更的派发批次，回执条数必须等于该批次的视图数，`metaName` 必须对上。整批没有变更时不调用 `save`。`acknowledgeSave` 若返回了值或抛错，只记 `DATA_VIEW_SAVE_ACK`，不因此撤销已经接受的回执。

保存前后仍会核查询身份。这些检查留在查询和保存入口，不是同一段代码复制。

## 交给第 5 层

每个视图上的 `#queryExecutor`，以及发布配置页写上的 `formalQueryGuard`。这里决定查什么、改了哪些行。第 5 层「正式执行与回执」决定请求如何发出、回执如何确认。
