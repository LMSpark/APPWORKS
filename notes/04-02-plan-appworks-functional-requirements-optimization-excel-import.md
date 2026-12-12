状态：draft

# 既有取证 04-02 · Excel 模板与导入

既有专项执行和取证资料。现行承接工作包为 [W-18](../docs/architecture/appworks-project-planning/plan-tree/07-capabilities/07-02-extended-capabilities.md#w-18)、[W-17](../docs/architecture/appworks-project-planning/plan-tree/07-capabilities/07-01-foundation-capabilities.md#w-17)、[W-15](../docs/architecture/appworks-project-planning/plan-tree/06-runtime/06-02-original-operation.md#w-15)。

依据原工作包职责、当前源码与正式证据推进，对应工作包、用例和前置以父计划为索引。 [专题取证说明](04-plan-appworks-functional-requirements-optimization-files-integrations.md) · [既有任务及取证索引](../docs/architecture/appworks-project-planning/legacy-acceptance-crosswalk.md) · [需求说明书](../docs/architecture/appworks-functional-requirements.md)

## 3. 第 12 包 · Excel 模板、配置和真实导入

**源码事实。** 原目录按 `Base_Import_solution@editorTarget` 的 `importConfigId` 选择唯一方案，模板只上传捕获的原 `File`。上传命令保留原 `commandId`、`schemeId` 与 ACK，确认 `xlsxtemp` 原定位及文件字节后才处理同一方案的 `templatePath`。路径提交只带该字段，按同键独立回读。若提交前原方案已读到目标路径，当前实现直接接纳已有值且零路径提交，此分支只证明现态一致。上传已确认时可在明确未发布分支留存原文件。叶配置删除按 `rowid`、`schemeid`、子级及受影响字段范围核定。 [目录场景](../config/pages/semi-structured/excel-import-catalog/pagedata.json) · [上传与字节核验](../src/platform-adapters/api/platform/resources/semi-structured/excel-import/template-upload-resource.ts) · [路径写回与重读](../src/platform-adapters/resources/semi-structured/excel-import/catalog/template.ts) · [叶删除](../src/platform-adapters/resources/semi-structured/excel-import/configuration-removal.ts)

方案配置树可组织多组、多表、字段、类型及转换。结构化 `sheet_layout_json` 编辑只接受 v3 单组，`default` 根配置与直接明细各使用一条在该子树中唯一的正式物理表路由，`form/list/block` 按该顺序作用在首工作表 `sheet: 0`。旧版本及带 `lookup`、`codec`、`desenId` 等未支持字段的版式保留原文，普通编辑保持原字节，条件清空另验。派发前原值复查只能发现已经读到的修改，服务端竞态裁决仍见 G-21。 [结构识别与保存校验](../src/platform-adapters/resources/semi-structured/excel-import/layout/definition.ts) · [正式物理引用](../src/platform-adapters/resources/semi-structured/excel-import/layout/references.ts)

当前目录只登记模板上传和方案编码分配两个命令资源。两条导入端点分别声明 `upCtrl_Input + sheetConfigs` 与 `upCtrl_Input + encodingId/params/values`，返回类型均为 `AjaxResult<unknown>`。前者声明随请求发送的工作表配置，后者声明方案键等参数。当前声明没有给出实际消费的规则版本、原请求到结果键的关联及归档状态，运行目录也尚未装配实际导入及其结果的 DataView。 [导入端点声明](../backend-api-contracts/endpoints.ts#L1184) · [目录命令登记](../config/pages/semi-structured/excel-import-catalog/pagedata.json)

**历史只读证据。** D99 原方案按正式键由两个独立调用读取，其中一次原查询的授权证明用于获取原 XLSX，10,058 字节及摘要与历史一致。另一轮目录首屏有 16 个可读非空引用未满足当前租户定位规则。D99 正式模型目录对两个候选日志模型的精确查询均返回零，范围仅限该人、该目录和两个候选名。留存的参考实现材料描述服务内部使用结果键关联业务行，归档单独确认，但调用者只收到成功字符串。导入结果的可读入口、当前在服回执及归档仍需正式证明。 [模板、模型目录与回执留存](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-02.md#d99-excel-import-readback-20261125)

| 验收分支 | 原入口、owner、回执、按键读回及下游 | 失败与恢复 |
| --- | --- | --- |
| FR-12-01 模板到规则 | 原方案及原模板 → 模板上传 DataView → 原上传 ACK、位置和字节 → 原方案 `templatePath` 的提交回执及同键重开 → 以 `rowid + schemeid` 核规则配置与版式值、物理引用及相邻配置。增强规则的当前入口可按默认恢复的确认状态解除阻断。验原规则提交未落地却由另一提交产生同键同值，分别登记当前规则、原次裁决和下游能否采用。 [规则恢复入口](../src/views/features/data-platform/semi-structured/excel-import/ui/excel-import-transform-rules-pane.vue) · [现有隔离用例](../tests/runtime/page/semi-structured/excel-import/excel-import-formal-editor.scheme-and-rules.test.ts) · [01-02 原批次取证](01-02-plan-appworks-functional-requirements-optimization-save-and-recovery.md) 若已读到目标路径且零路径提交，单记现态采用。 | ACK 缺失只核原上传。ACK 存在但字节不符只复核原文件。路径结果未知核原保存批次，路径已确认但回读失败只重读。显式清空和交错编辑按原配置值或版本条件结算，按原键核冲突、后到值及相邻配置。 |
| FR-12-02 规则到业务结果 | 原人和执行域下冷开已确认规则，核该版本或不可变配置标识 → 正式命令 DataView 捕获本次原工作簿及其身份 → 按原请求定位结果主键、实际规则版本、实际接收的工作簿及逐表／逐行裁决 → 独立重开受影响业务行、编码及归档，反查本次请求和输入。 | 无效输入零业务写入。分别确认已落地、失败、未处理和仍待核的分项，以及归档结果。回执丢失只核原请求。整方案删除另核完整持久依赖和条件提交。 |

**优先恢复的只读证据。** 由导入服务方和数据空间责任方提供同一次已获授权的历史执行，先用原请求的正式关联键读结果主记录和分项，再按原键读业务行、编码及归档。逐项核当事人和执行域、服务实际消费的原工作簿身份及规则版本。同名文件、客户端命令号和最新一条记录只作检索线索。历史证据按该次操作及版本记载，作为当前在服 E2–E4 的对照输入。

**获准写入后的反例。** 用同一获准工作簿验证规则 A 与 B 的输出确实不同。在 A 确认后、服务取用规则前让 B 生效。原请求消费 A 时按实际字段值及正式行键读回，服务拒绝版本冲突时核原请求裁决与零导入业务写入。另以部分行失败、归档独立失败、回执丢失三个用例逐项核结果主键、业务行和归档。原结果待核期间不重派发。E3 记录该次导入回执及原结果回读，E4 由独立入口实际消费业务行、编码与归档并反查原次。

**文档出口与恢复条件。** FR-12-01、FR-12-02、DX-11、AT-11 和 G-21 对齐四段链路。建议一次文档审阅。服务方明确适用导入入口、版本裁决、请求关联、正式分项及归档回读，数据空间方提供规则、物理字段关系和获准样本后，沿原工作包审批最多两批，先验模板与规则，再验实际导入与下游。 [编辑场景](../config/pages/semi-structured/excel-import-editor/pagedata.json) · [模板与路径夹具](../tests/runtime/page/structured-config/catalog/excel-template.test.ts) · [上传资源夹具](../src/platform-adapters/api/platform/resources/semi-structured/excel-import/template-upload-resource.test.ts) · [版式结构夹具](../tests/runtime/page/semi-structured/excel-import/layout/definition.test.ts) · [版式编辑入口夹具](../tests/runtime/page/semi-structured/excel-import/layout/pane.test.ts) · [叶配置删除夹具](../tests/runtime/page/semi-structured/excel-import/excel-import-configuration-removal.test.ts) · [旧格式与独立重开夹具](../tests/runtime/page/semi-structured/excel-import/excel-import-formal-editor.layout-and-host.test.ts)

本地夹具覆盖模板 ACK 与字节、路径提交与独立重开、版式结构和保留原文。正式导入的执行版本、结果键及服务端条件裁决沿上述实服条件取证。


设计态父字段按当前方案及原 `pid` 核父视图，保留同节点字段的独立读取。完整空父和查询失败分别核后继派发及关联值采用。 [原父键与后继读取对照](01-01-plan-appworks-functional-requirements-optimization-invocation-and-permissions.md#蓝图与-excel-的正式父键对照)

## 模板、实际导入与归档复验

对应 [AT-11 Excel 导入与归档分项](../docs/architecture/appworks-functional-requirements.md#at-11-excel-导入与归档分项)。

| 复验项 | 当前实现或留存证据 | 接续及反例 |
| --- | --- | --- |
| 模板文件和路径各自结算 | 模板命令在原 ACK 后核字节，发布阶段独立核原方案路径。已有夹具用四个合成字节通过路径写入，实际解析方另证工作簿可解码和工作表范围。路径写回只提交 `rowid` 和 `templatePath`，发布成功前没有第二次模板字节读取。保留未发布的文件只覆盖原方案未采用及已得文件位置。 | 以同一原方案及待采用模板为对照。核字节后、路径写回前文件改版时按原版本裁决。对照另一提交将地址改为同值，或地址改出并恢复，以及在更新实际执行时先写入其他路径。现态路径与原请求分别记，正式版本和条件由文件及方案服务提供。 [上传字节与回执](../src/platform-adapters/api/platform/resources/semi-structured/excel-import/template-upload-resource.ts#L78) · [路径发布](../src/platform-adapters/resources/semi-structured/excel-import/catalog/template.ts#L133) |
| 保存定义到实际运行 | v3 支持边界内的结构保存检查字段名和正式表归属。主外键核对只查 `rowid/tblid/enname`。转换流水线做依赖检查，条件产出的字段需在正式运行的不同输入行另验。规则页可编辑、校验和保存出错策略。当前预览和规则设计页面未装配正式工作簿执行，错误处理的运行时范围、阶段及失败口径按在服合同另核。 | 先按原模板及工作簿核实际工作表和区域，验证类型规则、主明细配对、匹配与不匹配，做前序条件生成、后续消费的正反分组。用获准的同一工作簿核实际方案 A／B 的结果差别。表单保存、运行规则和预览分别验收。 [版式字段核验](../src/platform-adapters/resources/semi-structured/excel-import/layout/references.ts#L84) · [版式隔离夹具](../tests/runtime/page/semi-structured/excel-import/layout/references.test.ts) · [依赖流水线](../src/platform-adapters/resources/semi-structured/excel-import/transform/pipeline.ts) · [参考错误策略，第 203 行](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-08.md) |
| 版式到实际工作簿出件 | 本地原 DataSet 成功保存固定名称格 B7。若实际明细从 A5 起连续写入并按末条明细偏移一行，一条对应 B6，两条对应 B7 与固定格重合。该对照只核配置保存，实际末行和同格裁决待出件验证。历史开放范围包含普通和版式导出，端点台账分别登记按配置正文和按方案两种入口，各自采用的版式范围待服务确认。现有场景和目录尚未装配出件 owner。 [配置夹具](../tests/runtime/page/semi-structured/excel-import/layout/references.test.ts) · [按配置正文参考声明](../backend-api-contracts/endpoints.ts#L1196) · [按方案参考声明](../backend-api-contracts/endpoints.ts#L1223) | 服务确认适用入口、实际模板及版式版本、权限和响应合同。用一条、两条及边界明细核实际工作表、B6/B7 的正式归属和字段值，核原源数据不变。按原运行定位生成工作簿、格式及错误响应。导入业务行和原件归档仍各自签收。 |
| 原执行与逐行归属 | 按方案入口送 `encodingId` 和输入参数，即时入口送 `sheetConfigs`。留存参考先提交业务写入及账本，内部 `logId` 未作为成功字符串返回给调用者。账本候选名历史查询为空只覆盖当时个人范围。 | 用服务正式请求键读取主结果及明细，确认本次规则版本或实际工作表快照、源文件摘要、逐表行裁决及正式业务键。用展开、折叠、过滤、去重和同主键更新验证关系和计数，区分新增、更新及未涉及行。历史任务列等准备副作用要有各自证据。 [导入合同登记](../backend-api-contracts/endpoints.ts#L1184) · [参考回执与账本](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-02.md#d99-excel-import-readback-20261125) |
| 原编码与工作簿归档 | 方案创建分别确认原方案 Added、领码及同一方案 `coding` 回写或已读现态。业务编码和任务键归各自的正式结果。留存参考运行先写业务及账本，再尝试随机命名的独立归档。参考作废动作按已知任务处理，归档及账本留存须独立核证。 | 由服务给本次业务行及编码归属和实际归档文件键。做同名异摘要、同名同字节两笔、落地后归档失败、作废后的留存对照。按归档原键核实际字节及权限。缺原定位不以模板目录、业务日期或工作簿名代替。 [方案原领码](../src/platform-adapters/resources/semi-structured/excel-import/catalog/creation.ts#L28) · [原业务行和归档参考](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-09.md#j3-excel整包定义模板数据处理与归档结果保持独立) |

## 发布证据、引用时点与执行口径

| 交接 | 当前源码与隔离证据 | 恢复方案 |
| --- | --- | --- |
| 原模板字节与路径提交 | 首轮上传 ACK 和原字节核验后，在下一次方案读取时替换同址字节或使文件不可读。两项都只上传一次，方案 `templatePath` 仍写入并回读确认。以同执行域的读文件接口再取结果，分别读到异字节及无法读取。 [上传资源](../src/platform-adapters/api/platform/resources/semi-structured/excel-import/template-upload-resource.ts) · [路径发布](../src/platform-adapters/resources/semi-structured/excel-import/catalog/template.ts#L124) · [正式夹具](../tests/runtime/page/structured-config/catalog/excel-template.test.ts) | 在末次正式方案读取后，以原 ACK 和原 File 复查被采用的字节，同时重核原行证明。内存对照在改版或不可读时保持文件确认、路径零派发，字节恢复后只续路径提交。末次检查与实际写入之间仍须由服务按方案与文件条件版本裁决。已确认路径后只读取方案与实际模板。 |
| 原路径与同值现态 | 原路径写入未落地，另一笔产生 ACK 对应路径时，兼容核验仍可结算原批次并进入完成。原路径明确拒绝后，从“保留文件并结束”读取同值，也进入完成状态。两例原路径写入均为零。用严格原回执的内存配置复验未知分支，保留原路径待核，零重发。正常确认仍通过。 [原路径结算](../src/platform-adapters/resources/semi-structured/excel-import/catalog/template.ts#L86) · [目录状态展示](../src/views/features/data-platform/semi-structured/excel-import/ui/script.js#L119) | 分别记录原上传、路径原写入和当前采纳关系。明确拒绝保留原裁决。原次未知时按原行、原请求及原终态继续核验。同值且原请求无确认时可单签当前已采用的路径，文件身份与字节另核。 |
| 已选物理来源到换源保存 | 选择时核应用和目录身份、正式表和字段键。暂存转换成应用、库表路径和字段投影，当前保存前复核原工作区，未重新查询所选物理来源。隔离中，正式来源同一字段由整数改为日期，再查询已得到日期投影，换源保存仍提交此前的整数映射。 [选择投影](../src/platform-adapters/resources/semi-structured/excel-import/target-selection.ts) · [换源保存](../src/platform-adapters/resources/semi-structured/excel-import/configuration-edit.ts#L162) · [换源夹具](../tests/runtime/page/semi-structured/excel-import/excel-import-target.test.ts) | 按正式物理表键、字段键及适用来源版本复核原选择。库表路径仍按业务合同保存，来源采纳条件由服务确认。正式回读补对照同名异表、同键换型及原选择失效，并核工作簿实际解析的字段类型。 |
| 规则预检到实际派发 | 用 `DEFAULT` 产生 `generated`、`TRIM` 消费同字段作对照。上游规则在预查前消失时拦截，当正式 CRUD 已到隔离传输、写入前才移除上游，仍保存消费规则。独立规则视图重读保留消费者而无上游。 [依赖预查](../src/platform-adapters/resources/semi-structured/excel-import/transform/references.ts) · [规则依赖夹具](../tests/runtime/page/semi-structured/excel-import/transform/references.test.ts) | 服务按原方案、节点、规则、映射可对账版本和实际权限裁决，明确提交时的完整依赖与条件。用交错移除、替换及新增规则对照。正式运行另用已获准工作簿证明不同输入下的规则与实际输出。 |
| 设计页错误口径和实际导入 | 增强规则弹窗实测显示“正式导入任意规则失败都会整批回滚”。现行规则链承担编辑、校验、保存及目标字段预览，当前目录仅登记模板上传和方案领码。正式导入的两条 wire 声明都未提供分项终态。历史参考描述读工作簿前可能单独准备任务字段，业务及账本写入后归档可独立失败。 [现行规则页面](../src/views/features/data-platform/semi-structured/excel-import/ui/design-tool/rule.json) · [原生规则夹具](../tests/runtime/page/semi-structured/excel-import/excel-import-formal-editor.scheme-and-rules.test.ts) · [历史运行边界](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-08.md) | 设计入口呈现已证的配置范围。正式执行的规则失败、事务和归档分别由服务给裁决后再形成产品提示。区分客户端预检零派发、正式拒绝是否已造成准备副作用、部分业务写入及独立归档。获准复验用原请求键核准备、主账及明细、业务原键与归档字节。 |
| 方案领码与业务编码 | 领码确认且 `coding` 回写明确被拒后，另一笔使同一方案取得相同编码。当前入口据同值结束，原方案数据库提交仅有新增，领码一次。新实例可读取该编码，内存原领码关联缺失。 [编码编排](../src/platform-adapters/resources/semi-structured/excel-import/catalog/creation.ts#L189) · [编码复验入口](../tests/runtime/page/structured-config/catalog/excel-creation.test.ts) | 原方案新增、领码接纳、回写终态与实际方案编码各有证据。业务行编码及导入任务按实际正式结果另取键。作废按同一次正式任务和适用规则核业务状态，账本及共同使用的归档仍各自按原定位和授权验留存。 |
