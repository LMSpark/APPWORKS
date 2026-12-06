状态：implementing

# SPARK Data 保存批次归属与原结果恢复

## 2026-12-06 第 16 包流程设计的数据库和文件原回执

本批已实施并完成隔离入口烟测，实服业务验收待服务终态合同。基线为远端 main `b5214cf4bd55a0fc3bdab0742cfa8d82fb929e21`。从 87F0 正式目录打开 6E462 设计，当前流程模型、节点、连线、表单及节点授权经同一个正式数据库 owner，EJ2 图文件经原文件 owner。旧编排将数据库和文件交给一次普通保存，调用处缺少显式的阶段确认条件。改前实测数据库回执丢失后以匹配行值结算，工作区回读失败后仍刷新目录。

冻结本次整组草稿、执行域和原视图，数据库分项确认后才首次提交设计文件。数据库丢回执只核原请求终态，文件按原文件身份及提交字节核验。同一批次的已确认结果和未发送草稿继续保留，后续写入需要用户再次明确保存。设计回读失败保留已确认回执，并停止向目录报告工作区已重开。验证数据库拒绝和断线、数据库确认后文件断线、后续草稿、正式浏览器入口及独立重开。实服业务记录和文件内容用隔离样本提供。

- 改前类型检查退出 0。定向 30 项复现两处故障。最终流程设计 11 套 72 项、流程及相邻消费者 81 套 1,039 项、SPARK Data 67 套 1,672 项通过。数据库丢回执只读取原键并保留待核，文件未派发。数据库明确拒绝时保留本地草稿。数据库已确认而文件回执丢失时，只读原文件并比对提交内容，晚到编辑留到下次保存。工作区重读失败保留已确认状态，独立读取恢复后才刷新父目录。 [改前反例](../artifacts/.responsibility-layout-implementation/f-flow-design-original-phase-receipt-release/red.log) · [定向烟测](../artifacts/.responsibility-layout-implementation/f-flow-design-original-phase-receipt-release/focused-final.log) · [合并验收](../artifacts/.responsibility-layout-implementation/f-flow-design-original-phase-receipt-release/combined.log) · [数据层](../artifacts/.responsibility-layout-implementation/f-flow-design-original-phase-receipt-release/data.log)
- 正式数据库终态接口仍缺失。由源服务责任方提供按原请求标识读取目标、分项和终态的合同后，再验数据库丢回执结算、真实业务写入及重开。现阶段业务样本由本地隔离服务提供。
- 领码科技 wangtao 在 Edge 从正式授权菜单进入原流程目录和工作区。三个独立浏览器实例验证了数据库丢回执时只按原键读一次且文件零发送、文件丢回执时比对原文件且只上传一次、工作区回读失败后独立读取恢复。后两路重开均消费同一个隔离节点与文件。转发的实服流程业务记录读写和设计文件读写均为零。 [Edge 烟测](../artifacts/.responsibility-layout-implementation/f-flow-design-original-phase-receipt-release/flow-design-browser-1796553373395.json)
- 生产构建完成。工程门禁、文档检查及提交证据随本阶段保存，发布后按远端引用校验提交。 [生产构建](../artifacts/.responsibility-layout-implementation/f-flow-design-original-phase-receipt-release/build.log) · [工程门禁](../artifacts/.responsibility-layout-implementation/f-flow-design-original-phase-receipt-release/verify.log) · [文档核验](../artifacts/.responsibility-layout-implementation/f-flow-design-original-phase-receipt-release/docs.log) · [远端提交核验](../artifacts/.responsibility-layout-implementation/f-flow-design-original-phase-receipt-release/remote-delivery.json)

## 2026-12-06 第 16 包流程模型目录的原提交核验

状态 `implementing`。基线为远端 main `63805f91b7b3ca99e5c50bee9252df72a5922808`。87F0 的 `WFM_FLOW_MODLE@default` 是实际目录新增、编辑、删除的正式视图。现有管理器按整视图保存，关闭表单前只刷新目录；新增和编辑的核验按钮仍调用普通保存，删除丢回执没有目录核验按钮。设计弹窗从同一父入口进入 6E462 的独立设计链。

目录改为单记录原键提交，校验分项后经同表独立 DataView 按键回读，核这次提交字段或确认删除后原键已不可见。原批次未决时仅提供正式只读核验，保留当前运行实例和原修改。明确拒绝保留新增或编辑草稿，删除仅清理原删除草稿。验证零派发、同视图其他草稿、删除失回执、修改回读异常、创建人查询隔离及原设计入口。真实入口使用领码科技登录和正式菜单，业务写入在隔离样本验证。

- 观察到五项改前失败，含同列表另一流程的草稿一并提交、回读字段不符仍报告成功、编辑和删除原回执待核验处理失败。最终工作流设计、目录、相邻管理入口与标准表单的 81 套 1,036 项均通过。本批按影响范围合并回归，最近一次全仓测试证据见上一批。 [改前复现](../artifacts/.responsibility-layout-implementation/f-flow-model-directory-receipt-release/baseline-flow-directory-red.log) · [合并回归](../artifacts/.responsibility-layout-implementation/f-flow-model-directory-receipt-release/candidate-flow-directory-combined-final.log)
- 补验发现编辑被明确拒绝后，改动从表单补丁进入原行的待提交状态。再次明确保存从同一原行读取待提交差异，保持正式回执和精确回读。零派发、编辑明确拒绝后重试、删除明确拒绝后恢复均复测通过。 [拒绝与零派发专项](../artifacts/.responsibility-layout-implementation/f-flow-model-directory-receipt-release/candidate-flow-refusal-final.log)
- 领码科技从元数据管理应用的正式菜单打开流程模型目录。新增隔离样本取得回执后按正式键读取，重开同入口仍见原对象。编辑与删除分别在唯一一次写请求后模拟断线，按原键读到匹配的样本状态，均保留待核验且零重发。本批实服流程行零读写。真实保存、服务端按原请求标识查询终态、异实例恢复仍待正式合同及样本。 [浏览器证据](../artifacts/.responsibility-layout-implementation/f-flow-model-directory-receipt-release/flow-directory-browser-1796552367849.json) · [远端交付](../artifacts/.responsibility-layout-implementation/f-flow-model-directory-receipt-release/remote-delivery.json)
- 公共管理器声明已正式生成并比对 ClassModel 分片，构建重新验证最终源码。 [工程门禁](../artifacts/.responsibility-layout-implementation/f-flow-model-directory-receipt-release/candidate-flow-directory-verify-final.log) · [最终生产构建](../artifacts/.responsibility-layout-implementation/f-flow-model-directory-receipt-release/candidate-flow-directory-build-final.log)

## 2026-12-06 第 02 包应用数据库关联保存闭环

状态 `implementing`。基线为远端 main `26e4747e6b695f1b6d9bdcbcb38ae19f25117200`。应用管理弹窗与独立应用页共用 93DF 的正式数据库关联视图。新增引用和解除引用都用原视图及正式关系主键。候选来自带应用、排除库名单和资源类型的正式逻辑视图，默认库不可解除。应用初始化和注销分别走各自正式场景。

先在两路挂载入口复现丢回执被当前行状态结算，以及正式回执后读错原关系却报告成功。由 93DF 的 DataTable 开启原请求终态核验。成功分项使用同模型独立按键视图读取原应用、资源类型和关系键，核验引用数据库或已无原关系，再刷新业务列表。处理后续切换与晚到结果，旧候选不得进入新应用。定向烟测覆盖新增、解除、明确拒绝、零派发、回读异常、独立重开与跨应用隔离。真实服务只用于确认登录、菜单和模型，写入使用隔离样本。

