# 04-02 页面输入与视图绑定

[00 多企业在线应用开发与运维](00-appworks-plan.md) › [04 页面](04-page.md) · [策划 §6.2](../../docs/architecture/appworks-project-planning/appworks-platform-functional-requirements.md#62-功能清单)

## 目标与边界

每次打开只消费该入口的参数、本次命名视图和字段权限。节点交参数与引用，页面组织组件，数据空间提供本次视图。页面不能选择其他企业或放宽许可。

## 责任与前置

**页面编排负责人** 牵头。核发起方、页面、实参、企业和应用配置，区分静态、必需及可选视图。

上游依据取自[03-04 数据空间与来源绑定](03-04-resources.md)、[04-01 页面设计、预览与发布](04-01-design.md)。交付时点见[应用建设](../../docs/architecture/appworks-project-planning/requirements-traceability.md#i-03)、[工单办理](../../docs/architecture/appworks-project-planning/requirements-traceability.md#i-06)。

适用条件见[应用创建与每项数据宿主的正式绑定](../../docs/architecture/appworks-project-planning/project-governance-contracts.md#c-07)、[设计发布及跨使用范围启用](../../docs/architecture/appworks-project-planning/project-governance-contracts.md#c-08)、[真实查询、字段与动作、条件执行](../../docs/architecture/appworks-project-planning/project-governance-contracts.md#c-09)。

## 工作内容

| 编号 | 功能 | 输入 | 办理 | 输出与接收方 | 失败判定 |
| --- | --- | --- | --- | --- | --- |
| [04-02-01](../../docs/architecture/appworks-project-planning/requirements-traceability.md#f-04-02-01) <a id="04-02-01"></a> | [运行输入与视图接收](04-02-01-runtime-inputs.md) | 调用身份、参数声明和场景清单 | 按声明验来源、类型、固定值、缺省和必需性，逐个解析本次命名视图 | 接收已核实参和本次视图。双企业逐一核实际页面版本、来源及选择所输出的正式引用 | 区分缺失、显式空、false 和 0。必需装配失败释放已建资源，可选缺失只停依赖区。静态页零场景零业务请求 |
| [04-02-02](../../docs/architecture/appworks-project-planning/requirements-traceability.md#f-04-02-02) <a id="04-02-02"></a> | 页面与组件组织 | 布局、组件实例、数据成员和字段 | 配置区域、实例、属性、数据成员和字段，明确同一调用内共享的视图 | 列表、详情和表单按绑定消费同次状态，不同视图各自保留选择和草稿 | 绑定重名、未声明或跨域即报错，不猜首个视图，不手传旁路数据 |
| [04-02-03](../../docs/architecture/appworks-project-planning/requirements-traceability.md#f-04-02-03) <a id="04-02-03"></a> | 数据查询与展示 | 查询范围、条件及本人许可 | 按入口范围、本人查询许可及实际条件触发查询、级联、排序和分页 | 页面按本次结果展示已读范围、空记录、字段限制及可办动作 | 无权、读取失败、未读全分开反馈。迟到响应不覆盖新输入和草稿 |

## 交付与接收

<a id="w-14"></a>

页面按 dataViewKey 定位 scenarioId@modelName@viewId，按组件合同声明 dataMember、dataField。表单、动作与脚本使用同次调用的同一绑定。2026-12-23 起公共绑定键改为编译期 `DataViewKey`，裸名称和空串在类型检查失败；运行时 JSON 仍解析后拒绝非法键。同日将 `DataViewMemberInput.dataViewKey` 与节点输入 `viewKey` 一并收成该类型。2026-12-24 将 `optionalViewKeys`、`viewInputs` 键和 `resolveDataViewKey` 公共入参收成 `DataViewKey`。同日将节点树绑定收集 `visitSparkNodeDataViewBindings` 与 `collectDataViewKeys` 收成 `DataViewKey`。同日将 `inputScenario`、节点输入视图上下文和可选视图目标表收成 `DataViewKey`。

交字段组件本次可读状态，交编辑组件可写范围，交动作真实目标和本次视图。

实现分工见[03-04-05 数据空间包](03-04-05-data-space.md)、[03-03-03 应用模型与调用包](03-03-03-application-model.md)、[04-01-03 页面交付包](04-01-03-page-delivery.md)。

接收与协作节点为[05-02 展示、输入、选择与反馈](05-02-interaction.md)、[04-03 页面动作、回传与退出](04-03-actions.md)。

### 需求与源码覆盖

| WBS 交付项 | 需求依据 | 源码判断 | 源码定位 | 已见行为 | 待交付与验收 | 原差距 |
| --- | --- | --- | --- | --- | --- | --- |
| [04-02-01](#04-02-01) 运行输入与视图接收 | [FR-C01](../../docs/architecture/appworks-functional-requirements.md#fr-c01) 入口与调用身份 <a id="fr-c01"></a> | 可追 | [runtime-call.ts 18](../../packages/spark-project-model/src/page/runtime-call.ts#L18)、[runtime-page.ts 404](../../packages/spark-project-model/src/page/runtime-page.ts#L404-L452)、[application-scope.ts 56](../../src/platform-adapters/application-access/application-scope.ts#L56) | 调用代次、显式视图和入口场景参数有对应实现 | 同页双节点分别验证固定参数、缺失、空值、零、可选视图与静态零请求，销毁后拒绝旧回调 | — |
| [04-02-02](#04-02-02) 页面与组件组织 | 策划补充 | 可追 | [SparkPageRenderer.vue 382](../../packages/spark-component/src/page/renderer/SparkPageRenderer.vue#L382)、[register-renderers.ts 247](../../packages/spark-component/src/components/register-renderers.ts#L247-L253)、[data-view-key.ts 230](../../packages/spark-data/src/core/data-view-key.ts#L230) | 页面装载使用组件登记，绑定键单独解析 | 核标准表格、表单和字段子组件只消费当前实例的命名视图，缺失与歧义必须报错 | — |
| [04-02-03](#04-02-03) 数据查询与展示 | [NFR-02](../../docs/architecture/appworks-functional-requirements.md#nfr-02) 响应与一致性 <a id="nfr-02"></a> | 可追 | [data-view.ts 1917](../../packages/spark-data/src/data-view/data-view.ts#L1917-L1918)、[cascade-delegate.ts 98](../../packages/spark-data/src/strategies/cascade/cascade-delegate.ts#L98)、[RendererTable.vue 16](../../packages/spark-component/src/components/containers/data-views/RendererTable/RendererTable.vue#L16) | 视图刷新、级联监听和表格行读取可追踪 | 乱序返回、分页和撤权后不得残留上次行或权限，空、无权、未完成分别显示 | — |

列表、表格、虚拟卡片只展示本次可用的查询结果。读取失败时[撤下行和行操作](../../packages/spark-component/src/components/containers/data-views/view-runtime-state.ts#L239)，重试尚未返回也不把旧行交给页面。[状态栏](../../packages/spark-component/src/components/containers/data-views/DataViewMetaBar.vue#L136)在等待读取时不把临时空结果说成总数为零。保存失败与查询失败分别处理，原视图继续持有自己的选择、待核事项及草稿。

虚拟卡片的页码只在同一次绑定中有效。切换视图、读取失败和卸载会[释放原页缓存和计时器](../../packages/spark-component/src/components/containers/data-views/RendererVirtualCard/virtual-card-paging.ts#L420)，翻页事件返回后先[核原绑定](../../packages/spark-component/src/components/containers/data-views/RendererVirtualCard/virtual-card-paging.ts#L344)。[同键切换与迟回](../../packages/spark-component/src/tests/runtime/renderer-virtual-card-paging.test.ts#L216)不得向原对象或新对象补发请求。[挂载核验](../../tests/ui/renderer/data-view-errors.test.ts#L42)从已读一行到失败、等待重试、重读成功，只有最后的新结果能恢复行操作。

查询失败或请求未完成时，[分页导航](../../packages/spark-component/src/components/display/data-components/DisplayPagination/DisplayPagination.vue#L72)保留禁用的入口，不把总数未知改成已知零条，也不恢复旧行或旧操作。[挂起期间的重复点击](../../tests/ui/renderer/pagination/unknown-total.test.ts#L95)与[失败后原页重试](../../tests/ui/renderer/pagination/unknown-total.test.ts#L129)由原视图核对。组织查询同时等待旧项消失和新项可见。

## 验收标准

2026-12-24 公共包连续落地（04-02-01，本地验证）。[原生可选视图结果表](../../src/views/features/shared/runtime/use-feature-page-runtime.ts#L121)按 `DataViewKey` 收录本次可选区块结果。根测试 `--maxWorkers=3` 953 文件 20,991 项通过。未接实服回执。

2026-12-24 公共包连续落地（04-02-02，本地验证）。[重名模型诊断](../../packages/spark-data/src/tests/data-view/data-view-key.test.ts#L385)对歧义完整键返回 `ambiguous-table`，解析入口仍拒绝，不回退第一张表。根测试 `--maxWorkers=3` 953 文件 20,991 项通过。未接实服回执。

2026-12-24 公共包连续落地（04-02-02，本地验证）。[同一调用同表命名视图](../../tests/runtime/page/spark-page-renderer-event-lifecycle.test.ts#L200)中，`pending` 改当前行、选择集和草稿后，`detail` 仍保持自动首选且无草稿。[重名模型绑定](../../packages/spark-data/src/tests/data-view/data-view-key.test.ts#L365)拒绝 `SCENE@Orders@default`，不回退第一张表。[页面解析](../../packages/spark-project-model/src/tests/page-runtime.test.ts#L916)同样拒绝该重名键。反例先写后跑，现状已拒绝，未改生产解析路径。根测试 `--maxWorkers=3` 953 文件 20,966 项通过。未接实服回执。

2026-12-18 第 1037 批（04-02-03，本地验证）。[标准树](../../packages/spark-component/src/components/containers/data-views/RendererTree/RendererTree.vue#L138)忽略原生选项 treeProps.data，只显示绑定视图的节点。[投影](../../packages/spark-component/src/components/containers/data-views/view-tree-state.ts#L267)遇到读取失败立即撤下旧节点，保留视图原行。读取中与失败时不报正常空树。总数为 3 的空页提示当前页没有记录，确认零条后恢复自定义空提示。[包内状态切换](../../packages/spark-component/src/tests/runtime/view-runtime-state.test.ts#L343)与[工单挂载](../../tests/ui/renderer/data-view-errors.test.ts#L183)覆盖失败、恢复及传入额外行的反例。

2026-12-18 第 1036 批（04-02-02，本地验证）。[字段容器](../../packages/spark-component/src/components/containers/support/scope/RendererFieldScope.vue#L98)切换同键模型时，[展示镜像](../../packages/spark-component/src/components/containers/support/scope/row-mirror-sync.ts#L54)只保留当前模型的可枚举字段。[包内反例](../../packages/spark-component/src/tests/runtime/view-runtime-state.test.ts#L336)区分未声明字段与显式 undefined，保留 false 和 0。[挂载往返](../../tests/ui/renderer/renderer-form-detail.test.ts#L1157)由子组件枚举字段，第二个模型看不到前一个的 internalNote，切回后原草稿仍在，换入时未回写新模型。仅展示镜像移除旧键，业务模型不据此删字段。

2026-12-18 第 1035 批接收[运行输入与视图接收](04-02-01-runtime-inputs.md#验收标准)的本地结果。组件按当前调用取得已核视图。可选区块缺失时展示其错误，不借用同名替代视图，不把该区块的参数传给详情。正式版本、租户绑定和原资源引用仍由工单联验核查。

2026-12-16 第 706 批（04-02-03，本地验证）。[空结果判断](../../packages/spark-component/src/components/containers/data-views/view-runtime-state.ts#L123)由标准列表、表格、虚拟卡片共享。拒读或读取失败保留错误，停止正常空态。返回零行但总数大于零、明确未报告总数或还有下一页时，仅提示当前页没有记录。[计数与失效](../../packages/spark-component/src/tests/runtime/view-runtime-state.test.ts#L315)核查询依据变化。[三种组件挂载](../../tests/ui/renderer/data-view-errors.test.ts#L183)从拒读恢复到总数 3 的空页，再读取总数 0，核表格原生提示、列表和卡片自定义文案。未验证实服权限。

2026-12-16 第 705 批（04-02-02，本地验证）。[标准表单异步校验](../../packages/spark-component/src/components/containers/data-views/RendererForm/zero-code.ts#L64)期间跟踪视图、原生表单和镜像原行身份。任一切换后再恢复，原校验结果失效，新校验独立执行。结束时移除监听。[包内三种往返](../../packages/spark-component/src/tests/runtime/view-runtime-state.test.ts#L287)在改前均误报成功，改后均拒绝旧结果。[同键同值工单挂载](../../tests/ui/renderer/renderer-form-detail.test.ts#L1121)覆盖两个命名视图往返、延迟回调及重验，改前后均通过。校验结果不授予保存权限。

2026-12-15 第 465 批（本地）。[流程引用](../../src/platform-adapters/resources/system/workflow/manage/flow-runtime-client.ts#L33)统一核实例、模型和可选步骤，拒绝重复值、同时出现的别名及非字符串，保留单个旧名称与原有空步骤兼容。[路由反例](../../tests/runtime/page/structured-config/workflow/flow-run-detail/flow-runtime-route.test.ts#L43)覆盖解析及两个入口构造。[办理页挂载](../../tests/runtime/page/structured-config/workflow/flow-run-page/flow-run-page-mount.test.ts#L1174)核重复实例不读业务行，纠正后重新加载。

2026-12-15 第 464 批（本地）。[声明式动作跳转](../../packages/spark-component/src/page/services/providePageRuntimeServices.ts#L57)核原目标完整路径、重定向和原生页身份后才允许续办。[原行传参](../../tests/runtime/auth-nav/navigation/dynamic-router-platform-pages.test.ts#L1100)核当前行 1、触发行 42，含分隔符字段作为单值接收，固定参数冲突与重定向到 1 均停止成功提示。路由接收不证明后页业务重查。

2026-12-15 第 463 批（本地）。[配置路由进入原生页](../../tests/runtime/auth-nav/navigation/dynamic-router-platform-pages.test.ts#L1079)保留本次 0 和 false，拒绝缺失、改写、同值或异值重复的固定参数及重复身份标记。[主场景准入](../../tests/runtime/auth-nav/navigation/dynamic-router-platform-pages.test.ts#L961)将模块加载移至用例外。仅验路由和实例，组件动作与实服另核。

2026-12-15 第 462 批（本地）。[页面身份解析](../../packages/spark-app/src/router/system-page-identity/system-page-identity-resolver.ts#L241)刷新和读取旧路由时重新匹配全部同路径候选。新增入口导致并列或改选时要求重新选择，显式指定原入口且参数有效或新增入口不匹配时仍可用。[四项复验](../../tests/runtime/auth-nav/navigation/dynamic-router-platform-pages.test.ts#L1046)覆盖当前节点和旧快照。

2026-12-15 第 461 批（本地）。[企业流程办理入口](../../src/views/features/workflow/flow-runtime/run-page/ui/flow-run-page.vue#L52)在创建工具时固定路由快照，路径参数和查询参数独立复制。待核期间保留原实例，地址变化不得把新记录的参数交给原配置渲染器。[切换受阻反例](../../tests/runtime/page/structured-config/workflow/flow-run-page/flow-run-page-mount.test.ts#L342)固定原办理记录、原核验入口及禁止新操作。此项覆盖原生宿主嵌入配置工具，跨页工单仍须另验。

2026-12-15 第 460 批（本地生产构建）。[产物复验](../../tools/vite-plugin-vue-page-build.ts#L74)以构建内存清单为准，写入后核页面登记、清单原文及 index.html、脚本和样式实际字节。缺失、内容变化或混入额外脚本样式即阻断构建。[落盘反例](../../tests/scripts/vite-plugin-vue-page-build.test.ts#L31)含 Worker、旧脚本和清单替换。部署后仍需按同一构建版本和实际页面访问分别核验。

2026-12-15 第 459 批（生产构建）。[原生页面构建清单](../../tools/vite-plugin-vue-page-build.ts#L15)从同一登记解析页面路径、作用域、源码和产物脚本，随构建输出 dist/vue-page-build.json。按 pages[].fileName 关联 assets 的 SHA-256。对 schemaVersion、pages、assets 依次紧凑 JSON 编码后计算 buildSha256，涵盖共享脚本、Worker 及样式。[反例](../../tests/scripts/vite-plugin-vue-page-build.test.ts#L13)核缺源、重复、同源多入口和共享依赖改变。配置页仍核原发布清单，Vue 页需另核部署实际文件与适用入口，不能用本地构建代签企业启用。

2026-12-15 第 458 批（本地）。[原生工作来源](../../src/platform-adapters/data-space/runtime.ts#L490)保留入口守卫和来源，执行原守卫前后核对应用、节点、路径、主场景及来源版本。文件读取期间复用调用或替换守卫即停止，不让新守卫接管旧实例。[八种变化](../../tests/runtime/data-space/native-working-plan.test.ts#L356)均未读取正式模型元数据或发出业务请求。工作文件通过身份校验不证明原生页已正式发布。

2026-12-15 第 414 批（04-02-03，本地验证）。[六类容器共享状态栏](../../packages/spark-component/src/components/containers/data-views/DataViewMetaBar.vue#L97)在读取失败、拒读或查询失效时撤下计数、选区与汇总，读写失败可同时反馈。单独保存失败保留有效查询。分页未报告总数时仍显示页码与页容量。[失败与恢复](../../tests/ui/renderer/data-view-errors.test.ts#L162)验证恢复、非分页和已报告零条。未据此签收实服权限或跨企业运行。

2026-12-15 第 413 批（04-02-02，本地验证）。[表单脚本赋值](../../packages/spark-component/src/components/containers/data-views/RendererForm/zero-code.ts#L106)按原视图原行及字段写许可更新草稿。[拒写](../../packages/spark-component/src/tests/runtime/view-runtime-state.test.ts#L259)覆盖同键副本及无许可行。[挂载验证](../../tests/ui/renderer/renderer-form-detail.test.ts#L1073)固定 K 时游标移到 L，改动只进入 K，切回后同视图详情可见，另一命名视图同键未变。丢弃后恢复，重查后旧固定行拒写。

2026-12-14 第 390 批（本地验证）。预览、发布和正式运行在[页面装配](../../packages/spark-project-model/src/page/runtime-page.ts#L447)统一核对显式、继承和动作字段；[失效首页](../../tests/runtime/page/runtime/page-runtime-publication-generation.test.ts#L483)在接管前释放。保留动态模型仅有系统键时的延迟判定。[JSON 数组项](../../packages/spark-data/src/tests/node-tree/row-bindings.test.ts#L79)不继承外层行字段，外层字段和显式视图仍校验。静态检查升至 v2。实服待验。

用两个节点打开同一页，再以 A、B 打开同一节点。核固定参数、实际绑定、字段状态和交给分派页的正式引用。

页面手工设计及 AI 生成都应交付布局、实例属性、字段绑定、事件到动作映射和输出规则。绑定表格和字段时，同一调用的同一视图共享选中状态与草稿。另一调用独立装配。原页面不得直接把权限或业务行交给下一页。

首个接收方复验见[结构化数据包](../../docs/architecture/appworks-project-planning/platform-capability-projects.md#handoff-p02)、[数据空间包](../../docs/architecture/appworks-project-planning/platform-capability-projects.md#handoff-p03)、[应用模型与调用包](../../docs/architecture/appworks-project-planning/platform-capability-projects.md#handoff-p04)。按实际采用范围逐项留证，未选用的能力不计通过。

验收依据见[页面与数据](../../docs/architecture/appworks-project-planning/project-governance-regression.md#a-09)、[导航和两类页面](../../docs/architecture/appworks-project-planning/project-governance-regression.md#a-10)、[双企业同键隔离](../../docs/architecture/appworks-project-planning/project-governance-regression.md#a-17)。

## 异常与恢复

同一查询页开两次。先变更筛选和当前行，再返回旧查询，核新结果、空选及未保存编辑均不串用。调用方补齐兼容版本和必需视图，重新验证入口后新开，旧响应不得填入新实例。
