# 03-07-06 业务流程包

[03-07 批量、流程与外部能力选配](03-07-business-options.md) · 包项目 · [项目合同 · capability-process](../../docs/architecture/appworks-project-planning/platform-capability-projects.md#p16)

[逐项查看已有功能、缺口和建设计划](03-07-06-02-process-instance.md#现状与建设计划) · [从现有包反查](00-appworks-plan.md#从现有包查建设计划)

## 目标与边界

关联原实例和当前步骤，分别核执行结果与续转。受理、步骤完成和下游采用分开判断。

## 责任与前置

**流程设计负责人** 牵头。准备流程定义版本、业务对象及步骤条件。仅在应用选用时纳入。发布前确认固定依赖，调用前核正式执行能力。

直接依赖按包合同核对。[03-04-03 基础类型与结果约定包](03-04-03-foundation.md)、[03-04-05 数据空间包](03-04-05-data-space.md)。

## 工作内容

| 编号 | 功能 | 输入 | 办理 | 输出与接收方 | 失败判定 |
| --- | --- | --- | --- | --- | --- |
| 03-07-06-01 <a id="03-07-06-01"></a> | 明确业务流程合同 | 流程定义版本、业务对象及步骤条件 | 关联原实例和当前步骤，分别核执行结果与续转 | 下一环节能按原对象接收获准输入 | 受理、步骤完成和下游采用分开判断 |
| 03-07-06-02 <a id="03-07-06-02"></a> | [推进流程实例](03-07-06-02-process-instance.md) | 流程版本、原事项与条件 | 实现步骤命中、原实例状态读取及后继交接 | 下一步接收原对象和获准办理范围 | 未确认当前步骤结果时不得重复续转 |
| 03-07-06-03 <a id="03-07-06-03"></a> | 验证实际使用 | 本次交付版本及适用范围 | 用同一事项复核步骤切换及未选流程的路径 | 流程实例与原业务引用相符，普通应用不被强加审批 | 用受理回执代替步骤完成证据 |

## 交付与接收

实现分工见[项目合同 · capability-process](../../docs/architecture/appworks-project-planning/platform-capability-projects.md#p16)。本包负责公开合同和版本，宿主仅装配已选能力。

下一环节能按原对象接收获准输入。由[03-07 批量、流程与外部能力选配](03-07-business-options.md)复验。

受影响的项目为[03-07-07 审批办理包](03-07-07-capability-approval.md)、[01-01-05 平台组合宿主项目](01-01-05-platform-host.md)。变更时按实际采用版本逐个复查。

参与的业务任务为[03-07 批量、流程与外部能力选配](03-07-business-options.md)。按任务核对本项目交付的版本及使用范围。

本包由应用任务按需采用，复用与版本治理见[01-03-02 公共能力平台化](01-03-02-capability-adoption.md)。按[当前实现与差距](../../docs/architecture/code-map/README.md#project-p16)核对负责的实现、缺口和受影响消费者。

参与的数据交接见[标准组件及公共能力平台化](../../docs/architecture/appworks-project-planning/requirements-traceability.md#t-18)、[流程和审批](../../docs/architecture/appworks-project-planning/requirements-traceability.md#t-28)。

### 事件复查与结果归属（2026-12-31）

本批只审阅控制器已应用的现有候选差异，未重放事件、未覆盖生产代码和正式断言。候选以流程定义版本、原业务对象、当前步骤和结果视图为边界，隔离证据不替代主仓最终实测或正式服务验收。

- 明确业务流程合同：业务流程校验结果保留原对象、定义和当前性证明，动作执行器只在同一目标视图、同一命令和同一投影仍为最新且原证明失效时撤回该投影；动作确认反例覆盖其他视图、其他命令、变更行、普通未证明结果、迟回新结果和独立结果的保留。接收方为流程设计负责人和控制器，正式流程实例、步骤完成和下一环节按原对象接收仍待主仓目标及服务证据核实。[流程校验](../../src/platform-adapters/resources/structured-config/workflow-definition/business-run.ts) [动作撤回](../../packages/spark-component/src/page/actions/action-executor.ts) [动作反例](../../packages/spark-component/src/tests/runtime/action-confirmation.test.ts)
- 验证实际使用：同一发布页的步骤切换和撤权复查覆盖迟回不得清除新结果、其他视图或命令，普通应用不强加审批；夹具同时确认失败复查不再次派发流程命令。接收方为应用业务负责人和控制器，当前只证明本地候选路径，实际消费方、正式接口调用、流程实例回读、下游处理及业务签收未验。[事件复查夹具](../../tests/runtime/page/structured-config/catalog/workflow-event-review.fixture.ts) [业务页夹具](../../tests/runtime/page/runtime/business-file.fixture.ts) [流程合同](../../docs/architecture/appworks-project-planning/platform-capability-projects.md#p16)

工程状态为外部。隔离日志记录首轮反例失败后已完成修复和复验，但不计为当前主仓或正式服务通过；控制器仍须按原工作令执行既定最终目标。若复验或实际消费取证发现原对象、当前步骤、定义版本或下游采用不一致，只撤对应步骤，先查原实例并按原消费入口恢复，不重跑事件。

## 验收标准

供给核对见[流程与审批](03-07-business-options.md#03-07-02)（[应用建设](../../docs/architecture/appworks-project-planning/requirements-traceability.md#i-03) · [办理能力](../../docs/architecture/appworks-project-planning/project-governance-regression.md#a-14)），接收复验见[流程与审批](03-07-business-options.md#03-07-02)（[能力选配与复用](../../docs/architecture/appworks-project-planning/requirements-traceability.md#i-07) · [办理能力](../../docs/architecture/appworks-project-planning/project-governance-regression.md#a-14)）。按[供给与首验依据](../../docs/architecture/appworks-project-planning/platform-capability-projects.md#handoff-p16)分别留证。

流程实例与原业务引用相符，普通应用不被强加审批。保留本次输入、实际版本、作用范围和接收人核验记录。包内定向检查和跨包消费分别取证，涉及服务时另核正式结果。

第 1007 批（03-07-06-03，按需装配与步骤切换）。[审批工作台](../../src/platform-adapters/resources/system/workflow/manage/flow-run-page/query/runtime-bindings.ts#L32)仅为正式场景提供办理选项、人员候选、自动后继、追加选项、追加候选和两种状态字典。按[原视图登记](../../src/platform-adapters/resources/system/workflow/manage/flow-run-page/query/runtime-bindings.ts#L92)在装配及查询期间核场景、表、默认视图及其所属实例。普通应用可将同名表绑定自己的正式业务模型。[普通应用及七个同名反例](../../tests/runtime/page/structured-config/workflow/flow-run-page/command/flow-run-command-binding.test.ts#L546)验证业务行能读、未装配审批命令、误用工作台工厂时在请求前拒绝。[同一事项换步骤](../../tests/runtime/page/structured-config/workflow/flow-run-page/command/flow-run-command-binding.test.ts#L587)保留 WF1、FM1、BUS1 和 F1，从 S1 换到 S2 后不接收迟到的 S1 选项，S2 独立读取。原选项或后继视图被替换时零派发，恢复后只按原步骤查询一次。该布尔结果只表示是否允许自动后继。正式步骤完成与下游接收还须按原实例、步骤和业务键在实服独立核对。

## 异常与恢复

续转未知先查原实例，不重复开始流程。流程设计负责人记录受影响对象和原版本，补齐依据后从原消费入口复验。
