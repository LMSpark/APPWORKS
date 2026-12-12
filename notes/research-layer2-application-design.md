状态：research（研读记录；不是已批准计划，是否现行以当前源码为准）

# 第 2 层应用设计：已核事实

来源：[五层梳理](https://github.com/LMSpark/spark-view-vue/blob/3cc34b8a2c058721bacf5105e42e52b7a18d743d/notes/research-data-pipeline-layered-review.md#第-2-层-应用设计) 第 2 层。用户已选定：三个大对象写成一份计划；租约代次、scope 指纹和 owner bundle 收进 `BlueprintWorkspaceDataView`，`useDevState` 只调用；临时索引候选提交，不动本地 `main`、不推送；重叠文件只改本计划的行。

## 已证事实

- 蓝图租约只存在于 `useDevState.ts`。`BlueprintOwnerBundle`、`blueprintOwnerBundles`、`blueprintLeaseGeneration` 以及 `PAGE_TOOL_FILE_VIEW_STALE`、`DEV_SYSTEM_OWNER_LEASE_ACTIVE`、`DEV_SYSTEM_OWNER_AUTH_SCOPE` 都在这个组合函数里。全仓没有第二个发放点。
- `BlueprintWorkspaceDataView` 的 `#revision` 是查询代次：每次 `load`、移动、保存后重读都会递增，并用 `assertTarget(revision, nodeId)` 丢掉过期结果。它不是持有者租约。两套数字不能并成一个。
- `BlueprintDataSpaceImpact` 定义在 `blueprint-workspace-dataview.ts`，查询入口是同类的 `readDataSpaceImpact`。调用点在 `use-application-function-data-space.ts`。
- 设计子会话已经拆在 `model-source/` 下的 field、model、source、array、rename、removal。`LowcodeDataSpaceDesignSession` 仍在 `lowcode-data-space-view-design.ts` 里用 Map 取回这些会话，并在门面里做跨模型校验。保存仍进 `DataSet.saveChanges()`。
- 相对 `origin/main` `745971842`：`blueprint-workspace-dataview.ts` 与 `lowcode-data-space-view-design.ts` 没有未提交差异。`useDevState.ts` 有两处无关差异：第 1 层把 import 改到 `lowcode-http`，以及恢复版本时多了 `captureReadResult`。`use-application-function-page.ts` 只有第 1 层的 import 改动。

## 不在本层证明的事

保存回执语义、服务端撤权和原请求终态都不由这次结构拆分改变。SmartBid 不抽包，AI 业务 binding 不搬出宿主。
