状态：research（研读记录；不是已批准计划，是否现行以当前源码为准）

# SmartBid 与 AI 对照

来源：`notes/research-data-pipeline-layered-review.md` 第 2 层收口的下一句。本次只对照两件事。不抽包，不搬业务 binding，不改 `packages/spark-ai`、`packages/spark-app` 或包清单。设计会话候选 `a9febf835e05f6d7cb270f55ae25beb691a0c3d8` 仍未推送。结论只依据这次重读。

## 边界

SmartBid 仍是宿主里的产品线，目录是 `src/services/smart-bid/` 与 `src/views/features/application/smart-bid/`。本句不盘点、不迁移。page-design、project-planning、smart-bid 的领域绑定留在原处。

## 已读到的调用

### `spark-data` 依赖

`@spark-appworks/spark-ai` 的包清单已经声明 `@spark-appworks/spark-data`。

| 文件 | 导入 | 这次读到的用法 |
| --- | --- | --- |
| `packages/spark-ai/src/agent/data-entry/ai-data-entry-session.ts` | 值：`RequestState`、`bindDataSetReadonlyCommandQuery`、`ensureDataSetStaticInputTable`、`ensureDataSetResourceView`。类型：`DataColumn`、`DataRow`、`DataSet`、`DataView` | 构造时要求目标视图属于当前 DataSet 且 `commitMode` 为 `staged`，四个轮次视图必须是同一 DataSet 里的正式视图。`ensureDataSetStaticInputTable` 建立输入表，`ensureDataSetResourceView` 建立候选表，`bindDataSetReadonlyCommandQuery` 绑定候选查询。确认时经适配器 `appendBatch`，否则对原目标 `addRow`。轮次创建、重试和取消走同一 DataSet 的 `saveChanges`。 |
| `packages/spark-ai/src/agent/data-entry/ai-data-entry-fields.ts` | 仅类型：`DataColumn`、`DataRow`、`DataView` | 从当前正式列和新增权限投影字段白名单，不保存第二份字段配置。 |
| `packages/spark-ai/src/agent/conversation/turn/ai-turn-resource.ts` | 值：`bindDataSetCommandSubmit`、`bindDataSetReadonlyCommandQuery`、`ensureDataSetResourceView` | 把 Agent 目录、创建轮次、轮次状态、取消命令装配成同一 DataSet 上的四个语义视图。HTTP 只由这些 owner 发出。 |
| `packages/spark-ai/src/agent/conversation/turn/ai-turn-draft-runner.ts` | 仅类型：`DataSet`、`DataView` | 在已装配的四个轮次视图上取 `assistantDraft`，自己不再绑定 owner。 |
| `packages/spark-ai/src/agent/agent-config/ai-agent-config-resource.ts` | 值：`bindDataSetCommandSubmit`、`bindDataSetReadonlyCommandQuery`、`ensureDataSetResourceView` | 把创建命令和按正式 ID 读取配置绑到同一个 DataSet。 |

### 两层运行 snapshot

| 层 | 持有什么 | `snapshot()` 给出什么 |
| --- | --- | --- |
| `packages/spark-ai/src/agent/conversation/session/session-run-trace.ts` | 一次运行的可变轨迹和订阅者。文件头写明与 UI 无关，不是持久会话。 | `AiAgentRunTraceSnapshot`：`streamText`、`reasoningText`、`isStreaming`、`isReasoning`、`entries`、`toolCalls`。条目和工具调用是拷贝。 |
| `packages/spark-app/src/ai/ai-run-adapter.ts` | `createAiAgentRunTrace()` 得到的那一份轨迹，另有一份 AG-UI 投影状态。文件头写明没有 Vue，不调用模型。 | `AiRunSnapshot`：`trace` 是 `trace.snapshot()`，旁边是 `agUiEvents` 和 `timeline`。通知订阅者时同样先取轨迹 snapshot，再带上当前投影。 |

应用层没有第二份轨迹存储。中断、追加和结束都写到 `createAiAgentRunTrace()` 返回的那一个对象。

## 结论

`data-entry` 继续直接依赖 `spark-data`。会话要在当前 DataSet 上建立输入表和候选视图，并把只读查询绑到候选视图；确认只暂存原目标视图，不另建保存通道。字段文件的类型导入不能代替这些绑定。轮次资源和 Agent 配置资源用同一组绑定函数把命令提交和只读查询放进当前 DataSet，所以包清单里的依赖也留下。

两层 snapshot 不合并。应用 snapshot 已经包含 headless snapshot。多出来的是 AG-UI 事件和时间线。收成一种 snapshot 会把界面时间线写进与 UI 无关的轨迹。

本句没有代码改动，没有候选提交，没有推送。
