# 03-06-02 字典与业务选项

[03-06 数据、查询与文件选配](03-06-data-options.md#需求与源码覆盖) · [功能依据](../../docs/architecture/appworks-project-planning/requirements-traceability.md#f-03-06-02)

## 目标与边界

按应用适用的字典版本查询业务值、显示名、顺序与有效状态。登记页保存业务值，查询页按规则显示历史含义。

## 责任与前置

**字典维护人** 牵头。字典定义、条目值及消费范围按正式标识区分。

## 工作内容

| 编号 | 功能 | 输入 | 办理 | 输出与接收方 | 失败判定 |
| --- | --- | --- | --- | --- | --- |
| 03-06-02-01 <a id="03-06-02-01"></a> | 定义及条目维护 | 字典及候选值、版本和有效期 | 校验新增、编辑、重复及停用 | 表单保存业务值并显示正式名称 | 把显示名当作业务值 |
| 03-06-02-02 <a id="03-06-02-02"></a> | 整体移除与依赖检查 | 字典键、全部条目关系及引用 | 核目标全集、准入、逐项结果和使用方 | 目录和消费页各自确认移除范围 | 只移除当前页或忽略并发引用 |

## 交付与接收

实现分工见[03-06-07 来源与参考数据包](03-06-07-capability-reference-data.md)、[03-04-05 数据空间包](03-04-05-data-space.md)。各项的正式要求、源码位置和待验条件按本表编号回查[上级的需求与源码覆盖](03-06-data-options.md#需求与源码覆盖)。

## 验收标准

第 885 批（03-06-02-02，整体移除与依赖检查）。[按名称删除的路由登记](../../backend-api-contracts/lowcode-endpoint-ledger.json#L2264)仅说明映射。[整字典删除](../../src/platform-adapters/resources/structured-config/dictionary/workspace.ts#L334)继续拒绝且不暂存。[单条移除](../../src/platform-adapters/resources/structured-config/dictionary/workspace.ts#L208)核原定义、应用归属、原条目查询和当前行删除许可，[保存前](../../src/platform-adapters/resources/structured-config/dictionary/workspace.ts#L284)再次核对，失败保留原草稿。[五项反例](../../tests/runtime/page/dictionary/workspace.test.ts#L1408)覆盖同键刷新、换应用、读取途中换定义及暂存后变化。[页面对照](../../tests/runtime/page/dictionary/dictionary-workflow.test.ts#L715)验证单条删除不写定义。服务方须按原定义键确认全部条目、持久模型、配置和共享引用范围，提供并发条件及分项回执。再以依赖不可读、无引用、后到引用分别验拒绝或执行，按原键重开目录和实际消费者。

第 884 批（03-06-02-01，定义及条目维护）。[保存](../../src/platform-adapters/resources/structured-config/dictionary/workspace.ts#L322)和[候选](../../src/platform-adapters/resources/structured-config/dictionary/workspace.ts#L413)按[原查询及最终编辑值](../../src/platform-adapters/resources/structured-config/dictionary/workspace.ts#L454)比较编码。沿用候选的去首尾空白、忽略大小写规则，仅用于查重。未读全、不可读或原查询失效时拒绝核准新编码。标签、排序与扩展字段的独立修改不要求重写历史编码。[工作区](../../tests/runtime/page/dictionary/workspace.test.ts#L1336)核重复、互换、未读全及恢复，[同键重查](../../tests/runtime/page/dictionary/workspace.test.ts#L1394)须重新载入，[表单](../../tests/runtime/page/dictionary/dictionary-workflow.test.ts#L745)保留重复草稿，修正后只提交一次，允许同名不同码。待服务方明确并发唯一性、版本、停用与有效期合同，再由使用应用独立重开核新选及历史显示。

新增和候选追加走相同重复校验，停用后新表单不可选，历史行仍能解释。

## 异常与恢复

缺引用或旧版本时保持原字典与历史值，补齐依赖再决定。
