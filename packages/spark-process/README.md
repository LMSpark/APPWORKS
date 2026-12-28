# spark-process

按 `@spark-appworks/spark-process` 导入，两类设计共用结构、身份和折线校验。输入为原图文本、已由原视图确认的节点与连线，输出为布局投影或修改后的文本。仅依赖公共原语和 JSON 文档包。

## 技术工作流

宿主先从同一工作流的完整查询中核对权限、节点和连线身份。新增或保存连线用 `assertWorkflowConnection` 核方向、重复和成环。修改原边时先排除该连线键。`workflowInputAncestors` 只查目标的上游，删除预览先排除已指定的节点和边。`workflowExecutionOrder` 从正式起点列出可达节点，供宿主核完整范围与条件。同一来源经多条路径汇合时只出现一次。不同连线键重复登记同一对有向端点时，受影响的输入和试跑拒绝采用。

`WorkflowLayoutDocument.read` 严格检查原图。`arrange` 将本次移动或自动排版合并为一组，拒绝重复补丁、键类型变化和非有限坐标。保留未知属性。`remove` 只移除正式命令明确指定的图项。键类型不同或重复时整批拒绝，避免同名字符串误删数字键。

正式手动执行使用 `prepareWorkflowRun`，原业务主键和 `event` 必传。普通执行显式传 `null`，按事件核对时传物理字段名和本次事件键。只序列化主键，`readWorkflowOutput` 按同一目标核同步起始输出。同步回包不含实例键。

宿主从已授权的原始业务行提取事件，派发前核对此事件是否已有可见起始记录，派发后及独立重开都查原事件、起始执行、正式实例和步骤。`readWorkflowEvent` 的 `inspectSteps` 区分起始输入、共享输入、未核输入，并逐步报告可见输出是否包含相同的主键和事件键。共享参数表无法证明直接连线、人工签收或实际采用的定义版本。原命令失联后保持结果待核，只读复核。

## 审批图

`ApprovalLayout.read` 兼容历史的二次 JSON 编码。`project` 只显示当前定义中的对象，缺点、断线不连接。保存前宿主必须拒绝无法解析的非空原文，检查未返回的历史对象和字段权限，用 `matchesEndpoints` 核对正式方向。图形变化不会提交审批、改变实例状态或授予办理权。

在仓库根运行 `pnpm --filter @spark-appworks/spark-process run test:run` 可独立验证。
