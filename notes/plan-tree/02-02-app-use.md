# 02-02 应用使用与资源共享

[00 多企业在线应用开发与运维](00-appworks-plan.md) › [02 企业（租户）](02-tenant.md) · [策划 §4.2](../../docs/architecture/appworks-project-planning/appworks-platform-functional-requirements.md#42-功能清单)

## 目标与边界

每家企业分别取得应用使用关系和所需资源引用，撤销能实际生效。应用开通和数据共享分别审批或按正式关系确认，均须落实到本人本次操作。

## 责任与前置

**企业应用负责人** 牵头。识别创建方、使用方、申请和决定双方，列适用模块、初始化条件及所需资源。

上游依据取自[01-02 平台管理与应用授权](01-02-governance.md)、[03-01 应用登记、配置与生命周期](03-01-identity.md)、[03-04 数据空间与来源绑定](03-04-resources.md)。交付时点见[需求与数据](../../docs/architecture/appworks-project-planning/requirements-traceability.md#i-02)、[企业启用](../../docs/architecture/appworks-project-planning/requirements-traceability.md#i-05)、[工单办理](../../docs/architecture/appworks-project-planning/requirements-traceability.md#i-06)、[运维移交](../../docs/architecture/appworks-project-planning/requirements-traceability.md#i-08)。

适用条件见[企业使用申请、直授、开通与撤销](../../docs/architecture/appworks-project-planning/project-governance-contracts.md#c-04)、[企业资源共享与撤销](../../docs/architecture/appworks-project-planning/project-governance-contracts.md#c-05)、[维度、字典及历史引用](../../docs/architecture/appworks-project-planning/project-governance-contracts.md#c-06)、[应用创建与每项数据宿主的正式绑定](../../docs/architecture/appworks-project-planning/project-governance-contracts.md#c-07)、[设计发布及跨使用范围启用](../../docs/architecture/appworks-project-planning/project-governance-contracts.md#c-08)。

## 工作内容

| 编号 | 功能 | 输入 | 办理 | 输出与接收方 | 失败判定 |
| --- | --- | --- | --- | --- | --- |
| [02-02-01](../../docs/architecture/appworks-project-planning/requirements-traceability.md#f-02-02-01) <a id="02-02-01"></a> | 企业应用管理 | 企业、应用、创建及使用关系 | 在同一企业逐应用区分创建、发现、申请、获准和实际可用 | 建设人进入获准维护范围，使用人只见本人适用入口 | B 可使用 A 创建的 X 时不能改创建归属，检查 Y 不受影响 |
| [02-02-02](../../docs/architecture/appworks-project-planning/requirements-traceability.md#f-02-02-02) <a id="02-02-02"></a> | 申请、开通与撤销 | 申请键、主体、模块、初始化条件 | 申请方和审核方用独立会话按原申请键核状态、决定与允许读取的原因 | 使用人验证初始化、模块、个人导航和实际查询，再核撤销 | 另建同类申请干扰排序，必须读回本笔。撤销后旧页下次访问及新页均复核 |
| [02-02-03](../../docs/architecture/appworks-project-planning/requirements-traceability.md#f-02-02-03) <a id="02-02-03"></a> | 企业资源管理与共享 | 资源归属、版本、用途和授权范围 | 资源方核归属、用途、版本、行字段动作范围，签发正式引用 | 消费应用在自身执行域使用获准视图，记录实际来源 | 同名私有维度不能顶替公共维度，无权不借提供方身份查询 |

## 交付与接收

<a id="w-12"></a>

申请与审核按同一正式键交接。消费应用使用自身身份读取获准的资源引用，不借用提供方会话。

交运行方按企业核应用版本和每项资源的来源、用途及兼容范围。

实现分工见[03-04-05 数据空间包](03-04-05-data-space.md)、[01-01-03 应用壳与导航包](01-01-03-application-shell.md)、[01-01-04 SPARK 平台接入与数据 SDK 包项目](01-01-04-platform-adapters.md)。

接收与协作节点为[03-04 数据空间与来源绑定](03-04-resources.md)、[04-02 页面输入与视图绑定](04-02-bindings.md)。

### 需求与源码覆盖

| WBS 交付项 | 需求依据 | 源码判断 | 源码定位 | 已见行为 | 待交付与验收 | 原差距 |
| --- | --- | --- | --- | --- | --- | --- |
| [02-02-01](#02-02-01) 企业应用管理 | [FR-01-02](../../docs/architecture/appworks-functional-requirements.md#fr-01-02) 应用目录与运行导航 <a id="fr-01-02"></a> | 可追 | [AppList.vue 127](../../src/views/app/AppList.vue#L127)、[AppList.vue 181](../../src/views/app/AppList.vue#L181)、[lowcode-navigation.ts 484](../../src/platform-adapters/application-access/lowcode-navigation.ts#L484-L485) | 目录加载、进入应用、节点授权匹配分别执行 | 目标人独立核可用目录、导航与业务查询，尝试未启用应用及过期直链 | — |
| [02-02-02](#02-02-02) 申请、开通与撤销 | [FR-03-04](../../docs/architecture/appworks-functional-requirements.md#fr-03-04) 申请、我的申请与审核 <a id="fr-03-04"></a> | 部分 | [enterprise-app-auth-application-model.ts 15](../../src/views/features/application/enterprise-app-auth-application/model/enterprise-app-auth-application-model.ts#L15-L19)、[app-auth-review.ts 179](../../src/views/features/application/enterprise-app-auth-application/ui/app-auth-review.ts#L179-L246)、[my-app-auth-request-page.vue 55](../../src/views/features/application/enterprise-app-auth-application/ui/my-app-auth-request-page.vue#L55-L60) | 申请、审核与本人查询使用不同场景，审核复读关系和状态 | 双方独立会话对同一正式申请键查决定、拒因与撤销。服务方补键映射、并发条件和原次结果 | [G-04](../../docs/architecture/appworks-functional-requirements.md#附录-a-现状与已知差距登记) |
| [02-02-03](#02-02-03) 企业资源管理与共享 | [FR-19-03](../../docs/architecture/appworks-functional-requirements.md#fr-19-03) 跨应用共享和撤销 <a id="fr-19-03"></a> | 待接 | [application-database-relations-content.vue 380](../../src/views/features/application/application-context/ui/application-database-relations-content.vue#L380-L384)、[master-data-relationship-page.ts 56](../../src/views/features/shared/runtime/master-data-relationship-page.ts#L56) | 能定位数据库关联与受限主数据读取，未证通用共享决定、授权范围和运行强制 | 资源方提供带版本的正式引用。按消费应用复测撤销后已开下一次访问和新开访问，禁止借源应用身份 | — |

## 验收标准

### 2026-12-31 · 02-02-02 · 申请人确认和撤权后再次进入

本企业使用人按[原申请键](../data-space-retirement-ledger.md#appworks-01-02-02-01-20261230)核对办理对象。取消和重申由[原列表](../../src/views/features/application/enterprise-app-auth-application/ui/my-app-auth-request-page.vue)提交。确认后按原键重新查询，状态或办理人不可写、原先可读的申请时间或备注变化或转为不可读时不暂存。申请人刷新并重新确认后才能办理。时间按原值比对，只用于发现变化，不能识别申请轮次。

[详情与回执](../../src/views/features/application/enterprise-app-auth-application/ui/app-auth-application-entry.vue)在点击时和目录加载后复核同一关系。明确拒读、身份改指或无法核实状态时撤下原结论与入口，保留原提交回执。暂时失败可手动重查。通过复核后仍由[个人业务入口](../data-space-retirement-ledger.md#appworks-02-02-01-20261230)核当前登录人的权限。

[本地反例及验证范围](../data-space-retirement-ledger.md#appworks-02-02-02-20261231)交企业应用负责人和使用人。服务方须提供双方同笔申请、并发决定和实际撤销依据。验收人独立核模块、初始化、个人导航、业务查询以及撤销后的已开和新开实例。

### 2026-12-31 · 02-02-03 · 企业资源管理与共享

本批工程状态：外部。资源方和消费应用方接收[企业资源共享与撤销](../../docs/architecture/appworks-project-planning/project-governance-contracts.md#c-05)及[应用创建与每项数据宿主的正式绑定](../../docs/architecture/appworks-project-planning/project-governance-contracts.md#c-07)的正式输入。原有数据库关联内容已沿消费应用的本次 `sysid`、完整目录、正式关系键和精确回读工作；数据库候选被撤销、重复或字段不可读时不暂存、不保存，目录范围变化或回读不完整时撤下旧详情并只允许重读。主数据关系公共校验已覆盖有总数和无总数的分页边界、越界和缺少边界证明的拒绝。相关工程范围与未验边界见[本批台账](../data-space-retirement-ledger.md#appworks-02-02-03-20261231)。

未验范围：尚无带版本的资源正式引用、授权决定、视图／行／字段／动作运行强制，也没有消费应用在自身执行域中对换版、到期或撤销后的已开实例下一次访问和新实例首读的正式请求与独立回读。恢复时由资源责任方提供上述合同和样本，先核来源、消费应用、用途、版本及有效范围，再按正常、拒绝、同名异源、字段部分撤销、版本冲突和撤销后两类访问复验；在此之前不新增适配器、不借用提供方身份、不进行业务写入或正式共享签收。

2026-12-30 工作令 02-02-01（本地定向验证，正式使用待外部取证）。建设人新增、编辑和回读时核对创建企业与创建人。原值变化时阻止写入或停止后继办理。使用人只从已保存蓝图和本人的匹配授权中取得业务首页候选。未发布、目标或主场景不符、维护中的节点均不进入业务菜单。无业务授权时，同路径的系统设计页仍可作为设计入口，不能据此获得个人业务入口。嵌入和弹窗节点撤权后不由设计菜单补回。目录切换、同键异应用、原创建归属和隐藏入口的本地证据见[企业应用管理交接](../data-space-retirement-ledger.md#appworks-02-02-01-20261230)。

企业应用负责人按本节点的企业使用申请、直授、开通与撤销合同，以及应用创建与每项数据宿主的正式绑定合同接收。待服务方提供原使用关系、适用版本、数据宿主和双方独立会话，再由建设人、使用人和验收人核同一应用的个人入口、正式查询、撤销后已开与新开访问，并确认另一应用不受影响。

2026-12-19 第 1145 批（02-02-03，本地验证）。工作包 02，FR-19-03。[关联数据库](../../src/views/features/application/application-context/ui/application-database-relations-content.vue#L53)只从本次完整、未额外筛选的目录显示可读详情。查询失效时撤下地址和端口，读取失败或不完整可[单独重读目录](../../src/views/features/application/application-context/ui/application-database-relations-content.vue#L163)。[独立页和管理弹窗](../../tests/runtime/application/application-manager/application-database-picker.test.ts#L398)分别验证收窄、请求失败、缺总数和恢复后显示新地址，全程零写入。通用资源共享及跨应用撤销仍待服务合同。

2026-12-19 第 1144 批（02-02-02，本地验证）。工作包 03，FR-03-04、G-04。[申请详情](../../src/views/features/application/enterprise-app-auth-application/ui/my-app-auth-request-page.vue#L311)与[双方提交结果](../../src/views/features/application/enterprise-app-auth-application/ui/app-auth-submission-result.vue#L128)在查询条件改变、尚未刷新时立即撤下旧状态、进入按钮与决定核对结论，保留保存回执。[申请方](../../tests/runtime/application/enterprise-app-auth/enterprise-app-auth-entry.test.ts#L405)旧按钮零读取且不导航，重读原键显示已撤销。[审核方](../../tests/runtime/application/enterprise-app-auth/enterprise-app-auth-handoff.test.ts#L181)按原键恢复核对，全程只提交一次。跨企业同键映射、并发条件及实际撤销强制仍待实服。

2026-12-19 第 1143 批（02-02-01，本地验证）。工作包 01、02，FR-01-02。[目录卡片](../../src/views/app/AppList.vue#L101)与[应用投影](../../src/platform-adapters/application-access/lowcode-application-catalog.ts#L130)共用[可读系统标志](../../src/platform-adapters/application-access/lowcode-application-catalog.ts#L91)。只按数字或文本 0、1 标注应用或应用工场。[卡片验证](../../tests/app/views/app/app-list-dataview.test.ts#L436)覆盖四种合法值、六种异常值及隐藏字段。IsSys 不决定默认项目、应用归属或本人入口。正式启用、导航及业务查询仍须分企业取证。

第七百七十批（02-02-03）。[关联库详情](../../src/views/features/application/application-context/ui/application-database-relations-content.vue#L68)按原键及类型唯一匹配数据库，身份与目标字段均可读才显示该字段。[四项回归](../../tests/runtime/application/application-manager/application-database-picker.test.ts#L334)覆盖近似引用、身份或地址不可读及正常呈现。地址不可读仍可显示获准端口。通用共享仍待资源方提供版本、授权范围及撤销合同，须用消费应用核已开实例下次访问和新开访问。

第七百六十九批（02-02-02）。申请方在[提交后原键查询](../../config/pages/application/enterprise-app-auth/my-requests/pagedata.json#L40)取回记录备注。[结果卡](../../src/views/features/application/enterprise-app-auth-application/ui/app-auth-submission-result.vue#L55)仅在本次状态为拒绝且字段可读时展示。申请说明与审核意见共用字段，不能据此认定作者。[独立及内嵌申请](../../tests/runtime/application/enterprise-app-auth/enterprise-app-auth-entry.test.ts#L377)均核同类记录干扰、字段收回、状态改变及一次提交。双方同键、决定和原因仍需独立实服会话核实。

2026-12-16 第 768 批（02-02-01）。[新增应用](../../src/views/features/application/application-manager/model/application-manager-model.ts#L625)核对原创建会话和草稿中的企业、创建人。[维护](../../src/views/features/application/application-manager/model/application-manager-model.ts#L976)禁止把创建归属混入暂存或已改字段。[主记录回读](../../src/views/features/application/application-manager/model/application-create-main.ts#L35)按创建身份原值比较。[替换创建归属](../../tests/runtime/application/application-manager/application-create-receipt.test.ts#L99)及[会话身份异常](../../tests/runtime/application/application-manager/application-create-receipt.test.ts#L140)均在首次写入前停止，修复草稿可正常保存。回读身份带空白时不写依附记录，核验只读原应用。企业使用授权、其他应用及正式服务端执行范围仍须独立核验。

2026-12-15 第 570 批（02-02-03，本地）。[解除数据库关联](../../src/views/features/application/application-manager/model/application-database-selection.ts#L94)只接受数值 1 或文本 1。按钮、办理原行、独立回读与待删除快照均核同一标记。[确认期间变更标记](../../tests/runtime/application/application-manager/application-database-picker.test.ts#L238)为 1e0 文本时不得提交或遗留待删记录，合法文本及数值仍可删除。FR-19-03 共享范围、版本及撤销后两种访问仍需服务方合同与实服证据。

2026-12-15 第 569 批（02-02-02，本地）。[提交结果](../../src/views/features/application/enterprise-app-auth-application/ui/app-auth-submission-result.vue#L109)在请求状态或当前行变化时撤下先前核对的详情、意见结论和入口，保留原提交回执。[审核反例](../../tests/runtime/application/enterprise-app-auth/enterprise-app-auth-handoff.test.ts#L140)同键重新申请后按原键补读待审批状态，不能沿用旧拒绝意见比对结果，审核只提交一次。双方独立实服回读与并发决定仍待验。

2026-12-15 第 568 批（02-02-01，本地）。[申请入口](../../src/views/features/application/enterprise-app-auth-application/ui/app-auth-application-entry.vue#L53)保留展示时核验的原行和会话。点击前视图同键换源，旧入口失效，零新增核验和导航。[恢复反例](../../tests/runtime/application/enterprise-app-auth/enterprise-app-auth-entry.test.ts#L295)从原回执重新核对后可再次请求个人入口，申请只提交一次。仍待实服验证。通信与导航期间继续检查本次激活状态。

2026-12-15 第 486 批（02-02-01，本地）。[目录卡片](../../src/views/app/AppList.vue#L102)与单项选择共用[可读状态](../../src/platform-adapters/application-access/lowcode-application-catalog.ts#L111)。已确认停用时以刷新目录替换进入动作，恢复后由本人重新选择，仍经正式路由复核。[三项对照](../../tests/app/views/app/app-list-dataview.test.ts#L160)覆盖数字与文本停用、刷新不自动跳转、隐藏状态不展示。未证明实服启用和个人可用性。

2026-12-15 第 470 批（本地）。[新增申请结果](../../src/views/features/application/enterprise-app-auth-application/ui/app-auth-submission-result.vue#L99)以首次正式回读的可读来源企业核后续初始化结果，来源改指或不再可读时不显示替代状态，不开放入口。只对原回执重试，换回执重新核实。[两项反例](../../tests/runtime/application/enterprise-app-auth/enterprise-app-auth-entry.test.ts#L271)恢复原来源后可见已生效，申请只提交一次。

2026-12-15 第 469 批（本地）。[当前应用重选](../../src/services/project/navigation/project-navigation-guard.ts#L535)重新核正式目录与原入口，即使首页地址相同也须重新装配。普通页内查询参数变化沿用当前应用。[五项对照](../../tests/app/services/project/application-switch.test.ts#L479)核停用、目录原行失效、原关系撤销时不提交、不刷新，正常选择与同址重入各提交一次。已开页面撤销后的实际访问另验。

2026-12-15 第 468 批（本地）。[应用选择](../../src/services/project/navigation/project-navigation-guard.ts#L639)以正式目录可读的停用值拒绝目标，先于关系复核和会话提交。[四入口复验](../../tests/app/services/project/application-switch.test.ts#L454)核默认应用退回目录，目录显式选择、业务关系入口和跨应用直达保持原应用与原路径。此项不裁定已开页面处置或状态不可读时的业务许可。

2026-12-15 第 467 批（本地）。[应用目录](../../src/views/app/AppList.vue#L138)从装配开始沿用原登录范围。若两企业都有同键应用，装配后换企业不能用旧场景发起查询。[切换与重试](../../tests/app/views/app/app-list-dataview.test.ts#L186)核旧查询零派发、新企业重新装配和读取。目录可见仅供发现，正式启用另核[适用版本与各数据宿主](../../docs/architecture/appworks-project-planning/project-governance-contracts.md#c-07)。

2026-12-14 第 366 批（02-02-02，本地验证）。[直授确认后](../../src/views/features/application/enterprise-regist-manager/ui/enterprise-app-auth-dialog.vue#L480)按企业和应用独立重查关系，保留原查询范围。[新增](../../src/views/features/application/enterprise-regist-manager/model/enterprise-app-authorization-readback.ts#L66)须完整空结果及新增许可，[恢复](../../src/views/features/application/enterprise-regist-manager/model/enterprise-app-authorization-readback.ts#L79)须唯一原键、未生效且可写。[六类冲突及两个对照](../../tests/runtime/application/enterprise-regist-manager/enterprise-regist-manager-page.test.ts#L1310)验证冲突不提交、不留编辑，正常办理各一次。跨企业实服唯一性及并发控制另验。

2026-12-14 第 365 批（02-02-02，本地验证）。[确认撤销](../../src/views/features/application/enterprise-regist-manager/ui/enterprise-app-auth-dialog.vue#L514)独立复查原企业、应用、关系键与生效状态，按[本次变更字段](../../src/views/features/application/enterprise-regist-manager/model/enterprise-app-authorization-readback.ts#L88)核对写权限及原说明。关系替换、已撤销、权限收回或说明冲突时不提交，保留本地输入。[五类冲突与对照](../../tests/runtime/application/enterprise-regist-manager/enterprise-regist-manager-page.test.ts#L1282)验证未编辑的说明不会覆盖并发更新。实服条件提交及撤销后访问另验。

2026-12-14 第 364 批（02-02-02，本地验证）。[模块取消确认后](../../src/views/features/application/enterprise-regist-manager/ui/enterprise-app-auth-dialog.vue#L559)独立读取原企业的父应用授权和[生效模块关系](../../src/views/features/application/enterprise-regist-manager/model/enterprise-module-authorization-readback.ts#L61)，核唯一关系、父节点和删除许可。提交仍使用原查询，确认后按原关系和节点查有无剩余生效授权。[四种冲突及正常撤销](../../tests/runtime/application/enterprise-regist-manager/enterprise-regist-manager-page.test.ts#L1256)核零误删和另一企业同节点不变。实服并发条件及撤销后业务访问仍待验证。

2026-12-14 第 363 批（02-02-02，本地验证）。[新申请回执](../../src/views/features/application/enterprise-app-auth-application/ui/app-auth-submission-result.vue#L15)首次读取后可继续按原键核对。仅失败且本次可读时展示[初始化原因](../../src/views/features/application/enterprise-app-auth-application/ui/app-auth-submission-result.vue#L48)。[独立和内嵌入口](../../tests/runtime/application/enterprise-app-auth/enterprise-app-auth-entry.test.ts#L238)各提交一次、原键读取四次，另一笔已生效关系不能提前开启入口。字段收回或状态转为有效后不再显示旧错误。初始化状态由夹具变化驱动，实际模块启用、个人导航及业务查询仍需实服验证。

2026-12-14 第 362 批（02-02-01，本地验证）。[申请入口](../../src/views/features/application/enterprise-app-auth-application/ui/app-auth-application-entry.vue#L73)点击时和[目标应用会话提交前](../../src/services/project/navigation/project-navigation-guard.ts#L638)两次按原关系键重读，复核后再查原页面、会话和选择是否仍有效。[目录加载期间](../../tests/runtime/application/enterprise-app-auth/enterprise-app-auth-entry.test.ts#L220)撤销或读取失败均停止提交，仍有效时继续；[守卫延迟测试](../../tests/runtime/auth-nav/navigation/project-navigation-guard.test.ts#L1299)核原路由及原应用保持不变。前端复核不能证明服务端原子撤销或已开业务页的后续访问结果。

2026-12-14 第 361 批（02-02-01，本地验证）。[点击进入时](../../src/views/features/application/enterprise-app-auth-application/ui/app-auth-application-entry.vue#L75)按原键复核，明确已失效则撤下旧状态和入口，读取失败可重试。[详情和回执](../../tests/runtime/application/enterprise-app-auth/enterprise-app-auth-entry.test.ts#L52)重查显示已撤销，保留原提交回执。[新会话独立打开](../../tests/runtime/application/enterprise-app-auth/enterprise-app-auth-entry.test.ts#L195)同应用另一有效关系仍可请求导航。未证明已进入业务页的服务端撤销强制。

2026-12-14 第 360 批（02-02-01，本地验证）。[同键连续办理](../../tests/runtime/application/enterprise-app-auth/enterprise-app-auth-handoff.test.ts#L96)从申请页取消 R1 并重新申请，来源企业审核页拒绝，申请方新实例按 R1 读到新意见，无进入动作。三次写入均指向 R1，同企业同应用已生效的 R2 保持原值。使用本地共享数据夹具和分离的模拟登录，正式跨场景键映射及并发决定仍待实服核验。

2026-12-14 第 359 批（02-02-01，本地验证）。[审核提交](../../src/views/features/application/enterprise-app-auth-application/ui/app-auth-review.ts#L229)仅保留实际修改的拒绝意见供本次比对。[原键回读](../../src/views/features/application/enterprise-app-auth-application/ui/app-auth-submission-result.vue#L101)区分保存回执、当前状态与意见比对。仍为拒绝且当前意见可读、相等才报告内容一致。[改写、不可读、重新申请、取消](../../tests/runtime/application/enterprise-app-auth/enterprise-app-auth-handoff.test.ts#L66)均不以旧值认领，补读只查不写。同值不证明决定版本，双方原次决定及并发控制仍待实服取证。

2026-12-14 第 358 批（02-02-01，本地验证）。[原申请详情](../../src/views/features/application/enterprise-app-auth-application/ui/my-app-auth-request-page.vue#L98)和[提交后关系回读](../../src/views/features/application/enterprise-app-auth-application/model/enterprise-app-auth-application-model.ts#L76)按原始状态判定。状态隐藏、缺失、空白或首尾带空格时，不显示决定、备注或进入动作。[重开](../../tests/runtime/application/enterprise-app-auth/enterprise-app-auth-handoff.test.ts#L51)零写入，[已收到回执](../../tests/runtime/application/enterprise-app-auth/enterprise-app-auth-pages.test.ts#L692)保留核对入口，不重复申请。跨企业同键及独立审批决定待实服验收。

2026-12-13 第 174 批（02-02-01，[目录投影](../../src/platform-adapters/application-access/lowcode-application-catalog.ts#L116)、[导航根](../../src/platform-adapters/application-access/lowcode-application-catalog.ts#L50)及[企业归属反例](../../tests/app/lowcode/resources/application/lowcode-application-catalog.test.ts#L191)本地已核，空值或不可读时归属未知）。核对目录投影和应用选择交给运行上下文的企业与导航根原键。正式查询结果不得裁剪成另一身份，允许创建企业与运行企业不同，回归目录、应用选择与导航。

2026-12-13 第 170 批（02-02-02，[进入前复核](../../src/views/features/application/enterprise-app-auth-application/ui/app-auth-application-entry.vue#L72)与[撤销反例](../../tests/runtime/application/enterprise-app-auth/enterprise-app-auth-entry.test.ts#L52)本地已核）。申请详情和提交结果的“进入应用”在导航前按原关系键重新读取，核申请企业、来源企业、应用、申请类型和有效状态。相同应用的另一关系不能替代原申请。读取失败或会话变化不导航，个人目录、导航及发布版本仍由项目守卫独立核验。

2026-12-13 第八十七批（1 批）复核第八十六批未取得的刷新回执。以设计工作区可见且蓝图读取提示消失为就绪条件。首次进入及连续两次刷新均收到同一应用、同一导航根的正式菜单响应，业务码成功，路由及节点参数一致。该项仅证明本企业设计页重开和菜单重读，不代表业务页或其他企业获得权限。

2026-12-13 第八十六批（1 批）实服只读核应用目录进入、刷新和返回。两次独立浏览器会话均从目录进入含“工单”的卡片后返回。正式导航请求的应用标识与首次落点一致，实际为应用设计页。刷新保留路径和节点参数，重新取得正式授权仍待复验。此项只覆盖应用选择，不签收工单办理。

2026-12-13 第八十五批（1 批）企业应用目录切换须以本次登录与最新选择为准。换人或后发操作完成后不显示前次迟到消息，当前选择的原行失效仍须提示。[目录点击联测](../../tests/app/views/app/app-list-dataview.test.ts#L231)核对原选择校验回调和提示次数。

2026-12-13 第五十七批（授权列表原登录，1 批）从列表加载时保留原登录，重新登录后不得使用旧列表发起申请、撤销或审核。 [enterprise-app-auth-application-model.ts 142](../../src/views/features/application/enterprise-app-auth-application/model/enterprise-app-auth-application-model.ts#L142) 在各页装配时捕获身份，操作前复核。[enterprise-app-auth-pages.test.ts 1367](../../tests/runtime/application/enterprise-app-auth/enterprise-app-auth-pages.test.ts#L1367) 三例改前失败，改后旧列表不再打开申请草稿、读取审核关系或提交取消，联测 232 项通过。实服双会话核验待办。

2026-12-13 第五十六批（申请方企业身份，1 批）核对企业主键、简称和原登录。我的申请列表、详情、撤销与结果回读须拒绝同简称异企业及原键改指，不改变审核方目标企业。申请方 default、byId 与 bySubmittedId 同查 enterprise_id 和 ent_shortname，主键缺失、与登录人企业键冲突时拒绝，办理中同简称换企业或原键改指时零写入。审核仍核原目标。4 文件 229 项本地通过。待服务方核 47DA 模型字段可读与过滤、双方同键及并发决定。

2026-12-13 第十一批（02-02-03 资源引用，1 批）核应用关联数据库解除。确认期间换行、原键改指或改为默认库均不得删除。未变时只删原关联并回读。此项仅验已登记的数据库引用入口，FR-19-03 通用共享决定和撤销仍待服务合同。[解除关联测试](../../tests/runtime/application/application-manager/application-database-picker.test.ts#L239)覆盖改指、默认库、换行、撤权、暂存后失效、回执丢失和正常删除。前五项零写入，回执丢失时仅核验原提交。

2026-12-13 第九批（FR-03-04，G-04，1 批）核我的申请从列表到详情的原应用及来源企业。原键改指时不呈现替代结果、不开放进入应用、零写入。身份未变时允许独立读取新状态。改前两项改指均显示替代结果，改后申请与导航 162 项通过。

2026-12-13 第十批（FR-03-04，G-04，1 批）沿用原申请来源核取消与重新申请。复查发现改指时零提交，回执后改指时仅补读原关系。[申请办理反例](../../tests/runtime/application/enterprise-app-auth/enterprise-app-auth-pages.test.ts#L337)改前 3 项失败，改后连同第九批共 165 项通过。首次申请的发布者与来源关系需服务方确认。

先办两笔同类申请，再对其中一笔并发决定。双方按原键读同一终态，核竞争决定仅一笔生效。实际用户核目录、导航和正式查询。

首个接收方复验见[正式服务合同包](../../docs/architecture/appworks-project-planning/platform-capability-projects.md#handoff-p09)、[来源与参考数据包](../../docs/architecture/appworks-project-planning/platform-capability-projects.md#handoff-p12)、[审批办理包](../../docs/architecture/appworks-project-planning/platform-capability-projects.md#handoff-p17)。按实际采用范围逐项留证，未选用的能力不计通过。

验收依据见[使用授权](../../docs/architecture/appworks-project-planning/project-governance-regression.md#a-05)、[共享及撤销](../../docs/architecture/appworks-project-planning/project-governance-regression.md#a-06)、[应用生命周期](../../docs/architecture/appworks-project-planning/project-governance-regression.md#a-07)。

## 异常与恢复

企业仅获应用使用权时，受限共享仍不可用。撤销一项后查已开下次访问与新开，查其余有效引用及历史。授权方核原申请、竞争结果和有效范围。补齐绑定后，按原范围和新会话复验。
