状态：draft

# 既有取证 04-04 · 接口执行与渠道

既有专项执行和取证资料。现行承接工作包为 [W-18](../docs/architecture/appworks-project-planning/plan-tree/07-capabilities/07-02-extended-capabilities.md#w-18)、[W-15](../docs/architecture/appworks-project-planning/plan-tree/06-runtime/06-02-original-operation.md#w-15)、[W-19](../docs/architecture/appworks-project-planning/plan-tree/07-capabilities/07-03-operations-recovery.md#w-19)。

依据原工作包职责、当前源码与正式证据推进，对应工作包、用例和前置以父计划为索引。 [专题取证说明](04-plan-appworks-functional-requirements-optimization-files-integrations.md) · [既有任务及取证索引](../docs/architecture/appworks-project-planning/legacy-acceptance-crosswalk.md) · [需求说明书](../docs/architecture/appworks-functional-requirements.md)

## 5. 第 14 包 · 接口定义、执行与渠道关系

**接口定义与调用。** 服务商的接口、参数、头、输出、公共参数和认证关联各用正式模型。现行命令在派发前核提供方、接口、当前完整参数查询及适用的原读证明，`commandId` 和接口 `rowid` 留在本次客户端捕获。传输提交 `qy_provider/qy_api`、测试值和结果过滤。普通派发后错误无法裁定外部执行。核验只取已在原命令中接纳的响应，放弃只结算本地批次。历史实服同键重开了 FormData 定义及输入输出。设计场景同一 `parid` 的 `parzdtype` 正式输出仍缺，类型的跨场景消费另核。 [接口场景](../config/pages/integration/api-interface/pagedata.json) · [命令 owner](../src/platform-adapters/resources/integration/api-management/registered-interface-call-resource.ts) · [传输](../src/platform-adapters/api/platform/resources/integration/registered-interface-call-api.ts) · [历史只读证明](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-01.md#d99-registered-interface-input-proof-20261125) · [跨场景类型回读](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-01.md#registered-interface-parameter-type-20261127)

**调用的当前缺口。** 只有 `FormData` 值走表单，其他存量值均选 Body。Body 的 `object/array` 参数只核 JSON 语法，合法 JSON 的结构错配仍可派发；标量沿现有文本传输合同。FormData 的提供方和接口标识当前在 query，端点登记列为 form，给服务方按在服协议核实。响应缺结果载荷时可以形成客户端 `null` 文本回执。重新设置输出会发一次新调用，按响应对象暂存字段增删改；`{}` 可暂存删除所有可删且无已读公共参数引用的原字段。输出视图完整只证明旧定义全，样本覆盖范围另取证。 [端点登记](../backend-api-contracts/endpoints.ts#L317) · [样本生成输出定义](../src/views/features/integration/api-management/ui/interface-list/interface-output-reset.ts#L74)

**渠道现状。** 四个应用域宿主分别读取申请管理、模板目录、视频号、我的小程序。工作 Plan 和节点、路径、正式模型分别核对。模板目录与安装候选各有命名视图，按提供方在服务端筛选，候选另核已上架及已启用。现行候选未投影 `external_template_id`。我的小程序的候选弹窗可分别浏览模板和业务应用，其动作未捕获原账号、原模板和目标应用的正式组合。申请详情支持按 `id` 精确回读。账号关联弹窗分别读该账号申请、部署与有效 RUNTIME 绑定。绑定投影为绑定键、账号键、用途和状态，待补正式目标。渠道概览保留原节点及原场景，待正式模型、工作 Plan 与分渠道状态。 [四宿主登记](../config/navigation/vue-pages.json) · [命名视图与装配](../src/platform-adapters/data-space/runtime.ts) · [申请详情](../src/views/features/integration/mp-open/ui/application-detail.vue) · [正式候选](../src/views/features/integration/mp-open/ui/my-miniapp-candidate-browser.vue) · [原关系视图](../src/views/features/integration/mp-open/ui/my-miniapp-relations.vue)

| 验收分支 | 原入口、owner、回执、按键读回及下游 | 失败与恢复 |
| --- | --- | --- |
| FR-14-01 接口定义到业务结果 | 原提供方和接口 → 保存定义、输入和输出 → 各自回执后独立重开 → 命令捕获正式身份、类型与参数，验证当前人动作许可 → 原响应 → 服务关联键读实际业务行、任务或产物。 | 合法 Body、FormData 各保留正向样本。未知类型、JSON 错形、切目标、权限及参数未读全分别按本次实际派发计数。派发后未知只读原请求。合法空响应、响应缺结果、正式空业务结果各取原合同。明确放弃后有副作用的再次执行须先核原终态或获确认的幂等规则。用截断和空对象样本验原输出保留，以及获准按完整模式或明确差异处理的分支。 |
| FR-14-02 模板与安装 | 目录已启用及上架的原模板 → 对应渠道候选按原内部键重开 → 读渠道所需的正式模板标识、账号与适用目标 → 安装按本次回执定位原申请。 | 用内部键和外部模板号不同的对照，两类目标分别通过授权查询。历史端点说明的抖音请求体与留存参考实现不一致，按在服渠道合同裁决。`expectedDeploymentId` 只核原部署条件，丢回执另取原请求关联。 |
| FR-14-02 申请与部署 | 先核渠道级资格，再按原申请键核当前人、所属账号、提供方和原状态。获准动作取得原回执，独立重开同次申请及实际关联部署。 | 同账号及版本两笔申请分别重开。不同人双侧按同一申请核条件审定，不能凭最新记录、渠道资格或原有部署关系结算新的审批。目录跨页另核原排序、可读总数和重复原键。 |
| FR-14-02 视频号与概览 | 视频号专用账号使用 `authorizerAppId`，运营者使用正式运营者模型键，各自查询。概览用原空间、Plan 及分渠道权限读取账号和阶段。 | 运营区成功空与专用区 403 可并存，失败区保留原错误。概览可用一方而另一方失败或不可用时分项呈现，两渠道结果均沿正式范围取证。 |
| FR-14-02 原绑定到业务应用 | 按原账号与原绑定键读取 `RUNTIME + ACTIVE`，服务确认目标应用键及可读范围后，独立查询原应用、本人导航及实际业务 DataView。 | 同名异键应用作对照。分别核现态未绑定、绑定存在但目标不可读、读失败、目标正式可读与撤销。候选目录只证明选项可见。 |

**历史证据及最小恢复。** 历史两渠道各有目录与安装候选的同键对照，并保留可读外部模板号，当前 UI 投影仍须独立核。两条既有申请分别读回关联部署，渠道级 `canApproveTemplate` 曾由服务只读取证，当前每笔审批许可和条件裁决仍待。抖音已有生效绑定关系读回，但专用目标查询为业务 403。原绑定目标取得正式读取许可后，用同名异键应用实证原导航和下游查询。视频号专用账号 403 的历史记录保留，运营号的成功空结果单列。 [模板原键交接](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-03.md#d99-miniapp-template-candidate-handoff) · [原申请和部署](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-03.md#d99-miniapp-application-deployment-lineage) · [RUNTIME 绑定和专用 403](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-03.md#d99-miniapp-runtime-binding-target) · [渠道资格样本，第 972 行](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-02.md)

**文档出口与实服恢复。** FR-14、DX-13、AT-12 和 G-12 对齐接口、四个现行宿主、未接概览及其各自证据。建议一次文档审阅。沿原工作包审批至多两批。第一批由服务方提供获准且无业务副作用的接口、正式类型与参数合同、原请求权威状态和关系字段，复验原接口及四路只读。第二批用发布方确认的基线和正式模型／Plan，从原概览入口复验提供方覆盖，写动作与目标业务消费各沿正式获准样本签收。六入口中的日志由第 18 包验收。 [第 18 包计划](03-05-plan-appworks-functional-requirements-optimization-operations.md) · [原接口命令夹具](../tests/runtime/page/integration/api-management/registered-interface-call.test.ts) · [接口页面夹具](../tests/runtime/page/api-provider/api-pages.interface.test.ts) · [渠道独立读取夹具](../tests/runtime/application/mp-open/independent-feature-reads.test.ts) · [视频号投影夹具](../tests/runtime/data-space/channels-accounts-resource.test.ts) · [原工作 Plan 夹具](../tests/runtime/data-space/lowcode-runtime-scenario-loader.test.ts)


## 原调用、原关系和实际消费复验

对应 [AT-12 原调用与渠道关系分项](../docs/architecture/appworks-functional-requirements.md#at-12-原调用与渠道关系分项)。分项按原执行域及实际在服版本取证。

| 复验项 | 当前源码及留存证据 | 接续与对照 |
| --- | --- | --- |
| 原接口请求与权威终态 | 原意图和响应留在本次命令绑定。命令视图刷新可清空本地已确认行，核验阶段零派发。同值参数重查可让在途返回转为本地未知。调用现有 wire 发送提供方和接口名，本地命令 ID 未出现在传输里。留存复验覆盖派发边界及本地再次核验。 | 服务方先给一笔获准既有调用及其原请求键、状态／结果读取入口、末端对象和权限，冷开只读对账。再对照同输入两笔、同键参数查询替换、页关闭以及放弃。当前响应的展示资格和原请求的服务终态分别验收。 [调用 owner](../src/platform-adapters/resources/integration/api-management/registered-interface-call-resource.ts#L119) · [线上正式合同待项](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-01.md#registered-interface-transport-receipt-20261130) |
| 样本到正式输出 | 「重新设置输出」会另派发接口调用，握有既有回执仍会采新样本。暂存消费新调用返回的文本，原引用读取期间只复核原接口和输出视图，参数代次可在同接口内改变。正式保存规则另重查引用。 | 对照原样本与新采样，固定原参数代次、过滤及实际样本。先验同键参数改版、`$` 与子路径、缺字段与空值，再验各新增、改型、删除分项、待核结果、并发引用和实际消费。输出定义按原保存范围独立重开。 [原样本暂存](../src/views/features/integration/api-management/ui/interface-list/interface-output-reset.ts#L74) · [模型保存规则](../src/platform-adapters/resources/integration/api-management/model-rules.ts#L69) |
| 原申请到精确部署 | 申请详情按数值原 `id` 查唯一结果。当前详情提供 `deployment_id`，未投影 `channel_account_id` 或 `provider`。账号关联用三份独立分页，申请与部署的各自首页不会按引用自动配对。留存实服覆盖两个渠道各一条既有关系，分别冷开同账号、原申请键及其原部署键。两个场景的模型登记不同。 | 使用各场景正式来源映射，由平台文件及业务服务按原账号、申请键和部署引用确认原对象。对照同版本兄弟申请、相同账号但部署键不同、所需部署键不在第一页、缺可读关联字段或读取权限变化。历史只读关系先签读回，审批与部署另核逐笔许可、条件和原回执。 [申请详情](../src/views/features/integration/mp-open/ui/application-detail.vue#L24) · [并列关联](../src/views/features/integration/mp-open/ui/my-miniapp-relations.vue#L32) · [两条原关系留存](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-03.md#d99-miniapp-application-deployment-lineage) |
| 运行绑定及渠道投影 | `RUNTIME + ACTIVE` 只读绑定范围。业务应用候选是独立分页视图。历史抖音专用目标读取为业务 403，已有回读只覆盖原绑定。归档接口目录只记抖音的专用目标 GET。概览的原空间留存时缺模型与 Plan。 | 两提供方分别提供当前授权下的目标投影或正式读取合同，与原绑定键、账号键及服务确认的目标一致后再独立开应用。当前候选仅核浏览。概览需分别给微信、抖音有结果、正式空、拒绝、阶段不可用及单侧迟到的样本。并列读取分别结算，页面片段变化的同一请求保持原实例。 [绑定回读和专用 403](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-03.md#d99-miniapp-runtime-binding-target) · [并列读取与片段证据](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-03.md#aw05-mp-open-route-fragment-20261130) |

## 输出差异与渠道关系复验

| 实际复验 | 后续验收 |
| --- | --- |
| 原生调用与重新设置输出各一次。把 `resultPath` 标成不可见或脱敏后，两条入口仍用该过滤值发出请求。内存候选在原命令 owner 加字段可读及行证明，两入口零派发，获准普通调用仍成功。已有 Body 结构反例复验，合法 JSON 的数组、对象或 null 仍可与声明错型；按已声明结构拒绝错型的对照保留合法对象、数组与 FormData。 | 结果过滤按当前正式字段许可和本次有效值捕获，获准的空过滤沿用根路径 `$`。Body 与 FormData 的已登记值、标量及查询／表单参数位置由在服协议确认。另核原请求与服务执行终态，授权拒绝、无结果载荷和合法空值分开呈现。 |
| 新样本已确认，在检查公共参数引用期间以同键重查输入视图，原流程仍用旧查询样本暂存新输出。内存候选在本次样本采用前核输入查询证明，保留原调用回执，输出草稿零变更。 | 拆开“当时用什么调用”和“这次选哪次样本生成”。冻结原输入、过滤及样本覆盖。原查询被替换后若需要采用历史样本，须从明确标识的原回执恢复，保留新旧配置差异，不把旧样本自动挂到后继输入。 |
| 原生重置先暂存一个合法新字段，再注入下一条暂存失败；普通保存仍将第一条新增发送给模拟服务。内存候选在原查询仍有效时仅按本次已捕获输出键取消，保存零写入，输入草稿保留。 | 验只有部分暂存时不开放这批普通保存。分别对照新增失败、已有字段改型或移除后失败、同键新编辑、查询失效与关闭窗口。原查询仍有效才按本批标识撤回；不可安全恢复时须保留可辨认的原差异和失败状态。真正提交后的部分裁决仍按原回执，各次不自动重发。 |
| 原申请在第一页引用目标部署，部署列表返回同账号同版本的兄弟部署。原生关联页保持两表各一笔查询，只按账号列示，现无从申请按 `deployment_id` 触发精确查询的入口。绑定另独立按该账号、`RUNTIME`、`ACTIVE` 查询。留存样本从正式视图直接精确读到部署；抖音绑定目标仍为业务 403。 | 接续一先按申请、账号、渠道和原 `deployment_id` 查唯一部署。接续二独立按渠道、账号、原绑定键查正式目标和本人业务导航。此页未见部署不能据以拒绝查生效绑定；有同账号部署也不能据以认定绑定。只有服务提供部署与绑定的正式关系时才核该关联。 |

## 接口寻址、改名与渠道返回范围

**实际传输的接口和字段。** 同一提供方的两条历史接口原键在隔离夹具中使用相同名称、请求类型及参数，两次调用各有不同的本地命令和原接口键，实际地址、`qy_provider/qy_api` 和请求体相同。当前定义声明名称唯一，历史重复或改名的实际寻址仍须服务合同确认。Body 中同名业务字段在 `qy_client_param` 内，与请求控制字段分开。FormData 的正式参数名若为 `qy_is_filter`，当前会派发同名的业务值与过滤值两项。另用带首尾空格的字符串，Body 与 FormData 实际都派发裁剪后的文本。测试确认调用次数和客户端接纳，服务如何解释重复字段或空白未证。先由服务明确正式寻址、保留字段和文字值规则，再验每条原请求及获准下游读取。 [原参数捕获](../src/platform-adapters/resources/integration/api-management/registered-interface-call-resource.ts#L70) · [真实序列化](../src/platform-adapters/api/platform/resources/integration/registered-interface-call-api.ts#L31) · [调用夹具](../tests/runtime/page/integration/api-management/registered-interface-call.test.ts)

**改名、改路径与既有引用。** 正式定义 owner 以原接口键保存新名称和路径。独立重开时，公共参数仍按同一 `interfaceId` 持有旧名称及访问路径。另以保留旧 `DbId/MetaName` 的正式消费模型为对照。改名前，变更已被消费输出的类型会被拦截。保持接口键及输出键不变，改名后查询按当前新名称找消费者，同一字段改型可保存。独立重开仍读到模型的旧引用和接口的已变更类型。按原接口键核名、路径、公共参数冗余成员及持久模型的实际语义；若合同允许别名或迁移，须按正式旧／新映射和各原回执验收，另开实际命名 DataView 核消费。 [正式接口与引用检查](../src/platform-adapters/resources/integration/api-management/model-rules.ts#L67) · [下游来源持久投影](../src/platform-adapters/data-space/model-source/model-source-reader.ts#L287) · [正式模型规则夹具](../tests/runtime/page/api-provider/api-model-rules.test.ts)

**关系与候选的实际返回范围。** 隔离挂载中，账号关联页的部署查询仍限定原账号，绑定查询仍限定原账号与 `RUNTIME + ACTIVE`。把服务分页替身分别设为其他账号的部署、原账号但用途或状态不符的绑定，关联视图仍接纳结果，对应表格仍绑定原视图并报告一条。正常匹配对照通过，申请视图独立。工作 Plan 的正式查询 owner 另用模拟回包对照，微信安装候选的实际请求含 `WECHAT_OPEN`、已上架、已启用，仍可接纳其他渠道模板或未启用模板。在服须分别证明请求条件、实际返回归属和当前人的正式读取许可。若出现不符，保留受影响读取的异常状态及其他独立分区，流程先核原键、渠道、账号及关系条件再采纳为候选或消费证据。 [关系视图](../src/views/features/integration/mp-open/ui/my-miniapp-relations.vue#L31) · [安装候选装配](../src/platform-adapters/data-space/runtime.ts#L295) · [实际页面挂载夹具](../tests/runtime/application/mp-open/independent-feature-reads.test.ts) · [正式工作 Plan 夹具](../tests/runtime/data-space/lowcode-runtime-scenario-loader.test.ts)
| 视频号专用查询在同一应用内的原实例于异步传输准备中失效时仍发送请求，回包拒收。排序声明更新后发送同一 GET，返回原顺序且得到成功读证。空数组的总数为 0，但缺 `countReported`，完整性未证。内存候选在实际发送前核实例及该次查询；不支持的排序拒绝，原 403、合法列表与晚回失效正控保留。 | 专用账号和运营号各自维护范围及分项反馈。若服务未提供排序，页面取消其远端排序入口，由 owner 明确拒绝不支持的查询；若定义授权完整排序，须核实际列表与读证。完整空集合由服务证明。视频号挂载须有独立账号授权、正式对象、命令和下游；概览继续等原空间模型、工作 Plan 和微信／抖音各自阶段投影。 |

[已登记接口命令](../src/platform-adapters/resources/integration/api-management/registered-interface-call-resource.ts) · [输出重置与保存边界](../src/views/features/integration/api-management/ui/interface-list/interface-output-reset.ts) · [专用账号查询](../src/platform-adapters/resources/integration/mp-open/channels-accounts-resource.ts) · [概览工作来源](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-03.md#d99-added-entries-current-routing)
