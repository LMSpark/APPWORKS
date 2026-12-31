# 03-07-07-02 提交本人决定并追踪

[03-07-07 审批办理包](03-07-07-capability-approval.md) · [合同与依赖](03-07-07-capability-approval.md#责任与前置) · [节点标准](../../docs/architecture/appworks-project-planning/README.md#节点格式)

[工作内容](#工作内容) · [现状与建设计划](#现状与建设计划) · [验收标准](#验收标准)

## 目标与边界

按条件提交决定并核对原操作、任务终态及后继环节。下一办理人取得本次决定及原对象引用。

## 责任与前置

**审批业务负责人** 牵头。任务键、预期状态和本人许可。先按上级合同核对依赖和适用版本。只交付应用明确选用的部分。

## 工作内容

| 编号 | 功能 | 输入 | 办理 | 输出与接收方 | 失败判定 |
| --- | --- | --- | --- | --- | --- |
| 03-07-07-02-01 <a id="03-07-07-02-01"></a> | 领取和打开 | 原人工步骤、本人资格、业务对象 | 核任务范围、有效步骤和表单绑定 | 办理人打开当前任务及原表单 | 按待办标题找目标 |
| 03-07-07-02-02 <a id="03-07-07-02-02"></a> | 核表单前置 | 实际变化、必需保存和原版本 | 按视图核保存回执、当前对象及必要回读 | 决定动作获得有效办理条件 | 缺必需保存能力仍派发 |
| 03-07-07-02-03 <a id="03-07-07-02-03"></a> | 提交本人决定 | 原任务键、本人、预期状态 | 按条件办理通过或拒绝并核并发裁决 | 流程执行方取得原决定和分项状态 | 待办消失即推定本人成功 |
| 03-07-07-02-04 <a id="03-07-07-02-04"></a> | 双方查证 | 原申请、办理凭据与后继环节 | 申请人和下一办理人按各自权限独立读回 | 原业务按已生效决定继续 | 审批包维护第二套流程进度 |

## 交付与接收

实现分工见[当前实现与差距](../../docs/architecture/code-map/README.md#project-p17)。[审批命令](../../src/platform-adapters/resources/system/workflow/manage/flow-run-page/command/flow-run-command-resource.ts#L209)的原次核验分支明确返回待核语义。核对执行域和原命令后抛出 `FlowRunCommandUnknown`，保留已派发意图。步骤和后继可独立查证，不能据此替代服务对原决定的裁决，不自动重发。先由本项目验证同一任务并发决定与撤权，再由[02-02 应用使用与资源共享](02-02-app-use.md)接收。核对实际调用的版本、输入、结果及下游使用。

### 现状与建设计划

2026-12-30 [第 1356 批](../data-space-retirement-ledger.md#appworks-process-1356)（工作包 16，03-07-07-02-03、04，一个合并批，跨层通过，全量一项超时后原文件补验通过）。普通撤回后，发起人、接收人和无人员步骤的发送人只查本次可见的原始记录。退回、普通撤回和强制撤回分别展示。恢复轮次不明时不对新后继配对。

2026-12-30 [第 1352 批](../data-space-retirement-ledger.md#appworks-process-1352)（工作包 16，03-07-07-02-03、04，同批本地验证通过）。同一命令复查保留首次及后来查明的分支、人员序号和后继步骤对应。换键或同人重复记录减少时不能追认唯一。执行人可见且明确为空才能核无人员结束记录，实例状态另读。桌面及移动端均验证恢复原键与撤权，复查不重发。

2026-12-30 [第 1348 批](../data-space-retirement-ledger.md#appworks-approval-1348)（工作包 16，03-07-07-02-03、04，本地合并验收通过）。桌面和移动端重办时单列前次后继。申请人和接收人按原业务和本人权限分别查退回、恢复和重新转交。重办仍待处理、撤权及后继迟到分别验证。普通分支并发决定、实际签收和接续保留原验收条件。

[spark-approval](00-appworks-plan.md#package-spark-approval)负责审批办理的分支、候选人、人数及后继条件。[spark-process](00-appworks-plan.md#package-spark-process)为审批流程投影已核节点和连线。专题页面与宿主适配负责执行域和业务输入，[spark-data](00-appworks-plan.md#package-spark-data)提供数据执行基础。先核表单必需保存和当前人办理条件，再验并发决定和后继接收。流程实例状态由正式流程方维护。 [判断口径](00-appworks-plan.md#从现有包查建设计划)

| 交付项 | 已有功能与源码 | 优先动作 | 缺口或未证条件 | 建设与接收 |
| --- | --- | --- | --- | --- |
| [03-07-07-02-01](#03-07-07-02-01) 领取和打开 | 办理前核原人待办、节点、步骤和实例表单。同名任务错配即拒绝。[use-flow-run-page.ts 358](../../src/views/features/workflow/flow-runtime/run-page/ui/use-flow-run-page.ts#L358)、[flow-run-page-runtime.ts 244](../../src/platform-adapters/resources/system/workflow/manage/flow-run-page/flow-run-page-runtime.ts#L244) | 验证复用 | 本地已验，实服须复核待办、步骤与表单的正式键 | 同一办理人打开两笔同名任务，核原表单、原对象和当前步骤 |
| [03-07-07-02-02](#03-07-07-02-02) 核表单前置 | 已支持挂载表单声明必需保存，派发前复核原次保存依据。[flow-run-business-submit.ts 11](../../src/views/features/workflow/flow-runtime/run-page/model/flow-run-business-submit.ts#L11)、[use-flow-run-page.ts 425](../../src/views/features/workflow/flow-runtime/run-page/ui/use-flow-run-page.ts#L425) | 解除限制 | 正式业务表单仍须按自身视图、对象及版本接入保存与核验 | 按正式表单声明区分必需与可选，缺必需保存结果时桌面和移动均零派发 |
| [03-07-07-02-03](#03-07-07-02-03) 提交本人决定 | 同一决定前后核原步骤、执行人、本人业务行和原选人。按提交前步骤键区分旧后继，原次换键、改配、同一接收人的多条记录只剩一条时不改判唯一。桌面及移动办理页区分普通撤回、强撤、抢签、退回、强退和驳回。无人员结束分支只允许类型 9、零人数、禁扩选并提交空人员。唯一可见无人员记录撤回时单列，撤下原结束判断，实例状态另查。失联只查不发。[branches.ts 143](../../packages/spark-approval/src/input/branches.ts#L143)、[step-handover.ts 416](../../packages/spark-approval/src/step-handover.ts#L416)、[flow-run-detail-runtime.ts 108](../../src/platform-adapters/resources/system/workflow/manage/flow-run-detail/flow-run-detail-runtime.ts#L108)、[step-handover.ts 414](../../packages/spark-approval/src/step-handover.ts#L414)、[handling-waiting.ts 96](../../src/platform-adapters/resources/system/workflow/manage/flow-run-page/command/handling-waiting.ts#L96)、[handling-readback.ts 67](../../src/platform-adapters/resources/system/workflow/manage/flow-run-page/query/handling-readback.ts#L67)、[decision.ts 54](../../src/platform-adapters/resources/system/workflow/manage/flow-run-page/query/decision.ts#L54)、[branches.ts 157](../../packages/spark-approval/src/input/branches.ts#L157)、[handling-readback.ts 130](../../src/platform-adapters/resources/system/workflow/manage/flow-run-page/query/handling-readback.ts#L130)、[flow-run-exec-users.ts 31](../../packages/spark-approval/src/flow-run-exec-users.ts#L31)、[branches.ts 137](../../packages/spark-approval/src/input/branches.ts#L137)、[handling-readback.ts 86](../../src/platform-adapters/resources/system/workflow/manage/flow-run-page/query/handling-readback.ts#L86)、[handling-readback.ts 148](../../src/platform-adapters/resources/system/workflow/manage/flow-run-page/query/handling-readback.ts#L148)、[handling-readback.ts 80](../../src/platform-adapters/resources/system/workflow/manage/flow-run-page/query/handling-readback.ts#L80)、[handling-readback.ts 162](../../src/platform-adapters/resources/system/workflow/manage/flow-run-page/query/handling-readback.ts#L162)、[handling-readback.ts 83](../../src/platform-adapters/resources/system/workflow/manage/flow-run-page/query/handling-readback.ts#L83) | 核定合同 | FlowServiceImpl 第 836–847 行结束节点有条件更新。FlowPartialEndPersistenceTest 第 197–200、260–274 行只覆盖同人并发提交到结束节点，断言后到者被拒且仅新增一条结束记录。普通分支第 410–418、1012–1020 行先读再按键写。仍需按原请求核普通分支并发有效次数、迟回和后继，不明不重发。 | 以预期步骤并发提交，分别查本人结果、真实决定和有效次数<br>相关依据　[pagedata.json 138](../../config/pages/workflow/flow-workbench/pagedata.json#L138)<br>验证用例　[flow-run-page-mount.test.ts 1064](../../tests/runtime/page/structured-config/workflow/flow-run-page/flow-run-page-mount.test.ts#L1064)、[flow-run-page-mount.test.ts 1100](../../tests/runtime/page/structured-config/workflow/flow-run-page/flow-run-page-mount.test.ts#L1100)、[approval.test.ts 61](../../packages/spark-approval/src/tests/approval.test.ts#L61)、[public-definition-imports.test.ts 265](../../tests/scripts/public-definition-imports.test.ts#L265)、[public-definition-imports.test.ts 303](../../tests/scripts/public-definition-imports.test.ts#L303)、[flow-run-detail-runtime.test.ts 132](../../tests/runtime/page/structured-config/workflow/flow-run-detail/flow-run-detail-runtime.test.ts#L132)、[flow-run-page-mount.test.ts 1161](../../tests/runtime/page/structured-config/workflow/flow-run-page/flow-run-page-mount.test.ts#L1161)、[flow-run-page-mount.test.ts 1099](../../tests/runtime/page/structured-config/workflow/flow-run-page/flow-run-page-mount.test.ts#L1099)、[flow-run-page-mount.test.ts 1081](../../tests/runtime/page/structured-config/workflow/flow-run-page/flow-run-page-mount.test.ts#L1081)、[flow-run-page-mount.test.ts 1049](../../tests/runtime/page/structured-config/workflow/flow-run-page/flow-run-page-mount.test.ts#L1049)、[approval.test.ts 66](../../packages/spark-approval/src/tests/approval.test.ts#L66)、[public-definition-imports.test.ts 300](../../tests/scripts/public-definition-imports.test.ts#L300)、[approval.test.ts 77](../../packages/spark-approval/src/tests/approval.test.ts#L77)、[public-definition-imports.test.ts 288](../../tests/scripts/public-definition-imports.test.ts#L288) |
| [03-07-07-02-04](#03-07-07-02-04) 双方查证 | 业务详情、运行详情和办理页按个人权限查原行、实例与步骤。完整图核发起、普通交接、汇合及逐次退回。仅提示普通撤回恢复轮次不明时，限定本人所选的直接关系，按原发送和撤回步骤、可见执行人及双方状态查证。不配对其他后继，撤权或历史视图释放撤下结果。无人员结束记录要求执行人可读为空，撤回另核。[step-handover.ts 237](../../packages/spark-approval/src/step-handover.ts#L237)、[history-binding.ts 147](../../src/platform-adapters/resources/system/workflow/manage/flow-run-page/query/history-binding.ts#L147)、[flow-workbench-row.ts 85](../../src/platform-adapters/resources/system/workflow/manage/flow-workbench/flow-workbench-row.ts#L85)、[flow-workbench-todo-panel.vue 91](../../src/views/features/workflow/flow-workbench/ui/flow-workbench-todo-panel.vue#L91)、[flow-run-detail-runtime.ts 266](../../src/platform-adapters/resources/system/workflow/manage/flow-run-detail/flow-run-detail-runtime.ts#L266)、[step-handover.ts 264](../../packages/spark-approval/src/step-handover.ts#L264)、[bus-flow-detail-page.vue 73](../../src/views/features/workflow/flow-runtime/bus-detail/ui/bus-flow-detail-page.vue#L73)、[flow-run-detail-page.vue 88](../../src/views/features/workflow/flow-runtime/detail/ui/flow-run-detail-page.vue#L88)、[history-binding.ts 218](../../src/platform-adapters/resources/system/workflow/manage/flow-run-page/query/history-binding.ts#L218)、[use-flow-run-page.ts 215](../../src/views/features/workflow/flow-runtime/run-page/ui/use-flow-run-page.ts#L215)、[step-handover.ts 118](../../packages/spark-approval/src/step-handover.ts#L118)、[step-handover.ts 314](../../packages/spark-approval/src/step-handover.ts#L314)、[use-flow-step-handover.ts 46](../../src/views/features/workflow/flow-runtime/use-flow-step-handover.ts#L46)、[history-binding.ts 224](../../src/platform-adapters/resources/system/workflow/manage/flow-run-page/query/history-binding.ts#L224)、[step-handover.ts 195](../../packages/spark-approval/src/step-handover.ts#L195)、[decision.ts 56](../../src/platform-adapters/resources/system/workflow/manage/flow-run-page/query/decision.ts#L56)、[history-binding.ts 171](../../src/platform-adapters/resources/system/workflow/manage/flow-run-page/query/history-binding.ts#L171)、[handling-readback.ts 162](../../src/platform-adapters/resources/system/workflow/manage/flow-run-page/query/handling-readback.ts#L162)、[branches.ts 157](../../packages/spark-approval/src/input/branches.ts#L157) | 核定合同 | FlowHistoryService 仅准本步收发人查证。原步骤、执行人与后继可独立读回。普通撤回后每次恢复与新步骤的对应须另取正式记录。还需核同笔并发决定的有效次数、后继本人签收及原业务何时按该决定继续，不把已读或后继存在当作签收。 | 申请人和后继人各自重开，按原业务键、决定和步骤核对<br>相关依据　[pagedata.json 392](../../config/pages/workflow/flow-workbench/pagedata.json#L392)<br>验证用例　[bus-flow-detail-page-mount.test.ts 283](../../tests/runtime/page/structured-config/workflow/flow-run-detail/bus-flow-detail-page-mount.test.ts#L283)、[approval.test.ts 153](../../packages/spark-approval/src/tests/approval.test.ts#L153)、[public-definition-imports.test.ts 279](../../tests/scripts/public-definition-imports.test.ts#L279)、[flow-workbench-page.test.ts 46](../../tests/runtime/page/structured-config/workflow/flow-workbench-page.test.ts#L46)、[bus-flow-detail-page-mount.test.ts 450](../../tests/runtime/page/structured-config/workflow/flow-run-detail/bus-flow-detail-page-mount.test.ts#L450)、[bus-flow-detail-page-mount.test.ts 48](../../tests/runtime/page/structured-config/workflow/flow-run-detail/bus-flow-detail-page-mount.test.ts#L48)、[bus-flow-detail-page-mount.test.ts 341](../../tests/runtime/page/structured-config/workflow/flow-run-detail/bus-flow-detail-page-mount.test.ts#L341)、[flow-run-page-mount.test.ts 1131](../../tests/runtime/page/structured-config/workflow/flow-run-page/flow-run-page-mount.test.ts#L1131)、[bus-flow-detail-page-mount.test.ts 308](../../tests/runtime/page/structured-config/workflow/flow-run-detail/bus-flow-detail-page-mount.test.ts#L308)、[bus-flow-detail-page-mount.test.ts 314](../../tests/runtime/page/structured-config/workflow/flow-run-detail/bus-flow-detail-page-mount.test.ts#L314)、[bus-flow-detail-page-mount.test.ts 281](../../tests/runtime/page/structured-config/workflow/flow-run-detail/bus-flow-detail-page-mount.test.ts#L281)、[approval.test.ts 336](../../packages/spark-approval/src/tests/approval.test.ts#L336)、[bus-flow-detail-page-mount.test.ts 296](../../tests/runtime/page/structured-config/workflow/flow-run-detail/bus-flow-detail-page-mount.test.ts#L296)、[public-definition-imports.test.ts 284](../../tests/scripts/public-definition-imports.test.ts#L284)、[flow-run-page-mount.test.ts 1083](../../tests/runtime/page/structured-config/workflow/flow-run-page/flow-run-page-mount.test.ts#L1083)、[flow-run-page-mount.test.ts 1073](../../tests/runtime/page/structured-config/workflow/flow-run-page/flow-run-page-mount.test.ts#L1073) |

2026-12-29 [第 1342 批](../data-space-retirement-ledger.md#appworks-approval-1342)（03-07-07-02-03、04，本地合并验收通过）。本人按结束节点原配置提交空人员数组，确认后独立核分支记录与原实例状态。已确认的普通决定按原键继续回读，未决只核查原次。申请人、接收人按本人可读状态查证，撤权后不沿用。服务并发胜者和业务签收另验。

2026-12-29 [第 1333 批](../data-space-retirement-ledger.md#appworks-approval-1333)（03-07-07-02-04，本地合并验收通过）。从原流程创建人、已办自收发步骤及本人完整历史图查发起记录。汇合接收方可查可见的主来源与其他贡献步骤，来源方可查汇合后继。切人、撤权、失效后不交付。普通分支并发有效次数、实际签收及业务接续另验。

2026-12-28 [第 1322 批](../data-space-retirement-ledger.md#appworks-approval-1322)（03-07-07-02-03、04，合并验收通过）。按原实例、本人发送和原步骤查各分支后继，逐项核实际办理。桌面与移动确认后可重查迟到变化，失联只查原次，撤权撤下旧结果。原请求并发胜负及人工签收另核。

2026-12-28 [第 1317 批](../data-space-retirement-ledger.md#appworks-approval-1317)（03-07-07-02-03、04，合并验收通过）。审批包以显式步骤输入返回只读交接。申请人和下一办理人各用本人获准的原步骤，分别在业务详情、运行详情或办理页核普通前序执行人和直接后继。原查询失效或关联字段撤权时撤销展示。无人员记录、退回和汇合不推定签收。保留普通分支同一决定并发裁决、原次回执和后继实际签收的验收条件。

2026-12-20 [第 1248 批](../data-space-retirement-ledger.md#appworks-domain-packages-1248)（03-07-07-02-02）。独立审批包，统一移动端、桌面端与命令侧的人员、分支、返回和后继条件，实际决定保留在原命令。

2026-12-20 [第 1247 批](../data-space-retirement-ledger.md#appworks-capabilities-1247)（03-07-07-02-02）。审批图按照当前定义核对旧文件双端方向。无效折点不能把断线两侧拼接，新写入拒绝非法坐标。办理入口继续在首次调用时捕获路由。

第 1012 批（03-07-07-02-04，双方查证）。申请人从[业务详情](../../src/views/features/workflow/flow-runtime/bus-detail/ui/bus-flow-detail-page.vue#L119)重开，下一办理人从[办理页](../../src/views/features/workflow/flow-runtime/run-page/ui/use-flow-run-page.ts#L267)带步骤重开。两端分别查询实例、模型及业务行，在各自执行域内[核对步骤历史](../../src/platform-adapters/resources/system/workflow/manage/flow-run-page/flow-run-page-runtime.ts#L340)。要求正式总数完整、每行步骤键可读且唯一、归属同一实例。行上提供的 FlowID 和 WFMID 均须与实例模型一致。无步骤参数也核全部返回行，不推定当前任务。等待设计表单及原次回读期间复核原查询、原行和模型字段。[本人待办与已办](../../src/platform-adapters/resources/system/workflow/manage/flow-run-page/query/handling-readback.ts#L48)即使返回零行，也须证明完整才能展示查询结论。确认后查询失败只允许重查。

[两端独立挂载](../../tests/runtime/page/structured-config/workflow/flow-run-detail/bus-flow-detail-page-mount.test.ts#L56)验证混入其他实例、其他模型和缺少总数时不展示历史。[步骤集合](../../tests/runtime/page/structured-config/workflow/flow-run-page/flow-run-page-runtime.test.ts#L305)和[等待期间变化](../../tests/runtime/page/structured-config/workflow/flow-run-page/flow-run-page-runtime.test.ts#L322)覆盖重复键、空键、部分结果、同键换行和模型字段增减。[确认后重查](../../tests/runtime/page/structured-config/workflow/flow-run-page/flow-run-page-mount.test.ts#L970)核未重复派发。上述均为本地验证。现行步骤历史接口未约定原次裁决和实际接收映射。恢复后需用独立会话将原申请、业务键、本人原命令、实际决定和后继任务逐项配对，核竞争者结果和接收人实际办理。不得用可见历史或原待办消失代签。

第 1011 批（03-07-07-02-03，提交本人决定）。[命令准备](../../src/platform-adapters/resources/system/workflow/manage/flow-run-page/command/runtime-bindings.ts#L67)固定[原步骤状态和流程模型](../../src/platform-adapters/resources/system/workflow/manage/flow-run-page/command/handling-waiting.ts#L95)，允许数字零，不解释状态码或据此授予办理资格。提交、按历史退回、强制退回和退回发起人在表单处理后，先保留历史查询范围，按原实例和步骤键[独立查询步骤](../../src/platform-adapters/resources/system/workflow/manage/flow-run-page/command/handling-waiting.ts#L109)，再[复核本人原待办](../../src/platform-adapters/resources/system/workflow/manage/flow-run-page/command/handling-waiting.ts#L62)。核唯一完整行、模型、状态、类型、接收节点、接收人和前一步。只读临时视图不替换正在办理的记录。追加、撤回沿用各自条件。

[竞争变更](../../tests/runtime/page/structured-config/workflow/flow-run-page/command/flow-run-command-binding.test.ts#L699)中，即使待办仍在，步骤变化、消失或重复也不派发。[原状态无效](../../tests/runtime/page/structured-config/workflow/flow-run-page/command/flow-run-command-binding.test.ts#L736)同样拒绝。[发送前后变化](../../tests/runtime/page/structured-config/workflow/flow-run-page/command/flow-run-command-binding.test.ts#L721)分别按未发送、已发待核处理。后者禁止重发。最终读取与服务写入之间仍有竞争窗口，审批服务方须按原任务、本人和预期状态执行条件写入，并提供原次裁决、有效次数及后继接收证据。

第 1010 批（03-07-07-02-02，表单保存与审批派发）。[挂载表单](../../src/views/features/workflow/flow-runtime/run-page/model/flow-run-business-tab.ts#L113)显式暴露 flowSaveRequired 为 true 时，flowSubmitEnd 负责经本表单的 DataView 保存并按原键核对必要回读，返回只读、同步、可重复调用的核验函数。该函数须以本次保存的分项结果、原目标、版本及当前草稿状态为据，仅在保存已确认且仍适用时返回 true。不能在核验中再次写入。宿主不从路由、名称或审批参数推断必需性。未声明或明确可选的表单可无回调。[前置检查](../../src/views/features/workflow/flow-runtime/run-page/model/flow-run-business-submit.ts#L11)对 false 或忽略大小写与首尾空白的 cancel 保留办理参数，未约定的返回值拒绝派发。必需保存缺回调、只返回 true、无结果或核验失效均停止。[办理入口](../../src/views/features/workflow/flow-runtime/run-page/ui/use-flow-run-page.ts#L408)把同一次核验交给命令，直至首次发送前复核。已发命令按原次确认或待核，不因表单后续变化重发。

[桌面与移动](../../tests/runtime/page/structured-config/workflow/flow-run-page/flow-run-page-mount.test.ts#L888)、[声明变更](../../tests/runtime/page/structured-config/workflow/flow-run-page/flow-run-route-renderer.test.ts#L254)、[取消和不确定返回值](../../tests/runtime/page/structured-config/workflow/flow-run-page/business/flow-run-business-submit.test.ts#L78)、[传输前后变化](../../tests/runtime/page/structured-config/workflow/flow-run-page/command/flow-run-command-binding.test.ts#L674)覆盖宿主和命令行为。仓内尚未找到采用必需保存声明的生产表单。业务表单责任方须以实际挂载实例分别验证原视图保存、部分成功、结果未知、回读失败和重新编辑，审批服务方按原次核提交与后继。夹具中的核验函数仅证明调用顺序及阻断行为。

第 1009 批（03-07-07-02-01，办理页表单挂载）。办理人与任务按原待办核对。两个步骤可以使用同一表单键，[表单登记](../../src/views/features/workflow/flow-runtime/run-page/model/flow-run-business-tab.ts#L147)从每次装载开始区分接收实例。[嵌入页](../../src/views/features/workflow/flow-runtime/run-page/ui/flow-run-route-renderer.vue#L64)使用原始路由对象加载懒组件，装载结束与挂载时只接受当前登记。换注册表先释放原登记，旧页卸载不能清除后来的回调。宿主清空后迟到的表单不能重新占用页签。[真实 Vue 子页测试](../../tests/runtime/page/structured-config/workflow/flow-run-page/flow-run-route-renderer.test.ts#L195)以同实例、同业务行、同表单和同缓存键切换 S1/S2，另验正常懒加载、清空及更换注册表。[办理入口](../../src/views/features/workflow/flow-runtime/run-page/ui/use-flow-run-page.ts#L387)仍须核当前表单回调。实际服务的待办、步骤与表单正式键映射须另验。

2026-12-21 [第 1255 批](../data-space-retirement-ledger.md#appworks-package-function-review)（03-07-07-02-03）。第 965 批已拒绝空列表。现将[普通退回](../../packages/spark-approval/src/flow-run-handle-options.ts#L82)接到审批包的候选唯一性检查，按原步骤读取，不用显示文本替代键。多条不同历史步骤仍可办理，目标由原服务决定。[原命令夹具](../../tests/runtime/page/structured-config/workflow/flow-run-page/command/flow-run-command-binding.test.ts#L421)中数组键、重复键及两份冲突列表改前会派发。修正后零 POST、无残留草稿，未改变强退与后继条件。跨层包内 3 项、命令 159 项通过，未执行真实审批。

2026-12-22 [第 1280 批](../data-space-retirement-ledger.md#appworks-partial-1280)（03-07-07-02-01、03，本地定向已验，合并结果见台账）。打开时多个强退目标须本人选定，单一目标沿用原交互。选中的分支分别核返回意图，不能把部分同意改为全部同意。用同向多选、单选、确认后改选和命令回归核对。

2026-12-22 [第 1283 批](../data-space-retirement-ledger.md#appworks-delivery-1283)（本地复核）。01 转本地接通。同名两笔分别取原对象、表单及步骤，错配拒绝。04 从缺交付转部分接通。原发送人和接收人分别按 stepId 查普通交接，换人拒绝。03 仍需服务端条件决定。申请人未必是该步参与人，不能用查图代替决定或接收回执。

2026-12-22 [第 1285 批](../data-space-retirement-ledger.md#appworks-integration-1285)（03、04，本地复核）。核发送人、接收人和申请人的实际可见范围。原步骤历史保留，未扩大查询方或重发命令。
2026-12-22 [第 1284 批](../data-space-retirement-ledger.md#appworks-connections-1284)（03、04，本地复核，合并回归通过）。桌面与移动沿用本人原查询，分别核普通流转、汇合及明确的退回目标。决定并发胜者、原申请与接收关系另验。

## 验收标准

**决定与双方查证。** [普通审批的实例换绑反例](03-07-02-workflow-approval.md#验收标准)已在本地复现。接收前分别验证四个动作派发前拒绝、丢回执后不展示错误后继、恢复可读只复核原次。审批服务方仍须提供普通分支同一步并发只有一次有效的裁决及原请求证据，接收人按本人入口核后继与原业务，结束分支证据不可替代。

2026-12-27 [第 1311 批](../data-space-retirement-ledger.md#appworks-handoff-1311)（主仓 main，合并验收通过）。已办、传阅和详情按步骤外键独立查实例，原证据失效立即撤销交接。普通分支同人并发和双方实服消费另验。

2026-12-27 [第 1310 批](../data-space-retirement-ledger.md#appworks-handoff-1310)（主仓 main，合并验收通过）。从本人待办和原步骤回到实例核模型、业务行，再按步骤状态和执行人区分抢签、退回与驳回。非终点并发和双方独立消费另验。

2026-12-27 [第 1309 批](../data-space-retirement-ledger.md#appworks-handoff-1309)（主仓 main，四包 54 项、五组跨层、全仓门禁及根测试 21,272 项通过）。03 本人回执及未知命令可重查执行人，04 双方查证核原业务行和后继。非结束节点的并发唯一裁决、申请人和下游签收仍未证。

2026-12-27 [第 1308 批](../data-space-retirement-ledger.md#appworks-handoff-1308)（主仓 main，七组跨层通过，根全量一项超时后原文件 48 项复验通过）。按计划文件名核原 20 项，限一个合并批。03 后继可独立查。 04 交接可查后继。逐项列明实际接收路径和未核条件。

2026-12-27 [第 1307 批](../data-space-retirement-ledger.md#appworks-handoff-1307)（主仓 main，本地合并验收通过，实服另验）。按计划文件名核原 22 项，限一个合并批。03 后继按人已分列。 04 交接状态已核。逐项列明实际接收路径和未核条件。

2026-12-27 [第 1306 批](../data-space-retirement-ledger.md#appworks-handoff-1306)（主仓 main，原编号合并验收通过）。按计划文件名核余下 22 项，限一个合并批。03 后继按人已分列。 04 交接状态已核。逐项列明实际接收路径和未核条件。

2026-12-27 [第 1304 批](../data-space-retirement-ledger.md#appworks-scope-1304)（主仓 main，本地合并验收通过）。按计划文件名核原 23 项，限一个合并批。03 按人核对已接。 04 恢复连线已接。逐项列明实际接收路径和未核条件。

2026-12-27 [第 1302 批](../data-space-retirement-ledger.md#appworks-local-integration-1302)（03，本地子步骤已验）。与领码先行合验。仅调整六个 Flow 写入动作和宿主回执，保留原步骤核对。异常载荷、错误响应和重复提交均覆盖。

桌面与移动同时办理原申请。只有一次决定可生效。申请人和后继人独立回查，另一人不得把该决定记为自己提交成功。

先核必需表单缺回调、取消、保存未确认三种情况，均不得派发审批。审批已确认但页面回调失败时只恢复页面。审批服务方提供原命令与步骤的对应依据后，再复核本人命令、竞争者决定和后继办理。流程结束不能代签企业开通。

## 异常与恢复

前置保存未确认时不提交决定。竞争失败查正式结果，超时只核原次，保持流程真实状态。
