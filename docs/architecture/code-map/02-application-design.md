# 第 2 层 应用设计

这一层用正式 `projectId` 组织蓝图、页面工具、场景配置和设计会话。设计入口不授予业务数据权。领域 AI 的步骤绑在宿主文件里，不写进通用 Agent 包。

## 代码落点

`packages/spark-project-model` 不导入 Vue，也不导入 `spark-ai`。公共入口导出 `ProjectBlueprint`、`ProjectWorkspace`、`PageTool`、`PageRuntime`、`ScenarioViewConfig`、`ScenarioDefinitionResource`。蓝图记录侧是读取器和行编解码：`createProjectBlueprintRecordReader`、`decodeProjectBlueprintRows`、`encodeProjectBlueprintFields`、`createProjectBlueprintRecord`、`validateProjectBlueprintRecords`。入口没有记录写入器。宿主填给 `ProjectBlueprintGateway` 的 `blueprint` 是空对象。

| 位置 | 做什么 |
|---|---|
| `packages/spark-project-model/src/scenario/scenario-view-config.ts` | 校验并冻结 `pagedata.json` |
| `packages/spark-project-model/src/project/project-workspace.ts` | `ProjectWorkspace` 加载并保存场景定义 DataSet 和场景文件；列出、预览、创建、核验场景版本。有未核验的场景快照时 `dispose` 拒绝释放 |
| `src/platform-adapters/project/project-gateways.ts` | 注入蓝图、正式项目引用及场景历史网关 |
| `src/platform-adapters/page-delivery/runtime-read.ts` | 按项目和页面版本读取工具文件及正式发布证明 |
| `src/platform-adapters/page-delivery/page-tool-file-dataview.ts` | 把 `ProjectToolFile` 绑到文件资源适配器。不提供页面级保存入口 |
| `src/platform-adapters/page-delivery/page-tool-file-operations.ts` | 读文本、列文件名、创建、补偿、删除和保留共享的工具文件 |
| `src/platform-adapters/page-delivery/page-tool-publication.ts` | 生成并解析 v1 与 dataset 两套发布 manifest。`PageToolPublication` 把指针放在 `Storage`；指针仍是 `pending` 时不能当成已确认的发布 |
| `packages/spark-project-model/src/scenario/scenario-definition-resource.ts` | 场景 `pagedata` 的文件 owner：`executeQuery`、`save`、`hasUnconfirmedSave` |
| `src/platform-adapters/project/blueprint-node-read.ts` | 运行导航和蓝图保存前核验共用 `savedProjectNodes` 的项目范围、原键与分页证明。配置页读取发布指针和装配后复核，原生工作 Plan 核对入口，均按项目和节点使用 `savedProjectNode`。同一视图按调用用途选取正式可读字段。 |
| `src/platform-adapters/project/blueprint-saved-data-set.ts` | 从目录登记装配唯一的已保存蓝图模型，供配置页、原生入口和项目引用读取并释放数据集。引用按目标项目过滤，保持原工作区的请求域。 |
| `src/platform-adapters/project/blueprint-workspace/blueprint-workspace-dataview.ts` | `BlueprintWorkspaceDataView` 持有 `Base_NavigationInfo` 的 DataView |
| `src/views/features/application/application-function-management/ui/blueprint-state/useDevState.ts` | 持有目录场景的 `PageRuntime` 和 `DataSet`，组合蓝图、页面文件和两套 AI |
| `src/platform-adapters/data-space/view-design/view-design.ts` | `LowcodeDataSpaceDesignSession` |
| `src/views/features/data-platform/data-set-management/design/ui/data-set-design-page.vue` | 设计页。页面脚本里有两处直接调用 `metadataDataSet.saveChanges`（约第 519、869 行），也调用会话的 `saveMetadata` 和 `saveInputParameters` |

设计子会话按动作拆在 `model-source/` 的 `model/`、`field/`、`source/`、`array/`、`rename/`、`removal/`。门面再用 Map 取回。

## 蓝图工作区

