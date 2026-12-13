# 项目架构与数据链路审计

> 源码核对日期：2026-11-24。本文只记录能从当前源码、测试和正式合同核对的架构事实。旧台账中的历史缺口只有在当前源码仍可复现时才视为现状。

## 1. 结论

SPARK AppWorks 已形成一条较完整的前端闭环：

```text
授权导航
  -> DynamicRouter / PageRuntimePool
  -> PageRuntime（一次调用）
  -> PageTool（rule / script / style；业务页 script 默认空）
  -> ScenarioViewConfig（pagedata.json）
  -> DataSet -> DataTable -> DataView
  -> 标准组件 / 声明式工具栏与动作
  -> DataView 内部资源 owner 与 receipt 接纳
  -> unknown 核验、精确取消
```

当前架构的核心价值不是“把页面写成配置”，而是：

1. **身份明确**：应用、导航节点、工具、场景、模型、视图、运行实例分别定位。
2. **数据单链**：页面和标准组件只消费 DataView，不应新增第二套查询、权限或保存体系。
3. **来源可适配**：数据库、文件、命令和只读投影接入同一 `DataSet/DataTable/DataView` 链。
4. **运行隔离**：一次页面调用持有独立 `PageRuntime`、独立 DataSet 与独立样式作用域。
5. **失败可解释**：查询失败、明确未应用、结果未知、回读失败、部分成功按不同状态处理。
6. **页面零脚本默认**：业务意图进入 `rule.json`、标准动作和 SPARK data；`script.js` 仅保留四文件契约。新增页面脚本必须先证明公共能力和数据合同都无法承接。

`owner / receipt` 不是额外数据层，也不是页面可分别消费的两份真源。二者已固化在
SPARK data 的 DataView 及其保存/查询适配中：

- **owner** 是 DataView 内部已经绑定的资源执行适配，页面不能绕过 DataView 另调 owner；
- **receipt** 是 DataView 内部一次查询/保存/命令结果的接纳证据，页面不能把它持有成第二份业务状态；
- 对页面而言，数据链只到 `PageRuntime -> DataSet -> DataView`；
- 未知结果时 receipt 仍指向原请求捕获，用于核验，不改变 owner 或制造自动重发。

最大断点不在基础数据结构，而在**跨来源终态与正式服务证据**：

- 数据库保存 owner 无法可靠获得所有原请求的权威终态时，unknown 必须保留，不能自动重发。
- 工具、场景、数据库记录和业务数据分别持久化，不存在跨来源事务。
- 本地测试能证明控制路径，不能替代正式菜单、文件读取、权限回包与持久结果。

## 2. 项目分层与责任

### 2.1 分层图

```mermaid
flowchart BT
  utils["spark-utils<br/>HTTP / Logger / SSOT"]
  json["spark-json-document<br/>JSON / Schema / tree"]
  data["spark-data<br/>DataSet / DataTable / DataView"]
  pm["spark-project-model<br/>Blueprint / PageTool / Scenario / PageRuntime"]
  comp["spark-component<br/>Renderer / fields / binding / permission consumption"]
  app["spark-app<br/>bootstrap / router / tabs / runtime pool"]
  platform["src/platform-adapters<br/>session / platform / resource adapters"]
  ai["spark-ai<br/>Agent / ClassModel / workflow"]
  host["src 应用宿主<br/>auth / navigation / adapters / domain pages"]

  json --> utils
  data --> utils
  pm --> data
  pm --> utils
  comp --> data
  comp --> json
  comp --> pm
  comp --> utils
  ai --> json
  ai --> utils
  app --> ai
  app --> comp
  app --> data
  app --> json
  app --> pm
  app --> utils
  host --> app
  host --> comp
  host --> data
  host --> pm
  host --> platform
  host --> ai
  platform --> utils
```

### 2.2 包职责

