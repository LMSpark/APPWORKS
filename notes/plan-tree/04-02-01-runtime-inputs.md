# 04-02-01 运行输入与视图接收

[04-02 页面输入与视图绑定](04-02-bindings.md) · [策划 §6.2](../../docs/architecture/appworks-project-planning/appworks-platform-functional-requirements.md#62-功能清单)

## 目标与边界

让同一查询页在每次打开时只取得适用的参数和视图。节点声明来源，数据空间装配，页面按约定接收。

## 责任与前置

**页面编排负责人** 牵头。取得目标页面及版本、发起入口、运行企业、本人、场景与视图声明。引用有歧义时先退回蓝图或数据负责人。上游依据取自[03-03 蓝图节点与导航](03-03-blueprint.md)、[03-04 数据空间与来源绑定](03-04-resources.md)。

## 工作内容

| 编号 | 功能 | 输入 | 办理 | 输出与接收方 | 失败判定 |
| --- | --- | --- | --- | --- | --- |
| 04-02-01-01 <a id="04-02-01-01"></a> | 入口与实参核验 | 节点或发起页引用、模式、参数声明 | 核正式入口、页面版本和固定值。仅在缺失且允许缺省时取默认 | 页面收到已核参数，允许的空值、false、0 原样保留 | 改传更大范围在查询前拒绝，不能借参数变更企业 |
| 04-02-01-02 <a id="04-02-01-02"></a> | 场景和视图解析 | 工单场景、业务模型、列表或编辑视图 | 按声明和本次有效绑定装配视图，为表格与字段组件提供同一查询结果 | 页面按声明取本次视图，筛选、选择、编辑相互一致 | 禁止猜取首个同名视图。静态说明页零场景、零业务请求 |
| 04-02-01-03 <a id="04-02-01-03"></a> | 双企业对象引用 | 当前企业、正式资源、模型和原键 K | A、B 独立选择 K，分派页按引用核来源和执行范围后重查 | 接收人只见本人当前获准的目标与动作 | B 持 A 的引用时，进入目标查询前拒绝，不回落到 B 的同键 |
| 04-02-01-04 <a id="04-02-01-04"></a> | 缺失与释放 | 必需编辑视图、可选设备和调用状态 | 按依赖区分必需和可选项，退出时释放已装配视图与监听 | 缺可选设备只停设备区。缺编辑视图时若另有获准详情视图仍可读 | 必需装配失败释放本次资源。已派发操作不随页面释放而撤销 |

## 交付与接收

列表页按原范围、资源、模型和正式键输出引用。交[04-03 页面动作、回传与退出](04-03-actions.md)核查分派页的独立查询。由[03-05 应用交付与工单联验](03-05-release.md)核实双企业结果。

实现分工见[03-04-05 数据空间包](03-04-05-data-space.md)、[03-03-03 应用模型与调用包](03-03-03-application-model.md)、[04-01-03 页面交付包](04-01-03-page-delivery.md)。

本批交接：入口与实参核验继续由页面运行宿主接收声明、固定值、缺省值和实参快照；场景和视图解析由页面运行组件接收原始完整视图键，重复键在装配前拒绝，不再由入口去重掩盖输入错误。前者的正常零值、显式空值和拒绝覆盖证据见[参数校验回归](../../packages/spark-project-model/src/tests/page-runtime.test.ts#L602)，后者的实现与反例见[可选视图解析](../../src/views/features/shared/runtime/use-feature-page-runtime.ts#L179)和[重复视图反例](../../tests/runtime/data-space/formal-owner/data-space-detached-native-lifecycle.test.ts#L819)。正式页面版本、租户绑定、服务权限和业务回读仍交由后续发布及服务责任方核验。

原生页面第一轮查询只使用本次入口提供的范围。[公共参数](../../src/views/features/shared/runtime/use-feature-page-runtime.ts#L448)写入视图会通知同步监听器，派发前须再核原值。主视图和必需选项中任一失效就关闭本次入口，可选设备失效只停对应区块。[节点实参](../../src/views/features/shared/runtime/use-feature-page-runtime.ts#L414)必须是参与请求的可枚举值，不能以同值的取值函数替换，仍允许追加与原声明无关的筛选。

[主区及选项](../../tests/runtime/data-space/formal-owner/data-space-detached-native-lifecycle.test.ts#L751)覆盖换企业、隐藏参数、独立首读和追加正常筛选。[企业授权审核页](../../tests/runtime/application/enterprise-app-auth/enterprise-app-auth-entry.test.ts#L8)分别在审核表和企业信息表把原简称改成另一企业，两条路径均要求零读取、零保存且无决定入口。简称只限定本次查询，不能证明个人授权。

本次工作令交接：双企业对象引用由页面动作执行器接收事件行、宿主行和当前行的原来源证明，并交页面路由及数据空间按 B 的正式视图独立重查；缺失与释放由 PageRuntime 和原生会话接收必需场景释放、可选设备分区停用及页面切换后的迟到结果隔离。接收方为页面动作负责人、页面运行负责人和数据空间负责人；正式服务资源引用、企业授权、设备正式共享及业务回读仍待对应责任方提供证据。

本次原生页面的[准备函数](../../src/views/features/shared/runtime/use-feature-page-runtime.ts#L259)也要遵守区块边界。只要承担主视图或必需选项职责，声明值受损就拒绝整次装配。只被可选区引用的视图在准备时改掉固定值或删除零值，由原区块接收错误，不交给监听器，不发起该区查询。[独立首读和复合首读](../../tests/runtime/data-space/formal-owner/data-space-detached-native-lifecycle.test.ts#L459)均保留另一获准视图，重新装配才能重新接收失效区块。

## 验收标准

2026-12-24 公共包连续落地（04-02-01-04，本地验证）。[原生可选视图结果表](../../src/views/features/shared/runtime/use-feature-page-runtime.ts#L121)改为 `ReadonlyMap<DataViewKey, DataView | Error>`。裸模型名不能再作为结果键。[类型反例](../../tests/runtime/data-space/formal-owner/data-space-detached-native-lifecycle.test.ts#L815)改前编译失败，改后通过。定向 83 项与渠道页 46 项通过。根测试 `--maxWorkers=3` 953 文件 20,991 项通过。未验实服。

2026-12-18 第 1035 批（04-02-01，四项本地合并复验）。[页面声明](../../src/views/features/shared/runtime/use-feature-page-runtime.ts#L201)经[原生会话](../../packages/spark-app/src/router/native-page-runtime-session.ts#L55)把完整可选视图键交给[页面装配](../../packages/spark-project-model/src/page/runtime-page.ts#L420)。参数可省略与视图可缺失分别判断。未显式选为可选的目标仍须存在，节点固定值及类型仍逐项校验。

- [详情与编辑共用设备空间](../../tests/runtime/data-space/formal-owner/data-space-detached-native-lifecycle.test.ts#L185)。两种声明顺序下，缺少已声明可选的编辑视图只停编辑区。详情保留 active=false，只读一次，编辑键不进详情或主视图。
- [首次和延后装配](../../packages/spark-project-model/src/tests/page-runtime.test.ts#L834)。同名补建或替换不能沿用旧调用，新装配后才取得原声明输入。[同一目标改为必需](../../packages/spark-app/src/tests/native-page-runtime-session.test.ts#L291)不复用旧会话。
- [双企业同键工单](../../tests/runtime/data-space/formal-owner/data-space-source-identity.test.ts#L820)。A 的设备装配尚未结束时释放原页，再切 B 打开 K。B 缺设备编辑视图，设备详情仍保留自己的条件。A 迟到的数据集销毁，B 原详情与工单视图不变。两次工单查询分别属于 A、B，零保存。设备为本地数据集，企业切换由夹具驱动，未证明正式设备共享或目标端跨企业授权。

2026-12-18 第 1034 批（04-02-01-04，本地跨包验证）。[首次装配](../../packages/spark-project-model/src/page/runtime-page.ts#L345)按原场景 ID 收取数据集，全部必需场景、发布复核和输入检查通过后统一交付。[缺失、重载与退出](../../packages/spark-project-model/src/tests/page-runtime.test.ts#L765)立即回收已取得的未交付数据集，迟到结果只清理自身。发布复核仍在等待时关闭页面也释放已取得的资源。[原生切换目标](../../packages/spark-app/src/tests/native-page-runtime-session.test.ts#L267)无需等旧查询返回，新目标继续持有自己的主空间。[延后装配通知](../../packages/spark-project-model/src/tests/page-runtime.test.ts#L817)期间若前一监听器退出或重载，停止旧通知并拒绝交付已销毁的空间。缺编辑视图时可用详情仍按第 704 批独立读取。释放页面不撤销已发业务操作。

2026-12-18 第 1033 批（04-02-01-03，本地工单引用）。[动态路径](../../packages/spark-component/src/page/actions/action-executor.ts#L201)按事件首参、宿主显式行、当前行区分来源。确认前后核同一来源、对象和原查询字段。[空行](../../packages/spark-component/src/tests/runtime/action-confirmation.test.ts#L118)不能借当前选择取键。[同键 K](../../tests/runtime/data-space/formal-owner/data-space-source-identity.test.ts#L778)在 B 查询后切换企业或登录人、显式空行、撤回事件行、删除或清空宿主行时均零跳转、零目标查询。B 原行有效或起初无传行且当前行有效时，分别打开一次新页面并以 B 的范围重查，全程零保存。仅证明发起端和夹具重查，不凭 URL 的 K 认定企业归属。目标端正式资源引用与授权沿用第 411 批前置。

2026-12-18 第 1032 批（04-02-01-02，本地原生页）。[必需视图](../../src/views/features/shared/runtime/use-feature-page-runtime.ts#L249)按原场景、正式模型和视图键重新解析，逐个对照装配时的对象。复合入口在交付前核对，独立区块在各自首读返回时核对。[小程序账号关联](../../tests/runtime/application/mp-open/independent-feature-reads.test.ts#L612)替换已读安装申请或在读渠道部署后，撤下旧列表并提供重试，不刷新同名替代视图。[草稿及待核回执](../../tests/runtime/data-space/formal-owner/data-space-detached-native-lifecycle.test.ts#L530)由原实例保留，另一查询尚未结束也能拦住重装。解除保留条件后，重试取得新的视图。可选账号区仍独立处理。验证范围止于首读，未证明线上授权或跨企业业务回读。

2026-12-18 第 1031 批（04-02-01-01，本地原生入口）。[装配时](../../src/views/features/shared/runtime/use-feature-page-runtime.ts#L237)记录声明键是否存在及原值，延后场景在装配通知时固定本次视图。[交给界面前和首次派发前](../../src/views/features/shared/runtime/use-feature-page-runtime.ts#L284)逐项核对。[同一实例反例](../../tests/runtime/data-space/formal-owner/data-space-detached-native-lifecycle.test.ts#L459)覆盖主查询期间改 false、删 0、替换显式 null、混入页面专用参数。四种情况均不向同步监听器交付错误视图，只保留一次主查询。追加独立条件可读，交付瞬间改键则停止可选查询。[延后装配](../../tests/runtime/data-space/formal-owner/data-space-detached-native-lifecycle.test.ts#L250)将固定 0 改成 10，设备区报错且零读取，主区仍可用。节点正式持久化和企业启用另验。

2026-12-16 第 704 批（04-02-01-04，本地验证）。[设备详情与编辑](../../tests/runtime/data-space/formal-owner/data-space-detached-native-lifecycle.test.ts#L185)共用延后装配的设备空间。分别让详情、编辑排在前面，缺编辑视图时只给编辑区返回错误，主区保持就绪，详情按原参数读一次 D1。退出后主视图、设备视图和设备空间均释放，区块引用清空。若编辑是入口必需项，缺失则在首读前释放。若[延后空间的必需输入](../../packages/spark-project-model/src/tests/page-runtime.test.ts#L581)指向缺失视图，则释放该空间并保留主空间。未验证正式设备共享关系。

2026-12-16 第 703 批（04-02-01-03，本地验证）。[工单详情跳转](../../tests/runtime/data-space/formal-owner/data-space-source-identity.test.ts#L664)以两个独立页面查询相同键 K。B 已选 K 时分别传 A 原行和浅副本，均提示错误，路由与目标查询各零次。传 B 本次原行才跳转一次，路由夹具将路径中的 K 交给 B 新页面独立查询。全程零保存。这里验证声明式动作派发前的来源核对，单独的 URL 键不能证明资源归属。正式对象引用及目标端核验仍待第 411 批外部合同。

2026-12-16 第 702 批（04-02-01-02，本地验证）。[运行绑定](../../packages/spark-data/src/core/data-view-key.ts#L266)核对视图身份和存活状态。表内保留的已释放引用不能再交给组件。[成员与能力](../../packages/spark-data/src/tests/data-view/data-view-key.test.ts#L331)不返回旧行或旧来源，显式读取 Value 保持 DATA_VIEW_VALUE_SOURCE 错误，诊断报告不可用。[订单详情失效](../../tests/runtime/page/runtime/page-model-view-binding.test.ts#L428)后完整键、短键和旧格式均不回落到其他表或列表，依赖该视图的表单停止装载。原模型的列表和另一模型的详情仍可用。未验正式企业资源和授权。

2026-12-16 第 701 批（04-02-01-01，本地验证）。[页面专用声明](../../packages/spark-project-model/src/page/node-inputs.ts#L95)不允许宿主在同一次调用的场景共用条件或视图输入中再传同名参数。[可选值未传](../../packages/spark-project-model/src/tests/page-runtime.test.ts#L729)仍保留声明的用途。[配置页接收](../../tests/runtime/page/runtime/page-scenario-inputs.test.ts#L486)核固定参数冲突时零文件读取、零业务查询。独立输入时页面收到 expanded=false，详情视图收到 limit=0、formid=K 并按 K 查询一次。视图本身的默认条件保留。未验证正式节点持久化和双企业实际绑定。

2026-12-15 第 488 批（04-02-01-01、02、04，本地）。[原生宿主](../../src/views/features/shared/runtime/use-feature-page-runtime.ts#L190)在核对节点声明前复制本次共用字符串参数。宿主复用输入对象时，[主视图](../../tests/runtime/data-space/formal-owner/data-space-detached-native-lifecycle.test.ts#L127)仍按 ROW-1 首读，后加的页面专用参数不进查询；[延后设备视图](../../tests/runtime/data-space/formal-owner/data-space-detached-native-lifecycle.test.ts#L185)沿用与主视图相同的原条件。动态节点持久化和双企业正式引用另验。

2026-12-15 第 443 批（04-02-01-01、02，本地验证）。[流程入口映射](../../src/views/features/workflow/flow-runtime/flow-monitor-inputs.ts#L20-L28)将原路由合同解析的实例键及对应模型键或对象键交给监控主视图。[办理](../../src/views/features/workflow/flow-runtime/run-page/ui/flow-run-page.vue#L61)、[业务详情](../../src/views/features/workflow/flow-runtime/bus-detail/ui/bus-flow-detail-page.vue#L63)用实例条件，[运行详情](../../src/views/features/workflow/flow-runtime/detail/ui/flow-run-detail-page.vue#L77)用模型条件，状态字典独立首读。[实际挂载](../../tests/runtime/page/structured-config/workflow/flow-run-detail/bus-flow-detail-page-mount.test.ts#L250-L393)核对视图快照、首读与换实例。未验实服及动态蓝图持久化。

2026-12-15 第 442 批（04-02-01-01、02，本地验证）。[原生主视图首读](../../src/views/features/shared/runtime/use-feature-page-runtime.ts#L216-L226)在页面准备前后按节点声明核对字段存在性与查询值。改键、删键、嵌套修改或新增页面专用参数均终止装配，允许等值换序与追加独立条件。[原生宿主夹具](../../tests/runtime/data-space/formal-owner/data-space-detached-native-lifecycle.test.ts#L127-L175)核对失败零请求与合法首读。仍需核实业务入口如何从正式节点交接声明与实参。

2026-12-15 第 412 批（04-02-01-02、04，本地验证）。[原生功能页](../../src/views/features/shared/runtime/use-feature-page-runtime.ts#L179)将 optionalViews 显式声明的完整视图键按区块接收，仅供可选区块使用的空间按需装配。必需 optionViews 继续阻断不完整首读。[伙伴空间](../../tests/runtime/data-space/formal-owner/data-space-detached-native-lifecycle.test.ts#L179)覆盖成功只查一次、来源失败保留主视图、卸载后迟到销毁及必需项缺失释放。[渠道页](../../src/views/features/integration/mp-open/ui/channels-page.vue#L50)将独立账号区声明为可选，[页面挂载](../../tests/runtime/application/mp-open/independent-feature-reads.test.ts#L346)验证账号视图缺失时明确提示、运营号仍可查询。工单双企正式引用仍待 04-01-03-03 的外部依据。

2026-12-15 第 411 批（04-02-01-01、02，本地验证）。[原生宿主](../../src/views/features/shared/runtime/use-feature-page-runtime.ts#L191)接收宿主核定的节点声明与参数，禁止共有查询参数覆盖声明。[会话](../../packages/spark-app/src/router/native-page-runtime-session.ts#L132)复用前由 PageRuntime 校验实参并按页面、视图快照区分调用。[同键切换](../../packages/spark-app/src/tests/native-page-runtime-session.test.ts#L123)验证来源参数不同不复用、非法覆盖不破坏原实例。[Vue 首读](../../tests/runtime/data-space/formal-owner/data-space-detached-native-lifecycle.test.ts#L127)验证页面 false、命名视图键、地址同名值及冲突零请求。来源参数不证明正式绑定或授权。

2026-12-13 第一百零九批验证零场景配置页。配置节点无数据空间，个人授权同节点同工具且 FormKey 为空，调用不带场景和场景输入。[发布入口](../../src/platform-adapters/application-access/lowcode-navigation.ts#L150)须核对清单场景集合为空、call 明确 mainScenarioId 为 null、项目与节点及导航摘要一致。仍须读取正式授权、清单与工具文件。[导航至运行实例联测](../../tests/runtime/page-delivery/publication/lowcode-page-publication.test.ts#L707)验证第一、二版清单装载且场景加载零次，拒绝无证明、夹带场景和授权错配。第三版必须有 Dataset 原文，不用于静态页。测试采用本地服务替身。

2026-12-13 第一百零三批核[配置页脚本接收参数](../../packages/spark-component/src/page/context/buildPageContext.ts#L139)。`$page.inputs` 只读取本次调用的页面快照，路由同名值不覆盖，场景和视图条件不混入。[同页双节点脚本](../../tests/runtime/page/runtime/page-script-lifetime.test.ts#L128)分别读到待处理和全部模式，静态调用不加载场景，释放其一后旧脚本再次读取失败，另一调用保持有效。与[节点声明](03-03-03-02-node-invocation.md#验收标准)分层验证，未验正式业务节点发布。

按[双企业调用对照](../../docs/architecture/appworks-project-planning/host-contract-and-data-transfer.md#53-同一工单应用的双企业页面复核)分别保留节点、页面、参数、调用标识、绑定版本、数据宿主与目标。B 进入分派时重新查询，保存动作只消费分派编辑视图。A 独立重开仍须核验原状态。

2026-12-31 本批工程复验：入口与实参核验覆盖正常的 false、0、显式 null、默认值及固定值冲突，页面参数和查询视图均未在错误输入下装载；场景和视图解析覆盖正常命名视图、既有拒绝路径和新增重复可选视图反例，重复声明在首个场景读取前拒绝。未验范围为正式服务回执、企业启用和跨企业业务回读。

2027-01-01 本批工程验收：双企业对象引用、确认前后原行来源核对、同键跨企业拒绝、可选设备缺失分区停用、必需装配释放和切换后的迟到结果隔离均由五个直接消费者测试文件定向通过，共 436 项，退出 0。未验正式服务资源引用、企业授权、正式设备共享及跨企业业务回读。

## 异常与恢复

在打开期间改变入口或切企，停止旧显示和失效操作。数据方修复绑定后新开验证，旧结果不能进入新视图。已发事项在原范围核查，不自动重办。
