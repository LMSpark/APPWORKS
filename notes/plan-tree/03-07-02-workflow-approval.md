# 03-07-02 流程与审批

[03-07 批量、流程与外部能力选配](03-07-business-options.md#需求与源码覆盖) · [功能依据](../../docs/architecture/appworks-project-planning/requirements-traceability.md#f-03-07-02)

## 目标与边界

选定流程版本、实例、当前环节和有权办理人，提交针对原事项的决定。下一环节核实际接收、对象状态与历史决定。

## 责任与前置

**流程业务负责人** 牵头。技术工作流与业务审批分别管理定义、执行、决定及异常，明确本次办理人和原业务对象。

## 工作内容

| 编号 | 功能 | 输入 | 办理 | 输出与接收方 | 失败判定 |
| --- | --- | --- | --- | --- | --- |
| 03-07-02-01 <a id="03-07-02-01"></a> | 技术工作流定义 | 节点图、触发条件与版本 | 验证连线、输入输出及正式保存 | 运行人取得适用定义 | 无效节点或旧定义被执行 |
| 03-07-02-02 <a id="03-07-02-02"></a> | 工作流触发与退役 | 生效定义、原请求和引用范围 | 区分测试、实际触发、在途实例和整流删除 | 运维人核实际运行与保留记录 | 仅按设计器试跑签收 |
| 03-07-02-03 <a id="03-07-02-03"></a> | 业务审批模型 | 表单、业务对象、办理条件 | 核绑定、分项保存及适用版本 | 发起人独立打开正确表单 | 表单键与实例键互换 |
| 03-07-02-04 <a id="03-07-02-04"></a> | 发起、办理与监控 | 原事项、本人资格、当前状态 | 核前置提交、并发裁决和后继步骤 | 后继人从真实入口接收原事项 | 要求保存的表单缺回调仍派发 |
| 03-07-02-05 <a id="03-07-02-05"></a> | 原办理恢复 | 原请求、回执和业务凭据 | 区分本人决定、他人决定和结果未知 | 接续人确认原次与后继状态 | 把其他人的成功记为本次成功 |

## 交付与接收

实现分工见[03-07-06 业务流程包](03-07-06-capability-process.md)、[03-07-07 审批办理包](03-07-07-capability-approval.md)。各项的正式要求、源码位置和待验条件按本表编号回查[上级的需求与源码覆盖](03-07-business-options.md#需求与源码覆盖)。

## 验收标准

第 951 批（03-07-02-04，业务参数与宿主身份）。[业务详情](../../src/views/features/workflow/flow-runtime/bus-detail/ui/bus-flow-detail-page.vue#L110)与[办理](../../src/views/features/workflow/flow-runtime/run-page/ui/use-flow-run-page.ts#L119)共用[宿主输入](../../src/views/features/workflow/flow-runtime/run-page/model/flow-run-business-tab.ts#L70)。业务表单的 rowid 独立寻址，busRowid 属于流程对象。显式同名参数须与原身份相符，[子页挂载](../../src/views/features/workflow/flow-runtime/run-page/ui/flow-run-route-renderer.vue#L74)和[打开办理](../../src/views/features/workflow/flow-runtime/run-page/ui/use-flow-run-page.ts#L253)均拦截冲突。覆盖[实际子路由与组件属性](../../tests/runtime/page/structured-config/workflow/flow-run-page/flow-run-route-renderer.test.ts#L96)、[两个入口](../../tests/runtime/page/structured-config/workflow/flow-run-detail/bus-flow-detail-page-mount.test.ts#L139)及[桌面和移动零派发](../../tests/runtime/page/structured-config/workflow/flow-run-page/flow-run-page-mount.test.ts#L503)。接续必需回调条件和原接收者。

第 950 批（03-07-02-04，原表单行与办理回调）。[装载时](../../src/platform-adapters/resources/system/workflow/manage/flow-run-page/flow-run-page-runtime.ts#L108)保留原实例表单行键、归属、路径和参数的查询证明。[设计表单](../../src/platform-adapters/resources/system/workflow/manage/flow-run-page/flow-run-page-runtime.ts#L139)还要保持实例表单原查询为空，按实际采用的地址复核。通过[原表单检查](../../src/platform-adapters/resources/system/workflow/manage/flow-run-page/flow-run-page-runtime.ts#L258)接入[办理参数](../../src/views/features/workflow/flow-runtime/run-page/ui/use-flow-run-page.ts#L265)，[打开前](../../tests/runtime/page/structured-config/workflow/flow-run-page/flow-run-page-mount.test.ts#L512)失效不查询选项，[回调中](../../tests/runtime/page/structured-config/workflow/flow-run-page/flow-run-page-mount.test.ts#L583)失效不派发且保留意见，已确认后不再通知过期页面。覆盖[原设计查询](../../tests/runtime/page/structured-config/workflow/flow-run-page/flow-run-page-runtime.test.ts#L235)与[无可用地址](../../tests/runtime/page/structured-config/workflow/flow-run-page/flow-run-page-runtime.test.ts#L252)。接续业务参数与宿主身份冲突、必需回调条件。

第 949 批（03-07-02-04，办理步骤与原视图）。[命令准备](../../src/platform-adapters/resources/system/workflow/manage/flow-run-page/command/runtime-bindings.ts#L42)先按步骤键核唯一行，再核流程归属。[派发](../../src/platform-adapters/resources/system/workflow/manage/flow-run-page/command/runtime-bindings.ts#L54)和[选项接纳](../../src/platform-adapters/resources/system/workflow/manage/flow-run-page/query/runtime-bindings.ts#L42)均重核原步骤及实例视图。实测[同键异属](../../tests/runtime/page/structured-config/workflow/flow-run-page/command/flow-run-command-binding.test.ts#L61)或[派发前替换](../../tests/runtime/page/structured-config/workflow/flow-run-page/command/flow-run-command-binding.test.ts#L84)零发送，[派发后替换](../../tests/runtime/page/structured-config/workflow/flow-run-page/command/flow-run-command-binding.test.ts#L96)保留原次待核且不重发，[选项迟到](../../tests/runtime/page/structured-config/workflow/flow-run-page/command/flow-run-command-binding.test.ts#L108)拒收。接续原表单行与回调接收者。

第 948 批（03-07-02-04，办理实例核对）。办理页和业务详情先用[工作台唯一实例](../../src/platform-adapters/resources/system/workflow/manage/flow-run-page/flow-run-page-runtime.ts#L203)核对监控原查询的流程对象、模型和业务行，匹配后才查表单与步骤。等待期间[复核原视图](../../src/platform-adapters/resources/system/workflow/manage/flow-run-page/flow-run-page-runtime.ts#L188)和原查询。覆盖[身份不符或缺证](../../tests/runtime/page/structured-config/workflow/flow-run-page/flow-run-page-runtime.test.ts#L199)时不请求下游及[同键替换](../../tests/runtime/page/structured-config/workflow/flow-run-page/flow-run-page-runtime.test.ts#L220)时拒收旧结果。接续派发前的步骤归属与原视图检查。

第 947 批（03-07-02-03，关联表单交接）。[办理入口](../../src/views/features/workflow/flow-runtime/run-page/ui/use-flow-run-page.ts#L211)与[业务详情](../../src/views/features/workflow/flow-runtime/bus-detail/ui/bus-flow-detail-page.vue#L123)共用[表单行键核验](../../src/platform-adapters/resources/system/workflow/manage/flow-run-page/flow-run-page-runtime.ts#L75)。实例已有正式表单时不查询设计表单，只有[完整空结果](../../src/platform-adapters/resources/system/workflow/manage/flow-run-page/flow-run-page-runtime.ts#L223)可进入设计查询。[桌面和移动入口](../../tests/runtime/page/structured-config/workflow/flow-run-page/flow-run-page-runtime.test.ts#L54)均验证原实例优先，[查询或视图变化](../../tests/runtime/page/structured-config/workflow/flow-run-page/flow-run-page-runtime.test.ts#L82)拒绝接纳迟到结果。设计表单和[当前模型图](../../src/platform-adapters/resources/system/workflow/manage/flow-run-detail/flow-run-detail-runtime.ts#L80)均不能证明历史执行修订。

第 946 批（03-07-02-03，图文件与正式定义）。[原文件图项](../../src/platform-adapters/resources/system/workflow/manage/flow-design-graph-projection.ts#L22)须有唯一且精确的键，[已声明端点](../../src/platform-adapters/resources/system/workflow/manage/flow-design-graph-projection.ts#L55)须与当前连线方向一致。[布局](../../tests/runtime/page/structured-config/workflow/flow-design/flow-design-graph-projection.test.ts#L10)只采用当前图项，文件损坏可降级显示，[保存](../../tests/runtime/page/structured-config/workflow/flow-design/flow-design-save.test.ts#L37)不得静默合并或覆盖。[显式键被回执改写](../../tests/runtime/page/structured-config/workflow/flow-design/flow-design-save.test.ts#L6)时文件零上传，[独立表单](../../tests/runtime/page/structured-config/workflow/flow-design/flow-design-save.test.ts#L21)仍可保存。实际办理修订待核。

第 945 批（03-07-02-03，审批设计数据库回读）。[原批次](../../src/platform-adapters/resources/system/workflow/manage/flow-design/flow-design-record-readback.ts#L31)按视图保留行键、操作与字段，[分阶段接收回执](../../src/platform-adapters/resources/system/workflow/manage/flow-design/flow-design-save.ts#L192)，[按正式键独立查询](../../src/platform-adapters/resources/system/workflow/manage/flow-design/flow-design-record-readback.ts#L49)核归属、变更值和删除结果。[新增键映射](../../tests/runtime/page/structured-config/workflow/flow-design/flow-design-save.test.ts#L86)即使原提交键被占用仍查正式键，[同键改值或换键](../../tests/runtime/page/structured-config/workflow/flow-design/flow-design-directory-mount.test.ts#L337)保留工作区，仅重读。实际办理采用版本待核。

第 944 批（03-07-02-03，审批设计文件回读）。[原批次文件确认](../../src/platform-adapters/resources/system/workflow/manage/flow-design/flow-design-save.ts#L216)后保留[视图、文件键和原文本](../../src/platform-adapters/resources/system/workflow/manage/flow-design/flow-design-save.ts#L23)，[工作区刷新](../../src/views/features/workflow/flow-model/design/ui/flow-design-page.vue#L276)须与之相符才能更新目录。[缺文件、损坏、仅空白变化](../../tests/runtime/page/structured-config/workflow/flow-design/flow-design-directory-mount.test.ts#L337)连续重读仍保留原次，恢复后只刷新，不重写。证据限文本接口，原始编码及实际办理版本待核。

第 943 批（03-07-02-03，审批设计保存）。[图记录归属](../../src/platform-adapters/resources/system/workflow/manage/flow-design/flow-design-save.ts#L56)覆盖原行、编辑值与删除快照。[暂存后](../../src/platform-adapters/resources/system/workflow/manage/flow-design/flow-design-save.ts#L176)重核视图与图内容，跨流程或内容变化均保留草稿，数据库和文件零写入。[正常删除](../../tests/runtime/page/structured-config/workflow/flow-design/flow-design-save.test.ts#L106)仅清理原流程，[标题变化](../../tests/runtime/page/structured-config/workflow/flow-design/flow-design-save.test.ts#L116)再明确保存后两处一致。继续核分项回执与原键回读。

第 942 批（03-07-02-03，审批模型目录）。[复制模型及表单标识](../../src/platform-adapters/resources/system/workflow/manage/flow-model-manager.ts#L283)只接受本次查询的正式原行和可读字段。[目录](../../config/pages/workflow/flow-model-list/pagedata.json#L22)未请求 workFormId 时报告未读取，[显式空值、隐藏、替换](../../tests/runtime/page/structured-config/workflow/flow-design/flow-model-directory.test.ts#L77)分开核验。[删除确认](../../src/views/features/workflow/flow-model/ui/flow-model-list-page.vue#L245)再次检查原查询，[同键刷新](../../tests/runtime/page/structured-config/workflow/flow-design/flow-design-directory-mount.test.ts#L62)零提交。继续核设计分项保存、文件回读与实际办理版本。

第 941 批（03-07-02-02，条件分支）。[条件流程的节点结果](../../src/platform-adapters/resources/structured-config/workflow-definition/execution/workflow-execution-resource.ts#L108)即使齐全，也不能推导实际选择的连线。保留原回执，标明分支待核实，[缺必经节点或明确失败](../../tests/runtime/page/structured-config/workflow/trigger/workflow-execution-resource.test.ts#L84)各按原状态处理。[打开后增删条件或将 false 改为 0](../../tests/runtime/page/structured-config/workflow/trigger/workflow-execution-runtime.test.ts#L129)均零派发，恢复原条件才可显式执行，丢回执后不得重发。[重挂面板](../../tests/runtime/page/structured-config/workflow/workflow-design.graph-and-execution.test.ts#L560)保留原命令和结果。正式运行及整流退役待服务合同与原次取证。

第 940 批（03-07-02-02，测试回执）。[逐节点核可见输出](../../src/platform-adapters/resources/structured-config/workflow-definition/execution/workflow-execution-resource.ts#L103)，缺必经节点标部分，结果为 null、计数与可见行数不一致或条件分支未证时[提示完整性待核实](../../src/views/features/data-platform/structured-config/workflow-definition/design/ui/workflow-execution-panel.vue#L31)。[单节点和整流](../../tests/runtime/page/structured-config/workflow/trigger/workflow-execution-resource.test.ts#L128)保留原计数与可见记录，不以数量差推算缺失行，明确失败保持失败。[重新打开](../../tests/runtime/page/structured-config/workflow/workflow-design.graph-and-execution.test.ts#L143)和[重新挂载](../../tests/runtime/page/structured-config/workflow/workflow-design.graph-and-execution.test.ts#L560)均不重发。完整性仅描述本次返回结果，不能证明实际调度、服务计数口径或执行版本。

第 939 批（03-07-02-01，已有定义与触发配置）。[原保存确认](../../src/views/features/data-platform/structured-config/workflow-definition/ui/workflow-definition-page.vue#L196)后按[同一表的两个视图](../../src/platform-adapters/resources/structured-config/workflow-definition/resource.ts#L14)核定义键、版本及编辑视图的正式字段，目录必须返回唯一可读的原行。[错键、版本或 Cron 不符、条件变化和字段不可读](../../tests/runtime/page/structured-config/catalog/formal-topic-pages.test.ts#L471)保留已确认状态，重读不重发、不覆盖后来草稿。[丢回执和目录读取失败](../../tests/runtime/page/structured-config/catalog/formal-topic-pages.test.ts#L577)分别从原入口核验和重读。目录一致只证明本次查询结果，执行实际采用的版本另验。

第 938 批（03-07-02-01，字段与节点输出）。[查询字段](../../src/platform-adapters/resources/structured-config/workflow-definition/fields/query-fields.ts#L32)、[操作字段](../../src/platform-adapters/resources/structured-config/workflow-definition/fields/operation-fields.ts#L21)和开始参数共用[原批次核验](../../src/platform-adapters/resources/structured-config/workflow-definition/save-receipt.ts#L86)。只允许发起此次保存的工作流、节点、入口、适用模型和原视图核验。拒绝[同模型另一节点](../../tests/runtime/page/structured-config/workflow/source/workflow-query-model-create.test.ts#L617)及[其他操作的模型回执](../../tests/runtime/page/structured-config/workflow/source/workflow-query-model-create.test.ts#L1040)。[操作节点](../../tests/runtime/page/structured-config/workflow/source/workflow-query-model-create.test.ts#L959)和[挂载设计页](../../tests/runtime/page/structured-config/workflow/workflow-design.graph-and-execution.test.ts#L493)在核验时不进普通保存，不改未提交的节点名称。

第 937 批（03-07-02-01，节点与连线）。[保存前重查](../../src/platform-adapters/resources/structured-config/workflow-definition/connectors.ts#L73)同工作流节点和连线，复用[端点、重复与成环检查](../../src/platform-adapters/resources/structured-config/workflow-definition/connectors.ts#L40)。[新增](../../tests/runtime/page/structured-config/workflow/graph-layout/workflow-connector-condition.test.ts#L181)遇端点移除、位置冲突、反向路径、重复、键占用、撤权或草稿变化时不写；[修改](../../tests/runtime/page/structured-config/workflow/graph-layout/workflow-connector-condition.test.ts#L201)核原端点、所改字段原值和写权限。按原键回读改名结果。[设计页](../../tests/runtime/page/structured-config/workflow/workflow-design.graph-and-execution.test.ts#L149)核并发重复时保留草稿，冲突解除后显式保存一次。[回执中断](../../tests/runtime/page/structured-config/workflow/source/workflow-query-model-create.test.ts#L520)只走原批次。

第 936 批（03-07-02-01，开始参数保存恢复）。[原入口核验](../../src/platform-adapters/resources/structured-config/workflow-definition/trigger/start-parameters.ts#L53)按原数据集、批次、参数及开始视图和两个正式键限定。即使目标相同，也不接管[其他操作的回执](../../tests/runtime/page/structured-config/workflow/trigger/workflow-start-parameters.test.ts#L59)。[任一项回读不符](../../tests/runtime/page/structured-config/workflow/trigger/workflow-start-parameters.test.ts#L89)保留原批次，全部吻合后核对未增加写入。[挂载设计页](../../tests/runtime/page/structured-config/workflow/workflow-design.graph-and-execution.test.ts#L312)分别验正常保存和丢回执，未知时禁止取消，核验不进入普通保存。按键回读只能证明当前值，实服仍须核原请求终态。

第 935 批（03-07-02-01，开始参数与输出）。[保存参数](../../src/platform-adapters/resources/structured-config/workflow-definition/trigger/start-parameters.ts#L66)前按原参数和原输出核对[删除、改名、换键及改类型](../../src/platform-adapters/resources/structured-config/workflow-definition/output/node-output-references.ts#L33)。发生结构变化时重查[正式定义和唯一开始节点](../../src/platform-adapters/resources/structured-config/workflow-definition/output/node-output-references.ts#L64)，核写权限及后继引用。[仍有引用、无法判定或原值已变](../../tests/runtime/page/structured-config/workflow/trigger/workflow-start-parameters.test.ts#L119)时两项均不写，预查中[继续编辑](../../tests/runtime/page/structured-config/workflow/trigger/workflow-start-parameters.test.ts#L139)保留新草稿。输出已一致时[只改默认值](../../tests/runtime/page/structured-config/workflow/trigger/workflow-start-parameters.test.ts#L150)，分别回读参数、节点输出与后继字段。

2026-12-13 第一百六十三批核[流程追加列表](../../tests/runtime/page/structured-config/workflow/flow-run-page/business/append-list-mount.test.ts#L201)。撤销发出后延迟未知回执，等待原命令及核验结束再释放实例。核验沿用原批次，不能重发保存。14 项挂载测试通过，实服审批与跨应用复用另验。

同一任务由桌面和移动并发办理，另一会话撤权或变更表单。核只有获准目标被受理，后继人独立回查。

## 异常与恢复

原决定不明只查原次。业务前置未满足时不派发，已办失败按对应分项恢复。