| 层 | 主要职责 | 禁止越界 |
|---|---|---|
| `spark-utils` | HTTP、日志、环境无关类型、导航/权限/蓝图字面量 SSOT | 不承载 DataView 或业务页面语义 |
| `spark-json-document` | JSON 值、路径、Schema、树编辑 | 不做页面查询、权限或保存 |
| `spark-data` | DataSet/DataTable/DataView、关系/级联、编辑/取消/保存、权限快照 | 不依赖页面、Vue 或特定业务模型 |
| `spark-project-model` | 蓝图、PageTool、ScenarioViewConfig、PageRuntime | 不持有运行 DataSet 数据真源 |
| `spark-component` | 组件注册、容器/字段、SparkPageRenderer、绑定和权限消费 | 不自行查询、保存或复制权限凭据 |
| `spark-app` | 启动、DynamicRouter、RuntimeNavigation、标签页、插件 | 不解释具体业务模型 |
| `src/platform-adapters` | 应用请求身份、系统/用户场景装配、资源 owner、命令绑定 | 只连接正式 owner，不另建数据链 |
| `src/views` | 页面语义、`rule.json` 布局、必要窄业务宿主 | 不持页面 rows/草稿/权限真源，不拼 HTTP，不默认编写页面脚本 |
| `spark-ai` | Agent、ClassModel、工具循环、Agent Workflow | 不替代源码/真实服务事实 |

## 3. 身份模型

身份不得因名称相同而互换。

| 身份 | 典型来源 | 作用 |
|---|---|---|
| 企业 / 应用 `projectId` | 会话与应用选择 | 请求 scope、目录与资源归属 |
| 导航节点 `nodeId` | RuntimeNavigation | 唯一运行菜单节点 |
| 工具 `pageId` | 蓝图工具目标 | `rule/script/style` 的工具身份 |
| 场景 `scenarioId` | 导航参数、pagedata root | 数据空间 ID / DataSet 身份 |
| 内部表键 `tableName` | pagedata `tables` key | 场景内部 DataTable key |
| 正式模型名 `modelName` | `modelBinding.modelName` | 页面绑定与正式模型解析 |
| 视图 `viewId` | pagedata `views` | DataView 命名身份 |
| 运行实例 `instanceId` | PageRuntime | 单次调用生命周期 |
| 数据行主键 | 原查询上下文 | 行编辑、权限和保存范围 |
| 文件快照版本 | 历史文件名 / 发布元数据 | 发布与恢复，不是导航节点身份 |

页面完整绑定为：

```text
scenarioId@modelName@viewId
```

只有明确声明 `mainScenarioId` 时，才允许局部：

```text
modelName@viewId
```

导航不应携带文件缓存版本。文件版本由读取适配独立比较，发布指针仅用于设计/发布和历史快照。

## 4. 页面运行链

```mermaid
sequenceDiagram
  participant Browser as 浏览器
  participant Host as src/main.ts
  participant Nav as RuntimeNavigation
  participant Pool as PageRuntimePool
  participant Runtime as PageRuntime
  participant Tool as PageTool
  participant Scene as Scenario loader
  participant Renderer as SparkPageRenderer

  Browser->>Host: 启动 / 当前会话
  Host->>Nav: 读取蓝图 + 授权证据
  Nav->>Pool: 注册 config-page 路由与工具/场景身份
  Pool->>Runtime: 按 projectId/nodeId/pageId/scenario/query 建实例
  Runtime->>Tool: 读取 rule.json/script.js/style.css
  Runtime->>Scene: 逐场景读取 pagedata.json
  Scene->>Scene: 校验场景身份并装配 DataSet
  Runtime->>Renderer: 提供独立 pageRuntime + routeSnapshot
  Renderer->>Renderer: 绑定组件、标准动作、样式与自动查询
```

### 4.1 PageRuntimePool

实例键包括：

- `projectId`
- `nodeId`
- `pageId`
- `blueprintScenarioId`
- 规范化 query
- hash

同键复用实例；工具、场景或身份改变时不借用旧实例。非程序化页面每次加载与宿主命令调用前还会重核导航绑定。

### 4.2 运行文件读取

工具三文件分别通过 `ProjectToolFile` DataView 读取，运行时再从返回文本装入 PageTool。场景 `pagedata.json` 通过场景文件 gateway 读取。

当前缓存策略：

