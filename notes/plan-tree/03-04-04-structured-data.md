# 03-04-04 结构化数据包

[03-04 数据空间与来源绑定](03-04-resources.md) · 包项目 · [项目合同 · structured-data](../../docs/architecture/appworks-project-planning/platform-capability-projects.md#p02)

[逐项查看已有功能、缺口和建设计划](03-04-04-02-schema-validation.md#现状与建设计划) · [从现有包反查](00-appworks-plan.md#从现有包查建设计划)

## 目标与边界

核结构、类型、必需项和兼容版本。缺失、空值、false、0 不可相互替代。

## 责任与前置

**数据格式负责人** 牵头。准备同一节点和页面约定的字段及值域。交付本包的公开合同、兼容版本和消费者验证记录。

直接依赖按包合同核对。[03-04-03 基础类型与结果约定包](03-04-03-foundation.md)。

## 工作内容

| 编号 | 功能 | 输入 | 办理 | 输出与接收方 | 失败判定 |
| --- | --- | --- | --- | --- | --- |
| 03-04-04-01 <a id="03-04-04-01"></a> | 明确结构化数据合同 | 同一节点和页面约定的字段及值域 | 核结构、类型、必需项和兼容版本 | 蓝图和数据空间接收一致的声明与定位到字段的错误 | 缺失、空值、false、0 不可相互替代 |
| 03-04-04-02 <a id="03-04-04-02"></a> | [校验声明和业务值](03-04-04-02-schema-validation.md) | 兼容版本、声明结构、入参样本 | 实现结构校验、错误路径定位及显式空值保留 | 蓝图、页面和数据项目按字段定位冲突 | 未知字段策略或版本不明时不得静默丢值 |
| 03-04-04-03 <a id="03-04-04-03"></a> | 验证实际使用 | 本次交付版本及适用范围 | 向同页两个入口传入合法和不合法的参数 | 合法值原样交付，类型冲突停在输入校验 | 合法零值被当作缺失或错误未定位到字段 |

## 交付与接收

实现分工见[项目合同 · structured-data](../../docs/architecture/appworks-project-planning/platform-capability-projects.md#p02)。本包负责公开合同和版本，宿主仅装配已选能力。

蓝图和数据空间接收一致的声明与定位到字段的错误。由[04-02 页面输入与视图绑定](04-02-bindings.md)复验。

受影响的项目为[03-04-05 数据空间包](03-04-05-data-space.md)、[03-03-03 应用模型与调用包](03-03-03-application-model.md)、[05-01-03 标准组件包](05-01-03-standard-components.md)、[03-02-03 AI 建设内核包](03-02-03-ai-kernel.md)、[03-04-06 正式服务合同包](03-04-06-service-contracts.md)、[01-01-04 SPARK 平台接入与数据 SDK 包项目](01-01-04-platform-adapters.md)、[01-01-05 平台组合宿主项目](01-01-05-platform-host.md)。变更时按实际采用版本逐个复查。

参与的业务任务为[01-03 公共开发能力与复用](01-03-shared-services.md)。按任务核对本项目交付的版本及使用范围。

直接协作的平台功能为[01-03-02 公共能力平台化](01-03-02-capability-adoption.md)。按[当前实现与差距](../../docs/architecture/code-map/README.md#project-p02)核对负责的实现、缺口和受影响消费者。

参与的数据交接见[AI 生成配置页面](../../docs/architecture/appworks-project-planning/requirements-traceability.md#t-12)、[页面调用及场景装配](../../docs/architecture/appworks-project-planning/requirements-traceability.md#t-19)。

本轮交接（2027-01-02，第440代次）：数据格式负责人完成本批定向复核，接收方为页面输入与视图绑定、应用模型与调用、数据空间和平台服务适配负责人。现行输入合同由项目模型接收，页面池与原生页面入口沿同一声明进入运行时；本地工程证据已回到本节点和实施台账，正式服务绑定版本、企业采用及服务端拒绝回执仍由后续责任方补证。

## 验收标准

2026-12-19 第 1194 批（03-04-04-03，本地）。[页面池](../../packages/spark-app/src/router/page-runtime-pool.ts#L411)只读取一次宿主提供的场景、视图和节点输入。[调用构造](../../packages/spark-project-model/src/page/runtime-page.ts#L152)校验和保存同一次读取的主场景、可选视图和查询输入。[包内对照](../../packages/spark-project-model/src/tests/page-runtime.test.ts#L899)核对每个取值次数与原始 false、零。[同页双入口](../../tests/runtime/page/runtime/page-scenario-inputs.test.ts#L520)让重复读取返回不同目标，按实际查询结果核对 pending 和 all。第二次调用首值错型时定位 formid，不新增缓存、装配或请求，纠正后独立查询，返回原页仍保留原行。仅本地装配和 HTTP 夹具，实服授权及企业采用待验。

2026-12-19 第 1190 批（03-04-04-01，本地）。[原生页](../../src/views/features/shared/runtime/use-feature-page-runtime.ts#L237)装配时记录节点声明值和键是否存在。[独立首读](../../src/views/features/shared/runtime/use-feature-page-runtime.ts#L318)与[共同首读](../../src/views/features/shared/runtime/use-feature-page-runtime.ts#L339)逐视图派发前核对，返回时再核必需视图。[可选区块](../../src/views/features/shared/runtime/use-feature-page-runtime.ts#L305)首读结束时复核原视图与声明，失效只撤下该区块。[七组对照](../../tests/runtime/data-space/formal-owner/data-space-detached-native-lifecycle.test.ts#L680)覆盖并行读取中默认零被替换、未给字段变为显式 undefined、独立筛选和稳定声明。

2026-12-17 第 824 批（03-04-04-03，本地）。[输入快照](../../packages/spark-project-model/src/page/runtime-page.ts#L194)按节点声明、节点实参、场景或指定视图区分 JSON 诊断来源，递归保留字段名与数组下标。[包内对照](../../packages/spark-project-model/src/tests/page-runtime.test.ts#L750)检查带点键、嵌套数组和无效固定值。[同页双入口](../../tests/runtime/page/runtime/page-runtime-publication-generation.test.ts#L798)中第二个入口传入无穷时定位 limit 实参，不增加发布回执、场景装配或缓存实例。纠正后两入口分别读取同键行，撤下第二入口不影响第一入口。未验实服发布与企业启用。

2026-12-17 第 820 批（03-04-04-01，本地）。[原生入口](../../src/views/features/shared/runtime/use-feature-page-runtime.ts#L424)在准备前固定已装配且接收节点参数的可选视图，向可选视图发起查询前复核实例。延后场景仍在首次加载时装配。[同名替换及稳定对照](../../tests/runtime/data-space/formal-owner/data-space-detached-native-lifecycle.test.ts#L459)覆盖准备阶段及主查询返回时替换。旧视图已销毁时仅主查询发出，页面可用，可选项单独报错。稳定时两次查询，原视图保留 false、零和 null。使用挂载组件与模拟服务，未验证实服。

2026-12-16 第 625 批（03-04-04-03，本地）。[同一发布版本双入口](../../tests/runtime/page/runtime/page-runtime-publication-generation.test.ts#L745)共用 APP、TOOL 和 SCENE。pending 将固定模式、数字零和显式 null 交给默认视图，页面状态保留 false。all 传入错误类型或覆盖固定值时，错误定位到实参，未取第二份发布回执、未装配第二场景，也未增加缓存实例。纠正后 all 只改变 archive 视图，省略项保留预置值。两次调用独立装配，分别显示键 K 的不同结果。撤下 all 时拒绝迟到结果，关闭只释放第二个实例，返回 pending 仍能用原视图查询。

[页面池](../../packages/spark-app/src/router/page-runtime-pool.ts#L595)按宿主声明构造运行实例。上例的声明、发布回执和列表响应由夹具提供，另由[双入口请求测试](../../tests/runtime/page/runtime/page-scenario-inputs.test.ts#L338)核对指定视图消费固定值。未验证生产节点声明来源、实服发布及个人授权。

2026-12-16 第 621 批（03-04-04-01，本地）。[节点输入合同](../../packages/spark-project-model/src/page/node-inputs.ts#L66)由项目模型接收宿主已选的声明。错误路径区分声明和调用参数，字段名按 JSON 字符串引用，值不写入诊断。[包内检查](../../packages/spark-project-model/src/tests/page-runtime.test.ts#L604)覆盖未声明、必填缺失、类型冲突、固定值覆盖、无效默认值和省略实参时的无效视图。[同入口纠正后重开](../../tests/runtime/page/runtime/page-scenario-inputs.test.ts#L424)证明前两次拒绝均未留实例、未装配场景、未发查询。纠正后页面收到 false 和 null，指定视图请求保留数字零。仅覆盖现行节点输入结构，未证明历史 Schema 兼容或实服回读。

2027-01-02 第440代次定向复核（本地工程）。[独立首读](../../src/views/features/shared/runtime/use-feature-page-runtime.ts#L325)在最后一个必需视图派发后复核声明值和绑定，校验失败时不开放页面，并处理此前派发的读取和监听。明确结构化数据合同复核[节点声明](../../packages/spark-project-model/src/page/node-inputs.ts#L27-L112)、[运行时接收](../../packages/spark-project-model/src/page/runtime-page.ts#L49-L178)和[页面池交付](../../packages/spark-app/src/router/page-runtime-pool.ts#L455-L460)，正式签名保持具名的节点声明、页面参数和完整视图键，未知输入、固定值覆盖、必填缺失、非法默认值和类型冲突均在场景装配前定位到声明或实参字段。验证实际使用复核[包内正常与拒绝样例](../../packages/spark-project-model/src/tests/page-runtime.test.ts#L595-L623)、[双入口页面消费](../../tests/runtime/page/runtime/page-scenario-inputs.test.ts#L432-L455)及[原生页面消费](../../tests/runtime/data-space/formal-owner/data-space-detached-native-lifecycle.test.ts#L459-L747)：四个直接消费者测试共346项通过，合法 false、0、null和空字符串原样保留，错误类型不装配场景且不发请求；spark-project-model和spark-app包类型检查均通过。未验正式服务绑定版本、服务端拒绝回执、企业启用和真实接收，恢复首项为取得正式逐模型材料后按原入口独立重查并回读。


供给核对见[页面组织与建设](03-05-release.md#03-05-01)（[应用建设](../../docs/architecture/appworks-project-planning/requirements-traceability.md#i-03) · [需求与 AI 设计](../../docs/architecture/appworks-project-planning/project-governance-regression.md#a-08)），接收复验见[运行输入与视图接收](04-02-bindings.md#04-02-01)（[应用建设](../../docs/architecture/appworks-project-planning/requirements-traceability.md#i-03) · [页面与数据](../../docs/architecture/appworks-project-planning/project-governance-regression.md#a-09)）。按[供给与首验依据](../../docs/architecture/appworks-project-planning/platform-capability-projects.md#handoff-p02)分别留证。

合法值原样交付，类型冲突停在输入校验。保留本次输入、实际版本、作用范围和接收人核验记录。包内定向检查和跨包消费分别取证，涉及服务时另核正式结果。

## 异常与恢复

修正声明后以原输入和旧版本样例复验。数据格式负责人记录受影响对象和原版本，补齐依据后从原消费入口复验。
