# 03-07-09 外部服务接入包

[03-07 批量、流程与外部能力选配](03-07-business-options.md) · 包项目 · [项目合同 · capability-integration](../../docs/architecture/appworks-project-planning/platform-capability-projects.md#p19)

[逐项查看已有功能、缺口和建设计划](03-07-09-02-external-outcomes.md#现状与建设计划) · [从现有包反查](00-appworks-plan.md#从现有包查建设计划)

## 目标与边界

经正式执行能力核受理、终态和接收范围。超时或外部受理不能当作完成。

## 责任与前置

**外部服务负责人** 牵头。准备获准输入、服务目标、原请求与查询条件。仅在应用选用时纳入。发布前确认固定依赖，调用前核正式执行能力。

直接依赖按包合同核对。[03-04-03 基础类型与结果约定包](03-04-03-foundation.md)、[03-04-05 数据空间包](03-04-05-data-space.md)、[03-04-06 正式服务合同包](03-04-06-service-contracts.md)。

## 工作内容

| 编号 | 功能 | 输入 | 办理 | 输出与接收方 | 失败判定 |
| --- | --- | --- | --- | --- | --- |
| 03-07-09-01 <a id="03-07-09-01"></a> | 明确外部服务接入合同 | 获准输入、服务目标、原请求与查询条件 | 经正式执行能力核受理、终态和接收范围 | 页面或下一流程取得可使用的原请求结果 | 超时或外部受理不能当作完成 |
| 03-07-09-02 <a id="03-07-09-02"></a> | [执行外部调用并核结果](03-07-09-02-external-outcomes.md) | 原请求、许可输入和目标 | 交付受理、异步完成、失败与原次查询的衔接 | 调用方可定位原请求并取终态交下游 | 无结果时不自动重复发送 |
| 03-07-09-03 <a id="03-07-09-03"></a> | 验证实际使用 | 本次交付版本及适用范围 | 让外部请求延迟完成并切换当前会话 | 原结果只关联原企业和调用，实际使用独立取证 | 外部已受理即被标成正式完成 |

## 交付与接收

实现分工见[项目合同 · capability-integration](../../docs/architecture/appworks-project-planning/platform-capability-projects.md#p19)。本包负责公开合同和版本，宿主仅装配已选能力。

页面或下一流程取得可使用的原请求结果。由[01-04 运行保障与故障恢复](01-04-operations.md)复验。

受影响的项目为[01-01-05 平台组合宿主项目](01-01-05-platform-host.md)、[03-05-05 SmartBid 标书应用项目](03-05-05-smartbid.md)。变更时按实际采用版本逐个复查。

参与的业务任务为[03-07 批量、流程与外部能力选配](03-07-business-options.md)。按任务核对本项目交付的版本及使用范围。

本包由应用任务按需采用，复用与版本治理见[01-03-02 公共能力平台化](01-03-02-capability-adoption.md)。按[当前实现与差距](../../docs/architecture/code-map/README.md#project-p19)核对负责的实现、缺口和受影响消费者。

参与的数据交接见[标准组件及公共能力平台化](../../docs/architecture/appworks-project-planning/requirements-traceability.md#t-18)、[外部业务能力](../../docs/architecture/appworks-project-planning/requirements-traceability.md#t-30)。

## 验收标准

供给核对见[外部能力接入](03-07-business-options.md#03-07-04)（[能力选配与复用](../../docs/architecture/appworks-project-planning/requirements-traceability.md#i-07) · [办理能力](../../docs/architecture/appworks-project-planning/project-governance-regression.md#a-14)），接收复验见[公共运行与运维](01-04-operations.md#01-04-01)（[运维移交](../../docs/architecture/appworks-project-planning/requirements-traceability.md#i-08) · [运维及恢复](../../docs/architecture/appworks-project-planning/project-governance-regression.md#a-15)）。按[供给与首验依据](../../docs/architecture/appworks-project-planning/platform-capability-projects.md#handoff-p19)分别留证。

原结果只关联原企业和调用，实际使用独立取证。保留本次输入、实际版本、作用范围和接收人核验记录。包内定向检查和跨包消费分别取证，涉及服务时另核正式结果。

## 异常与恢复

缺终态先交服务方查原请求，禁止自动重发。外部服务负责人记录受影响对象和原版本，补齐依据后从原消费入口复验。