1. 每个文件始终先请求 `lastModifiedTime`。
2. 当前企业/用户/应用范围内版本相同则使用缓存文本。
3. 版本改变则读取正文并立即更新该文件缓存。
4. 四个文件互不等待；任一请求最终失败，本次页面装配失败。
5. 运行身份失效时，迟到响应不得写缓存。

这不是四文件原子快照。它是**逐文件校验 + 本次完整装配**。

### 4.3 文件缓存的风险边界

`lastModifiedTime` 当前作为版本号；它不是内容哈希，也不是服务端条件读取 token。如果两个不同版本共享同一毫秒时间戳，缓存无法发现内容变化。正式服务提供文件 ETag/内容 hash 前，该风险只能通过后端合同强化或只读对比解决。

## 5. 场景与正式模型装配

```mermaid
flowchart LR
  Pagedata["pagedata.json<br/>table key / views / relations / cascades"] --> Check["ScenarioViewConfig<br/>identity + schema validation"]
  Check --> Metadata["低代码元数据查询<br/>space / model / relations"]
  Metadata --> Assemble["LowcodeDataSpaceAssembler"]
  Pagedata --> Assemble
  Assemble --> FileOwner["file executors"]
  Assemble --> CommandOwner["command bindings"]
  Assemble --> Projection["read-only projections"]
  Assemble --> DataSet["独立 DataSet"]
  DataSet --> Table["DataTable / columns / resource"]
  Table --> View["命名 DataView"]
```

关键规则：

- pagedata 持有场景内表键、正式模型绑定、命名视图、资源关系、视图级联和查询配置。
- 正式模型字段、主键、资源身份来自数据库元数据；pagedata 不能替换模型真源。
- file / command / logical-view 必须有宿主显式 owner 或 projection binding，缺失即装配失败。
- 原生 `resourceRelations` 以 pagedata 为准；旧后端关系转换只属于兼容路径。
- 模型关系描述稳定结构；`viewCascades` 描述运行期值/选项联动，二者不得自动互推。
- `DataSet.toJson()` 只帮助理解结构，不构成数据空间持久化合同。

## 6. 查询链

```mermaid
flowchart LR
  Component["标准组件 / 页面命令"] --> Binding["dataViewKey + dataMember + dataField"]
  Binding --> Resolve["PageRuntime.resolveView"]
  Resolve --> View["DataView"]
  View --> Query["DataViewQueryExecutor"]
  Query --> Context["DataSpaceQueryContext<br/>identity / rows / permissions / proof"]
  Context --> Accept["validate + stale / ownership checks"]
  Accept --> State["DataView rows / columns / total / selection / request state"]
```

查询 owner 返回的不只是行：

- 查询身份与本次参数
- 正式行键
- 字段级读写、动作权限、必填/隐藏/脱敏事实
- 分页、排序、树、聚合等结果特征
- 保存所需的私有上下文与回执接纳能力

DataView 在发布结果前核对：

- 请求 scope 与运行实例代次
- 目标视图与结果身份
- 分页/主键/权限响应是否完整
- 旧请求是否被新查询、编辑或实例销毁替代

页面脚本不是查询消费层。标准字段、表格、工具栏与动作通过
`dataViewKey/dataMember/dataField` 直接解析 DataView；宿主命令只在标准动作不能表达的领域调用上建立窄桥。

## 7. 写入链

```mermaid
flowchart LR
  Edit["字段编辑 / 行动作"] --> Overlay["DataView editing overlay"]
  Overlay --> Apply["applyEditingRows / dirty tracking"]
  Apply --> DS["DataSet.saveChanges / saveChangesInPhases"]
  DS --> Owner["按视图 owner 分组"]
  Owner --> Db["database owner"]
  Owner --> File["file resource owner"]
  Owner --> Command["command owner"]
  Db --> Receipt["逐视图 receipt"]
  File --> Receipt
  Command --> Receipt
  Receipt --> Accept["接纳 / partial / not-applied / unknown"]
  Accept --> ViewState["更新基线、保留新编辑或等待原捕获核验"]
```

### 7.1 普通保存

`DataSet.saveChanges()`：

