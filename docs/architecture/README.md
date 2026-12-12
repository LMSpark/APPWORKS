# 架构文档

AppWorks 新项目从[现行计划树](appworks-project-planning/project-governance-plan-tree.md)进入，目标、功能与数据链见[新策划资料包](appworks-project-planning/README.md)。

## 既有产品合同与实施依据

本节组织当前源码中的产品合同，领域细节从[模型层级](../../packages/spark-project-model/src/MODEL-HIERARCHY.md)进入。

- 既有功能需求与取证评审稿覆盖原 20 个业务包、跨层规则、验收用例及服务前置。 [AppWorks 架构与功能需求说明书](appworks-functional-requirements.md)
- [technical-architecture-guide.md](technical-architecture-guide.md)：五个代码层、治理关系、开发阶段和六个运行检查点。说法以本文为准。
- [源码落点](code-map/README.md)：按上述名称核对的类、函数和调用点。
- [code-placement.md](code-placement.md)：代码归属地图：新文件放哪、谁能依赖谁，以及对应的 `verify:placement` 门禁。
- [system-architecture.md](system-architecture.md)：系统定位、启动、包分层、路由与 AI。
- [project-architecture-audit.md](project-architecture-audit.md)：当前项目架构、四文件运行、数据链、断点与实施顺序。
- [SPARK_PAGE_CONFIG_ARCHITECTURE.md](SPARK_PAGE_CONFIG_ARCHITECTURE.md)：蓝图、页面工具、场景文件和运行实例。
- [数据空间主合同](DATAFLOW_ARCHITECTURE.md)：数据空间语义唯一入口；覆盖模型/视图、两类持久来源、元数据设计、query/save、值级联和未完成项。
- [数据空间实施台账](../../notes/data-space-retirement-ledger.md)：链路任务、依赖、当前断点和证据；属于执行记录，不替代主合同。
- [platform-application-routing.md](platform-application-routing.md)：平台、应用与路由边界。
- [PERMISSION_SYSTEM.md](PERMISSION_SYSTEM.md)：原查询上下文中的权限消费。

## 当前术语

| 对象 | owner 与职责 |
|---|---|
| ProjectBlueprint | 项目根，组合设计聚合与编辑会话 |
| ProjectBlueprintDesign | 正式节点索引与页面工具索引；树是投影 |
| ProjectSession | 选中节点、活动工具、草稿和 dirty 状态 |
| ProjectBlueprintNode | nodeId 身份的正式蓝图节点，kind 与 capability 表达领域语义 |
| PageTool | pageId 身份的可复用工具，只持 rule/script/style |
| ScenarioViewFile | scenarioId 身份的场景 pagedata 编辑、基线与撤销 owner |
| PageRuntime | instanceId 身份的一次调用，持工具与多个独立场景 DataSet |
| ProjectWorkspace | 蓝图、工具、场景和引用 IO 编排 |
| RuntimeNavigation | 后端授权事实与蓝图投影形成的应用壳导航合同 |

节点的短需求是 capability.description，策划消费者读取模型投影。组件不从导航记录推断模型、字段或权限；运行调用不从全局活动页面取数据。

## 治理顺序

```text
理念 > 逻辑 > AI 生成代码规则 > SSOT || SOLID > 该删则删 || 该合则合 || 该拆则拆 > 迁移便利
```

架构变更需同步本文档与真实消费者。门禁输出只证明其检查范围，不替代源码或浏览器行为证据。
