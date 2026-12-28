# 工作流目录场景

目录场景：`5E9676B1E38860B023921F48FB4370DE`。

## 数据边界

- `Base_WorkflowDefinition` 与 `workflowStatus` 通过统一场景加载器装配。
- 名称、编码、状态、描述与触发设置按正式 DataView 字段权限读取、编辑和保存。
- 编辑操作限定定义 ID 和当前命名视图；目录切换不得借用旧草稿、查询结果或权限。
- 工作流设计通过同一导航节点打开独立设计场景，不复制定义或节点数据。

## 已发布业务页复核

用 `business.verifyWorkflow` 绑定原行的 `dataViewKey`、`tagId`、`definitionId` 和 `eventField`。按本次事件查用 `lookup=event`。同时核当前值和指定起始执行时只补 `executionField` 并省略 `lookup`。原行已发生新事件时，显式配置 `lookup=history` 和 `executionField`，从该字段读取原起始执行号。该字段必须仍保存所选执行的正式引用。不能按最新实例倒推，不能传常量或把步骤键当作起始执行。

配置 `resultPath=steps` 和独立静态结果视图 `resultDataViewKey`。结果列为 `definitionId / instanceId / startExecutionId / eventState / id / nodeId / status / input / output / eventOutput`。展示时保留“当前核对”或“历史核对”标识。只读核对不发起运行，不能据此确认实际版本、人工签收或重发许可。

## 当前缺口

- 正式新增仍受现有服务的“先有业务定义、再分配编码”合同约束，前端不能创建随机编码或占位定义。
- 保存回读与目录刷新是两个结果，不能用刷新成功替代保存回执。
- 服务状态枚举、调度与浏览器整页验收仍以[唯一删除记录](../../../../notes/data-space-retirement-ledger.md)为准。

## 维护规则

- 不在目录页重新实现查询、权限、保存或编码分配。
- 不用本地 JSON、历史截图或旧探针结果代替正式运行时响应。
- 设计器入口、模型引用和场景配置变更后运行对应的页面、数据空间和工作流回归。
