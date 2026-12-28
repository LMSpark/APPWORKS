# spark-approval

审批办理的分支、候选人、人数及后继条件。桌面、移动端和命令共同核对同一原查询，禁止从候选范围推断任务审批权。

只从 `@spark-appworks/spark-approval` 导入。

## 使用和验证

[handling-people](src/input/handling-people.ts) 与[宿主调用](../../src/platform-adapters/resources/system/workflow/manage/flow-run-page/input/approval-input-workspace.ts)对应。人员范围不扩大，办理前另核表单回执和步骤。

[普通退回](src/flow-run-handle-options.ts)要求唯一的历史列表和可辨认的各步原键。展示文本、重复键和相互冲突的列表均不能开放动作。

[普通交接](src/step-handover.ts)由[步骤历史查询](../../src/platform-adapters/resources/system/workflow/manage/flow-run-page/query/history-binding.ts)接收。按本人原步骤、实例、前序和接收节点核对单条普通连线。换人、原行失效、回退、归并或不完整图均不按该交接确认。查到交接不授予审批权，也不能替申请人签收决定。

[后继回读](src/input/branches.ts)接收本次提交的节点、所选人员及原步骤可见的直接后继。[办理页](../../src/platform-adapters/resources/system/workflow/manage/flow-run-page/query/handling-readback.ts)使用 `handlingSuccessors` 按原实例、上一步、本人发送和交接类型查询，保留抢签、强退、强撤和驳回。工作台已办列表仍按自己的状态筛选。用 `readApprovalStepCode` 读取整数或等值十进制文本，`STATUS`、`StepState`、`Executor` 与接收人共同决定办理结果。不可见的执行人不能从接收人推算。

确认后或失联时，桌面端和移动端都可用“核验原办理结果”重新查询。只按原提交范围逐步显示办理事实。一个接收人有多个后继时不裁决有效次数。已读、后继存在和接收人本人办理各有不同含义，均不能替代原请求回执。

在根目录运行 `pnpm --filter @spark-appworks/spark-approval run test:run` 验证包内合同。
