状态：archive（自 [台账](../../data-space-retirement-ledger.md) 原文切出，第 3/12 块，不再更新；仍可作历史证据引用，是否现行以当前源码与实服回读为准）

### 2026-11-25 D99 同路径系统页的主场景复核

- **第 01 包，系统页身份到数据装配的断点**。D99 有六组同路径、不同主场景且同人获后端授权的系统页，分别为报表、流程模型、表和视图、字典、逻辑视图、数据工作流。使用实服导航、正式路由解析器及隔离 Vue 实例复现前两组。两组无导航节点标记时均拒绝歧义。有正式标记时，路由分别保留各自 `nodeId` 和 `blueprintScenarioId`。共享 `useFeaturePageRuntime` 随后校验已解析节点，却按固定选项装配主场景，未核与正式主场景的关系。报表 `1B43…` 入口实际装配 `FB291…`，流程设计 `23D8…` 入口实际装配流程模型 `87F0…` 及声明伴随空间 `6E462…`。两个异场景入口的测试宿主均读取成功并进入 ready。[共享宿主](../../../src/views/features/shared/runtime/use-feature-page-runtime.ts#L62)
- **其他四组的实际装配**。实服导航与正式路由解析核对 8 个入口，逐个匹配授权节点、路由主场景及正式 `formKey`，四组裸路径均拒绝歧义。表和视图的两个入口各自装配本空间的 16 和 15 个表，各自查询 `_base_dbInfo` 首屏 20 条、总数 33。字典主入口读到 20/370 条，备用 `CB52…` 在装配本场景时因 `Base_AppSystemList` 正式字段重复停止。逻辑视图与数据工作流主入口分别读到 16/16 和 4/4 条。备用 `BBA4…` 和 `E0BB…` 由各自目录加载器拒绝场景身份，两个拒绝均发生在该加载器首个服务请求前。历史模型字段冲突及工作流触发表差异仍是服务方核验线索，本轮已核路由和加载器控制路径。
- **2026-11-29 第 06 包字典两入口与正式字段对账。** D99 当前人授权的同路径两节点均保留，分别调用页面实际 `LowcodeDictionary.loadCatalog`。主场景 `EDB0…` 正式目录首屏 20／371，主键 `rowid`。备用场景 `CB52…` 在正式装配阶段停止。逐场景读同名正式 `Base_AppSystemList`，主场景 23 个字段无重名，备用场景 41 个字段中仅 `isWeChat` 有两条不同正式字段 ID，归并核对项中只有 `description` 不同。当前装配拒绝这两个相同规范字段名的不同正式声明。由模型责任方确认字段归属及引用后校准备用场景正式元数据，再按备用节点独立重开；保持原 URL 和正式身份。74 次 GetData，只读，未改模型或字典记录。证据 `artifacts/d99-dictionary-catalog-contract/evidence.json`。
- **2026-11-29 第 09／10 包备用目录的宿主与正式模型联核。** 同一 D99 测试人对逻辑视图、数据工作流各有两个正式同路径节点，两个主入口经页面生产装配函数均成功。两个备用入口均在固定主场景校验处停止，目录读取为零。经独立正式元数据 DataView 读取已授权备用场景，逻辑视图 `BBA4…` 的目录、人员、应用三模型可见，其中 `Base_AppSystemList` 仍有两条同规范名 `isWeChat`；数据工作流 `E0BB…` 的定义、字段和状态模型可见，按当前主入口使用的正式名称精确查 `_base_dbInfo`、`_Base_TblList`，两者均返回原类型的模型不存在。须先校准逻辑视图备用模型字段，并明确工作流备用触发目录的正式来源与范围，再让宿主按实际节点装配。两轮合计 97 次 GetData，未绕开备用宿主查询业务目录、未改模型或其他实服数据。证据 `artifacts/d99-alternate-catalog-contract/evidence.json` 和同目录 `workflow-key-evidence.json`。
- **三个备用场景的正式来源**。以当前授权节点定位 `CB52…`、`BBA4…`、`E0BB…`，通过 FileResource 与工作场景加载器独立读取。三者均缺独立 Dataset Plan 和工作 `pagedata.json`。当前授权下分别读到 4、4、5 个正式模型。逻辑视图包含 `Base_DataView_Params`，数据工作流包含 `Base_TblField`，未读到主入口编辑触发表所用的 `_base_dbInfo` 与 `_Base_TblList`。需要服务和数据空间责任方确认备用入口的配置来源及编辑合同，授权导航只证明可访问入口。实服本轮只读。
- **字典与逻辑视图的独立字段冲突**。对 `CB52…` 和 `BBA4…` 分别按空间和模型名正式查询完整字段，两个 `Base_AppSystemList` 各有 41 个字段、两个不同正式键的 `isWeChat`。本次两组重复字段都为 `int`、非输出、非主键，核对的模型字段属性中描述有差异。调用当前正式字段解析器，两处均明确拒绝。解除逻辑视图目录的固定场景检查后，该空间仍需通过模型定义校验。字段引用、既有显示语义及写入权限待数据空间责任方核定。
- **已登记的字段引用预检**。设计器元数据视图完成字典空间 117 条、逻辑视图空间 108 条字段记录读取，两空间均回读零条模型关系。以原正式键对四条重名记录执行现有纯引用检查，均通过当前空间可读定义的检查。跨应用引用、历史发布或缺失场景配置中的消费仍需另核，字段维护尚未开始。
- **正式场景与后续边界**。报表 `FB291…` 和 `1B43…` 各有 6 个同名模型，按原 `Base_DataModel` 正式键逐一核对，同名记录的模型 ID 均不同。`FB291…` 工作场景可装配，`1B43…` 工作 `pagedata.json` 与独立 Plan 均缺。流程 `23D8…` 可读 4 个正式模型登记，工作 `pagedata.json` 缺失。需要分别确认两条异场景入口的业务用途与正式配置来源，再在共享宿主查询前验证当前节点与主场景的对应关系，兼顾明确声明的伴随场景。该独立平台变更尚待批准。
- **2026-11-29 第 15／16 包备用入口的正式文件和输出字段对账。** D99 当前授权菜单中报表和流程模型均各有一个主入口及一个备用入口。按原节点场景 `1B43…`、`23D8…` 分别经正式场景文件 owner 及 Plan FileResource 读，四份文件均明确缺失。按各自备用空间精确查询报表头／版本、流程模型／人员四个正式模型；主入口当前定义使用的列表及版本正式字段，在四个备用模型中均有相同名称且标记为输出，前三个模型主键为 `rowid`，流程人员模型的正式主键为 `ID`。该证据验证可查询的元数据及文件断点，页面目录、版本联动、编辑和伙伴空间仍待原备用场景合同。部署责任方确认同路径备用入口业务用途，再以各自正式模型 ID 登记场景文件及下游绑定。44 次 GetData、4 次文件读取，未操作备用业务记录或实服写入。证据 `artifacts/d99-report-flow-alternate-contract/evidence.json`。
- **第 15 包，目录到启用版本的实服读取**。在 `FB291…` 使用正式目录三文件和实际场景装配、物化，目录首屏 10 条、服务总数 30 条。抽查当前应用的 3 个报表，`Base_Report@byReport` 分别返回完整版本集且仅有一个启用版，报表头指针、版本所属报表和版本的数据空间引用一致。抽一条在独立 PageRuntime 中按同一正式键重新读取，头、版本及空间指针一致。三个样本的数据空间引用从当前 `Base_DataSet@picker` 精确查询均未返回可读目标，需核目标是否存在以及当前执行域的可读范围。本次无保存请求。
- **模板、设计与导出**。正式报表设计节点 `DEB19A7882B6B91C816FBA700641AB2C` 仍隐藏、无导航目标，正式登记可读到 6 个模型，独立 Plan 未见。当前授权菜单无设计器及查看器入口，正式文件资源登记尚无报表模板 owner。接口索引中 `/api/File/report/export` 有控制器候选，当前尚缺对应部署、请求与授权、模板定位及导出产物合同。需取得版本原模板定位、引擎运行资源、授权预览与导出回执，再验模板字节、重新打开及真实数据结果。此次不计模板或导出的实服通过。
- **工程回归**。类型检查与 Lint 通过，现有报表、流程模型和动态路由测试 6 文件 94 项通过。异主场景串读由上述隔离宿主和实服授权组合另证，源码修复及正式浏览器回归待实施。

<a id="system-page-companion-scenario-20261125"></a>

### 2026-11-25 系统页与伴随页主场景的装配边界

- **流程待办有明确的双身份。** 登记声明工作台场景 `A5BAD…` 和流程监控 `identityHost`。`getSystemPageIdentityCompanions()` 当前只传两个路径，动态路由使用匹配的宿主节点生成 owner，故路由 `blueprintScenarioId` 取监控 `E328…`。待办实际使用 `A5BAD…`。现有挂载用例直接提供监控节点和监控场景，随后通过现行装配读取工作台。这是明确的伴随页调用，直接比较路由场景与 DataSet 主场景会误拦。办理和运行详情既保留监控身份，也保留已声明的设计和工作台伙伴。 [伴随登记](../../../config/navigation/vue-pages.json#L488) [登记投影](../../../src/registries/vue-page-registry.ts#L169) [路由 owner](../../../packages/spark-app/src/router/dynamic.ts#L521) [实际待办](../../../src/views/features/workflow/flow-workbench/model/use-flow-workbench-todo.ts#L25)
- **共享装配修复后仍要核业务绑定。** 报表规则的列表、筛选、版本、模型选择和编辑均显式绑定 `FB291…`。流程模型的列表和用户目录使用 `87F0…`，设计另用 `6E462…`。仅把装配参数替换为蓝图场景，不能让备用场景承接旧规则和动作。现有报表测试模拟 `useFeaturePageRuntime`，流程模型合同测试只查源码字符串，后续回归须用真实路由选择、真实共享宿主及原组件入口。 [报表规则](../../../src/views/features/integration/report/ui/tool/rule.json) [流程模型页](../../../src/views/features/workflow/flow-model/ui/flow-model-list-page.vue#L49) [共享宿主](../../../src/views/features/shared/runtime/use-feature-page-runtime.ts#L58)
- **登记覆盖与待核边界。** 当前核对 22 个直接使用共享宿主的 Vue 登记组件，另追溯到流程待办 composable 与移动包装。应用授权申请从“我的申请”继承导航，并声明同主场景和两伙伴。移动待办和业务流程详情的隐藏登记未声明独立场景或 `identityHost`，是否存在获授权的正式节点和主场景须用导航回执核实。业务详情的挂载夹具手工提供了监控场景。这一事实不能外推到部署。 [应用授权申请](../../../src/views/features/application/enterprise-app-auth-application/ui/apply-app-auth-page.vue#L21) [业务流程详情挂载夹具](../../../tests/runtime/page/structured-config/workflow/flow-run-detail/bus-flow-detail-page-mount.test.ts)
- **后续范围。** 本次只核对现行源码、登记和测试覆盖。方案第一阶段先在查询前对账，区分宿主、实际主场景及伙伴。第二阶段取得各备用入口正式配置和下游合同后再接通。 实施草案 `plan-system-page-scenario-identity.md`
- **真实路由链的隔离候选。** 通过实际动态路由和系统页实例装配共享宿主，原源码在场景缺失、场景不符或伴随声明不符时仍发出固定主场景的读取；URL 的 `scenarioId` 参加了缺场景对照。流程待办的独立场景原先也未由登记投影。候选分别保留宿主蓝图场景和伴随主场景，在装配前核对，不符时零场景读取，正常入口保持就绪。6 项定向对照通过。扩大回归发现四个待办用例手工提供了仅有宿主场景的路由。替换为实际登记、动态路由和真实待办组件后，10 文件 147 项通过，覆盖四个待办标签、企业授权、流程运行及其他原生页。候选仍在隔离状态。 首阶段范围 `plan-system-page-scenario-identity.md`
- **两项导航候选联合对照。** 与父页面可路由候选合并后，岗位管理忙碌时切换应用会提前释放原实例。扩大修订使原实例在待处理期间留存，撤销旧就绪和页面运行注入，原代次的迟到结果无法恢复旧显示。禁止自动装配新目标，明确重开才释放老实例并重新核当前导航。更新候选的 8 个文件、184 项通过，仍为隔离源码。 [岗位管理回归](../../../tests/runtime/organization/job-management/job-management-page.test.ts#L267) 场景身份计划 `plan-system-page-scenario-identity.md`
- **2026-11-26 原生入口的正式视图身份。** 主视图、同场景候选、组件和应用授权原行操作复用当前 PageRuntime 的 `scenarioId@modelName@viewId`。隔离将申请、审核及候选声明改用独立表键，正式模型和原输入保持一致。改前首次查询找不到主视图，共同入口修订后审核行仍因动作按内部键读取不可用。两个消费入口统一后，申请页取到原查询、显示字典并取消同一正式行，审核页取得命名企业候选、提交原待审行并刷新。 [原生宿主](../../../src/views/features/shared/runtime/use-feature-page-runtime.ts) [应用授权回归](../../../tests/runtime/application/enterprise-app-auth/enterprise-app-auth-pages.test.ts)
- **应用管理及入驻管理的正式视图身份。** 将两份正式场景夹具的表键与模型名分离后，应用编辑按钮消失，入驻管理在命令装配阶段报企业模型身份不符。列表、具名配置和候选改用当前运行实例的完整视图键，应用业务模型按同一场景的正式模型解析表单和依附视图。初始化命令装配核模型名的唯一性和正式模型 ID，并验证回读来自同一企业表。隔离重跑证明应用与负责人原行的提交，选中企业和对应应用候选各按原条件读取，初始化命令在同表读取、回执未知和后续按键回读规则继续通过。 [应用管理回归](../../../tests/runtime/application/application-manager/application-manager-page.test.ts) [入驻管理回归](../../../tests/runtime/application/enterprise-regist-manager/enterprise-regist-manager-page.test.ts) [初始化命令](../../../src/platform-adapters/api/platform/resources/system/tests/enterprise-initialization.test.ts)
- **完整视图键固定版验收。** 5 文件、143 项正式消费者定向通过，含配置场景、岗位管理、报表、接口提供方和应用授权页面。根 `verify` 及全量 772 文件、12,662 项通过，123 份输入指纹一致。隔离生产构建核原生宿主分片及 ClassModel 摘要。提交 `a4608bfd9`。第 14 包页的正式来源登记、部署及业务验收继续保留。
- **应用管理和入驻管理固定版验收。** 根 `verify` 及 `pnpm run test:run --maxWorkers=6 --silent --reporter=dot` 均退出 0，773 文件、12,664 项通过，测试耗时 687.49 秒，124 份工程输入指纹一致。隔离 Vite 生产构建生成两页分片，ClassModel 清单与相关页面文件摘要对应。主仓代码及用例提交 `26f1a5407`。第 02、03 包的实服授权、正式回执、按键回读及独立业务消费仍保留在完整验收中。 [度量](../../ai-code-metrics.md#2026-11-26-应用管理和入驻管理正式视图身份)
- **联合接口、路由和消费者写入主仓。** 父页节点保留自身正式路由与独立已授权子节点，原生伴随页解析实际场景。岗位管理按实际身份逐项比较并保留待处理实例。扩大到文件管理发现原夹具使用节点 ID 作为文件场景 ID，实际页面登记和动态路由生效后，原下载、删除与精确回读 8 项通过。最终相关 28 文件、517 项通过，`spark-app` 包级 13 文件、83 项及包类型和根类型通过，目标 ESLint、架构门禁和差异检查通过。实际部署授权及备用节点仍由原计划验收。 父页路由 `plan-application-navigation-scope-recovery.md` [文件管理消费者](../../../tests/runtime/page/semi-structured/file-data-resource.test.ts#L166)
- **现行登记的覆盖边界。** 按登记的 `source` 与共享宿主直接使用点对上 21 条登记，其中 19 条显式声明 `dataSpaceId`。企业授权申请有原 `identityHost`，业务流程详情既无独立声明也无伴随登记。流程待办桌面包装另经 composable 消费独立场景，移动待办的正式蓝图节点及场景仍按实际授权导航核验。 [登记](../../../config/navigation/vue-pages.json)

- **伴随页精确候选复验。** 隔离组装漏带文件级 `scenarioBoundary` 夹具声明，使准入五例在设置模拟时即失败。对照主仓补齐该段，五例和流程待办、业务详情、岗位、文件管理、登记与身份实例回归共八套 132 项通过。补 `SystemPageIdentityOwner` 与输入的伴随场景合同说明，正式生成后与父子菜单基线的 9,152 条 ClassModel 缺口身份一致。ClassModel 导引、静态构建和发布清单字节核对通过。14 文件候选 `7f0a9aaf5fb26832f6ce1adf9f473849f39c9aeb` 已提取，等待同一主仓全仓回归。真实移动待办、业务详情及 D99 备用场景仍按正式授权和服务配置核验。

<a id="d99-pdf-inspection-20261125"></a>

### 2026-11-25 D99 第 13 包 PDF 规则、执行准备与原任务核验

- **规则读取与下游消费**。授权会话进入 D99，沿正式 `PDF 识别` 导航确认 `A2D63AB2AAEF156E7727094A23AEA433`。使用页面自身 `LowcodePdfInspect.loadCatalog` 装配规则目录、上传、初始化、历史、限制、结果与恢复共七张表。目录按原测试规则 `SPARK_PDF_SMOKE_20261118_2352` 精确查询，服务报告一条、实际一条；读取证明通过。以该次正式主键开独立设计实例，`definition` 与 `executionRule` 各查询一条同键记录，规则 JSON 字节与首次打开一致，执行规则检查通过。现行规则版本为 `1.0`，含一项 `TEXT_COMPARE`。此次覆盖既有规则回读和执行准备读取。
- **服务执行前置与历史**。同一应用作用域的 `PdfInspectionLimits` 实服返回协议 `2.0`、最多 20 个文件、单文件 50 MiB、总文件 200 MiB。`PdfInspectionHistory` 以页大小 20 查询首屏，正式响应总数为零。当前工作区和可访问会话未取得原 `requestId`，因此原任务是否接纳、终态、文件与逐条规则证据仍未知。后续按原拥有者及原请求号查询 `PdfInspectionRecovery`，需要核对任务身份、状态、进度和结果。实服本轮未派发上传或初始化，也未访问恢复查询。 [PDF 资源适配](../../../src/platform-adapters/resources/semi-structured/pdf-inspect/runtime-bindings.ts)
- **当前工程回归**。根类型检查、Lint 及 PDF 定向 8 文件 67 项通过，覆盖标准页面挂载、场景资源、上传证明、初始化回执和原请求恢复。丢回执后同一请求回查、恢复未命中保持未知及初始化一次派发由夹具验证。原任务的实服终态待查。

- **2026-11-27 恢复合同复核。** 台账后续的 D99 冷启动记录已保留原请求号，原页面重开仍为未核定。当前部署 OpenAPI 3.1.0 文档返回 HTTP 200，共 352 个路径，未登记 PDF 检查这一组操作。此结果只证明当前公开文档未证实恢复合同。原请求继续待原拥有者、原执行域及只读查询核验。此次实际请求只读 OpenAPI，未调用恢复、上传或初始化。
- **2026-11-27 原请求实服返回 404。** 复用已授权测试身份，核 D99 执行域、正式蓝图及该人授权导航。在新 `NativePageRuntimeSession` 由页面的 `LowcodePdfInspect.loadCatalog` 装配正式场景，经 `recoverPdfInspectionTask` 和 `PdfInspectionRecovery` 只发一次原请求读取。传输 HTTP 200，业务码 404，无结果或任务键。未派发上传、初始化或其他业务写入。参考实现将查无任务与无权读取映射到同一个 404，现有实服证据只确认当次未能读取结果。原初始化是否接纳及终态仍未知。服务责任方需在原提交人、租户、应用和请求号下核对入账及任务关联，提供同一请求的权威终态。有任务键后再核逐条结果、独立重开和下游消费。

<a id="pdf-history-result-proof-20261125"></a>

#### PDF 历史页、任务状态与原请求的隔离对照

- **公共字段问题在现有 PDF 入口的实际边界。** 从正式 PDF 规则目录打开“核验历史”，保留实际场景装配、只读 DataView 和 `PdfInspectionApi`，只替换 HTTP 回执。当前只声明任务、请求、规则、状态四列。响应里的其他字段不会进入 DataView。给历史视图设置 `fieldProjection` 时，PDF 查询适配在 HTTP 前明确拒绝不支持的参数。显式 `queryConfig.fields` 的对照正常收窄，状态字段不会进入结果。此前通用分页适配的字段投影缺口仍成立，本轮未在当前 PDF 四列入口复现多字段接纳。 [PDF 只读适配](../../../src/platform-adapters/api/platform/resources/semi-structured/pdf-inspect/readonly-resources.ts#L11) [现有四列](../../../config/pages/semi-structured/pdf-inspect-catalog/pagedata.json#L47) [公共分页反例](#d99-added-entry-query-contract-20261125)
- **分页证明不足。** 三组均取第 2 页、页大小 20，均返回一条有原任务键的记录。总数 21 是正常末页。总数 1 时请求页已超出范围却仍接纳该记录。总数 65 时，处于有效范围的页面返回一条，仍按普通页呈现。客户端只核回显页码、页大小、原键不重和行数不大于总数。参考 `e1eccc1b` 的 `InspectionJobStore.java:100` 分两次读取 COUNT 和有稳定排序的 LIMIT/OFFSET 行。提交前应核实际部署的一致性合同，对计数无法对账保留刷新或结果未核定状态。 [历史回执校验](../../../src/platform-adapters/api/platform/resources/semi-structured/pdf-inspect/task-api.ts#L63)
- **任务完成和明细证据不一致。** 由原历史行按任务键打开结果，实际页面复核同次历史查询及原请求键。两份文件、已处理数 2、两个不同文件键的对照正常。三个异常夹具同样通过：`COMPLETED` 却只处理 1/2，已处理 2/2 却只有一个文件明细，或两项明细共用同一文件键。三组都进入同一“文件与规则核验明细”界面。参考 `InspectionJobStore.java:77–97` 从同一读取生成任务状态、文件计数和返回项数。适配验收应核协议、状态对应的进度、文件身份与证据完整度。失败或正在处理时，按部署状态合同保留可读的部分证据。 [协议解析](../../../src/platform-adapters/api/platform/resources/semi-structured/pdf-inspect/task-api.ts#L26) [历史详情消费](../../../src/views/features/data-platform/semi-structured/pdf-inspect/ui/pdf-inspect-list-page.vue#L197)
- **一个请求键对应两个任务的隔离对照。** 同一历史页模拟返回不同任务键共用一个原请求键，两条都能打开详情。释放原 DataSet，以同一请求恢复链接新建独立页面，实际恢复视图返回其中一个任务。参考存储以租户和应用范围、当前人员及请求键定位，参考迁移 SQL 的 `uq_file_inspect_request` 也约束这三个字段；部署约束仍需核对。历史、详情与恢复应验证同一范围内的双向身份映射。该夹具只复核消费者遇到矛盾回执时的现状。 [回执身份](../../../src/platform-adapters/api/platform/resources/semi-structured/pdf-inspect/task-api.ts#L53) [独立恢复入口](../../../src/views/features/data-platform/semi-structured/pdf-inspect/ui/pdf-inspect-list-page.vue#L224)
- **验收状态。** 10 项隔离探针通过，PDF 页面及资源既有 6 文件 52 项、主仓类型、定向 ESLint 和页面配置门禁通过。所有测试只挂载生产消费者与内存传输，未实际上传、初始化或读取正式任务。修订应由 PDF 回执适配层核证据，再由页面表现未核定原因。实服原请求、请求和任务映射、原文件与逐条核验结论继续按第 13 包验收。
- **2026-11-26 回执一致性实施。** 在原 `PdfInspectionApi` 补齐历史页、结果、恢复三入口的证据检查。服务总数与本页行数矛盾时拒绝采用该页并允许重查。有效末页及合法越页空结果照原分页消费。同一页的任务键与请求键分别唯一。结果和恢复均核文件明细与已处理数，完成态要求达到总数，文件键须可定位且唯一。正在处理、失败和取消可返回一致的部分明细，ZIP 文件条目继续使用服务返回的条目键。7 个反例改前失败，加入正式只读视图同页重查及实际 PDF 页面后 6 文件、65 项通过，目标 ESLint 通过。本次没有上传、初始化、重发或读取实服任务。跨页、跨独立会话的原请求与原任务映射继续按正式服务合同验证。 [回执适配](../../../src/platform-adapters/api/platform/resources/semi-structured/pdf-inspect/task-api.ts) [分页回归](../../../src/platform-adapters/api/platform/resources/semi-structured/pdf-inspect/readonly-resources.test.ts)

- <a id="aw08-pdf-original-read-generation-20261130"></a>**2026-11-30 · 第 13 包 PDF 原任务查询归属。** 主仓 `3be58c362` 与实际远端 `b2f50fc98` 的历史详情、冷恢复及现有挂载回归内容一致，主仓类型退出 0。挂载实际规则目录，从历史详情按原任务键读取，另从恢复链接冷开按原请求键读取。两路各令第一笔读取挂起、同键后继读取先接纳完整结果，再令第一笔回包为 404。现行两路都展示后继查询的文件与规则明细。冷恢复还清除本地原请求待核定位。当前 `DataView` 保持了后继请求的结果，首处偏离在两个消费入口用 `refresh()` 后直接取当前行，未核本次请求归属。两组皆无上传、初始化或业务写入。

- **进程内候选。** 两路分别沿原 `PdfInspectionResult` 和 `PdfInspectionRecovery` 消费现有 `requestRefresh({defer:false})`。只在本次返回 `read` 后接纳原行。原调用失效时不显示明细、不清除待核定位、不自动追加查询。随后用户明确按同一原键再查一次，展示本次的文件证据，恢复定位才结算。相关页面及任务资源 6 套、69 项通过。两路消费者及既有挂载回归作为同一 AW-08 补充范围审定，保留原请求与原任务键复核、404 待核、独立会话和零重发。本轮只更新台账。 [历史详情入口](../../../src/views/features/data-platform/semi-structured/pdf-inspect/ui/pdf-inspect-list-page.vue) [冷恢复读取](../../../src/platform-adapters/resources/semi-structured/pdf-inspect/init-command.ts) [实际挂载](../../../tests/runtime/page/semi-structured/pdf-inspect-formal-editor.test.ts)

<a id="aw08-pdf-execution-preparation-20261130"></a>

**2026-11-30 · AW-08 PDF 执行准备及原任务读取归属。** 沿现有规则目录四文件挂载，实际点击核验准备。分别用同键后继读取替换 `executionRule` 和 `PdfInspectionLimits` 的首笔读取，再令首笔返回 404。两处都提前开放了服务限制及文件选择，原规则失效时还调用限制读取。视图预先已有原查询在途的两组也各多派发一次目标读取。执行准备四项改前失败。首次失效处是 `refresh()` 返回后才从视图当前行取证。规则和限制的原守卫仍可正确复核已捕获的证明。上传及初始化视图的准备查询只读原命令本地结果。历史详情和独立冷恢复再以同一反例复现两项误展示，冷恢复同时清除原待核定位。所用正式源为原规则模型和 PDF 限制、结果、恢复资源，端点和请求键均保持现行合同。 [场景声明](../../../config/pages/semi-structured/pdf-inspect-catalog/pagedata.json) [既有原任务证据](#aw08-pdf-original-read-generation-20261130)

**合版候选与接续。** 四个消费点复用各自原 DataView 的即时刷新，只在本次状态为 `read` 时接纳结果。失效或等待中的执行准备均没有文件选择入口，也不追加读取或登记延后刷新。显式再点准备后按原规则读一次，显示新的服务限制，选中文件只暂存且可取消。历史详情及冷恢复在本次失效时保留原待核状态，显式按原键再查一次才展示新读到的明细并结算冷恢复定位。六个新增反例改前失败，合版六套 73 项通过。主仓根类型退出 0，现行六套 67 项通过。挂载与资源对照均使用隔离传输，四个工程输入与实际远端 `b2f50fc98` 一致，本轮只更新台账，实服零请求。待确认规则读取适配、目录宿主、冷恢复适配及现有挂载回归的联合实施范围后定版。正式任务的权威接纳、原键跨实例映射和终态继续待服务承接。 [规则读取适配](../../../src/platform-adapters/resources/semi-structured/pdf-inspect/execution-rule.ts) [目录宿主](../../../src/views/features/data-platform/semi-structured/pdf-inspect/ui/pdf-inspect-list-page.vue) [冷恢复适配](../../../src/platform-adapters/resources/semi-structured/pdf-inspect/init-command.ts) [挂载回归](../../../tests/runtime/page/semi-structured/pdf-inspect-formal-editor.test.ts)

- **实服合同。** 当前部署公开 OpenAPI HTTP 200，版本 3.1.0、353 条路径，未登记现行 PDF 核验路由或结果结构。响应 SHA-256 为 `2ee1ff24b8db279eb7735ff8eeefe45a8a3b4fe9133d6800eb54c0fda1bb8f72`。本轮正式环境只读取公开文档。留存的真实原请求回查业务码 404 仍无任务键，无法区分未入账与不可读。服务责任方须按原提交人、租户、应用和原请求键核权威接纳与任务映射，再取获准样本按同一任务键独立重开逐文件和逐规则明细。 [部署公开文档](https://spark.lingmacn.com/api/v3/api-docs) [原请求实服记录](#d99-pdf-inspection-20261125)
- **实际页面及生产入口的隔离对照。** 挂载原 PDF 规则目录、历史视图及结果入口，只替换服务回包。五项覆盖正常任务、任务键错配、完成回执缺文件明细、首屏历史缺行以及通过标准分页进入有矛盾的末页。后两项由页面呈现 DataView 查询错误。生产构建包含经核验的适配分片和原 ClassModel 分片。构建检查完成后清理该次独立产物，保留过程日志、分片摘要及验收记录。 [生产消费者](../../../src/views/features/data-platform/semi-structured/pdf-inspect/ui/pdf-inspect-list-page.vue)
- **首次全量发现恢复夹具与服务回执矛盾。** 根门禁退出 0，根测试 771 文件通过、1 文件失败，12,590 项通过、2 项失败。失败用例把 `finished: 1` 和空文件明细用作成功回执，定向复跑重现。成功夹具改为返回原文件明细，并保留一次前置矛盾回执，验证其维持原请求未核定、保留本地续核记录，随后明细齐全才确认原任务。晚到响应对照使用结构完整的回执，以独立验证当前实例守卫。 [真实装配与续核用例](../../../tests/runtime/page/semi-structured/pdf-execution-resources.test.ts)
- **固定版工程验收。** `pnpm run verify` 和 `pnpm run test:run --maxWorkers=6 --silent --reporter=dot` 均退出 0。最终 PDF 专项 7 文件、75 项，全量 772 文件、12,592 项通过。全量 590.25 秒，116 份工程输入前后 SHA-256 一致。主仓提交 `880ef7425` 包含 PDF 适配、三份回归文件和对应的正式生成索引。此批完成隔离验收，真实文件、服务跨页与跨实例身份、独立重开和下游消费继续由第 13 包验收。 [完整范围](ledger-history-part-10.md#appworks-20-package-acceptance)

<a id="d99-added-entries-20261125"></a>

### 2026-11-25 D99 第 14、18 包增量入口实服复核

- **范围与入口**。当前测试会话在 D99 读取 94 个正式蓝图节点、61 个正式授权节点和 64 个宿主投影节点。按蓝图目标与授权节点 ID 一致核到 6 个增量入口，包含 5 个 `mp-open` 页面和日志查看页。新增发现的渠道概览原 URL 为 `/features/integration/mp-open/ui/channel-overview-page`，正式节点及空间 ID 为 `8A5747D7161397884AEBECBB74A34754`，纳入第 14 包。6 个节点均是正式授权的 `system-page`，主仓 Vue 登记均缺对应路径。隔离 Edge 会话按实际应用作用域逐一访问，6 个均在目标地址呈现 `System Page Mapping Error`。
- **数据空间与文件**。5 个已绑定小程序空间的工作 `pagedata.json` 均报 `SCENARIO_VIEW_FILE_MISSING`。视频号渠道、模板目录、我的小程序、申请管理各自拥有可读的独立 Dataset Plan，经正式装配器对照服务端元模型与字段均成功，按空间分别装配 2、2、6、1 个模型。包括渠道概览在内，正式模型及字段目录共读到 11 条模型与 215 条字段登记。四份 Plan 均无命名视图记录，当前装配只提供各表的 `default`。
- **授权读取与重新装配**。四场景的 11 个默认视图通过当前人 SPARK Data 正式分页读取，每个请求仅取第一页的一行主键字段。10 个视图核到可读、可捕获的正式行键，视频号渠道的 `base_channel_operator_account` 确认为本次成功空结果。虽然 `Base_DataModel.PrimaryKeyFields` 为 null，实际已装配的渠道业务模型键为 `id`，`Base_AppSystemList` 为 `rowid`。另以渠道账号、模板、部署、模板申请各选一个真实授权行，再从原 Plan 独立装配、按原键请求并确认各返回唯一同键行。此证据覆盖读取和精确回读，未执行业务命令、保存或第三方调用。
- **剩余责任**。根据后续找到的参考源码核对六页交互，四个可装配入口逐项确认命名视图、动作授权、回执和下游消费。渠道概览正式空间模型与字段均为零，且无独立 Plan。日志查看页的蓝图 `conid` 为空。接口索引中的控制器候选仍须核当前部署及服务授权。 [六页交互与服务缺口](#d99-added-entry-reference-20261125) [接口索引](../../../backend-api-contracts/lowcode-endpoint-ledger.json)
- **主仓装配复核。** 普通原生系统页经正式 `nodeId` 和主场景核对后，按工作场景读取 `pagedata.json`。通用运行入口只在来件携带发布清单的 Dataset 证明时选用独立 Plan；设计装配可收明确读取的 Plan 原文。本次核到的四份 D99 Plan 各只有默认视图。页面登记、场景来源和各页实际查询视图需要成组承接。单独补 Vue 路径只能通过入口匹配，已证的独立 Plan 不会因此进入原生页面调用。 [原生页调用](../../../src/views/features/shared/runtime/use-feature-page-runtime.ts) [场景来源合同](../../../src/platform-adapters/data-space/lowcode-data-space-runtime.ts)
- <a id="d99-added-entries-current-routing"></a>**六入口当前源码对照。** 以前次正式 D99 节点和场景身份构造隔离导航，用现有 Vue 登记及实际 DynamicRouter 重开。申请、模板目录、视频号、我的小程序均解析为原生页，导航原节点和原场景键一致。概览和日志均进入显式映射错误页，路由对照零场景和工具文件读取。概览已有场景键，等待正式模型及 Plan；日志已有授权导航节点，蓝图场景键为空，搜索、链路和队列各自的资源、命名视图和个人授权仍待承接。四个已接入口的工作 Plan 和独立初读另有 19 项隔离回归通过。本次未访问实服，正式导航证据仍以原只读探针为准。 [当前路由对照](../../../artifacts/d99-incremental-entry-routing/routing.test.ts) [正式日志入口证据](../../../artifacts/d99-log-entry-contract/evidence.json) [工作 Plan 接入](../../../src/platform-adapters/data-space/lowcode-data-space-runtime.ts)
- **2026-11-26 收敛已登记独立 Plan 的读取链。** 现行带 Plan 证明的发布装配改用同一 FileResource DataView，读取目录和文件名沿既有合同。每次冷读核当前作用域、正式场景、SHA-256 和 `contentHash`。权限拒绝、文件缺失、内容或摘要不符、换会话迟到均停止模型装配。原生页面仍需正式场景源登记及实际视图定义。D99 正式入口和动作继续按原范围验收，本次使用隔离夹具。 [发布装配](../../../src/platform-adapters/data-space/lowcode-data-space-runtime.ts) [原文件 DataView](../../../src/platform-adapters/data-space/runtime-data-set-plan-file.ts) [运行入口回归](../../../tests/runtime/auth-nav/data-space/lowcode-runtime-scenario-loader.test.ts)
- **运行 Plan 固定版验收。** 发布及运行消费者定向 5 文件、197 项通过，加入迟到范围对照后加载器 45 项通过。根 `verify` 与全量 772 文件、12,614 项通过，121 份工程输入指纹一致。生产分片及 ClassModel 散列核对完成，主仓提交 `5a4b452d9`。既有独立 Plan 工作文件仍按原目录读取，发布版不可变保存及 D99 原生入口未在本批验收。

<a id="catalog-scenario-source-identity-20261126"></a>

**目录场景来源归属。** 无应用目录的装配分支先于共用来源校验，四组隔离来件分别携带预览来源、发布 pagedata、发布 Dataset Plan 和其他场景身份，改前均进入目录身份读取。现将来源校验放在共同入口，目录只接纳仓内设计来源。四组在读取当前目录作用域、场景文件和模型前拒绝。正常目录、应用发布、场景加载及页签重开联合 7 文件、177 项通过，页面设计 16 文件、415 项，ClassModel 门禁 50 项通过。隔离生产编译核到新增来源裁决。已有目录会话代次改动留在原工作区。第 14、18 包新增入口的正式来源及各自实服权限继续单独核验。 [装配入口](../../../src/platform-adapters/data-space/lowcode-data-space-runtime.ts) [定向回归](../../../tests/runtime/auth-nav/data-space/lowcode-runtime-scenario-loader.test.ts)

**固定版工程验收。** 根 `verify` 和 `pnpm run test:run --maxWorkers=6 --silent --reporter=dot` 退出 0，774 文件、12,705 项，测试 591.29 秒，4,349 份工程输入指纹一致。装配入口源检查及回归两文件提交 `775aa0044`。 [度量](../../ai-code-metrics.md#2026-11-26-目录场景来源归属)

<a id="native-page-initial-query-20261126"></a>

**原生页首次查询就绪。** 用真实岗位页、正式场景装配和标准渲染器挂载。隔离配置分别让岗位主视图及机构选项因真实级联未准备而未派发请求，DataView 处于 Failed，但没有错误对象。旧共享宿主发布了运行实例及表格，界面可以误作空结果。修订检查同次所有必需命名视图的请求状态，保留已有错误，未完成时显示准确模型与视图、释放该实例。两例独立重试均获得成功空查询并重新挂载，证明空结果仍是可用结果。数据恢复回归的主视图改用已有查询执行器模拟成功空回执。 [共享宿主](../../../src/views/features/shared/runtime/use-feature-page-runtime.ts) [岗位挂载](../../../tests/runtime/organization/job-management/job-management-page.test.ts) [数据恢复回归](../../../tests/runtime/application/data-recovery/data-recovery-page.test.ts)

**固定版工程验收。** 岗位页 14 项，原生页实际消费者 8 文件、144 项。目标 ESLint、正式 ClassModel 刷新及隔离生产构建通过。根 `verify` 与全仓 775 文件、12,734 项均退出 0，测试 694.98 秒，4,352 份输入指纹一致。主仓提交 `f9c4aa9a9` 仅含共享宿主和两份测试，保留既有伴随场景及实例续办修订。本轮只做隔离验证。 [度量](../../ai-code-metrics.md#2026-11-26-原生页首次查询就绪)

<a id="d99-added-entry-reference-20261125"></a>

### 2026-11-25 第 14、18 包新增六入口的参考源码与承接合同

在 `E:/r/sparkproject` 的本地 `origin/master` 引用 `ad5b5f3b452a77eea302d356455cd558adac532e` 找到六个页面及其调用实现。`c1b5ade56851b94a684990915602a6207c519cf1` 至该引用间，所核小程序、日志页面目录与渠道 API 目录没有文件差异。固定 20 包基线继续使用 `1147b00ee`。本条比对使用 Git 文件与既有 D99 实服记录，当前部署前端版本仍待部署方确认。 [D99 正式入口与读取证据](#d99-added-entries-20261125)

| 正式入口 | 参考行为 | D99 按责任层承接的条件 |
| --- | --- | --- |
| 渠道概览 `channel-overview-page` | 查询账号概览，按渠道及开通、授权、部署阶段呈现，提供适用的启用、重新授权、审核查询和体验码入口。参考调用 `mp-open.accounts` 的 `overview`，不可用时注明阶段判断不可用，展示账号列表 | 正式空间无模型与 Plan。服务方先确认账号概览资源、当前人范围、阶段与动作字段以及成功空结果，动作按账号和部署正式键分别确认。概览阶段采用正式结果，保留失败与账号为空的区别 |
| 视频号渠道 `channels-page` | 查询运营者、渠道账号，维护运营者信息，申请授权地址，选择小程序并查看挂载指引和发起关联 | 两模型有读取证据，其中运营者为成功空结果。用正式视图区分运营者、渠道账号与可挂载小程序，核渠道账号与小程序身份、关联条件、命令回执，独立重开同一关联 |
| 模板目录 `catalog-page` | 按微信、抖音查询目录，分别同步模板，编辑名称和说明，控制上架与启用 | 两模型有读取证据。核提供方范围、字段读写及同步动作许可，按模板键回读。供“我的小程序”申请使用的可选模板视图单独验证，含下架后的重新查询 |
| 我的小程序 `my-miniapp-page` | 授权账号，选择模板申请，查询申请、部署及业务应用绑定，管理体验码、提审、审核、发布、域名和启停 | 六模型有读取证据。按正式账号键组织各子视图，核运行绑定、外部服务的状态及命令回执。微信、抖音分别验证支持项，刷新审核状态按其真实副作用判定。申请、部署与最终运行消费独立重开核验 |
| 申请管理 `application-page` | 查询申请并查看详情，对待审记录通过或驳回，驳回须填原因 | 一模型有读取证据。用原申请键贯通申请方和审核方，服务端核当前状态及决定条件，逐项返回结果。申请方用独立会话同键读到决定及其有权读取的说明 |
| 日志查看 `log-viewer-page` | 按级别、类型、服务、企业、URI、TraceId、时间及关键词分页检索，可查详情、链路和队列健康。参考页面只算当前页错误、慢请求与链路数，未见导出交互 | 蓝图 `conid` 为空。须取得正式场景及日志查询、链路查询和队列资源身份，验当前人的执行范围、字段脱敏、服务端筛选分页及 TraceId 回查。导出的正式产物与授权合同继续待核 |

- **参考路径与迁移约束**。小程序页面位于 `packages/ui/domain/metadata/src/features/integration/mp-open/ui/`，页面调用见同域 `application/` 及 `packages/data/metadata/src/api/ChannelManager/`。日志页面位于 `packages/ui/domain/metadata/src/features/system/log-viewer/ui/`，参考 API 位于 `packages/data/metadata/src/api/SystemSupportManager/LogViewer.ts`。参考页面使用的能力布尔值、页面侧请求与范围构造仅作为行为线索。承接时由 DataTable 配置资源与动作，DataView 消费当前人的正式查询及动作权限。参考日志的搜索、链路与队列健康分别调用相应资源，需分别核授权，不能由入口或日志写入能力推出读取权限。 [端点源码索引](../../../backend-api-contracts/lowcode-endpoint-ledger.json)

- **第 18 包日志当前部署登记。** 当前网关 `/api/v3/api-docs` HTTP 200，摘要与报表取证一致。文档分别登记 `POST /api/logs/search`、`GET /api/logs/trace/{traceId}`、`GET /admin/log-queue/metrics`，也登记历史 `POST /api/logs/query`。参考前端 `ad5b5f3b` 的首三个资源分别命名 `spark.log-search`、`spark.log-trace`、`spark.log-queue-metrics`，当前 Vue 入口仍缺登记，蓝图 `conid` 为空，正式 DataTable 和 DataView 的归属仍待明确。`e1eccc1b56` 的参考服务在检索与链路入口按当前认证人校验并限制子租户查询，链路实现固定取第一页最多 1,000 条，后续验收要比对总数再判断是否完整。队列指标只描述当前进程，须单独取当前人的许可及范围。此次只读公开接口文档，无日志记录、正文或指标读取，无业务写入。服务上线登记证据和对当前人的功能授权分别记录。 [日志端点](../../../backend-api-contracts/lowcode-endpoint-ledger.json#L3924) [队列端点](../../../backend-api-contracts/lowcode-endpoint-ledger.json#L13)
- **第 18 包 2026-11-27 部署合同复核。** OpenAPI 3.1.0 再次确认三个独立操作。概览检索的请求声明精确 `traceId`、`requestId`，支持时间范围、排序和 `pageParam`，并列出 `ent`、`appId` 等筛选字段。链路只声明路径 `traceId`，队列指标无请求体。筛选参数不能授予租户或应用访问。主仓仍缺该日志节点的正式场景及三个资源的 owner 与命名视图，需由空间或服务责任方按原 D99 节点补齐。此次只读部署文档，未读取业务日志或队列指标。
- **交付先后**。四个已装配空间先对照逐页查询输入、正式模型和视图消费者，形成可审阅的页面承接方案；按原 URL 在各自 `src/views/features/` 路径落地。概览和日志分别停在服务合同边界。由隔离验证覆盖授权缺失、空与错、换域迟到响应、原键和适用的回执恢复，正式命令另取获准对象，逐页验证真实挂载与消费。本轮仅核对源码、索引和已有证据，未执行业务写入或补跑用例。

<a id="d99-added-entry-query-contract-20261125"></a>

#### 六入口的查询语义、分页与字段边界补核

- **2026-11-29 第 18 包日志入口的授权、蓝图与部署合同联核。** 当前 D99 授权导航命中唯一原路径节点 `8F8F…`，未投影场景或工具。经正式蓝图 `savedProjectNodes` DataView 完整读得 94 条同项目记录，按原节点键命中唯一记录。原 URL 一致，`conid` 可读且实际为空，能排除场景绑定因字段不可读而遗漏。正式网关 OpenAPI 3.1.0 当前仍登记三项独立读合同：检索输入 `LogQueryParam`，检索和 TraceId 链路均输出 `PageResultLogDocument`，队列输出 `LogQueueMetrics`。三项各仅声明 200 响应，无操作级安全条目，继承文档全局安全声明，当前人三项独立业务读取许可未由文档证明。本轮只读正式导航、蓝图和接口文档，登录一次，39 次 GetData；日志内容、TraceId 业务请求、队列指标请求及业务写入均为零。部署责任方需登记该节点的正式场景、三种资源的当前人许可及字段范围，然后沿同节点独立重开。证据在 `artifacts/d99-log-entry-contract/evidence.json`。

**小程序五入口。** 申请管理、模板目录、视频号渠道和我的小程序已接入主仓正式登记，并有各自的 D99 实服只读证据。视频号专用账号仍待授权成功，渠道概览待正式阶段投影。以 `ad5b5f3b` 的参考前端源码、`e1eccc1b` 的参考服务源码和本台账已有 D99 样本分别界定下列承接范围。两份源码都需要部署端核对版本和当前人授权。

| 入口 | 已核参考查询与验收项 |
| --- | --- |
| 视频号渠道 | 运营者正式模型 `base_channel_operator_account` 按名称、绑定模式和状态分页。渠道账号和挂载指引从独立服务结果读取。候选按正式渠道账号、提供方及被挂载小程序归属对账，空运营者行集与未授权动作分别呈现。 |
| 模板目录 | `base_channel_miniapp_template` 按提供方、名称、上架和启用字段分页。目录维护行与可用于安装的候选各有命名视图。候选把上架和启用送入服务查询，切提供方后不消费旧结果。 |
| 我的小程序 | 参考从 `base_enterprise_channel_account` 查账号，从 `base_channel_miniapp_template_application` 和 `base_channel_miniapp_deployment` 按原 `channel_account_id` 查申请与部署；业务应用候选读 `Base_AppSystemList`，运行绑定查 `base_channel_account_application` 的生效 RUNTIME 关系。逐关系验分页或精确键。账号正式行键、渠道 `authorizerAppId`、申请键、部署键和业务应用键各自使用。 |
| 申请管理 | `base_channel_miniapp_template_application` 按状态、企业、版本及明确账号键查询。审批方和申请方按同一正式申请键各自重开。微信与抖音的管理动作分别确认来源提供方、当前状态和原回执。 |
| 渠道概览 | 参考前端的 `mp-open.accounts / overview` 只接微信概览。参考服务有独立抖音概览，微信与抖音各取本渠道的账号和版本摘要。用参考页面原加载函数运行两组内存对照。有微信概览时直接显示微信，抖音账号目录零次调用。无微信结果时才显示回退的抖音账号，阶段不可用。D99 概览场景仍缺模型和 Plan。先确定提供方覆盖、逐提供方的授权及完整性，保留某一方读失败、真实空和阶段不可用的区别。 |

- **小程序分页取证。** 执行参考 `my-miniapp-service.ts`，归一化输入已是标准夹具对象，查询只由内存分页替代。前 100 条模板均不上架，第 101 条可安装，参考代码先取第 1 页再过滤，结果为 0。账号申请和部署各仅取前 50，标注为全部的部署和 RUNTIME 绑定各取前 500，业务应用候选取前 200。这些调用不向页面返回是否还有下一页。迁移用真实计数及服务端筛选，按当前账号、候选原键和正式终态确认是否已安装、已部署或已绑定；未读全时保持待查。来源为参考 `my-miniapp-service.ts:60–151`、`channel-overview-page.vue:442`，以及服务 `WechatOpenDeploymentService.java:100`、`DouyinOpenDeploymentService.java:104`。
- **申请管理的动作与查询边界。** 当前可读取的固定参考 `ad5b5f3b` 中，`packages/data/metadata/src/api/ChannelManager/TemplateApplication.ts` 将列表分页、企业简称与版本模糊筛选、状态与渠道账号精确筛选送入正式查询。通过审批明确调用 `mp-open.applications/approve`，提交申请 `id` 和评审说明，由服务写审计字段并触发部署队列；驳回经独立动作。参考列表用企业简称判断全量读取，禁止迁入 AppWorks 授权链。已有 D99 按键重开证据只覆盖申请行。后续先核当前人列表授权、字段投影和各动作回执，再核同申请的部署关系与双会话重开；从未读全的列表推导申请不存在或普通改状态都无法达成该验收。
- **AW-07 · 安装和运行绑定的部署线合同。** 当前 D99 网关 OpenAPI 3.1.0 文档读取 HTTP 200，SHA-256 与已留存文档一致。微信、抖音均登记安装申请 GET／POST 和运行绑定 POST。专用运行绑定 GET 仅抖音登记。安装的两个 POST 在当前文档均引用 `ApplyRequest`，只公布一个含整数 `templateId` 和 `applicationId` 的请求体。所核 Java 参考里微信使用这两个字段，抖音却使用必填字符串 `externalTemplateId` 且无 `applicationId`。两端文档均只描述 `AjaxResult` 外壳。参考服务分别按新创建的申请 `id` 返回记录，现有申请详情能按收到的原键验证唯一记录；`expectedDeploymentId` 检查部署前置，不能定位丢回执的原请求。待部署责任方分别确认实际请求类型、当前人操作授权、成功回执里的申请键和同次请求恢复合同，再接入两个 SPARK Data 命令。绑定以当前人原账号键及正式目标应用为业务身份，待证明回读能力及同次结果。此次只有一次 OpenAPI 文档读取，业务调用为零。 [端点登记](../../../backend-api-contracts/lowcode-endpoint-ledger.json#L2474) [申请详情原键读取](../../../src/views/features/integration/mp-open/ui/application-detail.vue)
- **AW-07 · 抖音专用绑定读授权实证。** 在 D99 当前授权节点，用正式账号 DataView 限定 `provider=DOUYIN_OPEN`、`account_type=MINIAPP`，读取 2 条且两条授权账号键均可见。在新 DataSet 中按其中一个正式账号 `id` 和原渠道条件精确重开，唯一读得相同可见授权账号键。一次仅限该账号的专用绑定 GET 由隔离只读 DataView 派发，HTTP 200、业务 403。两次账号查询与一次专用读取均沿原应用和场景执行，零绑定写入。拒绝停在专用读取权限，不发布关系结果，不以标准账号或可见关系列表代填，也不推断未绑定。待服务责任方确认当前人的绑定读取许可和目标应用可读投影，再分别核 `UNBOUND` 与 `ACTIVE`、精确目标应用和独立重开。 [抖音读取登记](../../../backend-api-contracts/lowcode-endpoint-ledger.json#L2474)

**日志入口。** 参考检索、链路和队列健康分别对应三个读取资源。参考 `LogController.java:38–76` 的查询和链路共用服务授权检查，子租户范围由服务确定。参考 `LogQueueController.java:28–48` 的队列指标是独立许可、当前进程即时值。参考链路读取固定第 1 页、最多 1000 行，返回计数和是否有下一页。检索接口的结构化输入、时间、关键字和页码在服务执行。应分别取得部署端的资源身份、当前人许可、允许读取的字段和原回执。参考采集侧存在部分正文处理代码，部署端详情字段范围及掩码仍需独立证明。 [参考端点登记](../../../backend-api-contracts/lowcode-endpoint-ledger.json)

- **参考日志消费对照。** 执行参考页原脚本和原显示模型，只用内存响应及空挂载钩子。两次关键词检索中较早响应晚到，会覆盖当前行和计数。已打开某 TraceId 后，先发的普通查询也会覆盖可见链路，搜索栏仍显示该 TraceId。链路夹具返回 1000 行、总数 1001 时，页面保留普通检索的每页 30 条设置。队列查询被拒和明确返回停机在界面均归“未知/停止”。迁移时对当前输入使用同一查询生命周期，列表与链路有独立结果和完整性状态，队列权限及运行状态独立呈现。来源为参考 `log-viewer-page.vue:281–319`。
- **主仓只读分页适配对照。** 以同一个本地 DataView 结构及三列夹具比较 `loadRows`、`loadPage`、`loadPage` 加显式字段清单。已捕获的 `fieldProjection` 对第三列声明 `output:false`。完整行集遵循该投影。服务分页分支仍接纳传输多回的第三列并标为可读。服务分页设 `queryConfig.fields` 后第三列不进入结果。根因在分页结果保留显式字段参数时丢弃了投影参数。日志列表须由服务只返回有权读取的概览字段，详情另按原日志或链路身份与字段授权读取。公共分页适配的字段投影一致性需在推广前纳入待审回归。 [分页接纳](../../../packages/spark-data/src/query/data-view-local-query.ts#L98) [正式请求入口](../../../packages/spark-data/src/data-set-command/data-set-command-view.ts#L362)
- **验收与状态。** 7 组参考隔离对照、3 项主仓适配探针、既有包级 38 项和根级 78 项通过，根类型和页面配置门禁通过。未浏览真实日志、访问服务、迁移页面或改变写入。四个已有正式空间先按各自模型及命名视图对账，渠道概览与日志继续等待正式资源和读取授权。
- **分页投影候选。** 同一三列夹具经公开只读绑定，原分页用例接纳被排除字段，完整行集对照通过。结果接纳时保留捕获的投影后，5 文件 139 项隔离通过，含 PDF 历史、数据库目录和原绑定预检。候选仅在内存应用。 [公共投影收口](#readonly-page-projection-delivery)
- **分页投影主仓实施。** 在正式只读接纳保留本次捕获的基本字段投影。第二页仍保留正式主键、页内顺序与服务总数。两条常规回归通过公开 DataView 入口，改前分页用例因接纳被排除字段失败，完整行集对照通过，改后两组均通过。联合定向 15 文件、456 项及 SPARK Data 包级 62 文件、1,463 项退出 0。根和包类型检查、目标 ESLint、根 `verify` 及固定版全量 772 文件、12,502 项退出 0，96 份指纹一致。日志与渠道概览仍依赖正式读合同。 [结果接纳](../../../packages/spark-data/src/query/data-view-local-query.ts) [公开绑定回归](../../../packages/spark-data/src/tests/dataset/command/data-set-command-view.test.ts)
- **AW-05 · 只读分页投影入库。** 精确候选 190 项通过。PDF 正式目录还有一项在查询前失败，改前提交在同一用例复现缺 `readLowcodeCatalogRuntimeRequestScope` 夹具导出。当前全仓固定版带对应在途夹具，PDF 21 项全过，两份投影改动与 13,096 项固定输入字节一致。类型、定向 ESLint、正式生成及导引通过，发布清单、对应声明和语义缺口没有净差异。提交 `ca3144102` 只含投影源码和公开绑定回归，已推送并核对远端。未操作实服，目录夹具继续随其原装配批次，日志和渠道概览继续按正式读取合同验收。
- <a id="readonly-page-projection-delivery"></a>**公共投影工程收口。** `ca3144102` 已在当前远端祖先中，原计划的公共投影、包级验证及架构指南均已完成。第 13 包新增只读补证：从 D99 授权 PDF 入口用真实历史 DataView 发出第 1 页、第 2 页及独立重开第 2 页，三次正式历史请求均正常完成，服务总数为 0。此次证明无任务样本下的合法空页和重开行为；非空字段权限、跨页任务身份与原任务结果继续待样本。日志和渠道概览的正式资源合同仍归各自入口。没有派发上传、核验初始化或业务写入。证据 `artifacts/d99-pdf-history-paging-contract/evidence.json`。

- **2026-11-26 模板目录首批承接关口。** 固定参考目录两页签分别以 `WECHAT_OPEN`、`DOUYIN_OPEN` 查询，维护只涉及 `display_name`、`catalog_desc`、`catalog_visible`、`active`，同步为各渠道独立命令。当前系统场景登记一旦命中会先读取仓内资源，且生产为只读，因此登记来源前要核该场景是全局系统定义还是由正式应用拥有。参考历史叶 ID 足以定位已有证据，尚需当前蓝图节点及场景、正式模型 ID、字段和默认视图的对应明细。已留存的独立 Plan 按键读取证明继续有效于当时的只读对账，发布 proof 与命名维护或候选视图仍须各自取得。 [场景资源优先级](../../../src/platform-adapters/lowcode-runtime.ts#L865) [正式装配边界](../../../src/platform-adapters/data-space/lowcode-data-space-runtime.ts#L245)

- **模板目录的渠道权限与写入语义补核。** 固定参考 `ad5b5f3b` 的 `catalog-page.vue` 中，`loadAccess()` 只调用微信能力读取，其 `canManageCatalog` 控制含抖音页签在内的入口。两个渠道的同步已由不同 intent 调用，当前人对两者的许可需各自验证。`TemplateCatalog.ts` 的 `updateTemplate` 合并来源整行与维护字段后调用 update。AppWorks 承接应通过正式 DataView 仅提交当次实际修改的字段，并按原模板键和提供方回读。可对两渠道运行不同授权的独立会话对照。当前仍须确认应用所属 Plan 来源、正式模型视图和各渠道命令回执，模板页及登记尚未落地。
- **模板目录原件与装配差距。** Git 历史 `f0863559d^:notes/evidence/appworks-migration-blueprint-20261116.json` 可回读 D99 当时的节点与同值场景 `3F1AB1BEE8CDF6A4DE28F44A933CDCF5`、模板模型 `6b62d736-17ba-44fe-a93d-52a80fc124ea` 及渠道账号模型 `3104bca0-9393-4124-9eec-ca122be7a359`。现行原生工作态读取 `pagedata.json`，现有正式 Plan 装配分支需要发布证明。接只读入口前先按当前会话复核原节点、两组模型、应用工作 Plan 精确来源，并逐渠道核字段、筛选、分页和按原键重开。已有 FileResource 和 Plan 装配器管理字节、字段及 owner，可用于明确的工作 Plan 来源。 [原生宿主](../../../src/views/features/shared/runtime/use-feature-page-runtime.ts) [场景来源](../../../src/platform-adapters/data-space/lowcode-data-space-runtime.ts)
- **AW-05 · 模板目录按渠道实服只读。** D99 当前个人授权目录和蓝图都指向原节点、场景及 `catalog-page`。从应用工作 Plan 取回两份独立同摘要字节，正式装配识别模板与渠道账号两个模型。原模板 DataView 使用服务端提供方等值条件，微信总数 16、首屏 10 条，抖音总数 2、首屏 2 条。两渠道样本的原键、提供方、显示名称、上架和启用五字段可读。另建实例以同一提供方和正式原 `id` 取回唯一记录，五字段仍可见。业务查询 3 次，无同步、维护、安装或其他业务写入。此证据覆盖正式表和只读筛选，不涵盖模板原生页、上架启用专属候选、发布证明或命令回执。 [现有 Plan owner](../../../src/platform-adapters/data-space/runtime-data-set-plan-file.ts) [正式装配](../../../src/platform-adapters/data-space/lowcode-data-space-runtime.ts)
- **AW-05 · 模板目录稳定分页与候选规则。** 微信不指定顺序时两页虽分别载入 10 和 6 条，原键有重叠。保持同一正式应用、Plan 和提供方，服务请求仅新增原 `id` 升序，两个分页分别返回 10 和 6 个互异键，总数均为 16，服务未显式提供下一页标志。目录以后以正式键排序和本次回包总数驱动分页。上架、启用两字段的可读原值均为布尔，通过模板 DataView 分别向服务提交提供方及 `catalog_visible=true`、`active=true`，微信返回总数 15、首屏 10，抖音返回唯一一条，可读原行均满足三项条件。分页与候选两条只读对照各派发有限查询，业务写入均为零。前端仍待从同一工作 Plan 经正式授权装配两个独立命名用途，按原生模板路由挂载提供方分页。用于安装的候选消费其自身查询结果，不能从目录首屏过滤得出。各渠道维护和同步许可及原回执沿 AW-07 核定。 [正式排序传输](../../../packages/spark-data/src/query/formal-owner/query-options.ts#L153)
- **AW-05 · 模板目录隔离装配与实服挂载。** 候选扩展原生工作 Plan 现有准入，精确校验应用、节点、路径、场景及两个正式模型，按模型集合匹配，与 Plan 声明顺序无关。在正式模型绑定前，为两个渠道各装配目录与可安装命名视图，统一由同一 DataTable owner 执行正式权限和查询。原生申请及目录准入、错误模型、错节点、撤权等隔离联合回归 64 项通过。候选 Vue 登记和装配均由进程内覆盖，与主仓固定版源码隔离。当前正式授权直链通过真实动态路由挂载标准表格，移除该人授权的对照无匹配路由。微信总数 16，两页各 10 和 6 条，原键互不重复。切到抖音后旧 PageRuntime 释放，新实例目录返回 2 条，同实例另一正式命名视图凭服务端三条件查得 1 条可安装记录。探针先前在页码更新但响应在途时取旧行，`captureReadRow` 正确拒绝，改用 `captureReadResult` 等待本次结果后通过。2 次工作 Plan 读取、4 次受限业务查询、业务写入 0 次。正式原生登记落地、维护、同步、安装入口消费及发布证明继续开放。 [既有授权装配入口](../../../src/platform-adapters/data-space/lowcode-data-space-runtime.ts) [原结果读取证明](../../../packages/spark-data/src/data-view.ts)
- **AW-05 · 五文件入仓候选。** 以 `eb70656f5` 为基线，通过临时索引固定登记、两个工作 Plan 装配文件、原生目录页与场景回归。架构、页面登记和薄页门禁退出 0。首版类型检查发现标准页签必填 `index` 缺失，按组件合同补齐。定向 lint 发现的五处字符串拼接已修正，类型和定向 lint 复验退出 0。加入实际登记和目录 `.vue` 的候选通过 2 文件、132 项授权和装配回归，在真实授权直链再次用四次业务查询得到微信两页 10/6 行、抖音目录 2 行及独立安装候选 1 行，无业务写入。移除授权的路由对照仍无匹配项。实服复验由测试夹具限制传输白名单，使用候选实际登记及源码。补新页模块说明后冻结五文件树 `3c65d7173`，主仓 `git apply --check` 确认未提交邻接改动可保留，真实索引和 AW-03 固定输入未改。
- **AW-05 · 候选 ClassModel 和前端生产构建。** 正式完整生成 1,531 个分片，再按新增模块说明定向生成。新目录分片识别源码注释，进入正式 manifest，Schema 门禁退出 0。相对独立基线新增该页面分片，装配器分片反映新命名视图配置入口，另一公共脚本上下文分片只有属性和同一个 `required` 集合的排列差异，仍归 AW-09。9,151 条语义缺口的身份和原因与 HEAD 一致，新页面无缺口。前端 Vite 生产构建退出 0，检到实际小程序模板目录 chunk，交付目录分片和正式生成的原 SHA-256 一致。候选证据已移入门禁忽略的验证缓存。主仓正式接入等 AW-03 全量输入解冻后推进，维护和同步写入、安装消费、发布仍按第 14 包及 AW-07 验收。
- **AW-05 · 主仓原生登记和正式直链。** AW-03 全量结算后，将已验五文件补丁接入主仓，保留装配器已有邻接改动，真实索引未暂存。授权和装配两文件 134 项通过。主仓实际 Vue 登记与标准表格再次取得微信 16 行、分页 10/6 且原键无重叠，切换抖音释放旧实例后显示 2 行，独立可安装视图读取 1 行。撤授权后同直链无匹配项。两次工作 Plan 读取、四次限定业务查询、零业务写入。正式定向 ClassModel 生成后共 1,532 个分片，新页与隔离候选 Schema 一致；公共脚本上下文的无关属性和 `required` 排列已按上一批 SHA-256 恢复原字节。主仓正式 Schema 门禁与前端 Vite 生产构建退出 0，实际目录 chunk 已生成，产物的新页分片 SHA-256 等于主仓正式生成文件。固定 4,384 份实际输入启动根 `verify`，通过后自动执行同版全量。模板维护、渠道同步、安装入口消费和发布证明继续开放。 [实际登记](../../../config/navigation/vue-pages.json) [实际目录页](../../../src/views/features/integration/mp-open/ui/catalog-page.vue)
- **AW-05 · 模板目录固定版结算。** 主仓同版根 `verify` 和全量均退出 0，781 文件、12,954 项通过，769.99 秒，4,384 份输入指纹前后一致。按已验五份源码和回归从干净基线定向正式生成，manifest 校验通过，提交 `c6adae83e` 包含明确的目录分片、装配器分片和三个聚合文件。生成的语义缺口报告仍为同一 9,151 项，其中排序变化保留在正式生成结果，归 AW-09 继续收敛。未将主仓其它场景装配和生成改动放入提交。 [AI 度量](../../ai-code-metrics.md#2026-11-27-aw-05-模板目录只读承接)
- **AW-05 · 视频号渠道现行正式来源。** 当前人 D99 正式蓝图和授权均指向 `channels-page`，节点及主场景为 `0BBCD14A992018D72F7D0131BBEE6700`。两次读取独立工作 Plan 的 SHA-256 均为 `db2a39a890a496ce2d0b79d279ff6b65460df3c9200c67f1263bcf4cd1c47526`，绑定账号 `94e2d837-f384-44f6-b3dc-8fe5b8dec4fa` 和运营者 `9959230d-3516-4eda-834d-0a28240520d8` 两正式模型，无已声明命名视图。运营者的主键、UID、展示名、绑定模式、状态及更新时间皆有正式列，首屏正式读取成功且总数为 0。账号 DataView 以 `provider=WECHAT_OPEN`、`account_type=CHANNELS` 下发服务端过滤，正式总数和首屏均为 1；独立重开以原键及同一渠道约束回读唯一一条，八字段全部可见，包括 `user_name`。业务查询 3 次，写入及第三方动作均为零。参考页账号另走专用只读服务，本证据只确认 D99 表行及字段权限，专用安全投影、当前人记录范围的一致性、授权地址、挂载指引和关联回执保留各自合同。 [工作 Plan owner](../../../src/platform-adapters/data-space/runtime-data-set-plan-file.ts) [专用端点登记](../../../backend-api-contracts/lowcode-endpoint-ledger.json#L5024)
- **AW-07 · 视频号专用账号服务拒绝实证。** 同一当前人、D99 应用与正式场景下，通过独立只读 DataView 发出一次 `GET /api/wechat-open/channels/accounts`。实服 HTTP 200，业务码 403，DataView 查询状态失败。同期正式账号表仍返回一条，运营者视图仍为成功空结果。专用账号列表需消费本次服务授权，拒绝时该区呈现服务错误，运营者区可继续呈现自己的成功空载入。不得用正式表记录补出专用账号列表或可挂载能力。服务方须明确当前人专用列表许可及正式安全投影，获准后再冷开读取并核记录范围。关联与指引另沿正式端点验证，本轮没有读取或派发相应动作，无业务写入。 [专用端点登记](../../../backend-api-contracts/lowcode-endpoint-ledger.json#L5024)
- **AW-05 · 视频号双区隔离实服挂载。** 候选沿已有原生工作 Plan 准入匹配原节点、场景和两正式模型。在一个 PageRuntime 中，运营号用正式模型命名视图，视频号账号用专用资源的只读 DataView；共用原生宿主新增明确选用的并列查询呈现，既有复合入口沿原整组就绪规则。当前真实授权直链完成挂载，撤授权对照无匹配项。运营号 DataView 已读，明确总数 0，显示标准表格和“没有符合条件的运营号”；专用账号 HTTP 200、业务 403，显示告警并隐藏空表。只发出一次运营号查询和一次专用业务读取，未调用正式账号模型作回退，零写入。本轮仍为隔离候选，待补成功投影、单区重试及释放迟到响应的工程回归，再核主仓接入。挂载指引、关联及授权地址仍按 AW-07 分别验收。
- **AW-05 · 视频号主仓只读入口。** 实际登记、共享原生宿主、运营号模型视图和专用账号只读资源已接主仓。主仓正式授权直链实测运营号成功空、专用账号拒绝，撤授权无匹配路由。同一实例内点击账号重试只新增一次专用读取，运营号读一次、专用读两次，未走账号表回退，业务写入零次。主仓 4 文件、152 项定向回归通过，涵盖只读安全投影、拒绝后再次读取、错误账号类型、重复键及旧作用域响应。正式生成和 ClassModel Schema 门禁通过，邻接分片的无关排序变动已按原指纹复原。冻结 4,389 份输入运行根门禁及同版全量。专用服务授权成功、挂载指引、关联及授权地址仍依 AW-07。 [实际页面](../../../src/views/features/integration/mp-open/ui/channels-page.vue) [专用账号资源](../../../src/platform-adapters/resources/integration/mp-open/channels-accounts-resource.ts)
- **AW-05 · 视频号产物与消费者清单。** 主仓前端生产构建退出 0，检到实际视频号入口 chunk，新页产物分片与正式生成 SHA-256 一致。首次根门禁在 `verify:lowcode-contracts` 发现新专用账号 GET 消费者未登记，4,389 份输入指纹一致，首次全量因此未启动。正式生成后端端点清单字节不变，消费者清单从 243 到 244，唯一新增为 `channels-accounts-resource.ts` 的专用 GET 引用。专项目录检查通过。以更新后的同一组 4,389 份输入重跑根门禁，通过后自动执行全量。 [正式消费者清单](../../../backend-api-contracts/appworks-consumer-ledger.json)
- **AW-05 · 我的小程序正式账号与关系。** 当前人正式蓝图和授权确认 `my-miniapp-page` 的应用、节点及主场景 `547CB8AD9613D81428C2280A8FC22819`。两次工作 Plan 读取为同一 SHA-256 `14723b4df117574abd1bf0d19093602bceaa11577e4482a961e0824010c401ad`，本空间的六个正式模型均按各自 ID 装配，无已声明命名视图。参考列表未限定账号类型，实服在同一授权查询中返回 8 个账号，其中 7 个 `MINIAPP`、1 个 `CHANNELS`。`account_type=MINIAPP` 是验证小程序关系的子范围。按所选可读原账号键下发 `channel_account_id`，申请和部署各一条且归属原账号；申请的原键、账号键、状态、版本、部署引用五字段及部署的原键、账号键、状态、版本、提供方五字段可见。两查询样本中申请 `deployment_id` 与部署原 `id` 均为数值且原值相同。同键对 RUNTIME 绑定加 `usage_code=RUNTIME`、`status=ACTIVE`，本次为成功空。另创建独立 DataSet 精确回读同一账号和同一申请，各唯一一行。最终七次限定业务查询、零业务写入。正式原生挂载、账号切换、可安装模板和业务应用读取仍待验。绑定模型目录只有框架保留的 `lingma_sys_appid`，未见 `application_id` 或 `business_application_id`。正式业务应用关联的可授权投影及正样本继续在 AW-07 核实，空结果只覆盖本次选定账号和条件。 [原 Plan 装配](../../../src/platform-adapters/data-space/lowcode-data-space-runtime.ts)
- **AW-05 · 我的小程序隔离实服挂载。** 四文件源码候选通过同一工作 Plan 准入登记原生目录及关联弹窗，在标准表格展示被授权的 8 个账号。视频号行点击“查看关联”未派发小程序关系查询。两个小程序账号各开独立 PageRuntime，各三项子查询均按当前可读原账号键核对；第一个账号申请、部署各一条，绑定成功空。第二个账号申请、部署及生效 RUNTIME 绑定各一条，正样本只证明关系存在，业务应用正式展示键继续归 AW-07。再次挂载，在传输层保留第一个账号的真实部署回包，关闭旧弹窗且确认运行实例释放，再打开第二个账号；释放晚到回包后，第二个账号的三个命名视图和原账号关系仍可核验。撤授权无匹配路由。每组 3 次工作 Plan 读取、7 次受限业务查询，零业务写入。当前只在进程隔离候选，正式源码接入、其它候选及动作仍待验。
- **AW-05 · 我的小程序候选数据实服只读。** 在本页正式应用、授权节点和工作 Plan 下，通过正式模板 DataView 按提供方、上架与启用三项条件查询，以原 `id` 升序稳定取首屏。微信总数 15、首屏 10，抖音唯一一条，首屏候选名称均按当前字段权限读取。正式 `Base_AppSystemList` DataView 读取一条有权查看的业务应用及其名称，独立实例按原 `rowid` 精确重开同一记录。共 4 次限定业务查询，业务写入为零。下一步复用正式模型装配和标准视图挂载候选界面。安装申请、运行绑定和命令回执继续验收。
- <a id="d99-miniapp-template-candidate-handoff"></a>**第 14 包 · 目录到安装候选的同键实服交接。** 当前人在 D99 两个正式原生入口各装配自己的工作 Plan。模板目录和「我的小程序」采用不同模型登记，装配所得资源标识一致。目录各取一条可读的微信、抖音已上架且启用模板，释放原实例。独立开启「我的小程序」后，由对应可安装命名视图保留服务端固有条件，叠加原正式 `id`，两个渠道均只返回同键一条。提供方、名称、上架及启用值一致，本次可读的 `external_template_id` 也分别一致。由此可用生产候选视图再次确认同一模板。正式安装仍须核各渠道请求的模板标识、业务应用键及原申请回执。两次工作 Plan 原件读取、四次限定业务查询，未调用安装及其他业务写入。摘要见 `artifacts/d99-miniapp-template-handoff-readback/evidence.json`。 [目录与安装候选的正式视图](../../../src/platform-adapters/data-space/lowcode-data-space-runtime.ts#L293)
- <a id="d99-miniapp-application-deployment-lineage"></a>**第 14 包 · 原申请到渠道部署的实服同键回读。** 当前人在 D99 正式申请管理入口读取 10 条，从有可读账号和部署引用的记录中各选一条微信和抖音申请。释放原实例，再经「我的小程序」独立工作 Plan 装配。两入口的申请模型登记不同，资源标识一致。新实例分别从账号、申请及部署命名视图按原正式键各读回唯一一条，申请与部署查询均保留原账号范围。两条样本的申请状态、版本、部署引用与原申请一致，部署键、原账号、渠道和版本对应。两次 Plan 原件读取、七次限定业务查询，未执行申请、审批、部署或业务写入。此证据确认已有关系可回读，原请求回执、双身份审批和实际部署终态仍按各自合同验收。摘要见 `artifacts/d99-miniapp-installation-lineage/evidence.json`。 [原生账号关联视图](../../../src/views/features/integration/mp-open/ui/my-miniapp-relations.vue)
- <a id="d99-miniapp-runtime-binding-target"></a>**第 14 包 · RUNTIME 绑定可回读，目标应用待服务承接。** 由 D99「我的小程序」正式节点装配工作 Plan，查当前人可读的 8 个 MINIAPP 账号，在这些正式原账号键范围内仅返回 1 条生效 RUNTIME 绑定。释放原实例后，按原绑定键及原账号键在新实例读到唯一同键，状态及用途一致。该绑定属于可读抖音账号。现行模型未登记可用的目标业务应用字段。先核当前人可读的正式授权账号标识，再从同执行域的只读 DataView 调一次已登记的抖音运行应用查询，服务返回业务码 403。未按猜测的键读取业务应用。服务责任方须给出当前人可用的原绑定目标投影或查询授权，随后按服务确认的业务应用键读 `Base_AppSystemList` 并独立重开。实服业务写入为零。证据见 `artifacts/d99-miniapp-runtime-binding/dedicated-evidence.json`。 [正式关系视图](../../../src/views/features/integration/mp-open/ui/my-miniapp-relations.vue) [专用读取条目](../../../backend-api-contracts/lowcode-endpoint-ledger.json#L2474)
- **AW-05 · 微信可安装模板分页实证。** 在我的小程序同一正式场景，当前用户按提供方、已上架、已启用和原 `id` 升序查询。通过同一 DataView 的翻页入口读取 10 条和 5 条，两页总数均为 15，15 个原键互异，当前人可读字段均通过核验。只派发两次限定模板读取，业务写入为零。候选入口复用本页两个正式模型各自的 DataTable 及标准分页视图。目录同名模板属于不同正式模型，查询条件可复用，选择原键、外部模板编号和业务应用绑定分别核定。
- **AW-05 · 小程序候选浏览隔离实服。** 正式授权直链的账号目录可打开候选弹窗。候选复用两个正式 DataTable，标准表格从本页独立命名 DataView 读微信 10／5 条、抖音 1 条和业务应用 1 条。微信跨页按正式原键核验，同一授权路由撤权对照无匹配入口。切换释放旧候选实例，关窗重开产生新实例且账号目录实例继续有效。各页字段权限均由正式读取证明。共 6 次限定业务查询、零业务写入。验证等待新页读取证明后再核原键。主仓接入、安装和绑定回执继续验收。
- **AW-05 · 小程序候选独立工程验收。** 基于 AW-09 独立候选的源码档，物化三份候选源码，类型、定向 lint、架构、页面薄层、正式生成、ClassModel Schema、消费者清单及生产前端构建均通过。生产页 chunk `my-miniapp-page-Dxc7L2K1.js` 含候选界面，候选 ClassModel 分片在生成目录与构建产物的 SHA-256 一致。补充回归以正式六模型装配，旧实现因缺候选视图失败，候选通过。核微信、抖音范围配对，业务应用按 `rowid` 排序，三个视图有查询 owner，装配未自动派发。回归中两处字符串拼接经定向 lint 发现后改为模板字符串，最终实体源码复验 4 文件、147 项及目标 ESLint 通过。只含三源码、一回归和三生成物的独立树为 `7ce103610`。AW-09 结算后接入主仓，当前复验主仓正式直链、实际消费者及正式产物。
- **AW-05 · 小程序候选主仓实服。** 主仓真实文件通过正式授权直链加载候选。微信候选经标准分页读取 10／5 条，原键无重叠，抖音及业务应用各 1 条。切换和关窗后原候选实例释放，再打开创建独立实例，原账号目录保持有效。去掉授权节点的对照无匹配路由。限定业务读取 6 次，业务写入零次。实际消费者 4 文件、147 项、消费者清单预检及正式 ClassModel 定向生成通过。已冻结 4,395 份工程输入，其中 9 份为本批差异，根门禁通过后自动接续同版全量。安装、绑定和状态命令的服务承接持续开放。 [正式候选页面](../../../src/views/features/integration/mp-open/ui/my-miniapp-candidate-browser.vue)
- **AW-05 · 小程序候选首次全量出口。** 同一版 `pnpm run verify` 和前端生产构建退出 0。全量 782 文件共 12,965 项，12,964 通过、1 项超时，退出 1，耗时 1,001.51 秒，4,395 份输入指纹一致。唯一失败是仓内数据空间原生设计页「变更来源类型和命名投影，未丢回执」在 10 秒达到显式门槛。按同版同阈值单独复跑核因，首次全量结果保留，候选暂未提交。 [超时用例](../../../tests/runtime/page/design/native/data-space-design-page.test.ts#L5507)
- **AW-05 · 同版超时对照及全量复验。** 精确匹配该用例，沿原 10 秒阈值单独通过，本轮 1 项、其余 379 项跳过，测试阶段共 6.77 秒。再用原 4,395 份冻结输入启动全量，以 4 个 worker 降低并发负载，保留默认和单用例阈值。首次失败记录继续保留。全量复验正式退出前保持候选未提交。
- **AW-05 · 第二次全量出口及套件隔离。** 4 worker 全量退出 1，782 文件共 12,965 项、12,964 通过、1 项失败，用时 1,075.03 秒，4,395 份冻结输入无变化。这次唯一失败仍在原生数据空间设计套件，级联编辑调用标准绑定选择器后实际选项为空，断言缺 `OrdersAlias`。首轮显式超时的用例本轮通过。已启动同一输入的整个设计套件单 worker 对照。先核该套件完整结果以及测试等待条件，保留两轮根全量原退出码，暂不将故障归入小程序源码或改产品行为。 [级联反例](../../../tests/runtime/page/design/native/data-space-design-page.test.ts#L4876)
- **AW-05 · 设计套件的异步选项对照。** 原级联页、标准选择字段及查询实现保持原样。在隔离测试中挂起模型绑定候选的真实 `queryOptionRows`，直至测试进入选择动作后再放行。原测试工具立即打开并断言，遇到真实加载状态时因选择器禁用而失败。只让测试工具等待选择器可用及预期选项出现，原级联写入、所选键、落盘次数和独立重开断言全部通过，1 项对照红转绿。全量现场是可用时选项节点尚为空，本对照证明原工具存在时序依赖，尚未证明两次状态属于同一具体回调。测试调整独立于小程序候选，冻结输入未改。 [测试工具](../../../tests/runtime/page/design/native/data-space-design-page.test.ts#L2625) [选项正式加载](../../../packages/spark-data/src/strategies/cascade/field-cascade-runtime.ts)
- **AW-05 · 等待修订的整套隔离回归。** 将两处等待收敛在实际选择助手，保持点击、目标值、写入次数及独立重开断言。隔离候选没有注入延迟或更改测试阈值，整套原生设计测试 380 项通过，用时 557.34 秒，目标文件的候选 ESLint 零诊断。实际文件尚未写入，待当前报表同版验收结束后独立接入。
- **AW-05 · 原生设计测试等待修订接入主仓。** 报表固定版验收已结束，设计页测试文件按隔离候选接入。仅等待选择器可用及实际选项目标出现，维持原断言、现有测试阈值和生产行为，纳入 Page19 的共用根工程批次。 [AW-02 接入](ledger-history-part-02.md#smartbid-original-registration-query-generation-20261127)
- **AW-05 · 分段覆盖与候选入库。** 两次仓根全量原结果保留。第二次的 781 个通过套件加同一冻结输入下唯一失败套件的完整独立复验，共覆盖 782 文件、12,965 项。独立设计套件 380 项全过、耗时 289.25 秒，含两轮失败用例，前后 4,395 份指纹一致。根 `verify`、生产构建、147 项定向与 D99 实服只读证据已通过。主仓只提交此前逐件校验的七文件候选 `cb3d3cd0`，提交树与隔离候选完全一致。整仓单次全量仍留两次失败原记录，设计套件测试时序独立跟踪。业务应用关联、安装、同步和发布继续按正式合同验收。
- **AW-05 · 小程序候选主仓生产构建及根门禁。** Vite 退出 0。实际入口 chunk `my-miniapp-page-BCfWWxcW.js` 已包含候选界面，产物的候选 ClassModel 分片与主仓正式生成 SHA-256 一致。固定版根门禁于 17:12:24 退出 0，4,395 份指纹一致，同版全量正在运行。
- **AW-05 · 视频号固定版及我的小程序验收接续。** 视频号补消费者清单后根门禁与同版全量均退出 0，4,389 份输入指纹一致。全量 782 文件、12,958 项，耗时 823.80 秒。独立提交候选 `bc30bf4f7` 已完成正式清单和 ClassModel 校验，按该精确树提交 `74133d315`。隔离基线原提交存档 239 条消费者，按其现有源码重新生成基线为 242 条，邻接差异只来自此前已提交的 HTTP 测试和文件上传引用。本阶段干净候选只增加一个专用账号 GET，正式生成结果为 243 条。我的小程序四源码候选 `2771702a2` 通过类型、定向 lint、架构、页面登记、薄层门禁及四文件 150 项相关回归；完整生成 1,535 个 ClassModel 分片，Schema 门禁、前端生产 Vite 构建及两个页面分片的产物摘要核对通过。视频号全量结算后，四源码补丁通过主仓冲突检查并接入工作区，消费者清单预检通过。主仓 ClassModel、实际消费者回归和实服直链复验继续进行。隔离证据已归档至门禁忽略目录。
- **AW-05 / AW-08 · 我的小程序主仓实服与产物。** 以实际主仓文件挂载当前用户正式授权直链，8 个渠道账号全部由标准表格读取。视频号账号未派发小程序关系读取。两个小程序账号在独立弹窗实例分别读得申请、部署、有效绑定 1／1／0 和 1／1／1。另一次让旧部署回包迟到，确认旧实例释放后，新实例仍只消费当前账号的三项关系。撤掉正式授权节点的对照无匹配路由。两次各 7 次限定业务读取，业务写入为零。主仓 4 文件 146 项定向通过，前端生产构建收录两个实际页面 chunk，相关 ClassModel 随产物复制且 SHA-256 与正式生成一致。主仓 4,393 份输入冻结后根门禁退出 0，指纹一致，同版全量已启动。正式候选 UI、安装、绑定业务应用及各动作继续按 AW-05／AW-07 验收。 [正式页面](../../../src/views/features/integration/mp-open/ui/my-miniapp-page.vue) [独立关系实例](../../../src/views/features/integration/mp-open/ui/my-miniapp-relations.vue)
- **AW-05 · 我的小程序固定版及提交。** 根门禁和同版全量均退出 0，4,393 份输入指纹一致。全量 782 文件、12,958 项，耗时 776.43 秒。以已提交的视频号为基准，独立定向生成和 ClassModel Schema 门禁通过，清单检查为 611 端点、243 消费者。按精确树 `6fd120073` 提交 `6a104125`，包含四个源码文件、两份新页面分片及两份生成清单。隔离目录以基准对齐未修改源码的时间戳，邻接顺序差异单归既有 AW-09。
- **AW-09 · ClassModel 邻接分片排序反例。** 本批定向生成再次使未修改的 `script-context-types.ts` 分片交换 `resolveView` 与 `getDataSet` 的属性及 `required` 顺序。规范化属性顺序和 `required` 集合后结构相同，精确恢复该邻接分片的冻结字节后指纹校验通过。已用相同 TypeScript 声明和两个独立 Program 稳定复现。仅将 checker 首次访问的联合字面量顺序反转，`objectSchema()` 生成的两字段和 `required` 即同步换位，JSON 字节不一致。修复归既有 AW-09 的公共对象投影，下一批保留原显式声明顺序，验证全量、定向、增量输出同一分片且无关分片稳定。 [对象投影](../../../packages/spark-ai/src/class-model/class-model/schema/class-model-declaration-schema.ts)
- **AW-09 · 定向刷新仍改变 SPARK Data 导引顺序，待公共投影修订。** 在 `510bcbb5b` 的隔离源码上，正式全量生成 1,539 份分片，去除 `generatedAt` 后逐个比较，全部与 Git 内容一致，导引 Schema 门禁通过。定向刷新能力键和数据库扩展，重新投影 116 份，两个目标保持一致，但 8 个相邻 SPARK Data 分片的导引属性或枚举顺序变化。包括命令列、保存快照、表模型、命名视图查询配置、公开过滤符及过滤 wire 表达。实际 `JsonObjectForm` 挂载同一枚举产物的两版，18 个值均保留，全量候选前两项是 `contains`、`in`，定向候选是 `eq`、`ne`。公共声明 `DataViewFilterOperator = typeof DATA_VIEW_FILTER_OPERATORS[number]` 的唯一目录原顺序为 `eq`、`ne`，当前字面量排序读取器没有索引访问分支，会回落到 checker 的联合顺序。此例已和既有序列化键、增量用例联合通过 3 套 21 项。仍按 AW-09 处理，下一批从公开常量元组和 wire 常量对象核声明顺序，另核嵌套交叉对象的属性顺序，验无丢值、无错映以及全量、定向、增量分片与消费者一致。现有工作区改动保留，其中 118 份改动分片有 117 份仅时间戳，另一份为共享表格动作的 JSDoc 字段差异，本次全量再次证明 Git 中该分片与当前声明一致。 [公共投影](../../../packages/spark-ai/src/class-model/class-model/schema/class-model-declaration-schema.ts#L153) [正式运算符目录](../../../packages/spark-data/src/query/filter/data-view-filter-catalog.ts#L16) [实际顺序消费者](../../../packages/spark-component/src/components/fields/data-components/text/FieldJson/JsonObjectForm.vue#L122)
- **AW-09 · 索引取值顺序已修，嵌套对象仍待收敛。** 在公共 ClassModel 声明投影读取元组索引和同一常量对象的键索引，仍以实际投影分支核对值集合。两个反例覆盖不同 TypeScript 联合预热顺序，改前均失败，改后主仓 3 套 48 项通过。正式全量 1,539 份分片，比较有效载荷后将 5 份有序变化的正式分片同步主仓，公共索引未变，缺口报告的 9,094 行集合未变。隔离复跑原定向入口，公开过滤符及两个 wire 消费分片不再漂移。实际表单全量和定向均以 `eq`、`ne` 开头，18 个选项同序，隔离 2 套 37 项通过。其后的显式增量要求重编 1,539 份，逐件与本次全量一致。定向产物仍有 5 份邻接差异，集中在同名类型经 `Partial`、`Omit` 或嵌套交叉后投影的字段与枚举顺序，继续归 AW-09。主仓导引、定向 ESLint 和 ClassModel 专项门禁 52 项通过。根门禁首轮 ESLint 命中默认堆上限，使用 6 GiB 重跑后 `pnpm run verify` 退出 0。隔离前端构建退出 0，发布副本的五个分片有效载荷逐件一致。根全量测试和实服仍待验，本批未提交。 [公共投影](../../../packages/spark-ai/src/class-model/class-model/schema/class-model-declaration-schema.ts#L200) [序列化回归](../../../tests/scripts/class-model/class-model-serializable-keys.test.ts)
- **AW-09 · 嵌套对象与可选判别字段已通过固定版并推送。** 正式投影按标准工具类型的原对象、声明交叉顺序和非泛型别名恢复键顺序，并按原联合的分支顺序读取可选判别字段。三组反例在修订前失败，修订后序列化与生成增量 2 套 26 项通过。相对于 `510bcbb5b`，正式全量的 54 份分片只改变属性或枚举等列表顺序。原定向两根重新投影 116 份后，全部 1,539 份分片的有效载荷逐件与全量一致，五份历史邻接差异归零。正式导引和生产构建通过，发布副本的 54 份分片字节逐份一致。六份原有时间戳变化的分片原件留在隔离备份。独立源码档逐件记录 4,494 份原跟踪输入，候选仅含投影和回归两个文件及 54 份分片。根 `test:run` 四个分片已启动，日志在 `artifacts/aw09-stable-checkpoint`，以原进程退出码和输入指纹结算。主仓完整 `verify` 退出 0，固定候选服务合同和导引 Schema 通过。定向后的显式增量重建逐件匹配 1,539 份全量分片。复核固定档 4,494 份输入均无变化，主仓 56 份候选文件逐件匹配。四路根全量均退出 0，共 782 套、13,125 项通过。56 文件提交 `d37fb58be` 已推送并回读 `origin/main`。归档复核 4,494 份输入，Windows 换行差异按规范化内容核对，分片 Git blob 与固定候选字节一致。AW-05 和其他改动继续留在原批次。本次没有实服操作。 [投影源码](../../../packages/spark-ai/src/class-model/class-model/schema/class-model-declaration-schema.ts) [回归](../../../tests/scripts/class-model/class-model-serializable-keys.test.ts)
- **AW-09 · 公共投影候选与主仓定向。** 显式字面键顺序由对象声明取得，包括 TypeScript 默认库 `Pick`、`Record` 和无重映射的映射类型。交叉类型按构成项归并键，字段类型和可选性仍由最终 checker 属性决定。原投影 5 项双 Program 反例稳定失败。初版候选还发现混合 `unique symbol` 与字符串键时字符串次序会漂移，沿同一投影排除不可序列化符号后保留字符串键顺序。六个回归覆盖交叉、反向声明、独立 Pick、可选映射、Record 和混合符号。我的小程序固定版结算后，同一回归与候选接入主仓，9 文件、47 项及真实脚本上下文的定向生成通过。最终版的实际消费者完整、定向及受控依赖变化增量对照正在执行，根门禁及全量继续验收。 [现有回归入口](../../../tests/scripts/class-model/class-model-serializable-keys.test.ts)
- **AW-09 · 实际生成对照。** 第一版候选的 `script-context-types.ts` 分片在正式全量、定向、增量引入及撤回依赖噪声四次生成中 SHA-256 一致。两次均进入真实增量路径，初始识别一个上游声明变化，逆向影响 576 个分片。对照同源旧投影器，第一版会改变其他枚举顺序。现将排序移至序列化前，保留原属性与索引类型的求值次序。调整后 1,535 个完整分片中，30 份仅改变对象键、必填及同名成员的排列，枚举和其它内容一致。现行主仓定向生成与隔离完整生成的目标上下文分片 SHA-256 一致。最终修法 9 文件、47 项通过，按 30 份正式投影差异补生成及整体验收。
- **AW-09 · 主仓固定验收。** 30 个消费者及投影器自身的正式定向生成退出 0，覆盖主仓 1,536 个已有分片的清单。对比上一固定版，4,393 份工程输入中只有 34 份属于本批的源码、回归及生成物出现变化，目标上下文分片仍与隔离完整生成摘要一致。已冻结当前输入运行根门禁，通过后自动跑同版全量。小程序三源码候选补丁通过主仓冲突检查，待当前固定版结算后接入。
- **AW-09 · 固定输入复验及提交。** 首次根门禁在 ESLint 触及 Node 默认堆上限，退出 134，4,393 份输入指纹一致，未启动全量。沿已验证的 6 GiB 堆设置复验同版输入，根门禁及全量均退出 0。全量 782 文件、12,964 项，耗时 786.81 秒，4,393 份输入指纹一致。独立提交树 `e48bcdc3b` 的 34 份变更通过 ClassModel Schema 和 611 端点／243 消费者清单检查，已按该树提交 `f4ebebf0`。
- **AW-09 · 索引函数参数的声明顺序复验。** 当前生成器的旧对象顺序回归 31 项通过，但在 1da9e903c 的同一 Git 源码上，五个 SmartBid 目标分片中两份的全量与定向输出不同。二者均是 fixedFacts.basis 的 Omit<Parameters<typeof readContentBaselineFactUse>[1], ...>，全量与定向交换属性及必填顺序，无字段或约束值变化。双 Program 独立种子改前一项失败。首版从已解析签名取参导致两个外部分片的枚举次序变化，已改用默认库 Parameters 和唯一正式函数声明的直接参数注解，排序仍在原类型求值后。隔离全量相对同源全量只有 12 份字段、必填、成员顺序变化和 1 份时间戳差异，无枚举差异、无分片增删。五个实际分片在全量、定向及增加和撤回一份上游声明后的两次自动增量逐字节一致。两次实际增量均识别一个上游变更。改后目标回归 32 项、包类型、定向 ESLint 和导引通过。现仅接入投影器、原回归两个文件，保留 225 个既有工作区生成差异（219 项元数据或对象键，6 项数组排序）。真实暂存区为空。根门禁和 4,443 份固定工程输入全量已启动，远端单独净树 fa97685246085a527a43b22b55d55a8faf438e90 的原路径 32 项通过。未提交、未推送，未写实服。证据在 artifacts/aw09-current-projection-parity/。
- **AW-09 · 远端候选生成复验。** 固定远端净树的独立全量、定向及导引均退出 0，五个实际 SmartBid 分片逐份字节相同，哈希证据在 `artifacts/aw09-current-projection-parity/remote-generation-parity.json`。候选的 bundle 完整性检查和相同 Vite 生产构建均退出 0，产物中五份分片也逐件匹配全量与定向 SHA-256，证据 `artifacts/aw09-current-projection-parity/remote-build-artifact-parity.json`。隔离目录的 pnpm 启动器因共享依赖目录触发安装确认，改用相同脚本调用的本地 Vite 入口完成验证。主仓根门禁退出 0，4,443 份工程输入中途复核无变化，全仓仍由原进程验证。真实暂存区为空。
- <a id="aw09-parameter-projection-parity-20261129"></a>**AW-09 · 函数参数投影已提交推送。** 根门禁和全仓 782 套 13,393 项退出 0，耗时 949.20 秒。4,443 份工程输入前后无差异。相同两个文件分别提交本地主仓 `ea27460f9` 和基于远端原指针的 `41028bca9`，两边 Git blob 一致，远端 `main` 已精确回读。AW-05 的 `7df78e88b` 未进入远端祖先，真实暂存区仍为空。已有工作区生成物未进入提交。本阶段无实服写入。证据在 `artifacts/aw09-current-projection-parity/`。
- **AW-05 · 已声明并列读取的共享宿主仍等待所有视图。** 在 `74a6680fb` 挂载真实「视频号渠道」和「小程序账号关联」，使用现有命名 DataView、授权路由元信息及只读 owner 夹具。分别挂起视频号专用账号和渠道部署。原运营号成功空、原安装申请成功返回一条，两次主视图均已 Loaded，页面对应区域却仍未渲染，两个行为断言都失败。首次探针误用只提供默认视图的辅助装配，未进入实际读取，已修正为正式命名视图，首轮结果未计入。首个失效点为 `useFeaturePageRuntime` 在所有读完成后才提供原实例；两页声明的 `independentInitialReads` 目前只跳过统一失败判断。后续用同一宿主修复，装配和正式身份确认后让已声明并列的区域各自消费 DataView 状态，必需的候选与主查询继续按复合入口合同共同阻断。回归成功空、明确拒绝、查询仍在途和换实例迟到结果，确认不重复派发。探针已移除，本轮未改产品或访问实服。 [共享宿主](../../../src/views/features/shared/runtime/use-feature-page-runtime.ts) [视频号入口](../../../src/views/features/integration/mp-open/ui/channels-page.vue) [账号关系入口](../../../src/views/features/integration/mp-open/ui/my-miniapp-relations.vue)

- **AW-05 · 共享宿主已修复并列视图等待。** 仅当入口明确声明 `independentInitialReads` 时，宿主在正式实例装配并派发后即供区域消费。复合入口仍等待所有必需读取通过。两处真实页面挂载加独立重开共 3 项定向通过，覆盖运营号正式总数为零、其他视图拒绝、安装申请先呈现、挂起结果回到已释放实例以及每个 owner 只派发一次。夹具按分页 owner 返回 `total: 0`，以体现服务明确报告的空结果。两个页面及 DataView 对外合同无改动。本轮证据来自隔离环境，实服验收维持待证。 [定向回归](../../../tests/runtime/application/mp-open/independent-feature-reads.test.ts)
- <a id="aw05-mp-open-route-fragment-20261130"></a>**2026-11-30 · 第 14 包并列读取的导航片段。** 在实际视频号渠道、独立账号关联，以及经正式账号目录的已授权行进入关联三个挂载入口，保留应用、节点、场景、路径和查询参数，只改变 URL 片段。改前三组均释放当前 DataView，已完成区域随旧实例卸载，在途查询不能向当前页交付。首个失效在共享原生宿主按新路由对象重新开始装配。
- **主仓修订。** 共享宿主稳定比较当前应用、节点、导航状态、场景和不含片段的原请求地址。同一请求的片段变化保留当前实例及已派发读取，连续变更片段也保持各原 owner 一次读取。真正换查询输入仍重新装配，正式导航变为不可用则先释放旧实例且不加载新场景，迟到结果均不接纳。原业务查询参数、工作 Plan 身份及待处理业务保护仍经现有守卫。改前 3 失败、5 对照通过，进程内修订 8 项通过，改前根类型退出 0。同一主仓九套定向 201 项通过。首轮根门禁在新增测试夹具发现动作节点联合类型及路由索引签名错误，已修正，首轮全量随该版停止。定版目标 ESLint、根 `pnpm run verify`、`pnpm run test:run --maxWorkers=4 --silent --reporter=dot` 均退出 0。全量 782 套、13,439 项通过，耗时 913.59 秒。4,400 份工程输入前后 SHA-256 均为 `714c46f00cbf86393217f8153e25e72f01b9d95ad5d735805e4fc21156ce6934`，运行中无工程输入修改时间更新。本地主仓 `a92684eac`，实际远端 `b2f50fc98`，仅改共享宿主和既有回归，暂存区为空。本批待入库和实服。发布后从当前人正式菜单独立开启两个入口，实际验证片段变化时在途结果各归原实例、关联账号范围保留，导航撤销后新实例重新验权。本轮未请求实服。 [共享宿主](../../../src/views/features/shared/runtime/use-feature-page-runtime.ts#L68) [实际入口回归](../../../tests/runtime/application/mp-open/independent-feature-reads.test.ts) [已批准方案](../../plan-application-navigation-scope-recovery.md#并列正式视图的独立呈现)

- **AW-07 · 渠道概览当前工作来源。** D99 当前登录人仍有原节点授权，蓝图目标和场景一致。按唯一正式空间键读到可授权的空间记录，按该空间核正式模型目录为 0，精确读取同一空间的工作 Plan 为缺失。读取走正式元数据和文件 DataView，1 次 Plan 文件读取，业务数据查询与写入均为零。服务仍需提供当前人可见的微信／抖音独立阶段投影，包含开通、授权、部署、关联正式键、动作可用性与完整性。拿到合同后再验两提供方区分成功空、授权拒绝和阶段不可用。该观测计入现有第 14 包及 AW-07。

### 2026-11-25 ProjectToolFile 首次装配修复

- **实施**。用户批准本批。正式 `project:tool-file` 表的声明视图在场景装配时独立绑定已有 executor，模型改名等派生查询沿源视图继承。工作台与正式运行动态创建的文件、目录和清单视图由各自现有适配器首次绑定。其他文件表维持既有规则，SPARK Data 公共接口与 owner 唯一性规则均沿原合同执行。
- **回归**。运行页和工具文件操作夹具改走实际场景装配器。修复前 14 项遇到 `DATA_VIEW_QUERY_IDENTITY`；修复后 6 文件 119 项通过。覆盖目录、创建、补偿、删除及未知结果核验、版本快照与声明视图派生，新增覆盖同一已装配表上另建 manifest 视图并精确保存。改前全量测试跨入新断言的运行不能作为干净源码基线；其中另有数据空间链测试超时，该文件在本轮定向回归中通过。
- **实服只读**。当前测试会话通过正式 D849 授权导航、蓝图与发布读取链，Page11 和 Page19 均为 `READY`。各自回读三工具文件和场景证明，并经 `PageRuntimePool`、实际宿主输入和正式场景装配独立开启两次。四个独立实例均加载并绑定同一正式九表场景。未验证浏览器挂载、业务命令结果或工作台真实写入。
- **发布节点全量复验**。按当前 D849 正式授权导航，17 个配置节点全部返回 `READY`，覆盖 14 套工具 Page04–11、13、15–19。每节点均核对三个工具文件和清单中的场景证明。Page15 的两个节点与 Page18 的三个节点各自验权并读取对应发布证明。续验逐节点用新的 `PageRuntimePool`、正式宿主准备函数、授权导航和真实场景装配开启并释放实例，17/17 均加载完成，每次获得九个场景表。Page12、Page14 未出现在授权配置节点集合。此次运行装配在无浏览器宿主的进程中完成，未渲染页面或发业务命令。
- **Page12、Page14 正式父行复核**。同一测试身份经 D849 应用选择、蓝图场景装配及 `BlueprintWorkspaceDataView.loadProjectTree()`，分别读取 Page11、Page13 各一个正式父节点。两行 `childCreateActionState` 均为 `hidden`，正式蓝图内匹配 Page12、Page14 工具目标的记录均为零。服务责任方需提供针对两父节点的当前人新增许可，或建立正式子节点并由测试身份验证其授权入口。该次查询未发创建、发布或权限写入。
- <a id="smartbid-page14-deadline-read-20261127"></a>**Page14 原截止记录的只读断点。** 现有正式按钮发出 `content.submission.readDeadline`，生产分派未提供截止组合证据源，宿主在读取原 `SubmissionReconciliation@originalDeadline` 之前即拒绝。原键和错项目两条隔离对照均复现。内存候选先经正式 DataView 读取原项目、标段、主体、渠道、轮次、阶段、截止与获知时点、义务索引。缺渠道证据时仅显示已回读范围及待核原因，错项目拒绝。真实按钮挂载对照两项通过，零保存。候选未写入生产源码，正式授权节点、命名视图实服登记、渠道事件与截止结论仍待验证。 [生产入口](../../../src/views/features/application/smart-bid/authoring/ui/entry/publication/smart-bid-page-call.ts) [原记录读取](../../../src/views/features/application/smart-bid/authoring/model/review/deadline/content-deadline-record-reader.ts) [动作合同](../../../docs/smart-bid/contracts/actions/delivery-lifecycle.md)
- **Page14 原截止回读主仓实施。** 正式宿主按 Page14 工具 ID 选择，在本次实例按原项目与截止键读取未缓存的命名视图。字段权限、唯一原键、时间带时区均先校验。缺正式渠道证据后明确返回 `UNKNOWN`，正式证据夹具仍能核出有效送达项并保留内容待核。实际按钮、对账和既有渠道合同 3 文件、45 项通过。同名其他工具未获此宿主，回归零写入。正式注册和实服仍待。 [发布分派](../../../src/views/features/application/smart-bid/authoring/ui/entry/publication/smart-bid-page-call.ts) [原记录读取](../../../src/views/features/application/smart-bid/authoring/model/review/deadline/content-deadline-record-reader.ts)
- **固定版工程验收。** `40bc6de65` 收录 Page14 原截止回读、正式工具身份和消费者回归。暂存隔离 16 个范围外模块，3 文件、45 项通过。与 Plan v1 字段守卫联合的根 `verify`、全量和隔离 Vite 生产构建均退出 0，777 文件、12,844 项，耗时 782.61 秒，4,370 份工程输入一致。未作实服操作。 [度量](../../ai-code-metrics.md#2026-11-27-page14-原截止回读与-plan-查询字段)
- **业务宿主入口复核**。上一轮无浏览器运行装配的路由 fixture 缺生产 `pageId`、`title` 元信息，17/17 只计为发布及场景装配证据。续验按 DynamicRouter 的元信息和正式菜单 URL 调用生产宿主准备函数，17 节点中 7 个取得宿主准备结果，10 个未选择宿主，零提前拒绝。无宿主的 Page04–10 和 Page15 两个节点实际发布规则含 `host-command`，共 9 个节点；按当前导航进入时，须补足业务宿主调用合同和正式输入。Page11 默认授权入口无草稿参数且此版发布规则未声明该类动作，编写业务入口需另按有正式项目及草稿身份的调用验收。已准备的 7 个节点仍须验证挂载及命令交付；此次未调用命令。
- **业务数据依赖复核**。从正式授权 Page04 取得 `READY`，按该发布清单的 pagedata 装配 D3。样本的九个正式模型为 Baseline、ContentNodeVersion、ContentProject、ContentRevision、FactVersion、Requirement、RevisionSnapshot、TenderRecord、WorkingDraft。Page04 原委托登记读取要求 `AuthorityGrant`，该模型不在样本中。现有 Page05、06、08、09、15 读取器分别还声明 ResourceVersion、ResourceUseDecision、BidHandoff、TenderFollowup/TenderAddendum、CheckFinding，均不在该样本中；`ContentProject` 仅有 `default/projects/selectedProject`，未见 Page08 要求的 `originalProjectScope`。这些后续消费者须各自回读目标版本的场景及模型视图。Page04 已有路由准备函数和原登记读取器，修复入口接线之前需要确认正式模型与原登记视图可供消费。实服本轮只读发布与模型装配，未读取或提交业务记录。
- <a id="d849-formal-model-directory-gate"></a>**SmartBid D849 · 正式模型目录的共同前置。** 当前人经正式授权菜单确认 Page08、Page11、Page13 均指向同一 D3 数据空间。以正式设计模型目录按该空间键查询，回包总数与读取均为 9 条，主键无重复，登记名和来源名均可读。`ContentProject`、`ContentRevision`、`Baseline`、`WorkingDraft` 各按登记名匹配一次。面向 Page04–19 的 15 个依赖名按登记名和来源名均未匹配，包括 `BidHandoff`、`SaveReceipt`、`SubmissionAttempt`、`SubmissionReconciliation` 及 Page19 三张启停模型。结论限该空间与当前人的完整可读目录。先由模型责任方落实缺项的模型登记或授权，再由数据空间及发布责任方补命名视图和发布 proof。已登记的项目、正文和基线模型可另行确认 Page08 原键查询视图的合同。业务行读取、业务写入和发布切换均为零。分组结果见 `artifacts/d849-page11-publication-contract/registered-model-directory-evidence.json`。 [Page08 工作场景](ledger-history-part-02.md#d849-page08-working-published-handoff) [发布依赖](#d849-published-scenario-dependencies-20261125)
- <a id="d849-published-scenario-dependencies-20261125"></a>**逐页发布依赖续验**。D849 的 Page05、06、08、09、10、15 按各自授权节点及当前发布指针分别回读，包括 Page15 的两个节点，共七节点六工具。此次所读指针均为 `r=1;s=1;t=1;m=1`，各自场景均有九个正式模型。缺口已经在各页自己的发布场景中验证：Page05 缺 ResourceVersion，Page06 缺 ResourceUseDecision，Page08 缺 BidHandoff 且已有 ContentProject 缺 originalProjectScope，Page09 缺 TenderFollowup、TenderAddendum，Page10 缺 ApprovedPrice、BidSecurity，Page15 两个节点均缺 CheckFinding。这里只核了代表性读取依赖，未执行命令。平台责任方须先确定正式资源、模型身份和可授权查询的命名视图，再联验真实消费。
- **AW-07 · Page15 原登记的恢复条件。** 两个正式节点缺 `CheckFinding` 的已读证据继续适用。补同版 `originalFindingRegistration` 后，以当前人的 DataView 按原 `projectId + checkRef + requestKey` 精确查询，核可读的原登记键、问题键和请求摘要。只有完整查询成功且为零行才返回 `UNKNOWN`。缺模型、缺视图及查询失败均保留错误。零问题覆盖须读到正式登记记录、匹配摘要及显式空问题键。尚缺可复用的原检查键、请求键及对应摘要，当前无新增服务请求。 [原登记读取](../../../src/views/features/application/smart-bid/collaboration/tasks/bid-finding-registration-reader.ts)
- **Page07 跨项目资源调配**。通过 D849 正式授权导航回读 Page07，实际指针为 `r=5;s=4;t=4;m=3`，发布回执为 `READY`，三工具文件及九个已发布场景模型均可装配。正式规则声明 `bid.resources.checkAllocation` 和 `bid.resources.checkRelease`，按菜单路由元信息调用生产宿主准备函数未选中宿主。现有独立准备函数依赖外部注入的占用快照及原调配义务读取器，生产调用未提供这两项。三份定向夹具共 47 项通过，实服未读取原调配记录或执行动作。服务责任方需给出按租户、项目、资源版本及原申请精确定位的授权占用核对结果，按原调配键回读完整义务及终止证明，并确认调配和释放的服务端条件提交、原回执与精确回读合同。跨项目容量与排他检查归服务端，浏览器消费本次授权结果。
- **Page07 浏览器重开**。用独立 Edge 会话登录，先从正式应用导航取得 Page07 的相对菜单地址，再由 `buildApplicationPath` 生成应用作用域内的实际地址。首次打开和整页重载均在目标路径渲染“跨项目资源协调”“资源释放前核对”两个区块，无页面加载错误。普通菜单调用缺占用或调配对象的引用，两项检查按钮均隐藏。初次探针误把相对菜单地址当成完整地址，实际落在应用首页，已按正式路径复验。浏览器验证覆盖入口、渲染和重新装配，未运行检查命令。
- **17 个配置节点的浏览器复核**。在正式目标路径及场景参数一致的前提下，分批确认 16 个节点挂载 `SparkPageRenderer`，包含本次 owner 修复的 Page11、Page19，以及 Page15 的两个节点和 Page18 的三个独立导航节点。初验有 Page10、13、17、18 加载超过观察窗口，后续实证均渲染。唯一稳定失败是 Page05，正确菜单路径及场景下显示“页面绑定的视图不存在”，指向 `D3BBA1F0780056C837AC35E9825CAD5A@ResourceVersion@versionHistory`。与该页正式发布场景缺 ResourceVersion 的回读一致。数据空间及服务责任方须确认正式资源版本模型、当前人可授权的 `versionHistory` 视图和原件读取合同，再由页面消费和重验。此条记录普通菜单路径的只读浏览器证据，未验业务命令或回执。
- **D3 模型登记与工作配置实服对照**。从 Page05 正式授权入口定位目标空间，通过设计器正式 `Base_DataSet` 和 `Base_DataModel` 默认 DataView 查询同一空间。服务确认空间唯一，模型总数和载入数均为九，九个 `Name` 字段均可读。Page05 发布版 `r=1;s=1;t=1;m=1` 和工作版各装配九表，同样缺 ResourceVersion、AuthorityGrant、ResourceUseDecision、BidHandoff、TenderFollowup、TenderAddendum、ApprovedPrice、BidSecurity、CheckFinding。两版 `ContentProject` 均仅有 `default/projects/selectedProject`。这确认缺口已在 D3 的授权模型登记与工作配置出现。资料责任方需确认原企业资料所在空间、正式模型身份、`versionHistory` / `originalVersion` 查询及原件读取合同，再确定页面调用如何引用该来源。
- **发布前的视图引用校验缺口**。使用 Page05 正式导航记录和原发布文件，只读对照 [发布调用校验](../../../src/views/features/application/application-function-management/ui/page-design/use-page-design.ts#L36) 与 [PageRuntime 物化](../../../packages/spark-project-model/src/page/runtime-page.ts#L292)。工具调用校验接受该规则和场景集合，内存重建并解析出的清单与发布摘要一致。正式场景装配成功，控制项 `ContentProject@selectedProject` 可解析，`materialize()` 拒绝 `ResourceVersion@versionHistory`。发布代码在读取场景文本或 Dataset Plan 后进入快照流程，当前缺对声明视图的存在性检查。候选平台修复点在首次快照前，按同一批捕获的工具规则和场景版本复用正式视图解析语义，覆盖两种发布来源。原指针、原回执及发布恢复仍沿既有链路。此次未执行发布操作，平台改动另行批准。

<a id="smartbid-production-request-and-registration-20261125"></a>

### 2026-11-25 SmartBid 制件输入与登记回执隔离对照

- **动作 40 候选制件准备。** 经正式候选、清单、节点成员和固定基线 DataView 链，读取候选 C 并核其内容根。挂起首个查询时，同时把调用方选择和制作请求换成另一修订、请求键及输出格式。候选查询仍按 C 读到原记录，制件准备却以新修订、新请求键和新格式生成可用请求，并带 C 的根摘要。仅换请求端修订会被一致性检查拒绝，原作用域失效则在读取制作证据前停下。稳定输入正常，四例零保存。该候选准备函数当前只见测试调用，Page12 正式制作接入仍缺。 [候选制件准备](../../../src/views/features/application/smart-bid/authoring/model/review/production/candidate-production-reader.ts#L13)
- **Page12 的正式调度逻辑与仓内工作规则。** 使用仓内三文件、真实 PageRuntime、生产宿主选择和标准按钮，在隔离路由中点击「核对原制作结果」和「核验待登记签后件」。选中的通用宿主在业务 owner 之前均报 `SMART_BID_PAGE_ACTION_COMMAND_REQUIRED`。签后件及纸件提交仍可独立进入动作 41。轮次正常结束但无动作回执，以及轮次回传中断两组，命令 owner 调用为零，两个按钮均提示「登记已提交」。确认回执的对照由内存 owner 各接纳一次，实际派发的业务参数仅含选择引用，未通过被拒的制件核验入口。此证据覆盖仓内规则与当前宿主，实际部署仍需 Page12 的授权节点、同版发布与原制作、文件来源合同。 [通用宿主](../../../src/views/features/application/smart-bid/authoring/ui/entry/publication/smart-bid-page-call.ts#L100) [工作规则](../../../src/views/features/application/smart-bid/authoring/page12/rule.json#L8) [按钮结果处理](../../../packages/spark-component/src/page/actions/action-executor.ts#L563)
- **共用消费者。** Page13 的「提交冻结」及 Page15 的「提交问题或检查覆盖登记」也按仓内实际规则、标准按钮和生产宿主验证。两组均返回 `NO_ACTION_RECEIPT`，命令 owner 零调用，页面仍给出对应提交成功提示。修订应在 SmartBid 共用动作回执合同落地，保留其他宿主的提示语义，并由各业务 owner 提供本次原请求的证据。 [交付验收](../../../docs/smart-bid/delivery/delivery-acceptance.md#production-request-and-registration-proof)
- **当前状态。** 4 项候选准备、3 项 Page12、2 项跨页对照通过，既有 5 文件 84 项、主仓类型检查、四处定向 ESLint 和文档门禁通过。本轮只更新文档。业务动作、消息回传和命令回执用内存传输，未请求实服或在线模型，未生成真实文件或写真实登记。
- **2026-11-26 固定供审输入。** 主仓保留原候选和证据 DataView 链，在首次异步读取前固定候选、预期项目头、册、制作请求键、工具版本和嵌套输出选项。两个反例在原候选查询、制作证据读取挂起期间分别修改调用对象。改前前者将原根摘要交给新修订，后者在返回原证据时错误拒绝原请求。修订后原证据按所选候选读取，准备请求保留原键和原输出，无业务写入。候选、制件准备、原内容渲染及宿主 6 文件、81 项和目标 ESLint 通过。正式 Page12 宿主、实发制作和文件回执持续单独验收。 实施方案 `plan-smart-bid-candidate-production-input.md`
- **2026-11-26 实际配置动作反馈候选。** 挂载第 12、13、15 页仓内三文件、正式 `PageRuntime` 和标准按钮，通过生产宿主、生成 ClassModel 及本地轮次进入命令 DataView。命令视图在渲染就绪后取得当次有效准备结果。轮次无动作、工具中断各三组，改前零业务派发却出现提交成功。三个真实正对照各取得一次原命令回执。候选限制只有取得原业务回执的结果进入成功分支，缺回执或中断继续显示对应错误，九项隔离通过。候选尚未接入主仓。 实施方案 `plan-smart-bid-standard-action-receipt.md`
- **主仓接入。** 标准动作宿主已消费原回执；与命令归属合并回归后 140 文件、935 项通过，覆盖现有普通宿主动作。实服动作前置、原件与原结果独立重开仍分别验收。 实施方案 `plan-smart-bid-standard-action-receipt.md`

<a id="smartbid-published-action-call-scope-20261126"></a>

**正式标准动作的应用与主场景。** 生产 PageRuntimePool 选择入口时，三组其他应用的同名标题或复用标识在旧选择器中触发 SmartBid 输入错误。另有三组正式 PageRuntime 分别携带错主场景、错项目及错当前人，旧标准动作宿主都接纳。公共选择器先核执行应用，标准动作宿主在创建派发器前核显式主场景和会话提供的项目、登录人。已声明的伴随场景保留。真实第 12、13、15 页仓内规则、标准按钮、生成 ClassModel 和命令 DataView 的已确认、无回执及回传中断回归均保留。实服授权节点、制作及登记服务的原结果、文件与回执仍按现行交付计划验收。 [正式入口](../../../src/views/features/application/smart-bid/authoring/ui/entry/publication/smart-bid-page-call.ts) [发布动作回归](../../../tests/app/services/smart-bid/operation/agent-module/smart-bid-page-call.test.ts)

**固定版验收。** 六项反例转绿，实际 SmartBid 宿主及发布调用 7 文件、120 项，目标 ESLint 和隔离生产构建通过。ClassModel 正式生成，生产分片及三份生成文件与原件核对一致。根 `verify` 和全仓 775 文件、12,740 项均退出 0，测试 692.26 秒，4,352 份工程输入指纹一致。主仓提交 `c5542cabd`。本轮没有实服调用。 [度量](../../ai-code-metrics.md#2026-11-26-smartbid-标准动作宿主执行域)

<a id="smartbid-action-receipt-identity-20261126"></a>

**SmartBid 核对原业务回执。** 在真实命令 DataView 分别返回相同命令主键及不同的业务请求键、项目或实参，旧消费层均返回成功。实际第 12、13、15 页的标准按钮各派发一次，取得错业务键的回执行便显示提交成功。修订先核本次同表同视图的单笔新增结果，再核原命令主键，逐项比较回执行提供的原输入成员。规范 JSON 比较允许对象成员换序。三组错配仍只派发一次，页面进入待核验反馈。原 DataView 保留自己的保存接纳结果，正式服务响应字段、按原请求核对终态及独立重开仍须单独验收。 [命令 owner](../../../src/services/smart-bid/operation/agent-module/smart-bid-runtime-action-owner.ts) [原回执对照](../../../tests/app/services/smart-bid/operation/agent-module/smart-bid-runtime-action-owner.test.ts) [实际按钮回归](../../../tests/app/services/smart-bid/operation/agent-module/smart-bid-page-call.test.ts)

**固定版验收。** 六项反例转绿。SmartBid 实际消费者 21 文件、169 项，定向 ESLint、正式 ClassModel 和隔离生产构建通过。根 `verify` 与全量 775 文件、12,746 项均退出 0，测试 686.17 秒，4,352 份工程输入指纹一致。主仓提交 `61109c6a2`。本轮没有实服调用。 [度量](../../ai-code-metrics.md#2026-11-26-smartbid-原命令回执归属)

<a id="smartbid-command-owner-preflight-20261126"></a>

**SmartBid 开轮前的命令 owner。** 在正式 PageRuntime 与实际 ClassModel 工具路径中，缺失、未绑定、尚未查询及多个候选四组原路径均已开轮，原视图被替换时还会将请求派发给新视图。现由原命令层在开轮前挑出唯一正式命令视图，核当次可新增、查询状态及原未决情况。摘要返回后和实际工具派发前复核同一对象。四组没有开启轮次，替换对照没有业务派发，条件恢复后的显式调用取得一次正式夹具回执。同键的既有结果未知继续保留，另外的请求也不会借原未决视图开启轮次。 [命令 owner](../../../src/services/smart-bid/operation/agent-module/smart-bid-runtime-action-owner.ts) [Agent 派发](../../../src/services/smart-bid/operation/agent-module/smart-bid-agent-dispatch.ts) [实际轮次回归](../../../tests/app/services/smart-bid/operation/agent-module/smart-bid-agent-dispatch.test.ts)

**固定版验收。** 改前五项反例失败，改后全部通过。SmartBid、正式页面和发布调用 22 文件、178 项通过，定向 ESLint、正式 ClassModel 生成和隔离生产 Vite 构建通过。生产运行分片及两个 ClassModel 分片和清单均按原字节核对。`pnpm run verify` 和 `pnpm run test:run --maxWorkers=6 --silent --reporter=dot` 均退出 0，775 文件、12,751 项通过，测试耗时 699.78 秒，4,352 份工程输入指纹一致。主仓提交 `7f2c95e12`。本轮仅隔离验证。正式部署后的原命令视图、当前人动作授权、服务回执、精确回读、独立重开及下游消费继续待实服。 [度量](../../ai-code-metrics.md#2026-11-26-smartbid-开轮前确认命令-owner)

<a id="smartbid-page18-input-owner-evidence-20261125"></a>

<a id="spark-data-command-cancellation-20261127"></a>

**2026-11-27 命令保存的取消统一到 SPARK Data。** Page18 实际工具与命令 DataView 复现两处改前失败：命令行暂存后取消仍保存，进入保存后请求摘要期间取消仍派发。域内候选只拦第一处，已撤回候选暂存并停止旧版本全量。统一实现沿原命令 DataView 核对执行生命周期，在请求证明就绪后、正式命令 owner 调用前复核。只撤经过证明尚未派发的原草稿及其对应保存日志，保留其他草稿。收到原回执继续结算，丢回执保留未确认并拒绝同视图新命令。原已占用的命令键不会覆盖另一行。SmartBid 传信号和原身份检查，仅对业务回执字段做校验。 [公共命令入口](../../../packages/spark-data/src/data-set-command/data-set-command-view.ts) [原业务 owner](../../../src/services/smart-bid/operation/agent-module/smart-bid-runtime-action-owner.ts#L44)

**隔离证据。** SPARK Data 62 文件、1,479 项，SmartBid 与缓存删除消费者 10 文件、90 项通过。公共入口按同视图执行资格及原暂存行身份限写。并发提交尚在等待回执时，第二笔在暂存前拒绝。同键替换无论是否伴随取消，旧调用均零派发并保留新行。三条对照改前均失败、改后均通过。正式生成 1,527 个分片，生产构建与相关分片原字节一致。固定工作区根 `pnpm run verify` 与 `pnpm run test:run --maxWorkers=6 --silent --reporter=dot` 退出 0。全量 777 文件、12,824 项，测试 670.50 秒，4,370 份工程输入指纹前后一致。公共命令、消费入口、回归与对应生成物已提交 `8c41e7d78`。实服原回执及独立重开继续按正式合同验收。 [度量](../../ai-code-metrics.md#2026-11-27-spark-data-命令取消)

### 2026-11-25 SmartBid Page18 实参回读与动作回执归属

- **实参错配。** 经实际 Page18 脚本宿主、派发器、ClassModel `ContextManifest.回读本步输入`、当前 PageRuntime 的正式命令 DataView 和页面回读入口运行。内存工具回调保持操作、项目、实例及请求键，只把业务输入的试次引用从 A 换成 B。原 owner 按 B 执行一次并返回回执，页面仍返回 `ACTION_APPLIED`，显示 A 为实际输入。使用已生成的 ClassModel 清单和分片，通过实际 Agent 工具执行再现同一结果，仅替换轮次 I/O 和命令传输。相同参数、等价字段顺序通过，换请求键在派发前拒绝。另一组只改提示内容，owner 亦收到修改后的内容，页面派发结果保留原提示。 [派发归属校验](../../../src/services/smart-bid/operation/agent-module/smart-bid-agent-dispatch.ts#L56) [回读取值](../../../src/views/features/application/smart-bid/authoring/model/operation/content-operation-parameter-reader.ts#L56)
- **回传失败覆盖了原回执。** 保持同笔输入，原 DataView 确认一次命令并持有原回执。随后模拟工具结果回传中断，生产派发器返回 `SSE_UNKNOWN` 和 `dispatched:false`，未带已取得的命令回执。Page18 原动作回执读取拒绝。实际 Agent 回传回调内的中断也复现。命令只执行一次，未发业务重试。 [回传失败分支](../../../src/services/smart-bid/operation/agent-module/smart-bid-agent-dispatch.ts#L120)
- **待审处置。** 工具按原试次冻结输入，进入方法前核对同版参数及允许的转换。错配时在原 owner 前停止。回读以执行端实际接纳的参数和独立证明为准，区分待发清单与实际调用。轮次回传与业务动作分别结算，保留已接纳的原回执及当前查询权，未知沿原试次查询。按原请求键独立重开和下游验证还需正式服务合同。 [阶段三验收门槛](../../../docs/smart-bid/delivery/delivery-acceptance.md#page18-owner-evidence)
- **验证。** 6 项内存工具回调对照及 3 项实际 ClassModel 工具链对照完成，既有 11 文件 32 项通过。主仓类型检查、四处责任源码定向 ESLint 和文档门禁通过。仅注入本地轮次和命令传输，未调用实服、模型或真实业务动作，产品与测试源码未改。
- **2026-11-26 命令归属候选。** 主实例的派发器在首个异步前捕获完整命令及规范编码并占用本次槽。工具输入和原规范文本不符时拒绝派发，保留同值不同字段顺序。实际 PageRuntime 与正式命令 DataView 夹具复现换实参、换提示、调用方原对象在摘要期间变化、第二调用在摘要期间进入四项错误，候选对照六项通过。另用正式生成的 ClassModel 目录和分片、实际 Agent 及 `model_script` 运行三项。改前换内容由 owner 接纳一次，候选拦截且工具原结果回传错误。原样和同值不同键序各得到原回执。候选三项通过。未修改主仓派发源码，原回传中断、同请求重复执行和独立重开仍有各自的验收缺口。 实施方案 `plan-smart-bid-agent-command-capture.md`
- **2026-11-26 原回执与工具回传分离候选。** 在实际 Agent 及生成的 ClassModel 工具路径中，命令 DataView 接纳 `ORIGINAL` 一次后，工具结果回传回调抛出中断。改前仍以 `SSE_UNKNOWN` 覆盖原回执。候选保留同笔已确认回执和独立回传错误，Page18 读取原回执返回原键，累计命令派发一次。候选四项通过，正式服务跨实例核验、同键判重及实际部署回执待证。 合并实施方案 `plan-smart-bid-agent-command-capture.md`
- **主仓接入。** 实际工具套件使用已生成 ClassModel、正式 PageRuntime、实际命令 DataView 和本地轮次传输，替换原测试中的 Agent 注册及执行替身。当前派发槽先冻结输入、再等待摘要，原方法实参与待发规范文本一致才进入 owner。工具回传失败保留已确认回执和中断错误。主仓专项及后续联合验证通过。 实施方案 `plan-smart-bid-agent-command-capture.md`

<a id="smartbid-page18-original-request-continuity-20261125"></a>

#### Page18 同请求的重复调用与并发入场

- **同一试次执行两次。** 使用实际 Page18 脚本宿主、Agent、生成的 ClassModel 工具链及当前 PageRuntime 中的命令 DataView，替换轮次 I/O 和命令传输为内存夹具。对于「冻结本步输入」，已确认后再次发起，或者首笔已确认但回传中断后再次发起，同一业务 `requestKey` 均开启两个轮次、调用命令 owner 两次。单轮内连续接到两次同键同参工具调用，也执行两次，页面仅返回最后取得的命令回执。提交行上业务键始终相同，命令适配层的两份请求证明各取新建命令行的主键，未调用原结果核验。 [派发器](../../../src/services/smart-bid/operation/agent-module/smart-bid-agent-dispatch.ts#L56) [命令请求证明](../../../packages/spark-data/src/data-set-command/data-set-command-view.ts#L178)
- **原命令自身未确认对照。** 首次命令传输丢回执，原 DataView 保留待核验。页面返回 `NO_ACTION_RECEIPT`。再次触发仍打开第二个轮次，DataView 阻止第二次业务派发，原结果核验次数仍为零。原 DataView 的保护只在当前捕获生效，独立重开后的正式请求查询与服务端判重仍待合同。
- **并发受理与回执错位。** 两次调用均在同一派发器中等待摘要，模拟放行顺序让第二次先结算。两次都进入轮次并分别到达原 owner，先发的调用随后返回 `NO_ACTION_RECEIPT`，尽管夹具已确认其命令。后发调用在首轮进入调度后才启动的对照，会在第二轮派发前得到 `SMART_BID_AGENT_DISPATCH_BUSY`。忙状态检查位于摘要等待之前，原试次并发槽位在等待后才占用。 [并发检查与登记](../../../src/services/smart-bid/operation/agent-module/smart-bid-agent-dispatch.ts#L103)
- **2026-11-26 单轮原命令候选。** 在现行生成 ClassModel `model_script` 内连续调用两次相同参数的方法。仅修输入锁定与回传的候选仍派发两次，两个正式命令键各异。加入同一派发槽复用该笔命令的 Promise 后，仅派发一次，原回执保留，合并实际工具链五项通过。新轮和独立实例跨次判重继续依赖原请求和权威服务合同。 实施方案 `plan-smart-bid-agent-command-capture.md`
- **2026-11-26 当前 PageRuntime 原请求接入。** Agent 轮次前按同实例的场景、项目、动作和业务请求键占用派发资格。命令进入 owner 后，同键新轮在传输前拒绝，回执及未知状态仍归原 DataView。首次明确未进入 owner 时释放资格。实际生成工具链中，已确认、回传失败及原 owner 回执未知三组改前均重新开轮，改后另外构建派发器或改变实参也不能重新派发。不同请求及轮次未进入 owner 的原请求可继续。原已确认回执可沿原页面读取。原权威结果及独立实例判重仍待实服合同。 [共享派发器](../../../src/services/smart-bid/operation/agent-module/smart-bid-agent-dispatch.ts) [生成工具回归](../../../tests/app/services/smart-bid/operation/agent-module/smart-bid-agent-dispatch.test.ts)
- <a id="smartbid-action-owner-admission-release-20261130"></a>**2026-11-30 · SmartBid 命令未接管时的原请求恢复。** 现行方案要求同一 PageRuntime 内原命令 owner 接管后保留派发资格，明确未进入 owner 才释放。沿实际 Agent、生成 ClassModel、命令 DataView 与 SPARK Data 提交链，分别在暂存后取消、命令证明计算中取消、原视图不再唯一时停止；另从同一个正式 ClassModel 模块方法直接调用。改前四例首次均未进入资源提交器，恢复条件后手动以相同业务键重试，均错误报 `SMART_BID_AGENT_ORIGINAL_REQUEST_ENTERED`。首次失效点在派发槽以工具执行 Promise 已创建作为接管依据，SPARK Data 此时仍可能停在最后一次派发校验之前。 [现行方案](../../plan-smart-bid-agent-command-capture.md) [派发槽](../../../src/services/smart-bid/operation/agent-module/smart-bid-agent-dispatch.ts) [命令保存边界](../../../packages/spark-data/src/data-set-command/data-set-command-view.ts)

- **隔离修订与接续。** 候选在 SPARK Data 即将调用本次资源 `submit` 时发出同步通知，Agent 轮次和直接模块方法均据此结算原派发槽。四项明确未接管的重试各只派发一次、返回原业务键和回执，旁支草稿保留。原命令已确认、工具回传中断、业务回执丢失和实际提交期间取消仍拒绝新轮，累计只派发一次，未自动读取或重提。候选共 8 套 196 项通过，覆盖发布动作、命令 owner、SPARK Data 命令和审批追加；四份虚拟源文件 TypeScript 检查和主仓根类型均通过。四个目标在当前主仓与实际远端 `b2f50fc98` 内容一致。接入需将 `DataSetCommandExecution` 的可选接管通知和 SmartBid 原 owner 文件纳入批准范围，随后正式生成 ClassModel 并执行定版门禁。同实例接管标记不证明服务收到请求。跨实例的原请求权威终态、精确回读和下游消费继续待服务及实服验收。本轮只更新台账。 [原 owner](../../../src/services/smart-bid/operation/agent-module/smart-bid-runtime-action-owner.ts) [生成工具和回执回归](../../../tests/app/services/smart-bid/operation/agent-module/smart-bid-agent-dispatch.test.ts)
- **2026-11-30 · SmartBid 前端 Agent 实服边界。** 使用已登录生产预览进入正式 D849 Page18 节点 `103B5B906078444E33120DEBB4938F3C`。目录按钮经真实 PageRuntime、宿主与正式 ClassModel manifest 返回 `count=2, reachable=2`。随后以只读动作 01、目录 `SmartBidOperationModule`、唯一请求键 `smoke-agent-guide-20261130-001` 试派发；owner preflight 明确返回 `SMART_BID_ACTION_COMMAND_REQUIRED: 0`，资源时序未出现 `/api/ai/turns`、SSE connection 或 append，命令 owner 未接管，业务提交和重放均为零。实服 D3 只读设计目录确认仅有 `WorkingDraft`、`Baseline`、`Requirement`、`RevisionSnapshot`、`ContentRevision`、`FactVersion`、`ContentNodeVersion`、`TenderRecord`、`ContentProject` 九个数据库模型，没有 `SmartBidAction/Operation/Command/Receipt`。源码、已发布 D3 场景及宿主绑定也没有 SmartBid command `DataTable/resourceId/submit/readback` 合同，隔离夹具中的 `smart-bid:action` command DataView 不能代替实服配置；因此 `SmartBidOperationModule` 服务注册、业务 owner 回执、原键回读和独立重开仍未验证。恢复前由数据空间/服务责任方交付正式 command table、唯一命名视图、resource binding、submit DTO、当前人权限及 requestKey 回读合同，再单独批准部署与五入口 smoke。 [阻断计划](../../plan-smartbid-frontend-agent-connectivity.md)

- **Page18 实际配置动作回归。** 载入原 `rule.json` 中「派发当前操作」描述，经过原标准动作执行器、正式脚本宿主、生成 ClassModel 和实际命令 DataView。仅替换轮次和命令传输。本次首次操作展示 `ACTION_APPLIED`，再次触发显示原请求已进入错误，共一轮、一项业务命令，未出现第二次成功反馈。
- **同实例固定版验收。** 共享生成工具定向 12 项，操作与正式宿主 21 文件、157 项通过。根 `verify` 及全量 772 文件、12,607 项退出 0，测试耗时 581.41 秒，119 份工程输入指纹一致。生产分片含原请求保护和对应 ClassModel。提交 `927d68a81`。
- **Page18 交接来源隔离。** 「核对原试次交接」检查项目、试次标识及输入摘要。当前宿主以本次派发记录的摘要确认来源，原实参与已确认的业务回执仍由本次运行提供。独立重开得到 `HANDOFF_UNVERIFIED`，保留原请求、会话与轮次线索。查看原实参或回执需要正式来源，返工预览只提示待补证。工具回传中断用例使用生成 ClassModel、实际命令 DataView 与两个独立的 PageRuntime，原宿主有一次命令提交，重开查询线索时有零次提交。SmartBid 操作与正式宿主回归 21 文件、157 项通过。 [配置](../../../src/views/features/application/smart-bid/authoring/page18/rule.json) [来源校验](../../../src/views/features/application/smart-bid/authoring/ui/entry/content-operation-script-host.ts) [回归](../../../tests/app/services/smart-bid/operation/agent-module/smart-bid-agent-dispatch.test.ts)
- **独立重开仍缺正式读取来源。** 服务方需明确按原业务请求键读取的 DataView 资源、当前登录人授权、SSE 会话／轮次与业务命令 owner 的正式对应键，以及原实发参数和业务回执的不可变字段。随后从独立授权会话精确读回原试次，核对当前人权限、业务回执及下游返工消费。当前隔离阶段无实服请求或业务数据写入。 [验收要求](../../../docs/smart-bid/delivery/delivery-acceptance.md#page18-owner-evidence)
- **交接来源固定版验收。** 原配置按钮展示原宿主实参与回执、独立重开补证提示。运行代次变化后原读方法失效，重新核对回到待补证。两组附加隔离对照通过。根 `verify` 和全量 772 文件、12,607 项退出 0，全量耗时 590.63 秒，126 份工程输入指纹一致。Vite 隔离构建包含目标分片，ClassModel 分片与生成原件的 SHA-256 一致。主仓提交 `8546c972a`。 [五层架构指南](../../../docs/architecture/technical-architecture-guide.md#54-当前证据边界与待核事项)
- **验收与状态。** 4 项实际 ClassModel 对照、2 项并发受理对照与既有 12 文件 63 项回归通过。主仓类型、四处源码定向 ESLint、文档门禁通过。隔离结果只证明前端调用及回执，实际服务会否拒绝重复请求、如何查原结果仍待合同。本轮只更新文档，无实服调用、在线模型调用或真实写入。 [同请求验收](../../../docs/smart-bid/delivery/delivery-acceptance.md#page18-owner-evidence)

<a id="d849-page05-authority-host-and-original-20261125"></a>

### 2026-11-25 SmartBid Page05 的资料宿主与原件合同

- **模型与宿主是两个独立前置。** 用仓内 Page05 原三文件、正式 manifest 构建器和 PageRuntimePool 基于内存发布三组对照。缺 `ResourceVersion` 组在物化拒绝。使用读者定义的 `versionHistory`、`originalVersion` 补齐夹具后，同一规则物化成功，但生产 `preparePageCall` 不为 Page05 绑定宿主。调用 `bid.resources.readHistory` 由正式页面上下文返回 `PAGE_HOST_COMMAND_UNAVAILABLE`，实际资料查询为零。现行生产分派无 Page05；`authorityScenarioViews()` 目前只见测试消费者。 [生产分派](../../../src/main.ts#L411) [SmartBid 分派范围](../../../src/views/features/application/smart-bid/authoring/ui/entry/publication/smart-bid-page-call.ts#L38)
- **按原键读取登记元信息的对照。** 显式注入现有 `preparePublishedResourceVersionCall()` 并提供受控的夹具 `resourceId`，按原视图读到两版历史，点击旧版只查对应 `originalVersion`，原生行键和不可变版本 ID 匹配。现有读取器返回版本、权利、出处、有效期及可读附件数量；没有从该版本读取原件正文、附件身份或字节。正式宿主须从当前人获准的资料目录选择取得 `resourceId`，正式导航和发布证明核对工具和场景。 [宿主资料绑定](../../../src/views/features/application/smart-bid/authoring/ui/entry/content-review-target.ts#L204) [版本读取结果](../../../src/views/features/application/smart-bid/authority/resource-version-reader.ts#L95)
- **原件承接。** 参考实现使用企业资料场景 `bid_knowledge_asset`，按原资料行读取附件清单，并以所选历史附件的 ID、大小和 SHA-256 校验字节。此控制路径明确了验收输入和输出。AppWorks 的 Page05 仍需资料及服务责任方确认 `ResourceVersion`、实际原件记录和对应版本的正式映射，以及当前人的文件读取权限。只有独立打开历史版并按该版的正式附件标识与摘要核读，才算原件消费完备。此次没有查询企业材料或下载实服内容。现有登记读取、路由准备和页面分派回归 3 文件 54 项通过，三组发布对照独立执行。 [Page05 交付要求](../../../docs/smart-bid/delivery/pages-scenarios.md#bid-page-05)
- **开发工作台文件读取实服复核**。以正式授权的 D849 Page11 为目标，在工作台 `ProjectWorkspace` 和正式蓝图 DataSet 中使用现有 `ProjectToolFile` adapter。已声明的 `default` 视图与动态装配的目录、三个工作文件、manifest 五个视图共存。目录回读 16 项，含三工作文件及工作 manifest；各文件经同一表的对应 DataView 校验行身份，三工作文件逐一核实与 `r=3;s=3;t=3;m=3` 的发布 SHA 一致，工作 manifest 的工具身份与来源摘要也一致。各视图无编辑或未决保存，仅核工作台数据层的真实读取，工作台写入、补偿及模型改名上线回读仍待明确测试对象和相应授权。
- **设计器与预览实际消费**。按 D849 Page11 的授权工具身份，从正式数据空间设计会话的元数据 DataSet 派生 `ProjectToolFile` 查询视图，再以项目蓝图场景中的同名声明视图开启独立预览。两边按工具、文件名和工作版本读回一条同键 `rule.json`，原文一致。设计 owner 报文本可写，预览 owner 报不可写，关闭预览只释放预览实例。两边无编辑或未决保存，这次没有验证后端接受写入。
- **模型改名依赖实服预检**。以 Page11 正式授权节点的主场景定位 `WorkingDraft` 唯一元数据行。数据空间设计宿主装配正式蓝图 DataView 并由同一 PageRuntime 接管后，调用现有改名工具依赖预检。预检的两个真实文件请求读取 Page11 发布版，识别 `r=3;s=3;t=3;m=3` 仍引用旧注册名并拒绝继续。确认元数据无编辑，未改模型、文件或发布指针。一次未注入正式蓝图 owner 的离线宿主启动被守卫拒绝，该次不计为实服产品断点。
- **当前状态**。`pnpm run verify` 退出 0，另独立复验已装配表上的 manifest 保存用例通过。修复后的根 `pnpm run test:run --maxWorkers=6 --silent` 退出 0，772 文件、12,352 项通过。会话代际修复仍是独立批次，D849 业务验收与完整迁移总体验收继续开放。

### 2026-11-25 平台优先复核：正式发布文件与会话代际

- **实服只读证据**。由已登记的本地 Vite 网关运行正式宿主模块。测试会话登录成功，企业目录请求未带 `X-AppId`，切入 D849 后请求应用正确。读到 28 个正式蓝图节点、17 条配置工具节点引用、14 个唯一工具。装配后的导航合计 40 项，含宿主补入的节点，其总数与正式授权返回数口径不同。未做业务写入或权限变更。
- **当前发布阻断**。Page11 与 Page19 的正式导航回执均已进入 manifest 读取及身份校验后的工具文件阶段。两页的文件依赖返回 `DATA_VIEW_QUERY_IDENTITY`，公共回执为 `MANIFEST_MISSING`、原因“发布工具文件不可读”，无文件 proof。历史 14 套工具的发布回读保留；当前运行入口的文件可读性另行复验。浏览器宿主不可用，页面渲染、点击和独立重开待验。
- **责任边界**。正式场景装配器在 `ProjectToolFile` 模型表注册查询 owner，后创建的视图继承该 owner；运行文件读取调用 `getOrCreateFileResourceView` 又尝试绑定实例 executor，触发 DataView 的 owner 唯一性保护。优先核定一条从正式装配到版本快照、publication proof 和 PageRuntime 的读取路径。编辑、创建、删除或补偿各入口先确认其实际装配与捕获合同；修复保留 owner 唯一性。
- **影响面续核**。发布运行和开发工作台都通过 `loadLowcodeRuntimeScenario` 装配同一蓝图场景。工作台创建、删除和补偿使用该 DataSet 的目录及文件命名视图，发布编辑器另在该表打开 manifest 视图。目录视图当前继承表 executor 后又绑定目录 adapter。现有表 executor 只识别三种工具文件并禁用创建和删除，因此修复需在首次装配时按正式操作区分目录、工作文件、manifest 和只读快照。逐入口验证缺文件、精确版本、当前租约及原未决回执。运行测试当前用未绑定 owner 的 DataSet 替代生产场景装配，后续回归应保留生产表级绑定后再走正常发布入口。此条为源码影响分析，工作台写操作尚未在实服派发。
- **会话代际缺陷**。独立离线夹具延后旧刷新响应。调用正式前端 `logout` 后本地认证态为 false，放行旧响应后 `refreshSession` 成功且本地认证态恢复 true。刷新写入前缺少当前会话复核，位于宿主平台认证层。另核新登录与旧退出回包的写入时序，再确定同批范围。
- **会话代际续验**。经 `LowcodeApi` 及实际请求拦截器注入离线延迟传输，复现三条独立时序：后发登录先完成后，旧登录响应覆盖新会话；新登录完成后，旧退出响应清空新会话；换会话后发起的新刷新复用旧刷新的 promise，旧回包覆盖新会话。同会话的并发刷新仍合并。此次未访问实服认证端点，证据归入平台会话修复草案 `plan-platform-session-generation.md`，待明确批准。
- **工程证据**。上一轮全量 `verify:rules` 退出 0，含 ClassModel 50 项及 95 条待审薄页诊断。字典专项 6 文件 201 项通过。当前追加平台 API、授权导航与文件缓存专项 3 文件 125 项通过。这些用例未覆盖上述正式装配后再绑定的路径和离线旧刷新回包反例。

### 2026-11-25 完整迁移与 SmartBid 持续目标复核

- **范围和基线**。由主仓 `main` / `40247df53` 接续本台账完整 20 包、四文件推广和 SmartBid 交付。五层治理保留范围，按正式服务前置和已批准实施范围推进。后续证据沿业务语义、当前调用链、离线验证、实服回执与消费记录。
- **发布校准**。D849 以[第二轮实服发布记录](ledger-history-part-12.md#smartbid-d849-publication-20261122)为已知证据，14 套已完成发布回读。Page12/14 的父节点新增许可、各页独立重开及业务回执保持待核。[架构审计](../../../docs/architecture/project-architecture-audit.md)已替换早期结论；本批没有重新核实部署。
- **P0 外部依赖**。固定参考提交 `1147b00ee` 有报表设计及查看入口，两者均实际依赖 ReportHost 与宿主 runtime loader。主仓未找到对应引擎消费；第 15 包引擎承接仍需部署方确认运行资源、授权及模板覆盖和导出合同。增量入口见后续 D99 六页复核，候选语义参考已定位，当前部署版本与服务身份仍待核。 [六页对照](#d99-added-entry-reference-20261125)
- **第 02 包断点**。项目策划 DOCX 对话框未找到运行调用方，现有附件绑定函数明确拒绝写入，上传与绑定间仍缺正式原结果核验与补偿合同。入口恢复依赖该合同及可回读的归属；仅挂载对话框会开放无法确认的上传路径。
- **第 02 包 · DOCX 引用到正式 Agent 请求。** 沿 `useDevState`、策划输入、系统提示、正式 turn bridge 和低代码传输核实引用归属。隔离对照覆盖无短需求和已有短需求：`planningAttachmentRef` 进入本地策划输入及生成的系统提示，真实 `LowcodeRealtimeApi.startAgentTurn()` 交给传输夹具的 POST 正文只含 `agentId`、`sessionId`、用户 `message`，两个请求均无该引用。使用已装配正式项目根后 2 项通过，零实际网络。现有通用文件上传 ACK 返回路径及原文件字节核验依据，未登记项目策划所需的附件引用、项目归属和原结果；蓝图绑定仍为明确拒绝，正式导航未挂载导入对话框。待文件 owner 给出 DOCX 原附件身份和精确回读，蓝图 owner 给出引用持久绑定及独立重开，Agent 责任方给出在本次正式 turn 中解析同一授权附件的传递和确认合同。即使文件上传成立，当前可见请求体也没有此能力证据。 [附件入口](../../../src/services/project-planning/project-planning-attachments.ts) [蓝图绑定](../../../src/views/features/application/application-function-management/ui/blueprint-state/useDevState.ts#L1582) [现行 turn bridge](../../../src/services/ai/ai-turn-bridge.ts#L123) [正式传输](../../../packages/spark-ai/src/agent/conversation/transport/lowcode-realtime-api.ts#L177)
- <a id="appworks-docx-contract-checkpoint"></a>**第 02 包文档任务的现行合同复核。** 应用管理和蓝图工作台的导出入口当前能取得异步受理，wire 对照允许 `Result: null`。`SYSTEM_DOWNLOAD` 当前解码输出标题、路径、文件名和应用类型，未登记与受理回执共同使用的任务键。同人同类并发或重连后的下载不能按现有字段归到原请求。正式任务键、失败状态查询和按原任务获得产物继续待服务承接。此次只核源码和 wire 对照。 [导出合同](../../../backend-api-contracts/endpoints.ts#L1098) [受理测试](../../../tests/runtime/auth-nav/publication/project-blueprint-document-wire.test.ts#L43) [下载适配](../../../packages/spark-ai/src/agent/conversation/transport/lowcode-realtime-api.ts#L252)
- **2026-11-29 第 02 包 DOCX 部署文档复核。** 当前正式网关 `/api/v3/api-docs` 返回 OpenAPI 3.1.0，HTTP 200、共 353 个路径。Agent 建立 turn 的 `TurnRequestDto` 仅登记 `agentId`、`sessionId`、`message`，与现行客户端出站相符，未公开附件结构或原附件接纳回执。三条仓内文档导出路由 `exportSRS`、`exportDesignDoc`、`exportSDD` 均未出现在这份 OpenAPI。公开登记的租户迁移导出及文件 ID 下载未提供同一项目文档任务的接续关系。此次只证明当前部署文档的覆盖，未核三条历史路由真实可调用性。服务责任方须确认生产路径及工作任务受理回执，再提供原任务键、终态及精确产物读取。导入须确认附件身份、绑定与本次 turn 承接。实服仅取一次公开接口文档，未发起导入、导出、Agent turn 或下载。证据及文档指纹在 `artifacts/appworks-docx-deployment-contract/openapi-evidence.json`。
- **第 02 包导出 · 原任务和下载消费联合复核，待服务承接。** 以 `510bcbb5b` 的源码及隔离 HTTP、SSE 夹具核对。同项目同类两次受理，各实际进入夹具传输一次，返回完全相同的五字段回执。公共 SSE 桥接收到旧格式 `SYSTEM_DOWNLOAD` 后，以标题发给通用订阅，回调只剩文件负载，原消息类型和消息行键均未传出。按 `SYSTEM_DOWNLOAD` 名称注册的订阅及通知面板均未收件。同标题 `SYSTEM_ERROR` 的对照仍进入通知面板。专用解码器在当前源码中只有定义和测试调用。三套 21 项通过，使用原受理适配及公共事件桥，未发出实服请求。服务责任方需交付同一原任务键、重连后按键查终态及按当次授权读取原文件的合同。接入后从既有 SPARK Data 命令和文件 owner 联验两笔同类任务乱序完成、重连、拒绝读取及独立重开，按原任务核派发次数、回执和文件。 [公共事件桥](../../../src/services/sse-events.ts#L264) [通知消费者](../../../src/composables/useNotifications.ts#L168)
- **本次验证**。`pnpm run typecheck` 和 `pnpm run lint` 退出 0。Vitest 定向 7 文件 173 项通过，覆盖导航守卫、发布读取、场景装配、报表管理、审批办理挂载、SmartBid 页面调用与 DataSet 提交模式。浏览器访问宿主不可用，且本机未找到既有受保护登录凭据。本次实服未运行，只更新审计与台账。

### 2026-11-25 process notes 全清

- 删除最后三份过程性 `plan/research`：五层治理草案/研读与 spark-lowcode-api 退役研读。其可复用产品边界已迁入本台账、[架构审计](../../../docs/architecture/project-architecture-audit.md)，运行真源继续由源码、正式合同与 `AGENTS.md` 维护。
- `notes/` 只保留唯一实施台账与 AI 度量；历史过程不再作为活动计划入口，`AGENTS.md` 与包说明不再链接已删除过程文件。

### 2026-11-25 兼容 API 与重复测试清理

- 删除 source-input 的已退役静态兼容对象，所有生产组件与测试改用正式 `sourceInput*` 函数；删除仅供旧测试的 flow-workbench literal-user 过滤 helper 及 barrel export；字段工作区移除只服务旧调用方的 `DataSpaceModelFields.fieldIds`；数据库视图字段删除无引用 `HEADER_FIELDS` alias；业务路由只消费 Vue Router 正式 `components.default`。同步清除无任何消费者的 `page-design-leave-request-smoke` 四文件探针夹具。
- 删除整份弱化版 tab-runtime 复制测试、完全重复的 `events.off` 用例、被导航套件覆盖的旧 application-scope 文件及仅验证已删除 helper 的兼容用例；额外断言并入更完整测试。
- ClassModel 与 consumer ledger 已由正式生成器刷新；typecheck、定向 lint、137 项相邻回归、`verify:rules` 与全仓 lint 通过。

### 2026-11-25 过程档案二次清理

- 删除已被后续源码与本台账取代的 SmartBid 后端发布 `plan/research`、旧代码态研读和 Page06 恢复计划。原文件中的发布批次、late-route 修复、权限阻断及在线断点已分别记录于本台账；不再保留会继续声明 `implementing/blocked` 的平行活动方案。
- 保留当前仍有效的五层治理草案与研读、SmartBid 当前产品合同文档、唯一台账和度量。清理退役目录留下的空 `runtime/project-blueprint/realtime` 目录，不删除依赖、环境覆盖或本地工作区配置。

### 2026-11-24 业务页最终 owner 归并与精确 save journal

- **唯一 owner：**数据库目录复制/筛选、报表多记录、维度规则、蓝图 AI 候选与结果、Agent Workflow 节点输入及关联页面 caller 均改为标准组件 + SPARK Data；页面不再保留业务 rows、待保存输入、权限、receipt 或 unknown 的第二真源。
- **精确批次：**`DataSet.prepareSaveJournal` / `prepareSaveJournalPhases` 在预检和派发前绑定 batch、视图、原生 ID、selector、phase 与配置；相同选择器在准备后出现的新 dirty row 不进入原批，异步预检期间禁止 cancel/abandon，分阶段完成判断也只检查原捕获 ID。
- **恢复边界：**unknown 验证只解析当前 journal 视图、原 ID 与原 failure 对应的 capture，不接管同 DataSet 其他保存；明确 not-applied 可丢原捕获，原捕获已结算后的晚编辑释放为独立草稿。未知 abandon 只在原来源 attempt 已释放后允许，不宣称服务端回滚。
- **六域闭环：**表复制同步正式字段 metadata，proof view 绕开目录过滤并逐 rowid 回读；report 创建/修改按 dialog batch 取消或继续；维度整规则删除精确 settle/abandon；AI 共享子节点恢复同时保留“已确认候选 proof”，允许原预览完成并开放下一候选；WorkflowDesigns 仅从 scoped static input DataView 读取。
- **验证：**六域及 journal 聚焦 194/194；根测试 774 文件 12,358 项、workspace 包测试 155 文件 2,457 项；typecheck、全仓 lint（6 GB heap）、ClassModel/lowcode contract 生成、`verify:rules` 与生产 build 全部通过；未修改、启动或部署 Java，未创建额外 worktree。

### 2026-11-24 语义重复第五轮标准组件与 SPARK Data owner 收敛

- **Dataset Plan 发布：**页面不再直读后端 Plan 文件；按发布节点创建一次性只读 FileResource DataView，成功、缺失、拒绝、stale 均在 finally 释放。并发节点共享同一 scenario 时各自持有 guard，旧 writer binding/临时 view 不串入下一发布。
- **PDF 核验：**`PdfInspectionExecutionSession` 在命令 owner 内承接完整批次校验、上传/初始化/unknown save 与 journal cleanup；页面只保留 picker、clipboard、通知。冷恢复 guard 必须在 journal settle 前成立，过期响应不得清链接；取消失败的残批禁止提交。
- **数据恢复：**`DataRecoverySession` 绑定原 `Base_TableData_Recovery` 及来源/父级 DataView，统一权限、confirm、exact captures、restore/undo、definite reject discard 与 unknown verify。明确拒绝清除 exact staged row，保留其他视图草稿；rule/script 仍由标准按钮/表格触发 host command。
- **重复页面状态/死资源清理：**五个 workflow dialog 共享同一 request scope + DataSet/workflow/node guard；Page Design 删除未被任何标准组件绑定的 options DataView、事件监听和刷新队列，只保留命令输入 DataView。
- **验证：**聚焦 265/265；根测试 774 文件 12,328 项、workspace 包测试 155 文件 2,454 项、typecheck、6 GB heap lint、`verify:rules`、ClassModel/consumer ledger 生成及生产 build 全部通过。包含双节点 Plan、read/rejection view cleanup、PDF 取消失败/重选/过期恢复、Data Recovery known/unknown submit、same-scope dialog stale 与 PageTool creation regression。

### 2026-11-24 语义重复第四轮窄控制流收敛

- **PageTool 文件操作：**create、compensate、delete 共用 settle original attempt 与 refresh，但 helper 只返回 view；每个命令在当前 continuation 重新定位 exact page/file row，杜绝旧 row proof 跨 handoff 删除后到行。
- **Formal save response：**`decodeEnvelope` 对保存只做解析；`readDataSpaceSaveReceipt` 单点校验 outer/nested response、diagnostics、typed 非零 rejection；`Code=200` 的 warning/Success=false 仍走未确认 readback，不被误当明确未应用。
- **Workflow 模型目录：**saveCurrent 与 removeRow 共用 DataView save + confirmed refresh；权限、标题校验、删除 staging 仍在各自入口；lost receipt 在原 view 上按 exact `rowid IN ['OLD']` readback，不 refresh 或重新 stage。
- **验证：**定向 163/163；根测试 774 文件 12,316 项、workspace 包测试 155 文件 2,454 项、typecheck、6 GB heap lint、`verify:rules`、ClassModel/consumer ledger 生成与生产 build 全部通过。新增 stale-row handoff、typed outer rejection、success warning、allowed/lost delete 与 exact-key recovery 反例。

### 2026-11-24 语义重复第三轮 owner 收敛

- **SPARK data 文件链：**页面工具文件按钮只通过 `useDevState` 的 DataView save/loader；删除编辑器内重复 verify、重复 discard 与二次 reload。原 unknown 回执交付时可由 receipt 的 deferred field 将确认正文作为新 baseline，并保留在回读期间到达的最新 overlay；后续保存只提交保留草稿。
- **Agent workflow 文件 owner：**目录 membership 与 entry projection 共用一次 `requestRefresh` 接纳；`loadDocument` 返回正式 DataView 行 proof，Definition open/publish 复用同一行捕获。只把精确 `definition.json` 读取的 404 标成首次发布资格，目录 404 不得误当文件缺失；目标切换后旧 proof 不得打开或发布。
- **蓝图批次：**首发、unknown recovery 与 proven not-applied retry 共用一个纯 create/update DataView dispatch helper；发送前复核当前权限、完整 outgoing row、原 IDs/patch 及 parent，blocked/partial readback 仍单独保留。
- **标准组件边界：**页面只展示状态和触发 owner 命令；不在 Vue 自建查询、保存、权限或 unknown 旁路。Reload 拒绝未确认提交时继续显示 Verify/补偿入口及错误。
- **验证：**定向 FileResource 68/68、工作文件/Workflow/蓝图 166/166；根测试 774 文件 12,311 项、workspace 包测试 155 文件 2,454 项、typecheck、6 GB heap lint、`verify:rules`、ClassModel/consumer ledger 生成及生产 build 全部通过。默认 4 GB lint 堆耗尽后仅提高 Node heap，无业务超时或代码门禁调整。

### 2026-11-24 语义重复第二轮控制流收敛

- **收敛范围：**FileResource create/update 共用写入派发、unknown capture、pending verification 与原回执；蓝图叶子删除共用正式 readback/finalize；workflow copy/add/edit/delete 共用模型/字段 proof view 装载与 cleanup；编码分类/顺序号选择共用节点 JSON + 参数名 checkpoint 更新。
- **保留边界：**create 仍要求目标缺席，update 仍核 exact baseline；delete 不进入 write helper；workflow copy/operation 的节点模型、字段用途、过滤和物理来源规则分开；分类/顺序号目录保存、目录身份及 UI 选择仍由原调用方负责。
- **恢复与 stale 防线：**FileResource 在 receipt 接纳前复核捕获 binding，same-target rebind 后只留下原 confirmed pending，不向新 binding 交付旧成功；workflow 单次 proof load 只从该次捕获的 model/field 视图派生并拒绝 load 内替换，跨轮验证仍由原 `WorkflowExecutionPass` 按正式值 signature 判定，不额外承诺 DataView 实例身份；蓝图完整回读仍含目标时不清 pending、不启动文件清理；编码 checkpoint 失败恢复原草稿而非清空。
- **验证：**定向 FileResource 66/66、蓝图/workflow/data-code 243/243；根测试 774 文件 12,306 项、workspace 包测试 155 文件 2,452 项、root typecheck、lint、`verify:rules`、ClassModel/consumer ledger 生成及生产 build 全部通过。`N__` 与同值替换边界分别以 microtask rebind、source replacement 反例核验。

### 2026-11-23 同义重复逻辑按语义单点收敛

- **本轮 SSOT：**`appendRevokeDisabled` 展示列删除后，workflow 撤回资格统一由 `canRevokeFlowAppendRecord` 判断；标准 action 的 permission 与 execution 共同使用 `resolveActionTargetRows`；Runtime Plan filter 的静态过滤树与 dependency conditions 由 `convertFilterNode` 单遍递归产出。
- **SPARK data 装配与恢复收口：**pagedata 与 Runtime Plan 的 formal model 共同经 `bindFormalModel` 绑定数组 owner；`DataView` 与 formal query owner 共用 `save-recovery-evidence` 的 canonical value/FNV evidence，但保留各自 row capture、baseline 与权限边界。
- **文件链收口：**平台运行文件读取统一走 `readScopedRuntimeFile`；Runtime Plan 与 PageToolFile transport 共同使用 file mutation unknown marker；`N__filename` 的格式与解析统一走 `lowcode-file-identity`，覆盖目录历史、快照创建/验证、发布 proof、开发宿主及恢复 UI。
- **明确不合并：**普通 working 文件、repository scenario Plan、PageTool publication receipt 及 file source history 的 owner/unknown/recovery 语义不同，只抽取身份、scope guard 或 evidence 编码，不合并保存旅程，也不引入自动重试。
- **验证：**snapshot codec 定向 4 文件 118/118，workflow/action/Plan/filter/assembler/save/read/mutation 定向回归持续通过；根测试 774 文件 12,298 项、workspace 包测试 155 文件 2,449 项、root typecheck、lint、`verify:rules`、ClassModel/consumer ledger 生成及生产 build 均通过。初次全仓并发仅在 15.8 秒时长的既有 data-space 长链用例超时，未放宽业务超时，单独复跑 26/26；随后限制为 4 workers 的完整复跑全绿。

### 2026-11-23 D3 独立 Dataset Plan 保存直出

- **参考与源码事实：**参考仓 `data-set-design-state.ts` 在 metadata/布局保存后显式调用 `saveDataSetRuntimePlanFile`，Plan 文件形态为 `DataSet/<scenarioId>.dataset.json`；实际并非后端 Base_DataModel CRUD 自动生成。正式资源不是只有数据库表，现有 Type 映射覆盖数据库表/数据库视图/逻辑视图/字典/接口/JSON/文件/数组；pagedata 的 page-local file/command owner 不等于正式模型。
- **实现：**spark-data 增加 `BuildRuntimeDataSetPlan` 与严格 builder/parser/compiler；DataSet 增加唯一保存完成钩子；设计 session 在原保存确认后刷新正式 metadata，独立 SPARK data FileResource DataView owner 写 working Plan 并精确回读。文件仍为 reference schema v1，工作更新不创建版本，publication proof 仍仅保存 locator/SHA/contentHash。
- **身份修复：**Base_DataModel `Name` 是正式查询/页面模型名，`MetaName` 是物理来源名。D3 生成物已确认 9 个注册名为 WorkingDraft、Baseline、Requirement、RevisionSnapshot、ContentRevision、FactVersion、ContentNodeVersion、TenderRecord、ContentProject，不再把 `bid_*` 物理表名当 DataViewKey。
- **实服证明：**D3 文件已生成并只读回读，`kind=spark.runtimeDataSetPlan`，contentHash `fnv1a:a412107b`；188 modelFields、33 views、669 viewFields、0 relation。冷装配正式 owners 后，WorkingDraft@personalDraft、ContentProject@projects、ContentRevision@selectedCandidate、ContentNodeVersion@selectedVersion、RevisionSnapshot@selectedSnapshot 全部存在。
- **验证：**Plan 7/7、D3 lowcode 40/40、数据空间设计页 379/379；root typecheck、目标 ESLint、ClassModel 生成、lowcode contracts、page-thin、diff-check 通过。参数化收口后 SmartBid 全套 139 文件 884/884、补充 Dataset/AI smoke 2 文件 9/9。
- **当前边界：**Page16 知识由 ClassModel 提供，Page18 `ContextManifest` 为 command inputs 参数、`GenerationRun` 为 SSE ACK 与业务 owner receipt；不再为三者寻找 D3 DataView。未持有派发参数时只能显示缺参，不能从 AI turn/messages 猜出原上下文。
- **AW-05／AW-07 · Page16 当前工作规则复核。** 现行页面只从路由取 `directoryRef` 调目录命令。宿主返回目录计数和按目录项精确读取指南的能力，页面没有输出条目或选版入口。已有读取器套件 1 项通过，直接提供原行，证明原动作、引用、版本及摘要校验。此测试未覆盖普通菜单取得目录身份和用户实际选择。先确认入口由谁提供有权目录，再用当前根的两条可达动作验页面选中一条、按原摘要显示指南和换版撤权拒绝。该工作属于技术指南阅读，企业指南的编审、用途许可与正式发布仍有独立前置。 [现行规则](../../../src/views/features/application/smart-bid/knowledge/page16/rule.json) [指南读取器回归](../../../tests/app/services/smart-bid/operation/readers/content-operation-guide-reader.test.ts) [页面交付合同](../../../docs/smart-bid/delivery/pages-scenarios.md#bid-page-16)
- **AW-05／AW-07 · Page16 普通菜单与目录来源对照。** 使用生产导航地址构造器、正式工具分派、实际 Page16 三文件、SparkPageRenderer 和主仓 ClassModel 分片，替换认证与网络为隔离输入。蓝图 cfg 地址附带的 `directoryRef` 未投影到菜单，正式场景已成功装配，点击「读取知识目录」却于 ClassModel 读取前报 `OPERATION_PAGE_COMMAND_REQUIRED`。手工加两个不同的虚构目录值，实际按钮各得到相同的可达动作统计，面板只显示 `count/reachable`，无条目供选择。共享读取器把路由值放入 `pathRefs`，目录内容仍由当前根决定。隔离 1 项通过，零实服请求、零业务写入。Page18 的目录动作也走同一读取器，按同一来源合同盘点，不再逐页面补参数。参考知识库的 `ai.knowledge.base/source` 及已登记的文档分页可为资源来源核对提供线索，当前主仓尚无审批后业务目录与指南版本、适用范围、条目到当前 ClassModel 动作的正式绑定。知识维护和服务责任方需给出正式目录键、本次个人可读范围、指南版本及有效绑定，再由 Page16 选择并按原版重开，由 Page18 复用原引用验证下游。ClassModel 技术定义本身沿现有正式根读取。 [菜单投影](../../../src/services/application-scope.ts#L65) [共用目录读取](../../../src/services/smart-bid/operation/guides/operation-guide-discovery.ts#L56) [动作合同](../../../docs/smart-bid/contracts/actions/knowledge-ai.md#bid-action-01)
- **参考集成复核：**集成 tip `7c728cfaf` 的导航宿主管理与蓝图节点设计汇入同一设计器、同一 SysForm + Dataset Plan 导出；平台接口使用 `base_platform_api_resource`，不等同于旧接口模型。当前本仓未伪造平台接口来源或把其 route_spec 塞进 Plan。
- **语义修正：**独立 viewField ID 不再等同 modelField ID；compiler 以模型/字段名回指正式 `resourceFieldId`。数组 Plan 装配从正式模型 `items` 生成原生 `DataViewArrayQuery` rows。结构相同保存保留原文件字节以稳定 publication SHA；Plan v1 无法承接 `allPages/pagination:none` 时 fail-fast。
- **平台接口来源补齐：**数据层可按 `base_platform_api_resource.id` 精确查询 enabled 来源，核 display_name/module_code/route_spec/output_path，生成正式 model dataModel/inputParams 字段；平台接口 Type/正式模型/运行 resource 已闭环。Page16/18 named-view 读取也已改成调用时 allPages 或 bounded page，文件合同仍不扩展分页字段。
- **未伪造的外部边界：**`KnowledgeGuide`、上下文参数和 Agent 运行结果都不伪造成 D3 数据模型。知识由 ClassModel 提供；上下文随 command 参数发送；运行 proof 由真实 SSE identity 与原 owner receipt 返回。禁止用 `ai.turn`、`bid_task_run` 或近似知识表重命名为这些业务对象。
- **SSE 架构纠正：**用户明确前端 Agent 走 SSE。已删除原 command claim owner，SmartBid 派发统一经 spark-ai `ClassModelAgentAdapter + AiAgentHost + createAiAgentTurnCallbacks`；真实 `/api/ai/turns` ACK 是受理 proof，ACK 后超时返回 `SSE_UNKNOWN`，不自动重放。Agent tool 的业务写仍走原 PageRuntime DataView owner，SSE不替代持久化。
- **ClassModel 知识纠正：**`KnowledgeGuide` 是 ClassModel 知识模型，不是 D3 数据模型、pagedata、DataView 或平台接口 owner。目录由 `model_query` 查询当前 ClassModel 模型/动作，正文由 `model_action_guide` 读取；冻结试次的 `guideRef/guideDigest` 通过同一 ClassModel 重读校验。生成产物已重新编译，manifest 含 `KnowledgeGuide` 与 `查指南` 动作。
- **上下文参数纠正：**Page18 的 `ContextManifest` 不再被实现成 D3 数据模型或 DataView；冻结业务上下文进入 `SmartBidOperationCommand.inputs`，spark-ai 远端 user message 同步携带整个 canonical command 作为只读参数上下文。派发结果固定返回 `parameters/inputDigest/sessionId/turnId/actionReceipt`，原试次页面只核验调用方显式传入的派发参数，不查询伪模型、不重发。旧 frozen/dispatch/result/rework/original-guide reader 与 Page18 named-view assembly 已删除。
- **历史参数同构收口：**Page09 原调用试次与条款引用也不再查询 `GenerationRun` DataView；页面按 `operationAttempts/operationEvidence` 显式参数读取，正式澄清、基线与递交事项仍保留原 D3 DataView owner。SmartBid 页面源码中已无 `model:'GenerationRun'` 或 `GenerationRun@...` 引用。
- **验证：**参数化修正后根 typecheck、目标 ESLint、SmartBid 139 文件 884/884、Dataset/AI smoke 9/9、ClassModel 生成、lowcode contracts、page-thin、docs、diff-check 均通过；生成声明从 1523 降至 1518，旧 reader 产物由正式生成器清理。
- **2026-11-23 实服 AI 资源复核：**已登录当前服务只读查询 591 个 enabled 平台接口；存在创建 Agent turn、轮次状态、消息快照、轮次/会话 tool-executions 等 AI/SSE 资源。创建 `/api/ai/turns` 只接受 agentId/sessionId/message，因此 canonical command 被作为消息参数发送；响应只固定 SSE identity，不冒充额外业务字段。未持有原 parameters/inputDigest/owner receipt 时不从 messages/tool-executions 猜恢复。

### 2026-11-21 SmartBid Page06 502 同内容恢复链

- **源码事实：**Page06 `rule/script` 已确认，style 原 V2 working replacement 收到非 AjaxResult/502 后保持 unknown；原 owner 只读核验远端仍为 Page06 仓内同一单行注释。FileResource 禁止把该基线解释为明确未应用，不能自动重传。
- **代码修复：**新增正式 `DataView.retrySourceWriteAttempt` 与 FileResource transport opt-in `retryEquivalentWrite`。只允许原 update unknown、远端 exact baseline、当前仍可写、同 target/同 text 的用户显式补偿；create/delete/history/pagedata/manifest 不开放。核验按钮继续只读，编辑器另设“同内容补偿重试”。
- **上传分类：**可信 AjaxResult `Code !== 200` 不再被 outer catch 错标 `fileResourceMutationMayHaveApplied`；非 AjaxResult/网络/readback/identity 失败仍保持 unknown。V2 404/405 fallback 合同不变。
- **验证：**spark-data FileResource 63/63、spark-lowcode-api upload 49/49；根 typecheck、目标 ESLint、`verify:page-thin`、`verify:docs` 与 diff-check 通过。
- **在线断点：**实施期间 Vite 原 owner 退出；重启后已确认远端 style 等于仓内 bytes，cfg 路由可切到 `node 6745...` 与 D3 scenario，但新 owner 的 `VersionId` 写权限 false，发布按钮 disabled，运行 main 空且没有 publication receipt/render proof。未宣称 Page06 完整发布，也未继续 Page07-19；未改/部署 Java。

### 2026-11-21 公共 guard / readonly / 文件身份继续收敛

- **继续收敛三类源码重复：**`DataViewArrayQuery` 的只读结果构造复用 `DataViewLocalQuery.readonlyResult`；ProjectTool 文件 basename/pageId 统一到同一 validator；spark-lowcode-api 的普通 `isRecord` 统一到 spark-utils SSoT。低代码包删除 19 个等价定义后，仅保留 DataSpace 权限原 `object` 语义与 AI data-entry 的 plain-prototype 语义。
- **边界保持：**file resource 仍因支持新增/写入/删除/live policy 不使用 readonly helper；query/save wire 仍保留各自错误、count、权限、receipt 与 unknown 合同；array lifecycle/identity guard 只通过 options 对 array 消费启用，未改变 command local-result 的默认行为。
- **验证：**spark-data 61 文件 1428/1428、spark-lowcode-api 60 文件 1667/1667、ProjectTool 文件链 31/31；根 `typecheck`、全仓 lint、ClassModel 生成、lowcode contracts 生成、`verify:rules`、生产 build 与 diff-check 通过。
- **交付状态：**源码、测试及正式生成物保留在工作树；未改/启动/部署 Java，未做真实服务写入，未 commit/push。

### 2026-11-21 SmartBid / SPARK data 四链重复收敛

- **收敛范围：**已关闭四类源码级重复链：已发布页面身份与 `PageRuntime` 绑定统一到公共 helper；SmartBid 页面动作与 operation dispatch 共用稳定 command envelope；只读 command 结果接纳下沉到 `DataViewLocalQuery`；lowcode catalog/enterprise 共用响应项解包。不同页面的错误码、route policy、严格度和恢复协议仍由 caller 明示，未以复用 helper 外移领域 owner。
- **保持边界：**`owner / receipt` 仍只由 DataView 及其资源适配承接，不增加页面级第二查询/保存链；`claim`、dispatch eligibility、Agent receipt、草稿/递交恢复和各业务 owner 未合并。标准 action 页继续允许辅助 `additionalScenarioIds`；只有公开场景必须存在并可由当前实例断言。command builder 的 strict JSON object 合同不自动解析字符串；标准动作入口单独执行 trimmed identity 约束。
- **代码审查与修正：**复审定位并关闭“标准动作误拒绝 auxiliary scenario”与“空白 command identity 未拒绝”两个兼容缺口；最终 identity 复用 `snapshotReferenceIdentity`，同时拒绝空字符串及首尾空白，回归覆盖 wholly blank 与 padded 值。
- **验证：**定向 SmartBid 79/79、spark-data command 69/69、lowcode parser 6/6；完整 SmartBid 141 文件 881/881、spark-data 60 文件 1425/1425、spark-lowcode-api 60 文件 1667/1667；根 `typecheck`、全仓 lint、ClassModel 正式生成、`verify:rules`、生产 `build` 与 `git diff --check` 通过。
- **清理：**本轮过程计划已删除；正式源码、测试及 ClassModel/consumer ledger 生成物保留在工作树。未修改、启动或部署 Java；未做真实服务写入；未在用户再次授权前 commit/push。

> **历史任务口径（2026-11-16，已非当前指令）：** 此段只保留当日“全量重核与迁移”工作的阶段语境。当前状态以 2026-11-21 顶部收敛条目、已合并到 `main` 的提交及源码为准；具体未闭合服务缺口仍查文末，不将历史工程通过等同于 20 包业务验收。仅在主仓、标准组件+唯一 SPARK data，不开 Node 服务、不改/启停/部署后端 Java。后面的 S1–S4 条目继续作为历史证据。

> **历史分层索引（2026-11-10，当日S1、S2与S3冻结，S4进行中）：** S1 证据见 [AP](ledger-history-part-09.md#ap-s1-freeze)。S2 冻结见 [AT](ledger-history-part-09.md#at-s2-freeze)。S3 冻结见 [AX](ledger-history-part-09.md#ax-s3-freeze)。S4 应用目录换接见 [AY](ledger-history-part-09.md#ay-s4-app-list-host)，平台应用目录见 [AZ](ledger-history-part-09.md#az-s4-platform-apps-host)，数据空间目录见 [BA](ledger-history-part-09.md#ba-s4-data-set-list-host)，数据空间设计见 [BB](ledger-history-part-09.md#bb-s4-data-set-design-host)，服务器目录见 [BC](ledger-history-part-09.md#bc-s4-service-management-host)，表和视图目录见 [BD](#bd-s4-table-view-host)，数据库目录见 [BE](ledger-history-part-09.md#be-s4-database-directory-host)，字典目录见 [BF](ledger-history-part-09.md#bf-s4-dictionary-catalog-host)，字典工作区见 [BG](ledger-history-part-09.md#bg-s4-dictionary-workspace-host)，编码目录见 [BH](ledger-history-part-09.md#bh-s4-data-code-catalog-host)，编码设计见 [BI](ledger-history-part-09.md#bi-s4-data-code-editor-host)，逻辑视图目录见 [BJ](ledger-history-part-09.md#bj-s4-logic-view-catalog-host)，工作流目录见 [BK](ledger-history-part-09.md#bk-s4-workflow-catalog-host)，工作流设计见 [BL](ledger-history-part-09.md#bl-s4-workflow-design-host)，JSON 目录见 [BM](ledger-history-part-09.md#bm-s4-json-catalog-host)，Excel 目录见 [BN](ledger-history-part-09.md#bn-s4-excel-catalog-host)，Excel 设计见 [BO](ledger-history-part-09.md#bo-s4-excel-editor-host)，PDF 目录见 [BP](ledger-history-part-09.md#bp-s4-pdf-catalog-host)，PDF 设计见 [BQ](ledger-history-part-09.md#bq-s4-pdf-editor-host)，外部 API 目录见 [BR](ledger-history-part-09.md#br-s4-api-catalog-host)，API 配置见 [BS](ledger-history-part-09.md#bs-s4-api-config-host)，API 接口目录见 [BT](ledger-history-part-09.md#bt-s4-api-interface-host)，缓存管理见 [BU](ledger-history-part-09.md#bu-s4-cache-management-host)，分阶段设计助手见 [BV](ledger-history-part-09.md#bv-s4-staged-design-host)，设计查询预览见 [BW](ledger-history-part-09.md#bw-s4-query-preview-host)，工作流文件 owner 见 [BX](ledger-history-part-09.md#bx-s4-workflow-file-owner-host)，工作台见 [BY](ledger-history-part-09.md#by-s4-workbench-host)，启动导航见 [BZ](ledger-history-part-09.md#bz-s4-startup-navigation-host)，表和视图旧路径见 [CA](ledger-history-part-09.md#ca-s4-table-view-alias-removal)，系统页 alias 链见 [CB](ledger-history-part-09.md#cb-s4-system-page-alias-chain)，路由回滚不再恢复 alias 见 [CC](ledger-history-part-09.md#cc-s4-route-rollback-alias)，数据库目录第二路径见 [CD](ledger-history-part-09.md#cd-s4-dbms-path-removal)，缓存直连统计见文末 CE，系统设置假配置见 CF，项目设置弹窗见 CG。S4未冻结。RendererCollapse 布局数据上下文的专项结果见 CW；最新 AppWorks 实施与验收断点见文末I03及2026-11-16完整20包计划，生成物、门禁与远端状态以末尾当前检查点为准，不另起总计划。完整20包、固定参考、层级边界及本台账唯一性不变。
>
> **提交及清理规则：** 通过当前影响面的门禁后，及时向 `origin/codex/spark-data-s1-command-safety` 提交推送并独立核远端，精确结果以末尾当前检查点记录为准。历史门禁失败不得抹除或改称整仓全绿。删除被替代实现及错误测试，正式派生只走生成器；保留仍有效的验收反例和服务限制。凭据不得进入文档、证据或提交。
>
> **下文历史段落不是活动指令：** 旧“仅规划/暂停/下一步”、旧 E62 方案及历次局部通过均只表示当时事实。不得依据它们恢复旧逻辑、缩减原20业务包范围、跳阶段或宣称整体完成。只有本入口与末尾当前批次决定恢复位置，不另起总计划。

> **R16旧计划已并入本台账（2026-11-17）：** 原 `notes/plan-workflow-r16-signoff.md` 已删除，避免形成第二活动计划。其六项正式主键缺口及四项SPA未验仍由完整20包第16包、D2和E服务清单承接，未核销。旧 `workflow-r16-finish.mjs --pk-only` 不是纯只读安全承诺：源码在PK通过后继续执行 `run-g0-apply.mjs`；`workflow-r16-close-loop.mjs` 同样含G0执行。不得按旧计划自动运行或将其 `signoffStatus: ready` 当本轮完整审批验收。现存诊断工具与历史证据保留，后续逐项核合同后按唯一SPARK data链验证。


### 2026-10-31 数据平台链路审计

**范围与边界。** 只审计数据平台已注册页面：数据空间目录与设计、数据库服务器与表视图、字典、编码、逻辑视图、数据工作流、JSON、Excel、PDF，并核定外部 API 现状。审计当时 HEAD `ccfb61f92`。不改 Java，不加新协议。本段是源码复核加离线门禁；真实 SPA 页面查询没有执行，原因见下。会话层 `baseline` / `verifiedSnapshot` 是多步命令状态机，保留；要替换的是页面级快照和代码拼出的场景配置。

**2026-10-31 同日刷新。** 字典目录配置在 `9ab5ebbfd`，设计页应用头在 `628c14f3b`。下面的断链表按这两次提交后的源码改写。

**2026-10-31 全仓扩审。** 审计范围从数据平台扩到全仓：9 个包加 `src/platform-adapters`、`src/services`、`src/registries`、`src/composables`、`src/views`（37 个注册页、100 个 Vue）。逐区证据在历史证据「全仓数据链研读」— 路径 `research-whole-repo-data-chain.md`（当前仓库未保留），本节只留合并后的队列。主链核实成立：`DataSet.fromJson → DataTable → DataView.refresh → executor.executeQuery`，保存 `DataSet.saveChanges → DataView.saveQueryViews → executor.save`，文件与 pagedata 适配都在 executor 内部。下面的长期队列替换本节同日早先的七轮数据平台排序。

**离线门禁。** 日志在 历史证据「evidence/data-platform-chain-audit-20261031/」— 路径 `evidence/data-platform-chain-audit-20261031/`（当前仓库未保留）。`typecheck`、`lint`、`verify:rules`、`build` 均退出 0。全量 vitest 7117 通过 / 1 失败；唯一失败是 `tests/runtime/page/design/native/data-space-view-parameter-input.test.ts` 的 15 秒超时，单独重跑 5/5 通过，记为环境超时，不记回归。`verify:rules` 保留既有 AI model spec 2 warnings / 1 info。

**SPA。** 本仓 vite 已在 `[::1]:5273` 返回 HTTP 200。新建 Edge 配置没有 cookie，也没有授权存储。打开数据空间目录后回到公开首页；`/login` 显示登录表单。没有填写账号或密码。记录见 历史证据「spa-login-gate.json」— 路径 `evidence/data-platform-chain-audit-20261031/spa-login-gate.json`（当前仓库未保留）。因此下表没有首查询 Code、行数或页面截图。登录、页面显示或 HTTP 200 都不能补上这一列。

| 断链 | 分类 | 证据 | 影响面 | 裁决 | 删除条件 |
| --- | --- | --- | --- | --- | --- |
| 设计页直接读当前应用头 | 旁路，源码已移出页面 | 页面改调 `readLowcodeExecutionProject`（`data-set-design-page.vue:1449`）。源码不再出现 `lowcodeApi`。缺应用头仍是 `SPARK_EXECUTION_SCOPE_REQUIRED`，令牌或应用头变化仍是 `SPARK_EXECUTION_SCOPE_STALE` | 目标切换后旧项目头可能套到新设计会话 | 作用域读取留在数据层；页面只消费已绑定的 DataView。不在页面再包一层 scope 缓存 | 双空间切换、迟到响应和释放有测试与 SPA 证据。源码条件已满足，这一行保持开放 |
| 设计页自持保存门闩和快照 | 旁路 | 同文件 `fileBindingSubmissionUnconfirmed`（775、821）、`parameterBaseline`（1513、1538）、`historyDefinitionSnapshot`（502） | 与 DataView 的 dirty / unconfirmed 并行，撤销后按钮状态会错 | 状态只从原 DataView / Document 读取。会话命令的 baseline 保留 | 这三处页面状态删除后，文件绑定、参数保存和历史恢复的未知结果仍不重发 |
| 结构化目录在代码里拼场景 | 配置未正式化 | `structured-config/catalog.ts:35-55` 仍生成 JSON，`viewCascades` 为空。字典目录已改读 `config/pages/data-platform/data-dictionary/catalog-views.json`，编辑空间 69B 不变 | 编码、逻辑视图、工作流、JSON、Excel、PDF 改查询配置仍须改源码 | 这些目录随后改由正式 pagedata 承接。字典目录这一行不再算未迁 | `catalog.ts` 不再拼 tables / filterLookups；改正式配置后不改 host 即可生效 |
| 设计文件视图运行时挂上 | 配置未正式化 | `repository/staged-design-file-view.ts` 在代码里挂 scope 表和文件命令视图 | 编码、逻辑视图、工作流、JSON、Excel、PDF 的设计保存不在正式场景里 | 同一资源适配保留在 executor 内；视图定义改由正式配置声明 | 页面不再依赖运行时 attach 才能找到设计视图；未改内容仍被保留 |
| 编码、工作流、Excel、PDF 的设计 URL 未核 | 服务合同未证实 | `data-code/design-client.ts:12`、`workflow-definition/design-client.ts:3,14,20`（注释写明实服 URL 待核）、`excel-import/design-client.ts:14`、`pdf-inspect/design-client.ts:14` | 保存可能 404 或写到错误合同；测试只 mock 了 HTTP | 保持缺口。不用夹具或本地 Java 目录核销。不成立的动作关闭并标明缺口 | 真实服务回执、精确回读、关闭重开都成立后，才删除对应拒绝或占位 |
| 逻辑视图 GetView / SaveView 无在线证据 | GetView 已提交；SaveView 仍无在线证据 | 2026-11-01 只读核对 `E:\lowcode-jdk17` `ViewDataServiceImpl.getView`：按 `rowId` 查到目录记录后按 `viewList.getName()+".json"` 读文件；文件服务对不存在的文件抛 `ServiceException(NOT_FOUND=404,"文件不存在")`，其 `GlobalExceptionHandler` 格式化成 `"[404] 文件不存在"` 随 `AjaxResult{Code:404}` 回传；`getView` 的 `catch(Exception e){throw new SystemException(e.getMessage(),e)}` 把该文案原样包进新异常，外层 `handleSystem` 再加 `"[500] "` 前缀，最终 `AjaxResult{Code:500, Message:"[500] [404] 文件不存在"}`（HTTP 状态仍 200，未调用 `response.setStatus`）。对照 `JsonDataServiceImpl.getJsonData`（同仓同模式）对完全相同的“文件不存在”有专门 catch 返回空结果，`getView` 缺这一同构处理（后端自身不一致，未改 Java）。前端 `LogicViewDesignClient.read()` 据此把该具体拒绝消息识别为“目录记录存在但从未保存过设计 JSON”的合法空白新设计状态，返回 `{data:{}}`；其它拒绝消息仍抛出。浏览器复验：视图 `106F4CD483394270A668AA89C24756E4`（“接口拼接数据”）打开设计页不再报 500，显示空白设计树（根节点 `$`，0 字段），未执行保存 | 本地目录有端点不等于当前服务支持；`getView` 对“文件不存在”缺少与 `getJsonData` 同构的空结果处理 | 保持 `SaveView` 缺口；`GetView` 这一条已核实根因并在前端做了针对性兼容 | `SaveView` 仍无在线回执，未验证首次保存会创建文件、二次读取是否成功；该闭环留待用户要求执行保存时再验 |
| 物理表/视图预览没有正式资源身份 | 身份缺口 | `database/catalog/table/preview-view-ops.ts` 用临时 Table 描述调用 GetData，本地构造可读列 | 不能证明服务端行/字段权限；不能改成普通模型绑定来假装闭环 | 保持缺口，直到正式资源身份、稳定主键和拒绝语义有回包 | 有服务端权限回包和 SPA 只读查询证据后，才改这一段的完成状态 |
| 旧服务器 HTML 没有别名 | 身份缺口 | `vue-pages.json` 只给表和视图登记了 `/DataBaseManage/TableAndView`；没有 `ServerManagerment.html` | 旧导航节点打不开服务器管理页 | 不猜映射。有正式节点和部署身份后再加别名 | 别名目标与正式导航节点一致，并有打开证据 |
| 设计正文和部分对话框没有字段绑定 | 标准组件缺口 | 编码名称 `data-code-editor-page.vue:10`；JSON `json-data-page.vue:15`；Excel / PDF / 工作流 / 逻辑视图使用 textarea 或 `v-model`；复制表 `copy-table-dialog.vue:11`；表设计工作流过滤 `table-design-dialog.vue:29` | 编辑覆盖、权限和取消不走 DataView | 先用现有标准字段组件绑定原设计 DataView。窄树/图编辑器可以保留，但必须写回原视图 | 这些原生 input / textarea 删除后，读写、取消和权限测试通过 |
| 存量聚合配置尚未迁到后端值函数 | 配置未迁移（2026-10-31 用户纠偏：后端通过值函数支持聚合） | 后端路径已接通：`data-space-query-aggregation.ts:14` 映射 Sum/Count/Avg/Min/Max 到 SUM/COUNT/AVERAGE/MIN/MAX，`:39-54` 规范为 `{Type:'GetGroupData',ValType}`；`data-space-runtime-api.ts:277-282` 在请求字段带 `valueFun` 与 `group`，`:311-319` 要求同一查询内字段全部分组或配聚合。前端守卫已存在：`computed-column-delegate.ts:104-120` 抛 `DATA_VIEW_REMOTE_COMPUTED_AGGREGATE`，`data-view.ts:1370-1386` 抛 `DATA_VIEW_REMOTE_AGGREGATE`，`DataSpaceRuntimeApi.localAggregates = false`。本地 reduce 只对静态/数组 owner 生效 | 正式来源上本地汇总已停，剩下的是把存量 `view.aggregates` 与子表公式迁到消费视图的查询配置 | 按消费视图配置字段级 `valueFun` + `group`；不为某个视图统计永久改写共享列表模型的 `ValueFun`。真实缺口很窄：`$list` / `$join` 无后端函数，`引用` 与 `计算字段` 被 `data-space-query-aggregation.ts:41` 拒绝，请求级聚合只对 `database-table` / `database-view`、非树、Table/Join 输出成立 | 存量聚合配置迁完并有服务端结果回包；剩余不支持函数逐条登记为缺口 |
| 前端仍有角色模型 | 旁路，违反 AGENTS 0.3 | `src/platform-adapters/lowcode-runtime.ts:35` 声明 `roles: readonly string[]`，`:85` 从 `session.identity.role` 映射，`:102-103` `isLowcodePlatformAdministrator` 判断 `'SUPER_ADMIN'`。全仓 grep 无调用方 | 前端存在角色类型与管理员判断，与「前端只有数据权限，没有角色概念」直接冲突 | 删除角色字段、映射与管理员判断。登录身份保留；权限继续由正式查询返回的数据权限承接 | 全仓无 `roles` / `SUPER_ADMIN`，登录与应用切换行为不变 |
| 数据库族场景配置在代码里拼，且无 config 文件 | 配置未正式化 | `database/directory.ts:85-99`、`database/server/resource.ts:37-54`、`database/catalog/table-view.ts:177` 起内联 `tables` 与多视图 | 改目录、服务器、表视图的查询配置必须改源码 | 改由正式 pagedata 承接；executor 内部的 `/api/Db|Table|View` 与 GetData 属合规位置，不动 | 不再内联 `tables`，改配置后不改 host 即生效 |
| 标准组件数据合同缺口 | 标准组件缺口 | `FieldCheckTag.props.ts:12` 无 `dataViewKey`、`FieldCheckTag.vue:44-55` 本地 `checked` ref；`FieldMention.vue:189-195,202-208` 直接写 row 字段；`createPickerPreset.ts:40-82` 不转发 `dataViewKey` / `dataMember` / `dataField`；`DisplayPagination` 无视图键且不调 `DataView.setPage`；`RendererCard` / `RendererCollapse` / `RendererSteps` / `RendererEditor` 与 `create-passthrough.ts:54-57` 未声明数据上下文 | 这些组件上的读写、权限、编辑覆盖与分页不由公共链承接 | 先扩展标准组件再推页面轮；静态 `options`（`shared-types.ts:592-594,601`）是有正式声明的旁路，单独登记 | 本地状态删除，完整键定位、数据成员读写、权限与绑定切换用例通过 |
| `src/views/app` 页面级并行状态 | 旁路 | `Settings.vue` 已删假配置（CF）、`CacheManager.vue` 已删后端直连（CE）、`AppProjectSettingsDialog.vue` 已删除（CG）、`WorkflowDesigns.vue:1892-1995,3583-3605,420-503` | 整页或属性编辑不走 DataView，可与 design 视图分叉 | 按业务语义先分清哪些是真业务数据；演示页登记为演示不按业务页验收 | 页面级 ref 删除，读写取消与权限用例通过 |
| 包内仍可绕过 `saveChanges` 的写入口 | 待核消费者 | `spark-data/src/data-view.ts` 约 2695-2889 的 `commitMode: 'immediate'`；`crud-delegate.ts` 的 `batchCreateRecords` / `batchUpdateRecords` / `batchDeleteRecords` 与约 396 行 `importData` | 不经变更捕获与回执核验即可落库 | 先逐个核 `src/` 是否真有消费者，再决定收窄；不先改包 | 正式业务视图不再使用，或只保留在已登记的非业务来源 |
| 外部 API 只有目录页在导航上 | 服务合同未证实 | `89716c1ec` 已删除四个 `api-*-design` owner 和 `LowcodeApiProvider`。现存页在 `src/views/features/integration/api-management/`；`vue-pages.json` 只登记服务商目录 | 鉴权方案、接口输入输出和真实调用还没有闭环 | 不恢复已删除 owner。按资源模板补正式配置和命令，缺的服务合同保持缺口 | 配置与调用分别有保存回读和下游消费证据 |

**长期迭代队列（全仓，2026-10-31 合并）。** 此队列替换 2026-10-28 第 9 节对数据平台页面的开工顺序，也替换本段同日早先的七轮数据平台排序；数据平台各轮按优先级插回同一条队列。第 9 节原 1–5 条保留为当日证据。每一轮是一个完整页面或一层合同的闭环：先有有效失败测试，再实现，独立复核，跑受影响测试、typecheck 和 lint；**改了产品源码就必须跑 `verify:rules`**，改了合同再跑正式生成和 build；然后删除被替代逻辑。真实 SPA 回读在有登录会话的轮次做；没有会话的一轮不以 SPA 作为完成条件。数据权限继续按 AGENTS 0.3 暂缓。不改 Java。服务缺口保持缺口。

1. **删除前端角色模型。** `lowcode-runtime.ts` 的 `roles` 字段、`session.identity.role` 映射、`isLowcodePlatformAdministrator`。零消费者，先清。
2. **数据空间设计剩余。** 去掉 `data-set-design-page.vue` 的 `fileBindingSubmissionUnconfirmed`、`parameterBaseline`、`historyDefinitionSnapshot`，状态改从原 DataView / Document 读取。会话命令的 baseline 保留，未知结果不重发。
3. **标准组件数据合同。** `FieldCheckTag` 接入字段链，`FieldMention` 写回走统一写入，picker 预设转发视图键，`DisplayPagination` 消费视图分页，布局组件补标准数据上下文。先补组件再推后续页面轮。
4. **字典收口。** 核对设计保存与六字段数据保存是否已分页面。目录配置不再回头改。
5. **数据库。** 目录、服务器、表视图配置正式化；服务器登记与连接测试要真实回执；预览保持身份缺口；不猜 `ServerManagerment.html` 别名。
6. **结构化资源。** 编码、逻辑视图、工作流离开 `catalog.ts` 的 JSON 拼接。design URL 未证实就关闭动作。运行时挂上的设计文件视图跟这一轮删除。
7. **半结构化资源。** JSON、Excel、PDF 同样离开 `catalog.ts`，设计与内容走同一资源适配。Read/Write URL 不成立则关闭。页面原生 input / textarea 在该页闭环里改绑原 DataView。
8. **开发工作台与应用页。** `Settings`、`CacheManager`、`AppProjectSettingsDialog`、`WorkflowDesigns` 的页面级并行状态；`useDevState` 的 `blueprintDraft` 先核写回的定义视图身份。演示页登记为演示。
9. **外部 API。** 沿现有三页恢复鉴权、接口输入输出和真实调用。不恢复已删除的四个 owner。
10. **聚合配置迁移。** 存量 `view.aggregates` 与子表公式改为消费视图的字段级 `valueFun` + `group`，由后端值函数执行。前端守卫保留。`$list` / `$join`、`引用` 与 `计算字段` 按缺口登记。
11. **包内第二写入口收窄。** 先核 `commitMode: 'immediate'` 与批量/导入在 `src/` 的真实消费者，再决定收窄。
12. **序列化对称。** `DataViewFilter` 与 `ScenarioViewConfig` 的 `fromJson`，收口 `verify:rules` 两条 warning。

平台登录、租户、SSE 与 AI 轮次（`LoginView.vue`、`sse-events.ts`、`ai-turn-bridge.ts` 等）不是业务数据读写，登记为已声明边界，不进本队列。

### 2026-10-31 认证 SPA 烟测与 bug 登记

**范围。** 认证会话，应用 `D99A1DCE9894698799101EFD70F8FC76`，dev server `[::1]:5273`。逐页只读打开 18 个导航入口与 `/dev`、`/apps/homepage/app-list`；只在用户指定的"计量单位" `03F5471C81BB27C6AF72E8337AA69207` 做写入。逐页结果与请求摘要见 历史证据「spa-smoke.txt」— 路径 `evidence/whole-repo-smoke-20261031/spa-smoke.txt`（当前仓库未保留）。凭据未写入任何文件。

**正常。** 服务器管理 5 行；数据库管理 25 行；表和视图两个入口各 20 行；数据字典 `EDB0` 20 行；逻辑视图两个入口各 16 行；JSON 11 行；数据空间目录与设计；开发工作台树 85 节点；应用工场首页 63 张卡片。

**写入闭环成立。** 在计量单位 `_Base_DictData` 下新增视图 `smoke20261031` → 保存（`UploadFile` 200 → `content/text` 200，"视图配置已保存并回读确认"）→ 整页刷新重开仍在 → 删除并保存 → 整页刷新重开只剩 `default`。全程经定义 DataView 的保存链。残留：该空间原本没有场景视图文件，现在有一份只含自动补的 `default` 视图；界面没有删除整份文件的入口。

| bug | 分类 | 证据 | 原实现事实 | 目标 | 待核实 |
| --- | --- | --- | --- | --- | --- |
| 内置应用页用导航节点 ID 装运行场景 | 前端断链 | 应用系统列表 `0C70`、外部服务管理 `8CBB` 报 `BUILTIN_SCENARIO_SOURCE_MISSING: … 不是已登记的系统程序场景`。`AppList.vue:139`、`api-management-page.vue:117`、`api-interface-list-page.vue:150`、`api-config-page.vue:139`、`NavHostProjectPicker.vue:105,127` 都调 `loadLowcodeRuntimeScenario`；`builtin-application-registry.ts` 只放行四个仓内场景 | 内置应用改为仓内场景后，这些页面的场景装载入口没有跟着迁 | 按结构化目录的同一条正式模型装配链，或在 `config/pages` 正式登记场景；二选一需要裁决 | 2026-11-01 只读：两页抛错前都没有 GetData，页面没有读到这两个空间的正式模型 |
| 导航节点空间缺正式模型 | 后端空间配置缺口 | 数据编码 `A133` 缺 `_Base_CodeDesign`；数据工作流 `5E96`、`E0BB` 缺 `_Base_DataWorkFlow`；Excel `36B0` 缺 `_Base_ImportConfig`；PDF `A2D6` 缺 `Base_UserInfo` 与 `_Base_PdfInspectRule`。查询走设计场景 `8D1`，`dataSetId` 为节点 ID，Code 200 Count 0 | `loadStructuredConfigCatalog` 以 `node.conid` 为空间 ID 读模型，前端按合同拒绝 | 经数据空间设计在对应空间补正式模型；不在前端兜底或改借别的空间 | `A133` 同空间 `Base_UserInfo`、`Base_StructureType` 各 1 行；`E0BB`、`36B0` 的 `Base_UserInfo` 各 1 行；`5E96` 的 `Base_UserInfo` 也是 0 行。写这些空间仍要用户授权 |
| 字典管理 `CB52` 模型字段冲突 | 存量数据缺陷 | "正式模型字段重复: Base_AppSystemList"，`data-space-design-api.ts:334`；同页经 `EDB0` 正常 | `CB52` 空间的 `Base_AppSystemList` 模型本身 Count 1；字段查询 Count 41，输出名 `isWeChat` 有两条 `5AC6922E…`、`994DA1B4…` | 在设计页核对并修正这两条字段记录；不在前端去重 | 两条记录的输出定义差异还没打开设计核对。修正需要用户授权 |
| 数据空间目录"未解析应用" | 范围不一致 | 目录 `Base_DataSet` 不带过滤返回 1357 个空间（首页 `sysid=902A722C…`）；`Base_AppSystemList` 只返回当前应用 1 行；`lowcode-data-space-catalog.ts:347` | 目录范围与应用选项范围不同 | 二者用同一应用范围，或应用选项能解析目录里出现的全部应用 | 服务端对两表的范围规则 |
| 无视图文件时误报绑定不一致 | 已提交 | 新建首个视图草稿后出现"字段目录绑定与正式模型不一致"x2，`lowcode-data-space-view-design.ts` | 文件不存在与绑定不一致合成一条错误 | 可确认的首个草稿按绑定读正式字段；取消后、文件仍不存在时报"尚无视图文件" | — |
| 设计对话框重入后无法关闭 | 已提交 | 对话框打开时再次触发"设计"，出现 `DATA_SPACE_METADATA_SCOPE`，关闭按钮无响应 | 行按钮不看对话框是否已开，状态读失败被当成未保存 | 对话框打开时禁用"设计"且不改选中行；会话失效或状态读不出时允许关闭，真有未保存修改时关闭仍禁用 | — |
| 打开设计页整套装载两份元场景 | 按需加载偏差 | 7AB 蓝图 124 字段 / 140 物理字段、8D1 设计场景 13 模型 / 338 字段 / 301 物理字段在打开时全部查询；无视图文件时同一 `content/text` 404 读 6 次 | 元场景装配按全模型走 | 设计页按展开的工作区按需查询；同一文件状态只读一次 | 哪些视图首屏必需 |
| 新增视图需手填绑定表名 | 已提交 | 已选模型下仍显示自由输入"绑定表名" | 没有已有绑定时要手填表名 | 已选模型且没有历史绑定时，绑定表名用模型名，去掉自由输入；已有绑定仍用原选择 | — |
| 应用卡片列过窄、页头显示原始 ID | 页头已提交；卡片列宽未做 | 页头曾是 `SPARK · D99A1DCE…`。2026-11-01 进入该应用后页头为 `SPARK · 软件工坊[AppWorks]`，与导航树标题一致；应用工场页头仍是「SPARK 应用工场」。卡片列宽未改 | 页头直接拼接应用 ID | 卡片按内容宽度排版；页头显示导航树应用名，名称未到时只显示「SPARK」 | — |
| 表和视图首屏空模型查询 | 待核 | `A8FB` 6 次、`28F3` 7 次 `Base_DataModel` Count 0。名称：`Base_Desensitization_Rule`、`Dict_encryption_rule`、`TblField_type`、`Base_WorkflowDefinition`、`workflowStatus`、`Base_AppSystemList`；`28F3` 另有 `Base_TblRln`。两页目录仍各 20 行 | 页面按固定模型名补查，缺的不阻断目录 | 只查本页需要的模型 | 这些名称各自对应哪段目录功能 |
| 逻辑视图“打开设计”没有挂上页面 | 已提交 | `EB72` 选中一行后进入设计页，地址带 `viewId=106F4CD4…` 与 `__sparkNavigationId=EB720370…`，页面出现「逻辑视图设计」。`GetView` 的 `viewId` 改为查询参数后不再报缺少参数；2026-11-01 再核对该视图“文件不存在”的根因并在前端识别为空白新设计后，设计页不再报 500，显示空白设计树，没有保存 | 设计页路径没有进入当前应用路由表 | 从已登记路由打开，并带上当前导航的数据空间身份 | 该视图的设计 JSON 从未保存，首次保存是否能创建文件未验证（未执行保存） |
| 数据库“管理”找不到表和视图导航 | 已提交 | `62DB` 选中数据库 `PX` 后点“管理”，进入 `/DataBaseManage/TableAndView?databaseId=09C58DF7…&__sparkNavigationId=A8FB2B2B…`，页面标题「表和视图管理」，列出该库物理表。没有保存 | 应用壳把导航树放进另一份响应式对象，别名校验要求传入节点与活动树节点是同一引用 | 当前模块里唯一正式路径节点是 `A8FB`；`28F3` 在另一模块。别名校验改为唯一 id 加该节点正式路径，不再比较对象引用 | — |

**队列调整。** 在原第 1 轮前插入第 0 轮"内置应用页场景装载"，等待裁决装载方式；后端空间缺模型与 `CB52` 字段冲突需用户授权写入后经数据空间设计修正，不进前端队列。其余条目按归属挂到原轮次：设计页的误报、重入、按需加载与绑定表名挂在第 2 轮之后作为设计页下一批（本次第 2 轮只做三处页面快照），卡片与页头进第 8 轮，表和视图空查询进第 5 轮。

**前三轮完成（2026-10-31，分支 `1031`）。** 已提交 `39368fcee` 并推送到 `origin/1031` 与 `gitlab` `light/SPARK_AppWorks`。

**设计页下一批（关闭与绑定表名，已提交）。** 没有场景视图文件时，可确认的首个视图草稿按该绑定读正式模型字段；草稿取消且文件仍不存在时报“尚无视图文件”。设计对话框打开时“设计”禁用，不再改目录选中行，也不再装第二份会话；会话已释放、元数据目标变化或状态读不出来时允许关闭，真有未保存修改时关闭仍禁用。已选模型且没有历史绑定时，新增视图的绑定表名用模型名，不再手填。已有一条或多条绑定仍用原来的选择。打开设计页时整套装载 7AB / 8D1 仍未做。`useProjectRouter.ts` 与 `tests/runtime/auth-nav/application-scope.test.ts` 仍引用不存在的 `parseApplicationPath`，本轮未改。前三轮的全量测试与生成记录仍以 `39368fcee` 为准。本次没有新的 SPA 写入。

- **第 1 轮 前端角色。** 已从 `lowcode-runtime.ts`、`src/main.ts`、`spark-app` 的 `types.ts`/`bootstrap.ts`/README、`CapabilityDemo.vue` 删除 `roles` 与 `isLowcodePlatformAdministrator`；`permissions` 与路由守卫保持原行为。测试：`tests/runtime/auth-nav/navigation/auth-state-guard.test.ts`。
- **第 2 轮 设计页三处快照。** 参数基线改由输入参数会话持有：构造时从目标 `Base_DataSet` 行捕获，确认保存或回读后更新；页面不再传 `parameterBaseline`，调用方仍可显式给 `expectedValue`。文件绑定未知状态改读定义 DataView 自身的 `hasUnconfirmedSave`。历史恢复的 JSON 快照改为订阅定义视图的变更事件，预览期间有改动、视图销毁或集合变化都会拒绝恢复。测试在 `data-space-design-page.test.ts` 末尾，覆盖丢失回执只提交一次、外部参数变化拒绝保存、预览期间定义变化拒绝恢复。
- **第 3 轮 标准组件数据合同。** `FieldCheckTag` 改为字段语义合同（删掉 `checked`/`label` 本地 props，无存量消费者），读写走字段链与编辑覆盖。`FieldMention` 文本与写回字段都经 `writeField`，不再直改行。picker 预设转发 `dataViewKey`/`dataMember`/`dataField`。`DisplayPagination` 绑定视图时读视图的 total/page/pageSize 并调 `setPage`/`setPageSize`，未知键抛 `DATA_VIEW_MISSING`；未绑定时仍用 `total` prop。`RendererCard`、`RendererCollapseItem` 接入 `useLayoutDataContext`。测试：`tests/ui/field/field-standard-data-contract.test.ts`、`tests/ui/renderer/layout/renderer-card-collapse-data-context.test.ts`。

**步骤条数据上下文（已提交）。** `RendererSteps` 与 `RendererStepItem` 接入 `useLayoutDataContext`。父级 `dataViewKey` 作用于当前步骤；步骤项自己的键只替换该项。测试在 `renderer-card-collapse-data-context.test.ts`。`generate:class-model-surface` 同时改写了无关的过期 `generated/` 产物（如 `spark-data` 类型、`dynamic.ts`、zones 类型），已丢弃。生成器仍落后，本次不纳入这些产物。

**表和视图目录列表（已提交）。** 左侧改为「数据库名称 / 描述」（`Name`、`Remark`），不再按模型自动出列。表、视图页签按名称、中文名、创建人走 DataView 筛选；页签「物理表」改为「表」。实页库 `PX` 显示「培训测试数据库」；中文名「商谈纪要」只剩 `px_crm_minutes`，重置后列表恢复。没有保存。其后设计页签已另改，见下条。

**表和视图设计与对话框（已提交）。** 表设计页签表头绑定正式列：表名、中文名、物理删除 `PhysicsDel`、默认字段 `hasDefaultFields`、多租户 `multiTenancy`、可见(自动脱敏) `IsVisible`、功能描述 `functiondesc`。摘要表达式 `Expression` 不在参考设计页签，已从表头去掉。字段网格按参考页列名，补上模型已有的是否自增长 `isGrowth`、别名 `AsName`。`table-and-view-page.test.ts` 与 `table-view-ops.test.ts` 共 106 通过。实页 `PX` / `customer` 表头和字段表头可见，默认字段与多租户为选中。关系页签有主表、从表、关系名称、级联删除，当前表无关系行、无报错。数据页签当时被看成空预览，随后证实是字段合同错误，见下条。数据流页签未出现：本空间未装配 `Base_WorkflowDefinition`。脱敏规则、加密字典、字段类型字典同样未装配，对应列仍是文本。`PX` 下视图列表为空，视图设计未打开。注册未登记表被服务拒绝：数据源不认识名为 `PX` 的库；正式行只有 `Name` 和 `ServerName`，没有另一套库名。新增原先写入 `schemaName`，正式列是 `SchemaName`，对话框因此打不开；现按正式列名写入。实页打开新增后取消，待增行已丢弃，表仍是 11 张。复制对话框打开（源表 customer），未保存。删除确认打开后取消，`customer` 仍在。没有点保存、同步元数据、注册确认、复制保存或删除确认。主列表字段区和工具栏改行内操作仍未做。

**表设计数据页（已提交）。** 物理表预览按参考仓线合同：`Fields` 为 `Name`、`Description`、`FieldType`、`IsOutput`、`AsName`、`IsPKey`、`Order`，没有字段时仍带空数组。`DbName` 与 `DbId` 都是数据库 ID，主键仍在 `PrimaryKeyFields`。目录上的 `IsVisible` 保存往返已删除。只有错误匹配公开查询基线或 `IsVisible=1` 时，同一请求体改打 `SysGetData`；其它错误不改道。`preview-view-ops.test.ts` 与 `table-and-view-page.test.ts` 共 91 通过。上一轮实页 `PX` / `customer` 的 `Unknown database 'PX'` 仍是服务端连接缺口，正式行只有 `Name` 和 `ServerName`，本轮不猜库名。2026-11-01 22:36 开发日志三次都是 `DatabaseTablePreviewRows@default` 的 `[500] 数据源连接测试失败（已重试 3 次）…根因：Unknown database 'PX'`，栈在 `databaseCatalogPreviewRefresh` 的 `setPageSize`、`setPage`、`refresh`。只读对照 `CrudServiceImpl.testAndInitDataSource`：JDBC 库名用 `DbInfo.getName()`，即登记名 `PX`。前端线合同不改，Java 不改。

**表设计对话框层次（已提交）。** 页签改为「设计 / 关系 / 数据流 / 数据」，宽度 1600。表头和字段表都在「设计」里，取消与保存在页签右侧，去掉「物理表」行、「未装配」说明和底部「关闭」。数据流模型未装配时页签仍在，空表，不发查询。数据页列来自字段目录的 `enname` / `cnname`，失败时提示「加载数据预览失败」并清空行，不再用 `rowid` 和传输错误原文充当数据页。字段工具栏保留「同步元数据」。参考页的新建、查看系统字段、一键加描述、编码设计、AI填表、属性设置、多租户配置，以及关系页的自引用、分组表头和筛选，这次没做。`table-and-view-page.test.ts` 80 通过。表属性表单绑当前行；只选中表、当前行为空时字段不渲染。选表和打开「表设计」时把唯一选中行设为当前行，表头七项按 24 列排成一行。`table-and-view-page.test.ts` 81 通过。多租户配置仍不做。

**布局组件数据合同仍缺（登记为实现差距，非标准例外）。** `RendererSpace`、`zones/RendererEditor`、`create-passthrough.ts` 生成的透传组件、浮层组件（Popover、Tooltip、Dropdown、Popconfirm、Tour）、`Anchor`、`Link`、`Divider`、`FullscreenDialog`、`RendererCollapse` 父组件。这些组件没有 `LayoutDataContextProps`，子节点只能继承外层上下文。

**本轮新发现。** 正式重新生成 ClassModel 时刷新了大量过期的 `generated/` 产物。说明此前有源码改动没有跟正式生成，之后每轮改公开声明都要重跑生成。

**2026-11-01 只读烟测。** 证据 历史证据「spa-chain.txt」— 路径 `evidence/whole-repo-smoke-20261101/spa-chain.txt`（当前仓库未保留）。已知断链的查询身份已补进上表。新断链两条：逻辑视图“打开设计”路由未匹配；数据库“管理”报 alias 导航身份不匹配。设计对话框复验：打开时“设计”禁用，关闭可用；已选模型下绑定显示模型名，没有自由输入“绑定表名”。没有新的业务写入。同日页头改为使用导航树标题：该应用显示「SPARK · 软件工坊[AppWorks]」，应用工场仍是「SPARK 应用工场」；卡片列宽未改。逻辑视图设计路由已挂上：打开设计进入设计页并带上当前列表节点。`GetView` 的 `viewId` 改为查询参数后，视图 `106F4CD4…` 返回文件不存在；只读核对 `E:\lowcode-jdk17` `ViewDataServiceImpl`/`JsonDataServiceImpl` 确认这是“目录记录存在、从未保存设计 JSON”的合法状态（后端缺少与 `getJsonData` 同构的空结果处理），前端 `LogicViewDesignClient.read()` 已识别该具体拒绝消息并返回空白设计，设计页不再报错；未执行保存。

**调整后队列。** 第 0 轮内置应用页场景装载仍待裁决。第 1–3 轮已完成。设计页下一批里，无视图文件误报、对话框重入和绑定表名已提交；按需装载 7AB / 8D1 仍留在后面。逻辑视图设计路由已提交。`GetView` 已按查询参数读取；该视图设计文件不存在的根因已核实（后端对“文件不存在”缺少空结果处理），前端已做对应兼容并提交；`SaveView` 未调用，首次保存创建文件的闭环未验证。页头应用名已提交，卡片列宽未做。数据库“管理”已提交：同模块目标是 `A8FB`，别名校验不再比较对象引用。步骤条数据上下文已提交。表和视图目录列表、设计页签、数据页和对话框层次已提交。2026-11-01 登录后选中 `px_customer` 再点字段「刷新」，目录返回 `rowid`、`address`、`customer_id` 等行，页面没有 `Network Error`，开发日志没有 `Base_TblField` 的 `requestData 失败`。主列表工具栏改行内操作仍留在后面。预览连接缺口保持。下一项仍是布局组件合同里的 `RendererSpace`，排在页面轮之前。其后按原队列第 4–12 轮执行。

### 2026-10-29 新会话接续摘要（目标不变，交接完成，本会话执行中）

- **原目标不变：**完成参考 AppWorks 元数据平台与开发工作台在本仓的整合，遵循 SPA，不改/启动/部署后端 Java；数据空间为交换中心，所有数据来源和配置保存均统一走 SPARK data 的 DataSet/DataTable/DataView，标准组件绑定真实视图。配置驱动、设计/数据维护分离、按需加载、改什么存什么。继续清理被替代结构、代码、文件、注册与活动说明，禁止留下兼容旁路导致 AI 再生。不能以只读迁入或这一片写入替代整个目标。
- **执行方式：**gpt-6-luna 是唯一产品写者；主控派工、核有效 RED、复核、真实 SPA 烟测与更新本台账，可调 gpt-6-astra 只读分析/审查。中间成果及时提交推送。已有授权持续有效；不得重复索要账号或把测试身份当权限规则。凭据不写入本摘要、日志或生成物。
- **唯一实施目录：**`C:/Users/lgf22/.codex/worktrees/ai-data-entry/SPARK_AppWorks`，分支 `codex/ai-data-entry`。不要在旧聊天默认的 `catalog-baseline-audit`（detached 3e182b62d）或项目入口 D:/SPARK_AppWorks 中实施；每条命令显式 workdir。当前源码提交 `a87461e7fb8ca3248df72ab570fb6209bc77c5d1` 已推送，与远端相同，交接开始前工作树干净。
- **已完成切片：**64f57344d 将 builtin 应用声明、导航和四场景实际读取来源迁到 config；a87461e7f 将四场景开发态保存接入原 SPARK data 文件资源链，构建态只读。导航发布授权仍读原 GetNavigationMenus 结果，正式模型、字段和业务数据仍由真实服务承接。不能把所有远端业务目标或文件适配器一刀切删掉；它们仍有正式消费者。
- **仓内配置真源：**`config/applications/appworks.json` 和 `config/navigation/appworks-system.json`；四场景 pagedata 位于 config/pages 下：设计 8D1AB14DD8277F3E7017CD38F77B09FD、目录 90A82E287930A234FEC3E687C94A93EA、字典 69B79AB779DF4C12A5595DACDF3283F1、蓝图 7AB874097A1E8711A42FD845939A6E05。按场景身份固定程序来源，不因执行应用改变而回退仓外。
- **关键纠偏：**应用目录用 7AB 正式 p001 Base_AppSystemList（Memo 为描述），不要改到 90A 同名模型。90A 自身既有绑定仍有消费者，不能机械删除。7AB 只读参考布局 SysForm/7AB…json 尚未迁入，不能把它误称程序 pagedata 回退或已清理。
- **最新实现定位：**`src/platform-adapters/resources/shared/repository-scenarios/` 三模块；`tools/repository-scenario-store.ts`、`tools/vite-plugin-repository-scenarios.ts`；包侧 ScenarioViewFile、ProjectWorkspace；定义资源 ScenarioDefinitionResource。保存链为定义 DataView → DataSet.saveChanges → 领域文件资源 → Workspace/ScenarioViewFile/ScenarioViewData → 适配器。原文基线通过 gateway.writeText 第三参捕获传递，禁止第二基线缓存；明确未应用与 unknown 分开，未知只核验原捕获、不重发。开发宿主仅四白名单文件、loopback/Origin/路径边界、逐资源读写队列与真实回读，无生产/preview端点。
- **SPA 关键修复：**raw glob 的 HMR 曾使保存后整页重载，已修为 Vite hotUpdate 的 post hook，仅拦四个精确场景路径；真实 import-glob create/update/delete 有有效 RED 与回归，其他导航/源码继续热更新。不得全局关闭 HMR 或恢复 MODE=test 产品特判。正式生成已清掉旧模块路径及 ClassModel 产物，没有转导包装。
- **已验证：**主控最终 9 文件 390 项通过，正式 ClassModel/lowcode 合同生成、typecheck、变动 ESLint、verify:rules、build 全部退出 0。真实 SPA 保存 POST/GET 200、丢成功响应→unknown→原入口只读核验成功且只写一次、关闭重开及另一个 0 模型目标切换均通过；独立完整窗口 Document=0。两临时视图均通过 UI/DataView 删除保存，配置语义恢复；释放全部实例后仅恢复原排版，config/pages 无变更。证据在 `notes/evidence/repository-scenario-write-red-20261029/`，首轮失败保留，32 份原始终端日志和 SHA 在 terminal-raw-output.zip。
- **剩余范围与下一步：**先按当前代码核真实场景历史 list/preview/create/恢复与创建快照未知 attempt 核验，再恢复 builtin 项目树、工具三文件正式映射，继续完整页面业务语义与配置驱动收敛。原生 Vue 页不伪造三文件；历史文件不是活动配置真源。先查现有公共能力/目录/概要/指南，源码公开面改后正式生成，禁止手改生成物。仍须真正移除被替代仓外来源，不仅靠拒绝入口宣称整体合仓完成。
- **基线失败必须保留：**lowcode-api 4 项、dev history 5 项、runtime-loader 的旧 mock/参数失败、目录 3 项 15 秒交互超时已在原基线分组复现，不能宣称全仓全绿或把夹具通过当真实线上验收。详情按证据路径定向检索，不重读全部历史。
- **浏览器接续：**主前端 127.0.0.1:5273 来自上述实施目录。旧 IAB browser 2/tab 39 刚有授权会话，可能跨会话不可用；复用可用会话，旧句柄失效时在同一已选浏览器新建 tab，不反复重选浏览器或索要密码。正常授权登录可自动填已有账号，不应虚构技能禁止。电脑交互先读当前 computer-use 技能/API，不能复用未声明方法。不得将凭据写入接续摘要。
- **交接状态：交接完成。**新会话 `01a1845e-c66f-7832-9f68-754cd4657b9f`（SPARK AppWorks 仓内整合接续）为唯一执行会话；生效条件为本交接记录已提交推送、实施工作树干净。旧会话 `01a169da-017b-7ce1-8005-3c4f1dd061e6` 不再派产品任务，原整体目标不变。新会话继续维护本文件，不另建总计划或全文加载旧聊天。
- **新会话接续已核：**实际 `git fetch` 后交接提交 `7a0140904` 与 `origin/codex/ai-data-entry` 一致，实施前工作树干净；主控 `pnpm run typecheck` 退出 0。当前按原授权使用 gpt-6-astra 只读核合同、gpt-6-luna 唯一产品写者；两条有效 RED 经主控独立复现后已开放历史片实施。前端原 5273 端口未运行，已从唯一实施工作树以 loopback 重启开发服务；Java 未操作。

### 2026-10-29 仓内场景历史：合同核对与有效 RED 准备

- **完整范围：**四个仓内程序场景的真实历史 list/preview/create、创建快照未知 attempt 只读核验、恢复到原定义 DataView 草稿并显式保存，以及可达 UI 的 SPA/重开/目标切换验收。随后再做 builtin 项目树和工具三文件映射；本片不替代整体目标。
- **已核现状：**`DataViewSource → ScenarioDefinitionResource → ProjectWorkspace` 已有 list/preview/create；builtin gateway 仍由 `assertBuiltinScenarioHistoryUnavailable` 拒绝历史。Workspace 快照创建仅有进行中锁，失败后没有保留原 attempt，实际写成但回执丢失时存在重复创建风险。`useDevState.restoreScenarioVersion` 末尾自动保存；本片恢复只生成可撤销定义变更，正式持久化仍由 DataSet 显式提交。
- **可达性与边界：**现有历史入口仅在 DevSystem 的蓝图节点数据空间页；数据空间目录设计对话框没有空间级历史入口。须复用同一定义 DataView 能力补可达入口，不提前绕过 builtin 项目树或仅以接口测试宣称已交付。历史面向整份 pagedata，不归单模型视图编辑器；显式恢复的完整性校验与普通保存的按需加载分别处理。
- **新会话基线：**低价模型独立运行开发历史文件 13 通过/5 失败，原五项失败已复现；场景文件模型测试 188 项全部通过。主控 typecheck 退出 0。原始日志保存到本片 evidence；新反例必须证明尚缺合同，不能把旧夹具错误或已通过用例记作有效 RED。
- **执行裁决：**沿已授权目标继续，不重新立项或重复审批。所有数据操作仍经过 SPARK data，文件 owner 留在资源适配内部；历史不可变文件不成为活动配置真源；普通动态目标的正式远端适配保留。具体历史路径与 attempt 协议须据本次只读报告冻结后，先交单一写者补测试，由主控核失败原因再开放实现。未知核验不重发写入，不用最新版本猜原 attempt。
- **合同冻结：**采纳 历史证据「contract-analysis.md」— 路径 `evidence/repository-scenario-history-20261029/contract-analysis.md`（当前仓库未保留） 的证据与影响面。仓内历史位于 `config/history/scenarios/<scenarioId>/<N>__pagedata.json`，不进活动 config/pages glob；N 来自真实历史列表，上传前捕获原目标、scope、file owner、N、fileName 与文本。宿主仅接受 manifest 资源与显式安全整数 N，和活动保存共用同资源队列、比较活动原文、独占创建，冲突不覆盖、不换号重发。开发态 list/read/create 经原资源适配；本片构建态历史明确不可用且无远端回退，构建态活动配置继续只读。旧远端历史先保留，库存与迁档结果单列，不把本地暂无档案解释为原历史为空。
- **未知与生命周期：**Workspace 维护独立的快照 pending/unknown attempt，DataView source.history 暴露受守卫的状态及只读核验，不能塞入每次新建的 DataViewSource 或活动文件 submission。unknown 时创建被阻止；核验原 N 的实际身份和精确文本，缺失/失败/不匹配保持 unknown，后续草稿保留。仅匹配 attempt 的真实未应用证明可清状态；不得以 HTTP 状态或不存在猜未应用。面板关闭不清 attempt；切目标不串用，scope 改变后不可借新 scope 核验。原 owner 有未决操作时接入离开/释放提示与守卫，释放不声称取消已发请求。回读只证明快照产物存在，不声称网络请求因果归因。
- **界面与保存：**共享窄历史面板绑定原定义 DataView，目录空间设计页与 DevDataSetDesigner 复用；打开列表/预览不提前加载完整文档。显式恢复时复用 ScenarioDefinitionDocument 完整性检查与 setText，检查同源全部视图的 dirty/pending/unknown，生成原视图草稿；取消/撤销不写存储。显式保存仅提交五类文件定义 selectors，不夹带 DB 编辑；成功后沿原 session 更新投影，禁止整页刷新。删除被替代历史状态/UI、自动保存及 builtin 拒绝守卫，保留正式动态目标适配。公开声明更新后正式生成，代理存储禁止清单同步。
- **RED 门槛：**第一组只开放测试：已写成功但响应丢失后第二次创建不得再次写、pending 同目标阻止重复、恢复只 dirty/0 写且显式保存才写；后续覆盖四白名单真实分派、精确原 attempt 核验与后续编辑、同号并发、typed 拒绝、scope/释放/迟到响应、路径与生产边界、共享 UI 及真实历史创建无 Document。五项旧失败先纠正夹具通路再保留原语义回归，不能作为新增 RED。
- **有效 RED 已核：**主控独立窄跑 workspace 新反例，失败为 createVersion 调用 2 次而非 1 次；pending 同目标用例通过，只记回归。恢复新反例失败为 httpPut 已调用 1 次而非 0 次；已经先装配真实 ScenarioDefinitionDocument，非缺方法/缺上下文失败。两个主控原始日志已保存；据此开放单一写者按冻结合同实施，新增宿主与共享 UI 组继续先 RED 再实现。
- **真实 UI 基线：**原本机 DPAPI 凭据被服务拒绝一次后未重复试错，定向读取旧会话最新用户授权消息并正常登录成功，未回显或存储敏感值。正式目录 62 条，标准目录精确查询并打开 7AB 设计对话框，24 个模型，缺空间级历史入口；截图及界面文本保存在本片 evidence 的 `spa-before-history-entry.*`，没有配置写入。当前新会话 IAB browser 2/tab 2 已标记接续，旧 tab 39 不可用。
- **RED 检查点已推送：**`3531bf09f` 保存上述两条失败测试、合同分析和真实界面基线；这是明确的 RED 检查点，不是产品完成声明。原始日志在 `baseline-red-raw-output.zip`，逐文件 SHA-256 在同目录 manifest。随后主控独立复现宿主组新反例：真实 Vite middleware 的历史列表返回 HTTP 400 而非 200（1 失败、6 跳过），据此开放仓内历史存储协议实施；共享 UI 组仍须先取得有效 RED。
- **核心与宿主阶段验证：**主控在当前改动独立跑 core 3 文件 300 项、host/runtime 3 文件 72 项均通过；这两组不是整体历史片验收。高阶只读 core 复审见 `core-review.md`（含源码 SHA）；初审发现 create 成功后 typed 回读错误误判 not-applied，写者保留工具输出中的有效 RED，主控独立修后测试通过。新增 scope 用例曾因同步异常断言前提失败，原失败日志保留，修正断言后上述组合通过。共享 UI 两条新反例由主控独立复现为 2 失败/390 跳过，随后开放 UI 实施；其真实绑定、恢复草稿、关闭重开、离开守卫、SPA 尚未验收。
- **后续只读预研：**`builtin-workspace-mapping-readonly.md` 仅记录下一片静态事实：18 个 builtin 导航叶全为原生 Vue，DevSystem 主树与跨项目引用树是不同消费者，工具版本目录尚有远端旁路，cfg 身份格式存在冲突。没有据此新增总计划、伪造三文件或扩大当前产品修改。
- **宿主复审纠偏已核：**`host-review.md` 初审发现同应用新请求 scope 可借旧 Workspace 创建历史，而活动保存已拒绝旧 executionScope。主控经正式 Workspace 路径独立复现 promise 错误 resolve 的有效 RED；修复后 history create 在 IO 前后核原 executionScope/应用，list/read 在各次只读操作前后核当前 scope/应用。主控 host/runtime 最终 3 文件 75 项通过，静态复审 PASS；日志及 SHA 归档 `execution-scope-red-green-raw-output.zip`。此结论仍不包含共享 UI 或真实 SPA。
- **共享 UI 实施中、真实只读初检：**空间设计页与 DevDataSetDesigner 已接共享窄历史面板，仍在补行为测试和 owner 离开保护；公开声明已正式生成一轮，新增 owner pending getter 后还须最终重生成及复审。主控在真实 7AB 设计 overview 打开历史成功，未打开模型或完整定义，列表显示暂无场景快照且创建可用；`spa-history-readonly-entry.*` 仅为只读初检，没有创建历史或改配置。四场景活动文件基线 hash 在 `spa-config-baseline.json`。Dev history 当前旧 IO 夹具仍有 3 项失败，已只读核其真实 DataSet IO 通路与 RequestError 形状，不能删原语义断言；最终产品冻结及 SPA 写入/恢复尚待完成。
- **UI 最终复审仍需修复：**旧 Dev IO 夹具接入真实 DataSet 文件命令适配后写者报告 23/23 通过，但不能据此结束本片。只读复审发现：目录恢复把 Document.open 合法补齐定义查询当并发修改；Dev 恢复漏同源命名视图；缺活动文件无 attempt 时状态读取异常被误判为 pending；新增 Workspace getter 扫旧 scope 残留而永久阻新 scope/释放；共享面板未向标准按钮提供准确原 DataView 上下文。已交单写者先补聚焦 RED、主控核后修。旧未知记录不得改称取消或成功，但已失效 owner 不得被新 scope 认领。新增 getter 及 UI 仍未获最终 PASS，前述 core/host PASS 仅对应各报告 SHA。
- **完整回归中断记录：**主控启动 13 文件受影响组合（core、仓内场景、runtime、Dev、native design、operation guard、工具文件命令），在已确认上述 guard 回归后主动 Ctrl+C 停止过时源码长跑，exit 1 且无完整测试汇总；原日志 `%TEMP%/appworks-history-root-full-regression.log` 保留，不能称该组合通过。修复后再做受影响最终回归与工程检查，真实创建/恢复仍未执行。
- **复审更正与新 RED：**完整追到 `DataSpaceLayoutEdit.initialize()` 后，撤回“正常 fresh overview 恢复被 Document.open 合法加载误挡”的 P2：session 已加载四默认定义，布局 owner 再加载第五默认，写者 fresh 恢复测试实际 GREEN，应只记回归，不据假设改产品。更正保留在同一 `ui-review.md`。其余四项仍需修；Dev 命名 graph pending-create 后恢复错误 resolve 的有效 RED 已由主控独立复现（1 失败/23 跳过，`%TEMP%/appworks-history-root-red-named-view.log`），已开放该项修复。



- **UI 末轮修复与证据边界：**Dev 同源命名视图、缺文件状态、旧 scope getter、共享面板标准上下文已修。主控先前混用 Vue inject 的面板反例无效，已改为正式 `useSparkConsume().sparkConsume(DATA_SOURCE)` 并独立取得有效 RED，产品仅使用 Spark capability provider。主控定向组合曾为 8 通过/587 跳过但有未处理 `e.stopPropagation is not a function`，退出 1，不能记通过；目录现已按 RendererButton `(row,event)` 合同修正消费回调。
- **失效 owner 最终裁决：**只读复审曾仅检查 confirmed 旧 owner 而过早签 PASS，主控追问后撤回。真实 `unknown → adopt(null) → 远端文件重现 → load 新 owner` 可达；现 status 对失效 owner 返回 idle，旧 record 不改，verify 继续 OWNER_CHANGED，create 继续保守 UNKNOWN 且不重发。写者补有效 RED 后修，报告更新四为最终四项静态 PASS，保留全部撤回经过。写者当前 Workspace 198/198、Dev history 25/25、native 定向 3/3；这些不替代主控组合与真实 UI 验证。主控已启动最终 13 文件受影响组合，工程正式生成与检查由单写者执行，完成后冻结源码进行真实 SPA 创建/响应丢失/恢复显式保存。

- **主控完整组合首轮：**13 文件完整结束为 831 通过/1 失败、12 文件通过/1 失败，387.94 秒，exit 1，无 Unhandled。唯一失败为 native `groups fields and multiple named views under formal models and separates relations from cascades` 仍断言只传 `A`，实际带 `blueprintTreeProjection` 第二参数；主控 `git show HEAD` 核实提交基线源码已有第二参数而测试落后，按正式合同修夹具，不改产品迁就断言。全日志 `appworks-history-root-final-affected.log` 保留，最终重跑待完成。ClassModel 与 lowcode 正式生成第一轮成功；类型检查发现本片 7 处收窄/可选参数类型问题已修并复跑通过，旧 7 诊断日志被写者同路径覆盖，只剩工具输出，不冒称有原始副本。最终源码后再次正式生成与工程检查仍在执行。

- **工程规则收口中：**最终类型检查第 03 轮退出 0，改动文件 ESLint 及 tools 显式检查退出 0；正式生成第 03 轮成功。`verify:rules` 在 ai-codegen 阶段拦下本片 8 项：三个历史创建接口位置参数过多、五处 unknown JSON version 强制断言。单写者正改为命名 command/options 与实际校验收窄，不添加旧签名兼容层；接口变动后重生成、规则/构建及最终组合须再核。此刻真实历史写入验收仍未开始，前述静态 PASS 仅对应已记录源码快照。

- **命名接口复审与目录收口：**`command-review.md` 对本轮命名 command、类型/lint 收窄做静态 PASS，确认写前捕获、原 scope/file/N/text、回调未调用守卫、typed 回读 unknown 和 HTTP 边界仍成立。补齐了包入口 type export 与资源测试旧位置参数断言。规则第二轮已越过 ai-codegen 并通过 ClassModel 49 项验证，随后目录检查发现 design 子目录 8/7；共享面板移入既有 `design/ui/ScenarioHistoryPanel.vue`，两个消费者及测试 import 一并更新，原 history 目录和生成路径删除。正式生成又发现新 command 的成员文档缺口，当前仅补本片 JSDoc 后重生成，未扩修基线缺口，尚未冻结。

- **首个工程冻结与最终组合：**正式生成第 06 轮、typecheck-09、25 个 TS/Vue 改动文件 ESLint、两个 tools 文件显式 ESLint、verify:rules-04、build 均退出 0。page-thin 曾将布尔比较后的 `||` 误识别为状态 union，仅添加同义括号消除词法误报，未改变行为。主控最终组合第 02 轮完整 13 文件 832/832、393.07 秒、exit 0，无 Unhandled。该结论是下述真实 UI 新缺口修复前快照，不能据此结束本片。
- **真实 SPA 首轮已核：**源码冻结后通过目录设计器创建 1 号快照，精确回读成功；2 号快照在 HTTP 200 响应阶段注入 ConnectionReset，页面 unknown、创建禁用，关闭重开仍保留原 attempt；只读核验原 2 号原文后确认，整个窗口只有两个 create-version POST，无重发。两份真实历史文件各 3035 字节，SHA 均与活动基线 `9003145F…D9AAE` 一致。临时 `history_restore_smoke_20261029` 由原 DataView 新增并显式保存；历史恢复生成原定义草稿，磁盘保持临时配置不变；重做后显式保存已移除临时视图，Node isDeepStrictEqual 验证活动 JSON 恢复原基线。随后关闭重开及切换独立 A651… 的 0 模型目标均正常。全窗口 Document=0、事件无截断；脱敏证据在 `spa-history-first-smoke-partial.json` 及对应截图/磁盘 JSON。此时活动文件只剩序列化排版差异，尚未做最终排版恢复；两个历史档案保留。
- **真实 UI 暴露的撤销状态缺口：**恢复后撤销已正确恢复 DataView 中临时视图，且不写文件，但“显式保存定义”仍显示，创建/恢复仍禁用。静态窄核确认宿主 `historyDraftDirty` 的 OR 在 `document.isDirty=true` 时短路，丢失间接 revision 依赖；Document 与 Panel 原合同正确。写者先补 mounted 共享面板反例；前两次夹具/探针错误不计有效 RED。主控独立运行有效反例为 1 失败/374 跳过（3 条 UI 状态断言失败，`appworks-history-root-undo-stale-dirty-red.log`）。已开放最小修复：宿主 computed 无条件读取 revision，仍只从原 DataView/Document 判断状态；禁止改 Document 或另建草稿。当前产品再次收口中，真实恢复/撤销/重做/保存/重开须修后重验；首轮不能记整片 PASS。
- **浏览器与采集纠偏：**开发插件重启期间旧 tab 2 留在连接错误页，新建同浏览器 2 的 tab 3 并用原用户授权正常登录，未回显/持久化凭据。首轮 CDP 采集函数曾捕获旧 tab 句柄，重新绑定稳定对象后从原 cursor 完整补采当前 tab 3 事件，非实际 SPA 跳转。故障注入按工具要求只针对 Fetch 类型目标响应，清理使用空 patterns；最终没有遗留拦截。

### 2026-10-29 场景历史最终验证与提交收口

- **最终实现：**历史列表、预览、不可变快照创建、原未知 attempt 只读核验已接入四个仓内场景；共享 `design/ui/ScenarioHistoryPanel.vue` 由目录宿主与 DevDataSetDesigner 绑定原定义 DataView。恢复只生成五类定义视图草稿，撤销/重做沿原文档；显式保存经 DataSet 提交。旧 builtin 历史拒绝、旧独立面板状态和恢复后自动保存已替换；普通动态目标远端适配仍有真实消费者，保留。最终命令采用命名 command，版本输入由真实类型谓词收窄。未修改 Java。
- **独立测试与工程证据：**最后一次完整受影响组合为 13 文件、832/832 通过、exit 0、无 unhandled；此结果发生在最后的撤销界面修复之前。该修复仅令宿主脏状态 computed 无条件读取已有 revision，主控随后独立定向复跑历史 native 4/4 通过；新增用例同时确认同源所有定义 DataView 均无 editing/pending/unconfirmed。修后 typecheck、两文件 ESLint、verify:rules（含 49 项 ClassModel 用例）、build 均退出 0。正式 ClassModel/lowcode 合同在公开面冻结后已生成；最后内部依赖修复不改变公开声明，未手改生成物。13 文件首次运行的旧投影夹具断言失败、无效 RED 与规则诊断均保留，不计通过证据；历史 dev 5 项夹具失败本片已纠正，其他既有全仓基线问题未宣称解决。
- **修后真实 SPA：**`spa-history-corrected-smoke.json` 记录正式视图新增/保存临时项 → 预览 1 号 → 恢复草稿 → 撤销清洁 → 重做变脏 → 显式保存 → 关闭重开。恢复/撤销/重做各 0 个仓内 POST；临时配置保存和显式保存各 1 个。撤销后保存按钮消失、创建及恢复重新可用；重做后重新出现保存入口。完整窗口 Document=0、事件无截断。重开加载期间曾出现短暂共享配置变化提示，稳定后消失、24 模型和两个历史项正常，原始观察保留。首轮 response-loss/unknown/只读核验和目标切换证据仍适用未变化的链路，首轮自身明确标为 partial。
- **清理与持久结果：**临时视图已由同一 DataSet 显式保存移除，活动 JSON 与原始基线逐项语义相同；关闭设计器并关闭验证标签释放全部实例后，才恢复原排版。活动文件最终 SHA-256 为 `9003145F07B8C1B5B6552F91A191C8DEAE1521814B294CE43D64B700380D9AAE`，config/pages 无改动。真实 UI 创建的 1/2 号档案保留，两者同为该 SHA、3035 字节。没有通过文件系统代替业务清理，没有数据库定义/业务行写入。
- **证据与后续：**本片证据统一在 `evidence/repository-scenario-history-20261029/`；首次工程冻结与有效撤销 RED 归档含 45 份日志，最后撤销修复归档含 11 份日志，均附逐文件 SHA。最终源文件 SHA、修后截图与脱敏网络记录一并保留。整体整合目标继续 active；下一片先核 builtin 项目树及工具身份/三文件正式映射，不把 18 个原生 Vue 叶伪造成三文件。旧远端历史库存/迁档、构建态可写历史仍未完成；本片构建态明确不可用、无远端回退。

- **提交已核：**`a5e7670dba902a477aa37e23511f5774f2a65808` 已推送到 `origin/codex/ai-data-entry`，主控核 HEAD 与远端相同、工作树干净。最终高阶窄审无阻断项，报告 `history-contract-review.md`；短暂布局提示不据现有证据升级为已证实缺陷。该报告最初在工程检查后复制为 final-review.md，下一片完整规则扫描指出 FINAL 低信息文件名，现按主题改名，内容未变；后续门禁重新覆盖此证据文件。

### 2026-10-29 开发工作台项目树与工具映射接续

- **起点与范围：**从 `a5e7670db` 继续整体目标。仓内 26 导航节点含 18 个原生 Vue 叶；保留节点身份、URL、原文件目录和当前服务端导航授权。原生页不伪造三文件。主树仍由 BlueprintWorkspaceDataView 读 Base_NavigationInfo，跨项目引用树是另一个被拒入口；须分别解决，不以解除一个 guard 宣称树来源迁移完成。
- **当前并行取证：**高阶只读者沿实际 metadata DataSet、repository navigation 资源与所有消费者核下一片正式接入合同及缺失字段；主控核真实页面/存量，单一低价写者仅补工具发布身份反例。没有开放 builtin 新字段、导航写入、旧格式批量迁移或生产写入；也没有创建第二总计划。
- **已冻结的发布子合同：**当前创建器生成 `cfg:<pageId>`，文件资源已有真实 `{projectId,pageId}` 身份。发布应从同一身份沿 PageToolFiles DataView 创建三个不可变快照，仅更新 VersionId，不能把 `app/page` 存储定位写回导航作为工具 ID。首先补正式投影贯通的有效 RED；明确 NavigationUrl 可读但不可写、VersionId 可读写时只提交指针。保留当前路径/应用/权限/未知结果守卫，不以放宽校验解决矛盾。旧多段 cfg 值的来源与现存数量尚未核，禁止猜测剥前缀、最后一段或双读回退。
- **真实设计范围纠偏：**主控从 D99 开发工作台的正式 DataView 查询取得 5 页 `20/20/20/20/5`、Code=200、Count=85；85 个唯一节点全部 SysId=D99。UI 为 84 树项（不含根）、41 页面；原始 kind 为 14 Model/71 Navitem，42 个 vue 目标、43 空目标、0 cfg。Model 中存在带 vue 的流程监控，不能擅自按 URL 改业务种类。仓内 26 节点全部在 85 内，但少 59；53 条 IsShowAtNav=1 不代表本仓应自动发布 53 条。故“26 节点为完整设计树”的初步方向已撤回：完整设计蓝图与当前 18 叶运行菜单投影必须分清，不能在切源时丢内容或扩大可达范围。
- **现场证据边界：**`evidence/workbench-tool-mapping-20261029/` 保存现场截图、85 节点身份清单、缺失 59 节点对照及原始 28 业务字段白名单记录；排除 lingma_sys_key/lingma_sys_params、headers/cookies/tokens。原型正文均空、仅 3 条 memo 非空。这些是本次读取时点的迁入证据，不是活动配置或授权真源；未写任何后端记录。旧三文件唯一候选为目录 rule/script/style，分析者已逐项对照原生目录承接，正式删除仍待本片范围冻结。
- **发布有效 RED 已独立核：**主控复跑 `blueprint-workspace-delivery.test.ts` 两新例为 2 失败/49 跳过：规范 cfg:tool-A 在正确身份/clean/权限下被旧 customPath 守卫拒绝，快照 0/预期3；NavigationUrl 只读时 canPublish=false。据此只开放发布路径最小修复；现有成功夹具必须改成真实创建器身份，不得将 APP-A/tool-A 当 pageId 的裸 spy 通过伪装为文件 owner 成功。旧错误信息断言仅作 RED 诊断，GREEN 必须断言正确回执及 NavigationUrl 未写。其他解析器、builtin 配置与树仍只读核合同。
- **并发发布补充 RED：**身份修复首轮 delivery 52/52、文件命令32/32、工具资源13/13通过后，主控窄复审发现 snapshot 等待期间的新草稿会被 `current.save()` 全部夹带。独立 DataView 改绑反例为 1 失败/52 跳过：预期1快照/0指针保存，实际3/3；用户 NavigationUrl patch 被清并写入持久行。高阶静态核实可达 UI 路径为发布等待时切估算修改 Manhour → draft setter → owner.update；蓝图视图不 busy，保存收集全部节点 patch。正常 URL 下拉会同步 activePageId，不能把直接 DataView 改绑反例等同该下拉路径。写者补工时同缺陷反例也有效失败；已开放当前发布函数内的 owner/view/row、导航/版本预期与新增草稿守卫，保留用户草稿和已确认快照，不做额外架构重写。
- **动态只读抽查：**正式应用目录进入“AI 交付工单系统” BE7C7452A333B0EB675F1EACBA035E8F，再用现有开发工作台查询，Count=4、UI2页面，原目标为 `/delivery/...`，cfg=0。只读记录见 `dynamic-delivery-app-readonly-inventory.json`；没有文件创建、发布或后端写入。这与D99 cfg=0均不能外推其他动态应用的旧cfg格式不存在，旧格式迁移仍未裁决。
- **完整蓝图来源方向已核：**`builtin-blueprint-source-contract.md` 根据85条真实记录修订。复用同一 navigation resource/path，以单份85 records和仅含身份的现有26 publishedNodeIds替换旧重复节点字段；同源派生主设计树与原运行菜单。7AB新增明确file语义节点DataView，普通动态Base_NavigationInfo模型保留；四处owner、标准字段绑定、AI/引用树/工具依赖必须同源，不能只换主树数组。下一片先验证完整只读消费与旧三文件删除，不把只读阶段冒充完整蓝图编辑/规划/发布；后续写入仍属于整体目标。
- **发布修复收口验证：**主控独立组合 delivery/文件命令/工具资源为3文件、99/99通过，exit0；其中54项交付覆盖新建身份、只改VersionId、异步改绑/工时草稿保留及原部分成功/未知语义。typecheck、两文件ESLint、完整verify:rules及build退出0，保留AI spec既有2 warnings/1 info和构建分块告警；无公开声明变化，不需要重生成ClassModel。高阶窄复审无阻断，`publication-contract-review.md` 含源码SHA。第一轮夹具双身份失败与证据文件命名规则失败均保留在原始归档，未当有效产品RED或掩为通过。
- **当前交付边界：**本组产品仅改BlueprintWorkspace发布函数及相应权限门槛，测试夹具从真实ProjectBlueprint投影解析工具身份。真实SPA只核D99完整设计树及动态应用只读加载；未创建工具或执行线上发布，两个抽查应用都没有cfg目标，不能声称真实后端发布已成功。完整85树仓内来源和三文件清理尚未实施，下一步先补其正式资源/owner反例；整体目标保持active。
- **提交与接续：**发布修复及以上只读取证已提交推送 `90e12efeb3c1d37aae40dfb1072ca43739c9c8cd`，主控核HEAD=origin且提交后工作树干净。源码只两文件，36份诊断/RED/GREEN/工程日志统一归档并附SHA。下一组已派单一写者仅补builtin完整树与跨项目引用有效RED，产品/config/generated及旧三文件删除均未开放；必须先用现有正式入口证明旧DB来源/明确拒绝，不能用缺mock或不存在API伪造失败。
- **当前现场：**IAB browser 2/tab 4为已授权会话，停在BE7动态应用开发工作台；D99历史烟测tab 3已在清理排版前关闭释放。前端仍为唯一工作树127.0.0.1:5273，Java未操作。后续若句柄失效，在同一浏览器恢复，不重选浏览器或重复索要凭据。
- **完整蓝图双入口 RED 已独立核：**跨项目经现有 `createLowcodeProjectGateways().projectReferences.loadProjectBlueprint(D99)` 为1失败/46跳过，准确失败于现存 `BUILTIN_BLUEPRINT_SOURCE_UNAVAILABLE`；Dev经 `useDevState → loadBlueprintWorkspaceDataView → owner.loadProjectTree` 为1失败/66跳过，旧DB执行2次且返回2节点冲突树，未得到85身份与原根字段。两组均使用已有公开入口，没有提前注入85数组或导入未实现API。首个cross-reference日志为Vitest证据文件URL夹具错误，已纠正并保留但不计有效RED。主控日志与写者原始输出归档到同 evidence；下一步据冻结合同开放完整来源、只读消费者及替代项清理，随后再逐组验证，不能单独解除guard收工。
- **当前实施断点：**双入口RED检查点 `4c5f937c726bca92220684451289c6478213e2a8` 已推送并核本远端一致；此为故意失败的测试检查点，不是产品完成。主控已开放单写者按冻结合同实施：配置正在迁为schemaVersion=2、85 records/26 publishedNodeIds，旧nodes副本已移除；解析/正式file DataView/统一owner与消费者仍在实施中，尚无GREEN或SPA通过结论。先交source/投影/owner组，再核UI与生命周期，最后正式生成和全部受影响门禁。
- **删除复核补充：**高阶只读复核发现旧 `data-space-four-file.test.ts:530–839` 混有非三文件专属蓝图owner测试（移动、权限、AI多节点move、部分回执、迟到选择、scope和完整性）。这些须迁到正式owner测试归属或逐条证明等效覆盖，不能随旧triple整文件丢弃。分析者继续列目录语义未覆盖项，写者先实施来源部分；尚未允许以删除测试掩盖缺失语义。
- **旧三文件删除门槛已细化：**`catalog-triple-removal-review.md` 还列出原生目录待补的删除确认/目标变化/未知回执/末页恢复、绑定分页截断与字段隐藏脱敏/重复身份、编辑空值和查询替换、剪贴板迟到scope变化与失败重试等覆盖。它们是测试覆盖缺口，不能自动称为产品缺陷；先迁移有价值的行为断言，再以真实RED裁决产品修复。旧三文件尚未删除。
- **来源组初核与阻断：**主控独立运行4文件聚焦8项通过（141跳过），85条28业务字段逐值与采集证据一致、26发布身份及顺序一致。当前仍有两项已静态证实的回归：共享7AB新增文件声明使普通动态项目装配和owner选择误入builtin拒绝分支；树投影字段替换误删动态BeginGroup。已交单一写者仅补真实完整7AB/动态字段RED，修复前不进入来源完成验收。6条既有loader metadata API第二参数断言失败保留，尚未以本片新失败冒充基线或反之。
- **标准主树绑定仍未完成：**现`ProjectBlueprintTree.vue`直接把树数组传入el-tree，来源切换不等于标准DataView绑定。已核RendererTree目录/概要/指南：完整key须解析回原owner.view，隐藏真实根可复用TreeConfig.rootParentValue（保留85行、显示84后代）；行slot已有。动态拖放缺可取消事件与精确兄弟位置，须先补公共合同及有效RED，不能叠加透传handler造成双写；左树与工作区为兄弟还须提供同一PageRuntime。dataMember继承声明未被该树实际消费，暂不能宣传任意成员绑定有效。详细只读合同见`blueprint-standard-tree-contract.md`，尚未形成UI绿色证据。
- **回归 RED 与真实 SPA 已核：**主控独立2失败/67跳过准确复现共享完整7AB的动态owner误拒及BeginGroup丢失；写者另补完整7AB真实loader反例，拒绝发生在场景装配前。当前动态AI交付工单系统真实SPA经HMR显示相同来源身份错误，截图和白名单诊断保存在`dynamic-shared-scene-regression.*`，没有业务写。跨项目引用无效列定义还证实临时DataSet构造失败后未释放，写者生命周期RED为destroyed=false。以上已开放最小修复；根类型检查另有3条新错误待修，未将聚焦通过说成可交付。7份原始输出归档`source-review-regression-raw-output.zip`并附SHA。原菜单投影按空conid既有映射核对后差异0，原值核对另存`source-migration-data-comparison.json`。
- **来源纠正后的冻结检查：**普通动态项目按项目身份选原Base_NavigationInfo；共享文件声明保留但未获适用身份的节点查询明确拒绝，不阻断整个7AB。恢复BeginGroup字段，临时DataSet的bind/owner构造纳入finally释放。主控独立4文件153/153通过、diff检查通过；写者typecheck通过；既有loader断言逐项补明确undefined元数据上下文，不删断言，旧失败保留。真实动态SPA经HMR恢复原工作台/2页面，截图`dynamic-source-owner-recovered.png`；这是来源恢复观察，不是最终UI/网络验收。当前正式p000 DataView的Sum/Total=decimal、Manhour/DifficultyFactor=float、Number=int、VersionId=varchar，白名单证据`formal-estimate-column-types.json`支持文件数值列类型，不能以全null样本反推类型。绿色原始输出归档`source-owner-corrected-checks.zip`。后续先正式生成，再做标准UI RED；UI/辅助来源/旧三文件删除仍未完成。
- **来源真实SPA补证与UI界线：**开发服务曾因仓内正在写入ZIP触发watch EBUSY退出，诊断后只重启前端（5273）；后续压缩改为TEMP完成并关闭后再放入证据目录。恢复后重新起算，经应用目录→D99→开发工作台的SPA采集无Document请求、无截断；真实owner为7AB@RepositoryBlueprintNode@default、file resource、无modelBinding、85行，界面84项/41页面，Base_NavigationInfo查询0且旧DB视图0行。仍有2次独立Base_Navigation_DataRelation自动查询，基本信息标签无name/memo内容但file currentRow.name=DataBaseManage，证明源层已迁入而UI尚未接线。详见`builtin-source-only-spa.json/png`，未发生业务写。来源静态二审无新增阻断；根lint首次5错（async无await、非空/多余断言、可选链），已交写者纠正，完整rules/build尚未通过，不提前提交完成声明。
- **标准UI有效RED已核：**主控独立3文件4失败/87跳过，分别准确落在基本信息固定DB键、builtin NavHostProjectPicker仍刷新旧关系、同DataView编辑父/顺序未进入树显示、默认移动被拒后显示副本未恢复。树测试使用真实RendererTree与DataView，底层ElTree Probe模拟已核原生splice/emit顺序，定位派生层；不能称真实DOM拖放验收，后续仍需真实ElementPlus/SPA验证。早期导入/夹具错误日志保留不计有效RED；全部相关输出归档`standard-ui-red-raw-output.zip`并附SHA。新公共drop合同及编辑覆盖方向已明确，UI产品尚未实施；先收口来源工程门禁，再开放本组。
- **来源中间成果工程门禁通过：**5项lint与4处AI断言规则错误均已纠正，沿完整值检查的类型谓词/isRecord收窄，未关闭规则；源码说明同步双来源，config/架构文档明确四系统场景按scenario固定仓内、场景保存/历史已实现及UI未完边界。正式ClassModel再次生成989 DTS、lowcode合同611 endpoints/208 consumers；源码4文件153/153、typecheck及定向lint通过；主控完整verify:rules与build退出0，ClassModel49项包含在门禁中。生成文件非业务变化部分为编译器iterator内部ID变动，未手改产物。构建保留VueUse PURE注释、chunk体积、CodeMirror动态/静态导入告警，不宣称零告警或全仓测试全绿。原始工程/诊断输出归档`source-engineering-checks.zip`，当前源SHA为`source-checkpoint-sha256.json`。本次仅提交完整来源/owner中间成果，UI四项RED待独立检查点与实施，旧三文件仍在，整体目标active。
- **来源提交及下一检查点：**完整来源中间成果已提交`aaa8459ea`（61文件，含配置/源码/正式生成物/证据），不包含UI实现。接续将3个UI测试文件的四项已确认失败单独保存为RED检查点；这是有意未完成测试，不作为工程全绿声明。随后由同一写者实施标准树实际DataView绑定、编辑覆盖/可取消drop及字段与辅助资源源切换，按上述矩阵验证后继续清理旧三文件；整体目标不变。
- **已推送并开放UI实施：**来源提交`aaa8459ea`与UI RED检查点`a6682cf5dbbb9d4148490a71a47d48934ad29b5d`已推送，主控核HEAD=origin且推送后工作树干净。UI根独立4RED与正式新drop合同已开放给同一写者；新`onNodeDrop(event, control)`稳定key/cancel反例为callback调用0次，写者随后仅开始公共组件组。消费者尚未改、UI绿色及真实DOM验收未完成；公共公开面更新须正式生成后再编排主树。后续仍按`catalog-test-migration-map.md`迁有价值测试再删旧三文件，不收缩整体目标。

- **公共树组件复核续行：**首轮仅公共组件WIP，消费者仍未修改。独立只读复核确认异步拖放在绑定A→B→A、卸载但DataView仍活时可能继续默认移动，pending期间原生drag/drop也未被阻止；写者以有效RED复现后增加绑定世代与释放失效、pending限制，定向5项通过并报告typecheck/ESLint退出0，主控最终独立回归尚未发生。同父排序另有有效RED：正式sortExpression声明数值排序，数值字符串2/10中的10暂存为1后仍显示旧次序。实施裁决复用DataView.sortExpression与正式字段类型进行同级显示投影，不新增TreeConfig.orderBy、不硬编码FunOrderValue、不调用setSort/reload；原始行与草稿保持同一DataView。真实Element Plus缓存恢复、排序取消、多根及最终UI接线仍待验，现阶段不宣称组件或页面闭环。

- **公共合同边界补核：**动态wire规范化接受多类根父值，85条实采仅证明000000单根；因此批准TreeConfig.rootParentValues显式集合，保留类型和值、null沿既有undefined根，和rootParentValue双声明须拒绝，不把未知孤立父当根。正式ScenarioViewConfig白名单、序列化重开须同步；通用DataView远端viewConfig原本整份透传treeConfig，本次须剔除仅本地根显示属性，GetData原白名单不扩展。排序纯能力沿spark-data、正式SortExpression与列类型，不悄改既有未声明类型本地查询的比较语义。主控WIP兼容诊断4文件50/50通过（root-tree-compat-diagnostic-01），不是最终freeze；新增同DataView同主键新行替换RED仍执行旧默认move，写者正在补原行身份校验。默认无host的before/after一直传index=-1且本地TreeManager未精确重排，登记为既有限制，本页将由正式owner callback按新鲜查询计算位置。首轮12份RED/诊断/定向GREEN已归档renderer-tree-public-initial-checks.zip及SHA清单。

- **用户最新纠偏（标准组件）：**用户再次明确“应该用仓内的标准组件啊”。当前主树仍直接使用el-tree/el-input/el-button，数据源迁入不能称为页面标准化。主树、搜索、操作入口及节点字段须整组按最新ClassModel目录/概要/指南复用仓内标准组件，绑定本次真实PageRuntime/owner DataView及字段；公共排序、取消/拒选高亮和拖放能力在RendererTree承接，随后删除页面被替代的手工接线。公共组只处理直接阻断项，冻结后立即接消费者，不扩建另一套组件/状态或将局部完成当整页验收。

- **用户二次纠偏与当前执行：**用户明确“你要从本仓找标准组件替换，不是重新搞一套”。已停止继续扩公共能力/辅助层，改为从本仓ClassModel与现有接口管理、数据空间页面找用法，直接复用RendererTree/Form/Tabs/TabPane/Button/Dialog/Divider及既有字段与显示组件；不新建组件体系、wrapper或第二数据链。已证实的树overlay、取消/迟到事件修复保留在原RendererTree；builtin仅用原rootParentValue，dynamic多类根因原单值合同无法无损表达才保留最小根集合补丁；排序只消费现有DataView.sortExpression。主控独立8文件141/141通过（root-tree-public-verify-01，含真实ElementPlus与原消费者回归），写者5文件107项、typecheck/ESLint通过；完整工程门禁与最终生成仍待消费者收口。写者已转直接表单/字段/按钮/标签页替换，逐项核正式wire值，不为0/1或conType凭经验添加未声明属性。页面尚未完成，不以该测试数替代UI验收。

- **直接复用实施续行：**中断后核实单写者已停止，已恢复原写者继续。当前NodeBasicInfo已无el-*控件，能力/导航/场景/原型沿本仓RendererForm、FieldText/Textarea/Select、RendererDivider/Button绑定原owner完整键；主控独立blueprint-scene-picker 11/11通过（appworks-standard-basic-root-01）。真实SPA此前只读确认DataBaseManage已正确显示。NodeTargetConfig重写曾中断在文件缺失状态，已通知写者优先恢复同一路径；NodeState/Layout、主树及其他pane尚待替换。公共补丁静态复核无阻断报告已归档renderer-tree-public-contract-review.md；仍不宣称整页完成，整体目标active。

- **导航组件接续核查：**当前NodeTargetConfig已恢复原路径，目标/移动端/打开方式分别复用FieldAutocomplete/Text/Select，动作复用RendererButton，没有新增组件。主控静态发现Basic/Target完整键仍取内部tableName，已要求按正式modelBinding.modelName优先；NavigationType类型判断也须覆盖正式数值类型而非仅number。写者当前运行中，继续State/Layout与工作区、主树；本轮未重复已绿公共测试，未把在途文件当冻结成果。

- **四个节点配置当前复核：**Basic/Target/State/Layout已无el-*命中，完整key优先正式modelName。State新增按file来源跳过独立字典并显示原值文本，超出既定来源裁决，主控已要求恢复既有optionDataViewKey字典链；原型历史/NavHost关系的明确不接入边界不能外推到独立字典。主控typecheck退出2，NodeStateConfig第54行两处boolean与string|number候选声明冲突，日志appworks-standard-consumer-root-typecheck-01，已交原写者核正式字段/组件合同纠正；这属于在途类型错误，不计有效产品RED。整体尚未完成。

- **导航字段独立回归：**主控运行navigation-dictionary-options、navigation-display-alignment、blueprint-scene-picker为12通过/2失败（appworks-standard-navigation-root-01）。两个失败均为旧display-alignment fixture没有blueprintWorkspaceDataView，初始化读取.value即TypeError，不能当产品RED；已交写者迁真实owner/runtime/fullkey，并保留选项视图、dirty通知及读写独立权限断言，不在生产添加固定DB回退。当前源码已恢复原字典链并按boolean列使用既有FieldSwitch；后续仍须完整消费者回归和真实SPA，不宣称字段组完成。

- **字段绑定夹具续核：**写者报告owner-panes-typecheck-02退出0，State额外来源限制已移除。主控独立执行原file+冲突DB绑定用例（standard-owner-binding-root-01），当前1失败/54跳过：fixture已有真实DataSet/runtime但state未传blueprintWorkspaceDataView，Basic初始化TypeError；已要求将同一真实owner挂回state ref，保留原冲突数据断言，不造fallback或称产品RED。高阶只读者已转四Node组件实际写入/副作用/权限语义复审，公共树不重复扩查；写者继续整组消费者，整体active。

### 2026-10-29 仓内场景写入：已核合同与当前实施范围

- **当前基线：**`64f57344d` 已提交推送，开始本片时工作树干净。上一读源切片属实质进展，不是整体合仓完成；本片继续补真实写入，不改 Java、正式模型输出或业务记录。
- **唯一保存链：**保留 `定义 DataView → DataSet.saveChanges → ScenarioDefinitionResource → ProjectWorkspace → ScenarioViewFile/ScenarioViewData → 存储适配`。由 Workspace 把已经捕获的 preimage 作为 gateway.writeText 可选第三参传下；仓内 adapter 必须要求预期原文，不能暗存另一份基线。动态 adapter 原行为保留，第三参不构成新的远端协议。
- **开发态资源适配：**仅为 manifest 四份场景文件开放 Vite 开发存储适配，客户端仅传 resourceId，真实路径由同一清单确定。DataView executor 开发态读取磁盘新文本，构建态读取已发布资源且只读；失败不互相回退，不能以 raw 模块缓存作写后回读。宿主单资源队列、写前比较、同目录临时文件替换、真实回读；不能保证阻断不合作的外部编辑器，也不承诺跨文件事务。
- **边界：**检查实际监听与连接对端 loopback、Host/端口及写入 Origin；POST JSON、1 MiB 请求体上限；GET 无写入。白名单真实路径和父目录拒绝符号链接/junction逃逸；无 preview/生产写端点。保存读回由原 SPARK data 链核验，不给页面增加 HTTP 或存储入口。
- **结果状态：**仅宿主证明尚未替换文件的校验/只读/基线冲突可作为类型化明确未应用；原文件状态机清除该次 submission，保留保存基线、当前草稿与保存期间的新编辑。断连、超时、损坏响应、写后读取失败或 scope 变化仍保持 unknown，核验只读原捕获，不自动重发。不能用 HTTP 4xx 猜测结果。
- **生命周期：**磁盘内容指纹与本地 file.revision 分开；不能把内容 hash 放进 readScope 导致销毁草稿。先验证开发态改用新鲜读取后是否自然避免 HMR 重载；若有真实问题，仅处理这四个资源。正常保存、关闭重开和目标切换必须同 SPA，不能用整页刷新冒充验收。
- **派工顺序与验收：**高阶模型只读合同分析已完成；低价模型先补并保存有效 RED（基线传递/明确拒绝、同基线并发、新鲜读取、未知只核验、保存中继续编辑、scope/释放、宿主越界与生产只读），主控核反例后开放实现。实施后复核原 185 项、受影响宿主/定义视图测试、正式生成、typecheck/lint/verify:rules/build及真实 SPA 磁盘回读；只改本次视图配置并在测试结束恢复验证改动，不碰正式数据库。中间成果继续提交推送。
- **本片工程验收：**低价模型为唯一产品写者，高阶只读窄复审 PASS，主控独立最终 9 文件 390 项通过（包含原文件状态机回归，不与重叠运行相加）；正式 ClassModel、lowcode 合同生成、typecheck、变动源码/测试与 tools ESLint、完整 verify:rules 和 build 均退出 0。目录超限按职责拆到 `resources/shared/repository-scenarios` 与 `tests/runtime/auth-nav/repository-scenarios`，旧源码/测试落点已删除，无转导包装；正式生成清除旧 ClassModel 文件与索引。活动 RED 测试名已改为正式 initial-read 回归名；不可达的旧 write 拒绝已移除，history 守卫仅保留尚未迁入的真实缺口。既有基线失败仍照下文开放，不宣称全仓全绿。
- **真实写入首轮失败（保留证据）：**在 7AB 的 Base_AppSystemList 经定义 DataView 新增 `writerSmoke_20261029_0455` 并显式保存，磁盘确实多出该视图；随后设计器丢失、目录筛选重置、Vite重新连接，未满足SPA。该网络采集已截断，不能据它断言Document数量或完整回执。源码诊断支持 raw glob 的文件监视传播为 full reload；已开放仅 manifest 四场景精确路径的 Vite hotUpdate 隔离，其他导航、普通配置和源码热更新照常。首轮后没有用文件系统撤回视图，后续仍须同SPA读回并用原DataView移除。首轮证据 `evidence/repository-scenario-write-red-20261029/spa-first-write-red.json`。
- **SPA 写入最终通过：**HMR 修复仅对四个 manifest 场景精确路径使用 post hotUpdate，真实 import-glob create/update/delete 先返回 importer、原 normal hook 失败的有效 RED 已保留。经标准目录重开 7AB，首轮临时视图正式可见；使用原 DataView 移除并显式保存，POST/读回 GET 均 200，工作区保留。再新增专用视图，在宿主 200 后只丢弃该非 Document 保存响应，页面进入 unknown；清除拦截后点原“核验文件提交”，GET 读回确认成功，捕获范围宿主 POST 仅 1 次，没有自动重发。随后同 SPA 关闭/重开可见已保存视图，再沿 DataView 删除并保存，提示“视图配置已保存并回读确认”。再切换到 A651B6600F623DD7F22F127CF3B12B56“资产管理”，正式显示 0 模型/尚无视图配置，没有带入 7AB 临时视图或草稿；此窗口同样无整页导航。这些独立窗口均未截断、无剩余页，Document=0；未依赖刷新。证据及截图见 `evidence/repository-scenario-write-red-20261029/spa-*.json`、`spa-verified-save.png`。
- **烟测清理与范围：**两条临时命名视图均由原 DataSet 保存链移除；其余定义与原文 JSON 语义逐项一致，另三份场景文件字节一致。原保存器会紧凑序列化，因此在关闭释放全部设计器实例、验证 UI 语义清理成功后，仅恢复原文件排版，最终 config/pages 无变更；不是用文件系统代替业务清理。网络响应拦截已清空。未改 Java、正式数据库模型或业务行。仓内历史及工具/项目树恢复仍未完成，不能把本片写入验收当完整合仓。
- **证据可审计性：**32 份终端原始日志及逐文件 SHA-256 已无损归档到 `evidence/repository-scenario-write-red-20261029/terminal-raw-output.zip`；可读副本只整理行尾空白/末尾空行以通过 diff-check，未改测试结论。截图不含登录凭据；文本证据凭据扫描无命中。
- **紧邻后续仍 active：**本片之后接真实场景历史 list/preview/create/恢复和创建快照未知 attempt 核验，再恢复 builtin 项目树及工具三文件正式映射。历史文件不是活动配置真源；原生 Vue 页面不伪造工具三文件。不得仅解除 unavailable 或保留拒绝就称这些能力完成。


### 2026-10-29 最新执行裁决：先迁入系统应用，再删除旧来源并编译迭代

- **当前优先级：**按用户最新指令，先迁入系统应用的应用声明、导航及场景配置的实际启动来源；此前远程配置初读补链不能替代该迁入。D99 身份与原 URL 可以保留，正式模型、字段、业务数据和认证继续由实际服务承接，不改 Java。下方早期队列仅作历史，冲突处以本条为准。
- **读源已实现：**低价模型作为单一产品写者已在现有配置目录登记 builtin 应用及明确资源映射；仓内场景资源在 IO 前建立 DataSet/DataView，经 executor 读配置。四个已登记程序场景按资源 ID 固定来源，独立于执行应用；缺源明确失败，不回退仓外。动态业务目标仍使用其明确的正式来源。导航、目录及选择隔离/生命周期的复核见下方实际验收。
- **清理也是交付：**同步删除被替代的 builtin 远程读取/写入分支、重复定义、无效包装、旧注册与过期活动文档；保留仍有动态应用消费者的适配器。增加缺源不得回退、配置身份与真实启动来源的回归检查，避免 AI 按旧结构重新生成。历史证据注明适用范围，不再作为当前实施指令。
- **迁入完整性：**正式导航已通过原 SPARK data 查询采集 85 条（20/20/20/20/5，Code=200），安全程序字段快照见 `evidence/builtin-app-move-20261029/formal-navigation-source.json`；该快照不是授权证据。迁入前仓内 7AB 有 3 个绑定，远程正式文件有第 4 个 ProjectToolVersion；当前仓内已保留这四项并引用已核实的 p001 应用目录模型，已通过标准应用入口捕获正式文件请求，Code=200，完整定义保存为 `evidence/builtin-app-move-20261029/formal-7ab-pagedata.json`；交实施者逐项合并，不能用仓内旧文件覆盖缺失配置。临时旧版本前端 5274 仅用于只读取证，已关闭；主应用仍为 5273。
- **主控烟测纠偏：**首轮独立 5 文件 167 项通过，正式 ClassModel 生成退出 0；但真实 SPA 发现卡片描述全部丢失。原因是目录从原 7AB 正式模型切到 90A 同名模型，输出范围不等价，测试夹具曾把 Memo 标为输出，不能证明迁移等价。仅补 Memo 投影又被正式输出校验拒绝，已撤回。主控通过标准目录/设计器的正式 DataView 核得唯一原模型 `7AB874097A1E8711A42FD845939A6E05p001`，证据 `evidence/builtin-app-move-20261029/formal-7ab-application-model.json`；交低价实施者在仓内 7AB 配置引用该真实模型，不改共享模型输出。冻结复审提出的非程序业务目标保存/历史误拦、导航父链部分接纳、旧工具文件写入旁路已由低价模型修复，高阶窄复核 PASS。主控真实卡片与平台目录均读回 Memo 与 62 条正式记录，未改共享输出。
- **主控门禁：**正式 ClassModel 与 lowcode 合同生成、typecheck、完整 verify:rules、完整 build 均退出 0；25 个变动文件 ESLint 及后续 3 文件校验增量均退出 0。主控 9 文件 270 项通过；最终解析/类型修正后受影响 2 文件 57 项、来源分类增量目录文件 51 项通过，彼此重叠不相加。原 ScenarioViewFile 185 项通过。新测试类型错误和授权解析强制断言已修正，未放宽规则；既有 AI model 2 warnings/1 info、CodeMirror 构建告警保留。
- **真实 SPA 读源验收：**同一应用壳中卡片/平台目录正式返回 62 条（20/20/20/2，Code=200），Memo 有值与空值正确；平台目录切换、builtin 激活均在未截断采集中 Document=0、仓外程序文件请求=0，原 GetNavigationMenus Code=200。重新建立授权会话后，普通目标 A651B6600F623DD7F22F127CF3B12B56 在缺少配置的正式 Code=404 下可打开、关闭重开，并切换到系统 7AB 显示 24 模型，没有串目标或整页刷新。7AB 未读仓外 pagedata；其只读参考布局 `SysForm/7AB…json` 仍是明确的独立资源，不冒称已经迁入或当作程序源回退。期间一次会话回首页的旧窗口已截断，原因未证实，不计成功；新会话专项重测结果单独保留。证据/截图：`evidence/builtin-app-move-20261029/spa-final-read-source-smoke.json`、`spa-system-scene.png`。
- **基线与清理：**目录 3 项交互超时在隔离 3e182b62d 同样逐项 15 秒超时（3 failed/59 skipped），原始输出保留；runtime-loader 等既有失败仍按原分组开放，不宣称全仓全绿。旧公共初读 7 项测试草案有观察器矛盾且本片未实现其合同，已恢复原测试并将补丁无损压缩归档为非活动证据；原 RED 输出保留。活动配置/架构说明、注册表及生成物已随来源纠正更新，旧分析明确标为迁入前快照，禁止据其恢复旧入口。
- **读源提交时状态（历史范围）：**本段对应 64f57344d 的只读检查点，当时仓内编辑提交、冲突/未知回执及保存回读尚未实现；这些写入状态现以上方仓内场景写入验收为准，不能再据本段恢复旧拒绝或远端路径。builtin 工具三文件、项目树与场景历史仍待恢复，普通正式设计目标原有保存/历史语义保持。未改 Java、正式 DB 定义或业务数据。


### 2026-10-29 用户纠偏：使用现有数据资源与数据空间管理实现配置驱动

- **裁决：**数据 API 收敛不等于配置驱动完成。当前 `loadFormalHostDataView` 仍在 host 中拼装 ScenarioViewConfig（模型选择、默认视图、分页、排序及投影），这是尚存实现差距；不能继续把硬编码迁到另一个 helper 就称为配置化。正式模型/字段继续来自数据库；视图与查询配置应由现有数据空间设计管理、保存为正式配置，运行消费复用同一 DataSet/DataView 装配链。
- **下一切片：**先核数据资源管理、空间管理、pagedata 保存、配置加载及未选应用时目录查询的真实身份合同；宿主仅传正式空间/资源目标与绑定，不另造 owner、模型副本或第二条读写链。当前 `readSpaceDefinition` 只投影 rowid/Name，现有 `loadLowcodeRuntimeScenario` 从已选应用工作区读取 pagedata；需要按实际来源补齐配置定位与认证 scope 承接，不能硬编码另一应用路径或把前端现有限制当后端权限。低价模型已转只读诊断，待主控按证据确定实现合同。
- **中间成果边界：**下方目录 API 收敛片可独立审查、保存，移除了两处旧 HTTP 旁路并统一了摘要权限/身份合同，但仍不作为“数据空间配置驱动完成”的证据。总体目标继续 active，不改 Java。

- **正式 UI 新证据：**本轮在数据空间目录通过名称/ID 精确查询 7AB，正式 DataView 回包 Code=200、Count=1，`sysid=D99A1DCE9894698799101EFD70F8FC76`，隐藏/脱敏字段列表为空；UI 显示“元数据管理 / 功能管理”。设计器读取该正式来源的 pagedata 成功；当前只含 NavigationInfo（default/catalogBindings）、Navigation_Desc_Version、Navigation_DataRelation、ProjectToolVersion 四个绑定，无 AppSystemList 绑定。证据明确是当前 D99 执行作用域，不冒充未激活应用的认证文件读取已验。详见 历史证据「spa-formal-config-source.json」— 路径 `evidence/configuration-driven-architecture-20261029/spa-formal-config-source.json`（当前仓库未保留）。
- **现有创建能力复核：**AppSystemList 的数据视图页已有绑定表名/视图名称与“新增视图草稿”入口；源码 `DataSpaceViewEditor.add()` 经定义视图 `addRow` 暂存。初始禁用包含空输入条件，不证明首个视图能力缺失。本轮未填入、暂存或保存任何正式配置。后续先用实际合同与测试复用，不预造另一套创建器。
- **高阶分析复核完成：**`gpt-6-astra` 完成当前源码、参考仓及正式证据核对，主控采纳最小补链方案。完整依据见 历史证据「architecture-review.md」— 路径 `evidence/configuration-driven-architecture-20261029/architecture-review.md`（当前仓库未保留），该报告是本台账的分析证据，不另立执行计划。允许固定平台元协议入口、资源 adapter 与正式空间定位身份；模型绑定/业务视图/字段投影/分页/排序/过滤/级联必须来自正式配置。配置来源应用、登录查询范围、执行应用/目标分别承接，不再提出“缺少全局 owner”外部前置。
- **首片具体合同：**在首次 IO 前建立原生元定义语义资源 DataSet/DataTable/DataView，executor 内复用既有元定义协议及权限解析，正式读取唯一可读 `Base_DataSet.sysid`。场景配置读取复用并补齐 ScenarioViewData/ScenarioDefinitionResource 的读取能力，低层 file API 留在 executor；不能由 host 先读文本再包 DataSet。复用现装配器并注入本次元定义/读取上下文，按正式模型名称唯一解析内部表键，再按关系依赖选择消费范围。不得递归依赖尚未读取的自身 pagedata、伪造 DB modelBinding 或另造 BootstrapManager/缓存/保存器。
- **首批正式配置边界：**通过现有设计器为 AppSystemList 首先建立真实模型绑定与 default，再新增目录命名视图；在原 NavigationInfo 绑定新增根命名视图，根 systemId 是明确输入参数，prowid=000000 等条件保存在配置。保留原四个绑定和 legacy 关系模式。视图名称以本次正式保存结果为准，所有调用者用同一完整键，不做别名或 default 回退。NavHost 现关联表没有独立 viewId 字段，不发明后端列、不把完整键塞进 DataName；优先消费正式 default，命名视图选择按已有页面/场景配置承接。

| 配置驱动实施顺序 | 正式输入与目标结果 | 验收门槛与当前状态 |
| --- | --- | --- |
| 1. 读取闭环合同 | 在任何元定义/配置 IO 前已有 SPARK data 的语义资源/DataSet/DataView；沿正式空间记录读取配置来源，再由配置资源读取 pagedata。低层 HTTP/文件 API 只在 executor 内适配。 | 认证 scope、执行应用及配置来源分别验证；不存在应用选择也能合法读取获准配置，不改全局应用上下文、不硬编码 D99；缺源/不可读/未知回执明确失败。高阶模型正在核实最小公共扩展。 |
| 2. 定义管理补齐 | 复用原空间正式模型、定义视图与保存链，为 AppSystemList 补绑定、default/目录视图，为 NavigationInfo 补导航根消费视图和明确调用参数。 | 从 ClassModel/实际合同确认字段后，通过现有设计器暂存/取消/保存/重开；保留四个已有绑定及 legacy 关系模式，不重造表、不整文件覆盖未改部分、不夹带业务行。 |
| 3. 运行配置装配 | 正式 pagedata 经 ScenarioViewConfig 校验并按消费模型范围装配，组件绑定完整键；宿主只提供正式资源/空间/视图及当次参数。 | 删除 host 拼模型绑定、fields、分页、排序、过滤及默认视图回退；目录 bootstrap 不装入无关 ProjectToolVersion 文件资源；修改正式查询配置后无需改 host 源码即可生效。 |
| 4. 消费者逐项替换 | 默认目录、平台目录、应用选择、导航根、设置和引用统一消费上述正式视图；随后复用到 DevSystem NavHost 项目候选及其现有导航关系。 | 目录 62 条范围、根唯一性、字段权限、scope 变化、选择 fence、跨空间身份、关闭/重开和释放逐项验证；未接通 UI 不以接口夹具替代验收。每片删除被替代逻辑并提交推送。 |
| 5. 资源专题逐页配置化 | 数据库服务器/目录、表视图注册、字典、结构化/API/逻辑与文件资源依实际语义复用正式配置；旧 host builders 和运行时 bundled fallback 在被替代时删除。 | 每页读/编辑/取消/保存/未知回执/重开及下游消费分别验证；注册、测试连接及外部接口等领域命令保留真实语义，设计与业务数据分开，不假装通用 CRUD 或跨源事务。 |
| 6. 页面流程与第二页复用 | 数据合同成立后按原业务路径、蓝图 URL 恢复四文件编排与标准组件；公共逻辑留在同一 SPARK data 链。 | 查 ClassModel 目录/概要/指南，再生成；至少两页证明同一配置/公共能力可复用并删除重复算法/状态，不用整页 Vue 包装称完成。 |
| 7. 全链交付 | 高阶模型分析/主控复核，低价模型单一产品写者；维护同一台账与正式生成物。 | 每片有效 RED → 实现 → 主控/独立复审 → 受影响测试/typecheck/lint/正式生成/规则/build → 同 SPA 请求回执与读回截图；9 项基线失败继续登记，不冒称全仓全绿。整体尚未完成。 |

### 2026-10-28—29 剩余应用目录摘要消费者收敛（API 已实施，配置驱动仍待补齐）

- **复核与验证：**低价模型最终定向 9 文件 205 项通过，typecheck/定向 ESLint 通过。主控独立源码审查及独立模型复审 PASS；新增蓝图测试从错误 children 断言修为既有单根合同后，窄复审 ADDRESSED。正式 ClassModel/consumer ledger 已生成，完整 verify:rules 和生产 build 通过；保留既有 AI model 2 warnings/1 info 与 CodeMirror 告警。
- **失败边界：**完整 lowcode-api 包回归 1200 通过/4 失败；别名主键 3 项和字典显式拒绝后重试 1 项已在隔离 `3e182b62d` 基线复现（两个文件 142 通过/4 失败）。历史面板文件当前 5 项失败，基线同样 13 通过/5 失败。它们仍是待处理缺口，未静默删测或宣称全仓全绿。root 会话两项后补回归在基线也通过，只记共同 guard 一致性增强，不充作有效 RED。证据见 历史证据「remaining-catalog-consumers-20261028」— 路径 `evidence/remaining-catalog-consumers-20261028/outcome.md`（当前仓库未保留）。
- **真实 SPA：**同一授权会话标准卡片进入 D99 服务器管理，再经原生菜单返回 62 卡目录；目录按 20/20/20/2 正式回读，Count=62，Memo 有值/空值均实际返回，根三字段查询 Count=1，业务 Code=200；未截断的激活采集窗口 Document 请求为 0。设置与引用能力本身无可达业务 UI，未声称它们完成真实页面验收；无线上保存或 Java 操作。

- **实施前核对：**`3e182b62d` 已推送且当时工作树干净。生产旧 `listApplications()` 仅余 `loadProjectRuntimeSettings` 与 `createLowcodeProjectGateways().projectReferences.listProjects`。设置弹窗目前因 AppList 仅提示写入合同未就绪而不可达；引用能力经 ProjectWorkspace/useDevState 暴露，未发现当前业务 Vue 调用。保留具有领域合同的公开只读能力，不能把这些接口回归当真实页面已验收，也不为了烟测开放未知写入。
- **方案与范围：**两消费者复用 host 的正式目录 DataSet/DataView reader 与唯一摘要投影；按 ID 与列表查询共用权限、身份校验和 finally 释放，不新增缓存或页面数据真源。清除全部调用后删除旧平台列表 API、裸 GetData 构造与旧响应去重/归一化，不留第二通道。原引用排除当前项目及蓝图读取语义保留；设置的导航结果和未知分类语义保留。
- **字段裁决：**正式字段定义已确认 AppDesc=中文名称、AppName=代码、Memo=系统描述；公共 `LowcodeApplication.description` 本片纠正为当次可读 Memo，缺失/不可读省略、空字符串保持，名称独立回退，不用 AppDesc 伪造描述。当前生产消费仅设置/引用摘要，选择层只复制，store 仅保存可选字符串；旧快照及对象选择的历史描述不做推测迁移。
- **作用域与预检：**旧设置 tenantId 对 session.enterprise.shortName 的比较只作当前路由/登录上下文一致性检查，不表示应用归属或授权；守卫与旧异步隔离需按实际合同核对。目录查询继续认证 scope、后端正式字段权限与完整结果身份；不得按账号放行或借租户推导权限。低价模型先补有效 RED，主控核对后开放产品实现；正式生成、工程门禁、只读 SPA 与状态收口由主控负责。

### 2026-10-28 应用卡片描述字段错绑修正

- **根因与正式依据：**用户反馈卡片字段未绑定。主控真实 SPA 复核发现名称、描述有逐行值，但两者均绑定 `AppDesc`。同次正式模型字段回包确认 `AppDesc` 是“系统中文名称”、`AppName` 是“应用代码”、`Memo` 是“系统描述”，均为输出字段；不是 DataView 行上下文失效。正式字段摘要与修改前后截图见 历史证据「application-card-field-binding-20261028」— 路径 `evidence/application-card-field-binding-20261028/summary.md`（当前仓库未保留）。
- **实施与复核：**低价模型将 AppList 卡片及 PlatformApps 标准表格的描述绑定改为 `Memo`；仍由标准字段组件绑定原 DataView，不新增行数组、查询或权限逻辑。名称保留 `AppDesc → AppName → rowid` 回退。两处绑定反例先失败，再通过 15 项测试及定向 ESLint。主控检查生产差异仅两处字段名及相应断言。
- **真实结果：**修复后重新登录授权 SPA，目录仍显示 62 个应用；数据资产管理显示实际系统描述，SPARK 薪酬管理显示薪酬业务描述，空 Memo 显示“暂无描述”。未修改正式业务数据或 Java。当前正式模型无图标输出字段，保留通用 Box；不猜字段、不额外查询。公开 `LowcodeApplication.description` 仍映射 AppDesc，作为独立语义核对项，不在这次展示修复中改变公共合同。

### 2026-10-28 导航根读取接入正式 DataView（已实施并回归）

- **收口结果：**低价模型包侧 4 文件 79 项、宿主核心 2 文件 69 项通过；主控额外目录/切换/设置回归 4 文件 34 项通过。根 typecheck、定向与包 lint 通过；正式 ClassModel、consumer ledger 已由生成器刷新，完整 verify:rules 与生产 build 通过，保留原 AI model 2 warnings/1 info 及 CodeMirror 构建告警。以下分析是本片实施前的范围记录。
- **真实 SPA：**新查询投影仅 rowid/SysId/prowid，按目标 SysId 和 prowid=000000 查询，pageSize=1、DISTINCT、REQUEST 输出；HTTP/业务成功，Count=1，目标与根身份正式读回。标准卡片进入 D99 服务器管理，随后从原生菜单返回应用目录；采集窗口无 Document 请求，无数据保存。新旧根查询证据分开保存在 历史证据「navigation-root-dataview-20261028」— 路径 `evidence/navigation-root-dataview-20261028/green-summary.md`（当前仓库未保留）。其余目录 consumer 迁移仍留在原队列，不代表总体已完成。

- **当前切片与授权：**上批 `702cf6c90`、`a541e4b0f` 已推送，开始时工作树干净。沿用户持续授权收敛应用选择/显式导航的导航根裸 GetData；低价模型 `gpt-6-luna` 实施，主控核对 RED、复核、烟测和实时提交推送。不会修改、启动或部署 Java，不新增角色/租户判断，不另建总计划。
- **已核合同：**根来自正式空间 `7AB874097A1E8711A42FD845939A6E05` 的 `Base_NavigationInfo`，只消费正式输出 `rowid / SysId / prowid`；按 `SysId=目标`、`prowid='000000'` 查询，只允许完整查询中唯一且三列当次可读的根，根 rowid 不要求等于应用 ID。旧请求使用 `prowId` 大小写，正式蓝图 DataView 使用 `prowid`，新实现必须按正式模型 canonical 字段验证，不能机械抄旧请求或将 null/0 猜为根。
- **方案与裁决：**LowcodeApi 构造注入 `readNavigationRootId(systemId, assertCurrent)`，host 以登录态 headers={} 装配原生 DataSet/DataView；在原 application selection fence 内读取，保存选中上下文与 receipt 算法保持。显式导航共用 host helper，仍将执行应用与目标应用分离；selectApplication 保留原对象入口，但根读取也消费同一 provider/fence。缺配置明确失败，无旧请求回退。删除被替代的 resolveNavigationRootId、navigationRootQuery、normalizeNavigationRootId 及活动引用/生成合同。

| 关联项 | 生产/消费合同及冲突检查 | 裁决与验证 |
| --- | --- | --- |
| 应用目录与根模型装配 | 都使用同一正式目录空间与登录态；根模型不具备 AppDesc/AppName 必需条件 | 抽窄私有复用实际两种资源的装配/guard/finally，不造模型字段、不建通用新框架 |
| 原选择 fence 与根等待 | 目录、根等待和提交不得出现第二套 intent 或旧回退 | provider 沿原 assertCurrent，元数据/查询前后核验；迟到成功/失败不覆盖新选择 |
| 根唯一性与分页/权限 | 必须看到所有匹配范围，不能把当前页或缺总数的 fallback 当唯一证明 | fields 严格三列，复用正式 allPages/总数要求；可按只需区分至多两个候选设读取上限，超限直接拒绝 |
| 旧根接口与调用方 | 仅激活、对象选择、显式导航及相关测试使用旧根入口 | 同步切换并删除旧 API/请求构造/归一化，不保留兼容旁路；原 scope/abort/receipt 断言继续验证 |

- **验证状态：**先补真实 SPARK 回包夹具和有效 RED，隐藏/脱敏用 h/m，r 保持必填语义；成功、无/多根、错误身份、缺输出字段、查询失败、scope/abort/新意图与资源释放均须覆盖。线上实时授权和请求/回执尚待本批 SPA 只读验证，不以旧源码、旧截图或夹具外推。其余 projectReferences/project-settings 旧目录读取继续留队。

### 2026-10-28 标准列表卡片覆盖修复与 SPA 验收收口

- **已实施：**低价模型为 RList 增加独立 `itemGridGap`，缺省仍继承 `gridGap`，没有改共享 Grid 合同；内容/card wrapper 可收缩到实际分配宽度。AppList 外层间距 20、项内间距 0，原动作改为全宽标准 `r-toolbar` 并按正式合同继承列表行，不显式绑定到全局 currentRow；隐藏动作不再留下空 grid 包装，旧按钮跨度配置已删除，原字段、操作回调及 DataView 保留。
- **主控复核：**初版 helper 新增第四参数被主控交回，保留原三参 helper，toolbar 直接用标准 SparkNode 表达。独立复审 PASS，保留执行应用与目标应用隔离、第二卡操作仍读取第二行等断言。实施者布局 68 项/typecheck/lint 通过；主控独立列表、toolbar、AppList、切换和平台目录五文件 70/70、六文件 ESLint、正式生成、完整 build、verify:rules 与 diff check 通过。ClassModel 已生成 itemGridGap 指南，未手改产物；保留既有 AI model spec 2 warnings/1 info 和 CodeMirror 动态导入告警。
- **真实 SPA 通过：**修复后 D99 卡片 card/cell 同为 192.5px、body 150.5px，内 gap 0、外 gap 20，按钮中心命中按钮自身；返回目录后 62 张 card 均在所属 cell 边界内。先由标准表格进入 D99，再经原生菜单回工场，通过标准卡片再次进入 D99 服务器管理，最后原生返回工场，登录态保留。没有整页刷新、业务/元数据写入或 Java 修改。窄卡片长名称沿既有详情字段标题轨道换行；本批没有改公共详情字段布局。
- **请求/回执：**最终稳定源码后的观察未截断，一次目录 DataView 刷新以 20 条分页执行 4 次正式查询，回读 20/20/20/2、Count=62，HTTP 200 / Code 200；请求具有正式 Fields、OutputFieldMode=REQUEST、DISTINCT=true、rowid 升序，只有目录 FormKey、没有客户端应用/租户请求头；实际回包无 IsSys。正常选择段 Document 请求为 0。脱敏摘要见 历史证据「network.json」— 路径 `evidence/application-activation-dataview-20261028/spa-activation-catalog-network.json`（当前仓库未保留），按钮/全部卡片几何及截图见同目录 历史证据「summary.md」— 路径 `evidence/application-activation-dataview-20261028/summary.md`（当前仓库未保留）。不保存密码、Bearer 或完整权限凭据。
- **交付与剩余：**目录 reader 核心 `702cf6c90` 已推送。本次只提交标准列表、AppList 配置、相关测试、正式生成物、本台账与证据；导航根 resolveNavigationRootId 直接 GetData、projectReferences/project-settings 旧目录读取及公开 selectApplication 对象入口继续按真实合同收敛，不宣称整条应用选择或全仓数据架构已完成。

### 2026-10-28 活跃应用选择统一目录合同（本批目录接入已验证）

- **授权与顺序：**沿用户持续授权的统一数据架构计划推进，低价模型 `gpt-6-luna` 单一实施，主控复核、SPA 烟测和实时提交推送。上轮已推送 `e686dff5a`；本轮开始工作树干净。先补有效 RED，主控核对后再改产品源；不改、启动或部署 Java。
- **已核源码与方案：**活跃 `activateLowcodeApplication → LowcodePlatformApi.activateApplication` 仍私下调用旧 `listApplications`。以 LowcodeApi 构造注入单个按 ID 读取合同，将既有正式目录 DataSet/DataView 查询放进原 application selection fence；目录等待、导航根、abort、最新 intent、提交和 receipt 仍由原责任方承接，缺读取器明确失败，禁止旧 HTTP 回退。LowcodeApplication 保留 id/name 必需，其余正式元信息可缺省；store 兼容旧完整快照并拒绝已提供非法值，不从会话伪造应用归属，不把缺失 IsSys 写为 false。
- **裁决：**复用既有 lowcode-application-catalog 中的正式装配器，提取共享按 ID 查询并删除上批显式导航私有同类逻辑；不复制查询、权限投影、身份唯一性或 finally 释放算法。LowcodePlatformApi 使用具名构造 options，避免追加第四参数；读取器仅在激活时执行，构造期不触发目录查询，避免 runtime/catalog 循环初始化。用户已授权整体方向与按计划执行，本次按真实源码细化公开前端合同，不另建总计划或等待重复确认。

| 关联项 | 生产/消费合同及冲突检查 | 裁决与验收 |
| --- | --- | --- |
| 活跃选择与共享目录读取 | 原 fence 管选择意图；DataView 管查询/读取权限；不能另建 fence 或旧查询回退 | provider 接收原当前性校验，查询前后复核，成功/失败/过期均释放 DataSet |
| 应用上下文与正式字段 | store 原来强制完整元信息，但正式目录缺 IsSys；不能用假 false/企业填补 | id/name 必需，缺省元信息保持缺省；旧完整快照兼容，显式错误类型拒绝 |
| 显式导航与活跃选择 | 两者查询同一目录，直接复制将形成重复算法 | 共用一份按 ID 读取；显式导航原自动化覆盖保留，不外推真实 SPA |
| 旧目录其余消费者 | projectReferences、project-settings 仍有不同摘要/类型语义 | 本批登记保留，不将活跃选择迁移外推全仓统一；后续按消费合同清除 |

- **验证计划与结果定位：**真实 DataView 夹具覆盖缺 provider、错 ID、缺失/重复/不可读目标、查询失败、元数据与查询等待时取消/更新意图、资源释放及字段权限；保留平台选择/导航原 abort、稳定错误与 receipt 断言。字段缺省及旧快照重开、非法可选值单独验证。相关域/目录/工作区测试、typecheck、定向 lint、正式生成、verify:rules 和 build，以及真实 SPA 的目录→应用→工场→再次选择，结果见本节后续冻结记录和上方最新收口条目。
- **RED 与必要消费修正：**源码未改时 typecheck 基线通过。主控已核包级 RED 7 fail/58 pass，以及目录 helper RED 7 fail/2 pass；后者明确失败于新导出合同缺失，不能称为已运行 helper 的行为证明，GREEN 后须用真实 DataView 断言兑现。归一化不再伪造 IsSys 后，旧 project-settings 会用真假判断把 unknown 又解释为普通应用，故本批同步让 ProjectDetail.projectType 可缺省，仅在分类为已知 boolean 时提供；加 unknown 省略及已知 true/false 回归，不改其查询、保存或只读入口。导航根 resolveNavigationRootId 原直接 GetData 仍是后续数据旁路，本批目录统一不等于整条激活链完成。
- **冻结复核与实际烟测缺口：**主控独立 API 70/70、应用侧六文件 82/82 通过，独立复审 PASS；主控 app lint 发现可选名称 `||` 及未用导入三项问题，交回实施者修正，空字符串回退语义保留，窄复审 ADDRESSED。正式生成、完整 build 与 verify:rules 已通过，最终交付仍待后续烟测问题修复后的门禁。真实 SPA 标准表格进入 D99 成功，经原生菜单返回工场保留登录态，但卡片再次“进入”没有请求/导航。
- **烟测裁决与新增必要范围：**现场 DOM/截图证明不是数据读取或 fence 失败：RendererList 外部 24 列/20px 间距同时用于卡片内部，元数据卡片内部 24 轨道均为 0px、间距合计 460px，卡片宽 502px，外层仅分配 192.5px；“进入”中心命中相邻“世纪楚风-合同管理”的 body，未命中按钮。证据为 历史证据「before.json」— 路径 `evidence/application-activation-dataview-20261028/spa-card-overflow-before.json`（当前仓库未保留） 与 历史证据「before.png」— 路径 `evidence/application-activation-dataview-20261028/spa-card-overflow-before.png`（当前仓库未保留）。该既有布局问题直接阻断本阶段真实卡片验收，故纳入必要范围：先核 ClassModel 与标准列表能力，补可区分内外间距/可收缩内容的标准能力，再由 AppList 配置复用；不以表格成功替代卡片通过，不用页面 CSS 或直接派发 click 绕过可见入口。首轮请求观察缓冲曾被开发模块流量挤出，标记 truncated，不作为完整选择目录请求证据；最终稳定源码后重采。

### 2026-10-28 显式跨应用导航的目录查询收敛

- **切片与反例：**主控核对调用链后，开放 `gpt-6-luna` 单一写者将 `readLowcodeRuntimeNavigation(projectId)` 的显式跨应用目标查找替换为既有正式应用目录 DataSet/DataView。先补真实 DataView 夹具：原有 36 项通过，新增 9 项因旧列表旁路失败；主控排除了授权读取未 mock 导致的网络伪 RED，确认重复主键夹具确实返回两行。原始 RED/GREEN 与范围见 历史证据「summary.md」— 路径 `evidence/cross-app-catalog-red-20261028/summary.md`（当前仓库未保留）。
- **实现与主控复核：**目标仅按可读 rowid 精确匹配，缺失或重复身份拒绝；名称按 AppDesc/AppName 的当次读取权限投影，均不可读则回退可读 ID。中间对象收窄为 id/name，不伪造 isDefault、企业字段或完整 LowcodeApplication。DataSet 获取后在 try/finally 内校验调用方执行身份，成功、失败、装载返回时过期及查询期间过期均释放；原执行应用与目标应用分离、导航根、蓝图 DataView 与授权并发收敛逻辑保留，没有第二份查询状态或旧 API 回退。
- **验证边界：**实施者导航 45/45、仓级 typecheck、定向 ESLint 通过；主控独立复跑导航、目录装配、PlatformApps、AppList 和应用切换五套测试共 78/78 通过，并运行正式 ClassModel/lowcode 合同生成、verify:rules 与 build:fe。具体门禁最终状态见本批证据。主导航 main.ts 不传显式目标，仅 project-settings 传入，而设置 UI 入口当前仍为只读提示；因此本分支只有自动化验收，没有真实 SPA 调用证明，不借上批普通进入应用烟测充数。
- **剩余与交付：**PlatformApps 上批 `e58c83d30` 已推送；当前仍有 projectReferences.listProjects、project-settings 两个业务目录旧调用，以及 LowcodePlatformApi 活跃应用选择内部的旧目录读取。后续优先核活跃选择链身份/中止/回执，引用摘要和设置类型需各自核完整消费合同，不根据缺失 IsSys 猜普通应用。没有线上业务/元数据写入，没有 Java 修改。暂存仅导航源码、相关回归、正式生成物、本台账及本批证据，整体目标继续进行。

### 2026-10-28 平台应用管理复用正式应用目录 DataView

- **实施与复核：**由 `gpt-6-luna` 单一产品写者实施，主控复核。PlatformApps 删除 `listApplications()`、项目数组及手写表格列，复用既有正式目录加载器，经 PageRuntime → DataSet → `7AB874097A1E8711A42FD845939A6E05@Base_AppSystemList@default`，以 RendererTable 和标准字段子组件绑定。刷新使用标准工具栏 action；当前企业仅作登录信息展示，不再提供只有一个选项的租户选择器，不建立前端租户授权。保留应用切换回执的前后核验及卸载/过期查询隔离。
- **边界修正：**主控保留原新建表单入口与空 ID 提示，补首次加载失败的同链重试，明确启用标准 DataView 状态/错误栏；正式查询未输出 IsSys 时不显示类型或删除入口，不将缺失值推断为 0。新建/删除仍沿原先明确报错的未实现路径，本批不宣称应用 CRUD 完成，也没有线上写入。页面内原生新建表单尚未迁移标准字段绑定，属于后续写合同切片，不算已统一。
- **验证与生成：**主控独立复跑 PlatformApps、AppList 和应用切换三套测试，31/31 通过；定向 ESLint、根 typecheck、完整 verify:rules、正式 ClassModel 生成、lowcode 合同生成及 build:fe 通过。规则扫描保留既有 AI model spec 2 warnings/1 info，前端构建保留既有 CodeMirror 动态导入告警。目录/概要/指南沿已有正式组件与目录加载器合同复用，ClassModel 产物由正式生成器刷新，未手改。
- **真实 SPA：**同一登录态通过原生导航进入平台应用管理，显示 62 条正式记录、首条“数据资产管理”；标准刷新后仍为 62 条且状态 Loaded。新建表单打开后取消，没有提交；选择 D99 元数据管理行“进入”，同一 SPA 到达正式服务器管理页，再通过浏览器返回平台目录并原生导航回应用卡片页。状态栏显式开启后的再刷新已验证 Loaded。细节见 历史证据「live-spa.md」— 路径 `evidence/platform-apps-dataview-20261028/live-spa.md`（当前仓库未保留）。未修改、启动或部署 Java。
- **当前剩余范围：**源码中旧 `listApplications()` 消费仍在 lowcode-runtime 的跨应用导航、projectReferences.listProjects，以及 project-settings；LowcodePlatformApi 内部旧目录适配尚存。后续逐个沿真实语义收敛，不以本次两个可见目录已统一外推整仓完成。暂存仅本页、相关测试、正式生成物、本台账及本批证据；不自动混入其他业务修改。

### 2026-10-28 用户反馈：卡片字段不可见的暗色主题修复

- **现场定位：**用户反馈“卡片上字段没绑定数据”。本轮直接读取真实 SPA DOM，目录仍有 62 条，首卡 `.field-value` 的值为“数据资产管理”，但计算文字色为 `rgb(48,49,51)`，暗主题主文字变量为 `#edf2f7`。绑定值存在，标准 FieldContextRenderer 的固定深色字体导致视觉上近似空白；上批验收只确认值和导航，遗漏了暗色卡片的文字对比度。
- **修复与回归：**低价模型将标准字段标题/值分别改为 Element Plus regular/primary 主题文字变量，保留无主题时的原亮色 fallback。未在页面手传值、创建数组或重建数据绑定。新增真实 RendererList/RendererHostScope/FieldText 与 PageRuntime/DataView 回归，currentRow 指向第三行时，前两张卡片仍显示各自行的不同字段值。测试环境不加载 SFC 样式，已删除无效的 JSDOM 颜色断言；真实颜色由浏览器验证，调查失败日志不冒充有效产品 RED。
- **真实 SPA 复核与门禁：**修复后同一值“数据资产管理”的计算文字色为 `rgb(237,242,247)`，与当前主题变量一致；截图可见首两行卡片的应用名称、描述恢复清晰，目录仍为 62 条。主控独立复跑列表/表单/详情 39 项通过，根 typecheck、定向 ESLint、完整 verify:rules、build:fe 及 diff check 通过；保留既有 AI model 2 warnings/1 info 和 CodeMirror 构建告警。没有公开属性或声明变化，ClassModel 校验通过，未手改产物。没有配置/数据写入或 Java 修改。验证范围及结果见 历史证据「summary.md」— 路径 `evidence/application-card-field-display-20261028/summary.md`（当前仓库未保留）。

### 2026-10-28 默认应用目录接入 SPARK data 与标准列表

- **实现：**低价模型为 DataView 查询配置补齐 `distinct` 的布尔校验、序列化、请求捕获和后端 DISTINCT 编码，省略继续为 false；没有浏览器本地去重。默认 AppList 以现有正式目录空间 `7AB874097A1E8711A42FD845939A6E05` 和 `Base_AppSystemList` 装配 PageRuntime/DataSet/DataView，元数据从正式设计 API 读取，执行器复用 DataSpaceApi、共享 HTTP/Bearer 和登录态上下文。原 AppList 的 `listApplications()`、项目数组和手写卡片分支已删除，使用原标准 RendererList 绑定；显式蓝图场景入口仍按其正式场景加载。
- **主控复核与线上修正：**首次查询由页面统一触发，删除了装配器重复查询。服务端正式模型不输出 IsSys，原“必须输出该字段”检查会阻断目录，现改为只要求主键与名称合同；缺失/不可读的 IsSys 不推导为非系统应用，依赖标签与删除操作隐藏，不扩大权限或更改模型定义。租户范围继续交后端登录态判断，未建立 tenant/root owner。旧请求中 Type/PrimaryKeyFields/RelationFilterType 未机械加入协议；使用正式模型绑定和原 SPARK 查询合同的真实读回已成功。
- **自动化与生成：**主控独立复跑 spark-data 查询配置 37/37、SPARK 查询执行/协议 232/232、目录装配/页面/绑定 15/15 通过；原始 RED/GREEN 和测试范围分别见 历史证据「query-distinct」— 路径 `evidence/query-distinct-20261028/summary.md`（当前仓库未保留）、历史证据「catalog」— 路径 `evidence/application-catalog-dataview-20261028/summary.md`（当前仓库未保留）。页面最初过时断言失败记录为迁移日志，不伪称有效 TDD RED。主控发现并交回修复 IsSys 测试夹具必填类型、资源子目录超限，以及不能将默认目录 distinct 要求强加给已部署显式场景的问题；最终根 typecheck、定向 ESLint、完整 verify:rules、生产 build 和移动模块后的 build:fe 均通过。规则保留既有 AI model spec 2 warnings/1 info、构建保留 CodeMirror 动态导入告警。ClassModel 及 consumer ledger 均使用正式生成器，保留当前源码派生合同和相应索引更新；生成器同时刷新当前源码中已有但旧清册未收录的声明。
- **真实 SPA：**最终代码新会话下，默认目录标准列表读回 62 条，包含元数据管理；IsSys 缺失时 0 个删除按钮。通过标准卡片点击进入元数据管理后，在同一 SPA 到达 D99“服务器管理”，无整页刷新、无正式数据写入。热更新旧会话的切换服务缺失单独登记，新启动会话未复现。详情见 历史证据「live-spa.md」— 路径 `evidence/application-catalog-dataview-20261028/live-spa.md`（当前仓库未保留）。
- **剩余与状态：**仅默认 AppList 显示消费者完成迁移；PlatformApps、project-settings、运行导航跨应用及 projectReferences 的其它目录调用尚在队列，不能把它们当已统一。默认 AppList 的创建/设置写入仍沿原有不可用提示；本批不扩展写业务。继续推进 SPARK data 唯一通道总体目标，不修改/启动/部署 Java。

### 2026-10-28 登录态查询上下文公共能力

- **已实施：**低价模型新增 `LowcodeApi.readAuthenticatedRequestScope()`，只要求有效登录，返回不含应用/租户头或凭据的上下文；身份标识与 session revision 用于识别旧异步请求。Bearer 仍由同一 HTTP 拦截器注入，数据范围与授权交后端。原 `readRequestScope()` 共用登录校验，原应用身份、token 和请求头保持既有合同。
- **主控复核：**纠正了失败用例中未绑定类方法会丢失 this 的问题；有效 RED 为方法缺失时 3 失败/1 通过，GREEN 为 4/4。低价模型相关回归 176/176，主控独立 API/平台/应用查询回归 50/50、根 typecheck、定向 ESLint、lowcode contracts check 和 diff check 通过。公开 ClassModel 使用正式生成器刷新，仅保留根 API 的合同产物。包 typecheck 仍有未改 `dictionary-workspace.test.ts` 的既有诊断。证据见 历史证据「authenticated-query-scope-20261028」— 路径 `evidence/authenticated-query-scope-20261028/summary.md`（当前仓库未保留）。
- **后续接线：**该能力是选择应用前目录查询的已知前置，当前尚未由应用目录 DataView 使用；未宣称目录 consumer 已迁移或真实 SPA 已验收。下一步将同一登录上下文接入原目录 FormKey 的正式模型查询，核对 DISTINCT/输出字段/总数和权限回包，再让目录组件绑定 DataView，删除旧读取链。本批没有业务/设计数据写入或 Java 修改；总体目标继续 active。

### 2026-10-28 用户纠偏：租户判断归后端，重新审视目录迁移前置

- **当前原则：**用户明确“前端不管租户，后端会按登录判断”。租户隔离、数据范围和授权由后端依据登录态执行；前端消费正式查询回包，不建立 tenant/root 权限模型。此前多条记录把“独立 tenant/root DataSpace owner 合同”当作继续迁移的必备外部前置，属于过度推论，现撤销该前置结论；历史请求和行数观察仍保留。
- **源码重新定位：**`listApplications()` 使用已有 `LOWCODE_APPLICATION_CATALOG_FORM_KEY` 查询 `Base_AppSystemList`；它与 D99 另一 FormKey 的 62/1 结果差异，不能证明必须新增租户 owner。`LowcodeApi.readRequestScope()` 当前额外要求选中应用并投影租户/应用请求头，这是前端实现约束，应核对后端现有登录合同，不能反过来当产品需求。
- **下一实施依据：**按同一登录态、原目录 FormKey、正式模型和查询语义，核对 SPARK data 查询配置及请求上下文，使应用目录可由 DataSet/DataTable/DataView 承接。应用身份、资源文件路径和异步失效隔离仍按各自真实语义处理；不凭行数差异在前端猜租户权限，也不为得到指定行数随意移除认证/请求头。低价模型已重新派工分析这条现有目录合同，主控复核后实施。

### 2026-10-28 Tenant 应用目录 owner 作用域对照

- **同会话真实 SPA 对照：**homepage tenant `/app-list` 当前渲染 62 个应用卡片；正式 D99 `功能管理` 空间中对 `Base_AppSystemList` 执行只读模型预览得到 `Loaded 1/1`，唯一行是 `元数据管理 / D99A1DCE9894698799101EFD70F8FC76`。此次观察更新了早前目录 61 项的历史计数；旧数值只代表当时页面状态。
- **设计合同：**该 DataSpace ID `7AB874097A1E8711A42FD845939A6E05` 共 24 个模型；`Base_DataModel` 与 `Base_AppSystemList` 均无已配置命名视图。DataSpace 是 D99 scope 下的 `Base_AppSystemList` 记录，不是 62 项 tenant 目录的同范围查询；不能借用该 owner 或自行加 DataView 伪造等价。详见 历史证据「tenant-app-catalog-scope-dataview-20261028.md」— 路径 `evidence/tenant-app-catalog-scope-dataview-20261028.md`（当前仓库未保留）。
- **当次 SPA 复测：**复用用户已授权账号登录并确认导航显示“王涛”；tenant 应用目录为 62 卡片。D99 数据空间目录服务回执为 `Total 1346`，第一页 10 条应用列均为“未解析应用”。这是当前首屏 owner 映射异常证据，不外推到其余 1336 条，旧同日 `Total 1334` 为历史时点。详情见 历史证据「d99-dataspace-catalog-unresolved-owner-live-20261028.md」— 路径 `evidence/d99-dataspace-catalog-unresolved-owner-live-20261028.md`（当前仓库未保留）。
- **首行设计诊断：**只读打开第一页“账户设置”，目标 DataSpace ID `2C76CB8B29B72CC9F566A65469BDC972`；设计器报数据模型目录未完整确认、暂无视图配置，并显示共享配置变化错误，新增模型/保存布局禁用。没有写配置；owner unresolved 与该设计状态的因果关系未证实。见上述同一证据。
- **源码边界：**homepage route 在 `config/navigation/vue-pages.json` 注册为 tenant scope 且未声明 `dataSpaceId`；`AppList.vue::loadProjects()` 的无场景分支仍调用 `lowcodeApi.platform.listApplications()`。`loadLowcodeRuntimeScenario({projectId,scenarioId})` 按当前 route projectId 加载 pagedata，并以当前 `X-AppId` 检查请求 scope；直接将 D99 的 `7AB...` 常量加到 homepage 不会建立有效 owner，反而按 `homepage/7AB...` 读取配置。正式应用模型缺口是全局 owner/服务端 scope 与权限合同，不只是缺视图。
- **当前结论：**`gpt-6-luna` 完成两轮源码审计：现有目录 DataSpace 只能归属正式应用 rowid，tenant/root owner、owner 解析及其授权合同缺失；`homepage` 是目录路由作用域标记而非已证实的 DataSpace 身份。旧 `listApplications()` 又不暴露 DataView 所需的逐行字段权限上下文/总数回执。不得把 D99 的 DataView、任意应用 owner 或合成权限套给全局目录。源码证据与正式前置条件见 历史证据「tenant-app-catalog-dataspace-owner-feasibility-20261028.md」— 路径 `evidence/tenant-app-catalog-dataspace-owner-feasibility-20261028.md`（当前仓库未保留）。当前保持 consumer 和旧读取链不变，登记为活动旁路；无 Java 修改或业务写入。

### 2026-10-28 D99 功能管理 DataSpace 命名视图核验

- **真实 SPA 证据：**复用用户已给的 NewApp 测试账号登录，D99 正式数据空间目录按名称查到归属“元数据管理”的“功能管理”空间，设计器目标 ID `7AB874097A1E8711A42FD845939A6E05`。画布显示 24 个模型、12 张数据库表、11 个字典、1 个文件资源、0 条关系；主业务模型为 `Base_NavigationInfo`。
- **DataView 结论：**该空间中只读打开 `Base_DataModel` 与 `Base_AppSystemList` 的正式模型定义，两者“数据视图”页均提示需先选择或新增视图，“保存视图配置”和“新增视图草稿”不可用；本次未编辑、增建或提交。证据范围仅为这两个模型。详情见 历史证据「d99-function-management-appsystemlist-view-audit-20261028.md」— 路径 `evidence/d99-function-management-appsystemlist-view-audit-20261028.md`（当前仓库未保留）。
- **统一接入判断：**D99 该空间不是全局应用目录可直接复用的已配置 DataView owner。仓内 `Base_AppSystemList@catalogApps` 属数据空间目录场景，不能借用来替代 homepage/平台目录的 route scope、结果范围和服务端授权。新增视图只有在正式 owner 与授权范围获得服务端/SPA证据后才实施，不能单凭数据空间设计页可创建就推定全局消费者可用。
- **低价模型复核：**`gpt-6-luna` 对当前台账队列及源码复核，未发现 owner、scope、正式权限与提交回执合同完整的可安全代码切片；未改源码或测试。NavHost、ProjectPlanning、AgentWorkflowFiles 仍依次缺正式目标/字段授权、规划附件与描述来源、权限投影及文件路径查询回执。下一步沿目标场景的正式 DataSet → DataTable → DataView 只读核对，再按 owner 记录行身份、字段权限、查询/保存回执及冲突/未知结果；确认合同后才为真实差距建立 RED 并实现，不改 Java。
- **本轮交付边界：**当前工作树开始时干净。本轮只读 SPA 证据、唯一台账与 evidence 文档；未写正式空间、模型、视图、条目或布局；没有代码改动或测试结果。

### 2026-10-28 DevSystem NavHost 与游离 DataSpace 最新 SPA 复核

- **会话与真实入口：**使用用户已提供的测试账号恢复本地 SPA 会话，导航栏显示“王涛”；没有再次索取账号，也没有把密码记入文件。通过 D99 正式路由打开 DevSystem `appworks-tool-dev`，页面明确显示“当前导航未配置项目切换关系”，蓝图为“项目蓝图为空 / 0 页面”。未切换项目、未保存配置或修改业务数据。
- **游离 DataSpace 证据：**在数据空间目录通过标准目录视图按 `AI` 筛选，UI 显示 `Total 9`。其中“AI助手”正式空间 ID `25F8CEA8B08D00D5C82ECC40E029814D`，设计器只读显示 11 个模型、主业务模型 `AI助手数据`，并提示“尚无视图配置”；查询绑定指向“SPARK 数智化项目管理 / 智能助理”及 `vue:/domains/ai/views/AIAssistantView?context=global`。仓内没有找到该页面实现。按 `项目` 筛选显示 `Total 66`，当前第一页可见记录均标示“未解析应用”；不外推到未显示页。以上证明存在正式 DataSpace 身份和页面绑定但 owner 未解析的配置，不能按名称猜补 owner、scope、视图或权限。
- **低价模型审计与选择：**`gpt-6-luna` 复核 B1 AI 批量新增会话后，未找到能建立有效 RED 的代码缺陷：候选字段、权限预检、原 DataView 暂存及防止部分追加重放已覆盖。固定 system prompt 仍缺部署映射 Agent 的启用状态及批准提示词版本/摘要正式证据，因此保留为部署合同缺口，不在前端猜造配置。另一低价审计确认 AppList 根 fallback、PlatformApps、project-settings 和跨应用导航各自缺少可证明同范围的正式 DataView owner/scope；不接错应用内 DataView，也不制造 root owner。
- **交付边界与下一步：**本轮只读 SPA 查询，没有配置写入、条目变更或 Java 修改。详细 UI 事实见 历史证据「dataspace-owner-and-devsystem-live-spa-20261028.md」— 路径 `evidence/dataspace-owner-and-devsystem-live-spa-20261028.md`（当前仓库未保留）。先按活跃页面正式绑定和已解析 owner 建立“DataSpace 身份 → DataView → 消费者 → 权限/回执”映射；DevSystem 项目切换待正式跨项目候选 DataSet/scope/授权合同，不能用当前空关系冒充烟测通过。`AgentWorkflowFiles@directory` 最新 `[1003] 文件夹路径不存在` 仍以 2026-10-28 前条为准。
- **基线与交付：**本轮开始时产品代码最新提交为 `008af6b36`，台账/证据 HEAD 为 `40c354f6a`，工作树干净且远端同步。此次只增补证据和本台账；交付状态以本轮 Git HEAD 与远端跟踪分支为准。

### 2026-10-28 认证会话恢复与真实 SPA 复核

- **账号上下文纠正：**用户已在本任务明确提供并授权使用测试账号；本轮不再索取账号。通过当前登录页认证成功，进入 SPARK 应用列表，导航栏显示已登录用户。密码未写入台账、命令输出或代码。
- **真实 SPA 根目录复测及前次证据更正：**用已认证会话直接打开干净的 `/t/NewApp/homepage/app-list?__sparkNavigationId=appworks-tenant-app-list`，应用工场目录稳定显示 61 个应用卡片，未出现视图缺失提示。先前 `SCENARIO_VIEW_FILE_MISSING` 与“原页面身份已失效”出现在点击首张卡片“进入应用”之后、路由仍停留 homepage 的跨应用切换过程中；该状态不能作为根目录缺视图的证据。用户未提供过期身份下的写操作，也未创建、设置或删除应用。
- **正式设计核对：**D99“元数据管理”正式目录按完整 ID 查到唯一“功能管理”空间；设计器画布显示 24 个模型，`Base_AppSystemList` 的数据视图数为 0。该空间归属 D99，不能直接证明 homepage 可用。源码 `vue-pages.json` 将 `/app-list` 注册为 tenant scope，未配置 `blueprintScenarioId`；`AppList.vue::loadProjects()` 在没有场景 ID 时仍调用 `lowcodeApi.platform.listApplications()`。因此干净 homepage 上 61 个卡片确认的是旧目录读取仍可用，不能记成 DataView 成功。数据空间目录在 D99 上下文的应用筛选只列“元数据管理”；未找到 homepage owner 或被服务端认可的根 scope。数据空间运行时按 `(projectId, scenarioId)` 读取场景文件（`src/platform-adapters/data-space/lowcode-data-space-runtime.ts:85-100`），D99 的 7AB 配置不能替代 homepage owner。
- **验收状态：**当前可复现缺口是 homepage 应用目录仍依赖 `listApplications()`，而 SPA 未提供已确认的 DataSpace owner / scope / 服务端授权合同来安全迁移；保持现路径，不伪造 DataView owner 或权限。没有正式数据/配置写入，未改 Java。

### 2026-10-28 Workflow 文件编辑保存走 DataView

- **RED 与实施：**先提交的失败用例及原始输出见 历史证据「agent-workflow-file-dataview-save-red-20261028.txt」— 路径 `evidence/agent-workflow-file-dataview-save-red-20261028.txt`（当前仓库未保留）。实施后 design.json / definition.json 的既有行只允许改 `content`；页面草稿镜像到原 DataView 编辑值，通过 `DataSet.saveChanges({views:[...]})` 提交。资源 executor 校验原查询身份与远端基线，再复用既有 `LowcodeDesignFileUpload` 文件存储适配并按字节读回；结果未知时保留原 DataView 捕获，重试只核对原文件字节、不重发上传。取消从 DataView 基线恢复。未扩展创建、删除、发布。
- **复核与门禁：**主控发现并修复默认上传器 ESLint 问题及两个函数参数过多的 AI 编码规范问题。定向测试 2 个文件、51/51 通过，输出见 历史证据「agent-workflow-file-dataview-save-green-20261028.txt」— 路径 `evidence/agent-workflow-file-dataview-save-green-20261028.txt`（当前仓库未保留）；`pnpm run typecheck`、9 个改动文件 ESLint、`pnpm run verify:rules` 与 `pnpm run build` 通过。规则扫描保留既有 AI model spec 2 warnings/1 info；构建有既有依赖动态导入及 chunk 体积警告。没有修改公开 ClassModel 合同，正式合同检查通过。
- **提交推送：**实现提交 `55ad0a6f3` 与台账提交 `1b0a5e80c` 已推送至 `origin/codex/ai-data-entry`；随后远端回执确认从 `2a1c32f6b` 快进到 `1b0a5e80c`。
- **真实 SPA 边界：**未完成 authenticated SPARK SPA 的文件编辑、DataView 保存及重开读回烟测；IAB `getTab` 返回 `browser.user is unavailable`，桌面窗口当前不是目标 SPARK 标签。本次未在服务端写入 Workflow 文件，也未改、启动或部署 Java。自动化夹具和本地构建不等同真实服务验收。
- **继续路线：**用户确认可通过数据空间设计补齐游离数据。按当前治理，只能为已确认、服务端承认的 owner 补正式 DataTable / DataView / 参数 / executor 定义；不得凭空制造 owner、scope 或权限。Workflow 文件写入已回到 SPARK data 的 DataView/DataSet 业务链，底层文件 API 只在资源 executor 中执行存储适配。后续仍须在有效 SPARK SPA 会话完成真实读写与重开读回，并继续处理其它游离 owner。

> **当前源码与 SPA 审计覆盖：**截至本条更新，产品代码最后变更为 `008af6b36`，随后只有证据/台账提交，最新提交号以 Git HEAD 为准；此前目录 owner、DataView 查询和绕行清单仍以本节与末尾 2026-10-28 审计为准，Workflow 文件可编辑保存新增事实见本节首条。后续依据当前源码、真实 SPA 证据及唯一执行队列持续更新，历史调用点计数不替代当前核验。

### 2026-10-28 named-view 测试运行上下文修复

- **根因与修复：**`data-space-view-parameter-input.test.ts` 的 named-view 用例直接挂载 `DataSpaceDesignPage`，未建立页面现在要求的 `X-AppId` 执行作用域和正式蓝图 `Base_NavigationInfo@default` DataView，因而在打开被测设计会话前被守卫拦截。低价实施者只补测试夹具，未改产品代码、未放宽断言。
- **主控复核：**原失败的 named-view 用例及三个受影响测试文件复跑通过：3 files / 91 tests。`pnpm run typecheck`、目标 ESLint 与 `git diff --check` 均通过。改动仅在 `tests/runtime/page/design/native/data-space-view-parameter-input.test.ts`；本轮产品代码基线不变，未做真实 SPA 认证、业务查询或数据写入，未改/启动 Java。
- **账号上下文：**用户账号已在本任务提供，不再要求重发。此前服务端对 `wangtao` 的认证失败及剩余次数仍按上方历史事实处理；本轮没有再次尝试认证，也没有把测试夹具通过记作服务端烟测。

### 2026-10-28 数据库预览 DataView 作用域与复制权限预检

- **物理表/视图预览：**低价实施在两条 DataView executor 的网络请求返回后、同步列定义前重新检查原查询 scope，阻止过期响应先污染已切换场景的 DataTable；刷新时先设 pageSize 再设 page，避免设页大小把 pageIndex 重置为 1。自动化覆盖正式目录字段投影、服务器 total、空结果 Loaded 状态及 scope 失效不发布行/列。RED 证据见 历史证据「database-preview-stale-scope-red.txt」— 路径 `evidence/database-preview-stale-scope-red.txt`（当前仓库未保留）、历史证据「database-preview-page-reset-red.txt」— 路径 `evidence/database-preview-page-reset-red.txt`（当前仓库未保留）。
- **复制表：**复制前预检表 DataView 的显式身份能力、表级新增和表行字段权限，并预检全部字段 DataView 新增权限；拒绝时不暂存新表或字段。成功测试仅在测试夹具显式模拟服务允许字段新增的查询回包；默认拒绝用例证明零 pending 与零保存提交。RED 证据见 历史证据「database-copy-permission-preflight-red.txt」— 路径 `evidence/database-copy-permission-preflight-red.txt`（当前仓库未保留）。四个关系回归测试准备改用 `addRowWithIdentity`，不放松 DataView 正式主键守卫；历史失败原因见 历史证据「database-relation-addrow-identity-red.md」— 路径 `evidence/database-relation-addrow-identity-red.md`（当前仓库未保留）。
- **主控复核与门禁：**预览、目录操作及页面宿主 3 个测试文件 109/109；typecheck、六个改动 TypeScript 文件 ESLint、正式 `generate:lowcode-contracts`、完整 `verify:rules` 与 production build 通过。规则扫描保留既有 AI model spec 2 warnings/1 info；构建保留既有依赖注释/CodeMirror 动态导入及大 chunk 警告。ClassModel 未变。
- **在线验收边界：**本轮未做真实 SPA 数据查询，未写正式目录或业务数据，未改/启动 Java。测试仅证明本地 DataView 合同与自动化模拟；不能证明物理资源身份、稳定主键或服务端字段授权回包。用户提供的账号不再重复索取；此前认证失败后本轮未重试，因此数据库授权与服务端读回烟测仍未完成。整体 SPARK data 唯一通道目标保持 active。

> **当前入口（2026-10-28；产品代码基线 `008af6b36`，台账最新提交 `1965b9e0c`）**：继续按 [SPARK data 元数据平台完整整合计划](ledger-history-part-04.md#2026-10-24-spark-data-元数据平台完整整合计划) 推进；按复杂度选择低价模型实施，主控复核与烟测；不改、启动或部署后端 Java，业务数据唯一走 SPARK data。用户确认可通过数据空间设计补充正式数据空间定义；适用于已识别且由服务端承认的 DataSet owner，可补模型/字段/视图/参数/executor 注册，不能自行制造 owner、scope 或权限。业务层 owner 的查询/编辑/暂存/保存应收敛到绑定 DataView 的组件与 DataSet 提交；DataView executor 内部的真实资源存储适配可以保留，不构成第二条业务入口。当前源码复核和执行队列依据产品调用链、正式合同、自动化证据及真实 SPA 证据滚动更新；旧条目只保留其发生时的事实。当前代码、唯一执行队列和未完成 SPA/服务验收以本节及第 9 节为准；历史阶段顺序不自动构成派工指令。

## 2026-10-28 领域审计索引（未重验领域保留其历史基线；各切片的当前状态以前方最新证据为准）

| 领域 | 当前代码事实 | 当前验收与下一步 |
| --- | --- | --- |
| PageDesign 蓝图读取 | `preparePageDesignAgentRun` 通过固定 `LOWCODE_APPLICATION_CATALOG_FORM_KEY` 的 `PageRuntime → DataSet → BlueprintWorkspaceDataView(Base_NavigationInfo.default)` 读取规划树；PageDesign AI facade 的 `loadBlueprint()`、`previewBlueprintRemote()` 已 fail closed，避免回到原始 ProjectWorkspace gateway。页面工具/场景配置另有各自既有 DataView 交付链。 | 定向 guard/provider/editor 测试 33/33、typecheck、ESLint、`verify:rules`、production build 通过；本轮 SPA 已认证但只打开数据空间设计器，PageDesign 真实 Agent 运行/消费烟测未做。蓝图 gateway CRUD 定义保留，按实际调用者再审，不声明全仓已统一。 |
| Workflow 文件资源 | 正式 DataSpace `01000B6C7F84B4F1A85C91C4FC28E875` 已通过数据空间设计绑定文件模型 `AgentWorkflowFiles`，含 4 字段及 `default`、`directory`、`design`、`definition` 视图；配置沿 `DataTableBindingDefinition`、`DataViewDefinition` 和 `DataSet.saveChanges({views})` 保存/回读。WorkflowDesigns 页面与 AI activation 通过同一 PageRuntime/DataSet 的 DataView 消费目录与正文；design/definition 已有行仅允许更新 `content`，页面编辑投影同步原 DataView 草稿，提交/取消经 DataSet 保存或恢复；`LowcodeApi.design` 与 `LowcodeDesignFileUpload` 是正式 file executor 内部的存储适配。 | 早先真实 SPA 查询曾得到 `Loaded, 0/0`，只证明当次服务空集合回执；本轮重新查询同一 `AgentWorkflowFiles@directory`，服务明确返回 `[1003] 文件夹路径不存在`，该最新结果取代此前空集合状态。executor 正确保留错误，不将其转成成功空集合。当前编辑保存自动化 51/51、typecheck、改动文件 ESLint、完整 `verify:rules` 与 production build 通过；证据见 历史证据「data-space-workflow-directory-live-20261028.json」— 路径 `evidence/data-space-workflow-directory-live-20261028.json`（当前仓库未保留）、历史证据「workflow-missing-directory-red.txt」— 路径 `evidence/workflow-missing-directory-red.txt`（当前仓库未保留） 与 历史证据「agent-workflow-file-dataview-save-green-20261028.txt」— 路径 `evidence/agent-workflow-file-dataview-save-green-20261028.txt`（当前仓库未保留）。没有可读 workflowId，真实文件编辑、DataView 保存/拒绝、关闭重开读回和 Agent 下游消费仍未验收。 |
| 应用目录与项目候选 | `AppList.vue` 有正式 `route.meta.blueprintScenarioId` 时由 `PageRuntime → DataSet → Base_AppSystemList@default` 驱动并直接绑定标准 `RendererList`；无场景身份的根 fallback 仍走 `listApplications()`。另有三个已确认调用面：`PlatformApps.vue` 读取目录，`project-settings.ts` 解析目标应用，`lowcode-runtime.ts` 在显式跨应用启动导航中解析应用。`ProjectReferences.listProjects` 仍是 `useDevState` 暴露的 gateway 定义，但当前没有确认页面调用，不计为活跃消费者。D99 正式 7AB `Base_AppSystemList` 绑定 `QYVirtualPlat.Base_AppSystemList`，23 字段、0 命名视图，`IsSys` 输出关闭。此次认证 SPA 对模型执行 DataView 预览，正式返回 1 行：D99 元数据管理应用本身。 | 根 `/app-list` 旧请求历史返回 61 行/卡片，但 D99 7AB DataView 在当前 D99 scope 只读到本应用 1 行；二者范围不同，不能把 7AB 借给 `homepage`。没有正式 app-less/root owner、请求 scope 与服务端行/字段授权合同，因此不能先补一个命名视图再把它接到根路由。正式 7AB 保留；仅当有明确的 D99 范围消费者时，才按其实际语义评估视图定义。其他三个活跃调用面仍须逐一确认宿主与范围后迁移。 |
| 数据库物理表/视图预览 | 页面将预览参数暂存于 DataSet 输入表，并绑定 `DatabaseTablePreviewRows@default` DataView；命令查询由 `database-catalog-preview-view-ops.ts` 的资源 executor 适配动态物理表请求。该适配使用真实 `dbId/tableName`，`Filter: null`，底层调用 GetData 是动态物理资源存储适配，不是页面层的第二查询入口。 | 当前 DataView 返回构造 `fieldAccess`：可读限制为正式列投影中的返回字段，写入一律拒绝；这不是已证明的服务端权限回包。需核实这是数据库管理只读预览的正式授权合同，并补场景失效、列投影、空结果、分页等 DataView 消费验证；未有服务端范围/字段权限证据前不把它改成普通模型绑定，也不删除 executor。 |
| DevSystem 工具版本 | `ProjectToolVersion.default` 已在正式 7AB DataSet 中由标准 `RendererTable`/字段子组件消费；查询经 DataView 资源 executor 读取版本摘要。页面没有版本删除操作。当前工作树移除了未调用且绕过 DataSet 的 `ProjectWorkspace.deleteRemotePageVersion`、`PageFileApi.deleteVersion` 与 page-file gateway 删除能力；底层版本删除继续不可用。 | 正式定义保存并关闭重开读回已由同 SPA 证据确认；但当前蓝图没有可用正式 `cfg:` 工具页目标，运行态版本查询/切换隔离未验。新增负向合同 RED 原始输出见 历史证据「page-version-delete-api-red.txt」— 路径 `evidence/page-version-delete-api-red.txt`（当前仓库未保留）；删除权限与未知回执合同仍未建立，本次不启用或补造。 |
| ProjectWorkspace 蓝图读取 | `ProjectWorkspace.loadBlueprint()`、`previewBlueprintRemote()` 及其 gateway root reader 已移除；DevSystem 正式蓝图树由 `PageRuntime → Base_NavigationInfo DataView` 投影。跨项目引用适配仍保留 `projectReferences.listProjects/loadProjectBlueprint`，调用 `listApplications()` 与 `lowcodeApi.blueprint.readRecords()`；当前全仓搜索只确认 `useDevState` 暴露工作区方法，没有确认业务 UI 调用。将它记为可达的潜在业务入口，需补消费者/权限 owner 证据后迁移或删除，不能写成已经统一。 | HEAD `6c51e7853`：typecheck、受影响文件 ESLint、完整 `verify:rules`、production build 通过；ClassModel 正式生成器通过。受影响测试 34 files/1245 tests 中 30 files 通过、8 failures 已保存至 `notes/evidence/project-workspace-blueprint-load-affected-tests.txt`；不得宣称全绿。 |
| SPA 认证入口 | `LoginView` 的企业选项显示企业名，提交值使用目录正式 `ShortName`；唯一显示名匹配才自动选择正式简称，不覆盖手动输入。 | 产品提交 `95cc4d1cb`；目标测试 8/8、ESLint、typecheck 通过。本会话用用户提供的 `领码科技/wangtao` 登录成功，SPA 显示用户“王涛”；此前认证失败为历史尝试，不覆盖当前成功会话。密码未写入台账。本标签已标记留存。 |
| DevSystem 项目切换 | `NavHostProjectPicker` 通过当前 `__sparkNavigationId` 查询 `Base_Navigation_DataRelation@default`，按正式关系绑定候选 DataView；满足可读主键/值字段条件后才允许切换当前编辑的 ProjectWorkspace。 | 本会话认证 SPA 打开 D99 `/dev?__sparkNavigationId=appworks-tool-dev`，蓝图树加载 41 个页面；当前导航关系 DataView 查询为 0 行、picker fail closed。7AB 关系模型无过滤只读预览共 9 行，但没有当前 NavHost 记录。既有“应用系统选择”DataSpace `03D8E17A88BC6E0AB1B2DF6787F8E779` 的 `Base_AppSystemList` 正式预览也只返回 D99 当前项目一行，因此不能作为跨项目候选源；未复制关系、未写配置或切换。关系暂存命令的 3 个测试文件 23/23 通过。仍需正式的跨项目候选 DataSet/scope/授权后再配置宿主关系并验证目标读回。 |
| 静态 Vue 页面 DataSpace 身份投影 | `vue-pages.json` 可选 `dataSpaceId` 经页面注册表校验/规范化，并由 `lowcodeApplicationCatalogNavigation()` 投影为既有 `RuntimeNavigationItem.blueprintScenarioId`；后续由现有 `SystemPageIdentityResolver` 注入 route meta，业务页仍通过 PageRuntime/DataSet 消费。 | 56 项注册表/导航定向测试和 49 项路由/导航回归通过；ClassModel 正式生成、typecheck、目标 ESLint、`verify:rules`、production build、`verify:docs` 通过。没有给任何正式页面配置该值，也没有改变当前运行页身份。该投影只传递场景标识，不创建正式 DataSet，也不提供无应用上下文时的请求范围。 |
| 平台应用目录读 | 当前源码旧 listApplications 及其生产消费者已删除；默认 AppList、PlatformApps、选择、显式导航、导航根、设置与引用均经正式 DataView 读取。host 仍拼装默认视图配置，配置驱动未完成。 | 真实目录 62 条与 D99 激活/原生返回已验；9 文件 205 项定向通过，完整包及历史面板的 9 项失败在基线复现。下一步用已有数据资源/空间管理维护正式视图配置，复用加载装配并删除 host 硬编码。设置/引用真实 UI 仍未接通，不作为已验页面。 |

### 2026-10-28 认证 SPA 根应用目录路由与数据空间身份复核

- **低价模型源码复核：**静态租户页由 `config/navigation/vue-pages.json` 注册；导航 host 给的是 path/title，不带 `blueprintScenarioId`。`AppList.vue` 仅在动态节点注入 `route.meta.blueprintScenarioId` 时启动 DataView；根租户页回退 `lowcodeApi.platform.listApplications()`。该 API 固定 `Base_AppSystemList`/`LOWCODE_APPLICATION_CATALOG_FORM_KEY`，`Filter:null`、无租户输入，返回结果不含 DataView 权限上下文。数据空间目录 `catalogApps` 及隐藏 0C70 节点都是不同 scenario/owner，不能挪用。
- **真实 SPA 只读烟测：**复用当前认证标签。先访问 D99 下 `/app-list`，路由回落到 D99“服务器管理”；再访问正式工场 scope `/t/NewApp/homepage/app-list`，应用卡片正常显示。AX 树解析到 61 个应用标题和 61 个删除按钮，无 alert/error 文本；没有点击创建、设置、切换或删除。应用列表页仍有操作入口，但源码中 create/delete handler fail closed，设置提示未接入治理写合同；这不证明后台权限或按钮操作效果。
- **执行裁定：**用户允许以数据空间设计补齐资源定义，但须先确立静态根路由正式 DataSpace owner 身份合同；推荐 route registry 显式引用经正式目录创建的 DataSpace ID，由 SPA PageRuntime 消费 `scenarioId@Base_AppSystemList@default`，而非借用固定 FormKey 或别的页面场景。未来烟测需在 `homepage` scope 真实读回行范围/字段权限，逐项比对现 61 个卡片、排序及切换行为，确认数据一致再删除 fallback。该路线仍需一个短设计与 RED 测试合同；本轮无代码改动或数据空间配置写入。
- **用户补充方向与低价模型复核（本轮）：**同意通过“数据空间设计”补齐游离在 DataSet 之外的数据资源。执行方式定为：逐消费者确定正式 owner 与请求/权限范围后，在该 owner 的设计器中绑定正式 DataTable 并配置所需 DataView；运行页面仍只走 `PageRuntime → DataSet → DataView`。源码确认低层 `DataSpaceRequestScope` 允许泛型请求头，DataView executor 可透传不带 `X-AppId` 的 scope；但正式 `LowcodeApi.readRequestScope()`、设计器 `createViewDesign()` 和 pagedata gateway 都要求选中应用，且当前没有经证实的平台 pagedata owner。设计器只补元数据定义，不创建服务端尚不存在的 owner、不授予范围、不把根路径或租户名猜成 `X-AppId`。61 行旧目录与 1 行 DataView 的现场读数来自不同场景和请求 scope，不能单独归因于视图过滤。全局 `/app-list` 暂保留旧读路径，待平台目录 scope、pagedata owner 与权限合同成立后，才能在正确 DataSpace 设计并做等范围读回。
- **2026-10-28 owner 审计更正：**随后完成的数据空间目录创建链审计进一步确认，现有 `Base_DataSet.sysid` 只接受正式 `Base_AppSystemList.rowid`，不支持 tenant/root owner；`homepage` 未证明是该正式 rowid。故此前“先在 homepage scope 建一个正式 DataSpace，再由 route registry 显式绑定”的表达只能作为服务合同具备后的方向，不能视为当前设计器已能实施。当前实现不得在 homepage 写入或挂载猜测空间。详见 历史证据「tenant-app-catalog-dataspace-owner-feasibility-20261028.md」— 路径 `evidence/tenant-app-catalog-dataspace-owner-feasibility-20261028.md`（当前仓库未保留）。

## 2026-10-28 删除链源码复核

- 当前基线提交 `2d6160cc9e769dd907827445af3edd70b66272f2`。源码复核确认，数据空间目录、数据库目录及对象、蓝图普通叶节点、挂载页面文件命令等已核实活动入口，均通过 DataView `removeRow()` / 删除命令行暂存，并由对应 DataSet `saveChanges()` 提交；底层资源 executor/owner 仍可执行存储适配，不构成业务页的第二条删除通道。
- 删除 owner 可承接领域校验、引用检查和多资源编排，但不得另建业务草稿/提交器或直接绕过 DataView/DataSet。SPARK data 的 `DataView.removeRow` 与 `DataSet.saveChanges` 是业务删除的统一入口；不同来源的资源适配及存储提交仍分别确认结果，不承诺跨来源事务。
- `lowcode-runtime.ts::createLowcodeProjectGateways().blueprint.deleteNode` 等兼容 gateway 删除方法仍有定义，但本次非测试调用者检索未找到确认的生产页面调用链：登记为保留兼容面，既不计作当前活动旁路，也不据此宣称全仓已清零。挂载页面删除由蓝图 DataView 与 PageToolFiles DataView 分两来源提交，可能部分成功。
- 数据库对象/API 头、字典定义及数据空间模型/字段等其他删除链，本次源码检查不足以证明正式服务回执、引用完整性、孤儿清理或级联结果；真实服务与逐资源语义仍待验收。不得把存在 DataSet 或源码路径当作生产删除闭环证据。

## 2026-10-27 源码复核快照（历史，按当时产品代码提交 `7d34c11e5`）

| 领域 | 当前代码状态 | 验收状态与未完成项 |
| --- | --- | --- |
| DevSystem 项目切换与 owner 生命周期 | `NavHostProjectPicker` 按路由 `__sparkNavigationId` 查询宿主关系 DataView，再按其 `dataSetId + DataName` 绑定候选 DataView；支持 `selectPid` 层级树。正式行主键和值字段复核后调用 `openEditingProject()` 切换当前编辑的 ProjectWorkspace。脏数据、未知回执及未完成创建/删除继续由原守卫保护。强制 Vue scope teardown 时，进程内 owner bundle 会保留同租户/项目/认证上下文的原 PageRuntime/DataSet/蓝图及 PageToolFiles owner；新 scope 通过认证指纹重新租用，清洁 owner 即时释放。 | 本轮已在认证 SPA 打开 D99 DevSystem，蓝图树显示 41 个页面；当前路由导航身份 `appworks-tool-dev` 的正式 `Base_Navigation_DataRelation@default` DataView 返回 0 行，页面显示“当前导航未配置项目切换关系”，候选入口 fail closed。未猜关系、未切换或写入。选择、切换、目标读回及真实服务切换回执仍待有效正式 NavHost 关系。自动化生命周期回归见下方历史条目；完整标签刷新、浏览器或进程重启后恢复明确不支持。 |
| ProjectPlanning 蓝图树与两种执行宿主 | 活跃内联 DevSystem 链及其 `BlueprintWorkspaceDataView` 支持纯多叶新增、受限既有叶更新、新增/更新混合及纯叶节点 move/reorder；命令在当前完整树与正式 DataView 上核身份、归属、父节点闭包、无环、输出字段、行/字段权限和 validator，随后按目标 IDs 通过一次 `DataSet.saveChanges` 提交并正式读回。unknown 或不完整成功回执保留原 owner/patch，阻止重放及切换；明确拒绝走原 owner 取消。`prepareProjectPlanningAgentRun` headless provider 同样用 `PageRuntime → LOWCODE_APPLICATION_CATALOG_FORM_KEY DataSet → BlueprintWorkspaceDataView` 预读树，但 owner 在 Agent 执行前释放，且 workflow 未注入该 DataView；经源码搜索只有定义与测试、未发现生产调用点。因此 `saveBlueprintAfterRun=true` 保持 fail closed 是未接入入口的安全边界，不列为当前生产实现缺口，也不为无调用方的 provider 先建 owner registry。 | 内联叶移动自动化、typecheck、ESLint、ClassModel、规则与 build 状态见最近历史条目，均已通过；headless provider 测试覆盖其拒绝行为。本轮复核未改实现，也未对线上蓝图写入。当前明确的领域缺口仍是 AI 删除引用完整性、父节点移动、混合 move/create/update/delete 和服务端多行部分成功语义；由于引用/级联/文件清理合同未证实，删除继续 fail closed。若后续找到该 headless provider 的正式生产调用链，再以真实消费合同重新评估 owner 生命周期。 |
| 工具文件正文保存 | 手动保存、Save All 和 PageDesign AI `autoSave` 共用 DevSystem 当前 `PageRuntime` 中的 `PageToolFiles` DataView；资源 executor 内部调用现有 file owner。owner bundle 对强制 scope teardown 时仍待核验的文件保存 attempt 保留原 DataView owner 与 saga，不自动重放；普通路由离开仍受既有保护。 | scope teardown 的 owner 恢复自动化已覆盖文件创建/删除 saga 与保存 attempt 重绑；没有证明完整标签刷新/进程重启恢复，也没有正式服务文件写入烟测。 |
| PageDesign AI 与参考蓝图范围 | 活跃 DevSystem 内联链使用当前编辑器；蓝图输入来自 DevSystem DataView 树，场景定义读写经正式 metadata DataSet/DataView，页面正文交付走 `PageToolFiles` DataView。PageDesign workflow 的 `ProjectWorkspace` 代理现已拒绝直调蓝图 CRUD/保存及 PageTool/远端版本写入口；蓝图读取、本地 PageTool 草稿仍可用。`preparePageDesignAgentRun` 仍是单独 headless preparer，源码无已核实生产调用点；其写入保持 fail closed，不能由此推断所有 headless 消费者都已统一。当前 UI 不传 `allowedOperations`，操作域未由该入口显式限缩；桌面显示关联、AI 填表、原型预览和可靠 SRS 导出仍要按真实消费者核实。 | PageDesign guard 的 spy 回归、专项测试、typecheck、ESLint、规则及 build 结果见最近历史条目并已通过；只证明拒绝 raw gateway 写入，不证明正式服务 AI 运行。新增源码审计确认 headless preparer 暂无生产调用点；后续若发现调用者，再核对其 owner 与保存链，不把所有 headless 消费者推定为已统一。 |
| 数据空间布局文件资源 | `DataSpaceLayoutEdit` 会话通过绑定的只读 `DataSpaceReferenceLayoutResource` DataView `refresh()` 读取布局；其 executor 内部调用 `LowcodeDesignApi.readTextFile` 作为文件资源适配实现，页面/会话没有独立文件读取入口。 | `data-space-layout-edit.test.ts` 已覆盖正式只读 DataView 发起读取及 unknown/save 行为。源码复核未发现“legacy layout”绕过；保持现有单一 DataView 消费链，不为消除适配器内部 owner 调用而重复封装。 |
| DevSystem NavHost 关系维护 | `BlueprintWorkspace.vue` 的“导航宿主”页签仍用 `BlueprintReadonlyInfo` 展示 `LOWCODE_APPLICATION_CATALOG_FORM_KEY@Base_Navigation_DataRelation@default`；查询按当前导航 `prowid` 过滤并校验身份、行归属和主键。`NavHostProjectPicker` 是独立只读读取 owner，不承担关系编辑。 | 当前 UI 没有关系新增/修改/删除工作流。源码、pagedata 和测试未证明关系行/字段写权限、必填/默认/类型合同或此模型的正式 SPARK data CRUD owner/readback。不得复用节点保存按钮、猜关系字段或以 DataSet 有 `saveChanges` 就推定服务端可写。先取得正式查询权限投影与写回执/owner 合同，再设计独立 DataView 会话；在此前维持只读与 fail closed。 |
| 平台应用目录读 | 当前源码旧 listApplications 及其生产消费者已删除；默认 AppList、PlatformApps、选择、显式导航、导航根、设置与引用均经正式 DataView 读取。host 仍拼装默认视图配置，配置驱动未完成。 | 真实目录 62 条与 D99 激活/原生返回已验；9 文件 205 项定向通过，完整包及历史面板的 9 项失败在基线复现。下一步用已有数据资源/空间管理维护正式视图配置，复用加载装配并删除 host 硬编码。设置/引用真实 UI 仍未接通，不作为已验页面。 |
| 物理表/视图数据预览 | `src/platform-adapters/resources/database/database-catalog-preview-view-ops.ts` 对 `/api/DataOperation/GetData` 传物理表/视图描述符；返回页由资源层解析并本地投影字段、合成只读 `fieldAccess`，再呈现在命令 DataView 中。业务入口为 `table-and-view-page.vue`。 | 确认是 DataView 外观下仍由资源层直接发业务 GetData、权限非正式查询投影的活动旁路。现有 `DataSpaceRuntimeApi` 的正式 `{scenarioId, metaName}` 查询合同不能表达物理 `Type/DbId/DbName/name` 身份；服务端权限与物理主键回执未证实。需先补公共 SPARK data 物理资源只读合同并验证真实服务支持；不在页面重用原始 HTTP、不伪造模型身份。 |
| 工作流定义文件读取 | `src/services/workflow-designs.ts` 与 `WorkflowDesigns.vue` 的活动读取链通过 `lowcodeApi.design.readTextFile()` 读取 `design.json` / `definition.json`；`saveWorkflowDesign` 当前拒绝写入。该配置文件读不等于业务行查询，但尚未绑定 SPARK data 的 pagedata/文件资源 DataView。 | 登记为配置资源读取旁路；尚无可验证的正式文件资源 DataView 身份、读权限与读取回执合同。先核现有文件资源适配器能否以语义资源注册并沿 DataView `refresh()` 消费；不因“文件 owner 在低层”直接判为合法，也不把当前只读误报成写链。 |
| 蓝图兼容 gateway | 活动 `src/platform-adapters/lowcode-runtime.ts::createLowcodeProjectGateways()` 仍将平台/蓝图 CRUD、导航授权及项目列表暴露为 gateway；其中 `lowcodeApi.blueprint` 底层使用 DataSpaceRuntime query/save，但业务消费者没有共享 DataView 编辑覆盖、取消及统一 DataSet 提交状态。DevSystem 当前工作台有单独 DataView owner，不能据此推断所有 ProjectWorkspace/headless consumer 已迁完。 | 这是“末端有 DataSpace API”但尚未统一 SPARK data 编辑/保存生命周期的兼容链。需按生产调用者和写操作逐一收窄或迁移；保留权限、发布文件和数据库两种持久边界，禁止通过套 `DataView` 名称掩盖现存 gateway 写入口。无生产调用者的 headless provider 不单独造 owner。 |
| 未接线的应用级关系依赖查询 | `data-space-design-api.ts::readRelationDependencyOptions()` 直接调用 GetData 并清空 `x-FormKey`，但本仓生产调用点检索仅命中测试。 | 作为潜在/遗留 API 缺口记录，不计入当前活动页面旁路或优先迁移量。接线前先定义正式应用级资源身份、权限结果、默认拒绝策略和 SPARK data owner；不直接接到页面。 |
| SPA 与总计划 | 本轮以已授权测试账号进入 NewApp 下 D99A 元数据应用，沿正式导航打开数据空间目录；读取当前列表及“所属应用”下拉，没有编辑/提交。 | 当前数据空间 DataView 显示 `Total 1334`，第一页有多条“未解析应用”；正式绑定 `Base_AppSystemList@catalogApps` 下拉只返回“元数据管理”。此观察证明当前目录视图与其消费的数据空间列表在同一 SPA 正常显示，不证明全局应用目录 direct GetData 的范围或权限等价。平台目录 owner、物理预览正式授权、WorkflowDesigns 文件 owner 仍未解；DevSystem NavHost 关系编辑缺写权限/owner 合同。其它开放项包括旧应用 00BE target、`_Base_DictData` 动态选项消费、完整删除引用合同、AI system prompt 部署绑定、B2 登记/测试/删除回执、C/E pending 与 D 权限专题 deferred。B1、数据库目录及字典排序等历史验收只按各自范围引用；源码/夹具不替代正式服务验收。 |

以下历史条目保留各阶段当时状态；若与上表或较新的实施条目不一致，以最近的源码复核为当前状态。代码/夹具结果不冒充部署成功。

## 2026-10-21 一页一循环：服务器管理（service-management-page）

- **节奏**：用户要求以页面为单位逐页闭环；本轮只做服务器管理页。
- **实页修复**：列表与注册表单此前无字段（未传 `autoColumns`，Vue 布尔缺省 false）→ 页面显式 `:auto-columns="true"`；新增只预置视图实有列（`Password` 正式模型 output=false，原预置触发 `SPARK_MODEL_SAVE_FIELD`）；编辑目标改按主键核对（保存被拒后数据层以新对象恢复同主键行，原对象相等判断使取消失败）；保存后回读无该主键时报错，不再误报「已保存」。夹具 `Password` 对齐线上 output=false。
- **实页结果**：列表、刷新、编辑取消通过；注册回执 `Code 200` 并回显 rowid，但回读 `Count 5` 不含新行，既有行均带 `entID`、新增无 `entID`（疑后端按企业过滤，未证实）。服务端疑似留有两条不可见 `i5-pilot-discard`（`4490A9FA…`、`4D4FC71D…`），页面无法删除。删除与测试连接未测。
- **差距**：列表列为模型全部字段原序（含系统字段），未按参考页取舍；密码无法录入（视图无该列）；矩阵实页列保持「部分」。
- **验证**：`tests/runtime/page/database` 41/41；typecheck；eslint 改动文件。证据 `notes/evidence/database-management-i5/live-pilot-browser-20261021-tier.json` → `serverPageCycle20261021`。
- **续（16:50）根因**：参考页及后端源码确认注册是 `POST /api/Db/registerServer` 业务命令（测连接、补企业、加密密码），本页直接插表语义错误。spark-data 仅有只读命令视图，缺写命令能力；用户要求走 spark-data 统一链。方案 历史证据「plan-database-server-register-command.md」— 路径 `plan-database-server-register-command.md`（当前仓库未保留）（已并入 v3，superseded）。
- **续（17:45）v3 实施**：总方案改为 历史证据「plan-appworks-integration.md」— 路径 `plan-appworks-integration.md`（当前仓库未保留） v3（单页流程、调用分类表、流程改进记录）。spark-data 新增 `bindDataSetCommandSubmit`（写命令：命令视图新增行 → `DataSet.saveChanges` → 回执；结果未知保留待核验，核验不重放；单测 5 例）；服务器页注册改走 `DatabaseServerRegister` 命令视图，**删除**原经 `Base_serverInfo` 插表的注册分支（`createFields`、新增行预置/密码过滤）；连接测试改读命令行；`r-text` 标准组件补 `showPassword`；ClassModel 已刷新。实页反向通过（`127.0.0.1:1` 被后端以连接拒绝驳回、无记录、无插表请求），正向待测试库。证据 `evidence/database-management-i5/live-pilot-browser-20261021-tier.json#serverRegisterCommand20261021`。
- **仍待**：正向注册（需可达未登记测试库）；删除实页未测；目录列表显示全部 16 列，参考页只列 ServerName/ip_address/Port/Type/createuser/createtime/description（下一轮按参考补列子组件）；两条不可见遗留行待后端清理。
- **续（11:35）复制表**：`database-catalog-copy-view-ops.ts`（_Base_TblList + Base_TblField 一次 saveChanges）；`copy-table-dialog.vue` + 工具栏「复制」；夹具 maplistadd 按请求分段回执。database 页测 51 例。
- **续（11:36）**：`compareName` 入参改为 `unknown`（与 `scalar` 一致），typecheck 通过；矩阵/遗留项同步复制与删除接线；表和视图页测补「复制表」对话框闭环（database 页测 52 例）。
- **续（13:50）统一 DataSet**：表/视图 `loadCatalog` 在同 FormKey 上可选装配 `Base_Desensitization_Rule`（不参与 hub 五表 full 判定）；字段网格 `FieldSelect.optionDataViewKey` 消费规则 DataView，禁止页面直查 HTTP。
- **续（14:06）**：同 DataSet 可选装配 `Dict_encryption_rule`、`TblField_type`；表/视图设计头（Expression/IsVisible 等）绑定 `_Base_TblList`/`_Base_ViewList` 当前行；`databaseCatalogDesignSavePending` 一次 saveChanges 提交表头+字段。database 页测 55 例。
- **续（14:12）Base_TblRln**：可选装配 `Base_TblRln@forTable`；`databaseCatalogRelationRefreshForTable` 用 OR 过滤 pktbid/fktbid；表设计对话框「关系」页签 + 删除走 `saveChanges`（非 HTTP remove）。database 页测 57 例。
- **续（14:16）v3 表设计周期**：按单页七步补语义卡 历史证据「research-database-management-i5-table-design.md」— 路径 `research-database-management-i5-table-design.md`（当前仓库未保留）；`saveTableRelation` 归类为模型保存 → `database-catalog-relation-form-ops` + `table-relation-dialog.vue`（增/编/删均 saveChanges）。database 页测 58 例。下一周期按分类表 #6 数据预览。
- **续（14:30）hub 布局 + 预览**：表和视图 hub 左侧仅数据库列表，服务器隐式绑定；表设计「数据」页签走 `DatabaseTablePreviewRows`→`POST /api/DataOperation/GetData`（物理表 Type=数据库表，scenarioId=FormKey）。database 页测 59 例。下一周期 #8 工作流。
- **续（14:55）表设计 #8 工作流**：可选 `Base_WorkflowDefinition@forTable` + `workflowStatus` 字典；`database-catalog-workflow-view-ops`（tblid + 可选 name/key/description/status 过滤）；表设计「数据流」页签；参考「设计」仍为 stub 未接。database 页测 60 例。下一周期 #9 AI 或 view-design parity。
- **续（15:00）table-design 收束**：数据流顶栏筛选 + 「设计」提示暂未实现；#9 AI 登记 I5 能力缺口（不挂空按钮）。下一页 view-design-dialog v3 周期。
- **续（15:10）view-design-dialog**：三页签（设计/输出/数据）；`_Base_ViewList` 扩展 sql/modid 等；`DatabaseViewPreviewRows` GetData；`Base_AppSystemList` 可选 + 应用选择对话框。database 页测 62 例。
- **续（15:30）v3 续做**：add-table 语义卡 `research-database-management-i5-add-table.md`；修复 relation addRow `CrudResult` 与夹具 Filter 索引 typecheck；矩阵/遗留项指向 hub 收束或 register-dialog。
- **续（16:10）hub + register**：`research-database-management-i5-hub.md`、`research-database-management-i5-register-dialog.md`；page test 注册确认→`registerTable`。database 页测 63 例。
- **续（16:15）copy/register-db/关系/服务器**：copy-table、register-database v3 research；夹具 T3 同库从表；page 关系保存 + 库注册；service-management 注册确认 vitest。database 页测 66 例。
- **续（16:30）删除**：delete-v3 research；hub 删表/删视图 + 服务器删确认 vitest（69 例）；修复 hub 删除确认未 import `RendererButton`。
- **续（16:55）表设计/组合 hub**：SyncMetaData、关系删除 page vitest；management-hub v3 research + hub 默认 catalog 面板测。
- **续（17:00）表设计关系列表**：补 `on-row-click` 选中行（编辑/删除依赖）；SyncMetaData + 关系删除 page vitest；database 页测 72 例。
- **续（21:50）设计 save/预览/应用**：表头 save、表/视图预览页签、视图应用选择 page vitest；应用列表补 row-click；database 页测 76 例。
- **续（22:05）add-table + 服务器编辑**：目录插表确认、服务器编辑 save、注册对话框测连；service-management-v3 research；database 页测 79 例。
- **续（22:40）表设计字段网格**：cnname 行内编辑 + 设计「保存」；字段元数据 `showCellControl`/`editOnDblclick`；设计对话框字段表 highlight-current-row。
- **续（23:00）I5 DB v3 一次性收束**：视图输出字段 save、注册视图、工作流「设计」stub vitest；AI 缺口卡；field-view-ops viewFields；database 页测 **84** 例。实页 formal-model-gap、add-table 参考字段批仍登记开放。
- **续（23:05）I5→I6 交接**：刷新 `research-database-management-i5-entry.md`；gap JSON 附 vitest 84 基线；新建 `research-structured-config-dictionary-i6.md`；字典 vitest **54** 例已绿。
- **续（23:10）字典目录→数据页**：修复无 tenant 路径时「打开数据维护」静默无效；catalog page vitest（设计对话框、双路径导航）；字典 vitest **57** 例。
- **续（23:15）字典 I6 布局**：目录/数据页页头（对齐 `vue-pages.json`）、表格 stripe+当前行高亮、设计对话框 footer；三页 list/setting/data v3 语义卡；矩阵行改为 `dictionary-data-page.vue`。
- **续（00:40）I6 structured-config 全量 MVP**：data-code（8 Vue）+ logic-view（2）+ workflow-definition（3）接通 lowcode catalog 与 design 客户端；`vue-pages.json` 注册；vitest **40**（structured-config）+ 字典 **58**；`live-pilot-dictionary.json` blocked；Code/Workflow 专用 HTTP 见 `api-gaps.json`。
- **续（11:10）表/视图列表**：显式列（表名/中文名/创建人/创建时间）；工具栏删除走 `databaseCatalogDeleteRow`（remove + saveChanges）；注册对话框增加「为选中项添加默认字段」。database 页测 50 例。
- **续（00:15）register-dialog 语义对齐**：`register-dialog.vue` 改为登记表/视图（RendererTable 绑定未登记只读命令视图 + confirm 走 `databaseCatalogRegisterTables/Views`）；原登记库 UI 迁至 `register-database-dialog.vue`；主页面工具栏「注册」/「新增」分离（新增仍走 _Base_TblList 模型保存）。database 页测 49 例。
- **续（00:02）registerTable/registerView**：`DatabaseTableRegister` / `DatabaseViewRegister` 命令视图（`bindDataSetCommandSubmit`）；编排 `database-catalog-register-view-ops.ts`（批量按项提交、回读 _Base_TblList/_Base_ViewList）。未改 register-dialog（语义待决）。catalog-table-view-ops 测 6 例。
- **续（22:50）I5 能力补齐**：`attachTableSyncMetaDataView`（`bindDataSetCommandSubmit` → `/api/Table/SyncMetaData/{dbid}/{tableid}`）；`GET /api/View/getUnregisteredView/{dbId}` 只读命令视图；表设计对话框工具栏「同步元数据」；`attachCatalogCommandViews` 改为分片幂等 attach。服务器列表改用 `DATABASE_SERVER_LIST_FIELDS`（7 列，不含账号/密码）。database 页测 46 例、typecheck 通过。
- **续（18:00）表和视图按 v3 开工**：清单 2 命中——页面五个 `RendererTable` 与登记/新增表两表单都缺 `:auto-columns="true"`，网格无字段列；已补，页面测试改为断言表头 `ServerName` 与行值（补前红、补后绿），database 页测 14 文件 44 例与 typecheck 通过。调用分类对照参考 `application-builtin-capabilities.ts`：本仓缺写命令 `POST /Table/SyncMetaData/{dbid}/{tableid}`、只读命令 `GET /View/getUnregisteredView/{dbId}`、表数据编辑（动态模型）、`Base_TblRln` 删除、脱敏规则；实页受 `_base_dbInfo/_Base_TblList/_Base_ViewList/Base_TblField` 未登记正式模型阻塞（`live-pilot-formal-model-gap.json`）。下一断点：后端登记上述模型后实页走查；同步元数据按 `bindDataSetCommandSubmit` 接入。
- **续（20:10）调用分类纠偏**：读参考 `register-dialog.vue`/`TableAndViewRegister.ts`/`AddTable.ts` 发现：参考「注册」是对选中库登记未注册表/视图（内置能力 `spark.table-register`→`POST /Table/registerTable`、`spark.view-register`→`POST /View/registerView`），「新增」是 `_Base_TblList`+`Base_TblField` 一次模型保存；参考页左侧只有库列表。本仓页额外有服务器列表，`register-dialog` 登记的是数据库（参考在旧 `views/DataBaseManage/DataBaseManage/index.vue`，`POST /Db/OperateDBData`，不在 96 页矩阵）。方案 v3 第 3 步「注册库是写命令」前提不成立，页面结构去留待用户决定，未改代码。

## 2026-10-21 工作区收敛（Git / 证据 / stash）

- **证据删除**：本地删除 `notes/evidence/data-space-config-storage/`（约 **13196** 文件、**85** 顶层 `e62-*-before` / `i7-*` 快照树）；删前 manifest 历史证据「research-evidence-deletion-manifest-20261021.json」— 路径 `research-evidence-deletion-manifest-20261021.json`（当前仓库未保留）。I4 回归 log 副本：`notes/evidence/database-management-i5/native-design-regression-i4-convergence.log`。**DATAFLOW 内链该目录者暂为死链**，结论以台账/正文为准。
- **stash**：drop **12** 条 `lint-staged automatic backup`；剩余 **21** 条见 历史证据「research-git-stash-inventory.md」— 路径 `research-git-stash-inventory.md`（当前仓库未保留）。
- **验证（commit 前）**：`typecheck`；`tests/runtime/page/database` **39/39**；`verify:page-thin`；`verify:lowcode-contracts`；`generate:class-model-surface`。
- **提交（`10-17`，本批）**：`0b1b39d23` I5 hub/catalog/dialogs；`e37527425` spark-data/command + column-auto-field；`8ec5bc9b4` ClassModel + consumer ledgers；`ef65ec535` 台账 + 小 evidence + git 研读。
- **常态**：禁止 `git add notes/evidence/data-space-config-storage/**`；见 历史证据「research-git-staging-evidence-cleanup.md」— 路径 `research-git-staging-evidence-cleanup.md`（当前仓库未保留）。

## 2026-10-19 I4 设计器其余（关系/级联/参数/命令类删除）— §4.3 删类完成（2026-10-20）

- **前置**：I3 页签与 `DataSpaceModelRequest`、预览/数组懒加载修补已完成；`data-space-design-page.test.ts` 329/329 + 根 `typecheck` 通过（见 I3 节证据）。
- **I4 退出条件（§4.3 删类，范围 A）**：`src/platform-adapters/data-space` 下 **11/11** 命令 FSM 类文件已删除，逻辑落在对应 `*-session.ts`（+ `create*Handle`）；`lowcode-data-space-view-design.ts` 仍保留 `#sourceInputs` / `#fieldEdits` 等 Map 缓存与既有 `get*()` 签名；**不含** view-design 统一 pending registry 或 ~5–7k 行终态瘦身（留 I5+）。
- **Vue/会话**：各编辑器仍经 `session.get*Edit` / `getModelRename` / `getFieldRemove` 等 **Handle 门面**（非已删命令类）；保留 `*-references` / `model-dependencies` / `definition-save` 等领域辅助类。关系/级联仍走 `DataSpaceRelationEditor` / `DataSpaceCascadeEditor` + 定义 DataView。
- **清点与台账**：`notes/research-data-space-i4-command-inventory.md`（11/11 已 session 化）；收敛实施见 Cursor plan `i4_command_class_convergence`（仓内 `notes/plan-data-space-i4-convergence.md` 已按 AGENTS 阶段 7 删除）。**P1b / `flowStatus` / `ModelEdit.save` 请求方案分区 / 预览链** 行为未改。
- **回归（2026-10-20 收敛验收）**：`typecheck` + `verify:page-thin`；metadata+chain **107/107**；auth-nav data-space **798/798**；native 设计 **1584/1584**（log 副本见 `notes/evidence/database-management-i5/native-design-regression-i4-convergence.log`）；`generate:class-model-surface`（879 DTS，manifest 指向 `*-session.ts`）。**测试修补**：模型工作区 lazy 页签下 `field-removal` 页测 `page()` 需打开「3 字段呈现」/保存前回字段页签。`**-session.ts` ESLint 清零**；全仓 `pnpm run lint` 仍有存量项（非本次删类引入）。
- **提交（2026-10-20）**：`5b09bab85` on `10-17`（含 I2 列表/P1b、I3 设计页签、`DataSpaceModelRequest`、I4 全量 session 化 + ClassModel/测试）；已 push `origin/10-17`。
- **下一断点（整合计划）**：阶段 1 仍缺 `data-set-auth-page.vue`；阶段 2 **I5** 单链 hub + 连接测试 + 只读级联 vitest 已推进（见下节）；四 dialog UI 与实页 CRUD 证据仍待。

## 2026-10-20 I5 服务器管理首屏（service-management-page，`bbc254aba`）

- **导航**：`vue-pages.json` 将 hidden「服务器管理」`source` 指向 `src/views/features/data-platform/database-management/ui/service-management-page.vue`；`/dbms` 与 table-and-view 仍 `DBMS.vue`。
- **数据链**：`LowcodeDatabaseServer.loadCatalog` 动态装配 `Base_serverInfo@default`；页面持有 DataView/DataSet，编排见 `database-server-view-ops`（非业务 owner）；CRUD 经 `saveChanges`。连接测试待 DataView 命令合同，UI 提示缺口。
- **原则**：spark-data 唯一后端桥梁；DataView 为组件交互层；已删 `LowcodeDatabaseServerCatalog` 与 `LowcodeApi.databaseConnection`。
- **UI（工作区，未提交）**：列表/编辑表单去掉页面级字段 `children` 与 `:auto-columns="false"`；`RendererTable`/`RendererForm` 默认 **autoColumns**，列元信息只来自父 **DataTable.columns**，行数据经绑定 **DataView** 查询；筛选区手写字段 children 已删。
- **验证（2026-10-20）**：根 `typecheck`；`tests/runtime/page/database/*`（8 项，含页面挂载）；`verify:page-thin`。实页/在线 CRUD 未验。
- **提交**：`bbc254aba` on `10-17`，已 push `origin/10-17`。
- **文档**：`notes/plan-database-management-i5.md`（implementing）、`notes/research-database-management-i5.md` §0 owner 替代；`test:foundation:run`（utils→json-document vitest 别名）。
- **矩阵**：`plan-appworks-integration.md` service-management 行语义/合同/页面 **部分**。
- **下一切片**：连接测试 DataView 命令；实页 CRUD；table-and-view 四 dialog。

## 2026-10-20 I5 表和视图只读首切片（table-and-view-page，`bf66dd39e`）

- **导航**：hidden「表和视图管理」`source` → `table-and-view-page.vue`；`/dbms` 与 `/DataBaseManage/.../index` 仍 `DBMS.vue`。
- **数据链**：`LowcodeDatabaseTableView.loadCatalog` 装配库/表/视图/字段 + query 级联（`dbid`、`tblid`）；字段视图分 `tableFields`/`viewFields`，只读，不经 `getDatabaseCatalog`。
- **UI（工作区，未提交）**：四表及字段区均 **autoColumns**；已删 `dbFields`/`tableFields`/`viewFields`/`fieldColumns` 等页面列配置（违反「列只在 DataTable.columns」）。
- **验证**：`tests/runtime/page/database/*` 8 项 + `typecheck`；夹具补齐查询 `lingma_sys_params.r/e` 以匹配正式权限消费。
- **提交**：`bf66dd39e`（首切片）、`1295394af`（字段目录） on `10-17`；autoColumns 统一见 `1a5219e99`。

## 2026-10-20 I5 DataSet 命令 SSOT + 矩阵 6 页（工作区）

- **spark-data**：[`packages/spark-data/src/data-set-command/data-set-command-view.ts`](../../../packages/spark-data/src/data-set-command/data-set-command-view.ts) — `ensureDataSetStaticInputTable` / `ensureDataSetFileCommandView` / `bindDataSetReadonlyCommandQuery`；Db HTTP 仍只在 `lowcode-database-dataset-extensions` executor。
- **页面**：`register-dialog.vue` 路径对齐参考；新增 `add-table-dialog`、`table-design-dialog`、`view-design-dialog`；`table-and-view-page` 接线。
- **删除**：`src/views/app/DBMS.vue`（导航已直链 hub/feature）。
- **验证**：`tests/runtime/page/database/*`（含 hub / 页面挂载 / 字段 save）；根 `typecheck` + `verify:page-thin`。
- **证据 stub**：`notes/evidence/database-management-i5/live-pilot-*.json`（单独 commit 策略不变）。

## 2026-10-20 I5 继续收敛（Type/筛选/字段保存/台账，工作区）

- **服务器 Type**：`database-server-catalog-metadata` 补丁 DataColumn + `fieldProjection`；`DataColumn.enumOptions` + autoColumns → `r-select`（非 ScenarioViewConfig `type`）。
- **筛选**：`listFilter` / `catalogListFilter`；**spark-data** `differsOnlyInAutoQuery` 修复 r-filter 覆盖 `autoQuery` 误 stale。
- **页面 vitest**：hub 切换；`table-and-view` 注册库/表设计/未登记表名/add-table 对话框；`service-management` 注册对话框；`tests/runtime/page/database` **22** 项。
- **实页（2026-10-20，领码/wangtao）**：元数据管理 `D99A…` 下 hidden「服务器管理」可加载列表+注册对话框；根 `/dbms` 仍 legacy blueprint 阻断；「表和视图」待同一 **Base_DataSet.rowid** 五表 `readModelBatch` → `live-pilot-formal-model-gap.json`。**代码（2026-10-21）**：`dataSpaceId`=DataSet ID；`database-catalog-context` hub provide + 子页 inject；`getDatabaseCatalog` 仅 FormKey 探测；研读 `notes/research-database-catalog-dataset-identity.md`。
- **字段设计写链**：`database-catalog-field-view-ops` + 设计 dialog 工具栏「保存字段/刷新」；vitest `database-catalog-field-view-ops.test.ts`。
- **治理产物**：`generate:class-model-surface`（manifest 无 `DBMS.vue`）；`generate:lowcode-contracts`（consumer ledger 无页面级 `/api/Db`）。

## 2026-10-21 I5 持续迭代 II 复验（工作区）

- **代码**：tiered resolve、Hub KeepAlive、表和视图 blocked 复用 `DATABASE_CATALOG_SERVER_ONLY_NOTICE`；Hub `serverOnly` 下服务器 Tab 单测。
- **验证**：`tests/runtime/page/database` **39/39**；`vue-page-registry` 8/8；`typecheck`、`verify:page-thin`、`verify:lowcode-contracts`。
- **实页**：dev `5273` 直链 hub 无会话 → 平台首页；登录后按 `live-pilot-browser-20261021-tier.json` 三态复验；五表元数据仍见 `live-pilot-formal-model-gap.json` operatorActions。

## 2026-10-20 I5 架构收敛（hub / 连接测试 / DBMS 删除，工作区）

- **导航**：`/dbms`、`/DataBaseManage/DataBaseManage/index` → `database-management-hub.vue`（服务器 + 表和视图 tab）；`DBMS.vue` 已删，无 re-export。
- **服务器/目录**：CRUD 仅 `DataView` + `DataSet.saveChanges`；连接测试与未登记库名经 `database-spark-data-auxiliary` 辅助 DataView（file executor），页面只持有 DataSet。
- **2b**：`register-database-dialog.vue` + `database-catalog-db-view-ops`（注册 `_base_dbInfo`）。
- **验证**：`tests/runtime/page/database/*`（含 mount 级联、未登记库查询）；`vue-page-registry` 更新 hub source；实页 CRUD `livePilot: pending`（evidence 单独 commit）。
- **文档**：`plan-database-management-i5-dialogs-slice.md`（2b/2c draft）；`plan-data-space-i4-input-parameters.md` 已删除（superseded）。

## 2026-10-19 I3 设计器页签拆分 + 请求方案分区（工作区已验证，待与 I2 同批提交）

- **页签**：模型工作区按设计书 §4.1 拆为 `1 模型结构` / `2 请求方案` / `3 字段呈现` / `4 数据处理` / `5 数据视图`；新增 `DataSpaceModelRequest.vue`（OutputType、Filter、树参、cacheType、RequestComplete），字段表与 `DataSpaceFieldCreate` 迁至 lazy `3 字段呈现`。
- **运行**：离开字段新增工作区时 `releaseFieldCreate` 在查询上下文已切换时不再因 `getState()` 断言抛错阻断卸载（已撤回选中模型时的 `loadModelFields` 预取，避免破坏「字段未加载」懒加载语义）。
- **测试**：`data-space-design-page.test.ts` 增加 `openModelFieldsTab`（限定 `.node-panel-tabs`）；字段/合并保存用例先打开 `3 字段呈现` 再编辑或保存，避免 `DATA_VIEW_RESULT_STALE`；来源绑定标签在 `DbName` 不可读时仍展示可读 `MetaName`。
- **运行（补充）**：`DataSpaceArrayEditor.show` 打开前按需 `loadModelFields`；`capturePreview` 仅在已绑定 `modelFields` 工作区时校验字段视图稳定性；`openModelPreview` 先 `ensureDefaultFieldCatalogForPreview`，默认目录字段投影延后到 `readPreview` 之后；模型改名 `completed` 丢弃已无保存意义的目录编辑覆盖；`DataSpaceQueryPreview` 不再对纯模型预览重复 `readPreview`。
- **验证**：`data-space-design-page.test.ts` 329/329 通过（`design-page-vitest-20261019e.log`）。I2+I3 工作区修改仍未提交。

## 2026-10-19 I2 目录 + P1b 数据库未确认保存（工作区已验证，待提交）

- **I2 语义**：数据空间目录保留参考操作（新增/编辑/删除/设计/复制API/查询绑定）；设计入口改为列表页全屏 `RendererDialog` 传入 `:target-id`，不再依赖 `/data-space-design` 短路径或 `route.query.scenarioId`；隐藏蓝图路径 `data-set-design-page` 仅保留文件落点，不作为独立导航身份。
- **删除**：`config/navigation/vue-pages.json` 中自建 `/data-space-design` 路由已移除；`LowcodeDataSpaceCatalog` 去掉目录编辑私有 `#edit.status` 状态机，未确认/回读失败改读 `DataView.hasUnconfirmedSave` 与 `loadingError`；新增 `canDelete`/`deleteSelected`（先查 `Base_DataModel` 计数，再经 `saveChanges` 删空间）。
- **P1b**：`DataSpaceRuntimeApi` 实现 `hasUnconfirmedSave` / `verifyUnconfirmed`（主键 IN 回读核验）；传输失败包装为 `DataSpaceSaveUnconfirmedError`，禁止静默重放。`DataView`/`DataSet` 增加 `abandonUnconfirmedSave(s)`，设计器旧命令类在自定义 `readback()` 前调用，避免 `assertResultReplacementAllowed` 与未确认提交冲突（过渡桥接，I4 删除命令类后移除）。
- **验证（2026-10-19 本地）**：`lowcode-data-space-catalog.test.ts` 63 项通过；`data-space-design-page.test.ts` 整文件通过（约 378s）；`data-space-runtime-api.test.ts` 8 项；`vue-page-registry.test.ts` 8 项；根 `pnpm run typecheck` 通过。实页矩阵「实页」列仍待隔离 T 走查，不替代 I2 退出条件中的在线验收。
- 35 路径工作区修改未提交；无 Java 修改。下一断点 **I3**：设计器元模型/请求设置页签按 §4.1 对照参考，逐步去掉平行命令 FSM（I4 成组删除 `src/platform-adapters/data-space/model-source/*` 命令类）。

## 2026-10-19 基线与数组表头本地收口

- 工作区分组提交为基线 04dcaf178..91f0a6580（10-17 分支，未推送；notes/evidence 未入库）；提交前清除 10-17 遗留的空 index.lock，无运行中的 git/测试进程。
- 数组表头（下节）本地验证完成：根 typecheck 无错误；数组相关 4 生产/5 测试路径 lint 通过；数组 5 文件 113 项通过；原生设计页 38 文件 1585 项全部通过（252 秒，2 worker，30000ms）。真实保存/独立重开并入整合计划阶段 1 的实页验收，不单独开轮。

## 2026-10-19 数组表头回归原DataView（本地已收口，实页待阶段 1）

- 继续上节已证实缺陷，原ArrayEdit.#headers已删除；确认表头直接使用原字段DataView的编辑覆盖、addRow/removeRow和变更追踪。只保留命令涉及的ID与不可变提交核验信息。原模型items/PrimaryKeyFields仍归模型DataView，未另建保存器或字段真源。
- 新增反例先证实正式视图不可见、原取消无效，修复后增改删及取消通过。回归发现删除回读后的旧ID仍被当作当前工作区，已限定为仍有原生待提交变更的ID。未改表头的空值/数字字符串误标修改也已用失败反例定位并修复。
- 异步预检期间继续输入的反例失败：旧失败恢复覆盖了后来字段与模型输入。现仅恢复本次已应用且未被后续操作改变的目标，尚未应用的草稿保留。3个数组领域文件102项通过；原生窗口等待、锁定、失败保留、再次确认及原DataView取消2项通过。调用方转为等待异步确认，包括既有引用和改名测试；整组8文件回归尚在运行，不重复累计定向计数。
- 用户再次强调DataView已有数据属性、须按语义对齐。当前核对rows、columns、currentRow、selectedRows、editingRows与value合同；目标DataTable.columns及DataView数据成员与元数据记录的存储表达分别核定，不把字段元表自身columns误作被设计模型columns，也不因改成DataView存放副本就宣称SSOT。正式ClassModel已刷新，语义对照和指南查询继续进行。
- 已保留12份改前快照（含未改ArrayDraft），4生产、4测试路径当前有修改；架构2.5.327同步。类型中检通过，最终类型、lint、构建及真实保存重开待完成。新浏览器会话已重新进入授权登录：旧企业标签直接登录返回1003，重新选择服务给出的领码科技项后提交；未输出凭据、未更改服务或安全设置。当前远程数据保存0。

## 2026-10-19 数组表头平行草稿根因核查

- 上轮为有效进展：预览宽表公共字段修复、128项回归和实页证据已完成。本轮回到模型来源、字段操作及取消合同，目标继续是完整SSOT与参考页业务语义，未把展示修复当作整体完成。
- 实页隔离T的SourceScope_20261018打开“从来源更新字段”：来源ContentType，已有普通字段保持原ID/输出/配置，RetirementProbe_20261018保留为派生字段，显示新增0/删除0。取消后来源更新入口重新可用，保存及放弃本地修改均禁用，配置已关闭。仅只读查询和取消，远程写入动作0；未采集独立HTTP记录，不把此观察扩大为所有来源已验收。
- 发现明确未统一入口：LowcodeDataSpaceArrayEdit.applyHeaders先将items/PrimaryKeyFields交原模型DataView，但将确认后的字段名称/标题/顺序/主键留在私有可编辑#headers；headers/getState/plan/save/discard另行消费或清除此数组，保存时才向Base_DataModel_Field写入。此状态不是不可变提交快照，也不只是尚未确认的窄窗口输入，构成正式列变更的平行草稿。先前“最后通过DataSet保存”的证据不能证明整条编辑/取消链统一，不能保留此方向作为例外。
- 已用现有dataSpacePageFixture在缓存中复现：表头F2标题确认成“已确认的新标题”后，owner.pending=true，owner.headers为新值；正式字段DataView.getEditingRow仍“名称”，hasEditingChanges与dirtyTracking.hasPendingChanges均false。原DataView取消后新值仍存在，只有owner.discard才恢复。夹具写入0。见array-ssot-diagnostic-20261019.json；这是缺陷特征确认，不是目标验收通过。
- 诊断程序/配置位于node_modules/.cache/data-space-array-ssot-20261019，8份当前脏工作区快照已保留。第一次临时mergeConfig把include数组与根配置合并而意外扩大测试发现范围，已通过原会话中断（exit1），未将该结果计入验证；随后改为明确覆盖include并指定文件，单文件单worker诊断1项通过（5.66秒），进程已终止，无存活测试任务。正式生产/测试源码本轮尚未修改。
- 当前实施边界：删除ArrayEdit.#headers及其独立状态/取消责任，确认表头后由原Base_DataModel_Field DataView跟踪字段增改删；正式模型items/PrimaryKeyFields继续在原模型视图。窄表头窗口的未确认输入仍可由其原输入视图承载，确认写回后不得留下第二份定义。只保留必要的操作身份、不可变派发快照与确认流程，不把#headers搬入另一临时表冒充统一。
- 实施前继续核原DataView的编辑覆盖、新增/删除追踪与取消/失败恢复合同：已加载但未改字段不提交；新字段ID须由原DataView产生；旧字段ID及未改属性保留；字段/模型改名引用和文件迁移保持原责任方；预检失败须保留原DataView草稿可修复，未知派发不能重放。DataView脏更新的getOriginal是弱引用快照，不能未经核对就把它定为持久真源。applyHeaders若因原addRow/removeRow转为异步，表头对话框须等待并锁定确认/取消，失败保留输入，相关回调声明和既有调用方一起调整。
- 预期成组范围为原ArrayEdit、ArrayEditor、ArrayHeaders及其props、既有array-headers/页面测试、主合同与本台账/度量；需要补原公共能力时先证明缺口。验证须覆盖改名/标题/排序/主键/增删、同一DataView可见性、原取消、失败保留、真实保存回读/独立重开以及模型身份和权限守卫。当前只完成根因诊断，修复尚未实施；此项优先于继续补视觉细节，目标保持active，无Java或Git暂存/提交/推送。

## 2026-10-19 查询预览宽表呈现

- 继续完整模型工作区及参考页对照。参考源码现位于E:/r/sparkproject/packages/ui/domain/metadata/src/features/data-platform/data-set-management/design/ui，HEAD为471ecb8b77356d288912878e778c191c14c0d8ac。旧目标模型addApi/updateApi/deleteApi仍只证实定义投影，未确认执行消费者，继续保留旧记录只读，不恢复第二套提交器。
- 已证实参考预览标量列具有180px最小宽度和溢出提示，本仓FieldText未配置宽度且标准字段链缺少提示属性，导致宽表长标识折行。当前方案沿标准字段语义属性、字段上下文、公共表格字段渲染补可选showOverflowTooltip，预览声明minWidth=180及该属性；不新增页面列模型、查询/草稿或提交逻辑。底层提示读取已渲染文本，核验隐藏/脱敏、动态开关及原DataView无编辑副作用。
- 范围为6生产路径、1既有标准字段测试、台账及度量；9份改前快照位于node_modules/.cache/data-space-preview-table-20261019。已查ClassModel目录/概要及minWidth/dataViewKey/dataMember指南5项。先通过类型基线、补行为反例，再成组修改、刷新ClassModel并查询新指南，执行相关字段/预览回归、类型/lint/构建及实际自身宽表只读核验。保留现有工作区，无委派、Java修改或Git提交。
- 类型基线通过；新增提示行为反例初次失败。修复后一次失败定位为测试误选选择列，纠正为每行数据列后原7项通过，临时诊断输出已删除。最终相关字段、上下文和查询预览7文件128项一次全通过（默认时限、2 worker），其中新增1项，不累计定向结果。覆盖提示读取格式化文本、隐藏/脱敏、开关变化及无编辑副作用。最终类型与7路径lint通过。
- 公开属性及JSDoc由正式生成链刷新：878文件、1810符号、1450索引，既有2128语义缺口保留；生成后目录/概要/指南6项含新属性通过。生产构建698本仓源码、543资源引用，仓外/退休/缺失引用及构建中源码变化均0。本人按改前快照核对6生产与既有测试；未新增页面状态或底层控件旁路。
- 真实C的Base_DataModel@default显式输入自身dataSpaceId，原查询返回17行/总数17/每页500/Loaded。39个标量展示字段均180px，17行各约41.89px，7072px宽表在1070px视口实际横向滚动3840px；长空间ID省略后提示显示完整值。截图preview-table-tooltip-20261019.png已目检，原输出JSON仍保留37个实际返回字段。展示结构字段与实际返回字段不等同；参考预览同样按定义标量列建表，本轮不擅改输出边界。
- 关闭预览后保存/取消均禁用，配置已关闭并返回隔离T；远程配置保存与业务数据写入0，无独立网络捕获。证据preview-table-browser-20261019.json。本轮仅关闭宽表呈现差距，完整SSOT/整页1:1及既有服务差距继续开放；下一断点仍沿模型工作区的来源、字段配置和操作/取消路径逐项对照，优先处理实际功能和数据归属差距，不因展示修复推断整体完成。最终快照/构建哈希/文档及暂存核对见preview-table-verification-20261019.json。无Java修改、Git暂存/提交/推送，目标保持active。

## 2026-10-19 元数据空间自身保存及运行消费

- 上轮为有效进展：重复首用例超时按完整场景拆分后12文件791项通过，自身只读查询取得实页证据。本轮核自身配置保存，不重复跑无新风险的广覆盖回归。源码确认T=C仍由正式C装配，定义视图记录变更，DataSet.saveChanges交ScenarioDefinitionResource，原文件owner仅在适配内部提交及回读；现有chain用例已经覆盖自身保存后对另一目标重新装配，但在线尚无该证据。
- 本轮实测范围：真实C中Base_DataModel@default已配置pageSize=500，拟通过原界面临时改为501，保存回读、独立重开并核预览实际消费，再恢复500并独立重开。此属性已有明确正式值，恢复无需删除配置；不改模型/字段/关系、权限、调用参数或业务行。若遇未知结果，先核验、不重放写入。生产代码暂不修改，证据与实际结果续记本节。
- 保存前实页发现SPARK_MODEL_FIELD_UNRESOLVED: multiTenancy，尚无远程写入。根因沿正式读取定位到captureDataSpaceViewQuery：无fieldProjection时把view.columns完整结构列作为全部输出；上轮保留完整非输出列后，正式查询清除工作区显示投影便触发此误用。已有queryColumns才是原owner的可查询字段合同。修复在同一查询捕获函数复用它，不删正式列、不改IsOutput、不绕过DataView、不放宽未知字段守卫。
- 范围为1生产函数文件、2既有测试和主合同/台账/度量共6文件，改前快照在node_modules/.cache/data-space-self-query-20261019；8次现有ClassModel目录/概要/指南查询通过。首轮4项含3个实际查询失败及1项新增权限断言不符合原夹具（该夹具故意返回非输出字段e，原测试验证保存守卫）；已移除该无关断言并恢复原保存断言，补无显示投影下显式请求非输出列仍拒绝。按别名查询、两个来源元模型及原保存/重开链验证后再继续线上自身保存。
- 校正夹具后3个反例按相同字段错误失败、原配置场景通过。生产修复仅以queryColumns替换完整columns回退；中间一次测试在拒绝查询后继续编辑，被既有DATA_VIEW_RESULT_STALE正确阻止，已将新增无投影查询分支与原编辑分支分开，未改该生产守卫。最终定向4项通过；运行查询/权限/保存9文件、贯穿链、预览和原生整页合计12文件922项一次全通过，定向不累计。最终typecheck及3路径lint/后改测试lint通过。
- 正式ClassModel生成878文件/1810符号/1450索引，2128既有语义缺口保持，生成前后各8次目录/概要/指南查询成功。生产构建698本仓模块、543静态引用，仓外源码/退休模块/缺失引用/构建中变化均0；修复仍在本仓原SPARK查询链，无新接口或查询副本。
- 真实C首次独立重开后原multiTenancy错误消失。Base_DataModel@default的pageSize从500改501，经原保存入口显示“视图配置已保存并回读确认”；重新装载整个页面后501保留，预览明确传入同一C的dataSpaceId，实际返回17行/总数17/第1页501条/Loaded。随后同一入口恢复500并确认，第二次整页重新装载后预览采用500，再查同一C仍17行/17总数/Loaded。配置保存动作共2次，数据库模型/字段/业务行修改及删除0；没有独立网络捕获，不把UI动作数等同HTTP请求数。
- 关闭预览时保存/取消均禁用，配置窗口已关闭，返回原隔离T。self-query-consumed-20261019.png可见同一C参数及501；self-query-restored-20261019.png可见恢复后17条/500/Loaded，均已目检。较早self-query-reopened截图未覆盖底部501，不用它单独证明该数值。浏览器证据见历史证据「self-query-browser-20261019.json」— 路径 `evidence/data-space-config-storage/self-query-browser-20261019.json`（当前仓库未保留）。本轮证明自身已有视图属性保存与重新消费，不等同于所有自身模型/字段/级联结构操作均已验收。
- 本轮为有效进展：删除查询捕获中把完整结构列当作可查询列的错误回退，保留原列真源、权限与保存守卫。完整SSOT、参考页1:1及字典计算、非输出排序、逻辑来源主键、旧数据处理执行等既有缺口仍开放。下一轮回到完整模型工作区与参考操作对照，不把本次自身保存属性用例缩成整页完成。主合同2.5.326，最终文档/6文件快照/构建哈希与暂存对账见历史证据「self-query-verification-20261019.json」— 路径 `evidence/data-space-config-storage/self-query-verification-20261019.json`（当前仓库未保留）。无Java修改、Git暂存/提交/推送，目标保持active。

## 2026-10-19 首个整页回归重复超时诊断

- 上轮有实际修复及页面证据。本轮先核重复发生的首个原生页面5000ms超时，不改超时、不恢复旧聚合执行、不将单独通过作为稳定性结论。当前只在node_modules/.cache/data-space-first-page-timing-20261019用Vite临时transform插入时间点，正式测试/生产源码尚未修改，原断言全部执行。
- 首次单进程测得总4290ms：打开/选中1370ms，撤销277ms，pageSize编辑399ms，两次保存1036/976ms，独立重开33/17ms；节点数约800—1076。证据first-page-timing-isolated-20261019.log。接近测试上限与组合超时相关，但尚不能据此断言所有耗时都是渲染或不存在重复查询；继续核保存CPU及请求次数，按证据决定实现/测试责任，不先提高上限。
- 首次保存CPU采样见first-page-save-profile-20261019.json：本次fixture数据库请求0、文件写入1，Vue更新调用栈占主要业务段，Profiler启动自身约373ms单列，不混为业务耗时。未发现请求重放；这些是测试环境事实，不推断远程服务性能。当前修复范围仅原测试及本台账/度量3文件：把取消后保留旧聚合及无关属性保存、明确删除旧聚合保存分为两个独立用例，后者仍从已保存pageSize=19与旧聚合开始。保留全部行为断言、真实页面组件、原5秒限制和2个worker，不删除重开或改为浅挂载。先在同一12文件组验证稳定性；不改生产逻辑或增设性能框架。
- 已完成测试拆分：15行原行为断言全部保留，新增用例从相同已保存状态开始，并验证删除后独立重开仍保留pageSize=19。两个完整用例定向分别2926/1472ms通过；同一12文件组一次791项全通过，仍为2个worker、默认5000ms，定向结果不叠加。基线与最终typecheck、测试文件lint通过；生产代码与超时配置未修改。一次整组通过说明本次拆分得到验证，不保证所有未来时序变化。
- 实际元数据空间8D1AB14DD8277F3E7017CD38F77B09FD自身读取已补验：原单目标入口显示25个模型/1条关系；打开DataViewDefinition@default，在查询预览的本次调用参数显式传入同一dataSpaceId，返回50行/总数50/Loaded。只读查询，保存/取消均禁用，配置窗口已关闭，返回隔离T；本轮远程保存、业务数据删除均0。截图self-metadata-read-20261019.png已目检；见历史证据「self-metadata-read-20261019.json」— 路径 `evidence/data-space-config-storage/self-metadata-read-20261019.json`（当前仓库未保留）。此证据只证明自身读取和查询，不代表自身配置保存或完整参考页1:1通过。
- 当前修复关闭重复首个用例超时的已证实测试组织问题，保留生产链。完整SSOT、参考页1:1、自身配置保存及既有真实服务缺口继续开放；后续沿本台账继续完整业务验收，不回到旧方案或另起项目。本轮无Java修改、Git暂存/提交/推送，目标保持active。最终文档与698个生产模块哈希对账结果见历史证据「first-page-timing-verification-20261019.json」— 路径 `evidence/data-space-config-storage/first-page-timing-verification-20261019.json`（当前仓库未保留）。
- 最终362份文档检查通过，3份改前快照完整、15行原断言缺失0、698个生产模块哈希漂移0、暂存为空。隔离T返回完成，保存布局/取消布局修改均禁用；自身查询结果及概览截图均已目检。本轮为有效进展，下一断点为自身配置保存与完整业务入口对照；不以本次自描述读取代替持久化验收。

## 2026-10-18 原生JSON包裹结构与真实值编辑

- 上轮为有效进展，当前源码及证据已复核。继续同一请求/值函数配置业务：FieldJson的native树通过固定value承载对象、数组及标量，不能增加根属性、删除/改名value；value自身类型和内部内容仍须可编辑。当前策略仅限制键名，新增无策略、删除value未保护，导致UI主动提供原字段必然拒绝的操作。过滤值函数同样包裹value，已有删除保护但新增仍有相同缺口。普通文档与rule编辑应保持原新增能力。
- 统一在spark-json-document原JsonTreePolicy补容器新增约束，新增子项和同级项都核其实际父容器；显示行从同一策略派生按钮能力，组件不再仅按类型/深度放行。FieldJson与过滤值函数各自声明原有包裹边界，原字段完整性校验继续保留，不新建业务数据/提交通道。公共新增默认允许，不扩大isProtected的既有“不可删除”语义；禁止操作应保持原树且不发出虚假修改。
- 范围：原树types/policy/mutation/build、JsonTreeEditor、FieldJson及声明、FilterValueFunctionDialog、原字段/过滤测试与3合同记录；13份改前工作区快照在node_modules/.cache/data-space-native-tree-20261018，新增纯树策略测试纳入本组。先反例后修复，覆盖根/同级/删除/改名保护、value类型与深层编辑、普通文档行为、原DataView取消及原请求保存/重开/查询；正式ClassModel、类型/lint、关联回归、构建和实际页面分层核验。未开始将策略声明当作实际行为通过。

- 首轮9项定向中7项结构行为失败、1项普通文档通过、1项值函数夹具缺少实际宿主提供的常量JSON定义；补齐定义后明确复现根新增错误。纯树数组参数的it.each展开展示错误同时纠正。最终10项定向通过，覆盖包裹保护、内部数组增删及类型转换、valuePath保留兄弟字段、普通文档新增、值函数确认、策略变更后旧新增事件不得发出假变更。没有通过放宽字段校验消除错误。
- 最终代码有8生产文件修改、2既有测试修改及1新增纯树测试，连同3合同/记录共14路径。类型初检因可选policy显式传undefined违反exactOptionalPropertyTypes失败，已改为按需传入，最终类型（含新增旧事件测试）与11路径lint/2路径复验通过。正式ClassModel重新生成878文件/1810符号/1450索引，2128既有语义缺口保留；实施前9次、最终11次合同查询通过，含canAddChild动作及childAddable/valueFormat指南。生产构建698本仓源码/543静态引用，仓外、退休和缺失引用0。
- 关联12文件初跑788通过、1项5000ms超时；该首个原生页用例“keeps legacy local aggregates read-only...”在原超时限制下单独4313ms通过。超时在前后轮组合运行重复出现，尚未定位其完整根因；不能称整批一次全绿或性能问题已修复。最终定向10项包含后来新增的旧事件保护用例，和广覆盖结果不叠加计算唯一总数；原保存、独立重开及查询消费由整页/链路传输夹具覆盖。
- 真实隔离T的SourceScope默认视图已复验：包裹根无新增；value只有内部新增，没有同级新增/删除；内部nativeTreeCheck成员新增、改名、赋值accepted、删除均正常，完成后进入原定义视图草稿。原DataView取消后queryContext未配置、保存/取消禁用；最终代码再次打开核对并关闭干净配置窗口。本阶段远程配置保存/业务行/模型删除均0；不复用上轮2次远程保存当作本轮证据。根保护、内部编辑及最终未配置截图已目检，较早cancelled截图处于渲染过渡，不用于最终状态证明。
- 本轮属有效进展，原生树结构错误入口已按同一公共策略关闭；完整SSOT、参考页1:1、既有真实服务缺口及重复组合运行超时仍开放。10月19日跨日收口：362文档检查通过，13份快照及1新增测试核验完成，698构建源码哈希漂移0，暂存路径为空。最终核验见历史证据「native-tree-verification-20261018.json」— 路径 `evidence/data-space-config-storage/native-tree-verification-20261018.json`（当前仓库未保留），浏览器见历史证据「native-tree-browser-20261018.json」— 路径 `evidence/data-space-config-storage/native-tree-browser-20261018.json`（当前仓库未保留）。无Java修改、Git暂存/提交/推送，目标继续active；后续先核重复超时的实际耗时链，再继续完整页面验收，不将单独复验成功当成整批稳定。

## 2026-10-18 完整JSON编辑与原字段接纳状态

- 上轮为有效进展，已核对当前台账、源码与最终证据。本阶段沿同一请求编辑用例继续检查完整JSON树/文本/table：树内部keyInputDrafts/stringInputDrafts不报告输入状态；两个编辑器只发update事件，FieldJson未将等待原字段接纳及拒绝状态纳入onEditingChange，现有宿主守卫因此无从判断。沿当前公共组件补齐，不引入第二份业务JSON或保存器。
- 范围为JsonTreeEditor、SparkJsonEditor、FieldJson/声明、既有字段与整页测试及3合同/记录，9份当前脏工作区快照已保存在node_modules/.cache/data-space-json-editor-state-20261018。原解析、树编辑及底层文档模型保留；原始输入只报告状态，原字段异步写入由FieldJson统一确认；被拒文本/树保留供纠正或明确取消，取消复用已存在的编辑器上下文释放及DataView取消。旧上下文晚到回调不能清掉新编辑状态或写入新目标。
- 验证按完整请求编辑组实施：先复现输入中、非法原生JSON、异步接纳/拒绝及旧上下文事件，再核原命名视图完成、保存、独立重开和查询消费；相关组件/整页回归、类型/lint、正式ClassModel、生产构建与浏览器按本轮实际范围记录。原权限守卫及SSOT不变，未证明的完整JSON内部行为不提前宣称完成。

- 首轮9项RED含5项实际行为失败及4项组件夹具问题：树节点需先展开，禁用ResizeObserver须在VXE树挂载后再切文本回退。纠正夹具后4项按预期编辑状态失败；修复后9项通过，补入2项旧异步写入结束不得清除新上下文输入的反例，最终11项定向通过。树/文本/table统一报告输入中、等待接纳和拒绝；取消输入防止先失焦提交，仍复用原DataView及字段校验，不复制业务JSON。
- 关联9文件初跑448通过、1项原生页测试5000ms超时；同一测试按原超时限制单独复验通过，去重449项。11项定向与复验均为重叠，不累计。最终类型、6路径lint通过；正式ClassModel878文件/1810符号/1450索引，2128既有语义缺口保留，前后各9次目录/概要/指南查询通过。生产构建698本仓源码/543静态引用，仓外源码、退休模块、缺失引用均0。
- 真实浏览器在隔离T的SourceScope_20261018@default复现并复验：原生JSON根节点误加属性后原字段拒绝，输入与错误保留，模式/完成被保护，明确取消恢复；通过value内正确输入sourceDatabaseProbe=JSONEditorProbe_20261018，完成后沿原保存入口得到“保存并回读确认”，关闭并重新装载整个空间后仍可见该值。原查询预览实际返回4行/Total 4。随后移除此次默认调用值、再次保存回读，并第二次重新装载整个空间确认queryContext未配置、保存/取消禁用，已关闭配置且无草稿。本阶段真实远程配置保存共2次（临时值及恢复各1次），业务行/模型删除0；无独立网络捕获，不宣称已记录线级请求内容。文本/table及异步拒绝仍以组件/传输夹具为证，线上覆盖树。
- 浏览器自动化fill未触发change的输入仅算未确认输入证据；改用原生setValue后按新状态重新定位。一次旧索引错误发生在值已接纳之后，未重放保存。最终查询结果及原配置恢复截图已目检；较早restored截图仅证明本地取消，不用于证明远程恢复。原生包裹根节点仍暴露会被拒绝的结构操作，是后续交互合同缺口；本阶段只关闭状态丢失和错误清除问题，不扩大为所有JSON交互已完成。
- 核验汇总：历史证据「json-editor-state-verification-20261018.json」— 路径 `evidence/data-space-config-storage/json-editor-state-verification-20261018.json`（当前仓库未保留）；浏览器：历史证据「json-editor-state-browser-20261018.json」— 路径 `evidence/data-space-config-storage/json-editor-state-browser-20261018.json`（当前仓库未保留）。最终362文档检查通过，9份改前快照完整，698构建源码哈希无漂移，Git暂存路径为空。本轮属有效进展；完整SSOT、参考页1:1及既有真实服务缺口仍开放，后续按原生JSON结构操作合同继续核对，不沿旧E62编号续做。无Git暂存/提交/推送或Java修改，目标继续active。

## 2026-10-18 命名视图请求编辑的完整输入状态

- 上轮为有效进展。本轮沿同一JSON组件的真实消费者核到两处遗漏：命名视图queryConfig完整表单没有订阅编辑通知，非法filterLookups仍可“完成本项编辑”或切换JSON模式；queryContext的properties组件也未报告拒绝/输入中状态。真实隔离T已复现前者错误输入完成后丢失，后者1e998被拒绝后切换JSON/参数表即丢失输入和错误，远程保存0。浏览器fill未触发change的第一次观察不作反例，原生输入及Tab后已见正式错误。改前截图view-request-draft-before-20261018.png。
- 本阶段范围：原JsonObjectProperties/FieldJson声明与桥接、DataSpaceViewEditor、2既有测试及3合同/记录共9份文件，改前脏工作区快照在node_modules/.cache/data-space-view-request-draft-20261018。给properties补原编辑通知与明确取消输入；请求配置分组、完整配置和默认参数统一接入按编辑器汇总的状态，避免一个编辑器false覆盖另一个未完成输入；纠正和取消仍沿原字段/DataView，保存继续DataSet。仅未确认输入需要阻止切换模式、完成及保存；明确取消整个工作区应清理文本和原草稿。
- 验证先在实际组件与挂载整页复现，覆盖错误输入、多个编辑器、明确取消、纠正后原保存/重开与原命名视图查询，再做相关回归、类型/lint、ClassModel正式生成与构建、真实浏览器复验。沿同一台账实施，不新增业务草稿、查询器、配置真源或Java协议。Tree/text编辑器自身未确认交互能力不凭名称推定已完成；此次覆盖当前已证实的form/properties请求流程。

- 原9项RED中7项为实际行为失败，2项为直接挂载测试未还原真实表格；已改为真实表格并等待挂载。首次修复另复现原DataView取消无字段变化时只发editingDiscarded、FieldJson未订阅，取消后文本仍在。沿公共字段链订阅该事件，按当前主键或全量取消释放，不影响其他行；新增form/properties两项取消身份测试。静态组件夹具改用其原discardEditingRows，正式整页继续discardPendingChanges；取消后的断言重新定位已重建控件。
- 最终15项定向通过（11新增、4既有生命周期加强），含queryConfig/queryContext纠正保存、独立重开和原命名视图查询。参数表逐成员保留被拒文本与错误；宿主按编辑器身份汇总，不因兄弟状态false而清除其他pending。查看远端/加载目录等异步入口、移除配置与删除视图在未确认输入期间同样保护，原保存通道不变。
- 浏览器已在隔离T的SourceScope默认视图复验：1e999参数拒绝后模式切换/保存禁用，单项取消恢复；filterLookups的[{错误保留且完成/切换禁用，取消输入恢复。纠正[]后原视图显示filterLookups配置且保存可用，随后原DataView整项取消恢复未配置。本轮无远程保存/删除；保存重开为传输夹具证据。最终相关回归、生成/构建对账及完整取消浏览器复验仍在进行。
- 全量7文件初跑411通过/8失败；失败均为取消后仍持有已释放控件的旧断言。补入field-json.test.ts改前快照，范围共10文件；断言从当前页面重新定位，并验证取消前旧text/tree事件不重写原DataView。最终受影响2文件59项通过，其他5文件360项沿用初跑通过结果，去重共419项；最终15项入口守卫复验为重叠项，不叠加计数。未为通过测试恢复旧输入或另建草稿。
- 最终类型、7路径lint及变更后的复验通过；正式ClassModel878文件/1810符号/1450索引，2128既有语义缺口保留；9次最终目录/概要/指南查询通过。生产构建698本仓源码/543静态引用，仓外源码、退休模块及缺失引用均0。浏览器最终代码补验整项取消无接纳字段修改的1e999输入，原值恢复空、保存与取消禁用，关闭配置成功；截图已按新DOM重取并目检。
- 核验汇总：历史证据「view-request-draft-verification-20261018.json」— 路径 `evidence/data-space-config-storage/view-request-draft-verification-20261018.json`（当前仓库未保留）；浏览器：历史证据「view-request-draft-browser-20261018.json」— 路径 `evidence/data-space-config-storage/view-request-draft-browser-20261018.json`（当前仓库未保留）。本轮属有效进展，完整SSOT/参考页1:1及既有真实服务缺口仍未关闭；后续继续核对完整JSON树/文本内部未确认状态与请求上下文切换，不能将form/properties覆盖扩大为所有入口已完成。不沿旧E62编号续做，无Git暂存/提交/推送或Java修改，目标继续active。
## 2026-10-18 数据处理未确认JSON输入与工作区切换

- 继续沿完整数据处理用例核对：参考前端crudTargets仅投影旧目标模型名，参考Java检索仅见BaseDataModel属性，未核到完整运行消费；不将其等同本仓HTTP端点，不恢复目标模型/字段副本。真实浏览器在隔离T当前模型的固定参数输入不完整JSON后显示错误，但操作切换仍可执行；切回后输入和错误均丢失，保存/取消一直禁用。未发生远程写入，改前截图process-json-draft-before-20261018.png。
- 根因在公共JsonObjectForm：已有输入中暂存文本未向FieldJson/宿主报告编辑状态，嵌套Schema切换会清除文本；页面只订阅rows模式编辑。当前阶段按原公共组件补form编辑通知与明确取消输入，嵌套输入状态向上传递，纠正后写回同一DataView；数据处理工作区消费状态，未确认输入期间阻止操作/模型/URL/工作区切换和保存，不阻止原输入纠正。不得再建业务草稿或保存入口。
- 范围为4生产、2既有测试及主合同/本台账/度量共9份文件，改前脏工作区快照保存在node_modules/.cache/data-space-process-json-draft-20261018。先做实际组件及整页反例，覆盖纠正、明确取消、嵌套、异步写入、失权/释放，再执行关联回归、ClassModel生成、类型/lint、原页面浏览器核验。正在实施；同一台账承接，不另起计划或修改Java。
- 4项反例先RED；首轮修复后组件2项和页面取消项通过，页面纠正/保存仍失败。追到整页页签只保留组件、没有消费其interactionLocked，切换后顶部保存指向另一工作区。将同组原生页面接线纳入范围，复用已有RTabPaneProps.disabled禁止未确认输入时离开数据处理；新增该页改前快照，合计10份。无新增页签协议或通用保存器。基线类型通过；正式ClassModel已刷新，回调按action指南、继承绑定按SparkFieldSemanticProps指南查询。
- 最终定向10项通过，含新增6项、原4项生命周期补充检查；覆盖嵌套、兄弟成员、异步接纳/拒绝、取消及实际页面纠正后的原DataSet保存/独立重开。类型初检的getComponent.exists及异步测试参数缺类型已纠正，最终复验进行中。真实浏览器已确认错误保留及操作/页签锁定，兄弟请求头编辑未丢失错误输入；明确取消、纠正后原DataView取消均恢复原配置，窗口已关闭、无草稿。无远程保存或删除、无独立网络捕获；在线证据process-json-draft-browser-20261018.json，保存重开仍属原传输夹具证据，不混称线上验收。
- 最终7文件419项全部通过（422.04秒），包括原生整页320项及标准JSON/页签；类型修正后的10项定向再次通过，不累计。最终类型、7路径lint与2测试路径复验通过；正式ClassModel878文件/1810符号/1450索引，2128既有缺口不变，前后9次目录/概要/指南查询通过。生产构建698本仓模块/543引用，仓外、退休模块、缺失引用及构建中变化均0；文档362文件通过。10份改前快照、生产差异和构建哈希自审记录于process-json-draft-verification-20261018.json。
- 本阶段删除了未确认JSON输入未上报、兄弟更新清空全部输入及页签忽略交互锁的错误行为；没有另造配置真源或提交通道。整体目标继续active，完整SSOT/参考页1:1、旧目标模型执行与既有实际服务缺口仍开放。下一断点沿同一标准form的命名视图queryConfig等实际消费者核通知接线与取消/保存边界，不能因组件已具备通知便认定所有宿主已接通，也不再重复把旧CRUD目标名检索当作新进展。无Java修改、Git暂存/提交/推送。

## 2026-10-18 设计会话正式模型读取归回元数据视图

- 沿当前生产入口确认旁路：会话已持有元数据DataSet，七处正式模型/字段读取仍由options.readModel直接调用runtime.query，绕过该实例的DataTable/DataView。初始化元空间前的正式结构读取另有必要，不能与活动设计会话混删；字段目录缓存是可失效的派生结果，不是新增持久真源。
- 本阶段在原DataSpaceDesignApi复用投影和来源主键/入参校验，用当前元DataTable的独立查询DataView承接会话读取，读完释放；七个调用点统一传入当前实例。保留初始化读取、正式权限和查询身份校验，不复制模型定义、不覆盖原工作区草稿、不另造提交器。验证覆盖真实生产桥接、模型/字段/来源读取、缺失视图拒绝、迟到结果与释放、原编辑保留及现有模型操作回归。
- 根类型基线通过。3生产、1既有贯穿测试、主合同及2记录共7份改前脏工作区快照在node_modules/.cache/data-space-formal-read-owner-20261018；在同一台账承接已授权整合与删除，不新建并行计划。本项正在实施，尚未据此宣称整条数据链统一。
- 首批3项均先RED：活动元DataView零调用，移除必需字段/来源视图后仍经HTTP成功。改后生产贯穿23项及原API153项通过；两条原默认投影空数组断言用改前3生产文件快照复跑亦失败，已改为实际查询默认视图的4行/原值验证。快照回放结束恢复本轮实现；未用HEAD覆盖脏工作区。类型初验的可选参数与测试误用getter、lint局部变量遮蔽已纠正。
- 线上原命名视图正式字段目录可读，9项输出草稿已取消，真实查询4行/总数4/Loaded。继续API复制入口证实它先要求全字段default加载，与按需页面冲突；原代码尚未进入正式逐模型读取就拒绝。将此同组残留纳入本阶段：删除该全量前提，字段编辑/未决状态仍检查原DataTable各视图，正式读取继续逐模型核权；2项反例确认原错误。原生测试中基于已加载字段缓存拒绝的断言由生产桥接的正式查询权限反例替代，不放宽读取授权。快照增至8份，未进行线上保存。
- API复制补充13项定向通过，包含正式字段脱敏拒绝、编辑保留、缺文件及模型/绑定身份；13项属于后续整页结果，不累计。真实浏览器整页重开后直接复制成功，原页面仍为按需加载、3模型、无草稿；字段输出草稿未保存，原Verification视图查询4行。证据formal-read-owner-browser-20261018.json及columns/query/api三张截图；无独立网络捕获，不宣称报文数量或剪贴板正文审计。
- 最终类型复验、5路径lint及正式ClassModel生成878文件/1810符号/1450索引通过，2128既有语义缺口不变。初轮53文件2169项中2168通过，原生整页一项5000ms超时；补充API调整影响的链与整页两个文件正在按最终代码完整复验，不把中间结果写成最终全绿。最终生产构建与同一快照差异自审继续进行。
- 最终2文件342项全部通过（401.79秒），包含完整原生整页318项及生产贯穿24项；先前超时未重现。其他51文件沿初轮通过结果，原API153项独立通过，13项定向与初轮重叠部分不累计。删除了会话七处直接读取接线及API复制的全字段目录前置条件，权限、身份、原编辑与未决提交守卫保留；只读模型投影继续共用原映射，没有另造模型/字段真源。
- 最终生产构建698本仓模块/543静态引用，仓外源码、退休模块、缺失引用、构建中变化均0；9次正式目录/概要/指南复验与文档362文件检查通过。8份改前快照及当前改动本人自审完成，汇总formal-read-owner-verification-20261018.json。线上9项输出草稿已取消，原查询4行、独立重开首屏API复制成功；无远程保存、删除、Java变更、Git暂存/提交/推送。
- 本阶段关闭活动设计读取旁路与API复制的冗余全量前提，整体目标仍active；完整SSOT/参考页1:1及已登记的字典计算、非输出排序、逻辑来源主键和旧数据处理执行差距继续开放。下一断点仍沿同一主合同核对完整设计流程及剩余实际入口，不恢复旧实施编号，不把本轮查询边界修复称为整页已完成。

## 2026-10-18 数组结构回读与目录分页核查

- 上轮查询字段修复为有效进展。本轮回到参考页数据处理和数组完整编辑流程：参考addApi/updateApi/deleteApi维护目标模型及字段ValueFun，当前DataTable HTTP端点不是同一合同；有限源码检索仍未核到其完整执行链，继续保留差距，未复制该方向或把只读原值当作恢复完成。
- 数组普通修改已仅提交本次patch；结构修改及未知结果核验仍重读绑定模型目录。既有用例只证明第一页M1保留，尚不足以证明第二页或受过滤的目标身份不会丢失。本轮先沿原DataView分页、实际传输和保存重开建立反例；若证明共享目录被核验替换，在原查询/回读责任方修复，不另造权限、结果合并或保存通道。
- 范围1既有数组owner、1既有数组测试及3合同/记录文件，5份当前脏工作区快照在node_modules/.cache/data-space-array-readback-scope-20261018。类型基线及6次DataView/ArrayEdit概要、loadFromServer/createQueryView/setPage/setPageSize指南查询通过。首次2项中第二页通过，受筛选的M2失败：结构写入已成功，回读显式空间过滤覆盖原视图筛选后接纳M1，随后字段视图身份守卫拒绝。修复限定为删除模型回读的重复filter覆盖，沿原DataView配置重读；本模型字段完整性及其他身份、权限和未知结果守卫保留，不新增公共API或结果合并器。补验结构与普通数组修改回执丢失后的显式核验，不扩大为并发重排或所有来源回读都已解决。
- 4项补充场景初跑2个实际身份回读失败、1项未知结构提交被正确拒绝但文案断言过窄、1项分页通过；修复后4项全绿。5文件112项通过；最终类型检查将测试对夹具未声明items属性的读取改为独立新实例DataView验证，表头51项复验通过，去重仍为112项。最终typecheck和2路径lint及测试路径lint复验通过，未修改生产守卫来满足测试。
- 正式ClassModel生成878文件/1810符号/1450索引，2128既有缺口不变；生成后6次合同查询通过。生产构建698个本仓模块、543静态引用，仓外、退休模块、缺失引用及构建中源码变化均0。本次真实数组label表头说明已修改并保存，整页刷新后保持新说明；随后通过同一路径恢复原说明，再次整页刷新仍为“验收值（已核验）”。原模型预览读到1行/总数1/Loaded，probe-1及after原值保留。窗口已关闭、保存禁用、无草稿。页面“引用数据需要数据库表或数据库视图来源”经源码定位为GetRefData来源限制，未放宽或当作新缺陷。
- 两次线上保存动作及两次独立重开见历史证据「浏览器记录」— 路径 `evidence/data-space-config-storage/array-readback-scope-browser-20261018.json`（当前仓库未保留），最终截图array-readback-scope-restored-20261018.png；没有独立网络捕获，不把保存动作数当作HTTP请求数。目录筛选反例和丢失回执仍明确为原传输夹具证据。文档治理362项通过，最终5文件快照与构建/回归对账见历史证据「本轮核验」— 路径 `evidence/data-space-config-storage/array-readback-scope-verification-20261018.json`（当前仓库未保留）。无Java修改、Git暂存/提交/推送，目标继续active。
- 本轮关闭已证实的数组回读过滤覆盖；不据此宣称目标自行退出筛选、并发目录重排或其他来源都已完成核验。后续仍须按整页要求核保留入口、来源执行和参考差距，数据处理目标模型映射、已有真实服务限制及完整1:1尚未闭合；继续使用本台账，不恢复旧方案。

## 2026-10-18 查询字段目录与完整模型列分离

- 上轮来源校验修复为有效进展。先核上轮尾部疑点：LowcodeDataSpaceViewFields.project返回DataView.columns，已有输出投影，非输出正式列不进入其中；assembler也明确按computeExpression识别本地计算列，原假设不成立，保留这两段。转查实际消费者发现loadPreviewFilterContext、预览参数候选和query预检仍直接消费DataTable.columns；readFilterContext读取的本模型/上游模型目录亦未按正式输出过滤，与实际executeQuery的resolveOutputFields合同不一致。
- 本轮按同一查询责任方补DataView的可查询字段只读目录：正式适配器从当前绑定模型派生，数组按原查询字段集合，其他资源保留原字段语义；预览界面、函数候选与参数预检共用，结构和模型关系仍保留完整columns。目录不是数据权限，也不生成保存能力；原scope、模型身份与销毁检查继续生效。不增加字段真源、请求或全空间加载。
- 范围为6生产、4既有测试、3合同/记录文件，13份当前脏工作区快照在node_modules/.cache/data-space-query-columns-20261018；类型基线通过。12项已确认RED，其中8项实际消费者误露非输出列或失败前清空旧结果，4项缺公共字段目录合同；修复后全绿，再补2项作用域/销毁变体。测试设置错误已纠正，readonly modelBinding赋值失败不是产品缺陷，未放宽身份不可变合同。
- 最终4文件236项、关联4文件118项全部通过，共354项；覆盖正式/数组来源、派生视图、文件回退、命名/独立预览、函数上游及原查询/保存重开，定向结果不重复累计。最终类型与10路径lint、后改3路径lint复验通过。正式ClassModel刷新878文件/1810符号/1450索引，2128既有语义缺口保持；改前11次、改后13次目录/概要/指南查询成功。
- 生产构建698本仓源码/543静态引用，仓外源码、退休模块、缺失引用及构建中源码变化均0。浏览器隔离T原模型读取4行、9个输出字段候选显示正常；切回单表后仍为4行/总数4/Loaded，关闭预览后保存禁用，模型窗口已关闭。当前在线样本没有非输出字段，不把候选排除与错误状态保留的夹具结果冒充线上验收。本轮未保存正式记录，无独立网络捕获，见历史证据「浏览器记录」— 路径 `evidence/data-space-config-storage/query-columns-browser-20261018.json`（当前仓库未保留）及query-columns-browser-results-20261018.png。
- 文档治理362项通过；13文件与改前脏工作区快照核对，最终证据集中在历史证据「本轮核验」— 路径 `evidence/data-space-config-storage/query-columns-verification-20261018.json`（当前仓库未保留）。保留完整模型列与原生关系合同，已删除预览把完整列等同可查询列的错误分支。无Java修改、Git暂存/提交/推送。完整SSOT、参考页1:1及既有真实服务缺口仍开放，目标继续active；下一轮回到已登记的完整业务入口与参考差距，不把本轮字段目录修复当作整页验收或转成另一套计划。

## 2026-10-18 来源同步与替换的完整模型校验

- 上轮保存链修复为有效进展。本轮沿来源操作找到旁路：needsSourceContract只覆盖类型/主键，普通列新增、移除与同合同替换不必经过完整候选校验；validateSourceOutputs又仅检查新增输出名，本地计算列与非输出列冲突可能被正式提交。预览内还有独立的输出名Set，与同一模型列合同重复。
- 在原ModelSourceEdit与DesignSession内收敛：数据列结构变化及来源替换复用已有完整候选模型/命名视图检查，输入参数保持其独立语义；删除输出名集合与仅按新增输出查重的分支，保留文件基线检查、原权限与各来源真实回执。范围为2生产文件、1既有来源测试和3合同/记录文件，6份改前工作区快照已保留在node_modules/.cache/data-space-source-schema-20261018。根类型基线已启动，先补普通非输出来源列的预览/拒绝及有效同步保存重开反例，再实施和关联回归。
- 基线类型与9次ClassModel查询通过。新增6项中4项先RED；软断言继续执行保存后确认3种冲突实际提交成功，并非仅缺预览提示。修复后6项全绿。来源全量初跑165通过/7失败：4项为前移校验产生的错误文案/检查次序，2项为无固定投影的字典/JSON修复被旧来源投影误挡，1项为旧测试将复合键写入当成运行支持。已将旧合同解析限定在固定投影迁移/删除对照，保留候选完整校验；复合键按现有正式运行合同拒绝，验证原记录及配置零写入、取消及重开保留。没有添加复合键协议或放宽主键守卫。
- 最终来源172项、关联来源目录/参数编辑/字段删除/视图元数据4文件178项，共5文件350项通过，定向6项不累计。最终类型与3路径lint通过；正式ClassModel刷新及生产构建、浏览器核验继续进行。新来源字段的真实数据库结构未在线制造，保存/独立重开及零写入断言的范围为原DataSet/传输夹具。
- 正式ClassModel生成878文件/1810符号/1450索引，2128既有语义缺口保持；最终9次目录/概要/指南查询通过。生产构建698本仓源码/543静态引用，仓外源码、退休模块、缺失引用、构建中源码变化均0。源码始终在本仓，未改Java或另起项目。
- 浏览器隔离T真实同步预览新增0/删除0、保留计算字段；原ContentType来源替换完整候选预览可用，取消后独立重开仍为原来源、9输出字段和RetirementProbe_20261018，保存禁用，窗口关闭。本轮线上未触发保存，无独立网络捕获；见历史证据「source-schema-browser-20261018.json」— 路径 `evidence/data-space-config-storage/source-schema-browser-20261018.json`（当前仓库未保留）及对应同步/替换/重开截图，不把夹具保存冒充线上成功。
- 当前候选模型检查与原来源提交保持一条数据链；旧输出名旁路已删除。完整SSOT、参考页1:1及已记录真实服务缺口仍开放，下一断点继续核对实际消费者与保留业务入口，不沿旧E62编号续做。6文件最终快照对账及构建/测试证据集中在历史证据「source-schema-verification-20261018.json」— 路径 `evidence/data-space-config-storage/source-schema-verification-20261018.json`（当前仓库未保留）；无Git暂存/提交/推送，目标继续active。
- 文档治理362项通过，最终核验报告已生成；本轮为有效进展。自审尾部发现下一核对点：validateModelViewConfiguration把projected.columns中非输出字段集合传作local，而columns现已包含完整正式非输出列；须核对validateReferences的树显示字段/聚合等消费者是否误认成计算列，先建立实际反例，不把残余outputs Set一律删除。本轮未修改这段视图引用逻辑。

## 2026-10-18 完整模型列的保存校验与关系引用

- 上轮已恢复完整DataTable.columns；续查发现字段编辑、暂存新增、独立新增及数组结构候选仍只按输出集合校验唯一性，非输出别名可与正式列或本地计算列冲突。FieldOutput还将关闭输出与列改名/删除混为一个条件，既漏检非输出列改名，又误挡只涉及原生模型关系的关闭输出。
- 沿4处原责任方修正：field-output、field-create、array-edit及view-design；复用DataSpaceDesignApi.resolveFields，不另造字段状态、保存入口或全空间扫描。原生resourceRelations按列身份检查，视图查询/计算/级联及旧后端关系继续按各自输出合同保护。普通说明修改保持原快速提交；不将结构检查扩到所有保存。
- 11份当前脏工作区快照在node_modules/.cache/data-space-model-schema-edit-20261018；数组测试路径已纠正为data-space-array-headers.test.ts，原误记的不存在路径已移除。类型基线已确认exit 0，正在建立既有字段/新增/数组的反例，之后执行取消、保存重开及关联回归。未修改Java或正式数据，不预记测试结果。
- 首批13项中12项先RED、1项原正向合同已通过，修复后13项全绿；再补清空非输出别名的两种视图引用保护。清空别名须回退正式Name，原引用判断误用旧canonicalName，一并纠正。新增校验仍由原FieldOutput/Create/ArrayEdit及DesignSession承担，原DataSet保存和权限算法未改。
- 8文件关联初跑421项，418通过、3项失败：一项仍要求关闭输出后删除DataTable列，另两项依赖旧“输出名称”错误文案。按正式合同纠正断言后，4文件403项通过，覆盖上述两文件及原模型来源/字段工作区。自审又用历史冲突记录复现数组普通说明保存被过度拦截；将完整列校验限于结构变更，整个数组表头47项通过。最终去重为10文件603项：初跑中未重跑的5文件153项＋最终4文件403项＋最终数组47项，中间定向检查不累计。
- 类型与8路径lint通过；后续修改的4路径lint及最终typecheck复验通过。ClassModel正式生成前后均878文件/1810符号/1450索引，2128既有语义缺口仍在；前9项目录/概要/指南查询通过，最终生成后的查询和构建结果见后续记录。
- 在线隔离T已验证：RetirementProbe_20261018同时暂改IsOutput=0、AsName=val，通过原顶部保存得到“正式模型字段重复: SourceScope_20261018”，草稿可取消。已放弃全部测试修改并独立重开，输出1、别名及值函数仍空、保存禁用，窗口关闭。定位别名时曾误填值函数，立即在任何保存前取消；核源码及实际双击后确认别名采用editOnDblclick，未把正常交互记为接线缺陷。没有成功的线上保存；本轮没有独立网络捕获，零写入保证由夹具另证，不能将UI证据冒充HTTP核验。见历史证据「在线记录」— 路径 `evidence/data-space-config-storage/model-schema-edit-browser-20261018.json`（当前仓库未保留）及model-schema-edit-rejected/restored-20261018.png。
- 原生模型关系保留、非输出别名改名/清空的引用保护、未使用别名保存重开、新增冲突与取消均在原数据链夹具验证；没有在线创建关系。完整SSOT、参考页1:1和已记录服务缺口仍开放。本轮仅修正完整模型列在保存链的判断，下一断点继续核对残余输出集合与模型结构混用及实际消费者，不沿旧方案扩建第二套实现。
- 最终正式合同9次查询通过；最终生产构建698本仓源码、543静态引用，仓外源码、退休模块、缺失引用及构建中源码变化均0，文档362项通过。4生产/4测试/3合同记录共11文件与改前快照核对，生成产物由正式链刷新；无Git暂存/提交/推送。最终文件哈希与验证对账见历史证据「本轮验证」— 路径 `evidence/data-space-config-storage/model-schema-edit-verification-20261018.json`（当前仓库未保留），目标继续active。

## 2026-10-18 完整模型列与视图输出的归属纠正

- 已核当前错误：LowcodeDataSpaceViewFields.columns以resolveOutputFields代替完整字段定义，非输出modelFields从DataTable.columns消失；同一输出筛选还允许本地计算列占用非输出正式字段名。原DataView.fieldProjection已有输出选择能力，不需另造列状态或隐藏标志。
- 本轮沿原装配/字段目录/模型绑定链恢复完整正式列，默认输出由正式定义派生为原生fieldProjection，显式命名投影保留。正式查询、编辑和提交仍受已核输出合同与原权限守卫限制；模型关系字段目录可引用完整结构，视图选项/树/查询目录继续核可用输出。派生及动态绑定视图须验证同一边界，全部无输出不得退回全列。
- 修改范围为5处既有生产文件及既有测试、合同记录；11份当前脏工作区快照在node_modules/.cache/data-space-model-schema-20261018。根类型基线通过，正式ClassModel生成已执行；先建立模型列丢失、计算重名和视图隔离反例，再验证查询封包、取消/保存、重开及关联回归。不修改Java、不把推导投影写入pagedata或复制DB定义，不进行全空间扫描。
- 9项字段归属/动态绑定用例中6项先RED、3项原保护已通过，修复后9项全部通过。复核原SPARK data合同后纠正测试：updateEditingValue可记录未声明字段覆盖，但视图保存不提交该字段；正式buildSaveRequest拒绝非输出字段。未借此修改原编辑或权限守卫。原整页持久化用例的默认投影断言改为运行派生投影，并追加文件默认视图未写入投影的断言；计算冲突回归扩到非输出正式字段，13份改前快照保留。
- 根typecheck、9路径lint、包内正式设计API153项通过。ClassModel前后878文件/1810符号/1450索引，2128既有语义缺口不变；前6后9次目录/概要/指南查询通过。生产构建包含698本仓源码、543静态引用，仓外/退休模块/缺失引用/构建中源码变化均0；原生页及关联回归仍在运行，不预写全绿。
- 实际隔离T的SourceScope_20261018.RetirementProbe_20261018已通过原页面暂存IsOutput=0并保存，界面确认“本次字段配置已批量保存”。当前已独立重开，正核正式模型仍保留字段及命名视图输出；尚待沿同一链恢复IsOutput=1，不结束在临时状态。本轮未启用网络捕获，因此不能将UI证据表述为独立HTTP封包核验。
- 最终关联回归14文件819项全部通过（286.39秒），覆盖完整原生设计页、字段工作区、原生定义资源、元数据保存重开、查询别名及原数据层保存校验。包内设计API153项为独立目录，与819不重复；9项中间反例不累计。文档362项通过，自审只比较本轮脏工作区快照，保留其他现有修改。
- 在线独立重开确认测试字段仍在正式模型，输出为0；default及Verification_20261018均返回4行/总数4/Loaded、每行8字段。已恢复IsOutput=1，界面再次确认保存，正在最后独立重开确认9字段；未改命名视图配置或业务行。恢复时Playwright复选框check未改变状态，核实际AX后通过标准复选框点击成功，没有重复保存。
- 恢复验收已完成：再次独立重开，模型字段输出开关为1，default实际查询4行/总数4/Loaded、每行9字段，测试字段重新出现。两次字段保存均有页面成功确认；未保存视图配置或业务行，配置保存按钮禁用，窗口均已关闭。浏览器事实与范围见历史证据「在线记录」— 路径 `evidence/data-space-config-storage/model-schema-browser-20261018.json`（当前仓库未保留），恢复截图model-schema-restored-20261018.png。内存DataTable归属由源码及回归证明，浏览器证明保存后的定义保留与运行输出，二者不互相冒充。
- 本轮最终为5生产、4测试、3合同/记录改动；原spark-data实现、权限守卫及后端源码未改，正式ClassModel由生成链刷新。快照差异、698构建源码最终哈希及检查结果见历史证据「最终验证」— 路径 `evidence/data-space-config-storage/model-schema-verification-20261018.json`（当前仓库未保留）。没有Git暂存/提交/推送；目标继续active，不以本轮修复宣布完整整合完成。
- 下一断点继续沿modelFields和请求设置的实际消费者核对：当前非输出字段已保留结构，但已有服务查询/写入及前端校验扩展仍受正式输出合同限制，不能将列存在当成后端执行支持。参考数据处理目标模型CRUD、完整页面配置驱动与1:1仍待闭合，既有真实服务缺口继续保留；只续用本记录，不恢复退休方案。

## 2026-10-18 旧操作目标映射误隐藏正式模型

- 上轮共享计算列真实保存、双视图消费及清理构成有效进展。本轮沿数据处理追到仍活动的错误分支：DataSpaceWorkbench.hiddenModelKeys从旧addApi/updateApi/deleteApi推导“内部目标”，设计页传给标准RendererGraph隐藏正式模型；原运行查询/保存没有消费这些映射，参考页同样隐藏不构成本仓领域依据。互指可使两个正式模型全部退出画布，目录和模型定义仍存在。
- 当前实施范围：删除原工作台的推导方法和原页面接线，保留原正式模型、旧字段原值、布局与标准Graph通用隐藏能力。实际挂载页面先复现三种操作目标及互指反例，核对布局保存/重开和原记录保留，再做相关工作台/原生页/标准画布回归及浏览器确认。7份当前脏工作区快照在node_modules/.cache/data-space-visible-models-20261018，根类型基线已通过；不改Java、不新建项目或替代计划。
- 四项实际页面反例已复现并转绿：三种操作引用原来仅显示Orders，互指时节点为0；现在两个正式模型都可见，双击定位原DataView，布局保存/独立重开保留原模型目标字段，无DB写入。已删除hiddenModelKeys整段及原页面hiddenNodeKeys接线，删除4项把旧隐藏当作正确行为的工作台测试，页面原1项扩为3项并增加互指1项。正式ClassModel已重生成，目录/概要、hiddenNodeKeys、onSelect、继承dataViewKey合同共6项查询通过；onSelect是动作指南，初查属性失败后按生成声明纠正，不修改组件合同。
- 前后ClassModel生成均为878文件/1810符号/1450索引，2128既有语义缺口保留。根类型、4路径lint及生产构建通过；构建含698本仓源码、543静态引用，仓外/退休模块/缺失引用/构建中源码变化均0。实际隔离T画布显示原3模型，双击SourceScope进入原字段工作区，保存禁用，随后关闭；未执行线上保存。旧操作映射反例由原生页面和正式DataView夹具验证，没有在线制造旧映射。5文件整页/工作台/布局/标准画布回归正在执行，不提前记完成。
- 首轮5文件回归412项通过、1项失败，定位为布局重建用例仍要求普通画布只显示1模型；已更新为两个正式模型名称断言，保留该用例的预览取消、一次文件保存、坐标与独立重开检查。失败日志保留visible-models-initial-regression-20261018.log，生产源码未追加修改，最终复验续记。
- 最终5文件413项全部通过（279.58秒），包含完整原生设计页318项及工作台、布局、标准画布；定向4项和布局1项不累计。最后修改的测试lint复验通过，文档362项检查通过；7份快照差异与698构建源码最终哈希见visible-models-verification-20261018.json。无Java修改、Git暂存/提交/推送或线上保存，原SPARK data与标准组件保留。本轮核销错误隐藏分支，不等于目标模型CRUD执行或整页1:1完成。
- 目标继续active。下一断点回到modelFields完整语义：当前LowcodeDataSpaceViewFields.columns及原查询上下文均使用resolveOutputFields，须核非输出字段在模型schema、视图投影、编辑与正式提交中的归属，不能把输出集合直接当作完整模型语义，也不能未核权限/实际协议就扩大查询或提交字段。其余服务缺口仍保留，不另起方案或复制模型真源。

## 2026-10-18 模型共享计算列的真实消费核查

- 上轮重复绑定修复构成有效进展。本轮重新核当前参考节点数据处理：仍保存addApi/updateApi/deleteApi目标名与目标字段ValueFun；当前本仓DataTable.api是HTTP端点，不能冒充其完整恢复。已有差距继续保留，不因参考页面已有实现而绕过本仓SPARK data或引入未确认协议。
- 继续核字段归属与下游结果：正式字段由DB元字段定义，本地单行计算列由原DataTable.columns扩展，命名DataView共用。隔离T已通过原定义视图保存LocalDisplayProof_20261018（txt + " / " + val），界面确认保存并回读；新鲜且未截断的网络区间只有1次文件上传、无DB写入，最终文件Code200含该列。独立重开后的default预览已返回4行，正核对计算结果及另一命名视图，测试列尚待沿同一保存链清理。原文件没有columns属性，当前UI删除全部行会留下columns:[]，清理后须明确记录此差异，不称字节完全恢复。原文件基线、保存后文件及3份记录改前快照在node_modules/.cache/data-space-native-column-live-20261018，后续只续记本节。
- 实际验收已完成：独立重开后default及Verification_20261018均返回4行/总数4/Loaded，均显示表单 / multipart/form-data、json / application/json等4个正确组合值。第二视图实际GetData为HTTP200/Code200、原9正式字段，无测试计算列；原DataTable计算后UI为10字段，证明两个命名视图消费同一模型扩展。该证据只覆盖当前行计算，不替代后端聚合验收。
- 测试列已沿标准JSON字段删除、原DataSet保存并回读Code200，再次独立重开查询仍为4行/9字段，测试列消失。两次保存动作各1次文件上传，数据库定义及业务数据0写入；清理网络区间未截断且全部HTTP200。清理文件去掉唯一新增的空columns属性后与原解析基线严格一致，其他配置未变；保留columns:[]这一已说明差异。最终窗口已关闭、无草稿、网络监听已停，browser JSON和verification/restored截图在notes/evidence/data-space-config-storage/native-column-*。
- 本轮生产/测试源码修改0，不重复累计上轮404项。最终对账：3份合同/记录改动，698个生产模块与既有已验证构建哈希全部一致，文档362项通过，暂存路径0；证据native-column-verification-20261018.json。无Java修改、Git提交或额外项目。完整SSOT/整页还原仍未完成，目标继续active。参考数据处理的目标模型CRUD映射仍无已核完整执行合同，原API端点编辑不能抵充；既有真实服务缺口继续开放，不因本轮单行计算通过而核销。

## 2026-10-18 模型重复绑定与完整键消费冲突

- 继续核整页SSOT时确认：DataSpaceViewEditor给已有正式模型提供“新增模型绑定”，ScenarioDefinitionRecords也接受以新表键复制同一modelId/modelName；下游完整键按modelName唯一定位，重复配置无法消费。原生页面反例1项、原DataSet提交反例4项均已复现失败，历史重复记录仍可读/显式解除的保护用例通过。改前7文件快照在node_modules/.cache/data-space-model-binding-20261018。
- 本轮在原定义记录合并责任方阻止新增/改绑产生的模型身份冲突，并删除页面重复建表选项；不将构造器全局收紧而封死历史配置修复，不自动删并既有记录。正常多命名DataView、原字段/权限/保存owner保持。验证覆盖直接DataSet提交、页面新增/取消/保存/独立重开和历史解除，结果见下文。
- 修复已落在原ScenarioDefinitionRecords和原DataSpaceViewEditor两处生产文件；校验使用最终文件候选而非追加后台读取，覆盖modelId、公开modelName及正式/文件资源名称相撞。新增9项资源用例和1项原生页面用例；资源/运行绑定/数据处理3文件89项与页面绑定定向29项通过，当前整页4文件回归仍在运行，中间数不累计。新用例曾误对未查询视图调用discard，被原守卫正确拒绝，已只取消实际查询的视图，未放宽生产守卫。
- 正式ClassModel前后重生成878文件/1810符号/1450索引，2128既有语义缺口不变。目录、概要和addRow/saveChanges/字段绑定指南共7次成功查询；RSelectProps.field初查缺项，已沿交叉类型找到SparkFieldSemanticProps，不改造已有组件。根typecheck和4路径lint通过；生产构建698本仓源码、543静态引用，仓外/退休模块/缺失引用/构建中源码变化均0。
- 实际浏览器在隔离T核对绑定下拉仅有SourceScope_20261018；新增BindingProof_20261018草稿归入同一模型，取消后恢复原2视图且无远程写入。原Verification_20261018正式查询HTTP200/Code200，显示4行/总数4；观测仅5次GetData与一个data图片，未提交数据库或文件。新增视图持久化与独立重开由挂载原生页面及原DataSet夹具证明，未冒称在线写入验收。浏览器窗口已关闭、草稿已清、网络监听已停；截图和model-binding-browser-20261018.json留证。
- 最终关联回归4文件404项全部通过（389.31秒），包含新增10项，不与89/29中间数累计；整个原生设计页315项、定义资源72项及绑定/模型配置17项均在本次结果内。2生产、2测试、3合同/记录文件改动，以本轮7份脏工作区快照为比较基线；无Java修改、Git暂存/提交/推送或额外项目。model-binding-verification-20261018.json记录最终哈希与构建对账，文档362项检查通过。
- 当前完整目标仍active：本轮核销“新增重复绑定导致完整键歧义”，不等于整个SSOT、页面配置驱动或参考1:1完成。历史重复配置不自动迁移；完整modelFields/输出投影归属、数据处理合同和既有3类实际服务缺口继续留在本台账，不沿退休方案编号续做。

## 2026-10-18 当前整合审查与输入参数回读边界

- 回到完整整合要求核源码：正式模型列由modelFields维护，输出经原装配器生成DataTable.columns，命名DataView投影在所属模型内；文件定义查询和提交沿元数据DataView/DataSet进入ScenarioDefinitionResource，内部文件owner调用本身不是业务旁路。完整模型字段与运行输出的差异、页面配置驱动及参考1:1继续核查，不能因局部通过宣称完成。
- 确认另一处错误状态处理：输入参数通过原DataSet成功提交后，业务编排强制刷新共享Base_DataSet视图；保存期间或回执后新增编辑导致readback拒绝，将已确认提交误置为待回读。两项真实请求执行器反例均失败于DATA_SPACE_INPUT_PARAMETERS_PENDING，证据parameter-readback-red-20261018.log。
- 本轮保留参数声明的精确回读及未知结果核验，拟复用原DataView.createQueryView执行只读核验并释放，删除成功提交时刷新编辑视图的路径；明确恢复仍刷新原视图，不复制草稿或权限。不增加查询次数或全空间扫描。7份当前脏工作区快照在node_modules/.cache/data-space-parameter-readback-20261018；正式ClassModel已刷新，指南查询、修复和关联验收续记此处。尚未修复完成，无远程写入。
- 修复已落在原input-parameter-edit一处生产文件；原数据层不改。两项反例转绿，原元数据80项通过，实际挂载页面12项定向通过（含新增后续编辑取消/继续保存及独立重开2项）。追加异步目标变化和失败释放断言后，正在执行4文件关联回归、类型、lint及正式ClassModel重生成，不以中间通过数替代最终验证。原页面配套TS无需新逻辑，七份预防快照中页面源码保持未改。
- 实际浏览器完成隔离T的sourceDatabaseProbe说明修改、保存、独立重开、恢复原文并再次独立重开；共2次DB定义提交，未修改业务数据或pagedata。两次均观察到一次BatchTableOperateRequestByCRUD加一次Base_DataSet精确GetData，恢复写入及回读均HTTP200/Code200，界面明确回读确认；标题LivePilot_T_20261017、说明和3模型仍在。最终原说明“来源参数引用测试 20261018；共享行回读核验，隔离定义，勿用于业务”已恢复，窗口和网络监听关闭。证据parameter-readback-browser-20261018.json及parameter-readback-restored-20261018.png；并发后续编辑由原执行器与挂载页面夹具验证，未在线注入。
- 根typecheck、3路径lint通过；正式ClassModel重生成878/1810/1450，2128既有语义缺口保留，5次目录/概要/指南查询通过。生产构建698本仓源码、543静态引用无缺失，仓外/退休模块/构建中源码变化均0。4文件关联回归仍在执行，不提前标全绿。
- 最终关联回归4文件531项全部通过（392.62秒），涵盖整个原生设计页、元数据会话、DataView保存校验及实际保存协议适配；新增5项包含其中，不与中间80/12项累计。耗时期间单独定位新增目标切换用例通过，未发现该用例阻塞，也未改超时或放宽断言。成功、失败、目标变化均释放核验视图；取消/继续保存保留原DataSet实例，无原页面额外TS逻辑。
- 本轮最终范围为1生产文件、2既有测试文件和3合同/记录文件；7份改前快照中原页面源码未改。构建来源与最终源码哈希、差异和文档检查见parameter-readback-verification-20261018.json。无Java修改、Git暂存/提交/推送、额外项目或并行计划。目标继续active：本项核销不代表完整SSOT或参考页1:1完成；完整字段与输出投影归属、标准绑定/配置驱动、命名视图分组/聚合实际消费及已记录的3类服务缺口继续开放。

2026-10-18，旧方案及第一批重复状态已删除；续作已删除普通保存的重复确认，并将元数据归属校验前移至原DataView接纳边界；本轮本地回归已完成。完整语义整合和整页线上验收未完成。用户明确要求删除旧方案及其错误实现，保留原 SPARK data 和可复用成果。只有 D:\SPARK_AppWorks 一个项目。本文只记录删除事实、保留边界与验证，不是替代旧方案的新架构计划。

