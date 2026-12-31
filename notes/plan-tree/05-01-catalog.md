# 05-01 组件能力与实例隔离

[00 多企业在线应用开发与运维](00-appworks-plan.md) › [05 标准组件](05-component.md) · [策划 §7.2](../../docs/architecture/appworks-project-planning/appworks-platform-functional-requirements.md#72-功能清单)

## 目标与边界

同一组件定义可跨页复用，每次打开各自维护实例和状态。平台维护定义，页面拥有本次实例。相同定义不共享各自的业务权限。

## 责任与前置

**标准组件维护人** 牵头。对照两张页面的需要，明确组件属性、字段类型、事件、动作、版本和不支持的组合。

上游依据取自[01-03 公共开发能力与复用](01-03-shared-services.md)。交付时点见[应用建设](../../docs/architecture/appworks-project-planning/requirements-traceability.md#i-03)、[能力选配与复用](../../docs/architecture/appworks-project-planning/requirements-traceability.md#i-07)。

适用条件见[设计发布及跨使用范围启用](../../docs/architecture/appworks-project-planning/project-governance-contracts.md#c-08)、[真实查询、字段与动作、条件执行](../../docs/architecture/appworks-project-planning/project-governance-contracts.md#c-09)、[按需正式能力的接口与范围](../../docs/architecture/appworks-project-planning/project-governance-contracts.md#c-11)。

## 工作内容

| 编号 | 功能 | 输入 | 办理 | 输出与接收方 | 失败判定 |
| --- | --- | --- | --- | --- | --- |
| [05-01-01](../../docs/architecture/appworks-project-planning/requirements-traceability.md#f-05-01-01) <a id="05-01-01"></a> | 组件能力管理 | 属性、事件、动作和版本说明 | 维护可选版本、属性类型、事件负载、动作、状态、适用范围及变更说明 | 人员和 AI 按一致目录选型，页面按实际能力发布绑定 | 停用前查消费者，无法满足的属性或动作明确反馈，不能假定支持 |
| [05-01-02](../../docs/architecture/appworks-project-planning/requirements-traceability.md#f-05-01-02) <a id="05-01-02"></a> | 复用与实例隔离 | 能力定义、调用身份和实例绑定 | 复用公开定义，按页面和调用分别建实例、绑定及状态 | 同次同绑定同步，多页多次各自维护焦点、选择、编辑与反馈 | 卸载一个实例后晚到结果不污染另一个。X 与 Y 各自复验能力变更 |

| 直属节点 | 交付结果 |
| --- | --- |
| [05-01-03 标准组件包](05-01-03-standard-components.md) | 配置页和 Vue 页可使用一致的属性、状态和事件语义 |

## 交付与接收

<a id="w-06"></a>

平台维护定义和适用版本。页面调用创建实例，实例随该调用释放，能力升级前核实际消费者清单。

交设计人及 AI 同一可选能力说明，交页面本次实例及释放条件，交两个应用兼容性结论。

实现分工见[05-01-03 标准组件包](05-01-03-standard-components.md)、[04-01-03 页面交付包](04-01-03-page-delivery.md)。

接收与协作节点为[04-01 页面设计、预览与发布](04-01-design.md)、[01-03 公共开发能力与复用](01-03-shared-services.md)。

### 需求与源码覆盖

| WBS 交付项 | 需求依据 | 源码判断 | 源码定位 | 已见行为 | 待交付与验收 | 原差距 |
| --- | --- | --- | --- | --- | --- | --- |
| [05-01-01](#05-01-01) 组件能力管理 | [NFR-03](../../docs/architecture/appworks-functional-requirements.md#nfr-03) 合同与向后兼容 <a id="nfr-03"></a> | 可追 | [artifact-urls.ts 17](../../src/services/class-model-artifacts/artifact-urls.ts#L17-L23)、[register-renderers.ts 247](../../packages/spark-component/src/components/register-renderers.ts#L247-L253)、[data-view-key.ts 230](../../packages/spark-data/src/core/data-view-key.ts#L230) | 目录 URL、登记和绑定解析可定位 | 核公开接口、清单兼容版本、新旧绑定边界与实际消费。生成 JSON 与源码分离 | — |
| [05-01-02](#05-01-02) 复用与实例隔离 | 策划补充 | 可追 | [page-runtime-pool.ts 493](../../packages/spark-app/src/router/page-runtime-pool.ts#L493)、[runtime-call.ts 18](../../packages/spark-project-model/src/page/runtime-call.ts#L18)、[native-page-runtime-session.ts 155](../../packages/spark-app/src/router/native-page-runtime-session.ts#L155-L157) | 调用代次和实例释放有守卫 | 同一组件多实例交错切企、重复开关和迟回复验，不能共享编辑与许可 | — |

页面根元素与本次组件能力一起[登记和释放](../../packages/spark-component/src/page/renderer/SparkPageRenderer.vue#L415)。模板引用在卸载后可能已清空，监听结束或替换元素时使用登记时捕获的根。用[同一页面定义打开两次](../../packages/spark-component/src/tests/runtime/page-context-inputs.test.ts#L12)，关闭第一份后，通过旧根查找父能力应为空，另一份仍返回自己的上下文。两份关闭后均不可再查得。

## 验收标准

2026-12-18 第 1043 批（05-01-02，本地验证）。[文件字段反馈](../../packages/spark-component/src/components/fields/actions/useFileFieldActions.ts#L45)随字段作用域释放。[共用消息服务](../../packages/spark-component/src/tests/runtime/file-field-actions.test.ts#L7)时只展示有效实例的失败。[同页双开](../../tests/ui/field/file/field-file-lifecycle.test.ts#L138)逐一验证上传、图片、路径和文件浏览。先卸载一侧，再让两侧请求失败，已卸载侧无提示，另一侧只报自身错误一次，两侧均无编辑。仍在用的字段清空后继续显示原上传的已确认和未确认文件。

2026-12-18 第 1042 批（05-01-01，本地验证）。[人工发布](../../src/views/features/application/application-function-management/ui/page-design/use-page-design.ts#L576)与[AI 候选](../../src/services/page-design/page-tool-call.ts#L113)共用标准组件检查。人工发布按当前宿主实际登记复核，AI 工作台按应用登记检查。未指定版本的标准组件也必须存在，显式版本仍须精确匹配。原提交回执核验独立于新发布检查。

[两类场景来源](../../tests/app/dev/page-publication-component-contracts.ts#L305)各核五种情况。缺少宿主、直接使用未登记的 r-input 或缺少由表格筛选区生成的 r-filter 时，快照与指针均零写入。快照读回期间移除筛选组件则保留已确认快照、停止切换指针。登记齐全时指针写一次并读回。正式停用仍须核所有实际消费者。

2026-12-16 第 711 批（05-01-02，本地验证）。[折叠面板](../../packages/spark-component/src/components/containers/layout/structure/RendererCollapse/RendererCollapse.vue#L71)按当前回调通知宿主，视图实例改变时静默恢复当前输入指定的展开项。[并存实例](../../tests/ui/renderer/layout/renderer-tabs-collapse.test.ts#L287)验证替换回调后旧接收方零调用、卸载一个后另一个仍可交互。[数据视图切换](../../tests/ui/renderer/layout/renderer-card-collapse-data-context.test.ts#L75)固定同一输入数组，验证上次折叠状态不带入新视图。两个应用的正式采用另验。

2026-12-16 第 710 批（05-01-01，本地验证）。[版本检查](../../packages/spark-component/src/components/component-version.ts#L35)纳入表格筛选对象生成的 r-filter 和工具栏插槽生成的 r-toolbar。[登记测试](../../packages/spark-component/src/tests/capability/vue-plugin.test.ts#L128)覆盖缺失、恢复、移除和版本变化。[AI 交付](../../tests/app/services/page-design-ai-runner.test.ts#L745)缺少任一实际组件时保留候选、原规则不写入。[影响分析](../../tests/scripts/component-consumers.test.ts#L292)覆盖配置与 Vue 引用。r-filter 停用检查退出 2，涉及 15 个配置页、3 处直接引用、7 处间接引用，另有 40 个文件待核，保留登记。

2026-12-15 第 427 批（05-01-02，本地验证）。[富文本格式命令](../../packages/spark-component/src/components/fields/data-components/composables/state/useHtmlEditorState.ts#L88)在聚焦后复核绑定、焦点和完整选区，命令期间同步 input 合并为一次回写。[双编辑器](../../tests/ui/renderer/renderer-field-advanced.test.ts#L177)先复现焦点已到右侧时左侧仍派发加粗，修后转焦与跨区均零派发，本地选区更新一次。使用 DOM 测试环境和模拟格式命令，真实浏览器、跨企业及双应用正式复验未覆盖。

2026-12-15 第 426 批（05-01-02，本地验证）。[富文本组件](../../packages/spark-component/src/components/fields/data-components/text/FieldHtmlEditor/FieldHtmlEditor.vue#L130)复用字段绑定守卫。[切换绑定](../../packages/spark-component/src/components/fields/data-components/composables/state/useHtmlEditorState.ts#L129)重置草稿、错误与重试，上传前后及反馈时核对原绑定。[同值切换](../../tests/ui/renderer/renderer-field-advanced.test.ts#L336)先复现旧图片误入另一字段，修后旧回执不改变新上传的等待状态，仅新地址写入。切走再返回不恢复迟到错误，当前失败仍可重试。仅验证本地编辑和宿主反馈，未证明服务存储或跨企业验收。

2026-12-15 第 425 批（05-01-02，本地验证）。[图画布](../../packages/spark-component/src/components/containers/data-views/RendererGraph/GraphCanvas.vue#L286)按实例记录发起拖动的指针，仅原指针可更新与结束。取消、失焦、切换绑定和卸载清理监听与预览。[双实例同键连线](../../tests/ui/renderer/renderer-graph.test.ts#L715)先复现左侧预览 230 被右侧覆盖成 250，修后分别保持 230、250，左侧提交一次路径事件，右侧取消未派发，再次拖动独立成功。未涉及业务保存，正式跨企业与跨应用验收仍待取证。

2026-12-15 第 424 批（05-01-01，本地验证）。运行时与[消费者检查](../../scripts/component-consumers.ts#L162)共用[登记解析](../../src/registries/vue-pages-config.ts#L56)。[多入口测试](../../tests/scripts/component-consumers.test.ts#L62)保留隐藏页和身份宿主，来源缺失或宿主错误中止。r-section 退役检查退出 2，62 个登记入口直接命中 41、间接 9，含隐藏 21、指定宿主 5。待核 10 与已命中重叠 7，动态选择仍需核实，未放行退役。

2026-12-15 第 423 批（05-01-01，本地验证）。[导出链](../../scripts/lib/component-source-references.ts#L61)跟踪本地导入转发和来源一致的星号转发，[加载器](../../scripts/lib/component-source-references.ts#L97)识别直接返回固定路径的函数与对象式 loader。[对照](../../tests/scripts/component-consumers.test.ts#L186)核歧义、循环、缺失、同名遮蔽与运行时覆盖。r-section 复扫仍为 41 配置、71 直接、12 间接、19 动态。按源码路径与[页面登记](../../config/navigation/vue-pages.json)对账，62 条中 50 条命中，含 21 条隐藏、5 条借用宿主身份。[运行时加载](../../src/registries/vue-page-registry.ts#L104)单列待核。未验线上启用或授权。

2026-12-15 第 422 批（05-01-01，本地验证）。[具名转发](../../scripts/lib/component-source-references.ts#L13)按文件和导出名追踪，[异步组件](../../scripts/lib/component-source-references.ts#L221)从实际使用位置连到本地组件。[同名、循环和未使用](../../tests/scripts/component-consumers.test.ts#L51)及[包导出别名](../../tests/scripts/component-consumers.test.ts#L174)通过。r-section 停用复核命中[蓝图弹窗](../../src/views/features/application/application-function-management/ui/blueprint-navigation/blueprint-nav-host-dialog.vue#L64)异步加载的数据空间设计页。41 份配置、71 份直接源码、12 份间接源码，19 份动态待核。星号导出、复杂加载器和远端发布仍需另核。

2026-12-15 第 421 批（05-01-01，本地验证）。[版本检查](../../packages/spark-component/src/components/component-version.ts#L42)收录实体、用户、部门及产品选择器的 serverCandidate.fields 和 filterFields。[四类选择器](../../packages/spark-component/src/tests/capability/vue-plugin.test.ts#L70)核原配置被修改后仍按原要求复查登记，候选业务数据和非选择器同名配置不误判。[两种发布来源](../../tests/app/dev/page-publication-component-contracts.ts#L155)中任一候选列或筛选字段版本不匹配，均在首次快照和指针写入前阻断。未验正式发布清单和双应用实服消费。

2026-12-14 第 339 批（05-01-01，本地验证）。[模板标签](../../scripts/lib/component-source-references.ts#L284)按本地默认导入及常量别名连接，[向上查找](../../scripts/component-consumers.ts#L146)按文件保留一条最短引用路径。[同名、循环及未使用导入](../../tests/scripts/component-consumers.test.ts#L39)复验通过。r-table 原 63 份直接源码候选外新增 18 份间接文件，含[设置页](../../src/views/app/Settings.vue#L43)经[缓存卡片](../../src/views/app/settings/local-page-cache-card.vue#L14)使用表格。动态加载、跨模块再导出和正式发布范围需另核。

2026-12-14 第 338 批（05-01-01，本地验证）。[消费者检查](../../scripts/component-consumers.ts#L77)按 --retire 或 --version 逐处列出停用、版本冲突、匹配、未锁版本和无效要求，按文件交接复核。[双应用同名页面](../../tests/scripts/component-consumers.test.ts#L103)对照实际发布版本判定。r-table 停用涉及 28 份配置、63 份源码候选。r-user-picker 对 0.4.5 有 1 份未锁版本配置。另有 19 份动态选择，不能算指定组件命中。未核线上发布清单及责任方确认。

2026-12-14 第 231 批（05-01-02，本地验证）。[应用 X、Y 同键复验](../../tests/runtime/page/runtime/page-runtime-tabs.test.ts#L23)使用同一页面、场景、视图与行键，各自维护选择、草稿和原值。X 重开又关闭，迟回错误引用 Y 的对象时，Y 不受影响。[数据集归属](04-01-03-02-page-runtime.md#验收标准)由页面运行时维护。此处为设计路由和本地数据，正式发布与双企业验收仍待取证。

2026-12-14 第 230 批（05-01-01、05-01-02，本地验证）。[表格分组](../../packages/spark-component/src/components/containers/data-views/RendererTable/RendererTable.vue#L241)投影前按当前宿主登记检查要求。版本不匹配时提示并阻止创建该列和行子树，其他列继续。[两个挂载实例](../../tests/ui/renderer/data-table/renderer-table-auto-columns.test.ts#L101)使用同一份规则和独立注册表，分别证明匹配时显示及不匹配时拒绝。跨企业切换、双应用正式消费另验。

2026-12-14 第 229 批（05-01-01、04-01，本地验证）。[组件版本检查](../../packages/spark-component/src/components/component-version.ts#L21)捕获原规则静态组件要求，[设计器](../../src/views/features/application/application-function-management/ui/page-design/use-page-design.ts#L574)在新增快照和切换指针前重新核对登记。[发布反例](../../tests/app/dev/page-publication-component-contracts.ts#L115)覆盖两种场景来源、嵌套组件及发布中途替换。初始不匹配零写入，中途不匹配保留已确认快照并阻止切换。原回执核验独立，未验实服。

2026-12-13 第 228 批（05-01-01，本地验证）。[内置登记](../../packages/spark-component/src/components/register-renderers.ts#L247)使用构建时组件包版本，扩展可用 meta.componentVersion。配置页通过 [requiredComponentVersion](../../packages/spark-component/src/components/shared-types.ts#L48) 明确要求精确版本。[通用渲染器](../../packages/spark-component/src/components/SparkComponentRenderer.vue#L559)在钩子和子树前核验，未指定时保留原行为。[重开反例](../../tests/ui/component/spark-component-renderer.test.ts#L44)核替换、停用和已开实例。交叉类型仅从唯一同名声明取说明。此合同只覆盖经通用渲染器的配置节点，不能推断受控子节点、Vue 直用或线上已启用版本。

2026-12-13 第 227 批（05-01-01，本地验证）。[源码引用检查](../../scripts/lib/component-source-references.ts#L135)按模板、脚本节点、渲染调用、条件分支定位。[反例](../../tests/scripts/component-consumers.test.ts#L142)核别名、命名空间、动态输入及注释。r-table 扫描 1064 份 Vue、JS 和 TS 源文件，63 份有 101 处候选，另列 19 份含动态选择的文件，不累加为表格引用。复核[工作流设计](../../src/views/app/WorkflowDesigns.vue#L14)和[缓存卡片](../../src/views/app/settings/local-page-cache-card.vue#L14)。仍需核间接转发、实际分支和发布版本。

2026-12-13 第 226 批（05-01-01，本地验证）。[变更前查引用](../../scripts/component-consumers.ts#L75)执行 pnpm run inspect:component-consumers r-table。先刷新 ClassModel，按本地包版本、清单和分片定位类型，以原文件摘要及 JSON Pointer 回查候选引用。0.4.5 包对应源码树扫描 46 份页面配置，表格 28 份共 56 处，人员选择器 1 份共 2 处。[反例](../../tests/scripts/component-consumers.test.ts#L21)覆盖目录移除后保留引用、两处同名页面、配置损坏。需逐处排除同名业务对象，另核动态构造、Vue 和已发布页面，不能据静态零命中批准停用。

2026-12-13 第 225 批（05-01-01，本地验证）。[目录加载器](../../packages/spark-ai/src/class-model/class-model/bundle/dts-class-model-bundle-loader.ts#L107)在等待清单前共享分片读取。清空或刷新后拒绝旧请求写入，核分片来源再装配，失败只移除本次请求供下次读取重试。[六种反例](../../packages/spark-ai/src/tests/class-model/read-dts-class-model-bundle-json.bundle-loader-and-reflection.test.ts#L373)覆盖旧清单及分片迟到、新版先到、来源不匹配、清单和分片失败重试。缓存代次只标识本次加载，不能充当组件发布版本。

2026-12-13 第 224 批（05-01-01、05-01-02，本地验证）。[动态导航](../../packages/spark-component/src/page/actions/action-executor.ts#L202)只在无事件参数时使用宿主行或当前行，显式空首参不能借用其他记录。[动作数组](../../packages/spark-component/src/page/binding/bind-normalize.ts#L89)在触发时捕获一次上下文，页面释放后不再执行后项。[反例](../../tests/ui/component/zero-code-events.test.ts#L440)覆盖直接及确认后跳转、重复触发、异步期间释放。按 URL 加载的 NavigateAction.path 指南已核一致。

2026-12-21 [第 1274 批](../data-space-retirement-ledger.md#appworks-component-guides-1274)（05-01-01）。[组合成员](../../packages/spark-ai/src/class-model/knowledge/dts-bundle-class-model-knowledge-service.ts#L176)沿原声明只计一次，保持真正重名时的拒绝。按实际页面反查，补回表格视图、行事件和多层字段，不把框架数据线写进页面。

2026-12-13 第 223 批（05-01-01，本地验证）。[按组件 kind 查询](../../packages/spark-ai/src/class-model/knowledge/class-model-knowledge-service.ts#L240)支持根模型以外已明确指定的组件。[分片知识服务](../../packages/spark-ai/src/class-model/knowledge/dts-bundle-class-model-knowledge-service.ts#L167)按直接命名的交叉、别名和继承关系读取成员，排除联合分支、内部成员和歧义来源，保留原始声明，不推断泛型实参的具体运行类型。[跨分片反例](../../packages/spark-ai/src/tests/class-model/read-dts-class-model-bundle-json.projection-and-shards.test.ts#L560)验证属性和方法，普通根查询不列出无关组件。流程办理页[第一处](../../src/views/features/workflow/flow-runtime/run-page/ui/tool/rule.json#L239)及[第二处](../../src/views/features/workflow/flow-runtime/run-page/ui/tool/rule.json#L506)人员选择器分别按配置查询 10 和 6 个属性指南，均可取得。这里验证同页两处声明，双应用复用仍待验。

2026-12-13 第 222 批（05-01-01，本地验证）。补齐字段作用域、折叠项、步骤项、列分组、JSON 编辑器、三种预设选择器及时间线。[步骤项配置](../../packages/spark-component/src/components/containers/layout/navigation/RendererSteps/RendererStepItem.props.ts#L10)不含父级注入的下标和模式。列分组排除内部行保存回调。[树节点导出](../../packages/spark-component/src/components/fields/non-data-components/index.ts#L8)确认 FieldTreeNodeSummary 是 TreeNodeSummary 的别名。113 个运行类型与清单双向匹配，逐一核对 175 个索引条目的名称、类型和分片。

2026-12-13 第 221 批（05-01-01，本地验证）。[布局透传](../../packages/spark-component/src/components/containers/layout/index.ts#L76)的 14 个工厂调用分别引用属性声明，注册类型和默认属性受类型检查。清单和分片按名称、类型及布局层逐项匹配，运行类型覆盖从 90/113 增至 104/113。[布局测试](../../tests/ui/renderer/layout/renderer-layout-containers.test.ts#L301)覆盖显式零值、false、子节点和轮播切换回调。注册 type 由工厂消费，不能用它配置底层轮播样式。

2026-12-13 第 220 批（05-01-01，本地验证）。[声明投影](../../packages/spark-ai/src/class-model/class-model/declaration/component-provenance.ts#L45)按正式来源识别[过滤表达式](../../src/views/features/data-platform/semi-structured/excel-import/ui/design-tool/rule.json#L121)和[AI 批量录入](../../src/views/features/data-platform/structured-config/data-dictionary/ui/entries-tool/rule.json#L32)。[标签](../../packages/spark-component/src/components/display/data-components/value/DisplayTag/DisplayTag.props.ts#L3)的属性与 TagType 同归 r-tag。[声明测试](../../packages/spark-ai/src/tests/class-model/read-dts-class-model-bundle-json.projection-and-shards.test.ts#L499)核类型、层级和目录。清单 v1 与分片 v3 按类型匹配由 88/113 增至 90/113，未登记的多余类型由 1 降至 0。

按类型命中后仍需逐项核属性、事件、动作和版本适用性，双应用验收待办。

两个应用各取一处真实页面，分别核版本、属性与事件。关闭一处后另一处的选择和草稿保持。

验收依据见[页面与数据](../../docs/architecture/appworks-project-planning/project-governance-regression.md#a-09)、[跨应用复用](../../docs/architecture/appworks-project-planning/project-governance-regression.md#a-11)。

## 异常与恢复

停用或改动组件成员后分别重开受影响页面。旧版继续或阻断按兼容约定，关闭一个实例不改变其他实例。维护人交兼容版本和影响页清单，两个应用分别重开并核真实消费。
