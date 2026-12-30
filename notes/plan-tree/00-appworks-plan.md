# 00 多企业在线应用开发与运维

[五级功能策划](../../docs/architecture/appworks-project-planning/appworks-platform-functional-requirements.md) · [编号与模板](../../docs/architecture/appworks-project-planning/README.md#节点格式)

[平台功能与计划](01-platform.md#平台功能与计划) · [从现有包查建设计划](#从现有包查建设计划) · [包项目功能与计划](#包项目功能与计划) · [应用项目](#应用项目) · [需求与源码覆盖](#wbs-与需求覆盖)

## 目标与边界

让多个企业在线建设、交付、使用和运维应用。AI 根据获准需求生成蓝图及页面配置候选，人员采纳后正式发布。运行时分别读取企业配置、应用配置和每种数据来源。工单用于验证业务全程，SmartBid 是独立应用。

**持续实施目标**　按下表八个交付点从企业接入开始，依次推进到运维移交。每批从最早未完成的交付项开始，沿数字节点核对源码、补齐功能、定向烟测、复验受影响消费者，再做阶段合并验收。已排定的后续工作令连续执行。按实际依赖提前准备选用能力，不提前签收后续阶段。

**遇阻处理**　记录失败输入和预期结果，使用可用的高阶模型深入研究正式合同、源码、调用方与已有测试，比较可行方案，用最小反例验证后继续实施。若只缺外部合同、样本或授权，保留原节点和恢复条件，继续已获准且不依赖该条件的工作。条件满足后优先回到原节点，复验上下游。

**完成条件**　逐项核对五级功能、包项目、组合宿主和应用项目的实际交付。分开验证同一工单应用的双企业隔离及两个应用对公共能力的复用。全部适用项有验收证据、受阻项清零且无已知回归后，才可关闭总目标。

## 责任与前置

**项目负责人** 牵头。业务方确认本次场景和使用范围，数据与服务方确认来源和办理条件，接收方负责独立复验。方案未决项见[业务决定](../../docs/architecture/appworks-project-planning/project-governance-contracts.md#决策与阻断)。正式实施须另有对应的工作令与授权。

## 工作内容

| 直属节点 | 交付结果 |
| --- | --- |
| [01 平台](01-platform.md) | 平台为多家企业提供接入、应用授权、建设工具和运行支持。企业从平台取得确定的身份与服务范围。 |
| [02 企业（租户）](02-tenant.md) | 一家企业可创建多个应用，也可获准使用其他创建宿主的应用。按当前企业分别交付配置、任职、使用关系和资源引用。 |
| [03 应用](03-application.md) | 每个应用只有一个正式创建宿主，可组织多张页面和多个任务节点。不同使用企业按正式版本、独立配置及各自绑定运行同一定义。 |
| [04 页面](04-page.md) | 一个页面定义可被多次打开，每次调用组织多个标准组件实例。页面拥有布局、绑定、事件、动作与返回约定。 |
| [05 标准组件](05-component.md) | 平台维护可复用的组件定义及版本。页面每次调用创建的实例分别承担展示、输入、选择与交互反馈。 |

平台承载多个企业，企业可创建多个应用，应用组织多个页面，每次开页可有多个组件实例。创建归属、运行租户与各资源的数据宿主分别确认。业务层表示宿主职责，下面可以按交付对象继续拆分。点击子节点进入任务，点击功能编号查需求与证据。父子关系不传递数据权限。

## 交付与接收

<a id="w-22"></a>

<a id="w-21"></a>

<a id="w-01"></a>

沿下表组织同一棵树的交付。能力选配按实际依赖提前，问题恢复从实际运行取证。点击交付点核对参与任务与验收依据。

| 交付点 | 本轮工作 | 转交条件与阻断 |
| --- | --- | --- |
| [企业接入](../../docs/architecture/appworks-project-planning/requirements-traceability.md#i-01) | 平台核申请、开通与本人，企业确认资料和任职。 | 获准人员能进入正确企业。开通未知只追原申请。 |
| [需求与数据](../../docs/architecture/appworks-project-planning/requirements-traceability.md#i-02) | 明确需求版本、拟建或正式应用和逻辑对象，开始准备绑定。 | 设计人可区分创建、使用和数据宿主。未绑定意图不作正式保存。 |
| [应用建设](../../docs/architecture/appworks-project-planning/requirements-traceability.md#i-03) | 按需求及逻辑数据审查 AI 的节点、登记和查询配置，另建 Vue 分派页。 | 人工采用项、拒绝项、输入输出和能力依赖都能追到原修订。 |
| [定义发布](../../docs/architecture/appworks-project-planning/requirements-traceability.md#i-04) | 核正式目标、采纳差异、隔离预览和固定依赖。 | 交正式应用、节点、两类页面和兼容版本。混版不放行。 |
| [企业启用](../../docs/architecture/appworks-project-planning/requirements-traceability.md#i-05) | 逐范围核正式发布版本、授权、配置、模块、人员入口及绑定。 | 绑定准备可与建设并行，正式启用须先取得适用发布版本。缺项只停相应范围。 |
| [工单办理](../../docs/architecture/appworks-project-planning/requirements-traceability.md#i-06) | 按已启用范围实际登记、独立查询、分派与接单。 | 办理全链与双企同键隔离各交一份记录。未知事项留原范围核实。 |
| [能力选配与复用](../../docs/architecture/appworks-project-planning/requirements-traceability.md#i-07) | 需求明确后即可供给。固定依赖先于发布，执行依赖先于相应调用。 | 能力供给不等待工单联验。两个不同应用实际使用后，分别复验变更。 |
| [运维移交](../../docs/architecture/appworks-project-planning/requirements-traceability.md#i-08) | 按实际使用处理范围变化、撤销、故障、退役和未结事项。 | 核原操作、影响、历史与独立恢复。未证事项交责任方，不能签收。 |

实现分工见[包项目与直接依赖](../../docs/architecture/appworks-project-planning/platform-capability-projects.md)，装配和访问边界见[宿主合同](../../docs/architecture/appworks-project-planning/host-contract-and-data-transfer.md)。

### 项目交付

从[平台功能与计划](01-platform.md#平台功能与计划)查平台向企业提供的服务。下表按项目查谁建设、交付哪些功能、交给谁检查。一个项目只挂一个父节点，按完整前缀查归属。组合宿主负责装配，绑定到指定租户的管理应用承接受限管理。

### 从现有包查建设计划

16 个现有包按仓库中的实际公共入口列出。点击包名看清单，点击其下方的导出路径看源码，点击编号看对应项目逐项要交付的功能。主要承接按当前核心职责判断，共同建设只列参与该功能交付的直接接点。仓内直接依赖按各包清单的 dependencies 栏列出，开发工具依赖不计入。清单声明与功能协作分开核对，间接调用、单纯类型引用和普通页面选用组件不逐层展开。

| 现有包及导出入口 | 已有功能与调用证据 | 主要承接 | 共同建设 | 缺口和先行工作 |
| --- | --- | --- | --- | --- |
| [spark-utils](../../packages/spark-utils/package.json) <a id="package-spark-utils"></a><br>[主入口](../../packages/spark-utils/src/index.ts)、[./internal](../../packages/spark-utils/src/internal/index.ts) | 提供类型守卫、蓝图种类、能力上下文、日志与传输。应用模型校验节点，平台适配创建请求。 [project-blueprint-tree.ts 32](../../packages/spark-project-model/src/blueprint/project-blueprint-tree.ts#L32)、[lowcode-http.ts 29](../../src/platform-adapters/lowcode-http.ts#L29)<br>仓内直接依赖为无。 | [03-04-03-02](03-04-03-02-identity-results.md#现状与建设计划) 公共原语 | [01-01-04-02](01-01-04-02-service-adaptation.md#现状与建设计划) 宿主适配 | 先在两个实际调用方核公用键和错误语义。保存日志、权限与业务对象留在原责任包。 |
| [spark-json-document](../../packages/spark-json-document/package.json) <a id="package-spark-json-document"></a><br>[主入口](../../packages/spark-json-document/src/index.ts)、[./schema](../../packages/spark-json-document/src/schema/index.ts)、[./tree](../../packages/spark-json-document/src/tree/index.ts) | 可解析 JSON、处理路径、Schema 与树。AI 任务校验参数，页面设计校验处仅引用参数类型。 [business-task.ts 183](../../packages/spark-ai/src/agent/business/business-task.ts#L183)、[page-design-gates.ts 12](../../src/services/page-design/page-design-gates.ts#L12)<br>仓内直接依赖为spark-utils。 | [03-04-04-02](03-04-04-02-schema-validation.md#现状与建设计划) 结构化数据 | [03-02-03-02](03-02-03-02-ai-candidates.md#现状与建设计划) 通用 AI、[03-07-09-02](03-07-09-02-external-outcomes.md#现状与建设计划) 接口参数 | 先核历史配置往返、嵌套错误与复合类型。数据包核字段编辑与回读，项目模型核页面调用实参和场景原文，AI 核候选与工具参数。 |
| [spark-data](../../packages/spark-data/package.json) <a id="package-spark-data"></a><br>[主入口](../../packages/spark-data/src/index.ts) | 提供数据集、表、视图、级联、命令、文件适配及保存日志。宿主装配，页面动作使用结果，AI 会话绑定数据命令。 [assembler.ts 376](../../src/platform-adapters/data-space/assembler.ts#L376)、[action-data.ts 883](../../packages/spark-component/src/page/actions/action-data.ts#L883)、[ai-turn-resource.ts 212](../../packages/spark-ai/src/agent/conversation/turn/ai-turn-resource.ts#L212)<br>仓内直接依赖为spark-json-document、spark-utils。 | [03-04-05-02](03-04-05-02-data-execution.md#现状与建设计划) 数据执行 | [04-01-03-02](04-01-03-02-page-runtime.md#现状与建设计划) 跨包交付、[03-02-03-02](03-02-03-02-ai-candidates.md#现状与建设计划) 通用 AI、[01-01-04-02](01-01-04-02-service-adaptation.md#现状与建设计划) 宿主适配、[03-02-04-02](03-02-04-02-design-adoption.md#现状与建设计划) 建设工作台、[03-06-07-02](03-06-07-02-resource-references.md#现状与建设计划) 来源与参考数据、[03-06-08-02](03-06-08-02-number-allocation.md#现状与建设计划) 编号分配、[03-06-09-02](03-06-09-02-file-reference.md#现状与建设计划) 文件引用、[03-07-05-02](03-07-05-02-batch-results.md#现状与建设计划) 批量交接、[03-07-06-02](03-07-06-02-process-instance.md#现状与建设计划) 流程执行、[03-07-07-02](03-07-07-02-decision-tracking.md#现状与建设计划) 人员办理、[03-07-08-02](03-07-08-02-report-output.md#现状与建设计划) 报表输出、[03-07-09-02](03-07-09-02-external-outcomes.md#现状与建设计划) 外部接入 | 先核资源绑定和当前人权限，再按专题补执行和原次回读。字典、领号、审批等领域规则仍归各专题。 |
| [spark-project-model](../../packages/spark-project-model/package.json) <a id="package-spark-project-model"></a><br>[主入口](../../packages/spark-project-model/src/index.ts) | 维护蓝图、工作区、页面工具、场景和调用身份。应用壳创建实例，工作台、历史恢复和页面设计按原视图与行键核对场景定义回执。[scenario-definition-save.ts 76](../../packages/spark-project-model/src/scenario/scenario-definition-save.ts#L76)、 [page-runtime-pool.ts 612](../../packages/spark-app/src/router/page-runtime-pool.ts#L612)、[page-design-inline-delivery.ts 88](../../src/services/page-design/page-design-inline-delivery.ts#L88)<br>仓内直接依赖为spark-data、spark-files、spark-json-document、spark-utils。 | [03-03-03-02](03-03-03-02-node-invocation.md#现状与建设计划) 蓝图与调用 | [04-01-03-02](04-01-03-02-page-runtime.md#现状与建设计划) 跨包交付、[01-01-03-02](01-01-03-02-navigation-entry.md#现状与建设计划) 入口与导航、[03-02-04-02](03-02-04-02-design-adoption.md#现状与建设计划) 建设工作台 | 先核节点到页面的版本、固定参数和依赖，再验同页多节点及调用释放。实际资源由数据空间解析。 |
| [spark-component](../../packages/spark-component/package.json) <a id="package-spark-component"></a><br>[主入口](../../packages/spark-component/src/index.ts)、[./runtime](../../packages/spark-component/src/runtime/index.ts) | 提供渲染器、字段与动作绑定、权限消费和页面运行服务。根应用及设计器使用。 [main.ts 344](../../src/main.ts#L344)、[DevFileEditor.vue 107](../../src/views/features/application/application-function-management/ui/page-design/DevFileEditor.vue#L107)<br>仓内直接依赖为spark-data、spark-json-document、spark-project-model、spark-utils。 | [05-01-03-02](05-01-03-02-component-interactions.md#现状与建设计划) 组件运行与构建 | [04-01-03-02](04-01-03-02-page-runtime.md#现状与建设计划) 跨包交付、[03-02-04-02](03-02-04-02-design-adoption.md#现状与建设计划) 建设工作台 | 先核组件说明与运行绑定，再验两种页面的事件目标、撤权和回传。跨包拆分前保留实际消费路径。 |
| [spark-app](../../packages/spark-app/package.json) <a id="package-spark-app"></a><br>[主入口](../../packages/spark-app/src/index.ts) | 有启动、导航、动态路由、运行池、原生会话、插件与 AI 运行适配。宿主和设计器使用。 [main.ts 313](../../src/main.ts#L313)、[page-design-ai-runner.ts 14](../../src/services/page-design/page-design-ai-runner.ts#L14)、[ai-run-adapter.ts 265](../../packages/spark-app/src/ai/ai-run-adapter.ts#L265)<br>仓内直接依赖为spark-ai、spark-component、spark-data、spark-json-document、spark-project-model、spark-utils。 | [01-01-03-02](01-01-03-02-navigation-entry.md#现状与建设计划) 入口与导航 | [04-01-03-02](04-01-03-02-page-runtime.md#现状与建设计划) 跨包交付、[03-02-04-02](03-02-04-02-design-adoption.md#现状与建设计划) 建设工作台 | 先核目录正式入口与撤权，再核运行池和工作台适配。分清导航职责与页面装载，按消费者决定迁移。 |
| [spark-ai](../../packages/spark-ai/package.json) <a id="package-spark-ai"></a><br>[主入口](../../packages/spark-ai/src/index.ts)、[./agent](../../packages/spark-ai/src/agent/index.ts)、[./class-model](../../packages/spark-ai/src/class-model/index.ts) | 提供 Agent 会话、工具、工作流及 ClassModel。蓝图和页面建设各接入独立会话，字典候选按视图核可录字段。 [project-planning-ai-runner.ts 168](../../src/services/project-planning/project-planning-ai-runner.ts#L168)、[page-design-ai-runner.ts 234](../../src/services/page-design/page-design-ai-runner.ts#L234)、[workspace.ts 567](../../packages/spark-reference-data/src/dictionary/workspace.ts#L567)<br>仓内直接依赖为spark-data、spark-json-document、spark-utils。 | [03-02-03-02](03-02-03-02-ai-candidates.md#现状与建设计划) 通用 AI | [03-02-04-02](03-02-04-02-design-adoption.md#现状与建设计划) 建设工作台、[03-06-07-02](03-06-07-02-resource-references.md#现状与建设计划) 来源与参考数据 | 先核工具权限与候选来源，工作台再管人工采纳。复验调度对数据命令的实际依赖，保留按 URL 读取生成数据的路径。 |
| [spark-files](../../packages/spark-files/package.json) <a id="package-spark-files"></a><br>[主入口](../../packages/spark-files/src/index.ts) | 捕获原文件、核原回执和历史版本。用于工具与场景历史、Excel 模板、PDF、富文本图片及策划资料。[registered-file.ts 44](../../packages/spark-files/src/registered-file.ts#L44) 按登记核原件。 [snapshot.ts 44](../../packages/spark-files/src/snapshot.ts#L44)、[upload-attempt.ts 65](../../packages/spark-files/src/upload-attempt.ts#L65)、[upload-resource.ts 53](../../src/platform-adapters/resources/semi-structured/pdf-inspect/upload-resource.ts#L53)<br>仓内直接依赖为无。 | [03-06-09-02](03-06-09-02-file-reference.md#现状与建设计划) 文件与引用 | [03-07-05-02](03-07-05-02-batch-results.md#现状与建设计划) 文件批量处理 | 按原文件核验后方可交付路径，发布及业务登记分别复验。 |
| [spark-process](../../packages/spark-process/package.json) <a id="package-spark-process"></a><br>[主入口](../../packages/spark-process/src/index.ts) | 数据工作流共用连线和路径校验，技术图和审批图按各自合同排版、投影。 [workflow-layout-document.ts 77](../../packages/spark-process/src/workflow-layout-document.ts#L77)、[flow-design-graph-projection.ts 43](../../src/platform-adapters/resources/system/workflow/manage/flow-design-graph-projection.ts#L43)<br>仓内直接依赖为spark-json-document、spark-utils。 | [03-07-06-02](03-07-06-02-process-instance.md#现状与建设计划) 业务流程 | [03-07-07-02](03-07-07-02-decision-tracking.md#现状与建设计划) 审批办理 | 正式节点与端点由原视图核定，布局不表示审批完成。 |
| [spark-reference-data](../../packages/spark-reference-data/package.json) <a id="package-spark-reference-data"></a><br>[主入口](../../packages/spark-reference-data/src/index.ts) | 物理来源选择及复核、维度定义引用与有效期核验、字典定义与条目的查询、候选校验和分项保存。 [dimension-dictionary.ts 70](../../packages/spark-reference-data/src/dimension-dictionary.ts#L70)、[dimension-reference.ts 59](../../packages/spark-reference-data/src/dimension-reference.ts#L59)、[dimension-directory.ts 139](../../packages/spark-reference-data/src/dimension-directory.ts#L139)、[useDataViewRecordEditing.ts 221](../../packages/spark-component/src/components/containers/support/crud/useDataViewRecordEditing.ts#L221)、[dimension-reference.ts 46](../../packages/spark-reference-data/src/dimension-reference.ts#L46)、[directory-reference-check.ts 99](../../src/platform-adapters/resources/structured-config/dimension-source/directory-reference-check.ts#L99)、[dimension-reference.ts 175](../../packages/spark-reference-data/src/dimension-reference.ts#L175)、[dimension-rule-editor.vue 306](../../src/views/features/data-platform/structured-config/dimension-definition/ui/dimension-rule-editor.vue#L306)、[dimension-reference.ts 81](../../packages/spark-reference-data/src/dimension-reference.ts#L81)、[binding-editor.ts 479](../../src/platform-adapters/resources/structured-config/dimension-source/binding-editor.ts#L479)、[workspace.ts 69](../../packages/spark-reference-data/src/dictionary/workspace.ts#L69)、[use-dictionary-workspace.ts 181](../../src/views/features/data-platform/structured-config/data-dictionary/model/use-dictionary-workspace.ts#L181)<br>仓内直接依赖为spark-data。 | [03-06-07-02](03-06-07-02-resource-references.md#现状与建设计划) 参考数据 | [03-02-04-02](03-02-04-02-design-adoption.md#现状与建设计划) 字典字段设计、[03-07-01-01](03-07-01-import-inspection.md#03-07-01-01) Excel 换表和字段引用、[03-06-03](03-06-03-dimension.md) 维度来源与规则 | 页面只注入本次允许的候选字段。目录发现不授予数据权限。 |
| [spark-numbering](../../packages/spark-numbering/package.json) <a id="package-spark-numbering"></a><br>[主入口](../../packages/spark-numbering/src/index.ts) | 业务编号的规则分段、初始化日期和顺序区间。 [code-sequence-range.ts 31](../../packages/spark-numbering/src/code-sequence-range.ts#L31)、[initialization-resource.ts 85](../../src/platform-adapters/resources/structured-config/data-code/initialization-resource.ts#L85)<br>仓内直接依赖为spark-data、spark-json-document、spark-utils。 | [03-06-08-02](03-06-08-02-number-allocation.md#现状与建设计划) 业务编号 | [03-02-04-02](03-02-04-02-design-adoption.md#现状与建设计划) 编码分段设计 | 预览不占号，正式领号委托原命令，超时不能重领。 |
| [spark-batch](../../packages/spark-batch/package.json) <a id="package-spark-batch"></a><br>[主入口](../../packages/spark-batch/src/index.ts) | Excel 批量导入的版式、转换规则和 PDF 校验的原次恢复。 [recovery-journal.ts 49](../../packages/spark-batch/src/pdf-inspect/recovery-journal.ts#L49)、[init-command.ts 276](../../src/platform-adapters/resources/semi-structured/pdf-inspect/init-command.ts#L276)。[预检区分工作表扫描位置、解析明细和截断](../../packages/spark-batch/src/excel-import/preview.ts#L14)。<br>仓内直接依赖为spark-data、spark-json-document、spark-utils。 | [03-07-05-02](03-07-05-02-batch-results.md#现状与建设计划) 导入与批量处理 | [03-02-04-02](03-02-04-02-design-adoption.md#现状与建设计划) 导入方案设计 | 读取原请求定位，核验只接纳原任务结果。 |
| [spark-approval](../../packages/spark-approval/package.json) <a id="package-spark-approval"></a><br>[主入口](../../packages/spark-approval/src/index.ts) | 审批办理的分支、候选人、人数及后继条件。 [handling-people.ts 13](../../packages/spark-approval/src/input/handling-people.ts#L13)、[approval-input-workspace.ts 173](../../src/platform-adapters/resources/system/workflow/manage/flow-run-page/input/approval-input-workspace.ts#L173)。[原办理历史只核本人普通交接](../../packages/spark-approval/src/step-handover.ts#L15)。<br>仓内直接依赖为spark-data、spark-utils。 | [03-07-07-02](03-07-07-02-decision-tracking.md#现状与建设计划) 审批办理 | [03-07-06-02](03-07-06-02-process-instance.md#现状与建设计划) 流程步骤交接 | 人员范围不扩大，办理前另核表单回执和步骤。 |
| [spark-report](../../packages/spark-report/package.json) <a id="package-spark-report"></a><br>[主入口](../../packages/spark-report/src/index.ts) | 报表目录、版本和模型绑定的保存与回读。 [report-save.ts 135](../../packages/spark-report/src/report-save.ts#L135)、[report-version-dialog.vue 254](../../src/views/features/integration/report/ui/report-version-dialog.vue#L254)。[单独核报表头、启用版本和模型](../../packages/spark-report/src/output-source.ts#L54)。<br>仓内直接依赖为spark-data。 | [03-07-08-02](03-07-08-02-report-output.md#现状与建设计划) 报表与导出 | [03-04-05-02](03-04-05-02-data-execution.md#现状与建设计划) 多视图回执核验 | 已确认与回读失败分开处理。仍需正式生成和产物合同。 |
| [spark-page-delivery](../../packages/spark-page-delivery/package.json) <a id="package-spark-page-delivery"></a><br>[主入口](../../packages/spark-page-delivery/src/index.ts) | 页面工具发布清单、快照核对与原次恢复。 [page-tool-publication.ts 369](../../packages/spark-page-delivery/src/page-tool-publication.ts#L369)、[use-page-design.ts 325](../../src/views/features/application/application-function-management/ui/page-design/use-page-design.ts#L325)<br>仓内直接依赖为spark-data、spark-files、spark-json-document、spark-project-model、spark-utils。 | [04-01-03-02](04-01-03-02-page-runtime.md#现状与建设计划) 页面交付 | [03-02-04-02](03-02-04-02-design-adoption.md#现状与建设计划) 设计发布移交 | 保留工具来源和调用证明，整组一致才允许装载。 |
| [vite-plugin-spark-catalog](../../packages/vite-plugin-spark-catalog/package.json) <a id="package-vite-plugin-spark-catalog"></a><br>[主入口](../../packages/vite-plugin-spark-catalog/src/index.ts) | 提供扫描范围、排除项、加载策略常量及命名工具。Vite 配置和构建脚本消费。 [vite.config.ts 156](../../vite.config.ts#L156)、[vite-plugin-spark-components.ts 274](../../tools/vite-plugin-spark-components.ts#L274)<br>仓内直接依赖为无。 | 仅参与构建 | [05-01-03-02](05-01-03-02-component-interactions.md#现状与建设计划) 组件运行与构建 | 由标准组件包接收，联验扫描、命名、注册与重名处理。构建工具不承担组件运行、权限或 ClassModel 服务。 |

[包项目的业务边界](../../docs/architecture/appworks-project-planning/platform-capability-projects.md#2-从业务需求确定包的边界)列出每项公共决定、应用保留的差异及失效反例。按[减负与稳定性验收](../../docs/architecture/appworks-project-planning/platform-capability-projects.md#51-主项目减负与稳定性验收)核一条规则有几处实现、变更波及哪些应用、恢复是否重发、旧消费者能否独立工作。

**从职责看现有承载。** 15 项由独立包主责。其余四项分别由[平台适配](01-01-04-02-service-adaptation.md#现状与建设计划)、[应用设计工作台](03-02-04-02-design-adoption.md#现状与建设计划)、[服务合同库](03-04-06-02-service-evidence.md#现状与建设计划)与[外部服务接入](03-07-09-02-external-outcomes.md#现状与建设计划)承担。根应用负责组合，另见[平台组合宿主](01-01-05-02-platform-assembly.md#现状与建设计划)。分包判断以独立约束、实际调用和异常恢复为据。

**怎样读计划。** 下表按业务职责查项目。[技术合同与现有包对应表](../../docs/architecture/code-map/README.md#策划包项目的实施落点)保留策划代号。2026-12-13 对照主仓源码 `9ebd807acf21`，19 个包项目共 87 项建设内容，组合宿主另有 5 项。每项只标当前优先动作。“验证复用”表示有可追踪实现，待接收方复验。“补齐功能”表示需要补交付或串联现有环节。“核定合同”表示缺正式条件或回执证据。“解除限制”标明当前路径中的具体限制。同一处限制可能影响多个项目。各项沿用原 WBS 编号。2026-12-16 复核直达入口后，87 项中，验证复用 37 项、补齐功能 17 项、核定合同 25 项、解除限制 8 项。这些数字保留编制时的分类。查剩余工作时，先按原编号核对应节点的验收记录，再看[八项交付的证据边界](#八项交付的证据边界)。

### 包项目功能与计划

当前规划有 19 个包项目、1 个组合宿主。仓内现有 16 个包，包含构建插件。一项能力可以由多个包和宿主共同提供。点击项目看合同、直接依赖与所有消费者，点击功能看逐项源码、差距和建设动作，按行内编号回到输入、办理、输出及失败条件。从[供给与首个接收方对照](../../docs/architecture/appworks-project-planning/platform-capability-projects.md#对应计划节点)可查每个项目交给谁、在哪个交付点核什么。首个接收节点负责业务复验，版本变化还须核其他受影响消费者。

2026-12-30 [第 1358 批](../data-space-retirement-ledger.md#appworks-ai-1358)（工作包 02、20）。[蓝图逐项采纳](03-02-03-02-ai-candidates.md#03-02-03-02-02)按独立节点或联动组审查。只保存最终批准的节点，拒绝项保留原稿。名称和说明修订后重新确认，页面只接收原批回读成功的来源。需求修订与附件的正式归属另验，维度最后研究。

2026-12-30 [第 1357 批](../data-space-retirement-ledger.md#appworks-ai-1357)（工作包 02、20）。[人工采纳](03-02-03-02-ai-candidates.md#03-02-03-02-06)明确未应用时退出原批核验，只撤回未变的暂存，保留后来人工修改。[中断恢复](03-02-03-02-ai-candidates.md#03-02-03-02-10)分别核原命令和工具消息，已拒绝的批次不能由另一次同值保存转成成功。维度最后研究。

2026-12-30 [第 1356 批](../data-space-retirement-ledger.md#appworks-process-1356)（工作包 10、16）。[原实例](03-07-06-02-process-instance.md#03-07-06-02-02)可由已发布动作按业务行保存的正式实例号复查当时事件和可见步骤。[普通撤回](03-07-07-02-decision-tracking.md#03-07-07-02-04)可由收发双方独立查证，恢复轮次不明时不认领新后继。维度最后研究。

2026-12-30 [第 1355 批](../data-space-retirement-ledger.md#appworks-excel-1355)（工作包 12）。[Excel 原件复查](03-07-05-02-batch-results.md#03-07-05-02-02)对版式解析完整、网格受限的原件按原文件补读。第 2,009 行和第 129 列已在本地定位。按同批全部可见分表复查，改量、撤权或仍截断时中止。拆并、改键和逐项续办须查原次结果。维度最后研究。

2026-12-30 [第 1354 批](../data-space-retirement-ledger.md#appworks-reference-1354)（工作包 02、06）。[字典定义](03-06-07-02-resource-references.md#03-06-07-02-02)按原归属区分删除、受限、未查到和标记异常。[撤回改选](03-06-07-02-resource-references.md#03-06-07-02-04)只处理原行的未提交字段或成员。保留其他业务编辑，失联或已确认后仅核原次。单条停用与正式撤销依据另核。维度最后研究。

2026-12-30 [第 1353 批](../data-space-retirement-ledger.md#appworks-ai-1353)（工作包 02、20）。[策划蓝图](03-02-03-02-ai-candidates.md#03-02-03-02-06)按采纳时的项目、视图与键集接收原批回执。[工具复查](03-02-03-02-ai-candidates.md#03-02-03-02-10)在已确认保存但回读存在差异时保留原组。复核只读，不重发。双工作区最终写条件和跨刷新原次凭据仍待查证。维度最后研究。

2026-12-30 [第 1352 批](../data-space-retirement-ledger.md#appworks-process-1352)（工作包 10、16）。[数据流程](03-07-06-02-process-instance.md#03-07-06-02-02)保留迟到的实例和每次查到的节点执行，[审批办理](03-07-07-02-decision-tracking.md#03-07-07-02-03)按原分支和所选人核复查时的步骤键。缺失或替换后不沿用旧结论，恢复原键可复查。执行人不可读不确认无人办理。维度最后研究。

2026-12-30 [第 1351 批](../data-space-retirement-ledger.md#appworks-excel-1351)（工作包 12）。[Excel 导入与恢复](03-07-05-02-batch-results.md#03-07-05-02-02)从原业务行或参数行指定目标复查。换批后仅交付原文件和分表登记，查证中途换批即停。未核到逐行结果和续办范围前不重发。维度最后研究。

2026-12-30 [第 1350 批](../data-space-retirement-ledger.md#appworks-dictionary-1350)（工作包 02、06）。[字典选值与引用](03-06-07-02-resource-references.md#03-06-07-02-02)复核遇到首项拒读，仍检查后续来源。写前保留草稿，写后保留原回执，按字段提示未读全和不可见。仍需原条目业务停用依据与原引用撤销记录。维度最后研究。

2026-12-30 [第 1349 批](../data-space-retirement-ledger.md#appworks-ai-1349)（工作包 02、20）。[项目策划](03-02-03-02-ai-candidates.md#03-02-03-02-02)可在原工作区重开后只核迟到的文件登记。消息查询失败时仍可按本人权限查原候选节点。工具组前序有缺项或已结束时，保留逐项记录和待核入口。修订引用、并发更新和持久回执仍须分别取证。维度最后研究。

2026-12-30 [第 1348 批](../data-space-retirement-ledger.md#appworks-approval-1348)（16 业务审批流程）。[同一原步骤重办](03-07-07-02-decision-tracking.md#03-07-07-02-03)按提交前已见的步骤键分出旧后继，详情按每次退回核恢复目标和转交。普通分支并发提交的生效次数、本人签收及原业务接续仍待证。计 53 项本地接通、13 项部分接通。维度最后研究。

2026-12-30 [第 1347 批](../data-space-retirement-ledger.md#appworks-flow-1347)（10 数据工作流）。[同页连续事件](03-07-06-02-process-instance.md#03-07-06-02-02)先核前次的同步回执和迟到步骤。只有原次核实成功后才单独确认新事件。保留原行防重，不复用原权限。核触发、步骤与结束共用这一修复。实际版本、人工签收和并发停发仍待核，计 53 项本地接通、13 项部分接通。按用户要求最后处理维度。

2026-12-29 [第 1346 批](../data-space-retirement-ledger.md#appworks-reference-1346)（02、06、12）。[字典](03-06-07-02-resource-references.md#03-06-07-02-02)按定义识别同类文本重码，独立保留其他来源。[多工作表](03-07-05-02-batch-results.md#03-07-05-02-02)按原节点、表和网格复核单行与原件页。维度方案按用户要求最后研究。四项均有新增可用路径，正式停用、撤销和逐行裁决仍待核。53 项本地接通、13 项部分接通。

2026-12-29 [第 1345 批](../data-space-retirement-ledger.md#appworks-planning-1345)（02、20）。[蓝图采纳](03-02-03-02-ai-candidates.md#03-02-03-02-06)单节点和多节点共用原查询与批准范围。[接续](03-02-03-02-ai-candidates.md#03-02-03-02-10)把迟到确认交回原请求，刷新后缺原凭据保留待核。53 项本地接通、13 项部分接通。最终写入的并发条件和跨刷新原操作证据待核。

2026-12-29 [第 1344 批](../data-space-retirement-ledger.md#appworks-navigation-1344)（01、02、08）。[核验直达](01-01-03-02-navigation-entry.md#01-01-03-02-03)本地接通。本人菜单与隐藏子功能独立读取，目录内嵌入和弹窗绑定原调用。15 包 66 项中本地接通 53 项、部分接通 13 项、缺交付 0 项。其余各项按下方[验收顺序](#公共包剩余功能的实施与验收顺序)列出 API 及第一处待核事实。

2026-12-29 [第 1343 批](../data-space-retirement-ledger.md#appworks-reference-1343)（本地合并验收通过）。工作包 02、06、12、20 分别核 V1 会话与字典引用的归属。覆盖本人重开、导航、桌面、宿主和 Excel 引用。

2026-12-29 [第 1342 批](../data-space-retirement-ledger.md#appworks-approval-1342)（主仓 main，本地合并验收通过）。工作包 16 按原节点和人数合同办理无人员结束分支，确认后按原键接续新查询，申请与接收双方分别核交接和打开时的实例状态。普通分支的服务端并发裁决及实际签收另核。

2026-12-29 [第 1341 批](../data-space-retirement-ledger.md#appworks-workflow-1341)（主仓 main，本地合并验收通过）。工作包 10 接通同一页面的新事件、后继执行复查及定义变更前后的可见历史比较。原事件不重发，按后继执行号仅返回该次步骤。实际版本、人工签收及停发裁决分别待核。66 项中 52 项本地接通，14 项部分接通。

2026-12-29 [第 1340 批](../data-space-retirement-ledger.md#appworks-excel-1340)（主仓 main，本地合并验收通过）。工作包 12 接通保留主键的逐行转换和同文件多次导入后的原次复查。重开前目标已换批，只查原文件和分表。14 项按请求、包内结果、接收端与重开差异分别处理。拆并改键及逐行续办仍待原记录。66 项中 52 项本地接通，14 项部分接通。

2026-12-29 [第 1339 批](../data-space-retirement-ledger.md#appworks-references-1339)（主仓 main，本地合并验收通过）。工作包 02、06 在独立核验后收回原查询的失效候选，已开页面和新实例按当次权限选用。14 项按原键识别、接收人重开、异常恢复分别验收。正式撤销范围和历史版本另查。66 项中 52 项本地接通，14 项部分接通。

2026-12-29 [第 1338 批](../data-space-retirement-ledger.md#appworks-dimension-1338)（主仓 main，本地合并验收通过）。工作包 07 启用维度规则前后核原结果和来源，独立重开可见本次定义版本。业务发生时的版本、归属及正式撤销范围另验。66 项中 52 项本地接通，14 项部分接通。

2026-12-29 [第 1337 批](../data-space-retirement-ledger.md#appworks-dictionary-1337)（主仓 main，本地合并验收通过）。工作包 02、06 按原字典复查已提交编码。业务端按原行与字段核对换键、改名、改码和不可见。66 项中 52 项本地接通，14 项部分接通。停用依据、不可见依赖和服务端并发唯一性仍待核。

2026-12-29 [第 1336 批](../data-space-retirement-ledger.md#appworks-ai-1336)（主仓 main，本地合并验收通过）。工作包 02、20 接通策划工具第二轮采纳、接续中断和刷新后的原节点核验。原工具组、连续答复和节点现值可分别核对，原操作终态仍待证。66 项中 52 项本地接通，14 项部分接通。

2026-12-29 [第 1335 批](../data-space-retirement-ledger.md#appworks-ai-1335)（主仓 main，本地合并验收通过）。工作包 02、20 接通蓝图纯修改批次的提交前原值检查与提交后逐项复核。尚缺服务按预期版本裁决的依据。66 项中 52 项本地接通，14 项部分接通。

2026-12-29 [第 1334 批](../data-space-retirement-ledger.md#appworks-ai-1334)（主仓 main，本地门禁通过，全量 1 项超时，原文件单独复测通过）。工作包 02、20 接通策划输入复核与个人文件按键重查。项目采用的原件及其版本仍须另证。66 项中 52 项本地接通，14 项部分接通。

2026-12-29 [第 1333 批](../data-space-retirement-ledger.md#appworks-approval-1333)（主仓 main，本地合并验收通过）。审批包和三处详情沿本人原步骤接通发起人、汇合接收人及贡献方的独立查证。66 项中 52 项本地接通，14 项部分接通。

2026-12-29 [第 1332 批](../data-space-retirement-ledger.md#appworks-dictionary-1332)（主仓 main，本地合并验收通过）。蓝图导航、桌面与宿主按字段消费八个字典。单项拒读不再隐藏其他候选，宿主保留处理方式与独立的属性输入。66 项中 52 项本地接通，14 项部分接通。

2026-12-29 [第 1331 批](../data-space-retirement-ledger.md#appworks-strategy-1331)（主仓 main，策略与定向验证）。[14 项接通步骤](#公共包剩余功能的实施与验收顺序)逐项列出起点、只读取证和验收出口。9 项与四个模型无关，5 项按用途分别恢复。未变更业务状态。

2026-12-29 [第 1330 批](../data-space-retirement-ledger.md#appworks-ai-1330)（主仓 main，本地合并验收通过）。策划工具回传失联或接续中断后可在原登录的同一标签页刷新，重查原操作消息。仍需独立确认服务持久关联、生成终态和蓝图的分项保存。66 项中本地接通 52 项，部分接通 14 项。

2026-12-28 [第 1329 批](../data-space-retirement-ledger.md#appworks-workflow-1329)（主仓 main，本地合并验收通过）。流程包和主项目接通同一行再次触发后的指定历史核查。原请求受理、实际版本、分支裁决和人工签收仍需分别验证。66 项中本地接通 52 项，部分接通 14 项。

2026-12-28 [第 1328 批](../data-space-retirement-ledger.md#appworks-excel-1328)（主仓 main，本地合并验收通过）。批量包与主项目按原文件日志和目标主键分页，原参数行回包失联后可重开查第 27 个键。仍须由原操作证明逐行对应、失败与续办范围。66 项中本地接通 52 项，部分接通 14 项。

2026-12-28 [第 1327 批](../data-space-retirement-ledger.md#appworks-dictionary-1327)（主仓 main，本地合并验收通过）。字典在改选时确定条目。导航、桌面、宿主在保存前核原选择，原批确认后读取失败只复查。原类型停用依据、历史版本及完整撤销样本仍须分别核实。66 项本地接通 52、部分接通 14。

2026-12-28 [第 1326 批](../data-space-retirement-ledger.md#appworks-ai-1326)（主仓 main，本地合并验收通过）。同一登录下重开策划页可核原组工具消息与随后答复或新指令。已验证页面释放、迟到、跨项目、长编号和部分记录。浏览器刷新后的原操作关联与生成终态仍未确认。66 项本地接通 52、部分接通 14。

2026-12-28 [第 1325 批](../data-space-retirement-ledger.md#appworks-model-1325)（主仓 main，本地合并验收通过）。SPARK Data 提取业务主键与原生输出。Excel 和工作流共用建模与复查清单。五类来源均经本地独立重开，实际授权和逐项终态另核。66 项本地接通 52、部分接通 14。

2026-12-28 [第 1324 批](../data-space-retirement-ledger.md#appworks-excel-1324)（主仓 main，全量一项超时，原阈值单文件复验通过）。批量包与业务动作按原件页复核同批目标。两会话按应用读取 4 张物理表登记和所需字段，两个目录均未读到对应的 Excel 日志和工作流运行模型。未改实服。66 项仍为本地接通 52、部分接通 14。

2026-12-28 [第 1323 批](../data-space-retirement-ledger.md#appworks-tool-receipt-1323)（主仓 main，合并验收通过）。AI 包和策划窗口接入原会话工具消息核对，首轮及回传禁用自动重试。原 18 项中已有 4 项本地接通。当前 66 项仍为本地接通 52、部分接通 14。原操作终态及跨工作区接续独立验收。

2026-12-28 [第 1322 批](../data-space-retirement-ledger.md#appworks-approval-1322)（主仓 main，合并验收通过）。审批包与桌面、移动办理页按原选择复查后继，补齐抢签、强退、强撤和驳回状态，保留失联原回执。66 项中本地接通 52 项，部分接通 14 项。普通分支仍须原次并发裁决和后继签收。

2026-12-28 [第 1321 批](../data-space-retirement-ledger.md#appworks-workflow-1321)（主仓 main，合并验收通过，根全量首次有一项超时）。流程包和业务页接通手动发起、原事件查证、逐步交付与迟到重开。66 项中本地接通 52 项，部分接通 14 项。可见同事件实例不证明失联命令获受理、实际执行版本或人工签收。

2026-12-28 [第 1320 批](../data-space-retirement-ledger.md#appworks-excel-1320)（主仓 main，合并验收通过）。批量包与设计器接通完整的试算问题表，原批复核按唯一直接键定位原工作表行。66 项中本地接通 52 项，部分接通 14 项。原件同键不裁决逐行写入，事件实例仍需异步执行版本，普通审批须验并发有效决定和签收。

2026-12-28 [第 1319 批](../data-space-retirement-ledger.md#appworks-dictionary-1319)（主仓 main，合并验证有一项超时，原文件复验通过）。补齐导航宿主参数处理方式的选用和重选，蓝图八个字典值写前、写后均按原条目核查。66 项中本地接通 52 项，部分接通 14 项。不可见不能推断逐项停用，维度原归属与撤销仍须独立证实。

2026-12-28 [第 1318 批](../data-space-retirement-ledger.md#appworks-blueprint-1318)（主仓 main，合并验收通过）。AI 项目策划窗口接通原批新增与修改的逐项查证。批次回执和当前值是否相符分别核对，缺回执不清除原批。66 项中本地接通 52 项，部分接通 14 项。普通修改按原版本裁决并发和跨会话恢复仍待证。

2026-12-28 [第 1317 批](../data-space-retirement-ledger.md#appworks-approval-1317)（主仓 main，合并验收通过）。申请人与办理人可按本人步骤从业务详情、运行详情和办理页独立核交接，空接收人与实际签收分开。原 66 项中本地接通 52 项，部分接通 14 项。普通分支的并发决定与原业务实际消费仍待证。

2026-12-28 [第 1316 批](../data-space-retirement-ledger.md#appworks-excel-1316)（主仓 main，合并验收通过）。导入业务页按正式日志投影、应用库表和分表明细独立核指定目标。首屏之外的正式主键可精确复读。66 项中本地接通 52 项，部分接通 14 项。转换后逐源行的对应关系仍待证。

2026-12-28 [第 1315 批](../data-space-retirement-ledger.md#appworks-event-1315)（主仓 main，合并验收通过）。按独立事件键从正式业务行反查工作流实例，原行、起点和后继分步核实。原 66 项中本地接通 52 项，部分接通 14 项。原次实际版本和人工接收另验。

2026-12-28 [第 1314 批](../data-space-retirement-ledger.md#appworks-contract-cleanup-1314)（主仓 main，合并验收通过）。项目入口和页面工具统一读写范围，异步失效不暂存。清理重复和空断言，属性约束转双侧编译，模型验收先比对实际收集。原编号按实际交付条件计数。

2026-12-28 [第 1313 批](../data-space-retirement-ledger.md#appworks-navigation-mode-1313)（主仓 main，合并验收通过）。工作包 01、02 接通本人菜单与新窗口，原生和配置页同核已保存的打开方式。弹窗与嵌入仍需发起关系，保留原编号。已清理过时队列和失效定位。

2026-12-27 [第 1312 批](../data-space-retirement-ledger.md#appworks-creation-1312)（主仓 main，合并验收通过）。依新发现的原项目赋码顺序，按原定义键接通工作包 10 的首建和中断恢复。

2026-12-27 [第 1311 批](../data-space-retirement-ledger.md#appworks-handoff-1311)（主仓 main，合并验收通过）。按文件名展开 15 项。正式接入 V1 工具分项、Excel 即时导入和工作流同步执行，已办及传阅按实例外键独立查模型。15 包 66 项保持 51 本地接通、15 部分接通、0 缺交付。

2026-12-27 [第 1310 批](../data-space-retirement-ledger.md#appworks-handoff-1310)（主仓 main，合并验收通过）。按文件名展开 16 项，10 项有本地调用变化。应用蓝图移交新增独立运行装载，15 包 66 项现为 51 本地接通、15 部分接通、0 缺交付。

2026-12-27 [第 1309 批](../data-space-retirement-ledger.md#appworks-handoff-1309)（主仓 main，四包 54 项、五组跨层、全仓门禁及根测试 21,272 项通过）。按文件名核 18 项。七项接入四个公共包及其主项目入口，固定批次与单次报表生成具备本地重开证据。15 包共 66 项，50 本地接通、16 部分接通。实服另核。

2026-12-27 [第 1308 批](../data-space-retirement-ledger.md#appworks-handoff-1308)核七份计划 20 项。目录发现与 PDF 复核接到独立重开。定时草稿、视图版本、导入目标、运行记录和审批后继接到主项目。48 本地、18 部分、0 缺交付。七组跨层通过，根全量一项超时后原文件 48 项复验通过。

2026-12-27 [第 1307 批](../data-space-retirement-ledger.md#appworks-handoff-1307)按平铺文件名核原 22 项。编号可按原分配续办并反查业务占用，文件可按同版双引用解除指定方案。限现有入口，46 本地、20 部分、0 缺交付。定版门禁和根全量 958 文件、21,246 项通过，实服另验。

2026-12-27 [第 1306 批](../data-space-retirement-ledger.md#appworks-handoff-1306)沿 9 个平铺节点复核 22 项。7 个公共包及主项目补原对象、版本、回读和恢复。14 项补步骤，7 项依据中 6 项落地检查、流程首建仅核证，另核第 1305 批模板关联。44 本地、22 部分、0 缺交付。入参及服务回包的校验纳入原接收路径。工程合并验收通过，实服另验。

2026-12-27 [第 1305 批](../data-space-retirement-ledger.md#appworks-template-digest-1305)把 Excel 导入基准绑定到模板内容摘要。同路径换字节、模板不可读、路径不能定位和切域后迟到摘要均拒绝固定或派发。工作簿文件名不能配批。固定批次仍部分接通，正式批次与逐行键待核。66 项仍为 44 本地、22 部分、0 缺交付。无监听根全量 958 文件、21,188 项一次通过，2,428.86 秒，退出 0。

2026-12-27 [第 1304 批](../data-space-retirement-ledger.md#appworks-scope-1304)按 10 份文件复核 23 项，15 项补实现。生效绑定本地接通，66 项为 44 本地、22 部分、0 缺交付。按原编号区分 14 项新增步骤、7 项待正式依据和 1 项保留现场。本地合并验收通过。pnpm run test:run --maxWorkers=2 无监听根全量 958 文件、21,188 项一次通过，2,169.76 秒，退出 0。

2026-12-27 [第 1303 批](../data-space-retirement-ledger.md#appworks-business-file-1303)按原 4 项接通已发布业务页、本人标签、原业务行和文件命令。Excel 提交与原批回读分开，报表可从选模板、确认出件到独立验件和下载。模板选择和持原回执再访问达到本地接收条件。[66 项功能](../data-space-retirement-ledger.md#appworks-package-lines-1263)为 43 本地接通、23 部分接通、0 缺交付。Excel 逐行结果与报表服务执行版待核。

2026-12-27 [第 1302 批](../data-space-retirement-ledger.md#appworks-local-integration-1302)按指定 16 项推进。领码和审批先纠正回包，再按平铺树处理 AI、字典、批量、工作流和报表。12 项已接入现有调用的本地步骤，Excel 导入及报表 3 项接至授权参数入口，仍缺正式业务调用方。报表生成与再访问由缺交付转部分接通。[66 项逐项结果](../data-space-retirement-ledger.md#appworks-package-lines-1263)为本地接通 41、部分接通 25、缺交付 0。授权与实服交付分开验收。门禁通过。定版根测 21,136 项通过、2 项超时，退出 1。按原限制单进程复测两文件 150 项全过，退出 0。

2026-12-26 公共包连续落地（已提交 `dc30153f0`）。标准同窗口跳转组件增加 `reloadDisplayLocation`。页面加载失败与应用启动失败的重新加载改走该封装，不再直调 `location.reload`。反例先失败：默认重新加载未出现 `r-location`，两处宿主仍直调 `location.reload`。改后定向 page-context-inputs 57 项、page-load-error-reload 2 项、spark-component 40 文件 536 项、跨层 57＋2 项、`pnpm run verify` 通过，含 verify:class-model。定版 `pnpm exec vitest run --maxWorkers=3` 956 文件 21,112 项通过。待推送。第 2 批后扫描：页面与包内默认重新加载、桌面通知、同窗口跳转、新标签打开、全屏、剪贴板、文件下载已收进标准组件；剩余是缺权限载荷正式含义、双企业绑定、弹窗/嵌入本人入口、正式发布版本、导入批次键、流程触发实例键、报表正式出件、文件引用解除等外部合同项。

2026-12-26 无监听全量测试（已提交 `167a22168`，记录 `082358d76`）。场景中间件测试改进程内请求，组件加载与热更新 Vite 实例关闭 WebSocket，根测试加载监听守卫。定向 3 文件 15 项、`pnpm run verify` 通过。首轮 `pnpm run test:run` 因 worker 内存不足退出 1；定版 `pnpm exec vitest run --maxWorkers=3` 955 文件 21,108 项通过，无跳过、无监听尝试。已推送 `origin/main`、`gitlab/1031`、`github/master`，三端回读均为 `082358d766fc0d884b0bc76c69e71c34d319704a`。

2026-12-26 公共包连续落地（已提交 `c90f35a40`）。标准组件包登记 `r-desktop-notification`。默认 `$page.readDesktopNotificationPermission` / `requestDesktopNotificationPermission` / `showDesktopNotification` 走 `DisplayDesktopNotification`；宿主覆盖优先，失败上抛。应用壳通知组合式改走标准封装。本轮按持续研发指令不跑会 `listen` 的全量 `test:run`；定向 page-context-inputs 55 项、use-notifications-desktop 7 项、spark-component 40 文件 534 项、跨层 55＋7 项、`pnpm run verify` 通过。已推送 `origin/main`、`gitlab/1031`、`github/master`。第 1 批后扫描：页面与包内默认桌面通知、同窗口跳转、新标签打开、全屏、剪贴板、文件下载已收进标准组件；剩余是缺权限载荷正式含义、双企业绑定、弹窗/嵌入本人入口、正式发布版本、导入批次键、流程触发实例键、报表正式出件、文件引用解除等外部合同项。

2026-12-26 公共包连续落地（已提交 `948002b01`）。标准组件包登记 `r-fullscreen`。默认 `$page.toggleFullscreen` 走 `DisplayFullscreen`；宿主覆盖优先，失败上抛。应用壳全屏动作改走页面服务。本轮按持续研发指令不跑会 `listen` 的全量 `test:run`；定向 page-context-inputs 51 项、application-switch 27 项、spark-component 40 文件 530 项、跨层 51＋27 项、`pnpm run verify` 通过。已推送 `origin/main`、`gitlab/1031`、`github/master`。第 2 批后扫描：页面与包内默认同窗口跳转、新标签打开、全屏、剪贴板、文件下载已收进标准组件；剩余是缺权限载荷正式含义、双企业绑定、弹窗/嵌入本人入口、正式发布版本、导入批次键、流程触发实例键、报表正式出件、文件引用解除等外部合同项。

2026-12-26 公共包连续落地（已提交 `36677500d`）。标准组件包登记 `r-location`。默认 `$page.assignUrl` / `replaceUrl` 走 `DisplayLocation`；宿主覆盖优先，失败上抛。导航跨域自开、退出回首页和 401 回首页改走标准组件。本轮按持续研发指令不跑会 `listen` 的全量 `test:run`；定向 page-context-inputs 47 项、use-navigation-actions 9 项、application-switch 26 项、auth-state-guard 39 项、spark-component 40 文件 526 项、spark-app 17 文件 137 项、跨层 47＋9 项、`pnpm run verify` 通过。已推送 `origin/main`、`gitlab/1031`、`github/master`。

2026-12-26 公共包连续落地（已提交 `5ad102662`）。应用导航新标签与外链页“新标签打开”改走标准 `openDisplayLink`，不再直调 `window.open`。本轮按持续研发指令不跑会 `listen` 的全量 `test:run`；定向 use-navigation-actions 8 项、spark-app 17 文件 136 项、跨层 43＋8 项、`pnpm run verify` 通过。已推送 `origin/main`、`gitlab/1031`、`github/master`。

2026-12-26 公共包连续落地（已提交 `2458bae5a`）。标准组件包登记 `r-link-opener`。默认 `$page.openUrl` 走 `DisplayLinkOpener`；宿主覆盖优先，失败上抛。应用管理页打开链接改走页面服务，不再直调 `window.open`。本轮按持续研发指令不跑会 `listen` 的全量 `test:run`；定向 page-context-inputs 43 项、application-address-settings 14 项、spark-component 40 文件 522 项、跨层 43＋14 项、`pnpm run verify` 通过。已推送 `origin/main`、`gitlab/1031`、`github/master`。

2026-12-26 公共包连续落地（已提交 `705eabf4e`）。标准组件包登记 `r-file-download`。默认 `$page.downloadFile` 走 `DisplayFileDownload`；宿主覆盖优先，失败上抛。文件管理页下载改走页面服务，不再自行创建 `<a download>`。本轮按持续研发指令不跑会 `listen` 的全量 `test:run`；定向 page-context-inputs 39 项、file-data-resource 21 项、spark-component 40 文件 518 项、跨层 39＋21 项、`pnpm run verify` 通过。已推送 `origin/main`、`gitlab/1031`、`github/master`。

2026-12-26 公共包连续落地（已提交 `eb89a4ed0`）。应用壳不再覆盖 `showDialog`/`selectEntities`，生产路径改走标准对话框与标准选择组件；删除 spark-app 重复的 `AppPageUiHost`。本轮按持续研发指令不跑会 `listen` 的全量 `test:run`；定向身份页、脚本寿命、选择器缓存、办理人选择、文件选择、应用切换，spark-app 136 项、spark-component 514 项、跨层 35＋32 项、`pnpm run verify` 通过。已推送 `origin/main`、`gitlab/1031`、`github/master`。

2026-12-26 公共包连续落地（已提交 `69881a420`）。工作流设计、数据空间列表和数据空间设计三处原生页复制改走 `pageService.copyText`，宿主覆盖优先，不再直调 `navigator.clipboard`。本轮按持续研发指令不跑会 `listen` 的全量 `test:run`；定向 workflow-designs、catalog、设计页复制反例与 native 设计页回归、跨层 35＋77 项、`pnpm run verify` 通过。已推送 `origin/main`、`gitlab/1031`、`github/master`。

2026-12-26 公共包连续落地（已提交 `0d154a649`）。标准组件包登记 `r-clipboard`。默认 `$page.copyText` 走 `DisplayClipboard`；宿主 `pageService.copyText` 优先，失败上抛，不改走默认剪贴板。剪贴板不可用或写入拒绝明确失败。本轮按持续研发指令不跑会 `listen` 的全量 `test:run`；定向 page-context-inputs 与 page-components-access 46 项、spark-component 40 文件 514 项、跨层 35＋11 项、`pnpm run verify` 通过。已推送 `origin/main`、`gitlab/1031`、`github/master`。

2026-12-26 公共包连续落地（已提交 `81d904c68`）。标准组件包登记 `r-file-picker`。默认 `$page.browseFiles` 走 `DisplayFilePicker`，默认 `uploadFiles` 在未传入文件时也走同一选择器；宿主覆盖优先，失败上抛。取消返回空数组，上传仍只做传输，不提交 DataSet。根测试首轮 `pnpm run test:run` 有 4 项超时，独立复跑超时文件通过；定版 `pnpm exec vitest run --maxWorkers=3` 954 文件 21,073 项通过。已推送 `origin/main`、`gitlab/1031`、`github/master`。

2026-12-26 公共包连续落地（已提交 `9a3a0e752`）。标准组件包登记 `r-selector`。默认 `$page.selectEntities` 走 `DisplaySelector`，宿主 `pageService.selectEntities` 优先；宿主失败上抛，不改走默认选择框。取消、关闭、中止返回 `null`，确认空选择返回空数组。根测试首轮 `pnpm run test:run` 因 worker 内存不足失败，独立复跑失败文件通过；定版 `pnpm exec vitest run --maxWorkers=3` 954 文件 21,068 项通过。已推送 `origin/main`、`gitlab/1031`、`github/master`。

2026-12-25 公共包连续落地（已提交 `31d4e8fdb`）。标准组件包登记 `r-message-box`。默认 `$page.showConfirm` / `showAlert` / `showPrompt` / `showDialog` 走 `DisplayMessageBox`，宿主 `confirmService` 与 `pageService.showDialog` 优先；宿主失败上抛，不改走默认框。用户取消或关闭仍是业务结果，意外失败上抛。根测试首轮 `pnpm run test:run` 因 worker 内存不足 1 项超时，独立复跑超时文件通过；定版 `pnpm exec vitest run --maxWorkers=3` 954 文件 21,063 项通过。已推送 `origin/main`、`gitlab/1031`、`github/master`。

2026-12-25 公共包连续落地（已提交 `7f0fb2541`）。标准组件包登记 `r-message` 与 `r-loading`。默认 `$page.showMessage` 走 `DisplayMessage`，宿主 `messageService` 失败上抛，不再改走另一条轻提示。默认 `$page.showLoading` 走 `DisplayLoading` 全局遮罩，嵌套开关按次数关闭；宿主 `pageService.showLoading` 优先。根测试首轮 `pnpm run test:run` 因 worker 内存不足 7 项超时，独立复跑 5 个失败文件通过；定版 `pnpm exec vitest run --maxWorkers=3` 954 文件 21,059 项通过。已推送 `origin/main`、`gitlab/1031`、`github/master`。

2026-12-25 公共包联测。级联字段不可读时拒绝新增子行。点击自动首行会更新选择来源，服务提供商配置页确认后按原键显式选中认证行。对话框及导航失败交调用方处理，默认实体选择走标准组件。

2026-12-25 公共包连续落地（本地已验）。文件字段与实体选择在缺页面服务时明确失败。根测试 `--maxWorkers=3` 954 文件 21,034 项通过。随后对现有网关做只读回读：当前人登录成功，无应用目录查询不带 `X-AppId` 返回 73 条，带 `X-AppId` 收成 1 条；`GetNavigationMenus` 返回本人菜单。未写业务数据。

2026-12-25 公共包连续落地（本地已验）。动作执行器在缺页面服务、路由或弹窗时明确失败。根测试 `--maxWorkers=3` 953 文件 21,031 项通过。剩余项按现有后端做实服回读，不扩展服务。

2026-12-23 [第 1301 批](../data-space-retirement-ledger.md#appworks-formal-source-1301)（工作包 04、05，I-02，T-07、T-33，本地已验）。核正式模型、物理登记和主键的可读性、同源性与复查消费。根 20,892 项、15 包 3,689 项通过。双企业生效范围仍待服务证明。

2026-12-23 [第 1300 批](../data-space-retirement-ledger.md#appworks-agent-turn-binding-1300)（工作包 02、20，I-03，DX-18，本地已验）。工作台和 spark-ai 按服务受理轮次与实际工具子轮次核回传、采纳和中断。已记录的说明文字不再触发工具，完成摘要不再重复回传。根 20,844 项、15 包 3,673 项通过，正式修订与跨会话查证另验。

2026-12-23 [第 1299 批](../data-space-retirement-ledger.md#appworks-navigation-scope-1299)（工作包 01、02，I-01、I-05，本地已验）。按请求应用、父键及维护状态核正式导航，修复错误分组仍可直达和入口变更后继续交付旧页面的问题。根 20,829 项、15 包 3,670 项通过。弹窗、嵌入仍待核。

2026-12-23 [第 1298 批](../data-space-retirement-ledger.md#appworks-consumer-paths-1298)（工作包 01、02、05、13，P09，本地已验）。修复合同登记漏报和测试混入，原 27 项关联 34 条路径均找到参考映射，22 条可定位前端路径，其余 12 条逐条核实用途。未新增业务派发。根 20,811 项、15 包 3,670 项通过。

2026-12-23 [第 1297 批](../data-space-retirement-ledger.md#appworks-rule-source-1297)（工作包 07、P12，本地已验）。维度规则按事件核有效来源及同码定义，新增映射核版本，既有来源即使只改明细也须核原主行。正常一次提交，旧版本停止写入。原 27 项的 34 条服务路径中 22 条可定位前端源码。根 20,800 项、15 包 3,670 项通过。

2026-12-23 [第 1296 批](../data-space-retirement-ledger.md#appworks-source-handoff-1296)（工作包 07、P12，本地已验）。来源绑定交给事件和提交协议时核原事件、模型或合同、载荷及绑定版本。未写保留草稿，已确认只重读。另在规则启用页复现异常来源仍可被接受。根 20,744 项、15 包 3,656 项通过。

2026-12-23 [第 1295 批](../data-space-retirement-ledger.md#appworks-source-mapping-1295)（工作包 07、P12，本地已验）。维度来源按原绑定核字段映射。模型和平台事件均在首次写入前重查，回读不符时保留原回执，只重读。另复现事件和提交协议独立打开时各漏核一项。根 20,680 项、15 包 3,634 项通过。

2026-12-23 [第 1294 批](../data-space-retirement-ledger.md#appworks-source-collections-1294)（工作包 07、P12，本地已验）。蓝图来源绑定在子集合与父候选读全后才交给事件和协议。验启用、删除、改动草稿、回读换父和新实例重开。原 27 项按文件名复核，纠正导航实际接口。根 20,631 项、15 包 3,620 项通过。

2026-12-23 [第 1293 批](../data-space-retirement-ledger.md#appworks-dictionary-hierarchy-1293)（工作包 07、P12，本地已验）。已有映射按同一字典类型核父链、循环与不可读字段。切换、重开和迟到结果已核。根 20,598 项及 15 包 3,610 项通过。

2026-12-23 [第 1292 批](../data-space-retirement-ledger.md#appworks-definition-version-1292)（工作包 07、P12，本地已验）。定义维护与来源和规则读取共用正整数版本校验，提交前复核原版、期间和状态。未设限数字框不再改写草稿。根 20,581 项及 15 包 3,597 项通过。

2026-12-23 [第 1291 批](../data-space-retirement-ledger.md#appworks-directory-save-1291)（工作包 07、P12，本地已验）。定义和分类新增、改码时已处理开窗后占用与旧编码空白差异。未派发的原窗草稿可修正，文件控件值类型已复核。根 20,558 项及 15 包 3,589 项通过。

2026-12-23 [第 1290 批](../data-space-retirement-ledger.md#appworks-directory-check-1290)（工作包 07、P12，本地已验）。维度定义与分类删除已核原查询、四处引用范围和最终可删状态，停用历史定义重开与原回执恢复通过。根 20,529 项及 15 包 3,576 项通过。

2026-12-23 [第 1289 批](../data-space-retirement-ledger.md#appworks-rule-activation-1289)（工作包 07、P12，本地已验）。维度规则首次启用已重查事件，固定编码逐码核唯一可用定义，零派发重试核同键、同版与期间。原次读取和新实例重开通过。根 20,509 项及 15 包 3,574 项通过。
2026-12-22 [第 1288 批](../data-space-retirement-ledger.md#appworks-dimension-validity-1288)（本地已验）。工作包 07、P12。补维度来源选择与规则启用的有效期核对，保留历史绑定，不改变正式归属。 同版改期在原绑定写入前拦截，刷新保留草稿，按键回读和重开通过。根 20,485 项及 15 包 3,571 项通过。
2026-12-22 [第 1287 批](../data-space-retirement-ledger.md#appworks-planning-files-1287)（本地已验）。02、T-24，03-02-01 与 03-06-09-02-02。核实并接通本人 DOCX 的独立登记与受权重查，保留原项目绑定。 文件包与工作台跨层 14、53 项通过，登记后两个独立工作区核对通过。
2026-12-22 [第 1286 批](../data-space-retirement-ledger.md#appworks-import-log-1286)（本地已验）。工作包 12 沿现存正式批次补 Excel 查询，不依赖导入回执传回日志键。 导入日志核对覆盖同号异类、跨页、换域和作废期间的变化。根回归 20,427 项和 15 包 3,550 项通过，尚待本人在已登记两表的原空间重开。
2026-12-22 [第 1285 批](../data-space-retirement-ledger.md#appworks-integration-1285)（本地已验）。沿原 27 项核实际服务，补回漏扫的 16 条路由。原编号改由登记表回读，流程按已知实例核节点，PDF 按历史清单核原件，报表按启用空间核主表与明细。15 包 66 项为本地接通 40、部分接通 24、缺交付 2。实服、业务裁决与正式出件另验。
2026-12-22 [第 1284 批](../data-space-retirement-ledger.md#appworks-connections-1284)（本地已验）。原 27 项中 9 项补接，涉及字典归属、明细规则试算、ZIP 原件与证据、审批汇合与退回、报表应用引用。修正共享字典字段范围后，15 包 3,543 项及根回归 20,399 项通过。两项报表交付和其余未满足的条件按原编号保留。

[15 个实体包与接收方](../data-space-retirement-ledger.md#appworks-package-function-review)覆盖 66 条计划功能。[第 1299 批](../data-space-retirement-ledger.md#appworks-navigation-scope-1299)已接导航返回的所属应用、父键和维护信息，保留弹窗和嵌入的联合验证。[第 1298 批](../data-space-retirement-ledger.md#appworks-consumer-paths-1298)已纠正静态调用漏报，原 27 项的 34 条映射均有服务源码依据。产品路径、原次回执、实服验收分开核算。[第 1297 批](../data-space-retirement-ledger.md#appworks-rule-source-1297)规则启用按事件查有效来源，新增映射核原版本，已有绑定写前重查主行。[第 1296 批](../data-space-retirement-ledger.md#appworks-source-handoff-1296)事件和提交协议已核原绑定。[第 1295 批](../data-space-retirement-ledger.md#appworks-source-mapping-1295)来源映射已核原绑定、同键换目标和未编辑行回读。[第 1294 批](../data-space-retirement-ledger.md#appworks-source-collections-1294)蓝图来源集合核明细、父候选和回读归属。[第 1293 批](../data-space-retirement-ledger.md#appworks-dictionary-hierarchy-1293)维度中心已有映射可检查同类型父链和循环。[第 1292 批](../data-space-retirement-ledger.md#appworks-definition-version-1292)定义保存、规则与来源引用已共用版本校验。数字框不再把未设限的大值改写成安全整数上限。[第 1291 批](../data-space-retirement-ledger.md#appworks-directory-save-1291)定义与分类已复查新增和改码时的占用。记录预检拒绝且确认未派发时保留单行草稿，文件控件值类型不再随编译顺序变化。[第 1290 批](../data-space-retirement-ledger.md#appworks-directory-check-1290)维度删除已复核原版本、有效期和引用范围，跨权限依赖仍需服务裁决。[第 1289 批](../data-space-retirement-ledger.md#appworks-rule-activation-1289)接通规则启用前的事件和固定定义复核，动态取码与历史版本仍待服务验证。[第 1288 批](../data-space-retirement-ledger.md#appworks-dimension-validity-1288)补齐维度有效期复查和原草稿刷新，正式归属与适用版本仍待验证。[第 1287 批](../data-space-retirement-ledger.md#appworks-planning-files-1287)上传与登记在工作台完成本地接收。当前为 **41 项本地接通、23 项部分接通、2 项缺交付**。业务对象关联仍单独核对。[第 1286 批](../data-space-retirement-ledger.md#appworks-import-log-1286)可独立查已存 Excel 批次与原写入量，仍须核原方案版本和逐行去向。[第 1285 批](../data-space-retirement-ledger.md#appworks-integration-1285)按原交付条件复核。原编号分配已有查询、恢复与回写。两项均为报表，分别缺正式成果和交付后再访问。以下为历次记录。[第 1263 批按文件名逐项核对](../data-space-retirement-ledger.md#appworks-package-lines-1263)，35 项本地接通、27 项部分接通，4 项仍缺交付路径。[第 1264 批](../data-space-retirement-ledger.md#appworks-catalog-recovery-1264)复核分项交接，修复服务器登记撤权、原次核验、目录删除换选及回读恢复，功能条数不变。[第 1265 批](../data-space-retirement-ledger.md#appworks-tool-origin-1265)把 AI 原次派发交给蓝图、文件和场景定义的实际接收方。正式跨会话回读待证。[第 1266 批](../data-space-retirement-ledger.md#appworks-dictionary-origin-1266)核字典定义与条目归属，拦截定义被替换后的旧草稿和 AI 候选，保留原提交回执。[第 1267 批](../data-space-retirement-ledger.md#appworks-workflow-links-1267)统一技术工作流连线、输入和试跑的重复端点判断。[第 1268 批](../data-space-retirement-ledger.md#appworks-planning-revision-1268)将策划材料、节点路径和调用变更的判断交给项目模型，蓝图确认和页面审查共用。[第 1269 批](../data-space-retirement-ledger.md#appworks-numbering-records-1269)由编号包统一首次读取和回读的正式记录范围，拦截空键误建和同前缀多条记录。[第 1270 批](../data-space-retirement-ledger.md#appworks-snapshot-identity-1270)将工具和场景历史的原名、编号和下一版本校验交给文件包。[第 1271 批](../data-space-retirement-ledger.md#appworks-report-delete-1271)补报表整份删除的原键复核与只读恢复。[第 1272 批](../data-space-retirement-ledger.md#appworks-pdf-task-1272)补 PDF 请求与任务的双向核验。[第 1273 批](../data-space-retirement-ledger.md#appworks-operation-handoff-1273)接通第 18 页的同次派发、回查与返工预览。[第 1274 批](../data-space-retirement-ledger.md#appworks-component-guides-1274)修复设计器和 AI 指南同时漏列组合属性。[第 1275 批](../data-space-retirement-ledger.md#appworks-config-consumers-1275)按标准组件合同修复接口表单和报表列的配置。[第 1276 批](../data-space-retirement-ledger.md#appworks-dialog-controls-1276)恢复运行图步骤筛选与接口导入。[第 1277 批](../data-space-retirement-ledger.md#appworks-excel-input-1277)在原 Excel 设计器接通工作簿及配置复核。[第 1278 批](../data-space-retirement-ledger.md#appworks-dictionary-consumers-1278)补齐导航再选与 Excel 字典映射保存前复核。[第 1279 批](../data-space-retirement-ledger.md#appworks-physical-sources-1279)接通换表和字段引用确认后的目录复查。[第 1280 批](../data-space-retirement-ledger.md#appworks-partial-1280)逐项复核 27 项，修正 PDF 规则与缺项、试跑对账、本人审批选择，另列 2 项联合验证、6 项跨端衔接、10 项服务待核和 4 项规则待定。[第 1281 批](../data-space-retirement-ledger.md#appworks-joins-1281)按文件名核 6 项跨端衔接及 2 项联合验证。7 项补调用，双节点同组补反例。15 包 66 项仍为本地接通 35、部分接通 27、缺交付 4。正式采纳、接收、撤销和取件另验。[第 1282 批](../data-space-retirement-ledger.md#appworks-contracts-1282)复核 10 项服务待核及 4 项规则待定，11 项改动相关生产代码，编号模拟补换键反例，另 2 项复核已有边界。正式登记、原次结果及业务裁决仍分开验收。本批将生成候选、按对象回读、页面声明、领取和打开 4 项转为本地接通，将 Excel 导入和审批双方查证 2 项转为部分接通。正式环境证据另核。

**公共能力优先**　按文件名中的数字段展开同一目录的计划树，先读父节点，再按“工作内容”中的编号依次进入子文件或就地办理末级项。实施时先核被其他项目共用的包，依赖相同时按编号排序。已验项沿用原证据。每个新增缺口由主责包修复，接收方用实际调用链复验，业务页面不重复实现。

1. **基础交付**　先统一身份、结果与结构。数据空间和服务合同可分别准备。数据空间先验证已有正式绑定，不等待可选来源目录。
2. **应用建设**　模型与组件的合同就绪后交页面装载。同步准备导航、适配、工作台与 AI。工作台取得候选，只有应用责任方可提交正式采用的设计。
3. **装配启用**　组合宿主接入正式入口和执行能力，按实际范围装载所选包。固定版本依赖先于发布，执行依赖先于调用。选配项由业务需求触发。
4. **逐项验收**　包内核正常、缺输入、失败及释放，再核实际调用链。记录合同版本、运行注入、兼容范围和所有消费者。涉及业务写入还须核正式回执、原键读回及独立使用。

| 范围 | 项目节点 | 功能与计划 | 首个接收节点 | 仓内接点 |
| --- | --- | --- | --- | --- |
| 组合宿主 | [01-01-05 平台组合宿主项目](01-01-05-platform-host.md) | [装配、启用、隔离与运维移交](01-01-05-02-platform-assembly.md#现状与建设计划) | [03-05 应用交付与工单联验](03-05-release.md) | [根应用装配](../../docs/architecture/code-map/README.md#project-platform-host) |
| 基础与数据 | [03-04-03 基础类型与结果约定包](03-04-03-foundation.md) | [对象身份与原次结果](03-04-03-02-identity-results.md#现状与建设计划) | [04-03 页面动作、回传与退出](04-03-actions.md) | [spark-utils](../../docs/architecture/code-map/README.md#project-p01) |
| 基础与数据 | [03-04-04 结构化数据包](03-04-04-structured-data.md) | [结构声明、校验和版本兼容](03-04-04-02-schema-validation.md#现状与建设计划) | [04-02 页面输入与视图绑定](04-02-bindings.md) | [spark-json-document](../../docs/architecture/code-map/README.md#project-p02) |
| 基础与数据 | [03-04-05 数据空间包](03-04-05-data-space.md) | [来源绑定、查询、编辑和回读](03-04-05-02-data-execution.md#现状与建设计划) | [04-02 页面输入与视图绑定](04-02-bindings.md) | [spark-data](../../docs/architecture/code-map/README.md#project-p03) |
| 应用与页面 | [03-03-03 应用模型与调用包](03-03-03-application-model.md) | [蓝图任务、参数映射及调用生命周期](03-03-03-02-node-invocation.md#现状与建设计划) | [04-02 页面输入与视图绑定](04-02-bindings.md) | [spark-project-model](../../docs/architecture/code-map/README.md#project-p04) |
| 应用与页面 | [05-01-03 标准组件包](05-01-03-standard-components.md) | [组件目录、字段绑定与交互](05-01-03-02-component-interactions.md#现状与建设计划) | [05-02 展示、输入、选择与反馈](05-02-interaction.md) | [spark-component 与目录插件](../../docs/architecture/code-map/README.md#project-p05) |
| 应用与页面 | [04-01-03 页面交付包](04-01-03-page-delivery.md) | [双形式页面、动作和返回](04-01-03-02-page-runtime.md#现状与建设计划) | [04-03 页面动作、回传与退出](04-03-actions.md) | [spark-page-delivery](../../docs/architecture/code-map/README.md#project-p06) |
| 应用与页面 | [01-01-03 应用壳与导航包](01-01-03-application-shell.md) | [目录、导航投影与直接进入](01-01-03-02-navigation-entry.md#现状与建设计划) | [03-03 蓝图节点与导航](03-03-blueprint.md) | [spark-app](../../docs/architecture/code-map/README.md#project-p07) |
| 建设与适配 | [03-02-03 AI 建设内核包](03-02-03-ai-kernel.md) | [智能会话、工具调度与应用候选](03-02-03-02-ai-candidates.md#现状与建设计划) | [04-01 页面设计、预览与发布](04-01-design.md) | [spark-ai](../../docs/architecture/code-map/README.md#project-p08) |
| 基础与数据 | [03-04-06 正式服务合同包](03-04-06-service-contracts.md) | [入口、提交和回读合同](03-04-06-02-service-evidence.md#现状与建设计划) | [02-02 应用使用与资源共享](02-02-app-use.md) | [服务合同台账](../../docs/architecture/code-map/README.md#project-p09) |
| 建设与适配 | [01-01-04 平台服务适配包](01-01-04-platform-adapters.md) | [会话、入口读取和执行能力注入](01-01-04-02-service-adaptation.md#现状与建设计划) | [03-04 数据空间与来源绑定](03-04-resources.md) | [宿主适配](../../docs/architecture/code-map/README.md#project-p10) |
| 建设与适配 | [03-02-04 应用设计工作台包](03-02-04-design-workbench.md) | [需求、数据策划、版本采纳和发布移交](03-02-04-02-design-adoption.md#现状与建设计划) | [03-05 应用交付与工单联验](03-05-release.md) | [设计工作区](../../docs/architecture/code-map/README.md#project-p11) |
| 按需选用 | [03-06-07 来源与参考数据包](03-06-07-capability-reference-data.md) | [来源发现、字典和维度选用](03-06-07-02-resource-references.md#现状与建设计划) | [02-02 应用使用与资源共享](02-02-app-use.md) | [spark-reference-data](../../docs/architecture/code-map/README.md#project-p12) |
| 按需选用 | [03-06-08 业务编号包](03-06-08-capability-identifiers.md) | [规则预览、正式领号和对象引用](03-06-08-02-number-allocation.md#现状与建设计划) | [03-05 应用交付与工单联验](03-05-release.md) | [spark-numbering](../../docs/architecture/code-map/README.md#project-p13) |
| 按需选用 | [03-06-09 文件与引用包](03-06-09-capability-files.md) | [上传、引用维护和只读打开](03-06-09-02-file-reference.md#现状与建设计划) | [04-03 页面动作、回传与退出](04-03-actions.md) | [文件执行](../../docs/architecture/code-map/README.md#project-p14) |
| 按需选用 | [03-07-05 导入与批量处理包](03-07-05-capability-batch.md) | [Excel 导入、PDF 校验及分项恢复](03-07-05-02-batch-results.md#现状与建设计划) | [04-03 页面动作、回传与退出](04-03-actions.md) | [spark-batch](../../docs/architecture/code-map/README.md#project-p15) |
| 按需选用 | [03-07-06 业务流程包](03-07-06-capability-process.md) | [流程定义、触发、实例与后继](03-07-06-02-process-instance.md#现状与建设计划) | [03-07 批量、流程与外部能力选配](03-07-business-options.md) | [工作流与流程](../../docs/architecture/code-map/README.md#project-p16) |
| 按需选用 | [03-07-07 审批办理包](03-07-07-capability-approval.md) | [人员任务、表单和审批决定](03-07-07-02-decision-tracking.md#现状与建设计划) | [02-02 应用使用与资源共享](02-02-app-use.md) | [spark-approval](../../docs/architecture/code-map/README.md#project-p17) |
| 按需选用 | [03-07-08 报表与导出包](03-07-08-capability-reporting.md) | [模板、正式生成与产物核验](03-07-08-02-report-output.md#现状与建设计划) | [03-06 数据、查询与文件选配](03-06-data-options.md) | [spark-report](../../docs/architecture/code-map/README.md#project-p18) |
| 按需选用 | [03-07-09 外部服务接入包](03-07-09-capability-integration.md) | [接口与渠道配置、外部执行和结果交接](03-07-09-02-external-outcomes.md#现状与建设计划) | [01-04 运行保障与故障恢复](01-04-operations.md) | [接口及渠道](../../docs/architecture/code-map/README.md#project-p19) |

2026-12-20 [逐项复核](../data-space-retirement-ledger.md#appworks-shared-host-1246)按文件编号核对了 19 个项目的 87 项建设内容。30 个页面将内置工具装载交给项目模型包。报表、模型定义及复制表将多视图回执核对交给数据包。服务器及库表目录也由数据包按原行核验。目录仍负责借助正式键重读，报表仍负责版本和模型绑定，发布页仍需整组发布证明。该批改动集中在当时 8 个实体包中的两个。

[第 1247 批](../data-space-retirement-ledger.md#appworks-capabilities-1247)依次复核其余 17 个项目。文件和流程图有独立输入、失败恢复和多个接收方，分别交给 [spark-files](#package-spark-files) 与 [spark-process](#package-spark-process)。另由现有包接管路由捕获、AI 候选保护和目录单选。

[第 1248 批](../data-space-retirement-ledger.md#appworks-domain-packages-1248)专核尚未独立的十项。参考数据、编号、导入批处理、审批、报表和页面交付已有独立包，运行与建设包合计 15 个。另四项保留原责任方，避免将会话、服务合同、人工采用或外部回执复制到包中。[第 1250 批](../data-space-retirement-ledger.md#appworks-edit-scope-1250)按计划文件名复核 87 项内容及 217 处源码定位。六个独立包已由宿主 46 个文件直接引用。整组编辑的完整性核对归数据包，场景文件的查询计数归项目模型包，分段顺序与类型匹配归编号包。

### 应用项目

| 范围 | 项目节点 | 交付和验收 |
| --- | --- | --- |
| 应用项目 | [01-02-03 平台管理应用项目](01-02-03-management.md) | 在指定租户办理平台治理，分别验证绑定、委派、本人入口与目标来源。 |
| 应用项目 | [03-05-04 工单应用项目](03-05-04-work-order.md) | 用同一工单应用验证建设全程、两家企业的独立绑定和同键隔离。 |
| 应用项目 | [03-05-05 SmartBid 标书应用项目](03-05-05-smartbid.md) | 分别交付人工投标、资源共享、受控 AI 和外部办理，按各项条件验收。 |

## 验收标准

### 实施时验证策划

每轮从接收人的实际操作验证方案。按本次授权打开指定版本后，接收人应能取得所需结果，并在失败时安全恢复。复核范围限于本批业务假设和受影响的交接。

1. 动手前按正式需求和实际接收人写出应看到的结果、不得发生的动作和一个能推翻方案的例子。独立确定预期，避免直接照抄旧代码或测试断言。
2. 实现中沿原业务键对照 API 合同、公共包、宿主和新实例。核正常交付，再核会导向相反结论的情形，如两次操作同值、部分拒绝、迟回或撤权。区分原始回执、当前值和下游采用，标清源码、夹具和实服各证明了什么。
3. 收尾按原编号记录假设、证据、结论和修正。需求明确而方案漏项时，同步修正主责节点、验收条件及下游引用，按授权范围修实现和用例。实现有误则保留原业务预期修代码。证据不足列明缺失事实。涉及业务取舍、权限或范围变化的只暂停相关动作。不得为通过测试删减需求或改分母。

2026-12-15 第 450 批（应用建设合并出口）。第 439～449 批本地合并回归通过，正式验收待补证。[应用建设](../../docs/architecture/appworks-project-planning/requirements-traceability.md#i-03)向[定义发布](03-05-release.md#验收标准)交接时逐项核对下表。

| 验收范围 | 本地证据 | 正式交接条件 |
| --- | --- | --- |
| 需求与 AI 设计 | [候选审查](03-02-03-02-ai-candidates.md#验收标准)核策划来源、版本和场景变更 | 同一需求修订串起原候选、人工采用差异、配置页发布和独立应用采用记录 |
| 页面与数据 | [页面输入](04-02-01-runtime-inputs.md#验收标准)核命名视图首读，[动作](04-03-actions.md#验收标准)核原行、确认和迟到回填 | 两企分别核原绑定、实际提交字段、分项回执和独立重开 |
| 导航与两类页面 | [节点恢复](03-03-03-02-node-invocation.md#验收标准)核同页双入口与宿主输入边界 | 补动态节点参数正式字段和回读样本，按菜单、弹窗、嵌入核配置页与 Vue 页实际版本及原引用 |
| 办理能力 | [流程入口](04-02-01-runtime-inputs.md#验收标准)验证字典与主视图条件隔离 | [选配项](03-07-business-options.md#验收标准)分别查原批次分项、审批决定、实际产物、外部请求终态及接收人，未选项不计通过 |

企业 A 建设工单应用 X，B 提需求。两家使用同一正式定义，各按本企业配置及资源办理。由[03-05 应用交付与工单联验](03-05-release.md)分别核完整接单、双企业同键隔离。由[01-03 公共开发能力与复用](01-03-shared-services.md)另核两个不同应用采用同一能力。所有适用子项都需有下游证据。[验收与回归核对](../../docs/architecture/appworks-project-planning/project-governance-regression.md)

### 八项交付的证据边界

2026-12-19 第 1217 批按[策划交付点](../../docs/architecture/appworks-project-planning/requirements-traceability.md#交付点对照)核对至第 1216 批。下表接续第 540 批，列出已验范围、责任方和恢复入口。编号用于追踪，不能据此重排已验工作。各项正式签收仍按原节点和[台账 A–F](../data-space-retirement-ledger.md#appworks-formal-acceptance-resume)核对。

本次核对 93 份计划、356 个节点。按策划矩阵的关联任务向下取叶节点，每个交付点内去重，跨点协作会重复出现。全树共有 263 个不同叶节点。下表的关联数用于定位核查范围，签收仍按原场景逐项判断。

| 交付点与关联叶节点数 | 本地证据可证明的范围 | 正式交接还要核什么 |
| --- | --- | --- |
| [企业接入](../../docs/architecture/appworks-project-planning/requirements-traceability.md#i-01) · 41 | [第 1148 批企业合验](02-tenant.md#验收标准)覆盖配置、人员引用及管理目标。默认入口改绑、清空或记录消失时回目录。[第 1236 批](../data-space-retirement-ledger.md#appworks-home-tabs-1236)核对固定首页与同节点详情，原生页和配置页均能独立关闭详情。[第 1237 批](../data-space-retirement-ledger.md#appworks-single-mode-1237)核对从多页签切到单页。后台首页有未完成操作时保留所有实例，核验后可重试。[第 1238 批](../data-space-retirement-ledger.md#appworks-navigation-exit-1238)在提交导航前复核等待期间产生的修改，保留原调用，告知原因并允许重试。[第 1239 批](../data-space-retirement-ledger.md#appworks-config-navigation-1239)恢复带场景参数的配置页导航层级，同名工单共用工具时只选中当前节点。[第 1240 批](../data-space-retirement-ledger.md#appworks-blueprint-layout-1240)接通蓝图子项位置、显示与分隔，隐藏子项不作自动首页。[第 1241 批](../data-space-retirement-ledger.md#appworks-save-actions-1241)核申请、取消和审核遇到未提交动作或重复回执时只查原批。 | 发布方交在服版本与应用键映射，部署方逐应用回读委派，服务方交原申请、初始化终态和本人入口。企业以获准普通成员独立登录核验。 |
| [需求与数据](../../docs/architecture/appworks-project-planning/requirements-traceability.md#i-02) · 98 | [第 1159 批需求修订](03-02-requirements.md#验收标准)核短需求及附件更换后旧候选失效。[第 1268 批](../data-space-retirement-ledger.md#appworks-planning-revision-1268)拦截两次读取之间改回原值的旧决定。[第 1287 批](../data-space-retirement-ledger.md#appworks-planning-files-1287)已在[项目策划](../../src/views/features/application/application-function-management/ui/blueprint-planning/ProjectPlanningDocumentImportDialog.vue)接通本人 DOCX 的登记与原键复核。与需求修订的正式关联仍待核。[第 1278 批](../data-space-retirement-ledger.md#appworks-dictionary-consumers-1278)按正式字典原键复核实际使用的输出。[第 1279 批](../data-space-retirement-ledger.md#appworks-physical-sources-1279)按原目录键复查物理来源。 | 建设方交 B 的原需求修订与 A 创建的 X。服务方补附件写前镜像、日志、回读、补偿及 Agent 接纳合同，再按原引用核正文与数据宿主。 |
| [应用建设](../../docs/architecture/appworks-project-planning/requirements-traceability.md#i-03) · 156 | [第 1212 批候选审查](03-05-04-work-order.md#03-05-04-01)核同文换稿及重新生成后拒绝项的来源。[第 1226 批成员指南](03-02-04-02-design-adoption.md#验收标准)按原声明逐项核对 7,016 个属性与 1,762 个方法的说明，浏览器从同版清单和分片抽查 11 项。[第 1229 批](../data-space-retirement-ledger.md#appworks-callback-1229)从节点树回调指南执行到规则和脚本候选，核同值刷新与人工换稿。[第 1230 批](../data-space-retirement-ledger.md#appworks-arguments-1230)核脚本声明、原稿读取和派发值一致。[第 1231 批](../data-space-retirement-ledger.md#appworks-results-1231)核空目标与列表、字典保真，工作台收到两份候选。[第 1232 批](../data-space-retirement-ledger.md#appworks-member-meaning-1232)分离模块头和首个声明，补齐指南与模块说明 927 条。[第 1233 批](../data-space-retirement-ledger.md#appworks-shard-scope-1233)按文件隔离同名参数，避免目录误收内部声明和脚本误挂操作。[第 1234 批](../data-space-retirement-ledger.md#appworks-shard-reference-1234)按原分片装配跨文件的内部参数定义，核对 53 个模型的 120 份参数。[第 1235 批](../data-space-retirement-ledger.md#appworks-component-members-1235)统一工作流设计器与 AI 的组件成员检索，240 个声明按根和按名所得 3,021 项一致。[第 1243 批](../data-space-retirement-ledger.md#appworks-scenario-save-scope-1243)让工作台在上传文件前固定原场景草稿，上传中改动的蓝图节点与场景留待下次确认。[第 1244 批](../data-space-retirement-ledger.md#appworks-definition-scope-1244)分离场景定义与数据库编辑。工作台、历史恢复和页面设计共用原视图及行键核验。[第 1245 批](../data-space-retirement-ledger.md#appworks-blueprint-drafts-1245)在蓝图页按场景修订恢复节点保存与取消，阻止原型在无法提交时改写正文。[第 1246 批](../data-space-retirement-ledger.md#appworks-shared-host-1246)统一内置工具装载和原目标回执核验，工作文件采纳仍核对原查询。[第 1254 批](03-07-05-02-batch-results.md#现状与建设计划)让转换编辑、预检与保存按同一方向和字段依赖判断。[第 1257 批](../data-space-retirement-ledger.md#appworks-batch-directions-1257)把原规则的历史错误与本次修改分开核验。[第 1259 批](../data-space-retirement-ledger.md#appworks-command-support-1259)按当前工具实例区分同页可办与缺来源命令，四页 22 个缺来源的按钮禁用。[第 1260 批](../data-space-retirement-ledger.md#appworks-submission-route-1260)恢复无撤回目标的首次递交，拦截原请求标识不清或重用。[第 1261 批](../data-space-retirement-ledger.md#appworks-authoring-receipt-1261)恢复编制页首次保存的原回查，拒绝把多个版本合为一项。[第 1262 批](../data-space-retirement-ledger.md#appworks-draft-recovery-1262)在本人指定草稿精确读全零行时，只查原保存，不开放编辑。[第 1265 批](../data-space-retirement-ledger.md#appworks-tool-origin-1265)按本轮工具实际改动区分蓝图采纳、逐文件决定和场景定义行。[第 1267 批](../data-space-retirement-ledger.md#appworks-workflow-links-1267)在定义、输入和单节点试跑处拒绝重复端点，整流核完整可达范围。[第 1268 批](../data-space-retirement-ledger.md#appworks-planning-revision-1268)将审批前依据与批准后的回读版本分开核验。[第 1277 批](../data-space-retirement-ledger.md#appworks-excel-input-1277)将已保存方案和各节点的输入核对接入 Excel 设计器。[第 1278 批](../data-space-retirement-ledger.md#appworks-dictionary-consumers-1278)重新进入导航属性时不沿用旧候选。[第 1279 批](../data-space-retirement-ledger.md#appworks-physical-sources-1279)换表前复核原始字段类型和所用引用。 | 建设方按原候选核蓝图、登记及查询配置的实际采纳差异，另交独立 Vue 分派页来源与版本。 |
| [定义发布](../../docs/architecture/appworks-project-planning/requirements-traceability.md#i-04) · 51 | [第 1210、1211 批发布和存档](03-05-release.md#验收标准)核整组快照、原文件及版本回执，拒绝混版。 | 发布方交正式指针、场景、Plan 及原生页版本。独立冷开核加载内容，未决保存按原次查证。 |
| [企业启用](../../docs/architecture/appworks-project-planning/requirements-traceability.md#i-05) · 144 | [第 1213 批双企业装配](03-05-04-work-order.md#03-05-04-02)固定创建归属 A，模拟 B 缺模型或租户标识异常时不派发业务查询。 | 两企业各交适用发布版本、启用关系、本人入口、企业与应用配置及逐模型绑定。独立重开核 B 缺项只影响 B。 |
| [工单办理](../../docs/architecture/appworks-project-planning/requirements-traceability.md#i-06) · 109 | [第 493、842、1214 批同键交接](03-05-04-work-order.md#03-05-04-03)覆盖模拟分派人回读、换人和接单人重开。 | 工单方分别交获准登记到接单的真实记录和双企业同键记录。核 A 只读、B 持 A 引用被拒、B 仅分派一次、按原键回读、A 重开未变。 |
| [能力选配与复用](../../docs/architecture/appworks-project-planning/requirements-traceability.md#i-07) · 89 | [第 1117 批能力采用](01-03-02-capability-adoption.md#验收标准)核登记身份、并存选版、撤版与影响范围。[第 1242 批](../data-space-retirement-ledger.md#appworks-view-receipt-1242)把八处宿主与两处标准组件的共同回执判断收回数据包，保留蓝图、文件和参数各自的动作限制。[第 1255 批](03-07-07-02-decision-tracking.md#现状与建设计划)统一审批普通退回的候选核验。[第 1256 批](03-07-08-02-report-output.md#现状与建设计划)让三个报表入口共用原范围读全检查。[第 1258 批](../data-space-retirement-ledger.md#appworks-package-consumers-1258)核 15 包的直接消费者与生产构建，分开列出类型引用、主线程和独立 Worker。[第 1266 批](../data-space-retirement-ledger.md#appworks-dictionary-origin-1266)使条目维护和 AI 候选共用原字典定义检查。[第 1267 批](../data-space-retirement-ledger.md#appworks-workflow-links-1267)将三处图遍历交给流程包。[第 1269 批](../data-space-retirement-ledger.md#appworks-numbering-records-1269)由编号包核初值组合与分配记录的一一对应。[第 1270 批](../data-space-retirement-ledger.md#appworks-snapshot-identity-1270)由工具和场景共用版本目录核验。[第 1271 批](../data-space-retirement-ledger.md#appworks-report-delete-1271)报表目录复用数据包独立回读，版本范围由报表包核验。[第 1272 批](../data-space-retirement-ledger.md#appworks-pdf-task-1272)由批量包统一核对 PDF 初始化、恢复与历史明细。[第 1273 批](../data-space-retirement-ledger.md#appworks-operation-handoff-1273)补按钮的三项命令配置说明及可选 JSON 解析。[第 1274 批](../data-space-retirement-ledger.md#appworks-component-guides-1274)核同源组合、实际页面属性和工作流设计器。[第 1275 批](../data-space-retirement-ledger.md#appworks-config-consumers-1275)核表单与列在原页面的实际接收。[第 1276 批](../data-space-retirement-ledger.md#appworks-dialog-controls-1276)复用严格 JSON 解析和标准字段容器。[第 1277 批](../data-space-retirement-ledger.md#appworks-excel-input-1277)核批量包识别工作簿与配置改动。[第 1278 批](../data-space-retirement-ledger.md#appworks-dictionary-consumers-1278)字典包由蓝图与 Excel 分别接收。[第 1279 批](../data-space-retirement-ledger.md#appworks-physical-sources-1279)参考数据包核整表与所选输出。 | 发布方交两个不同应用的引用与企业采用记录。能力变化前后分别核实际版本、参数与结果。同应用双企业用例不计入。 |
| [运维移交](../../docs/architecture/appworks-project-planning/requirements-traceability.md#i-08) · 78 | [第 1138 批运维合验](01-04-01-operations.md#验收标准)覆盖故障处理、缓存命令、恢复登记与跨域接续。[第 1276 批](../data-space-retirement-ledger.md#appworks-dialog-controls-1276)核流程运行图中节点和连线的实际步骤筛选。 | 运维及服务方交运行版本、原请求终态、恢复样本及获准人员。按原绑定核撤销、未知结果不重发、独立恢复和下游影响。 |

**本地接续**　按[公共能力优先](#包项目功能与计划)执行。第 1221 批已修复[结果误判](03-04-03-02-identity-results.md#验收标准)与[认证恢复](01-01-02-identity-session.md#验收标准)，第 1222 批已修复[结构化数据往返](03-04-04-02-schema-validation.md#验收标准)。[数据空间](03-04-05-02-data-execution.md#验收标准)在第 1224 批已修复企业配置成员编辑和回读丢值，实际资源绑定与后继合同按[服务证据](03-04-06-02-service-evidence.md#验收标准)接续。第 1223 批已交付[本地发布包与三项核对](../data-space-retirement-ledger.md#appworks-observations-1223)。第 1225 批已修复[同一对象重名字段覆盖](../data-space-retirement-ledger.md#appworks-keys-1225)，企业配置与三项材料共用检查。核验本次[Excel 物理来源复核](../data-space-retirement-ledger.md#appworks-physical-sources-1279)时，按[构建指纹](../data-space-retirement-ledger.md#appworks-build-digests)选产品提交 `e7ff0bb6e`，后续文档提交不对应新的静态包。部署方、企业方及工单方可按[独立取证步骤](../formal-acceptance-recovery.md#三项材料独立核对)分别接续。保留[工单正式交接](04-01-03-page-delivery.md#04-01-03-03)和 [SmartBid 独立验收](03-05-05-03-bid-acceptance.md#验收标准)。[实施台账](../data-space-retirement-ledger.md#appworks-codex-handoff)列出恢复条件。取得新输入后，从受影响的最早交付点接续。

### 企业接入交付复核

2026-12-19 第 1218 批以本地构建接真实网关，补验[冷登录及目录往返](01-01-02-identity-session.md#验收标准)和[按应用键切换后的菜单与首屏查询](01-01-03-02-navigation-entry.md#验收标准)。当前企业未设默认应用。名称含工单的候选应用只进入设计页，个人菜单中没有可寻址的业务页。[正式工单](03-05-04-work-order.md#验收标准)仍待建设方确认应用身份及发布版本，由企业提供获准办理人。未签收在服部署、企业启用或工单办理。

2026-12-15 第 439 批按八个交付阶段复核。企业接入的[配置页切换](01-01-03-02-navigation-entry.md#验收标准)补验同应用换会话。[认证范围](../../src/platform-adapters/api/lowcode-api.ts#L160-L167)与[导航范围](../../src/main.ts#L344-L348)分别核人、企业、会话与应用代次。此结果只覆盖企业启用和工单办理的页面入口前置。

[工单应用](03-05-04-work-order.md#业务样本的实施边界)尚缺贯穿需求、建设与发布的同一需求修订、AI 采纳结果、独立 Vue 分派页与正式版本的对应证据。启用和办理仍须分别验证两企启用、同键隔离和独立接单。[两个应用复用](01-03-shared-services.md#验收标准)单独核验。由[运维](01-04-operations.md#验收标准)接收实际版本和未结操作，不能用组件测试代签。

2026-12-14 按[企业接入验收范围](../../docs/architecture/appworks-project-planning/requirements-traceability.md#i-01)逐项核对。以下是本地证据的适用范围，正式验收仍待补证。

| 验收项 | 已验证的交接 | 正式验收尚需取得 |
| --- | --- | --- |
| 企业接入及会话 | [开通核验](01-01-01-tenant-lifecycle.md#验收标准)保留原批次与命令，未知结果只查原次。[登录落点](02-01-organization.md#验收标准)按本企业配置和当前目录核对。 | 服务方提供两家企业各自原申请的终态、独立登录和恢复记录，核退出与切企后旧响应不再生效。 |
| 特殊管理应用 | [两类入口](02-03-administration.md#验收标准)区分旧路由失效与本人权限。 | 部署方逐应用回读初始委派，服务方提供运行绑定、目标数据宿主和当前人两类入口。固定运行租户换目标、换人并核四种授权组合。 |
| 配置生效 | [企业默认应用](02-01-organization.md#验收标准)在已开目录刷新和新登录时消费，保留显式关闭值并核对失权。 | 企业和应用负责人对照 A 的 X、Y 与 B 的 X，核企业配置、应用共同配置、企业适用配置的版本及未变项。并发同值另取本次回执。 |
| 组织及人员 | [组织与人员](02-01-02-organization.md#验收标准)和[任职详情](02-03-administration.md#验收标准)核原档案、原任职和补读，防止同名改指。 | 业务方用跨企业同名岗位及多任职样本，停一项后独立打开[工单分派](03-05-release.md#验收标准)，复查其他任职、候选及历史工单。 |

[需求与数据](../../docs/architecture/appworks-project-planning/requirements-traceability.md#i-02)可先核不依赖上述外部输入的本地项。从[应用身份](03-01-identity.md#验收标准)与[需求版本](03-02-requirements.md#验收标准)追至[数据空间](03-04-resources.md#验收标准)，区分创建宿主、使用企业和数据宿主。未完成正式绑定的意图不得落入正式应用。

### WBS 与需求覆盖

总项目按交付物分解。下表从主责节点进入功能、源码和验收差距。先沿需求核主责，再从实际交付反查上游和接收方。平台、租户、应用、页面和标准组件是业务范围，节点可以继续细分。工作包、迭代和验收卡仅用于协作与核证。

| 业务范围 | 主责节点中的逐项核对 |
| --- | --- |
| 平台 | [01-01 企业开通与登录](01-01-access.md#需求与源码覆盖)、[01-02 平台管理与应用授权](01-02-governance.md#需求与源码覆盖)、[01-03 公共开发能力与复用](01-03-shared-services.md#需求与源码覆盖)、[01-04 运行保障与故障恢复](01-04-operations.md#需求与源码覆盖) |
| 企业 | [02-01 企业配置与组织人员](02-01-organization.md#需求与源码覆盖)、[02-02 应用使用与资源共享](02-02-app-use.md#需求与源码覆盖)、[02-03 内部事务与受托管理](02-03-administration.md#需求与源码覆盖) |
| 应用 | [03-01 应用登记、配置与生命周期](03-01-identity.md#需求与源码覆盖)、[03-02 需求澄清与 AI 设计](03-02-requirements.md#需求与源码覆盖)、[03-03 蓝图节点与导航](03-03-blueprint.md#需求与源码覆盖)、[03-04 数据空间与来源绑定](03-04-resources.md#需求与源码覆盖)、[03-05 应用交付与工单联验](03-05-release.md#需求与源码覆盖)、[03-05-05-02 配置专项业务交接](03-05-05-02-bid-delivery.md#需求与源码覆盖)、[03-06 数据、查询与文件选配](03-06-data-options.md#需求与源码覆盖)、[03-07 批量、流程与外部能力选配](03-07-business-options.md#需求与源码覆盖) |
| 页面 | [04-01 页面设计、预览与发布](04-01-design.md#需求与源码覆盖)、[04-02 页面输入与视图绑定](04-02-bindings.md#需求与源码覆盖)、[04-03 页面动作、回传与退出](04-03-actions.md#需求与源码覆盖) |
| 标准组件 | [05-01 组件能力与实例隔离](05-01-catalog.md#需求与源码覆盖)、[05-02 展示、输入、选择与反馈](05-02-interaction.md#需求与源码覆盖) |

**范围**　按[五级功能策划](../../docs/architecture/appworks-project-planning/appworks-platform-functional-requirements.md)核 39 项功能及 10 项按需能力，按[需求说明书](../../docs/architecture/appworks-functional-requirements.md)另核 61 条功能及 5 条非功能要求。两套范围有重叠。每条说明书要求只登记一个主责交付项。点击说明书末列编号直达此项核对行，点击行内的需求编号回到原条文。另列 12 行策划补充。22 项既有差距按原编号追溯，状态与签收由[实施台账](../data-space-retirement-ledger.md)记录。

**证据**　2026-12-12 至 12-13 对照主仓 `9ebd807acf21` 的源码及当前规划。下表统计 78 行需求与源码对照。每行对应一个不同的 WBS 交付项，其中还可继续拆分。其余工作包括项目合同、建设分工、下游复验和专项交接。源码定位只证明所列局部行为。已列工作、源代码、隔离测试、部署合同和正式使用分别判断。

| 源码判断 | 对照行 | 判定条件 |
| --- | --- | --- |
| 可追 | 30 | 可定位本项主要代码，仍须按各节点的“待交付与验收”核实业务结果 |
| 部分 | 42 | 只能证明部分环节，仍有明确的交接或证据缺口 |
| 待接 | 5 | 发现相邻功能，尚未定位可证明整项要求的执行路径 |
| 阻断 | 1 | 现行路径明确拒绝关键操作 |

### 需要共同交付的缺口

- **需求材料。** [文件与引用包](03-06-09-02-file-reference.md#现状与建设计划)先核文件版本、原次登记与补偿。[应用设计工作台包](03-02-04-02-design-adoption.md#现状与建设计划)负责项目关联、人工差异和正式采用。[AI 建设内核包](03-02-03-02-ai-candidates.md#现状与建设计划)消费已确认的版本。用同一原稿核三方交接，切换项目后不得复用旧引用。
- **领号和流程新建。** [业务编号包](03-06-08-02-number-allocation.md#现状与建设计划)按正式应用、规则和物理主键核对分配。[业务流程包](03-07-06-02-process-instance.md#现状与建设计划)按停用初版、领号、原行回写和重开交设计的顺序验收。正式触发单独核实。两者都不得靠重发消除未知。
- **页面与办理。** [页面交付包](04-01-03-02-page-runtime.md#现状与建设计划)把真实触发对象交给[数据空间包](03-04-05-02-data-execution.md#现状与建设计划)按原绑定执行。[审批办理包](03-07-07-02-decision-tracking.md#现状与建设计划)确认必需表单已保存后才派发决定，后继人重开原任务核结果。

### 公共包剩余功能的实施与验收顺序

**当前实施顺序**　按用户要求，维度设计及其方案研究排在其他事项之后。表内保留原编号和依赖关系，执行时先跳过 03-06-07-02-03 及相关维度分支。

**先判断哪个动作受影响。** [逐项验收表](../data-space-retirement-ledger.md#appworks-package-lines-1263)中的 13 项分属 5 包。AI、公共资源和审批共 8 项与四张表无关。Excel 2 项与数据流程 3 项只在部分实服回读时用到对应模型。本地均可用受控夹具验证。一次只读查不到模型，不能推断未登记，也不能据此判定整项缺后端能力。

1. **先定终点。** 从接收人的新实例倒查原业务结果、回执、请求、查询与发起入口。固定本人、企业、应用、场景、原业务键和操作键。分别说明已读到什么、哪一步缺值、缺值会造成什么错误。
2. **按编号查首个断点。** 按[实施时验证策划](#实施时验证策划)先判断业务假设能否成立。 沿平铺文件名逐段升序，同文件按末级编号。对照已登记 API、原参考仓调用、当前公共包、宿主装配与实际接收人。只为发生变化的事实或新反例补验。下表中“起点”链接现有测试，后列描述待达结果，不能用起点通过证明整项完成。
3. **根据反例选修复位置。** 正式查询有值而回包丢失，先修 wire 映射和公共包。包内正确而业务无结果，修 DataTable 装配、DataView 查询范围、动作绑定或接收方。仅当前人不可见，查范围与本人许可。未取得原次关联或裁决，停对应动作，保留原键，接续下一个可独立验证的编号。
4. **成组接通。** 在同一工作令中先证明反例失败，再修主责实现和所有实际调用。沿原链路验证正常、冲突、失联、迟到、撤权和独立重开。共享前提查一次，同一根因合并修复，每个编号单独验收。跳过无新输入的旧阻塞，不以每批两项为限。

**先复现两次操作。** 在本地给同一业务对象安排两次不同操作，目标值相同。记录两次请求、正式响应的字段、包内结果、页面消费和接收人重开的值。把第一次回包放到第二次之后，再分别模拟第一次失联、撤权与原行换批。只读功能使用新旧两次查询。恢复期间写入次数必须保持不变。实服只查已有记录。

**按第一个差异分工。** 请求少字段，核正式 API 和调用点，把必需字段放进具名参数并补编译反例。响应有值但包内丢失，修映射并为各类结果分别声明必有字段和空值。包内正确但重开丢失，核业务方是否已持久保存原凭据，再查 DataTable、DataView、动作和接收端。实服查不到，先区分登记、执行域、可读字段、数据完整性与原记录缺失。只能核实部分结果时，保留已证部分，标明哪个动作还不能做。

**三个共用前提分别取证。** 在当前应用按本人权限，只读核模型目录、字段、查询完整性和原记录。四张物理表与模型分别核对，未读到模型不补登记。下面三条链各自取证，互不等待。

- **Excel 导入。** 按原上传标记和日志键分开同一文件的两次导入。先查文件和分表，再按原目标外键核可读行。原行换批只返回原批登记。拆分、合并与改键须有原次源行到输出的关联，续办还须有逐项裁决。
- **流程运行。** 原事件和起始执行号分别核当前操作与历史操作。沿实例、实际定义版本、分支、任务和接收人查交接。在途查询按定义和实例独立进行，缺少起点信息只限制相应关联。
- **审批决定。** 同一步分普通与结束分支，逐笔查办理人、请求、服务受理或冲突、后继任务与签收。没有真实竞争样本时用本地交错测试核前端，保留服务端只接受一次的待验证条件。

**逐项决定能否结束。** 依次核原操作唯一、接收人在新实例中能恢复、异常时不会误认或重发。三步都由实际调用和本地测试证明才转为本地接通。未通过时在原编号记下第一个缺失字段或行为、负责方、最小新证据和恢复后的第一条断言。相同缺口只登记一次，无变化跳过并继续下一编号。实服只读、正式签收各自记录。

下表行号取自用户指定的《后端全景》同目录《接口目录.md》（lowcode-jdk17，e1eccc1b5）。L1 查询、L2 处理与交付、L3 业务变更、L4 重点复核，分级不授予权限。跨行简写 GetData 均指 POST /api/DataOperation/GetData。仅复用已有回执和执行域内可读记录，不触发导入、运行、撤销或审批。

| 原编号与测试入口 | 本地复现与接通路径 | 现有 API、只读查证及责任方 | 验收出口 |
| --- | --- | --- | --- |
| [03-02-03-02-02](03-02-03-02-ai-candidates.md#03-02-03-02-02) 采纳与附件 | [起点](../../tests/app/dev/dev-state-project-planning.test.ts#L683) 对照两条独立建议，核修订、拒绝、最终清单和新工作区。再按原需求修订核同名换件、处理版本与撤权。 | 本地逐项决定、修订复核及回读已接通。L1 `GET /api/ai/v1/files/{fileId}` 和 L2 `…/download`（544、546）核本人原件。当前可读的应用和导航模型未见修订持有的附件引用。按原需求修订反查 planningAttachmentRef、原文件和处理版本，不能借原型说明或个人上传号。 | 只交付获准差异，拒绝项无写入。重开旧修订只读原件。错版、撤权时不交件，不把上传成功当作采用。 |
| [03-02-03-02-06](03-02-03-02-ai-candidates.md#03-02-03-02-06) 修改 | [起点](../../tests/app/services/project/blueprint-workspace-dataview.test.ts#L1073) 在首派和失联复核两处分别返回明确未应用。核新增、修改、移动和排序，确保旧决定不重发、人工改动不被撤销。另验同一版本的交错提交只受理一方。 | L4 `POST /api/DataOperation/BatchTableOperateRequestByCRUD`（85）核分表回执。L2 `POST /api/logs/query`（306）可查审计，操作日志的提交数量不证明逐行生效。单节点与多节点已共用采纳范围和原值核对。普通更新按键落库，保存方须证实最终写条件中的预期版本，关联受理、冲突与原批。仅重查不能消除两次操作之间的并发窗口。 | 过期修改不覆盖，成功项按原键重读，失败项可定位，未知项只核原次。 |
| [03-02-03-02-10](03-02-03-02-ai-candidates.md#03-02-03-02-10) 接续 | [起点](../../tests/app/services/project-planning-ai-runner.test.ts#L987) 在原批已拒绝后另写同值，重开核拒绝节点及未决消息。另验断线、换域、刷新后按原受理号取生成终态及持久回执。 | L1 `GET /api/ai/v1/conversations/{conversationId}/messages`（494）核消息。先辨别 L3 `POST /api/ai/turns`（483–484）实际受理方。只有原轮次确属 V1 时才按 499、501 核轮次和工具执行。旧子轮次的已消费状态不能证明生成完成。按原调用另核保存方的持久回执。 | 同名调用不串单。原批明确未应用与保存成功分开。只清已核项，未知不重发，工具消息不能证明生成完成。 |
| [03-06-07-02-02](03-06-07-02-resource-references.md#03-06-07-02-02) 字典 | [起点](../../packages/spark-reference-data/src/tests/consumer.test.ts#L357) 对同一字典定义分别返回删除标记、缺项、受限和异常值，核写后只读恢复。以同一条目重开旧业务，另核条目明确停用、删除、不可见及新选范围。 | L1 `POST /api/Dict/{Name}/GetDictPage`（104）定位条目，L2 `POST /api/DataOperation/GetData`（88）按原模型重读。区分字典类型、条目与另一张表的 Status。定义与条目已分别核对。字典维护方按原条目核停用状态、时间与可用范围。物理删除标记、流程状态和另表 Status 都不足以证明业务停用。 | 历史值能解释，不追认新键。明确停用不得新选，无权不显示受限内容。另表 Status 不参与判断。 |
| [03-06-07-02-03](03-06-07-02-resource-references.md#03-06-07-02-03) 维度 | [起点](../../tests/runtime/application/dimension/dimension-source-binding-editor.test.ts#L1008) 用同一事件的两应用来源和同码异键的定义复核原引用。新实例核本次有效定义，跨期换版后对照原业务行，禁止用本次版补历史。 | L2 `GetData`（88）分别按原行、定义键和节点键重读。将业务发生时版本与当前绑定版本分开比对，避免同名重挂。业务方核当时公共或私有归属、维度与节点键、使用版本和有效期。binding_version 只描述绑定。 | 旧业务按原版解释，新选按当期许可。原版不可判定时不自动迁移。 |
| [03-06-07-02-04](03-06-07-02-resource-references.md#03-06-07-02-04) 撤销 | [起点](../../tests/app/features/application/application-function-management/application-function-page-entry.dimension-and-delivery.test.ts#L993) 从已开导航、桌面和宿主撤回不可用的单项，保留其他修改后保存。再按原人和应用重开，对照正式撤销范围、时间、可见历史及不可见依赖。 | L2 `GetData`（88）按原业务引用和撤销记录重读，再用当前人新查询核实际可见范围。本人空结果不能用于判断无人依赖。资源方核原引用、正式撤销范围、时间及不可见依赖。已查到的本人可用范围不能说明跨应用历史。 | 两实例都拒绝新用，保留允许读取的历史依据。可见结果为空不删除。 |
| [03-07-05-02-02](03-07-05-02-batch-results.md#03-07-05-02-02) 导入行 | [起点](../../packages/spark-batch/src/tests/source-position.test.ts#L192) 在第 129 列和第 2,009 行复核直接主键，再从同一工作簿重开第 101 页。只接收原次可见目标，拆并和改键另核实际输入与输出。 | L2 `POST /api/File/excel-transform/layout/preview`（262）只读解析原件，`POST /api/File/excel-transform/layout/sheet-grid`（266）按原表行列补读网格。L4 `POST /api/File/importExcel`、`importExcelData`（275–276）区分已存方案与即时配置。只读按原日志键和目标 lingma_sys_task_id 回查，布局预演与 e2e 样例均不代表原次结果。导入方核原操作的源行位置、转换输出和正式目标键或失败原因。原件页与目标页分别取证。 | 同批直接键可定位，拆并能追到各输入和输出。行序、总量、当前目标外键均不能还原历史。 |
| [03-07-05-02-04](03-07-05-02-batch-results.md#03-07-05-02-04) 批次恢复 | [起点](../../tests/runtime/page/semi-structured/excel-import/excel-import-formal-editor.input.test.ts#L460) 用原凭据重开单行与原件页。补读中改动本表或另一分表写入量，均不得交付旧结果。目标已换批时只核原文件。 | L2 `POST /api/File/excel-transform/layout/preview`（262）只读解析原件，`POST /api/File/excel-transform/layout/sheet-grid`（266）按原表行列补读网格。L2 `GetData`（88）从原文件日志追分表日志与业务行归属，核分拆、合并及换批。L4 `POST /api/import/void`（283）会作废数据，禁止用它试探状态。导入方核同一批次的逐行执行结果及允许续办范围。文件成功、作废状态和分表写入量仅证明各自范围。 | 逐项区分已执行、未执行、失败、未知。只允许有正式依据的续办，已成功及未知不得重发。 |
| [03-07-06-02-02](03-07-06-02-process-instance.md#03-07-06-02-02) 事件 | [起点](../../tests/runtime/page/structured-config/catalog/formal-topic-pages.test.ts#L318) 用已保存的实例号重开原事件。替换实例、撤权或出现第二起点都须停止。另核表触发、调度和原请求实际采用版本。 | L4 `POST /api/Workflow/Run/{workflowId}`（198）是同步运行入口。只读沿事件原键查已存实例和节点，不用试跑（199–200）生成替代历史。运行方分别核手动、表操作和调度的受理键、持久实例及实际定义版本。试跑输出不能证明正式调度。 | 原事件唯一命中，失联后可重开。候选冲突、换行和晚到结果不得冒领或补发。 |
| [03-07-06-02-03](03-07-06-02-process-instance.md#03-07-06-02-03) 交接 | [起点](../../tests/runtime/page/structured-config/catalog/formal-topic-pages.test.ts#L357) 按原实例取当时的步骤视图，再由接收人按后继键复核同次输入与输出。共享输入不替代实际连线、人员签收和消费。 | L2 `GetData`（88）按实例、节点执行号查实际路径。L1 `GET /api/Tasks/types`、`/api/Tasks/{id}`（301–302）须先核任务域，审批投递任务不能当作数据流程节点。运行方核实际连线、任务键和接收人。接收方核签收、办理和业务消费记录。共享输入不能证明分支。 | 下一人能核对同一任务的输出与处理结果。无签收证据只显示可见步骤。 |
| [03-07-06-02-04](03-07-06-02-process-instance.md#03-07-06-02-04) 退役 | [起点](../../packages/spark-process/src/tests/workflow-graph.test.ts#L154) 历史执行换挂实例必须拒绝。核同量换键与跨页新增，并按原版本另验并发启动、定时停发及历史保留。 | L2 `GetData`（88）分别核原版本定义与在途实例。L4 `POST /api/Tasks/queues/{queue}`（299）变更平台队列，无权据此停用某一版本或推断已停发。运行方核该版本停用生效时点、并发启动是否被拒、调度是否停发及存量处理依据。 | 禁止新触发，在途按约处理，历史仍可重查。两次都为空也不据此删除。 |
| [03-07-07-02-03](03-07-07-02-decision-tracking.md#03-07-07-02-03) 决定 | [起点](../../tests/runtime/page/structured-config/workflow/flow-run-page/flow-run-page-mount.test.ts#L1064) 同一后继分别读到普通撤回和强撤，核无人员结束记录撤回后的实例状态。另按原请求核普通分支并发有效次数。 | L3 `POST /api/Flow/FlowSubmitOrStart`（191）按动作和普通、结束分支分别查实现。L1 `GET /api/Flow/GetStepHistory`、`CanRevoke`（195、185）核历史及撤回资格，L3 `FlowRevoke`（190）写入撤回子步并恢复原发送步骤。本批只查原记录。审批方核原请求的条件更新、有效次数、拒绝方和后继。普通分支须独立取证，不能借结束节点的锁。 | 同一步仅一次有效，失败方不认领结果。回包失联只查原请求，前端防重复不算服务裁决。 |
| [03-07-07-02-04](03-07-07-02-decision-tracking.md#03-07-07-02-04) 接收 | [起点](../../tests/runtime/page/structured-config/workflow/flow-run-detail/bus-flow-detail-page-mount.test.ts#L283) 双方独立重开，撤回轮次不明时只认明确原步骤。混合警告、撤权和前序不符不能交付。另核下一办理人签收和原业务推进。 | L1 `GetStepHistory`、`GET /api/Tasks/{id}/audit`（195、304）分别定位后继步骤与任务管理记录。普通撤回历史提示不保留每次恢复关联。投递成功后按原任务和接收人查实际签收与业务推进。审批方核原步骤、决定和后继任务。接收方提供本人签收与原业务按该决定继续的依据。 | 能区分指定人、他人办理与未决，业务结果对应原决定。已读、待办消失或后继存在都不能代替签收。 |

**四个来源按需恢复。** [第 1324 批](../data-space-retirement-ledger.md#appworks-excel-1324)的两个会话读到四张物理表，均未读到对应模型。[第 1325 批](../data-space-retirement-ledger.md#appworks-model-1325)验证了本地建模到重开。当前只允许实服读取，不建库、不登记模型、不改权限、不触发真实业务。

1. **先核登记与访问。** 应用、权限、配置或模型有变时才重查相应来源。固定会话和执行域，按库表核 View_TblList 与 Base_TblField，再以来源及目录空间核 Base_DataModel。空结果交配置方区分未登记、目录不符、不可见与未读全。多条命中先核原键，不取首条。确未登记也须另获实服变更授权。获准后复用原表，明确选定所缺模型，核权限、重名、字段预览、正式回执和新会话独立回读。失联只核原次。
2. **唯一命中后按用途复读。** 用 [readTableModel](../../src/platform-adapters/api/platform/data-space/design/data-space-design-api.ts#L449) 核原库表、正式模型键、主键与[原生列清单](../../src/platform-adapters/resources/shared/record-sources.ts#L25)。设计可读不代表业务可读。通过原业务 DataView 重查个人表、行、列与动作权限。缺列、权限变化或查询不完整都不能当作空结果。
3. **Excel 两个来源。** 单文件沿 Base_ImportData_log.rowid → Base_ImportData_log_table.log_id，另用目标行 lingma_sys_task_id 核同批。文件与分表在目标页读取前后复查。旧目标被覆盖或转换拆并时，需原次转换记录才能还原历史。即使模型齐全，也要分别验证行关联和续办范围。
4. **流程两个来源，起点另核。** Base_Workflow_Instance 按定义查询在途，Base_Workflow_NodeInstance 按实例查询步骤。事件核对另查运行目录的 Base_WorkflowNodeDefinition 与起始执行输入。起点定义未包含在四张表的既有结论中。在途核验不等待起点定义，人工交接另取本人任务。审批按原步骤独立验证。

**何时结束一项。** 在原编号分开记录本地接通、实服只读、正式签收。主责包、生产入口、分项结果、失败恢复和下游新实例全部满足原本地合同才改计数。已知关键语义尚未核实，保留部分接通。实服读取只证明当次可见事实，正式签收须有授权范围内同笔记录及接收人独立复查。外部输入要写明责任方、原键、待证字段和第一条恢复断言。没有新证据不重跑。

**每批出口。** 具名输入区分互斥模式，回包按可判别状态收窄。漏传必填键、错传类型、把未决当成功应在编译时失败。包内、主项目和跨层用例按同一反例验收。清理已替代逻辑和冗余测试后，对定版代码执行门禁与一次无监听全量，保留首轮和复验结论。更新原记录，提交同一版本，三端独立回读，清理已移交的过程数据。

### 当前优先核对的交付风险

| 影响范围 | 直接证据与接手条件 |
| --- | --- |
| 人员数据权限 | [05-02 展示、输入、选择与反馈](05-02-interaction.md#需求与源码覆盖)核普通实体缺权限载荷时的允许策略。接口方给出正式含义，验缺失与显式空对象，不能从菜单推断许可。 |
| 企业开通与受托入口 | [01-01 企业开通与登录](01-01-access.md#需求与源码覆盖)核初始化非空回包和自动登录。[01-02 平台管理与应用授权](01-02-governance.md#需求与源码覆盖)核逐应用委派，[02-03 内部事务与受托管理](02-03-administration.md#需求与源码覆盖)核本人正式入口。 |
| AI 需求材料 | [03-02 需求澄清与 AI 设计](03-02-requirements.md#需求与源码覆盖)核本人 DOCX 的登记和原件。原项目关联、Agent 接纳和原生成任务终态另验。 |
| 多租户交付 | [03-05-04 工单应用项目](03-05-04-work-order.md#业务样本的实施边界)补齐正式应用、两企业获准样本及真实下游。[03-05-05 SmartBid 标书应用项目](03-05-05-smartbid.md)独立验人工、共享、AI 和渠道。 |
| 审批与恢复 | [03-07 批量、流程与外部能力选配](03-07-business-options.md#需求与源码覆盖)沿用[第 1010 批](03-07-07-02-decision-tracking.md#验收标准)的派发前检查。待生产表单接入后，核原次保存和审批回执、未知结果及后继人接收。 |

2026-12-25 公共包合并验收。标准组件接入消息、实体选择和全局加载。刷新、保存及行操作复用内置确认，工具栏按显式选行判定。查询失败恢复原选择，替换行后清理失效选择，失败采纳保留已发结果。该日定版 954 文件、21,059 项通过。现行缺口见[公共包功能表](../data-space-retirement-ledger.md#appworks-package-function-review)。

未确认的规则和服务合同由[责任方与恢复条件](../../docs/architecture/appworks-project-planning/project-governance-contracts.md#决策与阻断)承接。每次变更须复查直接依赖、运行注入、正式版本与所有实际消费者。未获准的待交付项不自动开工。

## 异常与恢复

原操作结果未知时只查原次，已确认但读取失败只补读。缺合同或样本时明确责任人、受阻范围和恢复用例。变更后重验旧调用、新调用、原引用和受影响消费者。缺证据不得正式签收。实际状态由[唯一实施台账](../data-space-retirement-ledger.md)维护。
