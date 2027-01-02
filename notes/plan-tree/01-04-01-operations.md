# 01-04-01 公共运行与运维

[01-04 运行保障与故障恢复](01-04-operations.md#需求与源码覆盖) · [功能依据](../../docs/architecture/appworks-project-planning/requirements-traceability.md#f-01-04-01)

## 目标与边界

按企业、应用、页面版本、人员与事项受理反馈，分派至相应责任方。问题发起人查处置进度，独立使用者以原任务核恢复。

## 责任与前置

**平台运维负责人** 牵头。按原操作和真实运行范围接收事件，先确认影响边界再执行获准恢复。

## 工作内容

| 编号 | 功能 | 输入 | 办理 | 输出与接收方 | 失败判定 |
| --- | --- | --- | --- | --- | --- |
| 01-04-01-01 <a id="01-04-01-01"></a> | 问题、缓存与业务恢复 | 故障记录、目标键、可恢复版本 | 分别核清理、恢复和撤销的前置与回执 | 原业务用户重开目标确认结果 | 清理缓存被当作业务数据已恢复 |
| 01-04-01-02 <a id="01-04-01-02"></a> | 流程监控与日志查询 | 实例、节点、时间范围和本人入口 | 定位流程、办理及可查日志，核日志缺页 | 运维人员按授权反查原实例 | 仅有流程页面却认定已取得日志 |
| 01-04-01-03 <a id="01-04-01-03"></a> | 中断接续和反馈 | 原请求、结果分类及可查凭据 | 区分明确未执行、部分完成、未知及回读失败 | 接续人知道可办事项及禁止动作 | 未确认即重发或显示成功 |

## 交付与接收

实现分工见[01-01-03 应用壳与导航包](01-01-03-application-shell.md)、[01-01-04 SPARK 平台接入与数据 SDK 包项目](01-01-04-platform-adapters.md)、[01-01-05 平台组合宿主项目](01-01-05-platform-host.md)、[03-04-05 数据空间包](03-04-05-data-space.md)。[03-05 应用交付与工单联验](03-05-release.md)按实际范围独立复验。对应依据和缺口见[上级需求与源码覆盖](01-04-operations.md#需求与源码覆盖)。

## 验收标准

2027-01-02（01-04-01 收尾复核）。工作包 18。BUG、缓存、恢复和流程监控页仍在现行登记。恢复登记后按原业务键独立回读全部数据，主键不可读或登录范围变化时保持待核。参考仓元数据包同样没有独立日志页。G-12 的 `/api/logs/query` 按角色授权且不是 SPARK Data，不按角色直做日志页。01-04-01-01、01-04-01-02、01-04-01-03 仍待办，待实服样本、冷重开和独立签收。

2027-01-02（01-04-01-01，本地验证）。工作包 18，FR-18-01。恢复登记确认后，[全部数据独立回读](../../src/views/features/system/data-recovery/ui/recovery-business-readback.ts)按原业务键核对该行：恢复后须唯一可见，撤销后须离开全部数据。完整结果且每一行主键可读时，才区分已确认存在和已确认不存在。主键不可读、被遮蔽、查询拒绝、结果不完整或查询失败保持待核。登录范围在全部数据回读中变化时，查询 owner 以 `SPARK_EXECUTION_SCOPE_STALE` 失败关闭，[业务行回读](../../src/views/features/system/data-recovery/ui/recovery-business-readback.ts#L53)收成「原业务行读取失败」，空结果和仍在的原行都不算原行已消失。[登录范围反例](../../tests/runtime/application/data-recovery/data-recovery-page.test.ts#L1258)在原范围完整空查时确认不存在，范围变化后拒绝。[恢复页测试](../../tests/runtime/application/data-recovery/data-recovery-page.test.ts) 94 项通过。主键不可读、遮蔽、不完整、拒绝、换表和换库仍由原拦截点拦住。实服恢复样本、冷重开和独立业务签收仍缺。G-12 日志查询在获准只读会话返回分页容器，但后端按角色授权且不是 SPARK Data，未做日志页。

2026-12-19 第 1138 批（01-04-01，阶段本地验证）。工作包 18，运维阶段合并回归，预算一批。第 1118～1137 批共 61 文件，无删除或改名。BUG 处理与回读、缓存查询和命令、恢复登记与跨域接续、流程步骤与待办、数据包请求守卫为预期行为变化，测试、计划引用和大小基线随之更新。未发现需恢复的误删或待裁决差异。产品候选 36bf6fa59 的根测试 900 文件 19453 项、包测试 180 文件 3241 项通过。工程检查、构建、发布门禁及 ClassModel 逐分片比对通过。[实施台账](../data-space-retirement-ledger.md#g2-本地工作令队列)保留命令、提示及服务缺口。尚需获准人员按原企业、应用、实例和业务键复核真实恢复结果。

2026-12-19 第 1137 批（01-04-01-03，本地验证）。工作包 18，FR-18-01、AT-16。[BUG 保存结果未知](../../src/views/features/system/bug-manage/ui/bug-detail-dialog.vue#L11)只核原提交。核对字段现态后[关闭回到目录](../../src/views/features/system/bug-manage/ui/bug-manage-page.vue#L65)，继续提示未取得原保存回执，不接入已确认保存的回读队列。[缓存删除未知](../../src/views/features/system/cache-management/ui/cache-delete-confirmation.vue#L15)不再询问是否删除，键缺席不能确认原次。[BUG 挂载](../../tests/runtime/application/bug/bug-detail-dialog.test.ts#L520)核读取失败后重试、双击与关窗，仍仅一次保存。[缓存挂载](../../tests/ui/cache/cache-management-page.test.ts#L122)核切导航后只核原命令，仍仅一次删除。正式回执及跨实例恢复待原服务方证明。

2026-12-19 第 1136 批（01-04-01-01，本地验证）。工作包 18，FR-18-01、AT-16。[缓存页](../../src/views/features/system/cache-management/ui/cache-management-page.vue#L68)在选行前取原查询行证明，选择通知后复核实际点击行、导航和实例。[过滤后点击 B](../../tests/ui/cache/cache-management-page.test.ts#L258)只暂存 B，选择回到 A 时不暂存。命令只传键，故[同页可读键冲突](../../src/platform-adapters/resources/system/cache-management/cache-delete-command-resource.ts#L46)在[准备](../../tests/runtime/data-space/cache/cache-delete-command.test.ts#L126)和[派发](../../tests/runtime/data-space/cache/cache-delete-command.test.ts#L137)均拒绝，未发送时仍可取消。其他页及不可见范围的键唯一性与条件删除仍由服务端核实。

2026-12-19 第 1135 批（01-04-01-01，本地验证）。工作包 18，FR-18-01、AT-16。[来源分页](../../src/platform-adapters/resources/system/cache-management/cache-page-read-adapter.ts#L42)按请求大小分别核本页和下一页探测。任一[超量响应](../../tests/runtime/data-space/cache/cache-page-read-adapter.test.ts#L92)均拒绝整次读取，恢复后重新查。[真实页面挂载](../../tests/ui/cache/cache-management-page.test.ts#L230)使用正式场景和本地响应，搜索仅显示本页原行，不查询远端、不匹配探测页。翻页清空搜索，换分类从第一页重新读取。实际服务的分类、页大小、原键及回执仍待现场核实。

2026-12-19 第 1134 批（01-04-01-01，本地验证）。工作包 18，FR-18-01、AT-16。命令和分类须取得[本次正式查询结果](../../src/views/features/system/cache-management/ui/cache-management-page.vue#L106)才开放缓存工作区。[删除已确认](../../src/views/features/system/cache-management/ui/cache-management-page.vue#L85)后，列表延期、失效或导航往返均不解锁旧行。原导航可只读重试，切换目标时按新入口装配。[挂载验证](../../tests/ui/cache/cache-management-page.test.ts#L195)核一次派发、无重复删除及[初始化失效](../../tests/ui/cache/cache-management-page.test.ts#L223)。列表重读不能证明未知回执或业务数据恢复。

2026-12-19 第 1133 批（01-04-01-03，本地验证）。工作包 18，FR-18-01、AT-16。[独立按键回读](../../packages/spark-data/src/data-view/data-view.ts#L1930)固定来源、常驻范围及输入，允许目录翻页、筛选和排序。原列表刷新仍核完整条件。[回读一致后](../../src/views/features/system/bug-manage/ui/bug-manage-page.vue#L61)先点列表查询并重选详情，以新查询取得行证明。[跨层验证](../../packages/spark-data/src/tests/query/data-view-request-characterization.test.ts#L237)覆盖输入切换后恢复和销毁。[页面验证](../../tests/runtime/application/bug/bug-detail-dialog.test.ts#L468)覆盖保存后重开、翻页、仅列 B1 时按原键核 B2，保留当前结果且只保存一次。实服仍待原次证明。

2026-12-19 第 1132 批（01-04-01-03，本地验证）。工作包 18，FR-18-01、AT-16。保存已确认但回读失败时，[关窗](../../src/views/features/system/bug-manage/ui/bug-detail-dialog.vue#L68)将只读核对交给原页面。[目录](../../src/views/features/system/bug-manage/ui/bug-manage-page.vue#L68)按原问题键保留，按本页序号选择继续回读，未核清前同键不再进入编辑。读回不一致、原查询范围变化或迟到仍不能确认。未决核验不转成已确认保存。[挂载验证](../../tests/runtime/application/bug/bug-detail-dialog.test.ts#L379)覆盖双击、旧值、切域、[两笔分别核对](../../tests/runtime/application/bug/bug-detail-dialog.test.ts#L440)。仅限同一页面实例，页面释放后不保存本地副本，跨实例接续与正式签收仍需服务端原次证明。

2026-12-19 第 1131 批（01-04-01-01，本地验证）。工作包 18，FR-18-01、DX-05、AT-16。[目录详情](../../src/views/features/system/bug-manage/ui/bug-manage-page.vue#L103)交接本次实际触发行，按[原生定位键和正式问题键](../../src/views/features/system/bug-manage/model/bug-handler-assignment.ts#L99)核可读唯一，暂存行另核按原键索引的修改快照。[新指派](../../src/views/features/system/bug-manage/model/bug-handler-assignment.ts#L24)在选择和实际派发前复核完整人员查询、同类型人员键及姓名，历史保留和清空不要求重选。[挂载反例](../../tests/runtime/application/bug/bug-detail-dialog.test.ts#L292)覆盖问题键冲突、遮蔽、过期、候选不完整及派发中变化。[同键重查](../../tests/runtime/application/bug/bug-detail-dialog.test.ts#L348)旧动作拒绝后新行可打开。实际处理、按原键回读与其他问题未变仍待实服取证。

2026-12-18 第 1130 批（01-04-01-02，本地验证）。工作包 18，FR-18-02、DX-15、AT-16。[原图待办](../../src/platform-adapters/resources/system/workflow/manage/flow-run-detail/flow-run-detail-runtime.ts#L386)按已核对的步骤键分组，复用原步骤和待办行校验，逐行核派生表的模型、实例和接收节点。[步骤表](../../src/views/features/workflow/flow-runtime/detail/ui/tool/script.js#L30)只消费该次判定。[挂载反例](../../tests/runtime/page/structured-config/workflow/flow-run-detail/bus-flow-detail-page-mount.test.ts#L486)覆盖点击后至明细展示前改步骤、接收节点、模型、归属、待办键、人员或遮蔽节点。原标记不转给同键行，多人同一步骤仍显示待办。办理另核本人本次资格。

2026-12-18 第 1129 批（01-04-01-02，本地验证）。工作包 18，FR-18-02、DX-15、AT-16。[节点对照](../../src/platform-adapters/resources/system/workflow/manage/flow-run-detail/flow-run-detail-graph-projection.ts#L69)只在所属模型和节点键可读且唯一时展示徽标。可读步骤端点无法匹配时提示范围不全，隐藏端点不参与推断。[详情页](../../tests/runtime/page/structured-config/workflow/flow-run-detail/bus-flow-detail-page-mount.test.ts#L469)标明当前设计、可见步骤与待办，点击连线按两端筛选。[桌面和移动办理页](../../tests/runtime/page/structured-config/workflow/flow-run-page/flow-run-page-mount.test.ts#L1211)随图显示和撤下说明。[六项对照](../../tests/runtime/page/structured-config/workflow/flow-run-detail/flow-run-detail-runtime.test.ts#L291)含未完成步骤、不可读节点及非正式键。历史版本与实际路径仍须按原实例取证。

2026-12-22 [第 1276 批](../data-space-retirement-ledger.md#appworks-dialog-controls-1276)（01-04-01-02，本地已验）。[运行图步骤表](../../src/views/features/workflow/flow-runtime/detail/ui/flow-run-detail-step-table.vue#L10)随同名派生查询重建。[原弹窗](../../tests/runtime/page/structured-config/workflow/flow-run-detail/bus-flow-detail-page-mount.test.ts#L524)勾选后只增加匹配的作废行，节点切换到连线默认关闭，原查询未改，无办理写入。

2026-12-18 第 1128 批（01-04-01-02，本地验证）。工作包 18，FR-18-02、DX-15、AT-16。[图选择](../../src/views/features/workflow/flow-runtime/detail/ui/use-flow-run-detail-page.ts#L137)在切换当前行前核原图、本人可读的正式文本键、模型和有向连线两端。过期回调取消，隐藏标题只显示可读节点键。[设计行](../../src/platform-adapters/resources/system/workflow/manage/flow-run-detail/flow-run-detail-runtime.ts#L351)变化时撤图并关闭明细，原步骤办理资格另验。[挂载用例](../../tests/runtime/page/structured-config/workflow/flow-run-detail/flow-run-detail-runtime.test.ts#L219)覆盖同键旧图、重复、不可读、错模型、缺端点及已开连线变化。当前设计图仍不能证明历史执行修订或实际经过的连线。

2026-12-18 第 1127 批（01-04-01-02，本地验证）。工作包 18，FR-18-02、DX-15、AT-16。[步骤明细](../../src/views/features/workflow/flow-runtime/detail/ui/flow-run-detail-step-table.vue#L63)在原步骤及派生行变化通知时，分别核对[两次正式查询](../../src/platform-adapters/resources/system/workflow/manage/flow-run-detail/flow-run-detail-runtime.ts#L300)中可读的步骤键、模型、类型、状态、端点和参与人。任一方失效即撤下派生表，排序后按新查询核验。[挂载反例](../../tests/runtime/page/structured-config/workflow/flow-run-detail/flow-run-detail-step-table.test.ts#L247)覆盖双方同改、单边变化、少行及排序后变更，未改动时保留原表。

2026-12-18 第 1126 批（01-04-01-02，本地验证）。工作包 18，FR-18-02、DX-15、AT-16。[运行图](../../src/platform-adapters/resources/system/workflow/manage/flow-run-detail/flow-run-detail-runtime.ts#L342)从设计图加载前开始核原步骤和待办可见字段，其他实例待办只核归属。[状态投影](../../tests/runtime/page/structured-config/workflow/flow-run-detail/flow-run-detail-graph-projection.test.ts#L24)只认正式文本键与完成值 1 或其文本，待办优先。[时序反例](../../tests/runtime/page/structured-config/workflow/flow-run-detail/flow-run-detail-runtime.test.ts#L184)验证装配中拒绝变化、订阅间隙补核和展示期撤图。办理入口仍独立核原步骤，图不证明历史执行版本。

2026-12-18 第 1125 批（01-04-01-02，本地验证）。工作包 18，FR-18-02、DX-15、AT-16。[步骤钻取](../../src/platform-adapters/resources/system/workflow/manage/flow-run-detail/flow-run-detail-runtime.ts#L252)以原查询可证明属于本次节点、连线和状态范围的步骤键核缺行，逐行对账步骤状态、两次均可读的端点、参与人 ID 和办理状态。[挂载反例](../../tests/runtime/page/structured-config/workflow/flow-run-detail/flow-run-detail-step-table.test.ts#L194)覆盖总数自洽仍漏行、排序后缺行、状态变化和空节点。[人员对照](../../tests/runtime/page/structured-config/workflow/flow-run-detail/flow-run-detail-step-table.test.ts#L227)同名换键撤下派生明细，隐藏人员不从原行补出。历史执行修订、实际连线关联及日志三路正式查询仍须分别取证。

2026-12-18 第 1124 批（01-04-01-03，本地验证）。工作包 18，FR-18-01、DX-16。[恢复会话](../../src/views/features/system/data-recovery/ui/data-recovery-session.ts#L181)按原应用、库和表保留已确认登记的只读接续，切表清提示不清待办，未决请求仍先核原次。[独立读取](../../src/views/features/system/data-recovery/ui/data-recovery-session.ts#L451)沿用提交时的查询输入，读取期间选择变化即拒收，重读成功只移除本范围待办。[页面切表](../../tests/runtime/application/data-recovery/data-recovery-page.test.ts#L303)、[回执迟到](../../tests/runtime/application/data-recovery/data-recovery-page.test.ts#L999)、[两应用同键](../../tests/runtime/application/data-recovery/data-recovery-page.test.ts#L1033)及[切库再返回](../../tests/runtime/application/data-recovery/data-recovery-page.test.ts#L1054)验证不串读、不重发。仅限同一存活的运行实例，冷重开及业务结果待正式取证。

2026-12-18 第 1123 批（01-04-01-01、03，本地验证）。工作包 18，FR-18-01、DX-16。[登记回读](../../src/views/features/system/data-recovery/ui/recovery-registration-readback.ts#L20)新增只取原提交映射的正式键，撤销只取原登记键。独立视图以 rowid 替换默认状态过滤，核唯一可读行、应用、库、表、data_id 和数值状态 0／1。[丢回执](../../src/views/features/system/data-recovery/ui/data-recovery-session.ts#L322)要求原请求终态，只有同值现态仍待核。确认后缺行或字段不符可[只重读登记](../../tests/runtime/application/data-recovery/data-recovery-page.test.ts#L910)，[页面按钮](../../tests/runtime/application/data-recovery/data-recovery-page.test.ts#L310)不再提交。缺正式键不猜草稿键。列表读取与登记读取各保留失败原因。待正式服务补原次终态及原业务行和兄弟行的实际恢复／软删证据。

2026-12-18 第 1122 批（01-04-01-01，本地验证）。工作包 18，FR-18-01、DX-16。[恢复来源](../../src/views/features/system/data-recovery/ui/data-recovery-session.ts#L352)核软删视图的 table、dbname、dbid 和所选目录的 tblname、conName、conid、dbid。已读目录有同库同名歧义时拒绝恢复，确认后与首次派发前复核原目录字段。[撤销入口](../../src/views/features/system/data-recovery/ui/data-recovery-session.ts#L158)按默认列表限定可读的数值 0，另核写权限，[派发前](../../src/views/features/system/data-recovery/ui/data-recovery-session.ts#L276)复核原状态和撤销草稿。[来源错配](../../tests/runtime/application/data-recovery/data-recovery-page.test.ts#L842)、[目录歧义](../../tests/runtime/application/data-recovery/data-recovery-page.test.ts#L857)、[状态不符](../../tests/runtime/application/data-recovery/data-recovery-page.test.ts#L868)及[确认后状态改变](../../tests/runtime/application/data-recovery/data-recovery-page.test.ts#L894)均零写入。跨页同名消歧、服务端条件裁决、原登记和真实业务对象回读仍需分别取证。

2026-12-18 第 1121 批（01-04-01-01、03，本地验证）。工作包 18，FR-18-01。[缓存单键删除](../../src/platform-adapters/resources/system/cache-management/cache-delete-command-resource.ts#L70)将原查询、原行、缓存键与当前删除许可的检查交给[正式模型命令](../../packages/spark-data/src/query/formal-owner/request/runtime-api.ts#L405)。[传输观测](../../packages/spark-data/src/query/formal-owner/query/query-cache.ts#L144)在拦截器后、进入传输前复核，准备阶段明确拒绝可取消，已发丢回执或无派发观测时不能按未发重试。[包内对照](../../packages/spark-data/src/tests/dataset/command/model-command-dispatch.test.ts#L22)与[缓存消费者](../../tests/runtime/data-space/cache/cache-delete-command.test.ts#L106)覆盖切域、改选、撤权、改分类及准备失败。服务方仍须提供按原命令核终态的合同与样本。

2026-12-18 第 1120 批（01-04-01-01，本地验证）。工作包 18，FR-18-01。[正式分页](../../src/platform-adapters/resources/system/cache-management/cache-page-read-adapter.ts#L45)只把探测结果用于下一页提示。[重复键](../../tests/runtime/data-space/cache/cache-page-read-adapter.test.ts#L51)不并入当前页，翻页时按当时结果显示新行或[空页](../../tests/runtime/data-space/cache/cache-page-read-adapter.test.ts#L80)，不推算总数。[分类切回](../../tests/runtime/data-space/cache/cache-page-read-adapter.test.ts#L66)分别在本页和探测请求中复验，旧结果均未进入视图。正式样本仍须分别核本页、后一页和命令原次结果。

2026-12-18 第 1119 批（01-04-01-01、03，本地验证）。工作包 18，FR-18-01、AT-16。[原键回读](../../src/views/features/system/bug-manage/model/bug-save-readback.ts#L20)按保存时的问题键、处理人键与姓名、状态及实际修改字段发起独立查询，复核原执行范围及新查询可读性。[详情反馈](../../src/views/features/system/bug-manage/ui/bug-detail-dialog.vue#L75)仅在回执和回读均通过时返回 saved。[缺行、旧值、不可读和读取失败](../../tests/runtime/application/bug/bug-detail-dialog.test.ts#L211)保留确认信息，只可重读或关闭。切域后迟到结果不采纳，未决后现态一致仅显示核对结果。正式接续须取得服务端原次证明、原键回读和其他问题未变的实服样本。

2026-12-18 第 1118 批（01-04-01-01，本地验证）。[BUG 详情](../../src/views/features/system/bug-manage/ui/bug-detail-dialog.vue#L58)重开待提交行时使用原视图的 pending 模式，允许核对后保存或放弃本行修改。[处理人指派](../../src/views/features/system/bug-manage/model/bug-handler-assignment.ts#L62)用编辑前快照区分历史人员与新指派。DataTable 仅为新写复核原查询、问题键、暂存行、人员 ID 和姓名，人员重查或页面释放后未发新写被拦。[暂存重试](../../tests/runtime/application/bug/bug-detail-dialog.test.ts#L137)核改名拒绝和恢复后一次提交，[回执中断](../../tests/runtime/application/bug/bug-detail-dialog.test.ts#L187)只核原 BUG，不要求重选或重复写入。回读与反馈见第 1119 批。

第 1095 批（01-04-01-01，本地验证）。[选择缓存行](../../src/views/features/system/cache-management/ui/cache-management-page.vue#L59)时记住导航变更次数，切应用或换节点再返回后，[确认框](../../src/views/features/system/cache-management/ui/cache-delete-confirmation.vue#L29)禁止新派发，仍可取消未发命令。[两项反例](../../tests/ui/cache/cache-management-page.test.ts#L161)均零提交。[已发结果未知](../../tests/ui/cache/cache-management-page.test.ts#L122)保留原命令核验，实服仍缺按该命令查终态的合同及样本。

2026-12-16 第 763 批（01-04-01-03）。[恢复会话](../../src/views/features/system/data-recovery/ui/data-recovery-session.ts#L497)分别保留登记确认、后续处理失败和两个列表的回读异常。[恢复与撤销](../../tests/runtime/application/data-recovery/data-recovery-page.test.ts#L813)经保存完成回调抛错、来源拒读、登记列表返回失败后，仍能同时查看三项原因。再次核验不重发、不重读，切换应用隐藏原诊断。此处核本地登记结果，业务恢复及冷重开仍须原使用者独立核实。

2026-12-16 第 762 批（01-04-01-02）。[流程监控入口](../../src/views/features/system/flow-monitor/ui/flow-monitor-page.vue#L45)在原查询行上核可见的实例和模型键，拒绝首尾空白及非有限数字，不把裁剪后的键传给详情或办理页。[四个挂载反例](../../tests/runtime/application/flow-monitor/flow-monitor-page.test.ts#L46)先核第二行原值再点击，均停留在监控页，零跳转、零保存。旧链接的单值别名及空白兼容仍按原路由合同处理。独立日志查询仍待平台服务方提供正式入口、本人可查范围、分页和追踪合同，按原实例复验缺页及跨应用隔离。

2026-12-16 第 761 批（01-04-01-01）。[恢复与撤销](../../src/views/features/system/data-recovery/ui/data-recovery-session.ts#L76)要求范围和业务键非空、文本无首尾空白、数值有限，拒绝裁剪后匹配。恢复按钮也先核当前应用、数据库及表。[原行变化](../../tests/runtime/application/data-recovery/data-recovery-page.test.ts#L765)及[模拟查询直接返回异常键](../../tests/runtime/application/data-recovery/data-recovery-page.test.ts#L791)时禁用对应操作，不确认、不派发。数字零仍能撤销一次。登记确认与原用户重开业务对象分开验，本批未验证实服结果。

2026-12-15 第 559 批（01-04-01-03，本地）。[授权列表刷新期间](../../src/views/features/application/enterprise-app-auth-application/ui/app-auth-list-refresh.ts#L12)暂停该视图旧行办理，失败后保留提示，原列表重新取得有效查询结果后按当前行权限恢复。[取消和审核反例](../../tests/runtime/application/enterprise-app-auth/enterprise-app-auth-receipt.test.ts#L82)模拟首次刷新失败、再次读取成功，各只写一次。实服跨会话结果待验。

2026-12-15 第 558 批（01-04-01-03，本地）。[列表刷新](../../src/views/features/application/enterprise-app-auth-application/model/enterprise-app-auth-application-model.ts#L318)按原申请或审核结论独立报告读取失败，关闭窗口不推断提交结果，刷新不重发操作。[模拟取消与拒绝](../../tests/runtime/application/enterprise-app-auth/enterprise-app-auth-receipt.test.ts#L82)确认各写一次，现行失败提示仅保留保存确认，关系状态另查。列表刷新不证明双方原键回读，仍需实服取证。

2026-12-15 第 557 批（01-04-01-03，本地）。[原提交未生效](../../src/views/features/application/enterprise-app-auth-application/model/enterprise-app-auth-application-model.ts#L306)后，申请、我的申请和审核仅在原草稿清理成功后提示重新办理。保留或未清理时不重置、不刷新，区分批次释放情况。我的申请列表刷新失败仍展示核验结论。[三页模拟](../../tests/runtime/application/enterprise-app-auth/enterprise-app-auth-receipt.test.ts#L46)与[数据层草稿验证](../../packages/spark-data/src/tests/crud/validation/query-save-receipt-identity.test.ts#L248)分开取证，实服终态与冷重开未验。

2026-12-15 第 556 批（01-04-01-03，本地）。[授权原次核验](../../src/views/features/application/enterprise-app-auth-application/model/enterprise-app-auth-application-model.ts#L250)将申请、我的申请和审核的待核目标绑定原视图、数据集、批次及唯一记录键。[三页反例](../../tests/runtime/application/enterprise-app-auth/enterprise-app-auth-receipt.test.ts)覆盖同键换批、同批换键均零核验，恢复原日志后只读核验且不重发。冷重开与原请求终态仍待服务方提供正式合同和样本。

2026-12-15 第 555 批（01-04-01-02，本地）。[详情摘要](../../src/views/features/workflow/flow-runtime/detail/ui/use-flow-run-detail-page.ts#L35)复用工作台实例核验。原查询须完整、唯一，实例和模型均可读且与入口一致，才展示摘要并读取运行图。摘要同键重查撤下旧图和办理入口，[办理跳转](../../src/views/features/workflow/flow-runtime/detail/ui/flow-run-detail-page.vue#L58)再次核原查询及显式原步骤，实际办理仍须单独核步骤和个人动作。[挂载反例](../../tests/runtime/page/structured-config/workflow/flow-run-detail/bus-flow-detail-page-mount.test.ts#L414)覆盖点击前改型、同键重查等，[缺页重试](../../tests/runtime/page/structured-config/workflow/flow-run-detail/bus-flow-detail-page-mount.test.ts#L440)由新实例各读一次步骤和待办。此为本地证据，G-12 独立日志合同仍缺。

2026-12-15 第 554 批（01-04-01-02，本地）。[流程运行图](../../src/platform-adapters/resources/system/workflow/manage/flow-run-detail/flow-run-detail-runtime.ts#L55)要求实例键和模型键，步骤与待办分别核对总数、是否还有下一页及原查询。设计图返回后重核两次查询与参数。[节点状态](../../src/platform-adapters/resources/system/workflow/manage/flow-run-detail/flow-run-detail-runtime.ts#L167)只取本实例可读证据，外实例步骤阻断钻取，其他实例的同节点待办不覆盖本实例状态。[字段反例](../../tests/runtime/page/structured-config/workflow/flow-run-detail/flow-run-detail-runtime.test.ts#L73)和[详情页缺页提示](../../tests/runtime/page/structured-config/workflow/flow-run-detail/bus-flow-detail-page-mount.test.ts#L67)已本地验证。仍需核原摘要与运行图、办理目标一致。G-12 的日志搜索、TraceId 链路及队列分别待服务方提供正式场景、授权节点、读取合同和计数或采样证据，按 AT-16 分项复验，不能以流程图签收。

2026-12-15 第 553 批（01-04-01-01，本地）。[平台读取](../../packages/spark-app/src/router/platform-navigation-session.ts#L23)观察到入口停用后，结束对全部旧读取的等待。应用导航仍按原次选择、登记顺序和登录范围校验后提交。[平台请求尚未返回](../../tests/runtime/auth-nav/navigation/dynamic-router-platform-pages.test.ts#L243)时应用可先装载，旧请求迟到失败不触发公开导航回退。入口仍有效时错误继续上报。[重叠请求](../../packages/spark-app/src/tests/router/dynamic-auth-fallback.test.ts#L90)中任一发现停用即撤回原登记，重新启用后新读取独立。未中止底层网络请求，非响应式开关仍需一次访问或请求结束才能观察停用。

2026-12-15 第 552 批（01-04-01-01，本地）。[平台导航](../../packages/spark-app/src/router/platform-navigation-session.ts#L23)对响应式入口分别监听读取与登记期间的停用。[首读中停用再启用](../../tests/runtime/auth-nav/navigation/dynamic-router-platform-pages.test.ts#L224)丢弃旧平台树，应用导航仍提交。[已开平台页](../../tests/runtime/page/runtime/system-page-identity-tabs.test.ts#L416)停用后撤回页面及标签，重新登记再开使用新实例。[非响应式开关](../../packages/spark-app/src/tests/router/dynamic-auth-fallback.test.ts#L108)在访问时复核，拒绝旧平台实例、菜单和系统页直链，保留同名应用页。两次读取之间未被观察到的开关变化仍需宿主通知。此处验证系统页宿主开关，不证明个人平台授权或服务端撤权。

2026-12-15 第 551 批（01-04-01-01，本地）。[按 ID 查系统页](../../packages/spark-app/src/router/system-page-identity/system-page-identity-resolver.ts#L287)与按路由查询共用登录和应用范围检查。[实例池](../../packages/spark-app/src/router/system-page-identity/system-page-identity-pool.ts#L174)以原登记区分公开与受保护页面。旧会话失效立即停止提供受保护实例，查询不清除原待核状态，正式撤销或换域由导航提交释放。[同项目换会话、读取中换会话及退出](../../tests/runtime/page/runtime/system-page-identity-tabs.test.ts#L727)均不返回旧实例。同范围暂时读取失败保留原草稿，[公开登录页](../../packages/spark-app/src/tests/router/dynamic-auth-fallback.test.ts#L137)可在新导航提交前访问。未据此认定实服撤权或冷重开已验收。

2026-12-15 第 550 批（01-04-01-01，本地）。[恢复页行操作](../../tests/runtime/application/data-recovery/data-recovery-page.test.ts#L273)用真实表格和按钮提交 APP / DB1 / T2 下的 DEL。模拟回执丢失时，原系统页实例仍在，主动切换所用的全池检查和单页关闭均拒绝，恢复按钮禁用。点击核验只查原登记视图及原批次，业务写入共一次，[确认后可关闭](../../tests/runtime/application/data-recovery/data-recovery-page.test.ts#L322)。路由由实例池快照提供。本例不证明身份撤销后可保留旧页面，也未验证跨版本重建或实服恢复。

2026-12-15 第 549 批（01-04-01-01，本地）。[原恢复批次](../../src/views/features/system/data-recovery/ui/data-recovery-session.ts#L438)丢回执时保留登记或撤销操作，按原批次核验，明确拒绝仍按失败处理。[结果提示](../../src/views/features/system/data-recovery/ui/data-recovery-session.ts#L104)仅在原应用、数据库和表展示详情。[同表换应用](../../tests/runtime/application/data-recovery/data-recovery-page.test.ts#L729)后仅提示原范围待核，再次尝试不重发，确认不刷新新列表。[切库](../../tests/runtime/application/data-recovery/data-recovery-page.test.ts#L752)后隐藏旧确认及回读错误。当前证据来自存活的原 DataSet 与模拟执行方，冷重开和跨发布版本仍须按原请求向正式执行方核终态及真实业务结果。

2026-12-13 第六十二批（01-04-01-01，1 批）恢复与撤销从本地暂存到首次派发复核原业务行和原选择。改指、换应用均零写入，清理本次草稿，原批次核验仍不重发。[首次派发用例](../../tests/runtime/application/data-recovery/data-recovery-page.test.ts#L674)覆盖原数据改指、草稿被替换和应用切换，恢复与撤销共六例。

2026-12-13 第六十一批（01-04-01-01，1 批）核软删除列表的表、库和库标识。非有限数字不得派发，读取中目标改变不得安装旧结果，按新目标重查可用。撤销恢复前核可读的原业务数据键，确认期间同登记改指时零提交。[撤销反例](../../tests/runtime/application/data-recovery/data-recovery-page.test.ts#L646)改前写入一次，改后零写入。[迟到与非法输入](../../tests/runtime/application/data-recovery/data-recovery-page-read-adapter.test.ts#L46)复核底层既有保护和新目标请求。

2026-12-13 第六十批（01-04-01-01，1 批）核缓存删除原次回执。非标量状态不得确认，核验未知结果不重发。验证同实例来源绑定、分页、撤权和原页面。[两项数组回执反例](../../tests/runtime/data-space/cache/cache-delete-command.test.ts#L97)改前误判成功，改后重复核验累计一次删除。

从原故障追到关联办理和实际受影响用户，核一个恢复成功项和一个仍待确认的分项。

## 异常与恢复

结论未知停止写入，保留服务回执与原对象，恢复人依据可查证的终态接续。
