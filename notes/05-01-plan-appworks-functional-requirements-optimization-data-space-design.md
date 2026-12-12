状态：draft

# 既有取证 05-01 · 数据空间设计与工作定义

既有专项执行和取证资料。现行承接工作包为 [W-03](../docs/architecture/appworks-project-planning/plan-tree/02-functional-data/02-02-data-definition.md#w-03)、[W-14](../docs/architecture/appworks-project-planning/plan-tree/06-runtime/06-01-page-runtime.md#w-14)、[W-15](../docs/architecture/appworks-project-planning/plan-tree/06-runtime/06-02-original-operation.md#w-15)。

依据原工作包职责、当前源码与正式证据推进，对应工作包、用例和前置以父计划为索引。 [专题取证说明](05-plan-appworks-functional-requirements-optimization-page-publication.md) · [既有任务及取证索引](../docs/architecture/appworks-project-planning/legacy-acceptance-crosswalk.md) · [需求说明书](../docs/architecture/appworks-functional-requirements.md)

## 一、从目录到已保存定义

| 追踪 | 修订及应交付的证据 | 异常和恢复 |
| --- | --- | --- |
| FR-04-01、AT-06、NFR-01 | 目录只给目标空间 ID。定位当前调用的元数据场景及 `Base_DataSet` 正式视图，按目标键读取并装配独立设计器。以两个同名空间和一个没有业务视图的正式空间验目标始终正确。 | 错键、读不到正式目标、切换和迟到结果在源身份检查中拒绝。切换目录后由当前选择打开设计，旧弹窗和目标随原调用释放。缺业务视图仍能打开获准设计入口。 |
| FR-04-02、FR-C02、FR-C04、DX-06、DX-07、AT-06 | 空间、模型、字段元数据以及共享场景定义分别按自己的 owner 保存和读回。以一张表、两个命名视图核模型绑定、字段投影、树、分页、选中键和当前行。按正式配置区分资源关系、查询及字段值级联。保存之后独立重开设计器和工作预览，核实际采用的新定义。 | 元数据与场景文件分别结算，未加载记录、其他视图及后到草稿保留。字段移除、模型改指、树投影缺字段、读回失败或结果未知分别定位，禁止拿旧视图结果替代已保存配置。 |
| FR-04-03、DX-06、AT-05、AT-06、AT-17 | 有 Plan 回调的设计入口，以适用保存项和原正式字段证明派生工作 `<scenarioId>.dataset.json`。通用蓝图入口按自身回执签收。场景正式关系依要求使用原生格式及显式 `resourceRelations`。解绑后对照旧定义、新候选、已发布原件及各自模型范围。 | 不因设计保存通过就宣称工作 Plan 或发布已确认。工作 Plan 有条件续办时只补该文件阶段。如果解绑发生在发布候选预检后，按服务端条件和冲突回执核原候选与实际指针。 |

## 二、模型定义联合保存与注册名更改

- 联合批次限同一原元数据 DataSet、目标空间及模型。各参与项先校验和暂存，再按原视图及原目标键调用一次 DataSet 保存。本地防覆盖签名取 DataView 的补丁、差异和待增删标记。它只判断提交及核验期间目标草稿是否变化，写入结果按原查询、正式回执及读回判断。用错域、原视图失效、重复目标及后到草稿验证拒绝或保留。 [原定义保存与恢复](../src/platform-adapters/data-space/model-source/data-space-definition-save.ts) · [原定义日志和页面处置](01-02-plan-appworks-functional-requirements-optimization-save-and-recovery.md#原定义日志和页面处置授权) · [场景原文采用](#场景原文采用与多视图草稿)
- 模型注册名更改先按原模型键、原名、调用域及引用预检。独立核模型与受影响的正式元数据读回，再按原文件条件提交共享场景，随后处理受影响的工作工具 `rule.json`。按工具实际主场景判定合法短键，另核已发布规则、脚本、场景清单及 Plan 的模型身份。已发布快照仍依赖旧名时停止本次更改并定位原引用，保留已发布原件和指针。 [模型更名入口](../src/platform-adapters/data-space/model-source/rename/model-rename-session.ts) · [工作工具及已发布引用核对](../src/platform-adapters/data-space/model-source/rename/model-rename-tools.ts)
- 以元数据回执丢失、场景回执丢失及并发出现旧名引用作对照。前一阶段未确认时后续零派发，已确认的阶段不重写。新草稿继续保留，明确采用当前正式值只证明已读状态。原更名确认后，新设计实例按相同空间与原命名视图加载新注册名，验证布局和实际工作预览。场景已有改名结果时按原引用核证，工具未确认仍记录具体断点。 [更名入口与独立重开](../tests/runtime/page/design/native/design-page/data-space-design-page.graph-layout.test.ts)
- 本地还可核模型来源保存只续原捕获、定义明确未应用后撤销，以及字段别名保存后由独立实例消费。三项分别取证，实服部分仍须获准模型键、正式原次结果、场景及工具版本条件。 [原捕获与后到修改](../tests/runtime/page/design/native/model/data-space-model-source-edit.capture-recovery.test.ts) · [原定义保存确认](../tests/runtime/page/structured-config/design-clients.test.ts) · [字段别名持久化后的消费夹具](../tests/runtime/data-space/metadata/definition-recovery.test.ts)

## 三、本轮隔离复验与独立接续

| 交接 | 已复现的当前行为 | 验收应对照 |
| --- | --- | --- |
| 目录代次到设计目标 | 同一 Vue 目录实例切换到另一目录，新目录只有新空间，未再点击设计仍挂载旧目标弹窗。该对照证实宿主保留旧目标。 | 清除原调用目标和实例。切换后新选择只取当前目录正式行。切换、迟到结果和无业务视图分别验证。 [目录页面](../src/views/features/data-platform/data-set-management/ui/data-set-list-page.vue) · [挂载夹具](../tests/runtime/data-space/catalog.test.ts) |
| 原模型注册名到工作工具 | 原工具显式主场景 A 时，短键 `Orders@shared` 更名前可解析。更名后完整键的工具已改，原短键工具仍读取旧名。用新实例打开旧短键无视图，按新注册名可解析同一命名视图。已发布清单及 Plan 依赖另由实际来源核定。 | 同时验原工具主场景、短键及完整键、同名跨场景与无主场景。新实例按保存的实际规则查询，原发布依赖未获确认时停止。 [注册名更名夹具](../tests/runtime/page/design/native/model/references/data-space-model-rename.test.ts) · [规则改写](../src/platform-adapters/data-space/model-source/rename/model-rename-tools.ts) |
| 原元数据回执到 Plan 来源 | 原入参更新取得有效回执后，隔离存储立即恢复原值。实际回调根据读到的原空入参生成一次 Plan 并为 idle，随后提交入口才判原键回读值不符。 | 原次已确认、现态冲突、工作文件写入各自记录。确认回调带实际分项及来源代次，读回不同保留相应冲突，不将文件完成签为本次改动已被消费。 [输入参数保存与回读](../src/platform-adapters/data-space/input-parameters/input-parameter-session.ts) · [保存回调](../src/platform-adapters/data-space/view-design/design-session.ts) |
| 工作文件前像到实际上传 | 独立 Plan 在写前前像读取时改变，已能拦截。相同覆盖落在实际上传入口时，隔离 owner 仍覆写其他有效 Plan，写后精确字节与本次一致。当前适配用固定读取修订号，上传未传条件前像。 | 取正式文件版本或原值条件，复验初次创建、替换和独立写入冲突，分别保存原 元数据回执、实际派发和权威文件终态。已确认写入后的重读保持零写入。 [Plan 文件 owner](../src/platform-adapters/data-space/runtime-data-set-plan-file.ts) · [Plan 链路夹具](../tests/runtime/data-space/metadata/chain/data-space-chain.plan-follow-up.test.ts) |
| 工作 Plan 到新运行实例 | 同一 Plan 字节可按当前正式主键从 `orderId` 切到 `externalOrderId`，同字段类型漂移会拒绝装配。已发布场景另按其绑定证明裁决。 | 区分工作定义、当前正式模型和生效发布。逐项报告实际主键、字段，按新实例消费和独立原回执验收。 [跨版本冷开夹具](../tests/runtime/page-delivery/publication/lowcode-page-publication.test.ts) |
| 统计视图的定义到工作 Plan | v1 和 v2 各在独立修改视图函数且模型保持原值时生成相同 Plan。发布预检仍接受，编译后该视图的 `valueFunction` 变为空。无分组的隔离实例重新发起普通查询，有分组的普通输出在派发前拒绝。 | 对照原场景文件、候选 Plan 和独立新实例各自的分组、值函数及是否为只读统计。不能表达时在生成与发布前阻止不保真的候选，保留已保存定义与仍有效的发布。 [生成逻辑](../packages/spark-data/src/runtime-data-set-plan/builder.ts) · [编译逻辑](../packages/spark-data/src/runtime-data-set-plan/compiler.ts) · [工作和发布装配](../src/platform-adapters/data-space/runtime.ts) |
| 具名父子关系到工作 Plan | 原生配置保存 `children` 及 `parentResult`。工作 Plan v1 和 v2 都未携带两项，预检接受。独立重开后，原派生子视图发出一笔独立的实体表查询。 | 按固定根模型、正式子身份、命名父键及实际输入比对准备、保存、生成、重开。选择、清空或重读子视图时只消费原父结果。现有格式无法表达时，保留适用原生定义及当前指针，候选不进入正式发布。 [父子装配夹具](../tests/runtime/data-space/lowcode-runtime-scenario-loader.test.ts) · [独立预览](../tests/runtime/page/design/native/query-preview/data-space-parent-result-preview.test.ts) |

同表多视图的设计保存和新实例运行均核手动级联原过滤、选中键和候选完整性。复用 [01-01 公共级联反例](01-01-plan-appworks-functional-requirements-optimization-invocation-and-permissions.md#二查询代次与字段候选复验)，在对应页面实际绑定中另核选中结果消费。在第 04 包保留 WO-08、WO-10 的同模型树视图本地证据和 WO-11 的解绑预检证据。正式在服消费仍按 F 输入关闭。涉及首次工作文件写入、发布指针后移或原场景来源变化时，须分别确认来源版本与条件合同。 [设计会话](../src/platform-adapters/data-space/view-design/design-session.ts) · [工作和发布装配](../src/platform-adapters/data-space/runtime.ts) · [解绑回归](plan-bounded-delivery-course-correction.md#2026-12-09-解除模型绑定后的-plan-范围)

## 四、工作 Plan 保真的修订及验收

在实际设计器隔离对照中，以获准的 `Choices@default` 保留 `amount` 的统计值函数，再从原入口保存场景入参。正式元数据一次写入且精确回读通过，工作 Plan 另写一次并显示已完成。工作场景仍有该函数，独立读 Plan 编译时该字段的值函数为空。保留原字段和入参回执的同时，工作文件失败须单独报告和恢复。 [设计器保存夹具](../tests/runtime/data-space/metadata/chain/data-space-chain.plan-follow-up.test.ts)

| 来源合同 | 对照与修订边界 |
| --- | --- |
| 视图级值函数、父子查询及显式输出 | 模型读取、命名视图和投影分别对账。候选比对实际字段身份、别名、排序与聚合配置。v1、v2 去掉某视图的全部字段记录后，独立装配由仅请求 `id` 变为请求模型默认的 `id` 和另一个已登记字段。这个对照证明请求变化，服务授权和实际可见字段仍需按本次查询取证。新生成及新发布复用 `assertRuntimeDataSetPlanViewDefaults`，已有合法普通 Plan 依原读取合同。 |
| 直传与映射 | 正式接口在原生直传下保留 `customer_id` 并读到结果。两种 Plan 文件格式重开均缺直传模式，只给相同实际入参时在派发前拒绝，明确给映射所需的上游键才按映射派发。格式升级未定时拒绝新候选丢失所需模式。对象和空值仍依原入参合同。 |
| 可选标量与自动筛选 | 两条等值级联中，原生只省略带 `omitEmpty` 的空标量，保留部门及常驻范围，子视图完成一次查询。由工作定义生成的 Plan 将该空值编成空结果，子视图零派发。非空对照两边均完成查询。候选若沿既有 Plan 空值策略表达省略，须按原生含义和读端实际行为逐项验证，空多选仍保留空结果。无级联的独立 Plan v1 在标准筛选器无覆盖时变为手动，应用条件后保留原行，显式查询才更新。 |
| 局部装配 | 局部预览只裁掉与本次声明无关的表。若声明选择具名子视图，保留其具名父视图、完整父子路径、兄弟与后代，以及所需级联和查找。父查询的子字段源自正式子模型，派生子视图保持规范投影，并从当前父结果读取。后续扩格式时，派生视图编译须走独立分支，避免附加普通查询的 `outputType`、`allPages` 或独立查询选项。 |

### 可选标量在现有 Plan 格式中的等价对照

原生声明明确指定可省略的来源字段、正式类型为标量且使用显式等值时，可编码到 v1/v2 已有的 `emptyValueMode: 'omit'`。复用现有解析和编译，核原生和独立 Plan 的实际过滤、返回行与派发数。空串及 null 只省略本条，另一必需项和常驻范围保留。0、false 与非空字符串继续作为实际条件。空多选、JSON 数组和缺省操作符的未证语义须分别对照，本批可选标量策略不得扩展到这些形态。当前行缺失、父查询未就绪或字段不可读仍阻止请求。原生空多选与旧 Plan 的零派发可以相同，显式读取状态要另验。对已存的候选，按正式父子模型及命名视图、字段、操作符和空值策略比对实际语义，合成依赖 ID 或摘要不证明等价。 [原生可选条件](../packages/spark-data/src/tests/query-input-cascade.test.ts) · [空值策略及反例](../packages/spark-data/src/tests/runtime-data-set-plan.test.ts)

获准修订首先在公共 Plan 边界收紧生成和正式新发布的同一校验。现有格式可等价表达的语义用实际独立运行证明。缺相应表示时保留原生定义并停止新工作 Plan 或新发布。已确认元数据、独立工作文件及发布指针分别结算。格式扩展涉及正式读端和生成声明，按另行获准范围推进。 [Plan 包夹具](../packages/spark-data/src/tests/runtime-data-set-plan.test.ts) · [来源入参的实际查询](../tests/runtime/data-space/formal-owner/data-space-source-input.test.ts) · [标准筛选器](../tests/ui/renderer/data-table/renderer-table-filter.test.ts) · [正式子结果字段](../tests/runtime/data-space/formal-owner/results/data-space-join-query.test.ts)

## 场景原文采用与多视图草稿

命名视图编辑器可同时授权视图定义和表绑定，模型更名恢复则按原命令视图集合。使用正式场景资源和工作区隔离适配器，按当前 `dataSpaceId` 验工作区原文、远端版本与两张定义表。现行采用在清理前核一次集合，首视图同步事件改出的表绑定草稿会被后续清理丢弃，工作区仍加载远端原文。适用修订保留远端版本与原工作区缓存的对账，逐视图核目标、签名和是否仍可采用。首次清理后发生变化时，阻止替换本地原文，保留后到草稿，报告实际完成的先前处置。合法确认后核缓存采用及独立重读，文件存储零写。单视图的级联、关系、布局和适用模型操作保留各自范围。 [来源采用实现](../packages/spark-data/src/query/data-view-source.ts) · [正式场景资源隔离夹具](../tests/runtime/data-space/view-design/scenario-definition-resource.test.ts) · [命名视图入口](../src/views/features/data-platform/data-set-management/design/views/DataSpaceViewEditor.vue) · [模型更名恢复](../src/platform-adapters/data-space/model-source/rename/model-rename-session.ts) · [AT-07 分项](../docs/architecture/appworks-functional-requirements.md#at-07-原批次与当前结果采用分项)

## 正式配置换版、查询语义与更名接续

| 已复验的当前行为 | 后续验收与候选边界 |
| --- | --- |
| 原入参保存获得回执后，远端正式场景给 `OrderTable@default` 增加西区范围。无论替换发生在 Plan 生成前，还是发生在 Plan 写前像读取期间，现行都可用缓存的旧原文写一次 Plan 并显示完成。独立原生新实例发出西区条件、结果为空；独立旧 Plan 发出无附加过滤的查询，读到原示例订单。 | 元数据回执与正式场景来源分别保留。通过原定义文件 DataView 在生成前及实际文件写入准备结束后重核已保存原文。两种变化在内存候选中均阻止 Plan 写入，原入参确认且重核零次新增元数据提交。最后一次核验与落盘之间需要正式版本条件；两个来源的并发合同分别取证，冲突后沿原来源重读和显式接续。 |
| `queryConfig.distinct:true` 使原生正式请求带 `DISTINCT:true`。v1、v2 的生成和发布预检均放行，Plan 摘要与缺省相同，独立重开请求变为 `DISTINCT:false`。 | 新 Plan 无字段表达时，候选在生成和发布预检拒绝显式启用。显式关闭和缺省保持旧口径，原生及已生效旧 Plan 各按自己的读取方式复验。需要扩格式时，正式读端和写端共同验证。 |
| 两个不同的模型都以 `default` 向订单的 `default` 供给过滤。两个 Plan 格式的编译级联标识相同，工作候选通过预检后新实例却拒绝装配。顶层静态资源关系 OR 也会生成并通过预检，随后编译被误判成动态依赖。 | 内存候选按完整模型和命名视图对生成标识去歧义。两种格式冷开都保留双父条件，换一端时另一端继续生效，清空必要选择时零新请求。另分别验静态 OR 可编译、动态取值依赖仍受正式限制。旧文件字节可保持原样，读端修复后按原指针和当前权限复验。 |
| 正式更名会改工作表主绑定，同时可漏改筛选字段目录的完整键，新实例无法解析这一配置。有效发布中的按钮结果视图若只通过 `resultDataViewKey` 引用旧模型，当前预检放行数据库更名且原发布文件保持旧值。原生辅助筛选的 `sourceViewKey` 也可在场景写入后保持旧名，新实例只有触发辅助文本筛选时才报缺来源。 | 内存候选仅针对两项工作规则消费者与原发布预检作对照。正式方案复用类型感知的规则绑定遍历并保留属性路径与原值，覆盖当前工作工具、生效清单实际场景与固定 Plan 的模型依赖。对场景查询图、派生子模型及辅助查找也核运行真实消费者。只改作用域、模型与原引用一致的结构化配置；旧版本无法继续消费时须在元数据派发前明确停点。 |

[Plan 生成与预检](../packages/spark-data/src/runtime-data-set-plan/builder.ts) · [独立 Plan 编译](../packages/spark-data/src/runtime-data-set-plan/compiler.ts) · [正式去重请求夹具](../tests/runtime/data-space/formal-owner/runtime-api.test.ts) · [生效清单的原读取](../src/platform-adapters/page-delivery/runtime-read.ts) · [组件规则绑定遍历](../packages/spark-data/src/node-tree/spark-node-tree-visit-bindings.ts)

### 同版元数据、正式字段与手动查询

以下为隔离对照。原生、工作 Plan 和正式发布按各自入口及适用证据独立验收。

| 断点 | 当前隔离证据 | 修订及恢复边界 |
| --- | --- | --- |
| 模型及字段读取的版本 | 原入参完成一次元数据提交后，模型读取已返回东区过滤，下一次字段读取前模拟正式来源换为西区及新别名。现行一次 Plan 写入报告完成。经独立文件 DataView 读取、解析的文件含东区过滤和新别名。返回值证明混入两次源状态，独立业务实例采用哪一版过滤还须核实际正式模型绑定。 | 用服务认可的正式修订、同版查询或等价来源证明关联适用模型、字段和关系。读取顺序变化及派发前变化均按实际条件结算。声称同版须盖住实际生成及提交的窗口。缺证明的候选停止，已确认入参保留，原元数据零重发。 [生成前逐表刷新](../src/platform-adapters/data-space/runtime-data-set-plan-file.ts#L348) · [正式装配](../src/platform-adapters/data-space/assembler.ts#L289) · [原受理及后续夹具](../tests/runtime/data-space/metadata/chain/data-space-chain.plan-follow-up.test.ts) |
| 具名投影的正式字段 | 原投影明确为 F-B。字段 F-A 的物理名与 F-B 的正式别名同为 `rawCode`。v1/v2 生成及预检均通过。F-A 先返回时，编译投影 ID 取 F-A；F-B 先返回时取 F-B。使用按正式 ID 判主键的编译选项时，投影主键标志也随之变动。 | 优先核原正式字段 ID 与其有效名称，按实际字段归属、别名和执行主键验证。用顺序切换、旧 ID 失配、同名异 ID 和精确一致四组对照。投影和主键证据先入档，实际请求字段、结果范围和业务动作另由获准读端验证。 [生成字段匹配](../packages/spark-data/src/runtime-data-set-plan/builder.ts#L289) · [读端投影](../packages/spark-data/src/runtime-data-set-plan/compiler.ts#L135) · [Plan 生成及运行夹具](../packages/spark-data/src/tests/runtime-data-set-plan.test.ts) |
| 子视图显式手动查询 | 原生子视图声明 `queryConfig.autoQuery:false`。第一次父查询及换父均无子视图自动派发，换父使旧结果失效，显式查询按新父过滤。v1/v2 可生成并通过预检，摘要与缺省配置相同，独立重开均在父读取和换父时向隔离 owner 自动派发。 | 分开核子视图的手动查询与级联记录自己的触发设置。候选应保留本次触发策略，缺表达时新工作文件及首次发布分别停止。已有原生和留存 Plan 按原方式读取；获准新候选需证明换父后零自动派发、原结果失效和手动查询按实际新条件。 [Plan 选项](../packages/spark-data/src/runtime-data-set-plan/builder.ts#L410) · [触发判断](../packages/spark-data/src/strategies/cascade/cascade-delegate.ts#L62) · [具名父子夹具](../packages/spark-data/src/tests/runtime-data-set-plan.test.ts) |
