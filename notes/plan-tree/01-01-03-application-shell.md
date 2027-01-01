# 01-01-03 应用壳与导航包

[01-01 企业开通与登录](01-01-access.md) · 包项目 · [项目合同 · application-shell](../../docs/architecture/appworks-project-planning/platform-capability-projects.md#p07)

[逐项查看已有功能、缺口和建设计划](01-01-03-02-navigation-entry.md#现状与建设计划) · [从现有包反查](00-appworks-plan.md#从现有包查建设计划)

## 目标与边界

按节点身份求交并核直达、弹窗和嵌入入口条件。隐藏菜单不等于撤权，出现菜单不等于可写。

## 责任与前置

**入口负责人** 牵头。准备公共入口、认证会话、正式节点及本人入口结果。交付本包的公开合同、兼容版本和消费者验证记录。

直接依赖按包合同核对。[03-04-03 基础类型与结果约定包](03-04-03-foundation.md)、[03-03-03 应用模型与调用包](03-03-03-application-model.md)、[04-01-03 页面交付包](04-01-03-page-delivery.md)。当前用户正式入口读取能力由宿主注入。

## 工作内容

| 编号 | 功能 | 输入 | 办理 | 输出与接收方 | 失败判定 |
| --- | --- | --- | --- | --- | --- |
| 01-01-03-01 <a id="01-01-03-01"></a> | 明确应用壳与导航合同 | 公共入口、认证会话、正式节点及本人入口结果 | 按节点身份求交并核直达、弹窗和嵌入入口条件 | 获准人员进入正确租户与应用的目标任务 | 隐藏菜单不等于撤权，出现菜单不等于可写 |
| 01-01-03-02 <a id="01-01-03-02"></a> | [生成菜单并核直达](01-01-03-02-navigation-entry.md) | 导航候选、本人获准节点和公共范围 | 按身份投影菜单并在进入时重核当前范围 | 使用者获得本次可用的导航和页面入口 | 无入口时停止打开，查询失败不显示正常空菜单 |
| 01-01-03-03 <a id="01-01-03-03"></a> | 验证实际使用 | 本次交付版本及适用范围 | 切换获准人员后对比菜单和直接访问 | 仅目标入口有效时才进入，目录不伪造业务应用 | 仅隐藏菜单却仍允许无权直达 |

## 交付与接收

实现分工见[项目合同 · application-shell](../../docs/architecture/appworks-project-planning/platform-capability-projects.md#p07)。本包负责公开合同和版本，宿主仅装配已选能力。

获准人员进入正确租户与应用的目标任务。由[03-03 蓝图节点与导航](03-03-blueprint.md)复验。

受影响的项目为[01-01-05 平台组合宿主项目](01-01-05-platform-host.md)、[01-02-03 平台管理应用项目](01-02-03-management.md)。变更时按实际采用版本逐个复查。

参与的业务任务为[01-01 企业开通与登录](01-01-access.md)、[01-02 平台管理与应用授权](01-02-governance.md)、[01-04 运行保障与故障恢复](01-04-operations.md)、[02-02 应用使用与资源共享](02-02-app-use.md)、[02-03 内部事务与受托管理](02-03-administration.md)、[03-03 蓝图节点与导航](03-03-blueprint.md)。按任务核对本项目交付的版本及使用范围。

### 候选扩展

宿主有明确消费者时才评估异步初始化、依赖管理、生命周期、热重载、版本兼容及性能监控。由应用壳维护人核初始化失败、依赖循环、重复装载与释放，再交使用应用复验。这些候选未列入本次必交范围。

直接协作的平台功能为[01-01-02 人员认证与会话](01-01-02-identity-session.md)、[01-02-01 平台管理应用与租户绑定](01-02-01-management-binding.md)、[01-02-02 应用使用授权](01-02-02-application-entitlement.md)、[01-04-01 公共运行与运维](01-04-01-operations.md)。按[当前实现与差距](../../docs/architecture/code-map/README.md#project-p07)核对负责的实现、缺口和受影响消费者。

参与的数据交接见[企业接入、审核与开通](../../docs/architecture/appworks-project-planning/requirements-traceability.md#t-01)、[认证前入口与人员会话](../../docs/architecture/appworks-project-planning/requirements-traceability.md#t-02)、[平台管理应用绑定租户](../../docs/architecture/appworks-project-planning/requirements-traceability.md#t-03)、[企业发现及使用应用](../../docs/architecture/appworks-project-planning/requirements-traceability.md#t-06)、[应用蓝图节点配置及调用](../../docs/architecture/appworks-project-planning/requirements-traceability.md#t-14)、[页面调用及场景装配](../../docs/architecture/appworks-project-planning/requirements-traceability.md#t-19)、[运行、问题定位和恢复](../../docs/architecture/appworks-project-planning/requirements-traceability.md#t-31)、[同一非投标应用的端到端交付](../../docs/architecture/appworks-project-planning/requirements-traceability.md#t-32)。

## 验收标准

应用壳通过 [projectBlueprintNavigation](../../packages/spark-app/src/index.ts#L157) 核对同一应用的已发布节点、本人入口及原父链，决定导航层级和可提升的入口。[平台适配](01-01-04-platform-adapters.md#交付与接收)负责读取正式记录、核服务目标及调用范围、装配菜单与复核页面入口。

2026-12-16 第 733 批（01-01-03-03，本地消费者验证）。[同应用换人](../../tests/runtime/auth-nav/navigation/navigation-refresh-lifecycle.test.ts#L69)按甲、乙、甲投影两个同名工单节点，共用工具和场景。各次只保留本人获准的业务节点，首页随之切换，另一地址无路由匹配。换人后原地址在发布模式取不到实例，设计模式在装配场景前拒绝加载。发布回执夹具只收到 mine、team、mine，场景各加载一次。[目录全表](../../tests/app/lowcode/resources/application/lowcode-application-catalog.test.ts#L186)与[按键查询](../../tests/app/lowcode/resources/application/lowcode-application-catalog.test.ts#L391)分别核无业务应用头。第 257 批浏览器记录仅覆盖单企业。正式验收待平台方提供同企业两名获准范围不同的测试人员和对应版本，再按本人菜单、收藏地址、原节点回执与目录请求逐一复核。内部引用另见[入口合同缺口](01-01-03-02-navigation-entry.md#验收标准)。

2026-12-20 第 1238 批（01-01-03-01，工作包 01，本地已验）。[单页离开检查](../../packages/spark-app/src/navigation/useTabPages.ts#L149)在用户发起导航和本次异步守卫完成后均核对活动实例。原页新产生未保存修改或待核验提交时不切换地址，[菜单和模块选择](../../packages/spark-app/src/navigation/useNavigation.ts#L408)将异常交[宿主](../../src/App.vue#L428)提示。处理完原操作可以重试，已被后续导航取代的检查不能干预新页面。见[配置页](../../packages/spark-app/src/tests/tab-navigation.test.ts#L160)、[原生页](../../tests/runtime/page/runtime/system-page-identity-tabs.test.ts#L922)和[本批记录](../data-space-retirement-ledger.md#appworks-navigation-exit-1238)。

2026-12-20 第 1237 批（01-01-03-01，工作包 01，本地已验）。[切到单页](../../packages/spark-app/src/navigation/useTabPages.ts#L228)前逐一核对后台调用，含固定首页。有未完成操作则保留原模式、所有页面和当前草稿，[应用壳](../../src/App.vue#L263)提示原因，[开关](../../src/layout/ThemeConfigurator.vue#L238)恢复实际模式。处理完毕再切换，释放后台实例，保留当前详情。见[配置页草稿](../../packages/spark-app/src/tests/tab-navigation.test.ts#L103)、[原生首页待核验](../../tests/runtime/page/runtime/system-page-identity-tabs.test.ts#L812)及[本批记录](../data-space-retirement-ledger.md#appworks-single-mode-1237)。

2026-12-20 第 1236 批（01-01-03-01，工作包 01，本地已验）。[标签管理](../../packages/spark-app/src/navigation/useTabPages.ts#L59)按首页节点、查询和片段核对原生页与配置页的实际调用。同节点详情可以关闭，原首页保持打开。导航投影变化后，后台标签同步更新，等待关闭期间已成为首页的调用继续保留。见[实际标签栏](../../tests/runtime/app/app-tab-bar.test.ts#L51)和[本批记录](../data-space-retirement-ledger.md#appworks-home-tabs-1236)。

2026-12-16 第 728 批（01-01-03-01，本地反向审核）。[应用壳关闭其他标签](../../packages/spark-app/src/navigation/useTabPages.ts#L218)先定位用户指定的保留项，目标已失效时不执行。须离开当前页时按目标完整地址导航，核对到达的实例、参数、候选标签及未保存状态后才释放。[标签栏](../../src/layout/AppTabBar.vue#L85)禁止旧菜单操作同路径换参后的标签。[包内反例](../../packages/spark-app/src/tests/tab-navigation.test.ts#L9)覆盖固定首页、目标消失、导航重定向；[实际菜单](../../tests/runtime/app/app-tab-bar.test.ts#L19)核旧菜单不能关闭替换后的调用，新菜单可保留指定页及首页。沿用十二实例草稿和提交中回归。未验实服个人入口。

供给核对见[人员认证与会话](01-01-access.md#01-01-02)（[企业接入](../../docs/architecture/appworks-project-planning/requirements-traceability.md#i-01) · [企业接入及会话](../../docs/architecture/appworks-project-planning/project-governance-regression.md#a-01)），接收复验见[应用导航](03-03-blueprint.md#03-03-02)（[应用建设](../../docs/architecture/appworks-project-planning/requirements-traceability.md#i-03) · [导航和两类页面](../../docs/architecture/appworks-project-planning/project-governance-regression.md#a-10)）。按[供给与首验依据](../../docs/architecture/appworks-project-planning/platform-capability-projects.md#handoff-p07)分别留证。

仅目标入口有效时才进入，目录不伪造业务应用。保留本次输入、实际版本、作用范围和接收人核验记录。包内定向检查和跨包消费分别取证，涉及服务时另核正式结果。

2026-12-31 本批（明确应用壳与导航合同、验证实际使用）。[宿主装配](../../src/platform-adapters/application-access/lowcode-navigation.ts#L490)将授权结果交应用壳求交。中间层未返回时沿原蓝图核对上级，维护和父键冲突阻断首页、直达、配置页及原生页。隐藏子菜单只影响展示与自动落点。恢复授权后重新读取，不复用旧实例的入口证明。接收方为应用壳与导航维护人。见[本批台账](../data-space-retirement-ledger.md#appworks-order-01-01-03-01-20261231)，正式人员、租户与发布版本待独立复验。

## 异常与恢复

入口读取失败保留原因，恢复后重取本人范围。入口负责人记录受影响对象和原版本，补齐依据后从原消费入口复验。
