# 03-07-09-02 执行外部调用并核结果

[03-07-09 外部服务接入包](03-07-09-capability-integration.md) · [合同与依赖](03-07-09-capability-integration.md#责任与前置) · [节点标准](../../docs/architecture/appworks-project-planning/README.md#节点格式)

[工作内容](#工作内容) · [现状与建设计划](#现状与建设计划) · [验收标准](#验收标准)

## 目标与边界

交付受理、异步完成、失败与原次查询的衔接。调用方可定位原请求并取终态交下游。

## 责任与前置

**外部服务负责人** 牵头。原请求、许可输入和目标。先按上级合同核对依赖和适用版本。只交付应用明确选用的部分。

## 工作内容

| 编号 | 功能 | 输入 | 办理 | 输出与接收方 | 失败判定 |
| --- | --- | --- | --- | --- | --- |
| 03-07-09-02-01 <a id="03-07-09-02-01"></a> | 登记能力 | 接口版本、目标和参数范围 | 区分样本校验、正式调用与允许的副作用 | 建设人获得可使用的操作说明 | 取样隐式触发真实写入 |
| 03-07-09-02-02 <a id="03-07-09-02-02"></a> | 核渠道范围 | 企业、应用、渠道账号和安装状态 | 按正式关系核对象、授权、模板和可用版本 | 应用取得本次许可的执行目标 | 以同名账户跨企业复用 |
| 03-07-09-02-03 <a id="03-07-09-02-03"></a> | 派发与跟踪 | 原请求、正式目标、实际输入 | 由数据空间经注入能力执行，记录受理与外部请求关联 | 运维人能查原次终态 | 页面直接调用第二通道 |
| 03-07-09-02-04 <a id="03-07-09-02-04"></a> | 交付外部结果 | 原次结果及下游凭据 | 分别确认外部完成、业务回读和独立使用 | 原应用按真实状态续办 | 只凭受理提示关闭事项 |

## 交付与接收

实现分工见[当前实现与差距](../../docs/architecture/code-map/README.md#project-p19)。先由本项目验证外部接受、超时与后续查询，再由[01-04 运行保障与故障恢复](01-04-operations.md)接收。核对实际调用的版本、输入、结果及下游使用。

### 现状与建设计划

专题页面与宿主适配承担领域规则，[spark-data](00-appworks-plan.md#package-spark-data)提供数据执行基础。先核应用、账号、参数和副作用，再取原请求终态。外部执行方及业务接收人各自出证。 [判断口径](00-appworks-plan.md#从现有包查建设计划)

| 交付项 | 已有功能与源码 | 优先动作 | 缺口或未证条件 | 建设与接收 |
| --- | --- | --- | --- | --- |
| [03-07-09-02-01](#03-07-09-02-01) 登记能力 | 登记接口核参数行身份，调用记录可刷新。[registered-interface-call-resource.ts 90](../../src/platform-adapters/resources/integration/api-management/registered-interface-call-resource.ts#L90)、[api-interface-list-page.vue 348](../../src/views/features/integration/api-management/ui/api-interface-list-page.vue#L348) | 验证复用 | 同名参数、不可读字段及采样副作用仍需复验 | 切换输入后只允许获准字段，采样不能触发正式外部动作 |
| [03-07-09-02-02](#03-07-09-02-02) 核渠道范围 | 有渠道账号读取及小程序关系过滤。[channels-accounts-resource.ts 58](../../src/platform-adapters/resources/integration/mp-open/channels-accounts-resource.ts#L58)、[my-miniapp-relations.vue 50](../../src/views/features/integration/mp-open/ui/my-miniapp-relations.vue#L50) | 补齐功能 | 账号、安装、申请和模板入口的映射需逐个闭合 | 分别按企业、应用、渠道和外部对象重开，核分页和实际安装版本 |
| [03-07-09-02-03](#03-07-09-02-03) 派发与跟踪 | 已发调用结果未知时阻止直接重发。[registered-interface-call-resource.ts 145](../../src/platform-adapters/resources/integration/api-management/registered-interface-call-resource.ts#L145)、[registered-interface-call-resource.ts 148](../../src/platform-adapters/resources/integration/api-management/registered-interface-call-resource.ts#L148) | 核定合同 | 原请求与外部终态缺完整对账条件 | 服务方明确原请求、外部操作键和结果查询，超时后只查原次 |
| [03-07-09-02-04](#03-07-09-02-04) 交付外部结果 | 有调用记录刷新入口。核验只复用已确认的本次回执，未知时仍报待核。[registered-interface-call-resource.ts 161](../../src/platform-adapters/resources/integration/api-management/registered-interface-call-resource.ts#L161)、[api-interface-list-page.vue 348](../../src/views/features/integration/api-management/ui/api-interface-list-page.vue#L348)、[registered-interface-call-resource.ts 167](../../src/platform-adapters/resources/integration/api-management/registered-interface-call-resource.ts#L167)、[registered-interface-call-resource.ts 168](../../src/platform-adapters/resources/integration/api-management/registered-interface-call-resource.ts#L168) | 验证复用 | 本地刷新不能替代外部执行完成和真实接收 | 按原对象分别查终态、失败残项及下游消费，不跨账号代查 |

## 验收标准

同名渠道分属两个企业。A 受理后超时，切 B 查另一对象，再回 A 取原结果。核正式调用次数和下游状态。

先验本次回执可复用、未知时不自动重发。放弃界面等待不能抹除已派发事实。渠道方给出原请求与外部操作的对应依据后，由获准人员重新查询，区分已受理、外部完成、接收方已使用三种结果。

## 异常与恢复

原结果未知不得再次产生外部操作。契约或授权缺失时只停相关渠道和对象。
