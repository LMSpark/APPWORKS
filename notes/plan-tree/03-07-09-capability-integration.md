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

第 1015 批（03-07-09-01，接口定义与原请求）。登记接口的[调用命令](../../src/platform-adapters/resources/integration/api-management/registered-interface-call-resource.ts#L105)在核对提供方及名称后，从原数据空间按接口键 pid [独立重查全部输入定义](../../src/platform-adapters/resources/integration/api-management/registered-interface-call-resource.ts#L313)。仅投影 parid、pid、parname、parzdtype，核总数、可读性、唯一键和逐项一致性。原查询即使为空也要重查，不能按旧参数键过滤。行顺序及其他接口的变动不影响本次调用，测试值只取本次编辑，不用新查询覆盖。读取期间换域、权限不足、定义变化或输入变化均不派发。已发后原键变化不展示迟到结果，不重发。

[参数竞争及恢复](../../tests/runtime/page/integration/api-management/registered-interface-call.test.ts#L373)、[输入乱序与草稿](../../tests/runtime/page/integration/api-management/registered-interface-call.test.ts#L397)、[切域及迟到](../../tests/runtime/page/integration/api-management/registered-interface-call.test.ts#L413)、[页面调用和重新设置输出](../../tests/runtime/page/api-provider/api-pages.interface.test.ts#L981)、[字段不可读](../../tests/runtime/page/api-provider/api-pages.interface.test.ts#L1007)均为本地验证。实际服务仍须在执行时核定义版本和本次授权，前置检查无法排除最后一次查询后的竞争。

[调用输出](../../src/views/features/integration/api-management/ui/interface-list/rule.json#L114)和[挂载用例](../../tests/runtime/page/api-provider/api-pages.interface.test.ts#L1024)区分本次接口返回、结果未知和外部终态。放弃本地等待不撤销外部操作，后续明确新调用会产生新请求。现行 [FormData](../../backend-api-contracts/endpoints.ts#L321) 与 [Body](../../backend-api-contracts/endpoints.ts#L335) 返回未约定外部终态，不能从任意业务字段推导已完成。服务方补原请求、外部操作和接收记录的正式关联后，再按原域核查实际次数、终态及下游使用。

第 1020 批（03-07-09-03）。[运行域](../../src/platform-adapters/api/lowcode-api.ts#L170)区分当前企业、登录人、应用及会话代次。[登记命令](../../src/platform-adapters/resources/integration/api-management/registered-interface-call-resource.ts#L153)在派发后遇到异常时先记原次待核，再核原域及原输入的读取证明。已失效时只提示回到原域核对原请求，不把旧错误原文或异常对象交给当前页面。原域、输入仍有效时保留本次错误说明。两种情况均不重发。

[同一应用的两次挂载](../../tests/runtime/page/api-provider/api-pages.interface.test.ts#L1171)使用相同提供方、接口键及输入。A 发出后等待，B 在独立实例调用并先收到结果，随后 A 成功、业务拒绝或传输异常。仅原命令保留待核，两个页面都不显示 A 的迟到内容。B 采用自己的回执生成输出草稿，核两次派发的企业头各一次、应用头相同、无额外写入。[输入或执行域变化](../../tests/runtime/page/integration/api-management/registered-interface-call.test.ts#L463)另核原命令键与日志。命令底座验证见[SPARK Data 提交用例](../../packages/spark-data/src/tests/dataset/command/data-set-command-submit.test.ts#L95)。

这是本地挂载及命令证据。按[运维交接](01-04-operations.md#01-04-01)仍需服务方提供原请求和外部操作映射、实际版本及原域终态，接收方独立核使用记录。同应用双企业不能替代两个不同应用对公共能力的复验。

本轮交接（2027-01-01）。[采样结果](../../src/platform-adapters/resources/integration/api-management/registered-interface-call-resource.ts#L119)在请求输入失效时立即撤销采用资格，恢复原值不能重新采用。原命令保留，只有明确调用才能提供新结果。[明确外部服务接入合同](../../src/platform-adapters/api/platform/resources/integration/registered-interface-call-api.ts#L35)按 Body 或 FormData 仅发送已捕获的提供方、接口、输入和结果过滤，正常调用、未保存身份、无效 JSON、输入定义不完整、未知请求类型、重复参数、执行域或输入变化均按当前命令阻断或保留原次待核。[验证实际使用](../../tests/runtime/page/api-provider/api-pages.interface.test.ts#L1034)在页面上区分已收到回包和结果未知，[同一应用的两次挂载](../../tests/runtime/page/api-provider/api-pages.interface.test.ts#L1171)验证不同企业迟到回包只留原命令，不污染新会话；接收方为业务调用人、外部服务接入负责人和下游复核人。

本轮未访问正式服务、未写入业务数据。后端全景手册及仓内接口合同只证明两个调用端点返回 AjaxResult，不提供原请求关联键、外部操作终态查询或接收记录；恢复首项是由服务负责人补充同一执行域的原请求映射、实际版本、终态和下游接收记录，再由业务调用人按原请求独立重开核对结果并由接收方确认实际使用，期间禁止重发。

## 异常与恢复

缺终态先交服务方查原请求，禁止自动重发。外部服务负责人记录受影响对象和原版本，补齐依据后从原消费入口复验。
