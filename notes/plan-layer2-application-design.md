状态：draft

# 第 2 层：蓝图租约、useDevState、工作区类、设计会话门面

来源：[研读](research-layer2-application-design.md)。用户已选定整层一份计划、租约收进 `BlueprintWorkspaceDataView`、临时索引候选、重叠文件只改本计划的行。批准前不改代码。

## 不改什么

- 不改保存回执、`saveChanges()` 的分项语义，不删保存前后的身份核验。
- 不把 `#revision` 和 `leaseGeneration` 并成一个计数。查询代次仍只管“这次读取还是不是当前目标”。
- 不把已拆开的 `*-session.ts` 合并回门面，不把 SmartBid 抽成新包，不搬 AI 业务 binding，不手改 `generated/`。
- 不把 `PageRuntime` 或 Vue 依赖推进 `spark-project-model`。租约放在宿主服务 `src/services/project/blueprint-workspace-dataview.ts`。
- 候选父提交是 `origin/main` `745971842`，与第 1 层 `544de309`、认证候选 `5caaab27` 并列。不动本地 `main`，不推送。AW-05 的 `packages/spark-data/src/runtime-data-set-plan/builder.ts` 不入候选。

## 阶段 1 租约归工作区 DataView

`BlueprintWorkspaceDataView` 持有现在写在 `useDevState.ts` 里的三件事：`leaseGeneration`、scope 指纹、按 `ProjectWorkspace` 和 scope key 存放的 owner bundle。发放、续接、失效和释放只经过这个类。

`useDevState` 删掉模块级 `blueprintOwnerBundles`、`blueprintLeaseGeneration` 和对应的 get/set/delete。组合函数改为调用工作区 DataView 的租约方法。现有错误文案保留：`PAGE_TOOL_FILE_VIEW_STALE`、`DEV_SYSTEM_OWNER_LEASE_ACTIVE`、`DEV_SYSTEM_OWNER_AUTH_SCOPE`，以及“尚未取得活动租约”“当前未被同项目工作区持有”。

bundle 里继续放页面运行会话和文件 DataView 所需的宿主对象，因为这些对象今天就由同一条租约保护。`useDevState` 仍负责界面状态、两套 AI、导航字典和项目切换，不再自己发号。

重叠处理：`useDevState.ts` 里恢复版本的 `captureReadResult` 不入候选。第 1 层的 `lowcode-http` import 也不写入这份以 `745971842` 为父的候选；合入第 1 层时保留那边的 import，保留这边的租约调用。`use-application-function-page.ts` 只有第 1 层 import，本阶段不改它。

验收：同一项目不能有两份活动租约；认证上下文变化时拒绝续接；释放后旧操作报租约失效；查询代次 `#revision` 的过期结果行为不变。

## 阶段 2 切开工作区类

`BlueprintWorkspaceDataView` 按已经存在的方法分组搬到同目录的新文件，类留下对外方法和租约。分组以源码里的方法为准：

- 节点表单：`nodeData`、`preflightNodeData`、`updateNodeData`、`save`、`saveSelectedNode`、`rereadSelectedNode`
- 子节点与模块：`addRootModule`、`addChildNode`、`addChildNodes`、`saveModuleCandidate`、`loadChildren`
- 叶子移动：`removeLeafNode`、`moveNode`、`moveNodeRelative`、`applyLeafMoveBatch`
- 数据空间影响：`BlueprintDataSpaceImpact` 与 `readDataSpaceImpact` 放到同一文件。`use-application-function-data-space.ts` 只改类型和调用的 import。

查询一组（`load`、`loadProjectTree`、`loadProjectTreeLazy`、`locateNode`、`loadProjectRecords`）留在类内，因为它们直接维护 `#revision`。未确认保存仍用现有的 `#unconfirmedIds`、`#childReceiptState`、`#publicationAwaitingReceipt`，不改状态机。

## 阶段 3 useDevState 只保留组合

租约迁走之后，页面文件绑定若仍只是租约的调用方，留在 `useDevState` 的私有函数里。若某段已经不读取组合函数的界面状态，再挪到 `src/services/project/` 里一个明确的文件，并由租约方法检查当前持有者。不把 AI、导航字典和项目切换拆进这个阶段。

`use-page-design.ts` 相对 `origin/main` 还有数据空间资源表名的未提交改动。本计划只在必须改 import 时碰它，不带那些行。

## 阶段 4 设计会话门面

`LowcodeDataSpaceDesignSession` 只保留打开、释放和按键取回子会话。六块检查回到已有邻文件，不新建第二套会话类：

| 块 | 去向 |
|---|---|
| 元数据与 Plan | `lowcode-data-space-view-metadata.ts` 与现有 Plan 续办函数 |
| 入参、来源入参 | `model-source/source/` 下已有的 input session |
| 字段 | `model-source/field/` |
| 模型 | `model-source/model/`、`rename/`、`removal/` |
| 关系 | `lowcode-data-space-relation-metadata.ts` |
| 预览 | `view-design/preview/lowcode-data-space-query-preview.ts` |

跨模型、跨文件的校验留在门面旁边的具名函数里，因为子会话看不到对方的草稿。主键变化时仍清除字段编辑和来源编辑。`hasPending*` 改为询问对应子会话，不再在门面里各写一遍扫描。`openDesignSession` 的入参和失败条件不变。

## 阶段 5 对照表，不改结构

在本计划同目录追加一节，不另建包：

- `spark-ai` 的 `data-entry` 是否仍直接依赖 `spark-data`，依赖点列到文件。
- 运行 trace 在 `spark-ai` 与 `spark-app` 的 `ai-run-adapter.ts` 各有一份投影时，两份各自记录什么，不合并代码。

SmartBid 的 `src/services/smart-bid/` 与 `src/views/features/application/smart-bid/` 只记文件数和“页面经 PageTool 消费服务”这一句。不搬文件。

## 阶段 6 验证与候选

定向：蓝图工作区、应用功能管理、设计会话和页面设计的现有 vitest。门禁：

```powershell
pnpm run typecheck
pnpm run verify:page-design
pnpm run verify:project-blueprint-ssot
pnpm run verify:project-planning
pnpm run verify:ai-business-boundaries
pnpm run verify
pnpm run test:run
```

`pnpm run verify` 若仍只因未跟踪的 `architecture/` 六份未登记文档失败，沿第 1 层的记法单独标出，不把它算进这次回归。全量对照第 1 层当时的 782 套、13,521 项；工作树里其他未提交测试不算本计划的新增失败。

候选：临时 `GIT_INDEX_FILE`，`git read-tree 745971842`，只加入本计划文件。`useDevState.ts` 的候选内容是 `origin/main` 加上租约调用改动，不含 `captureReadResult`。生成物不能从干净基线重生成就不入候选。提交后把 SHA 写入 [台账](data-space-retirement-ledger.md) 和 [度量](ai-code-metrics.md)。不移动 `main`，不推送。

## 风险

- 租约对象里带着 `PageRuntime` 和文件 DataView。搬进服务类之后，释放顺序必须仍是先解绑干净文件视图，再释放蓝图 DataView 和页面会话。
- 与 `544de309` 会在 `useDevState.ts` 的 import 行重叠。两份候选都不要改对方的那几行，合入时手工并上。
- 设计会话拆分时若把跨模型校验推进单个子会话，子会话会开始读取别人的草稿。那种搬法停下来改计划。
