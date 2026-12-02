# 本仓五层结构

状态：research（只读研读，未改产品代码、未运行测试、未操作实服；本文不是已批准计划）

文中「第 N 层」就是现行五个代码层：第 1 层平台入口与执行域，第 2 层应用设计，第 3 层页面交付，第 4 层数据空间，第 5 层正式执行与回执。现行名称以 [技术指南](../docs/architecture/technical-architecture-guide.md) 为准。下文收口顺序与这五个代码层一致。

结构说明已按源码重写到 [code-map/README.md](../docs/architecture/code-map/README.md)。本文保留研读过程，不替代那组说明。

研读日期：2026-11-30。基线 `main`。行号来自当时源码，工作区另有他人未提交改动，实施前须重读。

代码按一次调用的方向分成五层。上层只把正式身份交给下层，不继承下层的权限，也不绕过下层去写数据。

```text
1 平台入口与执行域     谁登录、哪个租户、哪个应用、哪条导航、哪份 wire
2 应用设计             蓝图、页面工具、场景配置、设计会话、AI 绑定
3 页面交付             PageRuntime、标准组件、声明式动作、原生页
4 数据空间             DataSet、DataTable、DataView、级联、Plan
5 正式执行与回执       owner、传输、保存、unknown、按键回读
```

底座不单列成层：`spark-utils`（25 文件 / 127 KB）提供原语、沙箱和快照；`spark-json-document`（25 / 130 KB）是 JSON 与 Schema 真源。二者不导入 Vue。`generated/dts-class-model/`（1,542 文件）由 `scripts/generate-dts-class-model.mjs` 产出，禁止手改。根门禁是 `pnpm run verify`（typecheck + lint + 12 项 `verify:rules`，不含全量测试）。

---

## 第 1 层 平台入口与执行域

### 这一层负责什么

确定当前登录人、租户、应用执行域，把导航投影成路由，把浏览器请求送到外部 SPARK。本层不保存业务行，不授予数据权限。

### 源码落点

| 位置 | 规模 | 职责 |
|---|---|---|
| [src/main.ts](../src/main.ts) | 入口 | 创建 Vue 应用，向 `spark-app` 注入 `loadScenario: loadLowcodeRuntimeScenario` 和 `/apps/:projectId` |
| [src/platform-adapters/application-scope.ts](../src/platform-adapters/application-scope.ts) | — | 从 `/apps/{projectId}/` 解析执行项目；非应用路径没有执行项目 |
| [lowcode-runtime.ts](../src/platform-adapters/lowcode-runtime.ts) | 1,131 行 / 55 KB | `lowcodeHttp`、`lowcodeApi`、导航装配、发布解析、四文件读取、应用激活、项目网关 |
| [dynamic.ts](../packages/spark-app/src/router/dynamic.ts) | 971 行 | 导航树登记成路由；无工具则 `InvalidSystemPage` |
| [useNavigation.ts](../packages/spark-app/src/navigation/useNavigation.ts) | 28 KB | 导航上下文、跳转、区域与标签 |
| [vue-page-registry.ts](../src/registries/vue-page-registry.ts) | — | 把 `config/navigation/vue-pages.json` 投影成系统菜单 |
| [backend-api-contracts/](../backend-api-contracts/) | 119 文件 / 792 KB | `endpoints.ts` 有 88 处 `path:`；`common.ts` 是 wire 类型 |

物理路径：浏览器 → 同源 `/api` 代理 → `lowcodeHttp` → 合同里的端点 → 外部 SPARK。仓内没有后端。`src/platform-adapters/api/` 是前端客户端。

`lowcode-runtime.ts` 的导出分成四块：传输与门面（`lowcodeHttp`、`lowcodeApi`、两个 DataSpace 单例）、身份（`readLowcodePrincipal`、`lowcodeRequestHeaders`）、发布与文件（`resolveLowcodePagePublication`、`readLowcodePageFiles`）、导航与激活（`assembleLowcodeRuntimeNavigation`、`activateLowcodeApplication`）。`readRequestScope()` 把租户、用户、应用、会话代次编成 token 和请求头。应用切换时清查询缓存。目录执行域与已选应用互斥，不为无应用目录补 `X-AppId`。

系统页登记与 `src/views/features` 的域目录一致。主入口是：应用功能 `application-function-page.vue`，数据空间 `data-set-list-page.vue`，流程 `flow-model-list-page.vue`，集成 `api-management-page.vue`，组织 `organization-structure-page.vue`，治理 `desensitization-rule-page.vue`，系统 `flow-monitor-page.vue`。

一次进入应用的顺序是：`lowcodeHttp`（47 行，超时 30 秒）→ `readLowcodePrincipal` / `lowcodeRequestHeaders` → `activateLowcodeApplication`（1116 行，经 `lowcodeApi.platform.activateApplication`，提交前可同步核宿主条件）或 `enterLowcodeApplicationCatalog`（1129 行，清空当前应用）。导航由 `readLowcodeRuntimeNavigation`（629 行）读取：没有显式项目且没有当前应用时走企业导航；有应用时请求头必须已有 `X-AppId`，否则抛 `SPARK_EXECUTION_SCOPE_REQUIRED`。`assembleLowcodeRuntimeNavigation`（588 行）只保留 `publishInMenu` 且授权表里有同一 `nodeId` 的蓝图记录，再交给 `dynamic.ts` 登记路由。发布和工具文件不走这条导航读法：`resolveLowcodePagePublication`（174 行）先核对执行项目，没有 `nodeId` 直接返回空；`readLowcodePageFiles`（141 行）临时装载目录场景 DataSet，读完在 `finally` 里 `destroy`。

