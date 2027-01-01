# 05-01-03-02 实现标准组件绑定

[05-01-03 标准组件包](05-01-03-standard-components.md) · [合同与依赖](05-01-03-standard-components.md#责任与前置) · [节点标准](../../docs/architecture/appworks-project-planning/README.md#节点格式)

[工作内容](#工作内容) · [现状与建设计划](#现状与建设计划) · [验收标准](#验收标准)

## 目标与边界

交付组件定义、实例隔离、属性绑定、选择与事件反馈。配置页和 Vue 页各自消费获准字段和事件。

## 责任与前置

**标准组件维护人** 牵头。正式字段声明、事件目标及权限状态。先按上级合同核对依赖和适用版本。

## 工作内容

| 编号 | 功能 | 输入 | 办理 | 输出与接收方 | 失败判定 |
| --- | --- | --- | --- | --- | --- |
| 05-01-03-02-01 <a id="05-01-03-02-01"></a> | 登记能力 | 正式组件、属性、事件和动作声明 | 由构建工具核扫描结果和公共名称，发布可选组件说明 | 人工和 AI 获得一致的能力版本 | 构建插件承担运行期业务权限 |
| 05-01-03-02-02 <a id="05-01-03-02-02"></a> | 实例与视图 | 页面实例、视图标识和字段 | 解析 dataViewKey、dataMember、dataField，按实例绑定 | 表格和表单读取同一调用的正式视图 | 退回首个视图或手传数组 |
| 05-01-03-02-03 <a id="05-01-03-02-03"></a> | 展示与输入 | 字段许可、必填规则和编辑态 | 独立处理读、脱敏、隐藏、写和必填，按原字段反馈错误 | 页面拿到获准变化 | 用必填替代读取许可 |
| 05-01-03-02-04 <a id="05-01-03-02-04"></a> | 事件与销毁 | 触发行、选择集和动作意图 | 冻结真实交互对象并向页面回送，销毁时清理订阅 | 动作接收原目标，其他实例不受影响 | 组件越过页面直接保存 |

## 交付与接收

实现分工见[当前实现与差距](../../docs/architecture/code-map/README.md#project-p05)。先由本项目验证组件实例与两个应用复用，再由[05-02 展示、输入、选择与反馈](05-02-interaction.md)接收。核对实际调用的版本、输入、结果及下游使用。

### 现状与建设计划

直接参与的包有[spark-component](00-appworks-plan.md#package-spark-component)、[vite-plugin-spark-catalog](00-appworks-plan.md#package-vite-plugin-spark-catalog)。组件包管运行，目录插件管构建输入。先对齐同版能力说明，再由两种页面核字段、事件与实例释放。 [判断口径](00-appworks-plan.md#从现有包查建设计划)

| 交付项 | 已有功能与源码 | 优先动作 | 缺口或未证条件 | 建设与接收 |
| --- | --- | --- | --- | --- |
| [05-01-03-02-01](#05-01-03-02-01) 登记能力 | 构建侧选扫描范围并命名，运行侧注册渲染器。[vite.config.ts 157](../../vite.config.ts#L157)、[vite-plugin-spark-components.ts 274](../../tools/vite-plugin-spark-components.ts#L274)、[register-renderers.ts 247](../../packages/spark-component/src/components/register-renderers.ts#L247) | 验证复用 | 构建命中不能证明目录和运行组件一致 | 逐项核扫描、排除、重名、注册与指南，人工和 AI 选用同版组件 |
| [05-01-03-02-02](#05-01-03-02-02) 实例与视图 | 有视图键解析、本次调用查视图和表格消费。[data-view-key.ts 230](../../packages/spark-data/src/core/data-view-key.ts#L230)、[runtime-page.ts 433](../../packages/spark-project-model/src/page/runtime-page.ts#L433)、[RendererTable.vue 16](../../packages/spark-component/src/components/containers/data-views/RendererTable/RendererTable.vue#L16) | 验证复用 | 缺场景、重名视图及跨实例引用需联验 | 让两个页面同时绑定同名视图，错键拒绝，编辑只影响原实例 |
| [05-01-03-02-03](#05-01-03-02-03) 展示与输入 | 行许可、字段访问和文本输入有实际消费者。本窗首写预检明确拒绝且未派发时保留原行修正。四个文件控件值均为字符串。数字框未设限时按实际有限数值交由模型校验，显式上下限和只读约束保留。[FieldNumber.vue 118](../../packages/spark-component/src/components/fields/data-components/value/FieldNumber/FieldNumber.vue#L118)、[useDataViewRecordEditing.ts 222](../../packages/spark-component/src/components/containers/support/crud/useDataViewRecordEditing.ts#L222)、[row-permission.ts 52](../../packages/spark-data/src/query/formal-owner/model/row-permission.ts#L52)、[useFieldPermission.ts 98](../../packages/spark-component/src/components/fields/context/useFieldPermission.ts#L98)、[FieldText.vue 56](../../packages/spark-component/src/components/fields/data-components/text/FieldText/FieldText.vue#L56) | 核定合同 | 缺授权结果与显式空授权的行为需正式确认 | 按字段逐项验隐藏、脱敏、只读、必填和写入，禁止自行扩大许可<br>验证用例　[field-basic-value-controls.test.ts 722](../../tests/ui/field/value/field-basic-value-controls.test.ts#L722)、[file-field-value-props.test.ts 35](../../packages/spark-component/src/tests/runtime/file-field-value-props.test.ts#L35) |
| [05-01-03-02-04](#05-01-03-02-04) 事件与销毁 | 表格捕获选择，按钮调用处理函数，运行实例可释放。[RendererTable.vue 616](../../packages/spark-component/src/components/containers/data-views/RendererTable/RendererTable.vue#L616)、[RendererButton.vue 272](../../packages/spark-component/src/components/containers/layout/action/RendererButton/RendererButton.vue#L272)、[runtime-page.ts 478](../../packages/spark-project-model/src/page/runtime-page.ts#L478) | 验证复用 | 异步确认后原目标可能变化 | 触发行与当前行设为不同对象，确认时切行或销毁，核零误提交 |

2026-12-28 [第 1314 批](../data-space-retirement-ledger.md#appworks-contract-cleanup-1314)（05-01-03-02-03，合并验收通过）。[下拉字段](../../tests/ui/field/choice/field-select.test.ts#L67)核值与名称、数字和文本零、清空及取消。[共享属性的 15 组类型检查](../../packages/spark-component/src/tests/field-shared-props.typecheck.ts#L40)由组件包与主项目共同编译。跨层 5、4 项通过，权限与选项视图生命周期用例保留。

2026-12-26 公共包连续落地（05-01-03-02，本地已验）。标准组件包登记 [r-desktop-notification](../../packages/spark-component/src/components/register-renderers.ts#L187)。[注册反例](../../packages/spark-component/src/tests/runtime/page-context-inputs.test.ts#L870)核该组件进入运行登记。默认桌面通知由 [showDisplayDesktopNotification](../../packages/spark-component/src/components/display/non-data-components/feedback/DisplayDesktopNotification/show-display-desktop-notification.ts#L53) 持有。本轮不跑会 `listen` 的全量测试；定向与跨层、`pnpm run verify` 通过。未接实服回执。

2026-12-26 公共包连续落地（05-01-03-02，本地已验）。标准组件包登记 [r-fullscreen](../../packages/spark-component/src/components/register-renderers.ts#L185)。[注册反例](../../packages/spark-component/src/tests/runtime/page-context-inputs.test.ts#L825)核该组件进入运行登记。默认全屏由 [toggleDisplayFullscreen](../../packages/spark-component/src/components/display/non-data-components/feedback/DisplayFullscreen/show-display-fullscreen.ts#L18) 持有。本轮不跑会 `listen` 的全量测试；定向与跨层、`pnpm run verify` 通过。未接实服回执。

2026-12-26 公共包连续落地（05-01-03-02，本地已验）。标准组件包登记 [r-location](../../packages/spark-component/src/components/register-renderers.ts#L183)。[注册反例](../../packages/spark-component/src/tests/runtime/page-context-inputs.test.ts#L758)核该组件进入运行登记。默认同窗口跳转由 [assignDisplayLocation](../../packages/spark-component/src/components/display/non-data-components/feedback/DisplayLocation/show-display-location.ts#L48) 持有。本轮不跑会 `listen` 的全量测试；定向与跨层、`pnpm run verify` 通过。未接实服回执。

2026-12-26 公共包连续落地（05-01-03-02，本地已验）。[应用导航新标签](../../packages/spark-app/src/navigation/useNavigation.ts#L635)与[外链页新标签打开](../../packages/spark-app/src/router/external-link-frame-page.ts#L165)改走公开的 `openDisplayLink`。本轮不跑会 `listen` 的全量测试；定向与跨层、`pnpm run verify` 通过。未接实服回执。

2026-12-26 公共包连续落地（05-01-03-02，本地已验）。标准组件包登记 [r-link-opener](../../packages/spark-component/src/components/register-renderers.ts#L181)。[注册反例](../../packages/spark-component/src/tests/runtime/page-context-inputs.test.ts#L713)核该组件进入运行登记。默认打开链接由 [openDisplayLink](../../packages/spark-component/src/components/display/non-data-components/feedback/DisplayLinkOpener/show-display-link-opener.ts#L34) 持有。页面服务默认路径调用该封装。本轮不跑会 `listen` 的全量测试；定向与跨层、`pnpm run verify` 通过。未接实服回执。

2026-12-26 公共包连续落地（05-01-03-02，本地已验）。标准组件包登记 [r-file-download](../../packages/spark-component/src/components/register-renderers.ts#L179)。[注册反例](../../packages/spark-component/src/tests/runtime/page-context-inputs.test.ts#L660)核该组件进入运行登记。默认文件下载由 [downloadDisplayFile](../../packages/spark-component/src/components/display/non-data-components/feedback/DisplayFileDownload/show-display-file-download.ts#L19) 持有。页面服务默认路径调用该封装。本轮不跑会 `listen` 的全量测试；定向与跨层、`pnpm run verify` 通过。未接实服回执。

2026-12-26 公共包连续落地（05-01-03-02，本地已验）。应用壳 [App.vue](../../src/App.vue#L173) 不再注入宿主 `showDialog`/`selectEntities` 覆盖。生产对话框走标准消息框，实体选择走已登记的 `r-selector`。spark-app 删除重复的 `AppPageUiHost`。本轮不跑会 `listen` 的全量测试；定向与跨层、`pnpm run verify` 通过。未接实服回执。

2026-12-26 公共包连续落地（05-01-03-02，本地已验）。原生页复制改接已登记的 `r-clipboard` 页面服务路径。[工作流设计](../../src/views/app/WorkflowDesigns.vue#L775)、[数据空间列表](../../src/views/features/data-platform/data-set-management/ui/data-set-list-page.vue#L208)和[数据空间设计](../../src/views/features/data-platform/data-set-management/design/ui/data-set-design-page.vue#L373)消费 `pageService.copyText`，不再直调 `navigator.clipboard`。本轮不跑会 `listen` 的全量测试；定向与跨层、`pnpm run verify` 通过。未接实服回执。

2026-12-26 公共包连续落地（05-01-03-02，本地已验）。标准组件包登记 [r-clipboard](../../packages/spark-component/src/components/register-renderers.ts#L178)。[注册反例](../../packages/spark-component/src/tests/runtime/page-context-inputs.test.ts#L609)核该组件进入运行登记。默认剪贴板写入由 [copyDisplayClipboard](../../packages/spark-component/src/components/display/non-data-components/feedback/DisplayClipboard/show-display-clipboard.ts#L19) 持有。页面服务默认路径调用该封装，不再由 `buildPageService` 直调 `navigator.clipboard`。本轮不跑会 `listen` 的全量测试；定向与跨层、`pnpm run verify` 通过。未接实服回执。

2026-12-26 公共包连续落地（05-01-03-02，本地已验）。标准组件包登记 [r-file-picker](../../packages/spark-component/src/components/register-renderers.ts#L177)。[注册反例](../../packages/spark-component/src/tests/runtime/page-context-inputs.test.ts#L533)核该组件进入运行登记。默认文件选择由 [openDisplayFilePicker](../../packages/spark-component/src/components/display/non-data-components/feedback/DisplayFilePicker/show-display-file-picker.ts#L26) 持有。页面服务默认路径调用该封装，不再由 `buildPageService` 直接创建文件 `input`。`r-file-browser`、`r-upload`、`r-file-path` 仍是字段组件。根测试首轮有超时未定版；独立复跑超时文件通过后，定版 `--maxWorkers=3` 954 文件 21,073 项通过。未接实服回执。

2026-12-26 公共包连续落地（05-01-03-02，本地已验）。标准组件包登记 [r-selector](../../packages/spark-component/src/components/register-renderers.ts#L174)。[注册反例](../../packages/spark-component/src/tests/runtime/page-context-inputs.test.ts#L474)核该组件进入运行登记。默认实体选择由 [openDisplaySelector](../../packages/spark-component/src/components/display/non-data-components/feedback/DisplaySelector/show-display-selector.ts#L149) 持有。页面服务默认路径调用该封装，不再使用 `window.prompt`。`r-select` 仍是字段下拉，`r-entity-picker` 仍是字段选择器，`r-dialog` 仍是布局容器。根测试首轮因 worker 内存不足未定版；独立复跑失败文件通过后，定版 `--maxWorkers=3` 954 文件 21,068 项通过。未接实服回执。

2026-12-25 公共包连续落地（05-01-03-02，本地已验）。标准组件包登记 [r-message-box](../../packages/spark-component/src/components/register-renderers.ts#L173)。[注册反例](../../packages/spark-component/src/tests/runtime/page-context-inputs.test.ts#L361)核该组件进入运行登记。Element Plus 确认、提示和输入框由 [openDisplayConfirm](../../packages/spark-component/src/components/display/non-data-components/feedback/DisplayMessageBox/show-display-message-box.ts#L45) 等封装持有。页面服务默认路径调用这些封装，不再直调 `ElMessageBox`。`r-alert` 仍是页内提示条，`r-dialog` 仍是布局容器。根测试首轮因 worker 内存不足未定版；独立复跑超时文件通过后，定版 `--maxWorkers=3` 954 文件 21,063 项通过。未接实服回执。

2026-12-25 公共包连续落地（05-01-03-02，本地已验）。标准组件包登记 [r-message 与 r-loading](../../packages/spark-component/src/components/register-renderers.ts#L170)。[注册反例](../../packages/spark-component/src/tests/runtime/page-context-inputs.test.ts#L282)核两类组件进入运行登记。Element Plus 轻提示由 [showDisplayMessage](../../packages/spark-component/src/components/display/non-data-components/feedback/DisplayMessage/show-display-message.ts#L13) 持有，全局遮罩由 [openDisplayLoading](../../packages/spark-component/src/components/display/non-data-components/feedback/DisplayLoading/show-display-loading.ts#L16) 持有。页面服务默认路径调用这两处，不再直调 `ElMessage`。根测试首轮因 worker 内存不足未定版；独立复跑超时文件通过后，定版 `--maxWorkers=3` 954 文件 21,059 项通过。未接实服回执。

2026-12-25 公共包连续落地（05-01-03-02，本地已验）。[工具栏按钮不按自动首选行隐藏](../../tests/ui/renderer/layout/renderer-toolbar.test.ts#L916)，[链接与按钮同样只认显式行](../../tests/ui/renderer/renderer-link-permission.test.ts#L187)。表单按钮仍按表单当前行核许可。[RendererButton.vue 122](../../packages/spark-component/src/components/containers/layout/action/RendererButton/RendererButton.vue#L122) 与 [RendererLink.vue 63](../../packages/spark-component/src/components/containers/layout/navigation/RendererLink/RendererLink.vue#L63) 不再把自动首选当作许可范围。[对话框失败](../../packages/spark-component/src/tests/runtime/page-context-inputs.test.ts#L230)、[导航失败](../../packages/spark-component/src/tests/runtime/page-context-inputs.test.ts#L243)向调用方报告异常。[默认选择器](../../packages/spark-component/src/tests/runtime/page-context-inputs.test.ts#L281)不依赖浏览器输入框，取消与异常分开处理。[全局加载](../../packages/spark-component/src/tests/runtime/page-context-inputs.test.ts#L349)按嵌套次数关闭。配置页打开后[按原服务商键显式选中认证行](../../tests/runtime/page/api-provider/api-pages.providers-and-receipts.test.ts#L171)。根测试 `pnpm run test:run` 954 文件 21,054 项通过。未接实服回执。

2026-12-25 公共包连续落地（05-01-03-02，本地已验）。[文件字段与实体选择缺页面服务](../../packages/spark-component/src/tests/runtime/file-field-actions.test.ts#L21)明确失败，不再返回空数组或 `null`。根测试 `--maxWorkers=3` 954 文件 21,034 项通过。未接实服回执。

2026-12-25 公共包连续落地（05-01-03-02，本地已验）。[缺页面服务、路由或弹窗](../../packages/spark-component/src/tests/runtime/action-confirmation.test.ts#L680)时动作执行器明确失败。[action-executor.ts 77](../../packages/spark-component/src/page/actions/action-executor.ts#L77) 不再对这类缺口静默返回。根测试 `--maxWorkers=3` 953 文件 21,031 项通过。未接实服回执。

2026-12-25 公共包连续落地（05-01-03-02，本地已验）。[无视图刷新按钮](../../tests/ui/renderer/layout/renderer-toolbar.test.ts#L1029)点击后提示“数据视图未就绪”，不再静默返回。[dispatchClick](../../packages/spark-component/src/components/containers/layout/action/RendererButton/RendererButton.vue#L264) 对内置动作一律交给执行器反馈。根测试 `--maxWorkers=3` 953 文件 21,016 项通过。未接实服回执。

2026-12-25 公共包连续落地（05-01-03-02，本地已验）。[保存按钮按声明视图核许可](../../tests/ui/renderer/layout/renderer-toolbar.test.ts#L959)：继承工具栏视图可写、声明的 `other` 视图撤写后按钮禁用。[无继承视图的保存按钮](../../tests/ui/renderer/layout/renderer-toolbar.test.ts#L993)按 `scenarioId` 派发，不再静默吞掉点击。[hostActionDisabled](../../packages/spark-component/src/components/containers/layout/action/RendererButton/useActionButtonRuntime.ts#L126) 对 `save-dataset` 走场景范围许可。根测试 `--maxWorkers=3` 953 文件 21,005 项通过。未接实服回执。

2026-12-24 公共包连续落地（05-01-03-02-04，本地已验）。[确认期间剩余动作](../../packages/spark-component/src/tests/runtime/action-confirmation.test.ts#L388)在触发行与当前行不同时按声明取原目标；确认时切行后零误提交。根测试 `--maxWorkers=3` 953 文件 20,986 项通过。未接实服回执。

2026-12-24 公共包连续落地（05-01-03-02-02，本地已验）。[同一调用同表命名视图](../../tests/runtime/page/spark-page-renderer-event-lifecycle.test.ts#L200)一侧改当前行、选择集和草稿后，另一侧保持原值。根测试 `--maxWorkers=3` 953 文件 20,966 项通过。未接实服回执。

2026-12-24 公共包连续落地（05-01-03-02-04，本地已验）。[工具栏宿主命令](../../tests/ui/renderer/layout/renderer-toolbar.test.ts#L822)在自动首选时禁用且零派发，显式选中后只派发原键一次。[新增继承反例](../../tests/runtime/data-view/explicit-selection-actions.test.ts#L623)在自动首选时零 `addRow`，显式选中 B 后只按 B 继承一次。根测试 `--maxWorkers=3` 953 文件 20,959 项通过。未接实服回执。

2026-12-24 公共包连续落地（05-01-03-02-04，本地已验）。[工具栏多选权限](../../packages/spark-component/src/components/containers/layout/action/RendererButton/RendererButton.vue#L120)对 `delete-selected`/`patch-selected` 只认显式选择；自动勾选 A 时按钮禁用且零派发，显式勾选无权行 B 仍禁用，显式勾选 A 后只删原键一次。表单编辑按钮继续按当前行核许可。根测试 `--maxWorkers=3` 953 文件 20,957 项通过。未接实服回执。

2026-12-24 公共包连续落地（05-01-03-02-02，本地已验）。[两个页面同时绑定同名视图](../../tests/runtime/page/spark-page-renderer-event-lifecycle.test.ts#L139)时，`resolveView` 只返回本实例视图；错场景键拒绝；一侧改当前行、选择集和草稿不影响另一侧；释放一侧后另一侧仍可编辑。根测试 `--maxWorkers=3` 953 文件 20,955 项通过。未接实服回执。

2026-12-24 公共包连续落地（05-01-03-02-04，本地已验）。[宿主命令行参数](../../packages/spark-component/src/page/actions/action-executor.ts#L102) 有触发行用触发行，否则只认显式当前行。[工具栏宿主命令](../../tests/ui/renderer/layout/renderer-toolbar.test.ts#L822) 在自动首选下零派发，显式选中后只派发原键一次。

2026-12-23 公共包连续落地（05-01-03-02-04，本地已验）。[RendererButton](../../packages/spark-component/src/components/containers/layout/action/RendererButton/RendererButton.vue#L105) 行内按钮仍用本次触发行；无行作用域的工具栏按钮不把自动当前行当作动作目标。[工具栏反例](../../tests/ui/renderer/layout/renderer-toolbar.test.ts#L780) 覆盖自动首选时删除当前行禁用、显式选中后只删原行。

2026-12-23 公共设计契约（05-01-03-02-02，本地已验）。组件 `dataViewKey`、动作描述和 JSON 选项键改为 `DataViewKey`。[JsonObjectForm](../../packages/spark-component/src/components/fields/data-components/text/FieldJson/JsonObjectForm.vue#L26) 在 Schema 声明了 `x-optionDataViewKey` 但键非法时明确报错，不回退静态候选。[field-json-view-options.test.ts 80](../../tests/ui/field/text/field-json-view-options.test.ts#L80) 覆盖空串、缺场景和缺失视图。

2026-12-23 [第 1292 批](../data-space-retirement-ledger.md#appworks-definition-version-1292)（05-01-03-02-03，本地已验）。未指定边界的数字框不会因展示大值产生编辑。单值、范围、手动更正与显式限制已核。[number-input.test.ts 39](../../packages/spark-component/src/tests/runtime/number-input.test.ts#L39)、[field-basic-value-controls.test.ts 722](../../tests/ui/field/value/field-basic-value-controls.test.ts#L722)。

2026-12-23 [第 1291 批](../data-space-retirement-ledger.md#appworks-directory-save-1291)（05-01-03-02-03，本地已验）。只释放本窗单行首次预检明确未派发的失败日志。保留编辑值，既有批次与未决回执仍由原提交核验。[useDataViewRecordEditing.ts 221](../../packages/spark-component/src/components/containers/support/crud/useDataViewRecordEditing.ts#L221)、[record-editing.test.ts 41](../../packages/spark-component/src/tests/runtime/record-editing.test.ts#L41)。

2026-12-20 [第 1247 批](../data-space-retirement-ledger.md#appworks-capabilities-1247)（05-01-03-02-04）。标准组件与应用壳共用路由投影。字典、编码、逻辑视图和工作流复用目录选择状态，数据包读取原生选中键并保留权限异常。

2026-12-21 [第 1274 批](../data-space-retirement-ledger.md#appworks-component-guides-1274)（05-01-03-02-01）。[筛选操作符](../../packages/spark-component/src/components/shared-types.ts#L156)和[列分组标题](../../packages/spark-component/src/components/fields/non-data-components/FieldContextRenderer.props.ts#L13)按实际读取声明。数据源由运行实例注入，六类容器的配置查询使用视图键。

2026-12-21 [第 1273 批](../data-space-retirement-ledger.md#appworks-operation-handoff-1273)（05-01-03-02-01、04）。[按钮配置](../../packages/spark-component/src/components/containers/layout/action/RendererButton/RendererButton.props.ts#L108)复用宿主动作合同声明结果方法、参数和输入提示。核对 84 个宿主命令按钮的配置字段。第 18 页按同一调用回查原结果，显式交接失败不改取别的结果。

## 验收标准

2026-12-18 第 1048 批（05-01-03-02-04，本地验证）。[标准字段变更](../../packages/spark-component/src/components/fields/data-components/composables/value/useControlledFieldChange.ts#L50)在同一控件内按通过入口检查的操作顺序执行默认写入。后一次操作通过检查后，旧回调不能再写草稿或发更新。业务取消后一次操作也不恢复旧写入。未通过入口检查的事件不影响有效操作。已经发出的业务动作仍归原次。

[包内测试](../../packages/spark-component/src/tests/runtime/controlled-field-change.test.ts#L28)核对写入、更新通知及后续回调。[选择后清空](../../tests/ui/field/choice/field-select-lifecycle.test.ts#L427)分别保留字段空值及空选择集，记录模式当前行保持为空。[同页双开](../../tests/ui/field/choice/field-independent-binding.test.ts#L218)等待期间卸载一侧，另一侧连续输入只应用最后一次，已卸载侧没有草稿。

2026-12-18 第 1047 批（05-01-03-02-03，本地验证）。[备用展示字段](../../packages/spark-component/src/components/fields/context/field-display-fallback.ts#L10)逐项核可读性。源字段配置了成员路径时，重复列入候选也只展示该成员。空串、空值或缺失的叶可继续找获准候选，0 与 false 保留。可见来源格式错误单独提示。[隐藏或脱敏的只读来源](../../packages/spark-component/src/components/fields/context/useFieldPermission.ts#L133)不解析成员做展示诊断。

[表单、详情与表格](../../tests/ui/field/field-value-path-member.test.ts#L148)共用一行。编辑标题、清空回退、撤销时，格式化函数始终收不到同一 JSON 的备注，备注仍保存在原数据中。[包内用例](../../packages/spark-component/src/tests/runtime/field-display-fallback.test.ts#L62)覆盖原生与文本格式、禁止读取的候选和损坏来源。[查询夹具](../../tests/ui/field/choice/field-independent-binding.test.ts#L205)复核不可见与脱敏均不显示原值格式错误。

2026-12-18 第 1046 批（05-01-03-02-02，本地验证）。[直接选项绑定](../../packages/spark-component/src/components/fields/options/useFieldOptions.ts#L157)在候选视图、成员或选项字段映射变化时废止原选择。切回原来源也要重新选择。声明变化同步记录，视图实例在父级更新后核对。级联仍按数据空间声明和就绪状态复核。

[两次调用同页](../../tests/ui/field/choice/field-select-lifecycle.test.ts#L382)同时选择同键 second。第一处等待时切到同伴空间候选再切回，旧结果不写草稿、不移动当前行或选择集。第二处照常完成，第一处重新选择也可生效。[取值字段切换](../../tests/ui/field/choice/field-select-lifecycle.test.ts#L411)从主键改为标题再恢复，旧选择同样不得写入。

2026-12-18 第 1045 批（05-01-03-02-01，本地验证）。[组件虚拟模块](../../tools/vite-plugin-spark-components.ts#L200)将公共名称与导入变量分开。不同公共名称不能因转换成相同变量而覆盖或阻止装载。路径、登记键及声明中的引号按字符串处理。异源同名仍在生成前拒绝，内置登记继续优先。

[Vite 加载测试](../../tests/app/config/spark-components-loading.test.ts#L178)用登记和异步加载夹具逐项核实八个来源，含数字开头、保留字、辅助函数同名、引号及 Order2 与 Order-2 的同步和异步组合。按本批主仓配置复扫 303 个公共名称，同步 119、异步 184。逐个对照导入路径、实际登记语句与类型顺序。扫描统计不代表发布或正式应用采用。

2026-12-18 第 1044 批（05-01-03-02-02 至 05-01-03-02-04，本地验证）。[字段绑定守卫](../../packages/spark-component/src/components/fields/context/useFieldPermission.ts#L299)按路径各段与格式识别成员。原视图、行和源字段相同也要重核。成员变化使原绑定失效，仍按原查询核写入许可。

[文本输入](../../tests/ui/field/field-value-path-member.test.ts#L32)等待期间切换成员、切回、改绑整个字段或切换格式后恢复，均无编辑和更新事件。等价路径新数组仍写原标题且保留备注。[允许新建的选择框](../../tests/ui/field/field-value-path-member.test.ts#L62)原位修改路径后，旧弹层选择无效，新弹层只改目标成员。

2026-12-16 第 716 批（05-01-03-02-04，本地验证）。[表格事件](../../packages/spark-component/src/components/containers/data-views/RendererTable/RendererTable.vue#L554)按本次视图的主键字段捕获原选择和触发目标，等待后逐项核对。对象相同但键变化时不切行、不改选择。取消或改键后由仍有效的事件恢复高亮或勾选，无键视图继续核原对象。[三个事件反例](../../tests/ui/renderer/data-table/search/current-page-search.test.ts#L145)核对行点击、当前行和多选，另用实际点击及复选框验证原生状态恢复。组件不发保存，已派发业务操作的结果仍归原调用。

2026-12-16 第 715 批（05-01-03-02-03，本地验证）。[字段变更](../../packages/spark-component/src/components/fields/data-components/composables/value/useControlledFieldChange.ts#L55)在读取旧值及分派业务回调前核对当前绑定、可写状态和操作意图，异步返回后再次核对。[原查询字段](../../tests/ui/field/value/field-basic-value-controls.test.ts#L454)在表单锁定时不回调、不发更新、不写草稿，解锁后仅原许可可写的字段响应一次，再锁定不追加事件。[包内反例](../../packages/spark-component/src/tests/runtime/controlled-field-change.test.ts#L4)覆盖绑定或意图在回调前及等待期间失效。缺失与显式空授权的正式合同仍待服务方确认。

2026-12-16 第 714 批（05-01-03-02-02，本地验证）。[表格](../../packages/spark-component/src/components/containers/data-views/RendererTable/RendererTable.vue#L253)仅在子区域未指定视图键时继承表格绑定。[筛选区](../../tests/ui/renderer/data-table/renderer-table-filter.test.ts#L154)和[工具栏](../../tests/ui/renderer/data-table/table-application-adoption.test.ts#L143)显式空键均由本次页面拒绝。两次调用同一工单页，视图键、业务键相同，第一处选 N 查详情，第二处仍选 K、无详情和额外请求。[表单与详情](../../tests/ui/renderer/renderer-form-detail.test.ts#L242)复核同键编辑隔离、跨实例拒绝、缺视图拒绝及集合成员不借当前行。未覆盖实服。

2026-12-16 第 713 批（05-01-03-02-01，本地验证）。[扫描排除](../../tools/vite-plugin-spark-components.ts#L247)将无目录的 Vue 文件规则应用到各级目录。[空清单声明](../../tools/vite-plugin-spark-components.ts#L456)收窄为 never。[Vite 验证](../../tests/app/config/spark-components-loading.test.ts#L17)覆盖空目录、嵌套 App.vue、新增及移除 AppCard.vue。按主仓配置复扫 302 个唯一名称，同步 119、异步 183，注册与虚拟声明逐项同序。组件包 0.4.5 显式登记 113 个唯一类型，现有 ClassModel 索引逐类型命中且对应分片可解析。浏览器加载及正式采用另验。

第 689 批（05-01-03-02-04）。[标准按钮](../../packages/spark-component/src/components/containers/layout/action/RendererButton/RendererButton.props.ts#L183)可配置 routeQueryAbsent，列出的任一参数出现即隐藏，即使显式传空值、false 或 0。未取得查询上下文时不展示受该条件约束的入口。[组合条件](../../packages/spark-component/src/tests/runtime/button-route-visibility.test.ts#L4)核缺失、空值及与必需、任一、精确匹配条件共同使用。[页 15](03-05-05-03-bid-acceptance.md#验收标准)另验宿主直调。展示条件不提供业务授权。

2026-12-15 第 432 批（05-01-03-02-04，本地验证）。[按钮](../../packages/spark-component/src/components/containers/layout/action/RendererButton/RendererButton.vue#L231-L248)当批按挂载时的 PageRuntime 校验，迟到实例的处理已由[第 438 批](05-component.md#验收标准)修正，点击和内置动作续接均受约束。[双实例](../../tests/ui/renderer/layout/button-row-callback.test.ts#L92)释放一页后另一页当前行 B，点击 A 仍收到原 A。[命令](../../tests/ui/renderer/layout/button-row-callback.test.ts#L114)原先页面销毁后仍显示成功，本地行监听也仍可触发；修后旧点击零派发，已发命令仍仅一次，返回后仅存活页面反馈。模拟宿主回执，未验证实服写入。

2026-12-15 第 431 批（05-01-03-02-03，本地验证）。[富文本输入](../../packages/spark-component/src/components/fields/data-components/composables/state/useHtmlEditorState.ts#L61)向宿主发送更新前核字段可写和原绑定，回调后只允许原绑定继续，由字段层重核写入。只读时恢复可展示内容，停止保留未完成源码。[必填只读与锁定](../../tests/ui/renderer/renderer-field-advanced.test.ts#L229)先复现只读仍派发和残留草稿，修后均通过。[同值两行](../../tests/ui/renderer/renderer-form-detail.test.ts#L508)宿主回调切行未复现误写，保留回归。权限使用查询夹具，缺授权与显式空授权的正式服务行为仍待确认。

2026-12-15 第 430 批（05-01-03-02-02，本地验证）。[容器视图](../../packages/spark-component/src/components/containers/data-views/view-data-source.ts#L113)显式键以本次 PageRuntime 为准，同时提供的视图必须同一对象。无键时保留宿主直传或继承。[表单与详情](../../packages/spark-component/src/components/containers/runtime/container-form-detail.ts#L207)成员没有单行结果时保持为空。[双实例反例](../../tests/ui/renderer/renderer-form-detail.test.ts#L214)在两个页面复用 SCENE@Inputs@default 和行 K，原先跨实例覆盖未报错、集合错误显示当前行。修后错键与同键异源分别拒绝，B 编辑不影响 A，按键和直传的 selectedRows 均不借用当前行。本地静态数据，未验实服授权。

2026-12-15 第 429 批（05-01-03-02-01，本地验证）。[扫描器](../../tools/vite-plugin-spark-components.ts#L282)对同一来源去重，异源同名按序报双方路径。注册模块与类型模块各自重新扫描，统计表声明与运行只读定义表一致。[反例](../../tests/app/config/spark-components-loading.test.ts#L48)先见两次注册，修后仅一次，另验排除、冲突和移除后恢复。当前扫描 302 个唯一名称（同步 119、异步 183），注册与类型顺序一致。113 个内置类型均命中 ClassModel，FieldTreeNodeSummary 为 TreeNodeSummary.vue 的导出别名。扫描名与内置类型仅四个同名，内置先注册，自动扫描按已有登记跳过。扫描数不代表正式可选能力数。

2026-12-14 第 248 批（05-01-03-02-04，本地验证）。[按钮作用域](../../packages/spark-component/src/components/containers/layout/action/RendererButton/useActionButtonRuntime.ts#L86)释放后停止旧动作反馈与续接，保留页面有效性检查和原视图已发请求。[配置转换](../../packages/spark-component/src/page/actions/node-to-descriptor.ts#L145)接收 then 的静态消息及类型。[同页双按钮](../../tests/runtime/data-view/dataview-crud-bridge.test.ts#L1148)复现旧按钮仍提示与存活按钮丢失消息，修复后分别验证刷新、消息两条链。[事件注销](../../packages/spark-component/src/components/containers/runtime/useDataViewEventBridge.ts#L452)的逐监听器复核见[第 249 批](05-02-interaction.md#验收标准)。

2026-12-14 第 247 批（05-01-03-02-04，本地验证）。[确认](../../packages/spark-component/src/page/actions/action-executor.ts#L867)固定原视图、绑定键与[查询范围](../../packages/spark-data/src/data-view/data-view.ts#L1927)。[刷新](../../packages/spark-component/src/page/actions/action-data.ts#L682)返回时重核实例与绑定，旧结果不提示、不续接，当前目标失败仍反馈。[桥接反例](../../tests/runtime/data-view/dataview-crud-bridge.test.ts#L1111)改前 7 例失败，改后 10 例通过，允许仅移动游标。

2026-12-14 第 246 批（05-01-03-02-04，本地验证）。[行消息](../../packages/spark-component/src/page/actions/action-message-row.ts#L28)按[第 317 批来源约束](03-04-resources.md#验收标准)核原行身份，标准镜像不提供展示值或许可。确认分支复核原行、查询、模板和获准展示内容，变化时不展示原消息、不执行成功续接。[十四项场景](../../tests/runtime/data-view/dataview-crud-bridge.test.ts#L1042)区分触发行和当前行，覆盖同键重查、换视图、字段变化、空来源及副本改值。

2026-12-14 第 245 批（05-01-03-02-04，本地验证）。[新增目标](../../packages/spark-component/src/page/actions/action-data.ts#L109)在外层确认或输入前固定视图、配置与继承来源，派发前复核触发行、原查询、可读字段和新增许可。[继承反例](../../tests/runtime/data-view/append-action-cases.ts#L15)区分原触发行与当前行，输入或目标失效不得新增。[跨视图返回](../../tests/runtime/data-view/append-action-cases.ts#L103)已派发一次后，父视图、目标视图切换或页面释放不再定位、提示或续接。

2026-12-14 第 244 批（05-01-03-02，本地验证）。[保存确认](../../packages/spark-component/src/page/actions/action-data.ts#L976)固定原空间、请求键策略和保存参数。[数据层](../../packages/spark-data/src/strategies/dataset/dataset-save-journal-delegate.ts#L73)按实际保存范围核对视图、待提交行及草稿，不预建批次。指定表未指定视图时只核默认视图。[十五项用例](../../tests/runtime/page/save-dataset-recovery.test.ts#L462)核查改值、同值重写、增行、换空间、请求键与模式变化、取消和嵌套分支，保留未选行编辑及未选视图隔离。

2026-12-14 第 243 批（05-01-03-02，本地验证）。[确认分支](../../packages/spark-component/src/page/actions/action-executor.ts#L854)固定视图与撤销范围，[数据层](../../packages/spark-data/src/strategies/request/discard-pending-delegate.ts#L157)复用原草稿校验。单行撤销只核原行，整表撤销另核全部待处理键与[暂离视图的后续意图](../../packages/spark-data/src/tests/dataset/dataset-save-journal-projection.test.ts#L52)。[十二项用例](../../tests/runtime/data-view/dataview-crud-bridge.test.ts#L952)覆盖范围变化、换行、同值重写、换视图及嵌套、取消和成功续接。目标变化时保留编辑并停止续接。

2026-12-14 第 242 批（05-01-03-02，本地验证）。[清空列表](../../packages/spark-component/src/page/actions/action-clear-rows.ts#L13)作用于原视图整组行，单独移动当前行不改变列表。直接确认和[外层确认](../../packages/spark-component/src/page/actions/action-executor.ts#L875)均固定原绑定、查询、行对象和主键字段，执行前重核逐行许可。[十项用例](../../tests/ui/component/zero-code-events.test.ts#L1344)覆盖正常清空、移动当前行、同键替换、换视图、外层及取消分支、嵌套确认、页面释放、换键、许可收回。失效时保留列表，不执行成功续接。

2026-12-14 第 241 批（05-01-03-02，本地验证）。[负责人办理目标](../../src/views/features/application/application-manager/model/application-manager-model.ts#L337)在打开时核对原应用、关系、原人员和字段许可。[候选查询](../../src/views/features/application/application-manager/ui/application-reference-dialog.vue#L53)在派发前复核，按人员引用读回后再次复核才允许暂存。[五项反例](../../tests/runtime/application/application-manager/application-manager-page.test.ts#L112)覆盖撤销后的搜索、翻页、确认，人员核验迟回及编辑时原负责人已变。保留人员主键 ID 与关系引用 rowid 的独立核验。

2026-12-14 第 240 批（05-01-03-02，本地验证）。[默认数据库选择](../../src/views/features/application/application-manager/ui/application-manager-form-dialog.vue#L118)捕获打开时的应用记录，[办理目标](../../src/views/features/application/application-manager/model/application-manager-model.ts#L371)区分新增草稿和主记录已确认后的依附补办。原应用或关联变化后停止候选请求，异步暂存返回时复核，失败只撤本次匹配的待新增关联。[六项用例](../../tests/runtime/application/application-manager/application-database-picker.test.ts#L110)覆盖撤销后搜索、翻页、确认，同键替换，暂存期间撤销及原草稿正常重选。

2026-12-14 第 239 批（05-01-03-02，本地验证）。[视图设计](../../src/views/features/data-platform/database-management/table-and-view/ui/use-view-application-picker.ts#L95)将原查询、设计行、选择代次及 modid 读写与草稿检查用于候选派发，暂存时复核原键。[原路由测试](../../tests/runtime/page/database/catalog/table-and-view-page.catalog-and-dialogs.test.ts#L1340)确认修改草稿已有关闭保护。单独模拟字段转为只读时，刷新、选择原先各多发一次请求，现均零请求且未暂存。

2026-12-14 第 238 批（05-01-03-02，本地验证）。[应用关联数据库](../../src/views/features/application/application-context/ui/application-database-relations-content.vue#L201)将打开时的应用、关联视图、原查询和各行检查传给弹窗。原关联列表刷新后即使应用未切换，也不能沿用旧排除清单。[三项反例](../../tests/runtime/application/application-manager/application-database-picker.test.ts#L291)通过原路由的搜索、翻页、选择按钮触发，夹具只收到首次候选请求，零保存。

2026-12-14 第 237 批（05-01-03-02，本地验证）。[字段候选](../../packages/spark-component/src/components/fields/data-components/picker/FieldEntityPicker/FieldEntityPicker.vue#L142)保留打开时的绑定、页面有效性及原可写条件，换行后即使同轮切回也关闭。[弹窗](../../packages/spark-component/src/components/fields/data-components/picker/FieldEntityPicker/DataViewEntityPickerDialog.vue#L99)在查询派发前检查目标，释放时解除监听。[七项反例](../../packages/spark-component/src/tests/runtime/data-view-entity-picker-readback.test.ts#L185)用真实弹窗与视图、表格外观替身验证浏览、搜索、翻页和确认中切换目标，以及候选源有效但原目标失效后不再派发。独立页面仍需逐入口核对。

2026-12-14 第 236 批（05-01-03-02，本地验证）。[候选浏览](../../packages/spark-component/src/components/fields/data-components/picker/FieldEntityPicker/DataViewEntityPickerDialog.vue#L67)在重置查询前核对页面调用，[原键回读](../../packages/spark-component/src/components/fields/data-components/picker/FieldEntityPicker/entity-picker-readback.ts#L39)的校验函数持续核对原调用。失效后禁止选择或重开，已核标签于[下次更新或重新打开](../../packages/spark-component/src/components/fields/data-components/picker/FieldEntityPicker/FieldEntityPicker.vue#L82)清理，原字段按读取权限显示。[反例](../../packages/spark-component/src/tests/runtime/data-view-entity-picker-readback.test.ts#L258)覆盖回读后确认前失效和标签展示后失效。无更新事件时未验证即时撤屏。应用管理的[数据库候选](../../tests/runtime/application/application-manager/application-database-picker.test.ts)另核保存和重开，均为本地验证。

2026-12-14 第 235 批（05-01-03-02，本地验证）。[候选复核](../../packages/spark-component/src/components/fields/options/useFieldOptions.ts#L355)按原来源、目标及级联状态判断本次操作。已失效时停止触发变更，等待回调后失效时不写入字段或移动[记录指针](../../packages/spark-component/src/components/fields/data-components/choice/FieldSelect/FieldSelect.vue#L124)。[双空间](../../tests/ui/field/choice/field-select-lifecycle.test.ts#L59)、[级联多选](../../tests/ui/field/choice/field-cascade-options.test.ts#L231)和[实体确认](../../tests/ui/renderer/renderer-field-advanced.test.ts#L706)覆盖已展示候选及异步返回。弹窗使用本地选择服务，正式服务端候选另验。

同一表格在 X 和 Y 分别绑定不同视图，触发行与当前行不同时核真实目标，关闭一个实例不改变另一个。

## 异常与恢复

声明或绑定失效时禁用受影响动作，保留只读提示，重新取得本次视图后再办理。
