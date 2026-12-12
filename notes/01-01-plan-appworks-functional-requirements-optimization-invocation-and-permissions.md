状态：draft

# 既有取证 01-01 · 调用身份、查询与权限

既有专项执行和取证资料。现行承接工作包为 [W-14](../docs/architecture/appworks-project-planning/plan-tree/06-runtime/06-01-page-runtime.md#w-14)、[W-03](../docs/architecture/appworks-project-planning/plan-tree/02-functional-data/02-02-data-definition.md#w-03)。

对应工作包、验收用例和供证入口见[既有任务及取证索引](../docs/architecture/appworks-project-planning/legacy-acceptance-crosswalk.md) · [需求说明书](../docs/architecture/appworks-functional-requirements.md)

## 一、同一次调用的边界

| 追踪 | 文档修订任务 | 后续验收用例 |
| --- | --- | --- |
| FR-C01、FR-C02、NFR-01、AT-01、AT-05、AT-06、AT-17 | 用正式身份贯穿六个运行检查点。目录请求省略 `X-AppId`，应用域由会话和正式应用共同确定。导航核蓝图候选与当前人正式授权，页面核自身节点、工具、场景和 `instanceId`。用 `scenarioId@modelName@viewId` 在本次调用找同一 DataView，明确正式模型名与本地表名的规则。 | 同工具两节点，以两个获准身份独立打开和关闭，核两个调用的绑定、输入、订阅及迟到结果。错域、含糊绑定和过期动作分别停在对应检查点，记录请求次数。部署和传输依 [01-03 同源代理与传输隔离](01-03-plan-appworks-functional-requirements-optimization-quality-evidence.md#nfr-01-同源代理与传输隔离) 复核。 |
| FR-C03、G-01、AT-07 | 将列级校验、原行权限及服务裁决写成独立条件。有权限载荷的原行以 E 取行写许可，以 E 且 R 取权限必填。DataView 最终能力还须核当前投影、模型与查询时效。隐藏、脱敏和写入分别判定。普通新行 owner 不继承已查询行的 R，`DataView` 与标准字段先取显式 `DataColumn.required`，未声明才用 `allowDBNull:false` 判列必填。行及 owner 的授权和适用必填约束仍单独校验。树新增子项还核原父行和适用动作。 | 同租户不同人分别验显隐、脱敏、独立写权、必填和批量目标。列必填的新草稿缺值在适用本地校验点零派发。若显式 `required:false` 且 `allowDBNull:false`，在列可写、owner 无额外必填时，空值可过列规则校验，由原 owner 和服务分别裁决。另对照原行仅有 R、无 E 时仍不可写。 [列校验](../packages/spark-data/src/validation/column-validation.ts#L51) · [新增字段能力](../packages/spark-data/src/strategies/query/field-access-delegate.ts#L150) |
| FR-C04、G-02、NFR-02、AT-06、AT-07 | 区分 `resourceRelations`、查询级联、字段值级联。保留原生值、选中主键数组、当前行取值指针及 `DataView.value` 序列化合同。普通视图两个首项开关分别默认开启，查询级联刷新沿目标配置，字段候选不自动代填。根规约对查询级联的目标要求由产品与架构明确。 | 逐项核两个开关的四种组合、父输入快切、取消选择、异步结果废止。聚合从当前权限及筛选的服务结果取值，分页空集需完整查询证据。自动派发和旧证据失效分别核验，空选中键保持原授权且无无关候选。无可用实体键的投影保持只读。 |
| FR-C05、FR-C06、NFR-04、AT-07 | 把捕获、分项派发、实际应用、回读和下游消费分开。正式场景配置只允许 `perView`，各 owner 只提交已捕获的目标和字段。普通保存只检查当前 DataTable 契约要求的引用，命令约束留在所属命令。 | 验部分成功、未知批次、取消、迟到草稿、换域和回读失败。已确认对象的回执继续有效。未派发对象仍能按原合同取消或继续，已派发未知项只核原请求。经正式 `ScenarioViewFile`／`ScenarioViewConfig` 验 `perView` 保真；`transaction`、附加交易对象及未知配置键均须在替换场景文本及历史之前拒绝。包内 `src/tests/scenario/scenario-view-file.test.ts` 已声明这组对照，按适用包单列执行证据。 [正式场景保存配置](../packages/spark-project-model/src/scenario/scenario-view-config.ts#L123) |
| NFR-03、AT-17 | 兼容声明要点名实际消费者、格式版本、公开入口及正式 wire；把新增绑定、现行读取及留存版本验证分开。 | 比对当前和留存版本的真实入口、模型及组件声明。ClassModel 声明实际变更时才使用正式生成流程，核 manifest、相应分片与消费者。 [留存发布与原生伴随页](05-02-plan-appworks-functional-requirements-optimization-runtime-and-publication.md#留存发布与原生伴随页的来源证据) · [01-03 正式 wire 与兼容复验](01-03-plan-appworks-functional-requirements-optimization-quality-evidence.md#nfr-03-正式-wire-与兼容复验) |

G-01 需补适用范围。普通正式实体投影在有效唯一原行缺载荷且无入口覆盖时，现行默认 `allow` 仍受字段、查询时效和执行域约束。连接、导航、层级投影有自己的默认只读策略。缺原键、查询失效、无可用键的聚合投影和已确认新增待权限回读分别说明。平台数据及权限服务责任方按端点和模型提供适用策略、获准样本及正式写入裁决。按 [§8 待决事项](../docs/architecture/appworks-functional-requirements.md#8-需评审确认的事项)，验收方在 AT-07 正式签收前对照正常载荷、缺载荷、明确只读和已确认新增待权限回读四态，分别核可见、掩码、写入及树动作。缺载荷的目标默认值待评审；明确只读及待回读各按现行合同记录。 [行权限](../packages/spark-data/src/query/formal-owner/model/row-permission.ts) · [字段授权与新增校验](../packages/spark-data/src/strategies/query/field-access-delegate.ts) · [查询上下文](../packages/spark-data/src/query/formal-owner/query/query-context.ts)

### G-01 正式权限载荷与恢复分项

缺失、有效对象和形状异常应按实际端点及模型分别取证。原键与读取完整性成立只证明该次按键读取。核载荷后分别登记写字段、删行、增子等服务裁决。普通实体的本地反例中，原新增得到确认，首次读取未得目标。按原键再次读到数组、数字零或非布尔动作成员时，当前实现仍结束待回读。数组表现为空权限对象，数字零走当前缺载荷默认，非布尔删除成员按布尔转换，而新增子项要求严格布尔 `true`。明确禁止的有效对象保持对应动作关闭。四组各只有一次新增派发，权限回读期间未再次写入。该证据只覆盖隔离响应和当前客户端解释，适用服务结果及目标异常处理仍待确认。 [权限解释](../packages/spark-data/src/query/formal-owner/model/row-permission.ts#L21) · [原键回读测试入口](../tests/runtime/data-space/formal-owner/runtime-api.test.ts#L1014)

**新增后精确回读。** 当前回读沿原模型、查询域和原键取完整结果，先保持原已确认行可见只读。恢复时未要求响应必须有 `lingma_sys_params`。原键完整且可见时，缺少属性或返回 `null` 走普通实体当前默认策略，空权限对象与明确许可分别按各自载荷解释。已确认同一正式键的四组隔离回读均结束待回读。省略载荷及 `null` 恢复字段写入、行编辑和删除，增子仍关闭。空对象保持读权且关闭行变更，有明确许可时按载荷开放。四组各只有首次新增一次派发。把原键回读完成、待回读保护结束、服务显式授予字段及动作许可分开记录。验收复查字段读写、行编辑、删除和原父新增子项，恢复期间只读原键。命令回执和文件分别按自身 owner、正式资源身份及许可消费。 [原行恢复](../packages/spark-data/src/query/formal-owner/query/query-context.ts#L241) · [精确读取入口](../packages/spark-data/src/query/formal-owner/request/runtime-api.ts#L823) · [运行时夹具](../tests/runtime/data-space/formal-owner/runtime-api.test.ts)

## 二、查询代次与字段候选复验

AT-06 分开核字段候选、普通查询首项策略与查询级联。只对无正式行键的普通查询核两个首项开关的四种组合，并与查询级联的等待、首次触发及迟到响应分项取证。 [普通查询的两个首项开关](../packages/spark-data/src/tests/data-view/data-view-primary-key.test.ts)

| 情形 | 本轮隔离观察 | 验收须对照 |
| --- | --- | --- |
| 仅过滤的查询级联，关闭自动派发 | `autoLoad:false` 的第 1 页对照，父有效值变化后，已经加载的原子行及正式读证明仍有效；在途旧回包也可成功成为当前行和选中行。子视图 `autoQuery:false` 对照会使旧请求失效。运行中更换级联声明时，旧过滤结果同样可被接纳。 | 停止自动派发仍须使旧展示、选择和可用于动作的读取证明失效。显式查询按最新父输入及正式定义执行。仓内 46 份场景配置中核到 43 条查询级联，业务对象选择器和 Excel 版式子项是该配置的两处登记。版式面板另校完整结果、原 `pid` 与 `schemeid`。公共反例与页面是否接纳实际写入分别取证。 [查询输入测试](../packages/spark-data/src/tests/query-input-cascade.test.ts) · [业务对象选择器登记](../config/pages/shared/business-table-selector/pagedata.json) · [Excel 版式子项登记](../config/pages/semi-structured/excel-import-editor/pagedata.json) |
| 首项定位通知中变更查询 | 源码先捕获首个行键，设置当前行会发 `currentRowChanged`。同步改排序或过滤后，原流程仍会进入自动选择分支，外层随后才检查原代次。现有事件用例核原结果没有完成通知，旧选择及后继派发另待复验。 [完成守卫](../packages/spark-data/src/strategies/request/query-scope-delegate.ts#L45) · [首项处理](../packages/spark-data/src/strategies/selection/selection-delegate.ts#L106) | 双开关开启，用两代查询返回不同首键。在旧代设置当前行的同步回调中改查询范围。分别核当前行通知、选中键、选择通知、完成通知和实际后继请求。旧代失效后不得接纳旧选中键或据该键派发，后继只消费有效新代。无同步失效时两个开关照常起效。该反例独立于查询级联目标首项策略的待决。 |
| 选中主键数组清空 | 对照原两条已选主键到空数组。默认行为返回无行且零新请求。使用 `omitEmpty:true` 的公共级联会移除选中键限制并派发，模拟基础范围仍保留，但接纳另一未选记录。当前仓内登记未发现此类选中键省略配置。 | 区分无选中对象、可选空标量及显式全业务范围。空选中键保留安全空结果。基础服务权限与本次业务选择各取证。 [选中键级联](../packages/spark-data/src/tests/cascade-event-filter.test.ts) |
| 候选完整性与父代次 | 执行器未报告总数或明确仍有后页时，只要当前返回行数等于投影总数，字段级联仍可把原城市清成空。父查询切换使正式读取证明失效但原值保留时，旧候选仍可到达并清理另一视图的字段。 | 候选未读全或缺有效原父代次时不按空集或失效值清理。本地完整性以适用合同证明，正式数据库的实际总数和分页另验原 owner。 [字段级联夹具](../packages/spark-data/src/tests/dataset/field-cascade.test.ts) · [候选读取](../packages/spark-data/src/strategies/query/option-query-delegate.ts) |
| 跨场景候选 | 伙伴选项视图的查询上下文变更后，字段级联继续返回原 ready 候选，显式刷新后才采用新上下文。维度设计有正式伙伴选项引用，具体在服消费仍待验。 | 伙伴的调用、视图及查询变化使已缓存候选失效。读回新授权候选后才开放选择或自动清理。 [维度选项登记](../config/pages/structured-config/dimension-design/pagedata.json) |

**首项开关的本地登记分母。** 当前 46 份系统场景中，13 份含 43 条查询级联。按场景及目标视图去重为 41 个目标，39 个显式关闭两个开关。七个目标继续作为另一查询或字段级联的输入。两个开启首项的例外各承担不同读链。

| 正式目标 | 当前语义 | 按首项策略验收 |
| --- | --- | --- |
| 蓝图 `Base_DataModel@navHostResource` | `autoCurrentFirst:true`、`autoSelectFirst:false`。以显式关系的 `dataSetId/dataName` 查模型，当前结果的可读 `rowid` 向文本、值和父字段候选提供模型输入。 | 以零匹配、唯一匹配、重复及切换关系验证。字段候选依适用模型，保留空值和人工选择。关闭自动当前行时，另核正式模型身份能否接续三路字段候选。 [蓝图登记](../config/pages/application/project-blueprint/pagedata.json#L286) |
| Excel 设计 `Base_ImportData_Config@parentNode` | 两开关开启。先从用户选定行的 `pid` 查正式父节点，`parentFields` 以父节点选中值数组过滤 `configid`。 | 分别核显式原父键、当前行、选中父键及派发。四组实际登记夹具确认，父行均可按原 `pid` 读取。关闭自动选中时，无论是否保留自动当前行，均未发该父键的字段查询。开启自动选中时能取得父字段，自动当前行可单独开关。各组写入为零。关闭自动选中后，另核如何从显式原父引用供给原字段查询。 [Excel 场景登记](../config/pages/semi-structured/excel-import-editor/pagedata.json#L393) · [正式配置隔离夹具](../tests/runtime/page/semi-structured/excel-import/excel-import-design-scenario.test.ts) |

具名源字段依当前行的可读实际值，省略字段的绑定依目标配置约定的选中值数组。是否发查询还受输入变化、级联自动派发及目标自动查询约束。上述分母是仓内系统登记。动态场景、留存版本和正式部署各按实际配置另取证。 [选择值进路](../packages/spark-data/src/core/data-view-key.ts#L176) · [级联派发](../packages/spark-data/src/strategies/cascade/cascade-delegate.ts#L54)

G-02 由产品与架构负责人在 AT-06 定版前按说明书 §8 确认规则范围，并逐类写出查询级联目标的开关策略和受影响的绑定。正式决定到位前，记录 AT-06 的首项子项待定，并保留已证的普通视图、字段候选及旧响应隔离。蓝图按原 `dataSetId/MetaName` 对照唯一模型、两个可见正式键与反向排序，核文本、值、父字段三路是否消费同一获准且唯一的模型。现有配置会自动取当前行，候选使用该行可读键。隔离装配的实际派发见[蓝图与 Excel 的正式父键对照](#蓝图与-excel-的正式父键对照)。Excel 另核当前方案及原 `pid`，对照原父键指向另一方案或无合格父节点。按正式决定验证保留原父绑定还是明确提供显式父证明，各自记录父行、选中键和实际后继读取。 [级联派发](../packages/spark-data/src/strategies/cascade/cascade-delegate.ts) · [首项初始化](../packages/spark-data/src/strategies/selection/selection-delegate.ts)

### 蓝图与 Excel 的正式父键对照

| 交接 | 本轮隔离取证 | 后续验收 |
| --- | --- | --- |
| 原蓝图关系到三个字段候选 | 从实际登记抽取原依赖模型和级联，在同一关系下复验唯一正式模型、两个同名不同键的模型及颠倒回包、返回两行但总数为三。唯一模型的结果确证读全。两个同名结果及读不全时，当前行仍取首条，选中集合始终为空，文本、值、父字段三路候选均实际按该行键读取。颠倒两条回包后，三路均改取另一模型。另先按唯一模型读到已存三项映射，再从同一关系刷新为首项换模且未读全的结果。自动重验把三项已存映射在本地草稿中清空，服务写入为零。 [蓝图登记](../config/pages/application/project-blueprint/pagedata.json#L286) · [主仓装配夹具](../tests/runtime/data-space/blueprint-navigation-model-rules.test.ts) | 分别核原关系、实际模型键、原模型查询代次及完整性，再按同一已证来源核三路查询的真实参数。重复、缺可信完整性或不可读时，保留原映射，等待正式模型身份。产品与架构定下首项策略后，验证从获准正式键或该次唯一完整结果接力。普通首项开关按既有合同独立验证。 |
| Excel 原父键到父字段 | E1 中原合法父节点先读出自己的字段。切换到 E1 子节点并传 E2 父键时，父查询同时带原父键和 E1。若返回完整空集，父当前行清空，选中值为空，后继父字段零派发；本节点的字段仍能读取。父读取注入失败时保留错误，父字段也无正式完整空集证明。两例均零跨方案父字段请求、零写入。 [Excel 场景登记](../config/pages/semi-structured/excel-import-editor/pagedata.json#L391) · [场景夹具](../tests/runtime/page/semi-structured/excel-import/excel-import-design-scenario.test.ts) · [关联选择](../src/platform-adapters/resources/semi-structured/excel-import/association-fields.ts#L18) | 核原方案、节点 `pid`、当次唯一父行及所选父键。正式空父与父读取失败分别登记，空选择的后继短路只签零派发。保留本节点字段的独立读取及对象权限。若正式服务回包包含异方案父行，分别核标准组件的实际候选、后继派发和关联编辑拒绝，后两类责任不能互相替代。 |

## 三、正式聚合、分页及发布复验

按[聚合与分页分项](../docs/architecture/appworks-functional-requirements.md#at-07-聚合与分页分项)用同模型的明细和统计命名视图逐链对照。当前正式 owner 把字段分组和 `GetGroupData` 的 `SUM/COUNT/AVERAGE/MIN/MAX` 与该次过滤、排序和分页合入 `GetData`。请求级聚合的正式范围是数据库表或视图的非树表格或无显式子图的 Join 查询。引用字段和后端计算字段的请求级聚合、显式子 Join 整图聚合及树聚合均不可据现有入口签收。结果通过实际输出行消费。旧本地汇总配置在正式远程 owner 上明确报错，静态数组仍按本地结果执行自身配置。 [正式查询 owner](../packages/spark-data/src/query/formal-owner/request/runtime-api.ts) · [聚合值函数](../packages/spark-data/src/query/formal-owner/query/query-aggregation.ts) · [标准组件远程汇总反例](../tests/runtime/data-view/remote-aggregate-consumers.test.ts)

| 核对范围 | 实际隔离结果 | 正式验收 |
| --- | --- | --- |
| 统计范围与结果身份 | 现有 fixture 将 `South` 入线仍给出 `North` 分组，客户端接纳正式响应行。结果附来源实体键和增改删许可时仍为只读。服务报告另一分组字段为 `primaryKeyField` 时，现有上下文会因与来源实体键不符拒收。 | 先由服务方明确分组字段、结果键和实体键各自用途；用已知结果及授权不同的同企业人员对照，核常驻范围和当次筛选都生效，并以实际返回证明受限输入在统计前排除。前端显示不得另算或猜键。 |
| 总数与分页 | 缺分页总数会失败。空字符串和布尔总数却分别可结算为正式零或一，空响应可因此被判完整。返回一行且总数为一的第 2 页也被判完整。全页采集会拒绝总数变化，同总数及页量下接受两页完全重复的同一分组并判完整。 | 保留总数的原报文语义。分开核源明细统计、组数、当页返回行数、`null` 及实际零。若显示完整组集，核同次快照、实际页边界和正式分组范围，分组重复与遗漏各有可复验样本。组的唯一依据循正式合同。 [服务总数解析](../packages/spark-data/src/query/formal-owner/query/query-table.ts) · [分页收集](../packages/spark-data/src/query/formal-owner/query/pagination.ts) · [完整性判断](../packages/spark-data/src/strategies/query/read-result-delegate.ts) |
| 设计及真实消费者 | 46 份仓内登记场景的 470 个命名视图中，本轮未检出显式分组、统计值函数或旧聚合配置。已登记数据空间设计器可从命名视图预览输出，通用总数提示仅显示服务报告的 `Count` 与当前行数。既有 fixture 证明正式封包、只读及重开路径。 | 先取单一获准在服统计视图与对应原结果，独立记设计预览和实际业务入口。旧远程汇总按保留的配置逐消费者核迁移，不把明细页金额、计数文本或静态数组汇总当作正式全量统计。 [正式聚合夹具](../tests/runtime/data-space/formal-owner/results/data-space-view-aggregation.test.ts) · [预览组件](../src/views/features/data-platform/data-set-management/design/views/preview/DataSpaceQueryPreview.vue) |

设计保存、工作 Plan 和获准发布候选各自核聚合保真。正式 Plan v1、v2 的同模型隔离对照在视图函数由 `SUM` 改为 `COUNT` 时仍生成同一字节，重开后值函数字段为空。聚合独立视图可因此变回普通查询，保留分组的混合投影可在派发前拒绝。实际工作和发布入口各依原模型、Plan 格式与生效指针验收，由 [05-01 的 Plan 交接](05-01-plan-appworks-functional-requirements-optimization-data-space-design.md#三本轮隔离复验与独立接续) 接续。正式后端的过滤、权限、统计口径和跨页一致性仍待同版取证。

## 四、关联查询与派生子结果复验

按 [AT-06 分项](../docs/architecture/appworks-functional-requirements.md#at-06-关联查询与子结果分项)分别核模型稳定关系、两个级联种类和正式查询图。扁平 Join 按同数据库、直属 `PId`、正式 `JoinType` 和 `JoinFilter` 装配，原父键重复的结果保持只读。层级查询按直属父路径及 `ForeignKeyFields` 或 `JoinFilter` 承接。Navigation 用子模型正式注册名，HierarchyData 用 `Items` 承载单一直属模型的多行。子集合沿返回顺序展示，稳定排序和子集合完成状态按服务合同取证。 [查询图](../packages/spark-data/src/query/formal-owner/query/query-graph.ts) · [层级响应](../packages/spark-data/src/query/formal-owner/query/query-nested.ts)

| 复验对象 | 现状与验收边界 |
| --- | --- |
| 正式 Join 和层级输出 | 2026-11-04 的受控实服记录证实扁平 Join 一对多及分页。有纯 LEFT ON 未匹配时返回零行的反例，须与业务子过滤排除分开。仅外键的历史对照，独立查询读到 2 父、7 子，层级响应却缺子集合。仅补正式 JoinFilter 后两种层级输出取到预期 3＋4 子行，根总数仍未报告。上述证据限原样本和部署版本。 [扁平 Join 留存](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-07.md#2026-11-04-公开join实服与标准组件验收匹配路径已核整卡继续) · [Foreign 留存](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-07.md#2026-11-04-foreign层级运行协议工位implementing) |
| 父行切换和空子项 | 同次父查询用精确原行引用选择直属子项，避免用重复父业务键猜匹配。隔离对照在两种层级输出中都把缺子成员和显式空数组接为零行且子总数未报告；根结果可同时为完整。非法空值、单对象及非对象数组成员会使当前父读取失败，旧子读证明失效。各层服务授权、未选父行、缺子成员及完整空集分别取证。 [父结果读取](../packages/spark-data/src/strategies/query/read-result-delegate.ts) · [关联和原父行回归](../tests/runtime/data-space/formal-owner/results/data-space-join-query.test.ts) |
| 定义校验到实际调用 | 现行定义校验可接受独立 `scopeFilter` 的派生子视图，而实际子查询把常驻过滤纳入本次参数后会拒绝，业务请求为零。验同一个命名定义经设计保存前校验、独立重开和实际读取；消费需要另设过滤时回到声明该路径的正式父查询。父配置、当前行和子投影代次变化时另验拒绝旧结果。 [派生子来源](../packages/spark-data/src/query/data-view-parent-result.ts) · [实际读取封包](../packages/spark-data/src/strategies/request/query-load-delegate.ts) |
| 页面调用输入与预览 | 预览将参数交给声明查询的视图。实际 PageRuntime 的首装与按需装配都向派生子视图合并同一场景入参，导致子读取在派发前被拒。隔离移除子视图收到的输入后，子链以一次根 HTTP 正常消费。验普通视图原输入、父视图正式参数和子结果回读各自生效。 [实际页面调用](../packages/spark-project-model/src/page/runtime-page.ts) · [预览参数](../src/platform-adapters/data-space/view-design/preview/query-preview.ts) |
| 已保存原生定义和获准发布 | 留存原生设计器曾保存、独立读回并消费双子及孙级 Navigation、单直属模型的 HierarchyData，切换和刷新子视图不增加派发，最终恢复原文件并清理独占样本。当前仓内登记文件未发现明示的该类业务绑定，动态发布待核。工作 Plan v1、v2 的隔离重开会同时丢失 `children` 和 `parentResult`，造成子视图独立查询。按原生文件、工作 Plan 和现行发布各自取证。 [原生实服切片](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-07.md#2026-11-04-原生层级查询实服完整crudd工位实施中) · [05-01 工作 Plan 复验](05-01-plan-appworks-functional-requirements-optimization-data-space-design.md#三本轮隔离复验与独立接续) |

### 子字段、整树上限与标准表恢复

| 交接 | 本轮隔离证据 | 验收出口 |
| --- | --- | --- |
| 子集合与本次子字段 | 具名子视图实际消费同一次根请求。正式列可见而响应缺该成员时，原行保留成员缺席，字段读取证明接受该稳定状态，展示快照仍可出现值为 `undefined` 的字段。显式 `null` 是已返回成员。隐藏与脱敏的字段读取证明拒绝，快照分别裁剪及遮蔽。 [字段读取证明](../packages/spark-data/src/strategies/query/read-result-delegate.ts#L165) · [具名子视图夹具](../tests/runtime/data-space/formal-owner/results/data-space-join-query.test.ts) | 核父查询及原行、子行所属路径后，单列字段许可、原成员是否返回和真实值。部分成员的返回范围按服务合同取证。只使用正式展示或读取能力生成下游结果；成员缺席时保留缺项，不以可见资格或投影字段名认定业务值已交付。 |
| 根行数与整棵结果预算 | 固定根总数为二。整棵预算为三时，两个根加一个子行正常，两个根各有一个子行时，以 `SPARK_NESTED_BUDGET` 拒收。已捕获子读取证明随原根失败失效，两次只各发一个根请求。 [共享预算](../packages/spark-data/src/query/formal-owner/query/query-nested.ts#L51) | 按同一父查询分别核可信根总数、根页、各层行及共用预算。整棵超限以实际失败结算，旧展示及下游不得据已通过的根计数签收部分结果。正式的分页、后代裁剪和可恢复范围由该端点明确。 |
| 标准子表的总数与重试 | 挂载真实标准表。父在途或失败时清空旧子行，开启元信息的子表可显示「总数 0」，当时没有总数证据。新父响应缺子集合或显式空数组时，子表显示相同空文案，元信息均为「未报告总数」。父失败有错误提示，但在服务夹具已恢复后连续点击两次子表「重试读取」仍为零根请求；显式刷新父视图新增一笔根请求，子表显示新行并清除错误。 [标准表夹具](../tests/ui/renderer/data-table/renderer-table-parent-result.test.ts) · [表格元信息](../packages/spark-component/src/components/containers/data-views/DataViewMetaBar.vue#L17) · [父查询守卫](../packages/spark-data/src/query/data-view-parent-result.ts#L66) | 尚未取得父结果、正式空、部分或失败分别对账证据及实际可见反馈。重试按已获准的原父查询 owner 恢复，派生子视图只消费新父结果。手动子视图保留其显式读取语义；多级派生核实际失败依赖及一次有效重新派发。 |

## 五、原运行实例的离开、切回与独立重开

| 调用情形 | 证据和验收动作 |
| --- | --- |
| 用系统壳保留或拒绝离开 | 真实壳层按系统页实例及应用执行域持有脏状态。保留单标签拦截、多标签同应用按原身份保留、跨应用重新核未结操作及主动关闭守卫。已确认写入但领域读回仍待办的原入口须显式登记，不能单凭 DataSet 的待派发或草稿状态判断。批量关闭逐原实例对账导航后实际释放及生效期间变脏的保留实例。 [质量验收](01-03-plan-appworks-functional-requirements-optimization-quality-evidence.md#nfr-04-实例保留释放与独立重开) |
| 原生实时路由暂时离开 | 裸路由 A 到 B 可保留脏原实例、撤下 A 的运行提供且 B 零装配。当前切回 A 仍找不到已隐藏的原入口。候选仅恢复已成功提供过、当前会话及完整原调用仍匹配的原实例。后到请求、变更后的查询目标和换人时维持隔离。工作 Plan 及其有效代次另核，按原证明失效的入口重新授权装配。相同调用中的纯 hash 变更保持原入口。 |
| 实际释放与独立重开 | 会话失效、撤权、显式释放后用当前人的正式查询建立新实例。原实例是否存在、owner 是否仍保护原键、正式服务能否按原次核验各自验证。无原结果证明时，按该次可见现态出证，未知不续派发。 |

用裸路由和实际系统壳两个载体分项验证。原生实时路由检查 A 到 B 再回原 A 时的页面显示、原批次键及查询／写入次数。系统页池给已装配实例冻结调用匹配，复验脏态拒绝卸载和同应用归回原标签。撤权或会话更换后，即使路径文字相同也不得重新提供旧运行实例。 [共享运行](../src/views/features/shared/runtime/use-feature-page-runtime.ts) · [原生生命周期夹具](../tests/runtime/data-space/formal-owner/data-space-detached-native-lifecycle.test.ts) · [系统壳页签](../tests/runtime/page/runtime/system-page-identity-tabs.test.ts) · [跨应用守卫](../tests/runtime/auth-nav/navigation/project-navigation-guard.test.ts) · [应用创建分项](02-03-plan-appworks-functional-requirements-optimization-blueprint-and-documents.md#6-创建原实例及正式重开)
