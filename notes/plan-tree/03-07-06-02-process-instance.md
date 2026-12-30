# 03-07-06-02 推进流程实例

[03-07-06 业务流程包](03-07-06-capability-process.md) · [合同与依赖](03-07-06-capability-process.md#责任与前置) · [节点标准](../../docs/architecture/appworks-project-planning/README.md#节点格式)

[工作内容](#工作内容) · [现状与建设计划](#现状与建设计划) · [验收标准](#验收标准)

## 目标与边界

实现步骤命中、原实例状态读取及后继交接。下一步接收原对象和获准办理范围。

## 责任与前置

**流程设计负责人** 牵头。流程版本、原事项与条件。先按上级合同核对依赖和适用版本。只交付应用明确选用的部分。

## 工作内容

| 编号 | 功能 | 输入 | 办理 | 输出与接收方 | 失败判定 |
| --- | --- | --- | --- | --- | --- |
| 03-07-06-02-01 <a id="03-07-06-02-01"></a> | 定义流程 | 版本、步骤、连线和变量 | 核条件、映射、合并输入和后继约束 | 执行方取得可用定义与版本 | 测试版本被默认上线 |
| 03-07-06-02-02 <a id="03-07-06-02-02"></a> | 核触发并启动 | 原事件、输入与适用定义 | 区分测试与正式触发，保留原实例和步骤键 | 监控人按原次查询 | 受理等同全部执行完毕 |
| 03-07-06-02-03 <a id="03-07-06-02-03"></a> | 步骤与人员交接 | 步骤输出、分支条件和人员办理要求 | 核实际命中、输出及人工步骤的业务引用 | 审批包或后继节点收到原对象及范围 | 以审批页面状态代替流程裁决 |
| 03-07-06-02-04 <a id="03-07-06-02-04"></a> | 结束和退役 | 原定义、运行实例及依赖 | 区分完成、异常、未决及历史，核停用范围 | 应用核后继影响和保留记录 | 删除定义抹掉在途任务 |

## 交付与接收

实现分工见[当前实现与差距](../../docs/architecture/code-map/README.md#project-p16)。先由本项目验证同一流程的试运行和正式执行，再由[03-07 批量、流程与外部能力选配](03-07-business-options.md)接收。核对实际调用的版本、输入、结果及下游使用。

### 现状与建设计划

2026-12-30 [第 1356 批](../data-space-retirement-ledger.md#appworks-process-1356)（工作包 10，03-07-06-02-02 至 04，一个合并批，跨层通过，全量一项超时后原文件补验通过）。原行只有正式实例号时，按实例及原定义核历史起点和步骤。原事件变化不串次，起点不唯一、实例改绑或撤权中止。原实例可重开不代表已阻止新启动。

2026-12-30 [第 1352 批](../data-space-retirement-ledger.md#appworks-process-1352)（工作包 10、16，限一个合并批，本地验证通过）。03-07-06-02-02 至 04 从每次可信查询补入同一实例的执行键。取消、并行复核与换键不放行，原键状态全部成功后才允许单独确认下一事件。03-07-07-02-03 至 04 对应的审批复核见[同批办理记录](03-07-07-02-decision-tracking.md#现状与建设计划)。

2026-12-30 [第 1347 批](../data-space-retirement-ledger.md#appworks-flow-1347)（工作包 10，03-07-06-02-02、03、04，本地合并验收通过）。同步返回早于节点记录时，新事件先核前次原值、实例及已见步骤，确认全部成功后再单独确认。已见步骤消失或被替换、前次失联、原定义变化均不得续发。人工交接、实际运行版本和并发停发保留原验收条件。

2026-12-29 [第 1341 批](../data-space-retirement-ledger.md#appworks-workflow-1341)（03-07-06-02-02、03、04，本地合并验收通过）。同一行的旧事件不重发，前次已确认且成功对齐后可按新事件另行确认。后继接收人按步骤执行号查同一实例的起点、原行与事件。保存前后核可见运行总数和首页键，变化时只读重查。实际版本、人工签收和并发停发须分别复验。

2026-12-28 [第 1329 批](../data-space-retirement-ledger.md#appworks-workflow-1329)（03-07-06-02-02、03，本地合并验收通过）。工作包 10 由原行保留的起始执行号回查当时的事件。步骤视图逐行标明历史或当前，未读全、重复或引用变化时拒绝交付。只读复核不重发。

2026-12-28 [第 1321 批](../data-space-retirement-ledger.md#appworks-workflow-1321)（03-07-06-02-02、03，合并验收通过，根全量首次有一项超时）。手动运行可声明原事件，按原行与唯一可见起点核正式实例及逐步输入输出摘要。记录迟到可独立重开。原回执与事件命中分开交付，禁止重发。实际执行版本、自动触发关联与人工签收仍需按原次核对。

2026-12-28 [第 1315 批](../data-space-retirement-ledger.md#appworks-event-1315)（主仓 main，合并验收通过）。工作包 10，一个合并批。本人从已发布业务页按原事件或起始执行号核对同一实例，跨层流程包 10 项、主项目 149 项通过。错行、重复、撤权和记录变化均拒绝交付。保留 02 的实际版本与 03 的人工接收条件。

共同交付还涉及[spark-approval](00-appworks-plan.md#package-spark-approval)。[spark-process](00-appworks-plan.md#package-spark-process)负责技术工作流连线及输入路径校验，统一技术工作流和审批图的布局校验。专题页面与宿主适配承担领域规则，[spark-data](00-appworks-plan.md#package-spark-data)提供数据执行基础。首建先核正式规则，按新增确认领码，回写后交设计。流程定义、正式触发和人工步骤分开验。 [判断口径](00-appworks-plan.md#从现有包查建设计划)

| 交付项 | 已有功能与源码 | 优先动作 | 缺口或未证条件 | 建设与接收 |
| --- | --- | --- | --- | --- |
| [03-07-06-02-01](#03-07-06-02-01) 定义流程 | 已按原目录创建停用的第 1 版。先核应用、规则、物理表和主键，再按新增回执领码，只写回本人分配的 workflow_key。按原键复读后独立打开设计。丢回执只查原次，重开只能补写已有原号，未赋码不得启用或正式运行。[allocation.ts 101](../../packages/spark-numbering/src/allocation.ts#L101)、[definition.ts 24](../../packages/spark-process/src/definition.ts#L24)、[creation.ts 332](../../src/platform-adapters/resources/structured-config/workflow-definition/creation.ts#L332)、[workflow-definition-page.vue 142](../../src/views/features/data-platform/structured-config/workflow-definition/ui/workflow-definition-page.vue#L142)、[formal-topic-pages.test.ts 1361](../../tests/runtime/page/structured-config/catalog/formal-topic-pages.test.ts#L1361)、[formal-topic-pages.test.ts 1421](../../tests/runtime/page/structured-config/catalog/formal-topic-pages.test.ts#L1421) | 验证复用 | 本地已接通。实服另验执行域内规则与登记、本人写权限、原分配和重开。实际触发和实例关联分别按 02 至 04 验收。 | 按停用初版和本人唯一分配回写，重开交设计。实际触发另核版本和实例。 |
| [03-07-06-02-02](#03-07-06-02-02) 核触发并启动 | 正式运行按业务主键发起。完整候选最多 20 条，按起点物理事件列核原行。同步返回后若记录迟到，先查前次事件，首次可见时就保留实例和起始执行。同列新事件仅在原实例及已见步骤都成功后单独确认。失联、重复、权限失败或原键改变均不重发。独立重开可按原事件、起始执行或业务行保存的正式实例号定位。当次事件从起始输入提取，成功时比对同序输出，历史不覆盖当前值。[formal-topic-pages.test.ts 318](../../tests/runtime/page/structured-config/catalog/formal-topic-pages.test.ts#L318)、[business-file-host.ts 146](../../src/platform-adapters/resources/shared/business-file-host.ts#L146)、[instance.ts 154](../../src/platform-adapters/resources/structured-config/workflow-definition/instance.ts#L154)、[business-run.ts 301](../../src/platform-adapters/resources/structured-config/workflow-definition/business-run.ts#L301)、[instance.ts 221](../../packages/spark-process/src/instance.ts#L221)、[public-definition-imports.test.ts 234](../../tests/scripts/public-definition-imports.test.ts#L234)、[run.ts 91](../../packages/spark-process/src/run.ts#L91)、[business-run.ts 163](../../src/platform-adapters/resources/structured-config/workflow-definition/business-run.ts#L163)、[business-run.ts 276](../../src/platform-adapters/resources/structured-config/workflow-definition/business-run.ts#L276)、[instance.ts 201](../../src/platform-adapters/resources/structured-config/workflow-definition/instance.ts#L201)、[formal-topic-pages.test.ts 148](../../tests/runtime/page/structured-config/catalog/formal-topic-pages.test.ts#L148)、[record-sources.ts 35](../../src/platform-adapters/resources/shared/record-sources.ts#L35)、[instance.ts 104](../../src/platform-adapters/resources/structured-config/workflow-definition/instance.ts#L104)、[instance.ts 210](../../src/platform-adapters/resources/structured-config/workflow-definition/instance.ts#L210)、[instance.ts 199](../../packages/spark-process/src/instance.ts#L199)、[instance.ts 219](../../packages/spark-process/src/instance.ts#L219)、[business-file-host.ts 164](../../src/platform-adapters/resources/shared/business-file-host.ts#L164)、[formal-topic-pages.test.ts 319](../../tests/runtime/page/structured-config/catalog/formal-topic-pages.test.ts#L319)、[business-file-host.ts 155](../../src/platform-adapters/resources/shared/business-file-host.ts#L155)、[formal-topic-pages.test.ts 222](../../tests/runtime/page/structured-config/catalog/formal-topic-pages.test.ts#L222)、[run-sequence.ts 101](../../packages/spark-process/src/run-sequence.ts#L101)、[instance.ts 231](../../src/platform-adapters/resources/structured-config/workflow-definition/instance.ts#L231)、[public-definition-imports.test.ts 211](../../tests/scripts/public-definition-imports.test.ts#L211)、[formal-topic-pages.test.ts 242](../../tests/runtime/page/structured-config/catalog/formal-topic-pages.test.ts#L242)、[run-sequence.ts 116](../../packages/spark-process/src/run-sequence.ts#L116)、[workflow-graph.test.ts 255](../../packages/spark-process/src/tests/workflow-graph.test.ts#L255) | 补齐功能 | 手动与表触发仍须查原请求受理和实际版本。参考定时任务调用试跑，须另查部署调度路径及持久记录，不能将试跑作为正式实例。 | 监控人用原事件定位实例，重开核节点和运行状态，断线后不得再次触发 |
| [03-07-06-02-03](#03-07-06-02-03) 步骤与人员交接 | 复核中迟到的步骤也纳入原次，调序保留执行与节点，缺行、改挂或换键不认领。发布按钮声明 lookup=instance 和 instanceField 后，按原实例及唯一起点向步骤视图交付可见的逐步状态、输入来源和输出同键情况。lookup=step 只交付该次后继。两种查询共用起点复核，不交付事件值与业务正文。[formal-topic-pages.test.ts 357](../../tests/runtime/page/structured-config/catalog/formal-topic-pages.test.ts#L357)、[instance.ts 154](../../src/platform-adapters/resources/structured-config/workflow-definition/instance.ts#L154)、[workflow-graph.test.ts 154](../../packages/spark-process/src/tests/workflow-graph.test.ts#L154)、[business-run.ts 318](../../src/platform-adapters/resources/structured-config/workflow-definition/business-run.ts#L318)、[business-run.ts 276](../../src/platform-adapters/resources/structured-config/workflow-definition/business-run.ts#L276)、[instance.ts 324](../../packages/spark-process/src/instance.ts#L324)、[instance.ts 62](../../src/platform-adapters/resources/structured-config/workflow-definition/instance.ts#L62)、[formal-topic-pages.test.ts 148](../../tests/runtime/page/structured-config/catalog/formal-topic-pages.test.ts#L148)、[workflow-graph.test.ts 147](../../packages/spark-process/src/tests/workflow-graph.test.ts#L147)、[business-file.fixture.ts 93](../../tests/runtime/page/runtime/business-file.fixture.ts#L93)、[instance.ts 354](../../packages/spark-process/src/instance.ts#L354)、[instance.ts 176](../../src/platform-adapters/resources/structured-config/workflow-definition/instance.ts#L176)、[business-run.ts 302](../../src/platform-adapters/resources/structured-config/workflow-definition/business-run.ts#L302)、[run-sequence.ts 83](../../packages/spark-process/src/run-sequence.ts#L83)、[workflow-graph.test.ts 227](../../packages/spark-process/src/tests/workflow-graph.test.ts#L227)、[formal-topic-pages.test.ts 235](../../tests/runtime/page/structured-config/catalog/formal-topic-pages.test.ts#L235)、[workflow-graph.test.ts 255](../../packages/spark-process/src/tests/workflow-graph.test.ts#L255)、[formal-topic-pages.test.ts 242](../../tests/runtime/page/structured-config/catalog/formal-topic-pages.test.ts#L242) | 核定合同 | 参考引擎的共享输入不能证明实际分支，技术节点不记录人工签收。须按实际连线裁决和任务原键，由后继接收人独立核收件、办理和业务消费。 | 按正式合同关联人工步骤、业务对象与输出，下一人按原键接收 |
| [03-07-06-02-04](#03-07-06-02-04) 结束和退役 | 每次核验都保留新增步骤，取消或并行复核不放行失配的新事件。保存前后按原定义查 READY 和 RUNNING，复核可见总数及首页键。查到变化时只读重核。重开历史从当前原行绑定查原实例，不能按当前定义版本推定历史版本、停止新触发或删除记录。定时同步另核启用状态和表达式。[workflow-graph.test.ts 154](../../packages/spark-process/src/tests/workflow-graph.test.ts#L154)、[instance.ts 154](../../src/platform-adapters/resources/structured-config/workflow-definition/instance.ts#L154)、[instance.ts 275](../../src/platform-adapters/resources/structured-config/workflow-definition/instance.ts#L275)、[formal-topic-pages.test.ts 318](../../tests/runtime/page/structured-config/catalog/formal-topic-pages.test.ts#L318)、[instance.ts 305](../../src/platform-adapters/resources/structured-config/workflow-definition/instance.ts#L305)、[resource.ts 83](../../src/platform-adapters/resources/structured-config/workflow-definition/resource.ts#L83)、[workflow-definition-page.vue 377](../../src/views/features/data-platform/structured-config/workflow-definition/ui/workflow-definition-page.vue#L377)、[formal-topic-pages.test.ts 1222](../../tests/runtime/page/structured-config/catalog/formal-topic-pages.test.ts#L1222)、[instance.ts 381](../../packages/spark-process/src/instance.ts#L381)、[instance.ts 303](../../src/platform-adapters/resources/structured-config/workflow-definition/instance.ts#L303)、[formal-topic-pages.test.ts 1207](../../tests/runtime/page/structured-config/catalog/formal-topic-pages.test.ts#L1207)、[run-sequence.ts 116](../../packages/spark-process/src/run-sequence.ts#L116)、[workflow-graph.test.ts 227](../../packages/spark-process/src/tests/workflow-graph.test.ts#L227)、[formal-topic-pages.test.ts 235](../../tests/runtime/page/structured-config/catalog/formal-topic-pages.test.ts#L235)、[workflow-graph.test.ts 255](../../packages/spark-process/src/tests/workflow-graph.test.ts#L255)、[run-sequence.ts 120](../../packages/spark-process/src/run-sequence.ts#L120)、[formal-topic-pages.test.ts 242](../../tests/runtime/page/structured-config/catalog/formal-topic-pages.test.ts#L242) | 核定合同 | 按原版本取得停止新触发与并发启动的正式裁决，核定时任务和历史保留。两次查无在途记录不能证明期间无启动，不据此删除。 | 有未结步骤时拒绝破坏性变更，退役后由后继方核历史 |

2026-12-20 [第 1247 批](../data-space-retirement-ledger.md#appworks-capabilities-1247)（03-07-06-02-01）。独立建立 spark-process，校验技术工作流及审批图的结构和坐标。一次自动排版只解析及序列化各一次，未知原文成员保留。排版和删除都拒绝重复补丁或原生键类型冲突，避免字符串键误删同名数字图项。

第 1006 批（03-07-06-02-04，原次目录核对与连续编辑）。[保存确认](../../src/views/features/data-platform/structured-config/workflow-definition/ui/workflow-definition-page.vue#L268)后，按原视图、定义键和当次可读字段[固定已确认的值](../../src/platform-adapters/resources/structured-config/workflow-definition/resource.ts#L102)。再读目录时编辑基线和目录都须与该次确认相符。取消后续草稿可重建等值行，不能把两端同步变成的另一版本认作原次结果。目录待核时普通关闭及换页受阻，用户可重读，或在没有未提交修改和未知保存时明确结束核对并关闭，页面保留未核实提示。[同一窗口复测](../../tests/runtime/page/structured-config/catalog/formal-topic-pages.test.ts#L946)覆盖取消、原行变化、路由与关闭、重读零重发和下一版本单独提交。尚不能据此认定调度已采用新版本。

第 1005 批（03-07-06-02-04，数据工作流定义状态与版本）。[编辑页](../../src/views/features/data-platform/structured-config/workflow-definition/ui/workflow-definition-page.vue#L288)变更状态或版本时，[保存前检查](../../src/platform-adapters/resources/structured-config/workflow-definition/resource.ts#L40)先核原查询、目标与草稿，再用同场景独立视图重读状态字典和原定义。按选择器的字符串值唯一匹配状态，核原键、原生值、标签，核定义版本、触发配置及其余编辑字段、当前行和实际修改字段权限。查不全、不可读、冲突或草稿已变时保留编辑且不下发保存。取消后重建的行以有效原查询与独立读取核实。[页面用例](../../tests/runtime/page/structured-config/catalog/formal-topic-pages.test.ts#L946)覆盖同码、换键、改名、隐藏、状态与版本冲突、触发变更及恢复后只提交一次。未知结果只核原次，确认后重读目录不重发。目录保存与调度生效分开取证，服务端并发条件、实际启停、在途处置及历史留存仍待 F。

第 1004 批（03-07-06-02-04，实例状态与历史）。[监控列表](../../src/views/features/system/flow-monitor/ui/tool/rule.json#L5)和[运行详情](../../src/views/features/workflow/flow-runtime/detail/ui/tool/rule.json#L72)分别绑定[原实例状态和办理人员](../../config/pages/system/flow-monitor/pagedata.json#L30)，按各自读取权限展示。状态只取 Dict_state 的 val 与 txt，删除状态码 1 推断结束、名单缺失推断无人的计算列。非空状态未匹配或同类型同值有多个可见候选时显示“状态待核实”。空值、不可读字段不推断业务结论。[标准选项标签](../../packages/spark-component/src/components/fields/options/option-normalization.ts#L83)仅对原生引用要求唯一匹配，已序列化选项保留文本匹配。

[监控反例](../../tests/runtime/application/flow-monitor/flow-monitor-page.test.ts#L162)和[详情挂载](../../tests/runtime/page/structured-config/workflow/flow-run-detail/bus-flow-detail-page-mount.test.ts#L475)核对字典、人员、未匹配和字段隐藏，[组件反例](../../packages/spark-component/src/tests/runtime/field-display-fallback.test.ts#L55)覆盖数字零、否、文本及重复值顺序。监控页按权限分页，只能证明本次可见实例，不能据空页或已结束状态认定技术工作流无在途执行。定义里的删除触发选项描述源表操作。技术工作流整体删除仍待正式引用、原定义版本、在途校验、并发条件及历史保留和退役后独立回读，不能借人员流程模型或 Agent 工作流的删除入口执行。

第 1003 批（03-07-06-02-03，流程设计与运行图交接）。[正式模型、节点和连线](../../src/platform-adapters/resources/system/workflow/manage/flow-design-runtime.ts#L85)各自读取后即捕获查询，布局文件读取期间重查也不得与旧结果拼图。运行图交付前[复核本次全部查询](../../src/platform-adapters/resources/system/workflow/manage/flow-run-detail/flow-run-detail-runtime.ts#L129)，交付后任一来源重查或释放均撤下旧图。[办理页关闭弹窗](../../src/views/features/workflow/flow-runtime/run-page/ui/use-flow-run-page.ts#L503)使原次读取失效，允许立即重开。迟到结果不得推进后续设计查询或改变新弹窗的错误、加载状态和内容。

[设计来源重查](../../tests/runtime/page/structured-config/workflow/flow-run-detail/flow-run-detail-runtime.test.ts#L160)覆盖四种视图和文件加载中重查节点。[节点与连线明细](../../tests/runtime/page/structured-config/workflow/flow-run-detail/bus-flow-detail-page-mount.test.ts#L375)随旧图关闭，原步骤仍须独立验证。[关闭后重开](../../tests/runtime/page/structured-config/workflow/flow-run-page/flow-run-page-mount.test.ts#L1235)分别延迟原次成功与失败，只由新弹窗发起设计读取。此处证明前端显示属于同一批查询，流程定义发布版本及实际命中仍需服务方提供原实例记录。

第 1002 批（03-07-06-02-03，流程图有效期）。已开图依赖的[步骤和待办查询](../../src/platform-adapters/resources/system/workflow/manage/flow-run-detail/flow-run-detail-runtime.ts#L213)任一重查、切域或释放时，[详情页](../../src/views/features/workflow/flow-runtime/detail/ui/use-flow-run-detail-page.ts#L205)撤下旧图并关闭节点和连线弹窗，[桌面与移动办理页](../../src/views/features/workflow/flow-runtime/run-page/ui/use-flow-run-page.ts#L493)提示重新读取。相同实例和行键不能延长原查询的有效期。指定步骤的办理入口独立跟踪原步骤。仅待办重查不撤销原步骤定位，随后步骤重查仍须撤下旧入口。办理资格另取本人本次待办。

[订阅前后与解除](../../tests/runtime/page/structured-config/workflow/flow-run-detail/flow-run-detail-runtime.test.ts#L146)核对原次查询，[打开节点后连续重查](../../tests/runtime/page/structured-config/workflow/flow-run-detail/bus-flow-detail-page-mount.test.ts#L375)验证图与入口各自失效，[关闭重开](../../tests/runtime/page/structured-config/workflow/flow-run-page/flow-run-page-mount.test.ts#L1211)验证新查询恢复流程图。未发起办理写入，未据界面状态判定实际运行终态。

第 1001 批（03-07-06-02-03，节点和连线钻取）。[步骤明细表](../../src/views/features/workflow/flow-runtime/detail/ui/flow-run-detail-step-table.vue#L67)在派生视图每次加载后复核原查询，包含表头排序。沿用正式视图查询和字段权限。[结果核对](../../src/platform-adapters/resources/system/workflow/manage/flow-run-detail/flow-run-detail-runtime.ts#L244)要求同表、同实例、完整结果和唯一原步骤键，逐行核模型、步骤类型、所选接收端与发送端。默认只收状态 0 或 1，显示作废仍须符合原查询范围。任一行错源或关键字段不可核，撤下整张派生表并提示，保留原查询。

[漏筛反例](../../tests/runtime/page/structured-config/workflow/flow-run-detail/flow-run-detail-step-table.test.ts#L162)覆盖同键换实例、模型、未知步骤、错端点、作废、不可读、类型及排序重查。[普通字段隐藏](../../tests/runtime/page/structured-config/workflow/flow-run-detail/flow-run-detail-step-table.test.ts#L83)继续使用标准表格权限，[迟到结果](../../tests/runtime/page/structured-config/workflow/flow-run-detail/flow-run-detail-step-table.test.ts#L137)不撤下新表。详情显示不证明原执行实际命中或授予办理权限。

第 1000 批（03-07-06-02-03，人员办理详情）。[原步骤入口](../../src/platform-adapters/resources/system/workflow/manage/flow-run-detail/flow-run-detail-runtime.ts#L113)捕获实例、步骤键及返回的流程模型字段。FlowID 和 WFMID 至少提供一个，已提供的均须可读且与目标模型一致。[节点徽标](../../src/platform-adapters/resources/system/workflow/manage/flow-run-detail/flow-run-detail-runtime.ts#L167)按本次完整历史中的唯一步骤键核对接收节点。当前实例待办的 FlowID、StepID、NodeID 及返回的 WFOBJID 必须与原记录一致。其他实例的待办不参与投影。

[冲突与遮蔽](../../tests/runtime/page/structured-config/workflow/flow-run-detail/flow-run-detail-runtime.test.ts#L94)不得产生错误徽标，[模型冲突或原行改变](../../tests/runtime/page/structured-config/workflow/flow-run-detail/flow-run-detail-runtime.test.ts#L106)不得沿用该步骤入口。[同一步骤的多个接收人](../../tests/runtime/page/structured-config/workflow/flow-run-detail/flow-run-detail-runtime.test.ts#L124)保留各自待办。桌面与移动[办理页打开流程图](../../tests/runtime/page/structured-config/workflow/flow-run-page/flow-run-page-mount.test.ts#L374)仍使用正式连线端点。显示待办不授予办理权，审批入口仍须独立查询当前人的待办。本批只核人员流程一侧。技术工作流到人员步骤的实例关联和获准范围仍待服务方按原键证明。

第 999 批（03-07-06-02-03）。整流试跑在派发前[捕获正式起点和连线](../../src/platform-adapters/resources/structured-config/workflow-definition/execution/execution-context.ts#L289)，只在本次命令内使用。[核对后继回执](../../packages/spark-process/src/workflow-receipts.ts#L37)时，从起点只沿两端都有回执的连线查找。已返回的步骤无法从起点到达时，[提示回执不完整](../../src/views/features/data-platform/structured-config/workflow-definition/design/ui/workflow-execution-panel.vue#L32)，保留原结果。明确失败仍为失败。可达只表示存在连续的回执路径，实际命中和人工办理范围须另证。

[起点和终点之间缺唯一中间步骤](../../tests/runtime/page/structured-config/workflow/trigger/workflow-execution-runtime.test.ts#L352)标为部分返回。另有直达连线、回执乱序或仅返回条件前的起点时，保留条件待核实。[图捕获](../../tests/runtime/page/structured-config/workflow/source/workflow-query-model-create.test.ts#L474)同时核连线和必经节点，[重新挂载](../../tests/runtime/page/structured-config/workflow/workflow-design.graph-and-execution.test.ts#L560)仍读原命令且不重发。未把流程测试命令号或节点名当作人员审批步骤键。

第 998 批（03-07-06-02-03）。[合并连接条件](../../src/platform-adapters/resources/structured-config/workflow-definition/fields/merge-inputs.ts#L102)沿用编辑器的当前来源和父链。左侧只取本来源字段，兼容无前缀字段。右侧表字段及带来源参数须在本来源或祖先中解析，普通参数仅验名称。根输入不保留隐藏条件。即使[没有输出目录](../../src/platform-adapters/resources/structured-config/workflow-definition/fields/merge-inputs.ts#L277)，保存仍核连接类型、嵌套条件和引用。[移除输入](../../src/platform-adapters/resources/structured-config/workflow-definition/fields/merge-inputs.ts#L343)先核保留子树，文本条件也不得悬空。

[配置反例](../../tests/runtime/page/structured-config/workflow/fields-output/workflow-merge-inputs.test.ts#L225)覆盖同名错源、兄弟来源和无效表达式，[删除反例](../../tests/runtime/page/structured-config/workflow/fields-output/workflow-merge-inputs.test.ts#L187)核原稿不变。[单节点试跑](../../tests/runtime/page/structured-config/workflow/trigger/workflow-execution-runtime.test.ts#L320)逐行要求连接所用字段，即使未选为输出，显式零值或空值仍保留。前端不执行连接。实服的实际分支、合并结果与后继消费仍需原实例及步骤回读。

第 997 批（03-07-06-02-01、03-07-06-02-03）。[合并单节点输入](../../src/platform-adapters/resources/structured-config/workflow-definition/execution/execution-inputs.ts#L85)只取[正式映射的来源及字段键](../../src/platform-adapters/resources/structured-config/workflow-definition/fields/merge-inputs.ts#L240)，不同来源可用同一字段键。试跑与输出生成共用[来源和输出配置核对](../../src/platform-adapters/resources/structured-config/workflow-definition/fields/merge-inputs.ts#L193)，按原字段身份、名称、类型和输出标记核来源。已有输出配置须与映射一致。[单节点逐行检查](../../src/platform-adapters/resources/structured-config/workflow-definition/fields/merge-inputs.ts#L251)用来源字段名取值，保留显式空数组、零值和空值。缺少来源、缺选中字段或夹带映射外字段均不派发。[整流试跑](../../src/platform-adapters/resources/structured-config/workflow-definition/execution/execution-context.ts#L173)只复核定义，中间记录由服务产生。

[失效映射](../../tests/runtime/page/structured-config/workflow/trigger/workflow-execution-runtime.test.ts#L284)分别测试单节点及全流程。[原行修正](../../tests/runtime/page/structured-config/workflow/trigger/workflow-execution-runtime.test.ts#L296)和整流对照只发各自输入。配置校验不证明合并步骤实际命中、结果已发布或人员已接收。流程服务方仍需按原实例与步骤键提供实际分支、输出和人工步骤的业务引用及范围，后继按同一对象独立回读。

第 996 批（03-07-06-02-02）。工作流试跑以[装配时的会话标识和请求头](../../src/platform-adapters/resources/structured-config/workflow-definition/execution/workflow-execution-resource.ts#L73)固定运行企业与应用。[面板重开、准备](../../src/platform-adapters/resources/structured-config/workflow-definition/execution/runtime-bindings.ts#L105)、[派发前与接收时](../../src/platform-adapters/resources/structured-config/workflow-definition/execution/workflow-execution-resource.ts#L134)共用原命令守卫。企业或应用缺失、头名称重复、访问租户或文件目录标识与运行租户不一致时[拒绝执行](../../src/platform-adapters/resources/structured-config/workflow-definition/execution/workflow-execution-resource.ts#L105)。请求只使用装配时保留的原域头，不借应用创建企业身份。

[两家企业同应用、同流程和节点](../../tests/runtime/page/structured-config/workflow/trigger/workflow-execution-resource.test.ts#L205)在各自视图接收不同输出。[同一会话标识下换头](../../tests/runtime/page/structured-config/workflow/trigger/workflow-execution-runtime.test.ts#L208)或[异步准备时切企业](../../tests/runtime/page/structured-config/workflow/trigger/workflow-execution-runtime.test.ts#L248)均未派发。[请求发出后切企业](../../tests/runtime/page/structured-config/workflow/trigger/workflow-execution-runtime.test.ts#L230)不接纳迟到成功，原命令保留未知，回原域核验不重发。此处只证明前端命令隔离。正式触发和人员步骤仍须服务方按原执行键提供跨企业独立回读与下一人接收证据。

第 995 批（03-07-06-02-01、03-07-06-02-02）。沿现有设计器与原命令视图实施。[打开和重挂](../../src/platform-adapters/resources/structured-config/workflow-definition/execution/runtime-bindings.ts#L149)复用[原声明核对](../../src/platform-adapters/resources/structured-config/workflow-definition/execution/runtime-bindings.ts#L61)，[保存准备](../../src/platform-adapters/resources/structured-config/workflow-definition/execution/runtime-bindings.ts#L95)刷新正式定义后按同一声明核实际提交的输入。[单节点](../../src/platform-adapters/resources/structured-config/workflow-definition/execution/execution-inputs.ts#L105)只接受声明过的祖先节点及各自发布的字段，全流程只接受开始参数。逐行检查字段名，保留缺项、零、否、空串和显式空值。具体操作所需的值仍由相应节点核验。无声明时沿用空启动数组。

[命令视图反例](../../tests/runtime/page/structured-config/workflow/trigger/workflow-execution-runtime.test.ts#L179)覆盖额外来源、单节点及全流程第二行夹带字段、未声明启动行。四种情况均未发执行请求，原行仍可编辑，改正后按原编号保存，各派发一次。试跑回执与[分支待证](03-07-02-workflow-approval.md#03-07-02-02)分别接收。尚未创建独立物理包。正式触发、原执行键查询、版本、实际命中、人工步骤和后继实例关联仍需服务方提供合同及原次样本。

2026-12-21 [第 1267 批](../data-space-retirement-ledger.md#appworks-workflow-links-1267)（03-07-06-02-01，本地已验）。[流程包](../../packages/spark-process/src/workflow-graph.ts)统一有向端点和循环路径核对。原输入目录遇不同键重复登记同一对端点时清空并拒绝采用，修正后可恢复。保留汇合、删除投影、条件支路、原查询和权限检查。正式执行结果与新建领号分别待服务证明。

2026-12-22 [第 1280 批](../data-space-retirement-ledger.md#appworks-partial-1280)（03-07-06-02-02、03、04，本地定向已验，合并结果见台账）。将试跑回执路径判定收进流程包，原命令按键展示缺少的必经节点、回执路径未接通的节点和数量待核项。条件是否命中仍由执行服务裁决。对照乱序、汇合、条件跳过、单节点、重开与未知不重跑。

2026-12-22 [第 1283 批](../data-space-retirement-ledger.md#appworks-delivery-1283)（本地复核）。01 至 04 保留部分接通。建行与领码顺序、正式事件到实例、实际命中分支与人工接收、在途实例与停用规则分别核。审批查图只证明已查转交关系。

2026-12-23 [第 1301 批](../data-space-retirement-ledger.md#appworks-formal-source-1301)（02 至 04，共用正式读取）。[instance.ts 33](../../src/platform-adapters/resources/structured-config/workflow-definition/instance.ts#L33) 对同一实例两次查验的来源登记作比对，字段更换、同键换表或换库，即使状态相同也不交付节点摘要。节点表按自己的登记读，允许与实例表不同库。覆盖 [formal-topic-pages.test.ts 742](../../tests/runtime/page/structured-config/catalog/formal-topic-pages.test.ts#L742)。真实触发到实例键、后继人接收与在途退役须按各自业务核验。

2026-12-22 [第 1285 批](../data-space-retirement-ledger.md#appworks-integration-1285)（01、02、03、04，本地复核）。按当前定义和已知实例键核本人可见的节点执行状态。包 5 项、主项目 74 项通过。尚不能从同步业务结果恢复启动实例键。
2026-12-22 [第 1284 批](../data-space-retirement-ledger.md#appworks-connections-1284)（01、02、03、04，本地复核，合并回归通过）。人工交接可按原步骤查汇合及退回。试跑输出不证明正式触发或后继接收，建行领码和在途退役仍须业务裁决。

## 验收标准

2026-12-27 [第 1311 批](../data-space-retirement-ledger.md#appworks-handoff-1311)（主仓 main，合并验收通过）。已发布动作可按正式启用版本发起同步运行。业务查询按事件和起始执行核实例。首建编码、实际分支、受理关联和并发停用待核。

2026-12-27 [第 1310 批](../data-space-retirement-ledger.md#appworks-handoff-1310)（主仓 main，合并验收通过）。用原事件键核起点输入、成功输出和同一实例各执行可见的共享输入。首建编码、异步触发共同键、人工任务和停用并发另查。

2026-12-27 [第 1309 批](../data-space-retirement-ledger.md#appworks-handoff-1309)（主仓 main，四包 54 项、五组跨层、全仓门禁及根测试 21,272 项通过）。02 以起始执行查正式实例、输入条数与全部步骤。01 定义首建仍缺同次赋码依据，02 上游事件与执行、03 人工任务交接和 04 并发停用仍未证。

2026-12-27 [第 1308 批](../data-space-retirement-ledger.md#appworks-handoff-1308)（主仓 main，七组跨层通过，根全量一项超时后原文件 48 项复验通过）。按计划文件名核原 20 项，限一个合并批。01 首建顺序待证。 02 运行目录已接。 03 可按实例查步骤。 04 在途与历史可核。逐项列明实际接收路径和未核条件。

2026-12-27 [第 1307 批](../data-space-retirement-ledger.md#appworks-handoff-1307)（主仓 main，本地合并验收通过，实服另验）。按计划文件名核原 22 项，限一个合并批。01 首建顺序待证。 02 实例终态已复核。 03 步骤矛盾已提示。 04 在途前后已核。逐项列明实际接收路径和未核条件。

2026-12-27 [第 1306 批](../data-space-retirement-ledger.md#appworks-handoff-1306)（主仓 main，原编号合并验收通过）。按计划文件名核余下 22 项，限一个合并批。01 首建顺序待证。 02 实例终态已复核。 03 步骤矛盾已提示。 04 在途前后已核。逐项列明实际接收路径和未核条件。

2026-12-27 [第 1304 批](../data-space-retirement-ledger.md#appworks-scope-1304)（主仓 main，本地合并验收通过）。按计划文件名核原 23 项，限一个合并批。01 首建顺序待证。 02 实例查询已接。 03 节点输出已接。 04 退役保护已接。逐项列明实际接收路径和未核条件。

2026-12-27 [第 1302 批](../data-space-retirement-ledger.md#appworks-local-integration-1302)（03、04，本地子步骤已验）。按执行行定位重试与失败，改状态和版本前核在途实例。见上表各项的实现、接收方与未证条件。

2026-12-22 [第 1282 批](../data-space-retirement-ledger.md#appworks-contracts-1282)（本地已验）。01、04。定义保存按原参数及派生输出核动作，不接受重复分项。复核已有步骤删除及监控。新建领码顺序和整份定义退役时的实例、历史处理仍待裁决。

2026-12-22 [第 1281 批](../data-space-retirement-ledger.md#appworks-joins-1281)（本地联验）。03。[审批包](../../packages/spark-approval/src/input/branches.ts#L45)将原命令所选节点与[本人可见后继](../../src/platform-adapters/resources/system/workflow/manage/flow-run-page/query/handling-readback.ts#L130)逐项对照。缺项、同节点多条和其他节点分别展示。身份不符、未读全、回读失败只重查，未重发命令。仍缺技术分支命中到人工任务的原键及接收方回读，不把关联记录当接收。

同一流程做单节点测试、全流程试跑和实际触发。核合并节点的输入输出、分支选择及人工步骤接收。

## 异常与恢复

步骤结果未知时冻结续转，按原实例查询。退役读取受影响引用和在途执行后再决定。

2026-12-27 [第 1312 批](../data-space-retirement-ledger.md#appworks-creation-1312)（主仓 main，合并验收通过）。按原有首建调用保留禁用初稿，核新行、本人领码、精确写回及独立重开，未赋码不得启用。
