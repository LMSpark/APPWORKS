状态：draft

# 既有取证 03-03 · 逻辑视图与数据工作流

既有专项执行和取证资料。现行承接工作包为 [W-03](../docs/architecture/appworks-project-planning/plan-tree/02-functional-data/02-02-data-definition.md#w-03)、[W-18](../docs/architecture/appworks-project-planning/plan-tree/07-capabilities/07-02-extended-capabilities.md#w-18)、[W-14](../docs/architecture/appworks-project-planning/plan-tree/06-runtime/06-01-page-runtime.md#w-14)、[W-15](../docs/architecture/appworks-project-planning/plan-tree/06-runtime/06-02-original-operation.md#w-15)。

依据原工作包职责、当前源码与正式证据推进，对应工作包、用例和前置以父计划为索引。 [专题取证说明](03-plan-appworks-functional-requirements-optimization-structured-resources.md) · [既有任务及取证索引](../docs/architecture/appworks-project-planning/legacy-acceptance-crosswalk.md) · [需求说明书](../docs/architecture/appworks-functional-requirements.md)

## 09 逻辑视图

**现状依据。** D99 曾通过 `GetView` 从两个独立运行实例读回同一留存设计，按原设计 ID 确认了部分正式模型引用。相邻场景、Plan 或来源值缺失时，业务查询仍未能派发或读出有效投影。当前 `SaveView` 仅返回提示，`viewId` 重查设计不一致记为 `DESIGN_SAVE_UNCONFIRMED`，尚无原请求键。现行发布编译器存在单根无子表限制，留存多层定义可读，设计目录另有现有视图重命名限制。 [设计 wire](../src/platform-adapters/api/platform/resources/structured-config/logic-view/design-client.ts) · [保存回读](../src/platform-adapters/resources/repository/staged-design-file-view.ts) · [发布编译检查](../src/platform-adapters/resources/structured-config/logic-view/output/publication-plan.ts) · [本地发布夹具](../tests/runtime/page/structured-config/logic-view/output/publication.test.ts) · [D99 原设计与消费者](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-02.md#d99-logic-view-consumer-contract-20261125)

- **FR-09-01 / DX-09。** AT-10 先用获准支持类型保存，按 `viewId` 经 `GetView` 重开核输入、字段、映射及输出定义，再用原正式模型及命名视图和正式调用参数验真实投影。核历史多层定义或重复输出字段、未获准类型、不可重命名及缺来源配置分别卡在哪里。设计读回与业务查询结果分别入证。
- **FR-09-02 / DX-09 / G-10。** AT-10 模拟 `SaveView` 提示、精确比对失败和丢回执，保留原目标与提交内容，当前读取值只说明读取状态。整删凭正式持久依赖和并发条件，验被引用拒删、获准删除按键核回执和相邻消费者，条件未达则停止派发。原保存捕获和发布后重开另用 [逻辑视图设计入口夹具](../tests/runtime/page/structured-config/logic-view/logic-view-design.test.ts) 复验，正式终态仍待 G-10。

**本轮隔离复验。** 真实发布编译器对同一正式主键的两个不同主键别名均返回主键标记。`GetView` 对正常对象包、顶层错键对象包和无键数组均用请求键输出。错键包仅为隔离对照，现有 wire 的结果类型为 `unknown`。实际 `LogicViewPublication` 与独立内存存储对照三组。来源无变化时正常完成。准备前源字段由 `int` 改 `varchar` 时两个写入口均零派发。文件保存后、输出派发前同一字段发生同样变化时，仍以旧 `int` 发布一次并完成，正式来源已是 `varchar`。发布回归须分开设计文件写回、既有设计读回、输出字段登记及实际消费。实际输出派发携带已核来源版本或服务条件，条件失效只保留已确认文件，停止旧输出，允许显式重读后按新意图续办。原提交丢失后当前设计恰好同值或仍在基线，分别核原请求终态，不能以现态关闭原次。 [输出主键编译](../src/platform-adapters/resources/structured-config/logic-view/output/publication-plan.ts) · [发布分段](../src/platform-adapters/resources/structured-config/logic-view/output/publication.ts) · [编译门禁回归](../tests/runtime/page/structured-config/logic-view/output/publication-plan.test.ts)

### 设计回读、原次结算与入参交接

**读取拒绝与原次终态。** `GetView` 当前按错误文案中包含「文件不存在」映射为空数组。隔离对照分别返回明确空数组、传统缺文件文案、普通拒绝及带相同字样的拒绝。普通拒绝进入失败，后一种拒绝被装配为原 `viewId` 的空设计。另以空设计为原基线，夹具先落盘并返回 `SaveView` 成功，再让读回与原次核验都收到带该文案的拒绝。第一次保持未知，第二次按空基线解除未知并开放取消，独立恢复读取证明原候选已落盘。全程一次 `SaveView`、零输出写入。正式须用稳定结果类型分开真实未设计、确定为空、无权及读取故障，原提交是否未应用由原请求终态裁决。 [读取适配](../src/platform-adapters/api/platform/resources/structured-config/logic-view/design-client.ts#L42) · [原次结算](../src/platform-adapters/resources/repository/staged-design-file-view.ts#L124)

**绑定同一正式设计与输出。** 原文件成功回读后、输出派发前，模拟另一实例替换原 `viewId` 的字段别名。本次仍登记旧输出并结算为完成。无待保存文件时同样以已加载设计作为已确认来源，外部替换后仍从旧设计登记。独立新实例在两组中均读到新设计中的 `external_id` 和旧输出 `id`。两种路径应都按派发时适用的正式设计版本或正式允许的冻结合同核同一设计及来源，再按实际各分项回执收口。条件失效时保留已确认的文件阶段，停止旧输出，收集独立业务读取的实际列。 [两段发布入口](../src/platform-adapters/resources/structured-config/logic-view/output/publication.ts#L130) · [发布与独立重开夹具](../tests/runtime/page/structured-config/logic-view/output/publication.test.ts)

**迟到消费者与已确认设计。** 隔离保存期间新增正式消费者，末次依赖检查阻止了输出字段登记。一次 `SaveView` 已确认，输出写入零次。独立重开按原 `viewId` 读到设计别名 `external_id`，原输出登记仍含 `id` 和 `obsolete`。保留已确认文件和未派发输出的分项状态。服务须按原定义与版本证明获准消费者实际看到的投影，并裁决保留现行版本、拒绝执行或获准迁移所需要的条件。 [文件及输出派发顺序](../src/platform-adapters/resources/structured-config/logic-view/output/publication.ts#L166) · [消费者并发夹具](../tests/runtime/page/structured-config/logic-view/output/publication.test.ts#L304)

**源接口入参与本视图参数。** 夹具在同一原参数键提供新名称，发布准备实际派发了接口参数重查，输出列、类型和主键均不变。本次发布仍保存节点的旧 `inputParams`，独立 `GetView` 可读到旧参数名。另在实际设计页按原 `parid` 分别修改本视图测试值、改名或删除，三组各确认一次参数写入、零 `SaveView`。独立新实例的参数视图保持原名、读到新名称或缺原行，设计仍持久引用原名 `GetInputParam(first)`。本视图共享的参数名与来源接口节点的输入名分别维护；改名或删除涉及实际持久引用时，先按原键和各引用范围核正式条件及迁移，失配不签可消费。正式消费者以已保存的模型输入映射、同版设计与本次调用验证正确值、缺值及实际输出，夹具未执行实服业务查询。 [来源参数读取](../src/platform-adapters/data-space/model-source/model-source-reader.ts#L265) · [编译字段检查](../src/platform-adapters/resources/structured-config/logic-view/output/publication-plan.ts#L29) · [本视图参数入口](../src/views/features/data-platform/structured-config/logic-view/ui/logic-view-design-page.vue#L123) · [正式查询入参夹具](../tests/runtime/data-space/formal-owner/data-space-source-input.test.ts#L299)

[AT-10 正式验收分项](../docs/architecture/appworks-functional-requirements.md#at-10-逻辑视图保存与消费分项)

**停止与恢复。** 逻辑视图责任方确认正式支持的发布类型、`SaveView` 原提交终态、持久引用范围和条件删除，提供可实际执行的获准输入和已绑定消费者后再验。工作设计可重开时，只签对应读取分支。

## 10 数据工作流

**现状依据。** `workflowCatalog` 用 `Base_WorkflowDefinition` 的 `rowid` 确定编辑目标，`workflow_key`、版本和状态各按实际字段读取。目录、触发表和条件编辑已有原入口及夹具。D99 历史只读重开核过正式节点连线，执行准备在 `SystemData` 输入预检处停住，测试、调度、merge 业务结果未被该证据承接。命令按模式捕获当前已声明的定义字段和来源。目录的 `version` 未进入执行根定义投影，测试请求无版本字段。缺实际版本及原请求核验合同仍待确认。 [工作流目录](../config/pages/structured-config/workflow-catalog/pagedata.json) · [执行定义证明](../src/platform-adapters/resources/structured-config/workflow-definition/execution/execution-contract.ts) · [执行 owner](../src/platform-adapters/resources/structured-config/workflow-definition/execution/workflow-execution-resource.ts) · [目录夹具](../tests/runtime/page/structured-config/catalog/formal-topic-pages.test.ts) · [正式只读和执行准备](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-02.md#d99-data-workflow-execution-preflight-20261125)

- **FR-10-01 / DX-09。** AT-10 先定正式流程定义键、编码和版本，正式新增须先核 `workflow_key` 必填、无默认、普通编辑保护与领码服务要求已有原行的组合。第 08 包的 Excel 顺序只覆盖其正式方案入口。获准新增须取得该服务自己的建行、给码与原请求恢复合同。用已有获准定义先核触发表、条件、节点、连线、字段映射和原配置目标，保存后用新设计实例按原键重开。测试执行使用本次明确的输入、节点范围及实际定义。缺参数、换定义、来源证明失效或服务尚未承接值函数时定位具体阶段。
- **FR-10-02 / DX-09。** AT-10 将触发配置写回、两类已绑定测试、正式运行／调度、merge 节点及整删分别验收。`/api/Workflow/Run/{workflowId}` 当前只有 wire 登记；merge 通过测试模式作为节点运行。定义保存后，目录刷新的成功需另按原定义键和版本确认实际重开。测试和正式触发各记录原执行键、实际定义版本、模式、分支、节点及实际输出。遗漏预期节点按部分或未证结算；超时待原终态，保留原输入和定义。整流删除须独立核持久引用与条件，按原定义键和实际下游对账。第 10 包在附录只回指台账对应缺口，勿挪用 G-10 的逻辑视图保存语义。目录已能打开时，再用命令绑定、按节点分项和未知不重发的 E1 夹具核执行入口。 [执行期命令绑定](../tests/runtime/page/structured-config/workflow/trigger/workflow-execution-runtime.test.ts) · [节点分项与未知结算](../tests/runtime/page/structured-config/workflow/trigger/workflow-execution-resource.test.ts)

**本轮隔离复验。** 实际命令资源在正计数但输出为 `null`、零计数却带结果行的单节点回包，以及节点齐全但输出为空引用的整流回包，均返回 `success/complete`。缺必经节点为 `partial`，图外节点保持未知且核验零重发。当前 `completeness` 同时受节点覆盖和条件图影响，业务结果是否完整仍须服务明确计数、输出可见范围、原请求关联、版本和执行实例。真实 DataSet 的 `START → 查询 → merge → 后继节点` 对照显示，已保存的非空合并输出会阻断后继单节点输入准备，合并输出为空时则不生成该输入组。整流启动输入仍只从正式开始参数组取得。分别验配置回读、实际合并执行及下游的两种入口。 [后继输入实现](../src/platform-adapters/resources/structured-config/workflow-definition/execution/execution-inputs.ts) · [合并配置夹具](../tests/runtime/page/structured-config/workflow/fields-output/workflow-merge-inputs.test.ts) · [版本投影](../config/pages/structured-config/workflow-editor/pagedata.json) · [测试端点及正式运行登记](../backend-api-contracts/endpoints.ts#L620)

### 触发执行与后继结果

**时间表达式辅助。** 现在用时间触发的原定义和本人对 `timeExp` 的编辑许可生成六段 Quartz Cron 候选。候选经确认只写原定义草稿，生成或采用都零业务保存。正常显式保存按原 `rowid` 收回执，独立重开核 `timeExp`。覆盖人工输入、取消、拒绝采用、手改、切定义、权限失效及非法候选。定时是否按该表达式运行仍以服务支持范围、适用时区、原事件和执行键为据。 [候选原入口](../src/views/features/data-platform/structured-config/workflow-definition/ui/workflow-definition-page.vue#L144) · [原行草稿权限](../src/platform-adapters/resources/structured-config/workflow-definition/trigger/cron-assistance.ts#L33) · [Cron 解析夹具](../tests/runtime/page/structured-config/workflow/trigger/workflow-cron-candidate.test.ts) · [保存及独立重开](../tests/runtime/page/structured-config/catalog/formal-topic-pages.test.ts#L369) · [历史隔离验证](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-02.md#workflow-cron-assistance-20261126)

**触发条件与实际触发。** 隔离查询仍按原表键发出。行数完整但回包夹入异表字段时，编辑器仍将该字段显示为候选，既有条件保留，业务写入零次。回包缺页由公共 DataView 查询拦截，无法打开候选。字段目录须取得可验证的正式字段归属，适用事件及时间调度还须核原事件键、执行次数和实际采用的修订。纯删除和混合新增与删除各核正式旧行或删除前身份。 [触发场景投影](../config/pages/structured-config/workflow-catalog/pagedata.json#L26) · [触发条件候选](../src/platform-adapters/resources/structured-config/workflow-definition/trigger/trigger-condition.ts#L33)

**条件图与原次恢复。** 用覆盖开始、两支和汇合点的条件图身份夹具，输入 `route=L`，四节点各回成功且输出不同值，命令一次派发并显示 `success/complete`。回包没有正式执行键、定义修订或选边，不能推定哪支实际生效及汇合消费了哪一路。超时的原命令在原 DataView 内保留，一次派发后核验零重发。释放原 DataSet 后新装配视图无待核记录、无自动派发，原次仍依服务的正式关联与读取确认。对照同一实例重挂的原输入，也保留实际执行采用版本及后继按原键回读的单独验收。 [命令和待核结果](../src/platform-adapters/resources/structured-config/workflow-definition/execution/workflow-execution-resource.ts#L93) · [测试请求封包](../src/platform-adapters/api/platform/resources/structured-config/workflow/workflow-execution-api.ts#L25) · [命令隔离夹具](../tests/runtime/page/structured-config/workflow/trigger/workflow-execution-resource.test.ts)

**普通节点删除与布局。** 隔离图为 `START → A → B`，A、B 共用保留模型。其持久字段引用 `GetObjectArray.arrParamName=START.rows`，移除 A 后字段仍留存。增设 `START → B` 的对照仍能完成删除，原数组引用保留。应先区分存续节点是否仍有祖先路径，再接受正式删除。专属模型移除另受公共引用守卫限制。布局夹具在最后一次读基线前发生外部更新时拦截上传，数据库已确认。在最后读基线后发生变化时，现行上传能覆盖保留节点新坐标和扩展属性，并从独立读取确认自己的覆盖。布局正式上传需服务比较版本或原值，保留外部变更，数据库零重派。 [删除的引用检查](../src/platform-adapters/resources/structured-config/workflow-definition/node-removal.ts#L126) · [布局上传](../src/platform-adapters/resources/structured-config/workflow-definition/layout/layout-resource.ts#L31) · [局部节点删除夹具](../tests/runtime/page/structured-config/workflow/graph-layout/workflow-node-removal.test.ts)

**普通节点删除的原次核验。** 模拟原数据库删除已应用但当前图被独立恢复，以及原数据库命令未派发但当前图被独立删成预期。两种无效聚合回执下，原实现分别把现态当成原删除未生效、把现态当成原数据库已确认并写入布局。按原请求终态核取消或后继写入的条件。明确采用当前结果时单列实际读取及本地处置。未决原次保持待核，原次核验零数据库及布局写入。 [原次与后继布局对照](01-02-plan-appworks-functional-requirements-optimization-save-and-recovery.md#回执归属与采用后的写入边界)

[AT-10 技术工作流分项](../docs/architecture/appworks-functional-requirements.md#at-10-技术工作流触发与执行分项)

**开始参数到后继节点（FR-10-01、DX-09、AT-10）。** 隔离对照中，实际保存入口确认工作流输入和开始输出共两项。只改参数值，独立新实例仍能用原引用，后继新增动作的测试命令派发一次。按同一参数键改名或删除，保存仍确认，后继实际存留 `GetInputParam(START.code)`。独立重开后，改名时旧名不在候选，删除时原值函数不再可用，两者的后继测试均零派发。开始保存应先接入已有的输出引用检查，并在实际派发前保持同一正式定义及依赖范围的有效证明。既有或后到引用不能安全承接时，原参数和原输出零写，保留原草稿。经批准的迁移另核条件、各目标回执和实际执行，旧值相同不代替原回执。只改值、未被引用的合法变更及未知原次各验自己的路径。 [开始保存入口](../src/platform-adapters/resources/structured-config/workflow-definition/trigger/start-parameters.ts#L39) · [现有输出引用守卫](../src/platform-adapters/resources/structured-config/workflow-definition/output/node-output-references.ts) · [后继执行夹具](../tests/runtime/page/structured-config/workflow/trigger/workflow-execution-runtime.test.ts) · [输出引用夹具](../tests/runtime/page/structured-config/workflow/fields-output/workflow-node-output-references.test.ts) · [开始参数验收](../docs/architecture/appworks-functional-requirements.md#at-10-开始参数与后继消费分项)

### 开始参数到后继的兼容及引用复验

| 对照 | 修订边界及通过条件 |
| --- | --- |
| 保留名称、类型及参数身份 | 原值取正式 `start` 视图的 `output_mapping`，保留实际投影，按原正式 `inputParams` 判定可兼容的历史缺项。缺输出行键或类型时，只有原参数能唯一证明同一身份和不变的语义才可补齐。直接比较补齐前后的对象会把历史补齐当成结构变化，隔离守卫会拦住已有合法引用。缺正式身份时不得按同名替换。 |
| 已引用字段改名、删除、换键或改类型 | 复用原工作流定义的独立引用读取。按有效表达式字段区分 `GetInputParam.ParamName` 和 `GetObjectArray.arrParamName`。现有守卫能阻止直接参数表达式的改名、换键和改类型，漏掉对象数组引用。在两个共享模型的节点均具有实际祖先输入时，该数组表达式在旧名下可通过正式设计校验，改名后的同一表达式被拒绝。服务是否执行该函数另按正式支持范围取证。 |
| 查引用期间草稿、节点或权限变化 | 在暂存前固定两份原视图、正式目标、字段草稿、执行域、节点及调用代次。异步读后复核参数草稿与开始输出派生是否仍属于同一输入，并分别核两个写入目标的动作及字段许可。现有守卫遇非结构修改会直接返回，调用方仍要重核本次写入条件。任一目标变化即零暂存、零派发，并保留新草稿。 |
| 部分应用、原回执未知及已确认后回读失败 | 恢复先沿原 DataSet 批次进入。未知时只核原派发目标，保留尚未派发的输出草稿。对明确未应用的后续写入，在显式操作下按当前执行域重新核可见引用和条件。新实例分别对账参数、输出及实际后继。 |

获准修订时，范围限开始参数保存、相应的引用读取及两个原消费者。六个依赖查询可证明当前可读范围，服务端的版本条件和持久引用裁决另由 F-1 取证。 [正式工作流引用读取](../src/platform-adapters/resources/structured-config/workflow-definition/definition-reference-reader.ts) · [调用者守卫对照](../src/platform-adapters/resources/structured-config/workflow-definition/output/operation-output-edit.ts) · [老数据及原回执夹具](../tests/runtime/page/structured-config/workflow/trigger/workflow-start-parameters.test.ts)

**停止与恢复。** 工作流服务方给正式建行、支持输入函数及身份来源、正式触发与调度、merge 原终态和整流引用合同，另给获准定义和独立业务输出样本。任一缺口只阻断对应分支；本地准备可单独记录，原命令不重派发。

## 两类整项删除的取证与恢复

两条链分别进入 [AT-10 的整项删除分项](../docs/architecture/appworks-functional-requirements.md#at-10-整项删除分项)。当前目录未暴露整项删除操作，先取得各自原对象和正式消费者的只读证据。整项删除的正式 owner、服务端引用完整性、条件裁决及原次回执由各自服务方确认，按适用分项恢复。

| 对象 | 当前实现的实际作用范围 | 留存实服记录的范围 | 下一条可核输入及停止条件 |
| --- | --- | --- | --- |
| 逻辑视图，FR-09-02 | `Base_DataViewList` 目录以 `rowid` 绑定 `viewId`。设计文件 owner 提供 `GetView`、`SaveView`，保存执行器拒绝新增或删除文件行。删除设计节点只编辑 `designJson`。参数表使用 `pid=viewId`，输出字段用 `tblid=viewId`。破坏性输出变更按 `Type=视图`、`DbId=viewId` 查 `logicViewConsumers`，只支持本次获准范围内的约束。 [目录命令](../src/views/features/data-platform/structured-config/logic-view/ui/logic-view-list-page.vue) · [文件保存执行器](../src/platform-adapters/resources/repository/staged-design-file-view.ts) · [输出依赖预查](../src/platform-adapters/resources/structured-config/logic-view/output/publication-edit.ts) · [元数据登记](../config/pages/data-platform/data-space-design/pagedata.json) | 旧夹具先已 `GetView=[]` 且原文件精确读取为 404，后经单次授权清理自有目录行并按同一键复核缺失。原 `SaveView` 仍待核，清理记录只支持该次自有目录行。 [历史目录清理](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-08.md#2026-11-06-独占逻辑视图文件生命周期脚本预检尚未派发) | 先取已获准原目录、设计、参数、输出和至少一个真实消费者，以绑定身份对照独立新查询。完整服务范围、原引用、并发约束和按请求回读缺一项即停在相应分项。已有引用与后到引用分别取证。部分确认只核原目标与剩余分项，缺原结果时零重发。 |
| 数据工作流，FR-10-02 | `Base_WorkflowDefinition.rowid` 定位目录定义。`WorkflowNodeRemoval` 接受普通节点及其受影响配置，保留开始、结束节点和根定义。触发表删除是事件选项，测试中的业务删除针对节点输入指向的业务行。 [目录页](../src/views/features/data-platform/structured-config/workflow-definition/ui/workflow-definition-page.vue) · [节点删除命令](../src/platform-adapters/resources/structured-config/workflow-definition/node-removal.ts) · [节点删除回归](../tests/runtime/page/structured-config/workflow/graph-layout/workflow-node-removal.test.ts) | 旧独占夹具曾执行四次单节点及一次整流测试，按执行实例独立回读六节点日志。另一次清理按冻结的自有对象分步提交十次删除，无执行 POST，再独立核空。该记录限原测试及夹具，整流正式入口、在用调度、共享引用或历史保留需各自证明。 [历史执行及清理](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-08.md#2026-11-07-声明工作流命令实服消费清理与工程推送收口) | 先由目录原定义键引出同版图、布局、触发表与可访问的既有执行历史。服务方确认调度、正在运行或未知执行及持久引用的裁决，明确保留历史的入口和正式执行键。版本或引用在预查后变化须阻止旧条件提交。原结果待核时按原键查询，禁止以重跑、隐藏目录或顺序删节点代替。 |

留存台账摘要支持历史样本范围。本轮未找到此前记录指向的两份原始验收 JSON，现行复验须取得获准的原始回执、原键关联及独立读回。只读结论取得后，依 [F-1 分项恢复](07-04-plan-appworks-functional-requirements-optimization-blocked-evidence-recovery.md) 接续对应主体，整例保留尚未取证的分项。
