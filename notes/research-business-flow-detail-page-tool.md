状态：research（研读记录；不是已批准计划，是否现行以当前源码为准）

# 业务流程详情的页面工具边界

第 16 包业务流程详情已接入监控主场景、设计及工作台两个伙伴场景。原实例由 `prepareFlowRunPage` 从正式查询验证，并提供摘要和业务表单来源。现有规则只登记摘要表和两个入口按钮。Vue 宿主仍接管默认渲染，按节点 ID 重组摘要、操作栏、原标题、表单空态及业务页签。

业务页签由原 `createFlowBusinessTabBuilder` 根据登记及正式表单参数决定，已有 `FlowRunRouteRenderer` 管理业务路由实例与缓存。工具可以接管标准页签结构、空态、样式和按钮，不改变登记或业务宿主。现有挂载夹具覆盖监控、设计和工作台，需要补原业务表单的已登记和不可用分支及换实例后的显示隔离。

## 共用表单装配先验

`prepareFlowRunPage` 对流程对象本身已有唯一查询和 `captureReadRow` 守卫。其表单分支目前把两个视图的 `rows` 直接交给 `buildFormTabs`，后者通过别名和下标生成标识，没有核对表单行所属实例／模型、使用字段的当次读取权限或完整结果。两个消费者是业务详情与办理工作台。实例表单存在时优先于设计表单，只有已确认的正式空结果才适合验证原有设计表单路径。

工作台登记明确投影 `rowid`、`WFOBJID`、`FORMID`、`FormPath`、`FormParams`、`FormName`，按 `WFOBJID` 过滤。设计登记按 `FlowID` 过滤，正式输出快照含 `rowid`、`FORMID`、`FlowID`、`URL`、`mobileUrl` 和 `FormName`。两视图均声明 `allPages`。实际装配只读证据仍卡在 `WFOBJ_FLOW_FORM` 的正式来源键，继续保留缺口，不用测试主键替代服务事实。 [工作台场景](../config/pages/workflow/flow-workbench/pagedata.json) [设计场景](../config/pages/workflow/flow-design/pagedata.json) [已知服务缺口](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-01.md#d99-approval-workbench-source-key-20261125)

现有 DataResource `allPages` 已强制服务报告总数并核完整分页。上层应复用该查询和 `captureReadResult`，无需再取分页、重算结果或仿造回执。[正式分页执行](../packages/spark-data/src/query/formal-owner/query-resource.ts) [结果及原行证明](../packages/spark-data/src/data-view.ts)

优先在共用装配验证隔离反例，分别核对当次可读的路由及参数、完整查询和实例／模型归属，再迁移页面渲染。回归两条入口、正式空时的设计表单、来源未确认时的反馈和跨实例切换。保留真实来源键、正式权限与办理结果的实服验收。
