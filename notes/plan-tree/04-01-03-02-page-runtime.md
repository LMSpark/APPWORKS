# 04-01-03-02 装载两类页面

[04-01-03 页面交付包](04-01-03-page-delivery.md) · [合同与依赖](04-01-03-page-delivery.md#责任与前置) · [节点标准](../../docs/architecture/appworks-project-planning/README.md#节点格式)

[工作内容](#工作内容) · [现状与建设计划](#现状与建设计划) · [验收标准](#验收标准)

## 目标与边界

实现两类页面的来源解析、实例装载、组件编排与输出处理。发起页能接收声明允许的结果和引用。

## 责任与前置

**页面发布负责人** 牵头。已核页面版本和调用范围。先按上级合同核对依赖和适用版本。

## 工作内容

| 编号 | 功能 | 输入 | 办理 | 输出与接收方 | 失败判定 |
| --- | --- | --- | --- | --- | --- |
| 04-01-03-02-01 <a id="04-01-03-02-01"></a> | 解析正式来源 | 页面描述、版本和发布证明 | 分别核 Vue 正式登记与配置页三文件，场景配置按共享来源取 | 宿主和调用模型得到一致描述 | 预览当发布或混版装载 |
| 04-01-03-02-02 <a id="04-01-03-02-02"></a> | 接收调用 | 已核参数、场景与视图声明 | 绑定本次视图，静态页零请求，缺可选依赖只停相关区块 | 组件获得实例内的参数和数据 | 缺必需视图仍能提交 |
| 04-01-03-02-03 <a id="04-01-03-02-03"></a> | 布局与事件 | 布局、属性、字段、事件及动作规则 | 按实例装配组件、样式和必要脚本，记录真实触发对象 | 动作收到本次选择与输入 | 复用上次实例状态 |
| 04-01-03-02-04 <a id="04-01-03-02-04"></a> | 重核与交付 | 确认前后目标、视图和许可 | 目标变化停止派发，经视图办理获准动作，区分结果及回读 | 发起页按声明接收结果或正式引用 | 改用当前行静默提交 |
| 04-01-03-02-05 <a id="04-01-03-02-05"></a> | 取消与退出 | 未提交编辑、已发请求和实例 | 撤本地编辑并释放监听，保留已发事项对应 | 接续人只核原操作 | 页面退出被当作正式回滚 |

## 交付与接收

实现分工见[当前实现与差距](../../docs/architecture/code-map/README.md#project-p06)。先由本项目验证同一应用的配置页和 Vue 页，再由[04-03 页面动作、回传与退出](04-03-actions.md)接收。核对实际调用的版本、输入、结果及下游使用。

### 现状与建设计划

[spark-page-delivery](00-appworks-plan.md#package-spark-page-delivery)负责页面工具发布清单、快照核对与原次恢复。现有协作包为[spark-app](00-appworks-plan.md#package-spark-app)、[spark-component](00-appworks-plan.md#package-spark-component)、[spark-data](00-appworks-plan.md#package-spark-data)、[spark-project-model](00-appworks-plan.md#package-spark-project-model)。由应用模型提供调用，应用壳管理装载，组件负责渲染，数据空间负责执行。先验证两类来源，再以同次动作和退出结果验收。 [判断口径](00-appworks-plan.md#从现有包查建设计划)

| 交付项 | 已有功能与源码 | 优先动作 | 缺口或未证条件 | 建设与接收 |
| --- | --- | --- | --- | --- |
| [04-01-03-02-01](#04-01-03-02-01) 解析正式来源 | 有工具发布清单检查、运行池和原生页会话。[page-tool-publication.ts 288](../../packages/spark-page-delivery/src/page-tool-publication.ts#L288)、[page-runtime-pool.ts 557](../../packages/spark-app/src/router/page-runtime-pool.ts#L557)、[native-page-runtime-session.ts 116](../../packages/spark-app/src/router/native-page-runtime-session.ts#L116) | 验证复用 | 原生页来源与配置页发布证明不能通用 | 分别核真实 Vue 登记和配置三文件及共享场景的版本，混版拒载 |
| [04-01-03-02-02](#04-01-03-02-02) 接收调用 | 模型核主场景并按键解析视图，运行池构造实例。[runtime-page.ts 152](../../packages/spark-project-model/src/page/runtime-page.ts#L152)、[runtime-page.ts 433](../../packages/spark-project-model/src/page/runtime-page.ts#L433)、[page-runtime-pool.ts 654](../../packages/spark-app/src/router/page-runtime-pool.ts#L654) | 验证复用 | 零场景、可选视图缺失及必需项缺失须分验 | 静态页核零请求，可选缺项只停区块，必需项缺失不提交 |
| [04-01-03-02-03](#04-01-03-02-03) 布局与事件 | 渲染器管理加载状态，动作执行器识别保存动作。[SparkPageRenderer.vue 382](../../packages/spark-component/src/page/renderer/SparkPageRenderer.vue#L382)、[register-renderers.ts 247](../../packages/spark-component/src/components/register-renderers.ts#L247)、[action-executor.ts 548](../../packages/spark-component/src/page/actions/action-executor.ts#L548) | 验证复用 | 双实例脚本、样式与事件已按同页重载一侧验收 | 在一页重载布局，另一页继续编辑，检查监听、状态与样式 |
| [04-01-03-02-04](#04-01-03-02-04) 重核与交付 | 确认前固定原视图、原行、真实改项；返回后重核目标与许可，稳定时按原键派发一次。[captureMutationTarget · action-data.ts 418](../../packages/spark-component/src/page/actions/action-data.ts#L418)、[executePatch 捕获 · action-data.ts 486](../../packages/spark-component/src/page/actions/action-data.ts#L486)、[delete 确认后重核 · action-data.ts 372](../../packages/spark-component/src/page/actions/action-data.ts#L372)、[move 确认后重核 · action-data.ts 664](../../packages/spark-component/src/page/actions/action-data.ts#L664)、[action-executor.ts 178](../../packages/spark-component/src/page/actions/action-executor.ts#L178) | 验证复用 | 正式回执与独立重开仍待实服 | 分别换行、撤权、关闭弹窗，符合条件才发一次，并按原键返回结果 |
| [04-01-03-02-05](#04-01-03-02-05) 取消与退出 | 配置和原生路径都有释放动作，本地可撤编辑。[runtime-page.ts 478](../../packages/spark-project-model/src/page/runtime-page.ts#L478)、[native-page-runtime-session.ts 198](../../packages/spark-app/src/router/native-page-runtime-session.ts#L198)、[action-data.ts 963](../../packages/spark-component/src/page/actions/action-data.ts#L963) | 验证复用 | 撤编辑、已派发和回读失败需分开接续 | 分别在提交前后退出，接收人只核已发原次，不重发 |

2026-12-28 [第 1314 批](../data-space-retirement-ledger.md#appworks-contract-cleanup-1314)（04-01-03-02-04，合并验收通过）。按[现行三文件](../../src/services/page-design/page-design-operation-guard.ts#L37)共用项目层和页面工具的读写范围。[真实规则文件视图](../../tests/app/services/page-design-operation-guard.test.ts#L71)验证异步运行有效时仅暂存原行，失效不改原文，两种均未调用文件提交。跨层 133、10 项通过。

2026-12-26 公共包连续落地（04-01-03-02，本地已验）。页面脚本 `$page.showDesktopNotification` 走标准桌面通知组件。本轮不跑会 `listen` 的全量测试；定向与跨层、`pnpm run verify` 通过。未接实服回执。

2026-12-26 公共包连续落地（04-01-03-02，本地已验）。页面脚本 `$page.toggleFullscreen` 走标准全屏组件。本轮不跑会 `listen` 的全量测试；定向与跨层、`pnpm run verify` 通过。未接实服回执。

2026-12-26 公共包连续落地（04-01-03-02，本地已验）。页面脚本 `$page.assignUrl` / `replaceUrl` 走标准同窗口跳转组件。本轮不跑会 `listen` 的全量测试；定向与跨层、`pnpm run verify` 通过。未接实服回执。

2026-12-26 公共包连续落地（04-01-03-02，本地已验）。应用壳新标签打开走标准链接打开组件。本轮不跑会 `listen` 的全量测试；定向与跨层、`pnpm run verify` 通过。未接实服回执。

2026-12-26 公共包连续落地（04-01-03-02，本地已验）。页面脚本 `$page.openUrl` 走标准链接打开组件。本轮不跑会 `listen` 的全量测试；定向与跨层、`pnpm run verify` 通过。未接实服回执。

2026-12-26 公共包连续落地（04-01-03-02，本地已验）。页面脚本 `$page.downloadFile` 走标准文件下载组件。本轮不跑会 `listen` 的全量测试；定向与跨层、`pnpm run verify` 通过。未接实服回执。

2026-12-26 公共包连续落地（04-01-03-02，本地已验）。配置页缓存后重开选择框走标准选择组件；[旧请求关闭](../../tests/runtime/page/page-dialog-navigation.test.ts#L178)不关掉新选择。脚本中止仍关闭原选择框。本轮不跑会 `listen` 的全量测试；定向与跨层、`pnpm run verify` 通过。未接实服回执。

2026-12-20 [第 1248 批](../data-space-retirement-ledger.md#appworks-domain-packages-1248)（04-01-03-02-02）。独立页面交付包，统一三文件、场景及调用证明的正式清单、互斥与原次恢复。渲染、路由和身份装配留在原责任层。

2026-12-20 [第 1247 批](../data-space-retirement-ledger.md#appworks-capabilities-1247)（04-01-03-02-02）。渲染器在异步加载前固定本次路由。即使加载回调修改外部条件，事件仍收到原参数。工具定义和发布证明不变。

## 验收标准

2026-12-26（公共包连续落地，本地验证）。[工作流设计复制](../../src/views/app/WorkflowDesigns.vue#L775)、[数据空间列表复制 API](../../src/views/features/data-platform/data-set-management/ui/data-set-list-page.vue#L208)和[数据空间设计复制 API](../../src/views/features/data-platform/data-set-management/design/ui/use-data-set-design-graph.ts#L89)改走 `pageService.copyText`。[工作流宿主复制](../../tests/ui/views/workflow-designs.test.ts#L194)、[列表宿主复制](../../tests/runtime/data-space/catalog.test.ts#L614)和[设计页宿主复制](../../tests/runtime/page/design/native/design-page/data-space-design-page.entry-history-arrays.test.ts#L834)在宿主提供 `copyText` 时不再写浏览器剪贴板。本轮不跑会 `listen` 的全量测试；定向与跨层、`pnpm run verify` 通过。未接实服回执。

2026-12-26（公共包连续落地，本地验证）。默认页面服务的[剪贴板写入](../../packages/spark-component/src/page/services/buildPageService.ts#L160)改走标准 `DisplayClipboard`，[宿主 copyText 失败](../../packages/spark-component/src/tests/runtime/page-context-inputs.test.ts#L629)上抛且不改走默认剪贴板。[默认写入](../../packages/spark-component/src/tests/runtime/page-context-inputs.test.ts#L583)经标准封装调用 `navigator.clipboard.writeText`，[剪贴板缺失或写入拒绝](../../packages/spark-component/src/tests/runtime/page-context-inputs.test.ts#L611)明确失败。本轮不跑会 `listen` 的全量测试；定向与跨层、`pnpm run verify` 通过。未接实服回执。

2026-12-26（公共包连续落地，本地验证）。默认页面服务的[文件浏览](../../packages/spark-component/src/page/services/buildPageService.ts#L269)改走标准 `DisplayFilePicker`，[宿主 browseFiles 失败](../../packages/spark-component/src/tests/runtime/page-context-inputs.test.ts#L545)上抛且不改走默认选择器。[默认浏览](../../packages/spark-component/src/tests/runtime/page-context-inputs.test.ts#L507)保留 `accept` / `multiple`，[取消](../../packages/spark-component/src/tests/runtime/page-context-inputs.test.ts#L529)返回空数组。[未传入文件的默认上传](../../packages/spark-component/src/tests/runtime/page-context-inputs.test.ts#L562)也走同一选择器。根测试首轮有 4 项超时，独立复跑通过；定版 `--maxWorkers=3` 954 文件 21,073 项通过。未接实服回执。

2026-12-26（公共包连续落地，本地验证）。默认页面服务的[实体选择](../../packages/spark-component/src/page/services/buildPageService.ts#L261)改走标准 `DisplaySelector`，[宿主 selectEntities 失败](../../packages/spark-component/src/tests/runtime/page-context-inputs.test.ts#L485)上抛且不改走默认框。[默认选择](../../packages/spark-component/src/tests/runtime/page-context-inputs.test.ts#L250)不再调用 `window.prompt`，[取消与中止](../../packages/spark-component/src/tests/runtime/page-context-inputs.test.ts#L471)返回 `null`，[确认空选择](../../packages/spark-component/src/tests/runtime/page-context-inputs.test.ts#L464)返回空数组。根测试首轮因 worker 内存不足失败，独立复跑通过；定版 `--maxWorkers=3` 954 文件 21,068 项通过。未接实服回执。

2026-12-25（公共包连续落地，本地验证）。默认页面服务的[确认框](../../packages/spark-component/src/page/services/buildPageService.ts#L242)改走标准 `DisplayMessageBox`，[宿主 confirmService 失败](../../packages/spark-component/src/tests/runtime/page-context-inputs.test.ts#L335)上抛且不改走默认框。[默认确认、提示、输入与对话框](../../packages/spark-component/src/tests/runtime/page-context-inputs.test.ts#L366)保持取消与关闭语义，[意外失败](../../packages/spark-component/src/tests/runtime/page-context-inputs.test.ts#L400)继续上抛。根测试首轮因 worker 内存不足 1 项超时，独立复跑通过；定版 `--maxWorkers=3` 954 文件 21,063 项通过。未接实服回执。

2026-12-25（公共包连续落地，本地验证）。默认页面服务的[轻提示](../../packages/spark-component/src/page/services/buildPageService.ts#L223)改走标准 `DisplayMessage`，[宿主 messageService 失败](../../packages/spark-component/src/tests/runtime/page-context-inputs.test.ts#L257)上抛且不改走另一条提示。[默认消息](../../packages/spark-component/src/tests/runtime/page-context-inputs.test.ts#L279)出现在页面 DOM。[showLoading](../../packages/spark-component/src/page/services/buildPageService.ts#L334) 接入标准全局遮罩，[嵌套开关](../../packages/spark-component/src/tests/runtime/page-context-inputs.test.ts#L293)按次数关闭，[宿主覆盖](../../packages/spark-component/src/tests/runtime/page-context-inputs.test.ts#L318)优先且失败上抛。根测试首轮因 worker 内存不足 7 项超时，独立复跑通过；定版 `--maxWorkers=3` 954 文件 21,059 项通过。未接实服回执。

2026-12-25（公共包连续落地，本地验证）。默认页面服务的[对话框异常](../../packages/spark-component/src/tests/runtime/page-context-inputs.test.ts#L199)重新抛出，[导航失败](../../packages/spark-component/src/tests/runtime/page-context-inputs.test.ts#L212)交给调用方，[默认实体选择](../../packages/spark-component/src/tests/runtime/page-context-inputs.test.ts#L250)由标准选择器完成。`$page.navigate` 返回页面服务结果。[showLoading](../../packages/spark-component/src/page/services/buildPageService.ts#L296) 复用宿主或[全局遮罩](../../packages/spark-component/src/tests/runtime/page-context-inputs.test.ts#L318)，嵌套调用最后一次关闭才释放。根测试 `pnpm run test:run` 954 文件 21,054 项通过。未接实服回执。

2026-12-24（公共包连续落地，本地验证）。[同一调用同表命名视图](../../tests/runtime/page/spark-page-renderer-event-lifecycle.test.ts#L200)各自保留当前行、选择集和草稿；未声明场景拒绝，缺失视图返回空。根测试 `--maxWorkers=3` 953 文件 20,966 项通过。未接实服回执。

2026-12-24（公共包连续落地，本地验证）。[两个 PageRuntime 同名视图](../../tests/runtime/page/spark-page-renderer-event-lifecycle.test.ts#L139)各自解析本实例；错键拒绝；编辑隔离；释放一侧后另一侧仍可办理。根测试 `--maxWorkers=3` 953 文件 20,955 项通过。未接实服回执。

2026-12-24（公共包连续落地，本地验证）。[PageRuntime.optionalViewKeys](../../packages/spark-project-model/src/page/runtime-page.ts#L56) 与 `viewInputs` 键改为 `DataViewKey`。[同一实例重挂渲染器](../../tests/runtime/page/spark-page-renderer-event-lifecycle.test.ts#L94)保留显式当前行、选择集和编辑草稿。根测试 `--maxWorkers=3` 953 文件 20,938 项通过。未接实服回执。

2026-12-23（公共包连续落地，本地验证）。[双实例重载](../../tests/runtime/page/spark-page-renderer-event-lifecycle.test.ts#L51)同页挂两个 `PageRuntime`，重载一侧布局后另一侧脚本、样式和点击仍有效。[取消与退出](../../tests/runtime/page/save-dataset-recovery.test.ts#L739)复跑提交前退出、提交后退出和回读失败，已发事项不被当成可撤销草稿。导航、禁用条件和工具栏按钮只认显式当前行。根测试 `--maxWorkers=3` 953 文件 20,930 项通过。未接实服回执。

2026-12-24（04-01-03-02-04，本地验证）。[确认期间剩余动作](../../packages/spark-component/src/tests/runtime/action-confirmation.test.ts#L305)覆盖 host-command、append-row、set-field、navigate、message-row、discard-changes：确认时换当前行或触发行均零派发，触发行与当前行不同时仍按原目标办理。根测试 `--maxWorkers=3` 953 文件 20,986 项通过。未接实服回执。

2026-12-23（04-01-03-02-04，本地验证）。[确认重核反例](../../packages/spark-component/src/tests/runtime/action-confirmation.test.ts#L146)覆盖 `delete`、`patch`、`move`：确认期间换当前行或触发行、改选中行、撤销行或字段写许可、改写声明 patch、取消或关闭弹窗，均零 `removeRow` / `editRowById` / `moveTreeNode`。稳定对照只按原键 `0` 派发一次。独立 `confirm` 包装后仍核首次捕获，内层不改认新目标。[patch](../../packages/spark-component/src/page/actions/action-data.ts#L485)在弹窗前固定静态改项，返回后只核这份捕获。定向 4 文件 582 项、组件包 39 文件 423 项、根测试 `--maxWorkers=3` 953 文件 20,927 项通过。未接实服回执。

2026-12-20 [第 1246 批](../data-space-retirement-ledger.md#appworks-shared-host-1246)（04-01-03-02-01，本地已验）。接收项目模型的内置只读工具，按原实例交付。正式发布、工作文件和按需单文件解析仍按各自来源核对。本地浏览器比对 30 个工具、55 个根节点，释放一份后同页另一实例仍可用。

2026-12-19 第 1219 批（04-01-03-02-01）。[运行池](../../packages/spark-app/src/router/page-runtime-pool.ts#L600)和运行实例统一使用 `verifyLoad`。按发布来源装配配置页时，[缺少复核](../../packages/spark-project-model/src/page/runtime-page.ts#L340)在工具文件和场景加载前拒绝。装配结束仍在交付前复核，拒绝即释放，原生页、设计及预览保持各自合同。[缺复核反例](../../packages/spark-project-model/src/tests/page-runtime.test.ts#L142)改前误成功，改后包内 131 项和宿主发布 105 项通过。[阶段证据](../data-space-retirement-ledger.md#appworks-runtime-1219)另列真实会话的入口类型，正式发布须用能实际装配该配置页的获准节点复验。

2026-12-18 第 1030 批（04-01-03-02，五项本地合并复验）。同一源码版本下分段验证下列交接，正式工单贯通仍由[上级实际使用](04-01-03-page-delivery.md#04-01-03-03)核验。

| 环节 | 验收观察 | 交给下一环节的限制 |
| --- | --- | --- |
| 来源 | [配置页](../../tests/runtime/page/runtime/page-runtime-publication-generation.test.ts#L745)复用同一已发布页面时区分节点输入，临时版本在批读前拒绝。[切到 Vue 页](../../tests/app/features/application/smart-bid/domain/content-authoring-host.test.ts#L709)销毁原数据集，独立发出两次查询，两侧零保存。 | 后者使用标书编制宿主和测试数据，仅证明切换与重新查询。 |
| 调用 | [静态原生页](../../packages/spark-app/src/tests/native-page-runtime-session.test.ts#L237)拒绝多余输入后仍零场景加载。[可选输入](../../tests/runtime/data-space/formal-owner/data-space-detached-native-lifecycle.test.ts#L457)不跟随同名替代视图。 | 可选区块不替换原绑定，缺项不扩大授权。 |
| 事件 | [行事件](../../tests/ui/component/zero-code-events.test.ts#L489)按实际触发行核可读字段。[同键工单](../../tests/ui/component/host-command-result.test.ts#L90)仅原查询行交出键 42，异源行、变键及修改后的整行均零调用。 | 夹具键只能验证动作取值，不能单独作为跨企业引用。 |
| 确认与返回 | [确认框](../../tests/runtime/page/page-dialog-navigation.test.ts#L84)拒绝未知决定。[命令返回](../../tests/ui/component/host-command-result.test.ts#L156)原列表仍有效时刷新一次，替换、迟到、失败均不刷新替代视图。 | 测试注入宿主命令。跨页输出还须核正式接收方、来源调用、允许字段、重复通知与回读状态。 |
| 退出 | [关闭标签](../../tests/runtime/page/runtime/page-runtime-tabs.test.ts#L636)隔离监听异常。[已发后退出](../../tests/runtime/page/api-provider/api-pages.providers-and-receipts.test.ts#L358)保留原次未知状态。 | 退出只终止旧界面消费，不补发、不宣布回滚。 |

2026-12-18 第 1029 批（04-01-03-02-05，本地跨层验证）。[外部草稿](../../packages/spark-project-model/src/page/runtime-page.ts#L280)替换失败仍由原来源拦截未保存退出。重载和销毁先注销登记，再逐个解除监听。即使解除时抛错，[同键重挂](../../packages/spark-project-model/src/tests/page-runtime.test.ts#L203)也不接收旧通知，[关闭标签](../../tests/runtime/page/runtime/page-runtime-tabs.test.ts#L636)仍释放本次数据集。外部来源自身可能仍保留失效回调。[已发后释放视图](../../tests/runtime/page/api-provider/api-pages.providers-and-receipts.test.ts#L358)保留原次未知结果，[重新读取](../../tests/runtime/page/api-provider/api-scenarios.test.ts#L131)不重发。工单正式回执和接续人回读仍待实服验证。

2026-12-18 第 1028 批（04-01-03-02-04，本地跨层验证）。[确认服务](../../packages/spark-component/src/page/services/buildPageService.ts#L39)只接收布尔决定或明确的 confirm、cancel、close 字符串及相应 action 对象。取消与关闭沿用取消分支。空值、数字、未知对象及非约定状态均报错，阻断确认、取消和成功续接。[动作反例](../../packages/spark-component/src/tests/runtime/action-confirmation.test.ts#L11)核错误提示与两个分支，[页面按钮](../../tests/runtime/page/page-dialog-navigation.test.ts#L84)核未知结果零跳转。原目标与权限仍由各执行器复核。

2026-12-18 第 1027 批（04-01-03-02-03，本地跨层验证）。[脚本组件访问](../../packages/spark-component/src/page/context/buildPageContext.ts#L73)按本次登记提供标准组件方法。脚本提前取走方法后，调用时仍核原页面、当前激活状态和原登记。按 ID、按类型取同一登记共享方法，两个组件即使共用一个 API 对象也各自失效。[包内复测](../../packages/spark-component/src/tests/runtime/page-context-inputs.test.ts#L111)核停用、恢复、同键重登与中止。[脚本重载](../../tests/runtime/page/page-components-access.test.ts#L248)核重载和释放后旧方法零执行，新实例正常。只拦截后续调用，已发动作仍归原次。

2026-12-18 第 1026 批（04-01-03-02-02，本地验证）。[原生功能页](../../src/views/features/shared/runtime/use-feature-page-runtime.ts#L229)在页面准备前固定已装配的可选视图，延后场景首次装配后再定位。即使没有节点输入，[同名替换](../../tests/runtime/data-space/formal-owner/data-space-detached-native-lifecycle.test.ts#L457)也不接续原调用，首读结束时复查视图。[视频号页面](../../tests/runtime/application/mp-open/independent-feature-reads.test.ts#L345)在账号查询中移除账号表，迟到结果不显示，账号区提示视图变化，运营号区保留原查询结果，两区各查一次。

2026-12-18 第 1025 批（04-01-03-02-01，本地验证）。[第一版共享场景校验](../../packages/spark-page-delivery/src/page-tool-publication.ts#L288)覆盖新建快照、生成发布清单与按版本重开。正文中的场景身份须与原引用相符，表集合须为对象。[文件及清单摘要均匹配的反例](../../tests/app/services/project/page-tool-publication.test.ts#L56)核错场景、表集合错误、空对象和损坏文本。错场景零归档。历史在途快照沿原次查证，发布时仍核正文。第二、三版 Dataset 和 Vue 来源保持独立。

2026-12-16 第 700 批（04-01-03-02-05，本地验证）。[原生会话换目标](../../packages/spark-app/src/router/native-page-runtime-session.ts#L140)先核原调用能否退出，阻断时保留原实例和绑定。同身份仍可重用，[明确放弃草稿](../../packages/spark-app/src/tests/native-page-runtime-session.test.ts#L188)后才更换目标。[原视图正在提交](../../tests/runtime/data-space/lowcode-runtime-scenario-loader.test.ts#L1376)时不得替换。[页面内容退出检查](../../packages/spark-project-model/src/page/runtime-page.ts#L262)分别提示等待提交、核验原提交或处理未保存编辑。[内容回执](../../packages/spark-project-model/src/tests/page-runtime.test.ts#L710)与[关闭标签](../../tests/runtime/page/runtime/page-runtime-tabs.test.ts#L588)验证结果未知时保留原提交文本，不能按本地草稿取消，采用原次回读后解除限制，写入只调用一次。强制切域仍释放原实例。模拟回读不代表正式业务验收。

2026-12-16 第 699 批（04-01-03-02-04，本地验证）。[确认前固定分支](../../packages/spark-component/src/page/actions/action-executor.ts#L949)记录动作类型、成功续接及确认提示，返回后按实际选择核对原分支。即使另一分支已通过原目标核验，也不能在等待期间换到当前选择。[嵌套确认与续接](../../packages/spark-component/src/tests/runtime/action-confirmation.test.ts#L5)验证调换、未变及仅未选分支变化。[宿主命令](../../tests/ui/component/host-command-result.test.ts#L178)在确认和取消分支互换后分别验证零派发。已发业务结果仍归原次，未验证实服回执。

2026-12-16 第 698 批（04-01-03-02-03，本地验证）。[脚本渲染事件](../../packages/spark-component/src/page/renderer/SparkPageRenderer.vue#L153)在执行前先核原渲染仍有效且标签处于激活状态，异步完成只刷新原激活期的有效页面。[嵌套按钮](../../tests/runtime/page/spark-page-renderer-event-lifecycle.test.ts#L19)保留旧 DOM 引用派发可取消事件，缓存停用时不执行，激活后恢复，替换运行实例及卸载后旧按钮均不能执行脚本。原实例仍由宿主管理，已发操作不因页面退出撤回。

2026-12-16 第 697 批（04-01-03-02-02，本地验证）。[原生会话](../../packages/spark-app/src/router/native-page-runtime-session.ts#L132)先由调用模型核验并冻结场景参数，再据此判断复用。[参数反例](../../packages/spark-app/src/tests/native-page-runtime-session.test.ts#L159)拒绝非有限数，不让序列化结果命中已有的显式 null，保留原实例，改为 0 则换实例。[场景加载器](../../tests/runtime/data-space/lowcode-runtime-scenario-loader.test.ts#L1368)核命名视图实收 null 与 false，原定义只读一次。[静态页](../../packages/spark-app/src/tests/native-page-runtime-session.test.ts#L176)拒绝未声明输入且场景装配数为零。[原生区块](../../tests/runtime/data-space/formal-owner/data-space-detached-native-lifecycle.test.ts#L183)复验可选设备缺失时主查询保留，必需选项缺失时首读为零。上述夹具不证明正式企业绑定。

2026-12-16 第 696 批（04-01-03-02-01，本地验证）。[运行来源](../../packages/spark-project-model/src/page/runtime-page.ts#L484)在静态传入及异步解析后均拒绝把 preview: 临时版本、working 或 working: 工作稿当成页面发布版本，预览标记后须有实际修订。[原生页](../../packages/spark-project-model/src/tests/page-runtime.test.ts#L697)即使有发布引用也须核对版本。[配置页](../../tests/runtime/page/runtime/page-runtime-publication-generation.test.ts#L847)在三文件批读与场景装配前拒绝临时版本，二者调用次数均为零。共享场景快照仍按发布清单独立核验。此检查不能证明部署版本或企业采用。

2026-12-14 第 410 批（04-01-03-02-04、05，本地验证）。表单校验完成时复核原视图和行，[列表及卡片](../../packages/spark-component/src/components/containers/data-views/zero-code-shared.ts#L56)点击只向原视图交付选择，[树展开](../../packages/spark-component/src/components/containers/data-views/RendererTree/zero-code.ts#L292)逐次核验原视图与选择。表单、详情、列表、卡片、树的独立 API 在组件释放后停止操作。[五类容器](../../packages/spark-component/src/tests/runtime/view-runtime-state.test.ts#L146)验证同键换视图和有效调用，[列表挂载](../../tests/ui/renderer/renderer-list-section.test.ts#L501)验证卸载后旧读取失效。

2026-12-14 第 409 批（04-01-03-02-04、05，本地验证）。[容器方法](../../packages/spark-component/src/components/containers/data-views/zero-code-shared.ts#L33)随组件作用域失效，共享视图由原宿主持有。[增删改](../../packages/spark-component/src/components/containers/support/crud/base-crud-methods.ts#L35)在业务回调返回后重核原视图，[表格](../../packages/spark-component/src/components/containers/data-views/RendererTable/zero-code.ts#L113)树展开不再选中替代视图同键行。[切换与释放](../../packages/spark-component/src/tests/runtime/view-runtime-state.test.ts#L128)验证未派发增删改；[真实表格重挂](../../tests/ui/renderer/data-table/renderer-table-auto-columns.test.ts#L442)保留活视图，旧方法零查询、不能改行，新表格正常选择。已发操作仍归原视图，未验实服。

2026-12-14 第 408 批（04-01-03-02-03、05，本地验证）。[组件 API 登记](../../packages/spark-component/src/core/useSparkComponent.ts#L512)使用实例登记时的上下文 ID 和登记表，卸载后旧回调不能重新登记。[双匿名组件](../../packages/spark-component/src/tests/capability/capability-system.test.ts#L169)按各自 ID 查询，逐个卸载不影响另一实例。[渲染重载](../../tests/runtime/page/spark-page-renderer-binding.test.ts#L997)替换页面容器，旧节点不属于新页面。登记表清理不证明此前取走的方法失效。

2026-12-14 第 407 批（04-01-03-02-03、05，本地验证）。[脚本查询](../../packages/spark-component/src/page/context/buildPageContext.ts#L116)在访问组件登记表、容器及子元素前核对原调用。[脚本重载](../../tests/runtime/page/page-components-access.test.ts#L248)复用同一登记表、组件 ID 和容器，旧调用无法查到新组件和新按钮，新脚本正常操作，释放后停止访问。[中止验证](../../packages/spark-component/src/tests/runtime/page-context-inputs.test.ts#L21)覆盖保存的七个查询入口。已交付对象的生命周期另核。

2026-12-14 第 406 批（04-01-03-02-04、05，本地验证）。[脚本宿主命令](../../packages/spark-component/src/page/context/buildPageContext.ts#L221)派发和完成时核发起标签的同一次激活、调用及宿主；停用后不再交付旧结果，已发操作仍归宿主。[页面挂载](../../tests/runtime/page/page-dialog-navigation.test.ts#L14)验证切走、返回、关闭均不触发原初始化查询，独立重开可查询。[失败回传](../../packages/spark-component/src/tests/runtime/page-context-inputs.test.ts#L66)验证当前错误原样返回、停用不派发。未证明实服原次回读。

2026-12-14 第 252 批（04-01-03-02，接收 05-02）。修复阶段回归中旧夹具的调用归属。工作流面板与来源编辑器在同一页面复用场景，工作流详情独立装配设计数据集，Excel 设计及延迟物理来源同属一次调用。跨调用仍[拒绝共享](../../packages/spark-project-model/src/tests/page-runtime.test.ts#L11)。关闭测试登记实际未保存状态，拒绝关闭后解除状态再核释放。原 9 个失败文件纳入 33 文件 543 例复验，结果见[组件接收](05-02-interaction.md#验收标准)。

2026-12-14 第 231 批（04-01-03-02，本地验证）。[首次和按需装配](../../packages/spark-project-model/src/page/runtime-page.ts#L322)先按对象身份确认本次独占，再由[路由宿主](../../packages/spark-app/src/router/page-runtime-pool.ts#L758)绑定当代查询守卫。失败只回收本次取得的对象。[重复交付反例](../../packages/spark-project-model/src/tests/page-runtime.test.ts#L11)覆盖首次、按需、迟到及同批独立场景清理。不同调用使用同名场景合法，复用运行对象须拒绝。

2026-12-13 第三十一批（页面运行，1 批）核内容变更通知与请求结果。一个订阅异常不得阻断其他订阅、阻止有效派发或改写原次结果；派发前释放不得启动请求。 四项反例转绿，包内 347 项通过，跨层运行时 53 项与预览 17 项通过。

配置查询页打开 Vue 分派页。测试静态零请求、缺可选视图及确认后目标变化。分别检查新开、取消和已发后退出。

让当前行停在另一条记录，再从工单 K 的行按钮发起确认。确认后、实际派发前换目标或撤权，旧确认不得办理新目标。重核失败零派发，原次已发则只核验原次。

## 异常与恢复

混版时只停受影响页面。退出后原操作继续核验，原调用失效不得向新页面回填。
