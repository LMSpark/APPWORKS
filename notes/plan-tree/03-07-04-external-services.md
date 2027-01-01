# 03-07-04 外部能力接入

[03-07 批量、流程与外部能力选配](03-07-business-options.md#需求与源码覆盖) · [功能依据](../../docs/architecture/appworks-project-planning/requirements-traceability.md#f-03-07-04)

## 目标与边界

约定获准输入、目标、原请求关联及完成查询条件。调用方核受理与完成，下游以相应正式结果继续办理。

## 责任与前置

**外部服务接入负责人** 牵头。按应用和当前人分别核接口、渠道账号、外部对象及允许的副作用。

## 工作内容

| 编号 | 功能 | 输入 | 办理 | 输出与接收方 | 失败判定 |
| --- | --- | --- | --- | --- | --- |
| 03-07-04-01 <a id="03-07-04-01"></a> | 接口定义和执行 | 正式接口、过滤、参数与目标 | 核可读输入和实际派发，验证返回 | 业务调用人取得原次结果和错误信息 | 错用先前采样或记录受理即结束 |
| 03-07-04-02 <a id="03-07-04-02"></a> | 渠道和小程序 | 账号、申请、模板、安装版本 | 核获准入口、关系和版本实际生效 | 渠道管理员取得独立关联与运行结果 | 不同分页或账号间复用上次关系 |

## 交付与接收

实现分工见[03-07-09 外部服务接入包](03-07-09-capability-integration.md)、[01-01-04 SPARK 平台接入与数据 SDK 包项目](01-01-04-platform-adapters.md)。各项的正式要求、源码位置和待验条件按本表编号回查[上级的需求与源码覆盖](03-07-business-options.md#需求与源码覆盖)。

2027-01-01 工作令 03-07-04-02 交接：[生效绑定首屏](../../src/platform-adapters/resources/integration/mp-open/miniapp-query-scope.ts#L22)在总数已知时核返回行数，拒绝不完整结果，其他独立视图保留。申请、模板、视频号账号及我的小程序关联入口的工程消费者已按当前账号、渠道、部署和运行绑定分别核验，接收方为渠道管理员和外部服务接入负责人。正式挂载动作、安装版本和渠道概览仍须服务责任方补齐合同后独立复验。

## 验收标准

2026-12-28 [第 1316 批](../data-space-retirement-ledger.md#appworks-excel-1316)（03-07-04-01，合并验收通过）。[拒绝新增输出](../../tests/runtime/page/api-provider/api-pages.interface.test.ts#L744)按原接口和输出键等本次返回，再核权限拒绝、零草稿、零保存和单次调用。未改变接口实现。

2026-12-22 [第 1276 批](../data-space-retirement-ledger.md#appworks-dialog-controls-1276)（03-07-04-01）。[导入](../../src/views/features/integration/api-management/ui/interface-list/interface-json-import-dialog.vue#L9)从实际输入控件确认。未完成输入、重名与精度损失不覆盖原行，保留请求类型、原接口及权限复核。明确采用后仅加入编辑，原页面显式保存。

2026-12-22 [第 1275 批](../data-space-retirement-ledger.md#appworks-config-consumers-1275)（03-07-04-01）。参数、请求体和结果四处按标准表单属性交接顶部标签。[原页挂载](../../tests/runtime/page/api-provider/api-pages.providers-and-receipts.test.ts#L339)检查 Params 标签及本次接口视图。未用外部调用验证排版。

第 1093 批（03-07-04-01，本地验证）。[地址变更](../../src/views/features/integration/api-management/ui/interface-list/interface-list-workspace.ts#L35)按原参数对象自有键保留显式 null、false、0 和空串，新键即使与对象方法同名也初始化为空串。[定义保存](../../tests/runtime/page/api-provider/api-pages.interface.test.ts#L1226)区分存在公共参数引用时拒绝写入和无引用时保留参数提交，两者均不派发外部调用。

第 1086 批（参数保存，本地验证）。[另一个实例的同名视图](../../tests/runtime/page/api-provider/api-pages.interface.test.ts#L105)不能承接已确认保存的关联回读。原提交保留确认，提示回读失败，不向新实例派发查询。

第 991 批（03-07-04-01）。[输出内容](../../src/views/features/integration/api-management/ui/interface-list/rule.json#L129)明确区分[采用上次结果与重新设置输出](../../src/views/features/integration/api-management/ui/api-interface-list-page.vue#L171)。前者只消费当前仍有效的原调用回执，失效时不自动调用。后者先确认原目标、输入范围与副作用，确认后才会再次执行接口，可能产生业务变更。两者均核原查询、个人字段权限、公共参数引用和本次输入。单次调用结果未证明输出全集，[样本缺少已有字段](../../src/views/features/integration/api-management/ui/interface-list/interface-output-reset.ts#L131)时保留原定义和已确认结果，整组停止，不按缺项推导删除。

[缺项对照](../../tests/runtime/page/api-provider/api-pages.interface.test.ts#L925)覆盖空对象、全部换名及缺项伴随新增和改型。[复用与重采样](../../tests/runtime/page/api-provider/api-pages.interface.test.ts#L947)核原命令仍在、无重复派发、输入变化禁用复用，明确重采样才产生第二次执行。仅夹具验证。正式删除待服务方提供样本完整性、原输出版本及引用裁决合同，恢复后按用户显式选定范围和原键核本人许可、分项回执、独立重开及实际消费者。

第 990 批（03-07-04-01）。[调用传输](../../src/platform-adapters/api/platform/resources/integration/registered-interface-call-api.ts#L66)只按提供方和名称寻址。[命令提交](../../src/platform-adapters/resources/integration/api-management/registered-interface-call-resource.ts#L105)在实际派发前经原空间的[独立定义查询](../../src/platform-adapters/resources/integration/api-management/registered-interface-call-resource.ts#L295)按这两个条件核完整结果，不能先用原键过滤其他同名接口。核对原提供方、唯一正式行键、名称、路径、请求方法与正文类型，等待期间仍须原执行域、接口及输入有效。查询失败或不一致时不发业务请求，已发送的未知结果仍只核原次。

[资源验证](../../tests/runtime/page/integration/api-management/registered-interface-call.test.ts#L340)含同名换键、改名、换提供方及路径、方法、正文变更。其他提供方同名不影响原请求。[页面调用及重设输出](../../tests/runtime/page/api-provider/api-pages.interface.test.ts#L880)遇到后到重名均停止，消除后由用户手动重新调用。[等待期间切域、权限与输入变化](../../tests/runtime/page/api-provider/api-pages.interface.test.ts#L902)及[不完整查询](../../tests/runtime/page/integration/api-management/registered-interface-call.test.ts#L364)均未发业务请求。夹具只证明当前可读范围内的前置检查。服务端仍须在执行时核唯一目标、原版本与当前人许可，提供请求关联及独立终态回读。

第 989 批（03-07-04-01）。[命令准备](../../src/platform-adapters/resources/integration/api-management/registered-interface-call-resource.ts#L194)按[实际请求类型](../../src/platform-adapters/resources/integration/api-management/registered-interface-call-resource.ts#L275)分派 Body 或 FormData。[类型选项](../../tests/runtime/page/api-provider/api-provider.fixture.ts#L158)中 Body/Json 与 Body/FormData 为显示文字，已修正旧资源夹具。空值、显示文字和未知类型不进入命令行。声明为 object 或 array 的测试值均须[验证 JSON 结构](../../src/platform-adapters/resources/integration/api-management/registered-interface-call-resource.ts#L282)，对象不接受 null 或数组。Body 使用解析值，FormData 使用原文。普通测试文字保留首尾空格，[派发前复核](../../src/platform-adapters/resources/integration/api-management/registered-interface-call-resource.ts#L211)沿用相同取值规则。

[资源对照](../../tests/runtime/page/integration/api-management/registered-interface-call.test.ts#L271)验证无效类型、错形、[正文实参](../../tests/runtime/page/integration/api-management/registered-interface-call.test.ts#L317)与仅空格变化。[页面调用和重设输出](../../tests/runtime/page/api-provider/api-pages.interface.test.ts#L859)拒绝时无调用、无待确认命令、无输出修改。仅验证本地传输夹具，服务实际类型字典、执行许可和请求关联仍待核实。

第 988 批（03-07-04-01）。[接口场景和配置场景](../../src/platform-adapters/resources/integration/api-management/model-rules.ts#L204)共用[寻址预检](../../src/platform-adapters/resources/integration/api-management/model-rules.ts#L138)。改名、改路径或删除先在原提供方按旧名取得唯一正式记录，比对原键、名称和路径，按原键查公共参数。新增或改名还要核新名是否已占用。沿[原页面元数据空间](../../src/platform-adapters/resources/integration/api-management/model-rules.ts#L125)按提供方、接口类型、适用的旧名和新名查正式模型。存在引用或来源不明时停止，不自动修改下游。

[命名视图](../../tests/runtime/page/api-provider/api-model-rules.test.ts#L201)覆盖两个场景、原键替换、路径变化、读取后出现重名、旧名或新名已有模型、缺宿主及等待期间切域。[其他提供方同名](../../tests/runtime/page/api-provider/api-model-rules.test.ts#L232)允许修改并按原键独立重开。[页面保存](../../tests/runtime/page/api-provider/api-pages.interface.test.ts#L840)被公共参数拦截时保留草稿，零写入、零调用。[仅改结果过滤](../../tests/runtime/page/api-provider/api-model-rules.test.ts#L258)不查上述引用。均为本地夹具。尚缺正式别名与并发迁移裁决合同，待服务方明确适用范围，按原接口键核旧名与别名、迁移回执、独立重开及消费应用实际来源。

第 987 批（03-07-04-01）。[输出重设](../../src/views/features/integration/api-management/ui/interface-list/interface-output-reset.ts#L137)按原空间、接口和输出视图记录暂存是否完整。中断时保留草稿供核对，[页面](../../src/views/features/integration/api-management/ui/api-interface-list-page.vue#L177)和[模型引用预检](../../src/platform-adapters/resources/integration/api-management/model-rules.ts#L96)均阻止提交部分输出定义。[撤销输出修改](../../src/views/features/integration/api-management/ui/interface-list/interface-output-reset.ts#L152)只处理本视图，若有未结算日志，要求单一原输出视图且明确未生效，交 SPARK Data 核原草稿。未知结果先核验，不撤销、不重发。

[页面挂载](../../tests/runtime/page/api-provider/api-pages.interface.test.ts#L461)对照直接撤销和先经保存预检再撤销。两者均保留输入草稿，用户重新采样后一次保存两项新增。[未知结果](../../tests/runtime/page/api-provider/api-pages.interface.test.ts#L771)禁用撤销，仍按原批次回读。仅夹具验证。

第 986 批（03-07-04-01）。[登记命令](../../src/platform-adapters/resources/integration/api-management/registered-interface-call-resource.ts#L221)暂存前按去除首尾空白的参数名核对[传输字段](../../src/platform-adapters/api/platform/resources/integration/registered-interface-call-api.ts#L46)。FormData 的 qy_provider、qy_api 和 qy_is_filter 各传一次，业务参数占用该名时提示冲突。[调用及重新设置输出](../../tests/runtime/page/api-provider/api-pages.interface.test.ts#L816)均零派发，不留命令或待确认结果，不修改输出。[Body 对照](../../tests/runtime/page/integration/api-management/registered-interface-call.test.ts#L263)证明同名业务值仍可在 qy_client_param 内独立传递。

03-07-04-02 挂载及渠道概览受阻。[挂载命令](../../backend-api-contracts/lowcode-endpoint-ledger.json#L5154)及[指南](../../backend-api-contracts/lowcode-endpoint-ledger.json#L5164)仅有源码路径证据。[页面登记](../../config/navigation/vue-pages.json#L64)与[场景装配](../../src/platform-adapters/data-space/runtime.ts#L252)未提供独立渠道概览合同。渠道服务方需提供当前人对原账号及目标小程序的动作许可、请求与回执键、挂载关系精确读取及各渠道状态来源、阶段含义和覆盖范围。恢复时分验无权零派发、获准一次提交、结果未知只核原次、独立重开同一关系及概览与实际状态一致。不得从指南或账号列表推断挂载成功。

第 985 批（03-07-04-02）。[视频号专用账号](../../src/platform-adapters/resources/integration/mp-open/channels-accounts-resource.ts#L87)明确标识服务未报告总数，本次行数只用于展示。[账号区](../../src/views/features/integration/mp-open/ui/channels-page.vue#L21)分别呈现失败、读取中、零行但覆盖未知、完整空集及已返回记录。仅完整结果允许声明无账号。运营号仍用自己的正式查询。[专用列](../../src/views/features/integration/mp-open/ui/channels-page.vue#L59)不启用排序，[查询执行器](../../src/platform-adapters/resources/integration/mp-open/channels-accounts-resource.ts#L71)遇不支持的排序或过滤时拒绝派发。

[空集对照](../../tests/runtime/application/mp-open/independent-feature-reads.test.ts#L550)以单独夹具提供总数验证完整空集，当前专用服务的数组不提供该证明。[标准表格挂载](../../tests/runtime/application/mp-open/independent-feature-reads.test.ts#L563)验证样本及无排序表头，[资源用例](../../tests/runtime/data-space/channels-accounts-resource.test.ts#L132)核拒绝、空数组、排序及过滤零派发。未证实在服排序或全量范围。

第 984 批（03-07-04-02）。视频号专用账号限定在[原应用、身份和场景视图](../../src/platform-adapters/resources/integration/mp-open/channels-accounts-resource.ts#L61)。[实际传输前与返回后](../../src/platform-adapters/resources/integration/mp-open/channels-accounts-resource.ts#L70)同时核对原宿主及 DataView 当次查询。旧请求未发时零读取，已发时不接纳过期回包。已读结果仍须原执行域有效。清空原查询后可由有效实例另行重查，不自动重试。

[派发和回包](../../tests/runtime/data-space/channels-accounts-resource.test.ts#L29)覆盖应用、登录身份、宿主失效、视图清空和空间释放。[等待期间重查](../../tests/runtime/data-space/channels-accounts-resource.test.ts#L77)只发送新请求，[切域后的原结果](../../tests/runtime/data-space/channels-accounts-resource.test.ts#L101)不再支持原行读取及快照。排序、完整空集及实际挂载许可仍须分别核定。

第 983 批（03-07-04-02）。在我的小程序账号关联中，[查看部署](../../src/views/features/integration/mp-open/ui/my-miniapp-relations.vue#L75)核触发申请原行、账号和部署引用。缺编号不查。[独立实例](../../src/views/features/integration/mp-open/ui/application-deployment.vue#L31)在原应用和授权入口按原账号、渠道及部署键查询，只有[完整唯一结果](../../src/views/features/integration/mp-open/ui/application-deployment.vue#L42)才展示。原申请查询变化释放详情，重试不改列表页码及结果。部署不代表运行绑定或目标应用已可用。

[挂载反例](../../tests/runtime/application/mp-open/independent-feature-reads.test.ts#L409)核触发行不同于当前行、同账号其他部署占据列表、本页外的目标、空结果、未读全、多条及异账号。[切换与重试](../../tests/runtime/application/mp-open/independent-feature-reads.test.ts#L499)核旧回包隔离和原次重开，[缺失引用](../../tests/runtime/application/mp-open/independent-feature-reads.test.ts#L530)核零派发和原查询失效。实服原申请及部署仍须独立签收。

第 982 批（03-07-04-02）。[账号关联](../../src/views/features/integration/mp-open/ui/my-miniapp-relations.vue#L60)将原账号键分别绑定到申请、部署和运行绑定，部署还限定原账号渠道，运行绑定还限定用途 RUNTIME 和状态 ACTIVE。[每页核验](../../src/platform-adapters/resources/integration/mp-open/miniapp-query-scope.ts#L28)与模板查询共用固定条件。返回行须有唯一可读的正式键，范围字段可读且原值一致。任一行不符时仅该视图拒收整页，保留其他视图原次结果。

[独立恢复反例](../../tests/runtime/application/mp-open/independent-feature-reads.test.ts#L369)覆盖混入其他账号、空或带空格的账号值、无效用途和状态、重复及空白记录键。页面显示失败，正确重查后清除提示。部署列表不足以证明原申请部署，绑定列表也未证明目标应用。

第 981 批（03-07-04-02）。[模板目录](../../src/views/features/integration/mp-open/ui/catalog-page.vue#L37)及[我的小程序候选](../../src/views/features/integration/mp-open/ui/my-miniapp-candidate-browser.vue#L32)按[正式模型](../../src/platform-adapters/data-space/runtime.ts#L329)区分内部键和外部模板号，业务应用另显原应用键。工作 Plan 缺外部模板字段时装配报错，个人不可读时不借内部键代替。[固定条件](../../src/platform-adapters/resources/integration/mp-open/miniapp-template-scope.ts#L12)同时用于服务端请求和每页回包复核。目录核提供方，候选另核上架和启用。任一行超范围或缺可读范围字段时拒收整页。

[渠道对照](../../tests/runtime/data-space/native-working-plan.test.ts#L123)覆盖微信与抖音、同名异键、混入错渠道、下架与停用。[隐藏字段](../../tests/runtime/data-space/native-working-plan.test.ts#L156)区分范围不足与外部模板号不可见。历史模型证据仅用于确认字段来源，实际安装仍须按本次授权、渠道合同及正式回执验收。

第 980 批（03-07-04-02）。[安装申请列表](../../src/views/features/integration/mp-open/ui/application-page.vue#L86)按触发行正式键打开独立详情，与账号目录共用[原查询失效处理](../../src/views/features/integration/mp-open/ui/use-directory-selection.ts#L30)。[申请详情](../../src/views/features/integration/mp-open/ui/application-detail.vue#L49)初读及重查都要求完整唯一的原申请，双方均可读的授权 AppId、版本号须一致，审批状态可推进。未获可读结果的字段不参与比对，也不能为相应账号、版本签收。

[同账号同版本两笔申请](../../tests/runtime/application/mp-open/application-detail.test.ts#L70)核当前行与触发行不同。[独立重查](../../tests/runtime/application/mp-open/application-detail.test.ts#L57)、[错键、账号及版本冲突](../../tests/runtime/application/mp-open/application-detail.test.ts#L78)、[列表重查后迟到详情](../../tests/runtime/application/mp-open/application-detail.test.ts#L85)均不展示错误详情。申请的外部模板号与部署编号仅按原记录读取，精确部署及运行绑定仍待独立核验。

第 979 批（03-07-04-02）。[我的小程序](../../src/views/features/integration/mp-open/ui/my-miniapp-page.vue#L71)用账号目录原行的正式键及账号类型打开关联窗口。[查询变化时](../../src/views/features/integration/mp-open/ui/use-directory-selection.ts#L30)复核原行，失效即关闭原实例并提示重新选择。每次开窗单独标识，原关闭回调不影响新窗口。[安装申请、渠道部署和生效绑定](../../src/views/features/integration/mp-open/ui/my-miniapp-relations.vue#L60)各自使用[正式命名视图](../../src/platform-adapters/data-space/runtime.ts#L295)并限定本次账号，绑定另限 RUNTIME 和 ACTIVE。

[翻页换账号](../../tests/runtime/application/mp-open/independent-feature-reads.test.ts#L140)核三项查询范围及结果，原部署迟到不覆盖新账号。[同键重查、翻页和清空](../../tests/runtime/application/mp-open/independent-feature-reads.test.ts#L178)均释放原实例，旧行不能重开。页面挂载夹具未覆盖真实跨企业授权、实际安装版本或渠道生效。

第 978 批（03-07-04-01）。[登记命令](../../src/platform-adapters/resources/integration/api-management/registered-interface-call-resource.ts#L129)将最近确认的回执限定在原命令视图，复核原执行域、输入、命令键及可读结果。[页面展示](../../src/views/features/integration/api-management/ui/api-interface-list-page.vue#L135)在输入、过滤或原查询变化时隐藏旧输出，原命令行保留。[重设输出](../../src/views/features/integration/api-management/ui/interface-list/interface-output-reset.ts#L129)在公共参数查询后及逐项暂存时复核同一次回执。失效即停止，已暂存的差异留给用户核对。

[展示及再次调用](../../tests/runtime/page/api-provider/api-pages.interface.test.ts#L439)、[暂存中途变化](../../tests/runtime/page/api-provider/api-pages.interface.test.ts#L461)和[等待公共参数时变化](../../tests/runtime/page/api-provider/api-pages.interface.test.ts#L499)均由页面挂载夹具验证。没有自动保存或重发，未验实服执行。

第 977 批（03-07-04-01）。登记接口命令同时核[原执行域与应用](../../src/platform-adapters/resources/integration/api-management/registered-interface-call-resource.ts#L76)、[参数原查询和编辑值](../../src/platform-adapters/resources/integration/api-management/registered-interface-call-resource.ts#L210)、[接口身份、字段可读性与过滤条件](../../src/platform-adapters/resources/integration/api-management/registered-interface-call-resource.ts#L226)。[实际派发前及返回后](../../src/platform-adapters/resources/integration/api-management/registered-interface-call-resource.ts#L108)各检查一次。发送前变化拒绝派发，已发后变化保留原命令待核，不将迟到结果挂到新输入，核验不重发。

[定向反例](../../tests/runtime/page/integration/api-management/registered-interface-call.test.ts#L235)覆盖同一执行标识切应用、接口改名、修改参数定义、测试值和过滤，以及发送后编辑。外部终态待服务方提供原请求关联及完成查询，按[外部结果](03-07-09-02-external-outcomes.md#03-07-09-02-04)独立验收。

同名账号跨企业切换，换参数重试，核采样、真实调用、安装和渠道状态各自生效。

2027-01-01 本令定向回读：[登记参数](../../src/platform-adapters/resources/integration/api-management/registered-interface-call-resource.ts#L202)按原名称判重并组装，正文及表单保留与对象内置属性同名的字段。重复参数拒绝派发。本地工程已验证正常 Body 与 FormData 调用、参数与过滤变化拒绝、派发后异常保留原命令且不重复发送；资源入口 73 项、页面实际调用与受理或未知分支 3 项、页面接收回执入口 19 项通过。[正式调用合同](../../backend-api-contracts/endpoints.ts#L318)及[接口登记](../../backend-api-contracts/lowcode-endpoint-ledger.json#L2704)只给出调用端点和 AjaxResult 外壳，未给出原请求关联键、外部终态查询或业务调用人独立接收合同，因此本令不访问正式服务、不写入业务数据，工程状态保留外部。接收方为业务调用人和外部服务接入负责人；恢复首项是由服务责任方提供同一执行域的原请求回执、关联键、终态查询字段与权限范围，再由调用人独立重开并核对结果和错误信息，未知结果继续只核原请求不重发。

2027-01-01 工作令 03-07-04-02 定向回读：申请详情、模板目录、视频号专用账号和我的小程序关联由正式命名视图及专用账号资源分别承接；聚焦工程回归覆盖正常读取、拒绝派发、账号和渠道范围反例、重复生效绑定、迟到回包、翻页重开、缺失部署引用及独立重查。服务端正式登记仅提供端点路径，尚未提供当前人动作许可、原请求与回执键、挂载关系精确读取、安装版本状态来源或渠道概览覆盖，因此未访问正式服务、未写入业务数据，工程结果交外部服务接入负责人和渠道管理员待独立签收。恢复首项是取得上述正式合同和同一原请求回执，再按原账号和目标小程序独立核挂载、版本、状态及下游接收；结果未知只查原次，不重发。

## 异常与恢复

外部受理后结果未定，只以原请求续查。账号或模板变更重新核资格。
