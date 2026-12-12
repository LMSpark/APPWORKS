状态：draft

# 既有取证 02-02 · 委派、申请与共享

既有专项执行和取证资料。现行承接工作包为 [W-11](../docs/architecture/appworks-project-planning/plan-tree/05-use-scope/05-02-management-app.md#w-11)、[W-12](../docs/architecture/appworks-project-planning/plan-tree/05-use-scope/05-03-use-bindings.md#w-12)、[W-14](../docs/architecture/appworks-project-planning/plan-tree/06-runtime/06-01-page-runtime.md#w-14)、[W-15](../docs/architecture/appworks-project-planning/plan-tree/06-runtime/06-02-original-operation.md#w-15)。

依据原工作包职责、当前源码与正式证据推进，对应工作包、用例和前置以父计划为索引。 [专题取证说明](02-plan-appworks-functional-requirements-optimization-governance-identity.md) · [既有任务及取证索引](../docs/architecture/appworks-project-planning/legacy-acceptance-crosswalk.md) · [需求说明书](../docs/architecture/appworks-functional-requirements.md)

## 2. 委派、申请与授权裁决

| 要求与追踪 | 源码证据和业务入口 | 拟改文字或边界 |
| --- | --- | --- |
| FR-19-01 · DX-02 · AT-02 · G-05 | 平台系统菜单由登记投影，现行入驻页以 `platform` 登记。台账 B 要求部署提供逐应用委派以及服务提供无应用域个人入口。 [菜单投影](../src/platform-adapters/application-access/system-navigation.ts) · [台账 B](data-space-retirement-ledger.md#appworks-formal-acceptance-resume) | 明列初始委派的部署身份、完整正式应用清单和领码稳定租户键，逐应用确认；正式维护入口分别办理建立、转移和解除。冲突、已解除、身份不唯一、结果未知即停，登录、开页及空查询的补写数为零。分别核所有权、发布者、使用授权、模块、默认应用、共享和个人许可。 |
| FR-19-02 · DX-02/03 · AT-02 · G-05 | 企业应用管理和组织入口有 `enterprise` 页面登记，受托管理的个人无应用域入口待服务。 [页面登记](../config/navigation/vue-pages.json) · [台账 B](data-space-retirement-ledger.md#appworks-formal-acceptance-resume) | 企业内部按本企业且当前人正式获准读取入口；受托按指定有效委派与当前人正式入口取交集。分别写入口、原名单、执行域、DataView、写入与回读。共用工作区壳时仍须用各自数据与权限来源。 |
| FR-03-03 · DX-02 · AT-04 | 入驻场景含 `enterprise_app_auth@default`、`enterprise_module_auth@default`，以正式 relation `id` 和作用域内 `enterprise_id + app_id` 或 `enterprise_id + nav_id` 复核，导航节点另核应用归属。 [原场景](../config/pages/application/enterprise-regist-manager/pagedata.json) · [关系保存](../src/platform-adapters/resources/system/application-authorization/authorization-relation-save.ts) | 直授、应用初始化、模块新增或再授权、使用授权撤销各写原目标、状态和权限条件。授权关系读回、应用可见、个人导航和正式业务查询各自取得证据。应用运维或项目设计权限依各自合同。 |
| FR-03-04 · DX-02 · AT-04 · G-04 | 隐藏申请入口以「我的申请」为 `identityHost`。本次调用显式接入审核场景 `C06D41607B6258106F35A0A319B71804@Base_AppSystemList@published` 作候选，写入申请场景 `02215DFBCA2079FBC076CEF7D91FBF6E@enterprise_app_auth@default`（模型 `44a9432c-2fc5-4e1a-9a62-7d528696c4e2`）；「我的申请」场景 `47DA54EA853C8780976D43CF2369B096`（模型 `e666fd6e-ffae-40b4-8622-b6bc2ec1e102`）用 `default/byId/bySubmittedId`；审核场景（模型 `6a72428e-27bf-483d-8262-1796e4b49f98`）用 `default/audit/byDecisionId`。 [申请内容](../src/views/features/application/enterprise-app-auth-application/ui/apply-app-auth-content.vue) · [三场景登记](../config/pages/system-scenarios.json) · [审核场景](../config/pages/application/enterprise-app-auth/review/pagedata.json) | 建议把 G-04 的候选接续记为当前显式绑定，保留原页面、场景和权限，是否归并候选源留给将来的场景设计评审。把真正的放行缺口写为前置 E：服务认定的单次申请键、三模型映射、条件决定、原次终态与可读拒绝原因。已有局部模型键或按关系读取的状态只证明该视图所知，尤其重申并存时不能拿最近记录或相同关系替代单次键。 |
| FR-19-03 · DX-02/03/08 · AT-04/08/09/15/19 | 台账 E 等待正式共享范围与撤销；字典与维度归属、版本和完整引用另见 G-09。 [台账 E](data-space-retirement-ledger.md#appworks-formal-acceptance-resume) · [资源链 DX-08](../docs/architecture/appworks-functional-requirements.md#51-核心链资源专题与-smartbid) | 分开写目录发现、获准引用持久化及运行强制。引用至少按合同定位源资源、适用视图和版本，消费调用自带当事人与消费应用执行域。原行仍归正式来源，服务裁决到资源、视图、行、字段和动作。禁止复制生产数据和借来源应用请求头。跨应用字典、维度及人员部署前逐项核归属、版本和有效范围。 |
| FR-19-04 · DX-03 · AT-07 · G-13（载荷待决关联 G-01） | 已登记脱敏规则 `Base_Desensitization_Rule@default`，包含样例计算。授权配置、功能标签入口及完整持久引用保护尚未核实。 [脱敏场景](../config/pages/governance/desensitization-rule/pagedata.json) · [脱敏维护](../src/views/features/governance/desensitization-rule/ui/desensitization-rule-page.vue) · [权限合同](../docs/architecture/PERMISSION_SYSTEM.md) | 规则维护按正式规则键及当前权限办理，删改前核适用持久引用。规则写回、样例计算和普通成员获准运行三个结果分列。运行继续消费数据空间默认权限、功能标签及正式查询裁决，按可读、隐藏或脱敏、写入、必填、删除、父行新增子项与集合投影核对。缺载荷按 §8 待决项处理。 |

**验收步骤**

1. AT-02 先按完整清单逐应用读回部署委派，再按原部署输入复验无重复、无覆盖、无复活。获准维护入口的建立、转移、解除另核原关系和回执，范围错、原记录已变或未决即停。用同一企业四种正式许可组合验证仅内部、仅受托、两者可用、两者皆不可用，再加入领码同企业无个人许可的成员。记录各自入口及真实请求域、名单、DataView 和原键。解除后在已开实例下次访问及新入口查实际收窄。
2. AT-04 先走申请候选命名视图，核已发布候选、原应用及申请资格，候选缺失、未读完、拒绝访问和正常零项保留各自结果。核 `PENDING` 可取消，`REJECTED / CANCELLED / REVOKED / FAILED` 可重新发起。审核前按原来源与当前人权限定位 `REQUEST + PENDING`，复核原企业、应用、申请身份、状态及实际改动字段；批准进入 `INITIALIZING`，拒绝进入 `REJECTED`。先验同一关系的首轮，在服务许可的状态后再验重申，分别取得正式申请单次键和各自回执。另在同一待审轮次交错批准与拒绝或审核与取消，按各自操作关联核条件裁决，至多一项生效。申请方、审核方用独立会话按同一单次键重开，各按许可读决定及拒绝原因，另外验初始化失败与待核无重发。
3. AT-04 对两个企业、多个应用及模块分别执行获准的直授、应用初始化、模块授权与撤销，逐目标对账回执。独立重开时先核租户目录，再核实际个人业务导航与正式业务 DataView。直授后的初始化未完成或个人入口缺失，保持各自未满足状态。撤销验证已开实例下次访问和新实例，业务读取、界面可见字段及动作实际符合当前许可。对应关系证据可用于 AT-03 冷登录的实际使用范围与 AT-07 本次查询裁决，各自验原入口及个人执行域。
4. AT-04/08/09/15/19 两应用用同名不同正式来源及不同版本作对照。先核来源归属与允许范围，消费应用保存引用后从新实例利用自己的会话和应用 scope 查正式视图，核命中原版本以及资源、视图、行、字段、动作边界。越权、换版及撤销后从已开实例下次访问与新实例复验。AT-19 是现有 SmartBid 独立用例，在其生产分发和部署版前提满足后取证。按来源方原决定与权威链、接收方获准结果各自读回，分别核同链补准用或重授。实际取用按正式执行时点和适用期间核验，并沿[本次消费分项](../docs/architecture/appworks-functional-requirements.md#at-19-共享换版与撤销分项)独立验证。
5. AT-07 用规则维护人员和有不同字段裁决的运行人员分会话办理。规则只按原正式键保存，分项读回规则及依赖，随后通过实际查询和导出对照明文、掩码、不可见但可写、撤权、适用必填，以及树父行和批量目标能力。目标引用不全时阻断删改。样例计算只确认样例，实际导出的裁决由正式查询与获准产物证明。

## 3. AT-04 原次回读的接续方案

申请场景的 `default` 按 `id IS NULL` 装配新增草稿。申请确认将回执中的草稿键映射到保存后的关系 `id`。「我的申请」重新申请时更新同一关系行的状态和操作人。审核按 `REQUEST + PENDING` 定位并提交该次查询中的关系行，确认后沿原关系键读当前状态。申请回执、审核回执和当前关系读取各自保留原作用域。 [申请提交](../src/views/features/application/enterprise-app-auth-application/ui/apply-app-auth-content.vue) · [审核提交](../src/views/features/application/enterprise-app-auth-application/ui/app-auth-review.ts)

| 已有结果视图 | 过滤 | 当前投影的边界 |
| --- | --- | --- |
| 申请方 `bySubmittedId` | `id = recordId`、`ent_shortname = entShortName`、`request_type = REQUEST`。 | 关系 `id`、申请企业、应用、请求类型、当前状态。独立重开时可从「我的申请」沿当前获准列表进入 `byId`，按关系读记录备注和允许读取的初始化失败信息。 [我的申请场景](../config/pages/application/enterprise-app-auth/my-requests/pagedata.json) |
| 审核方 `byDecisionId` | `id = decisionRecordId`、`source_ent = entShortName`、`request_type = REQUEST`。 | 关系 `id`、目标企业、应用、来源企业、请求类型、当前状态。审核列表和 `audit` 都限定 `PENDING`。页面只在原运行实例收到确认后打开决定结果，结果查询续用原登录校验。 [审核场景](../config/pages/application/enterprise-app-auth/review/pagedata.json) · [审核结果入口](../src/views/features/application/enterprise-app-auth-application/ui/enterprise-app-auth-application-page.vue) · [结果查询](../src/views/features/application/enterprise-app-auth-application/ui/app-auth-submission-result.vue) |

1. **先验当前读取。** 复用一条既有获准关系，申请人从原入口独立重开，按本次查询核关系、应用、状态和字段许可。审核方先用本人的正式范围核原待审记录；已结案样本需有获准的正式只读入口才可独立回读审核侧。已有 `ACTIVE` 样本可从申请方原关系进入应用，补验该人当前的目录、导航和正式业务 DataView，单独记录使用结果。 [申请方应用入口](../src/views/features/application/enterprise-app-auth-application/ui/app-auth-application-entry.vue)
2. **再验一笔历史决定。** 复用一笔既有、可披露的原请求及原回执。由服务方明确单次申请键和三模型关系映射，使两侧可各持本人的正式授权按键读取该笔决定及可读原因。服务方可提供已存在的正式原次记录及映射作为对账依据；仍须用各自正式入口读取并比对。至少逐项对账原申请企业、来源企业、应用、类型、单次键、各侧关系键和该笔终态。将原关系键、单次申请键与原操作关联分列。关系现态只签当次获准读取。原因按原决定取证并保留两侧各自的字段裁决，留空和填写与原说明同文须能区分。有值但脱敏或无权、原次无法定位或结果未读全分别登记。只有正式决定在本次获准范围内明确未提供原因时，才登记正式确认未填写。整个既有样本只读复验，新增请求和写入均为零。
3. **单列竞态和撤销。** 在首轮达到正式允许重申的状态后，复验同关系的两个单次键及原操作关联。加入终态恰好相同和返回既有关系的对照。申请企业、来源企业和应用范围保持原样，重申按服务正式允许状态进入下一轮。服务返回旧关系键和已存在状态时，先区分该次是复用还是新一轮。缺正式单次申请键时仍可签该次关系读取，原次与决定继续待证。条件决定须从服务方取得同一原申请竞争时的逐次结果。撤销后分别复验已开实例的下次查询和新实例。即使读到原关系，严格核验缺原请求终态时仍保留未知、零重发。可直接复用已有本地页面夹具检查回执丢失、原键恢复和拒绝留空，夹具的三个模型共用一份内存关系表。 [旧两轮对照](plan-bounded-delivery-course-correction.md#2026-12-09-受阻链路的推进方案) · [申请页用例](../tests/runtime/application/enterprise-app-auth/enterprise-app-auth-pages.test.ts) · [原请求核验](../packages/spark-data/src/query/formal-owner/request/runtime-api.ts)

### 原决定原因的分项对照

当前 `bySubmittedId` 和 `byDecisionId` 均未投影正式拒绝原因。「我的申请」详情按 `byId` 显示记录备注，初始化失败信息仅在 `FAILED` 且本次字段可见时显示。隔离对照中，留空和主动填写与原申请说明同文均未写入意见字段。另填不同文字时关系备注虽改变，仍缺少按原决定读取原因的服务证明。申请方的备注读取受限时保持受限。 [申请方登记](../config/pages/application/enterprise-app-auth/my-requests/pagedata.json) · [审核方登记](../config/pages/application/enterprise-app-auth/review/pagedata.json) · [审核意见取值](../src/views/features/application/enterprise-app-auth-application/ui/app-auth-review.ts#L172)

| 原决定的正式投影 | 可登记结果 |
| --- | --- |
| 该轮原决定明确提供原因，且本次正文可读 | 按原决定键对账该次理由，即使与申请说明同文 |
| 可见且完整的原决定明确确认未提供原因 | 登记正式确认未填写，保留原决定和该次裁决 |
| 当前身份获准的投影为脱敏或隐藏，或服务明确无权 | 按实际裁决分别登记。服务未披露时保留受限，原因存在性也不作推断 |
| 原决定无法定位、结果不完整或查询失败 | 按实际结果保留未证，关系空值、原说明及上一轮初始化错误均不能补填 |

用同一原决定从申请方和审核方的独立会话核各自的实际投影。若一方无权显示正文，保持其本次裁决。用首轮拒绝原因和重申后一轮原因不同、相同或空作反向对照；从后一轮现态仍须能按首轮正式键读取获准原决定。当前历史夹具共用关系表，正式映射及独立回读仍待服务方给出。 [原历史样本](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-02.md#aw07-app-auth-rejection-reason-readback-20261130)

## 4. AT-02 初始委派、入口与撤销复验

按 FR-19-01 核实际部署及委派原回执，按 FR-19-02 核同一当事人的正式治理入口及撤销后的现行范围。

| 分项 | 最小正式证据及操作顺序 | 重点反例 |
| --- | --- | --- |
| 同版清单与逐应用原操作 | 部署方提供同一环境、部署身份、生效清单版本及完整应用和所有者键。逐应用对账原初始操作键、当时受托企业、正式回执和当前委派关系的版本及状态；已转移或解除另按现态记。可先只读核对既有清单和原回执。发布前再次核同版应用集合及各项证据，等量集合仍逐键比对，拒绝重复项目键。正式启用时再按同一部署、现行清单、逐应用正式归属和适用委派证据作条件裁决。只持历史复核通过标识时，不能核销启用前发生的变化。同项目键的两个部署分别独立对账。项目同标记、同所有者但未获正式清单确认时不得初始化。 [初始委派离线对照](research-responsibility-based-directory-layout.md#b-初始委派的存储语义与部署重跑) · [清单换版对照](research-responsibility-based-directory-layout.md#b-清单换版与部署替换的委派保护) | 让旧清单未办理的应用在新版本被移除，验证旧任务零写入。另验同量换错应用、同应用换所有者、错接另一原操作、迟到清单激活及回读后再换版。移出清单使旧任务失效，既有关系和历史继续各按原键核验，解除另走正式维护。普通升级后仍按原键读解除和原初始回执；历史不连续时报告待核，停止首次办理。 |
| 原操作与当前关系 | 按原操作键读当次回执，按部署和项目读当前正式关系。两笔转移或解除竞争同一预期版本时，分别按原键核生效和冲突。服务须能在提交中断后给出权威原次状态。 [委派存储与原回执](research-responsibility-based-directory-layout.md#b-初始委派的存储语义与部署重跑) | 同键改输入时冲突。原回执在丢失后复验期间，现关系可能已转移、解除或重新授予同一稳定租户。复验当时回执及现在关系版本，外观相同的受托方仍分别记录。 |
| 无应用目录与已有入口 | 历史以领码稳定企业身份读到该人 71 个可见项目，并在 D99 自有应用的正式蓝图和本人导航中核到原入驻场景。现有 `/platform` 工作区则以认证启用并投影本地登记。两个入口可以各自复验原节点或场景和实际请求域。正式受托入口须由无应用域的本人查询提供有效委派、应用、获准节点及导航根，进入该执行域后再核个人动作。 [既有实服只读核验](research-responsibility-based-directory-layout.md#b-阶段的-spark-只读核验) · [平台入口登记](../src/main.ts) | 普通目录完整但不含仅受托应用时，须按正式受托入口取证。保留菜单或知道旧直链也须按本人入口核许可。治理执行应用与被办理应用不同的样本按两键对账，读取沿服务声明的目标条件，现有普通项目查询的空结果单独核范围。 |
| 治理撤销与同项目普通业务 | 对照同租户同项目两种用途，治理查询关联当前有效委派和个人动作，普通业务继续使用本人运行授权。先挂起一笔获准治理读取，再确认同一关系解除，复验迟到结果、旧实例下次访问和独立冷开。对仍具普通授权的同项目业务，从原入口核本次查询。 [治理实例与普通业务边界](research-responsibility-based-directory-layout.md#b-阶段的-spark-只读核验) · [指定应用的正式菜单](../src/platform-adapters/resources/shared/navigation-authorization-resource.ts) | 撤销后治理旧结果不得进入实例，新申请或命令不得借旧权限派发。已发未决命令按原操作由获准身份核验。再次获得委派时以新实例装配。保留普通业务及企业内部管理各自的正式结果。 |

**当前路由与正式查询边界。** 当前平台树随有效会话由登记投影。导航范围标识取认证、应用代次和导航根；正式菜单资源另核请求执行应用、目标应用与目标导航根，允许调用方在读取前后复核自己的范围。五项隔离对照沿同一会话和应用读取。平台树刷新返回错误时原注册路由仍在。同一范围先读到更新的普通业务树、随后平台读取出错时，两树的共同提交停住，普通业务也停留在旧树。随后成功返回空平台树，可移除旧平台路由并提交本次普通业务树。新一轮空树成功后迟到的旧平台树不会恢复它。接入正式入口时应分别验证同代次读取失败、权威空和撤销，并独立断言仍获准的普通业务导航能够更新。正式菜单资源中，两笔相同应用和根的迟到读取随当前普通范围返回；注入专用治理关系版本守卫时仅拦截治理笔。这说明目标方案需从正式服务获得治理当次关系及失效信息，并将治理节点、已开实例和实际 DataView 分别与该信息核对。旧菜单仍可见、读取失败和权威撤销各自记录。 [路由范围现状](../src/main.ts#L345) · [路由提交与失败处理](../packages/spark-app/src/router/dynamic.ts#L466) · [执行与目标身份核对](../src/platform-adapters/resources/shared/navigation-authorization-resource.ts#L50) · [AT-02 分项](../docs/architecture/appworks-functional-requirements.md#at-02-委派清单与管理入口分项)

### 实际启用与本人入口的证据对照

**启用交接。** G-05 的部署裁决与本人入口分别恢复。部署方和服务方确认实际启用的候选、部署和生效清单，逐应用关联正式归属、初始原操作及适用的现行委派记录。对照复核 v7 完成后、实际启用前 v8 替换同量成员或变更原应用所有者。再用清单标识不变、正式归属或关系版本已变化的样本核逐应用条件。原读取可保留，失配候选零启用。历史已有转移或解除的应用按正式状态核，普通升级保留原操作和解除历史，登录和查询零补写。发布方给出实际启用裁决与该批证据的权威关联。既有离线模型只验证旧清单条件写入及整批回读，实际启用合同仍待部署方确认。

**本人入口。** 当前普通菜单 wire 把缺失和 null 分段归一为空集合。内存对照中，显式的 `TopMenus/LeftMenus/Relations` 空集合、整个投影省略、字段为 null 和仅出现 `Relations` 均得到相同的空树与上下文。漏掉一个菜单分段时也可能与另一分段显式为空时的树相同，错误字段形状另由读取器拒绝。 [菜单分段归一化](../src/platform-adapters/resources/shared/navigation-authorization-wire.ts#L49)

平台服务方须明确当前人的执行域、治理范围和分段完整性。允许省略的分段按正式合同解释，缺完备依据的归一结果只记录该次读取。治理撤销另核原委派操作及后续正式许可，普通业务与企业内部管理按各自入口复验。仅受托样本保留普通应用目录的获准完整空结果，从正式无应用域治理入口按服务声明的执行范围核原节点、名单及 DataView。执行应用与被治理应用不同时分别记录，保持普通目录的既有范围。 [普通应用进入边界](../src/services/project/navigation/project-navigation-guard.ts#L571)

本地适用回归覆盖平台路径、原生挂载、正式菜单 wire、查询执行域及授权代次。委派与换版的留存对照是离线模型证据，正式关系和旧实例撤销按上表取证。 [平台路径](../tests/runtime/auth-nav/navigation/navigation-platform-paths.test.ts) · [菜单契约](../tests/runtime/auth-nav/navigation/navigation-authorization-wire.test.ts) · [授权资源](../tests/runtime/auth-nav/navigation/navigation-authorization-resource.test.ts) · [授权导航](../tests/runtime/auth-nav/navigation/lowcode-runtime-navigation.test.ts) · [动态平台页](../tests/runtime/auth-nav/navigation/dynamic-router-platform-pages.test.ts)

## 5. AT-07 脱敏规则和实际生效复验

沿 [AT-07 分项验收](../docs/architecture/appworks-functional-requirements.md#at-07-脱敏规则与生效分项) 保留三种正式模型装配。治理维护通过 `Base_Desensitization_Rule@default` 按 `rowid` 保存，数据空间设计和 Excel 编辑各用自己的场景及 `modelId` 读取规则候选。历史同一位登录人在企业入口及 D99 独立读到 18 条规则、3 个分类、2 个全局选项。按该次可读范围，`Base_DataModel_Field.Expression` 查到 747 个引用，`Base_TblField.DesenID` 查到 26 个，`Base_ImportData_Field.DesenID` 查到 2 个。Excel 从原方案、节点和字段重开时确认了选项消费。布局、其他执行域及发布版本的完整引用仍待正式合同。 [留存实服读取和限定范围](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-01.md#d99-desensitization-consumer-references-20261125) · [数据空间字段](../src/platform-adapters/data-space/model-source/field/field-edit-session.ts) · [物理字段选项](../src/platform-adapters/resources/database/catalog/table/field-metadata.ts) · [Excel 字段登记](../config/pages/semi-structured/excel-import-editor/pagedata.json)

| 证据 | 可执行核对与结束条件 |
| --- | --- |
| 样例与规则配置 | 当前新增排除 `is_gabale`，本地按非全局计算。编辑用原分类、全局选项及 `0`／`1`（数字或文本）。样例校验及草稿回写和服务规则写入单独记录。旧样例内存复算 17/18 一致，1 条内置姓名规则形态因模板为空被页面拒绝。向平台服务方核普通与内置规则的正式口径、默认值与适用提交字段，取得获准在服样本后再验运行。 [样例实现](../src/views/features/governance/desensitization-rule/ui/desensitization-rule-sample.ts) · [维护页面](../src/views/features/governance/desensitization-rule/ui/desensitization-rule-page.vue) |
| 引用保护和变更回读 | 当前删除弹窗经 DataView 原行权限和 DataSet 原捕获提交。留存读取中，有正式引用的规则仍可发起行删除，未取得服务端删除裁决。先把已知来源和服务确认的完整引用范围对账，另用隔离样本区分已有引用、预查后新增引用及获准无引用。按条件及原请求核规则写回、拒绝或未知，独立按键核规则及引用。已确认后目录读取失败只重读。 [删除入口](../src/views/features/governance/desensitization-rule/ui/desensitization-rule-delete.vue) · [原批次恢复夹具](../tests/runtime/application/desensitization-rule/desensitization-rule-page.test.ts) |
| G-13 缺失规则的运行裁决 | 以同一获准原引用分别对照服务明确确认缺件、维护或消费人无权、查询失败和合法内置规则。已删除或撤下的样本须有正式原规则及引用证明。平台服务方给该分支的正式运行合同，分开记录当次服务字段返回、组件呈现及适用导出的实际授权与字段。旧掩码、单次空结果或旧产物只签各自观察。本子项缺正式裁决时保留待验。 |
| 正式字段、显示与实际产物 | 用两位独立获准人员核原查询 `h/m` 与 `e/r`，分开记服务返回值、DataView 展示快照与只写交互。旧值不回显，只有显式输入才形成实际变更。共享撤销及规则变化后复核已开实例下次访问和新实例。适用报表引擎或服务端产物须核实际入口、获准范围、原模板或版本、产物表头和各行字段。文件下载只取自己的获准原字节，Excel 设计候选只证明参考选择。无正式产物或导出合同的子项待验。 [正式行权限](../packages/spark-data/src/query/formal-owner/model/row-permission.ts) · [展示快照](../packages/spark-data/src/strategies/query/read-result-delegate.ts) · [两类报表产物](04-05-plan-appworks-functional-requirements-optimization-report-runtime.md) |

权限设计门面可读功能标签、策略与授权，并生成待交的 mutation 命令。正式维护页及实际派发继续单列。通用导出适配可按配置取得 Blob，是否经某正式宿主启用及产物受何种字段裁决需要验证该入口。 [权限设计门面](../src/platform-adapters/api/platform/permission/design/permission-design-api.ts) · [通用导出适配](../packages/spark-data/src/strategies/crud/crud-service.ts)

## 6. 直授、模块撤销和审核的原次证据

按 [AT-04 分项](../docs/architecture/appworks-functional-requirements.md#at-04-办理回执及实际消费分项) 在实际原生页面区分原次与现态。隔离夹具在传输收到原提交后、原写入前注入对照状态，显式记录原写入和恢复期间的派发次数。

| 链路 | 隔离复验与现有合同 | 恢复条件和出口 |
| --- | --- | --- |
| 直授与模块撤销 | 另一笔分别使原 `AUTH-SECOND` 生效或使原 `MODULE-SECOND` 缺行。原提交写入为零，也未重发。兼容 owner 将按原键取得的现态合成为已应用，页面显示直授成功或已取消模块授权。实施台账已规定关系现态相同仍须等待原终态。Git 中 `9f2251ec0` 启用了严格校验，`f6430ff29` 去掉该条件。 [当前核验](../src/views/features/application/enterprise-regist-manager/ui/enterprise-app-auth-dialog.vue#L341) · [第 03 包实施台账](data-space-retirement-ledger.md#appworks-formal-acceptance-resume) · [正式 owner](../packages/spark-data/src/query/formal-owner/request/runtime-api.ts#L666) | 只在该授权入口恢复严格原次校验的内存候选中，两项仍为未知，保留原键，零重发。正式工作令内验证实际入口及配置，复验明确确认、原拒绝、原结果未知和已确认但同键回读失败四类。服务补原请求终态、原关系键及可读条件。 |
| 申请方取消、重申与原应用 | 在确认窗口中只换后端同键同状态关系的 `requested_at`、`review_comment`，旧列表未刷新。取消与重申各一次派发，当前末次 `bySubmittedId` 只读取关系身份与状态。另用当前详情原键、企业和 `REQUEST` 不变，但应用及来源改指的样本，`byId` 接纳后继详情，零写入。 [申请方办理](../src/views/features/application/enterprise-app-auth-application/ui/my-app-auth-request-page.vue#L180) · [三读视图](../config/pages/application/enterprise-app-auth/my-requests/pagedata.json) · [原生页面夹具](../tests/runtime/application/enterprise-app-auth/enterprise-app-auth-pages.test.ts) | 取消与重申先按原单次键、正式状态和适用条件复核对应轮次。轮次变化、读取无权或无法证明同轮次时原确认不派发。重新发起取得自己单次键。对照两轮同状态、同申请时间、同备注；显示字段仅辅助对账。加入同一单次键的取消与审核竞争。当前详情按原选择的关系、应用及来源企业核获准读取，再由实际导航守卫独立裁决入口。 |
| 原应用撤销与同范围有效关系 | 隔离服务接受一次原关系撤销，按原键回读 `authorized=0`。同企业同应用另有 `authorized=1` 的关系时，页面仍先提示撤销，目录再转待确认。模块回读另查同节点有效行。当前模块管理视图只读取生效关系，缺生效行不能据以判定历史。 [应用原关系读回](../src/views/features/application/enterprise-regist-manager/model/enterprise-app-authorization-readback.ts) · [模块原目标读回](../src/views/features/application/enterprise-regist-manager/model/enterprise-module-authorization-readback.ts) | 按原键签本次撤销；同企业、同应用当前有效关系的完整性及适用模块条件，各按服务裁决与当前人获准范围取证。以替代关系、父应用撤销后再授权及旧模块状态作为正式对照，按受影响本人重新核目录、个人导航、已开实例下次访问和新实例业务 DataView。仍有其他获准关系时保留实际使用范围。 |
| 审核原决定 | 原 `R1` 提交未落地，另一笔由相同操作者留下同键、同状态及同意见。当前核验仍清除原未确认状态，页面显示原决定回执已收到。另有夹具证明，最终读取前原状态、企业或备注已变时，页面拦住派发。末次读取后传输中的原状态被改成初始化中时，当前 CRUD 仍派发，隔离夹具接受拒绝并写回该关系。 [审核提交](../src/views/features/application/enterprise-app-auth-application/ui/app-auth-review.ts) · [恢复入口](../src/views/features/application/enterprise-app-auth-application/model/enterprise-app-auth-application-model.ts#L135) | 服务方提供按单次键的原决定读取与条件裁决，服务端验证同一原申请的两个竞争决定至多生效一个。两侧以各自会话读取同一单次键、该次决定和可读的决定原因。原审核入口的严格核验候选保留原次待核及核验按钮，同值样本零重发，已有明确回执的分项继续可按键回读。服务并发裁决仍待取证，夹具仅证明当前调用和无条件存储下的结果。 |
| 应用就绪与实际使用 | 企业入驻命令的受理及企业已入驻各属企业对象。申请审核的 `INITIALIZING` 和应用授权关系的 `authorized` 则各有原对象及结果入口。已生效的申请结果可发起本人业务首页进入，后续需核本人正式导航和本次数据查询。直授管理模型返回 `authorized`，原初始化终态另查权威入口。模块新增和再授先取获准入口及条件，当前 `authorized=1` 视图的完整空仅覆盖生效投影。 [企业状态](../src/views/features/application/enterprise-regist-manager/ui/enterprise-audit-dialog.vue#L123) · [个人业务首页](../src/views/features/application/enterprise-app-auth-application/ui/app-auth-application-entry.vue) | 从获准已有记录着手，分别签原应用初始化、有效租户使用关系和当前人实际消费。依次核目标应用、正式导航节点与首笔 DataView。对照有关系但初始化失败、未结束或个人无入口。 |

当前两条页面套件分别承接授权弹窗和申请、审核的已有正常流转及原回读。第 03 包已实现的原 owner、目标及派发许可复核仍按这些套件验收。 [入驻管理](../tests/runtime/application/enterprise-regist-manager/enterprise-regist-manager-page.test.ts) · [申请与审核](../tests/runtime/application/enterprise-app-auth/enterprise-app-auth-pages.test.ts)

**业务恢复**依赖 B 的部署负责人逐应用证明和平台服务个人入口合同，E 的申请映射、独立可读、条件决定、共享范围和撤销合同。规则维护及生效依 F-1 的正式入口、条件、原规则回执和实际产物，E 对涉及跨应用共享与撤销的适用分项取证。前置缺失时分别停在对应交接。 [独立恢复](07-04-plan-appworks-functional-requirements-optimization-blocked-evidence-recovery.md)

**E 的已有直授只读证据。** 留存无应用域样本从独立实例按原企业和原关系 `id` 唯一重开 D99 同一应用关系。兼容字段 `authorized` 仅覆盖该次可读投影，原模块视图报告总数 0 仅覆盖该次查询范围。后续正式元数据对照确认直授模型没有 `auth_status`、`request_type`、`source_ent`，前端增列无法取得，三路申请模型的原身份和权限另核。将历史 E2 原关系读取留作独立证据，正式生效状态、模块撤销原回执、该轮单次申请和下游分别补证。 [原关系独立重开](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-02.md#d99-application-module-authority-readback) · [正式模型投影](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-02.md#d99-application-authority-model-projection)

## 7. 同域授权变化的请求与实例复验

这组验收保持当前人、租户、应用和导航根相同，只改变正式委派或资源使用关系。现行请求 scope 识别人、租户、应用及会话代次。正式授权变化的范围、版本或等价失效证明、可观测条件及生效时点由各自的服务合同提供。

| 核对处 | 当前路径和隔离证据 | 正式验收与止损 |
| --- | --- | --- |
| 已开页下次访问、新实例首读 | `requestData` 已加载可复用，延期刷新也可能尚未发请求。已启用浏览器结果缓存的只读视图可在同执行域跨实例复用。本地对照中，后端换成空结果后，新视图仍先读到旧行，由显式刷新取得当前空结果，原视图继续持有已接纳旧行。 | 分别记录业务访问的实际派发、正式授权裁决及组件消费。对照原请求输入相等但授权范围变化，拒绝旧缓存作为当次权限。当前授权失败、授权空与正式正常空分别呈现。已开实例和独立首读各取自己的许可与结果。 [查询运行路径](../packages/spark-data/src/strategies/request/query-run-delegate.ts) · [显式刷新](../packages/spark-data/src/strategies/request/query-refresh-delegate.ts) · [运行夹具](../tests/runtime/data-space/formal-owner/runtime-api.test.ts) |
| 新请求加入旧传输 | 正式查询复用键目前以执行域、视图和请求输入为据。即使无结果缓存且选项 `singleFlight:false`，同键查询仍能合并到撤销前的在途请求。本地对照只实际派发一次。提供针对当次授权的有效性检查后可拒绝旧次，并以第二次正式请求读取当前结果。 | 同一查询在正式授权边界变化前后各记实际派发、原查询键和适用权威授权版本。新访问只能消费当前授权范围内的读取。同次同范围复用以该次许可仍有效为准。 [执行域](../src/platform-adapters/api/lowcode-api.ts#L144) · [在途查询](../packages/spark-data/src/query/formal-owner/query/query-cache.ts#L108) · [派发夹具](../tests/runtime/data-space/formal-owner/data-space-query-parity.test.ts) |
| 迟到结果与原编辑能力 | 清缓存可阻止旧回包回填缓存，独立新实例读到撤销后的空结果时，原在途回包仍可落到旧 DataView，产生可见可写字段和原行读证。隔离候选在正式 owner 的调用有效性检查接入模拟授权版本后拒绝旧回包，新实例仍正常读取。 | 服务失效条件成立后拒绝在途旧结果进入组件、动作或后续查询，并撤销旧次操作能力。按两个完成顺序复查原行、字段、选择、动作和实际派发。未发写入零新派发，已发未知只查原操作。获准查询、历史成果读取及尚未提交的本地草稿各按原规则处理。 [清除结果与在途复用入口](../packages/spark-data/src/query/formal-owner/query/query-cache.ts#L83) · [查询接纳](../packages/spark-data/src/query/formal-owner/request/runtime-api.ts#L187) |
| 同节点解除后重新受托 | 当前导航及系统页实例身份不含委派版本。真实 App 挂载对照在同节点新树带模拟新委派版本、没有中间空树时仍保留原实例与交互状态。权威空树的既有对照会释放原实例。 | 同一受托租户及同节点在两次刷新间完成解除和重新建立。按新委派取正式入口并装配新实例，原实例和旧直链按当次许可分别核验。原治理 DataView 不采用旧结果、不派发新的业务写入。仍获准的普通业务和内部管理分别核实际查询及导航更新。 [导航范围](../src/main.ts#L344) · [系统页实例身份](../packages/spark-app/src/router/system-page-identity/system-page-identity-pool.ts#L77) · [真实挂载夹具](../tests/runtime/page/runtime/system-page-identity-tabs.test.ts) |

实际服务先取一笔既有授权的当前查询与原回执，按本人的消费域核读取范围。正式授权变化另取原撤销或新关系及其可观测证明。SmartBid Page05 精确读取已有无结果缓存、忙态拒绝和刷新状态检查，本地通用复用对照只验证适用的运行能力。该专题的实际入口、来源原决定、接收方结果与独立下游沿 [06-02](06-02-plan-appworks-functional-requirements-optimization-page-and-command-handoffs.md#四共享决定现行使用与历史取证) 验收。 [复验记录](07-02-plan-appworks-functional-requirements-optimization-regression-and-history.md#三十一共享撤销与同节点重新受托复验)
