# spark-project-model

本包与 `spark-app` 对应同一应用领域。这里定义项目蓝图、页面工具、场景配置和单次页面运行实例的数据模型与生命周期。`spark-app` 消费这些模型，负责应用启动、导航、路由和实例池。应用宿主负责提供认证上下文与存储适配，业务数据的查询和写入统一由 SPARK Data 承接。

`ProjectBlueprint` = 设计 + 编辑会话根 class。模型 = class + API（事件）；谁 `new` 谁负责生命周期。

## 出口

| 包路径 | 内容 |
|---|---|
| `@spark-appworks/spark-project-model` | ProjectBlueprint、ProjectWorkspace、正式蓝图 DTO、PageTool、PageRuntime、ScenarioViewConfig/ScenarioViewFile、version/reference 类型 |

## 目录

```text
src/
  index.ts          唯一公开入口
  project/          ProjectBlueprint、ProjectBlueprintDesign、ProjectSession、ProjectWorkspace
  blueprint/        ProjectBlueprintNode、节点类型、树投影/查找/规范化、蓝图编辑草稿
  page/             PageTool 三文件及其内容模型、PageRuntime
  scenario/         ScenarioViewConfig、ScenarioViewFile
  io/               HTTP、blueprint/page-file/reference 远端 client
```

## 三消费层

| 层 | 创建 |
|---|---|
| spark-app 运行态 | `PageTool` + `new PageRuntime({ tool, scenarioIds, loadScenario, ... })` |
| 蓝图 / AI | `new ProjectWorkspace` 或 APP `getAppProjectWorkspace(scope)` |
| 纯内存 | `new ProjectBlueprint({ projectId })` |

每次 `loadScenario` 应返回新建的运行 DataSet。首次装配、按需加载和重载均由 PageRuntime 按对象身份确认独占，再通过同步的 `bindScenarioGuard(dataSet, generation)` 绑定当次宿主查询守卫。若两个调用收到同一对象，后者拒绝接收，不更改原绑定，也不销毁原对象。不同应用可使用相同场景、视图和行键，选择、草稿与释放各归本次调用。

存储真源：lowcode 蓝图记录、工具三文件（rule.json / script.js / style.css）与独立场景视图文件（SysForm/<scenarioId>/pagedata.json）。

蓝图正式节点种类统一为 `module/page/embedded/service/content`，使用 `spark-utils` 唯一种类表。编辑草稿允许 `unknown` 诊断；`completeProjectPlanning` 拒绝缺失或非正式种类，不按路径、层级或 children 猜测。

蓝图重载按节点 ID 复用节点实例，页面工具 ID 不决定节点身份。两个节点指向同一工具时，策划投影分别保留它们及各自的场景绑定。

`ScenarioViewConfig` 按现有完整 `DataViewFieldProjection` 合同校验场景投影：字段标识、来源、字段引用、字符串值、布尔值、非负整数排序/分组和排序方向均须有效；未知字段类型保留原字符串，不猜测。配置中的 false、0 和空字符串原样保留。无效配置在更换内容或编辑历史前拒绝；正式模型字段是否存在仍由运行装配核对。

`ProjectWorkspace` 的 `loadScenarioViews({ scenarioId })` / `getScenarioViews(scenarioId)` 持有单场景共享的 `ScenarioViewFile`，独立于页面文件和运行 DataSet。这些是数据层内部的文件管理能力；数据空间设计经`ScenarioDefinitionResource`接入正式元数据DataView/DataSet，业务不直接调用文件owner进行编辑、取消或保存。现行AI场景文件直改/交付仍是待迁移差距，不能用作新业务范例。场景 gateway 提供文本读写与请求层生成的不透明代次，缺少能力明确失败；缓存和并发装载按明确场景共享，身份变化拒绝旧响应，未保存编辑阻止重载。

`saveScenarioViews({ scenarioId })` 比较远端原文与文件唯一的 `savedText` 基线，提交捕获的文本并回读一致后才标记保存。等待期间的新编辑保留；并发保存、远端冲突或回读不一致明确失败。该检查没有后端 CAS，不承诺原子保护，也不把失败当作后端写入已撤销。宿主网关已接到 `designfile / <appId>/SysForm/<scenarioId>/pagedata.json`；应用必须与当前请求匹配，租户目录和授权沿用现有后端规则。场景配置按明确 scenarioId 消费；页面工具不持有 DataSet 或场景编辑历史。

工具文件查询、编辑、取消、历史和保存沿正式 `ProjectToolFile` FileResource DataView/DataSet；通用回执、冲突与 unknown attempt 由 spark-data 承接，PageTool 只在已确认且本地内容未变化时接收投影通知。工作文件与历史快照由应用层存储适配连接；发布运行由 PageRuntimePool 按 manifest proof 整组读取，缺少组成段失败关闭。当前应用启动由 `src/main.ts` 注入 `readLowcodePageFiles`，不再额外维护页面文件 loader/cache。场景配置保存不能走工具目录。

采纳蓝图候选时，`captureBlueprintReceipt` 绑定项目、原 DataView 和全部命令。新增、修改、移动与排序由原工作区提交一次。`observe` 接收首次结果，失联后 `verify` 只查原批。按 `BlueprintSaveReceipt.state` 处理两类明确结论。

- `confirmed` 分别返回新增与更新键，仍需独立核对节点、整树和工具消息。
- `not-applied` 只返回原批未应用的节点。宿主用 `discardRejectedDraft` 撤销原视图同批且未变的暂存，后来编辑须保留并交回人工审查。禁止借核验重新派发。

原批仍未知时不通知上述任一结论。节点现值、待处理轮次消失、另一次同值保存均不能补出原回执。

正式蓝图数据为 nodeId/parentNodeId/projectId/kind/capability/navigation?/dataSpace?/prototype?/source，children 只是树投影。源 VersionId 的 rule/script/style 表示发布引用，裸文件表示工作内容。

`PageRuntime` 持有一次调用的 instanceId、scenarioIds 和可选 mainScenarioId；多个调用可使用同一 PageTool，但不能共享运行 DataSet。新视图绑定使用`scenarioId@modelName@viewId`，模型名称按正式modelBinding.modelName解析，不以内部表键替代；局部`modelName@viewId`必须有明确主场景。装载期间销毁会清理迟到数据，脚本上下文与回执受代次和销毁边界约束。

`SparkNodeTree.collectDataViewKeys()` 与 `PageRuntime.materialize()` 共用正式配置位置的绑定遍历，覆盖普通子组件、结构化头尾/工具栏/过滤区/行动作，以及选项和图数据源。`materialize()` 在调用内副本展开局部键并校验目标视图，不修改工具原文，也不将静态选项或业务对象中的同名字段解释为绑定。开发预览从工具文件 DataView 的当前编辑覆盖收集场景，按同一运行合同装配；预览开关属于编辑工作区的本地输入 DataView，不参加工具文件及业务数据保存。
