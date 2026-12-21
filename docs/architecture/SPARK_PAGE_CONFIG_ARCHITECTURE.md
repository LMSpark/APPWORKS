# spark-project-model 架构

本包承载项目设计、工具、场景文件和调用生命周期，不引入 Vue、Vue Router、Element Plus 或应用 service。主合同是 [MODEL-HIERARCHY.md](../../packages/spark-project-model/src/MODEL-HIERARCHY.md)，目录边界见 [STRUCTURE.md](../../packages/spark-project-model/src/STRUCTURE.md)。

## owner 分层

```text
ProjectWorkspace
 ├─ ProjectBlueprint
 │   ├─ ProjectBlueprintDesign: 节点索引 + 工具索引
 │   └─ ProjectSession: 选中、草稿、dirty
 └─ ScenarioViewFile: 单场景视图配置、基线、历史
PageTool: rule / script / style
PageRuntime: 一次工具调用 + 多个独立场景 DataSet
```

正式节点 DTO 包含 nodeId、parentNodeId、projectId、kind、capability，以及可选 navigation、dataSpace、prototype 和原 source。kind 为 module/page/embedded/service/content；unknown 只保留读入诊断，不能通过正式策划完成。树 children 是投影。

工具 pageId 与节点 nodeId 独立。PageTool 不继承节点，`project.openPageDesign(pageId)` 返回工具。工具投影 rule.json、script.js、style.css；正文和编辑覆盖由绑定的 ProjectToolFile DataView 持有，PageTool 不再建立文件草稿、历史或独立保存基线。toDefinition() 要求工具已加载，输出 pageId/rule/script/css，不含业务数据。

## 场景与调用

`ScenarioViewConfig` 校验单场景的表、模型绑定、视图、资源关系和值级联。正式模型及字段通过正式来源装配。动态场景文件位于 `SysForm/<scenarioId>/pagedata.json`，工具文件位于 `<appId>/<pageId>`。仓内系统场景根据[登记](../../config/pages/system-scenarios.json)按场景身份定位正文。开发态可保存正文并使用场景历史，构建态只读正文。未登记场景使用各自正式来源。`ProjectWorkspace` 提供底层场景文件管理。数据空间设计页通过 `ScenarioDefinitionResource` 接入元数据 DataSet，先由 `Base_DataSet` 的正式视图核实目标，再沿原 owner 读取。查询、编辑、取消和提交使用 DataView 和 DataSet。

`PageRuntime` 构造入口接收 tool 或系统页 pageId（二选一）、scenarioIds 和 loadScenario，可显式提供 mainScenarioId、instanceId 及延后装配的场景。load() 装配非延后场景并按需加载工具，拒绝共享 DataSet 和错误身份。已声明的延后场景按需装配。工具 `materialize()` 返回调用内定义并校验视图绑定。原生系统页由宿主提供运行会话，构造时拒绝 `loadTool`，读取 `tool` 或调用 `materialize()` 明确失败。resolveView 和 getDataSet 只解析本次调用的数据。

页面绑定格式为 `scenarioId@modelName@viewId`，各段分别是场景 ID、模型名称和视图 ID。正式模型按 modelBinding.modelName 定位，本地模型按自身 tableName 定位，重名拒绝。已有带 `#` 的三段配置仍可读取。局部格式要求明确主场景。dispose 释放本实例所有场景并作废旧代次。工具 reload 遇未保存业务编辑即拒绝，系统页由宿主重开完整会话。数据、脚本状态和组件 registry 按调用隔离。

宿主调用把场景共用条件放入 `scenarioInputs`，把只用于指定视图的条件放入 `viewInputs`。例如 `{"META@Records@default":{"active":false,"offset":0}}` 仅传给列表，详情视图沿用自己的配置。视图条件须用完整三段键，不能覆盖场景共用条件。两者都在调用创建时取得不可变快照。未声明的场景立即拒绝，缺少目标视图在装配该场景时失败，按需场景失败不影响已装配场景。路由不直接接收 `viewInputs`，宿主应先核对节点允许的参数来源和用途。查询输入不授予数据权限。

宿主可通过 `preparePageCall` 提供 `nodeInputs`。其中 `declarations` 按输入名声明 `type`、`required`、`nullable`、`fixed`、`defaultValue` 和目标 `viewKey`，`args` 只提交调用者可传的实参。固定值不允许重复传入，即使值相同也拒绝。未声明的实参拒绝。未传值时才使用声明的默认值，显式 null 需声明 nullable。字符串、数字、布尔、数组和对象分别验证，禁止隐式转换。下例由宿主依据节点和页面合同装配。

