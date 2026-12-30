# 03-02-03-02 生成可审查候选

[03-02-03 AI 建设内核包](03-02-03-ai-kernel.md) · [节点标准](../../docs/architecture/appworks-project-planning/README.md#节点格式)

[工作内容](#工作内容) · [现状与建设计划](#现状与建设计划) · [验收标准](#验收标准)

## 目标与边界

从需求到蓝图、页面及交付结果均可定位原对象。治理工具属于有条件的能力，需先确认执行接口及授予范围。

## 责任与前置

**AI 建设负责人** 牵头。取得获准需求、工具能力与原候选。先验证生成、人工采纳和分项交付，再验证选用的治理工具与跨会话恢复。

## 工作内容

| 编号 | 功能 | 输入 | 办理 | 输出与接收方 | 失败判定 |
| --- | --- | --- | --- | --- | --- |
| 03-02-03-02-01 <a id="03-02-03-02-01"></a> | 限定建设意图 | 当前需求和可用工具 | 为澄清、设计或变更选定唯一办理路径 | 建设会话取得可用范围 | 意图冲突仍同时执行 |
| 03-02-03-02-02 <a id="03-02-03-02-02"></a> | 固定人工决定 | 原需求修订、材料及许可 | 记录工作台传入的人工决定和边界，原文换版后重新核对 | 设计人取得版本和审查依据 | 摘要替代原文或沿用旧授权 |
| 03-02-03-02-03 <a id="03-02-03-02-03"></a> | 生成蓝图与页面 | 任务、场景、视图和组件目录 | 生成层级、引用、输入映射及配置页，隔离每次候选 | 工作台接蓝图、登记与查询配置 | 生成时直接写生产业务 |
| 03-02-03-02-04 <a id="03-02-03-02-04"></a> | 接入验证规则 | 候选配置与正式合同 | 查引用、可用操作、目标和版本 | 提交人获得逐项冲突 | 校验隐式触发业务动作 |
| 03-02-03-02-05 <a id="03-02-03-02-05"></a> | 交付验证结论 | 本次校验与受影响消费者 | 列明通过、失败、未执行及待核范围 | 复核人按原候选回查 | 漏验项计入通过 |
| 03-02-03-02-06 <a id="03-02-03-02-06"></a> | 核交付授权 | 选定差异、当前范围和人工决定 | 逐对象复核实际保存许可与版本 | 交付处理方取得获准差异 | 把建设会话当作正式写入许可 |
| 03-02-03-02-07 <a id="03-02-03-02-07"></a> | 按对象原次回读 | 已批准操作与正式键 | 区分文件、模型、配置及命令，数据操作经正式数据视图 | 建设人取得对应分项回执 | 单项成功代表整组 |
| 03-02-03-02-08 <a id="03-02-03-02-08"></a> | 移交应用蓝图 | 已采纳定义、节点和页面 | 接收工作台和宿主核验的正式来源及企业启用结果 | 新调用按正式版本独立装载 | 候选或预览替代正式发布 |
| 03-02-03-02-09 <a id="03-02-03-02-09"></a> | 限制治理工具 | 工具登记与本次身份 | 按允许的查询、指导、校验、状态和调用边界办理 | 工作台得到独立结果和原调用 | 校验或查询产生隐式写入 |
| 03-02-03-02-10 <a id="03-02-03-02-10"></a> | 中断后恢复 | 原会话、原操作及未核分项 | 核迟回、换人、撤权、版本漂移和部分成功 | 接续人只接未决事项 | 自动重发未知操作或覆盖人工修改 |
| 03-02-03-02-11 <a id="03-02-03-02-11"></a> | 管理会话与工具调度 | 会话修订、工具登记和可用范围 | 逐调用核任务、参数和取消，区分候选工具与有副作用的操作 | 工作台取得原次工具结果和执行记录 | 用另一次会话的批准放行 |
| 03-02-03-02-12 <a id="03-02-03-02-12"></a> | 核 Agent 定义的正式来源 | 正式定义、发布版和宿主注入能力 | 按发布版新建会话，分别记录定义版本和本次候选版本 | 宿主按原定义核任务，人员按候选核采纳 | 定义发布被当成应用候选已采纳 |

## 交付与接收

实现分工见[工作流边界与反例](../../docs/spark-project-skills-to-appworks-ai-workflow-zh.md)和[03-02-04-02 实现人工审查和版本采纳](03-02-04-02-design-adoption.md)。通用内核管理会话、工具调度和候选来源。下表涉及的正式保存、授权与发布由相应业务方执行，内核只接收本次工具的事实。建设内核交原候选和调用记录，工作台确认差异，宿主提供获准的执行能力。

对应的[当前实现与差距](../../docs/architecture/code-map/README.md#project-p08)由[04-01 页面设计、预览与发布](04-01-design.md)复验。核原版本、实际消费和不可复用的旧结果。

### 现状与建设计划

直接参与的包有[spark-ai](00-appworks-plan.md#package-spark-ai)、[spark-data](00-appworks-plan.md#package-spark-data)、[spark-json-document](00-appworks-plan.md#package-spark-json-document)。先验证会话、工具和原候选，再交工作台核人工决定。材料上传依赖文件方，正式对象的回读由相应业务方执行。 [判断口径](00-appworks-plan.md#从现有包查建设计划)

| 交付项 | 已有功能与源码 | 优先动作 | 缺口或未证条件 | 建设与接收 |
| --- | --- | --- | --- | --- |
| [03-02-03-02-01](#03-02-03-02-01) 限定建设意图 | 宿主分别限定可用节点和页面设计模式。[project-planning-agent-workflow-binding.ts 235](../../src/services/project-planning/project-planning-agent-workflow-binding.ts#L235)、[page-design-ai-runner.ts 218](../../src/services/page-design/page-design-ai-runner.ts#L218) | 验证复用 | 建设意图属宿主，模型会话不能自行扩展范围 | 取同一输入分别进入澄清、建议和交付，核实际工具清单 |
| [03-02-03-02-02](#03-02-03-02-02) 固定人工决定 | 当前蓝图只支持整批允许或拒绝，列出逐项差异仍无法表达独立决定。工作台逐条列出差异后只接收一个决定。DOCX 已派发后才关窗，同一租约和修订可接收迟回。重开只提供原件复查，核对前不展示文件号。工作台按本次策划范围展示节点需求、场景和附件引用。刷新正式树后先比对原节点、材料和调用范围，换版须重开确认。个人原件可以按原键只读复查，跨次保留处理版本，失败撤下确认。个人登记不进入策划输入和采纳依据。[planning-file-resource.ts 39](../../src/platform-adapters/resources/shared/planning-file-resource.ts#L39)、[registered-file.ts 63](../../packages/spark-files/src/registered-file.ts#L63)、[planning-file-resource.ts 53](../../src/platform-adapters/resources/shared/planning-file-resource.ts#L53)、[dev-state-project-planning.test.ts 86](../../tests/app/dev/dev-state-project-planning.test.ts#L86)、[节点材料](../../src/views/features/application/application-function-management/ui/blueprint-planning/ProjectPlanningDocumentImportDialog.vue#L45)、[核已审范围](../../src/services/project-planning/project-planning-ai-runner.ts#L214)、[重开确认](../../tests/app/dev/dev-state-project-planning.test.ts#L253)、[换版与调用变更](../../tests/app/services/project-planning-ai-runner.test.ts#L909)、[只核原件](../../tests/app/dev/dev-state-project-planning.test.ts#L199)、[处理版本](../../packages/spark-files/src/registered-file.ts#L75)、[planning-file-resource.ts 118](../../src/platform-adapters/resources/shared/planning-file-resource.ts#L118)、[project-planning-attachments.ts 25](../../src/services/project-planning/project-planning-attachments.ts#L25)、[dev-state-ai-workflows.ts 638](../../src/views/features/application/application-function-management/ui/blueprint-state/dev-state-ai-workflows.ts#L638)、[dev-state-ai-workflows.ts 694](../../src/views/features/application/application-function-management/ui/blueprint-state/dev-state-ai-workflows.ts#L694)、[dev-state-project-planning.test.ts 54](../../tests/app/dev/dev-state-project-planning.test.ts#L54)、[dev-state-project-planning.test.ts 126](../../tests/app/dev/dev-state-project-planning.test.ts#L126)、[ProjectPlanningDocumentImportDialog.vue 72](../../src/views/features/application/application-function-management/ui/blueprint-planning/ProjectPlanningDocumentImportDialog.vue#L72)、[dev-state-ai-workflows.ts 796](../../src/views/features/application/application-function-management/ui/blueprint-state/dev-state-ai-workflows.ts#L796)、[project-planning-ai-runner.ts 109](../../src/services/project-planning/project-planning-ai-runner.ts#L109)、[grouped-planning-contract.test.ts 114](../../tests/app/services/project-planning/grouped-planning-contract.test.ts#L114) | 补齐功能 | 先接通独立节点的逐项决定，保留未采纳项，移动与联动排序重新核整树。两个账号当前可见的应用与导航模型均未读到需求修订持有的 planningAttachmentRef。个人文件、原型说明及发布版本均不代填。按项目和修订定位正式引用，核同名换件、处理版本与读取权撤销。 | 按[工作台分项验收](03-02-04-02-design-adoption.md#03-02-04-02-05)核批准边界。以同一材料原件和修订重开工作台，核换版、原决定和旧授权失效 |
| [03-02-03-02-03](#03-02-03-02-03) 生成蓝图与页面 | 按原项目隔离策划候选，页面候选留在本次编辑器，工作台接收蓝图、登记及查询配置。[project-planning-ai-runner.ts 213](../../src/services/project-planning/project-planning-ai-runner.ts#L213)、[page-design-ai-runner.ts 330](../../src/services/page-design/page-design-ai-runner.ts#L330) | 验证复用 | 跨工作区正式材料修订仍由固定决定和移交核验 | 为蓝图、登记及查询配置分别保留原候选和会话引用，交人工审查 |
| [03-02-03-02-04](#03-02-03-02-04) 接入验证规则 | 设计运行前有校验与放行检查。[page-design-gates.ts 172](../../src/services/page-design/page-design-gates.ts#L172)、[page-design-ai-runner.ts 218](../../src/services/page-design/page-design-ai-runner.ts#L218) | 验证复用 | 页面校验不代表蓝图引用及数据范围都已有效 | 用失效引用、缺组件及越域视图核逐项拒绝，校验期间不写业务 |
| [03-02-03-02-05](#03-02-03-02-05) 交付验证结论 | 可读取校验状态并格式化失败信息。[page-design-gates.ts 157](../../src/services/page-design/page-design-gates.ts#L157)、[page-design-gates.ts 334](../../src/services/page-design/page-design-gates.ts#L334) | 补齐功能 | 需区分未执行、未通过与本次通过 | 按原候选关联规则版本和结论，工作台不沿用同名旧结果 |
| [03-02-03-02-06](#03-02-03-02-06) 核交付授权 | 单条、同父与跨父新增、混合、修改、移动和排序共用原视图回执。人工采纳固定项目、节点、父键及字段，纯修改独立核原值。派发前冲突保留草稿，普通保存和选中行保存也要复查。原批核完整键集、动作计数与新增映射。明确未应用时终止原决定，只撤回未变的原批暂存。后到编辑保留，另批或部分成功不作整批拒绝。已接纳仍核节点及整树，失联只查原批。[blueprint-workspace-dataview.test.ts 1073](../../tests/app/services/project/blueprint-workspace-dataview.test.ts#L1073)、[blueprint-workspace-dataview.test.ts 1055](../../tests/app/services/project/blueprint-workspace-dataview.test.ts#L1055)、[blueprint-workspace-dataview.test.ts 404](../../tests/app/services/project/blueprint-workspace-dataview.test.ts#L404)、[blueprint-save-receipt.ts 11](../../packages/spark-project-model/src/io/blueprint-save-receipt.ts#L11)、[blueprint-save-receipt.ts 82](../../packages/spark-project-model/src/io/blueprint-save-receipt.ts#L82)、[blueprint-save-receipt.ts 135](../../packages/spark-project-model/src/io/blueprint-save-receipt.ts#L135)、[blueprint-workspace-child-batch.ts 365](../../src/platform-adapters/project/blueprint-workspace/blueprint-workspace-child-batch.ts#L365)、[blueprint-workspace-save.ts 181](../../src/platform-adapters/project/blueprint-workspace/blueprint-workspace-save.ts#L181)、[blueprint-batch-readback.test.ts 192](../../packages/spark-project-model/src/tests/io/blueprint-batch-readback.test.ts#L192)、[public-definition-imports.test.ts 337](../../tests/scripts/public-definition-imports.test.ts#L337)、[blueprint-batch-readback.ts 226](../../packages/spark-project-model/src/io/blueprint-batch-readback.ts#L226)、[blueprint-workspace-save.ts 134](../../src/platform-adapters/project/blueprint-workspace/blueprint-workspace-save.ts#L134)、[project-planning-agent-workflow-binding.ts 159](../../src/services/project-planning/project-planning-agent-workflow-binding.ts#L159)、[project-planning-agent-workflow-binding.ts 579](../../src/services/project-planning/project-planning-agent-workflow-binding.ts#L579)、[grouped-planning-contract.test.ts 240](../../tests/app/services/project-planning/grouped-planning-contract.test.ts#L240)、[grouped-planning-contract.test.ts 288](../../tests/app/services/project-planning/grouped-planning-contract.test.ts#L288)、[page-design-operation-guard.ts 37](../../src/services/page-design/page-design-operation-guard.ts#L37)、[page-design-operation-guard.test.ts 45](../../tests/app/services/page-design-operation-guard.test.ts#L45)、[page-design-operation-guard.test.ts 71](../../tests/app/services/page-design-operation-guard.test.ts#L71)、[blueprint-batch-readback.ts 79](../../packages/spark-project-model/src/io/blueprint-batch-readback.ts#L79)、[blueprint-workspace-child-batch.ts 299](../../src/platform-adapters/project/blueprint-workspace/blueprint-workspace-child-batch.ts#L299)、[blueprint-batch-readback.ts 218](../../packages/spark-project-model/src/io/blueprint-batch-readback.ts#L218)、[blueprint-workspace-save.ts 226](../../src/platform-adapters/project/blueprint-workspace/blueprint-workspace-save.ts#L226)、[dev-state-blueprint-workspace.test.ts 669](../../tests/app/dev/dev-state-blueprint-workspace.test.ts#L669)、[dev-state-blueprint-workspace.test.ts 692](../../tests/app/dev/dev-state-blueprint-workspace.test.ts#L692)、[application-function-page-entry.entry-and-data-space.test.ts 644](../../tests/app/features/application/application-function-management/application-function-page-entry.entry-and-data-space.test.ts#L644)、[dev-state-blueprint-workspace.test.ts 739](../../tests/app/dev/dev-state-blueprint-workspace.test.ts#L739)、[project-planning-agent-workflow-binding.ts 394](../../src/services/project-planning/project-planning-agent-workflow-binding.ts#L394)、[project-planning-ai-runner.ts 249](../../src/services/project-planning/project-planning-ai-runner.ts#L249)、[project-planning-ai-runner.test.ts 679](../../tests/app/services/project-planning-ai-runner.test.ts#L679)、[grouped-planning-contract.test.ts 40](../../tests/app/services/project-planning/grouped-planning-contract.test.ts#L40)、[ai-turn-bridge.ts 453](../../src/services/ai/ai-turn-bridge.ts#L453)、[ai-turn-bridge.ts 461](../../src/services/ai/ai-turn-bridge.ts#L461)、[dev-state-ai-run-state.ts 104](../../src/views/features/application/application-function-management/ui/blueprint-state/dev-state-ai-run-state.ts#L104)、[ai-host.test.ts 646](../../tests/app/services/ai-host.test.ts#L646)、[dev-state-project-planning.test.ts 418](../../tests/app/dev/dev-state-project-planning.test.ts#L418)、[blueprint-workspace-dataview.test.ts 1104](../../tests/app/services/project/blueprint-workspace-dataview.test.ts#L1104)、[blueprint-workspace-dataview.test.ts 433](../../tests/app/services/project/blueprint-workspace-dataview.test.ts#L433)、[blueprint-save-receipt.ts 46](../../packages/spark-project-model/src/io/blueprint-save-receipt.ts#L46)、[blueprint-save-receipt.ts 113](../../packages/spark-project-model/src/io/blueprint-save-receipt.ts#L113)、[project-planning-agent-workflow-binding.ts 452](../../src/services/project-planning/project-planning-agent-workflow-binding.ts#L452)、[blueprint-workspace-dataview.ts 443](../../src/platform-adapters/project/blueprint-workspace/blueprint-workspace-dataview.ts#L443)、[blueprint-workspace-save.ts 489](../../src/platform-adapters/project/blueprint-workspace/blueprint-workspace-save.ts#L489)、[blueprint-workspace-child-batch.ts 305](../../src/platform-adapters/project/blueprint-workspace/blueprint-workspace-child-batch.ts#L305) | 核定合同 | 已证原值变化时派发为零。普通 CRUD 的更新条件按行键定位，两次预检均通过后仍可能覆盖。保存方须核实际执行域是否带预期版本，同版交错提交应只受理一方，按原批返回冲突行。发布指针不充当编辑版本。 | 由宿主核实际对象、人员、版本及许可，未获准只保留候选 |
| [03-02-03-02-07](#03-02-03-02-07) 按对象原次回读 | 分开核工具派发、文件原回执、场景模型与配置行的提交日志。[page-design-inline-delivery.ts 151](../../src/services/page-design/page-design-inline-delivery.ts#L151)、[page-design-inline-delivery.ts 176](../../src/services/page-design/page-design-inline-delivery.ts#L176) | 验证复用 | 本次办理结果已区分，跨会话失联时仍需原操作键 | 文件成功而场景失败时只接续未决项，内核不另写业务 |
| [03-02-03-02-08](#03-02-03-02-08) 移交应用蓝图 | 人工决定与发布清单对照后，宿主重新加载当前人的应用菜单。以独立 PageRuntime 装载已发布工具和场景，核节点、发布指针及整组修订。成功给出实例键，失败保留已确认的发布，不重发。[use-page-design.ts 412](../../src/views/features/application/application-function-management/ui/page-design/use-page-design.ts#L412)、[publication-delivery.ts 79](../../src/platform-adapters/project/publication-delivery.ts#L79)、[published-delivery.ts 29](../../packages/spark-app/src/router/published-delivery.ts#L29)、[page-runtime-pool.ts 413](../../packages/spark-app/src/router/page-runtime-pool.ts#L413)、[page-publication-ai-review.ts 605](../../tests/app/dev/page-publication-ai-review.ts#L605) | 验证复用 | 实服按企业与接收人另验启用、撤权和换版。装载复核不会触发页面动作，也不代表使用者获得业务数据权限。 | 由工作台核逐项差异和发布版本，内核接收采用记录并保留未采纳项 |
| [03-02-03-02-09](#03-02-03-02-09) 限制治理工具 | 正式工具执行前可按指令拦截。[tool-call-executor.ts 162](../../packages/spark-ai/src/agent/tool-loop/tool-call-executor.ts#L162)、[tool-call-executor.ts 198](../../packages/spark-ai/src/agent/tool-loop/tool-call-executor.ts#L198) | 验证复用 | 须区分只读查询、校验与产生副作用的工具 | 模拟换人、撤权及缺回调，核禁用工具未执行、只读工具未产生写入 |
| [03-02-03-02-10](#03-02-03-02-10) 中断后恢复 | 策划按本人、企业、应用、项目、服务会话、受理轮次、工具组和调用号定位。重开核原需求、参数、逐项回传和连续答复。保存已确认而整树未通过时，收到答复仍保留原工具组，重读节点相符才解除。原批明确未应用时工作台列出拒绝节点，后来同值不改判。消息缺项或断链仍可看原批结论，保留未核项。刷新仅恢复定位，切域失效，未决不重发。时间表达式沿 V1 查原轮次。[project-planning-ai-runner.test.ts 948](../../tests/app/services/project-planning-ai-runner.test.ts#L948)、[project-planning-ai-runner.ts 377](../../src/services/project-planning/project-planning-ai-runner.ts#L377)、[ai-turn-bridge.ts 115](../../src/services/ai/ai-turn-bridge.ts#L115)、[ai-turn-bridge.ts 460](../../src/services/ai/ai-turn-bridge.ts#L460)、[dev-state-ai-run-state.ts 108](../../src/views/features/application/application-function-management/ui/blueprint-state/dev-state-ai-run-state.ts#L108)、[ai-host.test.ts 616](../../tests/app/services/ai-host.test.ts#L616)、[dev-state-project-planning.test.ts 510](../../tests/app/dev/dev-state-project-planning.test.ts#L510)、[runtime-api.ts 712](../../packages/spark-data/src/query/formal-owner/request/runtime-api.ts#L712)、[blueprint-workspace-save.ts 489](../../src/platform-adapters/project/blueprint-workspace/blueprint-workspace-save.ts#L489)、[project-planning-ai-runner.ts 184](../../src/services/project-planning/project-planning-ai-runner.ts#L184)、[ai-turn-bridge.ts 101](../../src/services/ai/ai-turn-bridge.ts#L101)、[ai-turn-bridge.ts 461](../../src/services/ai/ai-turn-bridge.ts#L461)、[ai-host.test.ts 642](../../tests/app/services/ai-host.test.ts#L642)、[useDevState.ts 370](../../src/views/features/application/application-function-management/ui/blueprint-state/useDevState.ts#L370)、[ProjectPlanningDocumentImportDialog.vue 23](../../src/views/features/application/application-function-management/ui/blueprint-planning/ProjectPlanningDocumentImportDialog.vue#L23)、[application-function-page-entry.ai-and-prototype.test.ts 171](../../tests/app/features/application/application-function-management/application-function-page-entry.ai-and-prototype.test.ts#L171)、[ai-turn-resource.ts 190](../../packages/spark-ai/src/agent/conversation/turn/ai-turn-resource.ts#L190)、[ai-turn-draft-runner.ts 145](../../packages/spark-ai/src/agent/conversation/turn/ai-turn-draft-runner.ts#L145)、[cron-assistance.ts 24](../../src/platform-adapters/resources/structured-config/workflow-definition/trigger/cron-assistance.ts#L24)、[workflow-definition-page.vue 36](../../src/views/features/data-platform/structured-config/workflow-definition/ui/workflow-definition-page.vue#L36)、[ai-turn-draft-runner.test.ts 76](../../packages/spark-ai/src/tests/agent/conversation/turn/ai-turn-draft-runner.test.ts#L76)、[formal-topic-pages.test.ts 1003](../../tests/runtime/page/structured-config/catalog/formal-topic-pages.test.ts#L1003)、[ai-turn-bridge.ts 369](../../src/services/ai/ai-turn-bridge.ts#L369)、[ai-tool-receipt.ts 184](../../packages/spark-ai/src/agent/conversation/turn/ai-tool-receipt.ts#L184)、[ai-turn-bridge.ts 316](../../src/services/ai/ai-turn-bridge.ts#L316)、[project-planning-ai-runner.ts 189](../../src/services/project-planning/project-planning-ai-runner.ts#L189)、[dev-state-ai-run-state.ts 37](../../src/views/features/application/application-function-management/ui/blueprint-state/dev-state-ai-run-state.ts#L37)、[dev-state-ai-workflows.ts 819](../../src/views/features/application/application-function-management/ui/blueprint-state/dev-state-ai-workflows.ts#L819)、[ProjectPlanningDocumentImportDialog.vue 30](../../src/views/features/application/application-function-management/ui/blueprint-planning/ProjectPlanningDocumentImportDialog.vue#L30)、[ai-turn-resource.test.ts 49](../../packages/spark-ai/src/tests/agent/conversation/turn/ai-turn-resource.test.ts#L49)、[ai-host.test.ts 485](../../tests/app/services/ai-host.test.ts#L485)、[dev-state-project-planning.test.ts 666](../../tests/app/dev/dev-state-project-planning.test.ts#L666)、[application-function-page-entry.ai-and-prototype.test.ts 167](../../tests/app/features/application/application-function-management/application-function-page-entry.ai-and-prototype.test.ts#L167)、[ai-tool-receipt.ts 131](../../packages/spark-ai/src/agent/conversation/turn/ai-tool-receipt.ts#L131)、[parse.ts 37](../../packages/spark-json-document/src/core/parse.ts#L37)、[ajax-result.ts 45](../../packages/spark-utils/src/http/ajax-result.ts#L45)、[ai-turn-resource.test.ts 182](../../packages/spark-ai/src/tests/agent/conversation/turn/ai-turn-resource.test.ts#L182)、[ai-tool-receipt.ts 275](../../packages/spark-ai/src/agent/conversation/turn/ai-tool-receipt.ts#L275)、[ai-tool-recovery.ts 87](../../src/platform-adapters/resources/shared/ai-tool-recovery.ts#L87)、[ai-turn-bridge.ts 479](../../src/services/ai/ai-turn-bridge.ts#L479)、[dev-state-ai-run-state.ts 131](../../src/views/features/application/application-function-management/ui/blueprint-state/dev-state-ai-run-state.ts#L131)、[dev-state-project-planning.test.ts 443](../../tests/app/dev/dev-state-project-planning.test.ts#L443)、[ai-host.test.ts 695](../../tests/app/services/ai-host.test.ts#L695)、[ai-turn-bridge.ts 204](../../src/services/ai/ai-turn-bridge.ts#L204)、[project-planning-ai-runner.ts 328](../../src/services/project-planning/project-planning-ai-runner.ts#L328)、[ai-turn-resource.test.ts 127](../../packages/spark-ai/src/tests/agent/conversation/turn/ai-turn-resource.test.ts#L127)、[blueprint-batch-readback.ts 349](../../packages/spark-project-model/src/io/blueprint-batch-readback.ts#L349)、[ai-tool-recovery.ts 134](../../src/platform-adapters/resources/shared/ai-tool-recovery.ts#L134)、[dev-state-project-planning.test.ts 372](../../tests/app/dev/dev-state-project-planning.test.ts#L372)、[ai-host.test.ts 559](../../tests/app/services/ai-host.test.ts#L559)、[ai-host.test.ts 412](../../tests/app/services/ai-host.test.ts#L412)、[ai-turn-bridge.ts 388](../../src/services/ai/ai-turn-bridge.ts#L388)、[ai-tool-receipt.ts 95](../../packages/spark-ai/src/agent/conversation/turn/ai-tool-receipt.ts#L95)、[ai-tool-receipt.ts 174](../../packages/spark-ai/src/agent/conversation/turn/ai-tool-receipt.ts#L174)、[ai-tool-receipt.ts 218](../../packages/spark-ai/src/agent/conversation/turn/ai-tool-receipt.ts#L218)、[ai-turn-resource.test.ts 155](../../packages/spark-ai/src/tests/agent/conversation/turn/ai-turn-resource.test.ts#L155)、[dev-state-ai-run-state.ts 113](../../src/views/features/application/application-function-management/ui/blueprint-state/dev-state-ai-run-state.ts#L113)、[dev-state-project-planning.test.ts 492](../../tests/app/dev/dev-state-project-planning.test.ts#L492)、[public-definition-imports.test.ts 78](../../tests/scripts/public-definition-imports.test.ts#L78)、[ai-host.test.ts 633](../../tests/app/services/ai-host.test.ts#L633)、[ai-turn-bridge.ts 196](../../src/services/ai/ai-turn-bridge.ts#L196)、[ai-turn-bridge.ts 464](../../src/services/ai/ai-turn-bridge.ts#L464)、[project-planning-ai-runner.ts 191](../../src/services/project-planning/project-planning-ai-runner.ts#L191)、[project-planning-ai-runner.ts 312](../../src/services/project-planning/project-planning-ai-runner.ts#L312)、[blueprint-batch-readback.test.ts 153](../../packages/spark-project-model/src/tests/io/blueprint-batch-readback.test.ts#L153)、[public-definition-imports.test.ts 337](../../tests/scripts/public-definition-imports.test.ts#L337) | 补齐功能 | 两个账号均核到会话 user_id 对应登录 ID，另核登录行 ROWID。旧工具子轮次的消费状态早于消息追加和后续生成。正式数据库只读复核只返回现值，无法单凭现值结算失联操作。需按原受理轮次与调用号核生成终态及持久保存回执，并在新实例按原批核节点。存储不可用只在内存保留。 | 关联原调用和未结分项，恢复只查原次，迟到结果不得覆盖人工修改 |
| [03-02-03-02-11](#03-02-03-02-11) 管理会话与工具调度 | 内核固定本次工具派发，宿主由原编辑门面接收，会话请求绑定数据命令。[ai-turn-resource.ts 212](../../packages/spark-ai/src/agent/conversation/turn/ai-turn-resource.ts#L212)、[project-planning-ai-runner.ts 259](../../src/services/project-planning/project-planning-ai-runner.ts#L259)、[project-planning-ai-runner.ts 336](../../src/services/project-planning/project-planning-ai-runner.ts#L336)、[tool-call-executor.ts 198](../../packages/spark-ai/src/agent/tool-loop/tool-call-executor.ts#L198) | 验证复用 | 并行会话隔离及退出后的工具结果需联验 | 同一用户同时设计两个应用，逐次比对工具输入、返回和取消范围 |
| [03-02-03-02-12](#03-02-03-02-12) 核 Agent 定义的正式来源 | 定义页有发布和原定义核对路径。[WorkflowDesigns.vue 926](../../src/views/app/WorkflowDesigns.vue#L926)、[publication.ts 110](../../src/platform-adapters/resources/repository/agent-workflow/publication.ts#L110) | 验证复用 | 定义发布、运行采用及应用候选采纳是三份证据 | 新会话按实际定义版核执行，再以原候选核工作台采纳，分别签收 |

2026-12-30 [第 1357 批](../data-space-retirement-ledger.md#appworks-ai-1357)（工作包 02、20，03-02-03-02-06、10，限一个合并批，本地验证通过）。原批拒绝传到工作台，已拒绝的采纳不再进入核验或自动重试。只撤回仍与原批一致的草稿。后续编辑和缺证明的原请求保留，旧工具不重发。

2026-12-30 [第 1353 批](../data-space-retirement-ledger.md#appworks-ai-1353)（工作包 02、20，03-02-03-02-06、10，限一个合并批，本地验证通过）。项目模型包将原回执与整树回读分开。单条、同父及跨父新增、混合、纯修改、移动和排序共用一次采纳范围。保存已确认但回读不符时按原键重查。失联限原批核验，另次人工提交不补签。工作台按同一工具组复查原消息、保存与节点，刷新仅恢复定位。

2026-12-30 [第 1349 批](../data-space-retirement-ledger.md#appworks-ai-1349)（工作包 02、20，03-02-03-02-02、06、10，本地合并验收通过）。同一工作区关窗后只接已派发原件的回执。会话暂不可用时，单独查询原批节点。前序缺项时分开显示已读结果与待核的接续。需求修订归属、并发裁决和持久回执保留原验收条件。

2026-12-29 [第 1345 批](../data-space-retirement-ledger.md#appworks-planning-1345)（03-02-03-02-02、06、10）。工作包 02、20，一个合并批。原需求修订未取得正式附件引用。单条和多条修改先核人工批准范围和字段原值，已发现的冲突保留草稿且不派发。工具待核项按原调用关联保存确认和逐节点独立回读，刷新后不凭同值清除。并发写入与跨刷新原次证据仍待核。定版门禁及全仓 958 文件 21,709 项通过。

2026-12-29 [第 1343 批](../data-space-retirement-ledger.md#appworks-reference-1343)（03-02-03-02-10，本地合并验收通过）。两个实服账号的 V1 会话均由 ID 命中，登录行由 ROWID 命中。任一变化不接受旧定位。原工具的持久操作和业务终态仍需独立证明。

2026-12-29 [第 1336 批](../data-space-retirement-ledger.md#appworks-ai-1336)（03-02-03-02-10，本地合并验收通过）。人工采纳后的命令在等待回传前就能定位。重开按原工具组核参数、结果、连续答复，并以独立视图复查节点。部署本人映射、持久操作与原提交回执待核。

2026-12-29 [第 1335 批](../data-space-retirement-ledger.md#appworks-ai-1335)（03-02-03-02-06，本地合并验收通过）。纯修改多节点提交前复查原值、提交后逐项按原键回读。未知回包只核唯一原日志，不重发。正式服务能否在两次预检都通过后按版本拒绝并发覆盖仍待证。

2026-12-29 [第 1334 批](../data-space-retirement-ledger.md#appworks-ai-1334)（03-02-03-02-02，本地门禁通过，全量 1 项超时，原文件单独复测通过）。策划发起前展示每个入选节点的需求与引用。同步蓝图后核原材料、节点和调用范围，变更则重开确认。个人原件重查只读，核对失败撤下确认，个人键不作为采纳依据。项目需求修订所采用的原件、版本和读取许可另验。

2026-12-29 [第 1330 批](../data-space-retirement-ledger.md#appworks-ai-1330)（03-02-03-02-10，本地合并验收通过）。工作包 02、20 同一标签页刷新后，新工作区凭原登录与应用复核首条用户消息和原工具组。逐项核实且有后续才清该笔，换域失效。存储不可用时提示仅当前工作区可核。未确认不重发。

2026-12-28 [第 1326 批](../data-space-retirement-ledger.md#appworks-ai-1326)（03-02-03-02-10，本地合并验收通过）。工作包 02、20 在原登录的项目工作区交接待核请求。离页后迟到或接续流断开，可由新页面按本人新查询检查原组消息。缺项、冲突及后续未明均保留，只读不重发。刷新浏览器后的原操作定位与生成终态仍待核。

2026-12-28 [第 1323 批](../data-space-retirement-ledger.md#appworks-tool-receipt-1323)（03-02-03-02-10，合并验收通过）。项目策划在原工作区重开可只查本人原会话，按工具分项显示消息已记录、冲突或未确认。前后会话头变化、混用 V1 轮次或未读全不确认。离开原工作区后的原操作终态仍需验证。

2026-12-28 [第 1318 批](../data-space-retirement-ledger.md#appworks-blueprint-1318)（03-02-03-02-06、10，合并验收通过）。项目模型包统一批量新增、混合修改的首次和再次回读。策划窗口按原派发批次查询各节点，接收个人可读且原项目、行键和父键相符的结论。回执缺失、撤权或换批不清除原命令，也不由核验入口重发。仍保留按服务实际版本拒绝并发覆盖和从原 Agent 会话独立接续的验收条件。

2026-12-28 [第 1314 批](../data-space-retirement-ledger.md#appworks-contract-cleanup-1314)（03-02-03-02-06）。页面设计的项目入口和页面工具按同一操作范围读写三文件。异步树编辑在原运行失效后不能暂存，当前运行只改原文件视图。仍按原对象和命令核版本、分项与冲突。不以本地暂存代替正式提交。

2026-12-25 公共包连续落地（03-02-03-02-05，本地已验）。[失败候选拒绝采纳](../../tests/app/dev/dev-state-page-file-closed-loop.test.ts#L1087)后不写决定摘要，不会把失败记成未执行。原候选失败与决定稿通过仍分开记录。反例先写后跑，现状已区分，未改生产路径。根测试 `--maxWorkers=3` 953 文件 21,021 项通过。正式发布版本对账仍待核。

2026-12-23 [第 1300 批](../data-space-retirement-ledger.md#appworks-agent-turn-binding-1300)（03-02-03-02-02、06、08、10、11，本地已验）。沿当前服务会话、首次受理、实际工具子轮次和调用号交给策划审批、原命令与逐文件审查。已记录的说明文本不执行工具。不同待处理键不合并。完成结果只回传一次，保留本地摘要，回执丢失只查原操作。跨层 35 与 19 项、宿主 614 项通过，范围有重叠。正式材料、版本与跨会话回读分别核验。

2026-12-20 [第 1247 批](../data-space-retirement-ledger.md#appworks-capabilities-1247)（03-02-03-02-11）。轨迹的订阅者原来能改动后续订阅者读到的工具状态。内核固定已交付的条目及嵌套对象，后续轮次替换条目，历史轨迹仍能独立读取。

2026-12-21 [第 1265 批](../data-space-retirement-ledger.md#appworks-tool-origin-1265)（03-02-03-02-07、11，本地已验）。工具循环在派发时固定来源。蓝图按已采纳命令、文件按实际改稿、场景定义按视图及草稿键关联，工作台可分辨同一轮的不同调用。共同原需求版本和正式独立回读仍待证。

2026-12-21 [第 1268 批](../data-space-retirement-ledger.md#appworks-planning-revision-1268)（03-02-03-02-02、03，本地已验）。蓝图审批期间节点说明改回，加载和保存均不启动。确认回读后再改回附件，原候选不能为后续页面提供原次依据。同一工作区的材料修订可核，跨会话仍缺正式共同版本。

2026-12-21 [第 1274 批](../data-space-retirement-ledger.md#appworks-component-guides-1274)（03-02-03-02-03）。生成页面时通过[设计器与 AI 同版成员](03-02-04-02-design-adoption.md#验收标准)获取数据视图键、列标题和筛选操作符。实际采用和正式发布另验。

2026-12-22 [第 1283 批](../data-space-retirement-ledger.md#appworks-delivery-1283)（本地复核）。03、07 转本地接通。工作台分别核蓝图与页面候选，工具、文件和场景分项沿用原调用。文件确认后场景失败仍可区分，跨会话失联归 10。02、06、08、10 仍缺需求附件与修订登记、逐对象许可、企业同版启用和失联命令取证。

2026-12-22 [第 1285 批](../data-space-retirement-ledger.md#appworks-integration-1285)（02、06、08、10，本地复核）。分别核对建设会话、v1 轮次与 AI 文件资产，个人原件登记与项目绑定须分别核实。现行登记入口见[项目策划资料](03-02-04-02-design-adoption.md#03-02-04-02-06)。
2026-12-22 [第 1284 批](../data-space-retirement-ledger.md#appworks-connections-1284)（02、06、08、10，本地复核，合并回归通过）。附件上传及需求修订登记合并取证。人工决定不替代逐对象许可，蓝图局部移动不证明整份采纳，已发工具未确认只查原次。

2026-12-22 [第 1287 批](../data-space-retirement-ledger.md#appworks-planning-files-1287)（02，本地已验）。复用文件包和原工作台租约，单独核对资料登记与原件。正式引用另取项目修订回执。 当前策划发起轮次已有两种同路径服务声明，须以生效网关与原轮次回执区分。未改发起协议。

## 验收标准

**本轮策划复核**　[T-11](../../docs/architecture/appworks-project-planning/requirements-traceability.md#t-11)要求人员逐项确认。[工作台](03-02-04-02-design-adoption.md#03-02-04-02-05)当前列出所有变更后只返回一个布尔值。整批确认与逐项决定分别验收。按正式需求逐项审查，独立变更可以分别决定。移动与两侧排序相互依赖，必须共同展示影响，拒绝必要联动时不得静默带入或拆出不完整的树。

按 [T-23](../../docs/architecture/appworks-project-planning/requirements-traceability.md#t-23) 和 [T-31](../../docs/architecture/appworks-project-planning/requirements-traceability.md#t-31) 分开验原批和消息。原批明确未应用时无需等待节点变成目标值，另次同值不改判。原批已确认仍要核节点及接收结果。只有审计数量、同值或消息时，原批保持未知。未核工具消息独立保留。

2026-12-27 [第 1311 批](../data-space-retirement-ledger.md#appworks-handoff-1311)（主仓 main，合并验收通过）。工作流编辑器按本人 V1 会话和原轮次核每个工具执行，重开只读。项目个人原件、整树命令和另一会话协议分别保留待核项。

2026-12-27 [第 1310 批](../data-space-retirement-ledger.md#appworks-handoff-1310)（主仓 main，合并验收通过）。08 的人工决定已可由正式路由独立接收，复核指针和运行修订。02、06、10 分别待原件与修订绑定、逐命令授权裁决及工具调用分项恢复。

2026-12-27 [第 1309 批](../data-space-retirement-ledger.md#appworks-handoff-1309)（主仓 main，四包 54 项、五组跨层、全仓门禁及根测试 21,272 项通过）。02 文件和项目修订没有原绑定。06 整树读回不提供逐命令裁决。08 须核企业启用指针。10 工具调用须按旧会话及调用号取未决分项，不能拿 V1 草稿顶替。

2026-12-27 [第 1308 批](../data-space-retirement-ledger.md#appworks-handoff-1308)（主仓 main，七组跨层通过，根全量一项超时后原文件 48 项复验通过）。按计划文件名核原 20 项，限一个合并批。02 原件与执行域已核。 06 整树回读已接。 08 发布对象已核。 10 草稿可复查。逐项列明实际接收路径和未核条件。

2026-12-27 [第 1307 批](../data-space-retirement-ledger.md#appworks-handoff-1307)（主仓 main，本地合并验收通过，实服另验）。按计划文件名核原 22 项，限一个合并批。02 原件与执行域已核。 06 整树回读已接。 08 发布对象已核。 10 未发出可恢复。逐项列明实际接收路径和未核条件。

2026-12-27 [第 1306 批](../data-space-retirement-ledger.md#appworks-handoff-1306)（主仓 main，原编号合并验收通过）。按计划文件名核余下 22 项，限一个合并批。02 原件与执行域已核。 06 整树回读已接。 08 发布对象已核。 10 未发出可恢复。逐项列明实际接收路径和未核条件。

2026-12-27 [第 1304 批](../data-space-retirement-ledger.md#appworks-scope-1304)（主仓 main，本地合并验收通过）。按计划文件名核原 23 项，限一个合并批。02 项目绑定待证。 06 分项回读已接。 08 企业启用待证。 10 同实例防重已接。逐项列明实际接收路径和未核条件。

2026-12-27 [第 1302 批](../data-space-retirement-ledger.md#appworks-local-integration-1302)（02、06、08、10，本地子步骤已验）。审查分列原件与需求，按原命令列对象回读，校对发布身份，断线按会话和工具调用识别未决项。验证原目标成功与失配拒绝，不操作真实业务数据。 见上表各项的实现、接收方与未证条件。跨包测试、合并验收与失败恢复记录在同一批。

2026-12-22 [第 1282 批](../data-space-retirement-ledger.md#appworks-contracts-1282)（本地已验）。02、06、10。复核上传与绑定均拒绝无登记的附件。原请求不可覆盖，交付文件、场景视图和行键不能重复。原场景只核自己的日志，服务端中断查证与附件版本仍待提供。

2026-12-22 [第 1281 批](../data-space-retirement-ledger.md#appworks-joins-1281)（本地联验）。03、07、08。[蓝图来源复查](../../src/views/features/application/application-function-management/ui/blueprint-state/dev-state-ai-workflows.ts#L332)贯穿生成、人工决定和逐件发布比较。原请求与候选随本次决定保留，需求正文和附件路径不进来源摘要。切换、替换和失效在[决定重读](../../tests/app/dev/dev-state-page-file-closed-loop.batch.test.ts#L58)时拒绝沿用。整批文件按[原行保存](../../src/views/features/application/application-function-management/ui/blueprint-state/dev-state-workspace-runtime.ts#L196)，跳过、删除回执及两行回执不计成功，另留在途新稿。跨会话采纳键、分项未知查证及企业启用仍待正式回执。

2026-12-20 第 1231 批（03-02-03-02-11，工作包 20，本地验收）。脚本取得的空目标与原生返回一致，列表和以字符串为键的模型集合保留顺序与成员方法约束。页面设计先检查未打开的页面，再用根节点的直接子项核对当前目标，末级返回空列表。规则和脚本两份候选仍由工作台待审，原文件未写入。见[工作令与实际消费](../data-space-retirement-ledger.md#appworks-results-1231)。

2026-12-20 第 1230 批（03-02-03-02-11，工作包 20，本地验收）。从结构化声明核对位置、可选、解构和剩余参数，错误输入在调用前拒绝。校验后按同一份快照派发，等待子对象期间的修改不改变原次工具输入。正式页面设计工作流定义配模拟工具轮次，省略页面 ID 能读取当前原稿，规则和脚本候选均交工作台待审。见[用例和验收范围](../data-space-retirement-ledger.md#appworks-arguments-1230)。

2026-12-19 第 1162 批（03-02-03-02-11，本地验证）。工作包 02。[策划提示词](../../src/services/ai/agent-workflow-bindings.ts#L436)分别与审批输入、局部工具冻结材料对照。两者均提供时必须同时匹配。[同键替换](../../tests/app/services/project-planning/grouped-planning-contract.test.ts#L673)逐项改变项目与节点需求、附件、场景、标题、类型及删去节点，均拒绝生成。保留原材料及空选正例。仅验本地任务，不证明正式发布与企业采用。

2026-12-19 第 1161 批（03-02-03-02-03，本地验证）。工作包 02。[项目模型](../../packages/spark-project-model/src/project/project-blueprint.ts#L699)按节点输出可选逻辑场景引用。[工作流](../../src/services/project-planning/project-planning-agent-workflow-binding.ts#L197)从同一材料取值，限定选区后校验。[双节点](../../packages/spark-project-model/src/tests/project-model.test.ts#L71)同名不同场景，根未绑定不补值。[工具读取](../../tests/app/services/project-planning-ai-runner.test.ts#L149)单节点、列表与提示词保留同一引用，空选不扩大，不含物理模型与原始行。未证明正式资源或数据权限。

第七百九十批（03-02-03-02-12）。[任务注册前](../../src/services/ai/agent-workflow-bindings.ts#L476)核业务标识、输入与实例定位字段、消息字段、模型根类及执行类。页面设计由请求号定位工作区，项目策划由应用范围定位蓝图。[双任务反例](../../tests/app/services/workflow-designs.test.ts#L554)交换任一声明或成对替换，均在注册前拒绝并释放定义读取方。定义来源摘要仍按读取原文产生，应用候选须另行审批。仅核仓内定义与模拟文件读取，正式发布和部署采用待实证。

第七百八十九批（03-02-03-02-11）。[工具审批](../../src/services/project-planning/project-planning-ai-runner.ts#L611)交付冻结副本，等待前后核会话、模块与应用，返回时比对原实例、工具和参数。取消只通知一次，结束后[工具结果和重置](../../src/services/project-planning/project-planning-ai-runner.ts#L436)不再传给外部记录。[并行策划](../../tests/app/services/project-planning-ai-runner.test.ts#L1118)覆盖两个应用独立通过、跨应用误调、换实例、换工具、改嵌套参数、单侧取消和退出后迟回。仅验本地注入适配器，不证明服务端鉴权或跨设备调度。

第七百八十八批（03-02-03-02-10）。[交付反馈](../../src/views/features/application/application-function-management/ui/blueprint-state/dev-state-ai-workflows.ts#L788)先核原应用和策划范围，带候选的保存结果再按[根节点](../../tests/app/services/project-planning-ai-runner.test.ts#L476)核对本次确认的蓝图。工作区重载时保留原保存结论，应用归属冲突时不宣称本应用已保存。[原窗口](../../tests/app/dev/dev-state-page-file-closed-loop.batch.test.ts#L586)保留请求和候选，阻止同窗再次启动，[开始按钮](../../tests/app/features/application/application-function-management/application-function-page-entry.ai-and-prototype.test.ts#L123)同步禁用。新窗口仍须核验待处理的原提交。此项只核本地工作区，实服原次恢复待验。

第七百八十七批（03-02-03-02-09）。[策划工具会话](../../src/services/project-planning/project-planning-ai-runner.ts#L587)仅在本次适配器运行期间接收新工具和人工决定。审批返回时再次检查本轮是否仍然有效，原命令确认继续按原材料和工作区核对。[同应用下一轮](../../tests/app/services/project-planning-ai-runner.test.ts#L1077)覆盖正常结束、取消、异步拒绝和同步抛错。旧工具、迟到审批和新写入均被拦截，新轮工具可用，蓝图修订未变。仅核本地运行期，未证明实服权限。

第七百八十六批（03-02-03-02-08）。[运行时移交](../../src/platform-adapters/application-access/lowcode-navigation.ts#L220)要求含固定场景参数的入口有原节点调用证明。旧清单缺失证明时拒绝装载，需按当前蓝图重新发布。无固定入参沿用原判定。[同一工单应用在两个企业](../../tests/runtime/page-delivery/publication/work-order-registration.ts#L305)各用两个获准节点引用同一页面，固定参数含 false 和 0。无证明、另一节点借用原清单均未读取三文件，原节点凭匹配证明可读取。仅核本地导航回执，企业正式启用及实际数据范围仍待实服验证。

第七百八十五批（03-02-03-02-07）。[原场景结算](../../packages/spark-project-model/src/scenario/scenario-definition-save.ts#L132)核对办理范围和批次后，[交付端](../../src/services/page-design/page-design-inline-delivery.ts#L175)按视图保留原选择键、状态及确认数量，独立于文件回执和后续草稿。[回执丢失后续核](../../tests/app/services/page-design-inline-delivery.test.ts#L698)同批次不重发，原待核记录保持不变。新编辑留待独立显式保存。[部分确认](../../tests/app/services/page-design-inline-delivery.test.ts#L822)同时保留已确认布局与零确认的视图定义，不能由选择顺序推断已写行。仅验证本地数据集和夹具，未证明实服逐行回读。

第七百八十四批（03-02-03-02-06）。[生成检查](../../src/services/page-design/page-design-ai-runner.ts#L341)保留原候选的标准组件及锁定版本要求。[交付端](../../src/services/page-design/page-design-inline-delivery.ts#L142)在整批预检和规则文件实际派发前复核登记，后一次在宿主复核之后。原文件编辑许可、草稿及目标检查仍各自执行。[宿主复核时撤销筛选组件](../../tests/app/services/page-design-ai-runner.test.ts#L814)后，规则列为未调用保存，原文件不变，候选仍可处理。此检查不授予正式写入权，服务端许可仍待实证。

第七百八十三批（03-02-03-02-05）。[原候选检查](../../src/services/page-design/page-design-ai-runner.ts#L533)按次固定已知绑定冲突和待核场景。场景后来补齐或人工改稿通过，[发布对照](../../src/views/features/application/application-function-management/ui/blueprint-state/page-ai-publication-comparison.ts#L70)仍区分原候选和决定稿，独立标注运行验证未执行。[补齐场景](../../tests/app/dev/dev-state-page-file-closed-loop.test.ts#L1043)、[修正越域绑定](../../tests/app/dev/dev-state-page-file-closed-loop.test.ts#L1129)与[发布复核](../../tests/app/dev/page-publication-ai-review.ts#L226)分别核对。只保留本地绑定检查提供的冲突，其他异常不复制正文。跨会话持久记录和实服采用仍待核。

第七百八十二批（03-02-03-02-04）。[规则引用检查](../../src/services/page-design/page-tool-call.ts#L70)按完整绑定逐项汇总未声明场景、模型或命名视图不唯一、缺失输出字段。模型或视图无法确定时不推断字段。检查顺序及诊断变化，放行条件仍用 v4。[同一份工单候选](../../tests/app/services/page-design-ai-runner.test.ts#L774)同时报告四处冲突，只读一次已声明场景，跳过越域场景，原文件未写。组件登记、工具身份和场景文件解析失败仍会中止检查。

第七百八十一批（03-02-03-02-03）。[页面生成审查](../../src/views/features/application/application-function-management/ui/blueprint-state/dev-state-ai-workflows.ts#L816)核对工作区、应用及策划输入归属，从已回读蓝图对应的[原始输入](../../src/views/features/application/application-function-management/ui/blueprint-state/dev-state-ai-workflows.ts#L881)展示项目需求、目标节点标题、类型、需求、场景和附件引用，与当前材料分列。[来源复核](../../tests/app/dev/dev-state-page-file-closed-loop.batch.test.ts#L540)覆盖未入选节点、其他应用及无关节点。未入选只说明输入缺项，不推断节点新建。附件正文版本与正式服务履历待核。

第七百八十批（03-02-03-02-02）。[逐文件决定](../../src/views/features/application/application-function-management/ui/blueprint-state/dev-state-ai-workflows.ts#L524)绑定生成时的策划依据。[发布对照](../../src/views/features/application/application-function-management/ui/blueprint-state/dev-state-ai-workflows.ts#L866)复核发现材料变化后，已取得的对照失效，重新取得时不挂接旧决定。原文件和人工稿保留。[版本核对](../../src/services/page-design/page-design-agent-workflow-binding.ts#L74)把未提供版本和正常保存后返回的空版本视为同一未设状态。[采纳、拒绝及人工修改](../../tests/app/dev/dev-state-page-file-closed-loop.batch.test.ts#L524)均验同内容重载、换版或更换附件引用及恢复原值。此项只核本地决定对照，附件正文版本、正式绑定与持久审批仍待服务证据。

第七百七十九批（03-02-03-02-01）。[页面设计任务](../../src/services/page-design/page-design-ai-runner.ts#L230)在激活前固定本轮输入，交给工作流及实际调用。[提示词](../../src/services/ai/agent-workflow-bindings.ts#L450)核请求、项目、页面、场景、设计模式、交互保留、需求和操作范围。逐域保留显式禁止与未设置的区别。[十二项反例](../../tests/runtime/page/design/page-design-sop.test.ts#L140)覆盖替换同轮材料、改目标、改变操作范围。此项仅核页面设计意图，工具实际执行、采纳与发布分别验收。

2026-12-15 第 592 批（03-02-03-02-12，本地）。[任务注册前](../../src/services/ai/agent-workflow-bindings.ts#L281)要求页面设计、项目策划定义分别声明对应工具检查，拒绝不支持的规则。[两类新会话](../../tests/app/services/workflow-designs.test.ts#L493)从模拟文件来源读取仓内定义，核缺检查、缺主规则及混入未知规则均零注册，更新提示词后按原文分别比对新旧摘要。仍需分别取证正式发布、运行采用与人工采纳。

2026-12-15 第 591 批（03-02-03-02-11，本地）。[工作台审批桥](../../src/views/features/application/application-function-management/ui/blueprint-state/dev-state-ai-run-state.ts#L151)为每次审批生成独立标识，保留桥内序号。[并行工作台](../../tests/app/dev/dev-state-project-planning.test.ts#L715)分别验证同应用和不同应用的脚本输入、错投批准和拒绝、单侧取消与另一侧正常批准。未验证实服并行调度。

2026-12-15 第 590 批（03-02-03-02-10，本地）。[交付时](../../src/services/project-planning/project-planning-inline-delivery.ts#L51)记录原蓝图命令是否待核，[工作台](../../src/views/features/application/application-function-management/ui/blueprint-state/dev-state-ai-workflows.ts#L836)按本轮回执提示。只有工作区待核时不推定属于本轮。[两种相反状态](../../tests/app/dev/dev-state-project-planning.test.ts#L194)及[中断与回执未知](../../tests/app/services/project-planning-ai-runner.test.ts#L902)核验原请求、候选和调用次数。跨会话原次核验仍需正式服务证据。

2026-12-15 第 589 批（03-02-03-02-09，本地）。[工具调用前](../../src/services/ai/agent-workflow-bindings.ts#L406)核对模块、应用、实例标识和工作区回调。[原输入复核](../../src/services/project-planning/project-planning-ai-runner.ts#L488)在保存前检查原查询，确认后仍检查会话。[五种门禁场景](../../tests/app/services/project-planning/grouped-planning-contract.test.ts#L617)覆盖缺回调、换应用、换模块、撤销及正常调用，核蓝图修订未变。未验实服权限。

2026-12-15 第 588 批（03-02-03-02-08，本地）。[回读确认](../../src/services/project-planning/project-planning-ai-runner.ts#L301)时即开始[跟踪蓝图来源](../../src/services/project-planning/project-planning-ai-runner.ts#L571)，接收本次同步清洁通知，工作台交接前重载同 ID 蓝图也会使旧关联失效。[回读内嵌套重载、交付前重载及正常切页](../../tests/app/services/project-planning-ai-runner.test.ts#L369)分别核对原请求保存结果和来源有效性。未证明正式发布与企业启用。

2026-12-15 第 587 批（03-02-03-02-07，本地）。[原次文件回执](../../src/services/page-design/page-design-inline-delivery.ts#L318)要求唯一文件视图与汇总的新增、更新和编辑行数对应，失败视图、行键和错误明细均为空。[六项反例](../../tests/app/services/page-design-inline-delivery.test.ts#L833)在实际夹具上传后改变回执，核原请求、待核文件及单次上传。保留其他文件独立结算和已确认后的处理失败。未验证正式服务回读。

2026-12-15 第 586 批（03-02-03-02-06，本地）。[文件交付](../../packages/spark-project-model/src/page/page-tool.ts#L238)在原绑定、原查询行之外固定 DataSet 待提交草稿，派发前复核正文读写和编辑动作。[后续文件](../../tests/app/services/page-design-inline-delivery.test.ts#L401)同文重建或许可撤销均不派发，前项回执保留。[手工保存](../../src/views/features/application/application-function-management/ui/blueprint-state/dev-state-workspace-runtime.ts#L448)遇草稿撤回或替换返回未提交，[候选](../../tests/app/dev/page-design-file-notices.test.ts#L159)失效则拒绝。原次待核仍走独立恢复，未验证实服强校验。

2026-12-15 第 585 批（03-02-03-02-05，本地）。[生成检查](../../src/services/page-design/page-design-ai-runner.ts#L416)保留原规则版本和结论，[工作台](../../src/views/features/application/application-function-management/ui/blueprint-state/dev-state-ai-workflows.ts#L522)单列决定稿复核，[发布对照](../../src/views/features/application/application-function-management/ui/blueprint-state/page-ai-publication-comparison.ts#L92)按请求和文件显示两次结果及未执行范围。[缺场景后补齐](../../tests/app/dev/dev-state-page-file-closed-loop.test.ts#L1042)保留候选待核，人工修正通过也不改写原失败。未关联的文件不推定规则通过。仅本地对照，不代替正式采用或运行验收。

2026-12-15 第 584 批（03-02-03-02-04，本地）。[候选校验 v4](../../src/services/page-design/page-tool-call.ts#L112)在[交付](../../src/services/page-design/page-design-ai-runner.ts#L332)和[工作台决定](../../src/views/features/application/application-function-management/ui/blueprint-state/dev-state-ai-workflows.ts#L501)时复用[组件版本检查](../../packages/spark-component/src/components/component-version.ts#L21)，先查 r-* 登记及显式版本，再核视图绑定。预览和正式发布仍由各自宿主选择登记。[嵌套组件缺失](../../tests/app/services/page-design-ai-runner.test.ts#L497)不读场景、不保存，[同名业务值](../../packages/spark-component/src/tests/capability/vue-plugin.test.ts#L110)不作组件判定。未覆盖实服发布或企业采用。

2026-12-15 第 583 批（03-02-03-02-03，本地）。[蓝图回读](../../src/services/project-planning/project-planning-ai-runner.ts#L301)固定本工作区策划材料和节点，保存成功后[页面审查](../../src/views/features/application/application-function-management/ui/blueprint-state/dev-state-ai-workflows.ts#L334)保留蓝图请求、候选和定义来源，页面生成仍有独立请求和文件决定。切页保留，[同 ID 重载](../../tests/app/services/project-planning-ai-runner.test.ts#L473)失效，[不匹配时不挂接](../../tests/app/dev/dev-state-page-file-closed-loop.batch.test.ts#L540)。此关联仅用于工作区内核对，不能证明跨会话正式版本、附件正文或企业采用。

2026-12-15 第 582 批（03-02-03-02-02，本地）。[生成时的项目需求和路径材料](../../src/services/page-design/page-design-agent-workflow-binding.ts#L62)交给[工作台审查与发布比对](../../src/views/features/application/application-function-management/ui/blueprint-state/dev-state-ai-workflows.ts#L334)，逐节点展示版本及附件引用，沿用原材料变更后的采纳拦截。[工单页](../../tests/app/dev/dev-state-page-file-closed-loop.batch.test.ts#L23)核对项目与页面各自引用。仅有引用时明确提示正文版本未核验，正式绑定和原次回读仍待文件责任方提供。

2026-12-15 第 581 批（03-02-03-02-01，本地）。[页面提示词](../../src/services/ai/agent-workflow-bindings.ts#L185)与运行请求共用[操作域校验](../../src/services/page-design/page-design-gates.ts#L42)。缺省项保持原行为，显式 false 保留。未知域、错误类型、非法运行模式和非布尔交互保留标志在生成提示词前失败。[七项反例](../../tests/runtime/page/design/page-design-sop.test.ts#L119)覆盖混合有效和非法限制。人工采用及发布另验。

2026-12-15 第 441 批（需求与数据、03-02-03-02-05，本地验证）。[固定页面至根节点的版本、父链和附件引用](../../src/services/page-design/page-design-agent-workflow-binding.ts#L62-L85)，[自动交付与人工采纳前复核](../../src/services/page-design/page-design-ai-runner.ts#L197)，[审查时显示生成依据](../../src/views/features/application/application-function-management/ui/page-design/page-design-pane.vue#L38)。[工单页四个失效反例及稳定对照](../../tests/app/services/page-design-ai-runner.test.ts#L137-L170)通过。未验实服。

2026-12-15 第 440 批（03-02-03-02-05，本地验证）。[工单规则生成](../../src/views/features/application/application-function-management/ui/blueprint-state/dev-state-ai-workflows.ts#L326-L347)在首次等待前记下原入口已加载的场景实例和修订号。[交付及采纳](../../src/views/features/application/application-function-management/ui/blueprint-state/dev-state-ai-workflows.ts#L501-L503)只核实际引用，原读取失败不能改用后来的配置，人工稿按当前配置独立复核。[生成期间反例](../../tests/app/dev/dev-state-page-file-closed-loop.batch.test.ts#L23-L71)同名模型换绑、改后撤销或读取失败均不进入可采纳列表，原稿恢复后全部保存零上传。稳定绑定和未引用场景变化可采纳。仅验工作台本地文件流程，未验正式发布与企业启用。

2026-12-14 第 387 批（本地验证）。[场景装配](../../src/platform-adapters/data-space/runtime.ts#L567)复核发布 pagedata 的原场景、快照编号、文件名、修订及正文摘要，再核执行域后读取模型。缺正文或 Dataset 显式空正文不回退工作稿。[跨企业切换](../../tests/runtime/data-space/lowcode-runtime-scenario-loader.test.ts#L535)验证摘要等待期间旧调用止于模型读取前。

2026-12-14 第 386 批（本地验证）。[三版清单](../../tests/app/services/project/page-tool-publication.test.ts#L95)在计算摘要前捕获原页面、调用、文件和场景，解析拒绝非字符串摘要。[导航回执](../../src/platform-adapters/application-access/lowcode-navigation.ts#L292)固定已核文件、清单与版本指针。[独立重开](../../tests/runtime/page-delivery/publication/lowcode-page-publication.test.ts#L1173)重新取当次授权与原版本文件，撤权或缺失不交付。

2026-12-14 第 385 批（本地验证）。[单文件保存](../../src/views/features/application/application-function-management/ui/blueprint-state/dev-state-workspace-runtime.ts#L429)从点击起固定工作区租约、文件绑定、查询行、待核状态及工作稿，提交前后改或撤回不派发，已派发后新编辑留待下次。原次核验不顺带保存新稿。[六种时序](../../tests/app/dev/page-design-file-notices.test.ts#L183)覆盖无修改后新增、改稿、撤回、重绑、正常提交和上传期间编辑。

2026-12-14 第 384 批（本地验证）。[全部保存入口](../../src/views/features/application/application-function-management/ui/blueprint-state/dev-state-blueprint-load-save.ts#L225)在等待外部会话前[捕获原文件](../../src/platform-adapters/page-delivery/page-tool-file-dataview.ts#L242)，按原 DataView、查询、行、待核状态和正文逐项复核。[工单文件采纳](../../tests/app/dev/dev-state-page-file-closed-loop.batch.test.ts#L97)本地不上传，脚本提交期间新增或改写的样式留待下次保存，原样式未变则本轮提交。

2026-12-20 第 1243 批（03-02-03-02-06，本地已验）。继承第 384 批文件捕获。[全部保存](../../src/views/features/application/application-function-management/ui/blueprint-state/dev-state-blueprint-load-save.ts#L227)在外部会话前固定场景范围，[首次打开和恢复工作区](../../src/views/features/application/application-function-management/ui/blueprint-state/dev-state-workspace-runtime.ts#L241)复用同一处节点复核。上传脚本期间[新增或替换节点备注](../../tests/app/dev/dev-state-page-file-closed-loop.batch.test.ts#L764)和[修改场景](../../tests/app/dev/use-dev-state-page-data-history.scene-history-and-preview.test.ts#L322)均不会自动写入。只在再次明确保存时收取新稿，原文件只写一次。[页面设计脚本](../../src/services/page-design/page-design-operation-guard.ts#L27)不能调用宿主保存入口。见[本批证据](../data-space-retirement-ledger.md#appworks-scenario-save-scope-1243)。

2026-12-20 第 1244 批（03-02-03-02-07，本地已验）。第 785 批的原场景核验由项目模型包承接。[页面设计交付](../../src/services/page-design/page-design-inline-delivery.ts#L174)、[工作台场景保存](../../src/views/features/application/application-function-management/ui/blueprint-state/dev-state-scenario-document.ts#L170)和[历史定义保存](../../src/views/features/data-platform/data-set-management/design/ui/use-data-set-design-history.ts#L67)复用[同一入口](../../packages/spark-project-model/src/scenario/scenario-definition-save.ts#L76)，各自限定原目标。若请求指定行键，[原回执](../../tests/runtime/data-space/view-design/scenario-definition-resource.test.ts#L1165)不能被同视图另一行接收。见[本批证据](../data-space-retirement-ledger.md#appworks-definition-scope-1244)。

2026-12-14 第 383 批（本地验证）。[页面审查](../../src/views/features/application/application-function-management/ui/page-design/page-design-pane.vue#L44)将按原需求确认人工修改与拒绝候选后保留人工稿分开。前者复核原需求、节点、版本和附件，后者不得记为采纳。两者都核对所见正文，规则另验实际绑定。[需求和节点变化](../../tests/app/dev/dev-state-page-file-closed-loop.batch.test.ts#L218)验证原稿不被覆盖、未决不保存、拒绝不上传。

2026-12-14 第 382 批（本地验证）。[命令失败](../../tests/app/services/project-planning-ai-runner.test.ts#L684)保留原异常及本地请求、候选，无已存产物。[工作台](../../src/views/features/application/application-function-management/ui/blueprint-state/dev-state-ai-workflows.ts#L829)按本次交付显示归属，仅蓝图保存回执可判已保存。[回执未知](../../tests/app/dev/dev-state-project-planning.test.ts#L297)提示原次核验，重开不重发。

2026-12-14 第 381 批（本地验证）。[策划运行器](../../src/services/project-planning/project-planning-ai-runner.ts#L307)按本次请求分别标识每次候选，审批通过后仅原命令数组可消费一次，交付保留请求、候选及工作流定义来源。[先拒后采纳](../../tests/app/services/project-planning-ai-runner.test.ts#L465)验证同内容两次审批只保存后者。跨会话证据待服务合同。

2026-12-14 第 380 批（本地验证）。[新增预检](../../src/platform-adapters/project/blueprint-workspace/blueprint-workspace-child-nodes.ts#L99)按正式列转换排序和导航标志，保留[数字零](../../tests/app/services/project/blueprint-workspace-dataview.test.ts#L225)。[同名工单重开](../../tests/app/dev/dev-state-project-planning.test.ts#L54)经策划入口模拟接受或拒绝，接受后丢失回执，工作台按原命令核验。新 DataSet 从夹具持久行快照读取，按应用、根键、节点键核对需求及页面引用；同名人工节点独立保留。[夹具](../../tests/app/dev/dev-state-page-file-closed-loop.fixtures.ts#L267)核验已生效请求不再重复应用。此证据限本地蓝图保存与重开，未证明正式采纳档案、发布、启用或运行消费。

2026-12-14 第 379 批（本地验证）。[工作台核验](../../src/views/features/application/application-function-management/ui/blueprint-state/useDevState.ts#L378)一次只续办一项，复核蓝图、挂载页和文件是否仍有待核验提交。原提交已确认但投影刷新失败时提示重新加载，租约失效后迟到结果不更新当前工作台。见[七项恢复对照](../../tests/app/dev/dev-state-project-planning.test.ts#L126)。

2026-12-14 第 378 批（本地验证）。[策划窗口](../../src/views/features/application/application-function-management/ui/blueprint-planning/ProjectPlanningDocumentImportDialog.vue#L106)及[直接调用](../../src/views/features/application/application-function-management/ui/blueprint-state/dev-state-ai-workflows.ts#L683)在原提交待核验或保存中禁止新策划。原蓝图已确认保存但后续运行失败时，按[交付产物](../../src/views/features/application/application-function-management/ui/blueprint-state/dev-state-ai-workflows.ts#L830)提示原应用及本地轮次，提醒勿重提。回执未知引导使用工作台现有核验入口。见[重开和恢复条件](../../tests/app/dev/dev-state-project-planning.test.ts#L177)。

2026-12-14 第 377 批（本地验证）。[原命令交付](../../src/services/project-planning/project-planning-ai-runner.ts#L363)区分人工草稿与待核验命令。命令确认后宿主异常仍保留已保存产物和原异常，整次策划标失败；取消或异常遇到[回执未知](../../src/services/project-planning/project-planning-inline-delivery.ts#L52)时提示核验原提交，不重发。见[保存后异常](../../tests/app/services/project-planning-ai-runner.test.ts#L692)与[待核验用例](../../tests/app/services/project-planning-ai-runner.test.ts#L902)。

2026-12-14 第 376 批（本地验证）。[策划会话](../../src/services/project-planning/project-planning-agent-workflow-binding.ts#L399)在[单项](../../src/platform-adapters/project/blueprint-workspace/blueprint-workspace-child-nodes.ts#L167)、[批量](../../src/platform-adapters/project/blueprint-workspace/blueprint-workspace-child-batch.ts#L113)及[混合](../../src/platform-adapters/project/blueprint-workspace/blueprint-workspace-child-batch.ts#L215)每行异步准备返回后再次复核。派发前取消停止后续暂存，按本次新增登记清理，混合命令保留已有行的人工编辑。见[首行及末行取消](../../tests/app/services/project/blueprint-workspace-dataview.test.ts#L724)。已派发结果仍按原命令核验。

2026-12-14 第 375 批（本地验证）。[纯新增复核](../../src/services/project-planning/project-planning-agent-workflow-binding.ts#L607)在场景绑定校验后、首行暂存前确认会话及审批原树。[单项](../../src/platform-adapters/project/blueprint-workspace/blueprint-workspace-child-nodes.ts#L157)还核懒加载前的原查询，拒绝接管其他待核验命令。[同父及跨父](../../src/platform-adapters/project/blueprint-workspace/blueprint-workspace-child-batch.ts#L104)整批失效时零暂存。见[延迟目录夹具](../../tests/app/services/project/blueprint-workspace-dataview.test.ts#L760)。

2026-12-14 第 374 批（本地验证）。[暂存前复核](../../src/services/project-planning/project-planning-agent-workflow-binding.ts#L400)在混合预检选行或移动重查后核对审批原树与待保存状态。父节点变化或新增人工编辑时拒绝暂存且不占用写入机会。见[混合新增更新](../../tests/app/services/project-planning/grouped-planning-contract.test.ts#L13)和[移动重排](../../tests/app/services/project-planning/grouped-planning-contract.test.ts#L56)的异常与正常对照。

2026-12-14 第 373 批（本地验证）。[原树叶节点更新](../../src/services/project-planning/project-planning-agent-workflow-binding.ts#L527)在单行选取后复核原查询，批量沿用 DataView 预检时捕获的原查询。两者暂存前都复核审批原树。[单行同键重查和来源变化](../../tests/app/services/project-planning-ai-runner.test.ts#L328)、[多行预检中来源变化](../../tests/app/services/project-planning/grouped-planning-contract.test.ts#L103)均不暂存、不保存，正常选行允许本地代次递增。

2026-12-14 第 372 批（本地验证）。[审批后复核](../../src/services/project-planning/project-planning-agent-workflow-binding.ts#L396)以计算候选差异前的完整原树快照为准。审批期间同名新增或来源字段原地修改均须重新策划，禁止加载目标、更新和保存。对象属性重排不影响决定，子节点次序保留。见[反例与等价重建](../../tests/app/services/project-planning-ai-runner.test.ts#L328)。

2026-12-14 第 300 批（03-02-03-02-12，本地验证）。[页面审查](../../src/views/features/application/application-function-management/ui/page-design/page-design-pane.vue#L37)展示原定义来源，人工决定保留原请求和摘要。[策划反馈](../../src/views/features/application/application-function-management/ui/blueprint-state/dev-state-ai-workflows.ts#L783)关联应用、本地轮次与定义，过期结果不覆盖当前界面。定向 728 项通过，未验实服采用。

2026-12-14 第 299 批（03-02-03-02-12，本地验证）。内置两份定义均指定宿主插值。[页面提示词](../../src/services/page-design/page-design-agent-workflow-binding.ts#L149)沿用实际文件操作域，场景禁用时不再示范调用，不从请假关键词补写业务字段与静态选项。[五种范围](../../tests/runtime/page/design/page-design-sop.test.ts#L30)及[正式工具提醒](../../tests/runtime/page/design/page-design-sop.test.ts#L52)核原请求与重试提示，移除仅测试使用的重复提醒函数。未核实服实际请求。

2026-12-14 第 298 批（03-02-03-02-12，本地验证）。[正式读取](../../src/services/workflow-designs.ts#L281)对未重排的 UTF-8 文本取 SHA-256，分别记录目录、工作流、设计 ID 与格式版本。[激活](../../src/services/ai/agent-workflow-bindings.ts#L281)核任务别名、模块、编辑器来源，[页面设计](../../src/services/page-design/page-design-ai-runner.ts#L414)和[项目策划](../../src/services/project-planning/project-planning-ai-runner.ts#L411)运行结果返回同次来源。[宿主装配测试](../../tests/app/services/workflow-designs.test.ts#L452)以本地定义、注入知识和独立摘要核对。读取文本摘要不证明服务发布修订、实际下发的完整提示词或候选采纳。

2026-12-14 第 297 批（03-02-03-02-12，本地验证）。[人工更新](../../src/platform-adapters/resources/repository/agent-workflow/agent-workflow-file-resource.ts#L193)从同目录读取已保存设计，与首发共用[来源和结构校验](../../src/platform-adapters/resources/repository/agent-workflow/agent-workflow-shared.ts#L13)。[无效、错源、缺件和设计版本不符](../../tests/runtime/agent-workflow/agent-workflow-file-resource.test.ts#L243)均未上传，[界面保留草稿](../../tests/ui/views/workflow-designs.test.ts#L858)。[原基线重新出现](../../tests/runtime/agent-workflow/agent-workflow-file-resource.test.ts#L305)继续待核，不重传。原提交与同字节他次写入的区分仍待服务合同。

2026-12-14 第 296 批（03-02-03-02-12，本地验证）。[设计页](../../src/views/app/WorkflowDesigns.vue#L941)调用[发布正文服务](../../src/services/workflow-design-definition.ts#L85)，编译后复用正式运行校验。[首次发布命令](../../src/platform-adapters/resources/repository/agent-workflow/publication.ts#L107)独立核结构及已保存设计来源。目录键可不同，内部设计 ID 与工作流 ID 按运行合同一致，当前设计 Schema 为 1。[命令反例](../../tests/runtime/agent-workflow/agent-workflow-publication.test.ts#L66)及[页面反例](../../tests/ui/views/workflow-designs.test.ts#L668)核不兼容正文零上传。人工更新与实服采用另验。

2026-12-14 第 295 批（03-02-03-02-12，本地验证）。[定义激活](../../packages/spark-ai/src/agent/workflow/agent-workflow-runtime.ts#L197)须注册本次解释结果，同宿主已有别名时拒绝重复激活，保留旧会话。[并行和串行试运行](../../packages/spark-ai/src/tests/workflow-host/agent-workflow-definition.test.ts#L214)核对新旧提示词。运行校验要求 designVersion 为 1，不能区分同格式的发布正文。首次发布命令允许目录、设计、工作流标识不同，运行校验另要求设计 ID 与工作流 ID 一致，待核两处适用范围。未证明实服定义版本与业务候选采纳。

2026-12-14 第 294 批（03-02-03-02-11，本地验证）。[适配器](../../packages/spark-app/src/ai/ai-run-adapter.ts#L250)启动通知前登记当前运行，流、文本、推理、工具和[审批](../../packages/spark-app/src/ai/ai-run-adapter.ts#L389)核对原运行。A 取消或结束后再运行，旧审批返回中止，旧回调不改新记录，B 仍独立完成。[并行用例](../../packages/spark-app/src/tests/ai/ai-run-adapter.test.ts#L364)及[启动取消](../../packages/spark-app/src/tests/ai/ai-run-adapter.test.ts#L410)采用本地宿主，未验证实服跨应用会话。

2026-12-14 第 293 批（03-02-03-02-10，本地验证）。[页面设计](../../src/views/features/application/application-function-management/ui/blueprint-state/dev-state-ai-workflows.ts#L431)和[项目策划](../../src/views/features/application/application-function-management/ui/blueprint-state/dev-state-ai-workflows.ts#L775)显示工具结果前复核原审批会话，失效或释放后停止通知，不更改原执行记录。[前次回调](../../tests/app/dev/dev-state-page-file-closed-loop.test.ts#L960)、[策划结束](../../tests/app/dev/dev-state-project-planning.test.ts#L632)核验旧通知隔离。跨会话原次核验仍待实服证据。

2026-12-14 第 292 批（03-02-03-02-10，本地验证）。[原次回执](../../src/services/ai/ai-delivery-port.ts#L62)按[宿主保存调用](../../src/services/page-design/page-design-inline-delivery.ts#L233)区分已确认、已调用而无有效回执、未调用，失败消息附原请求及分项。待核先查原次，不能推断服务已收到。[部分成功](../../tests/app/services/page-design-inline-delivery.test.ts#L193)、[后来改稿](../../tests/app/services/page-design-inline-delivery.test.ts#L370)、[第二文件失效](../../tests/app/services/page-design-inline-delivery.test.ts#L440)保留原确认及独立草稿。尚未核实跨会话实服恢复。

2026-12-14 第 291 批（03-02-03-02-09，本地验证）。[脚本门面](../../src/services/page-design/page-design-operation-guard.ts#L131)在异步查询返回前复核本轮操作与原定义视图。[查询测试](../../tests/app/services/page-design-inline-delivery.test.ts#L569)模拟换人、撤权、场景变化均拒绝继续，正常查询读到一行，四种情况均未调用视图保存或文件写入。范围限脚本消费，未证实实服通知或底层查询撤销。

2026-12-14 第 290 批（03-02-03-02-09，本地验证）。[执行器](../../packages/spark-ai/src/agent/tool-loop/tool-call-executor.ts#L172)在两级审批前及派发前检查本次取消信号，未发则记录原调用中止，已发保留实际结果。[四种时序](../../packages/spark-ai/src/tests/tool-loop/tool-loop-nudge-hooks.test.ts#L43)覆盖初始取消、两级审批期间取消及已派发。未证明宿主换人或撤权必然触发取消。

2026-12-14 第 289 批（03-02-03-02-08，本地验证）。[导航回执](../../src/platform-adapters/application-access/lowcode-navigation.ts#L119)固定原项目、节点、工具、主场景、场景列表及输入，读取和装配复核沿用原调用。[共享页面反例](../../tests/runtime/page-delivery/publication/lowcode-page-publication.test.ts#L868)覆盖两个同版本且均获授权的节点，文件读取中换参及取得回执后改节点均使原调用失效。生产运行池逐次构造请求，未验实服。

2026-12-14 第 288 批（03-02-03-02-08，本地验证）。[工作文件查询](../../src/views/features/application/application-function-management/ui/page-design/use-page-design.ts#L357)按原 DataView 实例和查询代次复核，[快照](../../src/views/features/application/application-function-management/ui/page-design/use-page-design.ts#L747)复用原视图，[提交指针前](../../src/views/features/application/application-function-management/ui/page-design/use-page-design.ts#L903)再次核对。[清单回读期间同文重查](../../tests/app/dev/use-dev-state-page-data-history.publication.test.ts#L352)停止切换，新一轮复用确认快照并仅提交一次。未验实服及企业启用。

2026-12-14 第 287 批（03-02-03-02-07，本地验证）。[逐文件调用](../../src/services/page-design/page-design-inline-delivery.ts#L152)按本次对象引用接收分项。[同名同文旧调用](../../tests/app/services/page-design-inline-delivery.test.ts#L272)不得确认新请求。[工作台](../../src/views/features/application/application-function-management/ui/blueprint-state/dev-state-workspace-runtime.ts#L484)保留已确认批次的后续错误，[再次交付](../../tests/app/services/page-design-inline-delivery.test.ts#L297)不重复上传。原调用关联只在本地生效，跨会话服务回执仍需正式证据。

2026-12-14 第 286 批（03-02-03-02-07，本地验证）。[工作台原批次](../../src/views/features/application/application-function-management/ui/blueprint-state/dev-state-workspace-runtime.ts#L486)经[候选回调](../../src/views/features/application/application-function-management/ui/blueprint-state/dev-state-ai-workflows.ts#L423)交给[文件分项核验](../../src/services/page-design/page-design-inline-delivery.ts#L149)，核对表、视图、唯一确认数及无后续编辑时的正文。[撤稿、其他文件和空批次](../../tests/app/services/page-design-inline-delivery.test.ts#L334)与[同文件异文旧回执](../../tests/app/services/page-design-inline-delivery.test.ts#L313)不得计为成功。同文同键跨次仍须独立证明。

2026-12-14 第 285 批（03-02-03-02-07，本地验证）。[工作台](../../src/views/features/application/application-function-management/ui/blueprint-state/dev-state-workspace-runtime.ts#L432)在异步等待前固定页面、文件视图及查询，指定正文[仅作比对](../../src/views/features/application/application-function-management/ui/blueprint-state/dev-state-workspace-runtime.ts#L473)。[候选提交](../../tests/app/dev/page-design-file-notices.test.ts#L159)覆盖撤销、人工改稿、重绑、无修改和单次成功，原次未知须另行核验。未验实服。

2026-12-14 第 284 批（03-02-03-02-06，本地验证）。[PageTool](../../packages/spark-project-model/src/page/page-tool.ts#L238)捕获原文件绑定、查询及正式行，[交付](../../src/services/page-design/page-design-inline-delivery.ts#L139)在每份文件提交前核对。[同文重查与重绑](../../tests/app/services/page-design-inline-delivery.test.ts#L401)均保留原脚本回执和未发样式；[只读投影](../../packages/spark-project-model/src/tests/page-runtime.test.ts#L14)不能充当交付来源。仍须正式写权限和服务回读。

2026-12-14 第 283 批（03-02-03-02-06，本地验证）。[原交付目标](../../src/services/page-design/page-design-inline-delivery.ts#L106)固定工作区、页面、请求和场景。[宿主复核后](../../src/services/page-design/page-design-inline-delivery.ts#L146)逐文件检查原页面与捕获正文。[预检替换](../../tests/app/services/page-design-inline-delivery.test.ts#L385)不上传，[多文件交付](../../tests/app/services/page-design-inline-delivery.test.ts#L401)保留首份成功及第二份未提交修改。同文重查的文件行身份仍待核对。

2026-12-14 第 282 批（03-02-03-02-06，本地验证）。[运行器](../../src/services/page-design/page-design-ai-runner.ts#L167)、[绑定请求](../../src/services/page-design/page-design-gates.ts#L101)及[交付端口](../../src/services/page-design/page-design-inline-delivery.ts#L94)固定原请求操作域和文件范围。[非法输入](../../tests/runtime/page/design/page-design-gates.test.ts#L35)不能覆盖原绑定，[修改调用方输入](../../tests/app/services/page-design-inline-delivery.test.ts#L234)不能增加上传文件。该范围仅约束候选交付，仍需当前人正式查询许可。

2026-12-14 第 281 批（03-02-03-02-05，本地验证）。[静态引用检查修订号](../../src/services/page-design/page-tool-call.ts#L67)随原请求结论展示。[自动交付](../../src/services/page-design/page-design-inline-delivery.ts#L165)选中规则时先核[未加载场景](../../src/services/page-design/page-design-ai-runner.ts#L362)，有缺项则交回原候选，不启动写入。[反例](../../tests/app/services/page-design-ai-runner.test.ts#L411)覆盖无读取能力、场景未加载、规则未选。修订号仅标识本地规则，未证明跨会话持久记录或实服结果。

2026-12-14 第 280 批（03-02-03-02-05，本地验证）。[本次规则引用检查](../../src/services/page-design/page-design-ai-runner.ts#L343)区分通过、失败、待核场景及未执行，[逐文件审查](../../src/views/features/application/application-function-management/ui/page-design/page-design-pane.vue#L36)保留生成时结论，另列运行验证未执行。[决定前重核](../../src/views/features/application/application-function-management/ui/blueprint-state/dev-state-ai-workflows.ts#L506)缺场景时保留工作稿，加载后重新核验才可采纳。[测试](../../tests/app/dev/dev-state-page-file-closed-loop.test.ts#L1025)覆盖缺失、恢复及原结论不变。尚未取得持久规则版本、实服及下游运行证据。

2026-12-14 第 279 批（03-02-03-02-04，本地验证）。[提交前](../../packages/spark-project-model/src/scenario/scenario-definition-resource.ts#L503)复核原文件版本。[同文重载与改后还原](../../tests/runtime/data-space/view-design/scenario-definition-resource.test.ts#L450)均拒绝沿用失效校验，原编辑重验后写一次，独立重开读到新值。服务端条件写入仍需取证。

2026-12-14 第 278 批（03-02-03-02-04，本地验证）。[批量](../../src/platform-adapters/api/platform/data-space/design/data-space-design-api.ts#L537)及[单模型](../../src/platform-adapters/api/platform/data-space/design/data-space-design-api.ts#L581)读取要求正式字段明确属于 dataModel。缺类型、空串、布尔值或来源入参均在读取入参前拒绝。[回归](../../tests/runtime/data-space/formal-owner/data-space-source-input.test.ts#L103)覆盖两条路径。未验证真实服务返回。

2026-12-14 第 277 批（03-02-03-02-04，本地验证）。[配置校验](../../src/platform-adapters/data-space/assembler.ts#L208)与[运行计划](../../src/platform-adapters/data-space/assembler.ts#L334)共用正式目录索引，引用的 ID 和模型名须唯一指向同一模型。拒绝已知跨场景和字段归属不符的定义。[装配反例](../../tests/runtime/data-space/lowcode-scenario-assembly.test.ts#L32)覆盖同名、同 ID、跨场景、字段错属。未返回归属的模型仍依赖上游正式范围查询。

2026-12-14 第 276 批（03-02-03-02-04，本地验证）。[场景视图草稿](../../src/views/features/application/application-function-management/ui/blueprint-state/dev-state-scenario-document.ts#L116)仅由当前场景完整、无待办修改的正式模型目录生成，逐行核对场景归属、可读字段、唯一身份和名称。创建后复核原目标，仍需人工检查和显式保存。[八项反例](../../tests/app/dev/use-dev-state-page-data-history.scene-history-and-preview.test.ts#L447)均未写入文档或发出保存。

2026-12-14 第 275 批（03-02-03-02-04，本地验证）。[设计器入口](../../src/views/features/application/application-function-management/ui/blueprint-data-space/DataPlanningPane.vue#L12)要求本次可读、已回读绑定和所选节点场景一致。[重载](../../src/views/features/application/application-function-management/ui/blueprint-state/dev-state-scenario-document.ts#L72)在预览、采用、逐视图刷新和安装时核对原请求与执行域。[权限变化](../../tests/app/dev/blueprint/blueprint-scene-picker.test.ts#L260)和[交错预览](../../tests/app/dev/use-dev-state-page-data-history.scene-history-and-preview.test.ts#L495)覆盖撤回读取、只读绑定与旧结果丢弃。

2026-12-14 第 274 批（03-02-03-02-06，本地验证）。[运行器](../../src/services/project-planning/project-planning-ai-runner.ts#L171)同步前核对会话，正式树同步后复核原材料，不一致时不激活工作流。[工作台](../../src/views/features/application/application-function-management/ui/blueprint-state/dev-state-ai-workflows.ts#L720)分开核对会话与需求、附件，换附件时提示原提交的确认状态。[用例](../../tests/app/services/project-planning-ai-runner.test.ts#L844)覆盖关闭和根节点输入变化。

2026-12-14 第 273 批（03-02-03-02-06，本地验证）。[工作台](../../src/views/features/application/application-function-management/ui/blueprint-state/dev-state-ai-workflows.ts#L613)按当前项目的短需求或既有附件启动，重新核对两项原输入，均为空时禁止启动。[对话框](../../src/views/features/application/application-function-management/ui/blueprint-planning/ProjectPlanningDocumentImportDialog.vue#L18)展示原需求及本次反馈，成功后由蓝图页继续展示。重开或换域清除旧反馈。[页面测试](../../tests/app/features/application/application-function-management/application-function-page-entry.ai-and-prototype.test.ts#L99)覆盖无附件启动。未证明实服附件可读。

2026-12-14 第 272 批（03-02-03-02-06，本地验证）。[蓝图页入口](../../src/views/features/application/application-function-management/ui/application-function-page.vue#L19)按已选节点及当前视图挂载[策划审批](../../src/views/features/application/application-function-management/ui/blueprint-planning/ProjectPlanningDocumentImportDialog.vue#L58)，支持既有附件、滚动查看完整差异和逐请求决定。未绑定时禁用启动，不提供缺合同的上传。[挂载测试](../../tests/app/features/application/application-function-management/application-function-page-entry.ai-and-prototype.test.ts#L99)覆盖启动、允许、拒绝、取消及换节点关闭。未验真实附件和 AI 服务。

2026-12-14 第 271 批（03-02-03-02-06，本地验证）。[策划运行器](../../src/services/project-planning/project-planning-ai-runner.ts#L262)缺少人工决定时拒绝保存。[工作台](../../src/views/features/application/application-function-management/ui/blueprint-state/dev-state-ai-workflows.ts#L754)将原需求、附件及完整节点命令送审，工具调用许可不能代替差异采纳。[交付前](../../src/services/project-planning/project-planning-agent-workflow-binding.ts#L391)等待明确允许并复核输入和查询。[工作台用例](../../tests/app/dev/dev-state-project-planning.test.ts#L345)核对长文本和同意、拒绝。导入对话框已接标准面板，项目蓝图页面挂载和实服未验。

2026-12-13 第一百五十五批核[导航刷新](../../src/views/features/application/application-function-management/ui/blueprint-state/useDevState.ts#L243)与[保存、删除反例](../../tests/app/dev/dev-state-blueprint-navigation.test.ts#L131)。蓝图保存、页面挂载和删除共用工作区导航同步，已回读的业务结果独立保留。导航失败只在原工作区告警，不能引发再次保存、误报文件待清理或未捕获异常。

2026-12-13 第一百五十四批核[新增回读后的刷新](../../src/views/features/application/application-function-management/ui/blueprint-state/dev-state-tree-mutations.ts#L61)。原节点已回读后保留正式身份，树或导航刷新异常只提示显示失败，禁止引导重复新增。见[手工根模块、页面模块与 AI 候选](../../tests/app/dev/dev-state-blueprint-navigation.test.ts#L90)及[切换项目后的迟到提示](../../tests/app/dev/dev-state-blueprint-navigation.test.ts#L110)。

2026-12-13 第一百五十三批核[手工新增](../../src/views/features/application/application-function-management/ui/blueprint-state/dev-state-tree-mutations.ts#L84)和[AI 候选](../../src/views/features/application/application-function-management/ui/use-application-function-ai.ts#L458)的根模块待回读状态。仅单条新增回执已确认时提示已保存，[弹窗](../../src/views/features/application/application-function-management/ui/application-function-page.vue#L256)计已回读数。[手工再次执行](../../tests/app/dev/dev-state-blueprint-workspace.test.ts#L1470)只写一次，[需求修改后续办](../../tests/app/features/application/application-function-management/application-function-page-entry.ai-and-prototype.test.ts#L1381)只核原候选，余项不提交。

2026-12-13 第一百五十二批核[根模块提交](../../src/platform-adapters/project/blueprint-workspace/blueprint-workspace-module-creation.ts#L211)。仅原日志明确未应用时清理，未知沿原请求核验，已获[单条新增回执](../../src/platform-adapters/project/blueprint-workspace/blueprint-workspace-save.ts#L580)后只重读。核对原键和候选字段，回读前禁止取消。[三项恢复用例](../../tests/app/services/project/blueprint-workspace-dataview.test.ts#L1008)逐项核写入次数。页面提示见第一百五十三批。

2026-12-13 第一百五十一批核[根模块首次派发](../../src/platform-adapters/project/blueprint-workspace/blueprint-workspace-module-creation.ts#L89)。手工新增由查询 owner 分配键，AI 新增核原候选键。暂存后核原查询、登记、字段、发布指针和新增权限，失败只撤本次登记，同键替换稿保持独立。见[六项反例](../../tests/app/services/project/blueprint-workspace-dataview.test.ts#L981)。

2026-12-13 第一百五十批核[单条子节点新增](../../src/platform-adapters/project/blueprint-workspace/blueprint-workspace-child-nodes.ts#L162)。与批量共用原新增登记校验，同键替换后不派发、不删新稿。暂存异常只撤销本次登记，撤销未确认时阻断普通保存，显式取消后恢复。见[替换与异常](../../tests/app/services/project/blueprint-workspace-dataview.test.ts#L933)和[撤销失败](../../tests/app/services/project/blueprint-workspace-dataview.test.ts#L962)。

2026-12-13 第一百四十九批核[批次暂存归属](../../src/platform-adapters/project/blueprint-workspace/blueprint-workspace-child-nodes.ts#L254)。按原查询和 DataView 待新增登记对象识别本次创建，显示行字段更新不改变归属；占用后续键或同键重新创建均不得代交或误删。[六项组合](../../tests/app/services/project/blueprint-workspace-dataview.test.ts#L932)覆盖纯新增、混合批次暂存后抛错、键被占用、原登记被替换。核零保存、本批清除、独立草稿保留及无残留命令。

2026-12-13 第一百四十八批核[单条新增](../../src/platform-adapters/project/blueprint-workspace/blueprint-workspace-child-nodes.ts#L149)、[批量新增](../../src/platform-adapters/project/blueprint-workspace/blueprint-workspace-child-batch.ts#L70)和[混合新增](../../src/platform-adapters/project/blueprint-workspace/blueprint-workspace-child-batch.ts#L161)的原查询。异步准备后验证原 DataView 查询，批次清理前同样核验。查询替换后旧命令不得按同键提交或删除新草稿。[三路用例](../../tests/app/services/project/blueprint-workspace-dataview.test.ts#L902)验证零保存、同键新稿保留、未继续添加第二行且无待核命令。

2026-12-13 第一百四十七批核[新增派发权限](../../src/platform-adapters/project/blueprint-workspace/blueprint-workspace-child-nodes.ts#L238)。单条与批量新增在准备完成后重核当前父行身份、子项新增动作及请求字段写入许可。[混合批次](../../src/platform-adapters/project/blueprint-workspace/blueprint-workspace-child-batch.ts#L236)还核已有行编辑动作与修改字段。[八项用例](../../tests/app/services/project/blueprint-workspace-dataview.test.ts#L868)验证准备后撤权零保存、清除本次暂存且无待核请求。原回执核验仍走原链路。

2026-12-13 第一百四十六批核[已准备新增行](../../src/platform-adapters/project/blueprint-workspace/blueprint-workspace-child-batch.ts#L345)。纯新增和混合批次逐行捕获正式输出字段，在整批派发前核对原新增身份、字段和编辑覆盖。第二行准备时首行发生变化须停止派发并清理本批暂存。[六项组合](../../tests/app/services/project/blueprint-workspace-dataview.test.ts#L839)覆盖名称变化、额外备注和发布指针，核零保存及无遗留批次。

2026-12-13 第一百四十五批核[混合批次更新暂存](../../src/platform-adapters/project/blueprint-workspace/blueprint-workspace-child-batch.ts#L224)。新增行异步准备完成后再检查已有行并暂存更新，已有其他修改则中止批次。未开始暂存更新时不清除已有行编辑。[同字段、不同字段及准备失败](../../tests/app/services/project/blueprint-workspace-dataview.test.ts#L812)核批次零保存、无新增残留、人工编辑仍能独立保存。

2026-12-13 第一百四十四批核[单条](../../src/platform-adapters/project/blueprint-workspace/blueprint-workspace-child-nodes.ts#L173)、[批量](../../src/platform-adapters/project/blueprint-workspace/blueprint-workspace-child-batch.ts#L115)与[混合新增](../../src/platform-adapters/project/blueprint-workspace/blueprint-workspace-child-batch.ts#L216)的实际准备行。调用方未传版本时，查询准备阶段也不得补入发布指针。混合更新仍仅接受名称与备注。[三路反例](../../tests/app/services/project/blueprint-workspace-dataview.test.ts#L793)核零保存、无新增残留及混合更新覆盖清除。

2026-12-13 第一百四十三批核[普通保存](../../src/platform-adapters/project/blueprint-workspace/blueprint-workspace-save.ts#L386)与[子节点创建](../../src/platform-adapters/project/blueprint-workspace/blueprint-child-node.ts#L28)。普通保存拒绝 VersionId 编辑覆盖或暂存差异，原回执仍沿原请求核验。[并发用例](../../tests/app/services/project/blueprint-workspace-dataview.test.ts#L685)核正式发布仅写一次。新增子节点不得携带非空发布指针，[批量用例](../../tests/app/services/project/blueprint-workspace-dataview.test.ts#L710)核整批拒绝零暂存，空版本可创建。

2026-12-13 第一百四十二批核[选择被拒后的指针归属](../../src/platform-adapters/project/blueprint-workspace/blueprint-workspace-save.ts#L286)。原查询和原行仍在、仅选择代次改变时，撤回本次未发出的指针，保留备注。[重选与切换被拒](../../tests/app/services/project/blueprint-workspace-dataview.test.ts#L647)均须零派发，随后普通保存不得带入新版本。[同键重查](../../tests/app/services/project/blueprint-workspace-dataview.test.ts#L665)先建立新编辑，旧请求不得清除相同版本值。

2026-12-13 第一百四十一批核[暂存前等待](../../src/platform-adapters/project/blueprint-workspace/blueprint-workspace-save.ts#L273)。首次发布在等待后核对原查询与节点、单字段编辑和当次写入资格。原次核验不要求重新建立编辑。[并发编辑](../../tests/app/services/project/blueprint-workspace-dataview.test.ts#L614)须保留后来备注和替换值，[撤销写入权限](../../tests/app/services/project/blueprint-workspace-dataview.test.ts#L631)须释放本次指针覆盖，均不暂存、不派发。

2026-12-13 第一百四十批核[发布前中止](../../src/platform-adapters/project/blueprint-workspace/blueprint-workspace-save.ts#L451)。提交前回调失败时，仅在原目标且 VersionId 暂存差异仍与本次一致时还原该字段。保留人工编辑覆盖，已发请求仍按原回执核验。[同一行追加备注](../../tests/app/services/project/blueprint-workspace-dataview.test.ts#L596)验证中止时零请求、指针无待存差异，随后普通保存保留原版本与新备注。

2026-12-13 第一百三十九批核[共享 pagedata 文件状态](../../src/views/features/application/application-function-management/ui/page-design/use-page-design.ts#L536)。本地草稿或提交待核先保留。无持久化基线且远端无文件时提示缺失，已加载后远端消失时提示来源冲突并保留本地基线。合法空表定义仍按正常装配校验。[三类用例](../../tests/app/dev/use-dev-state-page-data-history.publication.test.ts#L279)核前两类零快照、零指针提交及空定义正常发布。

2026-12-13 第一百三十八批核[发布前来源比对](../../src/views/features/application/application-function-management/ui/page-design/use-page-design.ts#L558)。原次回执先核验。新发布将本地已加载场景的保存基线与正式来源对照，主场景或附加场景存在未审阅的远端变更，停止创建快照并保留本地内容。[四项组合](../../tests/app/dev/use-dev-state-page-data-history.publication.test.ts#L304)覆盖 pagedata 与 Dataset Plan，均核对工具快照、场景快照和版本指针零写入。

2026-12-13 第一百三十七批核[共享场景编辑](../../src/views/features/application/application-function-management/ui/page-design/use-page-design.ts#L531)。已加载来源保留原查询，仍独立回读工作来源。两种发布方式均在[装配及指针提交前](../../src/views/features/application/application-function-management/ui/page-design/use-page-design.ts#L586)检查声明场景的待保存和待核状态。[八项组合](../../tests/app/dev/use-dev-state-page-data-history.publication.test.ts#L689)覆盖主场景、附加场景初始编辑及主场景装配和提交期间编辑，保留草稿且不切换版本。[原次核验](../../tests/app/dev/use-dev-state-page-data-history.publication.test.ts#L1221)保留后改的脚本与场景编辑，不重复创建快照。

2026-12-13 第一百三十六批核[清单快照回读后的工作来源](../../src/views/features/application/application-function-management/ui/page-design/use-page-design.ts#L890)。切换版本前经原 DataView 重读工具三文件，并按交付模式重核共享 pagedata 内容与版本或 Dataset Plan 和工作定义。任一冲突保留已写快照，不提交新指针。[三项用例](../../tests/app/dev/use-dev-state-page-data-history.publication.test.ts#L327)覆盖共享场景变化和两种模式下的外部脚本更新。最后回读与服务提交之间仍需服务端并发合同保障。

2026-12-13 第一百三十五批核[正式发布的文件读取](../../src/views/features/application/application-function-management/ui/page-design/use-page-design.ts#L368)。人工稿和 AI 采纳稿共用发布路径，每次读取文件正文均须当前行可见，视图已销毁或查询失败同样停止。场景与文件快照已写也不能替代切换指针前的权限核验。[发布用例](../../tests/app/dev/use-dev-state-page-data-history.publication.test.ts#L352)覆盖初始不可读及清单快照回读时失去脚本读取权，均不得提交版本指针。

2026-12-13 第一百三十四批核[人工采纳](../../src/views/features/application/application-function-management/ui/blueprint-state/dev-state-ai-workflows.ts#L485)。复用[生成时的原入口检查](../../src/services/page-design/page-design-ai-runner.ts#L195)，不重启已结束的 AI 编辑。审查期间若同节点改绑场景、版本或策划附件，采纳须保留原稿和待审项，可拒绝旧候选。[三项反例](../../tests/app/dev/dev-state-page-file-closed-loop.batch.test.ts#L219)核对本地脚本、提示及零上传。

2026-12-13 第一百三十三批核[蓝图入口到页面生成](../../src/services/page-design/page-design-ai-runner.ts#L200)。保留原节点场景、版本和策划附件引用，在 AI 工具操作和交付前重核。即使未请求场景元数据，同节点同路径改绑后也不能沿用旧生成依据。[工单同页双节点](../../tests/app/services/page-design-ai-runner.test.ts#L88)分别替换三项，要求旧请求报错且零文件保存，原入口不变可正常交付。

2026-12-13 第一百三十二批核[回执未知且批次不完整](../../src/views/features/application/application-function-management/ui/use-application-function-ai.ts#L366)。候选或进度行缺失、错序时，已有待核身份只交原 owner 核验，保留原父节点，禁止继续新增。无待核身份仍按批次完整性拒绝。[两项用例](../../tests/app/features/application/application-function-management/application-function-page-entry.ai-and-prototype.test.ts#L1215)分别清空两类行，核对首次写入、原次核验各一次及次项未写。

2026-12-13 第一百三十一批核[部分写入后重试](../../src/views/features/application/application-function-management/ui/use-application-function-ai.ts#L393)。已确认项按本批原提交校验，剩余项按本次确认值校验。首项编辑值漂移后，次项占用原名须零新增请求，纠正后只补交次项。[回归用例](../../tests/app/features/application/application-function-management/application-function-page-entry.ai-and-prototype.test.ts#L329)覆盖两步。

2026-12-13 第一百三十批[逐项进度](../../src/views/features/application/application-function-management/ui/use-application-function-ai.ts#L436)分列 AI 建议标识和本次提交标识。新提交取已校验字段，核验不重取草案名称。[失败后改名重试](../../tests/app/features/application/application-function-management/application-function-page-entry.ai-and-prototype.test.ts#L293)保留首项已确认值，[回执未知](../../tests/app/features/application/application-function-management/application-function-page-entry.ai-and-prototype.test.ts#L371)保留原提交标识。树形和单节点回填均按现行合同展示五项，交付状态固定 plan，其余四项可修订。

2026-12-13 第一百二十九批[树形修订](../../src/views/features/application/application-function-management/ui/application-function-page.vue#L274)按原候选键固定五个字段，保留 AI 建议供比较。提交中、已确认及待核验项只读。[整批检查](../../src/views/features/application/application-function-management/ui/use-application-function-ai.ts#L389)先取本次编辑覆盖，按生成协议核对字段、类型和能力标识重复，再逐项复核与提交。原次未知的核验不受后续草案校验阻断。[挂载测试](../../tests/app/features/application/application-function-management/application-function-page-entry.ai-and-prototype.test.ts#L1333)覆盖第二项重复时零写入、修正后切行仍按原键提交。

2026-12-13 第一百二十八批[人工修订窗口](../../src/views/features/application/application-function-management/ui/application-function-page.vue#L298)按节点与字段绑定候选行，分别展示生成前、AI 原始建议和可编辑的拟回填值。[确认](../../src/views/features/application/application-function-management/ui/use-application-function-ai.ts#L609)从各原行读取暂存值，整组校验通过后仅回填节点编辑区。无效输入留在窗口，取消清除临时编辑。[挂载测试](../../tests/app/features/application/application-function-management/application-function-page-entry.ai-and-prototype.test.ts#L1295)通过文本框实际输入，切换当前行后按原键确认或取消。原建议保留到本次审查结束，未证明跨会话留存。

2026-12-13 第一百二十七批[确认窗口](../../src/views/features/application/application-function-management/ui/application-function-page.vue#L253)显示生成时的需求，核验原提交时按固定候选顺序和已确认进度显示原编号、父节点，隐藏可变草案行。[表单回填](../../src/views/features/application/application-function-management/ui/use-application-function-ai.ts#L521)将生成前与拟回填值并列，确认仍只取经过校验的目标字段。[表单测试](../../tests/app/features/application/application-function-management/application-function-page-entry.ai-and-prototype.test.ts#L542)及[页面核验](../../tests/app/features/application/application-function-management/application-function-page-entry.ai-and-prototype.test.ts#L1238)覆盖改稿、换版与候选行移除。

2026-12-13 第一百二十六批[需求变更与原次核验](../../src/views/features/application/application-function-management/ui/use-application-function-ai.ts#L366)在已有待核候选或写入途中变更需求时切到仅核验。只传原候选及父节点身份，即使预览行移除也不重建；原次确认后丢弃剩余草案，重新展示已修改的输入。[三项新增反例](../../tests/app/features/application/application-function-management/application-function-page-entry.ai-and-prototype.test.ts#L1186)覆盖改写并移除候选、改回原文、回执丢失前改写，均一次写入一次核验，未提交第二项。

2026-12-13 第一百二十五批[树形需求输入](../../src/views/features/application/application-function-management/ui/use-application-function-ai.ts#L89)同步记录本次编辑的需求变化。生成返回及每个新增节点提交前核对原修订，文本改回原值也须重新生成。保留原次核验和已确认进度，不因正式重读而更新需求修订。[生成与预览反例](../../tests/app/features/application/application-function-management/application-function-page-entry.ai-and-prototype.test.ts#L1045)及[部分提交](../../tests/app/features/application/application-function-management/application-function-page-entry.ai-and-prototype.test.ts#L1081)验证无新增或仅首项提交一次。仅覆盖当前工作台，不代替服务需求版本。

2026-12-13 第一百二十四批[页面工具审批](../../tests/app/dev/dev-state-page-file-closed-loop.test.ts#L897)挂载页面设计组合函数，在等待、批准后决定返回前变更输入或卸载面板，旧审批均中止，未上传文件。新一轮同工具以独立编号等待，重放旧批准不改变新队列，只有本轮批准生效。使用本地模型运行夹具，不证明实服审批。

2026-12-13 第一百二十三批[生成中的需求检查](../../src/views/features/application/application-function-management/ui/blueprint-state/dev-state-ai-workflows.ts#L307)覆盖工具调用及返回交接。[手动保存模式](../../src/services/page-design/page-design-ai-runner.ts#L377)在交付期间失效时也通知原宿主回收候选。仍须核原工作区、原文件行和候选正文，人工变更保留，已提交结果不回滚。[四项时序](../../tests/app/dev/dev-state-page-file-closed-loop.batch.test.ts#L142)核需求改变后的第二次写入、人工改稿、迟到完成和工具结束后的交付，均无待审残留，普通保存只上传原稿或人工稿一次。

2026-12-13 第一百二十二批[页面编辑](../../src/views/features/application/application-function-management/ui/page-design/use-page-design.ts#L251)捕获本次需求文本、输入修订和原运行实例。[审查面板](../../src/views/features/application/application-function-management/ui/page-design/page-design-pane.vue#L33)按请求展示生成时的需求。输入修订、文本或入口变化后禁止直接采纳，保留原稿和拒绝操作。[输入修订](../../tests/app/dev/page-design-file-notices.test.ts#L72)与[过期候选](../../tests/app/dev/dev-state-page-file-closed-loop.batch.test.ts#L218)分层验证。仅证明当前实例的输入交接。跨会话追踪待需求服务提供原需求键、修订与候选决定的正式关联，须以两个修订分别生成及独立重开回读验证，请求号不能替代需求版本。

2026-12-13 第一百二十一批[启动和写工具检查](../../src/services/page-design/page-design-gates.ts#L210)统一标明蓝图节点和页面，移除手改 meta 或布尔值的提示。[同页两节点](../../tests/runtime/page/design/page-design-gates.test.ts#L146)分别缺实施放行和上游确认，本地 meta 不能放行。

**正式确认回读 blocked**　[正式投影](../../src/platform-adapters/project/blueprint-node-read.ts#L25)仅转交输出且可读的登记字段，[解码](../../packages/spark-project-model/src/io/project-blueprint-record-codec.ts#L133)将其作为 source。现行列表不含节点模型读取的两项确认值。服务和蓝图负责人需给出按应用、节点及适用版本维护、撤销和查询确认结果的正式合同、字段可见性与脱敏样本。恢复时以同页双节点分别确认、保存后独立重开、撤销后再读，验证仅原节点两项均满足时可启动，缺失或不可读仍拒绝。未证实真实服务支持。

2026-12-13 第一百二十批[AI 启动前检查](../../src/views/features/application/application-function-management/ui/blueprint-state/dev-state-ai-workflows.ts#L296)覆盖蓝图保存、全部保存和页面创建忙状态。重复节点保存不解除原次忙状态。[并发反例](../../tests/app/dev/dev-state-page-file-closed-loop.test.ts#L1134)覆盖节点保存与全部保存，保存后按当前蓝图判断，夹具回读缺放行信息时拒绝，重新装载已确认蓝图后可运行。当批待核[节点来源](../../packages/spark-project-model/src/blueprint/project-blueprint-node.ts#L233)读取 source.implGate 和 source.upstreamContractsSatisfied，[提示](../../src/services/page-design/page-design-gates.ts#L185)却指向 meta。沿正式模型投影复核保存及重开，未经证实不得自行补写放行值。

2026-12-13 第一百一十九批在[节点与全部保存](../../src/views/features/application/application-function-management/ui/blueprint-state/dev-state-blueprint-load-save.ts#L177)复用文件审查检查，进入保存和异步准备后均复查。无脏文件时也不得因保存节点刷新蓝图而丢失待审候选。[同轮脚本和样式](../../tests/app/dev/dev-state-page-file-closed-loop.batch.test.ts#L261)分别采纳和拒绝，单独保存已采纳脚本只上传一次。样式待审期间保留决定入口，拒绝后原内容不变。

2026-12-13 第一百一十八批修正[采纳规则](../../src/views/features/application/application-function-management/ui/blueprint-state/dev-state-ai-workflows.ts#L495)。生成结束前工作稿可能已被人工还原。按决定取候选或人工文本，在只读 PageTool 投影上按原节点核对数据空间，失败不改工作稿、不清待审。[反例与对照](../../tests/app/dev/dev-state-page-file-closed-loop.test.ts#L982)覆盖未声明绑定被拦截、修正后仅保存人工稿、有效候选采纳后显式保存一次。

2026-12-13 第一百一十七批扩展[发布恢复矩阵](../../tests/app/dev/page-publication-ai-review.ts#L146)。清单回读已确认或中断，分别配合工作稿不变或已保存修改。按原节点读回指针，读取指向的脚本与清单，核对版本、正文、SHA-256 及原快照未变。工作稿变化后指向新版，未变时无重复上传。模拟工作文件更新，未证明模型采纳与真实服务落库。

2026-12-13 第一百一十五批在[页面发布](../../src/views/features/application/application-function-management/ui/page-design/use-page-design.ts#L574)复核 AI 编辑和待审文件。新增工具、场景及清单快照前重查，更新版本和实际提交前再查。已发快照保留原次核验。[两个反例](../../tests/app/dev/use-dev-state-page-data-history.publication.test.ts#L385)分别在预检和回读期间启动 AI，前者零快照，后者保留已写版本，均不提交发布指针。

2026-12-13 第一百一十六批[待审与原次恢复](../../tests/app/dev/page-publication-ai-review.ts#L146)在清单回读期间模拟待审状态，分别覆盖已确认、回读中断。待审期间允许只核验原快照，阻止指针提交。解除待审且工作稿未变时显式续办，未重复上传，指针只提交一次并读回。夹具替换待审读取结果，未覆盖实际模型生成或企业启用。

2026-12-13 第一百一十四批把[原审查失效时点](../../src/views/features/application/application-function-management/ui/blueprint-state/useDevState.ts#L809)推到工作区准备完成且再次确认没有新草稿之后。[历史恢复](../../src/views/features/application/application-function-management/ui/blueprint-state/dev-state-workspace-runtime.ts#L379)按原页面和文件名复用保存检查，读取历史正文后、提交前均复核，已提交的结果继续按原次处理。[切换及恢复交错测试](../../tests/app/dev/dev-state-page-file-closed-loop.test.ts#L982)验证切换期间新编辑阻止切换且原审查可继续，待审时或读取历史正文期间出现候选均不上传历史稿，人工纠正后只提交一次。

2026-12-13 第一百一十三批区分[节点选择请求与 AI 审查有效期](../../src/views/features/application/application-function-management/ui/blueprint-state/useDevState.ts#L794)。未保存修改阻止切换时，保留原节点本轮编辑和候选审查。[原请求测试](../../tests/app/dev/dev-state-page-file-closed-loop.batch.test.ts#L119)在 AI 写稿后及人工审查中分别尝试切换，核对原稿恢复、待审限制与拒绝后保存内容。[连续选择测试](../../tests/app/dev/dev-state-blueprint-workspace.test.ts#L1288)验证等待工作区时被取代的请求不再装载旧节点。

2026-12-13 第一百一十二批补齐[人工修改规则的审查](../../src/views/features/application/application-function-management/ui/blueprint-state/dev-state-ai-workflows.ts#L500)。按原节点工具及场景校验，错误稿保留在编辑器，审查仍待处理。[单文件与工作区共用检查](../../src/views/features/application/application-function-management/ui/blueprint-state/useDevState.ts#L693)在[批量提交每个文件前](../../src/views/features/application/application-function-management/ui/blueprint-state/dev-state-workspace-runtime.ts#L192)执行，核验既有回执保持独立。[人工修订测试](../../tests/app/dev/dev-state-page-file-closed-loop.test.ts#L982)覆盖 AI 正在编辑、待审查的跨场景人工稿、修订后一次保存及回读文件内容。使用本地文件服务替身。

2026-12-13 第一百一十一批在[AI 自动交付前](../../src/services/page-design/page-design-ai-runner.ts#L327)复核本轮实际写入且仍匹配的 rule.json。按原节点工具目标、主场景和附加场景使用[预览](../../src/views/features/application/application-function-management/ui/page-design/DevPreviewTab.vue#L350)与[发布](../../src/views/features/application/application-function-management/ui/page-design/use-page-design.ts#L513)共用的 `src/services/page-design/page-tool-call.ts` 校验。[同工具双节点测试](../../tests/app/services/page-design-ai-runner.test.ts#L453)验证不能借用另一入口的数据空间，无主场景时拒绝局部键。失败保留中断候选，文件保存零次。显式声明的完整键可保存。这一检查只证明场景归属，模型和视图存在性及正式数据授权仍须在装配与执行时验证。

2026-12-13 第九十九批核[工作区已确认候选的再次回读](../../src/platform-adapters/project/blueprint-workspace/blueprint-workspace-module-creation.ts#L199)。其他入口已核验保存后，原候选仍须在当前正式查询中唯一可读，节点、项目、父级严格一致，提交字段逐项相符。[页面用例](../../tests/app/features/application/application-function-management/application-function-page-entry.ai-and-prototype.test.ts#L1186)从完整项目树读到同键异父或描述变化时拒绝确认，恢复原值重查后核验成功，未追加业务写入。

2026-12-13 第九十八批核[只核验原提交](../../src/views/features/application/application-function-management/ui/use-application-function-ai.ts#L367)。关闭后重新打开，页面只交候选键和原父节点。[数据层](../../src/platform-adapters/project/blueprint-workspace/blueprint-workspace-module-creation.ts#L148)从工作区查原提交，拒绝缺失或不匹配的身份。即使预览行已修改或移除，也不把新字段送入核验。[页面与工作区用例](../../tests/app/features/application/application-function-management/application-function-page-entry.ai-and-prototype.test.ts#L1186)覆盖四种恢复和无原提交零写入。同一工作区内验证，未证明跨会话恢复。

2026-12-13 第九十七批核[关闭预览后的原候选核验](../../src/views/features/application/application-function-management/ui/use-application-function-ai.ts#L193)。同一页面和原节点内，派发中关闭或结果未知后关闭，保留原候选，阻止新生成清空原批。由“核验原 AI 候选”重新打开，仅核验该笔，余项取消。切换节点、释放实例后不沿用旧界面。[两项本地用例](../../tests/app/features/application/application-function-management/application-function-page-entry.ai-and-prototype.test.ts#L1186)分别核一次模拟写入、一次同内容回执核验和唯一新增行。跨会话恢复和服务终态另验。

2026-12-13 第九十六批核[批量续办位置](../../src/views/features/application/application-function-management/ui/use-application-function-ai.ts#L446)。按原候选顺序逐项提交，仅当数据层返回该候选键后才计入成功。显示结果提前变为已写入仍须办理，显示结果退回待写入不得重复提交已确认项。结果未知时保留原候选键交数据层核验。[两项页面反例](../../tests/app/features/application/application-function-management/application-function-page-entry.ai-and-prototype.test.ts#L1160)核调用顺序和实际新增行，覆盖本地模拟回执。

2026-12-13 第九十五批核[蓝图批量确认](../../src/views/features/application/application-function-management/ui/use-application-function-ai.ts#L364)。候选和结果视图按本轮生成的候选键逐项对应，缺行时整批不启动。确认前允许编辑，确认期间若后续项的提交字段变化，保留已成功项，等待再次确认。[本地页面用例](../../tests/app/features/application/application-function-management/application-function-page-entry.ai-and-prototype.test.ts#L1121)检查两种缺行和中途编辑，复核第二次确认只写更新后的第二项。

2026-12-13 第九十四批核[树形候选逐项写入](../../src/views/features/application/application-function-management/ui/use-application-function-ai.ts#L422)。生成后改需求、改父节点显示名或同键重查，均停止旧草案新写入。首项确认后数据层重读蓝图，更新查询凭据，保留原应用显示名、需求和父节点依据。后续输入变化时保留已写项，提示重新生成剩余草案。结果未知项仍按原候选身份核验。[四项本地反例](../../tests/app/features/application/application-function-management/application-function-page-entry.ai-and-prototype.test.ts#L1081)与部分失败续办、丢失回执核验共同回归。

2026-12-13 第九十三批核蓝图页人工采纳。[树形需求](../../src/views/features/application/application-function-management/ui/use-application-function-ai.ts#L299)在生成返回时对照原输入和父节点显示名，变化则保留新需求并要求重新生成。[表单回填](../../src/views/features/application/application-function-management/ui/use-application-function-ai.ts#L511)在返回和确认时核对原查询、原行、应用显示名和五个输入字段。允许修改候选值，不能用旧候选覆盖后续人工编辑。[页面回归](../../tests/app/features/application/application-function-management/application-function-page-entry.ai-and-prototype.test.ts#L1025)覆盖生成中、预览后、同键重新查询及树形需求改写。仅核当前页面输入，跨会话正式需求版本及发布采纳仍需独立取证。

2026-12-13 第二十四批（需求与数据，1 批）核设计器共页入口。未填写本轮提示时只用所选配置节点需求，无需求不得借同页其他节点启动。 设计器挂载验证派工需求和空需求两例通过。联合 489 项，页面设计门禁 529 项。

2026-12-13 第二十九批（需求与数据，1 批）核设计器取消、异常后普通保存，原文件与原次工具写入仍匹配才恢复原稿，保留并发人工修改，核候选审查声明。 联验 ClassModel 的函数返回类型与显式属性交叉声明，保留推断成员、原声明边和显式说明。 模型失败、取消后全部保存只上传原工作稿，并发人工编辑则保留人工稿。原行变化、租约失效或待核提交禁止强制恢复。联合 541 项，公共包 312 项，跨层 13 与 11 项通过。

2026-12-13 第二十八批（需求与数据，1 批）按原请求和文件核对运行前草稿、脚本最后候选与当前稿，支持本地采纳、保留修改或拒绝。不得自动发布或覆盖后续人工稿。 设计器将已完成且待审的脚本候选与工作稿分离，采纳后才写回。文件审查与保存分开，切换后旧操作失效。13 文件 538 项通过。仅本地工作区，跨会话决定、需求正式版本和企业采用待证。

2026-12-13 第二十七批（需求与数据，1 批）审批等待随原宿主失效而中止，旧回调不得创建新审批或撤销后续请求。 已用仓内审批桥验证原入口允许、切换节点、释放、允许后立即切换、策划窗口重开及前次回调迟到。联合 502 项通过，在线模型未验。

2026-12-13 第二十六批（需求与数据，1 批）从页面 AI 请求到交付释放保护原宿主。双击仅执行一次，策划与页面不争用审批，退出后不续读或启动。 本地双击一次执行、准备期间释放零启动、两类入口互斥均通过。联合 498 项通过，未验证在线模型或真实审批。

2026-12-13 第二十五批（需求与数据，1 批）核页面 AI 显式场景。加载定义前按当前节点主场景和附加场景核对，同页另一节点的私有场景、未声明或空值不得触发读取。 主场景与附加场景均按原 ID 到达加载器，其他节点专用场景、空值、首尾空格均零读取。联合 494 项通过。

2026-12-13 第二十三批（需求与数据，1 批）核同一配置页多节点。需求、策划闸门、工具执行和交付均须归属原节点；未选且歧义、切换或原节点失效时不得借用首个入口。 本地联合验证 10 文件 308 项通过。选定派工节点时仅保存一次并带回原节点 ID，关闭闸门、歧义、切换、切走再返回、原树重载五种情况均零保存。实服仍待验。

2026-12-13 第二十二批（需求与数据，1 批）核定义编辑返回期间的归属。原次暂存后、异步方法返回前的人工修改不参与自动提交，正常异步编辑仍须确认。已核新增、更新、删除、缺行及期间人工修改，联合 10 文件 302 项通过。

2026-12-13 第二十一批（需求与数据，1 批）核场景定义原次交付。自动提交只包含本轮脚本编辑且原草稿仍匹配的视图与行键，隔离同一视图内的人工编辑和未决回执。本地同视图双行只提交脚本行，撤销后同值重建仍被排除。交付记录保留场景原批次号，不能据此推断发布或采用。

2026-12-13 第二十批（需求与数据，1 批）核页面脚本场景边界。未声明、跨目标与已失效场景不得读写，场景保存只经宿主交付；新绑定按正式三段式生成。9 文件 210 项本地回归通过。核元数据实例、定义资源、目标空间和暂存模式，禁止脚本直接保存。

2026-12-13 第十九批（需求与数据，1 批）核页面文件写入来源。自动交付仅接受本次受限编辑器实际写入且仍匹配的文件，保护并发人工编辑。9 文件 204 项本地验证通过。按请求记录候选文件名，原稿不符时拒绝覆盖，交付前不符时保留人工修改。尚未证明正式版本与人工采用。

2026-12-13 第十八批（需求与数据，1 批）核页面策划交付。取消后不再提交，文件范围和允许操作以启动时为准，分别核实草稿、回执与工具调用。同一适配器的蓝图交付另核命令前取消与回读后取消。9 文件 199 项本地回归通过。文件按运行前后内容差异限定自动交付；仍须独立证明正式候选来源和人工采纳，不能从差异推断编辑者。

2026-12-13 第十七批（需求与数据，1 批）核附件策划入口。原需求、附件和工作区不再匹配时禁止新提交，过期会话不关闭新对话框，未保存不宣告完成。原入口和运行器共 8 文件 198 项本地回归通过，含重复触发、附件被替换、脚本捕获、重开和释放。上传与绑定仍缺正式服务合同。

2026-12-13 第十六批（需求与数据，1 批）核候选原次。需求被人工保存或蓝图同键重新查询后，原候选须在首次写入前失效，保留已发命令的回执与回读。本地 8 文件 187 项通过。以项目修订和 DataView 查询代次核原输入，同一轮只装载一次。正式回读后若工作区已变化，原结果记为已保存，工作区同步失败，不覆盖新草稿。待实服验证服务端并发裁决及版本证据。

2026-12-13 第十五批（需求与数据，1 批）核 AI 节点材料范围。未传沿用默认筛选，显式空集只传项目级材料，指定节点仅交本次选中输入。脚本不得从其他入口补读未选节点或以局部材料替换整树。本地空集、单节点反例改前均失败，改后项目策划与页面设计 4 文件 52 项通过。显式选区只供分析，整树交付继续使用未指定范围的路径。未验证实服。

按工单 X 重放 B 提出的需求。人工拒绝项不得进入正式版本。原候选晚于人工修改返回时不得覆盖。记录从规则映射到实际激活、恢复及审计的证据等级。

## 异常与恢复

能力缺失时保留原需求与候选。只读诊断和人工设计可继续。已发事项按原对象、原次和原始授权范围核实，换人后重核权限。
