# 第 5 层 正式执行与回执

这一层承接检查点 6，把 DataView 的查询和已捕获的变更交给当前 scope 下的 owner，发出一次请求，把行、权限和回执接回来。成功、明确没写上、部分成功、结果未知分开保留。未知结果只核验原提交，不自动重发。数据库、文件、命令没有跨来源事务。

## 正式模型

`packages/spark-data/src/query/formal-owner/request/runtime-api.ts` 的 `DataSpaceRuntimeApi` 是正式模型 owner。构造只注入 `http` 和 `readScope`。

| 步骤 | 符号 | 做什么 |
|---|---|---|
| 绑定 | `bindModelTable` | 记下模型、scope、可选 adapter。同表不能换模型或执行模式 |
| 准备 | `prepareQuery` | 规范名映射回模型字段名，补树字段，处理分组、聚合、Join、新行投影和来源入参 |
| 查询 | `executeQuery` → `queryWithConfig` | 等在途写入，`assertScope`，调用 `formalQueryGuard`，按缓存类型取缓存，合并在途读取 |
| 传输 | `DataSpaceRequest.query` | POST `config.endpoint`。没有表级 list 端点时才是 `/api/DataOperation/GetData` |
| 保存 | `save` | 变更必须属于本 owner 发出的上下文。按资源键串行。先清缓存再提交，返回后再清一次 |
| 未知 | `#unconfirmed` | 见下文。下次同签名只走 `verifyUnconfirmedSave` |
| 行权限补读 | `refreshSavedRowPermissions` | 不重新提交已确认的写入 |
| 放弃 | `abandonUnconfirmedSave` | 只删本 owner 记下的原捕获 |

带 `parentResult` 的 `executeQuery` 读父结果，不等待 `#mutationFlights`，也不调用 `DataSpaceRequest.query`。正式 `command` 适配器上，`executeQuery` 抛 `SPARK_MODEL_COMMAND`。`executeModelCommand` 走 `queryCache.executeOnce`，不登记 `#contexts` 和 `#queryOrigins`。树查询，或输出类型不是表和 Join 时，`validateResourceQuery` 拒绝分组和聚合。

`DataSpaceRuntimeApi.localAggregates` 固定为 false。文件 owner 和命令绑定同样传入 `localAggregates: false`。`supportsLocalAggregates` 只在已绑定的 executor 把 `localAggregates` 设为 false 时为 false；没有 executor 时它为 true。正式、文件和命令视图若仍配置了 `aggregates`，`aggregateResult` 和 `selectionAggregateResult` 抛 `DATA_VIEW_REMOTE_AGGREGATE`，不返回当前页的合计，也不改配置。

`lingma_sys_params` 变成行上的读、改、隐藏、必填、删除、新增许可。`lingma_sys_key` 只是系统键标记。

查询缓存键包含 scope、身份、端点、超时、缓存定义、查询所有者和投影。`singleFlight` 不进入键。过滤器用 `toJSON()`。函数和类实例变成不透明 id。键不是整个 options 对象的直接序列化。

## 未知和未写上

`DataSpaceRequest.save` 在两种情况下抛 `DataSpaceSaveUnconfirmedError` 并留下原捕获：传输失败；服务端已返回，但保存结果无法确认。数值 `code !== 0` 的 `DataSpaceApiError` 直接抛出，不写入 `#unconfirmed`。回执已被接受之后，若再抛出别的错误（含中止和 `assertContextOwner`），`save` 把它包成「保存回执返回后原执行域失效」，同样留下原捕获。

正式 owner 目录里还有 `DataSpaceApiError` 和 `DataSpaceModelCommandNotDispatchedError`。后者由 `prepareModelCommand` 抛出。这个 owner 不抛 `DataViewSaveNotAppliedError`。

`verifyUnconfirmedSave` 对每条变更做一次按捕获键过滤的 `queryWithConfig`，再 `acceptVerifiedSaveRecovery`。回读失败抛 `SPARK_SAVE_UNVERIFIABLE`，原 `#unconfirmed` 记录保留。

`DataView.savePreparedQueryViews` 按派发批次提交。该批次里有变更的视图，回执条数必须与视图数相同，再按顺序核对 `metaName` 并 `acceptQuerySaveReceipt`。整批都没有变更时直接返回成功，不调用 `save`。接受后派发日志是 `applied`，解析汇总是 `confirmed`，并清掉 `#unconfirmedQuerySave`。`acknowledgeSave` 返回了值或抛错时只记 `DATA_VIEW_SAVE_ACK`，不撤销已接受的回执。

派发日志写成 `not-applied`，并不都要 `DataViewSaveNotAppliedError`。未确认捕获被清掉、且这次调用没有返回回执时，日志就是 `not-applied`，其中包含正式的 `DataSpaceApiError`。解析汇总里的 `not-applied` 才要求该错误的 `appliesTo` 命中这次变更。`DataSet` 的保存日志在派发前就把目标记为 `pending`；接受后的日志状态是 `applied`。预检错误，或视图回执里 `failedCount + failedEditingRows > 0`，也会把这份日志记成 `not-applied`。

命令 owner 在 `assert`、`admit` 失败，或 `verify` 返回空时，抛 `DataViewSaveNotAppliedError`。`submit` 自己的错误原样抛出。只有 `isUnconfirmed(error) === true` 才留下原行。

新增行的权限补读若失败，写入仍保持已接受。`hasPendingSavedRowPermissions` 留着，以后 `refreshSavedRowPermissions` 再读，不另给一种回执状态。

