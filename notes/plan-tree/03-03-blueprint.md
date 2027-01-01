# 03-03 蓝图节点与导航

[00 多企业在线应用开发与运维](00-appworks-plan.md) › [03 应用](03-application.md) · [策划 §5.2](../../docs/architecture/appworks-project-planning/appworks-platform-functional-requirements.md#52-功能清单)

## 目标与边界

节点按任务交付正式页面、数据引用、参数和结果去向。导航只是节点的一项配置。页面维护布局与交互，数据空间按实际范围装配资源和视图。

## 责任与前置

**蓝图设计人** 牵头。准备一个分组、同一查询页的两个节点、一个内部调用的分派页及各自逻辑数据需求。

上游依据取自[03-02 需求澄清与 AI 设计](03-02-requirements.md)、[03-04 数据空间与来源绑定](03-04-resources.md)。交付时点见[应用建设](../../docs/architecture/appworks-project-planning/requirements-traceability.md#i-03)、[工单办理](../../docs/architecture/appworks-project-planning/requirements-traceability.md#i-06)。

适用条件见[设计发布及跨使用范围启用](../../docs/architecture/appworks-project-planning/project-governance-contracts.md#c-08)、[真实查询、字段与动作、条件执行](../../docs/architecture/appworks-project-planning/project-governance-contracts.md#c-09)。

## 工作内容

| 编号 | 功能 | 输入 | 办理 | 输出与接收方 | 失败判定 |
| --- | --- | --- | --- | --- | --- |
| [03-03-01](../../docs/architecture/appworks-project-planning/requirements-traceability.md#f-03-03-01) <a id="03-03-01"></a> | 应用蓝图管理 | 任务、页面描述、逻辑场景和参数约定 | 为节点定任务、层级、打开方式、页面及版本、逻辑场景、参数映射和结果去向 | 运行方按节点及页面合同形成一次独立调用，分组和无界面任务可无页面 | 引用不唯一或声明不兼容停该调用，父节点不隐式授予场景和权限 |
| [03-03-02](../../docs/architecture/appworks-project-planning/requirements-traceability.md#f-03-03-02) <a id="03-03-02"></a> | 应用导航 | 生效蓝图及当前人的获准节点 | 取有适用导航的正式节点，与当前人本企业本应用的获准节点按身份求交 | 应用壳输出可进入的动态菜单，保留隐藏任务的正式定义 | 同页双节点分开核实参及授权，隐藏不等于授权或禁用，直链重新核入口 |

| 直属节点 | 交付结果 |
| --- | --- |
| [03-03-03 应用模型与调用包](03-03-03-application-model.md) | 应用壳取导航候选，页面接收已核输入与视图需求 |

## 交付与接收

<a id="w-05"></a>

蓝图负责解析正式引用和输入映射。应用壳把带适用导航的节点与本人获准节点按身份取交集，页面只接收已核实参。

交应用壳导航候选，交页面调用方节点版本、页面引用、打开方式、场景、参数和结果去向。

实现分工见[03-03-03 应用模型与调用包](03-03-03-application-model.md)、[01-01-03 应用壳与导航包](01-01-03-application-shell.md)。

接收与协作节点为[04-01 页面设计、预览与发布](04-01-design.md)、[04-02 页面输入与视图绑定](04-02-bindings.md)。

本轮交接：应用蓝图管理向应用模型与调用方交付正式节点定义、原查询字段投影、保存后独立回读及页面调用核对；应用导航向应用壳交付按应用身份、正式父链和本人授权交集形成的动态菜单候选，并保留隐藏任务的正式定义。页面接收节点版本、页面引用、打开方式、逻辑场景、参数和结果去向。正常、拒绝、同页双节点、隐藏任务和迟到回读均完成本地定向核验；正式服务、租户启用和独立业务签收由责任方按原恢复条件继续核验。

### 需求与源码覆盖

| WBS 交付项 | 需求依据 | 源码判断 | 源码定位 | 已见行为 | 待交付与验收 | 原差距 |
| --- | --- | --- | --- | --- | --- | --- |
| [03-03-01](#03-03-01) 应用蓝图管理 | [FR-02-02](../../docs/architecture/appworks-functional-requirements.md#fr-02-02) 蓝图设计 <a id="fr-02-02"></a> | 可追 | [project-blueprint-node.ts 27](../../packages/spark-project-model/src/blueprint/project-blueprint-node.ts#L27-L86)、[blueprint-node-read.ts 187](../../src/platform-adapters/project/blueprint-node-read.ts#L187)、[blueprint-node-save.ts 202](../../src/views/features/application/application-function-management/ui/blueprint-navigation/blueprint-node-save.ts#L202) | 节点定义、读取和提交后刷新有路径，导航目标只是其中一项 | 设计人核父子顺序、隐藏任务、页面与逻辑场景引用、输入映射和回传，重开读取正式定义 | — |
| [03-03-02](#03-03-02) 应用导航 | [FR-01-03](../../docs/architecture/appworks-functional-requirements.md#fr-01-03) 切应用与原生伴随页 <a id="fr-01-03"></a> | 可追 | [project-navigation-guard.ts 270](../../src/services/project/navigation/project-navigation-guard.ts#L270)、[blueprint-navigation-authorization.ts 119](../../src/platform-adapters/application-access/blueprint-navigation-authorization.ts#L119)、[lowcode-navigation.ts 484](../../src/platform-adapters/application-access/lowcode-navigation.ts#L484-L485) | 进入应用捕获认证范围，按节点核原生目标及场景 | 同页双节点、伴随页、切应用、失权直达及迟到菜单复验，后继路由不得接收旧身份 | [G-20](../../docs/architecture/appworks-functional-requirements.md#附录-a-现状与已知差距登记) |

2026-12-22 [第 1278 批](../data-space-retirement-ledger.md#appworks-dictionary-consumers-1278)（03-03-02，本地已验）。重新选节点或进入导航属性时刷新八个命名视图，读取失败时保留错误并撤下选择框。重进后可重新读取，原节点不因选项变化而被改写。

个人授权菜单的显式父键和实际嵌套都约束入口。[分组索引](../../src/platform-adapters/application-access/blueprint-navigation-authorization.ts#L45)只记录本次查询能证明的父关系，平铺且缺少父键时不按数组顺序推断。[原节点和祖先](../../src/platform-adapters/application-access/blueprint-navigation-authorization.ts#L119)逐级核对。[蓝图与授权菜单](../../src/platform-adapters/resources/shared/navigation-authorization-wire.ts#L125)明确返回的 [null 父键](../../tests/runtime/auth-nav/navigation/navigation-entry-identity.test.ts#L533)表示顶层。未返回字段不等同于 null。嵌套子项不能自称顶层，缺失、类型错误或前后不符的蓝图原行父键不能提升为根。冲突分支不得成为首页，也不注册到直达路由。其余已授权节点独立可用。见[嵌套错位与恢复](../../tests/runtime/auth-nav/navigation/navigation-entry-identity.test.ts#L456)和[失效父键](../../tests/runtime/auth-nav/navigation/navigation-entry-identity.test.ts#L513)。

## 验收标准

2027-01-01 本轮定向复核通过。应用蓝图管理沿[节点调用捕获](../../packages/spark-project-model/src/blueprint/project-blueprint-node.ts#L243)和[正式节点读取](../../src/platform-adapters/project/blueprint-node-read.ts#L105)核对正常重排、模型范围变化拒绝、原字段投影和保存回读；[蓝图入口测试](../../packages/spark-project-model/src/tests/project-model.test.ts#L43)、[节点核验测试](../../tests/app/features/application/application-function-management/blueprint-node-verify.test.ts#L52)及页面保存测试覆盖配置场景输入、外部地址、未知回执和原稿保留反例。应用导航沿[授权父链核验](../../src/platform-adapters/application-access/blueprint-navigation-authorization.ts#L30)、[应用菜单装配](../../src/platform-adapters/application-access/lowcode-navigation.ts#L490)核对授权交集、正式父链、维护边界、隐藏任务、同页双节点、失权直达和发布 proof；[导航身份测试](../../tests/runtime/auth-nav/navigation/navigation-entry-identity.test.ts#L74)、[运行导航测试](../../tests/runtime/auth-nav/navigation/lowcode-runtime-navigation.test.ts#L900)、[布局测试](../../tests/runtime/auth-nav/navigation/blueprint-maintenance-routes.test.ts#L109)及[页面发布测试](../../tests/runtime/page-delivery/publication/lowcode-page-publication.test.ts#L781)均退出零。未验正式蓝图回执、在服版本、企业启用、服务端权限和独立业务签收，恢复首项是责任方提供同一应用、节点、场景和本人入口的正式读回后按原调用链重开。

2026-12-20 第 1245 批（03-03-01，本地已验）。[蓝图工作台](../../src/views/features/application/application-function-management/ui/use-application-function-page.ts#L171)按工作区未决状态和场景修订同步更新保存、保存名称与取消入口。[两种编辑顺序](../../tests/app/features/application/application-function-management/application-function-page-entry.entry-and-data-space.test.ts#L351)均保留原节点名称，处理场景后可取消或按原行保存。Edge 本地另核场景回执丢失后不重发。原型正文按[同一工作令](../data-space-retirement-ledger.md#appworks-blueprint-drafts-1245)核验。未验正式回执。

2026-12-20 第 1240 批（03-03-02 接收，本地已验）。[已保存蓝图的菜单投影](../../src/platform-adapters/application-access/lowcode-navigation.ts#L369)接收 ChildItemLocation、IsShowChildItem 和 BeginGroup。未读到显示字段不当作关闭。父组不显示时继续按原祖先核子项设置，维护限制独立保留。[直链和首页验收](../../tests/runtime/auth-nav/navigation/blueprint-maintenance-routes.test.ts#L80)及范围见[主责记录](../data-space-retirement-ledger.md#appworks-blueprint-layout-1240)。

2026-12-19 第 1174 批（03-03-02，本地）。[宿主标识](../../src/registries/vue-page-registry.ts#L190)只按路由解码后的查询键识别。[保存](../../tests/runtime/data-space/blueprint-navigation-model-rules.test.ts#L213)时拒绝桌面和移动 Vue 地址自带保留键，保留编辑、零派发。[已保存节点核验](../../tests/app/features/application/application-function-management/blueprint-node-verify.test.ts#L144)区分查询键、参数值和片段。[菜单](../../src/platform-adapters/application-access/lowcode-navigation.ts#L482)单独排除错误调用。[同页双节点](../../tests/runtime/auth-nav/navigation/blueprint-maintenance-routes.test.ts#L262)分别把无效项放在合法项前后，合法项保留首页、重复值和片段，改用错误节点标识不交付实例。仅验证本地授权夹具和路由。

2026-12-19 第 1173 批（03-03-01，本地）。[已保存节点核验](../../src/views/features/application/application-function-management/ui/use-application-function-page.ts#L386)按同一应用、节点、工具、调用路径与主场景比对可用菜单。无主场景的静态或仅附加场景调用可通过，不能借用其他主场景。发布指针须含三文件及清单版本，[旧单值或三文件指针](../../tests/app/features/application/application-function-management/application-function-page-entry.dimension-and-delivery.test.ts#L695)不通过。[零与假值](../../tests/app/features/application/application-function-management/application-function-page-entry.dimension-and-delivery.test.ts#L770)随附加场景按原路径核对，错参时不回显调用参数。此处只核入口及指针，运行时仍须核清单、快照和当次权限。

2026-12-16 第 804 批（03-03-02，本地）。[应用导航候选](../../src/platform-adapters/application-access/lowcode-navigation.ts#L467)先按蓝图合同解析配置工具标识。原先[单个无效目录](../../tests/runtime/auth-nav/navigation/lowcode-runtime-navigation.test.ts#L1230)触发整份菜单异常，现仅排除该入口。[工单双节点](../../tests/runtime/page-delivery/publication/lowcode-page-publication.test.ts#L1390)覆盖跨目录地址、伪主场景参数和空查询串，合法节点保留首页与路由，错误节点不注册路由，直接请求返回身份冲突且不读发布文件。正式授权响应格式及全局唯一性检查不变，未验实服。

2026-12-16 第 803 批（03-03-01，本地）。[调用参数解析](../../packages/spark-project-model/src/page/runtime-page.ts#L178)先核 JSON 语法，再逐对象检查原文中解码后的键，拒绝后值覆盖前值。[模型反例](../../packages/spark-project-model/src/tests/page-runtime.test.ts#L740)含重复场景、转义字段、数组内对象；不同对象同名、值中带引号或花括号保持有效。[同页双节点](../../tests/runtime/page-delivery/publication/lowcode-page-publication.test.ts#L1391)中错误声明不进菜单，直达也不取清单和文件，另一节点保持首页、零和假值。仅对原始 JSON 文本生效，已物化对象无法追溯被覆盖的键。未验实服。

2026-12-16 第 605 批（03-03-02，本地）。[投影顶层入口](../../src/platform-adapters/application-access/lowcode-navigation.ts#L494)前按本应用正式蓝图回查祖先的维护状态。中间节点未获授权、隐藏或场景声明无效时，不能把维护组下仍有个人入口的子页提升为可用首页或直链。[工单路由验证](../../tests/runtime/auth-nav/navigation/blueprint-maintenance-routes.test.ts#L151)覆盖三种缺口、独立同级可用及维护解除后重新装配。只核导航装配和路由注册，不替代服务端授权及已开实例下一次访问核验。

2026-12-16 第 604 批（03-03-01，本地）。[菜单装配](../../src/platform-adapters/application-access/lowcode-navigation.ts#L470)逐个核对获准节点的场景声明，声明无效仅排除该入口。[直达](../../src/platform-adapters/application-access/lowcode-navigation.ts#L158)返回 IDENTITY_CONFLICT，不读取清单和三文件。[同页双节点反例](../../tests/runtime/page-delivery/publication/lowcode-page-publication.test.ts#L1390)覆盖主附场景冲突、错误 JSON、重复参数及无主场景时重复附加场景。另一节点保持首页位置，原参数 false 和 0 不变。未改变设计期校验或个人授权条件，未验实服。

2026-12-15 第 505 批（03-03-01，本地）。[蓝图](../../config/pages/application/project-blueprint/pagedata.json#L5)节点、版本、数据关系、桌面与[导航宿主](../../config/pages/application/data-menu/pagedata.json#L7)要求核验原提交。[运行计划生成](../../packages/spark-data/src/runtime-data-set-plan/builder.ts#L640)按正式模型 ID 和注册名传递 requireOriginalReceipt，发布预检拒绝遗漏或额外启用，[解析](../../packages/spark-data/src/runtime-data-set-plan/parser.ts#L82)及[装配](../../packages/spark-data/src/runtime-data-set-plan/compiler.ts#L327)保留该约束。[默认与命名视图](../../tests/runtime/data-space/blueprint-navigation-model-rules.test.ts#L190)同值、[菜单删除](../../tests/runtime/application/application-manager/application-manager-page.test.ts#L1289)记录消失均不替代回执。桌面成功恢复由夹具返回原次回执，非实服证明。未声明策略的旧计划保留原行为；先升级运行端，再为启用策略的场景重建并发布计划。

2026-12-14 第 395 批（03-03-01，本地验证）。旧工作区释放、新工作区尚未接管时，[普通节点首次提交](../../src/platform-adapters/project/blueprint-workspace/blueprint-workspace-save.ts#L506)和[原次核验](../../src/platform-adapters/project/blueprint-workspace/blueprint-workspace-save.ts#L346)先记已接受结果，再检查界面目标。接管后按原键回读，保留三文件，不再次写入。[交接时序](../../tests/app/dev/dev-state-mounted-page-tool.test.ts#L966)扩至八例。同进程验证，未验跨进程与实服。

2026-12-14 第 394 批（03-03-01，本地验证）。[原操作交接](../../src/views/features/application/application-function-management/ui/blueprint-state/dev-state-workspace-runtime.ts#L623)在提交中阻止再次办理。返回后接收方按原提交状态刷新、核验或在明确拒绝后补偿，旧工作区不再执行清理。[四种交接时序](../../tests/app/dev/dev-state-mounted-page-tool.test.ts#L966)在同运行环境内交接原工作区租约，跨进程与实服未验。

2026-12-14 第 393 批（03-03-01，本地验证）。[绑定原提交](../../src/platform-adapters/project/blueprint-workspace/blueprint-workspace-dataview.ts#L255)核单节点键、原配置页目标及回执状态。[创建接续](../../src/views/features/application/application-function-management/ui/blueprint-state/dev-state-workspace-runtime.ts#L665)区分明确拒绝、未知及已接受待回读。[原工作区和重开](../../tests/app/dev/dev-state-mounted-page-tool.test.ts#L925)刷新失败后各只写一次蓝图，保留三个文件。重开复用原运行租约，跨进程和实服未验。

2026-12-13 第四十八批（蓝图声明，1 批）核验正式读取、改绑、工作区租约、原提交核验和场景文件读取的 ClassModel 声明与生成分片。 26 个项目适配文件均已按清单核对分片，模块、模型和构造器缺口减少 51 项。全仓语义门禁仍有 1,529 项，未通过。

2026-12-13 第四十七批（蓝图工作区，1 批）按工作区、执行域、原租约和代次检查文件操作。旧租约迟到释放、核验中接管和已被释放的回调均不得影响同键新持有者。 本地验证通过。BlueprintOwnerLeaseIssuer 释放时核对原登记，续接前后确认停放代次与认证域，持有检查返回后复核登记及回调。正常续接后只允许新操作。工作区、页面工具、预览与应用功能管理 8 文件 263 项通过，未执行实服验收。

让一人仅获准两个节点中的一个，分别验证菜单与直达。取调用实收的模式、场景、页面版本及返回去向核实。

### 用同一张查询页校验两条入口

按[双企业节点例](../../docs/architecture/appworks-project-planning/host-contract-and-data-transfer.md#52-同一个应用在两个企业的节点复核)排演。节点以身份定位，下面的标题只方便讲解。

| 节点或任务 | 节点提供什么 | 页面收到什么 | 何处拒绝 |
| --- | --- | --- | --- |
| 待处理工单 | 入口、配置查询页正式引用、工单查询场景、固定模式“待处理”、选中后的去向 | A、B 各取得一次独立调用，模式相同，正式来源和查询结果各自确定 | 试图覆盖固定模式时在打开前拒绝，不发扩大范围的查询 |
| 全部可见 | 同一页面，另一节点身份和另一查询模式 | A 在本例获准，按本次视图查本人范围。B 无该入口 | B 菜单不显示，直接访问也停在入口检查。隐藏展示另核已有许可 |
| 内部分派 | 发起页按声明交目标页面引用及带来源的工单引用 | 新调用核正式版本，独立读取该工单和动作条件 | 引用越界在读取前拒绝。分组和静态说明无需借用此数据场景 |

核父子任务、导航呈现、页面引用、逻辑场景、输入映射、输出接续六项配置时，逐项确认设计来源与版本。节点不持有工单行、实际会话凭据、页面布局或组件编辑状态。

首个接收方复验见[应用壳与导航包](../../docs/architecture/appworks-project-planning/platform-capability-projects.md#handoff-p07)。按实际采用范围逐项留证，未选用的能力不计通过。

验收依据见[导航和两类页面](../../docs/architecture/appworks-project-planning/project-governance-regression.md#a-10)。

## 异常与恢复

隐藏一个节点并分别直达两个节点。传入与固定值冲突的参数以及错误来源的工单引用，核调用不越界。蓝图方修正映射或版本后，按原入口、另一节点和隐藏直达分别复验。
