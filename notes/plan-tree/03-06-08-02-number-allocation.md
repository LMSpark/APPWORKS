# 03-06-08-02 办理编号分配

[03-06-08 业务编号包](03-06-08-capability-identifiers.md) · [合同与依赖](03-06-08-capability-identifiers.md#责任与前置) · [节点标准](../../docs/architecture/appworks-project-planning/README.md#节点格式)

[工作内容](#工作内容) · [现状与建设计划](#现状与建设计划) · [验收标准](#验收标准)

## 目标与边界

区分模拟预览、权威分配和对象保存结果。登记页取得可独立查询的原分配事项。

## 责任与前置

**编号规则负责人** 牵头。预览要求、正式分配请求及目的对象。先按上级合同核对依赖和适用版本。只交付应用明确选用的部分。

## 工作内容

| 编号 | 功能 | 输入 | 办理 | 输出与接收方 | 失败判定 |
| --- | --- | --- | --- | --- | --- |
| 03-06-08-02-01 <a id="03-06-08-02-01"></a> | 定义适用规则 | 业务对象、规则版本和作用范围 | 核唯一性范围、组成与启停条件 | 建设人取得适用规则 | 不同租户规则混用 |
| 03-06-08-02-02 <a id="03-06-08-02-02"></a> | 模拟与正式分配 | 预览意图或正式申请 | 模拟只展示，正式请求由权威方裁决并回读 | 登记人取得本次正式编号或明确状态 | 预览消耗正式号码 |
| 03-06-08-02-03 <a id="03-06-08-02-03"></a> | 关联与退役 | 分配凭据、对象结果和历史引用 | 按原对象核保存，移除规则前查未结引用 | 使用者可追到原分配 | 对象失败自动释放号码 |

## 交付与接收

实现分工见[当前实现与差距](../../docs/architecture/code-map/README.md#project-p13)。[领号命令](../../src/platform-adapters/api/platform/resources/structured-config/data-code/assignment-resource.ts#L108)的原次核验分支明确拒绝未派发或没有绑定查询合同的意图。已派发且有查询合同时只查原分配，唯一命中后仍须核对原业务行回写。已领未用不得自动重领。先由本项目验证并发分配和未知结果，再由[03-05 应用交付与工单联验](03-05-release.md)接收。核对实际调用的版本、输入、结果及下游使用。

### 现状与建设计划

[spark-numbering](00-appworks-plan.md#package-spark-numbering)负责业务编号的规则分段、初始化日期和顺序区间。专题页面与宿主适配负责执行域和业务输入，[spark-data](00-appworks-plan.md#package-spark-data)提供数据执行基础。工作流首建和 Excel 方案共用分配查询，只按本人已确认的原行、规则和分配复核。 [判断口径](00-appworks-plan.md#从现有包查建设计划)

| 交付项 | 已有功能与源码 | 优先动作 | 缺口或未证条件 | 建设与接收 |
| --- | --- | --- | --- | --- |
| [03-06-08-02-01](#03-06-08-02-01) 定义适用规则 | 已有编码设计保存与引用选择。[design-ops.ts 206](../../src/platform-adapters/resources/structured-config/data-code/design-ops.ts#L206)、[reference-ops.ts 147](../../src/platform-adapters/resources/structured-config/data-code/reference-ops.ts#L147) | 验证复用 | 适用范围、分段、初始化及规则版本要同验 | 按应用和对象查使用规则，历史编号仍指向原版 |
| [03-06-08-02-02](#03-06-08-02-02) 模拟与正式分配 | TestGetCodeString 仅预览。Excel 实际领号回执丢失后，原命令查 Base_CodeAndBusInfo，核原规则、业务行、本人及 UesCode。唯一命中才转待回写，下一次明确保存回写原行。[assignment-resource.ts 71](../../src/platform-adapters/api/platform/resources/structured-config/data-code/assignment-resource.ts#L71)、[assignment-resource.ts 82](../../src/platform-adapters/api/platform/resources/structured-config/data-code/assignment-resource.ts#L82)、[assignment-resource.ts 99](../../src/platform-adapters/api/platform/resources/structured-config/data-code/assignment-resource.ts#L99)、[allocation.ts 40](../../packages/spark-numbering/src/allocation.ts#L40)、[allocation-readback.ts 32](../../src/platform-adapters/resources/structured-config/data-code/allocation-readback.ts#L32)、[creation.ts 139](../../src/platform-adapters/resources/semi-structured/excel-import/catalog/creation.ts#L139) | 验证复用 | 实服需在原空间核表登记和字段可见。无行、遮蔽、换人、重复均保留未决，不再调用 GetCodeString。退役另验。 | 登记人先核原申请，再明确保存到原行。对照无行、重复、换人和字段不可读四类未决状态<br>验证用例　[excel-creation.test.ts 97](../../tests/runtime/page/structured-config/catalog/excel-creation.test.ts#L97) |
| [03-06-08-02-03](#03-06-08-02-03) 关联与退役 | 工作流首建按[业务表和主键 · allocation.ts 101](../../packages/spark-numbering/src/allocation.ts#L101)核规则。Excel 目录按本人、规则和原业务行读取唯一分配，区分已写、只读、可回写。重新打开只回写原编号，不重领。编号设计可查占用，移除已存分段前复查原流水和业务分配，无法归段的历史占用也保留。[allocation.ts 40](../../packages/spark-numbering/src/allocation.ts#L40)、[creation.ts 139](../../src/platform-adapters/resources/semi-structured/excel-import/catalog/creation.ts#L139)、[excel-import-list-page.vue 111](../../src/views/features/data-platform/semi-structured/excel-import/ui/excel-import-list-page.vue#L111)、[design-ops.ts 242](../../src/platform-adapters/resources/structured-config/data-code/design-ops.ts#L242)、[data-code-editor-page.vue 209](../../src/views/features/data-platform/structured-config/data-code/ui/data-code-editor-page.vue#L209) | 验证复用 | 本地范围是已有方案和现有分段移除入口。实服须核两场景的分配表登记、本人权限及并发裁决。整套规则注销、释放号码和清理历史均未开放。 | 按原工作流或方案分别复核规则归属、并发引用与已领未用<br>相关依据　[工作流首建](03-07-06-02-process-instance.md#03-07-06-02-01)<br>验证用例　[excel-creation.test.ts 335](../../tests/runtime/page/structured-config/catalog/excel-creation.test.ts#L335)、[data-code-editor.test.ts 542](../../tests/runtime/page/structured-config/data-code/data-code-editor.test.ts#L542) |

2026-12-21 [第 1252 批](../data-space-retirement-ledger.md#appworks-numbering-catalog-1252)（03-06-08-02-01）。新版通过本人入口读取原应用的编码目录，选择、刷新及重开均为 0 行，方案设计保持禁用。初始化组合待当前人可读的已存规则，历史接口样本不作本次验收依据。

2026-12-21 [第 1251 批](../data-space-retirement-ledger.md#appworks-initialization-combinations-1251)（03-06-08-02-01，本地已验）。[编号包](../../packages/spark-numbering/src/initialization-combinations.ts#L44)按已保存的段序核完整组合。缺列、重复前缀或正式键异常时，[宿主](../../src/platform-adapters/resources/structured-config/data-code/initialization-resource.ts#L60)不据此定位或创建记录。[原次回读](../../src/platform-adapters/resources/structured-config/data-code/initialization-resource.ts#L123)缺项保留待核，补齐后核原键。[跨月新增](../../tests/runtime/page/structured-config/data-code/initialization/workspace.test.ts#L36)的本地样本只提交一次，重开读到同一记录。正式分配及并发仍待编号方确认。

2026-12-21 [第 1250 批](../data-space-retirement-ledger.md#appworks-edit-scope-1250)（03-06-08-02-01，本地已验）。[新增](../../src/platform-adapters/resources/structured-config/data-code/segment-ops.ts#L29)、[示例](../../src/platform-adapters/resources/structured-config/data-code/example-plan.ts#L30)、[保存](../../src/platform-adapters/resources/structured-config/data-code/design-ops.ts#L202)和[初始化](../../packages/spark-numbering/src/initialization-plan.ts#L61)共用[段号约束](../../packages/spark-numbering/src/node-type.ts#L18)。按[字典数值投影](../../packages/spark-numbering/src/node-type.ts#L37)定位唯一可读类型。初始化不代选顺序号串，父编码日期同查段号冲突。[本地验证](../../tests/runtime/page/structured-config/data-code/segment-integrity.test.ts#L8)覆盖局部结果拒绝、纠错保存与刷新回读。正式分配、并发及回执仍待编号方核定。

2026-12-20 [第 1248 批](../data-space-retirement-ledger.md#appworks-domain-packages-1248)（03-06-08-02-01）。独立编号包，统一编码分段、初始化日期和顺序号前驱，实际领号仍走原命令。

2026-12-20 [第 1247 批](../data-space-retirement-ledger.md#appworks-capabilities-1247)（03-06-08-02-01）。编码目录分别核选中的应用与编码身份。读取失败保留禁用和提示，重选后重新读取。模拟编号与正式领号的分配责任不变。

2026-12-21 [第 1269 批](../data-space-retirement-ledger.md#appworks-numbering-records-1269)（03-06-08-02-01，本地已验）。[编号包](../../packages/spark-numbering/src/initialization-records.ts#L50)限定规则、原键和同前缀记录。[初始化投影](../../src/platform-adapters/resources/structured-config/data-code/initialization-projection.ts#L39)先核正式身份再开放编辑。已占用的前缀不能因服务组合显式给空键而转为新增。保存后出现第二条记录时保留待核，纠正后只回读原提交。仍待本人可读规则及服务并发证明。

2026-12-22 [第 1283 批](../data-space-retirement-ledger.md#appworks-delivery-1283)（本地复核）。02、03 保留部分接通。模拟不领号，已派发缺回执不能重领。需原分配查询和对象失败后保留、补偿与退役规则。

2026-12-22 [第 1285 批](../data-space-retirement-ledger.md#appworks-integration-1285)（02、03，本地复核）。Excel 原命令丢回执后按正式分配记录恢复，人工下一次保存写原行。包 29 项、主项目 33 项通过。分配转本地接通，不含规则退役。
2026-12-22 [第 1284 批](../data-space-retirement-ledger.md#appworks-connections-1284)（02、03，本地复核，合并回归通过）。预览与正式分配分别核对，未决不再领。对象保存失败的保留、补偿和退役条件与流程新建合验。

## 验收标准

2026-12-27 [第 1307 批](../data-space-retirement-ledger.md#appworks-handoff-1307)（主仓 main，本地合并验收通过，实服另验）。按计划文件名核原 22 项，限一个合并批。03 本地接通。逐项列明实际接收路径和未核条件。

2026-12-27 [第 1306 批](../data-space-retirement-ledger.md#appworks-handoff-1306)（主仓 main，原编号合并验收通过）。按计划文件名核余下 22 项，限一个合并批。03 流水占用已拦截。逐项列明实际接收路径和未核条件。

2026-12-27 [第 1304 批](../data-space-retirement-ledger.md#appworks-scope-1304)（主仓 main，本地合并验收通过）。按计划文件名核原 23 项，限一个合并批。03 退役条件待证。逐项列明实际接收路径和未核条件。

2026-12-27 [第 1302 批](../data-space-retirement-ledger.md#appworks-local-integration-1302)（03，关联 02，本地子步骤已验）。先纠正正式领码的消息回包，再沿原分配查询核本人、原规则和原行业务键。重复命中、换人或回写失败不重新领码。与审批合验，保留真实分配与退役条件。

2026-12-22 [第 1282 批](../data-space-retirement-ledger.md#appworks-contracts-1282)（本地已验）。02、03。补模拟预览换键迟到反例。设计保存按原视图核回执，移除确认固定原键。正式领码未决不重发，查询合同及失败后的号码处理仍待核定。

第 918 批（03-06-08-02-03，关联与退役）。Excel 方案准备领码后，[显式结束](../../src/platform-adapters/resources/semi-structured/excel-import/catalog/creation.ts#L128)先独立回读原键及方案内容，领码已确认时再核原命令回执。[同键换空间](../../tests/runtime/page/structured-config/catalog/excel-creation.test.ts#L253)拒绝结束，恢复原方案后保留已领号码，不追加领码或写入。[目录提示](../../src/views/features/data-platform/semi-structured/excel-import/ui/script.js#L24)按[本次实际结果](../../tests/runtime/page/structured-config/catalog/formal-topic-pages.test.ts#L492)区分未派发、已领码未确认回写、回写已确认待核对。结束仅关闭本地处理，不能据此退号、解除历史关联或移除规则。编号服务方仍须提供正式账本、未结引用及并发退役裁决，工作流方须核定建行与领码次序。

第 917 批（03-06-08-02-02，模拟与正式分配）。[模拟请求](../../src/platform-adapters/api/platform/resources/structured-config/data-code/tests/example-contract.test.ts#L16)只发示例接口，[空白结果](../../src/platform-adapters/api/platform/resources/structured-config/data-code/example-client.ts#L41)不得清空草稿。[接收结果](../../src/platform-adapters/resources/structured-config/data-code/example-workspace.ts#L41)与[写入示例](../../src/platform-adapters/resources/structured-config/data-code/example-workspace.ts#L54)均复核主定义、分段及类型字典原查询。[同值重查](../../tests/runtime/page/structured-config/data-code/initialization/example.test.ts#L33)后旧结果失效，显式重试可更新示例，不保存设计。[正式分配](../../src/platform-adapters/api/platform/resources/structured-config/data-code/tests/assignment-resource.test.ts#L35)另核同目标并发、丢响应和切域后不重领。服务端模拟零占号及原次查证仍待编号服务方按正式账本核对。

第 916 批（03-06-08-02-01，适用对象引用）。[确认来源](../../src/views/features/data-platform/structured-config/data-code/ui/code-reference-table-dialog.vue#L121)时重新核对打开时的引用，浏览其他来源期间改选主键字段则保留后来编辑，不派发保存。[成组更新](../../src/platform-adapters/resources/structured-config/data-code/reference-ops.ts#L189)让监听器从首次通知即可读取[业务表三字段](../../tests/runtime/page/structured-config/data-code/data-code-editor.test.ts#L313)或[分类五字段](../../tests/runtime/page/structured-config/data-code/data-code-class-rule.test.ts#L180)，[中断回滚](../../tests/runtime/page/structured-config/data-code/source-picker/reference-selection.test.ts#L23)保留无关草稿。仍须由编号服务方提供分租户的规则版本及启停范围，核同对象不同企业的适用规则和历史编号。

两次并发领号，其中一次丢回执，再让一笔业务保存失败，按原请求分别查分配状态及登记结果。

先验本地边界。预览零分配，已发后丢响应时保留原意图且重复操作零新增分配。再由编号服务方提供本次分配的查证依据，分开核未分配、已领未用、已关联。拿到编号后登记失败，不自动重领或作废。

## 异常与恢复

未知只查原分配，已领未保存由业务方按约定处理，不擅自退号、重取或假定共同回滚。

2026-12-27 [第 1312 批](../data-space-retirement-ledger.md#appworks-creation-1312)（主仓 main，合并验收通过）。配合流程首建，编号包核实应用、规则、原表主键与目标字段，独立查询原分配。
