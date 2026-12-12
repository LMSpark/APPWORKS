状态：implementing

# 应用导航失败后的执行域恢复

目标是在跨应用或应用目录切换失败时，使当前地址、已装配的导航、页面实例与正式请求作用域重新一致，并保持旧查询结果失效。运行中从实际页面入口到最终路由提交只保留一个切换流程。启动直链也须验收，按其独立的前置条件处理。 [唯一实施台账](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-01.md#application-navigation-entry-ownership-20261125)

## 当前实现与反例

1. `ApplicationNavigationGuard` 在进入前校验待办编辑，通过平台正式目录和导航根读取提交目标应用。平台签发的 receipt 约束会话、应用与选择意图的当前性。
2. 守卫在目标应用已经持久化后，释放原系统页实例和配置页运行时，再异步刷新导航。已有探针在目标导航读取环节注入异常，证明原地址和旧导航仍属来源应用而请求头已切到目标。生产 `main.ts` 同时传入 `preAuthNavTree`。按当前 `DynamicRouter` 分支，最新刷新失败会提交公开树并清理原应用路由，之后才抛出原错误。两种路由注册条件都要覆盖。 [失败探针](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-02.md#dimension-source-scope-20261125)
3. 应用选择的 store 已有执行域代次。重新选择来源应用即便回到同一应用 ID，也应重新查询并装配 PageRuntime，不能恢复旧数据、旧权限或旧写入凭据。
4. 目录按钮、顶栏、跨应用页签和企业默认应用先走 `App.vue` 注入的 `switchAndReload()`，再执行真正的路由导航。该流程在刷新失败时判断壳自己的 `projectSwitchIntent`，随后可重新选择来源。直接路由守卫使用另一个控制器。隔离环境用实际壳、守卫、导航同步与带公开树的动态路由复现两例。经壳选择 B 并等待刷新时，直接路由已稳定提交 C，B 的迟到失败仍把选择序列变为 B、C、A、C。直接进入 B 且刷新失败时，A 的地址仍在，匹配记录由一条变为零，装配导航清空，正式请求作用域仍指向 B。 [运行证据](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-01.md#application-navigation-entry-ownership-20261125)
5. `DynamicRouter` 在注册后可能主动对当前地址执行 `router.replace()`。它经过同一入口守卫。系统页释放期间还会清除旧 `nodeId`，同 URL 本身不能证明系统页 owner 恢复。当前安装的 Vue Router 5.1.0 在普通 push 的守卫重定向中沿用原请求的 `force`，守卫返回值里的 `force: true` 无法保证同址重匹配。恢复验收须看到实际的新路由记录、身份决议和新实例。

## 第一阶段 统一运行中的应用切换

由 `ApplicationNavigationGuard` 统一接收前进、后退、直接跳转及壳层动作。进入应用首页的动作使用现有 `/apps/{projectId}` 路径构造器。守卫在同一应用的正式导航提交后确定首页，验证首页归属并保留导航声明的身份参数。指定页面的动作保留原 URL、query 和 hash。原入口有权限要求时仍经过相同的后端导航与数据查询。

切换前捕获来源路由、正式应用执行域和已提交导航身份。提交前失败且来源路由、当前应用及已装配导航仍一致时，保留原实例和错误。若被取代的切换已经选择另一个应用，最新切换即使在取得目标回执前失败，也由最新意图承担恢复。恢复来源应用时重新读取正式目录、导航根和授权导航，恢复来源平台或企业目录时走无应用执行域。任一读取迟到后都要复核当前登录、意图及已取得的选择回执。来源失效或无法安全重匹配时，回到企业目录的正式注册入口。后发切换、退出或重登使旧流程结束，旧流程的错误不能触发另一轮应用选择。

将导航注册和当前 URL 重匹配的顺序纳入同一流程。切换阶段登记目标或恢复来源时，动态路由可以只提交路由，不自行重匹配当前地址。普通刷新默认行为保持。恢复应经 Vue Router 正常身份决议。若原地址与重建后的记录是同址同记录，要证明旧身份已被正式重建，或进入已登记的目录。现有路由和作用域仍不一致时，按导航失败呈现，禁止显示切换成功。恢复走重定向时，原始失败须由当前导航的错误处理明确呈现，调用页面以最终正式路由核对切换是否成功，不能只凭 `router.push()` 已解析。

隔离扩大回归发现，旧导航在平台提交之后、新导航到达前置守卫之前，仍可能从前置守卫返回重定向，重新发起旧目标并覆盖新地址。候选把已装配目标交给 Vue Router 的 `beforeResolve` 提交，先让路由器校验旧导航是否已经取消。提交前再次核正式会话、意图及平台 receipt。原有 `reinstalls the real target owner when navigation supersedes an activation just after platform commit` 对照由失败恢复为通过。正式平台页用真实动态平台路由夹具核验，保留未授权或未登记的缺口。

| 文件 | 职责及拟改内容 |
| --- | --- |
| `src/services/application-entry/application-navigation-guard.ts`、`src/main.ts` | 接收 Vue Router 的 `to`、`from`。选择或恢复只使用原有平台 receipt。应用根通过已验证归属的导航首页落位，指定目标保留原输入。失败恢复使用当前意图，保留原始失败原因。 |
| `packages/spark-app/src/router/dynamic.ts` | 为受控应用切换提供只登记路由的刷新选项，保留现有普通刷新默认行为及过期加载处理。核对公开方法变化、包类型及 ClassModel 生成影响。 |
| `src/App.vue`、`src/layout/AppTabBar.vue`、`src/views/app/AppList.vue` | 壳动作、页签和目录按钮提交导航意图，统一使用已提交路由更新应用壳。目录按最终应用和可用首页确认成功。移除本身没有后续用途的壳切换、恢复计数及注入入口。 |
| `src/services/project/project-shell.ts`、`src/services/project/enterprise-landing.ts`、`src/views/platform/LoginView.vue` | 保留授权导航同步和蓝图工作区职责。默认应用读取继续按正式目录，进入目标交给同一路由，核最终位置。登录落点的异常处理不覆盖更新的导航。 |
| `tests/runtime/auth-nav/navigation/application-navigation-guard.test.ts`、`tests/runtime/auth-nav/navigation/dynamic-router-platform-pages.test.ts` | 覆盖生产公开树回退、实际路由提交、原实例失效与新实例加载、目录兜底、并发意图和会话代次。普通刷新保留晚注册重匹配。 |
| `tests/runtime/auth-nav/navigation/lowcode-runtime-navigation.test.ts` | 同步守卫入参，用真实平台适配及 DataView 的用例核对切域、旧实例释放和目标导航读取。 |
| `tests/app/services/project/application-switch.test.ts`、`tests/app/services/project/enterprise-landing.test.ts`、`tests/runtime/page/runtime/system-page-identity-tabs.test.ts` | 使用真实壳入口或真实组件消费者，验证目录、页签、顶栏及企业默认应用均经同一守卫，保留脏页保护、准确状态提示和最新导航优先。 |
| `tests/runtime/application/application-manager/application-manager-page.test.ts`、`tests/app/views/platform/login-view.test.ts` | 移除已淘汰的注入夹具，核对目录按钮进入和登录后默认应用导航。 |

### 第一阶段验收

- 2026-12-05 补齐装配完成后被末级守卫取消或抛错的自动恢复。仍持有最新会话与导航意图时，沿原应用的正式选择、授权菜单和页面入口重开原地址。原地址不可用或默认首页在登录后被取消时，进入正式应用目录并清除应用请求范围。程序调用等待恢复后仍返回原取消回执或抛出原错误。浏览器历史移动先按实际条目撤回，恢复期间有更新导航则交给新意图。[本批日志](plan-responsibility-based-directory-layout.md#2026-12-05-应用末级导航失败自动恢复)

- 2026-12-05 补齐目标路由已装配、后续守卫仍未完成时的原地址重入。原路由提交保留到 Vue Router 结束本次导航，旧等待结束只清理自己的记录。请求域与当前地址仍不一致时，重新进入原地址会复用浏览器当前条目，并沿正式入口恢复导航与实例。相同地址已有稳定作用域时保留重复导航语义。晚到失败只保留原结果，启动日志使用实际提交的页面标识。[本批日志](plan-responsibility-based-directory-layout.md#2026-12-05-应用晚提交时重进原地址沿用历史条目)

- [ ] 实施前记录主仓和 `pnpm run typecheck`。先构造真实 `DynamicRouter` 且带 `preAuthNavTree` 的失败例，断言原 URL、已提交导航、请求域和系统页状态。再复现壳切换 B 期间直接路由切 C，B 迟到时不得重新选择 A。对照纯守卫夹具和壳内连续调用，明确覆盖缺口。
- [ ] 对应用 A→B、目录→应用、应用→企业目录、应用→平台工作台分别验证成功与失败。成功经同一意图提交目标地址、正式节点和请求域。失败复核原错误、是否发起恢复、最终已提交路由、当次 DataView 查询和回退后的正式主键。源应用恢复失败时，目录请求无 `X-AppId`。同址入口单独验证挂载和权限，不能用 `currentRoute` 字符串相同代替。
- [ ] 覆盖脏页拒绝、切换时新增编辑、旧执行域查询晚到、恢复读目录晚到、当前及旧会话交错。保持旧实例失效及当前 401 处理条件。迟到 401 自身的宿主清理缺口沿[认证代际补充方案](plan-platform-session-generation.md)处理，这一阶段不改传输。
- [ ] 运行守卫、壳、默认应用、页签、正式维度和 DataView 专项，补 `spark-app` 包类型检查和适用测试，再跑根 `pnpm run verify` 和 `pnpm run test:run`。正式目录到目标蓝图再回原行的实服路径作为独立后续证据。同步记录[唯一实施台账](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-01.md#application-navigation-entry-ownership-20261125)。

<a id="catalog-runtime-scope"></a>

### 无应用场景的代次边界（隔离实施）

隔离探针已复现，选中应用会阻止普通目录场景重新装配，先前装配的 DataView 仍可查询及接收迟到结果。选中再退出应用后，旧装配也可能完成。主仓 `main` 保留已有改动，改前根类型检查退出 0。 [唯一台账证据](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-02.md#catalog-runtime-application-generation-20261125)

- 评审 `src/platform-adapters/data-space/lowcode-data-space-runtime.ts` 及其运行时装配。为实际进入无应用页面的场景捕获认证身份和应用代次，将同一失效判断用于场景装配、DataView owner 派发和响应接纳。先核对数据库目录现有做法，保持已选应用中按合同允许的目录发现调用和其他消费者的作用域。无应用请求继续省略 `X-AppId`，当前人权限继续由服务决定。
- 对常规模型验证选择应用、选后返回、切换时挂起装配或查询、更换登录人、同人续期以及新实例独立重开。派发前失效应为零请求，派发后失效不得采纳旧结果或引起重发。按原捕获边界保留已派发保存的核验责任。在实际壳的系统页跳转中核对 PageRuntime 释放和新实例查询。受托入口授权与跨企业实服回读另按正式合同验收。
- 宿主 `lowcode-runtime.ts` 提供绑定选择代次的目录请求范围，`lowcode-data-space-runtime.ts` 装配无应用场景以及正式 DataTable owner。应用发现保留认证范围。数据库目录的已有守卫继续行使原职责。
- 宿主认证与导航用例复用「我的申请」正式场景、现有模型夹具及实际 HTTP 请求拦截器。已选应用下的发现对照、应用壳实例释放、数据库目录、导航守卫、企业授权页面以及 JSON、PDF、Excel 目录回归，共 13 文件、395 项通过。根门禁和全量结果回填同一台账。

<a id="routable-parent-node"></a>

### 有自身页面目标的父节点

按本轮隔离授权进入主仓。父节点与系统页主场景按同一授权导航到页面装配链验收。跨应用失败恢复与启动直链保留各自的实施和验收阶段。

配置页和原生页进入同一蓝图分支后，父页如有自身页面目标、已发布且通过当前人授权，保持原页面类型、`nodeId`、完整路径及场景。子关系只负责组织菜单，子项各自通过同一授权交集。无自身页面目标的分组仍按现有容器规则选择可用子页。 [唯一台账证据](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-01.md#authorized-parent-route-with-child-20261125)

应用的根级入口由顶栏呈现，进入有子项的父页后，默认将该层子树投影到侧栏。同一区域由最靠根的已选层提供子树，较深层靠组件递归呈现。顶栏按现有 `flat` 和继承 placement 规则递归暴露确实显示的子项，按同一集合识别选择。原生页菜单始终使用正式节点 ID，父页失去末个可见子项后，与同路径兄弟页仍分别渲染、选择和高亮。沿用标准菜单已有的标题选择能力。 [区域投影](../packages/spark-app/src/navigation/useNavigation.ts#L245) [侧栏递归](../src/layout/AppSidebar.vue#L69)

隔离候选用 `cfg:` 和 `vue:` 保留父页路由类型，侧栏递归展示可路由父项，顶栏按原 placement 提供标题选择及子菜单。3 文件、74 项通过。扩展的 4 项对照核实父子配置工具和场景、原生父实例、撤销子授权后保持父页、关闭后的独立重开。后续在主仓落实并回归真实 SmartBid 入口。 [定向证据](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-01.md#authorized-parent-route-with-child-20261125)

| 文件 | 职责及拟改内容 |
| --- | --- |
| `src/platform-adapters/lowcode-runtime.ts` | 从正式页面目标投影父路由类型，独立保留子树。确认首页候选保持可用父页，保持授权交集、维护状态和页面身份。 |
| `src/layout/NavHeaderBar.vue`、`src/layout/AppSidebar.vue`、`packages/spark-app/src/navigation/useNavigation.ts` | 检查顶栏和侧栏如何展现子层级并分别选择父页与子页。保留纯分组选择逻辑，验证当前项、未授权或未发布子项、维护子项及层级显示。 |
| `tests/runtime/auth-nav/navigation/lowcode-runtime-navigation.test.ts`、`tests/runtime/auth-nav/navigation/dynamic-router-platform-pages.test.ts`、`tests/ui/component/nav-header-bar.test.ts`、`tests/runtime/auth-nav/navigation/app-sidebar-nav.test.ts` | 由真实投影与消费者验证父子 URL、配置工具和场景、原生导航身份、默认页选择、授权刷新、父子独立重开及真分组对照。 |

- [ ] 对配置父页和原生父页复现子节点从无到已授权，再撤销子权限。复核授权刷新期间已打开父页与新解析的原地址均匹配同一正式父节点，菜单中两个入口可独立选择，父子实例各自只装配声明场景。保留无子、未授权、未发布、维护及无自身目标的纯分组行为。
- [ ] SmartBid 在正式子节点已登记且当前人获得许可后，分别从 Page11 到 Page12、Page13 到 Page14，验原入口和子入口的直链、导航、独立运行与正式查询。父子关系不提供新增子节点的个人权限。按其交付计划验证各自业务结果。

### 并列正式视图的独立呈现

`src/views/features/shared/runtime/use-feature-page-runtime.ts` 使用已经装配并校验身份的原 PageRuntime 和现有 `independentInitialReads`。仅当显式声明区域并列时，在原 DataView 读取开始后公开实例，各区自行消费在途、成功空、失败和成功结果。复合入口继续等必需主视图与候选均完成。正式装配失败立即撤下，换域和释放不留下旧实例，初始查询各派发一次。

`tests/runtime/application/mp-open/independent-feature-reads.test.ts` 用视频号及账号关系的真实挂载验证在途、成功空和拒绝，以及释放后独立重开。复验共享宿主的复合入口、原生装配与根门禁。渠道概览及日志的服务承接按原台账继续。

## 第二阶段 启动直链的归属和失败落点

`main.ts` 在 `SparkApp.start()` 前从浏览器地址选择应用，初始 `DynamicRouter.registerRoutes()` 在 `beforeMount` 安装守卫前运行。这一阶段先确认失败后需保留的原始链接、错误信息与目录落点，再验证应用目录、启动路由及挂载要改变的文件范围。没有已提交页面的启动不能照搬运行中来源回退。覆盖未登录、跨应用直链、已有会话刷新、目标导航失败和可恢复的深链重试。第一阶段的运行时证据不核销该阶段。

启动隔离反例已验证目标选择失败和首次导航失败。两例仍显示目标地址，仅能打开启动错误页。选择失败时实际执行域仍为来源应用。首次导航失败时实际执行域已切到目标。两例均未读取目录。接续候选以公开树初次注册路由，安装正常守卫后用浏览器原地址发起首次导航。仅初始状态没有已提交应用导航时，目标选择失败也允许装配正式无应用目录。目录有已登记页面才提交；失败到目录时保留初始 `redirectedFrom` 与原错误。合法直链按原 `path/query/hash` 装配；登录后按现有入口处理恢复。 [启动反例](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-01.md#application-navigation-entry-ownership-20261125)

`main.ts` 删除守卫前的应用预选择和手动改历史路径，保留真实应用和公开页的运行装配。`DynamicRouter` 对尚未导航的合成 `START_LOCATION` 跳过当前页重匹配，对已正常提交的页面保留迟注册重匹配。`ProjectNavigationGuard` 仅在首次启动且没有已装配应用时处理前置选择失败，目录读取失败则保留错误。启动接线已随 `0a02ae27a` 进入远端，后续浏览器历史修订随 `736f6dcce` 进入远端。原轮次的真实启动器隔离五项及联合根门禁已通过。本轮复验应用选择、原路由及动态登记的三套共 77 项通过。部署版仍须按唯一台账验证正式导航、执行域和独立重开。失败后的原地址保留在本次路由重定向中。未登录先走公开入口，登录沿企业落地合同。 [回归证据](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-01.md#application-navigation-entry-ownership-20261125)

### 2026-12-06 应用切换的实际浏览器复验

状态 `verified`（定版前端连接实服）。检验提交 `bdaf4dd8b4dd73f7bdace6b128ce09d41310c10e` 已包含同址重进修订 `df9200866` 和后续默认首页提交握手。领码科技 `wangtao` 通过正式登录打开元数据管理「服务器管理」，切向 SmartBid 已发布配置页。

- 三套定向回归 193 项通过，包括尚未完成应用选择时的重进和第三个意图优先。浏览器七项通过，包括原生直链、空闲同址、在途 `push` 和 `replace`、正常跨应用、后退和前进重建已发布页面。延迟由烟测代理控制，在 SmartBid 已当选且网关已返回正式菜单时，暂缓向浏览器交付该响应。两次同址重进均保留元数据管理原地址、查询串、片段和浏览器位置，实际请求域恢复到元数据管理，原生页面重新出现，旧路由被中止。正常切换后可独立前进重开配置页，发布三文件与正式清单摘要相符。 [定向回归](../artifacts/.responsibility-layout-implementation/f-dataset-publication-proof-release/cross-project-history-combined.log) [浏览器证据](../artifacts/.responsibility-layout-implementation/f-dataset-publication-proof-release/cross-project-history-20261206084107583.json)
- 本批复用已推送的代码和生产构建，实服业务明细读取和写入为零。验证覆盖本地定版前端与实服网关，独立部署站点的构建对应关系仍待发布方证明。
