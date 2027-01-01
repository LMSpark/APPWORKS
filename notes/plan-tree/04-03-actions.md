# 04-03 页面动作、回传与退出

[00 多企业在线应用开发与运维](00-appworks-plan.md) › [04 页面](04-page.md) · [策划 §6.2](../../docs/architecture/appworks-project-planning/appworks-platform-functional-requirements.md#62-功能清单)

## 目标与边界

动作作用于正确对象，页面退出后原提交仍可核验。组件表达意图，页面按声明编排动作，正式操作只经本次数据视图执行。

## 责任与前置

**页面动作负责人** 牵头。确定组件事件、目标视图、原查询对象、确认条件和允许返回的内容。

上游依据取自[04-02 页面输入与视图绑定](04-02-bindings.md)、[05-02 展示、输入、选择与反馈](05-02-interaction.md)。交付时点见[应用建设](../../docs/architecture/appworks-project-planning/requirements-traceability.md#i-03)、[工单办理](../../docs/architecture/appworks-project-planning/requirements-traceability.md#i-06)、[运维移交](../../docs/architecture/appworks-project-planning/requirements-traceability.md#i-08)。

适用条件见[设计发布及跨使用范围启用](../../docs/architecture/appworks-project-planning/project-governance-contracts.md#c-08)、[真实查询、字段与动作、条件执行](../../docs/architecture/appworks-project-planning/project-governance-contracts.md#c-09)、[原次结果、独立回读与恢复](../../docs/architecture/appworks-project-planning/project-governance-contracts.md#c-10)。

## 工作内容

| 编号 | 功能 | 输入 | 办理 | 输出与接收方 | 失败判定 |
| --- | --- | --- | --- | --- | --- |
| [04-03-01](../../docs/architecture/appworks-project-planning/requirements-traceability.md#f-04-03-01) <a id="04-03-01"></a> | 事件与动作配置 | 组件事件、原对象和待提交改项 | 把触发事件映射到目标视图、对象、动作与参数，确认前后核实际修改字段 | 经本次视图只提交已核改项，按原操作分项回送状态及可用结果 | 触发行与当前行不同时按声明取目标。确认期间目标变化先停办 |
| [04-03-02](../../docs/architecture/appworks-project-planning/requirements-traceability.md#f-04-03-02) <a id="04-03-02"></a> | 页面入口与交接 | 发起入口、正式页面与对象引用 | 菜单核节点，弹窗、嵌入页核发起入口和正式页面引用，映射最小输入 | 后继页按来源、范围、模型和正式键重新查询，原调用按声明接收选择、取消、提交或确认结果 | 跨页不带业务行、凭据或可写结论，发起页失效不再刷新旧实例 |
| [04-03-03](../../docs/architecture/appworks-project-planning/requirements-traceability.md#f-04-03-03) <a id="04-03-03"></a> | 退出、取消与恢复 | 草稿、已发请求和调用状态 | 取消未提交编辑，退出释放本次交互和旧响应，登记已发未结操作 | 获准人员在原范围查原次、按键重读、恢复下游或继续待核 | 不因关页撤销已发操作，不在新会话重投，回读失败保留原回执 |

## 交付与接收

<a id="w-15"></a>

页面从事件解析目标，经原查询对应的视图执行，逐项处理回执。跨页只交必要业务输入、状态和正式引用。

交原调用明确的状态或正式对象引用。接收方重查后办理下一步，未结事项交原范围的获准人员。

实现分工见[03-04-05 数据空间包](03-04-05-data-space.md)、[04-01-03 页面交付包](04-01-03-page-delivery.md)、[01-01-04 SPARK 平台接入与数据 SDK 包项目](01-01-04-platform-adapters.md)。

接收与协作节点为[03-05 应用交付与工单联验](03-05-release.md)、[01-04 运行保障与故障恢复](01-04-operations.md)。

本批独立交接：显式空事件行不借当前行，确认、提示输入和回执接收时拒绝换源，参数从原记录和原主键读取。[命令原行](../../packages/spark-component/src/page/actions/action-executor.ts#L805)。事件与动作配置由组件运行负责人接收，页面入口与交接由页面运行负责人和页面交付负责人接收，退出、取消与恢复由数据空间负责人及运维恢复方接收。现有执行器、页面上下文、运行实例和数据视图沿同一调用分别核对正常、拒绝、目标变化、迟到结果、取消、回读失败与不重发；本地工程证据已在本批台账登记，正式服务回执、在服版本和业务签收仍由相应责任方按原范围独立补证。

### 需求与源码覆盖

| WBS 交付项 | 需求依据 | 源码判断 | 源码定位 | 已见行为 | 待交付与验收 | 原差距 |
| --- | --- | --- | --- | --- | --- | --- |
| [04-03-01](#04-03-01) 事件与动作配置 | [FR-C05](../../docs/architecture/appworks-functional-requirements.md#fr-c05) 原批次保存 <a id="fr-c05"></a> | 可追 | [action-executor.ts 560](../../packages/spark-component/src/page/actions/action-executor.ts#L560-L562)、[action-data.ts 881](../../packages/spark-component/src/page/actions/action-data.ts#L881-L905)、[data-view.ts 2280](../../packages/spark-data/src/data-view/data-view.ts#L2280) | 保存动作核总成功和视图分项 | 原触发行与当前行不同、确认后换目标、局部失败时只提交已捕获改项，原对象按键回读 | — |
| [04-03-02](#04-03-02) 页面入口与交接 | 策划补充 | 可追 | [action-executor.ts 520](../../packages/spark-component/src/page/actions/action-executor.ts#L520-L521)、[application-scope.ts 49](../../src/platform-adapters/application-access/application-scope.ts#L49-L52)、[page-runtime-pool.ts 360](../../packages/spark-app/src/router/page-runtime-pool.ts#L360) | 有导航动作、应用路径和页面运行准备 | 按声明传业务参数与正式引用，目标重新核授权。返回值只由原调用接收 | — |
| [04-03-03](#04-03-03) 退出、取消与恢复 | [FR-C06](../../docs/architecture/appworks-functional-requirements.md#fr-c06) 恢复与错误反馈 <a id="fr-c06"></a> | 可追 | [runtime-page.ts 478](../../packages/spark-project-model/src/page/runtime-page.ts#L478)、[native-page-runtime-session.ts 155](../../packages/spark-app/src/router/native-page-runtime-session.ts#L155-L157)、[action-data.ts 961](../../packages/spark-component/src/page/actions/action-data.ts#L961) | 运行时释放和本地取消有独立路径 | 已派发事项仍归原绑定，释放不撤销真实结果。回读失败与未知分别恢复，不重发 | — |

## 验收标准

2026-12-25 公共包连续落地（04-03-01，本地验证）。[navigate 内置确认](../../packages/spark-component/src/tests/runtime/action-confirmation.test.ts#L617)、[open 内置确认](../../packages/spark-component/src/tests/runtime/action-confirmation.test.ts#L645)与[set-field 内置确认](../../packages/spark-component/src/tests/runtime/action-confirmation.test.ts#L671)在 `confirmMessage` 时弹出确认；取消或确认期间换目标后零派发。`confirmMessage: ''` 仍跳过确认。[action-executor.ts 339](../../packages/spark-component/src/page/actions/action-executor.ts#L339) 把这三类动作纳入确认捕获与重核。根测试 `pnpm run test:run` 954 文件 21,054 项通过。未接实服回执。

2026-12-25 公共包连续落地（04-03-01，本地验证）。[缺页面服务的消息、确认与提示](../../packages/spark-component/src/tests/runtime/action-confirmation.test.ts#L680)、[缺路由跳转](../../packages/spark-component/src/tests/runtime/action-confirmation.test.ts#L694)、[缺弹窗打开](../../packages/spark-component/src/tests/runtime/action-confirmation.test.ts#L703)、[宿主命令缺页面服务](../../packages/spark-component/src/tests/runtime/action-confirmation.test.ts#L712)改为明确失败，不再静默返回。根测试 `--maxWorkers=3` 953 文件 21,031 项通过。未接实服回执。

2026-12-25 公共包连续落地（04-03-01，本地验证）。[prompt 缺页面服务](../../packages/spark-component/src/tests/runtime/action-confirmation.test.ts#L617)、[空行消息](../../packages/spark-component/src/tests/runtime/action-confirmation.test.ts#L638)与[确认后刷新目标失效](../../packages/spark-component/src/tests/runtime/action-confirmation.test.ts#L656)改为明确失败，不再静默返回。根测试 `--maxWorkers=3` 953 文件 21,021 项通过。未接实服回执。

2026-12-25 公共包连续落地（04-03-01，本地验证）。[新增、行消息与宿主命令的内置确认](../../packages/spark-component/src/tests/runtime/action-confirmation.test.ts#L543)在 `confirmMessage` 时弹出确认；取消或确认期间换视图后零派发。`confirmMessage: ''` 仍跳过确认。确认前固定原目标，确认后复核。[action-executor.ts 337](../../packages/spark-component/src/page/actions/action-executor.ts#L337) 把这三类动作纳入确认捕获。根测试 `--maxWorkers=3` 953 文件 21,016 项通过。未接实服回执。

2026-12-25 公共包连续落地（04-03-01，本地验证）。[内置刷新确认](../../packages/spark-component/src/tests/runtime/action-confirmation.test.ts#L474)与保存确认在 `confirmMessage` 时弹出确认；取消、换视图或确认期间改草稿后零派发。`confirmMessage: ''` 仍跳过确认。[executeRefresh](../../packages/spark-component/src/page/actions/action-data.ts#L695) 与 [executeSaveDataSet](../../packages/spark-component/src/page/actions/action-data.ts#L838) 在确认前固定原目标。根测试 `--maxWorkers=3` 953 文件 21,005 项通过。未接实服回执。

2026-12-24 公共包连续落地（04-03-01，本地验证）。[过滤或翻页丢掉显式行](../../tests/runtime/data-view/explicit-selection-actions.test.ts#L689)后，当前行 discard 与 `submit-current-form` 零派发；原行仍在且许可仍在时只按原键办理一次。根测试 `--maxWorkers=3` 953 文件 20,990 项通过。未接实服回执。

2026-12-24 公共包连续落地（04-03-01，本地验证）。[确认期间剩余动作](../../packages/spark-component/src/tests/runtime/action-confirmation.test.ts#L388)在换当前行或触发行后，host-command、append-row、set-field、navigate、message-row、discard-changes 零派发。触发行与当前行不同时仍按声明取原目标；稳定对照只按原键派发一次。反例先写后跑，现状已停办。根测试 `--maxWorkers=3` 953 文件 20,986 项通过。未接实服回执。

2026-12-24 公共包连续落地（04-03-01，本地验证）。[需要原行的宿主命令](../../packages/spark-component/src/page/actions/executor-helpers.ts#L730)和[带字段占位的导航](../../packages/spark-component/src/page/actions/executor-helpers.ts#L720)在自动首选时禁用；[新增继承](../../packages/spark-component/src/page/actions/executor-helpers.ts#L205)无触发行时只认显式当前行。过滤或翻页丢掉显式父行后继承和宿主命令零派发。根测试 `--maxWorkers=3` 953 文件 20,962 项通过。未接实服回执。

2026-12-24 公共包连续落地（04-03-01，本地验证）。[触发行与当前行不同](../../tests/runtime/data-view/explicit-selection-actions.test.ts#L595)时按声明删除触发行，不改认当前行。根测试 `--maxWorkers=3` 953 文件 20,956 项通过。未接实服回执。

2026-12-24 公共包连续落地（04-03-01，本地验证）。[剩余当前行动作](../../tests/runtime/data-view/explicit-selection-actions.test.ts#L453)在显式行离开结果集后零派发；[选中集撤权](../../tests/runtime/data-view/explicit-selection-actions.test.ts#L539)后 selected 变更零派发。稳定对照只按原键派发一次。根测试 `--maxWorkers=3` 953 文件 20,954 项通过。未接实服回执。

2026-12-21 第 1260 批（04-03-01，本地）。[标准按钮条件](../../packages/spark-component/src/components/containers/layout/action/RendererButton/button-route-visibility.ts#L12)要求单值，路由仍保留重复参数。[条件组合](../../packages/spark-component/src/tests/runtime/button-route-visibility.test.ts#L20)区分单值可用、存在和缺失。[宿主合同](../../packages/spark-component/src/page/context/buildPageContext.ts#L44)允许按固定动作标识区分同名命令。按钮传声明，派发传实际输入，最终业务核验仍归宿主。[递交移交](03-05-05-03-bid-acceptance.md#验收标准)核新旧请求与同页其他动作。

2026-12-21 [第 1273 批](../data-space-retirement-ledger.md#appworks-operation-handoff-1273)（04-03-01）。宿主命令的路由 JSON 仅在声明可选且键不存在时允许省略。损坏、多值与缺失必填项在[执行前停止](../../packages/spark-component/src/page/actions/action-executor.ts#L113)。有值时保留原解析，JSON 文本 null 不能触发回退。

2026-12-21 第 1259 批（04-03-01，本地）。[宿主命令合同](../../packages/spark-component/src/page/context/buildPageContext.ts#L38)由运行池与渲染器共用。[运行池](../../packages/spark-app/src/router/page-runtime-pool.ts#L813)逐实例传递可执行的命令范围。[渲染器](../../packages/spark-component/src/page/renderer/SparkPageRenderer.vue#L304)先核初始化、预览状态和当前实例，[标准按钮](../../packages/spark-component/src/components/containers/layout/action/RendererButton/RendererButton.vue#L184)再按命令名收窄交互。[脚本与声明式动作](../../packages/spark-component/src/page/context/buildPageContext.ts#L224)在派发前复核，未提供该判断的原宿主沿用原逻辑。此判断不查询数据，不代替权限、参数、提交或回执校验。[标书四页](03-05-05-03-bid-acceptance.md#验收标准)验证混合操作，[双实例](../../packages/spark-app/src/tests/page-runtime-pool-inputs.test.ts#L34)与[脚本调用](../../packages/spark-component/src/tests/runtime/page-context-inputs.test.ts#L213)核同工具不同来源互不影响，缺来源时无派发。[工作令与合并结果](../data-space-retirement-ledger.md#appworks-command-support-1259)。

2026-12-18 第 1040 批（04-03-03，本地验证）。[通用取消修改](../../packages/spark-component/src/page/actions/executor-helpers.ts#L741)按绑定视图区分正在保存、原提交待核和可取消的本地修改。[弹窗前](../../packages/spark-component/src/page/actions/action-executor.ts#L374)及[实际撤销前](../../packages/spark-component/src/page/actions/action-data.ts#L948)核同一条件。待核时提示先核验原提交，不触发成功续办。[按钮判定](../../packages/spark-component/src/tests/runtime/action-confirmation.test.ts#L159)与[四种回执丢失路径](../../tests/runtime/page/save-dataset-recovery.test.ts#L739)验证直接取消、仅当前行、内置确认及等待期间丢回执，保留原批次和后来编辑。[保存等待](../../tests/runtime/page/save-dataset-recovery.test.ts#L770)中首笔 43 未返回时保留后来输入 58，确认首笔后再取消只撤下 58，回到 43，全程写一次。专用恢复流程仍由数据层按原次处理。

2026-12-18 第 1039 批（04-03-02，本地验证）。页面脚本的[复制](../../packages/spark-component/src/page/context/buildPageContext.ts#L182)与[上传](../../packages/spark-component/src/page/context/buildPageContext.ts#L208)沿用弹窗的激活期检查。停用时禁止新派发，切走再返回不把原请求的成功或异常交给新交互，宿主已发请求不撤销、不重投。[脚本上下文](../../packages/spark-component/src/tests/runtime/page-context-inputs.test.ts#L180)核停用、迟到成功和失败，以及当前调用正常返回或保留原异常。[工单页挂载](../../tests/runtime/page/page-dialog-navigation.test.ts#L215)在同一缓存实例切走并返回后，原请求完成不跳转，新点击独立完成后才打开工单 K。

2026-12-18 第 1038 批（04-03-01，本地验证）。[更新动作](../../packages/spark-component/src/page/actions/action-field-snapshot.ts#L24)只核对本次待写字段的可见性、可见原值和本地草稿，区分缺失与显式赋值。独立确认、输入完成和批量逐项派发前重核，其他字段的编辑不阻断本次操作。[输入框](../../packages/spark-component/src/page/actions/action-data.ts#L511)按触发行的可见编辑值预填，不向用户展示被遮蔽的原值。[包内反例](../../packages/spark-component/src/tests/runtime/action-confirmation.test.ts#L138)核同键行原地变化及无关编辑。[工单操作](../../tests/ui/component/zero-code-events.test.ts#L1449)核当前行与触发行不同、确认时改草稿、首行已发后次行改值。保留已发项，停止后续提交。

2026-12-16 第 709 批（04-03-03，本地验证）。[取消修改按钮](../../packages/spark-component/src/page/actions/node-to-descriptor.ts#L263)拒绝无效范围、空视图键和非文本确认消息。省略范围仍表示全部，current 只处理当前行。[内置确认](../../packages/spark-component/src/page/actions/action-executor.ts#L325)与独立确认共用原草稿核对。[配置反例](../../packages/spark-component/src/tests/runtime/action-confirmation.test.ts#L90)和[两行编辑](../../tests/runtime/data-view/dataview-crud-bridge.test.ts#L952)核拒绝确认、缺确认服务、换行、原编辑变化、新增改项、退出和续办分支替换时保留草稿。确认当前行后另一行保持原样，确认全部才撤销两行。只处理本地待取消修改，不撤回已发请求。

2026-12-16 第 708 批（04-03-02，本地验证）。[声明式导航](../../packages/spark-component/src/page/services/providePageRuntimeServices.ts#L57)在路由完成后比对派发时、实际到达及当前登记的完整匹配记录。地址相同但[没有匹配、移除或重挂原页面](../../packages/spark-component/src/tests/runtime/action-confirmation.test.ts#L75)均停止成功分支。无关路由变更不影响原目标。[工单入口](../../tests/ui/component/navigation-result.test.ts#L27)验证点击 42 后即使路径仍为 /ticket/42，原登记失效时也不提示详情已打开。此检查只控制后续动作，不撤销已完成的跳转，也不证明目标页面已加载数据或取得业务授权。

2026-12-16 第 707 批（04-03-01，本地验证）。[单行及批量更新](../../packages/spark-component/src/page/actions/patch-dispatch.ts#L31)在派发前记录主键定义、实际键和各组成字段值。编辑返回后，原行换键或复合键字段变化时停止旧提示与后续动作，批量也停止派发下一行。[同键替换对照](../../packages/spark-component/src/tests/runtime/action-confirmation.test.ts#L31)允许原次应用回调确认的新行，覆盖原行换键后成功与异常。[复合键](../../packages/spark-component/src/tests/runtime/action-confirmation.test.ts#L57)验证计算值未刷新时仍能检出变化。[声明式动作](../../tests/ui/component/zero-code-events.test.ts#L1182)核原键 0 仅派发一次，改键后不显示成功或续办。原次写入仍由数据方核验，未运行实服。

2026-12-15 第 501 批（04-03-03，本地）。[保存动作三组联测](../../tests/runtime/page/save-dataset-recovery.test.ts#L512)显式开启 DataTable 的 requireOriginalReceipt。丢回执后再保存只按原键读取一次，同值仍缺原请求终态，原批次保留、后来编辑未发。切换企业再切回，旧实例不再发起核验或写入，保留待核与草稿。使用模拟来源，未证明各应用已配置该策略或服务已提供原次终态。

2026-12-15 第 500 批（04-03-03，本地）。[页面动作错误处理](../../packages/spark-component/src/page/actions/action-executor.ts#L487)收到 DataSpaceSaveUnconfirmedError 时优先提示核验原提交、避免重复提交，不拼接配置的办理失败文案和底层异常。[工单联测](../../tests/runtime/data-space/formal-owner/data-space-source-identity.test.ts#L245)核丢回执只提示一次，原列表不刷新，分派不重发。此处未证明正式服务终态或原入口核验能力。

2026-12-15 第 498 批（04-03-02、03，本地）。[宿主命令直接接续刷新](../../packages/spark-component/src/page/actions/action-executor.ts#L348)在派发前记住原列表和查询范围，与确认分支复用同一检查。返回时列表已换绑或仅此时挂载均停止刷新及其下游。[四组用例](../../tests/ui/component/host-command-result.test.ts#L156)核原列表正常刷新一次、换绑、迟挂和命令抛错。路由跳转只证明导航结果，未验证正式工单回执和跨页返回。

2026-12-15 第 497 批（04-03-01、03，本地）。[指定结果视图的宿主命令](../../packages/spark-component/src/page/actions/action-executor.ts#L597)在输入提示前和派发前复核 DataView 的替换条件。[三个时间点](../../tests/ui/component/host-command-result.test.ts#L133)验证已有编辑不弹输入框、提示中新增编辑零派发、派发后新增编辑保留草稿且停止成功分支。后者仅拦截显示，原次业务结果仍需核验。未验正式跨页返回。

2026-12-15 第 495 批（04-03-01、03，本地）。[宿主命令](../../packages/spark-component/src/page/actions/action-executor.ts#L642)向结果视图回送单条记录或完整记录数组。部分行损坏、嵌套数组、空值及布尔值均保留原视图，提示结果格式错误并中止成功提示与后续动作。合法空数组可清空。[六组对照](../../tests/ui/component/host-command-result.test.ts#L107)只验证本地视图交接，正式业务结果仍需原次回执及回读。

2026-12-15 第 494 批（04-03-02、03，本地）。[声明式跳转](../../packages/spark-component/src/page/actions/action-executor.ts#L231)成功续办与失败提示共用原入口及触发行核对。[五个对照](../../tests/ui/component/navigation-result.test.ts#L5)验证同键重查、路由替换或字段变化后不向新目标报旧错误，原行有效或仅移动当前行时提示一次。各次只跳转一次。正式跨企业资源引用仍待证。

2026-12-15 第 492 批（04-03-02，本地）。[业务表单参数](../../src/views/features/workflow/flow-runtime/run-page/model/flow-run-business-tab.ts#L57)沿单值合同按解码后的名称判重，即使值相同也不按先后挑选。[嵌入入口](../../src/views/features/workflow/flow-runtime/run-page/ui/flow-run-route-renderer.vue#L72)拒绝数组参数，不挂载歧义子页。[四例](../../tests/runtime/page/structured-config/workflow/flow-run-page/flow-run-route-renderer.test.ts#L11)验证原键重复、编码重名、空值冲突及修正后路由和组件同取 A&B、备注显式空串。多值输入未定义，正式业务读取另验。

2026-12-15 第 491 批（04-03-02、03，本地）。[嵌入表单](../../src/views/features/workflow/flow-runtime/run-page/ui/flow-run-route-renderer.vue#L34)每次挂载独立提供业务路由。同一页签、同一缓存键切换对象后，[真实 Vue 子页](../../tests/runtime/page/structured-config/workflow/flow-run-page/flow-run-route-renderer.test.ts#L10)的原监听不再接收新键，卸载和迟到读取保留原键，新实例按新键读取并接管回调，外层流程路由不变。仅验证引用交接，未验实服查询。

2026-12-15 第 490 批（04-03-01、02、03，本地）。[办理入口](../../src/views/features/workflow/flow-runtime/run-page/ui/use-flow-run-page.ts#L385)在预检前固定业务表单实例。已声明但未挂载时等待，派发前替换时停办并保留意见。[命令](../../src/platform-adapters/resources/system/workflow/manage/flow-run-page/command/flow-run-command-resource.ts#L165)派发后按原目标与资源证明接收结果，页面变化不调用过期表单；[未知结果](../../src/views/features/workflow/flow-runtime/run-page/model/flow-run-business-submit.ts#L29)保留原次核验。[五项挂载验证](../../tests/runtime/page/structured-config/workflow/flow-run-page/flow-run-page-mount.test.ts#L832)含重挂后人工提交、桌面和移动换表单、已确认和未知。未验实服。

2026-12-15 第 489 批（04-03-01，本地）。[流程办理](../../src/views/features/workflow/flow-runtime/run-page/ui/use-flow-run-page.ts#L328)在读取选项前固定步骤原行、流程实例、入口与表单。选项返回至首次提交期间同键重读须重新办理。[桌面和移动挂载](../../tests/runtime/page/structured-config/workflow/flow-run-page/flow-run-page-mount.test.ts#L871)验证旧面板保留意见、业务回调与审批派发均为零，关闭再开重新读取；选项加载期间重读也不展示旧选项，重开可办理。正式审批及工单分派另验。

2026-12-15 第 449 批（04-03-03，本地验证）。[异步失败提示](../../packages/spark-component/src/page/actions/action-executor.ts#L571-L641)先复核原页面、输入、结果视图及派发次序。原调用仍有效时按原错提示一次，目标已变时停止界面续办，不重发命令。[十六例](../../tests/ui/component/host-command-result.test.ts#L61-L88)分别在提示输入、命令、结果方法、提示详情处核当前失败、换行集、换路由参数和后发接管。原服务回执未验。

2026-12-15 第 448 批（04-03-01，本地验证）。[按结果视图固定查询与派发次序](../../packages/spark-component/src/page/actions/action-executor.ts#L710-L754)，同条件重读、替换行或[后发命令接管显示](../../packages/spark-component/src/page/actions/action-executor.ts#L600-L636)后，旧调用不得回填或继续成功分支。已经派发的业务结果仍按原次核验。[七项用例](../../tests/ui/component/host-command-result.test.ts#L8-L59)覆盖确认前后重读、替换行、两种返回次序、不同视图及取消确认。未验实服。

2026-12-15 第 447 批（04-03-01，本地验证）。[宿主命令](../../packages/spark-component/src/page/actions/action-executor.ts#L751-L798)确认前固定命令、参数、页面输入、触发行查询及结果视图，派发与返回时复核。仅移动当前行指针仍取触发行，确认期间改目标零派发，已发后查询变更不向新目标回填。[工单十例](../../tests/ui/component/zero-code-events.test.ts#L805-L839)核对实际调用与两视图行数。未验实服。

2026-12-15 第 446 批（04-03-02，本地验证）。[SmartBid 发布宿主](../../src/views/features/application/smart-bid/authoring/ui/entry/publication/published-page-binding.ts#L80-L96)固定本次声明的场景集合，核对全部场景输入及未声明的页面、视图条件。仅[标准动作入口](../../src/views/features/application/smart-bid/authoring/ui/entry/publication/smart-bid-page-call.ts#L105-L111)接收已声明的伙伴空间。[动作页](../../tests/app/features/application/smart-bid/domain/operation/agent-module/smart-bid-page-call.test.ts#L624-L630)核增删替换、原数组后改与合法换序，[评审页](../../tests/app/features/application/smart-bid/domain/content/workspace/content-authoring-target.test.ts#L49-L67)核冲突时来源工厂零调用。未验跨企实服。

2026-12-15 第 419 批（04-03-03，本地验证）。发起页失效而视图仍存活时，[删除](../../packages/spark-component/src/page/actions/action-data.ts#L287)、[更新](../../packages/spark-component/src/page/actions/action-data.ts#L486)、[移动](../../packages/spark-component/src/page/actions/action-data.ts#L660)与[表单](../../packages/spark-component/src/page/actions/action-data.ts#L764)停止未派发改项。[旧提示](../../packages/spark-component/src/page/actions/executor-helpers.ts#L298)不进入新交互。[九项反例](../../tests/runtime/data-view/dataview-crud-bridge.test.ts#L1390)核等待确认、输入与校验时退出，批量首笔完成后退出保留首行处理结果，第二行未派发。未验跨会话原次查询与实服。

2026-12-15 第 418 批（04-03-02，本地验证）。[缓存页停用](../../packages/spark-component/src/page/renderer/SparkPageRenderer.vue#L94)结束本次选择，[脚本选择器](../../packages/spark-component/src/page/context/buildPageContext.ts#L149)逐次合并页面、激活期及调用方信号。[挂载](../../tests/runtime/page/page-dialog-navigation.test.ts#L178)核切走清空候选、切回独立重开、旧关闭通知不影响新选择。[取消与失败](../../packages/spark-component/src/tests/runtime/page-context-inputs.test.ts#L115)核已取消不派发、迟到结果不交付、有效调用异常保留。未验实服跨企业正式引用。

2026-12-15 第 417 批（04-03-02，本地验证）。[页面动作上下文](../../packages/spark-component/src/page/renderer/SparkPageRenderer.vue#L374)按 open.target 匹配[本页唯一命名弹窗或抽屉](../../packages/spark-component/src/page/context/page-component-registry.ts#L87)，[执行器](../../packages/spark-component/src/page/actions/action-executor.ts#L507)复核确认前原实例，打开且可见才续办。取代无接收端的全局事件。[登记核验](../../packages/spark-component/src/tests/capability/capability-system.test.ts#L350)覆盖同名、缺失及类型不符。[双页与确认](../../tests/runtime/page/page-overlay-actions.test.ts#L13)核同名隔离、替换、释放与未打开。验证止于组件显隐值，未验浏览器动画、跨页回传或实服。

2026-12-15 第 416 批（04-03-02，本地验证）。[导航](../../packages/spark-component/src/page/actions/action-executor.ts#L189)固定发起路由器，确认后不向替换入口派发。[返回后](../../packages/spark-component/src/page/actions/action-executor.ts#L233)复核原调用、路径和原行读取依据，失效只停续办，不重跳。[九项用例](../../tests/ui/component/zero-code-events.test.ts#L377)覆盖重查、字段改变、释放、原事件行与游标独立及静态跳转。另查 open 仅派发 spark:open，仓内未见接收方，待核同页弹窗和抽屉的实例匹配与实际打开结果。未验实服。

2026-12-15 第 415 批（04-03-01，本地验证）。[set-field](../../packages/spark-component/src/page/actions/action-executor.ts#L889)和[静态 patch](../../packages/spark-component/src/page/actions/action-data.ts#L402)复核最终生效的字段与值，确认期间同字段换值或修改嵌套对象时停发。[页面动作](../../tests/ui/component/zero-code-events.test.ts#L1152)核外层与直接确认、触发行 0 与当前行 1、批中变值只保留首笔原参数且不续办。[覆盖规则](../../packages/spark-component/src/tests/runtime/view-runtime-state.test.ts#L274)核显式 0 覆盖同名默认值。未验实服。

2026-12-14 第 391 批（04-03-01，本地验证）。[清空目标](../../packages/spark-component/src/page/actions/action-clear-rows.ts#L13)覆盖所有已加载的标准 children。直接或外层确认期间子行同键替换、改键、追加或许可失效时保留列表并停止续接。[子行用例](../../tests/ui/component/zero-code-events.test.ts#L1423)同时验证稳定列表可清空。只清本地，不查询未加载分支。

2026-12-14 第 337 批（04-03-03，本地验证）。[命令](../../packages/spark-data/src/data-set-command/data-set-command-view.ts#L422)生成请求证明后、[文件新增和更新](../../packages/spark-data/src/query/file-resource-adapter.ts#L582)及[删除](../../packages/spark-data/src/query/file-resource-adapter.ts#L728)读完基线后，在实际写入前复查原写入条件及对应文件许可。[命令释放](../../packages/spark-data/src/tests/dataset/command/data-set-command-submit.test.ts#L65)和[文件许可变化](../../packages/spark-data/src/tests/query/file-resource-rebind-capture.test.ts#L38)均零派发。原次回读不走新写入检查。跨会话原次查询与实服待验。

2026-12-14 第 336 批（04-03-03，本地验证）。[保存派发](../../packages/spark-data/src/strategies/query-save/query-save-dispatch-delegate.ts#L198)在正式数据库写入排队后复核原视图与数据集，释放后未发的写入停止。[两种释放时序](../../tests/runtime/data-space/formal-owner/formal-save-transport.test.ts#L9)均只发一次。原请求已发且丢失响应时，同一运行 owner 下另一实例同键写入仍被拒绝。跨会话查原次仍需服务合同。

2026-12-14 第 335 批（04-03-03，本地验证）。[通用保存](../../packages/spark-component/src/page/actions/action-data.ts#L860)对已确认新增但原行权限未回读的视图提示待回读，停止成功续接。无未确认保存时再次操作只按原视图恢复权限，不顺带提交新编辑。[目标捕获](../../packages/spark-data/src/strategies/dataset/dataset-save-journal-delegate.ts#L83)防止确认期间恢复转成写入。[退出与重试](../../tests/runtime/page/save-dataset-recovery.test.ts#L76)核一次新增、失败再读、保留新编辑和解除退出限制。未验跨会话接续或实服。

2026-12-14 第 334 批（04-03-03，本地验证）。[渠道回执](../../src/views/features/application/smart-bid/authoring/model/review/submission/content-channel-receipt-pairing-reader.ts#L22)、[原办理候选](../../src/views/features/application/smart-bid/authoring/model/review/submission/content-channel-receipt-candidates.ts#L21)和[截止记录](../../src/views/features/application/smart-bid/authoring/model/review/deadline/content-deadline-record-reader.ts#L17)只接收声明的完整回查范围，附加筛选或父级条件不能缩小候选集。[同对象两笔办理](../../tests/app/features/application/smart-bid/domain/content/review/submission/content-channel-receipt-pairing-reader.test.ts#L76)保留待配对，按办理号重读后唯一匹配 B，变更过滤后拒用旧结果。未验真实渠道。

2026-12-14 第 333 批（04-03-03，本地验证）。[原次范围](../../src/views/features/application/smart-bid/authority/original-registration-view.ts#L53)按字段与参数逐项核对，拒绝附加筛选和父级约束。原请求登记证明持续有效时，[办理事件读取失败](../../src/views/features/application/smart-bid/authoring/model/review/submission/content-submission-events-reader.ts#L67)提示已登记、按原请求回查且勿重投。[页 13 测试](../../tests/app/features/application/smart-bid/domain/operation/agent-module/smart-bid-page-call.test.ts#L240)模拟失败后再次点击，仅查原请求和事件，取得原派发事实，未写入或触发 AI。渠道正式回执另验。

2026-12-14 第 332 批（04-03-02，本地验证）。[标准动作](../../src/views/features/application/smart-bid/authoring/ui/entry/publication/smart-bid-page-call.ts#L150)逐次捕获运行代次和取消信号，在派发前、返回时和消费回执时复核原会话及调用。失效只中止界面消费，不重发命令。[三个正式配置页](../../tests/app/features/application/smart-bid/domain/operation/agent-module/smart-bid-page-call.test.ts#L568)模拟提交，覆盖等待期间及接收后重载、释放、取消，重载后新提交独立。未验实服原次结果。

2026-12-14 第 331 批（04-03-02，本地验证）。[SmartBid 发布宿主](../../src/views/features/application/smart-bid/authoring/ui/entry/publication/published-page-binding.ts#L86)创建前统一核对准备时的项目和当前人、目标主场景及运行实例存活状态。企业范围拒绝额外项目。保留正文与作业单场景限制、动作页主场景要求。[六项反例](../../tests/app/features/application/smart-bid/domain/content/workspace/content-authoring-target.test.ts#L49)改前未拦截，改后均未调用业务来源工厂。未验工单跨企正式引用。

2026-12-14 第 302 批（04-03-03，本地验证）。[两次保存](../../tests/runtime/page/structured-config/workflow/flow-design/flow-design-directory-mount.test.ts#L285)各自等待原目录回读，逐轮核对关闭、新增与保存锁，重复点击未增写或多读。目录 15 项通过。真实业务未验。

2026-12-14 第 254 批（04-03-03，本地验证）。[工作流设计页路由测试](../../tests/runtime/page/structured-config/workflow/workflow-design.graph-and-execution.test.ts#L79)用真实路由、命令视图和模拟服务验证等待回执及结果未知时切换与退出均被拦截，原数据集、原行键保留。延迟确认后可退出，发送始终一次。服务缺按原请求查结果的合同，未知未签收。

2026-12-14 第 253 批（04-03-02、04-03-03，本地验证）。[按钮](../../packages/spark-component/src/components/containers/layout/action/RendererButton/useActionButtonRuntime.ts#L85)按激活期接收返回，[宿主命令](../../packages/spark-component/src/page/actions/action-executor.ts#L598)在输入、调用及结果方法返回时复核，结果写入和弹窗关闭后再核来源与绑定。失活时不继续调用、不投影迟到结果、不成功提示，已发命令仍归原次。[返回边界](../../tests/ui/component/zero-code-events.test.ts#L1378)与[同一缓存实例重开](../../tests/runtime/data-view/dataview-crud-bridge.test.ts#L1355)改前 7 例失败，改后 8 例通过。

2026-12-13 第 219 批（04-03-03，本地验证）。[原提交保留](../../src/views/features/workflow/flow-model/design/ui/flow-design-page.vue#L75)覆盖提交中、结果未知和已确认待回读。切到 FM-2 后禁用核验与取消，返回 FM-1 不重载、不覆盖原批次。[双来源断回执联测](../../tests/runtime/page/structured-config/workflow/flow-design/flow-design-page-mount.test.ts#L264)数据库原键 N1 即使读到记录，缺原请求终态仍待核验，文件零上传。文件回执丢失时核清后刷新目录一次，原文件仅上传一次。

2026-12-13 第 218 批（04-03-03，本地验证）。[目标变更](../../src/views/features/workflow/flow-model/design/ui/flow-design-page.vue#L287)保留正在保存或待回读的原工作区。目标不符时提示返回原流程并禁用重试。[保存确认交接](../../tests/runtime/page/structured-config/workflow/flow-design/flow-design-page-mount.test.ts#L310)与[目录刷新](../../tests/runtime/page/structured-config/workflow/flow-design/flow-design-page-mount.test.ts#L338)覆盖 FM-1 切换 FM-2，原提交在返回 FM-1 后按原步骤继续，成功核清后可装载 FM-2。每例文件仅写一次。

2026-12-13 第 217 批（04-03-03，本地验证）。[流程设计](../../src/views/features/workflow/flow-model/design/ui/flow-design-page.vue#L316)区分工作区回读和目录刷新，未核清前保护原实例。[操作按钮](../../src/views/features/workflow/flow-model/design/ui/tool/script.js#L17)仅在对应读取失败后显示重试。[连续故障联测](../../tests/runtime/page/structured-config/workflow/flow-design/flow-design-directory-mount.test.ts#L362)核工作区读取失败后不刷新目录，工作区恢复而目录失败时保留弹窗并提示，重试仅增加一次目录读取，设计读取与写入次数不变。

2026-12-13 第 216 批（04-03-03，本地验证）。[流程模型目录](../../src/views/features/workflow/flow-model/ui/flow-model-list-page.vue#L73)提交开始至原键回读完成持续保留实例，读到旧值时转为待重读。[目录挂载联测](../../tests/runtime/page/structured-config/workflow/flow-design/flow-design-directory-mount.test.ts#L136)在回执确认后暂停读取，验证关闭被拒；旧值返回后按 FM-1 重读，核清后关闭。以倒序同名记录重新装配独立实例，只有 FM-1 对应新备注，原页一次写入、新页零写入。

2026-12-13 第 215 批（04-03-03，本地验证）。[原生功能页](../../src/views/features/shared/runtime/use-feature-page-runtime.ts#L114)重载与退出共用运行实例及页面独立保留条件。[实例池](../../packages/spark-app/src/router/system-page-identity/system-page-identity-pool.ts#L165)优先核原调用阻断原因，页面额外待办仍阻止关闭。单标签只查本实例，切域查全部，强制撤销仍释放。[原生保存联测](../../tests/runtime/data-space/formal-owner/data-space-detached-native-lifecycle.test.ts#L47)核独立回读标志、提交中与后续编辑、撤销重开不重发。[标签联测](../../tests/runtime/page/runtime/system-page-dirty.test.ts#L91)核不同参数下关闭干净实例不影响原待办。

2026-12-13 第 214 批（04-03-03，本地验证）。[页面运行实例](../../packages/spark-project-model/src/page/runtime-page.ts#L256)统一判定退出阻断原因。[标签](../../packages/spark-app/src/navigation/useTabPages.ts#L126)、[实例池](../../packages/spark-app/src/router/page-runtime-pool.ts#L852)和[渲染重载](../../packages/spark-component/src/page/renderer/SparkPageRenderer.vue#L246)按原调用区分草稿、提交中、结果未知和新增行权限待回读。[回执丢失联测](../../tests/runtime/page/runtime/page-runtime-tabs.test.ts#L438)由本地数据源保留原变更，核验通过后另验权限回读，原查询上下文匹配、仅一次模拟写入，恢复后允许关闭。

2026-12-13 第 213 批（04-03-03，本地验证）。[批量关闭](../../packages/spark-app/src/navigation/useTabPages.ts#L208)导航后先复核整组再释放首个实例。[十二标签联测](../../tests/runtime/page/runtime/page-runtime-tabs.test.ts#L643)在导航等待期间给第二页新增编辑或置为提交中，关闭受阻后仍保留全部十二个实例、第二页状态和第一页交互状态。导航已完成时保留落点，用户仍可切回。提交中使用本地状态模拟。

2026-12-13 第 212 批（04-03-03，本地验证）。[初始化结果](../../packages/spark-component/src/page/renderer/SparkPageRenderer.vue#L392)识别本次交互过期，提示核对已发操作、保留编辑再重开。保留真实故障诊断。切回不自动重放初始化，不启动默认查询。[中断与重开](../../tests/runtime/page/page-dialog-navigation.test.ts#L14)分别在后台、已返回及关闭后交回旧确认，原调用零查询，新实例独立确认后仅查询一次。

2026-12-13 第 211 批（04-03-02，本地验证）。[脚本上下文](../../packages/spark-component/src/page/context/buildPageContext.ts#L104)在弹窗、实体选择和文件浏览前后复核标签激活期及原页面代次。[事件调用](../../packages/spark-component/src/page/renderer/SparkPageRenderer.vue#L313)只消化本次装载专有的交互过期错误。[联测](../../tests/runtime/page/page-dialog-navigation.test.ts#L84)覆盖确认后提示与跳转、切走、切回取消、重载及关闭。[上下文测试](../../packages/spark-component/src/tests/runtime/page-context-inputs.test.ts#L76)核正常错误原样返回、信号中止及失效后零新增调用。已发上传、业务命令仍按原调用处理。

2026-12-13 第 210 批（04-03-02，本地验证）。[缓存标签](../../packages/spark-component/src/page/renderer/SparkPageRenderer.vue#L375)按事件固定本次激活期，[数组处理](../../packages/spark-component/src/page/binding/bind-normalize.ts#L89)逐项复核。切走或返回后，失效的确认和取消均不得跳转或再弹窗。保留原实例，重新点击可以正常进入。[静态页联测](../../tests/runtime/page/page-dialog-navigation.test.ts#L84)覆盖后台、返回、取消、连续动作和零场景请求。脚本内部异步续办另核。

2026-12-13 第 209 批（04-03-02，本地验证）。[实例池](../../packages/spark-app/src/router/page-runtime-pool.ts#L359)按路径及具名参数区分同一节点、同一工具的不同对象。[来源到详情联测](../../tests/runtime/page/runtime/page-scenario-inputs.test.ts#L367)通过声明式导航仅传原可读键，宿主按节点声明注入 TARGET@Records@detail，核实际查询过滤、输入、返回行和写入限制。A/B?# 与 0 分别独立装配，关闭前者保留后者，重开重新查询。覆盖提供或省略当前路由读取器两种模式。宿主映射与 HTTP 为夹具，[节点参数正式来源](03-03-03-02-node-invocation.md#验收标准)与实服回读仍待核实。

2026-12-13 第 208 批（04-03-02，本地验证）。[动态路径来源](../../packages/spark-component/src/page/actions/action-executor.ts#L189)由 dataViewKey 或已绑定容器指定，使用原查询的可读标量字段。触发行优先，无事件行和作用域行时才取当前行。[确认分支](../../packages/spark-component/src/page/actions/action-executor.ts#L804)预先捕获各自目标，执行时只复核所选分支。[行与字段用例](../../tests/ui/component/zero-code-events.test.ts#L490)覆盖同键副本、隐藏与脱敏、换行、重查、改值和事件包装。静态路径无需视图。尚未验证目标页正式查询。

2026-12-13 第 207 批（04-03-02，本地验证）。[页面事件](../../packages/spark-component/src/page/renderer/SparkPageRenderer.vue#L380)持有原调用检查，[宿主确认](../../packages/spark-component/src/page/services/buildPageService.ts#L255)区分确认、取消与关闭。重载、替换或卸载后旧分支不再跳转。[路径参数](../../packages/spark-component/src/page/actions/action-executor.ts#L215)按标量编码，保留零与 false，缺项、对象、内部字段及无效参数不跳转，路由失败不续办。[静态页面实挂](../../tests/runtime/page/page-dialog-navigation.test.ts#L84)核对目标和零场景加载，[导航对照](../../tests/ui/component/zero-code-events.test.ts#L411)核对参数与结果。尚需核对动态来源的字段可读性、弹窗对象引用与目标重查。

2026-12-13 第 206 批（04-03-01，本地验证）。[删除动作](../../packages/spark-component/src/page/actions/action-data.ts#L286)复核原查询、绑定和触发行，逐笔比对剩余选择。切域、换行、同键替换或批末选择变化不再显示原结果或执行后继动作。[十二项回执场景](../../tests/runtime/data-view/dataview-crud-bridge.test.ts#L814)与[确认和取消](../../tests/ui/component/zero-code-events.test.ts#L577)验证本地删除和页面反馈，未验实服。

2026-12-13 第 205 批（04-03-01，本地验证）。[记录查询和原行](../../packages/spark-data/src/strategies/crud/crud-delegate.ts#L209)，发出前再核目标。[更新](../../packages/spark-data/src/strategies/crud/crud-delegate.ts#L251)与[删除](../../packages/spark-data/src/strategies/crud/crud-delegate.ts#L279)回执只由原查询的原对象接纳。迟到结果仍返回原调用。[八项即时提交对照](../../packages/spark-data/src/tests/data-view/data-view-editing-checkpoint.test.ts#L32)含同键替换、查询变化、发出前换行、编辑失败和稳定删除。未验实服和删除后页面续办。

2026-12-13 第 204 批（04-03-01，本地验证）。[DataView 编辑](../../packages/spark-data/src/data-view/data-view.ts#L2231)记录原生更新产生的对象，[编辑委托](../../packages/spark-data/src/strategies/editing/editing-rows-delegate.ts#L504)核实原查询、实际应用行与后续编辑。[表单动作](../../packages/spark-component/src/page/actions/action-data.ts#L786)只在绑定仍有效时继续。失败保留草稿，[在途输入、切行、同键替换、释放、切域与成功对照](../../tests/runtime/data-view/dataview-crud-bridge.test.ts#L854)通过。界面续办判定不能充当持久化证明。

2026-12-13 第 203 批（04-03-01，本地验证）。[标准输入与按钮](../../tests/runtime/data-view/dataview-crud-bridge.test.ts#L888)覆盖当前行切出再返回、无当前行时固定原行。提交前[比对编辑态](../../packages/spark-component/src/page/actions/action-data.ts#L727)，有冲突则拒绝，完全一致才[按原键应用编辑](../../packages/spark-component/src/page/actions/action-data.ts#L777)。核对原行更新、已应用的草稿消除、另一行草稿保留。未验服务回读。

2026-12-13 第 202 批（04-03-01，本地验证）。[标准按钮](../../packages/spark-component/src/components/containers/layout/action/RendererButton/useActionButtonRuntime.ts#L83)取最近[表单](../../packages/spark-component/src/components/containers/data-views/RendererForm/RendererForm.vue#L146)的校验与草稿。[核对绑定原行与可写改项](../../packages/spark-component/src/page/actions/executor-helpers.ts#L563)，[确认与异步校验](../../packages/spark-component/src/page/actions/action-data.ts#L727)后再次比对视图、原对象、键、字段和值，仅提交本次改项。[当前行、固定行与卸载用例](../../tests/runtime/data-view/dataview-crud-bridge.test.ts#L888)通过。尚未验证真实服务回执与独立重开。

2026-12-13 第 201 批（04-03-01，[父键解析](../../packages/spark-component/src/page/actions/action-data.ts#L610)、[派发](../../packages/spark-component/src/page/actions/action-data.ts#L639)、[动作验证](../../tests/ui/component/zero-code-events.test.ts#L1293)、[按钮配置](../../tests/runtime/data-view/dataview-crud-bridge.test.ts#L770)）。仅显式 newParentId 为 null 表示移到根，0 是有效键。字段来源须可读且属于本视图。确认期间复核原节点、父键、已加载的父行、位置和当前编辑许可，变化时停止派发与成功续接。未加载的显式父键仍由数据层及服务核实，未证明实服接受。

2026-12-13 第 200 批（04-03-01，[删除](../../packages/spark-component/src/page/actions/action-data.ts#L264)、[批量停止](../../packages/spark-component/src/page/actions/action-data.ts#L330)、[行标签](../../packages/spark-component/src/page/actions/action-data.ts#L363)、[十三项验证](../../tests/ui/component/zero-code-events.test.ts#L1238)）。独立确认和删除确认后复核原视图、目标行、主键和当前删除许可。提示仅使用按读取结果处理的标签。已删项退出选择，失败项仍占原位置，逐个核对待删原行。遇到改选、换行或许可失效时停止，部分完成报告进度，不执行整批成功续接。

2026-12-13 第 199 批（04-03-01，[原目标](../../packages/spark-component/src/page/actions/action-data.ts#L415)、[输入框](../../packages/spark-component/src/page/actions/action-data.ts#L509)、[批量停止](../../packages/spark-component/src/page/actions/action-data.ts#L544)、[十三项验证](../../tests/ui/component/zero-code-events.test.ts#L1151)）。patch 区分触发行、当前行和原选中项。独立确认、配置确认和输入后重核原视图、行、主键、修改字段与当前写权。只有可见字段可预填原值。已确认项保留结果，未发项遇到目标或权限变化时停止并报告进度，不执行成功续接。

2026-12-13 第 198 批（04-03-01，[首次确认](../../packages/spark-component/src/page/actions/action-executor.ts#L804)、[派发前复核](../../packages/spark-component/src/page/actions/action-executor.ts#L519)、[十项反例与对照](../../tests/ui/component/zero-code-events.test.ts#L1099)）。独立确认前按每个 set-field 的显式或容器视图记录当前行身份。确认、取消、嵌套和成功续接均核原视图、行对象、内部键、实际主键字段和值及赋值字段。变化时零编辑、提示目标失效并停止成功续接。无关视图换行不影响原目标。

2026-12-13 第 197 批（04-03-01，[目标核对](../../packages/spark-component/src/page/actions/executor-helpers.ts#L585)、[执行](../../packages/spark-component/src/page/actions/action-data.ts#L719)、[原键反例](../../tests/runtime/data-space/permission-resolver.test.ts#L135)）。set-field 按声明视图或容器视图的当前行核字段写权，只用视图主键。显式 idField 不一致时停止，键值 0 有效。[确认分支](../../packages/spark-data/src/tests/node-tree/row-bindings.test.ts#L64)中独立视图只作用于当前动作，续接未指定时沿用按钮视图。[AI 候选](../../tests/app/services/page-design-ai-runner.test.ts#L369)核目标视图输出字段，不能以列存在推定写权限。确认等待期间的目标变更见第 198 批。

2026-12-13 第一百零七批接通配置页标准按钮的节点参数。[宿主命令](../../packages/spark-component/src/page/actions/action-executor.ts#L110)在派发前解析 input 和 methodArgs 的 $pageInput，独立于 $route。[渲染测试](../../tests/runtime/page/spark-page-renderer-binding.test.ts#L353)点击真实标准按钮，验证相同名称分别取节点固定值和路由值。[动作测试](../../tests/ui/component/zero-code-events.test.ts#L1060)覆盖缺失、继承属性、空键、显式 null、false、0 及调用释放。节点持久化来源与双企业实服仍需单独验收。

2026-12-13 第一百零六批补齐宿主命令原行复核。[执行器](../../packages/spark-component/src/page/actions/action-executor.ts#L758)对引用行的 input 或 methodArgs 核触发时的视图、行对象、键和主键字段。[动作反例](../../tests/ui/component/zero-code-events.test.ts#L871)覆盖同键替换、原键变化、换视图、作用域换行、只移当前行及回执前换行。SmartBid [读取原版](../../src/views/features/application/smart-bid/authority/page05/rule.json#L38)通过[宿主](../../src/views/features/application/smart-bid/authority/resource-version-reader.ts#L38)复核已加载的完整历史结果，保留原查询与逐行证明，再读取原版本并核对版本身份。[消费者测试](../../tests/app/features/application/smart-bid/domain/content/references/resource-use/resource-version-reader.test.ts#L45)覆盖保留行身份及不完整结果拒绝。没有实服签收。

2026-12-13 第一百零五批补齐独立确认的路由目标复核。[首次确认](../../packages/spark-component/src/page/actions/action-executor.ts#L337)记录路由值，确认、取消、嵌套与成功续接沿用原快照。宿主命令按 input 和 methodArgs 实际引用的键复核。[分支及数组用例](../../tests/ui/component/zero-code-events.test.ts#L918)覆盖切换目标、数组原地修改、等值数组替换及无关页签改变。行对象和蓝图输入另验。

2026-12-13 第一百零四批覆盖 04-03-01 的宿主命令输入框。[执行器](../../packages/spark-component/src/page/actions/action-executor.ts#L557) 在打开 prompt 前捕获 input 和 methodArgs 引用的路由键值，提交前复核，保留返回后的检查。[换目标反例](../../tests/ui/component/zero-code-events.test.ts#L973) 在输入期间将同一查询对象的目标从 A 改为 B，要求提示失效且宿主零派发。独立 confirm、行对象变化、节点参数与路由同名的动作消费仍需分别验证。

核触发行、选择集合、提交字段以及原次结果。接收页用正式引用重查，经办人独立回读后再向下游交付。

### 复验一次分派

1. 当前行是 L，点击 K 的行按钮，接收页只按 K 的正式引用重新查询。工具栏批量操作另取明确选择集合并逐目标复核。
2. 在 K 上编辑后切换到 L，或在确认期间修改选择。保留 K 的原编辑目标，重新核准后才可继续，禁止把 K 的草稿写给 L。
3. 仅保存许可失效就停保存，仍有权的查询继续。入口失效则终止该调用。明确未派发时可修改，已发未知时只核原次。
4. 已确认但读取失败只重试读取。原列表仍有效时按声明接收引用与状态，先处理未保存草稿再重查。切企后旧结果不进入新页面。

首个接收方复验见[基础类型与结果约定包](../../docs/architecture/appworks-project-planning/platform-capability-projects.md#handoff-p01)、[页面交付包](../../docs/architecture/appworks-project-planning/platform-capability-projects.md#handoff-p06)、[文件与引用包](../../docs/architecture/appworks-project-planning/platform-capability-projects.md#handoff-p14)、[导入与批量处理包](../../docs/architecture/appworks-project-planning/platform-capability-projects.md#handoff-p15)。按实际采用范围逐项留证，未选用的能力不计通过。

验收依据见[页面与数据](../../docs/architecture/appworks-project-planning/project-governance-regression.md#a-09)、[导航和两类页面](../../docs/architecture/appworks-project-planning/project-governance-regression.md#a-10)、[原次操作及恢复](../../docs/architecture/appworks-project-planning/project-governance-regression.md#a-12)、[运维及恢复](../../docs/architecture/appworks-project-planning/project-governance-regression.md#a-15)。

2027-01-01 工作令定向工程验收：事件与动作配置、页面入口与交接、退出取消与恢复三个交付项均已通过受影响包类型检查及直接消费者定向测试，测试覆盖范围、接收方、未验条件和恢复首项见[本批唯一台账锚点](../data-space-retirement-ledger.md#appworks-order-04-03-01-20270101-331)。

## 异常与恢复

确认期间换行、离开、权限失效均重核。发送后关页则原次继续核验，禁止自动重发，旧提示不得污染新窗口。原范围有权人员核原次结果。已确认而回读失败只重试读取，未知不重发。