`useDevState()` 把这些调用放在同一个组合里：owner bundle 与 `loadBlueprintWorkspaceDataView`、蓝图树的加载和移动、场景版本的列出、预览、创建和恢复、`savePageToolFile` 与 `savePendingPageFiles`、`verifyUnconfirmedBlueprintWrites`、`restorePageToolVersion`、`loadNavigationDictionaryOptions`，以及两套 `createAiRunAdapter`（页面设计、项目策划）。蓝图工作区签发器按工作区和编辑作用域登记 owner 租约。工作区主类、树装配、节点命令及相关数据读取同在 `blueprint-workspace/`。返回值包含 `blueprintWorkspaceDataView` 和 `blueprintPageRuntime`。

打开工作区 DataView 时，先读 `X-AppId`。同一 scope 指纹、同一执行项目、且没有活动租约时，复用已停放的 bundle。否则获取目录场景、数据空间目录、字典编辑器和延迟选项场景上的 runtime，再 `new BlueprintWorkspaceDataView(dataSet, projectKey, assertCurrent)`。

外部会话的 `save()` 按这个顺序执行：若有待删除的已挂载页面，完成删除后直接返回；若有待续办的页面绑定创建，续办后直接返回；否则依次 `savePendingPageFiles`（有待存或待核验页面文件视图时）、`session.save()`（有改动时），最后刷新蓝图树投影。释放工作区 DataView 时，若仍有未完成项，在蓝图工作区登记中停放租约；否则解绑页面文件视图、删除 bundle 并释放蓝图与会话。

`BlueprintWorkspaceDataView` 只编辑导航模型。页面文件层经原文件 DataView 定位目标，消费租约的当前持有者与当次操作代次。构造时拒绝：空 `projectId`、场景不是应用目录、缺少表或 `default` 视图、`modelName` 不是 `Base_NavigationInfo`、`modelId` 为空、查询输出缺少 `rowid` 或 `SysId`。然后把 `commitMode` 设为 `staged`，`autoLoad` 设为 false，并收窄 `queryConfig`（已知蓝图字段、`allPages: false`、`maxRows: 50000`、`autoQuery: false`）。

方法按用途分开：

- 查询：`load`、`loadProjectTree`、`loadProjectTreeLazy`、`loadChildren`、`locateNode`、`loadProjectRecords`、`readDataSpaceImpact`
- 结构调整：`removeLeafNode`、`moveNode`、`moveNodeRelative`、`applyLeafMoveBatch`、`addRootModule`、`addChildNode`、`addChildNodes`、`addAndUpdateChildNodes`、`saveModuleCandidate`
- 字段：`nodeData`、`preflightNodeData`、`updateNodeData`、`save`、`saveNodes`、`saveSelectedNode`、`rereadSelectedNode`

能不能读、能不能写由 `canRead` / `canWrite` 问当前 DataView。未确认保存留在 `#unconfirmedIds` 和 `#childReceiptState`（`pending | unknown | accepted`）。`#publicationAwaitingReceipt` 的字段注释写明：通用字段回读不能为待核发布指针确认原请求。

影响范围的类型 `BlueprintDataSpaceImpact` 定义在这个文件里。查询 owner 绑在 `use-application-function-data-space.ts`。

## 数据空间设计会话

`openDesignSession` 先调用注入的 `loadMetadata`；未注入时抛 `DATA_SPACE_DESIGN_METADATA_UNAVAILABLE`。装配后 `assertFormalTarget` 要求 `Base_DataSet/default` 已加载，且恰好一行可读、`rowid` 等于目标空间。它创建 `ScenarioDefinitionResource` 时注入的 `validate` 回调，在有校验范围时装配一份候选 DataSet、检查诊断后销毁它。干净的缓存文件用 `previewSource` / `adoptSource` 刷新，然后 `session.refresh`。

只有注入了 `publishRuntimeDataSetPlan` 时，会话构造才注册 `metadataDataSet.setSaveCompletionHandler`。相关元数据表有实际增删改的保存确认后，走 `advanceRuntimeDataSetPlan` → `publishRuntimeDataSetPlan`。`assertLive` 发现 `assertScope` 失败时释放整个会话（`dispose`）；参数声明链路用 `assertInputParameterContext`，只 fail-fast，不释放会话。

