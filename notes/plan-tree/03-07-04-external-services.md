# 03-07-04 外部能力接入

[03-07 批量、流程与外部能力选配](03-07-business-options.md#需求与源码覆盖) · [功能依据](../../docs/architecture/appworks-project-planning/requirements-traceability.md#f-03-07-04)

## 目标与边界

约定获准输入、目标、原请求关联及完成查询条件。调用方核受理与完成，下游以相应正式结果继续办理。

## 责任与前置

**外部服务接入负责人** 牵头。按应用和当前人分别核接口、渠道账号、外部对象及允许的副作用。

## 工作内容

| 编号 | 功能 | 输入 | 办理 | 输出与接收方 | 失败判定 |
| --- | --- | --- | --- | --- | --- |
| 03-07-04-01 <a id="03-07-04-01"></a> | 接口定义和执行 | 正式接口、过滤、参数与目标 | 核可读输入和实际派发，验证返回 | 业务调用人取得原次结果和错误信息 | 错用先前采样或记录受理即结束 |
| 03-07-04-02 <a id="03-07-04-02"></a> | 渠道和小程序 | 账号、申请、模板、安装版本 | 核获准入口、关系和版本实际生效 | 渠道管理员取得独立关联与运行结果 | 不同分页或账号间复用上次关系 |

## 交付与接收

实现分工见[03-07-09 外部服务接入包](03-07-09-capability-integration.md)、[01-01-04 平台服务适配包](01-01-04-platform-adapters.md)。各项的正式要求、源码位置和待验条件按本表编号回查[上级的需求与源码覆盖](03-07-business-options.md#需求与源码覆盖)。

## 验收标准

第 977 批（03-07-04-01）。登记接口命令同时核[原执行域与应用](../../src/platform-adapters/resources/integration/api-management/registered-interface-call-resource.ts#L66)、[参数原查询和编辑值](../../src/platform-adapters/resources/integration/api-management/registered-interface-call-resource.ts#L94)、[接口身份、字段可读性与过滤条件](../../src/platform-adapters/resources/integration/api-management/registered-interface-call-resource.ts#L110)。[实际派发前及返回后](../../src/platform-adapters/resources/integration/api-management/registered-interface-call-resource.ts#L148)各检查一次。发送前变化拒绝派发，已发后变化保留原命令待核，不将迟到结果挂到新输入，核验不重发。

[定向反例](../../tests/runtime/page/integration/api-management/registered-interface-call.test.ts#L215)覆盖同一执行标识切应用、接口改名、修改参数定义、测试值和过滤，以及发送后编辑。仍须验证页面对已显示旧输出的处理。外部终态待服务方提供原请求关联及完成查询，按[外部结果](03-07-09-02-external-outcomes.md#03-07-09-02-04)独立验收。

同名账号跨企业切换，换参数重试，核采样、真实调用、安装和渠道状态各自生效。

## 异常与恢复

外部受理后结果未定，只以原请求续查。账号或模板变更重新核资格。