文件和命令 executor 设置 `saveIndependently`，一批一个视图。`DataSpaceRuntimeApi` 不设置它，多张正式表可以共用一次 `DataSpaceRequest.save`。端点不一致时，`resolveSave` 先以 `SPARK_SAVE_CONFIG_CONFLICT` 失败。

## 文件回执

文件 owner 在 `packages/spark-data/src/query/file-resource-adapter.ts`。正文挂起记录只有 `unknown | confirmed`。历史快照另有 `pending | unknown | confirmed | not-applied`。类型在 `query/data-view-source.ts`。场景 `pagedata` 的文件 owner 是 `ScenarioDefinitionResource`，不在这个适配器里。

| 看见的结果 | 文件正文 | 文件历史 | GetData / DataView |
|---|---|---|---|
| 已按原提交确认 | 写入要回读文本一致。删除要回读为 `null`，再标 `confirmed` | `create` 成功，或 `transport.verify` 为真 | 回执接受后，派发日志 `applied`，解析汇总 `confirmed`。DataSet 日志用 `applied` |
| 结果未知 | `isUnknown` 或回读失败。`verifyWriteAttempt` 对未知写入且基线还在时只返回 `retryable: true` | 已捕获之后的失败，且不是明确拒绝 | `#unconfirmed` 留下。下次只回读 |
| 同内容再写 | `retryWriteAttempt` 才调用 `retryEquivalentWrite`。下一次 `save` 走 `recoverWrite`，冲突或无法判定时抛错，不在那里补偿 | 无 | 正式 owner 没有同内容补偿 |
| 来源证明没写上 | 正文挂起记录没有这个状态 | 仅 `isDefiniteRejection` | 命令 owner 的 `DataViewSaveNotAppliedError`，以及派发失败且未留下未确认捕获的路径 |
| 确认之后来源又变了 | 挂起记录仍是 `confirmed`，核验返回值改成 `unknown` | 已确认项不再重读 | 接受后清掉未确认捕获。之后的变化是下一次查询 |
| 尚未发出 | 无 | `onAttempt` 冻结编号时为 `pending` | DataSet 日志在派发前已有 `pending`。未进入日志创建的本地编辑不在其中 |

## 资源模块里的请求

`src/views` 没有 `fetch(`。其中的 `/api/` 字面量只出现在表配置的说明文字和设计文件身份模块的 import 里，不是请求。场景开发宿主 `resources/repository/scenarios/host-client.ts` 用 `fetch` 访问仓内场景文件，文件内没有重试逻辑。日志 beacon（`spark-app` logger 的 `sendBeacon`）和 DTS 知识 Worker（`spark-ai`）不经过 `DataSpaceRequest`。

| 模块 | 路径 | 怎么进入数据链 |
|---|---|---|
| `database/dataset-extensions.ts` | `registerServer`、`registerTable`、`registerView`、`SyncMetaData` | `bindDataSetCommandSubmit` |
| 同文件 | `getUnregisteredDb`、`getUnregisteredTable`、`getUnregisteredView`、两处 `testConnection` | 只读查询的 `loadRows` |
| `database/catalog/table/preview-view-ops.ts` | `POST /api/DataOperation/GetData` | 预览视图自己的 `bindQueryExecutor` |
| `integration/mp-open/channels-accounts-resource.ts` | `GET /api/wechat-open/channels/accounts` | 视图 `executeQuery` |
| `shared/navigation-authorization-wire.ts` | `/api/FormDesign/GetNavigationMenus/{project}/{root}` | 导航授权查询 |
| 流程运行客户端 | `FlowSubmitOrStart`、`FlowBack`、`FlowForceBack`、`FlowToCreator`、`FlowRevoke`、`FlowAddReceiveUser` | 命令派发 |
| 同组绑定 | `CanAutoSubmitAfter`、`GetOptionButtonHandleUserOptionData`、`GetExeUsers` | 只读 `loadRows` |
| [步骤查证](../../../src/platform-adapters/resources/system/workflow/manage/flow-run-page/query/history-binding.ts) | `GET /api/Flow/GetStepHistory` | `ApprovalHistory` 的只读查询传原步骤 `stepId`。发送人和接收人各自查证普通交接，申请人仍需独立读取已生效的决定。 |
| [工作簿版式预检](../../../src/platform-adapters/resources/semi-structured/excel-import/layout-preview.ts) | `POST /api/File/excel-transform/layout/preview` | `ExcelLayoutPreview` 只在显式上传且原输入复核一致后解析文件。未执行导入写入。 |
| [报表出件来源](../../../packages/spark-report/src/output-source.ts) | `POST /api/File/report/export` 仅登记 | 当前目录只通过原视图核对元数据。报表头不能替代业务行，未派发出件。 |
| `application/project-blueprint-document.ts` | `GET /api/File/exportSRS`、`exportSDD`、`exportDesignDoc` | 直接 `lowcodeHttp`。回执只表示已提交 |

`api/` 里登录、设计文件、数据代码、逻辑视图、流程试跑、接口调用、企业初始化、PDF 检查，以及字典和权限自己的 `GetData`，都手写路径，不经过 `DataSpaceRuntimeApi`，也不 import `endpoints.ts`。

装配器之外还有自绑 owner：导航授权、仓储场景、集成渠道、数据库预览、数据代码示例、蓝图影响范围。它们没有集中登记。

## 回给上层

DataSet 保存日志按目标记下 `pending`、`applied`、`not-applied`、`unknown`。视图解析再给出 `confirmed`、`not-applied`、`unknown`，混合时是 `partial`。未知结果留在原 owner 上，等待同一次捕获的核验。权限补读失败不把已接受的写入改回未提交。
