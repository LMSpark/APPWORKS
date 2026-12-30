# 00 多企业在线应用开发与运维

[五级功能策划](../../docs/architecture/appworks-project-planning/appworks-platform-functional-requirements.md) · [编号与模板](../../docs/architecture/appworks-project-planning/README.md#节点格式)

[平台功能与计划](01-platform.md#平台功能与计划) · [从现有包查建设计划](#从现有包查建设计划) · [包项目功能与计划](#包项目功能与计划) · [应用项目](#应用项目) · [需求与源码覆盖](#wbs-与需求覆盖)

## 目标与边界

让多个企业在线建设、交付、使用和运维应用。AI 根据获准需求生成蓝图及页面配置候选，人员采纳后正式发布。运行时分别读取企业配置、应用配置和每种数据来源。工单用于验证业务全程，SmartBid 是独立应用。

### 持续实施目标

> **SPARK AppWorks 全项目实施与交付**　此处维护目标正文。用户正式下达时，以一并确认的工作令和授权为准。修订本页不启动任务。

由 Codex 在 `D:\SPARK_AppWorks` 主仓 `main` 直接实施。让企业从提出需求、AI 辅助设计、人工采纳和正式发布，走到独立启用、业务办理、异常恢复与运维移交。每项以获准接收人能在新实例取得并使用正确结果为交付标准。

1. **核范围。** 遵守 [根规约](../../AGENTS.md) 和 [通用编码规程](../../ai-coding-kit/AGENTS.md)。按[策划和验收依据](../../docs/architecture/appworks-project-planning/README.md#按问题选择依据)核定案要求。只从 `notes/plan-tree/00-appworks-plan.md` 展开平台、企业、应用、页面和标准组件，按文件名数字段先父后子核到末级。把包项目、组合宿主和应用项目对应到主责与实际接收人。协作项不重复计数，公共包接通数不能折算为全项目进度。
2. **排工作令。** 以 `notes/data-space-retirement-ledger.md` 为唯一实施与验收台账。若用户按全文排定工作，则一次纳入[工作包矩阵](../data-space-retirement-ledger.md#appworks-current-work)内已定案、本地可做、尚未验收通过的全部事项，含等候前置的下游项。另有范围或预算时以明确指令为准。每个完整业务结果一令，默认预算一批，含修复与复验。开工前在原主责节点写清来源编号、输入、接收人、可改范围、退出条件和预算。矩阵缺失或与实际不符，先只读核查并交用户确认。
3. **选下一批。** 先核分支、工作树、在途变更、原批证据与三端版本。跳过已验未变、写入冲突、前置未齐及纯外部阻塞项。依照已排定顺序，从[八项交付](#交付与接收)中最早未满足的结果倒查依赖。优先解决影响多个入口的平台、SPARK Data 和公共包问题，同等条件按编号，维度设计与方案研究最后安排。前置满足后按原顺序接回下游。
4. **用反例核实策划。** 每批先列正常办理、必须拒绝的动作和一个能推翻方案的[反例](#实施时验证策划)。从接收结果按原键倒查独立回读、回执、请求、查询和入口。核[接口与报文](../../backend-api-contracts/README.md)、模型、配置和实际调用。静态登记须对照原声明与正式合同。按动作的实际影响判断读写，不凭 GET、空结果或路径命中判定安全或可用。需求明确而策划漏项就同步修原节点和验收条件。实现有误就在首个偏差处修复。仅缺证据就补证。业务取舍或授权变化由用户决定。
5. **成组实施。** 共性归主责包，宿主负责装配，页面只表达业务差异。沿蓝图、PageRuntime、DataSet、DataTable 和 DataView 追到实际执行方。只消费当前人、本域、本次查询的权限。禁止猜键、旁路和双写。把同一根因影响的实现、配置、测试和消费者一并修验。只在主仓工作，不增设 worktree，不改动、编译、启动或部署参考 Java 服务，不启动 Node 服务。实服限获准只读，真实写入和部署另核授权，凭据不入记录。
6. **逐项验收。** 按[三阶段证据](../../docs/architecture/appworks-project-planning/project-governance-regression.md#5-实施后三阶段证据)分列工程实现、正式服务验证和独立业务验收。读取核来源、权限、完整性与消费。写入核原对象、操作键、派发次数、分项回执、精确回读及下游重开。用两笔同值操作、乱序、失联、部分拒绝、切域和撤权检验恢复。未知只核原次，已确认但回读失败只补读。
7. **验证和交接。** 按[代码门禁](../../AGENTS.md#9-代码门禁与验证命令)先做类型基线，改后立即烟测实际入口、主责包和受影响消费者。公共重构做跨层配对，模型变更重生成并核消费者。定版跑 `pnpm run verify` 和一次 `pnpm run test:run`，构建交付另核产物。原地更新主责节点、台账和度量，记新增行为、反例结果、命令与退出码、未验条件及恢复首步。核清引用、独有内容和恢复依据后只清本批已替代内容，保留他人改动及取证原件。获明确授权后按[贡献说明](../../CONTRIBUTING.md)提交和推送本批已验变更，逐端用 `git ls-remote` 核 `origin/main`、`gitlab/1031`、`github/master` 与本地同一完整提交。分叉先停推核差异，已一致的端不重复推送。
8. **接续与停止。** 达到退出条件或预算就结束本令并报告，自动接续下一份已排定且就绪的工作令，无需逐批等待“继续”。中断先查原批与三端，只补缺失步骤。缺合同或样本时按根因登记受阻动作、责任方、最小输入和恢复验证，继续无依赖的已排事项。无新输入不重开，同因连续三批仍受阻则停止该主题请用户决定。排期用尽或仅剩外部条件时列出差额后停止，不能据此关闭总目标。

**关闭条件**　逐项从需求追到真实接收人，再从结果反查版本、主责节点、实现和验收证据。部署方逐应用回读对领码科技的初始委派，另核个人入口及企业内部与受托管理隔离。从同一需求修订追到 AI 候选、人工采纳、蓝图与数据空间，核配置页和原生 Vue 页的发布与实际启用。分别验完整工单、双企业同键隔离、两应用真实复用与变更恢复。SmartBid 独立核人工投标、资源共享、受控 AI、批准制件、渠道收件与截止裁决。全部适用项三阶段通过、工程交付三端一致、无未解阻断和已知回归才关闭。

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
| [spark-project-model](../../packages/spark-project-model/package.json) <a id="package-spark-project-model"></a><br>[主入口](../../packages/spark-project-model/src/index.ts) | 维护蓝图、工作区、页面工具、场景和调用身份。应用壳创建实例，工作台、历史恢复和页面设计按原视图与行键核对场景定义回执。[scenario-definition-save.ts 76](../../packages/spark-project-model/src/scenario/scenario-definition-save.ts#L76)、 [page-runtime-pool.ts 654](../../packages/spark-app/src/router/page-runtime-pool.ts#L654)、[page-design-inline-delivery.ts 88](../../src/services/page-design/page-design-inline-delivery.ts#L88)<br>仓内直接依赖为spark-data、spark-files、spark-json-document、spark-utils。 | [03-03-03-02](03-03-03-02-node-invocation.md#现状与建设计划) 蓝图与调用 | [04-01-03-02](04-01-03-02-page-runtime.md#现状与建设计划) 跨包交付、[01-01-03-02](01-01-03-02-navigation-entry.md#现状与建设计划) 入口与导航、[03-02-04-02](03-02-04-02-design-adoption.md#现状与建设计划) 建设工作台 | 先核节点到页面的版本、固定参数和依赖，再验同页多节点及调用释放。实际资源由数据空间解析。 |
| [spark-component](../../packages/spark-component/package.json) <a id="package-spark-component"></a><br>[主入口](../../packages/spark-component/src/index.ts)、[./runtime](../../packages/spark-component/src/runtime/index.ts) | 提供渲染器、字段与动作绑定、权限消费和页面运行服务。根应用及设计器使用。 [main.ts 344](../../src/main.ts#L344)、[DevFileEditor.vue 107](../../src/views/features/application/application-function-management/ui/page-design/DevFileEditor.vue#L107)<br>仓内直接依赖为spark-data、spark-json-document、spark-project-model、spark-utils。 | [05-01-03-02](05-01-03-02-component-interactions.md#现状与建设计划) 组件运行与构建 | [04-01-03-02](04-01-03-02-page-runtime.md#现状与建设计划) 跨包交付、[03-02-04-02](03-02-04-02-design-adoption.md#现状与建设计划) 建设工作台 | 先核组件说明与运行绑定，再验两种页面的事件目标、撤权和回传。跨包拆分前保留实际消费路径。 |
| [spark-app](../../packages/spark-app/package.json) <a id="package-spark-app"></a><br>[主入口](../../packages/spark-app/src/index.ts) | 有启动、导航、动态路由、运行池、原生会话、插件与 AI 运行适配。宿主和设计器使用。 [main.ts 313](../../src/main.ts#L313)、[page-design-ai-runner.ts 14](../../src/services/page-design/page-design-ai-runner.ts#L14)、[ai-run-adapter.ts 265](../../packages/spark-app/src/ai/ai-run-adapter.ts#L265)<br>仓内直接依赖为spark-ai、spark-component、spark-data、spark-json-document、spark-project-model、spark-utils。 | [01-01-03-02](01-01-03-02-navigation-entry.md#现状与建设计划) 入口与导航 | [04-01-03-02](04-01-03-02-page-runtime.md#现状与建设计划) 跨包交付、[03-02-04-02](03-02-04-02-design-adoption.md#现状与建设计划) 建设工作台 | 先核目录正式入口与撤权，再核运行池和工作台适配。分清导航职责与页面装载，按消费者决定迁移。 |
| [spark-ai](../../packages/spark-ai/package.json) <a id="package-spark-ai"></a><br>[主入口](../../packages/spark-ai/src/index.ts)、[./agent](../../packages/spark-ai/src/agent/index.ts)、[./class-model](../../packages/spark-ai/src/class-model/index.ts) | 提供 Agent 会话、工具、工作流及 ClassModel。蓝图和页面建设各接入独立会话，字典候选按视图核可录字段。 [project-planning-ai-runner.ts 168](../../src/services/project-planning/project-planning-ai-runner.ts#L168)、[page-design-ai-runner.ts 234](../../src/services/page-design/page-design-ai-runner.ts#L234)、[workspace.ts 567](../../packages/spark-reference-data/src/dictionary/workspace.ts#L567)<br>仓内直接依赖为spark-data、spark-json-document、spark-utils。 | [03-02-03-02](03-02-03-02-ai-candidates.md#现状与建设计划) 通用 AI | [03-02-04-02](03-02-04-02-design-adoption.md#现状与建设计划) 建设工作台、[03-06-07-02](03-06-07-02-resource-references.md#现状与建设计划) 来源与参考数据 | 先核工具权限与候选来源，工作台再管人工采纳。复验调度对数据命令的实际依赖，保留按 URL 读取生成数据的路径。 |
| [spark-files](../../packages/spark-files/package.json) <a id="package-spark-files"></a><br>[主入口](../../packages/spark-files/src/index.ts) | 捕获原文件、核原回执和历史版本。用于工具与场景历史、Excel 模板、PDF、富文本图片及策划资料。[registered-file.ts 44](../../packages/spark-files/src/registered-file.ts#L44) 按登记核原件。 [snapshot.ts 44](../../packages/spark-files/src/snapshot.ts#L44)、[upload-attempt.ts 65](../../packages/spark-files/src/upload-attempt.ts#L65)、[upload-resource.ts 53](../../src/platform-adapters/resources/semi-structured/pdf-inspect/upload-resource.ts#L53)<br>仓内直接依赖为无。 | [03-06-09-02](03-06-09-02-file-reference.md#现状与建设计划) 文件与引用 | [03-07-05-02](03-07-05-02-batch-results.md#现状与建设计划) 文件批量处理 | 按原文件核验后方可交付路径，发布及业务登记分别复验。 |
| [spark-process](../../packages/spark-process/package.json) <a id="package-spark-process"></a><br>[主入口](../../packages/spark-process/src/index.ts) | 数据工作流共用连线和路径校验，技术图和审批图按各自合同排版、投影。 [workflow-layout-document.ts 77](../../packages/spark-process/src/workflow-layout-document.ts#L77)、[flow-design-graph-projection.ts 43](../../src/platform-adapters/resources/system/workflow/manage/flow-design-graph-projection.ts#L43)<br>仓内直接依赖为spark-json-document、spark-utils。 | [03-07-06-02](03-07-06-02-process-instance.md#现状与建设计划) 业务流程 | [03-07-07-02](03-07-07-02-decision-tracking.md#现状与建设计划) 审批办理 | 正式节点与端点由原视图核定，布局不表示审批完成。 |
| [spark-reference-data](../../packages/spark-reference-data/package.json) <a id="package-spark-reference-data"></a><br>[主入口](../../packages/spark-reference-data/src/index.ts) | 物理来源选择及复核、维度定义引用与有效期核验、字典定义与条目的查询、候选校验和分项保存。 [dimension-dictionary.ts 70](../../packages/spark-reference-data/src/dimension-dictionary.ts#L70)、[dimension-reference.ts 59](../../packages/spark-reference-data/src/dimension-reference.ts#L59)、[dimension-directory.ts 139](../../packages/spark-reference-data/src/dimension-directory.ts#L139)、[useDataViewRecordEditing.ts 222](../../packages/spark-component/src/components/containers/support/crud/useDataViewRecordEditing.ts#L222)、[dimension-reference.ts 46](../../packages/spark-reference-data/src/dimension-reference.ts#L46)、[directory-reference-check.ts 99](../../src/platform-adapters/resources/structured-config/dimension-source/directory-reference-check.ts#L99)、[dimension-reference.ts 175](../../packages/spark-reference-data/src/dimension-reference.ts#L175)、[dimension-rule-editor.vue 306](../../src/views/features/data-platform/structured-config/dimension-definition/ui/dimension-rule-editor.vue#L306)、[dimension-reference.ts 81](../../packages/spark-reference-data/src/dimension-reference.ts#L81)、[binding-editor.ts 479](../../src/platform-adapters/resources/structured-config/dimension-source/binding-editor.ts#L479)、[workspace.ts 69](../../packages/spark-reference-data/src/dictionary/workspace.ts#L69)、[use-dictionary-workspace.ts 181](../../src/views/features/data-platform/structured-config/data-dictionary/model/use-dictionary-workspace.ts#L181)<br>仓内直接依赖为spark-data。 | [03-06-07-02](03-06-07-02-resource-references.md#现状与建设计划) 参考数据 | [03-02-04-02](03-02-04-02-design-adoption.md#现状与建设计划) 字典字段设计 | 在 [Excel 换表和字段引用](03-07-01-import-inspection.md#03-07-01-01)及[维度来源与规则](03-06-03-dimension.md)复核实际消费。页面只注入本次允许的候选字段。目录发现不授予数据权限。 |
| [spark-numbering](../../packages/spark-numbering/package.json) <a id="package-spark-numbering"></a><br>[主入口](../../packages/spark-numbering/src/index.ts) | 业务编号的规则分段、初始化日期和顺序区间。 [code-sequence-range.ts 31](../../packages/spark-numbering/src/code-sequence-range.ts#L31)、[initialization-resource.ts 85](../../src/platform-adapters/resources/structured-config/data-code/initialization-resource.ts#L85)<br>仓内直接依赖为spark-data、spark-json-document、spark-utils。 | [03-06-08-02](03-06-08-02-number-allocation.md#现状与建设计划) 业务编号 | [03-02-04-02](03-02-04-02-design-adoption.md#现状与建设计划) 编码分段设计 | 预览不占号，正式领号委托原命令，超时不能重领。 |
| [spark-batch](../../packages/spark-batch/package.json) <a id="package-spark-batch"></a><br>[主入口](../../packages/spark-batch/src/index.ts) | Excel 批量导入的版式、转换规则和 PDF 校验的原次恢复。 [recovery-journal.ts 49](../../packages/spark-batch/src/pdf-inspect/recovery-journal.ts#L49)、[init-command.ts 276](../../src/platform-adapters/resources/semi-structured/pdf-inspect/init-command.ts#L276)。[预检区分工作表扫描位置、解析明细和截断 · preview.ts 14](../../packages/spark-batch/src/excel-import/preview.ts#L14)。<br>仓内直接依赖为spark-data、spark-json-document、spark-utils。 | [03-07-05-02](03-07-05-02-batch-results.md#现状与建设计划) 导入与批量处理 | [03-02-04-02](03-02-04-02-design-adoption.md#现状与建设计划) 导入方案设计 | 读取原请求定位，核验只接纳原任务结果。 |
| [spark-approval](../../packages/spark-approval/package.json) <a id="package-spark-approval"></a><br>[主入口](../../packages/spark-approval/src/index.ts) | 审批办理的分支、候选人、人数及后继条件。 [handling-people.ts 13](../../packages/spark-approval/src/input/handling-people.ts#L13)、[approval-input-workspace.ts 173](../../src/platform-adapters/resources/system/workflow/manage/flow-run-page/input/approval-input-workspace.ts#L173)。[原办理历史只核本人普通交接 · step-handover.ts 15](../../packages/spark-approval/src/step-handover.ts#L15)。<br>仓内直接依赖为spark-data、spark-utils。 | [03-07-07-02](03-07-07-02-decision-tracking.md#现状与建设计划) 审批办理 | [03-07-06-02](03-07-06-02-process-instance.md#现状与建设计划) 流程步骤交接 | 人员范围不扩大，办理前另核表单回执和步骤。 |
| [spark-report](../../packages/spark-report/package.json) <a id="package-spark-report"></a><br>[主入口](../../packages/spark-report/src/index.ts) | 报表目录、版本和模型绑定的保存与回读。 [report-save.ts 135](../../packages/spark-report/src/report-save.ts#L135)、[report-version-dialog.vue 254](../../src/views/features/integration/report/ui/report-version-dialog.vue#L254)。[单独核报表头、启用版本和模型 · output-source.ts 54](../../packages/spark-report/src/output-source.ts#L54)。<br>仓内直接依赖为spark-data。 | [03-07-08-02](03-07-08-02-report-output.md#现状与建设计划) 报表与导出 | [03-04-05-02](03-04-05-02-data-execution.md#现状与建设计划) 多视图回执核验 | 已确认与回读失败分开处理。仍需正式生成和产物合同。 |
| [spark-page-delivery](../../packages/spark-page-delivery/package.json) <a id="package-spark-page-delivery"></a><br>[主入口](../../packages/spark-page-delivery/src/index.ts) | 页面工具发布清单、快照核对与原次恢复。 [page-tool-publication.ts 369](../../packages/spark-page-delivery/src/page-tool-publication.ts#L369)、[use-page-design.ts 325](../../src/views/features/application/application-function-management/ui/page-design/use-page-design.ts#L325)<br>仓内直接依赖为spark-data、spark-files、spark-json-document、spark-project-model、spark-utils。 | [04-01-03-02](04-01-03-02-page-runtime.md#现状与建设计划) 页面交付 | [03-02-04-02](03-02-04-02-design-adoption.md#现状与建设计划) 设计发布移交 | 保留工具来源和调用证明，整组一致才允许装载。 |
| [vite-plugin-spark-catalog](../../packages/vite-plugin-spark-catalog/package.json) <a id="package-vite-plugin-spark-catalog"></a><br>[主入口](../../packages/vite-plugin-spark-catalog/src/index.ts) | 提供扫描范围、排除项、加载策略常量及命名工具。Vite 配置和构建脚本消费。 [vite.config.ts 156](../../vite.config.ts#L156)、[vite-plugin-spark-components.ts 274](../../tools/vite-plugin-spark-components.ts#L274)<br>仓内直接依赖为无。 | 仅参与构建 | [05-01-03-02](05-01-03-02-component-interactions.md#现状与建设计划) 组件运行与构建 | 由标准组件包接收，联验扫描、命名、注册与重名处理。构建工具不承担组件运行、权限或 ClassModel 服务。 |

[包项目的业务边界](../../docs/architecture/appworks-project-planning/platform-capability-projects.md#2-从业务需求确定包的边界)列出每项公共决定、应用保留的差异及失效反例。按[减负与稳定性验收](../../docs/architecture/appworks-project-planning/platform-capability-projects.md#51-主项目减负与稳定性验收)核一条规则有几处实现、变更波及哪些应用、恢复是否重发、旧消费者能否独立工作。

**从职责看现有承载。** 15 项由独立包主责。其余四项分别由[平台适配](01-01-04-02-service-adaptation.md#现状与建设计划)、[应用设计工作台](03-02-04-02-design-adoption.md#现状与建设计划)、[服务合同库](03-04-06-02-service-evidence.md#现状与建设计划)与[外部服务接入](03-07-09-02-external-outcomes.md#现状与建设计划)承担。根应用负责组合，另见[平台组合宿主](01-01-05-02-platform-assembly.md#现状与建设计划)。分包判断以独立约束、实际调用和异常恢复为据。

**怎样读计划。** 下表按业务职责查项目。[技术合同与现有包对应表](../../docs/architecture/code-map/README.md#策划包项目的实施落点)保留策划代号。19 个包项目共 87 项建设内容，组合宿主另有 5 项。每项只标当前优先动作。按各包的建设明细汇总，验证复用 55 项、补齐功能 11 项、核定合同 19 项、解除限制 2 项。此处按建设动作分类，运行与建设包的接通情况另以逐项表核对。“验证复用”表示有可追踪实现，待接收方复验。“补齐功能”表示需要补交付或串联现有环节。“核定合同”表示缺正式条件或回执证据。“解除限制”标明当前路径中的具体限制。同一处限制可能影响多个项目。各项沿用原 WBS 编号。查剩余工作时，先按编号核对主责节点，再看[八项交付的证据边界](#八项交付的证据边界)。

### 包项目功能与计划

当前规划有 19 个包项目、1 个组合宿主。仓内现有 16 个包，包含构建插件。一项能力可以由多个包和宿主共同提供。点击项目看合同、直接依赖与所有消费者，点击功能看逐项源码、差距和建设动作，按行内编号回到输入、办理、输出及失败条件。从[供给与首个接收方对照](../../docs/architecture/appworks-project-planning/platform-capability-projects.md#对应计划节点)可查每个项目交给谁、在哪个交付点核什么。首个接收节点负责业务复验，版本变化还须核其他受影响消费者。

**工作包 02、20 · 蓝图采纳**　工作台可按节点键多选并重新生成名称或说明，含空说明节点。父级入选不含子级，未选与拒绝项保留人工内容。[逐项审查](03-02-03-02-ai-candidates.md#03-02-03-02-02)按独立节点或联动组确认，名称与说明修订后重新审查。按[实际获准的操作](03-02-03-02-ai-candidates.md#03-02-03-02-06)分别核原行修改权和父行新增权。允许修改模块、按序插入子页及单独调序，未改行不写。

**验收**　[工作台](03-02-04-02-design-adoption.md#03-02-04-02-05)只交接原批回读成功的节点。拒绝项保留原稿，未改子页不继承采纳来源。检查原值或父键发现冲突时撤下本批新增，不发请求，不登记待核。已派发后只核原操作，明确未应用时只撤回未变暂存，保留后到编辑。[中断恢复](03-02-03-02-ai-candidates.md#03-02-03-02-10)分别核原命令和工具消息，另次同值保存不抵作原批成功。

**未证条件**　同版本竞争须取得保存方裁决。需求修订与附件的正式归属另验。维度最后研究。[本地验收](../data-space-retirement-ledger.md#appworks-planning-1360)。

[运行与建设包逐项核对](../data-space-retirement-ledger.md#appworks-package-function-review)覆盖 15 个包的 66 项功能，状态按[逐项验收表](../data-space-retirement-ledger.md#appworks-package-lines-1263)汇总。其余末级项按各自的接收条件核对。按[剩余功能](#公共包剩余功能的实施与验收顺序)逐项验证。完整的本地范围和外部责任见[工作包矩阵](../data-space-retirement-ledger.md#appworks-current-work)。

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

项目模型包负责工具装载和场景文件查询计数。数据包负责整组编辑、按原行复查和多视图回执。目录按正式键重读，报表核版本和模型绑定，发布页核整组证明。

文件与流程图有独立输入、失败恢复和多个接收方，分别归 [spark-files](#package-spark-files) 与 [spark-process](#package-spark-process)。参考数据、编号、批处理、审批、报表和页面交付各自独立。会话与平台适配、服务合同、人工采用和外部服务接入保留各自主责。

标准组件提供消息、加载、对话框、实体选择、文件选择与下载、复制、链接、跳转、全屏、通知和重载。应用壳与原生页复用页面服务。能力缺失时明确拒绝。错误页的重载失败提示及再次操作仍待验证。测试只在进程内执行，禁止启动 Node 服务。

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

[应用建设](../../docs/architecture/appworks-project-planning/requirements-traceability.md#i-03)向[定义发布](03-05-release.md#验收标准)交接时逐项核对下表。

| 验收范围 | 本地证据 | 正式交接条件 |
| --- | --- | --- |
| 需求与 AI 设计 | [候选审查](03-02-03-02-ai-candidates.md#验收标准)核策划来源、版本和场景变更 | 同一需求修订串起原候选、人工采用差异、配置页发布和独立应用采用记录 |
| 页面与数据 | [页面输入](04-02-01-runtime-inputs.md#验收标准)核命名视图首读，[动作](04-03-actions.md#验收标准)核原行、确认和迟到回填 | 两企分别核原绑定、实际提交字段、分项回执和独立重开 |
| 导航与两类页面 | [节点恢复](03-03-03-02-node-invocation.md#验收标准)核同页双入口与宿主输入边界 | 补动态节点参数正式字段和回读样本，按菜单、弹窗、嵌入核配置页与 Vue 页实际版本及原引用 |
| 办理能力 | [流程入口](04-02-01-runtime-inputs.md#验收标准)验证字典与主视图条件隔离 | [选配项](03-07-business-options.md#验收标准)分别查原批次分项、审批决定、实际产物、外部请求终态及接收人，未选项不计通过 |

企业 A 建设工单应用 X，B 提需求。两家使用同一正式定义，各按本企业配置及资源办理。由[03-05 应用交付与工单联验](03-05-release.md)分别核完整接单、双企业同键隔离。由[01-03 公共开发能力与复用](01-03-shared-services.md)另核两个不同应用采用同一能力。所有适用子项都需有下游证据。[验收与回归核对](../../docs/architecture/appworks-project-planning/project-governance-regression.md)

### 八项交付的证据边界

按[策划交付点](../../docs/architecture/appworks-project-planning/requirements-traceability.md#交付点对照)分别核本地证据、责任方和签收条件。各项正式签收仍按原节点和[台账 A–F](../data-space-retirement-ledger.md#appworks-formal-acceptance-resume)核对。

本次核对 93 份计划、356 个节点。按策划矩阵的关联任务向下取叶节点，每个交付点内去重，跨点协作会重复出现。全树共有 263 个不同叶节点。下表的关联数用于定位核查范围，签收仍按原场景逐项判断。

| 交付点与关联叶节点数 | 本地证据可证明的范围 | 正式交接还要核什么 |
| --- | --- | --- |
| [企业接入](../../docs/architecture/appworks-project-planning/requirements-traceability.md#i-01) · 41 | 目录、个人菜单与子调用分别复核。默认入口失效回目录，未决申请只核原次。 [验收依据](02-tenant.md#验收标准) | 发布方交在服版本与应用键映射，部署方逐应用回读委派，服务方交原申请、初始化终态和本人入口。企业以获准普通成员独立登录核验。 |
| [需求与数据](../../docs/architecture/appworks-project-planning/requirements-traceability.md#i-02) · 98 | 需求或附件变化使候选失效。个人 DOCX、字典和物理来源按原键复核，正式项目附件关联待验。 [验收依据](03-02-requirements.md#验收标准) | 建设方交 B 的原需求修订与 A 创建的 X。服务方补附件写前镜像、日志、回读、补偿及 Agent 接纳合同，再按原引用核正文与数据宿主。 |
| [应用建设](../../docs/architecture/appworks-project-planning/requirements-traceability.md#i-03) · 156 | 工作台可指定非根节点重新生成名称和说明，按原键逐项确认。模块文字、子页插入和独立排序按实际批准节点回读，未改子页不接收来源。 成员指南按声明核属性和方法，按同一清单读取分片。 [验收依据](../data-space-retirement-ledger.md#appworks-planning-1360) | 建设方按原候选核蓝图、登记及查询配置的实际采纳差异，另交独立 Vue 分派页来源与版本。 |
| [定义发布](../../docs/architecture/appworks-project-planning/requirements-traceability.md#i-04) · 51 | 发布和存档核整组快照、原文件及版本回执，拒绝混版。 [验收依据](03-05-release.md#验收标准) | 发布方交正式指针、场景、Plan 及原生页版本。独立冷开核加载内容，未决保存按原次查证。 |
| [企业启用](../../docs/architecture/appworks-project-planning/requirements-traceability.md#i-05) · 144 | 本地双企业用例区分创建方与使用方。使用方缺模型或租户标识时不派发业务查询。 [验收依据](03-05-04-work-order.md#03-05-04-02) | 两企业各交适用发布版本、启用关系、本人入口、企业与应用配置及逐模型绑定。独立重开核 B 缺项只影响 B。 |
| [工单办理](../../docs/architecture/appworks-project-planning/requirements-traceability.md#i-06) · 109 | 本地用例覆盖分派人回读、换人及接单人按原键重开。双企业真实签收待验。 [验收依据](03-05-04-work-order.md#03-05-04-03) | 工单方分别交获准登记到接单的真实记录和双企业同键记录。核 A 只读、B 持 A 引用被拒、B 仅分派一次、按原键回读、A 重开未变。 |
| [能力选配与复用](../../docs/architecture/appworks-project-planning/requirements-traceability.md#i-07) · 89 | 采用时核登记身份、并存版本、撤版和影响范围。数据包统一校验回执，动作约束由各业务执行。 [验收依据](01-03-02-capability-adoption.md#验收标准) | 发布方交两个不同应用的引用与企业采用记录。能力变化前后分别核实际版本、参数与结果。同应用双企业用例不计入。 |
| [运维移交](../../docs/architecture/appworks-project-planning/requirements-traceability.md#i-08) · 78 | 本地覆盖故障处理、缓存命令、恢复登记与跨域接续，按运行图复查步骤筛选。 [验收依据](01-04-01-operations.md#验收标准) | 运维及服务方交运行版本、原请求终态、恢复样本及获准人员。按原绑定核撤销、未知结果不重发、独立恢复和下游影响。 |

**本地接续**　按[公共能力优先](#包项目功能与计划)执行。核[结果与身份](03-04-03-02-identity-results.md#验收标准)、[会话恢复](01-01-02-identity-session.md#验收标准)、[结构化数据往返](03-04-04-02-schema-validation.md#验收标准)及[数据空间](03-04-05-02-data-execution.md#验收标准)的企业配置成员保存与回读。部署核对只使用本次在服构建对应的入口文件、脚本及 ClassModel 清单。

### 企业接入交付复核

本地构建接真实网关的只读样本覆盖[冷登录及目录往返](01-01-02-identity-session.md#验收标准)和[按应用键切换后的菜单与首屏查询](01-01-03-02-navigation-entry.md#验收标准)。样本企业未设默认应用。名称含工单的候选应用只进入设计页，个人菜单中没有可寻址的业务页。[正式工单](03-05-04-work-order.md#验收标准)仍待建设方确认应用身份及发布版本，由企业提供获准办理人。未签收在服部署、企业启用或工单办理。

企业接入的[配置页切换](01-01-03-02-navigation-entry.md#验收标准)补验同应用换会话。[认证范围](../../src/platform-adapters/api/lowcode-api.ts#L160-L167)与[导航范围](../../src/main.ts#L344-L348)分别核人、企业、会话与应用代次。此结果只覆盖企业启用和工单办理的页面入口前置。

[工单应用](03-05-04-work-order.md#业务样本的实施边界)尚缺贯穿需求、建设与发布的同一需求修订、AI 采纳结果、独立 Vue 分派页与正式版本的对应证据。启用和办理仍须分别验证两企启用、同键隔离和独立接单。[两个应用复用](01-03-shared-services.md#验收标准)单独核验。由[运维](01-04-operations.md#验收标准)接收实际版本和未结操作，不能用组件测试代签。

按[企业接入验收范围](../../docs/architecture/appworks-project-planning/requirements-traceability.md#i-01)逐项核对。以下是本地证据的适用范围，正式验收仍待补证。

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

**证据**　下表按需求节点的源码定位分类，不能折算为当前完工率。下表统计 78 行需求与源码对照。每行对应一个不同的 WBS 交付项，其中还可继续拆分。其余工作包括项目合同、建设分工、下游复验和专项交接。源码定位只证明所列局部行为。已列工作、源代码、隔离测试、部署合同和正式使用分别判断。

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

- **Excel 导入。** 区分服务受理、明确失败和回包未知。严格转换报告的序号只在原件与转换输入能逐格对应时用于排查。按原上传标记和日志键分开同一文件的两次导入。先查文件和分表，再按原目标外键核可读行。原行换批只返回原批登记。拆分、合并与改键须有原次源行到输出的关联，续办还须有逐项裁决。
- **流程运行。** 原行持有实例号或后继执行号时，可按正式引用和当前事件联合核对。历史查询独立取回当时的事件，不替代当前核对。沿实例、实际定义版本、分支、任务和接收人查交接。在途查询按定义和实例独立进行，缺少起点信息只限制相应关联。
- **审批决定。** 同一步分普通与结束分支，逐笔查办理人、请求、服务受理或冲突、后继任务与签收。没有真实竞争样本时用本地交错测试核前端，保留服务端只接受一次的待验证条件。

**逐项决定能否结束。** 依次核原操作唯一、接收人在新实例中能恢复、异常时不会误认或重发。三步都由实际调用和本地测试证明才转为本地接通。未通过时在原编号记下第一个缺失字段或行为、负责方、最小新证据和恢复后的第一条断言。相同缺口只登记一次，无变化跳过并继续下一编号。实服只读、正式签收各自记录。

下表行号取自用户指定的《后端全景》同目录《接口目录.md》（lowcode-jdk17，e1eccc1b5）。L1 查询、L2 处理与交付、L3 业务变更、L4 重点复核，分级不授予权限。跨行简写 GetData 均指 POST /api/DataOperation/GetData。仅复用已有回执和执行域内可读记录，不触发导入、运行、撤销或审批。

| 原编号与测试入口 | 本地复现与接通路径 | 现有 API、只读查证及责任方 | 验收出口 |
| --- | --- | --- | --- |
| [03-02-03-02-02](03-02-03-02-ai-candidates.md#03-02-03-02-02) 采纳与附件 | [起点](../../tests/app/dev/dev-state-project-planning.test.ts#L711) 同名节点中选两项，修订一项、拒绝一项，重开核原值和被采纳的键。再按原需求修订核同名换件、处理版本与撤权。 | 指定范围、逐项复核和回读已接通。L1 `GET /api/ai/v1/files/{fileId}` 和 L2 `…/download`（544、546）核本人原件。当前可读的应用和导航模型未见修订持有的附件引用。按原需求修订反查 planningAttachmentRef、原文件和处理版本，不能借原型说明或个人上传号。 | 只交付获准差异，拒绝项无写入。重开旧修订只读原件。错版、撤权时不交件，不把上传成功当作采用。 |
| [03-02-03-02-06](03-02-03-02-ai-candidates.md#03-02-03-02-06) 修改 | [起点](../../tests/app/services/project/blueprint-workspace-dataview.test.ts#L1073) 在已有模块中修改说明、插入页面和单独调序，核原键、整树及页面来源。改变原值或父键后再交付混合批，确认零写入。另核首派和失联复核的未应用，旧决定不重发。另验同一版本的交错提交只受理一方。 | L4 `POST /api/DataOperation/BatchTableOperateRequestByCRUD`（85）核分表回执。L2 `POST /api/logs/query`（306）可查审计，操作日志的提交数量不证明逐行生效。单节点与多节点已共用采纳范围和原值核对。普通更新按键落库，保存方须证实最终写条件中的预期版本，关联受理、冲突与原批。仅重查不能消除两次操作之间的并发窗口。 | 过期修改不覆盖，成功项按原键重读，失败项可定位，未知项只核原次。 |
| [03-02-03-02-10](03-02-03-02-ai-candidates.md#03-02-03-02-10) 接续 | [起点](../../tests/app/services/project-planning-ai-runner.test.ts#L1157) 在原批已拒绝后另写同值，重开核拒绝节点及未决消息。另验断线、换域、刷新后按原受理号取生成终态及持久回执。 | L1 `GET /api/ai/v1/conversations/{conversationId}/messages`（494）核消息。先辨别 L3 `POST /api/ai/turns`（483–484）实际受理方。只有原轮次确属 V1 时才按 499、501 核轮次和工具执行。旧子轮次的已消费状态不能证明生成完成。按原调用另核保存方的持久回执。 | 同名调用不串单。原批明确未应用与保存成功分开。只清已核项，未知不重发，工具消息不能证明生成完成。 |
| [03-06-07-02-02](03-06-07-02-resource-references.md#03-06-07-02-02) 字典 | [起点](../../packages/spark-reference-data/src/tests/consumer.test.ts#L357) 对同一字典定义分别返回删除标记、缺项、受限和异常值，核写后只读恢复。以同一条目重开旧业务，另核条目明确停用、删除、不可见及新选范围。 | L1 `POST /api/Dict/{Name}/GetDictPage`（104）定位条目，L2 `POST /api/DataOperation/GetData`（88）按原模型重读。区分字典类型、条目与另一张表的 Status。定义与条目已分别核对。字典维护方按原条目核停用状态、时间与可用范围。物理删除标记、流程状态和另表 Status 都不足以证明业务停用。 | 历史值能解释，不追认新键。明确停用不得新选，无权不显示受限内容。另表 Status 不参与判断。 |
| [03-06-07-02-03](03-06-07-02-resource-references.md#03-06-07-02-03) 维度 | [起点](../../tests/runtime/application/dimension/dimension-source-binding-editor.test.ts#L1008) 用同一事件的两应用来源和同码异键的定义复核原引用。新实例核本次有效定义，跨期换版后对照原业务行，禁止用本次版补历史。 | L2 `GetData`（88）分别按原行、定义键和节点键重读。将业务发生时版本与当前绑定版本分开比对，避免同名重挂。业务方核当时公共或私有归属、维度与节点键、使用版本和有效期。binding_version 只描述绑定。 | 旧业务按原版解释，新选按当期许可。原版不可判定时不自动迁移。 |
| [03-06-07-02-04](03-06-07-02-resource-references.md#03-06-07-02-04) 撤销 | [起点](../../tests/app/features/application/application-function-management/application-function-page-entry.dimension-and-delivery.test.ts#L993) 从已开导航、桌面和宿主撤回不可用的单项，保留其他修改后保存。再按原人和应用重开，对照正式撤销范围、时间、可见历史及不可见依赖。 | L2 `GetData`（88）按原业务引用和撤销记录重读，再用当前人新查询核实际可见范围。本人空结果不能用于判断无人依赖。资源方核原引用、正式撤销范围、时间及不可见依赖。已查到的本人可用范围不能说明跨应用历史。 | 两实例都拒绝新用，保留允许读取的历史依据。可见结果为空不删除。 |
| [03-07-05-02-02](03-07-05-02-batch-results.md#03-07-05-02-02) 导入行 | [起点](../../packages/spark-batch/src/tests/source-position.test.ts#L33) 对照两端点的严格转换异常，以中间空行验证第 2 条对应第 7 行。遇到过滤、拆并、缺格或混表均不得猜行。再用超出默认网格的直接键复核同批可见目标。 | L2 `POST /api/File/excel-transform/layout/preview`（262）只读解析原件，`POST /api/File/excel-transform/layout/sheet-grid`（266）按原表行列补读网格。L4 `POST /api/File/importExcel`、`importExcelData`（275–276）区分已存方案与即时配置。只读按原日志键和目标 lingma_sys_task_id 回查，布局预演与 e2e 样例均不代表原次结果。导入方核原操作的源行位置、转换输出和正式目标键或失败原因。原件页与目标页分别取证。 | 原件定位与写入查证分别交付。拆并可追到实际输入和输出，失败和未执行有原次依据。 |
| [03-07-05-02-04](03-07-05-02-batch-results.md#03-07-05-02-04) 批次恢复 | [起点](../../tests/runtime/page/semi-structured/excel-import/excel-import-formal-editor.input.test.ts#L466) 分别注入明确失败、登记冲突和回包失联。同一命令只派发一次。按原凭据重开单行与原件页，分表改变时停止，目标换批只核原文件。 | L2 `POST /api/File/excel-transform/layout/preview`（262）只读解析原件，`POST /api/File/excel-transform/layout/sheet-grid`（266）按原表行列补读网格。L2 `GetData`（88）从原文件日志追分表日志与业务行归属，核分拆、合并及换批。L4 `POST /api/import/void`（283）会作废数据，禁止用它试探状态。导入方核同一批次的逐行执行结果及允许续办范围。文件成功、作废状态和分表写入量仅证明各自范围。 | 逐项区分已执行、未执行、失败、未知。只允许有正式依据的续办，已成功及未知不得重发。 |
| [03-07-06-02-02](03-07-06-02-process-instance.md#03-07-06-02-02) 事件 | [起点](../../tests/runtime/page/structured-config/catalog/formal-topic-pages.test.ts#L319) 构造超过 20 条同文记录，按原行实例号查唯一起点并核当前事件。切换事件、引用、执行域或撤权必须停查。另核手动、表触发和调度的持久受理与版本。 | L4 `POST /api/Workflow/Run/{workflowId}`（198）是同步运行入口。只读沿事件原键查已存实例和节点，不用试跑（199–200）生成替代历史。运行方分别核手动、表操作和调度的受理键、持久实例及实际定义版本。试跑输出不能证明正式调度。 | 原事件唯一命中，失联后可重开。候选冲突、换行和晚到结果不得冒领或补发。 |
| [03-07-06-02-03](03-07-06-02-process-instance.md#03-07-06-02-03) 交接 | [起点](../../tests/runtime/page/structured-config/catalog/workflow-event-review.fixture.ts#L72) 按指定后继执行核当前或历史事件。保持键与状态不变，中途替换输出再恢复，必须拒收。步骤视图仅展示指定后继。另核真实分支、签收和后续业务。 | L2 `GetData`（88）按实例、节点执行号查实际路径。L1 `GET /api/Tasks/types`、`/api/Tasks/{id}`（301–302）须先核任务域，审批投递任务不能当作数据流程节点。运行方核实际连线、任务键和接收人。接收方核签收、办理和业务消费记录。共享输入不能证明分支。 | 下一人能核对同一任务的输出与处理结果。无签收证据只显示可见步骤。 |
| [03-07-06-02-04](03-07-06-02-process-instance.md#03-07-06-02-04) 退役 | [起点](../../packages/spark-process/src/tests/workflow-graph.test.ts#L154) 历史执行换挂实例必须拒绝。核同量换键与跨页新增，并按原版本另验并发启动、定时停发及历史保留。 | L2 `GetData`（88）分别核原版本定义与在途实例。L4 `POST /api/Tasks/queues/{queue}`（299）变更平台队列，无权据此停用某一版本或推断已停发。运行方核该版本停用生效时点、并发启动是否被拒、调度是否停发及存量处理依据。 | 禁止新触发，在途按约处理，历史仍可重查。两次都为空也不据此删除。 |
| [03-07-07-02-03](03-07-07-02-decision-tracking.md#03-07-07-02-03) 决定 | [起点](../../tests/runtime/page/structured-config/workflow/flow-run-page/flow-run-page-mount.test.ts#L1064) 同一后继分别读到普通撤回和强撤，核无人员结束记录撤回后的实例状态。另按原请求核普通分支并发有效次数。 | L3 `POST /api/Flow/FlowSubmitOrStart`（191）按动作和普通、结束分支分别查实现。L1 `GET /api/Flow/GetStepHistory`、`CanRevoke`（195、185）核历史及撤回资格，L3 `FlowRevoke`（190）写入撤回子步并恢复原发送步骤。本批只查原记录。审批方核原请求的条件更新、有效次数、拒绝方和后继。普通分支须独立取证，不能借结束节点的锁。 | 同一步仅一次有效，失败方不认领结果。回包失联只查原请求，前端防重复不算服务裁决。 |
| [03-07-07-02-04](03-07-07-02-decision-tracking.md#03-07-07-02-04) 接收 | [起点](../../tests/runtime/page/structured-config/workflow/flow-run-detail/bus-flow-detail-page-mount.test.ts#L283) 双方独立重开，撤回轮次不明时只认明确原步骤。混合警告、撤权和前序不符不能交付。另核下一办理人签收和原业务推进。 | L1 `GetStepHistory`、`GET /api/Tasks/{id}/audit`（195、304）分别定位后继步骤与任务管理记录。普通撤回历史提示不保留每次恢复关联。投递成功后按原任务和接收人查实际签收与业务推进。审批方核原步骤、决定和后继任务。接收方提供本人签收与原业务按该决定继续的依据。 | 能区分指定人、他人办理与未决，业务结果对应原决定。已读、待办消失或后继存在都不能代替签收。 |

**四个来源按需恢复。** 两个[只读会话](../data-space-retirement-ledger.md#appworks-excel-1324)读到四张物理表，均未读到对应模型。[本地验收](../data-space-retirement-ledger.md#appworks-model-1325)覆盖建模到重开。当前只允许实服读取，不建库、不登记模型、不改权限、不触发真实业务。

1. **先核登记与访问。** 应用、权限、配置或模型有变时才重查相应来源。固定会话和执行域，按库表核 View_TblList 与 Base_TblField，再以来源及目录空间核 Base_DataModel。空结果交配置方区分未登记、目录不符、不可见与未读全。多条命中先核原键，不取首条。确未登记也须另获实服变更授权。获准后复用原表，明确选定所缺模型，核权限、重名、字段预览、正式回执和新会话独立回读。失联只核原次。
2. **唯一命中后按用途复读。** 用 [readTableModel](../../src/platform-adapters/api/platform/data-space/design/data-space-design-api.ts#L449) 核原库表、正式模型键、主键与[原生列清单](../../src/platform-adapters/resources/shared/record-sources.ts#L25)。设计可读不代表业务可读。通过原业务 DataView 重查个人表、行、列与动作权限。缺列、权限变化或查询不完整都不能当作空结果。
3. **Excel 两个来源。** 单文件沿 Base_ImportData_log.rowid → Base_ImportData_log_table.log_id，另用目标行 lingma_sys_task_id 核同批。文件与分表在目标页读取前后复查。旧目标被覆盖或转换拆并时，需原次转换记录才能还原历史。即使模型齐全，也要分别验证行关联和续办范围。
4. **流程两个来源，起点另核。** Base_Workflow_Instance 按定义查询在途，Base_Workflow_NodeInstance 按实例查询步骤。事件核对另查运行目录的 Base_WorkflowNodeDefinition 与起始执行输入。起点定义未包含在四张表的既有结论中。在途核验不等待起点定义，人工交接另取本人任务。审批按原步骤独立验证。

**何时结束一项。** 在原编号分开记录本地接通、实服只读、正式签收。主责包、生产入口、分项结果、失败恢复和下游新实例全部满足原本地合同才改计数。已知关键语义尚未核实，保留部分接通。实服读取只证明当次可见事实，正式签收须有授权范围内同笔记录及接收人独立复查。外部输入要写明责任方、原键、待证字段和第一条恢复断言。没有新证据不重跑。

**每批出口。** 具名输入区分互斥模式，回包按可判别状态收窄。漏传必填键、错传类型、把未决当成功应在编译时失败。包内、主项目和跨层用例按同一反例验收。清理已替代逻辑和冗余测试后，对定版代码执行门禁与一次无监听全量，保留首轮和复验结论。更新原记录。获准提交推送时，仅交付通过工程验收的本批改动，三端独立回读同一版本。按仓规清理已移交的可恢复过程副本。

### 当前优先核对的交付风险

| 影响范围 | 直接证据与接手条件 |
| --- | --- |
| 人员数据权限 | [05-02 展示、输入、选择与反馈](05-02-interaction.md#需求与源码覆盖)核普通实体缺权限载荷时的允许策略。接口方给出正式含义，验缺失与显式空对象，不能从菜单推断许可。 |
| 企业开通与受托入口 | [01-01 企业开通与登录](01-01-access.md#需求与源码覆盖)核初始化非空回包和自动登录。[01-02 平台管理与应用授权](01-02-governance.md#需求与源码覆盖)核逐应用委派，[02-03 内部事务与受托管理](02-03-administration.md#需求与源码覆盖)核本人正式入口。 |
| AI 需求材料 | [03-02 需求澄清与 AI 设计](03-02-requirements.md#需求与源码覆盖)核本人 DOCX 的登记和原件。原项目关联、Agent 接纳和原生成任务终态另验。 |
| 多租户交付 | [03-05-04 工单应用项目](03-05-04-work-order.md#业务样本的实施边界)补齐正式应用、两企业获准样本及真实下游。[03-05-05 SmartBid 标书应用项目](03-05-05-smartbid.md)独立验人工、共享、AI 和渠道。 |
| 审批与恢复 | [03-07 批量、流程与外部能力选配](03-07-business-options.md#需求与源码覆盖)执行[审批办理](03-07-07-02-decision-tracking.md#验收标准)的派发前检查。待生产表单接入后，核原次保存和审批回执、未知结果及后继人接收。 |

工具栏按显式选行判定。刷新、保存及行操作复用内置确认。查询失败恢复原选择，替换行后清理失效选择。未完成的采纳保留已发结果。详见[公共包功能表](../data-space-retirement-ledger.md#appworks-package-function-review)。

未确认的规则和服务合同由[责任方与恢复条件](../../docs/architecture/appworks-project-planning/project-governance-contracts.md#决策与阻断)承接。每次变更须复查直接依赖、运行注入、正式版本与所有实际消费者。未获准的待交付项不自动开工。

## 异常与恢复

原操作结果未知时只查原次，已确认但读取失败只补读。缺合同或样本时明确责任人、受阻范围和恢复用例。变更后重验旧调用、新调用、原引用和受影响消费者。缺证据不得正式签收。实际状态由[唯一实施台账](../data-space-retirement-ledger.md)维护。
