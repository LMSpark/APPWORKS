# SPARK AppWorks 文档入口

## AppWorks 现行项目策划

[新项目计划树](architecture/appworks-project-planning/project-governance-plan-tree.md)是规划主入口，统一组织工作包、数据交接与验收。[完整策划资料](architecture/appworks-project-planning/README.md)覆盖多租户应用建设、发布、运行与运维。既有工作令和取证从[唯一实施台账](../notes/data-space-retirement-ledger.md)接续。

## 现有产品合同与工程指南

SPARK AppWorks 用项目蓝图表达需求与节点关系，用页面工具表达可复用界面，用场景视图文件表达业务数据视图，用运行实例表达一次页面调用。

```text
ProjectWorkspace -> ProjectBlueprint (design + session)
                    -> 蓝图节点、PageTool (rule / script / style)
ProjectWorkspace -> ScenarioViewFile -> ScenarioViewConfig
PageRuntime -> PageTool + 多个独立场景 DataSet -> SparkPageRenderer
```

后端 `Base_NavigationInfo` 记录经正式 API 映射为 nodeId、parentNodeId、projectId、kind、capability，以及可选 navigation/dataSpace/prototype 和 source。nodeId、工具 pageId、场景 scenarioId、运行 instanceId 各有独立职责。多个节点或调用可以使用同一个工具。

## 推荐阅读顺序

1. [guides/QUICKSTART.md](guides/QUICKSTART.md)：安装与启动。
2. [模型层级主合同](../packages/spark-project-model/src/MODEL-HIERARCHY.md)：领域身份、文件 owner、生命周期与版本。
3. [architecture/system-architecture.md](architecture/system-architecture.md)：系统分层与启动路由。
4. [SPARK_APPWORKS_PROJECT_DEEP_DIVE_ZH.md](SPARK_APPWORKS_PROJECT_DEEP_DIVE_ZH.md)：项目整体认知。
5. [architecture/SPARK_PAGE_CONFIG_ARCHITECTURE.md](architecture/SPARK_PAGE_CONFIG_ARCHITECTURE.md)：项目、工具、场景与调用边界。
6. [数据空间主合同](architecture/DATAFLOW_ARCHITECTURE.md)：领域与身份、数据库和 pagedata 真源、DataView 完整配置、元数据空间、查询保存、关系级联与当前差距。
7. [DTS ClassModel](../packages/spark-ai/docs/class-model-knowledge-system-zh-cn.md)：知识生成与按需消费。

## 文档角色与唯一真源

一个主题只在一处写全，其余位置只链接。下表给出每类文档的角色；冲突时按“实现事实”回到源码核对。

| 位置 | 角色 | 能否作为合同依据 |
|---|---|---|
| [AGENTS.md](../AGENTS.md) | 全仓代理规约、授权边界、修改工作流 | 是（规约） |
| [AppWorks 新策划](architecture/appworks-project-planning/README.md) | 项目目标、业务层级、计划树及验收要求 | 项目策划依据 |
| [architecture/](architecture/README.md) | 跨包产品合同：五个代码层、数据链、权限、导航、页面配置 | 是（合同） |
| [architecture/code-map/](architecture/code-map/README.md) | 按当前源码核对的类、函数、调用点索引 | 辅助定位，与源码冲突以源码为准 |
| [guides/](guides/README.md) | 可执行的操作指南 | 是（操作） |
| [smart-bid/](smart-bid/README.md) | 智能投标平台建设依据 | 业务依据 |
| [spark-ai 文档](../packages/spark-ai/docs) | AI 知识、传输、会话与工作流合同 | 是（AI 内核） |
| 包内 README/API | 该包的公共入口与边界 | 是（包合同） |
| [knowledge/](../knowledge/README.md) | 排查指引与可复用工程规则 | 否，排查参考 |
| [AI 技能](../.cursor/skills) | 工作方法 | 否，不替代产品事实 |
| [notes/](../notes/README.md) | 过程证据：实施台账、计划、研读、度量 | 否，不是产品真源 |

## 主题到真源

| 主题 | 唯一真源 |
|---|---|
| 五个代码层、治理关系、六个运行检查点 | [technical-architecture-guide.md](architecture/technical-architecture-guide.md) |
| 数据空间、DataTable/DataView、查询保存 | [DATAFLOW_ARCHITECTURE.md](architecture/DATAFLOW_ARCHITECTURE.md) |
| 权限消费 | [PERMISSION_SYSTEM.md](architecture/PERMISSION_SYSTEM.md) |
| 平台、应用与路由 | [platform-application-routing.md](architecture/platform-application-routing.md) |
| 蓝图、页面工具、场景与调用 | [SPARK_PAGE_CONFIG_ARCHITECTURE.md](architecture/SPARK_PAGE_CONFIG_ARCHITECTURE.md)、[模型层级](../packages/spark-project-model/src/MODEL-HIERARCHY.md) |
| 系统分层与启动 | [system-architecture.md](architecture/system-architecture.md) |
| 代码归属：新文件放哪、依赖方向 | [code-placement.md](architecture/code-placement.md) |
| ClassModel 与 Workflow | [spark-ai 文档](../packages/spark-ai/docs) |
| 文档分类与命名 | [DOCUMENT-GOVERNANCE.dm](DOCUMENT-GOVERNANCE.dm) |

正文中的类、路径与行为以当前源码为准。新增说明先判断能否合并到现有文档；计划、历史调研与目标草案不能被当作运行合同。仓库结构索引见根 [README.md](../README.md)。

数据空间任务从[完整链路合同](architecture/DATAFLOW_ARCHITECTURE.md)和[实施台账](../notes/data-space-retirement-ledger.md)接续。`notes/` 的收录规则见 [notes/README.md](../notes/README.md)。
