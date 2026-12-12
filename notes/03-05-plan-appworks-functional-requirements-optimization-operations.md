状态：draft

# 计划 03-05 · 系统运维

依据原工作包职责、当前源码与正式证据推进，对应工作包、用例和前置以父计划为索引。 [父计划](03-plan-appworks-functional-requirements-optimization-structured-resources.md) · [归档总计划](archive/plans/plan-appworks-functional-requirements-optimization.md) · [需求说明书](../docs/architecture/appworks-functional-requirements.md)

## 18 系统运维

**BUG 原行保存（FR-18-01，DX-16）。** 场景绑定 `Base_Bug_Info`，标准详情对同一个列表 DataView 按原键编辑。`CompleteUserID` 直接取本场景 `Base_UserInfo.ID` 的原类型及唯一可读候选，选中姓名作为冗余字段与原问题同次写回。当前公共编辑器确认原视图、原键和分项回执后关闭，未另发按原键读回。隔离中，在实际传输准备阶段撤掉处理人候选并刷新，原证明失效后仍派发旧键及姓名。原回执确认后同键变值或缺行仍正常关闭。正式 BUG 场景未配置强制原请求回执，当前未知核验无额外后置查询；隔离中模拟原请求未写入，独立改成相同处理人键和姓名后本地结算为已保存，未改变的对照保持待核，两组均零重发。历史实服只留列表、搜索、详情及取消。正式恢复按权威原请求、字段与按原键重开分别取证。 [公共编辑器](../packages/spark-component/src/components/containers/support/crud/useDataViewRecordEditing.ts#L157) [BUG 场景](../config/pages/system/bug-manage/pagedata.json) · [正式详情](../src/views/features/system/bug-manage/ui/bug-detail-dialog.vue) · [历史实服](archive/ledger/ledger-history-part-10.md#2026-11-11-系统运维迁移bug管理) · [同次处理人回归](../tests/runtime/application/bug/bug-detail-dialog.test.ts)

**缓存原操作（FR-18-01，DX-16）。** 类别 `val` 作为 `prefix`。分页适配器分别读取当前页和后一页，后一页仅提供是否可达，失败时保留不可确认，页面查找限当前页。历史获准缓存列表未授删除。现行单键命令需要可读的原 cacheKey 和本次原行的正式删除许可。列表未声明行主键时保持原模型合同。本地命令号不随命令 wire 提交。单行可读的 `Code=200` 及 `Type=success` 即形成客户端确认，原键和具体结果仍须按合同核对；保存后只刷新当前页。隔离证据中，成功字段可与保留原键同时出现，业务 403 进入待核，HTTP 准备期间从原行切换到另一行仍派发原键。服务方须明确实际未应用、已接纳、已确认结果以及原操作和缓存版本的回查。用独占可删除样本分别验明确未发、拒绝、已发丢回执、同名再生、页位移及其他键不变。获准实施时在实际传输前复验原行证明及动作，无有效原证明时零派发。 [缓存分页](../src/platform-adapters/resources/system/cache-management/cache-page-read-adapter.ts) · [命令与回执](../src/platform-adapters/resources/system/cache-management/cache-delete-command-resource.ts) · [缓存宿主](../src/views/features/system/cache-management/ui/cache-management-page.vue) · [真实适配器夹具](../tests/runtime/data-space/cache/cache-delete-command.test.ts) · [分页夹具](../tests/runtime/data-space/cache/cache-page-read-adapter.test.ts) · [页面待核夹具](../tests/ui/cache/cache-management-page.test.ts)

**恢复源、登记及业务行（FR-18-01，DX-16）。** 软删除视图按原应用、库、表和 `pageParam` 分页，无通用原键过滤。历史 D99 样本的服务回包 `primaryKeyField:null`，即使页面可读某一列也无法证明该列可作为正式业务键。当前守卫要求一个明确且可读的正式键，将它写入原登记 `data_id`。登记以 `rowid` 独立定位，撤销写 `status=1`，默认列表只查 0。隔离对照中，确认期间源读取失效会被拒绝。暂存后源读取失效但应用、库、表相同时，当前仍以旧 `data_id` 发出登记。验收在暂存后和实际派发前核原来源证明及捕获字段。已确认的恢复或撤销先按原登记键和原域独立核状态及 `data_id`，再从有权业务视图按原业务键读实际结果。未知只核原批次，分页缺行单列。 [恢复会话](../src/views/features/system/data-recovery/ui/data-recovery-session.ts) · [软删分页](../src/platform-adapters/resources/system/data-recovery/data-recovery-page-read-adapter.ts) · [缺键和独立登记证据](archive/ledger/ledger-history-part-01.md#aw03-data-recovery-paired-readback-20261129) · [恢复登记与撤销夹具](../tests/runtime/application/data-recovery/data-recovery-page.test.ts)

**监控及人员引用（FR-18-02，DX-15、DX-05）。** 从原流程列表和本次原对象核实例、模型与详情或办理跳转。创建人按原 `CrtUserID` 和获准 `Base_UserInfo` 的业务引用及正式查询键只读反查。AT-16 验同名、重复、字段不可读与刷新失败。监控捕获原 `rowid/WFMID`，详情摘要仍使用列表视图，监控场景未把两个键声明为该列表的正式过滤。挂载对照把列表设为另一可读对象或含原对象的两行，详情标题保持原对象、摘要仍显示另一对象，原对象专用视图未读，运行图和「前往办理」仍显示。另以只有对象及模型的路由打开办理并点击，虽已读取正式步骤行，仍因缺本次 `stepid` 拒绝。对账 AT-14 时，分别核监控读取、实际摘要与图的归属、原步骤定位和审批许可。图还应逐来源核步骤及待办的字段许可和结果完整性。隔离装配仅给一页中的部分步骤，或返回步骤原值但同时标记状态字段不可读时，当前仍可生成已完成徽标，未调用字段与结果证明。生产事实以实际返回投影和许可为据。 [运行图装配](../src/platform-adapters/resources/system/workflow/manage/flow-run-detail/flow-run-detail-runtime.ts#L65) · [详情装配夹具](../tests/runtime/page/structured-config/workflow/flow-run-detail/flow-run-detail-runtime.test.ts) [摘要及读取](../src/views/features/workflow/flow-runtime/detail/ui/flow-run-detail-page.vue#L49) · [监控场景](../config/pages/system/flow-monitor/pagedata.json#L20) · [办理步骤校验](../src/views/features/workflow/flow-runtime/run-page/ui/use-flow-run-page.ts#L238) · [详情及办理夹具](../tests/runtime/page/structured-config/workflow/flow-run-detail/bus-flow-detail-page-mount.test.ts) [人员与治理计划](02-plan-appworks-functional-requirements-optimization-governance-identity.md) · [正式监控页](../src/views/features/system/flow-monitor/ui/flow-monitor-page.vue) · [监控独立读取](archive/ledger/ledger-history-part-01.md#flow-monitor-creator-retry-20261129)

**日志三路读取（FR-18-02，DX-16，G-12）。** D99 原授权节点的 `conid` 可读且为空，当前缺原生宿主与正式场景。历史 OpenAPI 确认存在搜索、TraceId 和队列三个条目，当次未发这些业务读取。各用获准原资源，核搜索条件、范围和字段脱敏，链路独立按 TraceId 和本次完整性读取，队列按本次进程及采样单独核许可和状态。沿留存参考对照验旧搜索晚到、链路总数 1001 只返 1000、队列查询拒绝或正式停机。未绑定、无权、坏回执、未读全和正式零条各保留其依据。导出另需正式许可、范围及产物。六个新增蓝图节点及其中四个现行宿主页的总口径沿第 14 包。 [原节点与现状](archive/ledger/ledger-history-part-03.md#d99-added-entries-current-routing) · [日志读取合同与参考反例](archive/ledger/ledger-history-part-03.md#d99-added-entry-query-contract-20261125) · [第 14 包交接](04-04-plan-appworks-functional-requirements-optimization-service-channels.md)

**恢复条件。** 已有授权材料可先独立核 BUG 原问题、缓存原行及监控原实例。数据恢复先用原登记和获准现存对象取得精确业务键及原状态，再由服务确认条件派发、独立回读和真实下游。缓存另取原命令权威结果和可验证的目标版本。日志的蓝图及数据空间方确认正式绑定后，由三类服务方逐项给许可、分页和脱敏合同。实服写入沿各自正式获准样本和原工作包验收。


## 恢复原登记和日志独立读取复验

对应 [AT-16 恢复与日志分项](../docs/architecture/appworks-functional-requirements.md#at-16-恢复与日志分项)。BUG 与监控路径按上文核原问题、处理人及流程对象。当前无日志原生宿主。留存网关登记证明路由及响应模型存在，个人三项读取许可及业务结果仍须分别核验。 客户端失败记录先核原调用与观察页面的差异。正式运维入口在明确 `requestId` 到 `traceId` 的权威映射及当前查询权限后，才从诊断继续到原日志链。缺关联或收录凭证时按各自状态登记。 [诊断来源及证据范围](01-03-plan-appworks-functional-requirements-optimization-quality-evidence.md#nfr-05-原请求与日志证据)

| 复验项 | 当前证据 | 接续及反例 |
| --- | --- | --- |
| 缓存对账 | 下一页探测只报告是否非空，不对前后页 key 去重或证明同一快照。隔离条件下探测可返回与当前页重复的键。 | 对照跨页变动和页间重复。对单键操作分别核原回执、相同键不同版本、明确拒绝和当前可读结果。搜索范围及缺键只覆盖相应读取。 [分页适配](../src/platform-adapters/resources/system/cache-management/cache-page-read-adapter.ts) · [缓存页回归](../tests/runtime/data-space/cache/cache-page-read-adapter.test.ts) |
| 恢复登记及业务消费 | 撤销捕获登记、执行域和状态，当前提交只改 `status`，原 `data_id` 未进入撤销捕获。提交后刷新软删及已恢复列表，业务的获取表数据只在选中页签时读。两列表读取成功并不核对原登记字段或原业务结果。原查询仍有效且未启用严格回执时，数据库默认核验可采用匹配当前状态，权威原提交依据待服务合同。 | 由服务给权威原登记裁决和获准业务键。分别检查同登记键改指 `data_id`、另一写入形成同样状态、原登记读回失配及过滤使原行不出现。原登记单对象回读和独立业务读取按原域、键及状态分别取证。 [登记捕获与提交](../src/views/features/system/data-recovery/ui/data-recovery-session.ts#L145) · [默认状态范围](../config/pages/system/data-recovery/pagedata.json) · [既有实服只读](archive/ledger/ledger-history-part-01.md#aw03-data-recovery-paired-readback-20261129) |
| 搜索和链路 | 留存网关将检索与 TraceId 链路分别登记。响应模型同名，链路操作仅列原路径参数。参考页隔离对照有旧搜索覆盖当前链路，以及链路读 1,000 行、总数 1,001 却复用普通列表分页。历史遗留查询的成功零条只说明那两次查询。 | 先按原节点取正式场景及两视图许可，分别核 `traceId` 与 `requestId`，当前页计数和全集统计分别取证。独立打开同一 TraceId，核当前范围和正式续读合同，缺续读则保留不完整。复验错键、迟到、重复和部分可见。 [搜索和链路留存](archive/ledger/ledger-history-part-03.md#d99-added-entry-query-contract-20261125) · [遗留查询边界，第 1748 行](archive/ledger/ledger-history-part-10.md) |
| 队列采样 | 静态索引登记指标读取和独立的指标重置。历史网关登记的队列读取在 `/admin` 下，主仓开发代理只承接同源 `/api`，已上线应用入口的同源映射尚待发布确认。 | 发布方先明确正式同源读取映射。获准查看者按原进程及采样时点核零积压、停止、拒绝、采样失效和独立重开。查看验收只用获准的指标查询。 [现行同源约束](../docs/architecture/system-architecture.md) · [代理配置](../vite.config.ts#L110) · [队列读与重置源索引](../backend-api-contracts/lowcode-endpoint-ledger.json#L13) |

### 日志导出的实际范围与产物

FR-18-02 的适用导出由发布及日志服务方确认有无正式获准入口、动作、筛选范围、全集口径和字段合同。已有搜索、TraceId 或队列只读各可先证实原入口及已读范围。缺导出入口、实际动作许可或字段证明时，待验该分项且零导出派发。获准正式导出另核当次原请求、服务回执或任务结果以及独立重开的实际产物。对照当前页与完整获准集合、不可读和脱敏字段、同名旧产物与本次新产物。原请求未知只按原次核验，禁止以重复导出补凭据。

## 恢复来源、缓存派发与监控节点

**BUG 同一处理人的键和姓名。** 在实际详情保存中，同步姓名前选中 U2。隔离事件在姓名写入同一 DataView 草稿时把处理人改为 U3，最后提交 U3 和 U2 的姓名。清除处理中注入同样的新选择时，最后提交 U3 和空姓名。普通重新指派对照则提交同一人的键和姓名。另按原问题键读取确认模拟持久结果。应按本次成对捕获核人员、字段、候选读取与实际派发。重新指派、清除及保留历史各用自身条件，晚到的修改保留并按原意图复核。 [处理人同步](../src/views/features/system/bug-manage/ui/bug-detail-dialog.vue#L45) · [实际详情夹具](../tests/runtime/application/bug/bug-detail-dialog.test.ts)

**源查询与恢复登记。** 会话的软删视图先按另一库和表的新上下文形成可读结果，目录仍选原库和原表。两个读取证明分别有效，仍可将该业务键登记到当前目录所属库和表。匹配范围正控通过。现有级联把目录 `tblname` 和库输入交给读取，登记使用目录原 `rowid`。同库同名目录行的正式区分方式须由服务给定。撤销入口在模拟回包中收到匹配原域但状态为 2 的原登记，也确认为撤销并写为 1，正常状态 0 的对照通过。现行默认列表只请求状态 0。恢复以同一正式目标约束来源读取与登记派发，撤销需证明原登记、原业务键及服务允许的前置状态。两者再由实际业务读取核回。 [恢复会话](../src/views/features/system/data-recovery/ui/data-recovery-session.ts#L99) · [目录与级联](../config/pages/system/data-recovery/pagedata.json#L70) · [会话夹具](../tests/runtime/application/data-recovery/data-recovery-page.test.ts)

**缓存的明确零派发。** 正式模型命令调用前，缓存适配已把意图标为已派发。隔离传输在请求准备时明确拒绝，实际删除为零，原键均保留，命令仍转为未知。之后核验保持零删除。本地模型校验失败的既有对照可明确取消，已发丢回执的既有对照保持未知。应由实际传输边界产生命令已派发证明。明确未发、服务拒绝、派发后未知及已确认结果分别处置。原回执之后，再按原缓存键、版本或服务确认的对象独立读取。 [命令意图与分类](../src/platform-adapters/resources/system/cache-management/cache-delete-command-resource.ts#L44) · [缓存命令夹具](../tests/runtime/data-space/cache/cache-delete-command.test.ts)

**运行图与步骤表。** 同一流程实例和同一步骤键下，隔离待办记录的节点改为 N2，步骤接收节点仍是 N1。图给 N2 标待办，N1 钻取的该步骤仍显示待办。节点一致时两处对齐。另让待办读取失败，步骤视图成功读到原步骤，当前页面报错且无图与步骤钻取。正式验收按原对象、步骤键和已确认的设计节点关系对账。步骤读取、待办读取、聚合图和实际办理分别保留证明，缺一路时明确标记不可判定的部分。 [节点徽标](../src/platform-adapters/resources/system/workflow/manage/flow-run-detail/flow-run-detail-graph-projection.ts#L28) · [钻取待办](../src/views/features/workflow/flow-runtime/detail/ui/tool/script.js#L25) · [装配与独立读取](../src/platform-adapters/resources/system/workflow/manage/flow-run-detail/flow-run-detail-runtime.ts#L61) · [实际详情挂载](../tests/runtime/page/structured-config/workflow/flow-run-detail/bus-flow-detail-page-mount.test.ts)

**日志实际接入。** 当前端点源码索引有搜索、TraceId 与队列指标，主仓导航、系统场景及正式读端仍缺对应登记。`/api/logs/batch` 在消费索引中关联的是测试参数。历史网关登记只支持当时的路由证据。正式接续分别取原搜索的条件与全集口径、原 TraceId 的完整成员，以及原队列进程和采样时点的指标。只有当次授权与结果满足自身分项，才向下游交付。 [搜索及链路源索引](../backend-api-contracts/lowcode-endpoint-ledger.json#L3924) · [消费索引](../backend-api-contracts/appworks-consumer-ledger.json#L656) · [现行系统场景](../config/pages/system-scenarios.json)
