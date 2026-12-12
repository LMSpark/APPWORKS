状态：draft

# 既有取证 03-01 · 数据库、表和视图

既有专项执行和取证资料。现行承接工作包为 [W-03](../docs/architecture/appworks-project-planning/plan-tree/02-functional-data/02-02-data-definition.md#w-03)、[W-14](../docs/architecture/appworks-project-planning/plan-tree/06-runtime/06-01-page-runtime.md#w-14)、[W-15](../docs/architecture/appworks-project-planning/plan-tree/06-runtime/06-02-original-operation.md#w-15)。

依据原工作包职责、当前源码与正式证据推进，对应工作包、用例和前置以父计划为索引。 [专题取证说明](03-plan-appworks-functional-requirements-optimization-structured-resources.md) · [既有任务及取证索引](../docs/architecture/appworks-project-planning/legacy-acceptance-crosswalk.md) · [需求说明书](../docs/architecture/appworks-functional-requirements.md)

## 05 数据库与表视图

**FR-05-01 / DX-07 · 目录身份、预览和正式模型。** 物理预览请求以 `dbId` 和对象名定位，表的 `tblid` 负责选择字段，当前 wire 未单列原目录键或 `schemaName`。目录的新建和复制支持 `schemaName`。用同库异 schema 同名对象确认服务认可的正式限定名，同名异库另核原库。D99 留存当次请求有登录身份，未带 `X-AppId`、`X-FormKey` 或租户头，物理表样本返回连接失败，数据库视图样本被公开查询规则拒绝。应按获准的正向样本核实际执行域、正式字段与权限，另从 `View_TblList`／`View_ViewList` 按原目录来源及库名进入模型策划。正式装配依据空间已保存的模型 ID、注册名和资源绑定。 [物理预览请求](../src/platform-adapters/resources/database/catalog/table/preview-view-ops.ts) · [历史实服对照](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-02.md#d99-physical-preview-20261125) · [来源目录](../src/platform-adapters/data-space/model-source/source-catalog.ts) · [正式装配](../src/platform-adapters/data-space/assembler.ts)

**预览读取边界。** 仅在字段目录完整、键字段可读且只有一个主键时，表预览发送 `PrimaryKeyFields` 单键。已知复合键时仍可能接受服务返回的首键作为本页键。用跨页同首键不同记录、同一服务快照的总数和原页、正常越页空结果做对照。本轮隔离复验中，页 2／每页 1 条／总数 1 的响应仍接纳一条记录。同一目标同一页后继先成功、原次迟到失败，也会被入口当成本次读取完成。以 DataView 本次结果核原查询状态，失败和失效分开处理并保留有效后继读取；只有服务完整键合同成立才可按记录定位。 [原次预览消费](../src/views/features/data-platform/database-management/table-and-view/ui/use-table-and-view-refresh.ts) · [物理预览夹具](../tests/runtime/page/database/catalog/preview-view-ops.test.ts) · [预览绑定夹具](../tests/runtime/page/database/catalog/preview/preview-binding.test.ts)

**从目录选源到正式模型。** 常规表和数据库视图先按所选 `View_TblList`／`View_ViewList.rowid` 读目录，再按该键匹配 `Base_TblField.tblid`。保存的来源部分保留 `Type`、`MetaName`、`DbId`、`DbName`。隔离对照中，同库同名的不同目录行读出不同字段，却生成相同来源身份；异库同名按 `DbId` 区分。操作目标另核库和表名唯一。正式数据库表装配按库及物理名查唯一目录行的主键元数据，遇多条时拒绝；数据库视图未经过该表专用核验。正式运行查询按已注册模型名发起。验同源下不同正式模型的模型及字段键各自稳定，再用同名异源的可区分业务标记，从消费应用新开实际命名视图核 schema 及授权投影。 [选源准备](../src/platform-adapters/data-space/model-source/model-source-reader.ts#L235) · [模型保存](../src/platform-adapters/data-space/model-source/model/model-create-session.ts#L295) · [正式主键冷读](../src/platform-adapters/api/platform/data-space/design/data-space-design-api.ts#L626) · [正式查询](../packages/spark-data/src/query/formal-owner/query/query-table.ts#L164) · [选源夹具](../tests/runtime/data-space/model-source/model-source-reader.test.ts) · [正式来源夹具](../src/platform-adapters/api/platform/data-space/design/data-space-design-api.test.ts)

**FR-05-02 / DX-07 · 创建、字段、复制和同步。** 当前新增表经 `_Base_TblList` 按单行保存，成功后刷新目录。验保存回执、按原键读回与物理表效果，三个证据各记录。字段及视图设计核各视图保存分项。复制按捕获的源表和字段准备新表头、字段目录记录，保存后按新表及字段键精确回读，原批次部分确认或未知只核原次。源证明重读至实际派发仍有查重和暂存等待，验冻结快照是否被正式允许，或用原源版本条件防止源在间隔更新。复制提交目前只写表头与字段目录，另取实际物理表、业务行及模型引用证据。 [目录新建](../src/platform-adapters/resources/database/catalog/table/view-ops.ts) · [字段批次](../src/platform-adapters/resources/database/catalog/table/field-view-ops.ts) · [复制及原键读回](../src/platform-adapters/resources/database/catalog/table/copy-view-ops.ts) · [复制回执历史证据](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-01.md#aw03-database-copy-save-receipts) · [动作夹具](../tests/runtime/page/database/catalog/table-view-ops.test.ts)

**同步结果。** 生产元数据命令以 `POST /api/Table/SyncMetaData` 提交原 `dbid/tableid`，第二项是当前正式目录表键。端点登记为 GET，第二项描述为表名。由在服合同确认方法及身份。另有业务数据同步端点声明，现有入口只编排元数据同步。命令接受裸 `true` 或指定成功码及 `Result===true` 后读字段目录。复验首次确认后字段读取失败，再次走该入口确实生成新命令并再次写调用，之后成功读取旧字段也未核原版本。验已确认只重读，丢回执只查原操作，并把实际字段变更与下游消费另行核实。 [端点登记](../backend-api-contracts/endpoints.ts#L726) · [命令传输](../src/platform-adapters/resources/database/dataset-extensions.ts#L496) · [同步编排](../src/platform-adapters/resources/database/catalog/table/sync-view-ops.ts) · [单次同步夹具](../tests/runtime/page/database/sync-attachment.test.ts)

**FR-05-03 / G-08 · 登记、关系及视图设计。** `db.registerDb` 有线合同，当前物理库入口经 `_base_dbInfo` 单行暂存，并按原登记键读回。验同次服务器、库和字段。登记表／数据库视图在原命令后按 `dbid + 物理名` 查唯一目录行。隔离对照中，原请求未写入，另一路形成同库同名目录行，普通表及视图的只读核验解除本地未知围栏。带默认字段的表仍待原次确认，三类都没有重发原命令。将目录现态、原请求生效和原 schema 的物理效果分别验收。视图登记 wire 发送物理名，说明等字段沿设计保存和回读验收。关系用 `Base_TblRln.rowid`、主从端点及 `RelshipExp`，独立按原关系键核去留、实际关系和值，再验证使用方。已有结构未变的名称编辑保留旧关系语义。 [物理库](../src/platform-adapters/resources/database/catalog/db-view-ops.ts) · [登记的原对象核验](../src/platform-adapters/resources/database/dataset-extensions.ts#L220) · [关系入口与回归](../tests/runtime/page/database/catalog/table-and-view-page.relations-and-commands.test.ts)

**视图归属与业务重开。** N5 选择正式应用 `rowid` 后暂存原 `_Base_ViewList.modid`，当前能跨页选择及核原批次。设计确认后的读取只检查读取状态。本轮隔离复验中，同键返回旧 `modid`，或成功读完却缺原对象，保存入口仍正常结束。应按原视图 `rowid`、实际提交字段和期望值精确对账，确认后读回失败时只按原目标重读。数据空间 `View_ViewList` 的现有来源投影用物理名、库、库名及原键，业务消费还须在原目标应用凭正式模型和命名 DataView 独立读取。对照同名应用、权限撤下、字段竞争及已生效视图消费。 [N5 应用选择](../src/views/features/data-platform/database-management/table-and-view/ui/use-view-application-picker.ts) · [N5 留存](data-space-retirement-ledger.md#n5-picker-design) · [选择及独立重开夹具](../tests/runtime/page/database/catalog/table-and-view-page.catalog-and-dialogs.test.ts) · [设计保存夹具](../tests/runtime/page/database/catalog/field-view-ops.test.ts)

**正式恢复。** AT-08 沿原目录分别取得正式范围、跨页稳定键或明确无键、各登记对象键、DDL 及复制分项、元数据版本、关系引用和归属条件。先用获准历史原库表或视图读取定位，再用有正式授权的原目标验写入与下游。AT-06 使用已确认的正式来源装配实际命名视图，正式发布沿 DX-06。第 09 包的逻辑视图配置与 `SaveView` 回执另沿原专题验收。 [第 09 包逻辑视图](03-03-plan-appworks-functional-requirements-optimization-logical-view-workflow.md)

### 登记失败批次的工程复验

在两次整组关联测试中，表与视图目录同一测试文件的两个用例分别失败，涉及明确失败后冻结已捕获选项，以及已登记后的结束原批次和创建新批次。单独复验该文件 53 项通过。整组失败仍保留，当前缺少足以定位原断言的现场，不能据此断定产品回归或测试时序是原失败根因。

同一内存回包门按原库 `DB1`、原表名和原 POST 捕获已派发的请求，两种方式均在两次固定刷新后放行。立即执行原状态断言，两项均失败。等待当前登记弹窗中目标进度行进入预期状态且对应操作已启用，再执行全部原断言，两项均通过。每组另有 51 项未运行。 [原测试](../tests/runtime/page/database/catalog/table-and-view-page.catalog-and-dialogs.test.ts) · [对照记录](07-02-plan-appworks-functional-requirements-optimization-regression-and-history.md#七十七登记延迟回包与实际启用证据复验)

- **明确失败。** 原目标 `RejectedRegistration` 只派发一次，`hasDefaultFields=0`。目标行显示「明确失败，可重试」，默认字段保持原选项且禁止编辑，继续与取消均可用。
- **已登记但默认字段补齐未执行。** 原目标 `AlreadyRegisteredWithDefaults` 首次派发 `hasDefaultFields=1`。服务夹具返回已登记，目录按原库与原表查到唯一记录。目标行显示「默认字段补齐未执行，请取消此项并新开批次」，取消原批次可用，继续操作不出现。取消关闭该弹窗且派发计数保持 1。显式重开并提交后才出现第 2 次派发，此时 `hasDefaultFields=0`。目录已登记仅证明目录当前记录，原请求的默认字段效果仍按原动作证据认定。

工程回归应等待原弹窗、原行及相应操作，在结束或重开时分别等待关闭、选择现态及匹配的原请求。遇超时记录本次停在派发、回包、目标行还是控件状态。此反例确认固定刷新有时序缺口，两次整组失败的实际原因仍待采证，原测试分母及业务条件照原计划核验。 [登记分项状态](../src/platform-adapters/resources/database/catalog/table/register-view-ops.ts#L69) · [原目录核验](../src/platform-adapters/resources/database/dataset-extensions.ts#L220)

## AT-08 物理来源交接复验

**目录身份和字段授权。** 常规表页面从选中行同时取 `dbid`、`tblname` 和正式表键。隔离反例在适配器入口传入 DB2 的 `Other` 和 DB1 的 `T1`，实际派发的目标为 DB2／Other，字段却来自 DB1／T1。用原目录结果约束库、物理名、适用 schema 或正式限定名以及所附字段。夹具隐藏 `cnname` 和 `IsPKey` 后，原字段 DataView 隐藏相应值，预览仍由原行生成列标题、`Fields.Description` 及 `Fields.IsPKey`。只有顶层 `PrimaryKeyFields` 被抑制。另把字段目录分页设为每页 1 条，正式总数 2，当前仍按单页生成 `Fields`。复验应分别核已读全的当次目录结果、可读字段投影和原对象。 [目录到预览](../src/views/features/data-platform/database-management/table-and-view/ui/use-table-and-view-refresh.ts#L63) · [列标题消费](../src/views/features/data-platform/database-management/table-and-view/ui/use-table-and-view-projection.ts#L99) · [字段派发](../src/platform-adapters/resources/database/catalog/table/preview-view-ops.ts#L69)

**预览响应与可读列。** 用同一有效的原目录输入，模拟物理回包附加未请求列，且用行权限信封标记隐藏和脱敏。当前 DataView 将这两列及其原值标为可见，写权限仍为拒绝。由数据库责任方明确物理查询是已按授权投影的结果、逐行权限信封，还是另有正式投影证明，以及空字段投影的语义。验返回列、显示值和权限状态与当次证明一致。缺证明、越界响应、确认为空的读取各自记录。此对照仅证明适配器对模拟回包的处理。 [结果适配](../src/platform-adapters/resources/database/catalog/table/preview-view-ops.ts#L127) · [物理预览夹具](../tests/runtime/page/database/catalog/preview-view-ops.test.ts)

**源字段变化与正式模型重开。** 既有对照在保存重查前更换字段，入口提示重新预览并零派发。新增隔离对照在重查返回后、目标模型的字段视图查询期间将输出列 `title` 换为 `newTitle`，主键保持不变。普通建模仍按旧列提交一次、通过按键回读，独立重开命名视图也装配旧列。正式条件须在原派发时核对来源版本，或明确允许冻结并登记所采用的原源版本及列投影。验变化发生在重查前以及重查后、派发前两处，按获准合同确认结算及下游列。 [保存重查与暂存](../src/platform-adapters/data-space/model-source/model/model-create-session.ts#L234) · [模型原键回读](../src/platform-adapters/data-space/model-source/model/model-create-session.ts#L400) · [模型重开夹具](../tests/runtime/page/design/native/model/data-space-model-create.test.ts)

**已确认的复制按原键核验。** 隔离对照中，复制的表头与字段已确认，首次回读连接失败。追加同库异 schema 的同名目录行后，原新表键仍存在，原次核验却因按库及物理名查询返回多行而失败。移除夹具同名行后恢复按原键读回，两次接续均零新增写入。分别验首次创建的名称条件与确认后只读核原键的范围。服务支持时按原批次所捕获的正式新表键查该行，再核库、适用 schema、原新表键及字段键，另验物理结果。 [复制回读](../src/platform-adapters/resources/database/catalog/table/copy-view-ops.ts#L278) · [复制接续夹具](../tests/runtime/page/database/catalog/table-view-ops.test.ts#L953)
