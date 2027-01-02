# 01-01-04 SPARK 平台接入与数据 SDK 包项目

[01-01 企业开通与登录](01-01-access.md) · 包项目 · [项目合同 · platform-adapters](../../docs/architecture/appworks-project-planning/platform-capability-projects.md#p10)

[逐项查看已有功能、缺口和建设计划](01-01-04-02-service-adaptation.md#现状与建设计划) · [从现有包反查](00-appworks-plan.md#从现有包查建设计划)

## 目标与边界

适配入口读取及执行能力，由组合宿主按范围注入。不得把适配器变成页面的第二套读写通道。

## 责任与前置

**平台适配负责人** 牵头。准备正式服务合同、会话、当前人、应用与资源范围。交付本包的公开合同、兼容版本和消费者验证记录。

直接依赖按包合同核对。[03-04-03 基础类型与结果约定包](03-04-03-foundation.md)、[03-04-04 结构化数据包](03-04-04-structured-data.md)、[03-04-05 数据空间包](03-04-05-data-space.md)、[03-04-06 正式服务合同包](03-04-06-service-contracts.md)。

## 工作内容

| 编号 | 功能 | 输入 | 办理 | 输出与接收方 | 失败判定 |
| --- | --- | --- | --- | --- | --- |
| 01-01-04-01 <a id="01-01-04-01"></a> | 明确平台服务适配合同 | 正式服务合同、会话、当前人、应用与资源范围 | 适配入口读取及执行能力，由组合宿主按范围注入 | 应用壳获得本人入口，数据空间获得正式执行与查询结果 | 不得把适配器变成页面的第二套读写通道 |
| 01-01-04-02 <a id="01-01-04-02"></a> | [适配正式执行与会话](01-01-04-02-service-adaptation.md) | 服务合同、认证范围与获准资源 | 封装入口读取和执行结果映射，由宿主注入所需端口 | 数据空间获取带原范围及目标的执行结果 | 适配不新增页面直连通道 |
| 01-01-04-03 <a id="01-01-04-03"></a> | 验证实际使用 | 本次交付版本及适用范围 | 核对两家企业请求的实际范围和来源 | B 带 A 引用在查目标前被拒，旧会话结果不串入新会话 | 切企后旧响应污染新会话或重投旧请求 |
| 01-01-04-04 <a id="01-01-04-04"></a> | 独立 SDK 包及公共入口 | 公开合同、原生内核与兼容版本 | 打包并在独立工程安装，校验声明、反例和构造器身份 | 独立应用按公开入口编译并取得同一内核 | 私有路径泄漏、隐式依赖或重复内核 |
| 01-01-04-05 <a id="01-01-04-05"></a> | 正式运行模型供应 | 当前执行域、空间标识及合法运行来源 | 先核版本、来源与键策略，再分离完整字段、投影和新增输入 | 装配方取得可追溯的运行模型及缺证范围 | 依赖设计权限、丢字段或猜测主键 |
| 01-01-04-06 <a id="01-01-04-06"></a> | 数据空间运行装配 | 已解析模型、命名视图、执行端口与会话代次 | 按原生合同装配查询和保存，换域撤权时失效并释放 | 宿主获得隔离实例和可按原次查证的保存结果 | 旧实例仍派发或未知操作被重发 |
| 01-01-04-07 <a id="01-01-04-07"></a> | 独立前端接入及验证 | 安装包、同版本基准、单应用键及本人范围 | 独立对照查询，限按键入口试接，分验列表与导航 | 独立应用和组合宿主取得按目标核对的兼容证据 | 迟回覆盖、错键放行或扩大切换范围 |
| 01-01-04-08 <a id="01-01-04-08"></a> | 交付 SDK 版本并验证实际使用 | 版本依赖、构建产物、公开示例和支持环境 | 核依赖闭包、安装、重开及版本回退，分列在线证据 | 接入方取得可复跑的版本清单、指南和验收范围 | 示例无法编译或以离线结果代替在线验收 |

## 交付与接收

[独立包首版](../../packages/spark-data-sdk/README.md)已验证原生构造器身份、实例失效与释放，按[安装和负例证据](../data-space-retirement-ledger.md#sdk-public-entry-04)接收。此处不授予业务权限。

**独立接入方案 v1（用户已批准五令和限定按键试点）。** 方案 A 复用现有服务。拟在工作区设 `@spark-appworks/spark-data-sdk`，四包以实际 tgz 安装，核 ajv、jmespath、axios 的传递依赖闭包。首版按公开入口装配，以兼容范围声明外部共享的 spark-data，独立工程安装同版对照。仅在实际直接使用时声明工具和结构化数据包。正式报文依[服务合同](03-04-06-service-contracts.md)单一来源生成或随包交付公开声明，禁止私有路径、深导入、第二套内核及反向引用。首版不引入应用模型包、页面框架和宿主。组合宿主保留凭据存储、业务交互、蓝图、场景解释、发布来源、设计草稿和特定业务适配。

**输入与处理。** A01、A02 由 createDataSdk 接受具名只读传输、会话与执行域提供方。A03、A04 由 resolveRuntimeModel 在创建数据集前从有权的正式配置、发布计划或专用来源取得模型、来源、主键策略与版本，不要求设计权限。复核 data-space-design-api.ts 的空间、模型、完整字段与物理来源关系，按公共 resolveFormalFields 合同建列。A05、A06 由宿主交付明确场景与命名视图输入，原数据内核解析字段、关系、级联及投影。A07、A08 由 openDataSpace 核版本和范围，注入正式执行端口，返回原生数据集与释放句柄。公共函数名称按实际类型评审定稿。换人、切企、切应用、撤权或释放时废止旧代次，迟回不能落入新实例。成功、空、拒绝、失效和错误采用可辨识联合，调用方穷尽检查，拒绝漏参和越权操作。业务读写仅走原视图。

**差额与反例。** F01 独立安装检查声明闭包和同一构造器。F02、F04 只读须在接纳和派发两处拒写，核原查询、行、父行及字段权限。F03 核原样本 23 条字段与 10 条输出的差异，禁止丢弃其余定义，分开验证新增输入。F05 从原始响应验证长整数精度。F06 验取消、乱序及释放。F07 至 F10 复用原内核的逐动作生成策略、编辑差量、保存日志与分项回执，区分临时键、正式键和原操作身份，部分成功逐项核对，未知只核原次。F11 专用资源独立确认，不许猜测跨资源事务。F12 分别对照独立请求、原内核、宿主及新包。旧研究只证明原候选，原型不充当新包。实际变化先核查询范围、编辑、日志和事务，再决定原主责是否补验。

**验收与回退。** L1 在无仓内别名的消费工程安装真实包，验证 Bundler、NodeNext 各自声明的支持范围和编译反例。当前四包 tgz 已在仓外工程安装：NodeNext 与 Bundler 严格编译通过，缺 `currentContext` 报 TS2345，运行时 `DataSet` 与内核同一构造器。独立工程已用公开入口完成正式模型读取和目录按键只读查询。公开安装说明见 [SDK README](../../packages/spark-data-sdk/README.md)。L2 检查原生引用、事件与生命周期。L3-A 已知模型查询与 L3-B 普通用户完整装配分验，沿原研究 M01 至 M10、主键证明 K1 至 K6、读写双通道九格和身份矩阵取证。L4-A 单表、L4-B 复杂资源、L4-C 未知恢复分别核落库、分项回执与独立重开，实服写入另批。L5 只在 findLowcodeApplicationById 注入单应用读取，目录域不附加应用头，保留会话复核、catalogAppById 两行判重、原键可读、完整空结果和实例销毁，列表保留原路径，禁止直接替换共享加载器。覆盖错键、失权、切域、迟回、销毁及失败；切回原适配前释放试点实例，保留未知结果，禁止双发。完整目录及其他入口逐项另验。

**正式证据。** B01 至 B04 分核部署身份、授权撤销、运行模型和发布版本，B05 至 B07 核主键、精度及服务端强校验，B08 至 B11 核实际影响、批次关联、幂等及副作用。缺口按前端、配置、部署、证据和服务能力归因，不直接开后端开发令。原关闭条件 01 至 07 纳入五项交付与实际消费者，08 至 12 核回归、隔离及原次恢复，13 核独立包和真实消费工程，14 至 16 核版本、远端及合同一致，17 至 20 核缺口、移交、双向复核和持续运行交接。

**正式运行模型供应交接。** 平台适配负责人向数据空间运行装配方交接现有调用边界。[发布装配入口](../../src/platform-adapters/data-space/runtime.ts#L640)以当前执行域和数据空间标识获取正式空间与模型集合，再核发布绑定摘要并向装配器交付正式描述。该入口仍经[数据空间设计元数据批量读取](../../src/platform-adapters/api/platform/data-space/design/data-space-design-api.ts#L502)。原 [GetData 接口登记](../../backend-api-contracts/lowcode-endpoint-ledger.json#L2804)仅表明通用查询能力。[独立运行模型入口](../../packages/spark-data-sdk/src/runtime-model.ts)直接通过原生查询读取空间、模型、物理表、物理列及完整模型字段。当前获准会话已按键核对来源及投影，未据此认定普通成员免设计权限或推定生成策略。

沿现有宿主定向运行两文件，八项通过，覆盖执行域变化、模型身份拒绝、非输出字段保留和视图投影。普通成员实际可读的模型版本、来源及主键策略，以及全量字段、输出和新增输入的分离回读待核。恢复先由服务与发布责任方提供指定执行域及空间的版本化只读来源、身份授权和对应脱敏回读，平台适配负责人对照原样本与拒绝结果后交装配方核真实消费入口。

**数据空间运行装配交接。** 平台适配负责人向组合宿主、数据空间运行负责人交接。组合宿主将[场景加载](../../src/main.ts#L345)注入页面运行，按当前登录人、租户、应用、会话代次、场景、资源及命名视图装配原生 DataSet。DataTable 持有模型和执行约束，DataView 承接本次查询与编辑。[独立运行装配](../../packages/spark-data-sdk/src/runtime-space.ts)从宿主按次取得执行域，核对表、来源、版本守卫与原模型，经同一原生执行方绑定命名视图，并把本次调用检查固定为数据集原查询守卫。宿主可附加查询检查和装配后挂接，失败即释放。换代、撤权、迟回释放实例；[宿主测试](../../tests/runtime/data-space/formal-owner/sdk-runtime-space.test.ts)核定数据库保存失联后再次保存只按原次读取，未重发写入。文件与命令仍由原宿主装配。此次独立核验覆盖缺文件执行方时在读来源前拒绝、无效文件字段释放候选、文件按原来源重开，以及命令按所选视图确认。回执丢失只查原命令行和原执行上下文，同键草稿零派发。三份定向入口共八项通过。

正式运行模型联接停用。服务与发布责任方先交普通获准成员通过本人入口可读的版本化模型、来源身份、完整字段和主键策略，再由组合宿主核命名视图、撤权和旧实例释放。随后由原执行方按原操作标识交付分项终态、独立回读和接收方重开证据。受托路径还须核该应用的委派，申请来源还须核原申请和并发裁决。本轮未访问实服，未取得实际回执或业务签收。

**入口读取与导航投影。** 当前[组合宿主](../../src/main.ts#L336)分别注入发布回执、场景加载和导航读取。[一次性授权视图](../../src/platform-adapters/resources/shared/navigation-authorization-resource.ts#L38)分开记录执行应用和目标应用及导航根，复核原范围后返回本人入口结果，释放临时数据集。无权、读取失败和确认空菜单须分别交付。平台系统菜单来自[本地登记](../../src/platform-adapters/application-access/system-navigation.ts#L67)，个人治理入口仍待服务方确认。

[平台适配](../../src/platform-adapters/application-access/lowcode-navigation.ts#L607)按原会话范围读取正式蓝图和本人入口，核服务目标及场景。[宿主装配](../../src/platform-adapters/application-access/lowcode-navigation.ts#L494)通过[应用壳公开入口](../../packages/spark-app/src/index.ts#L157)提交同一应用的蓝图、个人授权和目标核验条件。应用壳负责按节点求交、核祖先和投影层级，宿主将投影装配为运行菜单交[动态路由](../../packages/spark-app/src/router/dynamic.ts#L456)。由[生成菜单并核直达](01-01-03-02-navigation-entry.md#01-01-03-02-02)接收，核同名节点、隐藏任务、维护祖先、换人及撤权后的菜单、首页和路由。切换时删除旧投影路径，禁止应用壳反向导入平台适配器。

**独立前端接入及验证交接。** 平台适配负责人向独立应用接入方和平台组合宿主交接。沿用独立 SDK 首包的实际安装和 Bundler 声明证据。现行企业登录落点调用[单应用读取](../../src/platform-adapters/application-access/lowcode-application-catalog.ts#L192)，以本人会话及原应用键限定目录域，使用正式页面数据配置中的单项目视图查重，核结果可读和完整性，临时数据集随调用释放。完整目录和导航授权仍分别走原入口。Node v24.18.0 下，应用目录、企业登录落点和导航授权三份定向入口共 187 项通过，覆盖错键、重复、不可读、完整空结果、截断、切域迟回及失败释放。以上为接入前基准。单应用现将专用命名视图交给[SDK 按键读取](../../packages/spark-data-sdk/src/read-by-key.ts)，原 SPA 负责模型装配、投影和释放，不增加应用框架。失败直接报告，禁止自动切换后重发。需要回退时先释放试点实例，按 c82fe0f439a36613a14273e7e207540bc23b8730 的原函数恢复后再接受新请求。

服务与发布责任方须交普通获准成员本人可读的版本化正式模型、来源、完整字段与主键策略，并提供指定应用的正式入口结果与独立回读。存在受托时须附该应用的委派，源自申请时须附原申请与服务端并发裁决。独立应用接入方取得同版本基准后先匹配同一应用键、本人范围与原回执，由平台组合宿主独立重开核对，分别接收目录、按键及导航结果。运行装配联验保持停用，待原执行方提供原次分项终态和接收方重开证据后恢复，结果未知只查原次。独立安装包已在获准会话与只读 API 基准同键对照，主键与应用状态一致，未取得宿主线上同版联验、服务拒绝或实际签收。

**执行与原次结果。** [装配器](../../src/platform-adapters/data-space/assembler.ts#L289)按表资源和模型策略绑定执行能力。页面只消费本次视图，查询失败即停用旧结果。保存只交本次已捕获的行和字段，文件和命令独立确认。结果未知由原执行方按原次查证，缺正式查证合同的操作保持待核，不向新企业同键重发。

实现分工见[项目合同 · platform-adapters](../../docs/architecture/appworks-project-planning/platform-capability-projects.md#p10)。本包负责公开合同和版本，宿主仅装配已选能力。

应用壳获得本人入口，数据空间获得正式执行与查询结果。由[03-04 数据空间与来源绑定](03-04-resources.md)复验。

受影响的项目为[01-01-05 平台组合宿主项目](01-01-05-platform-host.md)。变更时按实际采用版本逐个复查。

参与的业务任务为[01-01 企业开通与登录](01-01-access.md)、[01-02 平台管理与应用授权](01-02-governance.md)、[01-04 运行保障与故障恢复](01-04-operations.md)、[02-01 企业配置与组织人员](02-01-organization.md)、[02-02 应用使用与资源共享](02-02-app-use.md)、[02-03 内部事务与受托管理](02-03-administration.md)、[03-04 数据空间与来源绑定](03-04-resources.md)、[04-03 页面动作、回传与退出](04-03-actions.md)。按任务核对本项目交付的版本及使用范围。

直接协作的平台功能为[01-01-01 企业接入与生命周期](01-01-01-tenant-lifecycle.md)、[01-01-02 人员认证与会话](01-01-02-identity-session.md)、[01-02-01 平台管理应用与租户绑定](01-02-01-management-binding.md)、[01-02-02 应用使用授权](01-02-02-application-entitlement.md)、[01-04-01 公共运行与运维](01-04-01-operations.md)。按[当前实现与差距](../../docs/architecture/code-map/README.md#project-p10)核对负责的实现、缺口和受影响消费者。

参与的数据交接见[企业接入、审核与开通](../../docs/architecture/appworks-project-planning/requirements-traceability.md#t-01)、[认证前入口与人员会话](../../docs/architecture/appworks-project-planning/requirements-traceability.md#t-02)、[平台管理应用绑定租户](../../docs/architecture/appworks-project-planning/requirements-traceability.md#t-03)、[企业资料和配置](../../docs/architecture/appworks-project-planning/requirements-traceability.md#t-04)、[企业组织、岗位、人员和任职](../../docs/architecture/appworks-project-planning/requirements-traceability.md#t-05)、[企业发现及使用应用](../../docs/architecture/appworks-project-planning/requirements-traceability.md#t-06)、[企业资源引用和使用](../../docs/architecture/appworks-project-planning/requirements-traceability.md#t-07)、[应用配置](../../docs/architecture/appworks-project-planning/requirements-traceability.md#t-09)、[数据、文件与命令的原次结果](../../docs/architecture/appworks-project-planning/requirements-traceability.md#t-23)、[外部业务能力](../../docs/architecture/appworks-project-planning/requirements-traceability.md#t-30)、[运行、问题定位和恢复](../../docs/architecture/appworks-project-planning/requirements-traceability.md#t-31)、[同一非投标应用的端到端交付](../../docs/architecture/appworks-project-planning/requirements-traceability.md#t-32)、[应用创建宿主与数据宿主分离](../../docs/architecture/appworks-project-planning/requirements-traceability.md#t-33)。

## 验收标准

2026-12-16 第 739 批（01-01-04-03，本地复验，实服待核）。[同键工单](../../tests/runtime/data-space/formal-owner/data-space-source-identity.test.ts#L196)核四个独立页面实例。甲只读，直接保存零派发；乙仅提交一次分派变更，乙回读、接单人独立查询、甲重开都按 K 限定，甲未变。[混合批次](../../tests/runtime/data-space/formal-owner/data-space-source-identity.test.ts#L364)拒绝跨查询上下文。[释放后的回执](../../tests/runtime/data-space/formal-owner/data-space-source-identity.test.ts#L604)仅在原批次确认或保留未知。[乙已选同键行](../../tests/runtime/data-space/formal-owner/data-space-source-identity.test.ts#L664)时传入甲行或副本均无跳转、无新增查询，乙原行作正对照。

**正式验收缺口。** 上述跳转夹具仅传行键，不能证明正式跨页引用归属。[旧装配与换源](../../tests/runtime/page-delivery/publication/lowcode-page-publication.test.ts#L1336)能拒绝旧实例或不同模型绑定，同一摘要仍可在另一企业重新装配。按[工单交付](03-05-04-work-order.md#验收标准)补独立 Vue 入口和服务方正式引用后，由[数据空间](03-04-resources.md#03-04-02)在相同模型摘要、不同企业来源下复验，不能以行副本拒绝代替正式引用拒绝。

2026-12-16 第 734 批（01-01-04-01，本地合同复核）。[目标与执行范围分离](../../tests/runtime/auth-nav/navigation/navigation-authorization-resource.test.ts#L31)、[同页换人](../../tests/runtime/auth-nav/navigation/navigation-refresh-lifecycle.test.ts#L69)、[工单同键保存及两端重开](../../tests/runtime/data-space/lowcode-runtime-scenario-loader.test.ts#L184)、[文件视图](../../tests/runtime/data-space/lowcode-runtime-scenario-loader.test.ts#L26)、[命令绑定](../../tests/runtime/data-space/command-resource-assembly.test.ts#L30)及[未知命令不重复提交](../../tests/runtime/page/structured-config/workflow/flow-run-page/command/flow-run-command-resource.test.ts#L7)均由本地夹具验证。未证明投影职责已移交、实服双企业隔离或未知结果可正式查证。

2026-12-31 平台服务适配合同与实际使用复验

- 应用入口按应用、导航根和当前会话读取。目标范围变化、正式拒绝、读取失败和旧结果迟到均停止接纳。见[授权资源](../../src/platform-adapters/resources/shared/navigation-authorization-resource.ts#L38)与[导航宿主](../../src/platform-adapters/application-access/lowcode-navigation.ts#L490)。
- [设计器装配](../../src/platform-adapters/data-space/runtime.ts#L148)传入元数据后，[正式读取](../../src/platform-adapters/api/platform/data-space/design/data-space-design-api.ts#L760)先核默认视图和派生视图是否已绑定本次查询执行方，接纳结果前复核。未绑定、借用其他登录的来源、派生时换源均在请求前拒绝。临时视图随调用释放，不改绑原视图。
- [独立会话反例](../../src/platform-adapters/api/platform/data-space/design/data-space-design-api.test.ts#L207)覆盖同模型同键换企业、同企业换人及同人独立登录。乙带甲元数据时双方均零请求，乙改用本源只查询一次。原工单行和保存上下文另见[来源隔离](../../tests/runtime/data-space/formal-owner/data-space-source-identity.test.ts#L196)。本轮只证实本地执行方隔离，尚未证明正式双企业会话、真实服务拒绝和独立业务回读。[来源身份测试](../../tests/runtime/data-space/formal-owner/data-space-source-identity.test.ts#L14) · [会话与结果隔离](../../tests/runtime/data-space/formal-owner/runtime-api.test.ts#L288) · [导航迟到结果](../../tests/runtime/auth-nav/navigation/navigation-refresh-lifecycle.test.ts#L18)

供给核对见[平台管理应用与租户绑定](01-02-governance.md#01-02-01)（[企业接入](../../docs/architecture/appworks-project-planning/requirements-traceability.md#i-01) · [特殊管理应用](../../docs/architecture/appworks-project-planning/project-governance-regression.md#a-02)），接收复验见[应用数据宿主与来源绑定](03-04-resources.md#03-04-02)（[工单办理](../../docs/architecture/appworks-project-planning/requirements-traceability.md#i-06) · [双企业同键隔离](../../docs/architecture/appworks-project-planning/project-governance-regression.md#a-17)）。按[供给与首验依据](../../docs/architecture/appworks-project-planning/platform-capability-projects.md#handoff-p10)分别留证。

B 带 A 引用在查目标前被拒，旧会话结果不串入新会话。保留本次输入、实际版本、作用范围和接收人核验记录。包内定向检查和跨包消费分别取证，涉及服务时另核正式结果。

2027-01-02（SDK 架构定位）。对照三种分层，不改当前依赖方向。

A 维持 `spark-data-sdk` 作为上层装配入口，peer 依赖 `spark-data`。B 把 SDK 沉成底层服务接入层，内核反向依赖 SDK。C 拆出底层 API SDK、数据内核和对外装配入口。

当前事实：`spark-data` 只依赖结构化文档与工具包；正式查询、原查询权限、统一保存和未知结果核验在内核 owner 与 DataView。[正式请求](../../packages/spark-data/src/query/formal-owner/request/request.ts)由内核持有。SDK 的 [openRuntimeSpace](../../packages/spark-data-sdk/src/runtime-space.ts)只装配数据库表，绑定同一原生 owner，不另开保存入口。SDK [公开源码](../../packages/spark-data-sdk/src/index.ts)已导出 `createDataSdk`、`resolveRuntimeModel`、`openRuntimeSpace`、`readByKey`。工作区声明产物须随构建重建，重建后与上述四项公开入口一致。宿主约 622 处导入内核；生产源码只有[应用目录按键读取](../../src/platform-adapters/application-access/lowcode-application-catalog.ts)消费 SDK。`openRuntimeSpace` 不能机械替换宿主装配器里的文件、命令和非数据库资源。

| 维度 | A 上层装配 | B SDK 下沉 | C 三层分离 |
| --- | --- | --- | --- |
| 实际业务语义 | 查询、权限、保存、恢复留在数据空间内核 | 把空间语义压到接入层，或让内核只剩空壳 | 仅当底层只做传输与合同时才不破坏空间语义 |
| 单一职责与依赖方向 | 与已批准 peer 依赖一致，无环 | 反转现有方向，易出现内核依赖 SDK、SDK 再调内核 | 可无环，但要新增包并重划公共面 |
| 独立项目消费 | 独立工程安装 SDK 并 peer 内核 | 独立工程可只装 SDK，却失去 DataSet/DataView | 独立工程可只装底层 SDK，完整业务仍要内核 |
| 类型稳定性 | 公共类型跟内核与服务合同 | 底层合同与空间类型容易互相渗透 | 三套公共面都要保持同步 |
| 后端接口变化 | 变化先落内核 owner，SDK 装配面较小 | 变化先落 SDK，再冲击全部内核消费者 | 变化先落底层合同，内核与装配入口分别适配 |
| 数据权限及保存恢复 | 原查询上下文和未知结果仍走 DataView | 下沉后容易出现第二保存或第二回执 | 保存必须仍只走 DataView |
| 现有代码复用率 | 复用现有内核和已交付 SDK | 需搬迁 owner、合同与装配 | 需抽出传输层并改大量导入 |
| 长期维护成本 | 继续维护一个内核和一个装配入口 | 两套数据语义成本高 | 三包版本与消费者门禁成本高 |
| AI 自动生成准确性 | 页面仍绑定 DataView，路径单一 | 生成代码容易直调 SDK 保存 | 生成代码需同时识别底层与空间入口 |
| 迁移风险及工程复杂度 | 低，继续补独立交付质量 | 高，全仓导入与保存链重做 | 中高，先抽端口再迁消费者 |

建议保持 A。方案 B 会形成第二内核或第二保存入口。方案 C 只有在底层只承接传输与合同、保存仍走 DataView 时才可再议，且超出已批准的 peer 依赖边界。本次不改依赖方向。SDK 装配入口大范围替换继续暂缓。若要把 SDK 下沉为底层服务层，须另作一次产品边界决定。

2027-01-02（独立消费核验）。仓外工程只装 SDK 时，安装向注册表查找尚未发布的 `spark-data` 并失败。四包 tgz 且无 overrides 时，安装向注册表查找 `spark-json-document` 并失败。补齐四包与 pnpm 11 overrides 后，独立工程不引用 AppWorks 宿主源码，完成正式模型读取、按键查询、本地编辑和未知保存核验。当前获准会话用 SDK 读取目录模型 23 个字段、10 个输出字段，按原应用键读到一行且主键可见，不存在键返回空。只装 SDK 不能完成常规数据空间使用；后端 `GetData` 与批量保存端点仍由 `spark-data` 内核持有；合同变化先改内核 owner，SDK 装配面保持较小。独立项目仍须自备登录会话、HTTP 传输、正式场景身份和命名视图，不必复制宿主装配器、页面或 Vue 源码。文件与命令资源仍留在宿主。公开安装与最小接入见 [SDK README](../../packages/spark-data-sdk/README.md)。普通成员权限、真实撤权、宿主线上同版联验和 npm 公开发布仍缺，01-01-04-07 仍外部，01-01-04-08 不改为已验。r7 出口在 `39b3ad44` 上 `verify` 与 `test:run` 通过。

2027-01-02（公开最小示例）。[example](../../packages/spark-data-sdk/example/README.md) 只使用公开入口和正式环境身份，不引用宿主源码。独立工程按四包 tgz 与 pnpm 11 overrides 安装后，NodeNext 严格编译退出 0。获准只读会话按目录原应用键得到 `FOUND`，不存在键得到 `EMPTY`。矩阵「外部」仍表示正式签收未完成，参考仓已接通的接口不构成本地停工。01-01-04-08 仍待办，不改为已验。

2027-01-02（01-01-04-08 收尾）。架构保持上层装配，装配入口大范围替换继续暂缓。当前候选完成 `verify`、根全量、包测试、构建和 `verify:dist`。npm 公开发布、普通成员权限、真实撤权和宿主线上同版联验仍缺。01-01-04-07 仍外部，01-01-04-08 仍待办。

## 异常与恢复

会话失效后重新认证，已派发事项仅在原范围核验。平台适配负责人记录受影响对象和原版本，补齐依据后从原消费入口复验。