- 类型基线通过。两路解除关联和新增均复现用业务行状态冒充原回执，另复现正式回执后缺原行仍提示成功。修订后定向 7 项，核对原主键、来源参数、已确认但回读失败与零重发。应用管理关闭弹窗后换应用无法看到原提交，回到原应用才可核验。 [改前删除](../artifacts/.responsibility-layout-implementation/f-database-association-receipt-release/baseline-association-red.log) · [改前新增](../artifacts/.responsibility-layout-implementation/f-database-association-receipt-release/baseline-association-add-red.log) · [定向复测](../artifacts/.responsibility-layout-implementation/f-database-association-receipt-release/candidate-association-focused-final.log)
- 领码科技从正式菜单进入独立关联页。隔离样本新增只提交一次，回执正式键绑定原应用和库，按原关系回读一次并独立重开仍可见。解除样本提交一次后模拟断线，按原主键只读一次，保持待核验且零重发。实服关联记录及数据库业务行零读写。正式服务需提供按原请求标识查询终态的合同，才能验收真实新增、解除和异实例恢复。 [浏览器证据](../artifacts/.responsibility-layout-implementation/f-database-association-receipt-release/association-browser-1796550725130.json)
- 根门禁、ClassModel 52 项、生产构建及 208 份文档核验通过。根测试首轮收集 797 套 14,119 项，14,117 项通过。一项使用修订前的线协议断言，一项元数据编辑用例达到 15 秒超时。两套失败文件从最终树以单 worker 复验，152 项全部通过。 [根门禁](../artifacts/.responsibility-layout-implementation/f-database-association-receipt-release/candidate-association-verify.log) · [全量首轮](../artifacts/.responsibility-layout-implementation/f-database-association-receipt-release/candidate-association-full.log) · [失败文件复跑](../artifacts/.responsibility-layout-implementation/f-database-association-receipt-release/candidate-association-failure-rerun.log) · [远端交付](../artifacts/.responsibility-layout-implementation/f-database-association-receipt-release/remote-delivery.json)

## 2026-12-06 第 15 包报表原提交终态

状态 `implementing`。基线为远端 main `e0e4cbad79f70d7369719e50164d633220d249ea`，改前类型检查通过。当前登录人从应用的报表目录操作正式报表头及版本。新增、编辑、删除、启用和模型绑定冻结原视图、原行键及原批次。两个 DataTable 统一声明核验策略，报表目录、双记录新增及标准记录组件复用 SPARK Data 原 owner。普通保存继续消费服务正式回执。丢回执后只有原请求终态可结算，按键读到匹配行只用于定位和诊断，整批保持待核验、后续编辑保留、数据库零重发。既有明确拒绝、后置回读和不同模型配置保留原行为。

从挂载目录及表单复现匹配行被结算，回归确认、拒绝、未知、读回故障及独立重开。覆盖 SPARK Data、相邻报表调用、ClassModel、根门禁和构建。用领码科技会话核正式入口，业务样本由本地夹具提供。服务端原请求终态、真实写入和独立实服回读按正式合同另行核定。

- 四项挂载反例均在改前复现。改后报表、应用管理与标准编辑 6 套 193 项、SPARK Data 67 套 1,672 项通过。删除核验捕获两个模型的原行键，只发两次只读查询。普通确认、明确拒绝、部分记录生效、后续编辑、独立实例重开与异实例拒绝接管均有回归。 [改前](../artifacts/.responsibility-layout-implementation/f-report-original-receipts-release/baseline-report-receipt-red.log) · [合并烟测](../artifacts/.responsibility-layout-implementation/f-report-original-receipts-release/candidate-report-combined.log) · [原键专项](../artifacts/.responsibility-layout-implementation/f-report-original-receipts-release/candidate-report-exact-keys.log)
- ClassModel 正式重新生成，核对 CRUD 配置字段及说明，52 项检查通过。首次门禁检出消费者台账滞后，正式生成后根门禁通过。生产构建及 208 份文档核验通过。构建保留依赖纯标注位置及模块拆包告警。 [数据层](../artifacts/.responsibility-layout-implementation/f-report-original-receipts-release/candidate-report-data.log) · [工程门禁](../artifacts/.responsibility-layout-implementation/f-report-original-receipts-release/candidate-report-verify.log) · [构建](../artifacts/.responsibility-layout-implementation/f-report-original-receipts-release/candidate-report-build.log)
- 领码科技在 Edge 两次独立登录，从正式菜单进入报表。报表头编辑及历史版本编辑各用隔离样本验证一次保存断线。两次均只读原键一次并看到匹配行，页面保留待核验，保存只有原派发。实服报表业务行读取和写入均为零。服务端仍需提供按原请求标识查询终态的合同，方可验收确认落库、明确未生效和独立实服重开。 [浏览器凭证](../artifacts/.responsibility-layout-implementation/f-report-original-receipts-release/report-receipt-browser-1796549817169.json) · [远端交付](../artifacts/.responsibility-layout-implementation/f-report-original-receipts-release/remote-delivery.json)

