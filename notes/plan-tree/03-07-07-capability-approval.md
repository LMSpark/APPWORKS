# 03-07-07 审批办理包

[03-07 批量、流程与外部能力选配](03-07-business-options.md) · 包项目 · [项目合同 · capability-approval](../../docs/architecture/appworks-project-planning/platform-capability-projects.md#p17)

[逐项查看已有功能、缺口和建设计划](03-07-07-02-decision-tracking.md#现状与建设计划) · [从现有包反查](00-appworks-plan.md#从现有包查建设计划)

## 目标与边界

提交本次决定并核并发裁决与接收环节。待办消失不能证明本人的决定成功。

## 责任与前置

**审批业务负责人** 牵头。准备当前任务、流程实例、本人范围和决定条件。仅在应用选用时纳入。发布前确认固定依赖，调用前核正式执行能力。

直接依赖按包合同核对。[03-04-03 基础类型与结果约定包](03-04-03-foundation.md)、[03-04-05 数据空间包](03-04-05-data-space.md)、[03-07-06 业务流程包](03-07-06-capability-process.md)。

## 工作内容

| 编号 | 功能 | 输入 | 办理 | 输出与接收方 | 失败判定 |
| --- | --- | --- | --- | --- | --- |
| 03-07-07-01 <a id="03-07-07-01"></a> | 明确审批办理合同 | 当前任务、流程实例、本人范围和决定条件 | 提交本次决定并核并发裁决与接收环节 | 申请方和后续办理人取得对应的正式决定 | 待办消失不能证明本人的决定成功 |
| 03-07-07-02 <a id="03-07-07-02"></a> | [提交本人决定并追踪](03-07-07-02-decision-tracking.md) | 任务键、预期状态和本人许可 | 按条件提交决定并核对原操作、任务终态及后继环节 | 下一办理人取得本次决定及原对象引用 | 竞争失败保留真实影响和最终裁决 |
| 03-07-07-03 <a id="03-07-07-03"></a> | 验证实际使用 | 本次交付版本及适用范围 | 在适用审批流程时用两人竞争办理同一任务 | 只认权威终态及相应原次，下游实际接到正确决定 | 把其他人的决定记为本人成功 |

## 交付与接收

实现分工见[项目合同 · capability-approval](../../docs/architecture/appworks-project-planning/platform-capability-projects.md#p17)。本包负责公开合同和版本，宿主仅装配已选能力。

申请方和后续办理人取得对应的正式决定。由[02-02 应用使用与资源共享](02-02-app-use.md)复验。

受影响的项目为[01-01-05 平台组合宿主项目](01-01-05-platform-host.md)。变更时按实际采用版本逐个复查。

参与的业务任务为[03-07 批量、流程与外部能力选配](03-07-business-options.md)。按任务核对本项目交付的版本及使用范围。

本包由应用任务按需采用，复用与版本治理见[01-03-02 公共能力平台化](01-03-02-capability-adoption.md)。按[当前实现与差距](../../docs/architecture/code-map/README.md#project-p17)核对负责的实现、缺口和受影响消费者。

参与的数据交接见[标准组件及公共能力平台化](../../docs/architecture/appworks-project-planning/requirements-traceability.md#t-18)、[流程和审批](../../docs/architecture/appworks-project-planning/requirements-traceability.md#t-28)。

**同次后继复查。** [原次比对](../../packages/spark-approval/src/input/branches.ts#L160)保留明确属于其他节点或人员的步骤键，中途消失再出现也不能改认所选人。首次接收人不可读时允许后续补证，[页面复核](../../tests/runtime/page/structured-config/workflow/flow-run-page/flow-run-page-mount.test.ts#L1140)失败不重发。

**明确审批办理合同。** 审批业务负责人向申请方和后续办理人交接。现行命令在提交和三种退回前重查本人原待办。按[正式接口登记](../../backend-api-contracts/endpoints.ts#L469-L510)，提交使用流程实例、当前步骤和业务行等参数，参考控制器的提交成功值为 ok。宿主定向测试通过 184 项，覆盖原实例与步骤派发以及待办消失、换人和歧义时拒绝派发。本轮未取得关联原任务、办理人及原次的正式裁决和双方接收记录。恢复时由审批服务方先提供已授权可独立回读的原次样本及裁决映射，再由审批业务负责人交给双方逐项核对。

**验证实际使用。** 审批业务负责人向采用审批能力的应用方交接。[宿主命令测试](../../tests/runtime/page/structured-config/workflow/flow-run-page/command/flow-run-command-binding.test.ts#L641)通过待办变更反例，验证范围截至宿主派发。实服同任务双人竞争的胜负、原次与权威终态、下游实际接收均待取证。恢复时由授权验证方从已有同任务双人竞争样本分别回读两人的原次结果，按原实例与步骤匹配正式决定和后继任务，再由应用方核对实际接收。原次不明时仅查原任务，禁止重复派发。

## 验收标准

供给核对见[流程与审批](03-07-business-options.md#03-07-02)（[能力选配与复用](../../docs/architecture/appworks-project-planning/requirements-traceability.md#i-07) · [办理能力](../../docs/architecture/appworks-project-planning/project-governance-regression.md#a-14)），接收复验见[申请、开通与撤销](02-02-app-use.md#02-02-02)（[工单办理](../../docs/architecture/appworks-project-planning/requirements-traceability.md#i-06) · [使用授权](../../docs/architecture/appworks-project-planning/project-governance-regression.md#a-05)）。按[供给与首验依据](../../docs/architecture/appworks-project-planning/platform-capability-projects.md#handoff-p17)分别留证。

只认权威终态及相应原次，下游实际接到正确决定。保留本次输入、实际版本、作用范围和接收人核验记录。包内定向检查和跨包消费分别取证，涉及服务时另核正式结果。

第 1008 批（03-07-07-01，本人待办和命令派发）。[打开参数](../../src/platform-adapters/resources/system/workflow/manage/flow-run-page/command/handling-waiting.ts#L30)要求完整查询中只有一条本人待办。表单处理后，[审批命令](../../src/platform-adapters/resources/system/workflow/manage/flow-run-page/command/runtime-bindings.ts#L87)在提交、按历史退回、强制退回、退回发起人之前，按原实例、步骤和登录人[独立重查原待办](../../src/platform-adapters/resources/system/workflow/manage/flow-run-page/command/handling-waiting.ts#L62)。核原任务键、办理人、模型、节点、步骤及实例，保留原查询和参数，释放临时视图。目标变化、结果不全、不可读或查询失败均按未发送处理，不占用未知命令，也不自动重发。追加与撤回仍按各自合同。[竞争与恢复](../../tests/runtime/page/structured-config/workflow/flow-run-page/command/flow-run-command-binding.test.ts#L625)和[查询异常](../../tests/runtime/page/structured-config/workflow/flow-run-page/command/flow-run-command-binding.test.ts#L651)只验到本地派发前。两次查询之间变化可被发现，最后一次读取到服务写入之间仍须服务端按预期状态、本人资格和原任务条件裁决。待办消失不能判断谁已办理，仍须以原次回执、终态和下游实际接收分别核验。

## 异常与恢复

按原任务查竞争结果，禁止重复审批。审批业务负责人记录受影响对象和原版本，补齐依据后从原消费入口复验。
