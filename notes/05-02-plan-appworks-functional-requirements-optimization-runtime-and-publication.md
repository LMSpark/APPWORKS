状态：draft

# 既有取证 05-02 · 从工作内容到正式运行

既有专项执行和取证资料。现行承接工作包为 [W-09](../docs/architecture/appworks-project-planning/plan-tree/04-definition-delivery/04-02-page-release.md#w-09)、[W-07](../docs/architecture/appworks-project-planning/plan-tree/03-application-design/03-03-ai-adoption.md#w-07)、[W-14](../docs/architecture/appworks-project-planning/plan-tree/06-runtime/06-01-page-runtime.md#w-14)、[W-15](../docs/architecture/appworks-project-planning/plan-tree/06-runtime/06-02-original-operation.md#w-15)。

对应工作包、验收用例和供证入口见[既有任务及取证索引](../docs/architecture/appworks-project-planning/legacy-acceptance-crosswalk.md) · [需求说明书](../docs/architecture/appworks-functional-requirements.md)

## 二、从工作内容到正式运行

分别核本次独立运行实例、发布清单、正式指针与原调用恢复。 [本次运行实例](../packages/spark-project-model/src/tests/page-runtime.test.ts) · [清单与发布指针原调用恢复](../tests/app/services/project/page-tool-publication.test.ts)

| 追踪 | 交付链的修订点 | 正反验收 |
| --- | --- | --- |
| FR-20-01、FR-C01、AT-06、AT-17 | 工具三文件与共享场景分开。以相同工具在两个获准节点各开独立实例，对照主附场景、绑定键、局部状态、脚本、样式和事件。原生系统页由宿主提供 `PageRuntime`。 | 正式装配前拒绝未声明、错误及重名绑定。原生页按自身场景和生命周期运行。关闭后原租户/应用、实例和查询代次的异步结果作废。 |
| FR-20-02、DX-06、AT-17 | 区分工作裸名文件、正式编号快照与发布指针。捕获当前域、节点、工具、主附场景、调用输入和完整候选。逐文件确认字节与摘要，验证清单后才推进 `rule/script/style/manifest` 四段指针。正式新实例按新指针读整组证明。 | 工作文件丢回执只查原 DataView，归档未知按原文件及编号查当前字节，并核原请求的权威结果，指针未知核原指针提交。新指针未确认时只按原提交核验。原指针尚在时还须验证现用来源可读取，尤其是仍引用工作 Plan 的 v2 清单。冲突时核原指针、预检工作版本及实际读回；不重派原未知写入。 |
| FR-20-03、NFR-03、DX-06、AT-17 | 下表区分发布清单和 Dataset Plan 文件版本。固定场景或 Plan 来自获准发布来源，装配仍核当前正式模型和当次权限。 | 两个发布版本分别冷开，验证 v2 工作文件被修改、新版模型范围变化、缺文件或摘要冲突、指针非当前和撤权。正式模型证明失效时拒绝对应装配。初始化失败时禁止开放受控宿主动作。 |
| FR-20-04、DX-17、AT-17 | 重读已保存的 `design.json` 并编译，首发走原命令，已有 `definition.json` 沿文件 DataView 更新。新宿主按正式映射另读实际 Definition 并激活。人工草稿、获准自动交付、适用命令分别验收。 | 按[五、Agent 定义、交付与消费](#五agent-定义交付与消费)分别验证正式目录、原文件操作、请求的自动交付边界和独立消费。 |

| 发布清单 | 正式读取的场景来源 | 运行与留存 |
| --- | --- | --- |
| v1 | 随清单保存的固定 `pagedata.json` 原文及摘要 | 验留存版本原字节、原指针和实际装配 |
| v2 | 按文件名、SHA-256 和 Plan `contentHash` 读取正式工作 Plan。可选模型绑定证明按场景全有或全无 | 同指针下工作 Plan 变化或缺失即拒新装配。先找仍生效的同源使用者再安排工作文件更新 |
| v3 | 清单固定 Plan 原文和摘要，每个场景核 `modelBindingVersion:2` 及原蓝图调用证明 | 工作 Plan 改动或删除后仍按固定字节冷开。当前正式模型执行证明及权限须继续有效 |

Dataset Plan 自身格式版本独立记录。清单 v1 使用固定 `pagedata`，清单 v2 和 v3 各可承接 Plan 文件格式 v1 或 v2。Plan 文件格式 v2 由已登记场景资源决定；模型绑定证明的版本号独立。发布候选的主附场景须统一使用同类来源，只有部分场景有工作 Plan 时准备阶段失败。退役旧格式前验留存发布、实际读取端和布局样本。在途恢复按捕获的清单格式执行。 [发布清单源码](../src/platform-adapters/page-delivery/page-tool-publication.ts) · [页面运行](../packages/spark-project-model/src/page/runtime-page.ts) · [Agent 发布](../src/platform-adapters/resources/repository/agent-workflow/publication.ts) · [AI 页面交付](../src/services/page-design/page-design-inline-delivery.ts)

发布适用统计视图或派生子结果时，对照原生场景、候选 Plan 和独立新运行实例的实际查询。固定字节及匹配摘要仍可能保留已丢失值函数、查询图或父来源的候选。预检不能证明保真时保留原指针与有效发布，按原命名视图定位缺少的表达。 [05-01 工作 Plan 复验](05-01-plan-appworks-functional-requirements-optimization-data-space-design.md#三本轮隔离复验与独立接续)

### 新候选的来源证明和发布停止点

真实发布工作台中，在两份 Plan 都存在时，正式工作定义含聚合值函数或父子查询仍可被编译成缺该语义的候选。首个正式场景原文缺失也会跳过当期比较。三个隔离对照各归档四份编号快照、写入 manifest 工作文件并切换一次原节点指针。已读到明确空且解除绑定的原生工作定义则在首次装配前拒绝，零文件写入和零指针提交。

先把候选与同次读取的正式定义、模型范围和命名视图语义对账。主场景和每个附场景都通过原 `DataViewDefinition.previewSource()` 取正式工作原文，编辑器缓存只用于对账。当前登记没有支持新配置页仅凭 Plan 发布的来源合同。小程序等原生入口按本人的正式导航节点和正式模型获准读取工作 Plan，适用范围限该原生入口。明确保存的合法空场景可以继续核验。缺文件、无权、读取失败或仅有本地合成空文档都在首次归档前拦截。

| 本地隔离对照 | 修订出口 |
| --- | --- |
| 首次生成或归档 | 内存原型拒绝统计值函数、父子查询、明确解绑或缺正式工作原文的新候选。合法候选仍可完成四份编号快照和一次指针切换。设计器先保留已确认元数据，无法表达时工作 Plan 零写。 |
| 主附场景与缓存 | 缺附场景或只有本地缓存时均在首次新写前拦截，实际保存的合法空定义可正常发布。实际原生发布可沿已有 `pagedata` 来源。 |
| 候选字段与源变动 | 现有命名视图字段输出缺失、增加或替换均可在首写前拦截。比较须按正式模型、真实输出名、投影和顺序，别名和输出标志用实际请求核实。较晚发生失配时保留已归档编号，禁止正式指针切换。 |
| 原回执与旧版 | 原快照、原工作 manifest 和指针沿各自路径取原次证据。正式编号读回另证当前文件。旧指针按原版来源冷开，仍被清单 v2 使用的工作字节要保护到迁移完成。 |

页面工具和共享场景的普通保存仍进入各自原 owner。可选 AI 保存端口只保存工作文件及原场景定义，当前界面留草稿供人工确认。Agent Definition 首发、更新及单文件编号归档各保留自己的写入和回读，实际生成工作 Plan 或提交配置页新发布时，才走对应的保真校验。 [AI 工作文件夹具](../tests/app/services/page-design-inline-delivery.test.ts) · [工具编号归档夹具](../tests/app/dev/file-versions/dev-file-editor-versions.test.ts) · [Agent 原入口夹具](../tests/ui/views/workflow-designs.test.ts) [发布工作台夹具](../tests/app/dev/use-dev-state-page-data-history.publication.test.ts) · [派发边界](../tests/runtime/page-delivery/publication/publication-snapshot-dispatch.test.ts) · [工作 Plan 保真复验](05-01-plan-appworks-functional-requirements-optimization-data-space-design.md#四工作-plan-保真的修订及验收)

### 待排定的本地修订范围

| 原工作包与条件 | 可改范围及可检验出口 | 预算 |
| --- | --- | --- |
| 第 04、20 包，DX-06、AT-06、AT-17，待排工作令 | 共用 Plan 生成预检和页面新发布的正式工作来源对账。阻断丢值函数、查询图、父结果、来源入参及具名字段的候选。主附原文任一缺失时在首写前停止。合法原生定义、兼容 Plan、已确认原回执及旧发布仍按各自入口验证。回归记录原元数据回执、工作文件、编号快照、manifest 和正式指针各自产生的次数及结果。 | 建议一批，跨空间生成和正式发布成组验收。 |
| 第 04、20 包，空值级联的等价表达，待排工作令 | 使用现有 Plan v1、v2 的空值表达核可省略等值标量，严格确认正式字段及操作符。新候选同时核已有 Plan 的同源等价，保留另一个父条件、常驻范围和选中键。需要改格式的查询触发或其他行为另按实际读端、使用者和获准范围确认。 | 建议在公共保真检查稳定后排一批。 |

这里登记拟排范围，实施状态及任何服务授权沿唯一实施台账。说明书要求的正式部署、写入条件、当前权限和原指针消费仍按 F-1 取证。

## 三、外部前置和交付边界

| 依赖 | 责任方应交付 | 复验和停止点 |
| --- | --- | --- |
| A、G-20、AT-01、AT-05、AT-12、AT-17 的适用入口 | 发布方明确生效站点与在服构建的对应关系，提供该版入口产物、ClassModel 清单、获准测试者和原应用直链。构建与台账交付基线不同时先取对应版本依据。 | 若发布方确认在服构建对应 `607523774`，先按[台账 A 阶段](data-space-retirement-ledger.md#appworks-formal-acceptance-resume)核入口 HTML、入口 JS 和 ClassModel manifest 三项指纹。确认相对地址解析，核对在服入口及被验路径实际加载的预加载和动态文件。有完整包时复算整包。按已保存蓝图对账本人业务首页、菜单和原直链的项目、节点、完整目标与主场景。纯导航页的首笔业务查询在获准下游核验。 [产物复核](07-04-plan-appworks-functional-requirements-optimization-blocked-evidence-recovery.md#二先运行本地产物对照) 版本和入口不能对应时停在部署基线。AT-12 再按[渠道计划](04-04-plan-appworks-functional-requirements-optimization-service-channels.md)核原节点与各正式场景。 |
| F、DX-06、AT-06、AT-17 | 发布与数据空间责任方提供获准非标书直链、原四段指针、留存格式、在服清单及 Plan 读取端、正式模型和条件提交合同。 | 优先从 AI 工单或其他合格非标书直链冷开，核原指针、版本、主场景和权限。升级覆盖清单和 Plan 两个读端门槛。仍生效的 v2 工作引用按下节处置。条件提交和新实例消费另外核验。 |
| DX-17、DX-18、AT-05、AT-17 | 蓝图与服务责任方分别提供正式附件绑定、原任务键及产物映射，Agent 责任方提供正式 Definition 和适用命令合同 | 缺产物映射时只记受理或合同缺口。缺命令 owner 时停止相应正式动作；页面工具/场景保存分别保留已得回执。 [附件替换、导出派发与断线续查](02-03-plan-appworks-functional-requirements-optimization-blueprint-and-documents.md#7-附件替换导出派发与断线续查) |

## 四、旧发布与工作 Plan 的升级接续

1. **先核在服读取能力。** 发布方按实际部署标识核发布清单 v3 的固定原文读取，以及独立 Plan 格式 v2 的解析和布局资源装配。留存 `607523774` 的源码提交包含 `bdaf4dd8b` 与 `c8cafc2ee`，对应两个读取门槛。旧读端用真实留存样本复验其原有支持范围，新读端分别冷开旧格式和适用新格式。读取端升级及新写入启用按正式部署记录对账。 [留存升级核对](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-02.md#aw05-plan-view-control-roundtrip-20261128)
2. **先保护仍生效的工作引用，再改变工作文件。** 在获准迁移范围内，由发布方按正式节点和生效指针给出仍消费同一工作 Plan 的 v2 入口集合。先按各自原指针、文件名、摘要及正式模型核仍可读取的原字节。经批准的过渡可用各入口仍匹配的旧字节生成 v3 候选，依原指针条件发布并独立冷开。正式服务提供可核验的不可变来源时，也可按相应合同逐项验收。处理完成前保留该工作 Plan 的有效来源。旧字节已无法核实的实例保持待核。对照同一工作 Plan 的两个已发布节点，原指针未变时单独改写该文件，旧 v2 新实例应因摘要冲突停止装配，固定 v3 则仍用发布原文并再核正式模型许可。 [运行读取](../src/platform-adapters/data-space/runtime.ts) · [工作文件变更及固定原件冷开](../tests/runtime/page-delivery/publication/lowcode-page-publication.test.ts)
3. **按有效指针复验每次装配。** 旧与新分别在各自有效指针下使用获准入口。正式运行从当前已保存蓝图读取该节点指针。切换后，旧编号文件可按原发布证明审计，普通直链随当前指针。旧多场景清单没有 `call` 时，还须满足原蓝图主场景与场景次序匹配、旧规则确实要求主场景。在三个版本用例中加入主附场景反转、附场景工作 Plan 缺失、原指针在装配过程中改变。分别核缺清单指针时零清单读取、清单缺件时零工具读取、证明失效时零业务查询。 [正式导航回执](../src/platform-adapters/application-access/lowcode-navigation.ts) · [运行代次复验](../tests/runtime/page/runtime/page-runtime-publication-generation.test.ts)
4. **区分发布发生时间和当前生效状态。** 原指针提交明确冲突时保留已归档字节并核当前指针。A 与 B 分别持同一基线交错提交时，按原回执确认 A 是否发生；第三实例按当次生效指针冷开 B 的话，单独登记 A 被替代。服务仍须以正式旧指针及所读各工作来源版本作条件裁决。原提交未知时只核原请求。 [并发与原回执](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-02.md#publication-pointer-concurrency-20261125) · [原工作台发布对照](../tests/app/dev/use-dev-state-page-data-history.publication.test.ts)

独立 Plan v2 当前只在 `workflowEditor` 场景登记 `WorkflowLayout` 和 `WorkflowExecution`。固定 Plan 证明这两项资源声明及适用命名视图，布局内容按原 `workflowId` 由 `WorkflowLayout@default` 另读 `SysForm/<workflowId>.json`。布局原键、可读内容及适用文件权限单列。冷开和只读布局验收记录 `WorkflowExecution` 零派发。正式执行另验已获准的命令、原入参和下游。 [布局 owner](../src/platform-adapters/resources/structured-config/workflow-definition/layout/layout-resource.ts) · [布局资源回归](../tests/runtime/page/structured-config/workflow/graph-layout/workflow-layout-resource.test.ts) · [原执行命令](../tests/runtime/page/structured-config/workflow/trigger/workflow-execution-runtime.test.ts)


**AT-05 的独立页面冷开。** 已开页可将等价长短格式识别为同一发布。正在装配时须复核捕获的原指针，指针文本在读文件期间变化会停止本次，允许独立重开按稳定值取证。同一清单文件版本及不同文件字节的本地冲突可跨闭页和切应用保留，正式不可变性另由在服发布证明支持。对照既有页面正式撤下、新指针证明不全以及新指针成功。对照在获得正式撤下结论后拒绝旧实例新读写并保留未保存编辑。个人正式许可恢复后用新实例冷开。四文件和场景装齐后还须核实际绑定及首笔当次查询。 [发布通知对照](../tests/runtime/page-delivery/publication/project-publication-notices.test.ts) · [原指针复核](../tests/runtime/page-delivery/publication/lowcode-page-publication.test.ts) · [AT-05 分项](../docs/architecture/appworks-functional-requirements.md#at-05-应用创建蓝图运行与文档分项)

**旧发布的静态入参。** 有 `call` 时核正式项目、节点、主场景及完整目标摘要。隔离使用无 `call` 的 v1 和 v2 清单，保留四段 `VersionId` 和全部原字节，只改同一授权节点的 `scenarioInputs`，两个独立实例各消费本次 A／B 入参。带 `call` 的 v1 对照只接受原 A，改 B 时拒绝且零场景装配。由发布方给留存蓝图、发布时点和原调用证明，旧清单的当前可读与原入参可复现分别签收。 [正式调用证明](../src/platform-adapters/application-access/lowcode-navigation.ts#L173) · [调用入参装配](../packages/spark-project-model/src/page/runtime-page.ts#L279) · [页面发布与调用分项](../docs/architecture/appworks-functional-requirements.md#at-17-页面发布与调用分项)

### 留存发布与原生伴随页的来源证据

| 证据交接 | 隔离复验 | 正式恢复出口 |
| --- | --- | --- |
| 原指针和原字节到正式模型 | 四路保留各自原发布字节、指针、模型 ID、注册名及字段，同一正式模型只改变当前物理来源。v1 固定场景与无模型摘要的 v2 均装配当前来源。带绑定摘要的 v2 和固定 Plan 的 v3 拒绝相同换源。该组核实际 DataTable 的资源定位，业务查询为零。 [四路复验所在夹具](../tests/runtime/page-delivery/publication/lowcode-page-publication.test.ts) · [正式来源装配](../src/platform-adapters/data-space/runtime.ts#L500) | 发布方给原时点绑定、已批准换源时的原目标与新目标及切换记录。缺模型摘要的旧样本可先签原指针、原字节和当前获准装配范围。历史来源保真以原发布记录或经授权的正式迁移映射核验。 |
| 固定 v3 Plan 到实际分组 | 同一固定 Plan 和模型绑定证明 v2。隔离元数据保留 `Group:null`，另使小写 `group` 声明分组。摘要计算优先取大写键，查询在大写为空时采用小写值。重新捕获仍同摘要，原指针可重开，同一 DataView 的实际请求增加分组项、采用统计结果并失去实体行键。 [模型摘要](../src/platform-adapters/data-space/runtime.ts#L345) · [查询分组](../packages/spark-data/src/query/formal-owner/request/runtime-api.ts#L469) | 明确正式服务在同一字段两种名、空值及冲突值下的合同。摘要和执行共用相同解释，受影响的规则回归以首次实际查询的分组、行键和写能力取证。按旧版支持的解释验证留存兼容。 |
| 固定 Plan 与直接父注册名 | 在普通两模型 Plan 中保留正式 `DbId`、源、字段和清单，只改子模型 `PId`。模型摘要未变，新实例仍可装配。另在本地给该实例的命名视图设置显式查询图，再由查询 owner 校验，父注册名冲突被拒绝，业务请求为零。此对照分别证明摘要边界和查询图守卫，显式图未由该 Plan 生成器发布。 [正式直接父模型校验](../packages/spark-data/src/query/formal-owner/query/query-graph.ts#L90) · [Plan 生成约束](../packages/spark-data/src/runtime-data-set-plan/builder.ts#L338) | 用正式支持显式图的入口对账直接父注册名、子路径、正式关联和适用模型，再验证下游装配拒绝与业务零派发。发布摘要覆盖范围和运行守卫各自取证，原生支持的查询图不能作为固定 Plan 已能保真发布的结论。 |
| 原生伴随页导航到场景装配 | 路由挂载用同一获准宿主进入独立登记的伴随主场景及显式伙伴。两场景的实际加载参数均无配置页的发布证明。不同登记主场景仍拒绝。当前原生入口依自己的正式登记与来源装配，隔离路由用模型读端替身。 [原生装配](../src/views/features/shared/runtime/use-feature-page-runtime.ts#L156) · [导航与场景夹具](../tests/runtime/auth-nav/navigation/dynamic-router-platform-pages.test.ts#L837) | 各自记录原生主附场景、登记版本、实际正式模型及个人查询。配置页的固定发布需从其获准节点按四段指针另验。原生工作 Plan 的启用及在服消费只按其适用登记签收。 |

## 五、Agent 定义、交付与消费

对应 [AT-17 Agent 定义与交付分项](../docs/architecture/appworks-functional-requirements.md#at-17-agent-定义与交付分项)。应用的正式文件目录键、设计稿内部 ID 与版本、Definition 内部工作流 ID 各自留证。原第 20 包覆盖首稿、配置、首次发布或更新、运行和整目录删除保护。同目录的 `definition.json` 读取核当前字节及修订。首发或更新以原请求、权威回执及独立按原文件键回读结算。四文件的 `VersionId` 在页面工具发布链核验。实际宿主在新请求中另读 Definition 并激活。 [发布入口](../src/views/app/WorkflowDesigns.vue#L909) · [Definition 读取](../src/services/workflow-designs.ts#L178) · [宿主激活](../packages/spark-ai/src/agent/workflow/agent-workflow-runtime.ts#L157) · [原工作包验收](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-10.md#appworks-20-package-acceptance)

| 复验项 | 当前证据 | 接续条件与正反对照 |
| --- | --- | --- |
| E2 内置入口冷读 | 页面设计、项目策划以两个固定带点标识发起 Definition 读取，当前正式文件路径规则拒绝这些目录参数。2026-11-25 留存的两个应用四次查询均停在目录 `1003`，Definition 正文和 Agent 实际执行均无请求。 | 由发布、平台文件和工作流责任方提供在服构建、获准执行域、正式目录键与内置流程的映射、预期发布版本及授权入口。先独立冷开页面设计和项目策划，记录各自文件读回和实际绑定。禁止猜测目录别名。 [固定引用](../src/services/ai/agent-workflow-bindings.ts#L45) · [正式路径规则](../src/platform-adapters/resources/repository/agent-workflow/agent-workflow-file-resource.ts#L67) · [留存实服](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-01.md#2026-11-25-第-20-包发布实例与-agent-工作流正式读取) |
| E3 首稿创建及重开 | 原创建命令在目标 `design.json` 和 `definition.json` 各自精确 404 后只写设计稿，精确读取返回业务 1003、拒绝或异常均不写。在内存对照中原上传未创建文件，另一次形成同字节后，本地核验标为已创建，原上传只派发一次。 | 用独立获准样本核原目录身份、双文件精确读取、服务条件创建和原请求结果。已存在任一文件、并发创建、同字节外部形成以及目录读取失败分别验。按原键独立重开实际首稿，后续 Definition 发布另取原请求与消费证据。 [首稿命令](../src/platform-adapters/resources/repository/agent-workflow/creation.ts#L53) · [创建夹具](../tests/runtime/agent-workflow/agent-workflow-creation.test.ts) |
| E3 整目录删除保护 | 原删除命令预读后依次删除 Definition 与设计稿，再核父目录。内存对照中两文件均缺但目录仍列出，原命令仍待核；原删除未生效后由另一请求移除两文件与目录，本地核验却标为已删除；预读后替换同名 Definition，当前无版本条件的删除取走了新修订。均无原次重发。 | 按获准原工作流核完整目录、适用引用、原文件修订和服务条件。分别核实际删除分项、原次终态、目录清单及独立宿主的后续读取。现态缺失只证明这次读取，复验目录残留、部分完成、同名改版和无关目录保留。已开宿主、历史版本与新请求按各自合同验。 [原删除命令](../src/platform-adapters/resources/repository/agent-workflow/deletion.ts#L80) · [删除夹具](../tests/runtime/agent-workflow/agent-workflow-deletion.test.ts) |
| E3 原设计、首发与更新 | 首发先确认原设计与目标文件，按 404 分流。当前首发路径的未知核验依赖本次实例和目标字节；隔离对照中，另一写入者写入相同字节也可使本地核验通过。 | 先只读取得设计、Definition 和正式文件版本。首发与更新各用获准样本，取得服务的条件创建、条件更新及原请求核验。分别复核并发创建、提交后替换、同字节独立写入和新实例仅能确认当前状态。原提交结论以原回执为据，未知只核原提交。 [首发命令](../src/platform-adapters/resources/repository/agent-workflow/publication.ts) · [首发回归](../tests/runtime/agent-workflow/agent-workflow-publication.test.ts) · [更新回归](../tests/ui/views/workflow-designs.test.ts) |
| E1 编译及 E2 获准读取 | 以正式目录读完整 Definition，当前读取器返回请求目录键，返回值的时间戳为空。目录相同可以读到结构合法且内部工作流 ID 不同的内容。编译的内部有效标记也可能通过不相等的设计 ID 与工作流 ID，或通过当前宿主不支持的设计 Schema 版本。实际宿主读取均拒绝这两类结构。 | 对齐编译、首发／更新和宿主校验。目录到内部标识、来源设计、文件修订、字节摘要及实际注册各由正式合同串接，验同目录另有有效文档、内部标识不对应及两种 Schema 情况。获准读取只签当前 Definition 的身份、字节及适用 Schema，编译只签该次工程对照。当次首发或更新另按 E3 核原请求和回执，独立宿主采用另取 E4。 [定义编译](../src/services/workflow-design-definition.ts#L46) · [宿主读取](../src/services/workflow-designs.ts#L178) · [运行校验](../packages/spark-ai/src/agent/workflow/agent-workflow-validation.ts#L128) · [读端夹具](../tests/app/services/workflow-designs.test.ts) |
| E3 工具与场景的自动交付 | 普通蓝图入口只留下人工草稿。可选自动交付省略文件名单时，运行后取全部当前脏工具文件，可能包含旧草稿。运行期间修改传入名单会改变交付范围。当前 runner 在 adapter 返回中断状态时也进入交付，普通模式保留草稿，可选自动模式的隔离对照出现实际文件提交。已有文件与场景批次各自校验派发时的范围。直接调用可选 runner 时，结束后未再调用传入的原请求守卫；隔离的普通保存回调仍接到文件。蓝图实际入口的文件回调另验租约，默认保留人工草稿。另一个隔离用例中，工具编辑设 `script:false`，显式交付名单仍可保存同名已有脚本草稿。 | 以同一工具的两个具名文件及目标场景定义行对照手动、显式名单和省略名单。核运行前的原范围、每份既有草稿的明确纳入、工具编辑许可与交付授权，以及停用或替换原请求。各保存回调实际派发前重核原工作区及租约。对照场景替换、复用同工具切换节点、取消和迟到结果，核零新增提交及已有回执的原请求归属。 [普通入口](../src/views/features/application/application-function-management/ui/blueprint-state/dev-state-ai-workflows.ts#L94) · [运行衔接](../src/services/page-design/page-design-ai-runner.ts#L147) · [交付回归](../tests/app/services/page-design-inline-delivery.test.ts) · [Runner 回归](../tests/app/services/page-design-ai-runner.test.ts) |
| E4 正式激活与业务消费 | 同别名、模块 ID 下，核心宿主的幂等注册会保留 A。隔离重新激活 B 后，复用宿主的只读 dryRun 仍输出 A 的既有文本；独立宿主输出 B。页面设计与项目策划默认新建宿主，项目策划编排接口另允许传入宿主。ClassModel 的 `dts-class-model` 引用解析到当前清单，实际产物版本另记。 [核心宿主注册](../packages/spark-ai/src/agent/business/host/ai-host.ts#L200) · [项目策划宿主](../src/services/project-planning/project-planning-ai-runner.ts#L95) · [核心宿主夹具](../packages/spark-ai/src/tests/workflow-host/agent-workflow-definition.test.ts) | 独立宿主记录真实装配、调用结果以及对应文件或场景的实际采用。有正式业务动作时，另核该动作的唯一命令 DataView、原请求和回执、原业务键及下游消费。缺 Definition 可先核对目录合同，文件写入和业务命令分别按授权安排。SmartBid 按 DX-BID-03 接续。 [宿主绑定](../src/services/ai/agent-workflow-bindings.ts) · [证据恢复](07-04-plan-appworks-functional-requirements-optimization-blocked-evidence-recovery.md#一有材料的分项先验) |

## 六、归档原回执、初始化与 Definition 更新

本节承接 AT-17 的页面发布及 Agent 分项。隔离用例挂载当前文件 owner、页面渲染器、声明式动作和工作流设计入口，使用内存文件与传输。修订出口由内存中替换实现复验。

| 分项 | 当前实现的隔离反例 | 修订出口与验收 |
| --- | --- | --- |
| 工具与场景归档回执 | 原归档请求丢回执且未形成文件。随后独立写入者用同编号、文件名和字节归档 `rule.json` 或 `pagedata.json`，原在途核验把它记成原提交已确认。客户端从版本列表取最大编号加一，节点锁限本地原节点，两个节点可引用同一工具。 | 将 `传输前退出`、`已发结果未知`、`原次已确认` 分别登记。已发未知只能由正式服务按原请求返回裁决和不可变文件版本。相同字节只作为当前文件证据，保留待核状态与原生效指针，原请求不重发。内存候选保留已有原回执、传输前可确认的正控，同时将仅能读到匹配字节的旧路径留待服务取证。另一节点复用工具、冷开仅有恢复记录及同字节并发以正式样本核验。 [归档续办](../src/platform-adapters/page-delivery/page-tool-publication.ts#L442) · [工具文件 owner](../src/platform-adapters/page-delivery/page-tool-file-dataview.ts#L308) · [归档夹具](../tests/runtime/page-delivery/publication/publication-snapshot-dispatch.test.ts) |
| 初始化与挂载事件 | 组件注入的命令执行器已有就绪守卫。挂载的字符串事件通过脚本 `$page.invokeHostCommand` 仍能在初始化等待期间及初始化失败后调用宿主命令。 | 在挂载事件入口要求本次实例就绪，核等待及失败时业务命令零调用，就绪后同动作一次。本次 `__init__` 的连接能力及已有 DataView 完成回调单独验证。 [就绪守卫与事件装配](../packages/spark-component/src/page/renderer/SparkPageRenderer.vue#L248) · [渲染器夹具](../tests/runtime/page/spark-page-renderer-binding.test.ts) |
| 受控动作结果与原调用 | `resultMethod` 继续等待期间原宿主许可失效，返回无守卫的普通行仍能替换结果 DataView、弹出结果并显示成功。 | 在异步方法返回后核原宿主证明、适用的返回证明、原路由输入和原结果 DataView。旧结果拒绝写入或提示成功，保留原结果行，原命令调用数仍为一。 [结果消费](../packages/spark-component/src/page/actions/action-executor.ts#L519) · [动作夹具](../tests/ui/component/zero-code-events.test.ts) |
| 已有 Definition 的人工更新 | 设计页的 Definition 对话框可保存结构无效的 JSON，也可保存结构合法但属于另一工作流的文档。前者由宿主读取器拒绝，后者使同目录读取器返回另一工作流的正文。 | 新写入沿原文件 DataView 校验当前宿主结构、已保存 `design.json` 的设计 ID／Schema 版本／类型、工作流 ID 及当次查询。等待后重核原文件编辑、目录和调用身份。无效输入零新写，保留待编辑草稿和可冷读的原文件。当前同工作流合法更新仍确认一次。正式更新另核文件版本前置条件与新宿主实际注册。 [人工更新入口](../src/views/app/WorkflowDesigns.vue#L867) · [宿主读取](../src/services/workflow-designs.ts#L178) · [设计页夹具](../tests/ui/views/workflow-designs.test.ts) |
| Definition 未知结果与恢复 | 文件更新已发生但回执丢失，独立写入者恢复旧字节后，原 owner 将当前等同基线判为原上传未应用，并删除待核意图。通用 DataView 仍待核，下次核验不再读取文件。 | 已发未知保留原捕获及继续核验能力。当前旧字节、当前提交字节和其他修订各记录当前状态，原次裁决取正式请求证据。仅核验原提交，保留草稿和一次传输。内存候选验证旧字节反例下仍能继续读回，当前提交字节确认方式的实服证据继续由文件责任方补齐。 [原 owner](../src/platform-adapters/resources/repository/agent-workflow/agent-workflow-file-resource.ts#L211) · [文件 owner 夹具](../tests/runtime/agent-workflow/agent-workflow-file-resource.test.ts) |

正式样本可以独立取现有已确认指针和独立实例的当前读取证据。归档补原请求键与正式版本的对应关系，Definition 补条件更新、原请求查询和当前文件版本。完成归档分项后才评估候选指针提交，完成指针分项后才按实际生效版本核初始化、个人权限及结果消费。 [AT-17 页面发布与调用](../docs/architecture/appworks-functional-requirements.md#at-17-页面发布与调用分项) · [AT-17 Agent 定义与交付](../docs/architecture/appworks-functional-requirements.md#at-17-agent-定义与交付分项) · [本地验证记录](07-02-plan-appworks-functional-requirements-optimization-regression-and-history.md#二十九归档原回执初始化及-definition-更新复验)

### 指针已确认但正式入口尚未接续

发布工作台在按原节点读回 `VersionId` 后先结束发布日志，再刷新运行菜单。隔离工作台对照中，菜单刷新被拒绝，原指针仍为已确认，待核写入入口已关闭；另开工作区可按原节点读回同一四段指针，新增归档和指针写入均为零。该夹具只覆盖指针和菜单错误交接。 [发布完成顺序](../src/views/features/application/application-function-management/ui/page-design/use-page-design.ts#L418) · [发布工作台夹具](../tests/app/dev/use-dev-state-page-data-history.publication.test.ts)

正式恢复先保留原发布回执、实际项目与节点、候选四段指针及其固定版本。菜单刷新失败只重试导航读取，并以获准身份从原节点独立冷开，按当前实际指针对账工具、清单、场景及首笔正式 DataView 查询。工作文件保存、归档与指针写入零新增派发。无权、清单缺失及装配失败分别停在对应入口。

原指针已有保存回执、首次节点回读未完成，且随后发现同一原节点已有不同指针时，按原回执保留原次确认，当前记录保留实际读值和观察时点。隔离对照在 A 已获回执且首次回读中断后切到 B。冷开两次均停在 `VersionId` 失配，界面显示「已确认发布引用：无」，未尝试新的归档或指针写入。该提示只反映本次发布流程未完成回读，不能将原保存回执改记为失败。当前工作台缺少在该分支结算原恢复记录的路径。 [冷开读取](../src/views/features/application/application-function-management/ui/page-design/use-page-design.ts#L465) · [回读后结算](../src/views/features/application/application-function-management/ui/page-design/use-page-design.ts#L418)

发布方提供 A 的原请求和适用的原版持久证据，以及同一项目、节点正式改指 B 的可核记录。只有 B 的获准现态时只签当次读取，原回执保留其已证范围，A 的持久效果及消费继续按原证据核验。正式对账后按原记录单独结算 A，从新实例按获准有效的 B 验当前消费。两条证据各按实际版本登记。后继读入、读取权限撤回或工作稿已变时，均不重写旧指针或重新归档旧稿。只具备读取许可时从获准原入口取证，未获写入许可时零写入。

已开页分别核撤下事实尚未观察、正式撤下已确认和独立新开。提示仅触发适用读取。发布与授权方明确当前指针失效的可观察时点及服务端当次访问裁决，后台或提示迟到的适用证据单列。 [已获撤下结论的夹具](../tests/runtime/page-delivery/publication/project-publication-notices.test.ts#L336)
