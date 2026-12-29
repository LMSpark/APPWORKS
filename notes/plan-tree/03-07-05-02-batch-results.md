# 03-07-05-02 执行分项校验和批量交接

[03-07-05 导入与批量处理包](03-07-05-capability-batch.md) · [合同与依赖](03-07-05-capability-batch.md#责任与前置) · [节点标准](../../docs/architecture/appworks-project-planning/README.md#节点格式)

[工作内容](#工作内容) · [现状与建设计划](#现状与建设计划) · [验收标准](#验收标准)

## 目标与边界

按原批次校验和执行，分开记录成功、失败、未处理和未知。业务方取得逐目标结果与下游正式键。Excel 与 PDF 各有正式条件，只有批次、凭据和分项结果可以共用处理约定。

## 责任与前置

**批量业务负责人** 牵头。原输入、规则版本与目标集。先按上级合同核对依赖和适用版本。只交付应用明确选用的部分。

## 工作内容

| 编号 | 功能 | 输入 | 办理 | 输出与接收方 | 失败判定 |
| --- | --- | --- | --- | --- | --- |
| 03-07-05-02-01 <a id="03-07-05-02-01"></a> | 固定批次 | 输入文件或记录、模板和版本 | 按业务范围核映射、目标及完整输入，使用文件时核引用 | 办理人能追到原批与分项 | 以当前页代表全批 |
| 03-07-05-02-02 <a id="03-07-05-02-02"></a> | Excel 导入 | 行数据、字段映射及写入条件 | 区分预检、实际执行和落库，保留原行关联 | 接收人按正式目标键复查 | 预检通过即记成功 |
| 03-07-05-02-03 <a id="03-07-05-02-03"></a> | PDF 校验 | 原文件、规则和校验范围 | 核本次任务、问题位置及报告版本 | 复核方可从问题返回原文件 | 沿用旧版报告 |
| 03-07-05-02-04 <a id="03-07-05-02-04"></a> | 汇总与恢复 | 批次和逐项结果 | 对账已确认、失败、未知及未处理，逐项接续 | 运维人按原批查看剩余事项 | 整批重放已成功记录 |

## 交付与接收

实现分工见[当前实现与差距](../../docs/architecture/code-map/README.md#project-p15)。先由本项目验证分批处理和独立接收，再由[04-03 页面动作、回传与退出](04-03-actions.md)接收。核对实际调用的版本、输入、结果及下游使用。

### 现状与建设计划

2026-12-30 [第 1351 批](../data-space-retirement-ledger.md#appworks-excel-1351)（工作包 12，03-07-05-02-02、04，一个合并批，本地验证通过）。参数行持有原次凭据、指定目标另给正式行键。重开前目标已换批或引用为空时只交付原文件、分表及不重发提示，不上传预演。核对中目标换批、拒读、重复标记和作废冲突均中止。拆并、改键的历史输入输出和逐行续办仍待核。

2026-12-29 [第 1346 批](../data-space-retirement-ledger.md#appworks-reference-1346)（03-07-05-02-02、04，本地合并验收通过）。多个独立根节点的已保存方案和即时配置均可在原工作表核直接主键。其他节点共写、区域错页或原格不符均不认领。查证不重发导入，逐行写入结果另核。

2026-12-29 [第 1340 批](../data-space-retirement-ledger.md#appworks-excel-1340)（03-07-05-02-02、04，本地合并验收通过）。保留行数和直接主键的逐行转换可按原格复核。原行换批后按原凭据查回旧文件和分表，不返回当前目标。两次导入后按原次独立重开，无第三次写入。拆并、改键、失败和逐项续办待原操作依据。

2026-12-28 [第 1328 批](../data-space-retirement-ledger.md#appworks-excel-1328)（03-07-05-02-02、04，本地合并验收通过）。工作包 12 经原目标行或原参数行凭据独立核查本人可见的同批目标页。取消、截断、换批、页间重键、撤权和两读不一致均中止。保留原选择、不按位置推算原件关系、不重发。

2026-12-28 [第 1324 批](../data-space-retirement-ledger.md#appworks-excel-1324)（03-07-05-02-02、04，全量一项超时，原阈值单文件复验通过）。原件明细分页按全表唯一直接键核对同批可见目标。两次读数不一致、跨批、撤权或截断不交付。两个会话可查物理表与列，目录未查到日志与分表模型。待核原次转换、失败与续办依据。

2026-12-28 [第 1320 批](../data-space-retirement-ledger.md#appworks-excel-1320)（03-07-05-02-02、04，合并验收通过）。试算按原格还原工作表行，表格展示全部问题。已发布的原批精确复核可以指定节点，经本人确认后按直接文本主键定位原件唯一同键行。原格不全、转换换键、重复键或批次变化不交付位置。拆并、生成键及逐行失败仍按服务原结果核验。

2026-12-28 [第 1316 批](../data-space-retirement-ledger.md#appworks-excel-1316)（03-07-05-02-02、04，主仓 main，工作包 12 一个合并批，合并验收通过）。以 AppWorks 原查询的正式日志投影和应用库关系匹配文件及分表。原业务行和参数行都可独立核指定目标，覆盖第 27 条在首屏之外的情况。批量包类型和测试 24 项通过。跨层 batch 与目录页 15 和 155 项、input 与导入编辑页 6 和 29 项，公共入口 7 项通过。10 个错误调用被编译器拒绝。按工作表原行核转换与逐行结果仍待证，未决不重发。

[spark-batch](00-appworks-plan.md#package-spark-batch)负责Excel 批量导入的版式、转换规则和 PDF 校验的原次恢复。[spark-files](00-appworks-plan.md#package-spark-files)在模板、PDF 和压缩包上传时核原件与回执。专题页面与宿主适配负责执行域和业务输入，[spark-data](00-appworks-plan.md#package-spark-data)提供数据执行基础。Excel 导入与 PDF 校验分别验原输入、规则、任务和输出。分项状态可共用，执行合同分开核。 [判断口径](00-appworks-plan.md#从现有包查建设计划)

| 交付项 | 已有功能与源码 | 优先动作 | 缺口或未证条件 | 建设与接收 |
| --- | --- | --- | --- | --- |
| [03-07-05-02-01](#03-07-05-02-01) 固定批次 | 指定导入目标的发布页将工作簿、方案、模板字节、映射、规则和运行参数合成摘要。提交前再查，重开用原凭据、可读日志键、工作簿及保存的方案复核。相同内容重复导入也按原次区分。[input.ts 200](../../packages/spark-batch/src/excel-import/input.ts#L200)、[import-ledger.ts 194](../../packages/spark-batch/src/excel-import/import-ledger.ts#L194)、[business-import.ts 42](../../src/platform-adapters/resources/semi-structured/excel-import/business-import.ts#L42)、[excel-import-formal-editor.input.test.ts 329](../../tests/runtime/page/semi-structured/excel-import/excel-import-formal-editor.input.test.ts#L329) | 验证复用 | 限业务模型已提供正式日志引用且保留凭据的场景。标记不是服务签章。换版、同名换件、引用被覆盖均停止交付。实服另验上传名保留和读权。逐源行落库见 02。 | 按批次固定输入、模板与映射版本，换版或不可读时停止执行 |
| [03-07-05-02-02](#03-07-05-02-02) Excel 导入 | 从参数行复核指定目标，原凭据和目标键分别必填。按模型原生键和日志引用核行，目标无权读取或仍关联已作废批次时拒绝。同一方案有多个独立根节点时，按指定节点及原工作表定位。排除其他主表和明细共写，预演无页号时逐格核网格。方案与即时配置共用原件、模板、映射与规则摘要，按应用、库表和日志投影核目标。试算与重开按原格定位明细。八类逐行规则须不变更主键，空目标列按来源列核对。整件排重后每页查 20 条直接键。另从正式目标按日志号和主键分页，新增换键或拆并后仍能定位同批可见记录。[rule-trial.ts 48](../../packages/spark-batch/src/excel-import/rule-trial.ts#L48)、[source-position.ts 62](../../packages/spark-batch/src/excel-import/source-position.ts#L62)、[excel-import-formal-editor.input.test.ts 213](../../tests/runtime/page/semi-structured/excel-import/excel-import-formal-editor.input.test.ts#L213)、[snapshot.ts 81](../../packages/spark-batch/src/excel-import/snapshot.ts#L81)、[input.ts 193](../../packages/spark-batch/src/excel-import/input.ts#L193)、[input.ts 205](../../packages/spark-batch/src/excel-import/input.ts#L205)、[import-command.ts 50](../../src/platform-adapters/resources/semi-structured/excel-import/import-command.ts#L50)、[business-import.ts 181](../../src/platform-adapters/resources/semi-structured/excel-import/business-import.ts#L181)、[excel-import-formal-editor.input.test.ts 329](../../tests/runtime/page/semi-structured/excel-import/excel-import-formal-editor.input.test.ts#L329)、[source-position.ts 295](../../packages/spark-batch/src/excel-import/source-position.ts#L295)、[input-review.ts 137](../../src/platform-adapters/resources/semi-structured/excel-import/input-review.ts#L137)、[layout-preview.ts 111](../../src/platform-adapters/resources/semi-structured/excel-import/layout-preview.ts#L111)、[source-position.test.ts 124](../../packages/spark-batch/src/tests/source-position.test.ts#L124)、[record-sources.ts 25](../../src/platform-adapters/resources/shared/record-sources.ts#L25)、[import-ledger.ts 74](../../src/platform-adapters/resources/semi-structured/excel-import/catalog/import-ledger.ts#L74)、[target-page.ts 80](../../packages/spark-batch/src/excel-import/target-page.ts#L80)、[import-target.ts 181](../../src/platform-adapters/resources/semi-structured/excel-import/catalog/import-target.ts#L181)、[batch.test.ts 154](../../packages/spark-batch/src/tests/batch.test.ts#L154)、[source-position.ts 118](../../packages/spark-batch/src/excel-import/source-position.ts#L118)、[source-position.test.ts 55](../../packages/spark-batch/src/tests/source-position.test.ts#L55)、[excel-import-formal-editor.input.test.ts 443](../../tests/runtime/page/semi-structured/excel-import/excel-import-formal-editor.input.test.ts#L443)、[source-position.ts 139](../../packages/spark-batch/src/excel-import/source-position.ts#L139)、[definition.ts 84](../../packages/spark-batch/src/excel-import/layout/definition.ts#L84)、[source-position.test.ts 94](../../packages/spark-batch/src/tests/source-position.test.ts#L94)、[batch.test.ts 299](../../packages/spark-batch/src/tests/batch.test.ts#L299)、[import-ledger.ts 270](../../packages/spark-batch/src/excel-import/import-ledger.ts#L270)、[submission.ts 140](../../src/platform-adapters/resources/semi-structured/excel-import/catalog/submission.ts#L140)、[public-definition-imports.test.ts 117](../../tests/scripts/public-definition-imports.test.ts#L117) | 核定合同 | SheetDataServiceImpl 将文件日志号写入目标的 lingma_sys_task_id。ImportLedgerWriter 按库表合并原写入数。由导入责任方核原次源行、转换输出与正式目标或失败原因，覆盖同内容两次导入、拆并与换键。 | 取得正式批次、行键和失败明细后，按原输入逐条重开核落库 |
| [03-07-05-02-03](#03-07-05-02-03) PDF 校验 | 从完成任务的结果序号定位原上传键，ZIP 按成员键回到原包。原页面可取回原件、导出复核清单。新实例经正式历史及结果再次授权后，用本人持有的原件与清单核任务、规则键、报告和字节摘要，换内容拒绝。[task-identity.ts 269](../../packages/spark-batch/src/pdf-inspect/task-identity.ts#L269)、[init-command.ts 458](../../src/platform-adapters/resources/semi-structured/pdf-inspect/init-command.ts#L458)、[pdf-inspect-list-page.vue 306](../../src/views/features/data-platform/semi-structured/pdf-inspect/ui/pdf-inspect-list-page.vue#L306)、[pdf-inspect-formal-editor.test.ts 305](../../tests/runtime/page/semi-structured/pdf-inspect/pdf-inspect-formal-editor.test.ts#L305)、[batch.test.ts 238](../../packages/spark-batch/src/tests/batch.test.ts#L238) | 验证复用 | 本地仅证实两次读取的报告内容与自持清单一致。清单没有服务签章，不能证明服务内部规则快照或授予下载权。跨实例不保留原件和路径，历史缺来源键不开放取件。实服另验跨人授权。 | 固定请求键与任务键，乱序返回后仍按原文件核问题位置和报告 |
| [03-07-05-02-04](#03-07-05-02-04) 汇总与恢复 | 参数行指定目标与原业务行共用精确查询。重开前目标已换批或日志引用为空时只交付原文件和分表，不上传预演。核对中再次换批即中止。多工作表复核按指定明细区跨页排重，确认同批原键后才交给接收人。错页、缺格或表路由冲突时不认领。原行和参数行都能在独立业务页查正式目标。按原凭据重开，选页前后查本人许可，复读本页主键、可见总量、文件和分表。原件页只按唯一直接键核同批目标，两种顺序互不配对。重开前已换批或已无引用时，按原上传标记和日志键只核原文件及分表，不返回目标。核对中换批、重复标记、迟到、截断或撤权均中止。[business-file-host.ts 224](../../src/platform-adapters/resources/shared/business-file-host.ts#L224)、[source-position.ts 277](../../packages/spark-batch/src/excel-import/source-position.ts#L277)、[business-import.ts 131](../../src/platform-adapters/resources/semi-structured/excel-import/business-import.ts#L131)、[excel-import-formal-editor.input.test.ts 443](../../tests/runtime/page/semi-structured/excel-import/excel-import-formal-editor.input.test.ts#L443)、[import-ledger.ts 153](../../packages/spark-batch/src/excel-import/import-ledger.ts#L153)、[import-target.ts 57](../../src/platform-adapters/resources/semi-structured/excel-import/catalog/import-target.ts#L57)、[submission.ts 148](../../src/platform-adapters/resources/semi-structured/excel-import/catalog/submission.ts#L148)、[import-ledger.ts 80](../../src/platform-adapters/resources/semi-structured/excel-import/catalog/import-ledger.ts#L80)、[business-import.ts 129](../../src/platform-adapters/resources/semi-structured/excel-import/business-import.ts#L129)、[excel-import-formal-editor.input.test.ts 418](../../tests/runtime/page/semi-structured/excel-import/excel-import-formal-editor.input.test.ts#L418)、[business-file-host.ts 205](../../src/platform-adapters/resources/shared/business-file-host.ts#L205)、[business-import.ts 80](../../src/platform-adapters/resources/semi-structured/excel-import/business-import.ts#L80)、[import-target.ts 120](../../src/platform-adapters/resources/semi-structured/excel-import/catalog/import-target.ts#L120)、[source-position.ts 339](../../packages/spark-batch/src/excel-import/source-position.ts#L339)、[excel-import-formal-editor.input.test.ts 532](../../tests/runtime/page/semi-structured/excel-import/excel-import-formal-editor.input.test.ts#L532)、[read-model-projection.ts 27](../../src/platform-adapters/data-space/model-source/model/read-model-projection.ts#L27)、[data-space-model-create.test.ts 58](../../tests/runtime/page/design/native/model/data-space-model-create.test.ts#L58)、[business-file-host.ts 164](../../src/platform-adapters/resources/shared/business-file-host.ts#L164)、[import-ledger.ts 80](../../src/platform-adapters/resources/semi-structured/excel-import/catalog/import-ledger.ts#L80)、[excel-import-formal-editor.input.test.ts 420](../../tests/runtime/page/semi-structured/excel-import/excel-import-formal-editor.input.test.ts#L420)、[formal-topic-pages.test.ts 437](../../tests/runtime/page/structured-config/catalog/formal-topic-pages.test.ts#L437)、[import-ledger.ts 303](../../packages/spark-batch/src/excel-import/import-ledger.ts#L303)、[submission.ts 59](../../src/platform-adapters/resources/semi-structured/excel-import/catalog/submission.ts#L59)、[submission.ts 107](../../src/platform-adapters/resources/semi-structured/excel-import/catalog/submission.ts#L107)、[excel-import-formal-editor.input.test.ts 572](../../tests/runtime/page/semi-structured/excel-import/excel-import-formal-editor.input.test.ts#L572)、[source-position.ts 71](../../packages/spark-batch/src/excel-import/source-position.ts#L71)、[source-position.test.ts 80](../../packages/spark-batch/src/tests/source-position.test.ts#L80)、[excel-import-formal-editor.input.test.ts 642](../../tests/runtime/page/semi-structured/excel-import/excel-import-formal-editor.input.test.ts#L642)、[submission.ts 96](../../src/platform-adapters/resources/semi-structured/excel-import/catalog/submission.ts#L96)、[import-ledger.ts 255](../../packages/spark-batch/src/excel-import/import-ledger.ts#L255) | 补齐功能 | 当前可见总数、作废状态与分表原写入量不能区分失败、未执行和不可见。须按原操作核每行裁决及可续办范围，缺少依据一律不重发。 | 各取一个部分成功批次，核逐项恢复和下游消费，已成功项不得重复导入 |

2026-12-20 [第 1248 批](../data-space-retirement-ledger.md#appworks-domain-packages-1248)（03-07-05-02-01）。独立批处理包，复用 Excel 版式与转换校验、PDF 规则与原次恢复，派发和任务回读留给原视图。

2026-12-20 [第 1247 批](../data-space-retirement-ledger.md#appworks-capabilities-1247)（03-07-05-02-01）。Excel、PDF 和压缩包命令准备时捕获原文件。后续同名同大小的选择不能替换它。缺回执不重发，已有回执只重查字节，方案登记与任务启动仍分别核验。

第 994 批（03-07-05-02-03、03-07-05-02-04）。同一实例以初始化时捕获的原上传键为依据。[原命令恢复](../../src/platform-adapters/resources/semi-structured/pdf-inspect/init-resource.ts#L86)、[原请求重读](../../src/platform-adapters/resources/semi-structured/pdf-inspect/init-command.ts#L402)和[历史页读取](../../src/views/features/data-platform/semi-structured/pdf-inspect/ui/pdf-inspect-list-page.vue#L245)核请求、已知任务身份及规则回显。[普通 PDF 明细](../../packages/spark-batch/src/pdf-inspect/task-identity.ts#L62)按文件键对账，处理中可只返回已处理项，完成时要求原集合相等。拒绝外来键和缺项，不用文件名、顺序或数量替代文件身份。已知任务错配不能结算原请求。

[三文件历史页点击](../../tests/runtime/page/semi-structured/pdf-inspect/pdf-inspect-formal-editor.test.ts#L282)先拒绝错件，再接受倒序完整明细。[原命令丢回执](../../tests/runtime/page/semi-structured/pdf-inspect/pdf-execution-resources.test.ts#L433)查错件、缺项、部分进度和 ZIP，错误明细保留恢复定位，原初始化只派发一次。[无原清单](../../tests/runtime/page/semi-structured/pdf-inspect/pdf-inspect-formal-editor.test.ts#L484)仅展示服务明细。含 ZIP 时依[所选原件](../../src/platform-adapters/resources/semi-structured/pdf-inspect/upload-resource.ts#L83)明确提示未核对成员映射。文件编号相同不能证明字节、规则版本或报告结论。任务服务方须提供冷重开原清单、ZIP 成员来源、原件及报告版本和问题定位合同，再按正式样本核跨实例接收。

第 993 批（03-07-05-02-04）。PDF 上传按原清单串行处理。[逐件派发前](../../src/platform-adapters/resources/semi-structured/pdf-inspect/init-command.ts#L152)重读原规则，明确不符只释放当前及后续未发项。首份已确认的上传仍留原视图，本次不初始化。[原行结算](../../src/platform-adapters/resources/semi-structured/pdf-inspect/init-command.ts#L122)通过[页内提示](../../src/views/features/data-platform/semi-structured/pdf-inspect/ui/pdf-inspect-list-page.vue#L159)交接项次、已确认数和剩余未处理数。明确失败可从失败项续办，未知只核原上传。核回后另行继续，初始化仍须复查全部原件。

[三文件页面测试](../../tests/runtime/page/semi-structured/pdf-inspect/pdf-inspect-formal-editor.test.ts#L241)分别复核首件后停用、第二件明确失败、原回执字节暂不可读和[第二件回执丢失](../../tests/runtime/page/semi-structured/pdf-inspect/pdf-inspect-formal-editor.test.ts#L255)。无回执时两次续办均未重传，也未发第三件。现有证据限同一实例，上传服务方仍须提供无回执时按原操作核定结果的合同，任务服务方另证逐件处理和问题报告。Excel 行级交接未签收。

第 992 批（03-07-05-02-01、03-07-05-02-03）。[PDF 准备页](../../src/views/features/data-platform/semi-structured/pdf-inspect/ui/pdf-inspect-list-page.vue#L177)从原规则视图捕获规则键、启用状态和配置原文。[独立复查](../../src/platform-adapters/resources/semi-structured/pdf-inspect/execution-rule.ts#L42)按同一规则键临时查询，要求唯一可读、仍启用且原文相同。[待上传项开始前](../../src/platform-adapters/resources/semi-structured/pdf-inspect/init-command.ts#L152)和[初始化前逐件核完文件字节后](../../src/platform-adapters/resources/semi-structured/pdf-inspect/init-command.ts#L303)分别复查。明确不符即停止，只释放未派发的原命令和相应恢复定位。保留已确认上传，不把上传计作任务接纳。已发初始化结果未知时只按原请求恢复。

[页面夹具](../../tests/runtime/page/semi-structured/pdf-inspect/pdf-inspect-formal-editor.test.ts#L229)验证上传前同键换配置、文件核验期间换配置或停用。原任务均未初始化，主动重新准备后只创建一次新任务。[已发后停用](../../tests/runtime/page/semi-structured/pdf-inspect/pdf-inspect-formal-editor.test.ts#L310)仍可原页或冷重开查证。此项沿现有宿主和 SPARK Data 实施，未建立独立物理包。原文相同只能证明两次读取一致。任务服务方须提供执行时实际采用的规则版本、原件版本和逐项报告关联，按原请求、任务、文件与问题位置回读。Excel 行级落库另验。

2026-12-21 [第 1254 批](../data-space-retirement-ledger.md#appworks-package-function-review)（03-07-05-02-01、02）。[批量包](../../packages/spark-batch/src/excel-import/transform/definition.ts)统一 13 类转换的来源、目标、执行方向、条件和切型。表单、规则列表、模型提交和引用管线共用原配置解析。重复方向的[切型反例](../../tests/runtime/page/semi-structured/excel-import/transform/ui/dialog.test.ts#L111)保持原文与原类型，未知方向不跳过预检。按首次使用与产出顺序[计算物理列](../../packages/spark-batch/src/excel-import/transform/export-projection.ts#L20)，同序不能互供。原查询仍由[宿主](../../src/platform-adapters/resources/semi-structured/excel-import/transform/export-fields.ts#L39)执行。[原视图保存](../../tests/runtime/page/semi-structured/excel-import/transform/export-reference.test.ts#L20)核带空白分组名按实际列查，保存保留拼写。旧方向损坏时修正稿重新核全部输入，不复用旧列。跨层包内 2 项、宿主 11 项通过。待正式导入批次与行键回读。

2026-12-21 [第 1257 批](../data-space-retirement-ledger.md#appworks-batch-directions-1257)（03-07-05-02-01、02，本地已验）。[宿主](../../src/platform-adapters/resources/semi-structured/excel-import/transform/references.ts#L72)用批量包按同次重读的原对象区分旧错误与待校验的新方向。按选出的导出规则查物理列，再核完整前后集合。[分两次修正](../../tests/runtime/page/semi-structured/excel-import/transform/references.test.ts#L66)均只提交目标键和配置。未修复规则不能提供输入，移除上游仍报实际断链。[导出](../../tests/runtime/page/semi-structured/excel-import/transform/export-reference.test.ts#L44)保持原物理字段查询。实服执行和逐行回执仍待原合同。

2026-12-21 [第 1272 批](../data-space-retirement-ledger.md#appworks-pdf-task-1272)（03-07-05-02-03、04，本地已验）。[批量包](../../packages/spark-batch/src/pdf-inspect/task-identity.ts#L27)按原视图核请求和任务的一一对应，先核普通 PDF 文件集合再采信结果。若两笔初始化收到同一任务号，第二笔[仅按原请求恢复](../../src/platform-adapters/resources/semi-structured/pdf-inspect/init-resource.ts#L86)。冷开只采信本次查到的对应关系，不推断原文件。正式跨实例版本与 ZIP 成员仍待核。

2026-12-22 [第 1277 批](../data-space-retirement-ledger.md#appworks-excel-input-1277)（03-07-05-02-01，本地已验）。[批量包](../../packages/spark-batch/src/excel-import/input.ts#L127)按方案、模板引用、节点、映射、规则和工作簿核变化。复核不替换原基准。重复键、越界、父级断链、缺目标或缺映射无法取得一致结论。尚缺可独立回查的正式批次与分项。

2026-12-22 [第 1280 批](../data-space-retirement-ledger.md#appworks-partial-1280)（03-07-05-02-01、03、04，本地定向已验，合并结果见台账）。核同一次 PDF 请求的规则与任务对应，按原上传顺序列出尚无明细的文件，区分未返回与失败。校验普通文件的进度与原批范围。冷开、ZIP 不推断原件。用部分结果、换规则、乱序和恢复验证无重复派发。

2026-12-22 [第 1283 批](../data-space-retirement-ledger.md#appworks-delivery-1283)（本地复核）。02 从缺交付转部分接通。显式选择同一工作簿，独立回读全部配置并按选定节点预检同表 v3，展示扫描行、解析数和截断。换文件不上传，失败可手动复核。01、03、04 仍需固定版本、报告和原批分项。预检没有落库键。

2026-12-22 [第 1286 批](../data-space-retirement-ledger.md#appworks-import-log-1286)（本地已验）。01、02、04。目录独立按原批次查分表写入数，日志头读两次，固定 Excel 类型，按文件日志键取明细。批量包 12 项、原主项目 81 项通过。
2026-12-22 [第 1285 批](../data-space-retirement-ledger.md#appworks-integration-1285)（01、02、03、04，本地复核）。历史视图和结果共同核源文件与展开计数。包 10 项、主项目 40 项通过。Excel 试算与正式入库仍分开。
2026-12-22 [第 1284 批](../data-space-retirement-ledger.md#appworks-connections-1284)（01、02、03、04，本地复核，合并回归通过）。原工作簿显式重选后，按本节点试算导入规则。PDF 逐项核 ZIP 来源、执行失败、核验结论和证据页。仍缺正式导入逐行键及跨实例的原件和报告版本。

## 验收标准

2026-12-27 [第 1311 批](../data-space-retirement-ledger.md#appworks-handoff-1311)（主仓 main，合并验收通过）。即时导入与方案导入使用互斥输入，复核时按原凭据和日志键读取分表及获准目标，保留逐行未决。

2026-12-27 [第 1310 批](../data-space-retirement-ledger.md#appworks-handoff-1310)（主仓 main，合并验收通过）。业务目标和参数行都能复核原上传及分表。保留原凭据，无需重提。逐源行的转换、失败和可续办事项单独核实。

2026-12-27 [第 1309 批](../data-space-retirement-ledger.md#appworks-handoff-1309)（主仓 main，四包 54 项、五组跨层、全仓门禁及根测试 21,272 项通过）。01 固定批次达到本地出口。02 可从原行正式日志外键复读文件与分表，04 可复核原提交。逐源行键、失败分项和续办许可未证。

2026-12-27 [第 1308 批](../data-space-retirement-ledger.md#appworks-handoff-1308)（主仓 main，七组跨层通过，根全量一项超时后原文件 48 项复验通过）。按计划文件名核原 20 项，限一个合并批。01 模板摘要已接。 02 目标键已回读。 03 本地接通。 04 同批目标已分列。逐项列明实际接收路径和未核条件。

2026-12-27 [第 1307 批](../data-space-retirement-ledger.md#appworks-handoff-1307)（主仓 main，本地合并验收通过，实服另验）。按计划文件名核原 22 项，限一个合并批。01 模板摘要已接。 02 分表二次回读已接。 03 问题区域已接。 04 分表变动已拦截。逐项列明实际接收路径和未核条件。

2026-12-27 [第 1306 批](../data-space-retirement-ledger.md#appworks-handoff-1306)（主仓 main，原编号合并验收通过）。按计划文件名核余下 22 项，限一个合并批。01 模板摘要已接。 02 分表二次回读已接。 03 问题区域已接。 04 分表变动已拦截。逐项列明实际接收路径和未核条件。

2026-12-27 [第 1305 批](../data-space-retirement-ledger.md#appworks-template-digest-1305)（01，本地已验）。导入基准增加必填模板内容摘要。同路径换字节、模板不可读、路径不能定位和切域后迟到摘要均拒绝。工作簿文件名不能配批。01 仍部分接通，正式批次与逐行键待核。

2026-12-27 [第 1304 批](../data-space-retirement-ledger.md#appworks-scope-1304)（主仓 main，本地合并验收通过）。按计划文件名核原 23 项，限一个合并批。01 保留现场。 02 分表交付已接。 03 终态复查已接。 04 可见量已接。逐项列明实际接收路径和未核条件。

2026-12-27 [第 1303 批](../data-space-retirement-ledger.md#appworks-business-file-1303)（02）。原业务发布页通过本人标签和原行进入已存方案。切行、改存档、跨应用明细或撤权阻断提交。同名工作簿按正式日志外键复查。待核原批与逐行目标。已按主仓单批执行，测试及剩余条件见同批记录。

2026-12-27 [第 1302 批](../data-space-retirement-ledger.md#appworks-local-integration-1302)（01、02、03、04，本地子步骤已验）。固定方案与运行输入，Excel 提交复核原配置，PDF 问题保留原件和成员键。见上表各项的实现、接收方与未证条件。

2026-12-22 [第 1282 批](../data-space-retirement-ledger.md#appworks-contracts-1282)（本地已验）。01。模板路径仅作原件核验定位，发布、保留及写入恢复不重传，复核未通过不能消费旧确认。仍缺正式批次内模板、规则和输入行版本对应。

2026-12-21 [第 1263 批](../data-space-retirement-ledger.md#appworks-package-review-1263)（03-07-05-02-01、03）。[任务初始化](../../src/platform-adapters/resources/semi-structured/pdf-inspect/init-command.ts#L306)仍在发起前验原字节。[PDF 回执](../../tests/runtime/page/semi-structured/pdf-inspect/upload-resource.test.ts#L38)与[Excel 模板](../../src/platform-adapters/api/platform/resources/semi-structured/excel-import/template-upload-resource.test.ts#L39)各覆盖换名及大小被转成文本，拦截后可用原回执恢复，均不重传。正式导入逐行回执和跨实例报告仍缺服务证据。

混合一项成功、一项失败、一项未知和一项未处理。逐行查目标。PDF 校验另查原件版本、规则和报告，不产生导入记录。

## 异常与恢复

更换输入时重新核规则和版本。只续办明确未执行的分项，未知按原批次核对。
