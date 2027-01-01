# 按技术指南核对的源码说明

名称以 [五层架构、开发与验收指南](../technical-architecture-guide.md) 为准。本文按当前主仓源码写类、函数和调用点。和源码冲突时以源码为准。行号会随改动失效，定位以符号名为准。

2026-11-30 用三路只读核对修订过入口守卫、设计保存、页面装载、场景保存分批和回执用语。2026-12-01 又核对了查询缓存清理、系统页登记、目录与设计文件客户端、工作区公开方法和回执边界。同日再按符号补核了设计会话的元数据保存与校验分支、蓝图 owner 的释放与停放、页面实例的标签与保存守卫、以及数据保存的 DataView 与回执路径。随后打开了选项级联、自动列、列合并和派发回执条数，收窄了写得比代码宽的三句。这些阅读都没有改产品代码。

这不是已批准的改造计划。`notes/` 里的研读记录不替代这里的结构说明。

上层只把正式身份交给下层。它不继承下层的权限，也不绕过下层去写业务行。

| 源码说明 | 代码层 | 承接 |
|---|---|---|
| [01 平台入口](01-platform-entry.md) | 第 1 层 平台入口与执行域 | 治理关系：委派、使用授权、企业内部与受托管理。检查点 1–2 |
| [02 应用设计](02-application-design.md) | 第 2 层 应用设计 | 治理关系：应用设计 |
| [03 页面交付](03-page-delivery.md) | 第 3 层 页面交付 | 治理关系：页面交付。检查点 3 和 5 |
| [04 数据空间](04-data-space.md) | 第 4 层 数据空间 | 检查点 4 |
| [05 正式执行](05-execution.md) | 第 5 层 正式执行与回执 | 检查点 6 |

## 包的方向

