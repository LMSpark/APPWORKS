状态：research（研读记录；不是已批准计划，是否现行以当前源码为准）

# 只读服务分页的字段接纳

DataView 固定一次查询的字段与参数。公共只读绑定 `prepareDataSetReadonlyCommandQuery` 捕获该约定并向 `loadRows` 或 `loadPage` 派发。服务分页已有当前页和总数，所以接纳时沿用服务结果顺序和总数。原作用域在返回后仍需核验。

完整行集沿原参数执行 `DataViewLocalQuery.select()`。分页分支为避免重复执行查询，只传回 `fields`、完整集合和扁平模式。当视图声明 `fieldProjection` 且没有配置 `fields` 时，投影在该分支丢失，额外的已声明字段会进入结果。

两种读取方式使用同一三列结构和第二页目标。内存探针中完整行集符合投影，分页返回同一行时仍接纳被排除的字段。只在结果接纳阶段恢复原投影，两种方式都返回目标主键、所选字段和原总数。候选通过 5 文件、139 项隔离用例，包含当前 PDF 历史、数据库目录和只读绑定预检。主仓产品源码维持全量验收所用的固定版本。

验收按现有优先级处理显式字段清单和基本投影，保留主键及只读能力。服务继续承担查询、权限和分页。PDF 等适配器对各自不支持的参数继续显式拒绝。当前 PDF 历史已有固定四列，日志入口须按其正式合同核验。 [唯一实施台账](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-03.md#d99-added-entry-query-contract-20261125)