```json
{
  "declarations": {
    "mode": {"type":"string","fixed":"pending","viewKey":"WORK@Orders@list"},
    "expanded": {"type":"boolean","defaultValue":true}
  },
  "args": {"expanded":false}
}
```

列表查询接收 mode，Vue 页面通过 `runtime.call.pageInputs` 读取 expanded，配置页脚本通过 `$page.inputs.expanded` 读取同一只读快照。没有页面参数时 `$page.inputs` 返回冻结的空对象。脚本上下文中止、实例释放或重载后，旧脚本再次访问该属性会报 PAGE_RUNTIME_STALE。未指定视图的参数不进入查询。

配置页蓝图可以仅声明附加场景。个人入口核对完整目标及空 FormKey，发布清单的调用证明须明确 `mainScenarioId: null`。场景集合及 `scenarioInputs` 必须与节点声明一致。此时只允许完整视图键，例如 `EXTRA@Orders@default`，首个附加场景不会成为主场景。静态页没有任何场景，也不接受场景输入。发布证明和个人入口均不能代替数据查询授权。

相同页面由其他节点调用时使用各自声明和实例。已存在的业务入口仍需各自接入正式节点声明来源。

配置页标准按钮的 `host-command` 可在 `input` 或 `methodArgs` 中写 `{"$pageInput":"expanded"}`，取本次调用的只读页面参数。引用对象只允许这一个键。仅识别已提供的自有属性，显式 null、false、0 均原样传递。未提供的参数会中止派发，包括结果方法所需参数。`{"$route":"expanded"}` 仍独立读路由。声明 `{"$route":"source","parse":"json","optional":true}` 时，仅在键不存在时传入 undefined。已有值仍按 JSON 解析，空串、多值和损坏的 JSON 均不派发。JSON 文本 `null` 是显式值，不能当作缺键。同名路由值不能补缺。页面释放后，迟到结果不得继续调用结果方法或更新视图。

## IO、版本与保存

宿主提供 ProjectWorkspace 的蓝图与引用 gateway。工具文件查询和保存绑定至正式 ProjectToolFile FileResource DataView/DataSet。包不拥有服务器 URL 或认证策略。应用启动由 `src/main.ts` 直接注入 `readLowcodePageFiles`。发布运行由 PageRuntimePool 读取发布清单，核对工具及场景证明后才物化。

独立 Dataset 的第三版清单随发布快照保存各场景当次确认的 Plan 原文、SHA-256、`contentHash` 和正式模型执行证明。重开时从当前蓝图指向的发布快照取原文，并通过当前应用执行域读取正式空间和模型。业务查询仍由当次 DataView 按当前登录人的权限执行。第一版继续消费随清单保存的 pagedata，第二版继续核对原工作文件摘要。在途恢复沿用该次捕获的清单格式。

工作文件用裸文件名，快照为后端真实 `N__filename`。列表摘要含 version、fileName 和 lastModified。创建候选编号后必须上传并读回最终字节。正式运行按 `source.VersionId` 的 rule、script、style 和 manifest 四段读取并核整组发布证明，缺段拒绝。快照恢复写回工作内容，dirty 目标拒绝覆盖，发布引用由正式发布动作提交。

ScenarioViewFile 保存执行写前原文比较与写后字节回读。无后端 CAS，不声称原子并发保护；保存失败可能已经发生远端写入。

## 公共消费

```ts
import { ProjectBlueprint, ProjectWorkspace, PageTool, PageRuntime,
  ScenarioViewFile, ScenarioViewConfig }
  from '@spark-appworks/spark-project-model'
```

UI 通过 subscribe/read*Projection 消费项目状态；数据空间定义通过正式元数据DataView消费。blueprintDirty、工具 dirtyFiles、场景 isDirty 和运行业务 isDirty 各有明确归属，不能据此给业务页面另开保存入口。

当前 AI pageDesign 按目标场景加载正式元数据 DataView，按交付模式经 DataSet 捕获及提交场景定义。工具正文走绑定的 ProjectToolFile DataView，各自确认结果。 [现行接线](../spark-project-skills-to-appworks-ai-workflow-zh.md#现行接线) · [场景加载](../../src/services/page-design/page-design-ai-runner.ts) · [交付实现](../../src/services/page-design/page-design-inline-delivery.ts)

## 验证

```bash
pnpm --filter @spark-appworks/spark-project-model run typecheck
pnpm --filter @spark-appworks/spark-project-model run test:run
```

相关链路见 [DATAFLOW_ARCHITECTURE.md](DATAFLOW_ARCHITECTURE.md)。
