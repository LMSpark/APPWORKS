# 01-03-02 公共能力平台化

[01-03 公共开发能力与复用](01-03-shared-services.md) · [功能依据](../../docs/architecture/appworks-project-planning/requirements-traceability.md#f-01-03-02)

## 目标与边界

两个不同应用能独立采用、升级或停用同一正式能力。按可复用边界发布组件、数据处理、文件、流程、报表或 AI 能力。

## 责任与前置

**公共能力负责人** 牵头。有明确复用对象、能力维护方、兼容声明以及两个实际消费者。项目依赖与运行时按需装配分别核对。

## 工作内容

| 编号 | 功能 | 输入 | 办理 | 输出与接收方 | 失败判定 |
| --- | --- | --- | --- | --- | --- |
| 01-03-02-01 <a id="01-03-02-01"></a> | 界定复用范围 | 两个应用的相同诉求与特有规则 | 确定公共合同、应用参数和租户配置各自归属 | 包负责人接收公共能力建设要求 | 将标书规则内置为平台默认 |
| 01-03-02-02 <a id="01-03-02-02"></a> | 登记与发布 | 能力定义、依赖、兼容范围 | 公布正式版本、使用条件、失败语义和退出条件 | 目录按同一版本提供给人工和 AI | 目录可见即已安装 |
| 01-03-02-03 <a id="01-03-02-03"></a> | 逐应用采用 | 正式引用、应用需求、企业启用范围 | 各自选版和配置，验证实际装载和业务消费 | 两个应用各有独立来源和使用证据 | 同一应用的两家企业代替两个应用 |
| 01-03-02-04 <a id="01-03-02-04"></a> | 变更与退役 | 旧版本、已有消费者和在途引用 | 核影响范围，分别升级、保留或退出，核历史读取 | 维护方取得逐项采用与退役结论 | 未核引用即删除能力 |

## 交付与接收

实现分工见[03-04-03 基础类型与结果约定包](03-04-03-foundation.md)、[03-04-04 结构化数据包](03-04-04-structured-data.md)、[05-01-03 标准组件包](05-01-03-standard-components.md)、[04-01-03 页面交付包](04-01-03-page-delivery.md)、[03-02-04 应用设计工作台包](03-02-04-design-workbench.md)、[01-01-05 平台组合宿主项目](01-01-05-platform-host.md)。[05-01 组件能力与实例隔离](05-01-catalog.md)按实际范围独立复验。对应依据和缺口见[上级需求与源码覆盖](01-03-shared-services.md#需求与源码覆盖)。

若应用选用了[03-06 数据、查询与文件选配](03-06-data-options.md)、[03-07 批量、流程与外部能力选配](03-07-business-options.md)中的公共能力，先逐项确认实际选用版本，再按同样方式核对消费者。未选能力不构成启用前置。

2026-12-31 本轮公共能力复用范围与登记发布交接。标准组件版本预检已按服务端候选选择器的真实装配条件，将非关闭搜索且筛选字段非空时实际投影的 `r-filter` 纳入同一登记合同；业务参数、候选视图和租户配置仍归调用方。人工页面发布、人工智能页面设计保存及组件包登记的正式定向回归均通过，包负责人接收公共能力建设要求和同一版本目录。[本批工程回执](../data-space-retirement-ledger.md#appworks-capability-adoption-20261231-252)

发布方和采用方仍需分别提供正式发布引用、宿主实际装载版本、两个应用的采用记录及部署对应实现；这些是正式发布和实际采用的外部核验，不由本地组件预检推断。

补齐实际选择器的人工发布与人工智能保存用例。八项定向隔离试验在改前四项失败，修正后全部通过。以下为补齐前的验证范围：组件包反例入口 41 项、人工发布和人工智能页面设计保存宿主入口合计 394 项、组件包类型检查及改动文件静态检查均通过。人工发布和人工智能保存均由同一版本预检接收，组件包负责人可接收本地工程结果；正式发布引用、宿主装载版本、两个应用采用记录和部署对应实现仍由发布方与采用方提供后核验。

## 验收标准

2026-12-21 [第 1258 批](../data-space-retirement-ledger.md#appworks-package-consumers-1258)（01-03-02-04，产品 `59d631b2c`）。升级前从[逐包表](../data-space-retirement-ledger.md#appworks-package-function-review)区分类型、值引用与本版输出。只引类型的消费者仍要验证声明兼容性。主项目保留的值引用覆盖 15 个包，含独立 Worker。开发专用、未接正式入口和运行时注入分开核对。不同应用如何选用与撤下仍由各自正式发布及启用记录证明。

2026-12-20 第 1242 批（01-03-02-01，本地已验）。复用[数据包的回执核对](03-04-05-02-data-execution.md#验收标准)。主项目八处和标准组件两处不再分别判定通用分项能否通过，保留原提交的业务条件。蓝图核新增与更新，文件删除核唯一删除，输入参数在原次核验时允许零写入。异常不得触发完成回调。[本批证据](../data-space-retirement-ledger.md#appworks-view-receipt-1242)包括改动位置、反例、独立重开和公开模型对比。

2026-12-20 第 1241 批（01-03-02-01，本地核对）。按[业务变化与验收反例](../../docs/architecture/appworks-project-planning/platform-capability-projects.md#2-从业务需求确定包的边界)核对 19 个包项目。公共规则由包统一处理，应用保留业务条件。以 [数据空间包的保存核验](03-04-05-02-data-execution.md#验收标准)为例，企业三入口复用同一判断。另核两应用独立选版仍按第 1117 批取证。主项目减负要列出收回的判断、实际接收方及受影响版本，核原次写入和故障范围。见[本批证据](../data-space-retirement-ledger.md#appworks-save-actions-1241)。

2026-12-18 第 1117 批（01-03-02-02～04，本地合并回归）。第 1112～1116 批核宿主登记、AI 和人工采纳、并存选版、撤版及影响清单。[公开 Vue 消费者](../../tests/ui/component/sparknode-runtime-contract.test.ts#L130)按实际登记调用校验重名、导出身份和版本，另核空白隔离宿主逐项一致，内部字段宿主仍有登记。[实施台账](../data-space-retirement-ledger.md#g2-本地工作令队列)记录根 19304 项和 7 包 3235 项通过。正式采用仍由发布方提供两个应用的正式发布引用、宿主实际装载版本及企业采用记录，独立重开对照实际消费、保留与撤下结果。

2026-12-18 第 1116 批（01-03-02-04，本地验证）。[消费者检查](../../scripts/component-consumers.ts#L213)新增 --retire-version，按原配置逐处区分命中、其他版本、未锁和声明无效。[文件清单](../../scripts/component-consumers.ts#L186)与[双应用对照](../../tests/scripts/component-consumers.test.ts#L111)保留原引用位置及 Vue 待核入口。[工具栏与筛选区](../../tests/scripts/component-consumers.test.ts#L342)对照宿主单版撤下，原版仍可用。仓内 46 份 rule.json 中 r-table 涉及 28 份 56 处，均未锁版。发布方应按默认与并存登记、实际发布引用、在途调用逐项复核，未锁版不能签为零影响。

2026-12-18 第 1115 批（01-03-02-02～04，本地验证）。[宿主](../../packages/spark-component/src/core/system/registry.ts#L104)显式登记默认和并存版本，普通覆盖不留旧版。原节点按 requiredComponentVersion 供[候选与发布](../../packages/spark-component/src/components/component-version.ts#L77)和[渲染](../../packages/spark-component/src/components/SparkComponentRenderer.vue#L556)精确选版。直接投影的列组只核默认实现。[登记](../../packages/spark-component/src/tests/capability/vue-plugin.test.ts#L184)核冲突、撤下及恢复。[工单和标包](../../tests/ui/renderer/data-table/table-application-adoption.test.ts#L277)在同一 Vue 宿主先用旧版，工单独立重开新版搜索并按键查详情，撤下新版后工单新实例拒绝降级，标包原表未重挂且仍读本应用详情。[AI 决定](../../tests/app/dev/dev-state-page-file-closed-loop.batch.test.ts#L711)和[发布](../../tests/app/dev/page-publication-component-contracts.ts#L334)核并存版本撤下时不采纳、不切指针。版本由测试宿主显式装入，仍需发布方提供两应用正式引用、企业采用记录及部署对应实现，再核实际装载、权限、源数据和撤版影响。

2026-12-18 第 1114 批（01-03-02-02～04，本地验证）。[组件登记](../../packages/spark-component/src/core/system/registry.ts#L68)写入前拒绝空值、非对象和数组，保留原字符串与函数约束。[登记与版本复核](../../packages/spark-component/src/tests/capability/vue-plugin.test.ts#L170)覆盖首次登记与替换，失败不占用名称、不覆盖旧实现，候选无法以无效实现采用新版。对象的具体渲染行为仍须逐消费者验证。

2026-12-18 第 1113 批（01-03-02-02～03，本地验证）。[工作台](../../src/views/features/application/application-function-management/ui/blueprint-state/dev-state-ai-workflows.ts#L119)取得当前宿主登记表，[生成](../../src/services/page-design/page-design-ai-runner.ts#L333)、自动保存前和[人工决定](../../src/views/features/application/application-function-management/ui/blueprint-state/dev-state-ai-workflows.ts#L500)沿原引用[核对候选](../../src/services/page-design/page-tool-call.ts#L113)。[采纳用例](../../tests/app/dev/dev-state-page-file-closed-loop.batch.test.ts#L711)覆盖本地版本、外部同名、缺失、撤销恢复和修改。[自动交付](../../tests/app/services/page-design-ai-runner.test.ts#L814)核保存前撤销时零派发。仍需核同一 Vue 宿主内不同应用的正式选版、发布和实际采用。

2026-12-18 第 1112 批（01-03-02-02～04，本地验证）。[应用壳](../../packages/spark-app/src/app/start.ts#L276)允许传入 Vue 宿主登记表。[内置组件](../../packages/spark-component/src/components/register-renderers.ts#L247)、[扫描组件](../../tools/vite-plugin-spark-components.ts#L420)及[主入口扩展](../../src/main.ts#L420)使用该宿主安装的登记表。内置和扫描保留宿主预选实现，显式宿主未安装插件时拒绝借用全局登记，无参注册仍可用。[两宿主启动](../../tests/ui/renderer/data-table/table-application-adoption.test.ts#L251)分别渲染预选实现，表格升级复用宿主内置字段。[扫描验证](../../tests/app/config/spark-components-loading.test.ts#L213)覆盖同步和异步组件。仍需核同一宿主内按正式应用身份选版、AI 候选与发布登记一致、实际企业授权及正式分发。

2026-12-16 第 760 批（01-03-02-04）。[脚本节点扫描](../../scripts/lib/component-source-references.ts#L258)按声明的容器类型核对隐式筛选区和工具栏，覆盖行操作及 JSON 行工具栏。展开、整组属性和动态键列待核，仅报告位置与区域名。[TS 与 Vue 脚本反例](../../tests/scripts/component-consumers.test.ts#L315)同时排除普通对象及无关属性。退役复扫 1069 份源码，r-filter 涉及 15 份配置，40 份源码动态待核、23 个登记入口待核。r-toolbar 对应 34、62、26。两次均退出 2，禁止据此认定可删除。动态总数包含其他未解析选择，实际挂载、线上版本和历史引用仍须逐应用确认。

2026-12-16 第 759 批（01-03-02-03）。[两应用分别重开](../../tests/ui/renderer/data-table/table-application-adoption.test.ts#L209)时，初版直接登记标准表格，新版测试组件在相同表格上启用状态字段当前页搜索。仅重开工单后，搜索工单 N 不增加请求，点击结果仅查工单详情。原标包页仍无搜索框，保留两行与当前 K，点击 N 仍可办理详情查询。标包随后独立重开，搜索并点击 K，工单仍选中 N。逐页核列表、详情请求次数及应用头。使用本地独立登记和模拟查询，未证明正式构建分发、企业选版授权和实服采用。

2026-12-16 第 758 批（01-03-02-02）。表格声明无子字段的手动筛选区时，仍依赖宿主登记的 r-filter。[设计发布](../../tests/app/dev/page-publication-component-contracts.ts#L249)和[表格运行](../../tests/ui/renderer/data-table/renderer-table-filter.test.ts#L185)均登记版本 1。要求版本 2 时，工具和场景快照、工作副本、发布指针均无新增写入，运行时列表首读两行，筛选器未挂载。要求版本 1 时，发布指针切换一次并回读，编辑条件不请求，点击搜索后新增一次查询并仅返回匹配行。两处独立构造同一筛选配置，未验证跨环境分发和正式目录同步。

2026-12-16 第 757 批（01-03-02-01）。表格包负责按本次视图渲染、选行和派发。应用指定视图、业务键和详情过滤，企业会话由宿主提供，字段显示取当次查询结果。[四页交叉验证](../../tests/ui/renderer/data-table/table-application-adoption.test.ts#L175)让甲乙两个模拟会话各开工单和标包，刻意共用场景、模型、视图、行键与组件版本。甲工单和乙标包隐藏内部字段，另两页可见。甲标包重新查询改为隐藏后，仅该页增加一次请求，乙工单仍显示内部字段，四页各保留原详情。列表和详情均核应用请求头。独立模拟服务未验证正式企业配置装载、真实会话隔离及正式版本分发。

工单 X 和标书 Y 分别按自己的视图使用同一表格。升级 X，保持 Y 原版本。分别重开两页验证选择、权限和下游，随后再核 Y 的采用决定。

2026-12-15 第 541 批（01-03-02-04，本地）。[表格卸载](../../packages/spark-component/src/components/containers/data-views/RendererTable/RendererTable.vue#L533)使原渲染代次失效，覆盖在途事件和卸载后才到达的旧选行回调。[双表复核](../../tests/ui/renderer/data-table/renderer-table-auto-columns.test.ts#L469)在两个独立页面运行时使用相同键。第一个表格重挂后，原点击回调不得派发或切行，新点击派发一次，第二个表格保持自己的选中对象。两页使用同一构建和模拟查询。仍需按两个应用的正式登记分别核版本、字段许可与详情接收。

2026-12-15 第 542 批（01-03-02-03、04，本地）。[两个独立登记](../../tests/ui/renderer/data-table/table-application-adoption.test.ts#L114)按双方初版、仅工单改版、标包随后采用三种组合逐轮释放重开。两个页面分别装配 Ticket.queue 和 Task.tasks，经配置渲染同一 r-table。两边使用相同键值，工单隐藏内部字段，标包展示。点击第二行后按 ticketId 或 packageRef 过滤各自的 detail 视图，列表和详情请求均核 X-AppId，另一页不跟随切行。标包要求旧版而登记新版时，已有列表首读，表格不挂载，详情零请求。使用同一构建模拟版本登记及服务响应，未证明正式版本分发、不同构建的选择行为差异或两应用实服采用。

2026-12-15 第 543 批（01-03-02-02、03，本地）。[设计器发布](../../src/views/features/application/application-function-management/ui/page-design/use-page-design.ts#L575)与[配置渲染](../../packages/spark-component/src/components/SparkComponentRenderer.vue#L541)均按所在宿主注入的登记检查组件版本。[四项对照](../../tests/app/dev/page-publication-component-contracts.ts#L85)核全局登记冲突时只认宿主。宿主未注入或版本不匹配时锁版节点零写入，快照确认后撤销登记则保留已确认快照、停止切换指针。设计宿主与目标运行宿主仍须分别核实际装载版本。

2026-12-15 第 544 批（01-03-02-03，本地）。[表格左侧](../../packages/spark-component/src/components/containers/data-views/RendererTable/RendererTable.vue#L81)及[右侧](../../packages/spark-component/src/components/containers/data-views/RendererTable/RendererTable.vue#L126)行操作向行上下文传递原节点，由渲染器先核版本、再解析业务属性。[行键与版本相同](../../tests/ui/renderer/data-table/table-application-adoption.test.ts#L96)时，行键占位符不能替代显式版本要求。两行均提示不匹配，合法按钮按各自行键显示，点击第二行仅派发一次。

2026-12-15 第 545 批（01-03-02-02、04，本地）。[发布预检](../../packages/spark-component/src/components/component-version.ts#L35)按容器实际使用的 r-toolbar 核平铺区域自身版本。[登记对照](../../packages/spark-component/src/tests/capability/vue-plugin.test.ts#L91)覆盖十种工具栏宿主及表格、列表、树的项操作，含仅尾区有节点、空区、无关业务属性及登记撤销。[发布](../../tests/app/dev/page-publication-component-contracts.ts#L137)不匹配时零写入，[表格运行](../../tests/ui/renderer/data-table/table-application-adoption.test.ts#L163)分别核可见和阻断。停用前还须核[消费者清单](../../scripts/component-consumers.ts#L42)能否定位没有显式 type 的区域。

2026-12-15 第 546 批（01-03-02-04，本地）。[消费者清单](../../scripts/component-consumers.ts#L43)与发布共用[工具栏识别规则](../../packages/spark-component/src/runtime/toolbar-projection.ts#L20)。[双应用样本](../../tests/scripts/component-consumers.test.ts#L219)核平铺版本冲突、匹配、未锁版本、尾区、重复声明及停用。仓内 r-toolbar 从 17 份配置 36 处增至 34 份配置 62 处，新增表格项操作 23 处、表格工具栏 2 处、列表工具栏 1 处。按文件和 JSON Pointer 独立对账均唯一。停用涉及全部 62 处，对 0.4.5 均未锁版。以上只含源码配置，需另核实际发布与采用。

2026-12-15 第 547 批（01-03-02-04，本地）。[Vue 区域绑定](../../scripts/lib/component-source-references.ts#L162)按导入来源及宿主合同定位，[样本](../../tests/scripts/component-consumers.test.ts#L247)核别名、命名空间、解构、同名外部组件、整组绑定及渲染函数。逐处对照 55 个显式工具栏和操作区绑定，53 个标为动态待核，另两个为设计对话框转发，内部表格已列待核。r-toolbar 停用检查的直接源码候选仍为 4 份，全部动态待核从 19 份源码、10 个登记入口增到 62 份源码、26 个入口。需按实际版本、区域内容和运行模式查是否挂载，与配置页 62 处引用分开统计。

2026-12-15 第 548 批（01-03-02-02、03、04，本地）。[JSON 数组行工具栏](../../packages/spark-component/src/components/fields/data-components/text/FieldJson/JsonArrayRows.vue#L17)按宿主登记渲染。[发布预检](../../tests/app/dev/page-publication-component-contracts.ts#L137)对不兼容工具栏零写入，[消费者清单](../../tests/scripts/component-consumers.test.ts#L284)区分 rows、form 和 tree，[运行](../../tests/ui/field/text/field-json-rows.test.ts#L399)检查兼容、未锁版和不兼容三种情况。阻断附加按钮时仍可新增并取消数组行，原字段不产生更改。

## 异常与恢复

缺少第二个应用只能登记单应用结果。版本不兼容时保留原引用，影响清单内逐消费者恢复。
