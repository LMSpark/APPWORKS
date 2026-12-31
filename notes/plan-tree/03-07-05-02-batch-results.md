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

[spark-batch](00-appworks-plan.md#package-spark-batch)负责 Excel 批量导入的版式、转换规则和 PDF 校验的原次恢复。[spark-files](00-appworks-plan.md#package-spark-files)在模板、PDF 和压缩包上传时核原件与回执。专题页面与宿主适配负责执行域和业务输入，[spark-data](00-appworks-plan.md#package-spark-data)提供数据执行基础。Excel 导入与 PDF 校验分别验原输入、规则、任务和输出。分项状态可共用，执行合同分开核。 [判断口径](00-appworks-plan.md#从现有包查建设计划)

| 交付项 | 已有功能与源码 | 优先动作 | 缺口或未证条件 | 建设与接收 |
| --- | --- | --- | --- | --- |
| [03-07-05-02-01](#03-07-05-02-01) 固定批次 | 指定导入目标的发布页将工作簿、方案、模板字节、映射、规则和运行参数合成摘要。提交前再查，重开用原凭据、可读日志键、工作簿及保存的方案复核。相同内容重复导入也按原次区分。[input.ts 200](../../packages/spark-batch/src/excel-import/input.ts#L200)、[import-ledger.ts 203](../../packages/spark-batch/src/excel-import/import-ledger.ts#L203)、[business-import.ts 42](../../src/platform-adapters/resources/semi-structured/excel-import/business-import.ts#L42) | 验证复用 | 限业务模型已提供正式日志引用且保留凭据的场景。标记不是服务签章。换版、同名换件、引用被覆盖均停止交付。实服另验上传名保留和读权。逐源行落库见 02。 | 按批次固定输入、模板与映射版本，换版或不可读时停止执行<br>验证用例　[excel-import-formal-editor.input.test.ts 335](../../tests/runtime/page/semi-structured/excel-import/excel-import-formal-editor.input.test.ts#L335) |
| [03-07-05-02-02](#03-07-05-02-02) Excel 导入 | 两种正式导入均能识别服务明确失败。仅当异常格式与该端点一致才摘取转换输入序号。本人同意后，按同一工作簿、方案、模板和规则重读，单根、无过滤且不改行数的 v3 明细可逐格定位。序号仅供排查，不能推定写入。从参数行复核指定目标，原凭据和目标键分别必填。按原应用、方案、模板、映射和规则复查工作簿。多个根节点按发布时指定的节点及物理目标排除共写。仅 v3 单明细区、逐行规则未改键时按原格查证。默认网格截断时可经本人同意补读一次同一原件，验证工作表、重叠值及明细区。上限 10,000 行、512 列。直接文本键整件排重后每页查 20 条，同批目标页另按正式键排序。拆并后能找回可见目标，不能据顺序推算原行。[import-reply.ts 40](../../packages/spark-batch/src/excel-import/import-reply.ts#L40)、[import-reply.ts 66](../../packages/spark-batch/src/excel-import/import-reply.ts#L66)、[input-review.ts 148](../../src/platform-adapters/resources/semi-structured/excel-import/input-review.ts#L148)、[import-command.ts 33](../../src/platform-adapters/resources/semi-structured/excel-import/import-command.ts#L33)、[excel-import-editor-page.vue 234](../../src/views/features/data-platform/semi-structured/excel-import/ui/excel-import-editor-page.vue#L234)、[preview.ts 70](../../packages/spark-batch/src/excel-import/preview.ts#L70)、[layout-preview.ts 127](../../src/platform-adapters/resources/semi-structured/excel-import/layout-preview.ts#L127)、[source-position.ts 78](../../packages/spark-batch/src/excel-import/source-position.ts#L78)、[source-position.ts 325](../../packages/spark-batch/src/excel-import/source-position.ts#L325)、[source-position.ts 148](../../packages/spark-batch/src/excel-import/source-position.ts#L148)、[source-position.ts 169](../../packages/spark-batch/src/excel-import/source-position.ts#L169)、[business-import.ts 188](../../src/platform-adapters/resources/semi-structured/excel-import/business-import.ts#L188)、[import-command.ts 66](../../src/platform-adapters/resources/semi-structured/excel-import/import-command.ts#L66)、[submission.ts 154](../../src/platform-adapters/resources/semi-structured/excel-import/catalog/submission.ts#L154)、[snapshot.ts 81](../../packages/spark-batch/src/excel-import/snapshot.ts#L81)、[rule-trial.ts 48](../../packages/spark-batch/src/excel-import/rule-trial.ts#L48) | 核定合同 | 文件日志号已写入目标的 lingma_sys_task_id，分表日志按库表汇总。严格转换可在日志生成前失败。由导入责任方核原次源行、转换输出和正式目标或失败原因，覆盖同内容两次导入、拆并与换键。 | 取得正式批次、行键和失败明细后，按原输入逐条重开核落库<br>验证用例　[source-position.test.ts 33](../../packages/spark-batch/src/tests/source-position.test.ts#L33)、[public-definition-imports.test.ts 164](../../tests/scripts/public-definition-imports.test.ts#L164)、[source-position.test.ts 219](../../packages/spark-batch/src/tests/source-position.test.ts#L219)、[excel-import-formal-editor.input.test.ts 466](../../tests/runtime/page/semi-structured/excel-import/excel-import-formal-editor.input.test.ts#L466)、[public-definition-imports.test.ts 170](../../tests/scripts/public-definition-imports.test.ts#L170) |
| [03-07-05-02-03](#03-07-05-02-03) PDF 校验 | 从完成任务的结果序号定位原上传键，ZIP 按成员键回到原包。原页面可取回原件、导出复核清单。新实例经正式历史及结果再次授权后，用本人持有的原件与清单核任务、规则键、报告和字节摘要，换内容拒绝。[task-identity.ts 269](../../packages/spark-batch/src/pdf-inspect/task-identity.ts#L269)、[init-command.ts 458](../../src/platform-adapters/resources/semi-structured/pdf-inspect/init-command.ts#L458)、[pdf-inspect-list-page.vue 306](../../src/views/features/data-platform/semi-structured/pdf-inspect/ui/pdf-inspect-list-page.vue#L306) | 验证复用 | 本地仅证实两次读取的报告内容与自持清单一致。清单没有服务签章，不能证明服务内部规则快照或授予下载权。跨实例不保留原件和路径，历史缺来源键不开放取件。实服另验跨人授权。 | 固定请求键与任务键，乱序返回后仍按原文件核问题位置和报告<br>验证用例　[pdf-inspect-formal-editor.test.ts 305](../../tests/runtime/page/semi-structured/pdf-inspect/pdf-inspect-formal-editor.test.ts#L305)、[batch.test.ts 251](../../packages/spark-batch/src/tests/batch.test.ts#L251) |
| [03-07-05-02-04](#03-07-05-02-04) 汇总与恢复 | 命令受理、服务明确失败、派发后未知分开返回。报错与原上传登记冲突时保留凭据，不交付目标。取消定位、配置变化或原格不全不推算行号，切域或撤权停止交付。原行和参数行按原凭据复查。重开前目标已换批或日志引用为空时只核原文件及分表，不上传原件。单行定位和明细页均复核本人可见的所有分表，允许重排。改量、换键、路由变化、撤权、网格仍截断或缺格均中止。原件页只交付同批可见的唯一键，目标页另核可见总数及原键顺序。不重复导入。[business-import.ts 201](../../src/platform-adapters/resources/semi-structured/excel-import/business-import.ts#L201)、[submission.ts 84](../../src/platform-adapters/resources/semi-structured/excel-import/catalog/submission.ts#L84)、[import-ledger.ts 121](../../packages/spark-batch/src/excel-import/import-ledger.ts#L121)、[business-import.ts 109](../../src/platform-adapters/resources/semi-structured/excel-import/business-import.ts#L109)、[business-import.ts 165](../../src/platform-adapters/resources/semi-structured/excel-import/business-import.ts#L165)、[source-position.ts 307](../../packages/spark-batch/src/excel-import/source-position.ts#L307)、[source-position.ts 369](../../packages/spark-batch/src/excel-import/source-position.ts#L369)、[target-page.ts 80](../../packages/spark-batch/src/excel-import/target-page.ts#L80)、[import-target.ts 120](../../src/platform-adapters/resources/semi-structured/excel-import/catalog/import-target.ts#L120)、[submission.ts 109](../../src/platform-adapters/resources/semi-structured/excel-import/catalog/submission.ts#L109)、[business-file-host.ts 212](../../src/platform-adapters/resources/shared/business-file-host.ts#L212) | 补齐功能 | 服务报告的首处失败不能分配给整批。可见总数、作废状态与分表写入量不能区分失败、未执行和不可见。按原操作核每行裁决及可续办范围，缺少依据一律不重发。 | 各取一个部分成功批次，核逐项恢复和下游消费，已成功项不得重复导入<br>验证用例　[excel-import-formal-editor.input.test.ts 260](../../tests/runtime/page/semi-structured/excel-import/excel-import-formal-editor.input.test.ts#L260)、[excel-import-formal-editor.input.test.ts 578](../../tests/runtime/page/semi-structured/excel-import/excel-import-formal-editor.input.test.ts#L578)、[excel-import-formal-editor.input.test.ts 466](../../tests/runtime/page/semi-structured/excel-import/excel-import-formal-editor.input.test.ts#L466)、[batch.test.ts 185](../../packages/spark-batch/src/tests/batch.test.ts#L185)、[excel-import-formal-editor.input.test.ts 658](../../tests/runtime/page/semi-structured/excel-import/excel-import-formal-editor.input.test.ts#L658) |

## 验收标准

**原件复查与恢复。** [导入业务页的四个反例](03-07-01-import-inspection.md#验收标准)已在本地复现。批量包负责原次过滤、完整扫描、分表与可见目标核对，宿主负责本人许可和原查询生命周期。接收时对照单行、分页、只核文件及明确失败路径。正式逐行裁决仍等导入方按同批源行、拆并输出和目标键回读，已成功与未知均不重发。

按[正式导入与批次恢复](../data-space-retirement-ledger.md#appworks-excel-1361)核对同次命令、原工作簿及消费方。执行前和执行后分别验证输入基准与本人的查询权限。

- **Excel 导入**　分别走已保存方案和即时配置。用标题和中间空行证明转换输入序号与工作表行号可以不同。有表级过滤、多根节点、改行规则或原格缺失时不报工作表行号。撤权、换人、切域后不交付迟到结果。
- **恢复**　模拟明确报错、失联、矛盾回包和已有登记。原件定位只读，重开按原上传标记、日志键、分表及本人可读目标核实。用成功、失败、未知、未处理混合批次逐项核证。未经原次执行依据确认，不对缺行作结论。
- **PDF 校验**　核原件、规则、任务及报告。按原上传键和 ZIP 成员键复查问题，故意交换文件、遗漏成员、换规则或替换报告。确认过的上传不重复派发，未知只核原请求。核验结论不产生导入记录。

## 异常与恢复

更换输入时重新核规则和版本。只续办明确未执行的分项，未知按原批次核对。