1. 可先由 `prepareSaveJournal()` 同步预留 batch，并固定目标视图、原生 ID、selector、配置和原捕获结果。
2. 解析本次目标视图；显式 prepared batch 在派发时只使用准备时捕获的 ID，准备后出现的新 dirty row 不并入原批。
3. 做查询/字段/引用预检；异步预检和派发仍在执行时，owner 不允许 cancel/abandon。
4. 应用编辑覆盖到 dirty tracking，并在真正派发前绑定 pending signature。
5. 由 `DataView.saveQueryViews` 按 owner 执行。
6. 接纳逐视图回执，更新正式基线；原捕获已结算后到达的晚编辑作为独立草稿保留。

### 7.2 分阶段保存

`saveChangesInPhases()` 只提供**顺序与停止语义**，不提供跨来源事务。前阶段完成后才进入下一阶段；任一阶段失败或原捕获 dirty/unknown 未解除时停止。`prepareSaveJournalPhases()` 可先固定各阶段计划，phase dirty 判断与实际派发共用同一原 ID 范围；批次替换、显式 abandon 或 settle 必须同时重置 phase cursor。

### 7.3 unknown 结果

数据库 owner 无权威原请求终态时，`DataSpaceRuntimeApi.save` 会将原 batch 标记为 unconfirmed 并抛出不可重放错误。后续调用：

- 只允许沿原 owner 核验原捕获；
- DataSet journal 只验证当前 batch 记录的视图、原生 ID、原 failure 对应的 capture，不接管同 DataSet 其他保存；
- 不自动重发；
- 不把“当前查询查不到”推断为未生效；
- 原捕获之外的新编辑不混入恢复；
- 文件 owner 仍须沿各自 attempt/capture 核验。

### 7.4 取消

- 未应用编辑覆盖：`discardEditingRows`
- 已暂存脏行：`discardPendingChanges`
- unknown 提交：只核验原 owner；明确 abandon 前必须先释放原来源 capture，且不等于撤销服务端写入
- 已结算 not-applied：可仅释放 exact original draft；晚编辑使 draft signature 变化时，保留为下一独立保存
- 刷新：存在编辑、pending 或 unknown 时拒绝覆盖当前状态

## 8. 当前已纠正的历史缺口

以下旧结论不再作为现状：

| 旧说法 | 当前源码事实 |
|---|---|
| FieldCheckTag 没有 `dataViewKey` | 由 `SparkFieldSemanticProps` 继承标准字段合同，读写走 `useBasicFieldState` |
| FieldMention 直接写宿主行 | 正文与 `writebackField` 经 `handleControlledChange/writeField` 走同一字段权限链 |
| DisplayPagination 不消费 DataView | 支持显式/继承 DataView，读取 total/page/pageSize，并调用 `setPage/setPageSize` |
| 运行导航携带文件 VersionId | 导航只携带 project/page/scenario；文件版本由读取适配独立比较 |
| package 测试必须依赖 dist | `spark-app` Vitest 已将 workspace 包 alias 到源码，构建产物不是测试依赖 |
| consumer ledger 会扫描 dist | 生成器已排除 `dist/node_modules/target/.git`，构建前后输出稳定 |
| 前端存在角色授权模型 | 当前 `src` 无 `roles` / `SUPER_ADMIN` / `isLowcodePlatformAdministrator` |

## 9. 当前断点清单