### 已证事实

- `src/views` 中没有 `new DataSet`、`new DataView`、`fetch(`、`axios`。业务读写不从页面直连 HTTP。
- 生产代码里引用 `backend-api-contracts` 的只有 `api/index.ts` 和 `lowcode-platform-api.ts`，而且只再导出 `SendCodeType`、`SendCodeScene`、`OrderType`、`WireFilterOperator`、`GroupFunType`。`endpoints.ts` 的 88 个路径没有被运行时客户端 import。`api/catalog/lowcode-catalog-api.ts` 是目录客户端；`api/design/` 是设计文件的上传、身份和变更状态，不是数据空间设计 API。
- 导航授权有两条读法：`lowcode-runtime.ts` 导出直连 wire；`navigation-authorization-resource.ts` 再包成只读 DataView。
- AjaxResult 解包有三处：`LowcodeClient`、`resources/system/workflow/manage/flow-http.ts`、`http-record-guards`。

### 缺陷

- `lowcode-runtime.ts` 把传输、导航、发布、文件 IO、应用激活放在同一模块。改 scope 会碰到发布 proof。
- 合同台账与宿主手写 URL 分离。`dataset-extensions.ts` 约 798 行自己写数据库地址，不从 `endpoints.ts` 生成。
- `dynamic.ts` 971 行同时做路由登记、系统页身份和发布回执。

### 本层收口

拆成四个文件：`lowcode-http.ts`、`lowcode-navigation.ts`、`lowcode-page-files.ts`、`lowcode-application-entry.ts`。`main.ts` 的注入点不变。导航授权只保留 DataView 那条读法，直连 wire 只留给该资源内部。三套 AjaxResult 解包收成 `LowcodeClient`。验收：`verify:arch`、`verify:pages-config`、`verify:ajax-result-parity`、导航与发布回归。

### 交给下一层

`projectId`、导航节点 `nodeId`、工具 `pageId`、当前 scope token。下一层用这些身份打开蓝图和场景，不能从菜单标题或用户名重推权限。

---

## 第 2 层 应用设计

### 这一层负责什么

用正式 `projectId` 组织蓝图、页面工具、场景配置和设计会话。设计入口不授予业务数据权。AI 的领域步骤也绑在这一层的宿主文件里，不写进通用 Agent 包。

### 源码落点

包 [spark-project-model](../packages/spark-project-model/src/index.ts)（32 文件 / 340 KB）不导入 Vue，也不导入 `spark-ai`。公共面是 `ProjectBlueprint`、`ProjectWorkspace`、`PageTool`、`ScenarioViewConfig`、`ScenarioDefinitionResource`、蓝图记录读写。

| 位置 | 规模 | 职责 |
|---|---|---|
| [scenario-view-config.ts](../packages/spark-project-model/src/scenario/scenario-view-config.ts) | 906 行 / 62 KB | `pagedata.json` 的校验与冻结 |
| [project-workspace.ts](../packages/spark-project-model/src/project/project-workspace.ts) | 38 KB | 蓝图、工具文件、场景版本的编排 |
| [blueprint-workspace-dataview.ts](../src/services/project/blueprint-workspace-dataview.ts) | 1,891 行 / 130 KB | 类 `BlueprintWorkspaceDataView` 从第 147 行起到约第 1887 行，持有蓝图节点 DataView |
| [useDevState.ts](../src/views/features/application/application-function-management/ui/blueprint-state/useDevState.ts) | 2,308 行 | `useDevState()` 从第 184 行起 |
| [lowcode-data-space-view-design.ts](../src/platform-adapters/data-space/view-design/lowcode-data-space-view-design.ts) | 3,132 行 / 207 KB | `LowcodeDataSpaceDesignSession` |
| [data-set-design-page.vue](../src/views/features/data-platform/data-set-management/design/ui/data-set-design-page.vue) | 1,732 行 / 130 KB | 数据空间设计页 |

同目录已经按动作拆开的设计子会话：`model-source/model/`、`field/`、`source/`（编辑会话 98 KB）、`array/`（45 KB）、`rename/`、`removal/`。`page-tool-publication.ts`（30 KB）、`page-tool-file-dataview.ts`（21 KB）、`page-tool-file-operations.ts`（19 KB）分别管发布清单、文件 DataView 和文件操作。

`useDevState()` 同时做六件事：owner bundle 与页面文件 DataView、工作区加载与树、场景版本和历史、当前 pageId 与 PageTool 保存、pageDesign / projectPlanning 的 AI、导航字典与项目切换。模块级 Map `blueprintOwnerBundles` 在第 176–178 行。返回值从 2179 行起，按蓝图树、节点表单、场景文件、页面列表、两套 AI、外部 DataView 会话和保存方法分组。页面不直接持有 `DataSet`。

`BlueprintWorkspaceDataView`（147–1809 行）构造时要求场景是应用目录、表是 `Base_NavigationInfo`、查询输出含 `rowid` 和 `SysId`，并把 `commitMode` 设为 `staged`、`autoLoad` 设为 false。查询一组是 `load`、`loadProjectTree`、`loadProjectTreeLazy`、`loadChildren`、`locateNode`、`loadProjectRecords`、`readDataSpaceImpact`（366 行）。结构写入一组是 `removeLeafNode`、`moveNode`、`moveNodeRelative`、`applyLeafMoveBatch`、`addRootModule`、`addChildNode`、`addChildNodes`、`saveModuleCandidate`。字段一组是 `nodeData`、`preflightNodeData`、`updateNodeData`、`save`、`saveSelectedNode`、`rereadSelectedNode`。字段能不能读、能不能写由 `canRead` / `canWrite` 问当前 DataView，不从导航标题推导。未确认保存留在 `#unconfirmedIds`、`#childReceiptState`（`pending | unknown | accepted`）和 `#publicationAwaitingReceipt`；注释写明通用字段回读不能代替待核发布指针。