下图只列主要调用方向，完整静态依赖见[系统架构](../system-architecture.md#包分层与依赖方向)。宿主不重写包内的渲染器。

```text
spark-utils、spark-json-document
    → spark-data、spark-project-model
    → spark-component、spark-app
宿主按业务装配文件、流程、参考数据、编号、批处理、审批、报表、页面交付包
spark-ai 单独公开 . 、./agent 、./class-model
```

`spark-utils`、`spark-json-document`、`spark-data`、`spark-project-model`、`spark-files`、`spark-process` 及本表新增的六个领域包不导入 Vue。`spark-project-model` 的公共入口导出蓝图、工作区、页面工具和场景资源，不导入 `spark-ai`。`generated/dts-class-model/` 由生成脚本产出，不手改。

## 策划包项目的实施落点

[按现有包反查职责和建设计划](../../../notes/plan-tree/00-appworks-plan.md#从现有包查建设计划) · [按规划包查看依赖与交付合同](../appworks-project-planning/platform-capability-projects.md#对应计划节点)

下表记录主仓现行接点。目标职责覆盖 19 个包项目和一个组合宿主，当前工作区有 15 个运行与建设包、1 个目录构建插件。表中链接从现有源码或合同回到同一棵树里的功能计划。清单依赖以当前 manifest 为准，规划依赖不得直接用作删包依据。项目目标、职责及依赖由[包项目主表](../appworks-project-planning/platform-capability-projects.md#3-各包项目的职责输入输出和依赖)维护。
对应实施由[计划树](../../../notes/plan-tree/00-appworks-plan.md)进入工作包，实际签收和服务证据在[唯一实施台账](../../../notes/data-space-retirement-ledger.md)核验。

| 目标项目 | 当前实现入口 | 当前边界 | 对应的功能与计划 | 直接关联的现有包或承载方 |
| --- | --- | --- | --- | --- |
| [P01](../appworks-project-planning/platform-capability-projects.md#p01) <a id="project-p01"></a> | [spark-utils](../../../packages/spark-utils/package.json) | 共享值、身份种类、能力和传输原语。分项保存日志归数据空间，不能从工具包推断业务状态。 | [03-04-03-02 统一身份和结果表达](../../../notes/plan-tree/03-04-03-02-identity-results.md#现状与建设计划) | [spark-utils](../../../notes/plan-tree/00-appworks-plan.md#package-spark-utils) |
| [P02](../appworks-project-planning/platform-capability-projects.md#p02) <a id="project-p02"></a> | [spark-json-document](../../../packages/spark-json-document/package.json) | 结构化值和 Schema 基础。 | [03-04-04-02 校验声明和业务值](../../../notes/plan-tree/03-04-04-02-schema-validation.md#现状与建设计划) | [spark-json-document](../../../notes/plan-tree/00-appworks-plan.md#package-spark-json-document) |
| [P03](../appworks-project-planning/platform-capability-projects.md#p03) <a id="project-p03"></a> | [spark-data](../../../packages/spark-data/package.json) · [数据空间装配](04-data-space.md#装配) | 包持有 DataSet、DataTable、DataView，宿主组装正式来源及执行能力。清单依赖 spark-utils 和 spark-json-document，[字段成员](../../../packages/spark-data/src/core/data-field-member.ts)复用文档解析与值校验。 | [03-04-05-02 装配模型和命名视图](../../../notes/plan-tree/03-04-05-02-data-execution.md#现状与建设计划) | [spark-data](../../../notes/plan-tree/00-appworks-plan.md#package-spark-data)、[spark-report](../../../notes/plan-tree/00-appworks-plan.md#package-spark-report)、[spark-data-sdk](../../../notes/plan-tree/00-appworks-plan.md#package-spark-data-sdk) |
| [P04](../appworks-project-planning/platform-capability-projects.md#p04) <a id="project-p04"></a> | [spark-project-model](../../../packages/spark-project-model/package.json) · [蓝图工作区](02-application-design.md#蓝图工作区) | 包提供设计与调用模型。正式项目记录写入经宿主装配。除工具和数据包外，[场景配置](../../../packages/spark-project-model/src/scenario/scenario-view-config.ts)和[调用输入](../../../packages/spark-project-model/src/page/runtime-page.ts)直接使用 spark-json-document。 | [03-03-03-02 形成独立调用](../../../notes/plan-tree/03-03-03-02-node-invocation.md#现状与建设计划) | [spark-project-model](../../../notes/plan-tree/00-appworks-plan.md#package-spark-project-model) |
| [P05](../appworks-project-planning/platform-capability-projects.md#p05) <a id="project-p05"></a> | [spark-component](../../../packages/spark-component/package.json) · [组件绑定](03-page-delivery.md#组件绑定) · [vite-plugin-spark-catalog](../../../packages/vite-plugin-spark-catalog/package.json) | 组件定义与运行绑定归组件包，插件核对构建期目录。[渲染器](../../../packages/spark-component/src/page/renderer/SparkPageRenderer.vue)按类型引用 PageRuntime 和 PageToolDefinition，调用生命周期仍归应用模型包。 | [05-01-03-02 实现标准组件绑定](../../../notes/plan-tree/05-01-03-02-component-interactions.md#现状与建设计划) | [spark-component](../../../notes/plan-tree/00-appworks-plan.md#package-spark-component)、[vite-plugin-spark-catalog](../../../notes/plan-tree/00-appworks-plan.md#package-vite-plugin-spark-catalog) |
| [P06](../appworks-project-planning/platform-capability-projects.md#p06) <a id="project-p06"></a> | [spark-page-delivery](../../../packages/spark-page-delivery/package.json) · [配置页](03-page-delivery.md#配置页) · [原生系统页](03-page-delivery.md#原生系统页) | 页面工具发布清单、快照核对与原次恢复。保留原浏览器发布范围与互斥。发布清单不能替代正式授权，适配器仍负责原视图装配。 | [04-01-03-02 装载两类页面](../../../notes/plan-tree/04-01-03-02-page-runtime.md#现状与建设计划) | [spark-page-delivery](../../../notes/plan-tree/00-appworks-plan.md#package-spark-page-delivery)、[spark-app](../../../notes/plan-tree/00-appworks-plan.md#package-spark-app)、[spark-component](../../../notes/plan-tree/00-appworks-plan.md#package-spark-component)、[spark-data](../../../notes/plan-tree/00-appworks-plan.md#package-spark-data)、[spark-project-model](../../../notes/plan-tree/00-appworks-plan.md#package-spark-project-model) |
| [P07](../appworks-project-planning/platform-capability-projects.md#p07) <a id="project-p07"></a> | [spark-app](../../../packages/spark-app/package.json) · [应用入口](01-platform-entry.md#一次进入应用) | 应用壳使用宿主注入的入口。当前 manifest 还声明 AI、组件、数据等依赖，变更须核启动与页面实际消费。 | [01-01-03-02 生成菜单并核直达](../../../notes/plan-tree/01-01-03-02-navigation-entry.md#现状与建设计划) | [spark-app](../../../notes/plan-tree/00-appworks-plan.md#package-spark-app)、[spark-project-model](../../../notes/plan-tree/00-appworks-plan.md#package-spark-project-model) |
| [P08](../appworks-project-planning/platform-capability-projects.md#p08) <a id="project-p08"></a> | [spark-ai](../../../packages/spark-ai/package.json) · [领域 AI](02-application-design.md#领域-ai) | AI 会话实际绑定 spark-data 命令。规划中的通用接口与当前命令执行分别核验，尚不能假定已完全解耦。 | [03-02-03-02 生成可审查候选](../../../notes/plan-tree/03-02-03-02-ai-candidates.md#现状与建设计划) | [spark-ai](../../../notes/plan-tree/00-appworks-plan.md#package-spark-ai)、[spark-data](../../../notes/plan-tree/00-appworks-plan.md#package-spark-data)、[spark-json-document](../../../notes/plan-tree/00-appworks-plan.md#package-spark-json-document) |
| [P09](../appworks-project-planning/platform-capability-projects.md#p09) <a id="project-p09"></a> | [服务合同台账](../../../backend-api-contracts/README.md) | 维护 wire 合同和消费者索引。正式能力由服务取证。 | [03-04-06-02 交付可验证的服务约定](../../../notes/plan-tree/03-04-06-02-service-evidence.md#现状与建设计划) | [服务合同库](../../../backend-api-contracts/README.md) |
| [P10](../appworks-project-planning/platform-capability-projects.md#p10) <a id="project-p10"></a> | [独立接入包](../../../packages/spark-data-sdk/package.json) · [资源模块执行适配](05-execution.md#资源模块里的请求) · [应用入口](01-platform-entry.md#代码落点) | 正式服务传输由宿主适配，数据空间装配执行能力。需验证原范围、本人入口与实际业务调用。 | [01-01-04-02 适配正式执行与会话](../../../notes/plan-tree/01-01-04-02-service-adaptation.md#现状与建设计划) | [spark-data](../../../notes/plan-tree/00-appworks-plan.md#package-spark-data)、[spark-utils](../../../notes/plan-tree/00-appworks-plan.md#package-spark-utils)、[spark-data-sdk](../../../notes/plan-tree/00-appworks-plan.md#package-spark-data-sdk) |
| [P11](../appworks-project-planning/platform-capability-projects.md#p11) <a id="project-p11"></a> | [蓝图工作区](02-application-design.md#蓝图工作区) · [数据空间设计会话](02-application-design.md#数据空间设计会话) · [领域 AI](02-application-design.md#领域-ai) | 建设工作台跨宿主页面与工程服务。能力目录消费与 AI 任务调度分别核对，原需求、候选和正式采纳须对应。 | [03-02-04-02 实现人工审查和版本采纳](../../../notes/plan-tree/03-02-04-02-design-adoption.md#现状与建设计划) | [spark-ai](../../../notes/plan-tree/00-appworks-plan.md#package-spark-ai)、[spark-app](../../../notes/plan-tree/00-appworks-plan.md#package-spark-app)、[spark-component](../../../notes/plan-tree/00-appworks-plan.md#package-spark-component)、[spark-data](../../../notes/plan-tree/00-appworks-plan.md#package-spark-data)、[spark-project-model](../../../notes/plan-tree/00-appworks-plan.md#package-spark-project-model)、[spark-reference-data](../../../notes/plan-tree/00-appworks-plan.md#package-spark-reference-data)、[spark-numbering](../../../notes/plan-tree/00-appworks-plan.md#package-spark-numbering)、[spark-batch](../../../notes/plan-tree/00-appworks-plan.md#package-spark-batch)、[spark-page-delivery](../../../notes/plan-tree/00-appworks-plan.md#package-spark-page-delivery) |
| [P12](../appworks-project-planning/platform-capability-projects.md#p12) <a id="project-p12"></a> | [spark-reference-data](../../../packages/spark-reference-data/package.json) · [字典资源](../../../src/platform-adapters/resources/structured-config/dictionary/resource.ts) · [维度规则](../../../src/platform-adapters/resources/structured-config/dimension-source/model-rules.ts) | 物理来源选择及复核、字典定义与条目的查询、候选校验和分项保存。基础数据绑定仍归 P03。 | [03-06-07-02 提供选项和层级引用](../../../notes/plan-tree/03-06-07-02-resource-references.md#现状与建设计划) | [spark-reference-data](../../../notes/plan-tree/00-appworks-plan.md#package-spark-reference-data)、[spark-ai](../../../notes/plan-tree/00-appworks-plan.md#package-spark-ai)、[spark-data](../../../notes/plan-tree/00-appworks-plan.md#package-spark-data) |
| [P13](../appworks-project-planning/platform-capability-projects.md#p13) <a id="project-p13"></a> | [spark-numbering](../../../packages/spark-numbering/package.json) · [正式编号分配](../../../src/platform-adapters/api/platform/resources/structured-config/data-code/assignment-resource.ts) | 业务编号的规则分段、初始化日期和顺序区间。有领号与防重复派发。当前核验函数明确缺少原请求查询合同，新工作流建行顺序也受影响。 | [03-06-08-02 办理编号分配](../../../notes/plan-tree/03-06-08-02-number-allocation.md#现状与建设计划) | [spark-numbering](../../../notes/plan-tree/00-appworks-plan.md#package-spark-numbering)、[spark-data](../../../notes/plan-tree/00-appworks-plan.md#package-spark-data) |
| [P14](../appworks-project-planning/platform-capability-projects.md#p14) <a id="project-p14"></a> | [spark-files](../../../packages/spark-files/package.json) · [文件回执](05-execution.md#文件回执) · [仓内文件登记](../../../src/platform-adapters/resources/repository/file-resource-registry.ts) | 核原件、字节回执与快照名。存在文件传输与核验接点，需求材料上传路径明确拒绝。上传与关联各自取证。 | [03-06-09-02 办理文件及引用](../../../notes/plan-tree/03-06-09-02-file-reference.md#现状与建设计划) | [spark-data](../../../notes/plan-tree/00-appworks-plan.md#package-spark-data)、[spark-files](../../../notes/plan-tree/00-appworks-plan.md#package-spark-files) |
| [P15](../appworks-project-planning/platform-capability-projects.md#p15) <a id="project-p15"></a> | [spark-batch](../../../packages/spark-batch/package.json) · [Excel 导入](../../../config/pages/semi-structured/excel-import-editor/pagedata.json) | Excel 批量导入的版式、转换规则和 PDF 校验的原次恢复。在模板、PDF 和压缩包上传时核原件与回执。现有接点以 Excel 为主。PDF 校验与 Excel 导入分别验原件、批次结果和接收方，不假定已有统一批量服务。 | [03-07-05-02 执行分项校验和批量交接](../../../notes/plan-tree/03-07-05-02-batch-results.md#现状与建设计划) | [spark-batch](../../../notes/plan-tree/00-appworks-plan.md#package-spark-batch)、[spark-data](../../../notes/plan-tree/00-appworks-plan.md#package-spark-data)、[spark-files](../../../notes/plan-tree/00-appworks-plan.md#package-spark-files) |
| [P16](../appworks-project-planning/platform-capability-projects.md#p16) <a id="project-p16"></a> | [spark-process](../../../packages/spark-process/package.json) · [数据工作流编辑器](../../../config/pages/structured-config/workflow-editor/pagedata.json) · [流程设计](../../../config/pages/workflow/flow-design/pagedata.json) | [有向连线校验](../../../packages/spark-process/src/workflow-graph.ts)供连线编辑、输入来源及试跑共用。技术工作流和审批设计各自保留布局校验。已有定义可维护，技术工作流创建和结果未知后的原次核验仍受限。人员审批的决定须单独取证。 | [03-07-06-02 推进流程实例](../../../notes/plan-tree/03-07-06-02-process-instance.md#现状与建设计划) | [spark-data](../../../notes/plan-tree/00-appworks-plan.md#package-spark-data)、[spark-process](../../../notes/plan-tree/00-appworks-plan.md#package-spark-process)、[spark-approval](../../../notes/plan-tree/00-appworks-plan.md#package-spark-approval) |
| [P17](../appworks-project-planning/platform-capability-projects.md#p17) <a id="project-p17"></a> | [spark-approval](../../../packages/spark-approval/package.json) · [办理运行入口](../../../src/views/features/workflow/flow-runtime/run-page/ui/use-flow-run-page.ts) | 审批办理的分支、候选人、人数及后继条件。为审批流程投影已核节点和连线。办理页按原实例和原步骤取证，流程权威状态归正式执行方。 | [03-07-07-02 提交本人决定并追踪](../../../notes/plan-tree/03-07-07-02-decision-tracking.md#现状与建设计划) | [spark-approval](../../../notes/plan-tree/00-appworks-plan.md#package-spark-approval)、[spark-data](../../../notes/plan-tree/00-appworks-plan.md#package-spark-data)、[spark-process](../../../notes/plan-tree/00-appworks-plan.md#package-spark-process) |
| [P18](../appworks-project-planning/platform-capability-projects.md#p18) <a id="project-p18"></a> | [spark-report](../../../packages/spark-report/package.json) · [报表管理场景](../../../config/pages/integration/report-management/pagedata.json) | 报表目录、版本和模型绑定的保存与回读。已有目录及配置接点。正式模板和 ReportHost 依 [G-11](../appworks-functional-requirements.md#8-需评审确认的事项) 待核。 | [03-07-08-02 生成并交付产物](../../../notes/plan-tree/03-07-08-02-report-output.md#现状与建设计划) | [spark-report](../../../notes/plan-tree/00-appworks-plan.md#package-spark-report)、[spark-data](../../../notes/plan-tree/00-appworks-plan.md#package-spark-data) |
| [P19](../appworks-project-planning/platform-capability-projects.md#p19) <a id="project-p19"></a> | [外部接口场景](../../../config/pages/integration/api-interface/pagedata.json) · [资源模块执行适配](05-execution.md#资源模块里的请求) | 已有接口和渠道专题，正式外部结果按实际传输与下游消费核验。 | [03-07-09-02 执行外部调用并核结果](../../../notes/plan-tree/03-07-09-02-external-outcomes.md#现状与建设计划) | [spark-data](../../../notes/plan-tree/00-appworks-plan.md#package-spark-data)、[spark-json-document](../../../notes/plan-tree/00-appworks-plan.md#package-spark-json-document) |
| [platform-host](../appworks-project-planning/platform-capability-projects.md#platform-host) <a id="project-platform-host"></a> | [根应用装配](../../../src/main.ts) | 现有运行宿主组装会话、入口、页面、数据和 AI，目标中的特殊管理应用另按正式启用条件取证。 | [01-01-05-02 组合运行环境](../../../notes/plan-tree/01-01-05-02-platform-assembly.md#现状与建设计划) | [按运行组合查项目](../../../notes/plan-tree/00-appworks-plan.md#包项目功能与计划) |

现行 workspace 中只有仓内清单登记的物理包。P12～P19 的对应接点在宿主领域实现内维护。后续实施工作令沿现行接点和已核消费者推进。

## 身份

这些名字不能互相代替：

| 身份 | 归属 |
|---|---|
| 登录人、租户 | 认证会话。租户不写进 URL |
| `projectId` / `applicationId` | 应用执行域。`/apps/{projectId}/` 由 `src/platform-adapters/application-access/application-scope.ts` 解析 |
| `nodeId` | 蓝图节点。导航投影用它和授权记录对齐 |
| `pageId` | 页面工具 |
| `scenarioId` | 场景。绑定键里的一段 |
| `modelId` / `modelName` | 正式模型。取 `modelBinding.modelName` |
| 表键、`viewId` | 场景内部的表和命名视图 |
| `instanceId` | 一次 `PageRuntime` 调用；调用方未传入时为 `crypto.randomUUID()` |
| 行键 | 原查询上下文里的正式行，不从标题或 `_pk` 猜测 |

新绑定写成 `scenarioId@modelName@viewId`。只在显式声明 `mainScenarioId` 时可以写成 `modelName@viewId`。`#` 前缀只用于读旧键。

`/platform` 的目录执行域不是业务应用。`resolveExecutionProjectId` 对这条路径返回目录项目 `homepage`；没有选中应用时不补 `X-AppId`。

## 源码证明不了的三件事

本仓没有后端。下面三项要服务端合同或一次正式请求的回读：

- 服务端何时主动撤权。前端只在新的导航投影到达后，用 `formalQueryGuard` 拒绝旧查询。
- 发布版本和授权如何在服务端关联。发布 proof 决定能装载哪一版页面；当次查询决定数据能力。
- 传输失败时原请求在服务端的终态。前端把它留成未知，只按原捕获回读。
