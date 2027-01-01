# 03-06-04 业务编号

[03-06 数据、查询与文件选配](03-06-data-options.md#需求与源码覆盖) · [功能依据](../../docs/architecture/appworks-project-planning/requirements-traceability.md#f-03-06-04)

## 目标与边界

区分预览、正式分配和对象保存，按原分配事项对应工单。登记人核实际编号、正式对象和分配结果，后继页按正式引用查询。

## 责任与前置

**编号服务负责人** 牵头。分开核模拟、权威领号、业务对象落库和删除依赖。

## 工作内容

| 编号 | 功能 | 输入 | 办理 | 输出与接收方 | 失败判定 |
| --- | --- | --- | --- | --- | --- |
| 03-06-04-01 <a id="03-06-04-01"></a> | 定义与正式领号 | 规则、适用范围及原分配请求 | 预览规则后按原键申请，核号码归属 | 登记对象取得真实分配结果 | 用预览值代替已分配号码 |
| 03-06-04-02 <a id="03-06-04-02"></a> | 删除及历史依赖 | 规则、分段、初始化项和在途引用 | 检查影响、删除条件及原操作 | 目录接收人核历史保留和可用范围 | 仍有未决分配时清空规则 |

## 交付与接收

实现分工见[03-06-08 业务编号包](03-06-08-capability-identifiers.md)、[03-04-06 正式服务合同包](03-04-06-service-contracts.md)。各项的正式要求、源码位置和待验条件按本表编号回查[上级的需求与源码覆盖](03-06-data-options.md#需求与源码覆盖)。

编号服务负责人向 Excel 方案登记人和工作流定义登记人交接正式领号。[正式领号](../../backend-api-contracts/lowcode-endpoint-ledger.json#L1894)即使是 GET 也会写入账本，不能代替只读复核。参考 Java 0133023d 的 CodeController 明确号码位于 Message。若同时出现 Result，两者必须一致并经原分配表确认；[双字段回执](../../tests/runtime/page/structured-config/catalog/excel-creation.test.ts#L353)冲突不写回，保留原次。仅 Result 的旧合同独立兼容。现行 Excel 和工作流调用均沿[原分配查询](../../src/platform-adapters/resources/structured-config/data-code/allocation-readback.ts#L35)按原场景、业务行和规则读取已登记的业务分配表，再核本人及唯一命中。原批传输前换目标零派发、回执丢失不重发及 Excel 独立重开仅覆盖本地。编号服务负责人须提供逐场景正式分配表登记和本人字段可见范围、原请求关联键及终态、适用规则版本和并发唯一性范围。恢复时先按原请求核两笔并发和一笔丢回执，分别核账本、实际写回和独立重开。工作流登记人另核正式建行顺序。

编号服务负责人向目录接收人交接删除与历史依赖。沿用原批分段、分类原行变更时拒绝暂存及切换范围后零派发的本地证据。已存分段保存前核[当前可见业务占用](../../src/platform-adapters/resources/structured-config/data-code/design-ops.ts#L242)，可见空集仅覆盖当前读取范围。编号服务负责人须提供子项及整方案条件删除、版本、初始化项、持久引用、在途分配及历史账本的正式裁决。恢复时先核未结领号和竞争引用的拒绝，再由目录接收人按获准删除的原回执独立重开，核历史号码、引用和无关规则。当前无本轮实服回读或接收签收。

## 验收标准

第 891 批（03-06-04-02，分段和分类删除确认）。[原行核对](../../src/platform-adapters/resources/structured-config/data-code/design-ops.ts#L249)区分本地新增与原查询行。[分段](../../src/views/features/data-platform/structured-config/data-code/ui/code-segment-editor.vue#L85)及[分类](../../src/views/features/data-platform/structured-config/data-code/ui/code-class-selector-dialog.vue#L118)确认时复核选择和行身份。[同键刷新或撤选](../../tests/runtime/page/structured-config/data-code/data-code-editor.test.ts#L263)、[分类重查](../../tests/runtime/page/structured-config/data-code/data-code-class-rule.test.ts#L217)均不暂存删除。[暂存后切换应用或设计](../../tests/runtime/page/structured-config/data-code/data-code-scenario.test.ts#L212)零派发，保留原草稿。编号服务方仍须给出子项及整方案删除的版本条件、持久引用、初始化项、在途分配和历史账本裁决。取得合同后用未结、竞争和获准样本分别核原次回执、独立重开、无关规则和历史编号。未开放整方案删除。

第 890 批（03-06-04-01，正式领号派发）。[请求准备完成后](../../src/platform-adapters/api/platform/resources/structured-config/data-code/assignment-resource.ts#L79)同步复核原业务目标、规则和执行域。仅有明确未进入传输的证明才允许重新提交原命令。[中断、换目标及切域](../../src/platform-adapters/api/platform/resources/structured-config/data-code/tests/assignment-resource.test.ts#L46)验证零派发，[Excel 新增](../../tests/runtime/page/structured-config/catalog/excel-creation.test.ts#L60)保留已建行，条件恢复后只领一次或明确结束。[两原对象并行](../../src/platform-adapters/api/platform/resources/structured-config/data-code/tests/assignment-resource.test.ts#L67)对照一笔失联、一笔确认，失联不重发。服务方须提供[原领号核验](../../src/platform-adapters/api/platform/resources/structured-config/data-code/assignment-resource.ts#L99)的关联键、账本及唯一性范围，恢复后按原分配分别查两笔结果、实际规则版本和业务行编码。工作流建行顺序仍待核定。

两次并发领号及一次丢回执，查原分配结果。再用未结事项验证停用或删除。

## 异常与恢复

分配未知时禁止再次申请。业务保存失败后按原领号事项处理。
