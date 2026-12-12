状态：draft

# 既有取证 03-04 · 业务审批流程

既有专项执行和取证资料。现行承接工作包为 [W-18](../docs/architecture/appworks-project-planning/plan-tree/07-capabilities/07-02-extended-capabilities.md#w-18)、[W-14](../docs/architecture/appworks-project-planning/plan-tree/06-runtime/06-01-page-runtime.md#w-14)、[W-15](../docs/architecture/appworks-project-planning/plan-tree/06-runtime/06-02-original-operation.md#w-15)、[W-19](../docs/architecture/appworks-project-planning/plan-tree/07-capabilities/07-03-operations-recovery.md#w-19)。

依据原工作包职责、当前源码与正式证据推进，对应工作包、用例和前置以父计划为索引。 [专题取证说明](03-plan-appworks-functional-requirements-optimization-structured-resources.md) · [既有任务及取证索引](../docs/architecture/appworks-project-planning/legacy-acceptance-crosswalk.md) · [需求说明书](../docs/architecture/appworks-functional-requirements.md)

## 16 业务审批流程

**现状依据。** `flowModelList` 下 `WFM_FLOW_MODLE` 是目录模型；设计按多模型分项，数据库回执齐全后派发文件。WO-06 有原目录定向结果，WO-09 有已登记字段更改和独立重开的本地证据，正式目录编辑删除与原终态仍待服务。实际工作台是独立场景，命令 DataView `ApprovalCommand` 以 `workflow:approval` 绑定在其调用上。现有 `submit` 发送 `formKey`，`back`、`forceBack`、`toCreator`、`revoke`、`append` 的当前调用参数各有范围。公共预检未强制按需取得正式表单键。D99 正式工作台样本在 `WFOBJ_FLOW_FORM` 来源键处停住，现有约束未证明逐表单行身份，同对象监控的独立只读历史证据另计。 [流程目录](../config/pages/workflow/flow-model-list/pagedata.json) · [目录保存](data-space-retirement-ledger.md#flow-model-directory-save-recovery) · [工作台场景](../config/pages/workflow/flow-workbench/pagedata.json) · [动作适配](../src/platform-adapters/resources/system/workflow/manage/flow-run-page/command/runtime-bindings.ts) · [命令预检](../src/platform-adapters/resources/system/workflow/manage/flow-run-page/command/flow-run-command-resource.ts) · [D99 来源键边界](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-01.md#d99-approval-workbench-source-key-20261125)

- **FR-16-01 / DX-15。** AT-14 先独立核流程模型目录 owner 的原行与回执映射，再按登记模型和原流程键核节点、连线、办理规则、关联表单和实际改动字段。数据库分项齐全进入文件阶段，核正式文件身份和字节；部分写入或文件失败分别结算。再从获准正式办理入口，按同一模型键核本次保存的定义和适用规则，记录规则在办理中的实际结果。以该次原流程对象接续待办、已办、详情和监控回读。
- **FR-16-02 / DX-15 / DX-05 / G-15。** 将办理链的“需正式表单键”修订为“按动作合同核需用的正式表单键”。动作含表单输入时核原表单行、当前模型、流程对象、步骤和业务行归属，缺正式键或同对象多表单无法唯一定位时零派发。工作台伙伴装配、实例与设计表单查询有效后，无需表单输入的动作按自己的原步骤、对象、状态、许可及适用候选证明验收。表单来源键使整个伙伴装配失败时，记为工作台入口受阻。表单查询有错、未读全及正式空结果分别结算，禁止用同页、标题、URL 或猜测键填补。AT-14 从 PC 和移动入口覆盖同对象多表单、发起或同意、退回、撤回和加签等适用动作。按原流程对象和对应步骤对账待办、已办、详情与监控。两种入口分别验证个人许可，候选按 DX-05 保留原人员双键与本次查询范围。
- **FR-16-03 / DX-15。** AT-14 单独制造目录保存丢回执和办理命令丢回执。目录 owner 用原批次、原行/映射及数据库与文件分项回读；实际审批 owner 用原请求、流程对象、动作及原步骤查终态，读回后由监控用自身正式场景再核同一对象；一处结果不能结算另一处的提交。保留原捕获，未知零重发，确认后读失败只重新读取。

## 2. F-2 可独立取证的顺序

| 证据与入口 | 核对的身份与结果 | 受阻时仍可取得的证据 |
| --- | --- | --- |
| 目录及设计只读 | 用正式应用授权进入 `flowModelList`，按 `WFM_FLOW_MODLE` 原键从新调用重开。按登记模型逐项对账文件、节点、连线、规则和表单，未查询到的分项保留实际状态。 | D99 既有样本独立重开曾核到同一模型、一条文件、四节点及四连线，未取得关联表单行。另行登记目录原请求回执及新值实际被办理消费的证据。 [D99 目录与来源对账](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-01.md#d99-approval-workbench-source-key-20261125) |
| 监控原对象只读 | `flowMonitor` 先从 `View_FlowObjList@default` 捕获本次授权行的 `rowid` 和 `WFMID`。新 DataSet 用 `WFOBJ_FLOW@default` 按对象 `rowid` 回读唯一记录，再比对 `WFMID`。 | D99 已有单对象只读对账记录，可复用它选样。现行运行详情及业务详情另依赖工作台伙伴装配，完整详情验收在该伙伴就绪后执行。 [监控场景](../config/pages/system/flow-monitor/pagedata.json) · [原监控只读证据](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-01.md#flow-monitor-formal-readback) |
| 待办与双入口 | 从当前登录人的 `WFOBJ_FLOW_Waiting@workbenchPending` 捕获正式待办行键、对象、模型与 `StepID`，逐项核 PC／移动登记、可用导航身份和主／伙伴场景。按个人许可与原对象独立打开实际办理入口。 | 移动待办登记当前未声明主数据空间或伴随宿主，共享面板仍要求监控导航身份及工作台场景。即使隔离环境提供该装配身份，移动待办也跳到桌面路径。移动办理本身有单独登记和移动表单偏好。分别核移动直达、待办跳转及实际命令前的权限，不能用移动办理组件直开代替整条入口。 [移动待办登记](../config/navigation/vue-pages.json#L595) · [移动办理登记](../config/navigation/vue-pages.json#L501) · [正式装配校验](../src/views/features/shared/runtime/use-feature-page-runtime.ts#L153) · [挂载入口夹具](../tests/runtime/page/structured-config/workflow/flow-workbench-page.test.ts) |
| 工作台装配、表单及动作 | `WFOBJ_FLOW_FORM` 先核独立逐行正式键及源目录与模型声明，`WFOBJID` 限定同一实例。现行表单标签用 `FORMID`，办理选项发 `formid`，`submit` 发 `formKey`。两个不同表单逐项核关联、可读路径、参数和实际业务行。当前同时查询实例表单和同模型设计表单，只有实例正式结果完整且为空时才采用设计结果。设计读取失败会同时阻断已有完整实例表单的进入。目标顺序先核实例结果完整性与归属，确证空集后才查设计候选；无权、重复及失败按各自原查询呈现。 | 缺来源正式键时停在伙伴装配。进入办理后再核各动作是否要求表单输入及活动业务页回调。当前 `back/forceBack/toCreator` 的 wire 不带 `formKey`，宿主仍在办理参数动作上调用活动业务页的提交生命周期。逐个验证动作及回调是否适用。 [正式表单装配](../src/platform-adapters/resources/system/workflow/manage/flow-run-page/flow-run-page-runtime.ts) · [页面动作与活动表单](../src/views/features/workflow/flow-runtime/run-page/ui/use-flow-run-page.ts) · [命令参数](../src/platform-adapters/resources/system/workflow/manage/flow-run-page/command/runtime-bindings.ts) |
| 办理后原键对账 | 待办 `WFOBJ_FLOW_Waiting@workbenchPending` 使用当次人员条件，核实例、模型及正式 `StepID`。已办 `WFOBJ_FLOW_RELATIONLINE_STEP@workbenchProcessed` 按当次 `SendUserId`、`WFOBJID`、步骤 `rowid`、适用类型和状态及实际可读模型核对。详情和监控按同一对象及模型重开，后继步骤有服务映射时另核该映射。 | 当事人当前已看不到待办，仍须回到获准已办、原详情或服务按键读取。命令行 UUID 只在当前捕获中定位本地命令；须由服务方确认原请求关联和终态。缺合同时保留未知，零重发。 [工作台视图](../src/platform-adapters/resources/system/workflow/manage/flow-workbench/flow-workbench-filters.ts) · [原命令资源](../src/platform-adapters/resources/system/workflow/manage/flow-run-page/command/flow-run-command-resource.ts) |

**发起与规则生效。** 当前工作台办理要求已有对象和步骤，业务页回调 `isStart` 为 `false`。「我的发起」页签读取已有实例详情。AT-14 新发起用例单列正式创实例入口、原回执及新对象键，已有实例可先验获准同意。确认本次保存被实际办理消费时，优先核正式执行所指设计修订或指纹。服务未提供修订标识时，可在获准测试范围内对受控输入选一项修改前后结果可区分的规则，记录保存、独立读回及实际后继节点、许可或表单结果，并排除期间其他设计变更。当前同模型设计图和办理结果仍各记其原次。 [现有办理输入](../src/platform-adapters/resources/system/workflow/manage/flow-run-page/input/approval-input-workspace.ts) · [工作台路由](../src/views/features/workflow/flow-workbench/ui/flow-workbench-todo-panel.vue)

### 流程目录删除的原次和独立读取

FR-16-01 从获准的原 `flowModelList` 行核 `WFM_FLOW_MODLE.rowid`、当前删除许可及原草稿状态。缺权限或原行失效时零派发。正式写入前由目录服务方确认适用的完整引用、保护条件及删除合同。按本次目录删除的原请求与正式分项回执对账，确认后用同域原键独立查完整零行。已确认但读回失败只重读同键，原回执丢失只查权威原请求并核零重发。目录空结果或对象不可见只证该次读取。原设计文件、实例及历史按各自合同核应保留和受影响的对象。现有 `flow-model-directory.test.ts` 两条隔离对照分别证明已确认删除和无原回执时现态为空仍待核，正式获准样本另取。 [目录删除](../src/platform-adapters/resources/system/workflow/manage/flow-model-manager.ts#L151) · [按原键读回](../src/platform-adapters/resources/system/workflow/manage/flow-model-manager.ts#L274)

### R16 历史异常的逐项复核

以 Git 历史中的 2026-11-16 主键探针及 R16 烟测结论为原证据。六个模型的场景登记及正式模型绑定均与现行登记对得上。历史探针未取得可用主键证据，`rowid` 只是历史建议。服务方须按当前正式执行域回答原键、唯一性、可读范围与实际调用使用键。先在同一在服候选从原入口读回，再分别开放后续办理及其回执、重开与消费。 [历史六项和四项异常](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-10.md#e-服务与外部证据清单) · [原旧方案合并记录](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-03.md) · [现行场景登记](../config/pages/system-scenarios.json#L49)

| 原检查 | 接续取证 |
| --- | --- |
| 目录 `flowModelList` 的 `Base_UserInfo` | 按原目录与正式人员场景核真实人员键和目录消费者，保留 `ID` 与业务 `rowid` 分工。 |
| 设计 `flowDesign` 的 `WFM_WORKFORM` | 以原流程模型及表单关联取唯一可读的正式键，分开核关联配置与后来实际办理。 |
| 工作台 `flowWorkbench` 的 `WFOBJ_FLOW_Waiting`、`WFOBJ_FLOW_RELATIONLINE_STEP`、`WFOBJ_FLOW`、`WFOBJ_FLOW_FORM` | 分别核待办、步骤、实例和表单四套实际正式键及原对象归属，多表单和同端点换边各取独立证明。 |
| 工作台四个页签 | 从获准原工作台核四个实际页签各自的视图查询和所选对象。 |
| 设计节点授权保存并重开 | 用获准原模型、原节点和授权行键核原保存回执及独立重开。 |
| 实际提交或退回 | 按获准动作、原步骤和适用表单核派发、原请求终态及后继消费。 |
| 详情到实际办理 | 从原详情以同对象及原步骤独立进入获准办理入口，核实际项目、场景、本人许可和首笔查询。 |

旧烟测的四项失败分别保留，当前执行按现行合同取证。元模型主键声明不能替代实际授权查询身份。历史自动化工具含写入阶段，不据此恢复执行或签本轮范围。

## 3. 办理证据的隔离复验

| 交接 | 本轮隔离证据 | 同范围验收须证明 |
| --- | --- | --- |
| 原表单到实际业务页 | 挂载表单的当前参数合并可重写宿主传入的流程模型、对象、步骤和表单键。工作台、表单和命令分别持有自己的身份。用实际表单 DataView 在回调中刷新同一行并变更参数，原行读取证明失效，原审批命令仍派发。 | 以正式实例表单行、对应模型表单和获准业务行定位实际回调组件。普通业务参数按适用合同使用，正式身份优先由宿主核验。回调前和实际派发前均重核原表单代次。 [嵌入路由](../src/views/features/workflow/flow-runtime/run-page/ui/flow-run-route-renderer.vue) · [挂载表单夹具](../tests/runtime/page/structured-config/workflow/flow-run-page/flow-run-page-mount.test.ts) · [路由参数夹具](../tests/runtime/page/structured-config/workflow/flow-run-page/flow-run-route-renderer.test.ts) |
| 原步骤到实际派发 | 待办投影同时给不同的 `wfid` 与 `WFOBJID` 时，当前跳转取前者，空 `StepID` 的挂载对照未跳转。普通办理命令按步骤行键、对象键建立读取证明，隔离的已办步骤带其他接收人且无个人待办视图时仍派发同意。实际命令绑定可用空表单键或无法关联到原表单行的键派发；错步骤对照零派发。请求拦截拒绝实际发送时当前 owner 仍把原命令置为未知。拦截期间使原输入证明失效时，仍实际发送一次后转未知。 | 核原待办的正式对象、步骤归属及按动作适用的当前办理资格，表单、候选和许可在实际传输前保持有效。区分历史读取、客户端派发与正式服务裁决。区分前置拒绝的零派发、确已派发但未取得可用回执、已确认后读失败。只重核原次。 [正式绑定夹具](../tests/runtime/page/structured-config/workflow/flow-run-page/command/flow-run-command-binding.test.ts) |
| 原动作到终态 | 实际客户端对隔离的 `Code: 200`、`Result: null` 或 `Result: {success:false}` 仍可产生本地确认，显式布尔 `false` 转未知。仓内只登记这些端点的通用回包类型，样本不代表在服会返回相同载荷。 | 服务方按动作确认可接纳的原回执、原请求关联、分项终态和权限。核真实裁决前保留相应待核状态。对象当前状态或待办消失各按实际读到的范围登记。 [回执解包](../src/platform-adapters/resources/system/workflow/manage/flow-run-page/flow-http.ts) · [原次核验](../src/platform-adapters/resources/system/workflow/manage/flow-run-page/command/submit.ts) |
| 独立历史与监控 | 现有详情装配夹具缺监控的正式原对象视图时仍正常装配。注入异对象步骤后，其节点被纳入已完成徽标。已办和传阅点击打开实例详情，原历史步骤不随跳转交付。 | 用原对象和模型核详情聚合，逐行校验步骤、待办和徽标的归属。对象级详情先确定其独立范围。原步骤的办理终态以正式历史或原服务请求核对。 [详情装配](../src/platform-adapters/resources/system/workflow/manage/flow-run-detail/flow-run-detail-runtime.ts) · [详情夹具](../tests/runtime/page/structured-config/workflow/flow-run-detail/flow-run-detail-runtime.test.ts) |

**历史运行图。** 现行详情用路由模型键加载当前设计，再以原步骤的节点键投影徽标。固定同一对象和原步骤，同键节点改标题后徽标落到新标题。当前节点换键时，布局保留旧坐标，原步骤徽标仍指旧键，当前节点无该徽标。布局、正式节点行、历史步骤及徽标分别核对。正式恢复先取原发生时点的执行修订及节点关联，缺修订时可先签原步骤读取。用作废、撤回及状态变更样本对照明细与徽标，正式 `STATUS/StepState` 关系由服务裁决。 [设计装配](../src/platform-adapters/resources/system/workflow/manage/flow-design-runtime.ts#L63) · [图徽标投影](../src/platform-adapters/resources/system/workflow/manage/flow-run-detail/flow-run-detail-graph-projection.ts#L23) · [钻取过滤](../src/views/features/workflow/flow-runtime/detail/ui/flow-run-detail-step-table.vue#L56) · [作废步骤夹具](../tests/runtime/page/structured-config/workflow/flow-run-detail/flow-run-detail-step-table.test.ts)

## 4. 原表单读取、动作资格和核验后交接

| 交接 | 隔离复验与源码事实 | 验收及候选 |
| --- | --- | --- |
| 实例表单与设计回退 | 用完整有效实例表单、确证空集、异实例原行各做隔离对照。当前在通过原实例读取后同时刷新两个表单视图，设计请求失败会阻断完整实例表单。原实例表单错误也已发生设计读取。此准备器共用于办理和业务详情。 [装配顺序](../src/platform-adapters/resources/system/workflow/manage/flow-run-page/flow-run-page-runtime.ts#L149) · [表单读取夹具](../tests/runtime/page/structured-config/workflow/flow-run-page/flow-run-page-runtime.test.ts) | 内存候选先核原实例表单的全部结果，确证空集后再读设计，并在返回时复核原实例、已证空集及调用代次。完整实例表单和无效实例表单零设计读取；空集仍沿同模型、同许可和正式地址回退。保持设计伙伴装配，后续按正式服务合同核剩余模型及设计规则是否有实际绑定依赖。 |
| 退回资格与查询代次 | 正式选项投影在隔离 PC 和移动办理均给出 `AllowToForceBack: false` 及非空目标。界面仍接受强退，业务回调和命令各发生一次。已有移动退回发起人对照也在没有动作专属许可的选项下派发一次。正式绑定另验证同查询代次的同动作、同对象、同步骤重办被拦，换动作的退回、强退、退回发起人和撤回可继续派发，期间零新增原目标读取。 [动作入口](../src/views/features/workflow/flow-runtime/run-page/ui/use-flow-run-page.ts#L402) · [动作参数](../src/platform-adapters/resources/system/workflow/manage/flow-run-page/input/approval-input-workspace.ts#L174) · [原动作防重](../src/platform-adapters/resources/system/workflow/manage/flow-run-page/command/flow-run-command-resource.ts#L92) | 逐动作取得正式许可、目标候选和原步骤状态，并明确允许标志与候选冲突时的权威口径。确认原动作后，后续不同动作重新核按动作适用的当前目标及许可。服务明确可在原步骤连续办理的动作及条件。当前挂载只证明前端放行及调用。 |
| 原请求关联与核验完成 | 公共命令绑定生成单次 `requestKey` 和 `requestDigest`，审批 owner 当前持有本地捕获，未把这对字段送进出站审批请求。隔离正式绑定核实工作台命令的出站 `X-FormKey` 使用监控场景。移动挂载将原提交留在未知，只在原绑定注入匹配该键及摘要的确认，公共批次转已确认且零重发，宿主保留原参数弹窗、未重新读取原对象。 [命令证明](../packages/spark-data/src/data-set-command/data-set-command-view.ts#L257) · [出站适配](../src/platform-adapters/resources/system/workflow/manage/flow-run-page/command/runtime-bindings.ts#L29) · [核验后宿主](../src/views/features/workflow/flow-runtime/run-page/ui/use-flow-run-page.ts#L176) | 先由服务明确逐动作出站场景的授权用途、可关联原请求的凭据、同人独立会话可核范围及正式终态。恢复必须以原 owner 的同一捕获结算并按原对象与适用步骤只读续验，结清可撤的原参数。宿主内存候选在注入确认后关闭原办理参数并读回原对象，命令和前置回调均未重跑。该对照只验证宿主交接，服务原终态、owner 内部收口和独立会话另验。联验原结果未知、明确未生效、确认但后置读取失败及换人切域，逐项记录命令、回调及读取计数。业务回调若含另笔持久化操作，另取该操作的原回执。当前命令 owner 在核验开始仍重核原步骤与参数证明。正式恢复分别验原办理读取失效后仍获准只读核验、读取无权及换域；有权样本用原请求不可变身份核验，另一组保留待核，均零重发。 [原命令读取证明](../src/platform-adapters/resources/system/workflow/manage/flow-run-page/command/flow-run-command-resource.ts#L140) |
| 首次回执已确认，成功回调失败 | 真实办理页挂载中，`flowSubmitSucceeded` 出错后宿主关闭原参数并保留审批已确认提示，原步骤视图零重读；回调正常的对照对同一流程对象的步骤视图重读一次。命令均只派发一次，失败回调零调用。 [正常与失败分支](../src/views/features/workflow/flow-runtime/run-page/ui/use-flow-run-page.ts#L300) · [实际挂载](../tests/runtime/page/structured-config/workflow/flow-run-page/flow-run-page-mount.test.ts) | 保留原命令结果，按原对象和适用原步骤只读恢复，核列表、详情及独立获准入口。成功回调中的独立业务写入另核原 owner、原请求与回执。原命令和前置业务保存零重发，后置读取失败只重读原目标。 |

### 前置业务回执与命令载荷

PC 和移动挂载在前置 `flowSubmit` 的隔离业务回执已返回后，令 `flowSubmitEnd` 取消。审批命令零派发，原参数仍可继续。再次点击时，前置回调又运行一次，随后审批实际只派发一次。隔离夹具记录的是两次回调各自的模拟业务回执，实际业务 owner 是否会重复写入待正式合同确认。原生审批视图待核与防重覆盖审批命令，前置回调自身的原操作不在该凭据内。 [回调编排](../src/views/features/workflow/flow-runtime/run-page/model/flow-run-business-submit.ts#L7) · [原办理入口](../src/views/features/workflow/flow-runtime/run-page/ui/use-flow-run-page.ts#L286)

审批未派发与已完成的前置业务分别留证。前置独立业务已确认时，保留原目标、版本、回执与实际结果。再次办理先校验该业务证明仍适用，再按资格首次派发或明确重办原审批。已确认的前置业务零重发。前置结果未知只查该 owner 的原请求。需取消或改变业务持久结果时，沿对应正式操作独立取证，宿主取消仅撤未提交参数。

另在同一表单不换页的 PC 与移动挂载改变传给 `flowSubmitEnd` 的意见和后继节点。实际审批仍派发原捕获，成功回调收到改值。命令输入和回调对象各自记录。正式对账按原动作、目标、实际派发参数和原回执核服务裁决，再核回调处理的原值及业务效果。允许扩展的业务参数按正式合同约定，回调中的改值不能替代原命令的正式参数。 [参数捕获](../src/platform-adapters/resources/system/workflow/manage/flow-run-page/input/approval-input-workspace.ts#L179)

## 5. 设计分项回执、回读与实际办理采用

按同一原流程模型和执行域对账数据库、EJ2 布局文件、工作区、原目录、运行办理。保留原批次分项结果和独立读取各自的证据。流程目录原记录读回待办与设计工作区回读分别跟随各自原操作。目录记录保存已确认时，页池可移除没有 DataView 脏态的原调用，卸载后只读重试随原页消失。独立重开只能核当次正式查询，正式验收需同时核原回执和受影响入口的关闭保护。 [原调用释放与重开](01-03-plan-appworks-functional-requirements-optimization-quality-evidence.md#nfr-04-实例保留释放与独立重开) [AT-14 分项](../docs/architecture/appworks-functional-requirements.md#at-14-入口办理与历史证据分项)

| 交接 | 当前证据 | 实施及验收出口 |
| --- | --- | --- |
| 数据库先确认，文件后派发 | 五个正式数据库模型已声明严格原回执。文件 owner 按原模型、目录和文件名读回原字节，当前读取无修订、上传无条件版本和原请求关联。隔离复验让原上传不写入，另一笔留下同目标同字节。原文件分项从未知转为已应用，原上传零写、零重发。已确认的节点分项始终保留。 [分阶段保存](../src/platform-adapters/resources/system/workflow/manage/flow-design/flow-design-save.ts) · [文件 owner](../src/platform-adapters/resources/system/workflow/manage/flow-design/flow-design-document-resource.ts#L44) · [文件恢复](../packages/spark-data/src/query/file-resource-adapter.ts#L547) | 先按数据库原请求及分项正式键结算，确定文件是否已派发。文件服务补完整文件定位、适用版本或冲突条件、原请求关联和终态。相同当前字节单列读取证据，原上传未知时只核原次。已有库分项回执和未知文件不得借重试重发。 |
| 数据库已确认、文件尚未派发 | 现行设计入口在原次核验返回 `pending` 时退出原准备日志，保留脏文件草稿并报告未完成。后续显式保存按当前草稿另建批次。现有正式数据库 owner 的回执不足时仍停在 `unknown`，本地通用夹具另证明数据库已确认、文件尚未派发可独立出现。 [设计接续](../src/platform-adapters/resources/system/workflow/manage/flow-design/flow-design-save.ts#L113) · [通用分阶段对照](01-02-plan-appworks-functional-requirements-optimization-save-and-recovery.md#完成回调与后续阶段) | 正式核验时先核数据库权威原回执，文件零派发，原数据库零重发。再确认待发文件的原模型、目标、基线、提交内容和当前写入资格，明确是续接原范围还是另起新批次。期间变更文件草稿、目标或执行域，另记晚到内容，当前文件结果不得归给原未派发阶段。已发未知的文件仍仅查原次。 |
| 原回执到工作区采用 | 完成原批次后，现行工作区刷新读取当前记录及文件。隔离替换同键节点标题或布局字节，原回执保持已确认，图显示随后读到的值，目录照常刷新。后继文件损坏时，节点已按正式行用默认坐标展示，当前工作区也视为读成功。 [现态装配](../src/platform-adapters/resources/system/workflow/manage/flow-design-runtime.ts#L76) · [布局投影](../src/platform-adapters/resources/system/workflow/manage/flow-design-graph-projection.ts#L67) · [目录到设计的挂载夹具](../tests/runtime/page/structured-config/workflow/flow-design/flow-design-directory-mount.test.ts) | 以原批次分项回执的正式键及本次确认字段对账获准后置查询。文件另比原目标、确认字节及适用修订。读取到后继版本时呈现现态与换版结果，缺原行、无权及损坏各按实际裁决记录。默认排布可呈现仍获准的数据库拓扑，图布局采用另取文件证据。节点权限保存后按原模型、节点、权限记录键独立重选读取。隔离复验中，权限行回执已确认，普通工作区刷新未读该视图，重选原节点才读取原行及新值。实际个人办理资格另验。 |
| 已确认待回读与目录接续 | 本轮挂载证实工作区回读失败时保留重试按钮。主动关弹窗再从原入口重开，原工作区的待回读状态已丢失，当前设计可重新展示，原回读接续按钮消失，目录后置读取仍未发生。内存候选让已有关闭保护消费待回读状态，原入口只读恢复后允许关闭。目录后置回调是当次列表刷新。当前页仅有别的模型仍能读成功；目录失败可关设计后单独刷新目录，数据库、文件写入计数均不变。 [设计宿主](../src/views/features/workflow/flow-model/design/ui/flow-design-page.vue#L311) · [目录消费者](../src/views/features/workflow/flow-model/ui/flow-model-list-page.vue#L254) | 明确设计原批次已确认、工作区原目标待回读和目录当前页读取三类状态。按原目标完成只读恢复，设计切换、主动关闭及独立重开分别验。允许离开后按服务合同能查原批次时，另验获准新会话接续。当前过滤页缺原键时，按获准原模型键独立对账。目录失败仅重读目录，自身编辑保存另按原行回执核验。 |
| 已读回的设计到运行采用 | 设计工作区、办理正式选项和自动后继读取各有原视图。当前办理选项按模型、步骤、业务行及表单查询，自动后继另按步骤读取布尔结果。正式选项的本地读取证明可拦截失效，两个服务响应未暴露可对账的共同执行修订。实际原生挂载打开办理后，经另一设计实例真实保存并独立读回原连线提交类型的变化。原办理选项保留，后续自动判断已给出新值，回调和派发仍采用原选项的后继节点。该对照证明本地两路结果可共用，服务实际规则及执行修订仍待证。 [办理选项](../src/platform-adapters/resources/system/workflow/manage/flow-run-page/flow-run-page-client.ts#L75) · [自动后继](../src/platform-adapters/resources/system/workflow/manage/flow-run-page/query/continuation-binding.ts#L15) · [设计保存及独立重开](../tests/runtime/page/structured-config/workflow/flow-design/flow-design-record-panels.test.ts) | 用相同模型下已存在的旧实例、改动后正式新实例、原办理参数打开后设计变化三组对照。以服务执行修订或获准的可区分行为核办理选项、自动后继、实际原命令裁决和新步骤读取。正式规则如连线提交类型的运行语义及历史执行归属由服务确认。 |

## 6. 移动交接、表单目标与参与人结果

| 交接 | 当前证据 | 验收出口 |
| --- | --- | --- |
| 原待办到移动办理 | 移动待办与移动办理均为隐藏的应用级登记。移动待办无主场景或伴随宿主，移动办理登记 E328，无伴随宿主。企业级监控入口与移动入口作用域不同。工作台共用的目标构造固定输出桌面路径和监控导航标记。内存路由用已登记移动路径和独立模拟导航节点，沿用桌面标记时无实例，改成该移动节点标记可装配身份。现有移动挂载自行构造导航身份，现有待办跳转使用占位目标，两端尚未以正式导航贯通。 [登记](../config/navigation/vue-pages.json#L493) · [路由构造](../src/platform-adapters/resources/system/workflow/manage/flow-runtime-client.ts#L45) · [身份解析](../packages/spark-app/src/router/system-page-identity/system-page-identity-resolver.ts#L72) | 取已发布且本人获准的移动待办与移动办理节点，用实际组件、导航解析和主／伙伴场景完成点击及独立冷开。单改路径后沿用桌面标记、当前人授权撤回及主场景错配分别取证，身份不成立时业务读取及命令均为零。 |
| 原待办到当前人及模型 | 待办投影有原行键、人员与正式步骤，点击仅保留对象、模型和步骤。监控 E328 与工作台 A5BAD 的同名实例模型有不同正式模型 ID。当前办理准备核 E328 `WFMID`，工作台同对象实例的模型比对仅用于部分办理动作，普通撤回捕获对象与步骤。正式绑定的内存对照保持工作台对象及步骤键、替换实例的可见模型键，按原模型提交零派发，普通撤回派发一次。 [原行点击](../src/views/features/workflow/flow-workbench/ui/flow-workbench-todo-panel.vue#L91) · [办理装配](../src/platform-adapters/resources/system/workflow/manage/flow-run-page/flow-run-page-runtime.ts#L150) · [命令绑定](../src/platform-adapters/resources/system/workflow/manage/flow-run-page/command/runtime-bindings.ts#L41) | 用同实例、模型和步骤但待办已改派的样本独立冷开原链接，历史可读与当前待办资格分别验收。服务方确认两模型及步骤字段映射。用同对象键、同一步骤但模型归属冲突的样本验证各动作拒绝，以及仍获准的同模型动作能正常执行。 |
| 原表单到业务页回调 | 内存挂载让显式 `busRowid` 与 `flowobjid` 同时冲突。实际嵌入子组件收到冲突属性及路由查询，仍可在原表单页签上登记回调。仅在渲染入口增加冲突检查的内存候选阻止了该挂载，普通筛选仍能传入。旧夹具中允许显式 `busRowid` 覆盖的用例未计入候选的通过结果。内存挂载另在桌面和移动各保留已选业务页、停用回调登记。两端当前宿主仍各派发一次带原表单键的命令，业务回调为零。 [渲染及挂载夹具](../tests/runtime/page/structured-config/workflow/flow-run-page/flow-run-route-renderer.test.ts) · [办理宿主挂载](../tests/runtime/page/structured-config/workflow/flow-run-page/flow-run-page-mount.test.ts) · [宿主入口](../src/views/features/workflow/flow-runtime/run-page/ui/use-flow-run-page.ts#L286) · [业务提交](../src/views/features/workflow/flow-runtime/run-page/model/flow-run-business-submit.ts) | 先确认适用表单所需的正式身份字段及参数兼容语义。路由和属性均按同一原表单证明消费。命令要求业务页时，由宿主在派发前验证实际业务页及其有效回调。并验冲突、必需回调缺失和原证明失效均为零回调、零命令，以及普通业务参数继续生效。 |
| 加签或撤回到参与人步骤 | 原挂载夹具的加签和撤回均注入成功响应并刷新名单。内存反例保持返回旧名单，再点同一人员或步骤，分别产生第二笔同目标请求。撤回夹具中的可撤行与入口步同键，客户端名单按实例、节点及上一步关系筛选。当前证据仅覆盖夹具请求和显示，正式服务允许撤回的目标以及实际写入另验。 [名单及派发夹具](../tests/runtime/page/structured-config/workflow/flow-run-page/business/append-list-mount.test.ts) · [加签列表声明](../config/pages/workflow/flow-workbench/pagedata.json#L100) · [回读入口](../src/views/features/workflow/flow-append-user/ui/use-flow-append-user.ts#L129) | 按原请求及获准名单范围核实际新增各人的正式步骤或撤回原目标。模拟遗漏一人、仍是旧名单和首次读失败三类回读，保留确认及未对账分项，恢复仅重读原目标。若另发一笔操作，按正式终态及当次资格建立独立证据。 |
| 历史步骤到监控图 | 内存装配让待办先读到原步骤，步骤随后读到已完成，同一对象和节点仍投影待办徽标。源码用节点识别图上的待办，钻取则核对象及 `StepID`。步骤完成读取后包装仍依赖设计装配，设计或布局出错时该图的钻取入口不可用。 [详情装配](../src/platform-adapters/resources/system/workflow/manage/flow-run-detail/flow-run-detail-runtime.ts#L65) · [徽标计算](../src/platform-adapters/resources/system/workflow/manage/flow-run-detail/flow-run-detail-graph-projection.ts#L30) · [钻取判断](../src/views/features/workflow/flow-runtime/detail/ui/tool/script.js#L25) | 用同一步骤在变更前后返回的两种顺序及孤立待办反查正式步骤。按服务提供的共同执行状态证据对账；在无法对账时保留各次读到的实际范围。设计读取失败时，先通过获准 DataView 独立核原历史，图及当时执行的修订单独签收。 |

### 追加前的既有参与人键

隔离工作区保留同一原步骤和已有人员，原参与人列表的同一关系行仅把 `ReceiveUserId` 改为 `null`。该行未纳入已有参与人排除集合。普通对照只提交新候选，空键对照的默认值和一次模拟 POST 同时含原人员及新候选。该结果只证明本地候选和请求范围。服务方须区分权威未分配与已有关联未能确认，用原关系键、正式参与人及当前步骤版本取证。当空键影响排重或可增范围时，保留待核并停止派发。按原请求核正式逐人结果，并在另一获准入口按原步骤与人员读回。 [已有人员排除](../src/platform-adapters/resources/system/workflow/manage/flow-run-page/query/candidates-binding.ts#L38) · [追加输入与命令夹具](../tests/runtime/page/structured-config/workflow/flow-run-page/business/append-input-workspace.test.ts)

### 撤回确认后仍返回旧名单的重建步骤

沿现有 `keeps the original list and command through revoke` 用例，保留流程对象 `WF` 和步骤 `T`，让名单查询前后均返回 `T`、`STATUS='0'`、`StepState='0'`，服务仍回成功。首次点击后核一次实际撤回派发、两次名单读取及原 `T` 仍可撤回。仅在隔离进程扩展同一用例，再点击 `T` 的可用撤回按钮，等待异步刷新。当前实现反例应累计两次 `/api/Flow/FlowRevoke`，两次参数均为 `{curStepID:'T',wfid:'WF'}`，名单总共读取三次。正式修订的验收应保持原回执，恢复期间只读原目标，原命令累计仍为一次。 [既有夹具和首次断言](../tests/runtime/page/structured-config/workflow/flow-run-page/business/append-list-mount.test.ts#L195)

**停止与恢复。** 优先以各自已获准的原入口复核目录与监控只读。工作台由模型与源服务方提供行键、物理约束、正式表单候选及同一实例多表单样本，按四个正式模型重新冷装配。目录和审批 owner 分别提供原请求关联与终态。原目录新增还须有服务分配键的回执映射。只有已有写入授权并取得按原目标及执行域回读的合同后，才执行新增办理、丢回执和规则消费验证。办理人身份沿 C 核验；监控只读结果按第 18 包登记。

### 同端点换边的历史步骤取证

在详情挂载中，保持同一原流程对象及历史步骤。把当前设计中的边由原边 A 改为同起止节点的后继边 B 后，点击 B 仍显示同端点的历史步骤。原边保留的对照也可按相同端点读取。现行点击按边选择，但钻取只用发、收节点过滤步骤。夹具中的旧边说明仅标识原样本，当前正式视图未提供实际执行连线映射。 [选边](../src/views/features/workflow/flow-runtime/detail/ui/use-flow-run-detail-page.ts#L92) · [步骤过滤](../src/views/features/workflow/flow-runtime/detail/ui/flow-run-detail-step-table.vue#L55) · [详情挂载](../tests/runtime/page/structured-config/workflow/flow-run-detail/bus-flow-detail-page-mount.test.ts)

获准原对象的步骤读取可单独签原步骤和当次端点范围。要签实际执行连线，由历史与设计责任方提供当时执行修订及服务认可的原连线关联，按业务原对象和步骤复核。只有当前设计边或端点一致时，保留已证步骤，实际执行边待核。对照按旧版使用原边、正式换为后继边及已移除原边三种状态。图的现态、端点钻取和历史实际选边各记录其原版本及证据。 [历史步骤与设计修订](../docs/architecture/appworks-functional-requirements.md#at-14-入口办理与历史证据分项)

**本地复验。** 现有夹具分别核目录原批次、监控行身份、工作台四视图登记、正式实例表单异常与完整空结果，以及命令丢回执后按原输入核验、零重发。正式环境的行标识、适用表单动作及原请求终态继续按 F-2 取证。 [目录原提交](../tests/runtime/page/structured-config/workflow/flow-design/flow-model-directory.test.ts) · [监控入口](../tests/runtime/application/flow-monitor/flow-monitor-page.test.ts) · [工作台登记](../tests/runtime/page/structured-config/workflow/flow-workbench-pagedata-contract.test.ts) · [实例及表单](../tests/runtime/page/structured-config/workflow/flow-run-page/flow-run-page-runtime.test.ts) · [命令未知回执](../tests/runtime/page/structured-config/workflow/flow-run-page/command/flow-run-command-resource.test.ts)
