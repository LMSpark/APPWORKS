状态：draft

# 既有取证 04-05 · 报表绑定与运行

既有专项执行和取证资料。现行承接工作包为 [W-18](../docs/architecture/appworks-project-planning/plan-tree/07-capabilities/07-02-extended-capabilities.md#w-18)、[W-03](../docs/architecture/appworks-project-planning/plan-tree/02-functional-data/02-02-data-definition.md#w-03)、[W-17](../docs/architecture/appworks-project-planning/plan-tree/07-capabilities/07-01-foundation-capabilities.md#w-17)、[W-14](../docs/architecture/appworks-project-planning/plan-tree/06-runtime/06-01-page-runtime.md#w-14)、[W-15](../docs/architecture/appworks-project-planning/plan-tree/06-runtime/06-02-original-operation.md#w-15)。

依据原工作包职责、当前源码与正式证据推进，对应工作包、用例和前置以父计划为索引。 [专题取证说明](04-plan-appworks-functional-requirements-optimization-files-integrations.md) · [既有任务及取证索引](../docs/architecture/appworks-project-planning/legacy-acceptance-crosswalk.md) · [需求说明书](../docs/architecture/appworks-functional-requirements.md)

## 6. 第 15 包 · 报表头、版本、模板与运行

**源码事实。** 目录从当前 `Base_ReportInfo@default.createuser` 引用查 `Base_UserInfo@default`，历史版本从 `Base_Report@byReport.createuser` 查 `Base_UserInfo@versionCreators`。两入口各自按当前查询的可见引用匹配人员业务键 `rowid`，用正式人员行键 `ID` 校验唯一可读映射。读取不到姓名可独立重试。绑定对话框捕获原报表头、原启用版本及 `Base_DataSet@picker` 的选择，提交 `version_dataid` 和 `DataFormID` 后刷新 `info`、`report` 两视图。启用提交版本状态和报表头指针，当前只刷新版本视图（G-16）。当前登记的 `reportManagement` 承接目录与历史版本。设计器、查看页、正式模板保存和适用 ReportHost 引擎待 G-11 的责任方提供入口和合同。 [报表场景](../config/pages/integration/report-management/pagedata.json) · [目录](../src/views/features/integration/report/ui/report-management-page.vue) · [历史版本](../src/views/features/integration/report/ui/report-version-dialog.vue) · [人员双键读取](../src/views/features/shared/runtime/use-creator-reference-lookup.ts) · [数据空间绑定](../src/views/features/integration/report/ui/report-model-dialog.vue)

| 验收分支 | 原入口、owner、回执、按键读回及下游 | 失败与恢复 |
| --- | --- | --- |
| FR-15-01 创建人 | 原报表目录和独立历史窗口各从自己的原行读取可见 `createuser`，分别在自己的人员命名视图按 `rowid` 查询。核人员 `ID` 正式键、唯一性、当次姓名可见性、完整读和查询代次 → 在目录及版本的真实姓名字段各呈现和重试。纯查询证据取实际两份查询和同键结果。 | 同名、隐藏、重复、缺键、被更换的原查询和迟到响应分别覆盖。缺稳定 `rowid` 或正式迁移映射时历史引用保持待核。第 17 包持有人员主数据合同，报表保留自己的入口、视图与完整验收。 |
| FR-15-01 绑定与启用 | 以原 `Base_ReportInfo.rowid` 和 `Base_Report.rowid/RptID` 核头与版本关系，绑定时沿原 `version_id` 定位原启用版本，选择正式 `Base_DataSet` 键并分别核头 `version_dataid` 与原版本 `DataFormID`；启用另写头 `version_id`、空间键及适用版本 `State` → 分目标保存、原回执核对 → 独立按原头键、选定版本及受影响兄弟版本回读，核 `version_id`、唯一启用状态、`version_dataid` 和 `DataFormID` 一致指向本次生效范围 → 运行入口按正式发布／启用结果确认原版本、原空间和原模板。 | 两会话交错启用不同版本，按正式条件提交及最终回执解释胜出项。覆盖错报表、不可读或不完整版本集、部分成功、回执丢失、已确认但头／兄弟版本读回失败。完整刷新需要显示原目标相符和唯一状态。 |
| FR-15-01 应用归属与运行交接 | 应用选择按原 `Base_AppSystemList.rowid` 保存 `Base_ReportInfo.modid/modname`。同名应用在隔离环境可改原应用键且只写头，独立重开仍读到原启用版本及两个空间键。 | 分别核目录维护的当前执行域、报表声明应用、原空间归属、目标消费应用本人许可。目标域从正式入口读版本、空间、模板。获准跨应用消费沿 FR-19-03，候选可见只签本次目录读取。 [归属校验](../src/views/features/integration/report/ui/report-format.ts#L23) · [候选场景](../config/pages/integration/report-management/pagedata.json#L76) |
| FR-15-01 单版本与整报表删除 | 单版本捕获原 `rowid/RptID/State`；隔离对照删除标为停用、仍被头指向的版本后，头指针保留。整报表用 `Base_Report@byReport` 的当前结果暂存目标版本和头。过滤掉一个版本或在派发时另添版本，两组均确认捕获项却留下同报表版本。完整结果对照删尽其三个版本，另一报表版本保留。 | 单版须核头指针和实际引用。整删须由服务裁决完整集合及并发条件，当前人可读的总数和完整分页只证明该次投影。各分项按原回执和独立读回结算。适用的模板、历史产物和共享空间按各自引用规则验保留或处理。 [单版本删除](../src/views/features/integration/report/ui/report-version-dialog.vue#L140) · [整报表删除](../src/views/features/integration/report/ui/report-management-page.vue#L239) · [实际页面隔离夹具](../tests/runtime/application/report/report-management-page.multi-record-failure.test.ts) |
| FR-15-02 模板与运行 | 经获准设计入口按正式报表和版本选原模板，按第 11 包→第 15 包的 DX-10，经文件 owner 保存并核原定位、字节及版本，关联保存另取回执 → 独立重开该版本对应模板 → 经获准查看入口及批准引擎版本，以 `Base_DataSet` 目录的正式绑定定位获准目标场景，从该场景实际业务命名 DataView 读取查询数据再预览与导出 → 用实际运行记录关联模板修订、版本、数据范围和产物，独立打开和检查内容。 | 覆盖错引擎／版本、模板缺失或损坏、范围变化和字段不可见。设计模板、预览、引擎导出及适用的服务端产物按各自合同与原键取证。 [两类报表产物历史对照](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-10.md#report-rendering-export-contracts-20261127) |

**工程反例。** 用报表系统页、真实 DataSet 与隔离传输对照绑定及切版。空间选择在提交前的请求拦截阶段发生查询上下文变化，仍按旧选择写入。绑定后的两表读取可成功返回同键旧空间或缺原版本，弹窗仍关闭。启用仅刷新版本，在独立重开可见头指针回退、兄弟并行启用或缺目标版本时仍提示已启动。另在原保存实际入隔离存储时启用原快照中停用的兄弟，原写只处理旧启用和目标两项，重开两个版本均启用。将目标版本的 `DataFormID` 指向候选目录中不存在的空间，启用仍将该键写到头记录。已绑定或已启用的零写分支在隔离存储随后改指时也不重读，按旧值提示无需修改。复验分别取原提交状态、各回读数据与可否向运行入口交付，迟到选择失效要求零实际传输，原已确认时重读零新写入。 [保存与读取实现](../src/views/features/integration/report/ui/report-save.ts)

| 产物路径 | 目标与正式输入 | 证明及恢复 |
| --- | --- | --- |
| 版本设计、引擎预览和导出 | 参考引擎按原启用版本行键取 `.json` 设计，旧入参名 `reportid` 在此表示 `version_id`。确认同版本正式空间与设计快照来源的映射、原模板字节，以及目标场景中当前人获准业务 DataView 的本次数据 | 适用运行器实际装配、预览、PDF 或 Word `Blob` 导出各有证据。参考预览行上限只证明有限预览，需另核任务范围与完整性。 |
| 适用的服务端 DOCX 合并 | 参考服务的 `reportid` 表示头记录键，与原业务 `rowid`、范围和格式一起入参。由正式服务核实际启用版本、DOCX 模板、空间及权限 | 参考 route 已登记在源码索引，留存网关文档未登记对应 POST。部署与获准链路确认后按原次回执核 `fileName/filePath/state`，独立打开正式产物。未确认时仅核原请求。 |

**文档出口与实服恢复。** FR-15-01、DX-05 与 AT-13 明确目录和版本的独立来源及双键反查。DX-14／G-16 逐项规定头、选定版本、兄弟版本的期望字段、独立读回及其不足。FR-15-02／G-11 将引擎装配、原模板关联、受权数据和产物串到原启用结果。建议文档审阅一轮。报表、数据空间与发布责任方先给出同一在服版本中的一份获准报表，具备原头、启用版本、正式空间、当前人查询入口，以及适用产物路径的原模板文件定位和授权。引擎与服务合并各需自己的部署、输入、回执及导出合同。版本条件提交和并发终态另由报表服务方确认。前置 C 的人员身份证据从本次报表场景验证。最多两批，先核创建人、绑定、启用和兄弟版本，再核独立运行、预览与实际导出。 [创建人回归](../tests/runtime/application/report/report-creator-lookup.test.ts) · [失败与未知状态夹具](../tests/runtime/application/report/report-management-page.multi-record-failure.test.ts) · [空间绑定两表回读与独立重开](../tests/runtime/application/report/report-management-page.create-and-recovery.test.ts)

以上夹具的空间绑定结论限定原头与启用版本两表。版本切换后的兄弟版本、正式引擎和导出仍沿 AT-13 分项验收。 [原两表工程证据](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-01.md#aw03-report-model-binding-readback)


## 原日志清理与报表反馈

覆盖整报表删除和适用联合启用或绑定的原批次。以报表头及原版本键为准，分别验证原拒绝或部分确认、明确未应用草稿的处置和原目录读取。真实挂载的传输准备拒绝对照中，两模型均未写。首个清理回调改出版本新值后，该值被第二次清理丢弃。首个回调在头草稿已经撤销后抛错时，版本草稿仍在，页面却一并报原草稿已保留。独立重开对账头及两个版本。拟修后按原目标显示已撤销、保留及处置错误，目录延期和草稿处置可以并存。释放日志后仍有待处理草稿时，显示当前页面可继续的操作。 [公共批次分项](01-02-plan-appworks-functional-requirements-optimization-save-and-recovery.md#五公共批次草稿的分项处置) · [共享记录弹窗的续办边界](01-02-plan-appworks-functional-requirements-optimization-save-and-recovery.md#标准记录与整组续办) · [正式目录恢复](../src/views/features/integration/report/ui/report-management-page.vue) · [报表保存及反馈](../src/views/features/integration/report/ui/report-save.ts) · [报表实挂](../tests/runtime/application/report/report-management-page.multi-record-failure.test.ts)

## 报表模板、查询与产物复验

对应 [AT-13 分项](../docs/architecture/appworks-functional-requirements.md#at-13-报表模板数据与产物分项)。目录归属变更及两类删除按上节各自验收。历史只读样本能核报表头和已启用版本的引用；三个样本在当时 `Base_DataSet@picker` 没有同键可读结果。当前有原指针时，先独立核当前人的空间访问、实际用途及正式查询再认定运行输入。 [原指针与空间取证](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-03.md#2026-11-25-d99-同路径系统页的主场景复核)

| 复验项 | 当前实现或留存证据 | 接续及反例 |
| --- | --- | --- |
| 版本模式与模板保存 | 现有「报表设计」弹窗仅处理版本。初始新增的合并标志会把看板标志关掉，历史新增会独立继承两个标志，未复制空间与模板。留存参考引擎按版本键读取 JSON。参考合并模板从列表行上传 DOCX，按当时版本命名并走参考覆盖与文件范围。通用二进制上传的现行合同是同企业、不覆盖，可接受服务改名，原 File 和 ACK 必须归同一实例核字节。 | 从报表责任方取得正式版本模式与文件关系，先只读核原路径、文件修订和字节。对照旧版可读而新版缺模板、历史双标志冲突、不同文件同名或服务改名；分别取 JSON 与适用 DOCX 的条件写入和原请求裁决。通用文件定位只能证明通用文件自身可读。 [版本入口](../src/views/features/integration/report/ui/report-version-dialog.vue#L112) · [文件资源登记](../src/platform-adapters/resources/repository/file-resource-registry.ts) · [通用文件回执](../src/platform-adapters/api/design/lowcode-binary-file-upload.test.ts) |
| 快照与授权预览 | 留存参考按版本设计快照的 `dataSourceId` 取参数定义，再按参数读取最多 500 行。参数弹窗取消的旧行为只关闭窗口。归档代码事实与主仓未接 ReportHost 的状态分别记录。 | 发布方先确认原设计或查看入口、在服引擎与文件 owner，再给同版本的正式空间绑定、参数及可读的命名视图。对照同版本快照仍指旧空间、同键参数改版、原参数取消语义、旧查询晚到、0／499／500／501 行、无权与未读全。预览诊断计数保留该次范围，正式业务汇总另核口径与完整性。 [参考预览深链，第 235 行](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-09.md) · [正式分页计数](../packages/spark-data/src/query/formal-owner/query/query-resource.ts#L86) |
| 引擎实际导出 | 参考引擎可返回 PDF 或 Word Blob。当前主仓报表夹具覆盖目录、版本和模型绑定，运行器未登记。 | 在独立获准实例实际装配。记录模板修订和字节摘要、版本、授权查询代次和导出范围。按实际文件格式解析输出，核隐藏、脱敏、原业务行和适用分页合计。对照同后缀损坏文件及同名不同原请求。对照只含预览行与完整导出，换域、撤权及实例复用时按当次正式查询重新核证据。 [参考双路径](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-10.md#report-rendering-export-contracts-20261127) |
| 服务端 DOCX 合并 | 端点台账为参考源码证据，留存网关文档未登记此 POST。参考请求按报表头及原业务行，`isCrossEnt` 默认真只属参考 DTO，回包的文件名、路径和状态单列。 | 若正式交付包含合并，先取得部署版本、获准执行域与显式企业范围、模板所有者和原请求终态合同。对照命令执行时的启用版本与后来启用版，独立读取本请求回执所指文件，核内容、授权与原业务行。仅有响应文件路径、预期字节或实际存在的同名文件时保留各自证据。 [参考端点来源](../backend-api-contracts/lowcode-endpoint-ledger.json#L3304) · [两条产物合同](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-10.md#report-rendering-export-contracts-20261127) |

## 实际渲染输入与出件

隔离正式查询返回 ROW-1、ROW-2 和总数 2，原实例留有一条待新增和一条待删除。刷新后原查询证明有效，`isCompleteResult()` 通过；当前行含 ROW-2 与待新增键，`readSnapshot()` 的两个投影项均不含 ROW-1。此次只刷新查询，新增业务写入为零。 [快照及完整性判定](../packages/spark-data/src/strategies/query/read-result-delegate.ts#L128) · [暂存数据夹具](../tests/runtime/data-space/formal-owner/data-space-mixed-drafts.test.ts)

从独立只读实例按获准命名视图核原查询、过滤及数据代次。正式实体按原键和该次获准字段值逐行对账，统计及无实体键结果按原分组范围和结果值对账。核验用键可脱敏，送入引擎只含本次许可的投影。由引擎责任方按同次修订与实际装配记录核数据源及数据带接到实际命名视图和字段。用等量异键、同键旧缓存值、模板保留旧设计样例、同名不同视图和旧引擎异步完成的对照核实际接纳。按同一原运行关联实际 Blob 并解析内容。缺正式运行入口时先核获准模板依赖及独立只读 DataView，实际引擎及出件保留待验。 [运行参考](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-10.md#report-rendering-export-contracts-20261127)

## 报表元数据到正式运行

| 当前证据与反例 | 后续验收 |
| --- | --- |
| 双记录新增的挂载对照独立重开读到头 `version_id` 和初始版本 `RptID/State=1`，两个空间键仍未填写。原丢回执分支中即使两个新行都可读，原提交仍处于待核。 | 把头、初始版本接纳与运行前置分开。目录 `useStatus` 与版本 `State` 各核自身含义。按原请求和各自回执核创建，再按头指针、版本、正式绑定、模板、本人入口及业务 DataView 核运行就绪。 |
| 初始新增在应用候选刷新后，使用已隐藏／脱敏的 `AppDesc` 回填 `modname` 并提交。独立重开读到原本不可读的标签。按原应用行核当前可读键和名称的内存候选在两种情况下零写，保留头及版本草稿；可读名称正控继续通过。编辑入口共用该回填函数。 | 按当前获准应用候选查正式键及名称，区分改归属与普通编辑。校验实际派发时原证明未被替换；缺名称权限时不得采用原始值，获准保留旧名称的普通编辑单列验收。 |
| 原绑定从报表头和启用版本选中同一空间。实际挂载在按下确定前注入描述草稿或版本名称草稿，两次分别随模型绑定保存，正式模拟回读可见该额外字段。候选先核这两个目标尚无待处理字段，冲突时零写且保留各自草稿；同值与单目标提交、派发后保留新草稿的正控继续通过。 | 只捕获本次 `version_dataid` 与 `DataFormID` 的变化，覆盖同一行、不同目标、同值零写及暂存事件期间注入的新独立编辑。获准实施可比较按字段隔离与冲突拒绝，撤销只限本次能证明所持的编辑。实际派发前核原头、版本、查询及提交字段。 |
| 历史新增从原启用版本读到明确未知的模式值时，把该值归为关闭并保存，新实例读到关闭。限制显式已知值的内存候选保留两项正式常见值，并对未知样本零写、零暂存。双标志已有独立对照。 | 服务方明确模式值域、缺字段与存量组合的解释。先验历史只读，按模式验继承、编辑、启用与实际就绪；旧版本模板或锁定运行配置须按原引用保护，不能根据新元数据推导已复制。 |
| 当前报表场景 `Base_DataSet@default` 和 `@picker` 提供空间目录字段。既有报表管理与版本窗口覆盖元数据，没有正式预览、版本设计模板保存或导出宿主。参考客户端导出返回 Blob；服务端合并仅有参考端点登记。 | 先对账报表头键、版本键和原业务行键。目录 `byReport.reportId` 及参考合并 `reportid` 取头键；参考设计／查看 `reportid` 取版本键。按获准版本和同域正式场景装配业务命名 DataView，对账设计快照 `dataSourceId` 与正式空间绑定，分别验证本次模板字节、授权数据及真实产物。 |

客户端证据关联本次运行、实际模板版本、查询代次、导出范围和产物摘要，再独立解析所生成的文件；文件格式无需假定内建报表标识。合并责任方另外提供在服原请求、实际采用的启用版本、模板定位、权威终态及正式产物。已保存的样本可以分别只读验真实现态。 [目录场景与正式空间](../config/pages/integration/report-management/pagedata.json) · [绑定暂存](../src/views/features/integration/report/ui/report-model-dialog.vue) · [应用名称回填](../src/views/features/integration/report/ui/report-format.ts) · [原产物合同](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-10.md#report-rendering-export-contracts-20261127)

## 版本条件、模板写入与原产物

**版本条件。** 在实际历史版本窗口中，已知启用的旧版本在切版时被停用。旧兄弟版本的 `State='2'` 时，当前解析按非启用处理，保留该状态并启动目标版本。在同一窗口删除未被头指向的版本，`State='0'` 与 `State='2'` 均可删除。另在头指针及头空间字段不可读、仍有写权限时，现行启动也可更新头和版本。独立读回确认上述隔离环境的头、空间和版本状态。正式值域及版本整体条件须按服务合同取证；启用和删除各区分已知停用、未知、读不到及正式原值变化。写许可与原指针条件分别核验。具备受控修复入口时按其正式条件和受影响版本验收。 [状态解析](../src/views/features/integration/report/ui/report-format.ts#L18) · [启用与撤下](../src/views/features/integration/report/ui/report-version-dialog.vue#L140) · [挂载夹具](../tests/runtime/application/report/report-management-page.multi-record-failure.test.ts)

**绑定到实际可用版本。** 同一报表的两版在提交前已同时启用时，模型弹窗仍按头指针选择一版，确认后关闭。独立重开显示头和所指版本改为 D2，兄弟仍启用且为 D1。另一个报表自己的活跃版在对照中保持不变。核当次正式范围内的版本唯一性及头指针条件，并在实际保存裁决处检查未见或后到兄弟。出件前再核本人获准的空间、实际命名视图、模板及原版本。 [绑定的原启用版本](../src/views/features/integration/report/ui/report-model-dialog.vue#L46)

**模板派发及关联。** 主仓的通用文件登记未提供报表模板 owner。现有二进制命令的派发、原 File 字节确认与业务引用是不同证据。正式报表入口若复用该基础适配，按 DX-10 先验真实传输前的模板选择及原版本、执行域和写权限，并核明确零派发、已发未知及已确认后只读三个分支。JSON 设计和适用 DOCX 模板各核实际存储 owner、修订、字节以及版本到模板的正式关联。通用命令的确认只支持自身的文件阶段。 [通用文件交接复验](04-01-plan-appworks-functional-requirements-optimization-json-files.md#二进制文件派发与报表模板交接) · [文件资源登记](../src/platform-adapters/resources/repository/file-resource-registry.ts)

**原产物关联。** 用两笔同名同摘要的生成区分原操作。引擎沿原运行及本次采用的模板修订、查询代次和导出范围，关联实际 Blob，独立解析内容。适用合并沿原请求及正式结果键，定位该次不可变文件修订或正式不可变定位，再核内容与权限。运行或命令已确认但文件拿不到时，保留原操作结果及文件待回读。另一笔字节相同、当前启用版本相同，以及同名文件可以打开，各自按现态记录。适用的合并端点只有参考源码索引，正式启用版本、任务、文件定位及回读权限须由部署样本补齐。 [AT-13 验收分项](../docs/architecture/appworks-functional-requirements.md#at-13-报表模板数据与产物分项) · [参考端点登记](../backend-api-contracts/lowcode-endpoint-ledger.json#L3304)

## 目录版本标签与报表使用状态

| 对照 | 已观察的挂载和独立读取 | 接续及验收 |
| --- | --- | --- |
| 目录与历史的版本归属 | 挂载真实目录规则，默认版本视图沿用正式登记的名称映射。R1 的头 `version_id` 指向 `V1` 时目录显示同报表启用版，历史新增建立一份草稿。同一头指向本报表停用版 `V2` 或 R2 的可读启用版 `VX` 时，目录均显示该版本的名称。历史窗口正式查询只返回 R1 的 V1、V2，新增均报头与启用版本不一致，无草稿。三组业务写入为零。 | 用本人获准样本分别核头、版本所属关系及已知启用值，覆盖同报表启用、同报表停用、跨报表、缺行及字段读不到。目录名称可解析只证明候选标签；历史操作和消费入口按其正式读取得到独立判断，缺证据保留待确认。 |
| 版本切换和目录状态 | 夹具原 `useStatus='0'` 时启动 V2。原头写入带 V2/D2，未提交 `useStatus`。独立重开读得 V2/D2、原使用状态 `'0'`、V1 归停及 V2 启用。另一次经目录编辑把 `useStatus` 改为 `'1'`，只写报表头，原提交不含版本或空间指针，独立重开仍读得 V1/D1 和原来的两个版本状态。0、1 为本次夹具值。 | 由报表服务方提供目录状态的正式值域、适用范围和运行准入合同。固定同版本、同空间、模板修订、当前人及执行域，只改变使用状态，按正式规则验证已开实例、独立新开、在途预览和导出。若变更后仍能读到已有结果，按原请求独立验旧产物读取权限。正式规则未确认时仅登记目录及版本现态。 |

[目录规则](../src/views/features/integration/report/ui/tool/rule.json#L12) · [正式视图登记](../config/pages/integration/report-management/pagedata.json) · [历史新增与切版](../src/views/features/integration/report/ui/report-version-dialog.vue#L108) · [挂载夹具](../tests/runtime/application/report/report-management-page.multi-record-failure.test.ts)
