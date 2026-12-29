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
| [03-06-07-02-01](#03-06-07-02-01) 发现来源 | 选表核正式库、登记、字段及原类型。视图用 BaseViewList.version 显示并核当前版，选择、重开和保存期间同键换版都拒绝。新批登记前按原库和所选名称查正式目录，已有登记返回原键，重开后总共只发一次注册。[physical-source.ts 230](../../packages/spark-reference-data/src/physical-source.ts#L230)、[physical-source.ts 251](../../packages/spark-reference-data/src/physical-source.ts#L251)、[use-table-and-view-register.ts 126](../../src/views/features/data-platform/database-management/table-and-view/ui/use-table-and-view-register.ts#L126)、[table-and-view-page.catalog-and-dialogs.test.ts 951](../../tests/runtime/page/database/catalog/table-and-view-page.catalog-and-dialogs.test.ts#L951)、[excel-import-field-reference.test.ts 396](../../tests/runtime/page/semi-structured/excel-import/excel-import-field-reference.test.ts#L396) | 验证复用 | 本地验收限当前目录发现与使用。未标版返回空值，物理表另按正式登记和字段复核。实服核可见范围、并发登记及版本列输出，未宣称能还原旧引用版本。 | 按正式库、表、视图及来源核键，隐藏或未读全时禁止替代绑定 |
| [03-06-07-02-02](#03-06-07-02-02) 维护字典值 | 同批改选多项时，首项拒读仍检查后续来源，保留其余有效候选。定义未读全时所有依赖字段都标为未读全，不能推断停用。同一类型下的文本按正式编码规则查重，原生数字和文本仍按各自原值选择。新增、改码和转换类型在提交前按原应用、定义与条目重查，按目标类型查重。冲突保留草稿，允许互换编码。导航、桌面与宿主八处选值固定业务行、字段、类型、条目键、原生值和名称。同批按原键查一次定义，保留跨应用归属与原编码标记。定义不可用时拒绝新选，读全为空和不可用分开。改处理方式先查候选，改属性名保留原方式。同一提交逐字段呈现同值换键、改名、改码与不可见。[choice-draft.ts 34](../../packages/spark-reference-data/src/dictionary/choice-draft.ts#L34)、[consumer.ts 417](../../packages/spark-reference-data/src/dictionary/consumer.ts#L417)、[use-blueprint-nav-host.ts 243](../../src/views/features/application/application-function-management/ui/blueprint-navigation/use-blueprint-nav-host.ts#L243)、[application-function-page.vue 133](../../src/views/features/application/application-function-management/ui/application-function-page.vue#L133)、[application-function-page-entry.dimension-and-delivery.test.ts 839](../../tests/app/features/application/application-function-management/application-function-page-entry.dimension-and-delivery.test.ts#L839)、[consumer.test.ts 248](../../packages/spark-reference-data/src/tests/consumer.test.ts#L248)、[consumer.ts 390](../../packages/spark-reference-data/src/dictionary/consumer.ts#L390)、[dev-state-workspace-runtime.ts 129](../../src/views/features/application/application-function-management/ui/blueprint-state/dev-state-workspace-runtime.ts#L129)、[blueprint-navigation-config.vue 29](../../src/views/features/application/application-function-management/ui/blueprint-navigation/blueprint-navigation-config.vue#L29)、[blueprint-nav-host-dialog.vue 37](../../src/views/features/application/application-function-management/ui/blueprint-navigation/blueprint-nav-host-dialog.vue#L37)、[application-function-page-entry.dimension-and-delivery.test.ts 697](../../tests/app/features/application/application-function-management/application-function-page-entry.dimension-and-delivery.test.ts#L697)、[application-function-page-entry.dimension-and-delivery.test.ts 459](../../tests/app/features/application/application-function-management/application-function-page-entry.dimension-and-delivery.test.ts#L459)、[workspace.ts 405](../../packages/spark-reference-data/src/dictionary/workspace.ts#L405)、[workspace-numeric-codes.test.ts 96](../../tests/runtime/page/dictionary/workspace-numeric-codes.test.ts#L96)、[application-function-page-entry.dimension-and-delivery.test.ts 1012](../../tests/app/features/application/application-function-management/application-function-page-entry.dimension-and-delivery.test.ts#L1012)、[application-function-page-entry.dimension-and-delivery.test.ts 968](../../tests/app/features/application/application-function-management/application-function-page-entry.dimension-and-delivery.test.ts#L968)、[consumer.ts 70](../../packages/spark-reference-data/src/dictionary/consumer.ts#L70)、[consumer.ts 118](../../packages/spark-reference-data/src/dictionary/consumer.ts#L118)、[application-function-page-entry.dimension-and-delivery.test.ts 947](../../tests/app/features/application/application-function-management/application-function-page-entry.dimension-and-delivery.test.ts#L947)、[consumer.test.ts 107](../../packages/spark-reference-data/src/tests/consumer.test.ts#L107)、[consumer.ts 236](../../packages/spark-reference-data/src/dictionary/consumer.ts#L236)、[consumer.ts 292](../../packages/spark-reference-data/src/dictionary/consumer.ts#L292)、[consumer.ts 440](../../packages/spark-reference-data/src/dictionary/consumer.ts#L440) | 验证复用 | 实服 _Base_DictType 输出逻辑删除标记。_Base_DictData 物理表有 22 列，正式模型 21 个字段仅 13 个输出，条目删除标记未输出，未见独立停用列。SysDictData.Status 属于另一张表。须由字典责任方核原类型的停用依据，分别验明确停用、删除和本人不可见。 | 按原字典键查重复、并发引用和未加载条目，消费页核原值与显示名 |
| [03-06-07-02-03](#03-06-07-02-03) 提供分类维度 | 按原映射核定义，规则启用前后按原账套、事件、规则和全部结果键复查。原应用、节点及来源版本须仍有匹配，固定编码核定义键、版本和有效期。已确认的提交只复读。独立重开可核对本次定义与版本，动态取码保留字段表达式。[dimension-reference.ts 81](../../packages/spark-reference-data/src/dimension-reference.ts#L81)、[binding-editor.ts 198](../../src/platform-adapters/resources/structured-config/dimension-source/binding-editor.ts#L198)、[binding-readback.ts 70](../../src/platform-adapters/resources/structured-config/dimension-source/binding-readback.ts#L70)、[dimension-source-binding-editor.test.ts 1008](../../tests/runtime/application/dimension/dimension-source-binding-editor.test.ts#L1008)、[dimension-rule-activation.ts 181](../../packages/spark-reference-data/src/dimension-rule-activation.ts#L181)、[dimension-rule-editor.vue 340](../../src/views/features/data-platform/structured-config/dimension-definition/ui/dimension-rule-editor.vue#L340)、[dimension-rule-editor.test.ts 1028](../../tests/runtime/application/dimension/dimension-rule-editor.test.ts#L1028) | 核定合同 | 须从原业务行取得企业公共或应用私有归属、节点键和当时版本。binding_version 是绑定版本。按同名异键和跨有效期新开重查。 | 双方用同名不同键试选，保存后查各自原引用与版本 |
| [03-06-07-02-04](#03-06-07-02-04) 核引用变更 | 一笔保存同时遇到拒读和撤回时，按原行及字段区分未读全与不可见。写前保留草稿，写后逐项提示，保留原回执直到重读完整，不重复提交。原次复核遇到新重码时只撤下该来源，原行保留，修复后按原凭据再查。Excel 引用和维度绑定复查原版本。规则回读能识别同码换键、跨应用改挂、事件替换及未修改的结果被改动。字典按原行和字段核选值，同一视图只查一次。编辑、提交和回读区分定义变化、定义不可用和单项变化。Excel 选用、重开和保存前均检查原定义可用性。撤回、换键、拒读或未读全时，导航、桌面和宿主收回原查询的候选，保留草稿及其他来源。迟回不清新查询，保存已确认后只重读。新实例按当次可见范围重新选用。[dimension-reference.ts 81](../../packages/spark-reference-data/src/dimension-reference.ts#L81)、[binding-readback.ts 70](../../src/platform-adapters/resources/structured-config/dimension-source/binding-readback.ts#L70)、[blueprint-node-save.ts 152](../../src/views/features/application/application-function-management/ui/blueprint-navigation/blueprint-node-save.ts#L152)、[blueprint-nav-host-dialog.vue 42](../../src/views/features/application/application-function-management/ui/blueprint-navigation/blueprint-nav-host-dialog.vue#L42)、[stored-reference.ts 90](../../src/platform-adapters/resources/semi-structured/excel-import/stored-reference.ts#L90)、[field-reference.ts 215](../../src/platform-adapters/resources/semi-structured/excel-import/field-reference.ts#L215)、[blueprint-workspace-save.ts 405](../../src/platform-adapters/project/blueprint-workspace/blueprint-workspace-save.ts#L405)、[blueprint-workspace-save.ts 344](../../src/platform-adapters/project/blueprint-workspace/blueprint-workspace-save.ts#L344)、[application-function-page-entry.dimension-and-delivery.test.ts 870](../../tests/app/features/application/application-function-management/application-function-page-entry.dimension-and-delivery.test.ts#L870)、[application-function-page-entry.dimension-and-delivery.test.ts 993](../../tests/app/features/application/application-function-management/application-function-page-entry.dimension-and-delivery.test.ts#L993)、[use-blueprint-nav-host.ts 227](../../src/views/features/application/application-function-management/ui/blueprint-navigation/use-blueprint-nav-host.ts#L227)、[blueprint-desktop-dialog.vue 25](../../src/views/features/application/application-function-management/ui/blueprint-navigation/blueprint-desktop-dialog.vue#L25)、[application-function-page-entry.dimension-and-delivery.test.ts 392](../../tests/app/features/application/application-function-management/application-function-page-entry.dimension-and-delivery.test.ts#L392)、[application-function-page-entry.dimension-and-delivery.test.ts 510](../../tests/app/features/application/application-function-management/application-function-page-entry.dimension-and-delivery.test.ts#L510)、[navigation-dictionary-options.test.ts 65](../../tests/app/dev/blueprint/navigation-dictionary-options.test.ts#L65)、[consumer.ts 251](../../packages/spark-reference-data/src/dictionary/consumer.ts#L251)、[blueprint-node-save.ts 54](../../src/views/features/application/application-function-management/ui/blueprint-navigation/blueprint-node-save.ts#L54)、[application-function-page-entry.dimension-and-delivery.test.ts 1012](../../tests/app/features/application/application-function-management/application-function-page-entry.dimension-and-delivery.test.ts#L1012)、[dimension-source-binding.ts 99](../../packages/spark-reference-data/src/dimension-source-binding.ts#L99)、[dimension-rule-activation.ts 268](../../packages/spark-reference-data/src/dimension-rule-activation.ts#L268)、[dimension-rule-editor.test.ts 953](../../tests/runtime/application/dimension/dimension-rule-editor.test.ts#L953)、[consumer.ts 214](../../packages/spark-reference-data/src/dictionary/consumer.ts#L214)、[use-blueprint-navigation.ts 47](../../src/views/features/application/application-function-management/ui/blueprint-navigation/use-blueprint-navigation.ts#L47)、[application-function-page-entry.dimension-and-delivery.test.ts 908](../../tests/app/features/application/application-function-management/application-function-page-entry.dimension-and-delivery.test.ts#L908)、[excel-import-formal-editor.reference-selector.test.ts 213](../../tests/runtime/page/semi-structured/excel-import/excel-import-formal-editor.reference-selector.test.ts#L213)、[stored-reference.ts 66](../../src/platform-adapters/resources/semi-structured/excel-import/stored-reference.ts#L66)、[consumer.ts 62](../../packages/spark-reference-data/src/dictionary/consumer.ts#L62)、[consumer.test.ts 301](../../packages/spark-reference-data/src/tests/consumer.test.ts#L301)、[application-function-page-entry.dimension-and-delivery.test.ts 947](../../tests/app/features/application/application-function-management/application-function-page-entry.dimension-and-delivery.test.ts#L947)、[application-function-page-entry.dimension-and-delivery.test.ts 1037](../../tests/app/features/application/application-function-management/application-function-page-entry.dimension-and-delivery.test.ts#L1037)、[application-function-page-entry.dimension-and-delivery.test.ts 1072](../../tests/app/features/application/application-function-management/application-function-page-entry.dimension-and-delivery.test.ts#L1072)、[blueprint-node-save.ts 156](../../src/views/features/application/application-function-management/ui/blueprint-navigation/blueprint-node-save.ts#L156)、[blueprint-workspace-save.ts 101](../../src/platform-adapters/project/blueprint-workspace/blueprint-workspace-save.ts#L101)、[use-application-function-page.ts 829](../../src/views/features/application/application-function-management/ui/use-application-function-page.ts#L829) | 核定合同 | 仍须按业务发生时的原引用和版本核撤销范围。由引用责任方核不可见依赖和正式撤销记录，在旧实例下次操作和新实例分别验撤销。不能按可见空集删除。 | 生产方解除原引用，消费方分别从已开页和新页重查 |

2026-12-30 [第 1350 批](../data-space-retirement-ledger.md#appworks-dictionary-1350)（工作包 02、06，03-06-07-02-02、04，一个合并批，本地验证通过）。字典公共包按来源复核。首项拒读仍检查其余来源，写前保留草稿，写后分项说明。原回执只重读。改稿或切域即停。已核多字段同时变化时的页面行为和只读恢复。单条业务停用与正式撤销记录待核。维度最后研究。

2026-12-29 [第 1346 批](../data-space-retirement-ledger.md#appworks-reference-1346)（03-06-07-02-02、04，本地合并验收通过）。在原查询、提交及只读恢复中识别文本编码冲突。只撤下当次来源，保留业务原值。单条业务停用及撤销记录待核。维度方案留到其他事项之后研究。

2026-12-21 [第 1249 批](../data-space-retirement-ledger.md#appworks-dictionary-keys-1249)（03-06-07-02-02，本地已验）。[正式来源](../../src/platform-adapters/data-space/model-source/model-source-reader.ts#L123)与字典维护共用[输出类型及比较规则](../../packages/spark-reference-data/src/dictionary/schema.ts#L66)。新增、编辑、切换类型和 AI 候选按消费值查重，保留原编码。[维护与重开](03-06-02-dictionary.md#验收标准)验证冲突时零派发，修正后按原值提交。

2026-12-20 [第 1248 批](../data-space-retirement-ledger.md#appworks-domain-packages-1248)（03-06-07-02-02）。独立参考数据包，统一字典定义、候选准入、条目和原提交核验，宿主只装配字段来源。

2026-12-20 [第 1247 批](../data-space-retirement-ledger.md#appworks-capabilities-1247)（03-06-07-02-02）。数据字典的设计及条目维护消费目录单选结果。选中键不可读时显示错误，不从名称或首行推断字典。

2026-12-21 [第 1266 批](../data-space-retirement-ledger.md#appworks-dictionary-origin-1266)（03-06-07-02-02，本地已验）。字典维护与 AI 候选共用原定义查询校验。新增、排序、单改名称及扩展字段不得沿用被替换的定义。确认后换应用只核原次，显式重读后重新维护。部分结果不用于判定编码唯一。

2026-12-22 [第 1279 批](../data-space-retirement-ledger.md#appworks-physical-sources-1279)（03-06-07-02-01、04，本地已验）。[参考数据包](../../packages/spark-reference-data/src/physical-source.ts#L206)核目录中选用的应用、库关系和表键，换表复核全部列和原类型，引用只比较所选输出。已存物理引用不补造应用关系。目录跨页稳定键及并发撤销仍待服务方证明。

2026-12-22 [第 1278 批](../data-space-retirement-ledger.md#appworks-dictionary-consumers-1278)（03-06-07-02-02、04，本地已验）。[字典包](../../packages/spark-reference-data/src/dictionary/consumer.ts#L100)重读当前命名选项，按原定义键和所选输出复核引用。蓝图与 Excel 已接收。版本、历史解释、并发及撤销强制仍须服务确认。

2026-12-22 [第 1283 批](../data-space-retirement-ledger.md#appworks-delivery-1283)（本地复核）。01 至 04 保留部分接通。已核跨页归属、重复值及原键、维度选用和撤销重开。正式目录版本、单值停用后的历史解释、维度归属及既有引用撤销未证。整字典删除与单个值的停用分开验。

2026-12-22 [第 1285 批](../data-space-retirement-ledger.md#appworks-integration-1285)（01、02、03、04，本地复核）。补回表和视图登记、未登记视图发现及视图读写声明。保留前批字典归属核验，标明停用与撤销补验方式。
2026-12-22 [第 1284 批](../data-space-retirement-ledger.md#appworks-connections-1284)（01、02、03、04，本地复核，合并回归通过）。Excel 字典映射补所属应用核对。原键同名换归属曾进入保存，现拒绝并保留修改。目录跨页、逐值停用、维度归属及跨次撤销仍需服务证明。

2026-12-23 [第 1297 批](../data-space-retirement-ledger.md#appworks-rule-source-1297)（03-06-07-02-03，本地已验）。按原键重查与按事件择有效来源共用版本和身份。[dimension-source-binding.ts 128](../../packages/spark-reference-data/src/dimension-source-binding.ts#L128)、[dimension-reference.ts 204](../../packages/spark-reference-data/src/dimension-reference.ts#L204)核来源与定义当前期间。[dimension-source-binding-editor.test.ts 1013](../../tests/runtime/application/dimension/dimension-source-binding-editor.test.ts#L1013)核主行变化时不写。归属和历史版本待实服证明。

2026-12-23 [第 1296 批](../data-space-retirement-ledger.md#appworks-source-handoff-1296)（03-06-07-02-03，本地已验）。原应用、节点与空间下核绑定、事件、载荷、模型或合同。[dimension-source-binding.ts 188](../../packages/spark-reference-data/src/dimension-source-binding.ts#L188)、[dimension-source-binding.test.ts 36](../../packages/spark-reference-data/src/tests/dimension-source-binding.test.ts#L36)。版本转换不允许舍入。写前逐项核策略和事实键，已确认的原提交只读恢复。归属和真实投影另验。

2026-12-23 [第 1295 批](../data-space-retirement-ledger.md#appworks-source-mapping-1295)（03-06-07-02-03，本地已验）。来源集合与映射共用同一绑定的范围和读取检查。[dimension-mapping.ts 40](../../packages/spark-reference-data/src/dimension-mapping.ts#L40) 逐行核来源字段、目标和版本，[dimension-source-binding-editor.test.ts 922](../../tests/runtime/application/dimension/dimension-source-binding-editor.test.ts#L922) 核跨页变化。归属及正式生效另验。

2026-12-23 [第 1294 批](../data-space-retirement-ledger.md#appworks-source-collections-1294)（03-06-07-02-03，本地已验）。集合与字典共用父链遍历，各核自身范围。[dimension-collection.ts 56](../../packages/spark-reference-data/src/dimension-collection.ts#L56)、[dimension-collection.test.ts 27](../../packages/spark-reference-data/src/tests/dimension-collection.test.ts#L27)。按绑定核正式明细和父候选，未据此推定企业公共或应用私有归属。

2026-12-23 [第 1293 批](../data-space-retirement-ledger.md#appworks-dictionary-hierarchy-1293)（03-06-07-02-03，本地已验）。参考数据包检查同一类型的完整可读结果。首个循环可在选择明细前提示，不改写服务顺序。[dimension-dictionary.ts 36](../../packages/spark-reference-data/src/dimension-dictionary.ts#L36)、[dimension-dictionary.test.ts 67](../../packages/spark-reference-data/src/tests/dimension-dictionary.test.ts#L67)。应用范围已有服务逻辑，仍需核目标表适用条件和归属输出。

2026-12-23 [第 1292 批](../data-space-retirement-ledger.md#appworks-definition-version-1292)（03-06-07-02-03，本地已验）。定义维护先验版本和期间，再核原行未换版、改期或变更状态。等价启用状态按宿主解释。[dimension-reference.ts 59](../../packages/spark-reference-data/src/dimension-reference.ts#L59)、[dimension-directory.ts 42](../../packages/spark-reference-data/src/dimension-directory.ts#L42)。历史适用版和写入时的并发条件仍待验证。

2026-12-23 [第 1291 批](../data-space-retirement-ledger.md#appworks-directory-save-1291)（03-06-07-02-03，本地已验）。已按原键、拟用码和已读同码写法重查。范围变化、未读全、不可读和同批冲突零派发。[dimension-directory.ts 139](../../packages/spark-reference-data/src/dimension-directory.ts#L139)、[dimension-directory.test.ts 79](../../packages/spark-reference-data/src/tests/dimension-directory.test.ts#L79)。历史版本和写入时的裁决仍待验证。

2026-12-23 [第 1290 批](../data-space-retirement-ledger.md#appworks-directory-check-1290)（03-06-07-02-03、04，本地已验）。参考数据包统一原版本和期间比较。目录删除验证已有引用查询的范围，换版、改期或条件被收窄时不暂存。[dimension-reference.ts 46](../../packages/spark-reference-data/src/dimension-reference.ts#L46)、[directory-reference-check.ts 41](../../src/platform-adapters/resources/structured-config/dimension-source/directory-reference-check.ts#L41)。保留历史适用和撤销验证。

2026-12-23 [第 1289 批](../data-space-retirement-ledger.md#appworks-rule-activation-1289)（03-06-07-02-03，本地已验）。固定编码去重后用独立命名视图查询，不改目录选择。原次重试核定义键、版本和期间，未知回执不重派。[dimension-reference.ts 151](../../packages/spark-reference-data/src/dimension-reference.ts#L151)、[dimension-rule-editor.test.ts 821](../../tests/runtime/application/dimension/dimension-rule-editor.test.ts#L821)。仍须服务核实际归属与历史版本。
2026-12-22 [第 1288 批](../data-space-retirement-ledger.md#appworks-dimension-validity-1288)（03-06-07-02-03，本地已验）。参考数据包复核原候选行、版本与期间，模型及台账核完后再按原键查。原草稿可刷新和重新确认。[dimension-validity.test.ts 78](../../packages/spark-reference-data/src/tests/dimension-validity.test.ts#L78)、[application-function-page-entry.dimension-and-delivery.test.ts 234](../../tests/app/features/application/application-function-management/application-function-page-entry.dimension-and-delivery.test.ts#L234)。原历史归属不作推断。

## 验收标准

2026-12-29 [第 1343 批](../data-space-retirement-ledger.md#appworks-reference-1343)（03-06-07-02-02、04，本地合并验收通过）。八个视图合并读取原定义，条目孤立时停用选项，改挂后要求重选。Excel 同步核原归属与逻辑删除。已确认的原次只读复核。单条停用及正式撤销范围待核。

2026-12-29 [第 1339 批](../data-space-retirement-ledger.md#appworks-references-1339)（03-06-07-02-04，本地合并验收通过）。字典独立复查后，原候选变化、拒读或漏页均停止旧选用。保留业务草稿与其他来源，旧响应不清新查询。导航、桌面和宿主消费原视图清空事件。新实例复查当前可选范围，原业务版本和正式撤销依据仍待核。

2026-12-29 [第 1338 批](../data-space-retirement-ledger.md#appworks-dimension-1338)（03-06-07-02-03、04，本地合并验收通过）。启用和回执恢复按原规则、账套和结果键核事件、定义及可用来源。新实例只读核当前引用，跨期重查得到新版本，撤权或改动后不沿用旧结论。业务发生时的归属、节点和实际使用版本仍须业务行证明。

2026-12-29 [第 1337 批](../data-space-retirement-ledger.md#appworks-dictionary-1337)（03-06-07-02-02、04，本地合并验收通过）。两个工作区交错维护同码时原草稿可改正，提交后独立重开。业务端按原业务行和字段核对换键、改名、改码或不可见。已确认提交只重查。停用、撤销范围和服务端并发唯一性须分别取证。

2026-12-29 [第 1332 批](../data-space-retirement-ledger.md#appworks-dictionary-1332)（03-06-07-02-02、04，本地合并验收通过）。工作包 02、06 按字段交付八个命名字典。无候选或失败只影响该项选用，原字段按业务权限显示。宿主恢复前不清草稿，属性名仍可改。停用语义和不可见依赖待核。

2026-12-28 [第 1327 批](../data-space-retirement-ledger.md#appworks-dictionary-1327)（03-06-07-02-02、04，本地合并验收通过）。工作包 02、06 在八个字典选值的编辑事件捕获原条目，导航首次保存与原批恢复共用。桌面、导航可在原窗口刷新，过期选项须清空后重选。已在本地验证暂存、核验期间改动其他字段、撤回及同值换键。

2026-12-28 [第 1319 批](../data-space-retirement-ledger.md#appworks-dictionary-1319)（03-06-07-02-02、04，合并验证有一项超时，原文件复验通过）。八个字典选择使用同一份视图映射。导航宿主可重选处理方式，只改属性名时保留旧方式。原提交已确认但读取失败只复读。同值换键与原值不可见分别提示。逐项停用、维度发生时归属和原版、跨应用撤销另验。

2026-12-27 [第 1311 批](../data-space-retirement-ledger.md#appworks-handoff-1311)（主仓 main，合并验收通过）。核原值、版本和绑定消费。字典删除、逐项停用、绑定版本和业务发生时的节点版本分别认定。

2026-12-27 [第 1310 批](../data-space-retirement-ledger.md#appworks-handoff-1310)（主仓 main，合并验收通过）。绑定保存后复读引用，失效保留已保存结果，不重提。字典逐项停用和业务发生时的节点版本仍需原模型给出。

2026-12-27 [第 1309 批](../data-space-retirement-ledger.md#appworks-handoff-1309)（主仓 main，四包 54 项、五组跨层、全仓门禁及根测试 21,272 项通过）。02 业务字典未读到停用状态。03 绑定版本不能当历史节点版本。04 须补旧业务引用与不可见依赖的正式查询依据。同名表和现行版不替代原引用。

2026-12-27 [第 1308 批](../data-space-retirement-ledger.md#appworks-handoff-1308)（主仓 main，七组跨层通过，根全量一项超时后原文件 48 项复验通过）。按计划文件名核原 20 项，限一个合并批。01 本地接通。 02 选值保存已复查。 03 绑定换版已拦截。 04 视图换版已接。逐项列明实际接收路径和未核条件。

2026-12-27 [第 1307 批](../data-space-retirement-ledger.md#appworks-handoff-1307)（主仓 main，本地合并验收通过，实服另验）。按计划文件名核原 22 项，限一个合并批。01 来源路径已复核。 02 选值保存已复查。 03 绑定换版已拦截。 04 引用回填已复查。逐项列明实际接收路径和未核条件。

2026-12-27 [第 1306 批](../data-space-retirement-ledger.md#appworks-handoff-1306)（主仓 main，原编号合并验收通过）。按计划文件名核余下 22 项，限一个合并批。01 来源路径已复核。 02 选值保存已复查。 03 绑定换版已拦截。 04 引用回填已复查。逐项列明实际接收路径和未核条件。

2026-12-27 [第 1304 批](../data-space-retirement-ledger.md#appworks-scope-1304)（主仓 main，本地合并验收通过）。按计划文件名核原 23 项，限一个合并批。01 跨页来源已接。 02 原值核验已接。 03 归属待证。 04 撤销复查已接。逐项列明实际接收路径和未核条件。

2026-12-27 [第 1302 批](../data-space-retirement-ledger.md#appworks-local-integration-1302)（02，本地子步骤已验）。导航与桌面按原值和类型核对字典，拒绝重复原值与不完整数据。见上表各项的实现、接收方与未证条件。

2026-12-22 [第 1282 批](../data-space-retirement-ledger.md#appworks-contracts-1282)（本地已验）。02、03。字典改名拒绝同数删除分项，维度来源等待绑定期间复查原空间和原模型。仍缺整组引用、维度归属、正式原版和有效期。

2026-12-22 [第 1281 批](../data-space-retirement-ledger.md#appworks-joins-1281)（本地联验）。01、04。[参考数据包](../../packages/spark-reference-data/src/physical-source.ts#L238)从完整可读的应用库关联结果保留本次关系与应用键，不替旧引用选应用。[选用和保存](../../tests/runtime/page/semi-structured/excel-import/excel-import-field-reference.test.ts#L48)均重读，同名同库仅剩新关系时拒绝。新实例按当时可读关系独立解析，不将本次关系记录写回历史定义。服务端撤销、跨页稳定键与版本仍待目录方复验。

第 913 批（03-06-07-02-04，数据库关联变更）。[原关系精确回读](../../src/views/features/application/application-context/ui/application-database-relations-content.vue#L276)与[原应用完整目录](../../src/views/features/application/application-manager/model/application-database-selection.ts#L75)共同核对。解除后原关系仍在、新增被同库另一关系替代或目录不全时隐藏未核目录，保留原视图和原应用的已确认目标。[页面回归](../../tests/runtime/application/application-manager/application-database-picker.test.ts#L349)覆盖只读重试及管理弹窗换应用再返回，写入保持一次。应用关联的解除回执仅证明该关系，跨应用共享撤销、原业务引用历史范围和新旧实例的服务拒绝仍待正式验证。

第 912 批（03-06-07-02-03，来源绑定启用）。按[原候选查询行](../../packages/spark-reference-data/src/dimension-reference.ts#L93)与独立查询比对定义键、编码、启用状态和定义版本。[草稿复核](../../src/platform-adapters/resources/structured-config/dimension-source/binding-editor.ts#L460)覆盖子集合、台账检查及保存前。[同名同码另一键与原键升级](../../tests/runtime/application/dimension/dimension-source-binding-editor.test.ts#L546)须保留草稿，刷新候选后重验，映射版本独立保留。[检查中替换查询](../../tests/runtime/application/dimension/dimension-source-binding-editor.test.ts#L563)拒绝派发。此处只比较当前编辑会话的可读定义，历史适用版、公共与私有归属、正式指针及并发写入条件待服务方提供。

第 911 批（03-06-07-02-02，字典消费排序）。[八个蓝图候选视图](../../config/pages/data-platform/data-dictionary/pagedata.json#L20)按[维护顺序](../../packages/spark-reference-data/src/dictionary/workspace.ts#L98)查询，显式投影 ordIdx，同序按 rowid 升序，保留 typeid 过滤、val 和 txt。[独立消费实例](../../tests/app/dev/blueprint/navigation-dictionary-options.test.ts#L32)用数据层查询与本地服务夹具复核乱序、同序同名不同码及文本零。服务方仍须确认排序字段可读、有效期和停用规则，以维护后独立重开核新选与历史解释。

第 910 批（03-06-07-02-01，物理登记）。[逐项登记](../../src/platform-adapters/resources/database/dataset-extensions.ts#L184)仅派发一次。原命令证明分别关联[表](../../src/platform-adapters/resources/database/dataset-extensions.ts#L441)和[视图](../../src/platform-adapters/resources/database/dataset-extensions.ts#L496)的精确回执，已获回执但目录回读失败可按原对象重读。[超时或异常响应](../../tests/runtime/page/database/catalog/table-view-ops.test.ts#L151)保留待核，[同名竞争登记](../../tests/runtime/page/database/catalog/table-view-ops.test.ts#L164)不能补签。[页面](../../tests/runtime/page/database/catalog/table-and-view-page.catalog-and-dialogs.test.ts#L809)分别验证丢回执后连续核验不关闭、不重发，以及已有回执后继续回读。原次终态、服务生成的对象键与实际物理效果仍待服务方确认。

第 909 批（03-06-07-02-01，目录身份和字段）。[选中库与对象](../../src/platform-adapters/resources/database/catalog/table/preview-view-ops.ts#L105)核本次查询、库名下唯一对象、适用 schema 和当前选择。已装配目录时，[错库、错表、缺键、隐藏、未读全及别名冲突](../../tests/runtime/page/database/catalog/preview-view-ops.test.ts#L335)停止预览。[字段投影](../../src/platform-adapters/resources/database/catalog/table/preview-view-ops.ts#L86)供表头和请求共用，显式选列只接纳[输出名](../../tests/runtime/page/database/catalog/preview-view-ops.test.ts#L352)。[同键重查](../../tests/runtime/page/database/catalog/preview-view-ops.test.ts#L365)拒收旧结果，[视图切换](../../tests/runtime/page/database/catalog/preview-view-ops.test.ts#L382)在发送前复核。未装配目录的独立只读命令和完整空字段目录保留既有查询语义，不作为绑定依据。

第 908 批（03-06-07-02-01，发现来源）。物理表和视图按[请求页与总数](../../src/platform-adapters/resources/database/catalog/table/preview-view-ops.ts#L393)核应返行数，矛盾回包不发布行或列，越页空结果保留服务总数。[定位](../../src/platform-adapters/resources/database/catalog/table/preview-view-ops.ts#L173)只在完整非空结果内使用已输出、有效且唯一的来源键。[跨页同键](../../tests/runtime/page/database/catalog/preview/preview-binding.test.ts#L294)保留只读值和服务声明，不生成可操作行键，不为判重追加查询。[内部字段和不安全数字](../../tests/runtime/page/database/catalog/preview/preview-binding.test.ts#L344)不作键，保留合法数字零。实体绑定、共享及生产授权仍由各自合同证明。

在 A、B 分别提供同名不同源的选项，核两个应用取得原引用、实际保存值及停用后历史显示。另验不启用此包时正式绑定仍可读。

## 异常与恢复

来源不确定时停止新增选用，按原正式引用核历史。缺此包不阻断基本数据装配。
