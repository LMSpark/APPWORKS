# 01-01-04 平台服务适配包

[01-01 企业开通与登录](01-01-access.md) · 包项目 · [项目合同 · platform-adapters](../../docs/architecture/appworks-project-planning/platform-capability-projects.md#p10)

[逐项查看已有功能、缺口和建设计划](01-01-04-02-service-adaptation.md#现状与建设计划) · [从现有包反查](00-appworks-plan.md#从现有包查建设计划)

## 目标与边界

适配入口读取及执行能力，由组合宿主按范围注入。不得把适配器变成页面的第二套读写通道。

## 责任与前置

**平台适配负责人** 牵头。准备正式服务合同、会话、当前人、应用与资源范围。交付本包的公开合同、兼容版本和消费者验证记录。

直接依赖按包合同核对。[03-04-03 基础类型与结果约定包](03-04-03-foundation.md)、[03-04-04 结构化数据包](03-04-04-structured-data.md)、[03-04-05 数据空间包](03-04-05-data-space.md)、[03-04-06 正式服务合同包](03-04-06-service-contracts.md)。

## 工作内容

| 编号 | 功能 | 输入 | 办理 | 输出与接收方 | 失败判定 |
| --- | --- | --- | --- | --- | --- |
| 01-01-04-01 <a id="01-01-04-01"></a> | 明确平台服务适配合同 | 正式服务合同、会话、当前人、应用与资源范围 | 适配入口读取及执行能力，由组合宿主按范围注入 | 应用壳获得本人入口，数据空间获得正式执行与查询结果 | 不得把适配器变成页面的第二套读写通道 |
| 01-01-04-02 <a id="01-01-04-02"></a> | [适配正式执行与会话](01-01-04-02-service-adaptation.md) | 服务合同、认证范围与获准资源 | 封装入口读取和执行结果映射，由宿主注入所需端口 | 数据空间获取带原范围及目标的执行结果 | 适配不新增页面直连通道 |
| 01-01-04-03 <a id="01-01-04-03"></a> | 验证实际使用 | 本次交付版本及适用范围 | 核对两家企业请求的实际范围和来源 | B 带 A 引用在查目标前被拒，旧会话结果不串入新会话 | 切企后旧响应污染新会话或重投旧请求 |

## 交付与接收

**入口读取与导航投影。** 当前[组合宿主](../../src/main.ts#L336)分别注入发布回执、场景加载和导航读取。[一次性授权视图](../../src/platform-adapters/resources/shared/navigation-authorization-resource.ts#L38)分开记录执行应用和目标应用及导航根，复核原范围后返回本人入口结果，释放临时数据集。无权、读取失败和确认空菜单须分别交付。平台系统菜单来自[本地登记](../../src/platform-adapters/application-access/system-navigation.ts#L67)，个人治理入口仍待服务方确认。

[平台适配](../../src/platform-adapters/application-access/lowcode-navigation.ts#L606)按原会话范围读取正式蓝图和本人入口，核服务目标及场景。[宿主装配](../../src/platform-adapters/application-access/lowcode-navigation.ts#L493)通过[应用壳公开入口](../../packages/spark-app/src/index.ts#L157)提交同一应用的蓝图、个人授权和目标核验条件。应用壳负责按节点求交、核祖先和投影层级，宿主将投影装配为运行菜单交[动态路由](../../packages/spark-app/src/router/dynamic.ts#L456)。由[生成菜单并核直达](01-01-03-02-navigation-entry.md#01-01-03-02-02)接收，核同名节点、隐藏任务、维护祖先、换人及撤权后的菜单、首页和路由。切换时删除旧投影路径，禁止应用壳反向导入平台适配器。

**执行与原次结果。** [装配器](../../src/platform-adapters/data-space/assembler.ts#L289)按表资源和模型策略绑定执行能力。页面只消费本次视图，查询失败即停用旧结果。保存只交本次已捕获的行和字段，文件和命令独立确认。结果未知由原执行方按原次查证，缺正式查证合同的操作保持待核，不向新企业同键重发。

实现分工见[项目合同 · platform-adapters](../../docs/architecture/appworks-project-planning/platform-capability-projects.md#p10)。本包负责公开合同和版本，宿主仅装配已选能力。

应用壳获得本人入口，数据空间获得正式执行与查询结果。由[03-04 数据空间与来源绑定](03-04-resources.md)复验。

受影响的项目为[01-01-05 平台组合宿主项目](01-01-05-platform-host.md)。变更时按实际采用版本逐个复查。

参与的业务任务为[01-01 企业开通与登录](01-01-access.md)、[01-02 平台管理与应用授权](01-02-governance.md)、[01-04 运行保障与故障恢复](01-04-operations.md)、[02-01 企业配置与组织人员](02-01-organization.md)、[02-02 应用使用与资源共享](02-02-app-use.md)、[02-03 内部事务与受托管理](02-03-administration.md)、[03-04 数据空间与来源绑定](03-04-resources.md)、[04-03 页面动作、回传与退出](04-03-actions.md)。按任务核对本项目交付的版本及使用范围。

直接协作的平台功能为[01-01-01 企业接入与生命周期](01-01-01-tenant-lifecycle.md)、[01-01-02 人员认证与会话](01-01-02-identity-session.md)、[01-02-01 平台管理应用与租户绑定](01-02-01-management-binding.md)、[01-02-02 应用使用授权](01-02-02-application-entitlement.md)、[01-04-01 公共运行与运维](01-04-01-operations.md)。按[当前实现与差距](../../docs/architecture/code-map/README.md#project-p10)核对负责的实现、缺口和受影响消费者。

参与的数据交接见[企业接入、审核与开通](../../docs/architecture/appworks-project-planning/requirements-traceability.md#t-01)、[认证前入口与人员会话](../../docs/architecture/appworks-project-planning/requirements-traceability.md#t-02)、[平台管理应用绑定租户](../../docs/architecture/appworks-project-planning/requirements-traceability.md#t-03)、[企业资料和配置](../../docs/architecture/appworks-project-planning/requirements-traceability.md#t-04)、[企业组织、岗位、人员和任职](../../docs/architecture/appworks-project-planning/requirements-traceability.md#t-05)、[企业发现及使用应用](../../docs/architecture/appworks-project-planning/requirements-traceability.md#t-06)、[企业资源引用和使用](../../docs/architecture/appworks-project-planning/requirements-traceability.md#t-07)、[应用配置](../../docs/architecture/appworks-project-planning/requirements-traceability.md#t-09)、[数据、文件与命令的原次结果](../../docs/architecture/appworks-project-planning/requirements-traceability.md#t-23)、[外部业务能力](../../docs/architecture/appworks-project-planning/requirements-traceability.md#t-30)、[运行、问题定位和恢复](../../docs/architecture/appworks-project-planning/requirements-traceability.md#t-31)、[同一非投标应用的端到端交付](../../docs/architecture/appworks-project-planning/requirements-traceability.md#t-32)、[应用创建宿主与数据宿主分离](../../docs/architecture/appworks-project-planning/requirements-traceability.md#t-33)。

## 验收标准

2026-12-16 第 739 批（01-01-04-03，本地复验，实服待核）。[同键工单](../../tests/runtime/data-space/formal-owner/data-space-source-identity.test.ts#L196)核四个独立页面实例。甲只读，直接保存零派发；乙仅提交一次分派变更，乙回读、接单人独立查询、甲重开都按 K 限定，甲未变。[混合批次](../../tests/runtime/data-space/formal-owner/data-space-source-identity.test.ts#L364)拒绝跨查询上下文。[释放后的回执](../../tests/runtime/data-space/formal-owner/data-space-source-identity.test.ts#L604)仅在原批次确认或保留未知。[乙已选同键行](../../tests/runtime/data-space/formal-owner/data-space-source-identity.test.ts#L664)时传入甲行或副本均无跳转、无新增查询，乙原行作正对照。

**正式验收缺口。** 上述跳转夹具仅传行键，不能证明正式跨页引用归属。[旧装配与换源](../../tests/runtime/page-delivery/publication/lowcode-page-publication.test.ts#L1336)能拒绝旧实例或不同模型绑定，同一摘要仍可在另一企业重新装配。按[工单交付](03-05-04-work-order.md#验收标准)补独立 Vue 入口和服务方正式引用后，由[数据空间](03-04-resources.md#03-04-02)在相同模型摘要、不同企业来源下复验，不能以行副本拒绝代替正式引用拒绝。

2026-12-16 第 734 批（01-01-04-01，本地合同复核）。[目标与执行范围分离](../../tests/runtime/auth-nav/navigation/navigation-authorization-resource.test.ts#L31)、[同页换人](../../tests/runtime/auth-nav/navigation/navigation-refresh-lifecycle.test.ts#L69)、[工单同键保存及两端重开](../../tests/runtime/data-space/lowcode-runtime-scenario-loader.test.ts#L184)、[文件视图](../../tests/runtime/data-space/lowcode-runtime-scenario-loader.test.ts#L26)、[命令绑定](../../tests/runtime/data-space/command-resource-assembly.test.ts#L30)及[未知命令不重复提交](../../tests/runtime/page/structured-config/workflow/flow-run-page/command/flow-run-command-resource.test.ts#L7)均由本地夹具验证。未证明投影职责已移交、实服双企业隔离或未知结果可正式查证。

2026-12-31 平台服务适配合同与实际使用复验

- 应用入口按应用、导航根和当前会话读取。目标范围变化、正式拒绝、读取失败和旧结果迟到均停止接纳。见[授权资源](../../src/platform-adapters/resources/shared/navigation-authorization-resource.ts#L38)与[导航宿主](../../src/platform-adapters/application-access/lowcode-navigation.ts#L489)。
- [设计器装配](../../src/platform-adapters/data-space/runtime.ts#L148)传入元数据后，[正式读取](../../src/platform-adapters/api/platform/data-space/design/data-space-design-api.ts#L760)先核默认视图和派生视图是否已绑定本次查询执行方，接纳结果前复核。未绑定、借用其他登录的来源、派生时换源均在请求前拒绝。临时视图随调用释放，不改绑原视图。
- [独立会话反例](../../src/platform-adapters/api/platform/data-space/design/data-space-design-api.test.ts#L207)覆盖同模型同键换企业、同企业换人及同人独立登录。乙带甲元数据时双方均零请求，乙改用本源只查询一次。原工单行和保存上下文另见[来源隔离](../../tests/runtime/data-space/formal-owner/data-space-source-identity.test.ts#L196)。本轮只证实本地执行方隔离，尚未证明正式双企业会话、真实服务拒绝和独立业务回读。[来源身份测试](../../tests/runtime/data-space/formal-owner/data-space-source-identity.test.ts#L14) · [会话与结果隔离](../../tests/runtime/data-space/formal-owner/runtime-api.test.ts#L288) · [导航迟到结果](../../tests/runtime/auth-nav/navigation/navigation-refresh-lifecycle.test.ts#L18)

供给核对见[平台管理应用与租户绑定](01-02-governance.md#01-02-01)（[企业接入](../../docs/architecture/appworks-project-planning/requirements-traceability.md#i-01) · [特殊管理应用](../../docs/architecture/appworks-project-planning/project-governance-regression.md#a-02)），接收复验见[应用数据宿主与来源绑定](03-04-resources.md#03-04-02)（[工单办理](../../docs/architecture/appworks-project-planning/requirements-traceability.md#i-06) · [双企业同键隔离](../../docs/architecture/appworks-project-planning/project-governance-regression.md#a-17)）。按[供给与首验依据](../../docs/architecture/appworks-project-planning/platform-capability-projects.md#handoff-p10)分别留证。

B 带 A 引用在查目标前被拒，旧会话结果不串入新会话。保留本次输入、实际版本、作用范围和接收人核验记录。包内定向检查和跨包消费分别取证，涉及服务时另核正式结果。

## 异常与恢复

会话失效后重新认证，已派发事项仅在原范围核验。平台适配负责人记录受影响对象和原版本，补齐依据后从原消费入口复验。