第 02 包应用管理、第 06 包字典、第 15 包报表、第 19 包脱敏及第 20 包工具文件都使用公开保存入口。修订落在 `DataSet` 的批次编排与 `DataView` 的原派发边界。先完成公共批次和捕获身份，随后接回正式消费者。部署端权威结果、精确回读与原实例失效后的恢复条件继续按各资源核定。 [公共证据和现有对照](archive/ledger/ledger-history-part-02.md#save-batch-selection-dispatch-20261125)

## 当前证据

| 场景 | 当前依据 |
| --- | --- |
| 多文件先失败后待派发 | 既有内存服务对照证明后一个文件零上传却被日志标为已应用，首个文件核验后整批被错误标完成。 [文件批次](archive/ledger/ledger-history-part-02.md#project-tool-file-batch-journal-receipt-20261125) |
| 原核验暂时失败 | 报表和脱敏规则实用入口的隔离对照证明第一次原键回读故障后，日志以首次错误对象匹配，之后实际发出零次回读。字典有独立读回路径，公共批次仍会保持旧状态。 [报表](archive/ledger/ledger-history-part-02.md#report-save-journal-retry-20261125) [脱敏与字典](archive/ledger/ledger-history-part-02.md#shared-save-recovery-capture-20261125) |
| 结果跨批次 | 隔离对照证明普通并发保存复用当前日志，前批和后批的结果可以互相结算。覆盖整个公开调用的互斥另有对照，证明元数据确认后的合法 Plan 文件保存会被误拦。 [并发及后续动作](archive/ledger/ledger-history-part-02.md#save-journal-concurrent-settlement-20261125) |
| 选择器与实际派发不同 | 隔离对照中选两行、只改一行且丢回执。日志仍用两行选择范围匹配原捕获，原视图可按实际行识别待核，日志核验实际读取零次。 [选择器与派发](archive/ledger/ledger-history-part-02.md#save-batch-selection-dispatch-20261125) |
| 默认保存续办与后来编辑 | 默认 `saveChanges()` 可省略 `views`，续办却进入只接收显式视图的阶段入口。三阶段隔离对照已证明续办会再次提交已确认阶段的后来草稿。 [阶段续办](archive/ledger/ledger-history-part-02.md#save-batch-selection-dispatch-20261125) |

## 第一阶段 公共保存编排与核验

### 原保存结算与后置读取

统一由 SPARK Data 持有原批次、正式对象键和分项回执。复用 `DataSet.saveJournal` 和原回执核验、续办、放弃动作。结算须表达全部确认、部分确认、明确未应用、结果未知及待派发。日志 `completed` 只表明本批次已结算。

按正式键核验原回执后，页面声明独立重读所需的命名 DataView。分别保留原批次结算与后置读取的结果。由 `DataView.requestRefresh()` 返回该次调用已读、延期、失败或失效的稳定状态，保留现有成功标记供已依赖的调用使用。覆盖正式查询失败、延期、晚到草稿和旧实例失效。读目标失效不阻断原回执核验，目录空结果不充当正式键核验，读回失败不触发重复提交。

原键回读接纳后，目标行在 `packages/spark-data/src/query/formal-owner/query-context.ts` 消费该次正式行权限。回读只投影原提交字段，保留当前页及未提交字段的既有数据合并合同，标准组件和 DataView 读取按本次权限判定可读及可写状态。以 `tests/runtime/auth-nav/data-space/formal-owner/runtime-api.test.ts` 的 DataSet 原批次、DataView 权限及独立重开回归，验证核验完成、写入次数始终为一、同行权限收窄及其他行不受影响。原请求归属继续按正式服务合同核实。 [诊断断点](archive/ledger/ledger-history-part-02.md#shared-save-consumer-boundary-20261127)

公共链验证原批次和实际派发次数。报表以实际挂载入口回归原删除确认后目录读取失败，再以脱敏和维度实际消费者检查各自的业务范围、不同阶段和文案。消费者保留具体动作、目标与数据依赖，通用状态和读取判定在 SPARK Data 收敛。 [复现与进度](archive/ledger/ledger-history-part-02.md#report-receipt-directory-readback-20261127)

报表普通保存也需保留确认与后置读取两项事实。`report-save.ts` 复用 `DataView.requestRefresh()` 聚合各声明视图的读取提示。`report-management-page.vue` 和 `report-version-dialog.vue` 在正常回执后分别声明目录、版本的读取目标，统一使用同一后置读取处理。已派发但提交报错时仍按原 DataSet 日志决定恢复，并保留原提交错误和后续草稿。`tests/runtime/application/report/report-management-page.test.ts` 用实际挂载覆盖普通报表删除、版本删除、版本启动各一次派发且后置查询失败，断言可见的确认及读失败以及新实例重开。回归原回执、明确拒绝、部分成功、后到草稿及报表创建与模型绑定。此步复用既有 DataSet 和 DataView 公开合同。 [改前反例](archive/ledger/ledger-history-part-01.md#appworks-root-issue-register)

#### 报表模型绑定后置读取（现有报表批次，已推送待实服）

限 `report-model-dialog.vue`、`report-management-page.vue` 和既有 `report-management-page.test.ts`。绑定模型复用报表原 `commitReportChangesAndRead`，保留原报表头和原启用版本的正式行键、DataView 和 DataSet 回执。确认后经原两视图完成本次回读，关闭对话框时只传读取结论给原宿主，避免再次发查询。部分确认保留原弹窗及原分项提示，同时呈现后置读取失败。结果未知继续由原批次核验；原拒绝、取消、等值、后来草稿及其他对话框路径沿现有合同。

验收覆盖正常读回、全部确认后读取失败、只确认版本后读取失败，用实际挂载、原正式键、原派发计数和独立新实例重开核对。接入前对照当前远端原始三文件及精确候选，通过报表消费者、类型、定向 ESLint、根门禁及固定版全量。实服写入依既定批准边界。 [隔离证据](archive/ledger/ledger-history-part-01.md#aw03-report-model-binding-readback)

公共读取先落实到 `packages/spark-data/src/data-view.ts` 的加载编排与已有 `requestRefresh()`。将本次加载代次带回刷新调用，拒绝更新查询的结果；保持 `refresh()`、`requestData()` 的公开返回合同及既有延期行为。用 `packages/spark-data/src/tests/crud/query-source.test.ts` 验证输入切换和切回均使旧请求失败，新结果不受影响，再回归级联、草稿保护及报表原批次。延期的稳定结果与原批次结算的组合仍由后续公共阶段落实。

后续公共阶段以 `dataset.ts`、`data-view.ts`、`types.ts` 及包入口为责任面。固定原批次和原视图范围，分项返回回执与后置读取。调用方明确要求清理时只沿已有草稿签名保护；清理失败保留部分确认与最新草稿，原批次全部分项结算后沿既有释放路径允许下一次明确保存，并单独呈现清理和释放错误。报表入口保留业务文案及运行实例守卫，移除重复原核验分支。定向验收覆盖公共核验、原草稿保护、正式消费者和独立重开，ClassModel 随公共声明正式再生成。

标准记录组件的显式核验使用同一 DataSet 入口。组件在发起前和返回后核对打开时的记录、视图、查询输入与运行实例，只按原正式记录的分项回执完成交互。该调用不声明后置读取目标，保留各宿主的原读取责任。保留标准保存入口既有的回调和新增权限回读。以 `tests/runtime/component/data-view-record-editing.test.ts` 的真实挂载反例核换记录、换视图、换查询输入时的读取与写入次数，再用报表和脱敏删除弹窗回归正常原核验。

维度删除的原回执核验保留原实例、原行键和原捕获验证，允许与该提交无关的后续编辑留在草稿。实际提交及明确放弃仍核对应草稿范围。规则及子项全部提交后的读取消费 DataView 返回的本次读取状态。失效或延期后保留原结算及显式重读入口。维度页面挂载覆盖后到的另一规则草稿、子项回执和后置读取被后继请求替代，分阶段删除和原键判定维持现行合同。

- **批次由发起调用持有。** 普通保存、提前准备和阶段保存统一归属。实际执行携带其批次和阶段，等待和继续核验后复核原批次、原视图实例及原捕获。禁止靠当前全局阶段或同名替换视图接收晚到结果。同一批次的目标必须受该批次控制。为独立来源保留既有 `resolveUnconfirmedSaves()` 核验能力，逐项定位原捕获，防止晚到结果写入其他批次的日志。主数据库批次结算后允许同一 `DataSet` 发起独立 Plan 文件批次，已确认数据库结果不因后续失败改写。
- **引用预检与派发的并发边界。** 同一个视图的两次引用预检允许同时读取，过期的一次由原预检代次拒绝。保存进入实际派发和结算后，后发批次在进入 owner 前拒绝。批次结算完成后，再执行可发起新 Plan 保存的回调。当前内存验证覆盖三处入口，仍需落实每次调用及阶段的独立归属。
- **等待字段回填时保留原行选择。** 先捕获本次保存的原行范围，再等待选项查询补齐已选行的字段。等待期间增加的其他行编辑留作下一次保存。普通单阶段调用的全部视图都已明确未应用，且没有提前准备或在途调用时，下一次明确保存可按当前草稿建立新批次。用既有保存前回填、字段验证及来源明确拒绝夹具核对这些路径。
- **在途诊断按入口保留。** 经 `DataSet.saveChanges()` 的后发提交在批次边界收到 `DATA_SET_SAVE_JOURNAL_ACTIVE`。经原 `DataView.saveChanges()` 提交同一文件目标时，文件 owner 仍以 `FILE_RESOURCE_SAVE_PENDING` 拒绝。两条入口均核对远端写请求仍为一次，前端消费者未依赖该文件错误码选择业务分支。
- **视图按实际执行结算。** 准备阶段记录视图、选中范围和编辑设置。实际派发时取得原查询 owner 的捕获及实际操作行键。只有对应回执被接受才为 `applied`。未到达该 owner 的后续视图保持待派发。明确前置拒绝及服务证明未应用的项可按原草稿处理。来源已派发而结果无法判定时，只核原尝试。保存日志不复制原行、请求凭据或业务数据。
- **原核验身份和诊断分别存放。** DataView 以原捕获实例及原 owner 批次定位回读。DataSet 采用同一原捕获作为日志证明。首个提交错误保留，新的回读错误用于说明当前失败。原业务入口需要同时核对该捕获的首次错误或最新核验异常，已用维度删除及标准记录入口回归。一轮回读故障不会更换捕获或重发。同一行键和同一值的新尝试仍须独立判定。状态变更在 DataView 和 DataSet 以同一原结果结算。
- **继续执行原阶段中的待派发项。** 使用原批次已解析的视图、记录及计划顺序。覆盖省略 `views` 的普通保存、显式分阶段重入及 `continueSaveJournal()`。已确认项和已处理的未应用项不会因后来编辑变脏而重进原批次。待派发草稿已被修改或目标已变化时明确保留，要求由新意图处理。既有本地 CRUD 对明确失败的主动重试继续走相同范围。场景跨来源无事务，保留通用可选事务的独立行为和回执语义。

保存入口应把本次执行绑定到原批次、原阶段和原视图实例。引用预检期间可以有另一笔读验证，校验完成的待派发组才取得本次写入资格。DataView 在进入原 owner 时提供当次捕获和实际行范围，接纳正式回执后提供该组的结果。结算只修改对应记录，未到达的组保留待派发。续办从日志的原记录解析待派发目标，避免重新扫描已有确认和后发草稿。原批次完成后，再执行可启动独立 Plan 文件写入的回调。保留当前公共日志字段和原业务入口，内部归属不传业务行或原查询凭据。

| 文件 | 拟改职责 |
| --- | --- |
| `packages/spark-data/src/dataset.ts` | 将在途、核验和续办绑定到原批次与阶段。统一默认、提前准备和显式阶段的选中范围与实际派发记录。按分项证据结算，保持原确认后的回调可进入新批次。 |
| `packages/spark-data/src/data-view.ts` | 沿用现有 owner 分组、原 `capture`、回执校验和晚到编辑的保留。向批次编排提供可关联的实际派发和原回执状态，保留稳定的核验归属。 |
| `packages/spark-data/src/types.ts` | 对照公开的日志字段与可恢复动作更新 JSDoc。确需改变公开形状再审消费者和 ClassModel，保持原调用入口。 |
| `packages/spark-data/src/tests/crud/save-rules/query-save-domain-rule.test.ts`、`packages/spark-data/src/tests/crud/validation/query-save-validation.test.ts` | 通过现有公开入口补默认保存续办、未改选中行、同键后来草稿、首轮回读失败后二次核验、替换视图和迟到回执。 |
| `packages/spark-data/src/tests/query/file-resource-adapter.test.ts`、`packages/spark-data/src/tests/dataset/command/data-set-command-submit.test.ts`、`packages/spark-data/src/tests/crud/commit-mode.test.ts` | 复核原文件回读、命令未决、非场景本地 CRUD 主从顺序和明确失败的原范围重试。 |
| `packages/spark-data/src/tests/crud/save-rules/save-rule-validation.test.ts` | 在真实的选项回填等待边界补原选中行及后来编辑行回归。 |
| `packages/spark-data/src/tests/identity/scenario-model-identity.test.ts` | 保留异实例视图的执行域错误，核对拒绝发生在建立批次之前。 |
| `src/services/page-design/page-design-inline-delivery.ts`、`tests/app/services/page-design-inline-delivery.test.ts` | AI 内联交付对同一文件 DataSet 的具名文件依次提交，各自收取结果，某一文件被拒绝后仍处理另一份原文件。保存前取本轮目标及文本，等待期间变化的文件留为后续草稿。独立场景通过原 DataSet 结算。 |

<a id="formal-query-save-ownership"></a>

报表多目标回执补齐删除、启动和绑定模型的准确范围。原已读字段与意图值相等且身份可复核时，在报表薄编排内明确略过并报告无需修改；有差异时冻结待删或待更新的正式键和原批次。由 DataSet 一次提交，逐声明视图核实际删除或更新的数量，空回执及部分确认保持原始事实。核验和撤销只作用于同一原批次，确认项继续保留。新增挂载反例覆盖全撤回、仅撤报表头、全部或部分等值，以及现有明确拒绝和未知重开。

数据空间关系和级联的「核验文件提交」都过原 DataSet 的 `verifySaveJournalAndRead`。只在各自原视图仍有未确认提交时读取原批次，关系单独回读画布并保留已取得的回执。沿已有挂载回归验证核验阶段零普通保存、一次上传、后到草稿保留，后续明确保存后由新实例消费。和报表候选共用根门禁与全仓回归。 [原反例及推进记录](archive/ledger/ledger-history-part-01.md#aw03-metadata-original-receipts)

关系普通保存同样需要保留已确认结果。`data-set-design-edge-panel.vue` 让普通保存和显式核验共用原设计会话的画布回读及结果呈现，保留各自的原 DataSet 提交、原批次核验和选择行为。`data-space-design-page.test.ts` 补齐普通回执与画布读取失败组合，核一次写入、后续草稿保留、确认与读取错误同显、独立新实例读回原关系及后续显式保存。此次为隔离验收。

文件资源注册在 `data-set-design-page.vue` 以原绑定和命名视图的新增草稿键限定一次 DataSet 保存。核同一次结果的目标分项、实际新增数及失败数，再按本次读回验证资源、列和完整命名视图；保存已确认时保留回执文字并分别呈现后续失败。`data-space-design-page.test.ts` 使用正式新增入口覆盖已确认后绑定或命名视图回读失败、缺失或部分回执不得宣布确认、当次只写一次及新会话独立重开。原未知保护继续生效。本阶段使用隔离服务夹具。

场景历史保存继续沿定义文档的原 DataSet。`data-set-design-page.vue` 保留已确认回执与原设计会话的后置读取错误，读取结算后复核原文档及草稿再释放。`useDevState.ts` 透传已确认结果上的 Plan 续办错误，由蓝图工作台的工具栏和共享 `ScenarioHistoryPanel.vue` 各自呈现。两路实际历史入口沿已有原生设计及蓝图挂载套件核保存次数、原定义、后续错误和原回执。补验文件回执或后置读取等待期间的新草稿，保持显式续办、会话失效隔离和原未知核验。

同一数据空间设计会话的模型数据处理、文件模型、画布布局及命名视图核验共用原批次和原 DataView。当前四个按钮的核验仍复用普通保存。另有实际设计会话的挂载反例证明，直接核验原日志可确认元数据，但下游工作 Plan 没有写入也没有续办提示。阶段验收同时覆盖两个边界。核验不再派发元数据写入，并保留原文件删除等独立结果入口。只在获得原提交确认后由设计会话承接 Plan，成功时以新实例读工作 Plan 并查询原命名视图，未就绪时显式保留续办。画布布局的核验没有 Plan 写入。相关反例还保留明确失败、同批部分结果、切域和后来草稿。 [核验与下游反例](archive/ledger/ledger-history-part-01.md#aw03-metadata-canonical-verification)

数据工作流定义、节点、布局、连线和连线条件成组切换到同一原批次规则。普通单记录走 `saveRecord`，独立布局与条件的原视图结算走 `saveView`，核验统一用 `verifySaveJournalAndRead`。核验只能消费本次工作流普通保存拥有的批次。回归同一视图同一行的外部命令、明确拒绝后人工重试、目录后置读取失败及保留后到草稿。已有领域多目标和启动参数按各自正式合同核对，暂不改动它们。 [唯一台账](archive/ledger/ledger-history-part-01.md#aw03-workflow-save-original-batch)

蓝图导航宿主与桌面配置成组处理空提交、原批次、精确回读及同视图换节点。正常新增由正式已确认回执给出保存键。未知核验只沿原数据库捕获键，服务改键且丢回执的终态仍待正式合同。回读失败后只允许按同一受限视图重试，切回原节点恢复对应回执入口。 [实施记录](archive/ledger/ledger-history-part-01.md#aw03-blueprint-record-readback)

### 独立查询实例的保存归属（实施中）

同一运行 owner 可以把一个查询上下文发给两个独立 DataView。成功保存会消费两份视图共同引用的基线，未确认状态也能被另一份普通保存接管。正式报表场景已复现原批次仍未决、另一批次已成功。 [唯一台账证据](archive/ledger/ledger-history-part-02.md#formal-query-save-ownership-20261125)

- `packages/spark-data/src/query/formal-owner/query-cache.ts` 与 `packages/spark-data/src/query/formal-owner/runtime-api.ts` 一起核定可复用的读取与可保存查询的边界。可保存视图须独立取得正式基线，原行凭据留在原查询 owner。共享读取只在正式合同明确为只读时使用其结果，不向独立编辑实例复制凭据。
- 现有 `cacheType` 只选择完成结果的缓存范围。关闭结果缓存时，相同查询仍会复用在途上下文。当前 `DataView` 绑定路径未将实例身份写入该查询键，也未提供独立的只读证明。因此需要同时验证在途及完成缓存的录用边界，并以现有服务权限判定可写能力。 [当前查询入口](../packages/spark-data/src/query/formal-owner/runtime-api.ts#L140) [缓存键及在途复用](../packages/spark-data/src/query/formal-owner/query-cache.ts#L74)
- 既有底层查询用例要求同选项在途合并，`singleFlight: false` 也参与该约定。候选边界使用实际 DataView 实例限制可保存结果的录用，在同一视图保留现有缓存及强制刷新行为。跨实例共享须处于现有结构只读结果合同内，补连接或层级结果的读取对照。 [底层同参对照](../tests/runtime/auth-nav/data-space/formal-owner/data-space-query-parity.test.ts#L30) [结构结果来源](../packages/spark-data/src/query/formal-owner/query-resource.ts#L117)
- 原待核身份须包含本次接纳的视图及实际保存捕获。相同查询、行键、变更内容或本地显示批号均不能替代。当前运行 owner 有同一正式行的未确认保存时，另一实例应看到清楚的阻断原因，不派发该行写入，不替原实例核验，也不把自己的视图记为已发未决。已确认修改后的原基线更新、同键冲突与续办，按服务端正式前置条件处理，不能因为查询分离就放行陈旧写入。
- 当前正式保存已在准备阶段产生逐项正式主键，运行 owner 会对同域同场景同模型的读写排队。在原队列开始派发时，按原批次和正式行身份核对未决冲突。不同目标对照应证明还能正常确认。按现有 owner 的原实例恢复和显式放弃动作维护该校验边界。 [正式键捕获](../packages/spark-data/src/query/formal-owner/query-context.ts#L724) [原模型读写排队](../packages/spark-data/src/query/formal-owner/runtime-api.ts#L590)
- 涉及公共运行 owner 后，回归默认关闭结果缓存下的并发同参、明确启用缓存、各自独立查询、同值和异值提交及同模型不同目标。报表以原实例核验一次，确认另一实例无错误成功或未决、后续编辑可辨，对实际下发次数和独立重开逐项核对。字典、脱敏、蓝图工具和 SmartBid 的正常原回执入口复验。跨浏览器与部署原结果仍以服务请求键、终态和精确回读证明。

| 文件 | 改动及核验范围 |
| --- | --- |
| `packages/spark-data/src/query/formal-owner/query-cache.ts`、`runtime-api.ts` | 可保存查询以实际视图对象区分同参派发与接纳。保留现有结构只读结果的共享和单视图缓存。运行 owner 在已有模型队列校验原未确认批次的正式行身份，阻止其他实例针对同一正式目标写入。 |
| `tests/runtime/auth-nav/data-space/formal-owner/runtime-api.test.ts` | 验证并发、浏览器缓存、视图释放、两次不同正式查询的原行凭据、同键冲突前后以及同模型不同记录。保留正式底层读并发测试。 |
| `tests/runtime/auth-nav/data-space/metadata/lowcode-data-space-submit.test.ts` | 保留等价地址、方式、请求头、入参与超时的结构只读在途合并对照。相同列表配置的两个可保存实例分别接纳原查询，按各自提交地址和所查询行的凭据写入。 |
| `tests/runtime/application/report/report.fixture.ts`、`report-management-page.test.ts` | 在同一测试服务及作用域复用正式运行 owner，用独立 PageRuntime 执行实际报表入口。原提交只写一次，另一实例在已知未派发时保持非未决，原实例按键核验，独立重开消费。 |

隔离候选先通过正式 owner、查询及报表入口三组 293 项，再扩大到正式查询入参、字典、脱敏、蓝图文件与 SmartBid，13 个文件、501 项通过。测试服务在内存内响应，覆盖独立两笔查询凭据、同一正式行未决期间的并发、报表原回执及独立重开。不同实例对可保存结果分别发起正式查询，即使两者请求参数相同或显式使用浏览器缓存。该修订已写入主仓，与已经单独复验的 AI 文件交付修订在同一固定版本做根门禁和全量回归。

首次联合全量通过 12,413 项，DataTable 持久化提交配置有 2 项失败。两项均要求可保存实例合并查询。沿用原有结构只读复用规则来核等价配置，保留每实例原查询和提交配置的双向断言。 [全量结果和调整范围](archive/ledger/ledger-history-part-02.md#formal-query-save-ownership-20261125)

### 第一阶段验收

- [ ] 记录主仓及类型基线。先复现双文件未派发、首次原键回读失败、并发跨批结算。随后验证两条源码反例。以 `[已改行, 未改行]` 选择且只发一行的请求，丢回执后只查该原行键。用默认保存首次失败恢复后继续，剩余视图只派发一次。
- [ ] 第一阶段已确认后为同一行暂存新编辑，续办只发送第二阶段原项。保留第一次提交的值和第二次编辑的清晰归属。额外覆盖待派发草稿替换、相同视图 ID 的实例替换、同键同值新捕获、明确拒绝、owner 调用前停止、已派发但未明确及多来源部分成功。
- [ ] 经真实 FileResource 和正式数据库 owner 分别核派发次数、同键回读、日志及新实例结果。使用正式元数据保存并由现有回调在同一 DataSet 发布 Plan，分别确认数据库与文件批次。保持保存前和回执接纳时的查询权限与作用域校验。
- [x] 跑 `spark-data` 包级类型及测试，回归受影响的报表、字典、标准记录、蓝图工具文件、维度和设计器，再跑根 `pnpm run verify` 及 `pnpm run test:run`。公开模型、成员或声明变化按正式生成命令核对 ClassModel 产物和消费者。最终固定版本根全量 772 文件、12,415 项通过，包级 62 文件、1,460 项通过。
- [x] 通过真实 AI 内联交付入口验证脚本被拒、样式被拒、另一份原文件照常结算及后来编辑留在原视图。独立场景仍有自己的保存结果和回读。5 文件 110 项隔离回归通过。

## 第二阶段 正式消费者回归和切换

### 入驻工作区 原保存回执与正式回读

入驻审核的初始化命令、工作区内应用及模块授权，继续使用当前原 DataSet。命令首次派发切换至现有 `submitDataSetCommand`，结果未知只核验原批次。授权 CRUD 必须获得单个已选视图的实际记录回执后才提示成功。业务行刷新与已经确认的提交分别反馈。实际入口新增前被未初始化的命令 DataView 拒绝，公共命令单测也复现。由 `data-set-command-view.ts` 在并发与生命周期守卫内初始化原绑定命令的本地结果，仅 Idle 时读取。同包 command submit 回归覆盖首条命令；此初始化不调用远端业务接口。本阶段涉及两个入驻弹窗及现有正式入口测试，先以失败和无实际确认结果覆盖错误成功提示。保留初始化业务 owner 的异步确认合同、按原企业回读、权限和现有业务操作。实服申请键和治理关系不从隔离结果推导。

审核通过与拒绝复用当次企业行证明。应用授权和取消模块在确认前固定原目录行与原关系读取，在确认返回后复核原读取与现有权限。换成同业务键的另一正式关系后拒绝旧确认。明确拒绝的删除只还原本地草稿，随后在同一视图重新读取以供下一次明确确认。 [四个确认对照](archive/ledger/ledger-history-part-01.md#aw08-admission-original-confirmation)

入驻初始化先收口真实传输归属。`LowcodeClient` 透传已有 `onTransportAttempt`，`EnterpriseInitializationResource` 在传输前最后一次核对原视图和正式行，只有进入适配器才记录已派发。拦截拒绝保留明确未提交，实际派发却丢失响应只核原批次。服务受理后切域或回读失败保留待核验，保留明确服务拒绝分支和原企业键回读。`enterprise-initialization.test.ts` 增加三项隔离对照并回归实际入驻页面、客户端及包命令，按正式生成器对齐消费者台账的源码位置。原任务归属合同保持开放。 [三项反例](archive/ledger/ledger-history-part-02.md#shared-save-consumer-boundary-20261127)

应用／模块授权统一调用 `DataSet.saveRecord` 候选。底座校验当前 DataView 实例、明确选择的一行、实际回执分项及新增／更新／删除计数。普通申请、审核模型已自行完成同类回执检查，核对其回归后复用公共方法。原授权结果未知时保留原视图、行键及批次身份，通过既有 `verifySaveJournalAndRead` 只核验原结果，列表读取故障保留原已确认结算。现有挂载对照先证实实际零写入仍误报成功，以及已发送一次后缺原核验操作。候选先在内存源码覆盖中验证，上一批固定工程输入测试结算后再正式落地主仓。

单行入口先检查同 DataSet 有无未结算批次及在途保存，再用已有 `prepareSaveJournal` 锁定原视图和原键。明确未应用的分支只释放本入口已结算的原批次，保留草稿供调用方处理。另一视图存在未确认批次时保持原批次和新编辑，第二笔零派发。以正式 owner 的双视图隔离回归核对实际派发次数，并用入驻工作区模块取消授权覆盖服务明确拒绝后的再次显式提交。

### 企业默认应用保存与回读

企业默认应用的保存问题随公共单行回执阶段核对。`src/services/project/enterprise-landing.ts` 的 `EnterpriseDefaultApplication.save` 消费既有 `DataSet.saveRecord`，再要求 `DataView.requestRefresh({defer: false})` 实际完成后按原企业行核 `ent_config.defaultApplicationId`。明确失败维持原草稿处理，未知状态沿原 DataView 阻止重复提交。业务配置视图和登录导航保持既有范围。`tests/app/services/project/enterprise-landing.test.ts` 使用实际 DataSet 与正式查询适配的隔离数据，覆盖零写入但读取同值、已确认写入后回读被晚到草稿阻塞。回归实际应用管理页和登录落点。正式权限、设置及清除后的业务验证按第 02、03 包验收。

### 已登记接口的原派发边界

第 14 包的 `RegisteredInterfaceCallResource` 复用入驻初始化已接通的 `LowcodeClient.onTransportAttempt`。在进入实际传输前复核原调用域和捕获的接口、参数读取，确认后才设置原命令已派发。明确未派发保留待提交输入。已派发后发生通信异常，保留原调用的未知结果。输入、Body 与 FormData 的正式服务合同、成功回执及明确拒绝的处理沿原 owner。定向覆盖请求拦截拒绝、派发前切域、正式输入和单次传输，回归实际接口管理入口。真实第三方执行结果仍按第 14 包验收。

「调用输出」和「重新设置输出」共用接口工作区的命令回执接线。按本次创建的命令行调用 `DataSet.saveRecord`，空提交直接提示缺少回执。放弃未知结果时校验原日志只有当前 command 视图和唯一原行，先释放该命令 owner，再撤该行并释放原批次。回归零派发、确认后读结果、丢回执零重发、明确放弃后新调用及保留参数草稿。服务原请求权威终态继续在唯一台账的 AW-07 登记。 [挂载反例与固定版](archive/ledger/ledger-history-part-01.md#registered-interface-exact-command-receipt-20261127)

公开注册的验证码按钮和工作流设计的测试面板同样消费单命令记录回执。各沿原命令 DataView 和当前正式键调用 `DataSet.saveRecord`。零派发明确显示缺少回执，验证码只有确认后进入倒计时，测试面板只有收到原命令结果后呈现执行结果。回归原草稿撤下、下一次人工操作、正常确认和既有未知保护。传输标记、正式命令请求及服务终态归各自 owner。

第 10 包单节点和整流测试共用 `WorkflowExecutionResource` 提交。沿现有 `LowcodeClient.onTransportAttempt` 到实际传输前复核原实例、执行域及原输入证明。拦截拒绝无已派发记录，可在原输入仍有效时首次提交；传输后无权威结果继续保留未知，禁重跑。两种实际传输反例和原权限、图完整性、未知不重发的回归纳入同一资源。正式终态继续依台账 AW-07。 [隔离反例](archive/ledger/ledger-history-part-01.md#workflow-dispatch-ownership-20261127)

### 共享表格保存结果与关联读取

在 DataSet 增加单视图保存结果，由原保存入口执行，公共数据层按实际回执区分未提交、失败、部分确认、未知、确认和已确认后续失败。已存在的未知结果须经原批次核验。共享工具栏根据状态提示，接口配置与接口管理只在实际确认写入后读取原关联视图。关联读取显式要求立即执行，失败时保留已确认保存的事实。工作流节点授权继续使用同一工具栏。用正式接口入口的原视图与隔离传输覆盖零写、部分回执、未知不重发、已确认后续失败和关联读取，再回归共享消费者和公共包。 [隔离反例](archive/ledger/ledger-history-part-02.md#shared-save-consumer-boundary-20261127)

### 场景命令 owner 按资源身份装配

场景装载预检和 DataTable 装配共用按 `resourceId` 定位的命令工厂规则。运行时的 11 组工厂由独立注册模块汇总，重复注册拒绝，缓存模型适配仍由缓存工厂提供。公开登录四条命令按同一资源键交给装配器，公开引导入口及五表身份检查继续生效。PDF 未声明的可选命令保持可选，Excel 仍仅在原允许的应用域启用。表键仍用于查找领域所需的原视图和命名兄弟视图，正式模型与执行域检查留在原工厂。

改动范围为宿主的预检、装配器、注册模块、现有命令工厂的注册键以及装配与领域回归。保持正式服务路径、原捕获、草稿和回执处理。先验证正确资源、缺注册、错误回执资源、旧表键及独立实例，再回归公开登录、入驻、缓存、审批、工作流执行、Excel、PDF、接口调用和 Agent 工作流。阶段出口生成 ClassModel 和消费者合同，固定输入执行根门禁、全量及生产构建。各命令实服业务授权和结果仍按原包验收。 [命令资源隔离证据](archive/ledger/ledger-history-part-02.md#shared-save-consumer-boundary-20261127)

### Excel 增强规则只做原回执核验

原规则列表在结果未知时调用通用保存，即使已被替换为清晰的核验动作。工作区的存量编辑、删除和多行保存均由同一原 DataSet 留批次。将列表核验改接既有 `verifySaveJournalAndRead`，以原批次和当前规则视图限定范围，按公共结算状态提示，保留后来草稿。只改规则面板和实际四文件挂载测试，当前宿主命令和表格行为沿原合同。原值、已应用但响应中断、一笔写入、纯读取核验和后来草稿组成定向对照。同时回归实际规则编辑/删除、包级回执和根门禁。正式服务仍待目标与实服证据。 [唯一台账](archive/ledger/ledger-history-part-02.md#shared-save-consumer-boundary-20261127)

第一阶段根全量通过后进入主仓实施。先接回字典工作区并落原 DataSet 的限定核验，分别回归包级接口和实际字典消费者。

公共编排先验证通过，再核报表、脱敏和字典的核验入口是否已随公共修复得到原结果。若还持有独立的失败对象或绕过 DataSet 日志，逐个核定范围。重点是 `packages/spark-component/src/components/containers/support/crud/useDataViewRecordEditing.ts`、`src/platform-adapters/api/platform/resources/structured-config/dictionary/workspace.ts`、`src/views/features/integration/report/ui/report-save.ts`。按真实消费者验证错误提示、核验动作、分项结果、原键重开和零重发。应用管理的新增／删除多阶段、维度、数据库目录及蓝图仍按原业务顺序检查，改公共调用方前先核计划文件范围。

字典工作区现有原捕获和失败身份检查保留。核验由原 DataSet 接收这些已检查的具体 DataView，可选的实例选择归 `resolveUnconfirmedSaves()`，省略时保留全实例原行为。外来、释放或被替换的视图拒绝，范围外的原提交继续持有自己的未决状态。候选改 `dataset.ts`、字典工作区及其同组测试，公开声明按正式命令更新。测试覆盖失败后再读、旧批次结算、独立定义待核、零重写和新工作区重开，103 项隔离回归通过。 [字典消费对照](archive/ledger/ledger-history-part-02.md#shared-save-recovery-capture-20261125)

补 `packages/spark-data/src/tests/crud/validation/query-save-validation.test.ts` 验证选择中混入另一实例的 DataView 时整组选定范围在原回读前拒绝，日志仍保持原未决捕获。重复选择同一原视图，只调用一次原核验并完成同一批次。旧实现忽略选择，隔离反例会错误核验原组。新候选专项通过。 [公共原回执回归](../packages/spark-data/src/tests/crud/validation/query-save-validation.test.ts)

主仓已落入四个已计划文件，定向 ESLint、`spark-data` 包级类型及全量 62 文件 1,461 项通过。原字典工作区、目录与流程，以及正式运行 owner 和报表等 7 文件 386 项通过。正式生成 1,524 份 ClassModel 声明并核对原方法的可选视图选择。根 `pnpm run verify` 退出 0。第二阶段与依赖该公共核验的第三阶段统一做根全量，避免工作台覆盖跨阶段混淆。 [字典主仓证据](archive/ledger/ledger-history-part-02.md#shared-save-recovery-capture-20261125)

### 系统数据恢复和撤销的登记回执

- `data-recovery-session.ts` 的共用提交入口复用 `DataSet.saveRecord` 核原新增或状态变更。原回执未知只保留当前记录、视图与实际派发批次，通过 `verifySaveJournalAndRead` 核验，禁止以普通保存续办。登记确认与来源、登记列表的即时回读分别报告。
- `data-recovery-page.test.ts` 验两个动作的零派发、明确拒绝、原回执未知及只核原记录、确认后读取失败。保留原来源、库表应用键和确认窗口校验。隔离样本的登记与实际软删除数据逆转分开验收，服务缺少正式原请求终态时保持未决。

### 公共记录编辑和声明式保存的分项回执

- 两条入口继续消费原 `DataSet`，不新增保存通道。标准记录编辑只在本次原视图与原键对应的分项确认后发出 `saved`。明确无改动可沿现有取消合同关闭，捕获中途撤去的变更显示未提交。保留删除快照、只保存已暂存模式、原回执只读核验及新增行的权限后置读取。
- `save-dataset` 保留多视图选择、事务选项、部分结果、原批次续办和后来草稿。仅实际分项确认且目标范围已清时使用自定义成功文案。零派发、仍待保存及确认后失败分别呈现。主合同和原事务示例同时复核；测试覆盖正常、无改动、实际撤回、待核、部分结果及后置错误。
- 验收复用 `data-view-record-editing.test.ts`、`save-dataset-recovery.test.ts` 和现有配置动作、缓存删除、登录、报表与授权消费者。两组反例均已在原 owner 隔离复现，接入后再复验现行调用。

### 公共声明式动作的成功续接

公共执行器消费各处理器明确给出的动作结果。取消分支执行自己的子动作，顶层成功续接停止。确认分支仅在子动作连同其续接完成后继续。保留原作用域、事件参数和默认动作控制。沿用 DataView 和 DataSet 处理查询、编辑和回执。

- `action-executor.ts` 在共享入口处理权限、取消、完成及嵌套结果。保留对外 Promise<void>。已有普通事件和标准按钮继续使用同一入口。
- `action-data.ts` 在源头返回本动作的结果。单项操作按原返回值，批量按全部目标，保存按原批次实际分项、待核验、残留草稿和后续处理。合法的暂存追加视为追加完成，仍由后续保存结算持久化。刷新按本次读取状态。
- `zero-code-events.test.ts`、`save-dataset-recovery.test.ts` 和事务配置现有回归覆盖取消、嵌套、失败、部分写入和合法续接。运行改前类型、定向红绿、相关动作消费者、ClassModel 和阶段根门禁。

### 场景定义的原准备批次与结算（补充范围，待审）

本批待审范围覆盖原生设计历史和蓝图数据空间历史。两路在首次等待前捕获当前定义文档的视图、行键和编辑，经 SPARK Data 校验原批次，按实际分项结算，保留已确认部分与后置 Plan 错误。源码核对确认 `useDevState.saveAll` 目前只由测试调用。该聚合方法已留存后到草稿及零派发反例，等有正式入口时再单独确认聚合范围。 [已有反例和候选](archive/ledger/ledger-history-part-01.md#aw03-scenario-history-partial-capture-20261129)

- `packages/spark-data/src/dataset.ts` 的候选 `savePreparedChanges` 限定同一 DataSet、单个未开始阶段、原批次键与正式选择。原批次被替换或已结算时，在普通保存创建新批次前停止；在途或结果未知只核验原批次。普通 `saveChanges` 继续承接用户明确的新保存。
- `ProjectWorkspace.prepareDirtyScenarioDefinitions` 及关联页面设计操作门禁属于聚合入口候选，保留隔离证据。等正式聚合消费者、派发顺序和取消合同明确后再核定这部分公开面。
- `src/services/project/scenario-definition-save-receipt.ts` 核原选择与各分项实际行数。两路历史面板继续使用既有确认及后置失败展示，`data-set-design-page.vue` 和 `useDevState.ts` 消费同一结算。
- 与下一段维度规则共享同一个 DataSet 捕获和派发检查。场景定义允许已撤回的独立项目按实际部分确认。维度主从编辑明确选择首派前原组完整性。两者都要求核同一原批次、后来草稿隔离及实际分项，保留两个业务合同。已有 `continueSaveJournal` 的未派发目标校验与阶段恢复保留，覆盖已有标准记录和应用伴随项回归。
- 复用已留存的隔离对照，实施时按当前输入复验两路正式历史入口及实际受影响的公共消费者。覆盖正常保存、零派发、部分确认、原批次被抢先完成、结果未知、后置 Plan 失败、后到草稿和显式下一笔。公共类型、ClassModel、阶段门禁按实际改动执行。AW-05 待发布，实服写入另行批准。

### 维度规则整组保存首派前完整性（补充范围，待审）

维度规则主记录、条件及结果在同一编辑器捕获。已验证在正式首派前撤回主记录或结果时，另一项仍可写入。首派前应校验原组完整性。首派后按实际分项结算，已确认结果、明确未应用和原回执未知分别保留。严格校验由批次显式选择。现有普通保存、标准记录续办和应用地址加伴随项保留原结算语义。首次隔离扩展曾让所有分阶段调用进入严格检查，在这后两组原消费者各新增一项失败。 [复现与候选](archive/ledger/ledger-history-part-01.md#aw03-dimension-rule-delete-original-receipt)

- `packages/spark-data/src/dataset.ts` 沿现有分阶段提交和原批次续办，在取得派发权时检查原视图与原草稿，在应用编辑态后、交正式查询 owner 前检查实际变更集合。保留原批次和已确认阶段，未知仍走原核验。普通 `saveChanges` 的目标筛选继续按现行合同。
- `packages/spark-data/src/data-view.ts` 复用现有内部变更捕获的正式行键、操作和值。要求完整原组的路径也核捕获项数，以识别项目消失。DataView 的严格对照只增加内部参数。`packages/spark-data/src/types.ts` 在原 DataSet 保存选项增加可选 `requireCompletePhase`，建立原批次时与视图选择一起捕获并参与身份校验。省略时沿现行行为。后端提交合同保持原样。
- `src/views/features/data-platform/structured-config/dimension-definition/ui/dimension-rule-editor.vue` 以同一组选择和 `requireCompletePhase: true` 准备原批次并进入现有单阶段提交，原日志各项均确认后才执行整组回读。按原键回读失败时仍提供读取重试。保留单次实际部分成功、原回执未知和后到草稿；不增加页面写入通道。
- 在现有维度规则编辑及公共保存测试中保留进入提交前、异步预检和应用编辑态期间撤回的反例。覆盖无变化正常提交、服务已派发后的实际部分确认、原回执未知、正常后置回读和仅回读重试。对首派前目标撤回，核验用户能明确放弃无派发的旧捕获，保留剩余草稿并重新确认；同批临时预检失败保持原批次重试。回归应用管理、维度删除、编码设计、标准记录及实际报表消费者。主仓实施后按改前根类型、包和根专项、根门禁、全仓顺序验收，按正式生成比对受影响声明及 ClassModel 产物。实服写入另行批准。

### 失效视图的原回执与后来意图（补充范围，待审）

原批次单独接住已经验证的来源回执。旧视图保持失效。对一次已确认新增之后产生的编辑或删除，SPARK Data 只保留本地意图。恢复原查询并取得该正式键的本次权限后才暂存，后续写入由独立显式动作发起。无权或没有原查询时可明确放弃本地意图，原保存批次不变。 [原型与实际入口证据](archive/ledger/ledger-history-part-01.md#aw03-detached-intent-departure)

- `packages/spark-data/src/data-view.ts` 仍为原捕获、接纳、待恢复意图、按目标丢弃与释放的唯一责任层。区分正常草稿、原回执未知、新增权限待补和后来意图。只公开足以供现有交互消费的状态，内部正式键与旧输入归属不跨页。`dataset.ts` 的显式丢弃后回读以原视图状态识别待恢复意图，在读取前处理选定本地草稿；不重放已确认批次。
- `packages/spark-project-model/src/page/runtime-page.ts` 将该状态纳入工具运行实例的离页判断。沿既有页签池与应用导航守卫验关闭、浏览器离页和应用切换。原生共享挂载由 `src/views/features/shared/runtime/use-feature-page-runtime.ts` 向 `packages/spark-app/src/router/system-page-identity/system-page-identity-pool.ts` 注册只读待处理状态，并在主动重载前保留原实例。`native-page-runtime-session.ts` 继续承担原实例释放；强制撤销后不继承旧意图。新增接口须明确哪些挂载必须具备系统页 owner，并回归共用的只读挂载及正式页入口。
- `packages/spark-component/src/page/actions/executor-helpers.ts` 的取消全部读取原状态，沿现有 `discard-changes` 和 DataView 丢弃入口，禁止取消当前行借空目标清掉待恢复意图。按钮和声明式动作一起验证。权威回执与原持久数据不因本地丢弃被改写。
- 用现有正式数据库、配置页签、原生系统页与应用导航回归。合入前补混合草稿、行权限撤销后显式放弃、跨会话已取得原终态、正式键缺页、释放及独立重开。若新增公开状态，正式生成并核对 ClassModel 的声明、分片、导引和消费者，执行相关包、主仓门禁及全量。

## 第三阶段 元数据确认后的独立 Plan 恢复

数据空间设计器同时陈述参数元数据与 Plan 两项结算。元数据确认而 Plan 未确认时，只处理尚未完成的文件阶段。明确未写的同一目标可续办，未知时只用原 FileResource 回读。复用 `src/platform-adapters/data-space/input-parameters/lowcode-data-space-input-parameter-session.ts`、`src/platform-adapters/data-space/view-design/lowcode-data-space-view-design.ts` 和 `src/platform-adapters/data-space/runtime-data-set-plan-file.ts` 对应职责。用真实 `saveInputParameters()` 及原核验入口跑数据库回执丢失、Plan 明确拒绝、Plan 已落盘响应丢失，终点是同一正式参数及新的运行 Plan 独立装配。既有坏 Plan 修复、跨实例权威恢复及传输续期分类另有合同和验收。 [参数与 Plan 对照](archive/ledger/ledger-history-part-02.md#data-space-plan-follow-up-recovery-20261125)

完成回调还可能因同一工作区存在其他元数据草稿而延后 Plan，已有参数新值、旧 Plan 和独立字段草稿并存的隔离证据。此时明确显示 Plan 仍待派发，保留其他草稿。前置恢复后按当前正式元数据和同一空间文件目标推进，原参数数据库提交继续保持已经确认。 [Plan 延后对照](archive/ledger/ledger-history-part-02.md#data-space-plan-follow-up-recovery-20261125)

参数弹窗仍按原元数据流程判定编辑和关闭。Plan 待处理需留在同一设计会话，让使用者返回处理造成延后的草稿。Plan 未决时，应以原文件视图和保存批次提供核验入口。完成后按同一正式文件键精确回读，再用独立运行实例验参数实际进入新 Plan。 [参数弹窗与动作](../src/views/features/data-platform/data-set-management/design/ui/data-set-design-page.vue#L1561) [Plan 文件 owner](../src/platform-adapters/data-space/runtime-data-set-plan-file.ts#L98)

隔离候选沿 `DataSet` 已确认后续动作标记应生成的 Plan，原捕获仍由已有 FileResource 保存。明确未应用且原草稿签名匹配时可丢弃生成的文件草稿，下次尝试重新读取正式来源。未知状态经第二阶段的原视图选择核验。仍有后来确认的元数据时，旧文件核验完成后保留后续发布状态。已用四组隔离对照验证，并通过独立运行实例确认 `region` 实参进入正式查询过滤。设计页通过实际动态路由和参数编辑入口验证回执后可关闭弹窗，Plan 待核验和待发布各有独立动作，解除状态后仅保留一次参数提交。该页面对照在会话接口模拟 Plan 状态迁移，实际文件 owner 由上述设计器链路对照覆盖。相关工作台回归与工程门禁待验。 [隔离结果](archive/ledger/ledger-history-part-02.md#data-space-plan-follow-up-recovery-20261125)

只看默认视图会漏掉 `Base_DataModel_Field@modelFields` 的草稿，隔离反例在字段编辑仍未提交时提前写了新 Plan。改为查看同一个正式元数据表的已装配命名视图，继续从完整默认读视图提供文件内容。修订后五项文件恢复和元数据延后对照通过，设计页专项通过。正式落地范围为 `runtime-data-set-plan-file.ts`、`lowcode-data-space-view-design.ts`、原生设计页面及设计链、设计页的原有测试套件。参数保存编排继续复用现有入口。 [证据与范围](archive/ledger/ledger-history-part-02.md#data-space-plan-follow-up-recovery-20261125)

联合根门禁提高进程堆上限后完成 Lint，`verify:page-thin` 检出设计会话维护了额外文件提交状态。按原范围修订，会话记录后续要发布的元数据代次，通过原 FileResource 读取真实未决状态并使用公共 DataSet 日志核验。补原 owner 已直接核验时的对照，后续会话动作只按原文件精确读取并完成消费。 [门禁源码](../tools/verify-page-thin.mjs#L9)
