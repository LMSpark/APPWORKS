状态：draft

# 既有取证 02-01 · 注册、会话与企业配置

既有专项执行和取证资料。现行承接工作包为 [W-10](../docs/architecture/appworks-project-planning/plan-tree/05-use-scope/05-01-enterprise-entry.md#w-10)、[W-13](../docs/architecture/appworks-project-planning/plan-tree/05-use-scope/05-04-enterprise-configuration.md#w-13)、[W-15](../docs/architecture/appworks-project-planning/plan-tree/06-runtime/06-02-original-operation.md#w-15)。

依据原工作包职责、当前源码与正式证据推进，对应工作包、用例和前置以父计划为索引。 [专题取证说明](02-plan-appworks-functional-requirements-optimization-governance-identity.md) · [既有任务及取证索引](../docs/architecture/appworks-project-planning/legacy-acceptance-crosswalk.md) · [需求说明书](../docs/architecture/appworks-functional-requirements.md)

## 1. 注册、会话、目录与企业配置

| 要求与追踪 | 源码证据和业务入口 | 拟改文字或边界 |
| --- | --- | --- |
| FR-01-01 · AT-01 · G-22 | 公开 `/`、`/login`。公开场景分发登录、用户注册、企业注册与验证码，认证资源分别返回 `registered` 或 `signed-in`。现行注册核验可用原账号再次登录。 [导航登记](../config/navigation/vue-pages.json) · [登录场景](../config/pages/platform/login/pagedata.json) · [认证资源](../src/platform-adapters/api/platform/resources/auth/platform-auth-resource.ts) | 验证码同时核原收件身份、注册类型和本次用途。注册依据原操作回执，登录依据本次认证会话。将同账号再次登录的证据归入 G-22 的账号可用性。原注册是否生效留给可定位原次的正式合同。 |
| FR-01-02 · DX-01 · AT-01 | `/platform` 的 `homepage` 构成目录语义，`/app-list` 为企业入口，`/apps/{projectId}/{pagePath}` 为应用寻址。目录请求省略 `X-AppId`。动态业务导航沿蓝图和授权节点组装，系统菜单沿登记投影。 [作用域](../src/platform-adapters/application-access/application-scope.ts) · [导航装配](../src/platform-adapters/application-access/lowcode-navigation.ts) · [请求](../src/platform-adapters/lowcode-http.ts) | 明确目录、应用两条认证链。应用读出同一会话租户和当前应用后，取已保存候选与个人授权节点交集，核节点目标、主场景及适用发布证明。入口无权、授权读取失败、正式空导航和已授权但版本不可装载的验收条件分别写明。 |
| FR-01-03 · DX-01 · AT-01 | 原导航守卫为应用切换准备目标并处理未结编辑。系统原生伴随页由 `scope`、`navigationId`、`dataSpaceId`、`identityHost` 及其原入口装配。 [导航守卫](../src/services/project/navigation/project-navigation-guard.ts) · [原生入口登记](../config/navigation/vue-pages.json) | 路由准备与场景装配均记录原操作意图及代次。场景有效、页面身份与当前调用匹配后才接纳结果。留存同一 Vue 入口挂在两个获准节点的回归用例，两次分别携带其原主场景和宿主身份。 |
| FR-03-01 · DX-01 · AT-03 · G-03 | 平台原入驻管理的列表经 `Base_Enterprise_Info@default` 定位 `rowid`。同意经 `EnterpriseInitializationRequest@default`，捕获已获准原行与 `CheckState=0`，由服务适配传该行的 `ShortName`。拒绝经原企业保存及 `rejectionReadback`。受理回执和 `initializationReadback` 的 `CheckState=1` 给出已受理且已入驻的证据。 [入驻场景](../config/pages/application/enterprise-regist-manager/pagedata.json) · [原初始化承接](../src/platform-adapters/resources/system/enterprise-registration/enterprise-initialization-resource.ts) | 正文依次要求原企业审批状态、命令受理、入驻状态、原初始化任务完成依据和实际开通后独立登录。已受理且已入驻归 G-03，开通要有在服终态依据。`commandId` 只定位本地捕获，外部终态使用服务原任务键。 |
| FR-03-02 · DX-01/04 · AT-01/03/05 | 入驻配置 `Base_Enterprise_Info@currentEnterprise` 按获准选中的 `enterpriseId` 查其 `rowid`，表单含 `loginPolicy` 列和 `ent_config` 成员。应用管理设置或清除企业默认应用，以及登录解析默认落点，都使用 `Base_Enterprise_Info@tenantEnterprise` 按认证会话的企业 `rowid` 精确读取，投影为 `rowid`、`ShortName`、`ent_config`。应用管理编辑在应用记录确认后另办默认应用。 [配置场景](../config/pages/application/enterprise-regist-manager/pagedata.json) · [入驻配置表单](../src/views/features/application/enterprise-regist-manager/ui/enterprise-config-dialog.vue) · [企业默认应用](../src/services/tenant/enterprise-landing.ts) · [应用管理编辑](../src/views/features/application/application-manager/ui/application-manager-form-dialog.vue) | 写成两个明确入口。入驻经办人按当次许可维护 `loginPolicy` 列和具体 `ent_config` 成员，包括 `user_audit`、密码规则、默认应用与 `loginToken`。会话企业视图只承接 `ent_config.defaultApplicationId` 的读写，冷登录只读且另验当前可见目录、项目状态和个人入口。企业成员默认应用写入须有当前配置字段许可。按本次实际变更办理是目标，客户端原值重读和成员编辑不能证明服务端条件提交或原子成员更新。 |

**验收步骤**

1. AT-01 从首页和获准直链冷开，分别执行两类注册与验证码，拒绝错类型、错收件身份和已失效会话。模拟原回执丢失，同账号登录只记录账号可用，原次注册在服务方提供原键和终态前保持待核。保留本次命令派发数，续核时新增注册派发为零。注册已受理而未能登录时，分开记录注册回执和认证未成立。
2. AT-01 从目录进入应用 A，续期或查询在途时切到应用 B，再返回目录。记录原会话代次、人、租户、请求 scope、原节点、主场景和新实例。让 A 的旧授权、旧查询和迟到 401 最后到达，B 的会话、菜单和查询结果保持有效，旧域后续派发为零。取消切换保留原上下文，目标准备失败依守卫回源或回目录。未授权、授权读取失败、正式空导航及无可用发布分别取证。
3. AT-03 在平台原入驻入口，用获准的原企业及原审批状态提交同意或拒绝。同意后记录正式受理并按同一 `rowid` 读 `CheckState`，按原任务核在途、失败或完成；拒绝从独立入口按原企业键读回决定。并发、换行、错域、无权和重复办理逐项核派发，旧查询、过期许可或错目标在写前停住。已受理而服务终态未出时保留原次，回执确认后的读取失败只重读。
4. AT-03 准备两个获准会话对同一正式企业交错修改。先用 `currentEnterprise` 的 `loginPolicy` 和 `tenantEnterprise` 的 `ent_config.defaultApplicationId` 核字段边界，再用入驻表单改一个 `ent_config` 成员、企业入口改默认应用核同列并发。捕获原企业键、原值或服务版本和实际字段。各入口按原键独立读回各自获准值，由能读全适用值的获准会话核两项都保留。以服务条件提交、原子更新回执或冲突拒绝证明并发结果。验证错目标、配置值已变化、已停用或不可见默认应用，默认值保存未知仅查原批次。
5. AT-01/05 另用已有有效默认应用配置的普通成员冷登录，核 `tenantEnterprise` 的原企业键、实际默认值、可见目录及最终运行业务入口。配置空、不可见、读取失败和状态失效分别记录回退。应用停用或删除前复核原企业默认引用，读不到适用引用证明或仍引用时停止对应操作。

## 2. D 的原键、原次和实际落点

AT-03 分别接 FR-03-01 的开通原任务及 FR-03-02 的默认应用与本人冷登录；两入口配置交错沿本文件第 1 节独立验收。

| 验收分项 | 当前入口与识别方式 | 可执行的首验与扩展 |
| --- | --- | --- |
| 入驻同意与原任务 | 发命令前核原列表 `rowid`、`CheckState=0`、`ShortName` 和当前人许可。线上请求参数仅带 `entShortName`，禁自动重试；本地 `commandId` 只标记本次捕获。现有资源仅以非空受理回包标记本次已受理，再按原 `rowid` 读 `CheckState=1`。受理丢失时即使读到 `1`，当前原命令仍未知。 [初始化请求](../src/platform-adapters/api/platform/resources/system/enterprise-initialization-api.ts) · [原命令核验](../src/platform-adapters/resources/system/enterprise-registration/enterprise-initialization-resource.ts) | 可先用一条已有且获准的企业记录独立复验 `CheckState`，再由获准成员从新会话复验可登录范围，均零初始化派发。原次任务须凭服务认可的原请求或关联定位，分别对账受理、在途、失败与完成。服务另核简称与正式企业键的唯一绑定，以及两个经办会话同意互竞或同意与拒绝互竞时的条件决定。 |
| 入驻拒绝及精确读取 | 拒绝对原企业行暂存并保存 `CheckState=2`，按原保存核结果和具名 `rejectionReadback`。页面能接纳单行且未报告总数的结果。同意所用公共读取函数要求 `isCompleteResult(1)`，须取得明确总数。 [拒绝入口](../src/views/features/application/enterprise-regist-manager/ui/enterprise-audit-dialog.vue) · [同意回读](../src/platform-adapters/resources/system/enterprise-registration/enterprise-audit-readback.ts) | 带正确总数的完整单行、单行无总数、报告更多行、存在后页、错企业分开对照。目标要求用同一正式完整性合同证明按原企业键精确读回。保存已确认但读失败只重读，原保存回执未知只核原批次，均无重复写入。 |
| 默认应用资格 | 入驻配置用目标企业及 `availableDefaultApplication` 核 `EntId`、原项目 `rowid` 和项目状态条件，以服务筛选结果确认资格。本企业默认设置和冷登经本人目录 `catalogAppById` 精确读项目键，校验可见范围及可读状态。 [入驻候选视图](../config/pages/application/enterprise-regist-manager/pagedata.json) · [本人目录查询](../src/platform-adapters/application-access/lowcode-application-catalog.ts) | 平台经办账号能读的自有项目和普通成员获准的个人目录分别取证。优先用已有非空配置的普通成员，从新会话读正式 `tenantEnterprise` 的企业行。完整零行、项目状态不可读、已停用、配置无值及请求不完整分别核结果。 |
| 自动登录首页 | 提交选中应用前再次按原企业读 `ent_config.defaultApplicationId`。从同一应用的已保存蓝图与个人正式入口选业务首页。配置页还取原发布证明并装配 PageRuntime。明确未发布指针或授权撤下可继续检查下一候选；发布读取或场景装配错误恢复本人企业目录。 [自动首页守卫](../src/services/project/navigation/project-navigation-guard.ts) | 记录本次企业配置值、目录唯一项目、导航根、获准节点、主页场景及首次业务 DataView。另验配置在提交前已变、无获准业务页、明确不可用候选之后仍有有效节点、读取错误及较晚人工导航提交。冷登录只用现成配置，零业务写入。 |

**D 的历史实服对照。** 2026-11-13 的获准样本中，设置默认应用后重载仍显示标记，随后恢复为无。同轮已有默认应用的账号冷登录曾停在 `/login` 并报页面身份错误，从目录重放可以进入。后续修正的烟测从应用列表进应用。另有 2026-12-07 的正式冷登录，以认证企业原键读到空配置并进入目录。分别保留历史配置重载、非空冷登异常、应用列表手工进入、空配置冷登，各沿当时的范围。现版非空普通成员仍须新会话按原企业键核配置、默认应用、实际首页及首笔正式查询。正式写回、配置并发和原初始化任务另取适用证据。 [历史设置与登录](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-10.md#入驻管理平台级唯一页与企业默认应用) · [留存空配置冷登入口](data-space-retirement-ledger.md#工程队列)

## 3. A 的菜单、首页、直链对账

在同一获准身份和在服版本下，先选本人实际获准进入的业务首页节点。菜单点击、登录自动首页或获准的业务首页入口、直接打开原 URL 分别从新调用验。核应用键、原 `nodeId`、Vue 原目标、显式查询与锚点、主场景及当前人正式许可。由正式菜单生成的原生入口保留 `__sparkNavigationId`。同一 Vue 路径对应多个获准节点时，缺标记且无法唯一解析、标记错误或与显式查询冲突的用例均不得挂载错误页面或启动业务查询。应用根路由回到设计页只登记该次结果。 [业务首页候选](../src/platform-adapters/application-access/lowcode-navigation.ts) · [原生路由身份](../packages/spark-app/src/router/system-page-identity/system-page-identity-resolver.ts)

G-20 由发布方提供同一在服部署的最终路由与原应用正式键映射；登记中的 `/apps/appworks` 只说明原登记读取。按映射在原入口独立核最终应用和本次请求，向页面交付提供已核的应用、节点及场景。 [A 的部署来源对照](07-04-plan-appworks-functional-requirements-optimization-blocked-evidence-recovery.md#a-的留存对照与正式部署关联)

上述 Vue 目标核对适用于原生页。配置页从同样的三个获准入口核 `nodeId`、配置工具 `pageId`、声明场景及主场景。使用同一工具的两个获准节点作对照，各自保留自己的原节点及场景。入口对账后沿 AT-17 再核生效发布指针、独立冷装配及实际消费。 [配置页发布分项](../docs/architecture/appworks-functional-requirements.md#at-17-页面发布与调用分项)

如果业务首页只投影导航，先记实际加载的首页、正式节点和零业务数据请求。从首页进入一个获准下游，再按其自己的原应用、节点、主场景和命名视图比对请求与接纳结果。留存 607523774 的 HR 工作台正例属于此类，获准原部门入口才查询 `Base_DepartInfo`。若选自身直接读取业务数据的页面，则由同页记录首笔正式查询。 [HR 原工作台](../src/views/features/organization/master-directory/ui/hr-workbench-page.vue) · [HR 入口回归](../tests/runtime/organization/master-directory/hr-master-directory-entry.test.ts) · [路由身份回归](../tests/runtime/auth-nav/navigation/dynamic-router-platform-pages.test.ts) · [标签实例](../tests/runtime/page/runtime/system-page-identity-tabs.test.ts) · [导航装配](../tests/runtime/auth-nav/navigation/lowcode-runtime-navigation.test.ts)

正式登记的 `WebUrl` 与原生应用直链各自验。A 留存原应用行的 `WebUrl=/apps/appworks`，路径段 `appworks` 与该次读取的正式应用键不同。原生守卫按路径段查询应用目录正式键。隔离对照以同一账号和精确目录查找 `/apps/appworks`，只询问 `appworks`。用目录正式键的另一条直链正向进入，为同一配置约束下的对照。发布方明确现行入口的正式映射或获准原直链，独立冷开按最终应用键、节点、场景及首笔实际查询核身份。 [路径解释](../src/platform-adapters/application-access/application-scope.ts#L12) · [精确目录键](../src/platform-adapters/application-access/lowcode-application-catalog.ts#L189) · [路由夹具](../tests/runtime/auth-nav/navigation/project-navigation-guard.test.ts) · [A 原目录资料](07-04-plan-appworks-functional-requirements-optimization-blocked-evidence-recovery.md#a-的留存对照与正式部署关联)

### 空 URL 节点与实际宿主

历史第 01 包同时留下 31 个空 URL 节点和 37 个缺 Vue 路径的处置范围。31 个节点曾按 20 个嵌入或隐藏消费者、4 个授权暂缓、1 个报表设计缺口、6 个未核关系分类。逐节点清单未保留，旧数量供历史追踪。发布方须交同一在服候选的获准原蓝图、本人正式授权和宿主或动作映射，以 `projectId/nodeId` 重建实际适用清单，已获准隐藏页保留原蓝图身份。 [历史范围及分类](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-10.md#d-必须单列的断链与依赖任务)

当前投影中空目标有子节点可成容器，空目标叶可成动作候选。由真实子入口、已登记原命令、实际嵌入或隐藏宿主各自执行，核原节点、主场景与适用伴随场景、输入、当前许可、首笔适用查询和实例释放。没有注册命令的空目标叶不触发路由，不用同名命令替代。原宿主或授权未证时保持对应分项待验。 [导航节点投影](../src/platform-adapters/application-access/lowcode-navigation.ts#L319) · [动作命令解析](../packages/spark-app/src/navigation/runtime-target.ts#L76) · [实际导航动作夹具](../packages/spark-app/src/tests/use-navigation-actions.test.ts)

## 4. 隔离复验与原入口接续

G-22 分开复验两类注册的原次裁决和各自后继认证意图。所缺的正式原请求键和终态沿 [两类注册的恢复条件](07-04-plan-appworks-functional-requirements-optimization-blocked-evidence-recovery.md#at-01-原注册回执与认证接续) 取证。

| 交接 | 本轮观察 | 验收须复验 |
| --- | --- | --- |
| 注册回执到自动登录 | 两类注册的实际命令资源连同平台门面对照，原注册应答晚于另一成功登录，并且原页面证明已失效，仍另发自动登录、替换后继会话并清空已选应用。平台登录也可存下人员所属与企业资料不一致的会话。 | 原注册结论与认证意图分开登记。失效原调用保留适用原注册回执，后续自动登录零派发。核响应人员与企业的正式关系，并验后继会话、导航和应用 scope。 [平台登录夹具](../src/platform-adapters/api/platform/lowcode-platform-api.test.ts) |
| 原注册结论 | 命令资源在模拟否定载荷但门面正常返回时，仍可在自动登录失败后报告已注册。原登记未应用、同账号已有可用会话的恢复对照也可使原批次结算。 | 两类注册确认各自正式回执和原请求终态。对照已有账号、真实新登记及挂起状态，单列验证码的收件人、用途和实际消费证明。 [认证资源夹具](../src/platform-adapters/api/platform/resources/auth/tests/platform-auth-resource.test.ts) |
| 本企业默认项目 | 实际默认应用服务在企业配置重读期间遇候选停用，仍能写入原项目。隔离存储在保存前另改 JSON 成员时，完整配置写回可覆盖新值。原生产 DataTable 的严格选项对照即使原键同文仍保留待核。原有同文结算夹具仅覆盖兼容配置。 | 派发前再核当次获准候选和配置。服务需要原值条件、正式版本或按成员更新合同。已有默认配置在冷登录仍要用本人目录和实际业务入口核资格与下游。 [原生产场景](../config/pages/application/enterprise-regist-manager/pagedata.json) · [默认项目回读](../src/services/tenant/enterprise-landing.ts) |
| 入驻受理与身份 | 实际命令只带简称，同简称隔离样本一笔请求影响两个模拟企业，命令只核原企业。同一原键由隔离写入推进时，否定文本仍被接纳为受理并入驻。夹具只证明本地接受路径及其后果。 | 服务方给简称与原正式企业键的唯一关系，按本次原请求分别证明实际受理、原分项状态、任务终态和开通后冷登录。并发及不完整数据读回按适用合同验拒绝。 |

**业务恢复**依赖 A 的在服版本和获准原入口、D 的普通成员样本、原初始化终态和配置并发合同。两类注册共同需要认证服务方提供原请求键、正式回执、服务终态及获准按键读取。 [认证接续](07-04-plan-appworks-functional-requirements-optimization-blocked-evidence-recovery.md#at-01-原注册回执与认证接续) 默认应用原值判定沿当前 owner 检查，入驻配置对修改过的 `ent_config` 比对完整 JSON 值。 [配置回读](../src/platform-adapters/resources/system/enterprise-registration/enterprise-config-readback.ts)

本地复验沿原初始化命令、入驻页、默认应用设置与冷登录、精确目录和路由守卫。无总数的拒绝读回按上表单独对照。 [初始化](../tests/runtime/application/enterprise-regist-manager/enterprise-initialization.test.ts) · [入驻页](../tests/runtime/application/enterprise-regist-manager/enterprise-regist-manager-page.test.ts) · [默认应用](../tests/app/services/project/enterprise-landing.test.ts) · [精确目录](../tests/app/lowcode/resources/application/lowcode-application-catalog.test.ts) · [登录落点](../tests/runtime/auth-nav/navigation/project-navigation-guard.test.ts)