`getFieldEdit`、`getModelEdit`、`getArrayEdit`、`getModelSourceEdit` 都先 `assertLive()`，再按键从 Map 取出或创建子会话。门面把跨模型、跨文件的检查留在 `validateFieldOutputs`、`validateArrayDefinition`、`validateSourceConfiguration`、`validateSourceTransition`。主键变化时，保留键前缀仍匹配的字段编辑，其余字段编辑和来源编辑清掉。

`validateArrayDefinition` 先 `assertLive` 并要求元数据干净。若模型名不变、没有删除或引用变化、字段 id 全部保留，且补丁只含 `description`、`Order`、`IsPKey`，或值为 1 的 `IsOutput`，就进入早返回分支。其中只有字段数、主键或 `IsPKey`/`IsOutput` 变化时，才用 `LowcodeDataSpaceArrayConfiguration.rewrite` 得到候选配置，再交给 `validateModelViewConfiguration`；只改 `description` 或 `Order` 时不读场景文件。其余情形（名称、删除、引用变化）取文件文本和依赖视图快照，同样走 `rewrite` 与 `validateModelViewConfiguration`，并在检查时核对文件与快照未变。这一步本身不调用 `save`。

子会话草稿在元数据 DataView 上。门面的 `saveMetadata` 直接调用 `metadataDataSet.saveChanges`。定义文件行由 `openDesignSession` 绑上的 `ScenarioDefinitionResource.save` 执行。`DataSpaceDesignApi` 只读正式模型，不执行设计写入。

设计页脚本同样直接调用 `saveChanges`（约第 519、869 行）：按文档选择器保存元数据，或先暂存绑定和定义行再按目标视图保存。

## 领域 AI

`packages/spark-ai` 只公开 `.`、`./agent`、`./class-model`。`createAiAgentHost` 接收 `turnCallbacks`，并可再给 `maxToolRounds`。页面设计和项目策划的绑定归宿主服务。SmartBid 的业务绑定与操作模块归当前应用的领域目录。`class-model-agent-adapter.ts` 把 ClassModel 元数据注册成通用 Agent。

`project-planning-agent-workflow-binding.ts` 里，`synchronizeProjectPlanningTreeFromDataView` 只在同项目、树已完整加载、双方都没有待保存修改时，用 DataView 的树投影替换蓝图树。

`guardProjectPlanningBlueprint` 是给模型脚本看的冻结门面，活的 `ProjectBlueprint` 不传进脚本。没有绑 `blueprintDataView` 时，写入抛 `PROJECT_PLANNING_BLUEPRINT_WRITE_BLOCKER`。绑了 owner 之后，策划结果经这个 DataView 提交：纯移动走 `applyLeafMoveBatch`，创建加更新走 `addAndUpdateChildNodes`，只更新走 `saveSelectedNode` 或 `saveNodes`，只创建走 `addChildNode` 一类方法。每条分支用 `treeProjection()` 回读，再 `replaceBlueprintChildren`。一次 AI 运行最多发一条 DataView 命令。

SmartBid 页面的领域逻辑在 `src/views/features/application/smart-bid/domain/`。`spark-ai` 的数据入口和 turn 资源直接依赖 `spark-data`。运行 trace 在 `spark-ai` 和 `packages/spark-app/src/ai/ai-run-adapter.ts` 各有一份投影。

`src/services/workflow-designs.ts` 只解析和派生设计 JSON，不上传、不调用 `saveChanges`。`src/views/app/WorkflowDesigns.vue` 把编辑写在 design.json 的投影 DataView 上，一次 `saveChanges` 合成一次 design.json 写入。发布时若 definition.json 已有对应行，只更新该行。没有行时走 `publishFirstDefinition`，由发布命令视图 `addRow` 并 `saveChanges` 完成首次发布；若该命令有未核验的保存，页面的 `publish` 先按原命令行核验，不另起一次提交。

## 交给第 3 层

`pageId`、`scenarioId`、工具三文件的 proof、场景 `pagedata` 或已发布的 Dataset Plan。第 3 层「页面交付」只装载这些身份，不从设计草稿推导业务权限。
