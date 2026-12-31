# 05-02 展示、输入、选择与反馈

[00 多企业在线应用开发与运维](00-appworks-plan.md) › [05 标准组件](05-component.md) · [策划 §7.2](../../docs/architecture/appworks-project-planning/appworks-platform-functional-requirements.md#72-功能清单)

## 目标与边界

组件按本次授权展示和校验，准确传递操作意图并反馈办理结果。组件只处理分配的字段和交互状态。动作资格由当前查询提供，实际业务由页面编排。

## 责任与前置

**组件交互负责人** 牵头。准备字段读取、隐藏、脱敏、必填、写入和动作条件，明确行按钮与工具栏选择范围。

上游依据取自[04-02 页面输入与视图绑定](04-02-bindings.md)、[05-01 组件能力与实例隔离](05-01-catalog.md)。交付时点见[应用建设](../../docs/architecture/appworks-project-planning/requirements-traceability.md#i-03)、[工单办理](../../docs/architecture/appworks-project-planning/requirements-traceability.md#i-06)。

适用条件见[真实查询、字段与动作、条件执行](../../docs/architecture/appworks-project-planning/project-governance-contracts.md#c-09)、[原次结果、独立回读与恢复](../../docs/architecture/appworks-project-planning/project-governance-contracts.md#c-10)。

## 工作内容

| 编号 | 功能 | 输入 | 办理 | 输出与接收方 | 失败判定 |
| --- | --- | --- | --- | --- | --- |
| [05-02-01](../../docs/architecture/appworks-project-planning/requirements-traceability.md#f-05-02-01) <a id="05-02-01"></a> | 信息展示 | 字段值及可读状态 | 按本次视图和字段可读状态显示值、空值和提示 | 用户在列表与详情看到各自获准信息，脱敏值只按许可展示 | 隐藏或脱敏原值不可经提示或事件泄漏，公开展示不虚构登录人，零值和读取失败不同 |
| [05-02-02](../../docs/architecture/appworks-project-planning/requirements-traceability.md#f-05-02-02) <a id="05-02-02"></a> | [输入与校验](05-02-02-field-input.md) | 字段类型、写入许可与校验规则 | 按字段类型、写入许可、必填及业务规则采集本次修改 | 表单将有效编辑交所属视图，显示具体失败字段和可修正原因 | 必填不推导可读，禁止写入及未修改字段均不提交，保留合法空值 |
| [05-02-03](../../docs/architecture/appworks-project-planning/requirements-traceability.md#f-05-02-03) <a id="05-02-03"></a> | 选择与定位 | 事件来源、过滤和选择范围 | 分别明确触发行、当前行、选中集合和全部匹配项，按正式引用定位 | 页面收到符合约定的目标或空选，级联消费显式值或选中键 | 筛选变化先核选择有效性，不自动选首行，不把当前页当全部 |
| [05-02-04](../../docs/architecture/appworks-project-planning/requirements-traceability.md#f-05-02-04) <a id="05-02-04"></a> | 动作与反馈 | 动作意图与页面处理结果 | 发出带目标的点击、确认或取消意图，等待页面回送办理状态 | 本人可区分未提交、等待、失败、部分完成、待核和已确认 | 重复点击不多发，回读失败单列，组件不能自行写业务数据 |

## 交付与接收

实例从本次视图读取字段和动作状态，发出带目标的事件，按页面返回结果更新反馈。

交页面带实际目标的事件和校验结果，按页面回送的分项状态向本人展示下一步。

实现分工见[03-04-05 数据空间包](03-04-05-data-space.md)、[05-01-03 标准组件包](05-01-03-standard-components.md)。

接收与协作节点为[04-03 页面动作、回传与退出](04-03-actions.md)、[05-01 组件能力与实例隔离](05-01-catalog.md)。

[行消息读取状态](../../packages/spark-component/src/page/actions/executor-helpers.ts#L640)由按钮和执行器共同核对。读取失败后禁止展示原行消息和继续办理，重试期间提示等待，重读成功后只展示本次可读字段。本批由组件交互负责人主责，页面动作与回传负责人、组件能力负责人接收。信息展示已按指定视图和字段读取复核正常值、零值、空值、脱敏、隐藏及读取失败，选择与定位已按显式当前行、选中键、空选、过滤翻页和撤权复核，动作与反馈已按确认取消、换行换键、连击、缺少页面服务、失败、部分完成、待核和已确认复核。实际调用入口为[页面模型视图绑定](../../tests/runtime/page/runtime/page-model-view-binding.test.ts#L50)、[表格选择展示](../../tests/ui/renderer/data-table/renderer-table-select.test.ts#L134)、[显式选择动作](../../tests/runtime/data-view/explicit-selection-actions.test.ts#L209)、[选择字段生命周期](../../tests/ui/field/choice/field-select-lifecycle.test.ts#L169)、[行按钮回调](../../tests/ui/renderer/layout/button-row-callback.test.ts#L43)、[工具栏动作](../../tests/ui/renderer/layout/renderer-toolbar.test.ts#L780)、[动作确认](../../packages/spark-component/src/tests/runtime/action-confirmation.test.ts#L699)和[保存恢复](../../tests/runtime/page/save-dataset-recovery.test.ts#L155)。本地工程范围已验，正式服务回执、部署版本、实际页面启用和业务签收未验；恢复首项为责任方按同一应用、场景、视图、原操作键和本人入口独立重开，核正式结果后再由接收方签收。

### 需求与源码覆盖

| WBS 交付项 | 需求依据 | 源码判断 | 源码定位 | 已见行为 | 待交付与验收 | 原差距 |
| --- | --- | --- | --- | --- | --- | --- |
| [05-02-01](#05-02-01) 信息展示 | 策划补充 | 可追 | [DisplayText.vue 41](../../packages/spark-component/src/components/display/data-components/value/DisplayText/DisplayText.vue#L41-L54)、[RendererTable.vue 16](../../packages/spark-component/src/components/containers/data-views/RendererTable/RendererTable.vue#L16) | 文本格式化与表格展示有独立消费 | 空、零、脱敏、长值和不可读字段分验，展示格式不改变业务值 | — |
| [05-02-02-01](05-02-02-field-input.md#05-02-02-01) 字段能力消费 | [FR-C03](../../docs/architecture/appworks-functional-requirements.md#fr-c03) 权限与字段能力 <a id="fr-c03"></a> | 部分 | [query-context.ts 156](../../packages/spark-data/src/query/formal-owner/query/query-context.ts#L156-L164)、[row-permission.ts 52](../../packages/spark-data/src/query/formal-owner/model/row-permission.ts#L52-L84)、[useFieldPermission.ts 98](../../packages/spark-component/src/components/fields/context/useFieldPermission.ts#L98) | 正式实体在未指定缺权限策略时可能沿用 allow，字段写入与必填由查询结果驱动 | 补明确缺载荷策略并验隐藏、脱敏、必填与可写各自边界。不得将缺证当授权 | [G-01](../../docs/architecture/appworks-functional-requirements.md#附录-a-现状与已知差距登记) |
| [05-02-02-02](05-02-02-field-input.md#05-02-02-02) 输入与校验反馈 | 策划补充 | 可追 | [FieldText.vue 56](../../packages/spark-component/src/components/fields/data-components/text/FieldText/FieldText.vue#L56-L78)、[query-save-validation-delegate.ts 154](../../packages/spark-data/src/strategies/query-save/query-save-validation-delegate.ts#L154)、[useDataViewRecordEditing.ts 222](../../packages/spark-component/src/components/containers/support/crud/useDataViewRecordEditing.ts#L222) | 输入组件、字段校验和记录保存分开 | 核显式清空、必填、只读及无改动，错误定位原字段，失权阻止写入 | — |
| [05-02-03](#05-02-03) 选择与定位 | 策划补充 | 可追 | [RendererTable.vue 614](../../packages/spark-component/src/components/containers/data-views/RendererTable/RendererTable.vue#L614)、[FieldSelect.vue 109](../../packages/spark-component/src/components/fields/data-components/choice/FieldSelect/FieldSelect.vue#L109)、[RendererTree.vue 25](../../packages/spark-component/src/components/containers/data-views/RendererTree/RendererTree.vue#L25) | 表格选择、选项变更和树选择绑定可查 | 选中键、当前行和触发行分验。过滤、翻页与撤权后复核原目标 | — |
| [05-02-04](#05-02-04) 动作与反馈 | 策划补充 | 可追 | [RendererButton.vue 18](../../packages/spark-component/src/components/containers/layout/action/RendererButton/RendererButton.vue#L18-L24)、[RendererButton.vue 272](../../packages/spark-component/src/components/containers/layout/action/RendererButton/RendererButton.vue#L272)、[action-data.ts 905](../../packages/spark-component/src/page/actions/action-data.ts#L905) | 按钮消费禁用与忙碌状态，保存另核分项 | 直接触发与连击均重核。未知、失败、部分完成和回读失败反馈不同，不能借提示替代接收 | — |

## 验收标准

2026-12-26 公共包连续落地（05-02-04，本地验证）。[默认桌面通知](../../packages/spark-component/src/tests/runtime/page-context-inputs.test.ts#L875)经标准桌面通知组件办理；[宿主通知失败](../../packages/spark-component/src/tests/runtime/page-context-inputs.test.ts#L925)上抛。[通知组合式](../../tests/app/composables/use-notifications-desktop.test.ts#L78)走标准组件。本轮不跑会 `listen` 的全量测试；定向与跨层、`pnpm run verify` 通过。未验实服。

2026-12-26 公共包连续落地（05-02-04，本地验证）。[默认全屏切换](../../packages/spark-component/src/tests/runtime/page-context-inputs.test.ts#L830)经标准全屏组件办理；[宿主全屏失败](../../packages/spark-component/src/tests/runtime/page-context-inputs.test.ts#L870)上抛。[应用壳全屏](../../tests/app/services/project/application-switch.test.ts#L551)走标准组件。本轮不跑会 `listen` 的全量测试；定向与跨层、`pnpm run verify` 通过。未验实服。

2026-12-26 公共包连续落地（05-02-04，本地验证）。[默认同窗口跳转](../../packages/spark-component/src/tests/runtime/page-context-inputs.test.ts#L787)经标准跳转组件办理；[宿主跳转失败](../../packages/spark-component/src/tests/runtime/page-context-inputs.test.ts#L825)上抛。[导航跨域自开](../../packages/spark-app/src/tests/use-navigation-actions.test.ts#L248)、[退出回首页](../../tests/app/services/project/application-switch.test.ts#L550)和 [收到 401 后回首页](../../tests/runtime/auth-nav/navigation/auth-state-guard.test.ts#L471)走标准组件。本轮不跑会 `listen` 的全量测试；定向与跨层、`pnpm run verify` 通过。未验实服。

2026-12-26 公共包连续落地（05-02-04，本地验证）。[导航新标签打开](../../packages/spark-app/src/tests/use-navigation-actions.test.ts#L200)经标准链接打开组件办理。本轮不跑会 `listen` 的全量测试；定向与跨层、`pnpm run verify` 通过。未验实服。

2026-12-26 公共包连续落地（05-02-04，本地验证）。[默认打开链接](../../packages/spark-component/src/tests/runtime/page-context-inputs.test.ts#L718)经标准链接打开组件办理；[宿主打开失败](../../packages/spark-component/src/tests/runtime/page-context-inputs.test.ts#L758)上抛，不改走 `window.open`。[应用管理页](../../tests/runtime/application/application-manager/application-address-settings.test.ts#L155)打开链接走标准组件。本轮不跑会 `listen` 的全量测试；定向与跨层、`pnpm run verify` 通过。未验实服。

2026-12-26 公共包连续落地（05-02-04，本地验证）。[默认文件下载](../../packages/spark-component/src/tests/runtime/page-context-inputs.test.ts#L665)经标准下载组件办理；[宿主下载失败](../../packages/spark-component/src/tests/runtime/page-context-inputs.test.ts#L715)上抛，不改走默认下载。[文件管理页](../../tests/runtime/page/semi-structured/file-data-resource.test.ts#L209)在宿主提供 `downloadFile` 时不再创建浏览器锚点。本轮不跑会 `listen` 的全量测试；定向与跨层、`pnpm run verify` 通过。未验实服。

2026-12-26 公共包连续落地（05-02-03／05-02-04，本地验证）。[应用壳页面服务](../../tests/runtime/page/runtime/system-page-identity-tabs.test.ts#L212)的对话框走标准消息框；[办理人选择](../../tests/runtime/page/structured-config/workflow/flow-run-page/query/candidates-picker.test.ts#L53)走标准选择框。取消、关闭、替换和无法核对的原值保持原合同。本轮不跑会 `listen` 的全量测试；定向与跨层、`pnpm run verify` 通过。未验实服。

2026-12-26 公共包连续落地（05-02-04，本地验证）。[工作流设计复制](../../tests/ui/views/workflow-designs.test.ts#L194)、[数据空间列表复制](../../tests/runtime/data-space/catalog.test.ts#L614)和[数据空间设计复制](../../tests/runtime/page/design/native/design-page/data-space-design-page.entry-history-arrays.test.ts#L834)改走页面服务；宿主 `copyText` 优先，不改走浏览器剪贴板。本轮不跑会 `listen` 的全量测试；定向与跨层、`pnpm run verify` 通过。未验实服。

2026-12-26 公共包连续落地（05-02-04，本地验证）。[默认剪贴板写入](../../packages/spark-component/src/tests/runtime/page-context-inputs.test.ts#L614)经标准剪贴板组件办理；[宿主复制失败](../../packages/spark-component/src/tests/runtime/page-context-inputs.test.ts#L660)上抛，不改走默认剪贴板。[剪贴板缺失或写入拒绝](../../packages/spark-component/src/tests/runtime/page-context-inputs.test.ts#L642)明确失败。本轮不跑会 `listen` 的全量测试；定向与跨层、`pnpm run verify` 通过。未验实服。

2026-12-26 公共包连续落地（05-02-02，本地验证）。[默认文件浏览](../../packages/spark-component/src/tests/runtime/page-context-inputs.test.ts#L538)经标准文件选择组件办理；[宿主浏览失败](../../packages/spark-component/src/tests/runtime/page-context-inputs.test.ts#L576)上抛，不改走默认选择器。取消返回空数组，[未传入文件的默认上传](../../packages/spark-component/src/tests/runtime/page-context-inputs.test.ts#L593)也走同一选择器。根测试首轮有超时未定版；独立复跑超时文件通过后，定版 `--maxWorkers=3` 954 文件 21,073 项通过。未验实服。

2026-12-26 公共包连续落地（05-02-03，本地验证）。[默认实体选择](../../packages/spark-component/src/tests/runtime/page-context-inputs.test.ts#L281)经标准选择组件办理；[宿主选择失败](../../packages/spark-component/src/tests/runtime/page-context-inputs.test.ts#L516)上抛，不改走默认框。取消、关闭、中止返回 `null`，[确认空选择](../../packages/spark-component/src/tests/runtime/page-context-inputs.test.ts#L495)返回空数组。根测试首轮因 worker 内存不足未定版；独立复跑失败文件通过后，定版 `--maxWorkers=3` 954 文件 21,068 项通过。未验实服。

2026-12-25 公共包连续落地（05-02-04，本地验证）。[默认确认、提示、输入与对话框](../../packages/spark-component/src/tests/runtime/page-context-inputs.test.ts#L397)经标准消息框组件办理；[宿主确认失败](../../packages/spark-component/src/tests/runtime/page-context-inputs.test.ts#L366)上抛，不改走默认框。用户取消或关闭仍返回 `false` / `null` / `cancel` / `close`，[意外失败](../../packages/spark-component/src/tests/runtime/page-context-inputs.test.ts#L431)继续上抛。根测试首轮因 worker 内存不足未定版；独立复跑超时文件通过后，定版 `--maxWorkers=3` 954 文件 21,063 项通过。未验实服。

2026-12-25 公共包连续落地（05-02-04，本地验证）。[默认轻提示](../../packages/spark-component/src/tests/runtime/page-context-inputs.test.ts#L310)经标准消息组件展示；[宿主消息失败](../../packages/spark-component/src/tests/runtime/page-context-inputs.test.ts#L288)上抛，页面不出现失败文案。[全局加载遮罩](../../packages/spark-component/src/tests/runtime/page-context-inputs.test.ts#L324)随 `$page.showLoading` 开关，嵌套调用在最后一次关闭后消失。根测试首轮因 worker 内存不足未定版；独立复跑超时文件通过后，定版 `--maxWorkers=3` 954 文件 21,059 项通过。未验实服。

2026-12-25 公共包连续落地（05-02-04，本地验证）。[工具栏隐藏模式不采用自动首选行许可](../../tests/ui/renderer/layout/renderer-toolbar.test.ts#L916)；点击该行成为显式当前行后，允许的删除按钮出现。表单工具栏仍按表单当前行核许可。根测试 `pnpm run test:run` 954 文件 21,054 项通过。未验实服。

2026-12-25 公共包连续落地（05-02-02，本地验证）。[文件字段缺页面服务](../../packages/spark-component/src/tests/runtime/file-field-actions.test.ts#L21)与[选择器缺选择服务](../../packages/spark-component/src/tests/runtime/selector-field-actions.test.ts#L5)改为明确失败，不再静默返回空结果。根测试 `--maxWorkers=3` 954 文件 21,034 项通过。未验实服。

2026-12-25 公共包连续落地（05-02-04，本地验证）。[缺页面服务、路由或弹窗的动作](../../packages/spark-component/src/tests/runtime/action-confirmation.test.ts#L680)给出明确失败，不再静默返回。根测试 `--maxWorkers=3` 953 文件 21,031 项通过。未验实服。

2026-12-25 公共包连续落地（05-02-04，本地验证）。[无视图刷新按钮](../../tests/ui/renderer/layout/renderer-toolbar.test.ts#L1029)给出明确失败提示。定向工具栏 45 项通过。根测试 `--maxWorkers=3` 953 文件 21,016 项通过。未验实服。

2026-12-25 公共包连续落地（05-02，本地验证）。[保存按钮按声明视图核许可](../../tests/ui/renderer/layout/renderer-toolbar.test.ts#L959)与[无继承视图仍派发保存](../../tests/ui/renderer/layout/renderer-toolbar.test.ts#L993)已落地。定向工具栏 44 项通过。根测试 `--maxWorkers=3` 953 文件 21,005 项通过。未验实服。

2026-12-24 公共包连续落地（05-02-04，本地验证）。[工具栏连击反例](../../tests/ui/renderer/layout/renderer-toolbar.test.ts#L916)在首次宿主命令尚未返回时再次点击，仍只派发原键一次。反例先写后跑，现状已锁住发起按钮，未改生产路径。定向工具栏 42 项通过。根测试 `--maxWorkers=3` 953 文件 20,992 项通过。未验实服。

2026-12-24 公共包连续落地（05-02-03，本地验证）。[过滤或翻页丢掉显式行](../../tests/runtime/data-view/explicit-selection-actions.test.ts#L689)后，当前行 discard 与表单提交零派发，自动首选行上的草稿不被当前行撤销带走。原行仍在结果中时只按原键提交和撤销；撤写许可后表单提交零派发。反例先失败后修正夹具，未改生产路径。根测试 `--maxWorkers=3` 953 文件 20,990 项通过。未验实服。

2026-12-24 公共包连续落地（05-02-03，本地验证）。[宿主命令禁用](../../tests/runtime/data-view/explicit-selection-actions.test.ts#L611)和[导航禁用](../../tests/runtime/data-view/explicit-selection-actions.test.ts#L666)在自动首选时成立，显式当前行后解除。[新增继承](../../tests/runtime/data-view/explicit-selection-actions.test.ts#L623)不把自动当前行当父行。[过滤或翻页](../../tests/runtime/data-view/explicit-selection-actions.test.ts#L641)丢掉显式父行后继承和宿主命令零派发。未验实服。

2026-12-24 公共包连续落地（05-02-03，本地验证）。[工具栏多选反例](../../tests/ui/renderer/layout/renderer-toolbar.test.ts#L865)在自动勾选时删除选择零派发；显式勾选无权行仍禁用；显式勾选许可行后只删原键一次。未验实服。

2026-12-24 公共包连续落地（05-02-03，本地验证）。[动作能力解析](../../packages/spark-component/src/page/actions/executor-helpers.ts#L376)的 `selectedRows` 只返回显式选择；自动首选对外为空。[触发行与当前行不同](../../tests/runtime/data-view/explicit-selection-actions.test.ts#L595)时按声明删除触发行 A，当前行仍为 B。未验实服。

2026-12-24 公共包连续落地（05-02-03，本地验证）。[剩余当前行动作](../../tests/runtime/data-view/explicit-selection-actions.test.ts#L453)在过滤或翻页丢掉显式行后，set-field、navigate、message-row、move 零派发；许可仍在时只按原键派发一次。[选中集撤权](../../tests/runtime/data-view/explicit-selection-actions.test.ts#L539)后 selected delete/patch 零派发。行内触发行仍用本次点击行。未验实服。

2026-12-24 公共包连续落地（05-02-03，本地验证）。[选中集复核](../../packages/spark-data/src/tests/data-view/data-view-selection-origin.test.ts#L90)在刷新丢掉部分行后只保留仍在结果中的显式原键。[过滤或翻页选中反例](../../tests/runtime/data-view/explicit-selection-actions.test.ts#L326)随后 selected delete/patch 零派发；剩余原键只派发一次。[显式当前行撤权](../../tests/runtime/data-view/explicit-selection-actions.test.ts#L367)后 delete/patch 零派发。未验实服。

2026-12-24 公共包连续落地（05-02-03，本地验证）。[显式选择来源](../../packages/spark-data/src/tests/data-view/data-view-selection-origin.test.ts#L60)在再次自动定位后仍保留原行和草稿；原行离开结果集后回到自动指针。[过滤或翻页反例](../../tests/runtime/data-view/explicit-selection-actions.test.ts#L181)随后 delete/patch/host-command 零派发。未验实服。

2026-12-19 第 1158 批（05-02-03，本地验证）。工作包 02。[表格](../../packages/spark-component/src/components/containers/data-views/RendererTable/RendererTable.vue#L478)在渲染后核原绑定代次和视图存活状态，用此刻当前行同步高亮，屏蔽同步产生的原生回调。[定位、清空与点击](../../packages/spark-component/src/tests/runtime/table-current-row.test.ts)仅点击分派一次。[应用目录](../../tests/runtime/application/application-manager/application-address-settings.test.ts#L87)程序定位 APP-2 后立即打开 APP-1，最终当前行和唯一打开地址均为 APP-1。未验实服。

2026-12-18 第 1054 批（05-02-04，本地验证）。[行宿主](../../packages/spark-component/src/components/containers/support/scope/RendererHostScope.vue#L53)提供原行身份，[按钮](../../packages/spark-component/src/components/containers/layout/action/RendererButton/RendererButton.vue#L234)在换行后拒绝旧监听器。派发时核对原行仍在所属视图。[命令反馈](../../packages/spark-component/src/components/containers/layout/action/RendererButton/RendererButton.vue#L135)只在原页面和原行绑定有效时显示。

[保留旧监听器](../../tests/ui/renderer/layout/button-row-callback.test.ts#L204)分别验证换行、换回及同键替换，旧点击零派发，新点击只传当前行项一次。[在途命令](../../tests/ui/renderer/layout/button-row-callback.test.ts#L218)仅改变游标时正常反馈，换行或移除原记录后不提示旧成功，不重发。重新绑定后可主动办理。

2026-12-18 第 1053 批（05-02-03，本地验证）。[单选页签和下拉框](../../packages/spark-component/src/components/fields/data-components/choice/FieldSelect/FieldSelect.vue#L109)共用原字段与选项来源检查，等待页面处理后复核控件是否仍在使用。[普通下拉框](../../packages/spark-component/src/components/fields/data-components/choice/FieldSelect/FieldSelect.vue#L160)只接受可用候选或清空，允许自建时另验创建条件。

[来源切换](../../tests/ui/field/choice/field-select-lifecycle.test.ts#L486)后旧页签零派发，新选择只处理一次，分别核对表单字段、选中键和当前行。[禁用或缺失](../../tests/ui/field/choice/field-select-lifecycle.test.ts#L512)的选项不触发页面动作，随后可清空。[等待期间切换控件再切回](../../tests/ui/field/choice/field-select-lifecycle.test.ts#L529)不接收旧结果。

2026-12-18 第 1050 批（05-02-01，本地验证）。[富文本单元格](../../packages/spark-component/src/components/fields/data-components/text/FieldHtmlEditor/FieldHtmlEditor.vue#L9)直接显示按本行许可处理的文本。[图标与色块取值](../../packages/spark-component/src/components/fields/context/useFieldPermission.ts#L238)只接收可见成员，空值不绘制默认白色色块。[选择框](../../packages/spark-component/src/components/fields/data-components/choice/FieldSelect/FieldSelect.vue#L146)的标签类型与同字段提示按绑定成员取值，其他提示字段独立核可读性。

[同键重查](../../tests/ui/renderer/data-table/renderer-table-select.test.ts#L134)按可见、脱敏、隐藏、恢复可见四次查询 K。可见时核富文本正文、图标类名、颜色样式、标签类型与提示，提示不含 JSON 其他成员。脱敏时四列只留掩码，隐藏时不展示，HTML 均不含原内容，重查恢复后无编辑。

2026-12-16 第 722 批（05-02-04，本地验证）。[自定义按钮](../../packages/spark-component/src/components/containers/layout/action/RendererButton/RendererButton.vue#L236)只接受当前回调绑定的点击。更换页面处理函数再换回也要丢弃原监听器。[行按钮反例](../../tests/ui/renderer/layout/button-row-callback.test.ts#L190)分别核直接换绑和换回，旧事件零派发，新点击只传原行一次。连击、同页独立按钮、停用恢复、原命令迟到和纯文案更新一起回归。业务结果仍由页面和原执行方接收。

2026-12-16 第 721 批（05-02-03，本地验证）。[单选定位](../../packages/spark-component/src/components/fields/data-components/choice/FieldSelect/FieldSelect.vue#L121)在页面动作分派前要求候选可用且正式键唯一命中目标视图，异步返回后仍须命中原行才同步选择和当前行。空串保留清空语义。[页面反例](../../tests/ui/field/choice/field-select-lifecycle.test.ts#L368)覆盖候选缺失、禁用及来源有候选但目标空间无该行，均不触发页面处理。仅验证本地运行实例。

2026-12-16 第 718 批（05-02-01，本地验证）。[显式当前行](../../packages/spark-component/src/components/display/useDisplayDataSource.ts#L115)取值和许可检查使用同一字段，优先 dataField，省略时用 field。[货币展示](../../packages/spark-component/src/components/display/data-components/value/DisplayText/DisplayText.vue#L49)按指定精度同时限定最少和最多小数位。[附加视图](../../tests/runtime/page/runtime/page-model-view-binding.test.ts#L389)的 12.34 分别呈现 ¥12、¥12.3、¥12.34，原值不变。内部表名相同与不同两种情况下均验证零值、false、空值、脱敏、隐藏和主视图独立。查询使用夹具，未验实服。

2026-12-15 第 437 批（05-02-04，本地验证）。[按钮动作绑定](../../packages/spark-component/src/components/containers/layout/action/RendererButton/useActionButtonRuntime.ts#L85-L93)更换动作、视图键、命令、结果方法或结果视图键时使旧监听及原次界面反馈失效。[宿主命令验证](../../tests/ui/renderer/layout/button-row-callback.test.ts#L114-L166)切换命令及切换后恢复原名，已发命令各执行一次，旧结果不提示成功，旧监听不能重发，新点击可办理。只改文案仍接收原次反馈。未验实服。

2026-12-15 第 436 批（05-02-03，本地验证）。[多选事件](../../packages/spark-component/src/components/containers/data-views/RendererTable/RendererTable.vue#L619-L634)在异步取消后复核原视图、可见范围、原选择和事件次序，仅对仍有效的操作按视图恢复复选框。[真实勾选](../../tests/ui/renderer/data-table/search/current-page-search.test.ts#L112-L134)使用无主键行，按本页搜索隐藏已选项后，分别取消勾选和取消撤选。原集合及可见勾选保持一致，业务回调各一次。未验实服跨页选择。

2026-12-15 第 434 批（05-02-01，本地验证）。[附加视图复查](../../tests/runtime/page/runtime/page-model-view-binding.test.ts#L389-L413)逐次查询零、false、空串、null 和恢复值，前两项显示原值，两类空值显示占位。读许可变为脱敏、隐藏后分别显示掩码和占位，页面 HTML 不含原文，主视图仍显示 B 的结果。未验实服。

2026-12-14 第 346 批（05-02-04，本地验证）。[保存动作](../../packages/spark-component/src/page/actions/action-data.ts#L846)对原视图待核的异常及失败提示核验原提交，缺少明细回执也不续接成功动作。部分完成列已确认数和编辑、保存失败数；新增行权限回读失败保留单独反馈。[恢复用例](../../tests/runtime/page/save-dataset-recovery.test.ts#L155)含模拟缺回执和明确失败；文件来源夹具丢回执后标准按钮再次操作仅一次写入。未验实服。

2026-12-14 第 345 批（05-02-04，本地验证）。[按钮](../../packages/spark-component/src/components/containers/layout/action/RendererButton/RendererButton.vue#L237)按激活期接收点击，停用后旧监听器失效，重新激活只接受新点击。异步等待显示加载并阻止重复触发，结束后恢复；不推定业务成功。[回调](../../tests/ui/renderer/layout/button-row-callback.test.ts#L169)与[确认原行](../../tests/ui/component/zero-code-events.test.ts#L871)分别验证重开与确认期间换行、换键、切域。未验实服。

2026-12-14 第 344 批（05-02-03，本地验证）。[表格](../../packages/spark-component/src/components/containers/data-views/RendererTable/RendererTable.vue#L534)按展示行集合与绑定代次接收事件，禁用、准备、加载及失败期间拦截行点击、当前行和多选变化，异步返回再核。[翻页回归](../../tests/ui/renderer/pagination/unknown-total.test.ts#L36)覆盖禁用、在途、失败及旧页迟到空选择，新页正常选择保持。未验实服。

2026-12-14 第 343 批（05-02-03，本地验证）。[表格](../../packages/spark-component/src/components/containers/data-views/RendererTable/RendererTable.vue#L518)按展示对象核行点击、当前行和选择，回调后核原绑定、展示范围及原选择再应用默认操作。[迟到事件](../../tests/ui/renderer/data-table/search/current-page-search.test.ts#L64)覆盖筛掉的行、同键副本、旧清空回调期间换源、另选和搜索。保留本页搜索隐藏的既有选择。未验实服跨页选择。

2026-12-14 第 341 批（05-02-01，本地验证）。[详情列表](../../packages/spark-component/src/components/display/non-data-components/structure/DisplayDescriptions/DisplayDescriptions.vue#L49)按 Element Plus 直接子项排版，内部仍由通用渲染器交[详情项](../../packages/spark-component/src/components/display/non-data-components/structure/DisplayDescriptions/DisplayDescriptionsItem.props.ts#L10)读取指定视图。[标签](../../packages/spark-component/src/components/display/data-components/value/DisplayTag/DisplayTag.vue#L60)按展示值选色，空标签不提供关闭入口。[徽标](../../packages/spark-component/src/components/display/data-components/value/DisplayBadge/DisplayBadge.vue#L56)隐藏空值并提示读取失败。[真实控件复验](../../tests/runtime/page/runtime/page-model-view-binding.test.ts#L328)核标题、关闭空载荷、脱敏、隐藏、失败及重查恢复。使用模拟数据来源，未验实服。

2026-12-14 第 340 批（05-02-01，本地验证）。[展示来源](../../packages/spark-component/src/components/display/useDisplayDataSource.ts#L84)分开传递读取失败和可展示值，原视图缺值不回落外层行。[文本](../../packages/spark-component/src/components/display/data-components/value/DisplayText/DisplayText.vue#L14)、[统计](../../packages/spark-component/src/components/display/data-components/value/DisplayStatistic/DisplayStatistic.vue#L9)、[进度](../../packages/spark-component/src/components/display/data-components/visual/DisplayProgress/DisplayProgress.vue#L9)提示失败，缺失数值不补零。[同页双视图](../../tests/runtime/page/runtime/page-model-view-binding.test.ts#L346)核隐藏、保留显式零、失败不展示异常原文、独立视图不变及重新读取恢复。数值控件使用替身核传值，未验实服。

2026-12-14 第 252 批（05-02-04，本地阶段回归）。[标准按钮](../../packages/spark-component/src/components/containers/layout/action/RendererButton/RendererButton.vue#L250)派发前重核可见、禁用和忙碌，等待动作链时仅锁原按钮，结束后恢复。[连击与直触](../../tests/ui/renderer/layout/button-row-callback.test.ts#L67)和同页双按钮反例改前共 5 例失败。企业配置读取按最新意图接收，机构范围切换由页面原代次和加载状态控制。标书原保存结果须先确认弹窗才可再查。与[页面运行](04-01-03-02-page-runtime.md#验收标准)合验，定版全仓 859 文件、15661 例通过。页面与数据、原次操作及恢复的正式资源回执及下游仍按原场景另验，跨应用复用另核[公共能力](../../docs/architecture/appworks-project-planning/project-governance-regression.md#a-11)。

2026-12-14 第 250 批（05-02-01、05-02-02，本地验证）。[文本控件](../../packages/spark-component/src/components/fields/data-components/text/FieldText/FieldText.vue#L22)在禁用的脱敏输入框用占位文字展示遮罩，值仍为空。[四类字段同表](../../tests/runtime/data-view/dataview-crud-bridge.test.ts#L1193)核只读零值、必填不可读的只写输入、只读脱敏、普通可写。普通修改、显式清空、主动填写只写项分别核编辑补丁和 DataSpaceRequest 组装的 Changed，仅含原键、原行凭据和本次改项。模拟传输发网前中止，未验服务回执和独立回读。

2026-12-14 第 249 批（05-02-03、05-02-04，本地验证）。[订阅实例](../../packages/spark-component/src/components/containers/runtime/useDataViewEventBridge.ts#L334)在来源改变至清理前即拒绝旧事件，解绑后重接同一视图也不转发上次异步错误。[双实例测试](../../tests/runtime/data-view/data-view-event-bridge-guard.test.ts#L84)逐一比对 10 类事件的注册和注销，复核保留实例、选择来源、重复释放和当前错误。改前 3 个反例失败，改后桥接 5 例通过。

使用可读不可写、必填不可读、脱敏和正常可写四种字段。核可见内容、提交改项、事件目标和分项反馈各自准确。

首个接收方复验见[标准组件包](../../docs/architecture/appworks-project-planning/platform-capability-projects.md#handoff-p05)。按实际采用范围逐项留证，未选用的能力不计通过。

验收依据见[页面与数据](../../docs/architecture/appworks-project-planning/project-governance-regression.md#a-09)、[原次操作及恢复](../../docs/architecture/appworks-project-planning/project-governance-regression.md#a-12)。

## 异常与恢复

用户选择两行却在第三行触发动作。核目标按事件约定确定，漏选、失权或确认后变更均不越权提交。页面重新取本次权限并核目标，组件按新状态恢复交互。已发请求继续按原次核实。
