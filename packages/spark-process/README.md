# spark-process

按 `@spark-appworks/spark-process` 导入，两类设计共用结构、身份和折线校验。输入为原图文本、已由原视图确认的节点与连线，输出为布局投影或修改后的文本。仅依赖公共原语和 JSON 文档包。

## 技术工作流

宿主先从同一工作流的完整查询中核对权限、节点和连线身份。新增或保存连线用 `assertWorkflowConnection` 核方向、重复和成环。修改原边时先排除该连线键。`workflowInputAncestors` 只查目标的上游，删除预览先排除已指定的节点和边。`workflowExecutionOrder` 从正式起点列出可达节点，供宿主核完整范围与条件。同一来源经多条路径汇合时只出现一次。不同连线键重复登记同一对有向端点时，受影响的输入和试跑拒绝采用。

`WorkflowLayoutDocument.read` 严格检查原图。`arrange` 将本次移动或自动排版合并为一组，拒绝重复补丁、键类型变化和非有限坐标。保留未知属性。`remove` 只移除正式命令明确指定的图项。键类型不同或重复时整批拒绝，避免同名字符串误删数字键。

正式手动执行使用 `prepareWorkflowRun`，原业务主键和 `event` 必传。普通执行显式传 `null`，按事件核对时传物理字段名和本次事件键。只序列化主键，`readWorkflowOutput` 按同一目标核同步起始输出。同步回包不含实例键。

宿主从已授权的原始业务行提取事件，派发前核对此事件是否已有可见起始记录，派发后及独立重开都查原事件、起始执行、正式实例和步骤。`readWorkflowEvent` 的 `inspectSteps` 区分起始输入、共享输入、未核输入，并逐步报告可见输出是否包含相同的主键和事件键。共享参数表无法证明直接连线、人工签收或实际采用的定义版本。原命令失联后保持结果待核，只读复核。

### 重开同一行的不同事件

`createWorkflowRunSequence` 由同页的场景、模型、业务主键和定义共同定位。只在同步核到原行业务事件后登记。前次完整查询零命中或步骤尚在运行时，用户选中新事件，`prepare` 先用前次事件复查。原定义和登记、起点、已见实例及逐次执行均须一致，所有已见步骤仍可见且成功，才可进入新事件的单独确认和派发前查重。每次可信复核都保留首次出现的实例、起始执行和新增步骤键。缺旧步骤时仍记录本次新键。同键状态可推进，换键或改挂节点不能放行。取消保留前次身份，不消费新事件。失联、歧义、查询失败或明确失败保留派发锁。旧事件永不重发。

- 当前事件用 `selectWorkflowEventExecution`。宿主先按起点和事件文本筛选，最多读一页 20 条且必须完整。包内只认该起点数组中物理事件列与业务主键命中的行。备注和其他节点同值不算命中，多个执行命中时只按原行已经持有的正式引用核对，不从候选中任选一条。可见零条不证明服务端幂等。
- 业务行同时保存当前事件与正式实例时，声明 `lookup=event-instance`、`instanceField`、`eventField`。持有后继执行号时用 `lookup=event-step`、`executionField`、`eventField`。两种方式都从授权行读取原值，按实例键与唯一起点查证，不做文本搜索。原行已改事件、引用变化或所选记录不属于同一次执行均停止，不能改按历史核对。`readWorkflowEvent` 必须显式给出 `instanceId`，仅通过起始执行号或候选查证时传 `null`。
- 历史事件用 `readRecordedWorkflowEvent`。定义、实例、起始执行、物理事件列和业务主键必传。事件值从此执行的输入提取，成功时核同序输出。原行重复、起点改绑或证据不完整时停止核查。
- [已发布业务按钮](../../src/platform-adapters/resources/shared/business-file-host.ts)使用 `business.verifyWorkflow`。原行保存正式实例号时，声明 `lookup=instance`、`instanceField` 和 `eventField`。若原行保存起始执行号，则用 `lookup=history`、`executionField` 和 `eventField`。两种引用不可混用。实例按原定义的唯一可见起点读回。历史步骤可交付给 `resultPath=steps`，不改变原行或当前事件。
- `inspectSteps` 返回的每行带 `startExecutionId` 和 `eventState`。当前核查为 `matched`，历史为 `historical`。两种结果都不带业务正文或事件值。步骤的 `eventOutput` 只描述同一输出行中这两个值的出现情况。
- 接收方按历史查特定后继用 `lookup=step`，同时查当前事件用 `lookup=event-step`。两次后继点查及中间两次实例明细的执行键、状态、输入和输出须一致。`selectWorkflowHandoff` 按声明的事件来源核对同一实例与指定执行。输出只含这一条步骤。多个执行共用同一节点时，不能按节点选取。
- 定义变更前后用 `readWorkflowHistoryPage` 比较服务报告的可见总数和按正式键排序的首页键集。即使两次在途查询都为空，也可能出现已结束的新执行。总数和首页相同只表明未发现变化，不能据此删除历史或断定已经停发。

## 审批图

`ApprovalLayout.read` 兼容历史的二次 JSON 编码。`project` 只显示当前定义中的对象，缺点、断线不连接。保存前宿主必须拒绝无法解析的非空原文，检查未返回的历史对象和字段权限，用 `matchesEndpoints` 核对正式方向。图形变化不会提交审批、改变实例状态或授予办理权。

在仓库根运行 `pnpm --filter @spark-appworks/spark-process run test:run` 可独立验证。
