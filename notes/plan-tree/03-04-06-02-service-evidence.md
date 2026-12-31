# 03-04-06-02 交付可验证的服务约定

[03-04-06 正式服务合同包](03-04-06-service-contracts.md) · [合同与依赖](03-04-06-service-contracts.md#责任与前置) · [节点标准](../../docs/architecture/appworks-project-planning/README.md#节点格式)

[工作内容](#工作内容) · [现状与建设计划](#现状与建设计划) · [验收标准](#验收标准)

## 目标与边界

形成请求、权限、错误、条件提交和原次查询的版本化约定。平台适配可核对正式字段、状态与错误分类。

## 责任与前置

**服务合同负责人** 牵头。服务方批准的范围、请求与结果样本。先按上级合同核对依赖和适用版本。

## 工作内容

| 编号 | 功能 | 输入 | 办理 | 输出与接收方 | 失败判定 |
| --- | --- | --- | --- | --- | --- |
| 03-04-06-02-01 <a id="03-04-06-02-01"></a> | 身份与入口 | 登录人、租户、应用、节点 | 约定目录和业务请求身份、版本与授权范围 | 适配方能区分无权、未开通及失败 | 用菜单补正式入口 |
| 03-04-06-02-02 <a id="03-04-06-02-02"></a> | 查询与权限 | 模型、字段、行键和动作结果 | 核载荷缺失、空值、脱敏及原行条件的服务含义 | 查询执行方保留权威范围 | 字段缺失按可写解释 |
| 03-04-06-02-03 <a id="03-04-06-02-03"></a> | 条件提交 | 原申请、业务对象及预期版本 | 核并发、重复请求、逐项裁决及失败语义 | 适配方可判本人决定是否实际生效 | 只凭成功状态码签收 |
| 03-04-06-02-04 <a id="03-04-06-02-04"></a> | 原次查证 | 请求键、正式对象键和各来源凭据 | 约定状态查询、精确回读和权限失效后可查范围 | 接续方可区分未知与已确认未读回 | 按最后一条记录补配 |

## 交付与接收

实现分工见[当前实现与差距](../../docs/architecture/code-map/README.md#project-p09)。先由本项目验证同一业务的查询、决定与终态，再由[02-02 应用使用与资源共享](02-02-app-use.md)接收。核对实际调用的版本、输入、结果及下游使用。

本批独立回读结果：条件提交已核本地正常决定、原行变化拒绝和矛盾回执拒绝，适配方可继续接收正式的预期版本、请求键、逐项裁决和重复请求语义；原次查证已核本地同原键状态与意见回读、权限失效和换键拒绝，接续方可继续接收正式原键查询、终态、跨模型键映射及当前人可读范围。以上正式服务输入尚未接收，受影响的条件提交和原次查证不得进入实服办理。

### 现状与建设计划

现有承载见[服务合同库](../../backend-api-contracts/README.md)。以仓内服务合同库和执行方确认为起点，先补本人入口及条件提交的缺证，再核原请求结果。合同文件不承担请求执行。 [判断口径](00-appworks-plan.md#从现有包查建设计划)

| 交付项 | 已有功能与源码 | 优先动作 | 缺口或未证条件 | 建设与接收 |
| --- | --- | --- | --- | --- |
| [03-04-06-02-01](#03-04-06-02-01) 身份与入口 | 合同库列登录与权限菜单，系统菜单另从本地登记生成。[endpoints.ts 159](../../backend-api-contracts/endpoints.ts#L159)、[endpoints.ts 602](../../backend-api-contracts/endpoints.ts#L602)、[system-navigation.ts 67](../../src/platform-adapters/application-access/system-navigation.ts#L67) | 核定合同 | 未证明无应用目录本人入口和委派后的个人范围 | 服务方交正式入口、拒绝与失败样本，适配层按人与域复验 |
| [03-04-06-02-02](#03-04-06-02-02) 查询与权限 | 查询接口、查询参数及权限上下文有源可查。GetData 见 [endpoints.ts 432](../../backend-api-contracts/endpoints.ts#L432)，TableInput 见 [common.ts 413](../../backend-api-contracts/common.ts#L413)、[query-context.ts 162](../../packages/spark-data/src/query/formal-owner/query/query-context.ts#L162) | 核定合同 | 字段、行和动作载荷缺失时的权威规则未齐 | 按实体和只读结果核缺载荷、空载荷、脱敏与条件写入 |
| [03-04-06-02-03](#03-04-06-02-03) 条件提交 | 合同中有批量增改删和流程发起或提交。[endpoints.ts 418](../../backend-api-contracts/endpoints.ts#L418)、[endpoints.ts 469](../../backend-api-contracts/endpoints.ts#L469) | 核定合同 | 接口条目不能证明并发裁决和逐目标幂等 | 由执行方明确预期版本、请求键和分项拒绝，双方同时提交核仅一笔生效 |
| [03-04-06-02-04](#03-04-06-02-04) 原次查证 | 有步骤历史入口。审核前按记录键复查待审关系和本人许可。[endpoints.ts 565](../../backend-api-contracts/endpoints.ts#L565)、[app-auth-review.ts 203](../../src/views/features/application/enterprise-app-auth-application/ui/app-auth-review.ts#L203)、[app-auth-review.ts 206](../../src/views/features/application/enterprise-app-auth-application/ui/app-auth-review.ts#L206) | 核定合同 | 历史或当前关系未证明本笔申请决定 | 取得申请方与审核方同一原键、状态及结果查询，丢回执后仅补查 |

2026-12-23 [第 1298 批](../data-space-retirement-ledger.md#appworks-consumer-paths-1298)（03-04-06-02-02／04，本地已验）。核现有 GetData 对表、树及字典的分派、本人轮次与工具记录、导入日志和报表原件。历史步骤限制当事人。静态证据与实服查证分列，脚本 12 项、导航和查询 291 项通过。

2026-12-20 [第 1248 批](../data-space-retirement-ledger.md#appworks-domain-packages-1248)（03-04-06-02-04）。保留 backend-api-contracts 作为唯一服务合同，不生成平行客户端。

2026-12-20 [第 1247 批](../data-space-retirement-ledger.md#appworks-capabilities-1247)（03-04-06-02-04）。文件执行结果仍由原命令及传输回执确认。目录列举只按实际文件名生成版本索引，未追加服务端点、传输默认值或重发规则。

2026-12-19 第 1203 批（03-04-06-02-01，本地）。[原始请求](../../packages/spark-data/src/query/formal-owner/request/request.ts#L84)与表快照[共用查询解包](../../packages/spark-data/src/query/formal-owner/query/query-table.ts#L82)。外层、资源层与分页容器逐项核对已有状态别名，成功码不能掩盖拒绝，不把失败当空目录。保留服务拒绝码及消息。用[正式查询夹具](../../packages/spark-data/src/tests/query/pagination/complete-result.test.ts#L203)核嵌套状态和业务行同名字段。[应用列表](../../tests/app/lowcode/resources/application/lowcode-application-catalog.test.ts#L1011)与[导航根](../../tests/app/lowcode/resources/application/lowcode-application-catalog.test.ts#L1021)均只请求一次，失败不交付入口。服务方仍须提供无应用目录本人入口、委派范围及拒绝与失败的正式样本。

2026-12-19 第 1204 批（03-04-06-02-02，本地）。[查询表](../../packages/spark-data/src/query/formal-owner/query/query-table.ts#L269)仅用布尔 true 开启普通新增，字符串、对象、数组和数字不授予许可。[普通新增](../../packages/spark-data/src/strategies/query/new-row-delegate.ts#L208)保留字段与文件检查，接纳草稿前与显式主键共用动作检查，空输入也须通过。[原值对照](../../packages/spark-data/src/tests/query/pagination/complete-result.test.ts#L220)保留业务行同名数据。[父行许可](../../tests/runtime/data-space/formal-owner/data-space-permission-parity.test.ts#L311)独立判定。[视图夹具](../../tests/runtime/data-space/formal-owner/data-space-permission-parity.test.ts#L322)拒绝空输入、带字段和显式主键三种操作，无待提交行和保存请求。未改本地无查询视图。[工作流设计选择](../../src/views/features/data-platform/database-management/table-and-view/ui/use-table-and-view-design.ts#L51)将 Vue 代理还原为本次查询的原对象，[设计入口](../../tests/runtime/page/database/catalog/table-and-view-page.catalog-and-dialogs.test.ts#L1188)按完整视图键核 W1 选中、刷新清空、重选后打开，仍须校验原表和行权限。正式服务的许可类型、缺载荷含义与服务端条件写入仍待实证。

2026-12-19 第 1205 批（03-04-06-02-03，本地）。[单记录执行](../../packages/spark-data/src/strategies/dataset/dataset-save-execution-delegate.ts#L84)要求成功标志为布尔真。[分项对账](../../packages/spark-data/src/dataset/dataset-save-journal-support.ts#L175)要求失败计数为零，编辑应用量为零或一且与批次一致。未提供新增映射时不补猜主键。提供映射时须与新增数量一致，原提交键唯一匹配且正式键为非空白字符串或有限数字。[更新](../../packages/spark-data/src/tests/crud/validation/single-record-receipt.test.ts#L5)和[新增](../../tests/runtime/data-space/formal-owner/data-space-new-row-input.test.ts#L298)夹具在原执行后注入矛盾回执。原键和合法改键均可签收。拒绝签收不撤销原操作，也不自动重发。服务端并发决定和重复请求裁决仍待核。

2026-12-19 第 1206 批（03-04-06-02-04，本地）。[原操作捕获](../../src/views/features/application/enterprise-app-auth-application/model/enterprise-app-auth-application-model.ts#L250)固定原场景、视图实例、数据库来源和行键。申请、取消及审核只核验原未知批次。阶段和汇总须同源同键。[返回后](../../src/views/features/application/enterprise-app-auth-application/model/enterprise-app-auth-application-model.ts#L279)再对当前日志与查证结果的状态和确认数量。仅明确未生效且保留草稿、原日志确已清空时允许释放。核验不能带入新的编辑行。[空映射与缺省](../../tests/runtime/application/enterprise-app-auth/enterprise-app-auth-receipt.test.ts#L149)分别验矛盾和无法精确回读。[三入口对照](../../tests/runtime/application/enterprise-app-auth/enterprise-app-auth-receipt.test.ts#L227)拒绝同批次换行、换来源、错阶段和虚报释放。双击核验只查一次，切企业后不消费迟到结果。服务方仍须证明原次查询、独立登录与跨模型键映射。

2026-12-31，应用访问适配方按当前人、租户、应用和节点核对[应用目录](../../tests/app/lowcode/resources/application/lowcode-application-catalog.test.ts#L497)与[导航根](../../tests/app/lowcode/resources/application/lowcode-application-catalog.test.ts#L888)。同一查询内外层总数不符、仍有后页或回执矛盾时拒绝签发唯一入口。保留正常末页、未给续页标志的有效数据库总数和业务行的同名字段。目录发现不能替代当前人的正式授权。

查询执行方按[请求页码与容量](../../packages/spark-data/src/query/formal-owner/query/query-resource.ts#L105)核对[分页容器](../../packages/spark-data/src/query/formal-owner/query/query-table.ts#L162)，全量按[累计范围](../../packages/spark-data/src/query/formal-owner/query/pagination.ts#L93)判断下一页。[正式来源](../../packages/spark-data/src/query/formal-owner/query/query-context.ts#L203)区分[逻辑视图本页行数](../../packages/spark-data/src/tests/query/pagination/complete-result.test.ts#L268)和[数据库总数](../../packages/spark-data/src/tests/query/pagination/complete-result.test.ts#L304)。查询人、行键与字段权限仍由原查询持有。服务方须提供同一身份与执行域的允许、无权、未开通、失败及字段脱敏、行与动作范围、跨企业隔离和终页样本。先复核本人入口和同一模型分页回执，详见[同令两项回执](../data-space-retirement-ledger.md#appworks-service-evidence-20261231-271)。

审核前按原键、当前人、企业和应用复查待审关系。[详情暂时隐藏](../../src/views/features/application/enterprise-app-auth-application/ui/app-auth-review.ts#L209)的原列表可读字段在最后复查时重新可读，须按原值核对，保留申请时间的小数部分。任一值不符时，通过和拒绝两种决定都不得派发，不把冲突值交给窗口。见[四项冲突与两项正常对照](../../tests/runtime/application/enterprise-app-auth/enterprise-app-auth-dispatch.test.ts#L201)。

原次核验前若仍未确认，[本次新确认](../../src/views/features/application/enterprise-app-auth-application/model/enterprise-app-auth-application-model.ts#L289)必须同时取得唯一且匹配的视图分项，缺项保留原核验路径。[同批次反例](../../tests/runtime/application/enterprise-app-auth/enterprise-app-auth-receipt.test.ts#L226)区分缺少分项与已有新增分项但未提供改键映射。已收到保存回执后，[结果视图](../../config/pages/application/enterprise-app-auth/review/pagedata.json#L31)只读原关系。[审核时可读的申请时间](../../src/views/features/application/enterprise-app-auth-application/ui/app-auth-review.ts#L202)与[再次读取的原始值](../../src/views/features/application/enterprise-app-auth-application/ui/app-auth-submission-result.vue#L110)冲突或失去读权时保留保存回执，撤下本次拒绝意见吻合提示。[同键同意见](../../tests/runtime/application/enterprise-app-auth/enterprise-app-auth-handoff.test.ts#L409)只补读不重发。时间只用于排除冲突，不能证明独立申请版本或服务端并发决定。详见[本令交接](../data-space-retirement-ledger.md#appworks-service-evidence-conditional-readback-20261231-277)。

[实体选择](../../packages/spark-component/src/components/fields/data-components/picker/FieldEntityPicker/entity-picker-readback.ts#L97)按原键独立读取第一页两行。逻辑视图只报告本页数量时，还须明确没有下一页，结果恰好一行且原权限、键和值均保持有效，才能交回原调用。普通数据库仍核实总数。[包内单行与反例](../../packages/spark-component/src/tests/runtime/data-view-entity-picker-readback.test.ts#L314)和[数据库关联入口](../../tests/runtime/application/application-manager/application-database-picker.test.ts#L434)同时核实缺少末页依据时不回填、不写库。正式服务仍须逐来源核对分页和权限。

## 验收标准

**服务依据修编（03-04-06-02-03）**　工作包 05，本地一批，限登记工具、合同、对应测试与引用。服务适配及合同审查人员按[接口说明](../../backend-api-contracts/README.md#怎样核对一条调用)核对。元数据同步在控制器同一声明接受 POST 与兼容 GET。两者均写入，类型表与[当前适配器](../../src/platform-adapters/resources/database/dataset-extensions.ts#L551)采用 POST。旧工具只取首项，漏列 GET。现按显式方法分别登记，消费端识别两个路径候选。保留原有单方法登记，未改宿主请求或派发实服操作。

本地改前类型基线通过。[登记回归](../../tests/scripts/lowcode-endpoints.test.ts)改前 2 项按预期失败，改后连同同步装配、表视图操作及目录入口共 4 文件 174 项通过。另验[消费端扫描](../../tests/scripts/lowcode-consumers.test.ts) 10 项通过。79 个类型化条目逐一对应参考控制器、路径和方法。原 49 处登记取证链接仍指向同一内容。部署、个人授权和实际写回按原合同另验。

**2026-12-30 本地核验**　主仓 `main` 基线与三个正式远端均为 `7b4042f7facf75da7e037796bbb24436276413cb`。登记生成、定向复验、`pnpm run verify` 与计划树静态核验均退出 0。登记为 626 条方法与路径映射、266 处消费端表达式。根门禁另列两项模型警告与 92 项页面复核提示。共享主仓另有流程工作在途，既有全量运行早于本次合同修订，未计入本次结果。未提交、推送或作实服签收。

2026-12-25 只读实服回读（03-04-06-02）。现有网关 `GetData` 成功外壳含 `data.Count/Items/hasNextPage`、`primaryKeyField`、`allowAdd`、`lingma_sys_key`。目录行权限载荷为对象，通道为 `d/e/h/m`。空结果是 Code 200 且 Count 0，不是失败。未登录查询失败为 Code 500。未写业务数据。双企业范围与缺载荷行仍待更多样本。

2026-12-17 第 836 批（03-04-06-02-04，本地）。[申请核验](../../src/views/features/application/enterprise-app-auth-application/model/enterprise-app-auth-application-model.ts#L294)区分未提供新增键映射与映射矛盾。[五例对照](../../tests/runtime/application/enterprise-app-auth/enterprise-app-auth-receipt.test.ts#L149)中，提交键不符、重复映射或关系键含首尾空白时，不展示成功卡、不发起回读，保留原申请核验入口。已确认新增但未提供映射时提示缺少关系键。唯一有效映射只按返回的正式键查询一次。五例均只提交一次。夹具模拟原次查询结果，服务方仍须提供正式请求键、终态及跨模型关系键映射。

2026-12-17 第 835 批（03-04-06-02-03，本地）。[单记录提交](../../packages/spark-data/src/strategies/dataset/dataset-save-execution-delegate.ts#L73)派发前捕获原操作，回执必须与该操作及唯一视图一致，批次和分项的增改删计数必须相符。失败视图、失败行或错误明细与成功结论冲突时拒绝确认。若有新增键映射，须唯一并对应原新增键。[六个矛盾反例和正常对照](../../packages/spark-data/src/tests/crud/validation/single-record-receipt.test.ts#L5)在执行方已保存后检查结果，均只派发一次。回执不一致不能推断原写入未发生。服务端原子竞争及重复请求裁决仍待独立证明。

2026-12-17 第 834 批（03-04-06-02-02，本地）。[行权限解析](../../packages/spark-data/src/query/formal-owner/model/row-permission.ts#L53)拒绝标量和数组，避免异常格式被当作缺载荷或空集合。[四种缺载荷策略](../../packages/spark-data/src/tests/identity/formal-row-permission.test.ts#L4)均拒绝异常格式。[混合结果](../../tests/runtime/data-space/formal-owner/data-space-permission-parity.test.ts#L304)中前一行正常，后一行格式错误，整个上下文构造失败。缺失、null、空对象以及对象内各权限通道的既有语义保持不变，实服缺载荷含义仍待核定。

2026-12-17 第 833 批（03-04-06-02-01，本地）。[正式选择](../../src/platform-adapters/api/platform/lowcode-platform-api.ts#L682)读取应用和导航根后，须等宿主复核完毕，再检查本次选择与登录是否仍有效。[异步复核四例](../../src/platform-adapters/api/platform/lowcode-platform-api.test.ts#L1468)在等待期间分别换企业、换登录人、返回目录及同登录续期。前三者均拒绝旧选择且不保存，返回目录的新凭据仍有效。仅续期时保存一次，应用与导航根一致。夹具未证明实服个人入口或委派范围。

第 637 批（03-04-06-02-04，本地）。[原次核验](../../src/views/features/application/enterprise-app-auth-application/model/enterprise-app-auth-application-model.ts#L271)返回后重新核对当前日志、原批次、原视图及唯一对象分项。[审核八例](../../tests/runtime/application/enterprise-app-auth/enterprise-app-auth-receipt.test.ts#L108)覆盖换批、重复、结论冲突、日志替换、零确认、错视图、错动作及原次成功。明确未生效且日志已释放时保留后续草稿。夹具模拟查证结果，服务方仍须提供按原提交键核验及独立回读证据。

第 636 批（03-04-06-02-03，本地）。[两个审核页面](../../tests/runtime/application/enterprise-app-auth/enterprise-app-auth-dispatch.test.ts#L90)使用同一办理人、两个独立执行方和同一申请 R1。第一方连续点击两次，提交送达后暂停，第二方作相反决定。夹具确认第二笔并明确拒绝第一笔，双向互换通过与拒绝。每页仅调用一次保存，只有第二方显示回执，同企业同应用的 R2 未变。[失败方](../../src/views/features/application/enterprise-app-auth-application/ui/app-auth-review.ts#L251)在原查询失效后停用决定按钮，关闭重读时 R1 已退出待审。结果未知仍按原键核验。[批量输入](../../backend-api-contracts/common.ts#L563)未证明服务端条件裁决。服务方仍须用两个独立会话、同一预期版本及不同请求键复验竞争和重复请求，并分别按原键回读每笔决定。

第 635 批（03-04-06-02-02，本地）。[默认查询](../../packages/spark-data/src/query/formal-owner/request/request-config.ts#L47)使用 GetData。[同键对照](../../tests/runtime/data-space/formal-owner/data-space-permission-parity.test.ts#L260)固定字段值为 null，分别改变权限载荷与结果类型。普通实体无论有无系统键，[现有策略](../../packages/spark-data/src/query/formal-owner/model/row-permission.ts#L58)在权限载荷缺失或为 null 时返回可写，空对象和仅必填时不可写。隐藏可与明确写许可并存，脱敏不授予写许可。连接、导航、层级结果只对原行读取字段状态，同键副本不可读，拒绝构造实体保存请求。未发起业务写入。以上兼容行为不作服务授权依据。服务方须按正式模型及版本明确缺载荷、null、空对象的区别，提供当前人读、写、删除和新增子行的独立样本，再复验重查撤权与原行条件提交。

第 634 批（03-04-06-02-01，本地）。[目录请求](../../src/platform-adapters/data-space/catalog-dataview.ts#L17)锁定登录会话和导航意图，目录查询不补应用头。[导航根](../../src/platform-adapters/application-access/lowcode-application-catalog.ts#L48)分别报告结果不完整、没有可用根或根不唯一。[单应用查询](../../src/platform-adapters/application-access/lowcode-application-catalog.ts#L227)完整返回空时只说明当前目录未返回该应用，不判定未开通或无权。[查询失败](../../tests/app/lowcode/resources/application/lowcode-application-catalog.test.ts#L848)保留本次网络错误分类，换会话后拒绝迟到结果。[个人菜单合同](../../backend-api-contracts/endpoints.ts#L602)需要系统和用户身份，不能代替无应用目录的本人入口。服务方须按同租户不同人及有效委派前后提供允许、拒绝、未开通及失败样本，核入口范围、适用版本及直链重开。

用服务方确认的样本分别核拒绝、空结果、超时、并发决定与部分成功。适配方按原键重建每笔结果。

申请人、审核人各自读取同一原申请，另造同企业、同应用的第二笔作干扰。服务责任方应给出跨模型键对应、竞争决定的约束及原次回读依据。只读到当前授权、步骤历史或另一笔决定时，本项保持待核。

## 异常与恢复

缺正式条件或原次查询合同就登记责任方和缺项，停止受影响写入，不能猜测端点或默认值。
