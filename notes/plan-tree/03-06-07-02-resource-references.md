# 03-06-07-02 提供选项和层级引用

[03-06-07 来源与参考数据包](03-06-07-capability-reference-data.md) · [合同与依赖](03-06-07-capability-reference-data.md#责任与前置) · [节点标准](../../docs/architecture/appworks-project-planning/README.md#节点格式)

[工作内容](#工作内容) · [现状与建设计划](#现状与建设计划) · [验收标准](#验收标准)

## 目标与边界

实现正式值引用、层级选择和停用后的历史解释。页面读业务值与展示名，应用保存原引用。

## 责任与前置

**资源目录负责人** 牵头。来源目录及适用版本、有效状态。先按上级合同核对依赖和适用版本。只交付应用明确选用的部分。

## 工作内容

| 编号 | 功能 | 输入 | 办理 | 输出与接收方 | 失败判定 |
| --- | --- | --- | --- | --- | --- |
| 03-06-07-02-01 <a id="03-06-07-02-01"></a> | 发现来源 | 获准目录、应用和目标对象 | 核资源身份、归属、可见范围及版本 | 建设人获得可选正式引用 | 目录可见即取得数据权 |
| 03-06-07-02-02 <a id="03-06-07-02-02"></a> | 维护字典值 | 字典、值键、可用范围 | 核重复、停用和历史解释，显示名与业务值分离 | 消费页按原值显示和筛选 | 同名显示值误作正式键 |
| 03-06-07-02-03 <a id="03-06-07-02-03"></a> | 提供分类维度 | 企业公共或应用私有维度及规则 | 分开维护归属、层级、版本和有效期 | 业务对象保留选中节点与原版 | 按名称自动迁移 |
| 03-06-07-02-04 <a id="03-06-07-02-04"></a> | 核引用变更 | 已有绑定、撤销和未结记录 | 新开和已开实例下次选用分别验证 | 接收人可解释历史和当前限制 | 撤销后仍可新增选用 |

## 交付与接收

实现分工见[当前实现与差距](../../docs/architecture/code-map/README.md#project-p12)。先由本项目验证同名对象、跨应用引用和停用，再由[02-02 应用使用与资源共享](02-02-app-use.md)接收。核对实际调用的版本、输入、结果及下游使用。

### 现状与建设计划

[spark-reference-data](00-appworks-plan.md#package-spark-reference-data)负责物理来源选择及复核、维度定义引用与有效期核验、字典定义与条目的查询、候选校验和分项保存。专题页面与宿主适配负责执行域和业务输入，[spark-data](00-appworks-plan.md#package-spark-data)提供数据执行基础，[spark-ai](00-appworks-plan.md#package-spark-ai)仅参与字典候选的字段筛选。先核来源、归属与版本，再验变更和撤销。不启用目录时已有正式绑定仍能工作。 [判断口径](00-appworks-plan.md#从现有包查建设计划)

| 交付项 | 已有功能与源码 | 优先动作 | 缺口或未证条件 | 建设与接收 |
| --- | --- | --- | --- | --- |
| [03-06-07-02-01](#03-06-07-02-01) 发现来源 | registerTable、getUnregisteredView 和 registerView 已在服务源码。来源预览、登记和跨页核原键已有消费者。[preview-view-ops.ts 208](../../src/platform-adapters/resources/database/catalog/table/preview-view-ops.ts#L208)、[register-view-ops.ts 53](../../src/platform-adapters/resources/database/catalog/table/register-view-ops.ts#L53) | 补齐功能 | 用同库多关系且分处两页的正式目录，联合核条目归属、授权范围和版本。撤权、未读全、换源分开测，不因补登接口重复注册。 | 按正式库、表、视图及来源核键，隐藏或未读全时禁止替代绑定 |
| [03-06-07-02-02](#03-06-07-02-02) 维护字典值 | 定义归属已重查，DictData 分开保存 val、txt、typeid。当前 _Base_DictData 未声明逐值启停和生效时间，不能借用 SysDictData.Status。[workspace.ts 456](../../packages/spark-reference-data/src/dictionary/workspace.ts#L456)、[dictionary-setting.vue 45](../../src/views/features/data-platform/structured-config/data-dictionary/ui/dictionary-setting.vue#L45)、[workspace.ts 238](../../packages/spark-reference-data/src/dictionary/workspace.ts#L238)、[consumer.ts 64](../../packages/spark-reference-data/src/dictionary/consumer.ts#L64) | 验证复用 | 字典方用同一值停用前后的正式行验证新增可选与历史可解释性。宿主按返回状态收窄新选，不能按缺行推断停用。 | 按原字典键查重复、并发引用和未加载条目，消费页核原值与显示名 |
| [03-06-07-02-03](#03-06-07-02-03) 提供分类维度 | 设计、来源选择和规则维护有正式记录。新选、改选或启用时按键核定义编码、状态、版本及两端有效期，可保留草稿刷新候选。规则启用与零派发重试重查事件和固定编码，重试须与原定义键、版本和期间一致。来源引用与目录删除共用原版本、期间比对，删除另核当次许可。企业公共与应用私有归属、历史适用版和写入时点仍待证明。定义和分类新增、改码先按本次编码查完整可读结果。原行换码、他行占用或未查全时保留草稿。维度维护、来源和规则已共用版本校验。定义改版、改期、改码和状态切换前复查原版本、期间、状态。已有映射按当次类型核可读父链及循环。重码、遮蔽或未读全不拼接路径。来源绑定打开时核对集合与父候选，变更集合或启用数据模型绑定前重查原集合。主行和集合回读一致后才交给下游。两类来源映射共用绑定范围和版本检查，首写前核原映射，确认后按原键核未编辑行。事件及协议独立核原绑定、模型或合同、事件编码和版本。协议草稿与每项事实提交前核归属。规则按事件核可用来源，分别核绑定与载荷版本，拒绝模型与合同混用。来源查询后复核同码定义有效期。新增映射不能把无效版本改为 1。仅改明细也先按原键复查父绑定。[binding-editor.ts 498](../../src/platform-adapters/resources/structured-config/dimension-source/binding-editor.ts#L498)、[dimension-source-binding.ts 113](../../packages/spark-reference-data/src/dimension-source-binding.ts#L113)、[dimension-reference.ts 204](../../packages/spark-reference-data/src/dimension-reference.ts#L204)、[binding-editor.ts 302](../../src/platform-adapters/resources/structured-config/dimension-source/binding-editor.ts#L302)、[dimension-source-binding.ts 159](../../packages/spark-reference-data/src/dimension-source-binding.ts#L159)、[source-readback.ts 113](../../src/platform-adapters/resources/structured-config/dimension-source/source-readback.ts#L113)、[commit-policy-editor.ts 474](../../src/platform-adapters/resources/structured-config/dimension-source/commit-policy-editor.ts#L474)、[dimension-mapping.ts 40](../../packages/spark-reference-data/src/dimension-mapping.ts#L40)、[binding-editor.ts 488](../../src/platform-adapters/resources/structured-config/dimension-source/binding-editor.ts#L488)、[dimension-collection.ts 69](../../packages/spark-reference-data/src/dimension-collection.ts#L69)、[binding-editor.ts 468](../../src/platform-adapters/resources/structured-config/dimension-source/binding-editor.ts#L468)、[dimension-dictionary.ts 70](../../packages/spark-reference-data/src/dimension-dictionary.ts#L70)、[dimension-design-page.vue 189](../../src/views/features/data-platform/structured-config/dimension-definition/ui/dimension-design-page.vue#L189)、[dimension-reference.ts 59](../../packages/spark-reference-data/src/dimension-reference.ts#L59)、[dimension-directory.ts 42](../../packages/spark-reference-data/src/dimension-directory.ts#L42)、[dimension-directory.ts 139](../../packages/spark-reference-data/src/dimension-directory.ts#L139)、[model-rules.ts 84](../../src/platform-adapters/resources/structured-config/dimension-source/model-rules.ts#L84)、[dimension-design-page.vue 88](../../src/views/features/data-platform/structured-config/dimension-definition/ui/dimension-design-page.vue#L88)、[dimension-reference.ts 46](../../packages/spark-reference-data/src/dimension-reference.ts#L46)、[dimension-reference.ts 81](../../packages/spark-reference-data/src/dimension-reference.ts#L81)、[binding-editor.ts 479](../../src/platform-adapters/resources/structured-config/dimension-source/binding-editor.ts#L479)、[dimension-rule-editor.vue 317](../../src/views/features/data-platform/structured-config/dimension-definition/ui/dimension-rule-editor.vue#L317)、[use-application-function-dimension-source.ts 452](../../src/views/features/application/application-function-management/ui/use-application-function-dimension-source.ts#L452)、[dimension-reference.ts 151](../../packages/spark-reference-data/src/dimension-reference.ts#L151)、[dimension-rule-editor.vue 280](../../src/views/features/data-platform/structured-config/dimension-definition/ui/dimension-rule-editor.vue#L280) | 核定合同 | 维度方以同名不同键各存一项，重开核所属范围和原版。原引用不可判定时保留并提示，不自动重挂。 | 双方用同名不同键试选，保存后查各自原引用与版本 |
| [03-06-07-02-04](#03-06-07-02-04) 核引用变更 | Excel 选择、成组编辑与派发前重查定义和 AppId，同键换应用也拒绝。历史映射没有原所属版本。维度目录删除先按键或编码查映射、按编码查规则结果，分类查规则和事件。额外筛选、换版改期或状态变更时不派发。跨权限依赖和并发条件仍须服务裁决。[directory-reference-check.ts 41](../../src/platform-adapters/resources/structured-config/dimension-source/directory-reference-check.ts#L41)、[directory-reference-check.ts 99](../../src/platform-adapters/resources/structured-config/dimension-source/directory-reference-check.ts#L99)、[dimension-design-page.vue 399](../../src/views/features/data-platform/structured-config/dimension-definition/ui/dimension-design-page.vue#L399)、[use-application-function-dimension-source.ts 393](../../src/views/features/application/application-function-management/ui/use-application-function-dimension-source.ts#L393)、[application-database-relations-content.vue 380](../../src/views/features/application/application-context/ui/application-database-relations-content.vue#L380)、[field-reference.ts 204](../../src/platform-adapters/resources/semi-structured/excel-import/field-reference.ts#L204) | 核定合同 | 先核旧映射能否取得原版本，再由生产方撤销单项引用。已开页下次选用与新页都要拒绝，既有记录仍能解释原值。 | 生产方解除原引用，消费方分别从已开页和新页重查 |

2026-12-21 [第 1249 批](../data-space-retirement-ledger.md#appworks-dictionary-keys-1249)（03-06-07-02-02，本地已验）。[正式来源](../../src/platform-adapters/data-space/model-source/model-source-reader.ts#L123)与字典维护共用[输出类型及比较规则](../../packages/spark-reference-data/src/dictionary/schema.ts#L66)。新增、编辑、切换类型和 AI 候选按消费值查重，保留原编码。[维护与重开](03-06-02-dictionary.md#验收标准)验证冲突时零派发，修正后按原值提交。

2026-12-20 [第 1248 批](../data-space-retirement-ledger.md#appworks-domain-packages-1248)（03-06-07-02-02）。独立参考数据包，统一字典定义、候选准入、条目和原提交核验，宿主只装配字段来源。

2026-12-20 [第 1247 批](../data-space-retirement-ledger.md#appworks-capabilities-1247)（03-06-07-02-02）。数据字典的设计及条目维护消费目录单选结果。选中键不可读时显示错误，不从名称或首行推断字典。

2026-12-21 [第 1266 批](../data-space-retirement-ledger.md#appworks-dictionary-origin-1266)（03-06-07-02-02，本地已验）。字典维护与 AI 候选共用原定义查询校验。新增、排序、单改名称及扩展字段不得沿用被替换的定义。确认后换应用只核原次，显式重读后重新维护。部分结果不用于判定编码唯一。

2026-12-22 [第 1279 批](../data-space-retirement-ledger.md#appworks-physical-sources-1279)（03-06-07-02-01、04，本地已验）。[参考数据包](../../packages/spark-reference-data/src/physical-source.ts#L206)核目录中选用的应用、库关系和表键，换表复核全部列和原类型，引用只比较所选输出。已存物理引用不补造应用关系。目录跨页稳定键及并发撤销仍待服务方证明。

2026-12-22 [第 1278 批](../data-space-retirement-ledger.md#appworks-dictionary-consumers-1278)（03-06-07-02-02、04，本地已验）。[字典包](../../packages/spark-reference-data/src/dictionary/consumer.ts#L37)重读当前命名选项，按原定义键和所选输出复核引用。蓝图与 Excel 已接收。版本、历史解释、并发及撤销强制仍须服务确认。

2026-12-22 [第 1283 批](../data-space-retirement-ledger.md#appworks-delivery-1283)（本地复核）。01 至 04 保留部分接通。已核跨页归属、重复值及原键、维度选用和撤销重开。正式目录版本、单值停用后的历史解释、维度归属及既有引用撤销未证。整字典删除与单个值的停用分开验。

2026-12-22 [第 1285 批](../data-space-retirement-ledger.md#appworks-integration-1285)（01、02、03、04，本地复核）。补回表和视图登记、未登记视图发现及视图读写声明。保留前批字典归属核验，标明停用与撤销补验方式。
2026-12-22 [第 1284 批](../data-space-retirement-ledger.md#appworks-connections-1284)（01、02、03、04，本地复核，合并回归通过）。Excel 字典映射补所属应用核对。原键同名换归属曾进入保存，现拒绝并保留修改。目录跨页、逐值停用、维度归属及跨次撤销仍需服务证明。

2026-12-23 [第 1297 批](../data-space-retirement-ledger.md#appworks-rule-source-1297)（03-06-07-02-03，本地已验）。按原键重查与按事件择有效来源共用版本和身份。[dimension-source-binding.ts 113](../../packages/spark-reference-data/src/dimension-source-binding.ts#L113)、[dimension-reference.ts 204](../../packages/spark-reference-data/src/dimension-reference.ts#L204)核来源与定义当前期间。[dimension-source-binding-editor.test.ts 1013](../../tests/runtime/application/dimension/dimension-source-binding-editor.test.ts#L1013)核主行变化时不写。归属和历史版本待实服证明。

2026-12-23 [第 1296 批](../data-space-retirement-ledger.md#appworks-source-handoff-1296)（03-06-07-02-03，本地已验）。原应用、节点与空间下核绑定、事件、载荷、模型或合同。[dimension-source-binding.ts 159](../../packages/spark-reference-data/src/dimension-source-binding.ts#L159)、[dimension-source-binding.test.ts 36](../../packages/spark-reference-data/src/tests/dimension-source-binding.test.ts#L36)。版本转换不允许舍入。写前逐项核策略和事实键，已确认的原提交只读恢复。归属和真实投影另验。

2026-12-23 [第 1295 批](../data-space-retirement-ledger.md#appworks-source-mapping-1295)（03-06-07-02-03，本地已验）。来源集合与映射共用同一绑定的范围和读取检查。[dimension-mapping.ts 40](../../packages/spark-reference-data/src/dimension-mapping.ts#L40) 逐行核来源字段、目标和版本，[dimension-source-binding-editor.test.ts 922](../../tests/runtime/application/dimension/dimension-source-binding-editor.test.ts#L922) 核跨页变化。归属及正式生效另验。

2026-12-23 [第 1294 批](../data-space-retirement-ledger.md#appworks-source-collections-1294)（03-06-07-02-03，本地已验）。集合与字典共用父链遍历，各核自身范围。[dimension-collection.ts 56](../../packages/spark-reference-data/src/dimension-collection.ts#L56)、[dimension-collection.test.ts 27](../../packages/spark-reference-data/src/tests/dimension-collection.test.ts#L27)。按绑定核正式明细和父候选，未据此推定企业公共或应用私有归属。

2026-12-23 [第 1293 批](../data-space-retirement-ledger.md#appworks-dictionary-hierarchy-1293)（03-06-07-02-03，本地已验）。参考数据包检查同一类型的完整可读结果。首个循环可在选择明细前提示，不改写服务顺序。[dimension-dictionary.ts 36](../../packages/spark-reference-data/src/dimension-dictionary.ts#L36)、[dimension-dictionary.test.ts 67](../../packages/spark-reference-data/src/tests/dimension-dictionary.test.ts#L67)。应用范围已有服务逻辑，仍需核目标表适用条件和归属输出。

2026-12-23 [第 1292 批](../data-space-retirement-ledger.md#appworks-definition-version-1292)（03-06-07-02-03，本地已验）。定义维护先验版本和期间，再核原行未换版、改期或变更状态。等价启用状态按宿主解释。[dimension-reference.ts 59](../../packages/spark-reference-data/src/dimension-reference.ts#L59)、[dimension-directory.ts 42](../../packages/spark-reference-data/src/dimension-directory.ts#L42)。历史适用版和写入时的并发条件仍待验证。

2026-12-23 [第 1291 批](../data-space-retirement-ledger.md#appworks-directory-save-1291)（03-06-07-02-03，本地已验）。已按原键、拟用码和已读同码写法重查。范围变化、未读全、不可读和同批冲突零派发。[dimension-directory.ts 139](../../packages/spark-reference-data/src/dimension-directory.ts#L139)、[dimension-directory.test.ts 79](../../packages/spark-reference-data/src/tests/dimension-directory.test.ts#L79)。历史版本和写入时的裁决仍待验证。

2026-12-23 [第 1290 批](../data-space-retirement-ledger.md#appworks-directory-check-1290)（03-06-07-02-03、04，本地已验）。参考数据包统一原版本和期间比较。目录删除验证已有引用查询的范围，换版、改期或条件被收窄时不暂存。[dimension-reference.ts 46](../../packages/spark-reference-data/src/dimension-reference.ts#L46)、[directory-reference-check.ts 41](../../src/platform-adapters/resources/structured-config/dimension-source/directory-reference-check.ts#L41)。保留历史适用和撤销验证。

2026-12-23 [第 1289 批](../data-space-retirement-ledger.md#appworks-rule-activation-1289)（03-06-07-02-03，本地已验）。固定编码去重后用独立命名视图查询，不改目录选择。原次重试核定义键、版本和期间，未知回执不重派。[dimension-reference.ts 151](../../packages/spark-reference-data/src/dimension-reference.ts#L151)、[dimension-rule-editor.test.ts 817](../../tests/runtime/application/dimension/dimension-rule-editor.test.ts#L817)。仍须服务核实际归属与历史版本。
2026-12-22 [第 1288 批](../data-space-retirement-ledger.md#appworks-dimension-validity-1288)（03-06-07-02-03，本地已验）。参考数据包复核原候选行、版本与期间，模型及台账核完后再按原键查。原草稿可刷新和重新确认。[dimension-validity.test.ts 78](../../packages/spark-reference-data/src/tests/dimension-validity.test.ts#L78)、[application-function-page-entry.dimension-and-delivery.test.ts 234](../../tests/app/features/application/application-function-management/application-function-page-entry.dimension-and-delivery.test.ts#L234)。原历史归属不作推断。

## 验收标准

2026-12-22 [第 1282 批](../data-space-retirement-ledger.md#appworks-contracts-1282)（本地已验）。02、03。字典改名拒绝同数删除分项，维度来源等待绑定期间复查原空间和原模型。仍缺整组引用、维度归属、正式原版和有效期。

2026-12-22 [第 1281 批](../data-space-retirement-ledger.md#appworks-joins-1281)（本地联验）。01、04。[参考数据包](../../packages/spark-reference-data/src/physical-source.ts#L238)从完整可读的应用库关联结果保留本次关系与应用键，不替旧引用选应用。[选用和保存](../../tests/runtime/page/semi-structured/excel-import/excel-import-field-reference.test.ts#L49)均重读，同名同库仅剩新关系时拒绝。新实例按当时可读关系独立解析，不将本次关系记录写回历史定义。服务端撤销、跨页稳定键与版本仍待目录方复验。

第 913 批（03-06-07-02-04，数据库关联变更）。[原关系精确回读](../../src/views/features/application/application-context/ui/application-database-relations-content.vue#L276)与[原应用完整目录](../../src/views/features/application/application-manager/model/application-database-selection.ts#L75)共同核对。解除后原关系仍在、新增被同库另一关系替代或目录不全时隐藏未核目录，保留原视图和原应用的已确认目标。[页面回归](../../tests/runtime/application/application-manager/application-database-picker.test.ts#L349)覆盖只读重试及管理弹窗换应用再返回，写入保持一次。应用关联的解除回执仅证明该关系，跨应用共享撤销、原业务引用历史范围和新旧实例的服务拒绝仍待正式验证。

第 912 批（03-06-07-02-03，来源绑定启用）。按[原候选查询行](../../packages/spark-reference-data/src/dimension-reference.ts#L93)与独立查询比对定义键、编码、启用状态和定义版本。[草稿复核](../../src/platform-adapters/resources/structured-config/dimension-source/binding-editor.ts#L460)覆盖子集合、台账检查及保存前。[同名同码另一键与原键升级](../../tests/runtime/application/dimension/dimension-source-binding-editor.test.ts#L546)须保留草稿，刷新候选后重验，映射版本独立保留。[检查中替换查询](../../tests/runtime/application/dimension/dimension-source-binding-editor.test.ts#L563)拒绝派发。此处只比较当前编辑会话的可读定义，历史适用版、公共与私有归属、正式指针及并发写入条件待服务方提供。

第 911 批（03-06-07-02-02，字典消费排序）。[八个蓝图候选视图](../../config/pages/data-platform/data-dictionary/pagedata.json#L18)按[维护顺序](../../packages/spark-reference-data/src/dictionary/workspace.ts#L88)查询，显式投影 ordIdx，同序按 rowid 升序，保留 typeid 过滤、val 和 txt。[独立消费实例](../../tests/app/dev/blueprint/navigation-dictionary-options.test.ts#L31)用数据层查询与本地服务夹具复核乱序、同序同名不同码及文本零。服务方仍须确认排序字段可读、有效期和停用规则，以维护后独立重开核新选与历史解释。

第 910 批（03-06-07-02-01，物理登记）。[逐项登记](../../src/platform-adapters/resources/database/dataset-extensions.ts#L184)仅派发一次。原命令证明分别关联[表](../../src/platform-adapters/resources/database/dataset-extensions.ts#L441)和[视图](../../src/platform-adapters/resources/database/dataset-extensions.ts#L496)的精确回执，已获回执但目录回读失败可按原对象重读。[超时或异常响应](../../tests/runtime/page/database/catalog/table-view-ops.test.ts#L151)保留待核，[同名竞争登记](../../tests/runtime/page/database/catalog/table-view-ops.test.ts#L164)不能补签。[页面](../../tests/runtime/page/database/catalog/table-and-view-page.catalog-and-dialogs.test.ts#L809)分别验证丢回执后连续核验不关闭、不重发，以及已有回执后继续回读。原次终态、服务生成的对象键与实际物理效果仍待服务方确认。

第 909 批（03-06-07-02-01，目录身份和字段）。[选中库与对象](../../src/platform-adapters/resources/database/catalog/table/preview-view-ops.ts#L105)核本次查询、库名下唯一对象、适用 schema 和当前选择。已装配目录时，[错库、错表、缺键、隐藏、未读全及别名冲突](../../tests/runtime/page/database/catalog/preview-view-ops.test.ts#L335)停止预览。[字段投影](../../src/platform-adapters/resources/database/catalog/table/preview-view-ops.ts#L86)供表头和请求共用，显式选列只接纳[输出名](../../tests/runtime/page/database/catalog/preview-view-ops.test.ts#L352)。[同键重查](../../tests/runtime/page/database/catalog/preview-view-ops.test.ts#L365)拒收旧结果，[视图切换](../../tests/runtime/page/database/catalog/preview-view-ops.test.ts#L382)在发送前复核。未装配目录的独立只读命令和完整空字段目录保留既有查询语义，不作为绑定依据。

第 908 批（03-06-07-02-01，发现来源）。物理表和视图按[请求页与总数](../../src/platform-adapters/resources/database/catalog/table/preview-view-ops.ts#L393)核应返行数，矛盾回包不发布行或列，越页空结果保留服务总数。[定位](../../src/platform-adapters/resources/database/catalog/table/preview-view-ops.ts#L173)只在完整非空结果内使用已输出、有效且唯一的来源键。[跨页同键](../../tests/runtime/page/database/catalog/preview/preview-binding.test.ts#L294)保留只读值和服务声明，不生成可操作行键，不为判重追加查询。[内部字段和不安全数字](../../tests/runtime/page/database/catalog/preview/preview-binding.test.ts#L344)不作键，保留合法数字零。实体绑定、共享及生产授权仍由各自合同证明。

在 A、B 分别提供同名不同源的选项，核两个应用取得原引用、实际保存值及停用后历史显示。另验不启用此包时正式绑定仍可读。

## 异常与恢复

来源不确定时停止新增选用，按原正式引用核历史。缺此包不阻断基本数据装配。
