# 01-02 平台管理与应用授权

[00 多企业在线应用开发与运维](00-appworks-plan.md) › [01 平台](01-platform.md) · [策划 §3.2](../../docs/architecture/appworks-project-planning/appworks-platform-functional-requirements.md#32-功能清单)

## 目标与边界

特殊管理应用在指定租户运行，应用使用授权可独立核验。受托管理、应用使用和资源共享分别取证，任何一项都不能推出另外两项。

## 责任与前置

**平台治理负责人** 牵头。明确管理应用身份、运行租户、管理目标和目标的数据宿主，另备普通应用的用权申请。

上游依据取自[01-01 企业开通与登录](01-01-access.md)。交付时点见[企业接入](../../docs/architecture/appworks-project-planning/requirements-traceability.md#i-01)、[企业启用](../../docs/architecture/appworks-project-planning/requirements-traceability.md#i-05)。

适用条件见[特殊管理应用运行绑定与本人入口](../../docs/architecture/appworks-project-planning/project-governance-contracts.md#c-02)、[平台应用逐应用初始委派](../../docs/architecture/appworks-project-planning/project-governance-contracts.md#c-03)、[企业使用申请、直授、开通与撤销](../../docs/architecture/appworks-project-planning/project-governance-contracts.md#c-04)。

## 工作内容

| 编号 | 功能 | 输入 | 办理 | 输出与接收方 | 失败判定 |
| --- | --- | --- | --- | --- | --- |
| [01-02-01](../../docs/architecture/appworks-project-planning/requirements-traceability.md#f-01-02-01) <a id="01-02-01"></a> | [平台管理应用与租户绑定](01-02-01-management-binding.md) | 管理应用、绑定租户、本人入口、目标关系 | 登记特殊管理应用的创建归属、指定运行租户、本人及目标关系 | 管理应用对当前目标解析其数据宿主，换目标保持运行租户 | 未逐应用回读向领码科技的初始委派就启用受托管理，凭委派放行个人，或目标关系失效后仍能办理 |
| [01-02-02](../../docs/architecture/appworks-project-planning/requirements-traceability.md#f-01-02-02) <a id="01-02-02"></a> | [应用使用授权](01-02-02-application-entitlement.md) | 申请或直授、应用及模块范围 | 核企业和应用，按直授或申请决定分别办理模块、初始化和撤销 | 企业查正式使用关系，个人从入口进入已开通范围 | 同笔申请出现两个生效决定，或拒绝、撤销后仍能凭该关系直达使用 |

| 直属节点 | 交付结果 |
| --- | --- |
| [01-02-03 平台管理应用项目](01-02-03-management.md) | 指定租户的获准人员在原目标范围办理 |

## 交付与接收

<a id="w-11"></a>

管理应用按指定租户启动。目标切换时重新取得目标范围的视图与许可，保留原事项的执行域。

交被绑定租户按人进入管理应用，交使用企业核具体应用关系及模块。

实现分工见[03-04-05 数据空间包](03-04-05-data-space.md)、[01-01-03 应用壳与导航包](01-01-03-application-shell.md)、[03-04-06 正式服务合同包](03-04-06-service-contracts.md)、[01-01-04 SPARK 平台接入与数据 SDK 包项目](01-01-04-platform-adapters.md)、[01-01-05 平台组合宿主项目](01-01-05-platform-host.md)。

接收与协作节点为[02-03 内部事务与受托管理](02-03-administration.md)、[02-02 应用使用与资源共享](02-02-app-use.md)。

### 需求与源码覆盖

| WBS 交付项 | 需求依据 | 源码判断 | 源码定位 | 已见行为 | 待交付与验收 | 原差距 |
| --- | --- | --- | --- | --- | --- | --- |
| [01-02-01](#01-02-01) 平台管理应用与租户绑定 | [FR-19-01](../../docs/architecture/appworks-functional-requirements.md#fr-19-01) 平台管理委派 <a id="fr-19-01"></a> | 待接 | [system-navigation.ts 37](../../src/platform-adapters/application-access/system-navigation.ts#L37-L40)、[system-navigation.ts 67](../../src/platform-adapters/application-access/system-navigation.ts#L67-L71) | 平台菜单由登记投影。未定位逐平台应用的初始委派执行与原笔回读 | 部署方按领码科技稳定租户逐应用查证，再验转移、解除及重跑不复活。菜单不授予管理权 | [G-05](../../docs/architecture/appworks-functional-requirements.md#附录-a-现状与已知差距登记) |
| [01-02-02](#01-02-02) 应用使用授权 | [FR-03-03](../../docs/architecture/appworks-functional-requirements.md#fr-03-03) 直授、模块、撤销 <a id="fr-03-03"></a> | 部分 | [enterprise-app-auth-dialog.vue 274](../../src/views/features/application/enterprise-regist-manager/ui/enterprise-app-auth-dialog.vue#L274-L295)、[enterprise-app-authorization-readback.ts 58](../../src/views/features/application/enterprise-regist-manager/model/enterprise-app-authorization-readback.ts#L58-L72)、[enterprise-module-authorization-readback.ts 55](../../src/views/features/application/enterprise-regist-manager/model/enterprise-module-authorization-readback.ts#L55-L68) | 直授与撤销按原企业和原关系键回读，同时核同应用的其他生效关系。模块撤销核同节点的其他生效关系 | 由授权方交独立原次结果，分验初始化、模块新增、撤销、再授权与同键竞争 | [G-04](../../docs/architecture/appworks-functional-requirements.md#附录-a-现状与已知差距登记) |

## 验收标准

2026-12-13 第三批核应用壳动态路由及导航消费者。平台入口在读取期间停用时，完成刷新后旧平台路由与迟到路由均不可匹配，仍有效的应用导航应正常提交。此项只验证导航开关，逐应用委派和本人入口另验。

固定运行租户换管理目标，再固定目标换人。逐目标回读办理结果，普通应用另核本人实际可用范围。

验收依据见[特殊管理应用](../../docs/architecture/appworks-project-planning/project-governance-regression.md#a-02)、[使用授权](../../docs/architecture/appworks-project-planning/project-governance-regression.md#a-05)。

## 异常与恢复

取走管理绑定，复查旧入口和直接调用。再仅撤销普通应用使用权，核受托管理及独立内部事务未被误收回。治理方按原关系确认生效和撤销时点后，分别重开两个入口。
