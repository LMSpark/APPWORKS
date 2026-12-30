# 01-01-03-02 生成菜单并核直达

[01-01-03 应用壳与导航包](01-01-03-application-shell.md) · [合同与依赖](01-01-03-application-shell.md#责任与前置) · [节点标准](../../docs/architecture/appworks-project-planning/README.md#节点格式)

[工作内容](#工作内容) · [现状与建设计划](#现状与建设计划) · [验收标准](#验收标准)

## 目标与边界

按身份投影菜单并在进入时重核当前范围。使用者获得本次可用的导航和页面入口。

## 责任与前置

**入口负责人** 牵头。导航候选、本人获准节点和公共范围。先按上级合同核对依赖和适用版本。

## 工作内容

| 编号 | 功能 | 输入 | 办理 | 输出与接收方 | 失败判定 |
| --- | --- | --- | --- | --- | --- |
| 01-01-03-02-01 <a id="01-01-03-02-01"></a> | 公共与企业入口 | 认证状态、入口类型及正式登记 | 分开处理匿名、无应用目录、企业和业务应用入口 | 组合宿主取得当前执行范围 | 为无应用目录补应用请求头 |
| 01-01-03-02-02 <a id="01-01-03-02-02"></a> | 投影应用导航 | 正式蓝图候选、本人正式入口 | 按节点身份求交，保留分组层级与隐藏任务约定 | 获准人员看到当前可见任务 | 菜单决定数据权或标题同名放行 |
| 01-01-03-02-03 <a id="01-01-03-02-03"></a> | 核验直达 | 应用、节点、打开方式和当前范围 | 复查入口条件，交调用模型核实际节点 | 页面取得经核验的本次入口 | 直链绕过撤权 |
| 01-01-03-02-04 <a id="01-01-03-02-04"></a> | 刷新与退出 | 会话代次和在途读取 | 切人、切域、退出后丢弃旧显示和路由 | 新会话只保留新范围 | 迟回恢复旧入口 |

## 交付与接收

实现分工见[当前实现与差距](../../docs/architecture/code-map/README.md#project-p07)。先由本项目验证同页不同入口、撤权和切换，再由[03-03 蓝图节点与导航](03-03-blueprint.md)接收。核对实际调用的版本、输入、结果及下游使用。

### 现状与建设计划

直接参与的包有[spark-app](00-appworks-plan.md#package-spark-app)、[spark-project-model](00-appworks-plan.md#package-spark-project-model)。先向平台适配取得本人获准范围，核与蓝图按节点求交。再从直达、换人和旧响应复验。 [判断口径](00-appworks-plan.md#从现有包查建设计划)

| 交付项 | 已有功能与源码 | 优先动作 | 缺口或未证条件 | 建设与接收 |
| --- | --- | --- | --- | --- |
| [01-01-03-02-01](#01-01-03-02-01) 公共与企业入口 | 可解析应用路径，系统菜单按登记构造。[application-scope.ts 24](../../src/platform-adapters/application-access/application-scope.ts#L24)、[system-navigation.ts 37](../../src/platform-adapters/application-access/system-navigation.ts#L37) | 核定合同 | 无应用目录的本人正式入口合同未由菜单证明 | 核匿名入口、企业目录和指定租户管理入口，目录请求不伪造应用身份 |
| [01-01-03-02-02](#01-01-03-02-02) 投影应用导航 | 按节点键匹配蓝图，核显式所属应用、父键和维护状态。[blueprint-navigation-authorization.ts 22](../../src/platform-adapters/application-access/blueprint-navigation-authorization.ts#L22)、[lowcode-navigation.ts 490](../../src/platform-adapters/application-access/lowcode-navigation.ts#L490) | 验证复用 | 隐藏节点和跨应用同名入口须联验 | 保留设计节点，按当前人交集生成导航，分别核隐藏与撤权 |
| [01-01-03-02-03](#01-01-03-02-03) 核验直达 | 本人菜单和已存蓝图核节点、目标、场景及打开方式。新窗口保留应用、节点与参数。配置工具读取后再核发布，已登记且菜单可见的 Vue 页允许嵌入应用壳。目录直接引用设计组件，隐藏子页另核原父节点、本人子功能与登记。嵌入和弹窗只向原实例回传，取消、撤权、切域或旧调用迟回均不能接管新实例。[本人菜单 · navigation-authorization-wire.ts 137](../../src/platform-adapters/resources/shared/navigation-authorization-wire.ts#L137)、[原节点查询 · blueprint-node-read.ts 133](../../src/platform-adapters/project/blueprint-node-read.ts#L133)、[直达条件 · blueprint-navigation-authorization.ts 56](../../src/platform-adapters/application-access/blueprint-navigation-authorization.ts#L56)、[菜单投影 · lowcode-navigation.ts 406](../../src/platform-adapters/application-access/lowcode-navigation.ts#L406)、[新窗口交接 · useNavigation.ts 559](../../packages/spark-app/src/navigation/useNavigation.ts#L559)、[应用壳 · native-page-runtime-session.ts 161](../../packages/spark-app/src/router/native-page-runtime-session.ts#L161)、[本人子功能 · navigation-authorization-wire.ts 227](../../src/platform-adapters/resources/shared/navigation-authorization-wire.ts#L227)、[授权视图 · navigation-authorization-resource.ts 47](../../src/platform-adapters/resources/shared/navigation-authorization-resource.ts#L47)、[正式引用 · design-entry.ts 32](../../src/platform-adapters/resources/structured-config/data-code/design-entry.ts#L32)、[编码目录 · data-code-list-page.vue 127](../../src/views/features/data-platform/structured-config/data-code/ui/data-code-list-page.vue#L127)、[保存回传 · data-code-editor-page.vue 221](../../src/views/features/data-platform/structured-config/data-code/ui/data-code-editor-page.vue#L221) | 验证复用 | 本地已验编码目录与设计页。两名用户均只读核到嵌入，未验实服弹窗、真实编码保存或跨页联合签收。其他内部引用须逐个核对。 | 按原受理节点查实际发布版本，新开独立实例核回传对象及未授权请求数。<br>验证用例　[主项目开页](../../tests/runtime/auth-nav/navigation/navigation-entry-identity.test.ts#L246)、[文件读后复核](../../tests/runtime/page-delivery/publication/lowcode-page-publication.test.ts#L843)、[独立调用](../../packages/spark-app/src/tests/native-page-runtime-session.test.ts#L19)、[入口撤权](../../tests/runtime/auth-nav/navigation/navigation-entry-identity.test.ts#L91)、[取消与回传](../../tests/runtime/page/structured-config/data-code/data-code-list.test.ts#L92) |
| [01-01-03-02-04](#01-01-03-02-04) 刷新与退出 | 守卫捕获认证有效性，运行池可销毁旧实例。[project-navigation-guard.ts 270](../../src/services/project/navigation/project-navigation-guard.ts#L270)、[page-runtime-pool.ts 902](../../packages/spark-app/src/router/page-runtime-pool.ts#L902) | 验证复用 | 退出、切企与旧授权迟到需要同组复测 | 切换主体后再返回旧结果，检查旧菜单、路由和实例均未重现 |

2026-12-29 [第 1344 批](../data-space-retirement-ledger.md#appworks-navigation-1344)（01-01-03-02-03，主仓 main，合并验收通过）。工作包 01、02、08。应用壳按原调用交付编码设计。本人菜单、子功能、父子节点、页面及场景各自核对。嵌入、弹窗均验取消、重开、撤权和确认回传。实服两个账号只读核到嵌入，真实保存与联合签收另验。

2026-12-28 [第 1313 批](../data-space-retirement-ledger.md#appworks-navigation-mode-1313)（01-01-03-02-03，新窗口本地已验）。工作包 01、02 一个合并批。补齐本人树形菜单与两处原节点查询的 NavigationType。蓝图包区分未配置与嵌入，应用壳点击时核原节点并按登记路由开新窗口。核原生与配置页、首页、重开、迟到结果与撤权。两包 602 项、跨层 166 项、根全量 958 文件 21,350 项通过。弹窗与嵌入仍须按发起关系核目标。未操作实服。

2026-12-26 公共包连续落地（01-01-03-02，本地已验）。应用壳页面服务改由 `buildPageService(router)` 装配，不再挂载 spark-app 的对话框/选择器宿主。原生系统页 [showDialog](../../tests/runtime/page/runtime/system-page-identity-tabs.test.ts#L236) 打开标准消息框。本轮不跑会 `listen` 的全量测试；定向与跨层、`pnpm run verify` 通过。未接实服回执。

2026-12-23 [第 1299 批](../data-space-retirement-ledger.md#appworks-navigation-scope-1299)（01-01-03-02-02／03，本地已验）。宿主使用 GetNavigationMenus 的 SysId、pid、status。核对应用、左右栏父键和维护分组，首页、直链、配置页及原生计划共用判断。父键或状态在文件加载中改变，停止交付原发布证明。恢复后可重新进入。28 项定向、3 项应用壳与 8 项入口交接、991 项宿主回归通过，范围有重合。正式版本与个人授权下的不同打开方式仍待验。

2026-12-21 [第 1253 批](../data-space-retirement-ledger.md#appworks-system-page-switch-1253)（01-01-03-02-04，本地已验）。[系统页解析器](../../packages/spark-app/src/router/system-page-identity/system-page-identity-resolver.ts#L181)在旧页释放时开始显示切换提示，新入口登记后仍等本次路由确认。遇[迟到取消](../../packages/spark-app/src/tests/router/system-page-switch.test.ts#L61)保留新导航提示，终止后不恢复旧实例。[企业落点](../../tests/runtime/auth-nav/navigation/enterprise-default-commit.ts#L39)在末次核对完成后才挂载。Edge 从本人应用目录进入获准节点，出现 1 次切换提示，未出现身份错误。企业正式默认应用仍待有效样本。

2026-12-20 [第 1247 批](../data-space-retirement-ledger.md#appworks-capabilities-1247)（01-01-03-02-04）。系统页池与 29 处原生页面按相同合同截取路由值。重复查询参数和空值保留，参数数组彼此隔离。入口核验、路由记录和租户范围仍由应用壳与宿主处理。

2026-12-22 [第 1283 批](../data-space-retirement-ledger.md#appworks-delivery-1283)（本地复核）。直达 03 保留部分接通。核导航、撤权、切域后重开。弹窗与嵌入须由平台返回本人、发起节点和目标引用的适用结果。

2026-12-22 [第 1285 批](../data-space-retirement-ledger.md#appworks-integration-1285)（03，本地复核）。补回导航目录声明，核功能许可粒度。既有守卫保留，目录不能代替打开方式的授权。
2026-12-22 [第 1284 批](../data-space-retirement-ledger.md#appworks-connections-1284)（03，本地复核，合并回归通过）。导航直达与运行池沿用原验证。弹窗、嵌入缺发起人与原引用的联合结果，不借导航扩大访问。

## 验收标准

2026-12-27 [第 1311 批](../data-space-retirement-ledger.md#appworks-handoff-1311)（主仓 main，合并验收通过）。本人授权菜单能核当前入口，未找到将本次发起节点、目标和打开方式关联的正式记录。

2026-12-27 [第 1310 批](../data-space-retirement-ledger.md#appworks-handoff-1310)（主仓 main，合并验收通过）。本人入口、打开方式和发布版本进入同一核对路径。弹窗及嵌入仍需发起节点和实际调用关系。

2026-12-27 [第 1309 批](../data-space-retirement-ledger.md#appworks-handoff-1309)（主仓 main，四包 54 项、五组跨层、全仓门禁及根测试 21,272 项通过）。当前菜单与子功能许可无法核发起节点和目标引用。须补弹窗、嵌入原调用及撤权输入，保留直接与隐藏入口守卫。

2026-12-27 [第 1308 批](../data-space-retirement-ledger.md#appworks-handoff-1308)（主仓 main，七组跨层通过，根全量一项超时后原文件 48 项复验通过）。按计划文件名核原 20 项，限一个合并批。03 打开方式已复查。逐项列明实际接收路径和未核条件。

2026-12-27 [第 1307 批](../data-space-retirement-ledger.md#appworks-handoff-1307)（主仓 main，本地合并验收通过，实服另验）。按计划文件名核原 22 项，限一个合并批。03 打开方式已复查。逐项列明实际接收路径和未核条件。

2026-12-27 [第 1306 批](../data-space-retirement-ledger.md#appworks-handoff-1306)（主仓 main，原编号合并验收通过）。按计划文件名核余下 22 项，限一个合并批。03 打开方式已复查。逐项列明实际接收路径和未核条件。

2026-12-27 [第 1304 批](../data-space-retirement-ledger.md#appworks-scope-1304)（主仓 main，本地合并验收通过）。按计划文件名核原 23 项，限一个合并批。03 入口复查已接。逐项列明实际接收路径和未核条件。

2026-12-27 [第 1303 批](../data-space-retirement-ledger.md#appworks-business-file-1303)。[应用壳](../../packages/spark-app/src/router/page-runtime-pool.ts#L817)为已核发布规则的主场景提供命令宿主，保留原专属入口。会话、导航、规则和实例失效后不可沿用原调用。此项不授予任何业务权限。

2026-12-25 只读实服回读（01-01-03-02）。当前登录人进入配置应用后，`GetNavigationMenus` 返回 TopMenus 14、LeftMenus 33、RightMenus 0、Relations 1。带与不带 `X-AppId` 均 Code 200。未写业务数据。直链、撤权与弹窗入口仍待验。

2026-12-22 [第 1282 批](../data-space-retirement-ledger.md#appworks-contracts-1282)（本地已验）。03。发布页在应用投影缺失或根应用错误时拒绝进入，投影恢复不重新启用旧实例。未改变设计态调用。仍缺弹窗及嵌入的本人授权结果。

2026-12-19 第 1218 批（01-01-03-02-02、01-01-03-02-03，实服只读烟测）。原应用 94 个蓝图节点中，个人菜单含子项共 61 个不同节点，全部能按键对上。其中 48 项的非空目标及场景与蓝图一致。手动进入后落在数据编码，转到[数据空间管理](../../src/views/features/data-platform/data-set-management/ui/data-set-list-page.vue#L21)并刷新，应用键保持一致。[工单候选](03-05-04-work-order.md#验收标准)只命中无目标节点，按[首页选择规则](../../src/platform-adapters/application-access/lowcode-navigation.ts#L515)进入项目蓝图。正式部署直链、逐页打开及撤权待验。

2026-12-20 第 1240 批（01-01-03-02-02，工作包 01、02，本地已验）。[应用壳](../../packages/spark-app/src/navigation/useNavigation.ts#L257)按正式根与任务组保留顶部、侧栏和同级入口，[宿主菜单](../../tests/runtime/auth-nav/navigation/blueprint-maintenance-routes.test.ts#L44)按可见顺序分组。明确隐藏的子项退出菜单和首页候选，原直达条件不变。Edge 核顶部、左侧、跟随父项、混排及组外返回。见[本批记录](../data-space-retirement-ledger.md#appworks-blueprint-layout-1240)。

2026-12-20 第 1239 批（01-01-03-02-02，工作包 01，本地已验）。[配置页活动路径](../../packages/spark-app/src/navigation/useNavigation.ts#L219)按当前应用、蓝图节点和登记工具匹配。带场景参数的工单直链和菜单都能显示任务分组和侧栏，同名页只高亮本项，后退恢复原模块选择。[包内验证](../../packages/spark-app/src/tests/use-navigation-actions.test.ts#L47)覆盖路径同名、切域、禁用、改绑及末尾斜杠，[蓝图到面包屑](../../tests/runtime/auth-nav/navigation/blueprint-maintenance-routes.test.ts#L109)覆盖投影、菜单切换与移除。实服边界见[本批记录](../data-space-retirement-ledger.md#appworks-config-navigation-1239)。

2026-12-16 第 732 批（01-01-03-02-04，本地反向审核）。[刷新与退出联验](../../tests/runtime/auth-nav/navigation/navigation-refresh-lifecycle.test.ts#L16)先打开工单并加载 WORK 数据集，挂起旧导航刷新，再分别切企业、同企业换人或退出。新范围提交时旧调用和数据集已销毁。旧导航随后返回，菜单仍属于新范围，原路由和迟到路由都不存在，原实例按 ID 不可取。换人或换企业后同址重开取得新实例及可用数据集，退出只留登录路由且不再读取应用菜单。范围由夹具注入，未核实服会话。

[蓝图读写](../../packages/spark-project-model/src/io/project-blueprint-record-codec.ts#L49)区分未设置与嵌入。菜单点击只按适用方式进入独立页面。[流程页专用嵌入](04-02-bindings.md#验收标准)仅覆盖该宿主，不能作为通用弹窗或嵌入的调用证明。

按[入口合同](../../docs/architecture/appworks-project-planning/host-contract-and-data-transfer.md)恢复时，由平台服务方给出当前人、企业、应用绑定下发起节点与目标页面正式引用、允许的调用方式、版本及失效结果的合同和脱敏样本。宿主按当前调用重核，不能由打开方式推导许可，也不能用菜单隐藏判定内部引用失效。缺结果时不建立目标业务调用。

2026-12-16 第 730 批（01-01-03-02-02，本地反向审核）。[同名工单任务](../../tests/runtime/auth-nav/navigation/blueprint-maintenance-routes.test.ts#L179)在同一路由器依次装配获准、撤权和恢复三次投影。当前应用同组只出现获准节点，隐藏、同名未获准、跨应用同键和外应用独有节点均不能增加入口。撤权后原任务路由消失，首页转到仍获准的 READY；恢复后 ORDER 重新成为首页且只有一条对应路由。授权结果使用夹具，未证明实服授权变更。

2026-12-16 第 729 批（01-01-03-02-01，本地反向审核）。[工作区不匹配](../../src/App.vue#L311)时只提供一个恢复入口，[点击时重核](../../src/App.vue#L336)登录与当前应用，分别返回登录页、应用目录或当前应用根路径。禁止将原任务路径、参数或片段拼入其他应用。[路径反例](../../tests/app/services/project/application-switch.test.ts#L513)和[提示后切域](../../tests/app/services/project/application-switch.test.ts#L532)核对实际路由替换目标。个人平台入口仍待正式合同和实服验证。

2026-12-15 第 439 批（企业接入、01-01-03-02-04，本地验证）。[页面入口](../../packages/spark-app/src/router/dynamic.ts#L276-L292)和[实例查找](../../packages/spark-app/src/router/dynamic.ts#L324-L326)复核已提交导航所属范围。换会话且导航尚未刷新时，旧实例不可按 ID 找回，缓存名单为空，旧加载不得读取工具或装配场景。[同应用同节点同场景](../../tests/runtime/auth-nav/navigation/dynamic-router-platform-pages.test.ts#L506-L531)刷新后释放旧实例，新会话可独立打开。未验实服。

2026-12-14 第 257 批（01-01-03-02-04，本地与单企业浏览器验证）。[应用目录](../../src/views/app/AppList.vue#L216)停用时释放旧查询及订阅，重返时重新读取目录与当前应用。[缓存切换反例](../../tests/app/views/app/app-list-dataview.test.ts#L203)验证原选择失效、旧错误不再显示、当前应用不再提供进入按钮。浏览器另验登录与刷新后均有实际列表内容，退出回公共首页。多标签换应用由本地夹具覆盖。

2026-12-13 第八十批（1 批）顶部选择器只显示已生效的模块选择。导航守卫拒绝后原值和 URL 不变，同一选项可重试并在确认后生效。[组件与路由联测](../../tests/ui/component/host-layout-local-state.test.ts#L128)核实际显示文本、守卫调用及地址参数。

2026-12-13 第七十九批（1 批）模块选择须唯一匹配本次候选。加载中、失败、过期默认项、缺失或歧义标识均不得作为有效选择交给页面。[宿主验证](../../tests/runtime/auth-nav/navigation/navigation-platform-paths.test.ts#L171)核地址与手选，[选择器验证](../../tests/ui/component/host-layout-local-state.test.ts#L109)核文本键冲突后其余选项可用。

2026-12-13 第七十八批（1 批）模块参数跟随已确认的路由更新。核同页历史返回、显式清空、数值零、重复参数、锚点及取消切换。[宿主路由测试](../../tests/runtime/auth-nav/navigation/navigation-platform-paths.test.ts#L188)区分缺失回默认、显式空不选择、重复单值参数不拼接。

2026-12-13 第七十七批（1 批）导航实例、应用或导航树切换后，同名模块不得复用旧选择、候选和迟到结果。同一树内切页保留模块选择。[模块状态验证](../../packages/spark-app/src/tests/use-navigation-actions.test.ts)核对零值、换树、迟到与异常候选，[宿主验证](../../tests/runtime/auth-nav/navigation/navigation-platform-paths.test.ts)核对新实例及显式 URL 参数。

2026-12-13 第七十六批（1 批）维护组内子项不进入工具栏、用户菜单及活动路径，已取得的子项不能继续触发动作或跳转。恢复后复核同组入口。[动作和外链](../../packages/spark-app/src/tests/use-navigation-actions.test.ts)与[同路径活动项](../../tests/runtime/auth-nav/navigation/navigation-platform-paths.test.ts)分别验证。

2026-12-13 第七十五批（1 批）应用壳保留维护提示，禁用节点及禁用组内子项不得注册直链，独立启用的同级页面保持可达。[直链验证](../../tests/runtime/auth-nav/navigation/lowcode-runtime-navigation.test.ts#L1207)及[在途文件验证](../../tests/runtime/auth-nav/navigation/dynamic-router-platform-pages.test.ts#L594)覆盖维护页与维护父组，恢复后显式重载。

2026-12-13 第七十四批（1 批）同节点的普通路由、外链须匹配正式授权目标，路由同时核对主场景。授权不符时不进入菜单和业务首页。[目标匹配测试](../../tests/runtime/auth-nav/navigation/lowcode-runtime-navigation.test.ts#L1144)覆盖参数、主场景、外链和空目标，使用匹配授权作正对照。

2026-12-13 第七十三批（1 批）正式导航读取须区分缺失菜单集合与正常空集合。关系中的流程状态保留数值零，空白和非数值类型不得伪造有效状态。[导航响应反例](../../tests/runtime/auth-nav/navigation/navigation-authorization-wire.test.ts#L36)分别核顶部、左侧显式空数组与两者均缺失，实服空菜单格式待复核。

向 [页面绑定与动作](04-02-bindings.md#w-14) 交付 [导航和两类页面](../../docs/architecture/appworks-project-planning/project-governance-regression.md#a-10) 证据。同一任务先用菜单和收藏地址核本人节点，再用弹窗和嵌入核发起入口及原引用。分别撤销菜单入口、内部引用，未撤销的一侧按自身条件重核。四路均失效时均无目标业务请求，旧会话迟到不得恢复。恢复后分别记录配置页和 Vue 页的正式来源、版本、新实例和按原引用重查结果。

## 异常与恢复

入口查询失败显示待恢复，确认新会话后重新投影。无权时不得改走相邻节点。
