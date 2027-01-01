# 01-01 企业开通与登录

[00 多企业在线应用开发与运维](00-appworks-plan.md) › [01 平台](01-platform.md) · [策划 §3.2](../../docs/architecture/appworks-project-planning/appworks-platform-functional-requirements.md#32-功能清单)

## 目标与边界

申请人查得到开通结果，获准成员能进入自己的企业。接入方核开通，认证服务确认当前人。企业自行决定内部事务的办理范围。

## 责任与前置

**平台接入负责人** 牵头。取得 A、B 两笔企业申请和同企两名成员的认证条件，区分公开信息和登录后才能读取的内容。

起点为企业申请与公开接入条件。交付时点见[企业接入](../../docs/architecture/appworks-project-planning/requirements-traceability.md#i-01)、[企业启用](../../docs/architecture/appworks-project-planning/requirements-traceability.md#i-05)。

适用条件见[企业接入、会话、目录与配置](../../docs/architecture/appworks-project-planning/project-governance-contracts.md#c-01)。

## 工作内容

| 编号 | 功能 | 输入 | 办理 | 输出与接收方 | 失败判定 |
| --- | --- | --- | --- | --- | --- |
| [01-01-01](../../docs/architecture/appworks-project-planning/requirements-traceability.md#f-01-01-01) <a id="01-01-01"></a> | [企业接入与生命周期](01-01-01-tenant-lifecycle.md) | 企业申请及原受理号 | 申请人提交企业资料，接入方逐笔受理、审核、开通或维护状态 | 申请人按原事项查决定，企业成员重新登录验证实际开通 | 审核通过但开通失败或未知时分别提示，拒绝项可按权限查原因 |
| [01-01-02](../../docs/architecture/appworks-project-planning/requirements-traceability.md#f-01-01-02) <a id="01-01-02"></a> | [人员认证与会话](01-01-02-identity-session.md) | 登录凭据的认证结果、企业与会话状态 | 从公共入口登录，恢复时重新确认人、企业及会话效力 | 企业工作区取得经认证的本人和当前企业，退出后释放旧上下文 | 未允许切企时不提供切换。获准切企后旧查询迟到不改变新企业 |

| 直属节点 | 交付结果 |
| --- | --- |
| [01-01-03 应用壳与导航包](01-01-03-application-shell.md) | 获准人员进入正确租户与应用的目标任务 |
| [01-01-04 SPARK 平台接入与数据 SDK 包项目](01-01-04-platform-adapters.md) | 应用壳获得本人入口，数据空间获得正式执行与查询结果 |
| [01-01-05 平台组合宿主项目](01-01-05-platform-host.md) | 每次运行取得正确配置、正式来源、执行能力与版本 |

## 交付与接收

<a id="w-10"></a>

平台适配确认人员和企业，应用壳再取本人入口。无应用目录不带业务应用身份。

交企业经办人按原申请查决定，再由成员新登录验证可用范围。

实现分工见[03-04-05 数据空间包](03-04-05-data-space.md)、[01-01-03 应用壳与导航包](01-01-03-application-shell.md)、[03-04-06 正式服务合同包](03-04-06-service-contracts.md)、[01-01-04 SPARK 平台接入与数据 SDK 包项目](01-01-04-platform-adapters.md)、[01-01-05 平台组合宿主项目](01-01-05-platform-host.md)。

接收与协作节点为[02-01 企业配置与组织人员](02-01-organization.md)、[02-02 应用使用与资源共享](02-02-app-use.md)。

### 需求与源码覆盖

| WBS 交付项 | 需求依据 | 源码判断 | 源码定位 | 已见行为 | 待交付与验收 | 原差距 |
| --- | --- | --- | --- | --- | --- | --- |
| [01-01-01](#01-01-01) 企业接入与生命周期 | [FR-03-01](../../docs/architecture/appworks-functional-requirements.md#fr-03-01) 入驻审核与初始化 <a id="fr-03-01"></a> | 部分 | [enterprise-audit-dialog.vue 167](../../src/views/features/application/enterprise-regist-manager/ui/enterprise-audit-dialog.vue#L167-L180)、[enterprise-initialization-resource.ts 133](../../src/platform-adapters/resources/system/enterprise-registration/enterprise-initialization-resource.ts#L133-L144) | 按简称提交前核可见冲突，回读核原键和简称。仍以非空字符串判受理 | 由入驻方补正式任务键和条件裁决，核同简称、拒绝回包及重登入驻状态 | [G-03](../../docs/architecture/appworks-functional-requirements.md#附录-a-现状与已知差距登记) |
| [01-01-02-01](01-01-02-identity-session.md#01-01-02-01) 注册、登录与恢复 | [FR-01-01](../../docs/architecture/appworks-functional-requirements.md#fr-01-01) 注册、登录与恢复 <a id="fr-01-01"></a> | 部分 | [LoginView.vue 229](../../src/views/platform/LoginView.vue#L229)、[platform-auth-resource.ts 255](../../src/platform-adapters/api/platform/resources/auth/platform-auth-resource.ts#L255) | 注册待核保留原命令，原请求查证合同待补 | 分开核注册终态与登录人、企业关系。换人后迟回不得清空现用应用 | [G-22](../../docs/architecture/appworks-functional-requirements.md#附录-a-现状与已知差距登记) |
| [01-01-02-02](01-01-02-identity-session.md#01-01-02-02) 传输与身份隔离 | [NFR-01](../../docs/architecture/appworks-functional-requirements.md#nfr-01) 身份与传输隔离 <a id="nfr-01"></a> | 可追 | [application-scope.ts 24](../../src/platform-adapters/application-access/application-scope.ts#L24-L33)、[lowcode-http.ts 115](../../src/platform-adapters/lowcode-http.ts#L115) | 路由解析应用范围，请求层组装请求头 | 同应用切企、换账号、无应用目录分别查请求与迟回，目录不携业务应用头 | — |

## 验收标准

2026-12-13 第二批核企业初始化命令及其定向测试。当前可见名单中同简称不同企业时阻止派发，首次提交和传输前均复核。派发后回读的企业键和简称须同时一致，错配保留原命令。跨页唯一性与正式受理仍待服务方确认。

2026-12-13 首批实施覆盖用户和企业注册命令、抽屉、登录入口及相关测试。丢回执后保留原命令，收起再开不重复提交，不自动登录。正式终态按原请求另验。

对照 A 通过、B 待核两笔申请。A 的获准成员从新会话进入，B 只查获准的进度。公开入口无需应用身份。

验收依据见[企业接入及会话](../../docs/architecture/appworks-project-planning/project-governance-regression.md#a-01)、[导航和两类页面](../../docs/architecture/appworks-project-planning/project-governance-regression.md#a-10)。

## 异常与恢复

中途断开开通响应，先取原次结论。退出后送达旧会话结果，验证新身份不受影响。接入方补齐开通终态或恢复认证后，用原申请和新会话复查。