| 优先级 | 断点 | 当前源码事实 | 风险 | 解除条件 |
|---|---|---|---|---|
| 公共链已入库，待实服 | 普通 CRUD 原请求与核验重试 | `355e3f701` 将原批次结算与后置读取分别返回。字典在 `76aa924ab` 接入原 DataSet，首次原键读取失败后可再次只读核验同一批次 | 服务端原请求权威终态仍待核，业务入口须验证实际写入和独立重开 | 正式回执丢失时只核验原批次、原键及原提交字段，分别核写入次数、结算和独立重开。 [公共结果](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-02.md#report-receipt-directory-readback-20261127) [字典对照](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-02.md#aw03-dictionary-checkout-20261128) |
| 部分实服验证 | 正式导航与授权菜单 | [2026-11-22 实施台账](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-12.md#smartbid-d849-publication-20261122)记录 D849 有 28 个蓝图节点（根 + 6 模块 + 21 能力），Page04–11、13、15–19 共 14 套工具完成发布回读。Page12、14 的父节点新增权限仍是该次验收的阻断点 | 已发布工具的授权入口、业务命令和持久结果仍需逐项验收 | 缺入口的页面先取得正式父节点许可。逐页核对 `nodeId/pageId/scenarioId`、发布 proof、独立重开及业务回执 |
| 源码修复，正式发布只读复验 | 已发布工具文件读取 | ProjectToolFile 声明视图和显式文件操作视图按各自目标首次绑定。D849 的 17 个授权节点均取得 READY，浏览器可挂载 16 个，Page05 缺资料历史视图 | Page05 补齐视图后仍需生产资料宿主及原件读取合同 | 核配置与宿主后复验 Page05，按获准对象验工作台真实写入及各页业务消费。 [Page05](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-03.md#d849-page05-authority-host-and-original-20261125) |
| 已入库，待实服 | 认证代际和迟到 401 | `85018c0a6` 已让请求持有原认证和应用范围，实际派发前复核归属。收到 401 后，仅当该次派发仍归当前会话和应用时才清除会话 | 实服主动撤权、同人重新登录和跨应用切换仍需在实际网关验证 | 按原请求核续期前后是否派发、迟到 401 是否影响后继会话，以及文件原回执归属。 [会话问题与验收](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-02.md#platform-session-generation-20261125) |
| 公共批次已入库，待真实消费者验收 | 混合 owner 分阶段恢复 | `da9f40a60` 按原 DataSet 批次和 DataView 实际派发证明分别结算。未派发文件保留原草稿，核验已派发项后仍可续办原阶段 | 数据库、文件和命令各有回执，跨来源业务须逐阶段独立确认 | 对真实消费者验证原阶段部分确认、后续文件续办与迟到结果归属。每个 owner 分别核其正式回执、按键回读及独立重开。 [并发证据](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-02.md#save-journal-concurrent-settlement-20261125) [实际回归](../../packages/spark-data/src/tests/crud/validation/query-save-validation.test.ts#L634) |
| 发布预检已入库，固定场景待服务承接 | 四文件整组证明与固定场景 | `3c34f6128` 已在首笔发布写入前检查嵌套绑定及命名视图。Plan v1 对不可保真的查询上限和级联条件也已接入生成和发布预检。第二版仍需可稳定定位的原 Plan | 工作 Plan 变动时，旧发布的独立重开仍缺原件保证。条件切换及原请求终态待服务确认 | 取得不可变 Plan 定位、条件指针切换及原请求终态，按新旧版本分别冷开并验证场景消费。 [预检证据](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-01.md#aw05-structured-candidate-view-binding) [两版发布对照](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-02.md#d849-publication-scenario-proof-20261125) |
| 已推送，待实服 | 工作文件修改时间碰撞 | 工作工具和动态工作 `pagedata.json` 已移除只按修改时间命中的正文缓存。编号快照按原文件名直取字节 | 改前的隔离对照可以把旧工作脚本写成新快照。多文件并发变化与条件发布仍待服务确认 | 验工作文件重开、原文件冲突、发布快照原件及独立重开。 [缓存对照](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-02.md#publication-reopen-file-cache-20261125) |
| P1 | 系统场景/动态场景双来源 | 仓内系统场景与动态应用场景读取路径不同，但共享装配器 | 装配语义一致性依赖宿主适配 | 保持单一 `loadScenarioDataSet`，为系统/动态来源建立契约测试 |
| P1 | 设计、运行、预览仍是不同生命周期 | 正式运行读已保存文件；预览可由临时定义装配；设计器持有额外草稿 owner | 预览结果、已保存结果与工作草稿可能混淆 | 每次结果携带 source revision / generation / saved-or-preview 标记 |
| 已关闭 | `PageContentLoader` 公共旁路 | 全仓无生产/包外消费者，正式读取由 PageRuntimePool publication proof 链承接 | 已删除类、专属缓存测试与文档；PageFileReadCommand/PageFileReader 保留在 page-file 真源 | 回归类型检查与运行路由测试 |
| P2 | immediate CRUD 面仍保留在包内 | `batchCreateRecords`/`importData` 等存在，`src` 未发现直接消费 | 未来业务可能绕过 DataSet 变更/回执链 | 只允许工具/迁移 API 明确调用；正式业务新增先走 DataView/DataSet |
| P2 | 服务专项闭环仍缺 | 逻辑视图 SaveView、部分设计 URL、物理预览身份、聚合迁移、PDF/审批/SmartBid 部分页面 | 测试 mock 不能证明服务能力 | 按资源逐个取得正式请求、真实回执、精确回读和下游消费 |

## 10. 建议方案

### 10.0 标准业务页面开发流程

业务页以“业务语义闭环”为交付单位，不以组件或按钮数量计数。固定顺序如下：

1. **核完整业务语义**：确定调用方、输入、前置条件、读取/修改范围、可见输出、持久结果、下游消费者、取消及异常。
2. **策划数据合同**：先确定 DataSet、DataTable、columns、多个命名 DataView、参数、关系、级联、字段权限和命令回执。
3. **查 ClassModel**：沿目录、概要、成员和指南确认标准组件、属性、事件、动作与子节点；源码变更后先正式生成。
4. **补公共能力**：若标准组件或动作缺项，优先扩展公共框架。业务页面不得用专用脚本复制一套查询、权限、结果或保存器。
5. **配置页面四文件**：
   - `rule.json`：结构、标准字段、DataView 绑定、工具栏及声明式动作；
   - `script.js`：默认空，仅保留公共能力无法承接的窄业务编排；
   - `style.css`：本运行实例样式；
   - 共享 `pagedata.json`：正式模型绑定、视图、关系、级联、文件/命令资源。
6. **接 PageRuntime 原 owner**：查询、编辑、取消、保存、文件和命令使用当前实例；不得拼 HTTP 或从 route 猜数据身份。
7. **验证行为与持久结果**：标准组件测试、DataView owner 测试、页面运行测试、发布 proof、冷重开、真实回读和下游消费分别证明。
8. **清理替代链**：删除旧脚本函数、临时数组、页面 owner、兼容分支和过程产物；同一业务只保留一种查询、编辑、取消和保存入口。

标准声明式动作至少覆盖：

| 动作 | 公共职责 |
|---|---|
| `refresh` / `clear-rows` | 当前 DataView 的只读刷新与结果清理 |
| `submit-current-form` / `save-dataset` | 当前表单或明确视图集合的 SPARK data 保存 |
| `discard-changes` | 当前行或全部视图的编辑/脏状态取消 |
| `host-command` | 调用本次 PageRuntime 的窄宿主命令，解析 route/row/JSON/prompt 输入，并核 `assertCurrent` |
| host result projection | 将原命令结果投影到独立结果 DataView 或 Alert；不生成业务旁路 |

页面必须能通过配置回答五个问题：绑定什么 DataView、由什么动作触发、输入从哪里取、结果到哪里显示、未知/失败怎样保持。任一答案需要页面脚本保存状态时，先判断是公共框架缺口还是数据合同缺口，不先补脚本。
owner 与 receipt 不进入这五个页面问题；它们由 DataView 的内部查询/保存责任承接。

### 10.1 基础合同的缺口

1. **原请求终态合同**
   - 为数据库与命令 owner 增加统一 requestKey/terminal API。
   - 收敛 `accepted / applied / not-applied / unknown` 四态。
   - unknown 恢复只接受与原 requestKey、context、ids 匹配的结果。

2. **四文件读取合同**
   - 每个文件返回 `ETag/hash + text + sourceRevision`。
   - 缓存键继续包含 enterprise/user/application/path/file。
   - 页面调用记录四文件的组成版本；但不把导航变成版本存储器。

3. **混合来源提交合同**
   - 统一 phase receipt 结构。
   - 每阶段保留视图集合、执行顺序、原回执、后续变更。
   - UI 只暴露当前可做动作：重核、放弃草稿、继续下一阶段。

### 10.2 页面样板的验证范围

选择一个完整页面验证：

```text
授权菜单进入
-> 三工具文件 + 共享场景读取
-> 正式 DataView 查询
-> 标准组件绑定
-> 一次业务操作
-> 原回执或 unknown
-> 独立实例重开
-> 下游视图精确读回
```

验收同时确认：

- 当前文件版本集合
- 正式 query context
- 字段权限与操作权限
- 目标行主键
- 提交结果
- 冷重开
- 下游读取

### 10.3 旧入口保留条件

1. `PageContentLoader` 已确认无生产/包外消费者并移除；后续只允许 PageRuntimePool 消费 PageFileReader。
2. 若无，先标 deprecate、下个主版本删除。
3. 限制 `immediate` / batch CRUD 只在明确命令或工具域使用。
4. 统一所有标准组件的 `dataViewKey/dataMember/dataField` ClassModel 与运行消费。
5. 删除不再成立的旧文档断点，避免历史台账反向证明当前状态。

## 11. 断点与交付责任

按[04-03 页面动作、回传与退出](../../notes/plan-tree/04-03-actions.md)核原操作终态与恢复，按[04-01 页面设计、预览与发布](../../notes/plan-tree/04-01-design.md)核配置页发布和独立重开，按[05-01 组件能力与实例隔离](../../notes/plan-tree/05-01-catalog.md)核组件消费。[标书应用项目](../../notes/plan-tree/03-05-05-smartbid.md)接收各页面的实际交付与下游证据。以下矩阵按业务条件查断点。

## 12. 验收矩阵

| 用例 | 必须证明 |
|---|---|
| 授权菜单进入 | 后端菜单含 nodeId；工具/场景身份与导航投影一致 |
| 四文件读取 | 每文件版本、内容来源和运行实例记录清晰 |
| 场景装配 | modelId/modelName 唯一，字段/关系/视图完整 |
| 读取 | 当前 query context、分页/排序/树/权限结果正确 |
| 编辑 | editing overlay、dirty、取消、切换目标隔离 |
| 保存确认 | 明确 receipt 与原 request 对齐；逐 owner 结果可解释 |
| unknown | 旧结果只读核验，不重发；后续编辑不污染原捕获 |
| 重开 | 新实例读取同一正式目标与已保存结果 |
| 下游消费 | 另一 DataView/页面按主键读取相同业务结果 |
| 失败 | 超时/拒绝/部分成功/回读失败分别保留状态与可用动作 |

## 13. 重复逻辑审计与收敛边界

源码复核后的结论是：相似代码不等于重复链路。能合并的对象必须满足相同身份、相同 owner、相同接纳语义和相同恢复语义；只要 proof 来源或业务终态不同，就应保留独立领域实现。

### 13.1 已关闭的同义重复链

| 批次 | 收敛事实 | 继续保留的领域边界 |
|---|---|---|
| 2026-11-23 | workflow 撤回资格、action 目标行、Runtime Plan filter、formal owner binding、save recovery evidence、scoped runtime read、file mutation unknown、snapshot filename codec 已各自收敛到单一实现 | working file / repository scenario / publication receipt 仍分别拥有 owner、proof 与 unknown 恢复 |
| 2026-11-24 | FileResource 的 create/update 派发、pending verification 与 readback 共享；蓝图叶子删除共享确认 readback/finalize；workflow copy/operation 共享模型与字段 proof view 装载；编码分类/顺序号共享节点规则原子更新 | create 的缺席前提、update 的 exact baseline、delete、workflow 节点规则及目录身份仍由各自入口校验 |
| 2026-11-24 第三轮 | 工作文件 save/verify 与 reload/discard 只调用同一 DataView owner；Agent workflow 目录 refresh、文件行 proof 与 Definition open/publish 统一到文件 owner；蓝图纯创建批次首发/重试共享授权派发与 receipt transition；DataView receipt 支持保留原提交后到达的编辑 overlay | first-publish 只接纳精确 definition 文件 404；history/compensation 仍独立；蓝图混合更新/blocked/partial 及 workflow 值 signature 不并入公共 helper |
| 2026-11-24 第四轮 | PageTool create/compensate/delete 共享“settle original attempt → refresh → 当前行定位”；formal save success 只由 receipt reader 校验一次；workflow 模型目录 save/remove 共享已确认保存后的 refresh 尾链 | PageTool create/compensate/delete 的 byte eligibility 和目录清空 proof 分开；formal 非零码、warning/unknown、workflow 权限及 staging 仍由原 owner 语义处理 |
| 2026-11-24 第五轮 | Dataset Plan 发布读取改用一次性只读 FileResource DataView；PDF upload/init/recover 会话、Data Recovery restore/undo/verify 会话分别归回 SPARK Data owner；五个 workflow 弹窗共享请求/节点 scope guard；删除 Page Design 未消费 options DataView | 文件选择器/clipboard/页面通知仍是 host/UI；PDF 与数据恢复 owner 分离；runtime bootstrap 仍保留其 manifest/proof；标准组件只消费命名 DataView |

完成判定不是“代码文本变少”，而是共享对象确实拥有同一 identity、owner、receipt 与 failure recovery。FileResource 回执必须在捕获 binding 仍存活时交付；workflow proof 的一次 load 必须继续从该次捕获的正式来源视图派生，后续命令轮次仍按原 `WorkflowExecutionPass` 的正式值 signature 校验，不把同值 DataView 实例身份伪装成持久业务身份；编码节点选择只合并草稿 checkpoint，不合并目录保存。

### 13.2 当前审计结论

本轮深度复核未发现可安全合并的第五条链路。后续审计继续按下面条件准入：

1. 调用同一 owner，不只是同一 transport 或相同组件；
2. proof 由同一正式查询、文件或 receipt 产生；
3. unknown/not-applied/readback-failure 的恢复动作完全相同；
4. 有生产调用方和独立测试证明当前语义，合并后仍保留 stale-scope 与 cleanup 证据；
5. 任一条件不成立时只记录为 false positive，不为了复用抽象化业务终态。

### 13.3 相似但不能合并的链路

| 链路 | 必须保留分开处理的原因 |
|---|---|
| DataView unknown-save 与 command adapter | DataView 保存公共捕获/接纳状态；command adapter 只提供 immutable request proof 与 submit/verify transport |
| 草稿恢复、递交恢复、Agent route recovery | 分别以内容摘要/版本、尝试事件、工具调用与回传证据为 proof，终态语义不同 |
| lowcode 定义会话 | 保存目标是正式定义资源与批次变更，不是普通业务记录编辑 |
| PDF recovery journal | 它是持久化指针/租约记录，不是 DataView command receipt |
| SmartBid guide/verification readers | 原指南、当前指南、候选验证和原实发结果的身份、权限与用途不同 |
| SSE/ClassModel 基础设施 | 已经是 spark-ai/src 应用公共设施；不要因某业务 route 再复制一套 tool loop 或 subscriber registry |
| 数据库表与视图注册 | 表注册要求 catalog/ack 与字段完成 proof；view 注册不能借用表注册结果 |
| runtime navigation 与 editor tree | 授权导航和编辑器记录的 owner、权限过滤与投影用途不同 |
| FileSource verify 与 equivalent-write retry | 前者只读核验；后者是用户显式补偿写，同 target/baseline/text 后才允许 |

### 13.4 重复逻辑的审查方法

1. 先从控制路径确认 identity、owner、permission 与 proof 相同。
2. 再定位 shared state、receipt 与 unknown recovery 的唯一 owner。
3. 按 caller policy 保留缺席/冲突/权限差异，抽取共同控制流。
4. 用 late-binding、stale-scope、readback failure、partial apply 与 cleanup 反例验证。
5. 不合并领域 recovery，也不把 owner/receipt 从 DataView 内部重新拉到页面。

## 14. 当前结论

项目底座的核心方向已经成立：

- 运行实例隔离清楚；
- DataSet/DataView 是统一数据接触面；
- 四文件与场景配置分层已明确；
- 标准组件的数据链已显著补齐；
- unknown、部分成功和跨来源阶段已经有公共保护。

下一阶段真正需要解决的不是再建一套框架，而是：

1. 补齐原请求权威终态；
2. 让文件/场景集合版本可证明；
3. 用一个完整授权页面闭环证明正式服务；
4. 再推广到其余页面和专题。
