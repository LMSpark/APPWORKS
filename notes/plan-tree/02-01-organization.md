# 02-01 企业配置与组织人员

[00 多企业在线应用开发与运维](00-appworks-plan.md) › [02 企业（租户）](02-tenant.md) · [策划 §4.2](../../docs/architecture/appworks-project-planning/appworks-platform-functional-requirements.md#42-功能清单)

## 目标与边界

企业配置按适用范围生效，业务页面能准确引用人员和任职。企业维护本企业资料及任职事实，应用自行维护其适用配置。

## 责任与前置

**企业内部事务负责人** 牵头。准备同名人员、多任职、停用岗位和一项能在实际应用中观察到的企业配置。

上游依据取自[01-01 企业开通与登录](01-01-access.md)。交付时点见[企业接入](../../docs/architecture/appworks-project-planning/requirements-traceability.md#i-01)、[企业启用](../../docs/architecture/appworks-project-planning/requirements-traceability.md#i-05)、[工单办理](../../docs/architecture/appworks-project-planning/requirements-traceability.md#i-06)。

适用条件见[企业接入、会话、目录与配置](../../docs/architecture/appworks-project-planning/project-governance-contracts.md#c-01)、[应用创建与每项数据宿主的正式绑定](../../docs/architecture/appworks-project-planning/project-governance-contracts.md#c-07)。

## 工作内容

| 编号 | 功能 | 输入 | 办理 | 输出与接收方 | 失败判定 |
| --- | --- | --- | --- | --- | --- |
| [02-01-01](../../docs/architecture/appworks-project-planning/requirements-traceability.md#f-02-01-01) <a id="02-01-01"></a> | 企业资料和配置 | 原企业、配置项、适用范围与原版本 | 确认企业及登录策略、默认应用等实际改项，核权限后提交 | 本企业经办人核回执、重读，使用者另查新旧会话生效值 | 默认应用不可用时不得跳过授权，读取失败与缺项分开反馈 |
| [02-01-02](../../docs/architecture/appworks-project-planning/requirements-traceability.md#f-02-01-02) <a id="02-01-02"></a> | [组织、岗位与人员](02-01-02-organization.md) | 组织、岗位、人员及原任职关系 | 分别核人员身份、组织、岗位、任职及有效状态后变更 | 获准的工单分派页按正式人员引用列可选承办人 | 重名不得替换，停用后复查新选择及历史原任职 |

## 交付与接收

<a id="w-13"></a>

企业配置和任职分别经本企业命名视图维护，运行方按正式身份重读，页面只消费当前适用结果。

交当前企业独立重读原项，交应用核人员引用及已开和新开配置效果。

实现分工见[03-04-05 数据空间包](03-04-05-data-space.md)、[01-01-04 SPARK 平台接入与数据 SDK 包项目](01-01-04-platform-adapters.md)、[01-01-05 平台组合宿主项目](01-01-05-platform-host.md)。

接收与协作节点为[03-01 应用登记、配置与生命周期](03-01-identity.md)、[04-02 页面输入与视图绑定](04-02-bindings.md)。

### 需求与源码覆盖

| WBS 交付项 | 需求依据 | 源码判断 | 源码定位 | 已见行为 | 待交付与验收 | 原差距 |
| --- | --- | --- | --- | --- | --- | --- |
| [02-01-01](#02-01-01) 企业资料和配置 | [FR-03-02](../../docs/architecture/appworks-functional-requirements.md#fr-03-02) 企业配置与默认应用 <a id="fr-03-02"></a> | 可追 | [enterprise-config-dialog.vue 122](../../src/views/features/application/enterprise-regist-manager/ui/enterprise-config-dialog.vue#L122-L147)、[enterprise-config-readback.ts 123](../../src/platform-adapters/resources/system/enterprise-registration/enterprise-config-readback.ts#L123)、[enterprise-landing.ts 276](../../src/services/tenant/enterprise-landing.ts#L276-L327) | 配置提交后按原企业回读，默认入口在登录后另行处理 | 配置人复验清空、改绑、默认应用失权及新会话，不自动改变另一企业 | — |
| [02-01-02-01](02-01-02-organization.md#02-01-02-01) 主数据和任职 | [FR-17-01](../../docs/architecture/appworks-functional-requirements.md#fr-17-01) 企业主数据 <a id="fr-17-01"></a> | 可追 | [hr-master-directory.vue 12](../../src/views/features/organization/master-directory/ui/hr-master-directory.vue#L12)、[organization-record-save.ts 22](../../src/platform-adapters/resources/system/organization/organization-record-save.ts#L22-L34)、[appointment-record-detail.vue 30](../../src/views/features/organization/master-directory/ui/appointment-record-detail.vue#L30) | 主数据目录按场景和应用建上下文，任职编辑与保存由记录工具承接 | 组织维护人核机构、岗位、人员与任职原键，异企同名和撤权后重开须隔离 | — |
| [02-01-02-02](02-01-02-organization.md#02-01-02-02) 人员引用与跨应用选择 | [FR-17-02](../../docs/architecture/appworks-functional-requirements.md#fr-17-02) 候选与跨应用消费 <a id="fr-17-02"></a> | 部分 | [application-owner-candidates.ts 54](../../src/views/features/application/application-manager/model/application-owner-candidates.ts#L54-L78)、[application-owner-relation.ts 68](../../src/views/features/application/application-manager/model/application-owner-relation.ts#L68)、[master-data-relationship-page.ts 56](../../src/views/features/shared/runtime/master-data-relationship-page.ts#L56) | 负责人候选复查、关联刷新和范围字段读取有路径 | 使用应用以正式人员引用复验停用、调岗、跨应用来源和原任职历史，不能借目录权限 | [G-07](../../docs/architecture/appworks-functional-requirements.md#附录-a-现状与已知差距登记) |

## 验收标准

2027-01-02（02-01-01，外部复核）。参考通用 CRUD 只按主键更新，回执不带原请求终态。前端已在提交前比较原值，失联后不把同值回读当成原次成功。这两项不能由前端补造。本地设定、清除和回读路径保持。状态仍记外部：获准普通成员冷登录、跨会话生效、条件提交和原请求终态仍缺。

2027-01-02（02-01-01，本地复核）。默认应用改设与清除、按实际修改字段写入、原企业回读及读取失败与缺项分开反馈的现有反例全部通过，未发现可复现缺陷，未改代码。证据见[本次记录](../data-space-retirement-ledger.md#appworks-order-02-01-01-20270102)。状态记外部：获准普通成员冷登录、[跨会话与跨企业生效](../../docs/architecture/appworks-project-planning/project-governance-regression.md#a-03)及并发归因合同仍缺。

2026-12-19 第 1225 批（02-01-01，FR-03-02）。[企业配置冲突](../../tests/app/services/project/enterprise-landing.test.ts#L637)时保留原文，禁止自动进入或清除默认项。已确认写入后若回读有冲突，保留回读待核，原配置修正后再核原企业，不重发。普通成员实服冷登录仍待企业提供样本。 [验收记录](../data-space-retirement-ledger.md#appworks-keys-1225)

2026-12-19 第 1224 批（02-01-01，FR-03-02，本地）。[设定和清除](../../tests/app/services/project/enterprise-landing.test.ts#L880)均从当前企业原视图取配置。同字段的其他成员数值溢出时，未生成编辑补丁，保存请求为零。修正源值后仅写原企业一次，保留 false、0 和 null，按原键回读。接收[公共字段处理](03-04-05-02-data-execution.md#验收标准)结果，服务端为夹具，未设置真实企业的默认项。有效普通成员冷登录及并发更新条件仍待正式核验。

2026-12-19 第 1223 批（02-01-01，只读核对就绪）。[普通成员核对](../formal-acceptance-recovery.md#企业配置负责人和获准普通成员)将获准样本与冷登录本人、本企业原行、可用项目、个人入口、实际页面和首笔查询对齐。19 个错配及缺项输入均未通过。既有缺项样本只支持进入目录的结论。待企业方提供已配置有效默认应用的获准普通成员，按[本批记录](../data-space-retirement-ledger.md#appworks-observations-1223)独验。

2026-12-19 第 1218 批（02-01-01，实服只读烟测）。指定会话读取到一行企业配置，未见 `ent_config.defaultApplicationId`。[登录落点](../../src/services/tenant/enterprise-landing.ts#L267)提示未设置默认应用，进入应用列表，刷新仍在目录。已补[本次空配置落点](../data-space-retirement-ledger.md#appworks-smoke-1218)。企业仍须提供已设有效默认应用的普通成员，独立冷登录核本人首页与首笔业务查询。

2026-12-19 第 1140 批（02-01-01，本地验证）。FR-03-02，工作包 01、03。[应用目录](../../src/views/features/application/application-manager/ui/application-manager-page.vue#L351)仅原回执未知时提示保存未确认。[应用编辑](../../src/views/features/application/application-manager/ui/application-manager-form-dialog.vue#L203)分开提示应用已保存与租户门户结果，[关闭](../../src/views/features/application/application-manager/ui/application-manager-form-dialog.vue#L162)不撤销应用。[挂载验证](../../tests/runtime/application/application-manager/application-default-feedback.test.ts#L29)关窗后在目录核验原次或仅回读，应用和门户各只提交一次。实服原次终态及冷登录仍待验。

2026-12-19 第 1139 批（02-01-01，本地验证）。FR-03-02、DX-01、DX-04，工作包 01、03。[本企业改设或清除默认应用](../../src/services/tenant/enterprise-landing.ts#L176)从原视图编辑补丁捕获完整 ent_config 的[比较条件](../../src/platform-adapters/resources/system/enterprise-registration/enterprise-config-readback.ts#L68)，按原企业重读并[核应用键和配置内容](../../src/services/tenant/enterprise-landing.ts#L237)。[反例](../../tests/app/services/project/enterprise-landing.test.ts#L665)覆盖审核值变化、嵌套策略丢失、空对象变 null、失败后只读重试及仅键序或排版变化。回读不一致不自动覆盖新值。并发归因及原子更新仍待服务合同。

2026-12-16 第 765 批（02-01-01）。[企业配置保存核对](../../src/platform-adapters/resources/system/enterprise-registration/enterprise-config-readback.ts#L68)区分 null、空文本和空 JSON 对象。非空 JSON 继续按结构比较。[乙企业编辑注册审核](../../tests/runtime/application/enterprise-regist-manager/enterprise-config-fields.test.ts#L42)时，四种原值变化均停止提交，保留并发值，甲企业不变。原 null、空文本未改或仅空对象排版变化时仅提交一次，显式 false 回读一致。本地模拟覆盖保存前已读取的冲突，读后并发仍需服务端条件提交及原请求证据。

2026-12-16 第 743 批（配置生效验收，正式组合 blocked）。按[配置生效用例](../../docs/architecture/appworks-project-planning/project-governance-regression.md#a-03)先记录三处原值、版本与来源。每轮仅变更表中一项，取得本次回执后，由另一会话按原项重读，再对照已开页面与新实例在规定生效时点实际消费的值。下表为待验条件。

| 独立变更 | 甲用 X | 乙用 X | 甲用 Y |
| --- | --- | --- | --- |
| 甲的企业项，明确适用于 X 和 Y | 读取甲的新值 | 保留乙的原值 | 读取甲的新值 |
| X 的共同项，两企业均适用且无差异项 | 采用 X 的新值 | 采用 X 的新值 | 保留 Y 的原值 |
| X 仅适用乙的差异项，须有正式适用规则 | 甲的 X 不变 | 按规则核实际值与来源 | Y 不变 |

每轮核其他配置原记录未被改写。并发同值仍按原请求核对，不能仅凭值相同认定本次成功。缺失、显式空、零、false、无权、读取失败分别取证。冲突无裁决时停用依赖该项的任务。默认应用无权时回目录重选。由[应用配置](03-01-identity.md#03-01-02)提供应用侧依据，交[组合宿主](01-01-05-02-platform-assembly.md#01-01-05-02-03)核版本及[实际页面](04-02-bindings.md#04-02-01)采用。

2026-12-15 第 562 批（02-01-01，本地）。[企业配置弹窗](../../src/views/features/application/enterprise-regist-manager/ui/enterprise-config-dialog.vue#L163)按实际修改字段校验登录策略和企业 JSON 配置。[字段隔离](../../tests/runtime/application/enterprise-regist-manager/enterprise-config-fields.test.ts#L6)核隐藏登录策略时单改用户注册审核、隐藏配置时单改登录策略，分别只写和回读目标字段。直接清空策略或提交错误长度范围均零写入。仅证明现有管理入口，内部办理资格、策略服务实际执行和新旧会话效果待正式验收。

2026-12-15 第 539 批（02-01-01，本地联验）。[企业配置至实际路由](../../tests/runtime/auth-nav/navigation/enterprise-default-commit.ts#L67)使用登记的 tenantEnterprise 视图配置、DataSpaceRuntimeApi、登录落点及路由守卫。初读、选应用前、装配后均按同一企业主键查询，不带 X-AppId。稳定时仅挂载一次，改绑、清空、字段隐藏或原企业记录消失均释放实例并回目录，不借同简称另一企业配置，无保存。目录装配、可见应用及服务响应使用夹具，未验实服。

2026-12-15 第 538 批（02-01-01，本地）。[登录自动入口提交前](../../src/services/project/navigation/project-navigation-guard.ts#L433)用原企业目录视图再查默认应用，返回后核路由、应用和原页面实例。[首页装配中改绑、清空或失去读取权限](../../tests/runtime/auth-nav/navigation/enterprise-default-commit.ts#L137)均释放未挂载实例并返回应用目录。[手动导航](../../tests/runtime/auth-nav/navigation/enterprise-default-commit.ts#L164)优先于自动入口迟到的成功或失败。已打开的页面不因此跳转。配置读取和路由装配分段使用夹具，未验实服。

2026-12-14 第 357 批（02-01-01，本地验证）。[已开应用管理页手动刷新](../../src/views/features/application/application-manager/ui/application-manager-page.vue#L302)保留列表分页，同时用新的企业配置视图重取默认项目和写权限。[改绑、收回写权限和清空](../../tests/runtime/application/application-manager/application-manager-page.test.ts#L1339)均不派发保存。[待核验时禁用刷新](../../tests/runtime/application/application-manager/application-manager-page.test.ts#L574)，保留原实例和核验动作。已开业务页不因登录默认项变化自动跳转。实服跨会话效果另验。

2026-12-14 第 356 批（02-01-01，本地验证）。[默认应用改绑和清除](../../tests/app/services/project/enterprise-landing.test.ts#L742)用原企业保存，保留登记审核显式关闭值。销毁配置实例后用独立会话和新 DataSet 读取夹具持久值。改绑进入新应用，清除回到目录，登录复核前再次变更则放弃原落点，均只写一次。导航守卫另见[业务入口验证](../../tests/runtime/auth-nav/navigation/project-navigation-guard.test.ts#L1057)。仍须实服核对原次回执、已开和新开效果以及另一企业不受影响。

2026-12-15 第 561 批（02-01-01，本地）。[默认应用原次核验](../../src/services/tenant/enterprise-landing.ts#L215)要求原请求终态，返回后复核企业。改设或清除丢失回执时，[连续两次同值回读](../../tests/app/services/project/enterprise-landing.test.ts#L839)均保留待核，重复保存无新写入。新登录按现行配置及本人可见目录独立进入，不认领旧提交。服务方仍须提供原请求终态，按原企业、原次及行键核实后再验独立回读。

2026-12-14 第 351 批（02-01-01，本地验证）。[默认应用核验](../../src/services/tenant/enterprise-landing.ts#L215)先核原企业，按原批次、数据库视图和行键判定，错配不清待核，完整确认后独立回读。[切换反例](../../tests/app/services/project/enterprise-landing.test.ts#L799)切回同键仍缺原请求终态时保留待核，重复保存零新增写入。[新会话](../../tests/app/services/project/enterprise-landing.test.ts#L851)从同一夹具存储独立装配本企业配置，模拟个人目录可见时进入应用，隐藏时提示并进入列表。未验实服。

2026-12-13 第 166 批（02-01-01，[本地反例](../../tests/app/services/project/enterprise-landing.test.ts#L182)已核）。[默认应用引用](../../src/services/tenant/enterprise-landing.ts#L140)关系到自动进入、改设、停用及删除。原配置中的异常键不能证明应用未被引用。保持原值可清除，清除后重新读取再办理。

2026-12-13 第 162 批核[默认应用写前检查](../../src/services/tenant/enterprise-landing.ts#L153)及[状态变化、异常键清除和配置变化](../../tests/app/services/project/enterprise-landing.test.ts#L169-L209)。企业默认应用设置先重读企业配置，再核本人可见的目标项目及状态，写前复查原配置查询和默认值。配置重读期间应用停用、不可读或退出目录均不派发。登录时不将带空白的原键归并到另一应用。

2026-12-13 第八十四批（1 批）企业默认应用不可用或未配置时，核实实际提交的目录页面、导航和无应用执行域后才提示进入成功。取消、跳离或换人不冒报成功。[五项导航反例](../../tests/app/services/project/enterprise-landing.test.ts#L305)均在本地验证。单企业实服从登录进入未设置默认应用的目录，提示与当前路由一致。

2026-12-13 第五十五批（默认应用设置，1 批）复核设置、清除默认应用的首次派发，原登录或原查询失效必须零写入，未知回执仍沿原批核验。设置及清除在登录切换时原先各发出一次写入，接入 saveEnterpriseConfiguration 后两例及更换企业查询例均为零。6 文件 257 项本地通过，双企业实服复核待办。

2026-12-13 第五批沿企业默认项目设置、入驻配置和登录入口核目录标识。两个入口均不得把无应用目录设为业务默认项目。已有错误值须可清除，登录时提示并返回目录。以两处设置零写入、清除后按原企业回读及登录不进入同名应用为退出条件。改前 3 个反例均失败，改后登录、入驻、应用管理与导航守卫 6 文件 312 项通过。实服新会话复核待办。

同名人员中只停一项任职，分派页按引用重查候选。已办工单仍可解释原任职。另核配置在适用应用的实际效果。

验收依据见[配置生效](../../docs/architecture/appworks-project-planning/project-governance-regression.md#a-03)、[组织及人员](../../docs/architecture/appworks-project-planning/project-governance-regression.md#a-04)。

## 异常与恢复

模拟并发同值更新。以原次依据判断本次是否成功，不能靠重读同值认领。停用一项任职后复验其他有效任职。企业经办人核原操作与当前版本，重新取得有效任职和配置后复查。
