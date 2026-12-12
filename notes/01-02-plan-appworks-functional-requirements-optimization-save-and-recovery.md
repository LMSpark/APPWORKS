状态：draft

# 既有取证 01-02 · 批次保存与恢复

既有专项执行和取证资料。现行承接工作包为 [W-15](../docs/architecture/appworks-project-planning/plan-tree/06-runtime/06-02-original-operation.md#w-15)、[W-19](../docs/architecture/appworks-project-planning/plan-tree/07-capabilities/07-03-operations-recovery.md#w-19)。

对应工作包、验收用例和供证入口见[既有任务及取证索引](../docs/architecture/appworks-project-planning/legacy-acceptance-crosswalk.md) · [需求说明书](../docs/architecture/appworks-functional-requirements.md)

## 二、原批次状态的验收表

| 必验情形 | 说明书须给出的判定 | 允许的后续动作 |
| --- | --- | --- |
| 校验失败或取消在首派前 | 派发数为零，原选择和其他草稿按各自范围保持 | 修正或取消当前待提交目标 |
| 原查询在确认、暂存或请求准备中失效 | 实际派发前，按本次有效执行域、原目标、获准动作和适用查询代次复核来源。后继成功读取同键不能为旧读取作证 | 传输边界可证零派发时记未提交。已派发而无权威终态时只核原请求 |
| 明确未应用，或存在已应用及未应用分项 | 在无更高优先的未决项时用 `not-applied` 或 `partial`，各视图保留自己的结果 | 遵循原结算及用户操作，已确认部分不得重写 |
| 同一批先有已派发未知项，另有未派发视图 | `unknown` 优先于 `pending`。没有未知项且仍有未派发视图才按 `pending` | 固定已派发部分的原键和捕获，仅查该次结果；未派发项保留独立状态 |
| 已确认后读取失败、延期或来源失效 | 原批次可已结算为 `confirmed`。已完成读取应同时核 `readbacks[].success` 与 `refreshStatus = read`，再核原键及合同要求的版本或关联 | 经当前授权对同一正式目标显式重读，核读取状态和记录。读取重试零新写入 |
| 已确认后完成回调失败 | 对消费者说明 `saveView()` 的 `follow-up-failed` 来自相应的完成回调错误，批次回读用自身结果 | 保留原写入回执，核失败回调承担的独立动作及其原请求 |
| 业务完成 | 核原提交及分项回执、适用的原键回读和独立消费。相同内容或目标已不存在只证明当前读取，按原回执维持拒绝或未决结论 | 按实际证明标注签收范围 |

`saveChanges().success` 和运行异常各有结果边界。文档保留原批次标识与服务请求身份的区分。没有正式终态查询合同的已派发项保持未知。显式采用当前正式结果只留给具备该能力的设计恢复入口，记录正当条件和原批次结论。 [批次结算及回读](../packages/spark-data/src/strategies/dataset/dataset-save-verification-delegate.ts) · [完成回调](../packages/spark-data/src/strategies/dataset/dataset-save-execution-delegate.ts) · [状态类型](../packages/spark-data/src/types/dataset-save-and-journal.ts)

`verifySaveJournalAndRead()` 只核活动 DataSet 的原 `batchId`。回执视图须覆盖仍需核验的原派发捕获并使用原实例，已释放的视图须有原派发能独立确认的证据。另行指定后置读取视图，可为空。原回执核验前即捕获这些读取目标的查询身份，仅在批次 `currentRecoverableAction = none` 时进入后置读取。批次 `settlement`、草稿处置和 `journalReleased` 各自记录。释放本地日志并保留晚到草稿时，可以原批次已部分结算且无后置读取。`confirmedViewResults` 只含本次核验新增的结果，原批次结论还应核原 `journal` 快照。`phase.dispatched` 是交给 owner 的本地状态，业务传输另取实际适配器证据。后续业务验收再确认原记录、版本和消费。

**现状边界。** 通用正式保存 owner 的默认兼容路径可在原键同值时构造恢复回执并结束未决。严格原回执路径缺少服务终态时保留待核。通过实际 DataSet、正式数据库 owner 和隔离传输对照新增、修改及删除共 14 组。原请求进入传输但未落地，独立会话产生同键同值或删除原行时，默认核验结算 `confirmed` 并解除行围栏，同值新增还产生客户端提交键与保存键相同的身份映射。调用时显式严格或 DataTable 配置严格均保留 `unknown` 与围栏。默认核验遇独立异值或无第二次提交亦保留 `unknown`。各组核验均只读原键一次，原提交没有重发。实服终态仍依原请求裁决。模型和字段设计的显式采用当前结果路径检查查询结果及实例，但缺逐原键的单一匹配。用实际恢复函数、DataSet 和隔离查询 owner 对照。原键可读、只返回另一行和空结果均返回 `accepted-current`。读取异常时原批次仍待核，但原目标草稿已丢弃。四组均一次后置读取、零业务写入。复验应区分正式删除、权限变化及过滤，读取失败保留草稿，由使用方确认可采用的原目标后再丢弃本地修改。采用当前值的处置记录和该次原提交终态各自产证。另证实首视图清理事件可以同步修改次视图，当前循环仍丢弃该新编辑，之后才报错。 [通用恢复 owner](../packages/spark-data/src/query/formal-owner/request/runtime-api.ts) · [设计恢复入口](../src/platform-adapters/data-space/model-source/data-space-definition-save.ts)

| 核验点 | 可重放的反例与定位 |
| --- | --- |
| 实际业务传输前 | 取相同目标的后继成功读取、换查询再换回、暂存改变来源三组。核物理预览与 PDF 冷恢复只接受本次读取，恢复登记派发前重核原数据读取，编码零传输区分未提交。 [物理资源](03-01-plan-appworks-functional-requirements-optimization-database-objects.md) · [PDF](04-03-plan-appworks-functional-requirements-optimization-pdf-inspection.md) · [运维](03-05-plan-appworks-functional-requirements-optimization-operations.md) · [编码](03-02-plan-appworks-functional-requirements-optimization-reference-data.md) |
| 权威批次结算 | 用同键同值串错归因作回归，按独立提交、客户端结算和原终态分别取证。严格和默认分支均核实际读取、围栏、草稿和原写入数。新增身份映射、删除后缺行各用正式原操作裁决。原回执仍未决时只核原捕获。正式拒绝后目录缺少文件仍按原操作裁决。接口调用的客户端号只用于定位原捕获，正式终态按服务关联。 [数据库读取与未决](../tests/runtime/data-space/formal-owner/data-space-stale-unknown.test.ts) · [实际传输边界](../tests/runtime/data-space/formal-owner/formal-save-transport.test.ts) · [标准表格消费](../tests/ui/renderer/data-table/renderer-table-cell-save.test.ts) · [文件](04-01-plan-appworks-functional-requirements-optimization-json-files.md) · [外部接口](04-04-plan-appworks-functional-requirements-optimization-service-channels.md) |
| 确认后的独立读取 | 双读取目标中一个失效时保留另一目标的读取状态和原回执。确认后字段回读失败只重读并核旧值。报表恢复保留捕获之后的本地编辑，原写入数保持不变。 [DataSet 回归](../packages/spark-data/src/tests/crud/validation/query-save-receipt-identity.test.ts) · [物理资源](03-01-plan-appworks-functional-requirements-optimization-database-objects.md) · [报表消费者](../tests/runtime/application/report/report-management-page.create-and-recovery.test.ts) |

## 三、同一数据库 owner 的原批次核验

AT-07 的 FR-C05、FR-C06 按原批次核派发、分项结算和本次 DataView 采用；权限和聚合另沿 [01-01 公共运行](01-01-plan-appworks-functional-requirements-optimization-invocation-and-permissions.md#一同一次调用的边界) 取证。

严格策略在 DataTable 的 `crudConfig.requireOriginalReceipt: true` 声明，也可由原批次核验入口为适用 owner 明确提出。按正式 owner 的原派发批次核整组已捕获目标。一个目标表要求严格即整组适用。传入的 `receiptViews` 必须覆盖待核的原派发视图。既有兼容路径可以用同键现值构造本地回执，原操作的终态仍需要权威来源。严格模式可按原键只读核现值但无终态合同，原批次和行围栏继续待核。独立读取权限按使用方的实际查询确认。兼容核验可更新已读行的字段权限，表级新增权限须独立刷新相应查询。 [批次核验](../packages/spark-data/src/strategies/dataset/dataset-save-verification-delegate.ts) · [派发及策略](../packages/spark-data/src/strategies/query-save/query-save-dispatch-delegate.ts) · [数据库 owner](../packages/spark-data/src/query/formal-owner/request/runtime-api.ts)

| 消费路径 | 保留的行为及拟验出口 |
| --- | --- |
| 通用记录编辑器 | 默认兼容路径可结束编辑。明确要求原终态的表须保持待核、保留不属于该次的草稿，并能独立展示当前值。创建后续依赖正式新键，删除后续依赖原删除裁决。 |
| 工作流模型目录 | 按现有表配置和目录核验回调严格处理。原请求缺权威裁决时只读原 `WFM_FLOW_MODLE` 键，独立实例可取得现态，原目录不得以该读取推进原次待回读或结束确认。 |
| 文件和命令 owner | 按各自原次内容标识、版本或任务终态合同核验。范围扩充先区分已有只读取证、明确补偿和未提供原请求终态三种能力。审批命令单独核原决定，不能套用通用数据库的同值规则。 |

验证时依次量原请求实际派发次数、恢复读取的原键、局部 `receiptViews` 的拒绝、各目标状态与围栏，以及新实例获得的现态和权限。同键现值正反例同时纳入。 [混合数据库批次夹具](../tests/runtime/data-space/formal-owner/runtime-api.test.ts) · [标准记录编辑器](../tests/runtime/component/data-view-record-editing.test.ts) · [工作流目录入口](../tests/runtime/page/structured-config/workflow/flow-design/flow-model-directory.test.ts) · [人员正式入口](../tests/runtime/organization/master-directory/hr-master-directory-entry.test.ts)

## 四、定义数据的采用预览与确认

1. **冻结原捕获。** 检查协调器的批次、当前人及执行域、原视图与查询身份。现有捕获有对象键和操作数量。新增须使用正式保存键映射，删除须记原操作及权威裁决。数量和客户端提交键只用于定位本地意图。若同一原派发中还有未知分项，先只读核原次，不能以采用现态结束它们。
2. **只读预览。** 沿原 DataTable 和 owner 用隔离查询维持原筛选及当前权限，按正式键及归属验唯一目标和用户需要确认的可见字段，核全量匹配的依据和适用的版本。普通同范围其他行可独立存在。缺键、重键、错归属、字段不可读、被过滤或不完整均不给该目标生成采用依据。可复用 `withQueryView()` 的独立查询模式。离开作用域后不复用已释放视图的凭据，确认时重核有效来源。
3. **按显示结果确认与处置。** 将预览证据绑定到原捕获、目标键及显示的版本。确认前后重核执行域、视图与查询身份、适用读证据及本地草稿签名。每次处置前核目标状态，防止同步事件在同一操作中新增草稿。只处置仍匹配的目标，分项记录保留与处置。页面随后刷新也不得覆盖晚到或批次外草稿，刷新失败只重读。采用当前结果和原请求终态分别记账。
4. **退出验证。** 用模型和字段联合批次对照完整匹配、单个原目标缺失、换域或视图替换、预览后正式结果变更、等待期间或同步回调中新增草稿，以及已删除证明缺失。确认前预览不得影响原草稿，恢复全程零业务写入，独立重开对账实际读取。字段删除的核验与采用按钮沿同一证据链，避免在协调器核验中提前处置，再由入口重复刷新或清理。 [定义恢复协调器](../src/platform-adapters/data-space/model-source/data-space-definition-save.ts) · [字段删除会话](../src/platform-adapters/data-space/model-source/removal/field-remove-session.ts) · [字段恢复入口](../src/views/features/data-platform/data-set-management/design/ui/node-panel/fields/DataSpaceFieldEditor.vue) · [独立预检用法](../src/platform-adapters/data-space/model-source/field/primary-key.ts) · [设计工作区入口](../tests/runtime/page/design/native/design-page/data-space-design-page.entry-history-arrays.test.ts) · [暂存设计恢复](../tests/runtime/page/structured-config/design-clients.test.ts)

### 原定义日志和页面处置授权

**现状复现。** 定义协调器用当前视图的 `hasUnconfirmedSave` 定位待核，再调用普通 `saveChanges()`。两个隔离 owner 同批时，首次已确认的目标不在随后返回的分项里。两项最终均应用仍被协调器误判为回执无效。一项已应用或未派发时，另一项的明确未应用可以被误判为整批未应用。原批次释放后，同一视图同一键的新待核捕获能被旧协调器对象读成旧请求已确认。另证实已明确未应用时 `discardLocalChanges:false` 仍可丢草稿。字段工作区实挂时，未被原批次捕获的来源入参在核验等待中产生编辑覆盖或暂存修改，外层刷新准备均将其丢弃。 [定义协调器](../src/platform-adapters/data-space/model-source/data-space-definition-save.ts) · [暂存执行器](../src/platform-adapters/resources/repository/staged-design-file-view.ts) · [正式 DataSet 定向夹具](../tests/runtime/page/structured-config/design-clients.test.ts)

1. **绑定原次。** 保存时关联原 DataSet、原批次 `batchId`、正式 owner、视图和捕获目标。复用元数据命令以原批次调用 `verifySaveJournalAndRead()` 的方式，原日志及当前实例不再匹配时零读取、零清理、零重发。缺日志的历史待核捕获保持未决，不能靠同键替换。原批次标识限本地定位，服务终态另需正式原请求证据。
2. **保留逐目标证据。** 用原日志的完整分项结算 `confirmed`、`unknown`、`pending`、`partial` 或 `not-applied`。本次新增回执与先前已确认分项对账。原日志的确认数不足以验证新增键映射、具体操作和回执细节，沿同一原日志或原回执保留具体证据，适用材料缺失继续待核。部分操作完成或仍含未派发分项时，禁止进入整批完成、采用现态或草稿清理。普通核验使用专用恢复通道，工作 Plan 及其他写入后续另按其工作合同发起。
3. **按所选动作授权。** 模型、字段、来源输入、数组和适用删除入口分别把按钮映射为只核原次、放弃明确未应用的原草稿、丢弃已确认目标的本地修改或采用当前结果。用点击时展示的原目标及草稿身份冻结授权，后到 `pending` 不扩大范围。只读核验保留草稿。保存确认后的模型、字段或来源刷新遵照同一范围，后到或批次外草稿引起的刷新延期单独显示。
4. **取得有效采用证据。** 预览只给当前人可读的值、原键和适用版本。确认时按原键重新取有效独立查询，复核预览内容、权限、覆盖范围及草稿签名，并在处置完成前保留本次证明有效。独立 owner 不能派生或已换域时停止。同步回调修改下一项目标时保留其新草稿，已处置的分项按实际记录。清理事件报错时复核是否已执行，按分项显示结果。原查询及本地处置分别核验。

[批次核验与工作 Plan 回调](../src/platform-adapters/data-space/view-design/design-session.ts) · [字段入口](../src/views/features/data-platform/data-set-management/design/ui/node-panel/fields/DataSpaceFieldEditor.vue) · [模型入口](../src/views/features/data-platform/data-set-management/design/ui/node-panel/data-set-design-node-panel.vue) · [数组恢复](../src/platform-adapters/data-space/model-source/array/array-session.ts) · [来源恢复的显式动作](../src/platform-adapters/data-space/model-source/source/model-source-edit-session.ts) · [工作区实挂夹具](../tests/runtime/page/design/native/design-page/data-space-design-page.entry-model-fields-deletion.test.ts) · [独立读取证明](../packages/spark-data/src/strategies/query/read-result-delegate.ts)

## 五、公共批次草稿的分项处置

**现状复现。** 原批次各视图明确未应用时，`discardSaveJournalNotApplied()` 在循环前检查所有草稿，真正处置每个视图前未重核。首个清理事件可改变下一视图，结果清掉新编辑。回调可同步释放原日志，旧循环仍继续。首项变更后回调抛错时，日志可能仍记未清。自动核验带 `discardNotApplied` 时，旧快照可随 `retained` 返回且原日志被释放。实际整报表删除的写入准备拒绝分支也复现了新编辑丢失或已清项被一并报作保留。标准记录编辑器只验证所开行属于批次，随后可处置另一命名视图的原草稿。 [批次草稿接口](../packages/spark-data/src/strategies/dataset/dataset-save-journal-delegate.ts) · [核验与清理汇总](../packages/spark-data/src/strategies/dataset/dataset-save-verification-delegate.ts) · [报表实挂](../tests/runtime/application/report/report-management-page.multi-record-failure.test.ts) · [记录编辑实挂](../tests/runtime/component/data-view-record-editing.test.ts)

| 验收顺序 | 候选处理与应交证据 |
| --- | --- |
| 处置前 | 在原 DataSet 按原批次、视图实例和原目标键确认未应用及清理授权。整批先预检，再用同一处置所有权保护批次指针与执行入口。单记录只授权自己，发现需联合处理的分项时进入明确的批次入口。单记录确定拒绝后已有的适用清理仍走公共入口。 |
| 逐目标处置 | 每项即将清理时重核原日志、视图、当前查询范围和草稿签名。发生后到编辑、视图替换或重入时保留当时草稿。由本地变更实际提交点记录处置，覆盖数据与跟踪状态已变、同步事件随后报错，以及同目标清理后产生新草稿。分别量第一项已清、后项保留和回调错误。 |
| 处置后 | 将原服务结算、逐项目本地处置、日志释放和各目标读取分别返回。未派发或未知分项仍占原批次，不释放。可释放的终态批次先保留处置证据，再释放并说明保留草稿的可用入口。独立重读分别显示成功、延期、失败；清理与重读零业务写入。 |

命名视图和模型更名的场景原文采用也使用多视图清理。场景文件是否已在当前工作区生效、视图草稿是否已清及正式存储是否写入各有证据。同步变化使候选无效时，保持工作区原文及后到草稿，记录已执行的本地清理。该链沿 05-01 验证，保留文件 owner 与数据库批次各自的合同。 [场景原文采用复验](05-01-plan-appworks-functional-requirements-optimization-data-space-design.md#场景原文采用与多视图草稿)

### 标准记录与整组续办

**现状复现。** 实挂报表共享记录弹窗，在一期 I1、二期 I2 的原批次中，I1 的「继续下一保存阶段」可连续派发 I1、I2。I1 已确认后再打开 I1，可仅派发 I2。同一动作的协调器仅要求原日志有当前键，实际 DataSet 会按顺序遍历所有未结束阶段。I1 关闭也可把原批次的 `continue-phase` 改为 `retain-draft`，I2 草稿仍待办。该变化影响公开反馈，整组领域入口仍有自己的继续合同。 [共享记录弹窗](../src/views/features/shared/record/feature-record-dialog.vue) · [记录恢复](../packages/spark-component/src/components/containers/support/crud/useDataViewRecordEditing.ts) · [阶段执行](../packages/spark-data/src/strategies/dataset/dataset-save-execution-delegate.ts) · [实际弹窗夹具](../tests/runtime/application/report/feature-record-dialog.test.ts)

| 当前记录入口 | 候选约束和应交证据 |
| --- | --- |
| 继续与关闭 | 校验运行实例、原批次和本次调用可能继续的完整待派发目标。只有全部归当前记录的适用原范围时，才可调用整批继续。当前记录已应用、另一目标仍待办时转原联合入口，关闭保留各方草稿和原批次续办状态。既有已确认目标不重发。按钮依据可执行范围决定继续或说明原入口。 |
| 回执核验与反馈 | 待核视图和捕获键必须满足原核验合同。仅另一视图未知时说明原入口，当前窗口零读取。获准只核当前记录时可以签收该记录，原日志仍保留其他未派发阶段。挂起后切换记录、视图键、PageRuntime 或查询，即使再切回也须屏蔽本次迟到的窗口反馈。原请求已确认的服务结果有效，之后独立读取可分别验证。 |
| 领域整组动作 | 应用创建、维度规则删除、工作流设计等以原领域入口的明确授权执行完整阶段，校验各自原始前置、条件及阶段间交接。不同工作区按各自合同处理已确认与未派发目标。续办正例同时核原次回执不重发、后一阶段何时首次派发，以及晚到编辑保留。 |

现有原批次继续接口保留整组语义，限定单记录入口及其传入的原批次范围。单行所在视图的权限仍须由各自正式查询和服务裁决。 [记录回执回归](../tests/runtime/component/data-view-record-editing.test.ts) · [公共分阶段正控](../packages/spark-data/src/tests/crud/validation/query-save-validation.test.ts) · [应用创建](../tests/runtime/application/application-manager/application-manager-page.test.ts) · [维度整组删除](../tests/runtime/application/dimension/dimension-rule-deletion.test.ts) · [工作流设计](../tests/runtime/page/structured-config/workflow/flow-design/flow-design-save.test.ts) · [续办与迟到反馈验证](07-02-plan-appworks-functional-requirements-optimization-regression-and-history.md#十七单记录续办迟到反馈及维度分阶段删除复验)

### 完成回调与后续阶段

原回执和独立读取分开验证。运行 `pnpm run verify:cross-layer` 时依次传入包内回执用例和宿主恢复用例的完整路径，记录两层各自的实际执行结果。 [包内原回执](../packages/spark-data/src/tests/crud/validation/query-save-receipt-identity.test.ts) · [宿主恢复](../tests/runtime/page/save-dataset-recovery.test.ts)

**本地对照。** 用数据库和文件 owner 组织两个已声明阶段。数据库保存成功，完成回调在本阶段抛出回读错误。首阶段仍返回 `success: true` 并附 `followUpError`，执行器完成两个阶段，数据库与文件各派发一次。`requireCompletePhase` 在此检查保存分项齐全。实际业务是否还需要回读或其他回调完成，由领域入口按自己的输入合同判断。 [阶段执行](../packages/spark-data/src/strategies/dataset/dataset-save-execution-delegate.ts#L458) · [数据库与文件夹具](../packages/spark-data/src/tests/crud/validation/query-save-validation.test.ts)

| 后继动作所需输入 | 判定与恢复 |
| --- | --- |
| 只依赖已确认的保存回执 | 在原阶段和当前权限允许的范围内，可继续适用的未派发项。已确认写入和回调归属分别登记。 |
| 还依赖已完成的回读或业务回调 | 领域入口按原键、有效执行域、正式版本及回调结果确认前置；缺前置时后继动作零首发。已确认但回读失败只重读原目标。回调中的独立写入按其原 owner、原请求和回执续核，保留前一阶段回执，零重发。 |
| 数据库已确认、文件尚未派发 | 原次核验只读，保留数据库分项回执和未派发的文件范围。依现有业务合同，在获准的显式继续时核文件原目标、基线和当前编辑，区分续接原批次或新批次。后到草稿及新范围单列。 |

### 回执归属与采用后的写入边界

以下对照从原 DataSet 保存及核验入口进入，使用隔离正式 owner 与文件存储。历史服务条件按责任方提供的当前合同取证。

| 断点 | 当前隔离结果 | 验收出口 |
| --- | --- | --- |
| 回执归属 | 同一数据库 owner 的两个正式模型各更新一行，主键值相同。交换两个物理模型的回执桶，一次 POST 后两视图均成功并接纳对方的返回值，草稿清除。请求侧模型名和各自相同的行键仍通过后续核验。 | 用原请求、正式模型及动作映射回执，再核目标主键。顺序映射须有正式服务合同。交换回执桶、不同模型同键及同模型不同作用域作对照。失配时保留原批次，避免错误基线和后续派发。 |
| 分项与状态冲突 | 只提交更新时，多余的删除动作桶未进入回执分项。嵌套业务成功下的字段失败诊断未进入错误判定。模拟非零业务码同时带更新回执行时，现行按明确拒绝结算，草稿保留且未标待核。适配输出只证明当前投影。 | 分开保留正式外层状态、分项回执和字段诊断。服务确有联动动作时取处置合同和实际对象关联。未获证的范围外动作或冲突状态不能用单个成功码、拒绝码或过滤后的回包确认原次。仅查原次并保留已获权威确认的分项。 |
| 采用当前结果前的预览 | 确认原 DataSet 批次后注入无效聚合回执，在原目标新增本地编辑。显式采用动作先清同目标草稿，再读取。只改过滤排除原键及不改过滤的正常空，两种均报告已采用；读取失败时原无效回执标志保留，草稿已被处置。恢复三组都无第二次写入。 | 预览核原 DataView、查询范围、正式键及可读值。原对象未读到或读取失败时保留本地草稿，分别记录原因。采用确认按预览范围校验新的读取及原目标草稿，不把处置本身当作原保存的终态。 |
| 采用后的普通节点删除 | 对照一先执行了一次隔离数据库原批次，再由夹具独立恢复原图并返回无效聚合回执。显式采用后仍显示原删除未生效，允许取消捕获。对照二由独立变化形成相同删除结果，原数据库命令零派发，显式采用后却触发一次布局上传。 | 采纳当前图只证明该读取和获准的本地处置。原次确未应用或确已应用以权威结果裁决。未知持续时保留原捕获，取消清理及布局首次写入按各自原条件验证。若业务允许对现态发起新布局清理，另走获准原入口和条件写入。 |

[回执桶及字段诊断](../packages/spark-data/src/query/formal-owner/save/save-result.ts#L49) · [正式 DataSet 隔离夹具](../tests/runtime/data-space/formal-owner/runtime-api.test.ts) · [采用入口](../src/platform-adapters/data-space/model-source/data-space-definition-save.ts#L177) · [节点删除与布局复验](03-03-plan-appworks-functional-requirements-optimization-logical-view-workflow.md#触发执行与后继结果)

## 六、待排定的本地修订范围

| 来源 | 允许改动的候选范围 | 预算及可检验出口 |
| --- | --- | --- |
| FR-C05、FR-C06、AT-07 原批次核验 | 复用正式数据库 owner 的既有严格策略，结合正式分项关联及冲突状态合同核回执归属。核通用记录编辑器及适用的依赖原终态入口，逐入口确认表配置或调用范围和现态提示。保留既有兼容消费者、文件及命令各自的恢复合同。 | 一批。默认兼容、配置严格、调用严格、混合表及原回执视图缺失均通过定向测试。同键异模型、回执桶错序、范围外动作及字段失败诊断分别验证原次处置。实际消费者分别核现态、原次仍待核及后续动作；失配不重发。 |
| FR-C06、AT-07 公共草稿处置 | 公共 DataSet 的同批清理、日志释放及核验结果，以及报表和标准记录的消费。同期核共享记录的阶段续办、关闭和迟到反馈，保留明确的整组入口。 | 一批。验证逐项完成、保留及错误，回调改动、尝试释放或重入时不丢新草稿。单记录的清理、继续和关闭保留作用域。包和对应页面的定向用例通过，只读核验和清理零新写入，获准续办只派发原未执行目标。 |
| FR-C06、AT-07 定义采用 | 先在定义恢复协调器接入原日志，再在模型、字段、来源、数组和适用删除入口区分只读核验、草稿放弃与采用确认。复用正式读 owner、原捕获和草稿守卫。正式映射键和删除裁决缺失时保留对应目标。 | 一批，先核原日志再验入口。旧批次不能核到新请求，部分成功和未派发分项不混算。只读核验和预览保留草稿，仅明确授权的处置可影响匹配目标，失败或新编辑保留。零业务写入，分别记录当次采用、原裁决及独立重开。 |
| FR-C06、AT-07 场景原文采用 | 场景来源的多视图清理和工作区应用，沿 05-01 的两个实际入口。 | 一批。原文允许应用和被阻止分别对账，验证已清、后到草稿、缓存状态和零业务写入，保持单视图及合法采用路径。 |

正式原请求裁决与独立消费样本依 F-1 取证。 [F-1 恢复取证](07-04-plan-appworks-functional-requirements-optimization-blocked-evidence-recovery.md) · [AT-07 原批次与采用分项](../docs/architecture/appworks-functional-requirements.md#at-07-原批次与当前结果采用分项) · [分项验证记录](07-02-plan-appworks-functional-requirements-optimization-regression-and-history.md#十六公共清理报表反馈及场景原文采用复验)
