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

2026-12-21 [第 1266 批](../data-space-retirement-ledger.md#appworks-dictionary-origin-1266)（03-06-02-01，协作验收）。原定义单独刷新后，[实际维护页](../../tests/runtime/page/dictionary/dictionary-catalog.workspace-host.test.ts#L307)锁定旧草稿和新增入口，取消后可重读。AI 适配不创建错配会话。已派发后只按原次核验，保留回执，不自动重发。

2026-12-22 [第 1278 批](../data-space-retirement-ledger.md#appworks-dictionary-consumers-1278)（03-06-02-01，本地已验）。定义与条目变更后分别在 Excel 和导航配置重新读取。覆盖同名换键、输出标题改变、拒绝与恢复。未解除整组删除限制。

2027-01-02 [字典能力定向复核](../data-space-retirement-ledger.md#appworks-dictionary-20270102-511)。

- **定义及条目维护**由字典维护人交使用应用表单负责人。应用归属沿原定义和独立条目查询；[字典工作区](../../packages/spark-reference-data/src/dictionary/workspace.ts#L243-L247)分开保存定义和条目。维护页夹具已核同值拒绝、修正后原值提交、定义换绑及回执未知时保留草稿并核原次。正式服务方须提供应用范围内的版本、停用、有效期及并发唯一性口径与可回读结果，再由使用应用独立重开核新选和历史显示。
- **整体移除与依赖检查**由字典维护人交目录负责人和消费页负责人。[字典工作区](../../packages/spark-reference-data/src/dictionary/workspace.ts#L460-L465)拒绝缺完整持久引用证据的整组删除；维护页夹具核对单条允许时仅提交条目模型。[纯删除复查](../../packages/spark-reference-data/src/dictionary/workspace.ts#L361)沿用原定义与条目独立查询，[保存前变化](../../tests/runtime/page/dictionary/workspace.test.ts#L1474)涉及撤权、换应用、改码或缺行时均不得派发，保留暂存。参考 Java 0133023d 的 DictController 要求路径名称与查询键，DictServiceImpl.deleteDict 以键删除定义和下属条目，只返回定义影响行数，无法逐条确认。服务方须按原定义键提供全部目标、持久引用和并发校验及逐项回执；按依赖不可读、无引用和后到引用核准入，再由两方按原键分别重开确认范围。结果未知只查原次。

## 验收标准

第 1249 批（03-06-02-01，编码查重）。[正式来源](../../src/platform-adapters/data-space/model-source/model-source-reader.ts#L123)与[查重](../../packages/spark-reference-data/src/dictionary/schema.ts#L71)共同使用 val 的输出类型。数值型按有限十进制对应的双精度值比较，字符型保留前导零。仅比较时换算，原编码、条目行键和显示文本分开。[转数值](../../tests/runtime/page/dictionary/workspace-numeric-codes.test.ts#L6)、[候选追加](../../tests/runtime/page/dictionary/workspace-numeric-codes.test.ts#L21)和[手工录入](../../tests/runtime/page/dictionary/dictionary-workflow.test.ts#L762)同值拒绝。修正后按原数据视图提交一次，[新实例](../../tests/runtime/page/dictionary/workspace-numeric-codes.test.ts#L56)读回原编码。历史重复不阻断单改名称。详见[本地验证](../data-space-retirement-ledger.md#appworks-dictionary-keys-1249)。

第 885 批（03-06-02-02，整体移除与依赖检查）。[按名称删除的路由登记](../../backend-api-contracts/lowcode-endpoint-ledger.json#L2894)仅说明映射。[整字典删除](../../packages/spark-reference-data/src/dictionary/workspace.ts#L464)继续拒绝且不暂存。[单条移除](../../packages/spark-reference-data/src/dictionary/workspace.ts#L236)核原定义、应用归属、原条目查询和当前行删除许可，[保存前](../../packages/spark-reference-data/src/dictionary/workspace.ts#L361)再次核对，失败保留原草稿。[五项反例](../../tests/runtime/page/dictionary/workspace.test.ts#L1408)覆盖同键刷新、换应用、读取途中换定义及暂存后变化。[页面对照](../../tests/runtime/page/dictionary/dictionary-workflow.test.ts#L717)验证单条删除不写定义。服务方须按原定义键确认全部条目、持久模型、配置和共享引用范围，提供并发条件及分项回执。再以依赖不可读、无引用、后到引用分别验拒绝或执行，按原键重开目录和实际消费者。

第 884 批（03-06-02-01，定义及条目维护）。[保存](../../packages/spark-reference-data/src/dictionary/workspace.ts#L360)和[候选](../../packages/spark-reference-data/src/dictionary/workspace.ts#L589)按[原查询及最终编辑值](../../packages/spark-reference-data/src/dictionary/workspace.ts#L605)比较编码。沿用候选的去首尾空白、忽略大小写规则，仅用于查重。未读全、不可读或原查询失效时拒绝核准新编码。标签、排序与扩展字段的独立修改不要求重写历史编码。[工作区](../../tests/runtime/page/dictionary/workspace.test.ts#L1336)核重复、互换、未读全及恢复，[同键重查](../../tests/runtime/page/dictionary/workspace.test.ts#L1394)须重新载入，[表单](../../tests/runtime/page/dictionary/dictionary-workflow.test.ts#L747)保留重复草稿，修正后只提交一次，允许同名不同码。待服务方明确并发唯一性、版本、停用与有效期合同，再由使用应用独立重开核新选及历史显示。

新增和候选追加走相同重复校验，停用后新表单不可选，历史行仍能解释。

## 异常与恢复

缺引用或旧版本时保持原字典与历史值，补齐依赖再决定。