`LowcodeDataSpaceDesignSession`（[view-design.ts:199](../src/platform-adapters/data-space/view-design/lowcode-data-space-view-design.ts#L199)）聚合元数据保存（285）、核验（314）、Plan 续办（346）、入参（1040）、来源入参（1107）、字段（1295、1452、1560）、模型（1618、1764、1989、2152）、数组（1639）、关系（901、991）和预览（2584）。工厂 `openDesignSession` 在约 2903 行。

`getFieldEdit`（1295）、`getModelEdit`（1618）、`getArrayEdit`（1639）、`getModelSourceEdit`（2168）都先 `assertLive()`，再按键从 Map 取出或创建子会话。它们不是纯转发。门面把校验交回自己的私有方法：字段输出 `validateFieldOutputs`（1315，会按改名或取消输出去读模型关系）、数组定义 `validateArrayDefinition`（1671）、来源配置 `validateSourceConfiguration`（2193，核对文件修订和远端视图文本）、来源切换 `validateSourceTransition`（2207）。主键变化时门面清掉字段编辑和来源编辑（1626–1628）。子会话持有草稿，跨模型、跨文件的检查留在这 3,132 行里。

AI：`packages/spark-ai`（103 文件 / 996 KB）公开 `.`、`./agent`、`./class-model`。`createAiAgentHost` 只接收 `turnCallbacks`，不连接模型。page-design、project-planning、smart-bid 的领域绑定在 `src/services/ai/`、`src/services/page-design/`、`src/services/project-planning/project-planning-agent-workflow-binding.ts`（约 820 行）。`spark-ai` 内没有这些业务的实现。`class-model-agent-adapter.ts`（48 KB）把 ClassModel 元数据注册成通用 Agent。

策划绑定按函数分成三段。293–302 行的 `synchronizeProjectPlanningTreeFromDataView` 只在同项目、树已完整加载、双方都没有待保存修改时，用 DataView 的树投影替换蓝图树。311 行起的 `guardProjectPlanningBlueprint` 到 630 行之前，是给模型脚本看的冻结门面；活的 `ProjectBlueprint` 不传进脚本。文件里写明当前不能提交策划结果：稳定 `nodeId` 还不能用 `Base_NavigationInfo` 的 rowid 表达，所以一次 AI 运行最多发一条 DataView 命令，多出来的写入被拒绝。630 行之后是系统提示、工具循环 nudge 和调用前闸门。

SmartBid 是这一层里的一条产品线，不是独立包：`src/services/smart-bid/` 136 个文件（content 96、operation 29、craft 1），`src/views/features/application/smart-bid/` 152 个文件。服务侧多是哈希、快照和恢复；页面用 PageTool 和 reader 消费服务。

### 已证事实

- 设计子会话的草稿在元数据 DataView 上，保存经 `DataSpaceDefinitionSave` 进入 `DataSet.saveChanges()`。没有第二套查询真源。
- `DataSpaceDesignApi`（45 KB）只读正式模型，文件头写明不执行设计写入。
- 设计页持有 `session`，子组件经会话提交，页面根上不改 `DataSet`。
- `workflow-designs.ts`（35 KB）只解析和派生设计 JSON，不写文件。写文件和发布在 `WorkflowDesigns.vue`（61 KB）。
- `useDevState` 与 `BlueprintWorkspaceDataView` 两边都做子节点加载、页面文件保存和未确认回执。
- 蓝图影响范围的类型 `BlueprintDataSpaceImpact` 定义在工作区 DataView 文件，查询 owner 绑定在 `use-application-function-data-space.ts` 第 93 行。

### 缺陷

- 三个上帝对象：设计会话 3,132 行、`useDevState` 约 2,100 行、`BlueprintWorkspaceDataView` 约 1,700 行。子会话文件已经拆开，门面用 Map 又聚合回来，`hasPending*` 在门面里写了五次。
- 应用功能管理的保存路径跨工作区类、`useDevState`、`use-application-function-page.ts`（47 KB）、`use-page-design.ts`（41 KB）。没有一个文件能单独回答谁派发、谁回读。
- SmartBid 的 288 个文件堆在宿主 `src/`，门禁是全仓 `verify`。
- `spark-ai` 的 `data-entry`、turn 资源、Agent 配置资源直接依赖 `spark-data`。运行 trace 在 `spark-ai` 和 `spark-app/ai/ai-run-adapter.ts`（19 KB）各投影一次。

### 本层收口

先固定蓝图租约只属于 `BlueprintWorkspaceDataView`，再把 `useDevState` 里的 owner bundle、scope 指纹和页面文件绑定移入 `src/services/project/`。工作区类按已有类型切开：节点表单、子节点、模块候选、数据空间影响、叶子移动。影响范围的 owner 与类型放在同一目录。

设计会话按已有子文件收回六块：元数据与 Plan、入参、字段、模型、关系、预览。类本身只留打开、释放和句柄获取。不把已经拆开的 `*-session.ts` 合并回去。

SmartBid 与 AI 先出对照表，不抽包、不搬业务 binding。对照两件事：`data-entry` 是否继续直接依赖 `spark-data`；两层运行 trace 是否收成一种 snapshot。

验收：`verify:page-design`、`verify:project-blueprint-ssot`、`verify:project-planning`、`verify:ai-business-boundaries`。不改保存回执。

### 交给下一层

`pageId`、`scenarioId`、工具三文件的 proof、场景 `pagedata` 或已发布的 Dataset Plan。页面层只装载这些身份，不从设计草稿推导业务权限。

---

## 第 3 层 页面交付

### 这一层负责什么

一次调用一个 `PageRuntime`。它装载工具三文件和场景，把标准组件绑到本次 DataView，把按钮和工具栏的声明式动作派回这次调用。实例释放后，脚本、样式、订阅和迟到结果都停在本实例。

### 源码落点

| 位置 | 规模 | 职责 |
|---|---|---|
| [runtime-page.ts](../packages/spark-project-model/src/page/runtime-page.ts) | 20 KB | `PageRuntime`；`instanceId` 为 `crypto.randomUUID()`；`resolveView` |
| [page-runtime-pool.ts](../packages/spark-app/src/router/page-runtime-pool.ts) | 27 KB | `getPageRuntime` 约 290 行：发布来源、四文件、场景装载、守卫绑定 |
| [useTabPages.ts](../packages/spark-app/src/navigation/useTabPages.ts) | 8 KB | 标签 id 用 `instanceId`；关闭前检查未提交编辑 |
| [spark-component](../packages/spark-component/src/) | 393 文件 / 1,771 KB | containers 161、fields 117、display 45、editors 5 |
| [data-view-key.ts](../packages/spark-data/src/core/data-view-key.ts) | 21 KB | 绑定键 `scenarioId@modelName@viewId` |

配置页的 `getPageRuntime`（176–467 行）按这个顺序装一次调用：

1. 非 `config-page` 返回空。工具身份缺 `pageId` 或 `projectId`，或路径上的项目与工具项目不一致，直接抛错。
2. 实例键是 `published|design`、`projectId`、`nodeId`、`pageId`、蓝图场景、排序后的 query、hash。同键且未销毁则复用，并先 `assertCurrent`。
3. 发布运行走 `resolveSource`：有导航回执就读回执，否则读 publication。回执不是 `READY`、缺文件 proof、缺 manifest 或 `publicationRef` 都抛错。设计运行的 `sourceRevision` 用 `working:` 加项目、页面、`instanceId` 和 generation，不读发布清单。
4. `loadTool` 核对 manifest 的 `pageId`、场景集合和文件数。schema v2 用 dataset proof，v1 用 pagedata 全文并校验 sha256。两种 proof 不能同时出现。文件文本来自 READY 回执，否则来自注入的读取器，再按 manifest 的 sha256 核对。
5. `loadScenario` 把对应 proof 交给注入的 `loadScenario`。发布实例在返回前 `bindFormalQueryGuard`（409–415 行）：generation、导航节点、宿主准备、回执和 publication 任一过期都拒绝后续查询。装载失败则 `dataSet.destroy()`。
6. 路由或节点变了抛 `PAGE_RUNTIME_STALE`。`acceptApplicationNavigation`（470 行）把新的授权投影记到已开实例；投影对不上就把该发布实例标成失效，后台实例也不能用旧投影继续读。

`SparkPageRenderer` 按 `instanceId` 隔离样式。原生系统页走 `useFeaturePageRuntime` → `NativePageRuntimeSession`，进入同一个 `loadLowcodeRuntimeScenario`，不另造装配。

组件绑定有三个调用点，解析函数只有一个：`resolveDataViewKey`（[data-view-key.ts:265](../packages/spark-data/src/core/data-view-key.ts#L265)）。容器用 `useContainerDataSource`，字段用 `useActiveFieldRow`，动作用 `executor-helpers`。缺 runtime、非法键、未声明场景、同场景重名都抛错，不退回第一个视图。`#` 前缀只兼容读取。

列来自 `DataView.columns`。字段权限走 `useFieldPermission` → `DataView.fieldAccess`。动作权限走 `PermissionResolver` 到 `addActionState` / `editActionState` 等。按钮经 `runActionDescriptor` 执行 `action` 和 `then`；`refresh` 调 `view.requestRefresh`；保存调 `DataSet.saveChanges`。

DataView 不是 Vue 响应式对象。容器用 `useDataViewEventBridge`（约 450 行）加版本号；字段组件另外 `view.events.on/off`。

`src/views` 482 个文件，其中 `features/` 461 个。超过 30 KB 的页面还有库表目录 `table-and-view-page.vue`（87 KB）、`DataSpaceViewEditor.vue`（62 KB）、`excel-import-editor-page.vue`（38 KB）。

### 已证事实

- 身份校验写了四遍：`PageRuntime` 构造、实例池、`loadLowcodeRuntimeScenario`、`useFeaturePageRuntime`。规则相同，实现分开。
- 发布 manifest 有 v1（pagedata 全文 + sha）和 v2（dataset proof）两条解析。
- 绑定失败多数是抛错，整页中断。`diagnoseDataViewKey` 已经能返回诊断，容器只对部分状态 `warn`。
- 无 `optionDataViewKey` 时，`useFieldOptions.ts` 约 281 行回落到 `props.options`。`column-auto-field.ts` 把 `enumOptions` 塞进 `props.options`。
- 三处没有走标准字段组件：`table-design-dialog.vue` 用原生 `<table>` 做空态，Excel 导入自建规则面板，`WorkflowDesigns.vue` 用 `FieldText` 加手写选项。

### 缺陷

- `getPageRuntime` 把发布解析、读文件、装场景、绑守卫缠在一起。
- 同一条 DataView 有两套 Vue 订阅，漏一种事件就会让表格和字段不一致。
- 静态 `props.options` 不经过 DataView，也不经过字段权限。

### 本层收口

四处身份校验收成一个 `PageIdentity.assert`，由构造、池、场景装载和原生页共同调用。`getPageRuntime` 拆成发布来源、读工具文件、装场景、绑守卫。

`resolveView` 的三处调用收成 `useResolvedDataView`。容器桥和字段监听收成同一订阅的两种粒度。绑定失败走诊断渲染，不把整页抛掉。静态选项改为 `static-data` 表或显式 `optionDataViewKey`。

验收：发布、导航、标签页、场景装载回归；`verify:page-thin`、`verify:ai-codegen`、spark-component 包测试。

### 交给下一层

本次调用的 `instanceId`、已解析的 `scenarioId@modelName@viewId`、以及发布实例上的 `formalQueryGuard`。组件不自己创建 DataSet，不自己发 HTTP。

---

## 第 4 层 数据空间

### 这一层负责什么

一个场景一次调用一个 `DataSet`。模型是 `DataTable`：字段、资源身份、多个命名 `DataView`。`DataView` 只持有这次的查询、过滤、分页、选择、编辑和结果。关系与级联不互相推导。

### 源码落点

[spark-data](../packages/spark-data/src/) 92 个文件 / 1,502 KB，不导入 Vue。

| 类 | 规模 | 配置态 | 运行态 |
|---|---|---|---|
| `DataSet` | [dataset.ts](../packages/spark-data/src/dataset.ts) 约 2,800 行 | `scenarioId`、表元数据、`resourceRelations`、`viewCascades`、`saveChangesConfig` | 表实例、`#formalQueryGuard`、保存日志、级联索引 |
| `DataTable` | [data-table.ts](../packages/spark-data/src/data-table.ts) 647 行 | 列、`modelBinding`、`resourceType`、`api`、`crudConfig`、静态 `rows` | `views`、`_queryBinding`、`#querySaveRule` |
| `DataView` | [data-view.ts](../packages/spark-data/src/data-view.ts) 5,353 行，164 个私有字段 | 查询、过滤、排序、分页、投影、树 | `rows`、选择、编辑覆盖、dirty、`#queryResult`、`#queryExecutor`、未确认保存 |

装配器 [lowcode-data-space-assembler.ts](../src/platform-adapters/data-space/lowcode-data-space-assembler.ts) 的 `assemble`（156–242 行）按表的 `resourceType` 分四路：无模型绑定的逻辑视图必须有只读投影工厂；命令必须有命令绑定；文件必须有文件 owner；其余必须按 `modelId + modelName` 命中唯一正式模型。缺任一项就抛错并 `dataSet.destroy()`。正式列来自模型，配置文件不能覆盖。owner 绑在 `DataTable` 上，新建命名视图自动继承（[data-table.ts:421](../packages/spark-data/src/data-table.ts#L421)），同表不能改绑。

`pagedata.json` 由 `ScenarioViewConfig` 校验。`{scenarioId}.dataset.json` 是 Runtime DataSet Plan，由 `compileRuntimeDataSetPlan` 还原。`assembleRuntimePlan` 逐字段比对正式模型的 id、名称、规范名、是否输出、类型，缺输出字段就拒绝。两份配置都不含行、权限和草稿。仓内 67 份 `pagedata.json` 都没有 `api` 键。

查询：`refresh` → `runRequestData`（[data-view.ts:2211](../packages/spark-data/src/data-view.ts#L2211)）→ `loadFromServer`（2369–2469）。父级联未就绪就 `rejectCascade`。`in []` 置空且不发请求。返回后核身份、父结果、原行未被改写、`formalQueryGuard`，再 `ingestQueryResult`。`loadFromServer` 这 100 行里有 20 次守卫调用。查询代次（`currentLoadRequestId`、`refreshIdentity`、`captureQueryScope`、`ownsLoadRequest`）在 `loadFromServer`、`runRequestData`、`refreshSavedRowPermissions`、`appendQueryRows` 各写一遍。

编辑有两层：`updateEditingValue` 写入 `_editingPatches`（2990 行）；`applyEditingRows`（3281 行）再并入 dirty。`assertResultReplacementAllowed`（2758 行）同时看这两层。

级联：`CascadeDelegate` 订阅父视图；`resourceRelations` 与 `viewCascades` 分字段保存，不互推（dataset.ts 的索引重建）。`applyAutoFirst` 只在视图配置允许时选第一行。

`DataSet.saveChanges`（2158 行）先对上保存日志。同一选项签名且上一轮全是 `not-applied` 时另开一份日志，不把明确未写的提交当成还要核验的未知结果。`executeSaveChanges`（2259 行）若任一目标 `hasUnconfirmedSave`，本轮只核验这些目标，并关掉编辑行并入。场景目标先 `prepareQuerySave`，再 `prepareQuerySaveDomainReferences`；预检失败且不是在核验未知提交时，抛 `DataSetSavePreflightError`，不改写原未知结果。`mode` 默认 `perView`。`transaction` 分支在 2314 行，生产配置里没有这个值。`perView` 在级联暂停期间逐视图调用 `view.saveChanges`。`saveChangesInPhases`（2431 行）按阶段顺序提交，前一阶段全部确认才进入下一阶段。

### 已证事实

- 正式场景的端点由 `DataSpaceRequestConfig.resolveQuery(view.dataTable)` 生成。`DataTable.api` 只能覆盖地址、头和超时，不能关掉校验。设计器 `DataSpaceTableConfiguration.vue` 第 133 行暴露这项配置，写入重试次数只允许 0。
- 未绑定 owner 时，`loadFromServer`、`addRow`、`removeRow`、`editRowById` 退回 `crudDelegate`（data-view.ts 2424、3496、3525、3560）。装配器不允许这种表进入正式场景。`mode: 'transaction'` 在 `src`、`packages`、`config` 中没有生产配置。旧引擎 `crud-delegate`、`crud-service`、`dirty-tracking-delegate`、`dataset-crud-tool` 合计约 140 KB，现存生产入口是 `DataSetCrudTool` 和测试。
- 静态表的 `DataTable.rows` 是全量源，`DataView.rows` 是过滤后的结果。这是两份有意分开的数据。
- 保存前后各核一次“查询身份没变”、回执的 `metaName` 必须对上、`acknowledgeSave` 必须同步返回。这些检查来自已有的失效和迟到结果反例，不能当成重复代码删掉。

### 缺陷

- `DataView` 把查询、编辑、选择、树、来源版本、选项查询、保存和恢复放在一个类里，并公开 `crud`、`mutation`、`dirtyTracking`、`selection`。
- 旧 CRUD 分支留在每个查询和保存入口，正式路径必须同时满足两套语义。
- `ScenarioViewConfig`（906 行）和 Plan 的 builder、parser、compiler 对同一份视图语义各做一套校验。发布运行还要同时认识 manifest v1 和 v2。
- `executeSaveChanges`（dataset.ts 2259–2423，164 行）和 `savePreparedQueryViews`（data-view.ts 3934–4115，181 行）都在查草稿有没有变。

### 本层收口

抽出查询代次对象，四个调用点改成调用它。守卫次数不减少，只去掉手写复制。`SPARK_EXECUTION_SCOPE_STALE`、`PAGE_RUNTIME_STALE`、`DATA_VIEW_*` 仍各自抛出，由一个判别函数识别，供页面区分“丢掉迟到结果”和“显式失败”。

给 DataView 增加 `executionMode: 'owner' | 'local-crud'`。装配器产出的实例固定为 `owner`，进入旧分支就抛 `DATA_VIEW_EXECUTION_MODE`。`local-crud` 只留给 `DataSetCrudTool` 和测试。`mode: 'transaction'` 标成无生产消费者，本阶段不删。

`savePreparedQueryViews` 拆成捕获校验、分批、派发、结算，`finally` 里的 unknown / not-applied 语义保持原样。草稿一致性只留在 `captureQuerySave`。

Plan 与 pagedata 先共用一套语义校验。Plan 成为发布运行的唯一输入，要等发布存储合同明确之后再做。

验收：已入库的查询守卫回归、SPARK Data 包测试、保存回执与 unknown 恢复回归、`verify:class-model`（公开成员变化要正式重生成）。

### 交给下一层

每个视图上的 `#queryExecutor`，以及 `DataSet.formalQueryGuard`。本层决定查什么、改了哪些行；下一层决定请求如何发出、回执如何确认。

---

## 第 5 层 正式执行与回执

### 这一层负责什么

把 DataView 的查询和已捕获的变更交给当前 scope 下的 owner，发出一次请求，把行、权限和回执接回来。成功、明确失败、部分成功、结果未知、已确认但回读失败分开保留。未知结果只核验原提交，不自动重发。数据库、文件、命令没有跨来源事务。

### 源码落点

正式模型 owner 是 [DataSpaceRuntimeApi](../packages/spark-data/src/query/formal-owner/runtime-api.ts)。构造只注入 `http` 和 `readScope`（110–114 行）。公开面按一次查询和一次保存排开：`bindModelTable` 记下模型后，`executeQuery` 进入 `queryWithConfig`；`save` 要么核验 `#unconfirmed`，要么发新的保存；`refreshSavedRowPermissions` 和 `appendQueryResult` 都不重新提交已确认的写入。`abandonUnconfirmedSave` 只删本 owner 记下的原捕获。同表不能换模型或执行模式。

| 步骤 | 位置 | 做什么 |
|---|---|---|
| 绑定 | `bindModelTable` 247 行 | 记下模型、scope、可选 adapter；同表不能换模型或执行模式 |
| 准备 | `prepareQuery` 392–538 行 | 规范名映射回模型字段名；补树字段；处理分组、聚合、Join、新行投影、来源入参 |
| 查询 | `queryWithConfig` 143–198 行 | 等在途写入；`assertScope`；调用 `formalQueryGuard`；按 `cacheType` 取缓存；合并在途读取 |
| 传输 | `DataSpaceRequest.query` | `GetData`；响应进入 `DataSpaceQueryContext`，`lingma_sys_*` 变成行字段权限 |
| 保存 | `save` 582–685 行 | 变更必须属于本 owner 发出的上下文；按资源键串行；先清缓存再提交 |
| 未知 | `#unconfirmed` | 传输或解析失败登记原签名；下次同签名只走 `verifyUnconfirmedSave` 按键回读 |
| 接纳 | `savePreparedQueryViews` 4047 行起 | 回执条数与批次数一致；`acceptQuerySaveReceipt`；失败则保留 unknown 或 not-applied |
| 日志 | `DataSet.saveChanges` 2158 行 | 分视图记下 applied / not-applied / unknown；成功后调用唯一的后续动作 |

文件 owner 在 [file-resource-adapter.ts](../packages/spark-data/src/query/file-resource-adapter.ts)。正文写入和删除的挂起记录只有 `unknown | confirmed`（68–69 行）。历史快照另有 `pending | unknown | confirmed | not-applied`（71 行）。可见状态的类型在 [data-view-source.ts](../packages/spark-data/src/query/data-view-source.ts)：历史是 `idle | pending | unknown | confirmed | not-applied`（39 行），正文核验是 `idle | unknown | confirmed | not-applied`（47 行）。正文挂起记录本身不写 `not-applied`。场景 `pagedata` 的文件 owner 不在这个适配器里，而在 [scenario-definition-resource.ts](../packages/spark-project-model/src/scenario/scenario-definition-resource.ts) 的 `executeQuery`（259 行）和 `save`（360 行），同样有 `hasUnconfirmedSave`（60 行）。命令走 `bindDataSetCommandSubmit`，不进 `DataSpaceRuntimeApi.save`。只读投影走 `bindDataSetReadonlyCommandQuery`。

GetData 正式 owner 只定义了 `DataSpaceSaveUnconfirmedError`（[request.ts](../packages/spark-data/src/query/formal-owner/request.ts)）。`save`（582–685 行）在传输或回执后的域失效时把原捕获放进 `#unconfirmed`，下次同签名只走 `verifyUnconfirmedSave`（625 行），不重新提交。`DataView` 的派发日志用 `applied | not-applied | unknown`（377 行）。回执被 `acceptQuerySaveReceipt` 接受后，日志写成 `applied`，汇总写成 `confirmed`（4066–4069 行），并清掉 `#unconfirmedQuerySave`。只有抛出的 `DataViewSaveNotAppliedError` 且 `appliesTo` 命中这次变更，才记 `not-applied`（4100–4108 行）。这个错误由命令 owner 在来源证明未生效时抛出（[data-set-command-view.ts](../packages/spark-data/src/data-set-command/data-set-command-view.ts) 376、380、402 行），GetData owner 不抛它。

两边能对上的只有结果语义，存储和迁移规则各写一套：

| 看见的结果 | 文件正文 | 文件历史 | GetData / DataView |
|---|---|---|---|
| 已按原提交确认 | 回读文本一致后把挂起记录写成 `confirmed`（532 行）；`verifyWriteAttempt` 再读一致才返回 `confirmed`（444–447 行） | `create` 成功写成 `confirmed`（353 行）；未知项经 `transport.verify` 为真也写成 `confirmed`（315 行） | 回执接受后日志 `applied`，汇总 `confirmed` |
| 结果未知，只核验原提交 | `transport.isUnknown` 或回读失败写成 `unknown`（530、542 行）。基线未变且来源声明了 `retryEquivalentWrite` 时，`retryWriteAttempt` 可以再写一次同内容（455–482 行） | 已捕获 attempt 之后的失败，且不是明确拒绝，写成 `unknown`（356–358 行）。再核验仍读不到原版本时保持 `unknown`，文案是「不能证明原请求未应用」（315 行） | `#unconfirmed` 保留原捕获；下次只回读。正式 owner 没有同内容补偿写入 |
| 来源证明没写上 | 正文挂起记录没有这个状态 | 仅 `isDefiniteRejection(error)===true` 写成 `not-applied`（356 行） | 仅命令 owner 抛 `DataViewSaveNotAppliedError` 时，日志和汇总都是 `not-applied` |
| 确认之后来源又变了 | 挂起记录仍是 `confirmed`，`verifyWriteAttempt` 的返回值改成 `unknown`，文案是「原提交已确认，但来源随后变化」（440–441 行） | 已确认项不再进入 `verify` 的重读分支（309 行） | 接受后清掉未确认捕获。之后的来源变化是下一次查询，不把已接受回执改回未知 |
| 尚未发出 | 无 | `onAttempt` 冻结编号时写成 `pending`（348 行） | 无对应状态；未派发的变更不进保存日志 |

宿主 `resources/` 共 195 个文件。`src/views` 没有 `/api/` 字面量，也没有 `fetch`。生产代码里的 `fetch` 只有五处：场景开发宿主 [host-client.ts](../src/platform-adapters/resources/repository/scenarios/host-client.ts)（注释限定只给仓内场景资源，超时不重试）、`spark-utils` 的 beacon、ClassModel 的 bundle 与知识 worker。后三处拉的是静态资源，不是业务行。

`resources/` 里手写的 SPARK 路径都在资源模块内，不在页面里：

| 模块 | 路径 | 怎么进数据链 |
|---|---|---|
| `database/dataset-extensions.ts` | `/api/Db/getUnregisteredDb`、`getUnregisteredTable`、`registerServer`、`testConnection`；`/api/Table/registerTable`、`SyncMetaData`；`/api/View/getUnregisteredView`、`registerView` | `bindDataSetCommandSubmit` 的命令回调 |
| `database/catalog/table/preview-view-ops.ts` | `POST /api/DataOperation/GetData` | 预览视图自己的 `bindQueryExecutor` |
| `integration/mp-open/channels-accounts-resource.ts` | `GET /api/wechat-open/channels/accounts` | 视图 `executeQuery` |
| `shared/navigation-authorization-wire.ts` | `/api/FormDesign/GetNavigationMenus/{project}/{root}` | 导航授权资源的查询 |
| `system/workflow/.../flow-run-page-client.ts` | `/api/Flow/FlowSubmitOrStart`、`FlowBack`、`FlowForceBack`、`FlowToCreator`、`FlowRevoke`、`CanAutoSubmitAfter`、`GetOptionButtonHandleUserOptionData`、`GetStepHistory` | `flow-http.ts` 解包 AjaxResult，供流程命令资源调用 |
| `system/workflow/.../flow-append-user-client.ts` | `/api/Flow/GetExeUsers`、`FlowAddReceiveUser` | 同上 |
| `application/project-blueprint-document.ts` | `GET /api/File/exportSRS`、`exportSDD`、`exportDesignDoc` | 直接 `lowcodeHttp`。回执只表示已提交，不表示文件已生成，也不进 DataView |

`api/` 里同样手写、且不 import `endpoints.ts` 的生产路径：登录与注册（`UserLoginByEnt`、`register`、`refresh`、`UserLogoutByEnt`、`AddEnterprise`、`message/code/send/public`）、`GetBaseData`（平台 API 与目录 API 各一处）、`GetFormUserFunction`、设计文件（`UploadFile`、`v2/UploadFile`、`v2/stat`、`DownFile`、`content/text`、`lastModifiedTime`、`list`、`RemoveFile`）、数据代码（`CodeInitDataList`、`GetCodeString`、`TestGetCodeString`）、逻辑视图（`ViewData/GetView`、`SaveView`）、流程试跑（`runSingleNodeTest`、`runWorkflowTest`）、接口调用（`dataInterface/callApi/Body`、`FormData`）、企业初始化（`Enterprise/initEnt`）、PDF 检查（`File/inspect/limits` 与 `File/inspect/{action}`）。字典查询和权限 wire 里的 `GetData` 走的是各自客户端，不是 `DataSpaceRuntimeApi`。

`query-source-edit.ts`（32 KB）编排模型来源会话，草稿仍在 DataView。

`DataSet.saveChanges` 在有 `hasUnconfirmedSave` 时只核验、不重放。场景目标先做 `prepareQuerySave` 和域引用预检，预检失败抛 `DataSetSavePreflightError`，不把原未知提交判成失败。`saveChangesInPhases` 按阶段顺序提交，前一阶段全部确认才进入下一阶段，不提供事务。

### 已证事实

- 新增行若带待读的行权限，写回执确认后再读一次权限；这次读取失败不重新提交。
- 保存前清缓存，返回后再清一次。同资源的在途读取会先被等完，然后再次 `assertScope`。
- 聚合不在浏览器里对当前页求和。`localAggregates = false`，分组只允许数据库表和数据库视图。
- 装配器之外还有自绑 owner：导航授权、仓储场景、集成渠道、数据库预览、数据代码示例、蓝图影响范围。它们是特定资源的适配，没有集中登记。

### 缺陷

- `prepareQuery` 146 行里，字段名映射写了三遍，`query-table.ts` 组请求时再映射一次。
- scope 检查分散在 `assertScope`、请求代次、资源代次、缓存 `isCurrent`、`formalQueryGuard`，错误码各不相同。
- `save` 里 `pendingFor()` 调用两次，`assertContextOwner` 调用四次。
- 文件正文、文件历史、GetData、命令 owner 四套结果用语见上面的对照表。能对齐的是「已确认 / 未知只核验 / 来源证明未写上」这三句；`pending`、确认后降回未知、以及文件的同内容补偿写入没有 GetData 对应物。
- 同批保存若解析到不同端点，`request-config.ts` 28–45 行直接失败。多表部分成功要靠调用方拆批。
- 缓存键把整个 options 对象序列化（query-cache.ts 150–183 行），出了问题不容易对上是哪一次查询。

### 本层收口

`prepareQuery` 按投影、过滤、树、聚合、Join 拆开，guard 的调用点保持不变。`save` 去掉重复的 `pendingFor` 和 `assertContextOwner`，保留“等完在途读取之后再查一次”这一次。

文件 owner 的状态机与 GetData 的 unknown 用语对齐，不合并成一个事务。装配器外的自绑 owner 登记到一处：资源身份、所在文件、为什么不能走 `bindModelTable`。

`dataset-extensions.ts` 的 URL 改成引用 `backend-api-contracts` 的端点声明。合同里没有的数据库操作先标成缺口，不继续手写路径。

验收：查询守卫五套回归、保存回执回归、`verify:lowcode-contracts`、`verify:wire-query-parity`。服务端主动撤权、原请求终态、按键回读的线上证据不由这层的结构拆分产生，仍要按各业务的正式请求单独取。

### 回给上层的结果

每个目标一份回执：已应用、明确未写、部分成功、结果未知、已确认但回读失败。页面只展示这份回执。未知结果留在原 owner 上，等待同一次捕获的核验。

---

## 跨层顺序

```text
第 1 层  拆 lowcode-runtime，收口导航读法与 AjaxResult
第 2 层  固定蓝图租约，再拆 useDevState、工作区类、设计会话门面
第 4 层  抽出查询代次；隔离旧 CRUD；拆保存方法
第 3 层  统一身份校验与 resolveView；诊断替代整页抛错
第 5 层  拆 prepareQuery；登记自绑 owner；数据库 URL 改走合同
```

第 1 层和第 2 层可以并行。第 3 层放在第 4 层的查询代次抽出之后，避免组件订阅的是即将改名的守卫。第 5 层的回执语义在第 4 层拆保存方法时保持不变。

每一层单独写 `plan-*.md`，批准后再改代码。不在这些步骤里做的事：不把 SmartBid 抽成新包，不手改 `generated/`，不删除保存前后的身份核验，不把 `DataTable.rows` 并进 `DataView.rows`，不把设计子会话合并回一个文件。

## 仍不能由源码证明

本仓是纯前端。下面三项要服务端合同或一次正式请求的回读，源码只能证明前端在收到结果之后怎么拒绝旧查询：

- 服务端主动撤权的时点。前端在新的导航投影到达后，用 `formalQueryGuard` 拒绝旧查询。
- 发布版本和授权如何关联。发布 proof 决定能装载哪一版页面；当次查询决定数据能力。两边的服务端关联不在本仓。
- 原请求在传输失败时的终态。前端把这种结果留成 unknown，只按原捕获回读，不从 HTTP 200 或异常文案推断服务端已写或未写。

策划绑定里的稳定 `nodeId` 还不能用 `Base_NavigationInfo.rowid` 表达。这是源码里已经写明的身份合同缺口，不是未读完的文件。
