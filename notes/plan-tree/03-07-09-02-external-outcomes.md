# 03-07-09-02 执行外部调用并核结果

[03-07-09 外部服务接入包](03-07-09-capability-integration.md) · [合同与依赖](03-07-09-capability-integration.md#责任与前置) · [节点标准](../../docs/architecture/appworks-project-planning/README.md#节点格式)

[工作内容](#工作内容) · [现状与建设计划](#现状与建设计划) · [验收标准](#验收标准)

## 目标与边界

交付受理、异步完成、失败与原次查询的衔接。调用方可定位原请求并取终态交下游。

## 责任与前置

**外部服务负责人** 牵头。原请求、许可输入和目标。先按上级合同核对依赖和适用版本。只交付应用明确选用的部分。

## 工作内容

| 编号 | 功能 | 输入 | 办理 | 输出与接收方 | 失败判定 |
| --- | --- | --- | --- | --- | --- |
| 03-07-09-02-01 <a id="03-07-09-02-01"></a> | 登记能力 | 接口版本、目标和参数范围 | 区分样本校验、正式调用与允许的副作用 | 建设人获得可使用的操作说明 | 取样隐式触发真实写入 |
| 03-07-09-02-02 <a id="03-07-09-02-02"></a> | 核渠道范围 | 企业、应用、渠道账号和安装状态 | 按正式关系核对象、授权、模板和可用版本 | 应用取得本次许可的执行目标 | 以同名账户跨企业复用 |
| 03-07-09-02-03 <a id="03-07-09-02-03"></a> | 派发与跟踪 | 原请求、正式目标、实际输入 | 由数据空间经注入能力执行，记录受理与外部请求关联 | 运维人能查原次终态 | 页面直接调用第二通道 |
| 03-07-09-02-04 <a id="03-07-09-02-04"></a> | 交付外部结果 | 原次结果及下游凭据 | 分别确认外部完成、业务回读和独立使用 | 原应用按真实状态续办 | 只凭受理提示关闭事项 |

## 交付与接收

实现分工见[当前实现与差距](../../docs/architecture/code-map/README.md#project-p19)。先由本项目验证外部接受、超时与后续查询，再由[01-04 运行保障与故障恢复](01-04-operations.md)接收。核对实际调用的版本、输入、结果及下游使用。

### 现状与建设计划

结构化调用参数由[spark-json-document](00-appworks-plan.md#package-spark-json-document)校验。专题页面与宿主适配承担领域规则，[spark-data](00-appworks-plan.md#package-spark-data)提供数据执行基础。先核应用、账号、参数和副作用，再取原请求终态。外部执行方及业务接收人各自出证。 [判断口径](00-appworks-plan.md#从现有包查建设计划)

| 交付项 | 已有功能与源码 | 优先动作 | 缺口或未证条件 | 建设与接收 |
| --- | --- | --- | --- | --- |
| [03-07-09-02-01](#03-07-09-02-01) 登记能力 | 登记接口核参数行身份，调用记录可刷新。[registered-interface-call-resource.ts 187](../../src/platform-adapters/resources/integration/api-management/registered-interface-call-resource.ts#L187)、[api-interface-list-page.vue 350](../../src/views/features/integration/api-management/ui/api-interface-list-page.vue#L350) | 验证复用 | 本地已核同名参数、不可读字段和取样确认，实服操作许可与副作用范围待验 | 样本复用零派发，另行确认的正式调用只执行获准目标和输入，切换输入后原确认失效 |
| [03-07-09-02-02](#03-07-09-02-02) 核渠道范围 | 有渠道账号读取及小程序关系过滤。[channels-accounts-resource.ts 70](../../src/platform-adapters/resources/integration/mp-open/channels-accounts-resource.ts#L70)、[my-miniapp-relations.vue 60](../../src/views/features/integration/mp-open/ui/my-miniapp-relations.vue#L60) | 补齐功能 | 部署列表与详情已按原账号渠道核验，安装及模板版本与实际生效关系待实服证明 | 分别按企业、应用、渠道和外部对象重开，核分页和实际安装版本 |
| [03-07-09-02-03](#03-07-09-02-03) 派发与跟踪 | 表单和 JSON 分别按登记位置派发，已发调用结果未知时阻止直接重发。[registered-interface-call-resource.ts 104](../../src/platform-adapters/resources/integration/api-management/registered-interface-call-resource.ts#L104)、[registered-interface-call-resource.ts 108](../../src/platform-adapters/resources/integration/api-management/registered-interface-call-resource.ts#L108) | 核定合同 | 原请求与外部终态缺完整对账条件 | 服务方明确原请求、外部操作键和结果查询，超时后只查原次 |
| [03-07-09-02-04](#03-07-09-02-04) 交付外部结果 | 本地命令视图可刷新。核验只复用已确认的本次回执，未知时仍报待核。输出定义可在新实例按键读取并进入绑定窗口。[registered-interface-call-resource.ts 134](../../src/platform-adapters/resources/integration/api-management/registered-interface-call-resource.ts#L134)、[api-interface-list-page.vue 350](../../src/views/features/integration/api-management/ui/api-interface-list-page.vue#L350)、[registered-interface-call-resource.ts 143](../../src/platform-adapters/resources/integration/api-management/registered-interface-call-resource.ts#L143)、[registered-interface-call-resource.ts 144](../../src/platform-adapters/resources/integration/api-management/registered-interface-call-resource.ts#L144) | 验证复用 | 本地刷新不能替代外部执行完成和真实接收 | 按原对象分别查终态、失败残项及下游消费，不跨账号代查 |

2026-12-20 [第 1248 批](../data-space-retirement-ledger.md#appworks-domain-packages-1248)（03-07-09-02-01）。实际对外调用仍由原接口命令执行。结构化输入复用 JSON 解析器，不把渠道和接口的受理结果合并。

2026-12-20 [第 1247 批](../data-space-retirement-ledger.md#appworks-capabilities-1247)（03-07-09-02-01）。接口登记及接口清单消费同一路由快照。服务账号、渠道与外部任务原次查证仍由对应适配器持有，不把文件回执当外部渠道成功。

2027-01-01 第351代本批定向复核。确认期间[监听原视图编辑](../../src/platform-adapters/resources/integration/api-management/registered-interface-call-resource.ts#L237)，参数或过滤改回原值也须重新确认，确认结束[释放监听](../../src/views/features/integration/api-management/ui/interface-list/interface-output-reset.ts#L92)。参考后端 0133023d 的 ChannelRepository.activateRuntimeApplication 仅允许同一账号一个生效运行应用。按[原账号核运行绑定](../../src/platform-adapters/resources/integration/mp-open/miniapp-query-scope.ts#L13)，若同页多行、正式总数超过一条或明确存在后续页，单独拒绝绑定结果，安装申请、部署仍由各自查询核验。未报告总数时不证明全局唯一。登记能力已由接口命令和页面消费者通过正常调用、未保存或不可读输入、参数变化、结果未知、样本复用及无效输出样本反例；建设人可复用当前有效回执而不重发。接收方为外部服务负责人并交接运行保障与故障恢复，正式操作许可、实际版本、允许副作用范围、原请求与外部操作关联、原域结果查询及接收记录仍待服务方提供，恢复首项为在原执行域只查原请求并核派发次数。

核渠道范围已由账号目录、关联页和原申请部署页通过账号键、渠道、部署键、分页重开、跨账号或渠道不符、缺失渠道、非唯一部署及运行绑定状态反例；建设人可按本次可读账号和渠道独立重开三类关系。接收方为外部服务负责人并交接运行保障与故障恢复，两个企业使用同一应用的正式账号、安装申请、部署模板版本、RUNTIME 和 ACTIVE 运行绑定及跨域拒绝回读仍待服务方提供，恢复首项为按各自登录域冷开原入口并逐对象核对实际版本和运行结果。

## 验收标准

同名渠道分属两个企业。A 受理后超时，切 B 查另一对象，再回 A 取原结果。核正式调用次数和下游状态。

先验本次回执可复用、未知时不自动重发。放弃界面等待不能抹除已派发事实。渠道方给出原请求与外部操作的对应依据后，由获准人员重新查询，区分已受理、外部完成、接收方已使用三种结果。

第 1016 批（03-07-09-02-01）。在输出内容页，[采用上次结果](../../tests/runtime/page/api-provider/api-pages.interface.test.ts#L947)只用当前有效回执，失效就停止。需要新样本时，[重新设置输出](../../src/views/features/integration/api-management/ui/api-interface-list-page.vue#L174)先列出原服务商、接口名、接口键及参数名，提示真实调用可能改变业务，撤销草稿也无法撤销外部操作。仅在已获准执行时确认，无法确认副作用范围时取消。确认框不展示参数值。结果未知时先核原请求，勿重复调用。

[取样前后检查](../../src/views/features/integration/api-management/ui/interface-list/interface-output-reset.ts#L86)与[命令捕获](../../src/platform-adapters/resources/integration/api-management/registered-interface-call-resource.ts#L168)共用输入合同。[挂载验证](../../tests/runtime/page/api-provider/api-pages.interface.test.ts#L1044)覆盖取消、换接口、修改参数、修改结果过滤均零派发，原目标确认仅派发一次，不保存输出定义。人工确认只表明操作意愿。服务方仍须按原版本、本人、目标和参数范围核执行权限及允许的副作用，提供原次执行与外部结果证据。

第 1017 批（03-07-09-02-02）。从[账号目录触发行](../../src/views/features/integration/mp-open/ui/my-miniapp-page.vue#L71)取得正式账号键、类型及本次可读渠道。按[实际模型字段](../../src/platform-adapters/data-space/runtime.ts#L295)，[部署列表](../../src/views/features/integration/mp-open/ui/my-miniapp-relations.vue#L62)每页核原账号和渠道，[原申请部署](../../src/views/features/integration/mp-open/ui/application-deployment.vue#L31)另核原申请引用的部署键及完整唯一结果。两处都把范围交给查询并复核返回行。缺失、不可读或空白渠道不查部署，不显示详情入口。安装申请仍按原账号读取，运行绑定另核 RUNTIME 和 ACTIVE。三者各用本次独立查询结果，不能从账号显示名称、申请状态或模板候选推断安装成功。

[翻页由微信切到抖音](../../tests/runtime/application/mp-open/independent-feature-reads.test.ts#L140)、[单页混入其他渠道与重查](../../tests/runtime/application/mp-open/independent-feature-reads.test.ts#L379)、[同键部署渠道错误或缺失](../../tests/runtime/application/mp-open/independent-feature-reads.test.ts#L482)、[渠道不可用时保留独立视图](../../tests/runtime/application/mp-open/independent-feature-reads.test.ts#L578)均为挂载夹具。企业和应用由原授权运行域限定，仍须服务方提供两个企业使用同一应用的正式账号、安装与模板版本关联，按各自登录域重开，核同名账号、跨域引用拒绝、实际安装版本和运行结果。

第 1018 批（03-07-09-02-03）。[FormData 合同](../../backend-api-contracts/endpoints.ts#L321)要求提供方 qy_provider、接口名 qy_api 和过滤字段 qy_is_filter 位于表单。[派发](../../src/platform-adapters/api/platform/resources/integration/registered-interface-call-api.ts#L62)按原命令的提供方及接口名各写一次，不在 URL 再传一份。[Body 合同](../../backend-api-contracts/endpoints.ts#L335)继续按 URL 查询参数寻址，嵌套业务参数可与寻址和过滤字段同名。

[表单冲突](../../tests/runtime/page/integration/api-management/registered-interface-call.test.ts#L407)及[调用、重新设置输出入口](../../tests/runtime/page/api-provider/api-pages.interface.test.ts#L816)覆盖去除首尾空白后的重名，冲突不暂存、不派发、不修改输出。[表单回执丢失或结果提取失败](../../tests/runtime/page/integration/api-management/registered-interface-call.test.ts#L388)只保留原次待核，再次保存不重复发送。以上为命令与挂载夹具，未发真实业务请求。

现有 AjaxResult 载荷未约定可查询的外部操作键。commandId 只关联本地命令，不作为服务凭据。服务方需提供原请求与外部操作的正式对应、本人在原域的结果查询及接收记录。恢复时核超时后仅查询原次、派发总数仍为一、其他企业同名目标无法代查，再交 03-07-09-02-04 验收外部终态和真实使用。

第 1019 批（03-07-09-02-04）。[原输出定义](../../src/views/features/integration/api-management/ui/interface-list/interface-output-reset.ts#L78)、[回执样本](../../src/views/features/integration/api-management/ui/interface-list/interface-output-reset.ts#L98)和[提交前按原键合并的字段集](../../src/platform-adapters/resources/integration/api-management/model-rules.ts#L110)共用[输出名称检查](../../src/platform-adapters/resources/integration/api-management/model-rules.ts#L226)。名称须非空且无首尾空白，忽略大小写查重，保留原拼写。原定义不合格时不发起新调用。返回样本不合格时整组不暂存，保留调用回执和其他编辑，复用该结果不再次派发。

[异常样本](../../tests/runtime/page/api-provider/api-pages.interface.test.ts#L1082)与[不合格原定义](../../tests/runtime/page/api-provider/api-pages.interface.test.ts#L1113)分别验证已发和未发两种恢复路径。[重新打开](../../tests/runtime/page/api-provider/api-pages.interface.test.ts#L1130)由新实例查询原接口，对照新增输出的原键、名称和类型，实际点击其中一行的设置公共参数，绑定窗口取得该输出键及原接口键。新实例没有旧命令行。此证据限本地夹具中的输出定义交接，未提交公共参数变更。外部业务仍需渠道方按原操作核终态和残项，应用方按原对象独立回读，接收方对账实际使用记录。缺任一项均保留待核。

## 异常与恢复

原结果未知不得再次产生外部操作。契约或授权缺失时只停相关渠道和对象。
