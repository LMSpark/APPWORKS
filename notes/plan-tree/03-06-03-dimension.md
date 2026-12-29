# 03-06-03 分类、层次与维度

[03-06 数据、查询与文件选配](03-06-data-options.md#需求与源码覆盖) · [功能依据](../../docs/architecture/appworks-project-planning/requirements-traceability.md#f-03-06-03)

## 目标与边界

区分企业公共和应用私有维度，引用原归属、层级、规则与版本。查询与统计按原维度和适用范围分组，保留原绑定及历史。

## 责任与前置

**维度维护人** 牵头。区分企业公共与应用私有的归属、可见性和可维护范围。

## 工作内容

| 编号 | 功能 | 输入 | 办理 | 输出与接收方 | 失败判定 |
| --- | --- | --- | --- | --- | --- |
| 03-06-03-01 <a id="03-06-03-01"></a> | 维度与层级设计 | 正式维度、父子关系、规则 | 核层级、循环、版本和生效期间 | 配置管理人得到可审查版本 | 同名合并或跨范围重挂 |
| 03-06-03-02 <a id="03-06-03-02"></a> | 启用和实际消费 | 已核版本及应用引用 | 分别确认发布、启用、撤销和实际解释 | 新页面按适用层级筛选 | 以设计保存充当已启用 |

## 交付与接收

实现分工见[03-06-07 来源与参考数据包](03-06-07-capability-reference-data.md)、[03-04-05 数据空间包](03-04-05-data-space.md)。各项的正式要求、源码位置和待验条件按本表编号回查[上级的需求与源码覆盖](03-06-data-options.md#需求与源码覆盖)。

2026-12-29 [第 1338 批](../data-space-retirement-ledger.md#appworks-dimension-1338)（03-06-03-02）。启用和回执恢复按原应用、节点、事件、账套和结果键复核。新实例可按[实际规则](../../tests/runtime/application/dimension/dimension-rule-editor.test.ts#L1028)读取当前定义，业务发生时版本另核。

2026-12-23 [第 1297 批](../data-space-retirement-ledger.md#appworks-rule-source-1297)（03-06-03-02，本地已验）。规则和映射分别通过[dimension-design-page.test.ts 774](../../tests/runtime/application/dimension/dimension-design-page.test.ts#L774)、[application-function-page-entry.dimension-and-delivery.test.ts 319](../../tests/app/features/application/application-function-management/application-function-page-entry.dimension-and-delivery.test.ts#L319)验未派发保留输入，回读确认后再交接。重查至提交之间的并发仍由服务端裁决。

2026-12-23 [第 1296 批](../data-space-retirement-ledger.md#appworks-source-handoff-1296)（03-06-03-02，本地已验）。两个编辑器复用同表独立查询。[application-function-page-entry.dimension-and-delivery.test.ts 341](../../tests/app/features/application/application-function-management/application-function-page-entry.dimension-and-delivery.test.ts#L341) 核同键换版、改码后拒绝及恢复。[dimension-source-commit-policy-editor.test.ts 435](../../tests/runtime/application/dimension/dimension-source-commit-policy-editor.test.ts#L435) 核原批确认后的恢复。规则启用另按事件查来源，见[第 1297 批](../data-space-retirement-ledger.md#appworks-rule-source-1297)。

2026-12-23 [第 1295 批](../data-space-retirement-ledger.md#appworks-source-mapping-1295)（03-06-03-01／02，本地已验）。绑定版本、映射版本和定义版本分别核对。[dimension-source-binding-editor.test.ts 905](../../tests/runtime/application/dimension/dimension-source-binding-editor.test.ts#L905) 核提交及重开。[application-function-page-entry.dimension-and-delivery.test.ts 304](../../tests/app/features/application/application-function-management/application-function-page-entry.dimension-and-delivery.test.ts#L304) 核同键换目标时不交给事件和协议。独立打开时的版本与编码已在[第 1296 批](../data-space-retirement-ledger.md#appworks-source-handoff-1296)核验。

2026-12-23 [第 1294 批](../data-space-retirement-ledger.md#appworks-source-collections-1294)（03-06-03-01，本地已验）。来源集合在开窗、首写和回读时分别核对。[application-function-page-entry.dimension-and-delivery.test.ts 261](../../tests/app/features/application/application-function-management/application-function-page-entry.dimension-and-delivery.test.ts#L261) 验页面不提前接收。[dimension-source-binding-editor.test.ts 662](../../tests/runtime/application/dimension/dimension-source-binding-editor.test.ts#L662) 验按原键重开。03-06-03-02 仍须区分保存、启用和生产消费。

2026-12-23 [第 1293 批](../data-space-retirement-ledger.md#appworks-dictionary-hierarchy-1293)（03-06-03-01，本地已验）。已有映射按类型级联，显示当前明细的可读路径，提示同码、循环和不能定位的父项。[dimension-design-page.test.ts 1118](../../tests/runtime/application/dimension/dimension-design-page.test.ts#L1118)、[dimension-design-page.test.ts 1144](../../tests/runtime/application/dimension/dimension-design-page.test.ts#L1144)。通用维度父键和归属须按正式模型核验。

2026-12-23 [第 1292 批](../data-space-retirement-ledger.md#appworks-definition-version-1292)（03-06-03-01，本地已验）。新增、改版、改期、启用已验拟用版本。改码查占用时核旧版，其余版本条件按原键读。未知只核原次。[dimension-design-page.test.ts 285](../../tests/runtime/application/dimension/dimension-design-page.test.ts#L285)、[dimension-design-page.test.ts 327](../../tests/runtime/application/dimension/dimension-design-page.test.ts#L327)。字典项已读取父码，未认定通用层级。

2026-12-23 [第 1291 批](../data-space-retirement-ledger.md#appworks-directory-save-1291)（03-06-03-01，本地已验）。定义与分类首写查占用，已释放的旧编码可用，原提交未知只核验原回执。[model-rules.ts 84](../../src/platform-adapters/resources/structured-config/dimension-source/model-rules.ts#L84)、[dimension-design-page.test.ts 174](../../tests/runtime/application/dimension/dimension-design-page.test.ts#L174)。归属与并发待实服验证。

2026-12-23 [第 1290 批](../data-space-retirement-ledger.md#appworks-directory-check-1290)（03-06-03-01，本地已验）。先固定确认目标，核映射、规则结果或分类下规则、事件，再按键查可删状态与原值。过期历史记录在原许可下仍可清理。[dimension-design-page.vue 399](../../src/views/features/data-platform/structured-config/dimension-definition/ui/dimension-design-page.vue#L399)、[dimension-design-page.test.ts 527](../../tests/runtime/application/dimension/dimension-design-page.test.ts#L527)。跨权限和并发依赖仍须服务裁决。

2026-12-23 [第 1289 批](../data-space-retirement-ledger.md#appworks-rule-activation-1289)（03-06-03-01、02，本地已验）。首次启用和零派发重试均核原事件与有效来源，结果固定编码逐码核唯一可用定义。附加筛选、改期、过期和同码换键反例通过。字段取码的实际结果与历史适用仍由服务确定。[dimension-rule-editor.vue 306](../../src/views/features/data-platform/structured-config/dimension-definition/ui/dimension-rule-editor.vue#L306)、[dimension-design-page.test.ts 749](../../tests/runtime/application/dimension/dimension-design-page.test.ts#L749)。
2026-12-22 [第 1288 批](../data-space-retirement-ledger.md#appworks-dimension-validity-1288)（03-06-03-01、02，本地已验）。新增或改选、启用及生效期间变更都复核正式定义，改期或过期拒绝。规则锚点拒绝无效时间。首次启用须进一步核事件重查与固定编码的有效定义，历史适用及并发裁决待实服。[dimension-rule-editor.vue 306](../../src/views/features/data-platform/structured-config/dimension-definition/ui/dimension-rule-editor.vue#L306)、[dimension-rule-editor.test.ts 508](../../tests/runtime/application/dimension/dimension-rule-editor.test.ts#L508)。

## 验收标准

第 1090 批（03-06-03-01，本地验证）。[规则条件和结果](../../src/views/features/data-platform/structured-config/dimension-definition/ui/dimension-rule-deletion.ts#L84)只接受按规则键登记的筛选。[额外筛选](../../tests/runtime/application/dimension/dimension-rule-deletion.test.ts#L267)和[原空查询被替换](../../tests/runtime/application/dimension/dimension-rule-deletion.test.ts#L280)阻断派发。[续办](../../src/views/features/data-platform/structured-config/dimension-definition/ui/dimension-rule-deletion.ts#L201)重读[已删除](../../tests/runtime/application/dimension/dimension-rule-deletion.test.ts#L315)及[原为空](../../tests/runtime/application/dimension/dimension-rule-deletion.test.ts#L333)的子项，出现新记录停止删除主规则。写入后[回读范围变化](../../tests/runtime/application/dimension/dimension-rule-deletion.test.ts#L300)仅重读。正式服务仍须证明查询可见范围、写入瞬间的并发裁决与独立重开。

第 889 批（03-06-03-02，来源提交策略）。[独立候选视图](../../src/platform-adapters/resources/structured-config/dimension-source/commit-policy-editor.ts#L235)按原绑定所选策略核事实归属、字段身份及完整数量，成功才交给页面。[不齐和补齐](../../tests/runtime/application/dimension/dimension-source-commit-policy-editor.test.ts#L237)及[并发选版](../../tests/runtime/application/dimension/dimension-source-commit-policy-editor.test.ts#L285)覆盖原事实保留、迟到拒绝、运行实例解析和关闭释放。[版本竞争](../../tests/runtime/application/dimension/dimension-source-commit-policy-editor.test.ts#L261)覆盖预检拒绝及派发时到达。后一种按[原草稿及事实回读](../../src/platform-adapters/resources/structured-config/dimension-source/commit-policy-editor.ts#L393)，[页面提示两个版本](../../src/views/features/application/application-function-management/ui/use-application-function-dimension-source.ts#L549)，下一草稿重新查目录。服务方仍需按原请求证明写入条件裁决，消费方核正式启用、指针和实际采用。

第 888 批（03-06-03-02，来源绑定引用）。[台账查询](../../src/platform-adapters/resources/structured-config/dimension-source/ledger-guard.ts#L17)核原绑定及删除标记的登记范围，[额外筛选](../../tests/runtime/application/dimension/dimension-source-ledger-guard.test.ts#L39)不能以完整空集证明无引用。[受保护变更](../../src/platform-adapters/resources/structured-config/dimension-source/binding-editor.ts#L366)按原次保存证明在[原键回读](../../src/platform-adapters/resources/structured-config/dimension-source/binding-readback.ts#L64)中再次核验台账。[迟到结果对照](../../tests/runtime/application/dimension/dimension-source-binding-editor.test.ts#L247)验证保留待核状态，重试只读且写入一次。查询只覆盖当前可见结果。服务方仍须提供写入时的条件裁决、历史引用及实际版本证据。

第 887 批（03-06-03-01、03-06-03-02，账套和启用重试）。[规则已有账套](../../src/views/features/data-platform/structured-config/dimension-definition/ui/dimension-rule-editor.vue#L264)在普通编辑中只读，核对条件、结果的原规则和账套。新建规则仍可选择账套，新增子项随本次规则保存。[账套对照](../../tests/runtime/application/dimension/dimension-rule-editor.test.ts#L765)覆盖存量、混合、整批替换与子项单独改挂。[明确零派发后重试](../../src/views/features/data-platform/structured-config/dimension-definition/ui/dimension-rule-editor.vue#L623)按[原事件键、分类和有效锚点](../../src/views/features/data-platform/structured-config/dimension-definition/ui/dimension-rule-editor.vue#L306)重查，再核[原批次实时日志](../../src/views/features/data-platform/structured-config/dimension-definition/ui/dimension-rule-editor.vue#L434)。[失效与成功对照](../../tests/runtime/application/dimension/dimension-rule-editor.test.ts#L795)及[等待中取消](../../tests/runtime/application/dimension/dimension-rule-editor.test.ts#L841)验证失效零写入、有效仅原批次继续。原回执未知仍[只核原次](../../tests/runtime/application/dimension/dimension-rule-editor.test.ts#L610)。待服务方明确账套迁移、版本及并发条件，使用方按原业务对象复核实际采用的版本。

第 886 批（03-06-03-01，规则和子项删除）。[页面确认](../../src/views/features/data-platform/structured-config/dimension-definition/ui/dimension-design-page.vue#L447)后及子项加载后复核原行。按原规则键核[条件、结果两组](../../src/views/features/data-platform/structured-config/dimension-definition/ui/dimension-rule-deletion.ts#L98)完整性及账套，逐行暂存。[原草稿](../../src/views/features/data-platform/structured-config/dimension-definition/ui/dimension-rule-deletion.ts#L73)撤回后同键重建，旧命令不得提交或丢弃新草稿。分阶段确认后[按原键回读](../../src/views/features/data-platform/structured-config/dimension-definition/ui/dimension-rule-deletion.ts#L146)，子项需完整零行。[临时查询](../../src/platform-adapters/data-space/formal-record-absence.ts#L32)不继承列表排序。[同键换行](../../tests/runtime/application/dimension/dimension-design-page.test.ts#L822)、[重建和续办](../../tests/runtime/application/dimension/dimension-rule-deletion.test.ts#L215)、[错属与未读全](../../tests/runtime/application/dimension/dimension-rule-deletion.test.ts#L238)、[仅重读](../../tests/runtime/application/dimension/dimension-rule-deletion.test.ts#L253)均以本地夹具复核。账套不能代替企业或应用归属。待服务方提供正式版本、并发裁决及分项回执后，由配置管理人独立重开原规则和子项。

两处建立同名维度，其中一处改版，在两个消费者核原引用、版本和历史台账。

## 异常与恢复

归属或版本不清时停止迁移和启用，按原归属恢复引用。
