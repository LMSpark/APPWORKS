# 03-04-06 正式服务合同包

[03-04 数据空间与来源绑定](03-04-resources.md) · 包项目 · [项目合同 · service-contracts](../../docs/architecture/appworks-project-planning/platform-capability-projects.md#p09)

[逐项查看已有功能、缺口和建设计划](03-04-06-02-service-evidence.md#现状与建设计划) · [从现有包反查](00-appworks-plan.md#从现有包查建设计划)

## 目标与边界

逐操作定义读写条件、并发、分项裁决和回读要求。不得从名称、请求成功或当前同值猜测终态。

## 责任与前置

**服务合同负责人** 牵头。准备服务方确认的范围、节点、资源、原次键及终态语义。交付本包的公开合同、兼容版本和消费者验证记录。

直接依赖按包合同核对。[03-04-03 基础类型与结果约定包](03-04-03-foundation.md)、[03-04-04 结构化数据包](03-04-04-structured-data.md)。

## 工作内容

| 编号 | 功能 | 输入 | 办理 | 输出与接收方 | 失败判定 |
| --- | --- | --- | --- | --- | --- |
| 03-04-06-01 <a id="03-04-06-01"></a> | 明确正式服务合同 | 服务方确认的范围、节点、资源、原次键及终态语义 | 逐操作定义读写条件、并发、分项裁决和回读要求 | 平台适配方能区分拒绝、失败、受理和完成 | 不得从名称、请求成功或当前同值猜测终态 |
| 03-04-06-02 <a id="03-04-06-02"></a> | [交付可验证的服务约定](03-04-06-02-service-evidence.md) | 服务方批准的范围、请求与结果样本 | 形成请求、权限、错误、条件提交和原次查询的版本化约定 | 平台适配可核对正式字段、状态与错误分类 | 缺正式原次查询能力时列缺口，不猜接口 |
| 03-04-06-03 <a id="03-04-06-03"></a> | 验证实际使用 | 本次交付版本及适用范围 | 按同一原申请键让申请方和审核方独立核决定 | 竞争决定只生效一次，拒绝理由按本人范围可查 | 同值回读或通用成功提示被当作原次证据 |

## 交付与接收

实现分工见[项目合同 · service-contracts](../../docs/architecture/appworks-project-planning/platform-capability-projects.md#p09)。本包负责公开合同和版本，宿主仅装配已选能力。

平台适配方能区分拒绝、失败、受理和完成。由[02-02 应用使用与资源共享](02-02-app-use.md)复验。

受影响的项目为[01-01-04 平台服务适配包](01-01-04-platform-adapters.md)、[03-07-09 外部服务接入包](03-07-09-capability-integration.md)、[01-01-05 平台组合宿主项目](01-01-05-platform-host.md)。变更时按实际采用版本逐个复查。

参与的业务任务为[01-01 企业开通与登录](01-01-access.md)、[01-02 平台管理与应用授权](01-02-governance.md)、[03-04 数据空间与来源绑定](03-04-resources.md)。按任务核对本项目交付的版本及使用范围。

直接协作的平台功能为[01-01-01 企业接入与生命周期](01-01-01-tenant-lifecycle.md)、[01-02-02 应用使用授权](01-02-02-application-entitlement.md)。按[当前实现与差距](../../docs/architecture/code-map/README.md#project-p09)核对负责的实现、缺口和受影响消费者。

参与的数据交接见[认证前入口与人员会话](../../docs/architecture/appworks-project-planning/requirements-traceability.md#t-02)、[平台管理应用绑定租户](../../docs/architecture/appworks-project-planning/requirements-traceability.md#t-03)、[企业发现及使用应用](../../docs/architecture/appworks-project-planning/requirements-traceability.md#t-06)、[数据、文件与命令的原次结果](../../docs/architecture/appworks-project-planning/requirements-traceability.md#t-23)。

## 验收标准

供给核对见[应用使用授权](01-02-governance.md#01-02-02)（[企业启用](../../docs/architecture/appworks-project-planning/requirements-traceability.md#i-05) · [使用授权](../../docs/architecture/appworks-project-planning/project-governance-regression.md#a-05)），接收复验见[申请、开通与撤销](02-02-app-use.md#02-02-02)（[工单办理](../../docs/architecture/appworks-project-planning/requirements-traceability.md#i-06) · [使用授权](../../docs/architecture/appworks-project-planning/project-governance-regression.md#a-05)）。按[供给与首验依据](../../docs/architecture/appworks-project-planning/platform-capability-projects.md#handoff-p09)分别留证。

竞争决定只生效一次，拒绝理由按本人范围可查。保留本次输入、实际版本、作用范围和接收人核验记录。包内定向检查和跨包消费分别取证，涉及服务时另核正式结果。

## 异常与恢复

缺申请键或状态条件就停对应审核，待服务方补证。服务合同负责人记录受影响对象和原版本，补齐依据后从原消费入口复验。
