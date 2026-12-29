# spark-approval

审批办理的分支、候选人、人数及后继条件。桌面、移动端和命令共同核对同一原查询，禁止从候选范围推断任务审批权。

只从 `@spark-appworks/spark-approval` 导入。

## 使用和验证

[handling-people](src/input/handling-people.ts) 与[宿主调用](../../src/platform-adapters/resources/system/workflow/manage/flow-run-page/input/approval-input-workspace.ts)对应。人员范围不扩大，办理前另核表单回执和步骤。

[普通退回](src/flow-run-handle-options.ts)要求唯一的历史列表和可辨认的各步原键。展示文本、重复键和相互冲突的列表均不能开放动作。

[交接查证](src/step-handover.ts)由[工作台历史查询](../../src/platform-adapters/resources/system/workflow/manage/flow-run-page/query/history-binding.ts)接收。传入当次服务图、本人原步骤及 `ApprovalHandoverScope`。按完整图以及本人可见的原始行核对交接。普通撤回时只核下列可独立确定的事实。换人、换业务、视图释放或字段失权时撤回结果。

- 首步要求原行及图均明确空前序，原流程的 `CrtUserID` 与收发人相同，且无前序连线。首步通常已办。退回待重办须另核指向该步的退回记录和待办状态。返回 `previous: null`，缺字段、遮蔽和读不到前序都不能当作首步。
- 普通前序与直接后继分别由 `predecessor` 和 `next` 交付。汇合需一条主来源和明确的贡献连线。接收方从 `mergeSources` 核对可见来源，贡献方从 `mergeTargets` 核对可见后继，双方独立查询。退回引用不计入普通交接。
- `rollbacks` 按每条正式退回记录分组。原步骤、退回记录、恢复目标都可读时，按 `ROLLBACK` 和 `ROLLBACK_TARGET` 校对，区分普通退回和向后连线。恢复转交同时核图上的退回记录到后继的 `FLOW`、后继 `LastStepID` 指向的原目标及收发节点。反复退回同一目标也逐次列明。`waiting` 仅描述目标当前状态。
- 普通撤回关闭原子步并重开原发送步骤。历史仅提示 `REVOKE_RESUME_UNKNOWN` 时，`revocations` 只列原查询和历史图均可确认的直接撤回记录。核两端警告、实例、状态、收发人及唯一普通连线。隐藏执行人不补全。此时不返回普通后继或退回重办链，不能把另一个新步骤配给某次撤回。其他警告或两端不符均拒收。
- 交接不授予办理权。不可见分支不从历史图补齐，也不据此判定签收、整笔结束或本次提交归属。

[后继回读](src/input/branches.ts)接收本次提交的节点、所选人员及原步骤可见的直接后继。`captureFlowRunSuccessors` 接收已选目标和提交前同一实例已见的正式步骤键集合（`ReadonlySet<string>`）。每笔命令共用一次捕获，原办理人、决定与查询权限复核通过后，再传本次可见后继。原分支和所选人对应的步骤可新增或推进状态，缺失、换键或改配时撤下本次结论，恢复原键后可重新读取。核实结束步骤还须读到明确为空的执行人。已普通撤回的无人员结束记录有可见的撤回执行人，键交给 `revokedEndStep` 并置空 `endStep`，整笔实例状态另查。本次仍可见的旧后继单列在 `priorSteps`，不占本次分支、接收人或结束步骤名额。新出现的记录只说明两次查询的差异。[办理页](../../src/platform-adapters/resources/system/workflow/manage/flow-run-page/query/handling-readback.ts)使用 `handlingSuccessors` 按原实例、上一步、本人发送和交接类型查询，保留抢签、强退、强撤和驳回。工作台已办列表仍按自己的状态筛选。用 `readApprovalStepCode` 读取整数或等值十进制文本，`STATUS`、`StepState`、`Executor` 与接收人共同决定办理结果。不可见的执行人不能从接收人推算。

结束节点按原选项的 `TYPEID` 9 与对应人员配置识别。明确零人数且不可扩选时，`userList` 可以是 null，提交 `ExecUserList: []`。普通节点缺少名单时拒绝。后继的 `stepType` 必传，`userId` 为空串表示可见且无接收人，null 表示未核实。只有所选结束节点上唯一的已办无人员普通步骤才交付 `endStep`。分支对照 `alignment` 只说明可见记录和原选择是否一致。办理页通过同一工作台的 `handlingInstance` 按原业务行另查实例状态。

确认后或失联时，桌面端和移动端都可用“核验原办理结果”重新查询。只按原提交范围逐步显示办理事实。一个接收人有多个后继时不裁决有效次数。已读、后继存在和接收人本人办理各有不同含义，均不能替代原请求回执。

在根目录运行 `pnpm --filter @spark-appworks/spark-approval run test:run` 验证包内合同。
