# 02-03 内部事务与受托管理

[00 多企业在线应用开发与运维](00-appworks-plan.md) › [02 企业（租户）](02-tenant.md) · [策划 §4.2](../../docs/architecture/appworks-project-planning/appworks-platform-functional-requirements.md#42-功能清单)

## 目标与边界

按本人权限分别办理内部事务和平台事务，结果各归原目标。共用工作区时，两类事项仍各用自己的执行域、名单、视图和结果。

## 责任与前置

**租户管理负责人** 牵头。同租户准备仅内部、仅受托、两者都有和两者皆无四种入口结果，确认具体管理对象。

上游依据取自[01-01 企业开通与登录](01-01-access.md)、[01-02 平台管理与应用授权](01-02-governance.md)。交付时点见[企业接入](../../docs/architecture/appworks-project-planning/requirements-traceability.md#i-01)、[企业启用](../../docs/architecture/appworks-project-planning/requirements-traceability.md#i-05)、[工单办理](../../docs/architecture/appworks-project-planning/requirements-traceability.md#i-06)。

适用条件见[企业接入、会话、目录与配置](../../docs/architecture/appworks-project-planning/project-governance-contracts.md#c-01)、[特殊管理应用运行绑定与本人入口](../../docs/architecture/appworks-project-planning/project-governance-contracts.md#c-02)、[平台应用逐应用初始委派](../../docs/architecture/appworks-project-planning/project-governance-contracts.md#c-03)、[企业使用申请、直授、开通与撤销](../../docs/architecture/appworks-project-planning/project-governance-contracts.md#c-04)。

**按动作核前置。** 企业内部组织、资料、配置、权限与脱敏规则、应用使用事项，按本企业、本人范围、原对象和原视图分别验证，无须等待初始委派。实际办理仍须会话、本人内部入口及本次原查询结果，配置维护资格不授予业务数据读权。首验只有内部许可时可办，受托失效也不连带停用。

平台管理可先核目标来源、错绑拒绝、换人与迟到结果隔离。正式进入须由治理服务确认绑定及本人入口，受托还须部署方提供逐应用初始委派回读并确认现行委派。由甲切到乙时保持运行租户，重取乙的正式来源，甲的在途提交只在甲的原范围核验。

## 工作内容

| 编号 | 功能 | 输入 | 办理 | 输出与接收方 | 失败判定 |
| --- | --- | --- | --- | --- | --- |
| [02-03-01](../../docs/architecture/appworks-project-planning/requirements-traceability.md#f-02-03-01) <a id="02-03-01"></a> | 企业内部事务 | 企业内部入口、人员与目标事项 | 按本人内部入口分别办理组织、资料、配置和应用使用事项 | 本企业按原对象查办理结果，内部列表只反映内部事务 | 只有受托入口或没有内部管理许可的成员仍能办理内部事项 |
| [02-03-02](../../docs/architecture/appworks-project-planning/requirements-traceability.md#f-02-03-02) <a id="02-03-02"></a> | 进入平台管理应用 | 绑定租户、管理目标、委派和本人入口 | 核指定租户、特殊应用、本人入口与当前管理目标，受托时再核委派 | 经办人按目标的正式来源办理并在原范围重读结果 | 同租户换人沿用原许可，绑定过期仍能受托办理，或连带阻断已获准的内部事务 |

## 交付与接收

工作区分开装配内部与受托名单、视图、写入和回读。切目标时重核本人及执行范围。

交内部经办人核本企业原对象，交受托经办人核管理目标的原对象。

实现分工见[03-04-05 数据空间包](03-04-05-data-space.md)、[01-01-03 应用壳与导航包](01-01-03-application-shell.md)、[01-01-04 SPARK 平台接入与数据 SDK 包项目](01-01-04-platform-adapters.md)。

接收与协作节点为[01-02 平台管理与应用授权](01-02-governance.md)、[01-04 运行保障与故障恢复](01-04-operations.md)。

### 需求与源码覆盖

| WBS 交付项 | 需求依据 | 源码判断 | 源码定位 | 已见行为 | 待交付与验收 | 原差距 |
| --- | --- | --- | --- | --- | --- | --- |
| [02-03-01](#02-03-01) 企业内部事务 | [FR-19-04](../../docs/architecture/appworks-functional-requirements.md#fr-19-04) 授权配置和脱敏 <a id="fr-19-04"></a> | 部分 | [permission-design-mutation.ts 111](../../src/platform-adapters/api/platform/permission/design/permission-design-mutation.ts#L111-L121)、[desensitization-rule-page.vue 135](../../src/views/features/governance/desensitization-rule/ui/desensitization-rule-page.vue#L135-L157)、[desensitization-rule-page.vue 192](../../src/views/features/governance/desensitization-rule/ui/desensitization-rule-page.vue#L192-L234)、[data-set-auth-page.vue 111](../../src/views/features/data-platform/data-set-management/ui/data-set-auth-page.vue#L111)、[navigation-permission-page.vue 175](../../src/views/features/governance/navigation-permission/ui/navigation-permission-page.vue#L175)、[navigation-permission-host.ts 168](../../src/views/features/governance/navigation-permission/ui/navigation-permission-host.ts#L168)、[user-management-page.vue 16](../../src/views/features/organization/user-management/ui/user-management-page.vue#L16)、[user-app-permission-entry.vue 54](../../src/views/features/organization/user-management/ui/user-app-permission-entry.vue#L54)、[user-app-authorization-page.vue 51](../../src/views/features/governance/user-app-authorization/ui/user-app-authorization-page.vue#L51)、[runtime-bindings.ts 30](../../src/platform-adapters/resources/governance/user-app-authorization/runtime-bindings.ts#L30) | 权限设计目标校验、脱敏规则保存回读、数据空间授权页、导航权限页和只读用户应用权限页可定位 | 内部管理人分别核样例、规则持久化、引用绑定和当前查询实际脱敏，管理许可不得转成业务读权。授权配置实服回读待验 | [G-13](../../docs/architecture/appworks-functional-requirements.md#附录-a-现状与已知差距登记) |
| [02-03-02](#02-03-02) 进入平台管理应用 | [FR-19-02](../../docs/architecture/appworks-functional-requirements.md#fr-19-02) 内部管理和受托管理 <a id="fr-19-02"></a> | 待接 | [system-navigation.ts 67](../../src/platform-adapters/application-access/system-navigation.ts#L67-L71)、[enterprise-regist-manager-page.vue 116](../../src/views/features/application/enterprise-regist-manager/ui/enterprise-regist-manager-page.vue#L116-L136) | 有平台菜单与企业管理对话框。未定位受托关系与本人正式入口共同限制的完整路径 | 核仅内部、仅受托、两者都有和皆无。换管理目标保持运行租户，按目标独立取数据并回读 | [G-05](../../docs/architecture/appworks-functional-requirements.md#附录-a-现状与已知差距登记) |

## 验收标准

2027-01-02（02-03-01，本地）。[人员目录](../../src/views/features/organization/user-management/ui/user-management-page.vue#L16)按当前任职行打开[只读应用权限](../../src/views/features/governance/user-app-authorization/ui/user-app-authorization-page.vue#L51)。人员编号取原任职 `UserID`，应用身份取导航场景 `view_topnav_user_role.masterId`，菜单树消费 `withPermissions` 只读投影。不恢复角色管理页。02-03-01 仍待本人内部入口、实服回执和独立业务签收，不改为已验。

2027-01-02（02-03-01，本地）。[导航权限页](../../src/views/features/governance/navigation-permission/ui/navigation-permission-page.vue#L175)按正式场景读取导航树，并在绑定空间的节点上维护 FunctionNodeAuth。角色、岗位和人员只作为授权记录。数据空间页签嵌入已交付的授权页。不恢复角色管理页。02-03-01 仍待本人内部入口、实服回执和独立业务签收，不改为已验。

2027-01-02（02-03-01，本地）。[数据空间目录](../../src/views/features/data-platform/data-set-management/ui/data-set-list-page.vue#L237)按目标空间打开授权页。授权配置走正式场景原 DataView，不恢复角色管理页。本地投影与目录入口已有定向证据，见[03-04-01](03-04-01-resource-design.md#验收标准)。02-03-01 仍待本人内部入口、实服回执和独立业务签收，不改为已验。

2027-01-02（02-03-01、02-03-02，外部复核）。内部与受托视图分离仍成立。企业系统页同样随登录投影本地登记，本人内部入口合同仍缺，不把登录改成全员拒绝。脱敏删除引用核验仍待服务方给出完整持久引用范围，见 G-13。状态保持外部。

2027-01-02（02-03-01、02-03-02，本地复核）。内部与受管视图分离、错绑与换绑拒写、原窗口目标保持、两目标交叉办理及脱敏样例核验的现有反例全部通过，未发现可复现缺陷，未改代码。证据见[本次记录](../data-space-retirement-ledger.md#appworks-order-02-03-01-20270102)。状态记外部：逐应用初始委派回读、四种入口组合和运行租户绑定仍缺；平台菜单随有效登录启用属已登记合同缺口，不能当作个人许可。

2026-12-19 第 1147 批（02-03-02，本地验证）。工作包 03、19，FR-19-02。[管理列表动作](../../src/views/features/application/enterprise-regist-manager/ui/enterprise-regist-manager-page.vue#L93)在已有办理窗口时不再打开其他目标。[配置窗口](../../tests/runtime/application/enterprise-regist-manager/enterprise-management-scope.test.ts#L222)打开后旧动作不触发读取，乙企业原草稿只提交一次，关闭后可选甲。[授权和审核窗口](../../tests/runtime/application/enterprise-regist-manager/enterprise-management-scope.test.ts#L251)同样保留原目标。尚在[加载时切换](../../tests/runtime/application/enterprise-regist-manager/enterprise-regist-manager-page.test.ts#L326)仍按最后一次选择处理。实服运行租户、受托条件和本人入口尚待逐项证明。

2026-12-19 第 1146 批（02-03-01，本地验证）。工作包 19，FR-19-04。[样例校验](../../src/views/features/governance/desensitization-rule/ui/desensitization-rule-page.vue#L113)先核规则与选项同属当前实例的原场景，按正式模型和视图名比对完整绑定，要求全页且完整读取。[两字典同码互换及另一实例同名选项](../../tests/runtime/application/desensitization-rule/desensitization-rule-page.test.ts#L398)不暂存样例、不提交，恢复后沿用草稿且只写一次。规则持久化、实际引用和运行脱敏分别验收。

第 1092 批（02-03-01，本地验证）。[脱敏选项核验](../../src/views/features/governance/desensitization-rule/ui/desensitization-rule-page.vue#L113)按正式场景登记的无筛选全页查询核实分类和全局替换方式。[局部结果、不可读编码、同码重复和未读全](../../tests/runtime/application/desensitization-rule/desensitization-rule-page.test.ts#L361)均保留草稿与原样例，恢复后仅提交一次。可见范围由正式查询决定。实际规则引用和业务字段脱敏仍待服务方与使用企业独立核验。

第七百七十二批（02-03-02）。[管理入口](../../src/views/features/application/enterprise-regist-manager/ui/enterprise-regist-manager-page.vue#L125)核对原企业唯一行及弹窗显示名称。[审核确认](../../src/views/features/application/enterprise-regist-manager/ui/enterprise-audit-dialog.vue#L135)在决定前后复核原入口，避免管理列表换绑或企业改名后继续初始化或暂存拒绝。[四项反例](../../tests/runtime/application/enterprise-regist-manager/enterprise-management-scope.test.ts#L202)均未触发保存，原审核状态未改。运行租户、有效委派、本人正式入口及切换管理目标的实服证据仍待补齐。

第七百七十一批（02-03-01）。[脱敏规则校验](../../src/views/features/governance/desensitization-rule/ui/desensitization-rule-page.vue#L113)先按可读编码核唯一选项，再核本次可读名称。分类或全局替换方式的名称为空白或缺失时，不暂存计算样例、不提交。[字典恢复](../../tests/runtime/application/desensitization-rule/desensitization-rule-page.test.ts#L338)后沿用原草稿并只保存一次。个人内部入口、规则引用及业务查询实际脱敏仍需实服核验。

2026-12-15 第 572 批（02-03-02，本地）。[管理列表解析](../../src/views/features/application/enterprise-regist-manager/ui/enterprise-regist-manager-page.vue#L220)在进入和复核时均按当前运行实例与正式场景核对列表。[管理列表改绑内部视图](../../tests/runtime/application/enterprise-regist-manager/enterprise-management-scope.test.ts#L125)后保存被拒，内部查询未变，乙企业草稿保留。恢复原入口后仅提交乙一次。本人正式入口、运行租户绑定及委派有效性仍待服务方证明。

2026-12-15 第 571 批（02-03-01，本地）。[脱敏规则原保存核验](../../src/views/features/governance/desensitization-rule/ui/desensitization-rule-page.vue#L192)按原批次、视图、来源与唯一规则键核对分项，完整确认后独立判断目录读取。[错批次、错规则、缺回读与错视图](../../tests/runtime/application/desensitization-rule/desensitization-rule-page.test.ts#L291)分别拦截错误确认或报告已确认但目录回读失败，均不重发。仍待实服核个人内部入口、规则引用及业务查询实际脱敏。

2026-12-15 第 485 批（02-03-01、02-03-02，本地交接）。[交叉办理](../../tests/runtime/application/enterprise-regist-manager/enterprise-management-scope.test.ts#L91)在同一夹具上经[内部目录](../../src/services/tenant/enterprise-landing.ts#L153)清除甲的默认应用，保留密码长度和乙的待保存配置，再经[管理弹窗](../../src/views/features/application/enterprise-regist-manager/ui/enterprise-config-dialog.vue#L145)设置乙的默认应用。两次仅改各自原键的 ent_config。重新装配甲目录、重开乙配置后分别读到空和 APP-SECOND。仅覆盖数据消费，正式入口四种组合、绑定和委派仍待实服。

2026-12-14 第 355 批（02-03-01，本地验证）。[任职回读](../../src/views/features/organization/master-directory/ui/organization-record-editor.vue#L116)核对原任职关系和提交字段后，以该记录为当前行展示只读详情。核验未通过时隐藏表单，只允许补读或关闭。[部门和人员入口](../../tests/runtime/organization/master-directory/hr-master-directory-entry.test.ts#L658)四种同键替换恢复后均可见原职责，累计一次写入。

2026-12-14 第 354 批（02-03-01、02-03-02，入口交接部分验证）。[宿主](../../src/main.ts#L344-L356)以登录会话启用平台菜单，[工作台动作](../../src/App.vue#L372-L376)定位本地登记首页。[路由](../../packages/spark-app/src/router/dynamic.ts#L494-L507)会丢弃已失效的加载结果，作用域改变时释放旧实例。[加载期间停用](../../tests/runtime/auth-nav/navigation/dynamic-router-platform-pages.test.ts#L192)和[旧租户迟到](../../tests/runtime/auth-nav/navigation/dynamic-router-platform-pages.test.ts#L313)验证路由隔离，未证明个人许可。

正式入口验收仍受阻。部署方按应用提供初始委派回读，服务方提供当前有效委派、运行租户与本人两类入口的独立结果。恢复时同租户换人逐测四种权限组合，分别从菜单、直链及已开实例下次操作核对。撤销委派后受托操作须零派发，仍有效的内部入口应继续可用，已派发结果按原目标核验。

2026-12-13 第 161 批核[原候选与资格派发检查](../../src/views/features/application/enterprise-regist-manager/ui/enterprise-config-dialog.vue#L156-L201)及[四个时序反例](../../tests/runtime/application/enterprise-regist-manager/enterprise-regist-manager-page.test.ts#L1031)。新设默认项目的首次派发持续核验候选列表与单项资格的原查询及企业参数。派发前换读保留草稿，派发后换读不撤销原提交的独立回读。

2026-12-13 第 160 批核[候选企业归属](../../src/views/features/application/enterprise-regist-manager/model/enterprise-default-candidate.ts#L19)、[打开](../../tests/runtime/application/enterprise-regist-manager/enterprise-regist-manager-page.test.ts#L1007)与[提交](../../tests/runtime/application/enterprise-regist-manager/enterprise-regist-manager-page.test.ts#L1017)。默认应用选项与提交前资格查询均保留服务端企业过滤，同时核返回的应用键和可读企业键。其他企业的同键或不可判定归属不得展示、提交。

2026-12-13 第 159 批核[企业配置打开](../../src/views/features/application/enterprise-regist-manager/ui/enterprise-regist-manager-page.vue#L208)和[统一读取条件](../../src/platform-adapters/resources/system/enterprise-registration/enterprise-config-readback.ts#L40)。见[总数异常](../../tests/runtime/application/enterprise-regist-manager/enterprise-regist-manager-page.test.ts#L992)、[保存后核验](../../tests/runtime/application/enterprise-regist-manager/enterprise-regist-manager-page.test.ts#L102)和[登录目标错键](../../tests/app/services/project/enterprise-landing.test.ts#L369)。企业配置从首次打开到提交前后独立回读，统一要求原企业正式模型、原键、查询上下文和完整单行。缺总数、报告多行时不打开，已保存后只重读。

2026-12-13 第十四批（FR-19-02、FR-03-03，1 批）将原企业入口核验延续到应用授权、撤销和模块取消的首次派发，列表重查后旧窗口零写入。原提交的只读核验与新授权分别验证。[应用确认](../../tests/runtime/application/enterprise-regist-manager/enterprise-regist-manager-page.test.ts#L718)及[模块派发](../../tests/runtime/application/enterprise-regist-manager/enterprise-regist-manager-page.test.ts#L583)改前三项均发出写入。改后零写入，列表重查后原应用和模块回执仍可核验。

2026-12-13 第十三批（FR-19-02、FR-03-02，1 批）核平台企业配置的原列表入口。打开后、资格读取中原企业列表重查均不得沿用旧入口派发。已经派发的配置仍归原提交核验。仅覆盖现有管理页面，正式委派和本人入口交集仍待上文运行绑定与初始委派合同核验。[列表刷新反例](../../tests/runtime/application/enterprise-regist-manager/enterprise-regist-manager-page.test.ts#L152)两处旧入口均由一次写入改为零写入。[配置派发](../../src/views/features/application/enterprise-regist-manager/ui/enterprise-config-dialog.vue#L156-L201)限定首次提交，已发原次仍可回读。

2026-12-13 第十二批（FR-19-04，G-13，1 批）核内部脱敏规则样例。原文、正则、模板、分类、匹配方式或样例结果不可读时不使用隐藏或掩码值推算，不提交派生结果。当前查询可读且修改获准时验证保存和新实例消费。[样例维护反例](../../tests/runtime/application/desensitization-rule/desensitization-rule-page.test.ts#L134)原六项不可读场景均发出保存。改后保留编辑、零提交，新增规则按首次匹配保存并在独立实例读取。样例通过不证明业务查询已应用该规则。

同一人分别打开两个入口，在各自目标下查一次办理结果。无任一入口的成员直接访问时两边均拒绝。

### 指定运行租户不随管理目标变化

分别核特殊应用的创建宿主、绑定的运行租户、当前人和目标，再按目标解析数据宿主、正式来源与执行范围。用同一人先办目标 A 后办 B，切换时清除旧选择与旧权限，已派发结果沿原目标核验。核本人有权办理的企业内部申请时，按原申请键和独立审批会话追踪决定，禁止沿用受托管理的名单或许可。

运行绑定仅确定特殊应用的运行位置。涉及受托事务时，另取部署方对领码科技逐平台应用的初始委派回读，并核该应用当前有效委派及本人正式入口。曾转移或解除时不按首次部署关系恢复权限。

验收依据见[特殊管理应用](../../docs/architecture/appworks-project-planning/project-governance-regression.md#a-02)、[配置生效](../../docs/architecture/appworks-project-planning/project-governance-regression.md#a-03)、[组织及人员](../../docs/architecture/appworks-project-planning/project-governance-regression.md#a-04)、[使用授权](../../docs/architecture/appworks-project-planning/project-governance-regression.md#a-05)。

## 异常与恢复

在指定租户更换人员或管理目标，旧名单、视图和在途回显不能进入新事项。委派欠证只停相应受托启用。平台与企业各补各自依据，恢复前先查当前有效关系和本人入口。
