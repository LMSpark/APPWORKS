状态：draft

# 既有取证 02-03 · 应用主记录、蓝图与文档

既有专项执行和取证资料。现行承接工作包为 [W-08](../docs/architecture/appworks-project-planning/plan-tree/04-definition-delivery/04-01-application-release.md#w-08)、[W-05](../docs/architecture/appworks-project-planning/plan-tree/03-application-design/03-01-blueprint-nodes.md#w-05)、[W-15](../docs/architecture/appworks-project-planning/plan-tree/06-runtime/06-02-original-operation.md#w-15)、[W-17](../docs/architecture/appworks-project-planning/plan-tree/07-capabilities/07-01-foundation-capabilities.md#w-17)、[W-18](../docs/architecture/appworks-project-planning/plan-tree/07-capabilities/07-02-extended-capabilities.md#w-18)。

依据原工作包职责、当前源码与正式证据推进，对应工作包、用例和前置以父计划为索引。 [专题取证说明](02-plan-appworks-functional-requirements-optimization-governance-identity.md) · [既有任务及取证索引](../docs/architecture/appworks-project-planning/legacy-acceptance-crosswalk.md) · [需求说明书](../docs/architecture/appworks-functional-requirements.md)

## 3. 应用主记录、蓝图与文档

| 要求与追踪 | 源码证据和业务入口 | 拟改文字或边界 |
| --- | --- | --- |
| FR-02-01 · DX-04/01/02/05 · AT-05 · G-05/06/07 | 原企业应用管理经 `Base_AppSystemList@form` 保存。新增 ID 由 `newApplicationId()` 分配，回执核唯一 `createdIdentities` 的 `submittedId` 与 `savedId` 同为原应用键。默认库、负责人、根导航各自有后续阶段，恢复状态仅在原弹窗中。 [应用登记](../config/pages/application/application-manager/pagedata.json) · [主记录回执](../src/views/features/application/application-manager/model/application-create-main.ts) · [从属动作](../src/views/features/application/application-manager/model/application-create-companion.ts) | 主记录确认后分项保存与读回默认库、负责人关系及根导航，后续失败保留已确认项。编辑应用单列本企业默认应用配置与回读。停用前核默认引用、状态和许可，删除另核蓝图子节点及相关删除阶段。单独录入创建许可与受托管理许可的验收输入。 |
| FR-02-02 · DX-04/06 · AT-05 · G-06（主记录上游） | 应用功能管理有原 Vue 入口；`ProjectBlueprint` 组合设计和会话，`BlueprintWorkspaceDataView` 围绕 `Base_NavigationInfo` 暂存保存。记录范围按 `projectId/SysId` 核实，节点原键为该次查询确认的 `rowid`，父子与排序随原约定。 [应用设计落点](../docs/architecture/code-map/02-application-design.md) · [蓝图 DataView](../src/platform-adapters/project/blueprint-workspace/blueprint-workspace-dataview.ts) · [蓝图节点读取](../src/platform-adapters/project/blueprint-node-read.ts) | 写明稳定候选键、回执正式 `nodeId`、`pageId`、`scenarioId` 和 `dataSpaceId` 的角色，保持隐藏节点、关联的原 URL 和宿主登记。改动后的应用设计重开和正式页面运行分别验；正式运行另核授权节点、发布指针、主场景和本次查询许可。 |
| FR-02-03 · DX-18 · AT-05 · G-17 | 需求短文归节点，项目 DOCX 上传当前明确拒绝，持久绑定和正式 Agent turn 仍缺附件承接。现行应用管理/蓝图工作台的旧导出适配只给 `submitted`，产物下载事件缺同一原任务定位。 [附件入口](../src/services/project-planning/project-planning-attachments.ts) · [旧导出适配](../src/platform-adapters/resources/application/project-blueprint-document.ts) · [合同与缺口](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-03.md#appworks-docx-contract-checkpoint) | G-17 同行分列「上传→项目附件归属→持久绑定→本次 Agent 消费」及「原项目/文档类型→受理→原任务终态→原文件」两个中断点。正文分别要求附件键及其所属项目、持久的项目附件绑定、Agent 独立读取许可，以及导出任务键、终态与适用下载权限。节点解绑与工具/文件的物理删除分开。 |

**验收步骤**

1. AT-05 仅受托管理 A 而无独立新增许可的经办人尝试创建 B，业务写入零派发。获准创建时先核回执两身份和唯一原应用读回，再分别核默认库、负责人关系、根节点的正式键与同一应用归属。对从属失败、部分确认、原回执未知、明确未应用及已确认后读回失败记录原状态。只能续核原项，已确认主记录和其他已确认分项的新增派发保持为零。G-06 用获准的从属阶段中断样本退出原会话，再以独立获准会话按原创建请求及正式键核主记录、各分项终态和首位维护人的个人许可。已确认主记录或分项零重发，结果未知的分项只查原次。普通重开与原创建续办分别取证。对照原编辑未落地而独立提交写出同键同值，记录默认结算及现有提示。应用新增的 `createdIdentities` 另核是否源于正式原回执。实际通用数据库 owner 的隔离对照已见另一提交创建同键同值后生成匹配身份映射，原请求并未应用。现态一致或客户端身份映射尚不足以放行依赖该原提交的默认库、负责人及根导航。 [应用恢复现状](../src/views/features/application/application-manager/model/application-manager-model.ts) · [01-02 原批次取证](01-02-plan-appworks-functional-requirements-optimization-save-and-recovery.md)
2. AT-05 用两个项目、两个共享一个工具的节点、隐藏伴随页及一条旧授权组织入口，依原查询核编辑、更换导航目标、排序、父子关系和解绑。错项目、错节点、修改到非应用目标等在派发前停住；保存后按项目和节点原键读回，再由新工作区实例确认树结构、引用、其他草稿和旧入口。正式运行采用单独证据，分别核发布、个人授权和场景。工具仅从目标节点解除，物理删除须核持久共享引用、正式回执及另一消费者。
3. AT-05 附件用获准源 DOCX 匹配原 `projectId`、类型、附件键与原文件证明，按原绑定重开再从实际 Agent 请求核同一附件的承接和授权。写前拒绝不合类型、错项目或无权；上传/绑定分步区分明确拒绝、上传已确认但绑定失败与结果未知。缺迁移或补偿合同时保留已确认结果及未核关联。导出以两笔同项目、同类型任务做乱序、重连与丢回执对照，分别记录派发和原回执，按服务原任务键重开查终态和文件键，另以无下载许可验证拒绝。缺键时只对受理或未知取证，后续不以最新文件、标题或重复导出推断。

导航宿主关系选择模型后，以原空间及获准正式模型结果核文本、值和父字段候选的实际来源。配置版和原入口消费的证明分别登记。 [字段候选的原键、完整性与复验](01-01-plan-appworks-functional-requirements-optimization-invocation-and-permissions.md#蓝图与-excel-的正式父键对照)

## 4. AT-05 关键失败对照与证据接续

| 对照 | 当前证据与应补的验收 |
| --- | --- |
| 创建回读中的业务字段 | 现有主记录按原键及名称、简称、说明、地址、租户确认。应用状态等不在该回读投影。导航根按原键、应用归属、父节点及标题等字段回读，类型、地址及可见性未纳入。四项隔离对照在正式读回前改变原行。应用状态、导航根地址及可见性被改时仍显示新增成功，应用简称或导航根名称不符时则停止确认。回执与现态按原次分开记录，再用正式导航和应用入口确认实际读取及可用性。 [主记录回读](../src/views/features/application/application-manager/model/application-create-main.ts#L36) · [导航根及默认库回读](../src/views/features/application/application-manager/model/application-create-companion.ts#L8) · [应用管理夹具](../tests/runtime/application/application-manager/application-manager-page.test.ts) |
| 普通重开与原创建续办 | 现有普通编辑查询主记录、默认库及负责人，许可满足时可暂存新的负责人关系。该入口未读取导航根或原创建请求。先取同一应用的普通重开证据，再按正式原操作及分项键核原终态、恢复范围和首位维护人。还须复验保存当次负责人正式身份与旧关系原人员的映射。 [普通编辑入口](../src/views/features/application/application-manager/model/application-manager-model.ts#L229) |
| 默认落点与手工冷开 | 个人入口明确不可用时允许自动落点按获准候选继续。四段指针在而清单读取、场景装配或运行绑定失败时保留原错误，按默认登录路径回到目录。手工原直链单列。正式撤下时核旧实例新读写和本地未保存编辑，成功装配须看实际 DataView。 [默认落点证据](../tests/runtime/auth-nav/navigation/project-navigation-guard.test.ts) · [发布续验](05-02-plan-appworks-functional-requirements-optimization-runtime-and-publication.md#四旧发布与工作-plan-的升级接续) |
| 项目附件、系统提示与正式 turn | 导入组件没有正式页面挂载。文件名后缀检查后，上传和绑定分别显式拒绝。现有本地非空引用可进入系统提示，正式 turn 的请求只发送 Agent、会话和用户消息，未带项目附件关联。用旧引用、同名异项目、切换后迟到结果及同 turn 接纳作为对照。正式绑定从独立实例按原项目及附件键重开。 [旧导入证据](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-03.md#appworks-docx-contract-checkpoint) · [正式桥接](../src/services/ai/ai-turn-bridge.ts#L84) |
| 原导出任务与下载 | 应用目录「功能设计说明书」用 SDD 请求，独立功能设计端点另带层级、文本和 HTML 选项。按实际请求类型及参数归证，旧适配只投影提交状态。内存对照分别返回两个任务及文件标识，页面可见投影仍相同。现行下载事件缺原任务身份。留存隔离对照中两宿主丢回执后复点会再次派发，服务是否重复创建仍待正式原次裁决。 [旧适配](../src/platform-adapters/resources/application/project-blueprint-document.ts#L31) · [导出回执用例](../tests/runtime/application/project-blueprint/project-blueprint-document-wire.test.ts) · [下载事件解码](../packages/spark-ai/src/agent/conversation/transport/lowcode-realtime-api.ts#L252) |

[AT-05 分项验收](../docs/architecture/appworks-functional-requirements.md#at-05-应用创建蓝图运行与文档分项)

**业务恢复**依赖 A 的在服应用入口、B 的受托裁决、C 的负责人引用、D 的默认配置并发、F-1 的应用创建恢复和文档服务合同。应用维护服务方提供原新增及受影响的从属请求定位、终态和获准续办样本；文档责任方另交项目附件绑定、Agent 消费及原导出任务合同。 [应用原回执约束](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-01.md#aw03-application-phased-original-receipts) 正式页面消费接续 DX-06 和 AT-17，导出或上传在无授权样本或正式键时停在对应环节。

## 5. 原创建裁决、从属续办与当前开通

G-06 先核服务能否按原创建请求给出主记录裁决和正式键映射，再决定能否接续各从属。应用现态可先按获准原键独立读取。

| 环节 | 已验证的边界 | 修订及可检验证据 |
| --- | --- | --- |
| 主记录回执 | 实际新增弹窗丢失原请求响应且原请求未落地。隔离存储另一笔同键同值后，原核验接受兼容模式生成的新增映射，下一次保存派发三个从属。主表原次实际写入为零。 | 创建续办仅接受可按原请求定位的权威新增裁决和正式键映射。当前读取单独留证。服务缺原请求终态时持有原捕获和草稿，后续三项零派发。独立重开按正式主键、当次权限和原回执关联。 |
| 从属首次派发与再次派发 | 首次主记录精确回读后、从属被明确拒绝。改变原主记录的企业归属或在隔离存储移除原记录，下一次保存仍从缓存放行三项，从未按原键重读主记录。 | 保留首个已确认主记录的原事实。向未执行或明确未应用的从属首次派发前，按原应用键重查当前归属、可读身份与适用条件，失效时停在原目标。核重开及晚到编辑，证明原主记录不重发。前端当前读取与服务条件写入分别验收。 |
| 分项回读与当前开通 | 首轮负责人及默认库已读，导航根读回失败。之后改变原负责人或默认库，重试只读导航根，仍提示新增成功。只改变导航根 `conType` 时也可通过现有回读。 | 每次作当前整组就绪判断时，按原关系键重新核适用的默认库、负责人和根节点。区分已确认原写入、此前某次可用、这次各自读到的结果。跨请求一致性按正式版本或服务条件取证。导航根补核类型、空目标及适用入口字段，跨到蓝图认定节点类型并验证实际运行入口。回读与重试零新写入。 |
| 确定未应用后的取消和普通编辑 | 主记录已落地而从属全部被拒绝时，取消只清本地草稿，同一运行实例后续打开普通编辑仍遇原准备日志冲突。关联确认后在原新增弹窗继续编辑，若应用已成为本企业默认，停用动作仍绕开当前引用检查。 | 同时核原批次、分项裁决和当前处置授权。释放已结算且属于原弹窗的日志，保留主记录及其证据。未知继续原核验。普通编辑和创建续办各有入口，实际更新沿普通维护规则重查企业默认引用，零派发时保留新草稿。 |

本地修订候选分两批待排定。第一批核应用主记录原次策略、从属再次派发及三项回读与蓝图交接。第二批核确定拒绝后的取消、原弹窗后续编辑和当前默认引用。各批执行原入口的有效成功、缺证停在本步和相邻消费者重开定向回归。服务关联与适用授权由 F-1 单列取证。 [创建与续办编排](../src/views/features/application/application-manager/model/application-manager-model.ts) · [数据库和根的回读](../src/views/features/application/application-manager/model/application-create-companion.ts) · [实际导航消费](../src/platform-adapters/application-access/lowcode-navigation.ts) · [导航根类型复验](../tests/runtime/auth-nav/navigation/lowcode-runtime-navigation.test.ts) · [本轮隔离证据](07-02-plan-appworks-functional-requirements-optimization-regression-and-history.md#十八应用主记录原裁决从属就绪和关闭复验) · [应用实挂](../tests/runtime/application/application-manager/application-manager-page.test.ts) · [F-1 接续](07-04-plan-appworks-functional-requirements-optimization-blocked-evidence-recovery.md#一有材料的分项先验)

## 6. 创建原实例及正式重开

| 恢复路径 | 原状态与验收 |
| --- | --- |
| 同一原实例 | 主或从属原回执待核，或者已确认写入仍需逐目标读回时，保留原记录编排及入口。实际应用原生挂载中，切向另一应用复用同一组件会隐藏原创建弹窗，返回后原 DataSet 和日志仍在，核验不可见。真正卸载会释放原实例。补齐原生离开／更新与系统壳登记的适用守卫。同一调用的 hash 变化仍可核原次，处理完成或合法处置后验证正常离开。 |
| 新页面实例复用原 owner | 实际挂载中卸载后重开普通编辑，没有旧批次和原核验按钮，亦不读导航根。相同正式 owner 仍可按原键拦住待核负责人关系，保持零新写。此时普通主记录及当前关系读取可分别取证。恢复入口需要原请求关联，不能靠重新操作接管旧捕获。 |
| 独立服务会话 | 当前人独立读取原应用与关系，核本次正式权限、归属和实际导航。要续办，应用维护服务方提供原创建和从属的权威原请求键、各终态与正式目标映射、可查和可续办的授权。区分无记录、拒读、未知、部分和已应用。只有明确未应用或未派发的获准原项才可继续。新运行实例或新会话使用各自的作用域和正式查询。原实例的 DataSet 日志、未核权限及草稿限原生命周期。 |

本地候选先按 [公共路由验证](01-01-plan-appworks-functional-requirements-optimization-invocation-and-permissions.md#五原运行实例的离开切回与独立重开) 复验原入口拦截、切回、正常离开及跨身份。正式跨会话仍停在 F-1 材料边界。 [应用管理页守卫](../src/views/features/application/application-manager/ui/application-manager-page.vue) · [原生应用挂载](../tests/runtime/application/application-manager/application-manager-page.test.ts) · [视图释放](../packages/spark-data/src/data-view/data-view.ts) · [正式 owner 围栏](../packages/spark-data/src/query/formal-owner/request/runtime-api.ts) · [正式 CRUD 合同](../backend-api-contracts/endpoints.ts) · [本轮验证](07-02-plan-appworks-functional-requirements-optimization-regression-and-history.md#十九原创建页面切换和独立重开复验)

## 7. 附件替换、导出派发与断线续查

| 失效点 | 当前证据 | 恢复和验收 |
| --- | --- | --- |
| 旧附件与失败替换留痕 | 导入对话框未挂载为正式入口，上传和绑定均在写前明确拒绝。现有处理函数用原正式引用 A 恢复状态，却保留失败候选 B 的文件名。隔离直接调用函数后得到 B 文件名与 A 引用。对话框当前按非空引用显示已绑定，Agent 启动优先取该本地值。 | 候选、原已确认附件和原操作未知分别呈现。一并核正式附件键、显示名称、字节版本及原项目绑定；无法读取正式名称时保持原键和明确身份。替换在途、已上传待绑定、绑定未知不得借候选启动下一轮。项目切换或失败后明确选定实际已绑定附件，再由同一正式 turn 核版本和服务接纳。保留原短需求的独立证据。 [附件编排](../src/views/features/application/application-function-management/ui/blueprint-state/dev-state-ai-workflows.ts#L145) · [对话框](../src/views/features/application/application-function-management/ui/blueprint-planning/ProjectPlanningDocumentImportDialog.vue#L42) · [编排夹具](../tests/app/dev/dev-state-blueprint-workspace.test.ts) |
| 导出提交前的原许可 | 应用管理先取可读应用键，蓝图工作台先取本次项目上下文，两处当前走旧 GET 提交适配。认证或应用切换已有通用传输守卫，旧导出适配未接入当次业务读取或目标许可的派发前证明。本地 HTTP 夹具保持认证域不变，准备期间使原业务证明失效，旧适配仍派发一次。 | 各入口在正式命令 owner 捕获原项目、文档种类及实际参数，派发前核当次作用域、查询和动作资格。失效样本零派发。已发未知保留原请求，只按原操作取裁决，不通过再次点击续办。明确拒绝须有原次裁决，错误提示按派发阶段或原确定回执呈现。 [应用管理入口](../src/views/features/application/application-manager/ui/application-manager-page.vue#L399) · [蓝图工作台入口](../src/views/features/application/application-function-management/ui/use-application-function-page.ts#L369) · [导出 wire](../tests/runtime/application/project-blueprint/project-blueprint-document-wire.test.ts) |
| 下载消息与断线恢复 | 旧 SSE 解码可读文件路径、文件名和类型，未产生与提交绑定的原任务证明。正常通知与离线读取按类型投影，`SYSTEM_DOWNLOAD` 属于被过滤类型。把同一用户离线夹具换成含文件字段及任务标记的下载行，仍只返回普通通知。 | 先查已有原任务，按原请求键、正式终态和文件键定位本次产物。在实时事件未到或旧连接失效后，用当前获准独立实例沿同一原键读取及打开，验证同名异任务、乱序、拒读和已撤下载权限，已确认提交零重发。实时或离线提示只触发适用的权威查询。 [实时及离线类型](../packages/spark-ai/src/agent/conversation/transport/lowcode-realtime-api.ts#L252) · [离线夹具](../packages/spark-ai/src/tests/agent/conversation/transport/lowcode-realtime-api.test.ts) · [公共事件消费](../src/services/sse-events.ts#L252) |

### 本次附件与导出实际采用的版本

| 失效点 | 本地隔离证据 | 正式验收与恢复 |
| --- | --- | --- |
| 项目切换及残留本地引用 | 用现有工作区夹具直接调用策划处理函数。切项目与蓝图重载重叠时，第一次因项目树重载冲突停止，runner 调用为零。完成 A 到 B 的切换后，未重置的 A 附件引用仍在。再次调用时 runner 收到 B 编辑器、B DataView owner 和 A 引用；明确换成 B 引用后，对照收到 B 项目及 B 引用。该夹具零蓝图写入。 | 原策划调用从发起时捕获项目、作用域、已确认附件及版本，准备后按原上下文核验。新项目须使用其正式绑定。切换中断及切换后残留均拒绝旧意图，零 Agent 派发。当前导入对话框未作为正式入口挂载。 [策划处理函数](../src/views/features/application/application-function-management/ui/blueprint-state/dev-state-ai-workflows.ts#L168) · [当前工作区代理](../src/views/features/application/application-function-management/ui/blueprint-state/useDevState.ts#L80) |
| 同轮提示、工具读取及蓝图回执 | 运行输入采用显式 `OVERRIDE-B`。同一轮中，蓝图工具 `readProjectPlanningInput()` 从根模型读出 `BOUND-A`。隔离配置的单个蓝图保存批次仍报告已保存。 | 逐项确认原项目绑定、同一正式 turn 接纳、助手运行输入、实际工具读到的附件键和字节版本，最后按原回执核生成结果及蓝图采用。读不出附件或两路版本不同的 DOCX 模式受阻时，已取得的蓝图分项证据单列。只使用短需求的模式沿独立合同验收。 [策划输入](../src/services/project-planning/project-planning-agent-workflow-binding.ts#L143) · [工具读取](../src/services/project-planning/project-planning-agent-workflow-binding.ts#L556) · [蓝图回执采用](../src/services/project-planning/project-planning-ai-runner.ts#L117) |
| 导出采用源版本 | 蓝图工作台有未保存的导航草稿且验证被阻时，仍以项目和文档种类提交导出，草稿保留。旧 SRS wire 只传 `sysId`，未绑定源版本。 | 固定原项目和文档种类，用已保存 V1、在途草稿以及排队后另一实例正式保存的 V2 对照。确认服务明确采用提交时快照或执行时修订，并记录实际采用的正式版本、原任务及产物映射。独立下载按原文件键和正文中的可区分输入复验。 [蓝图导出入口](../src/views/features/application/application-function-management/ui/use-application-function-page.ts#L369) · [旧导出 wire](../tests/runtime/application/project-blueprint/project-blueprint-document-wire.test.ts) |
| 原次提示与冲突响应 | 注入 HTTP 502 且错误体业务 `Code=200`，旧适配一次派发后仍投影 `submitted`。模拟同项目同类两次成功回包分别含不同请求、任务和源版本字段，结果投影相同。工作台对第一笔提交和第二笔断线同时显示旧受理及新错误。 | 分开记 HTTP 状态、业务回包和原权威终态。前一笔受理不能核销后一笔，响应冲突待查原请求。按各自关联名核实际任务及产物，断线后从独立获准入口恢复，已发未知零重派。 [导出解包](../src/platform-adapters/resources/application/project-blueprint-document.ts#L46) · [HTTP 错误体处理](../packages/spark-utils/src/http/ajax-result.ts#L39) · [工作台提示](../src/views/features/application/application-function-management/ui/application-function-page.vue#L26) |

仓内历史记录指向旧测试目录时，用上表当前受理、导出 wire 与事件夹具接续。历史样本仍按原基线取证。可从既有原项目的获准附件绑定或既有导出任务各自先验。服务方交单一原请求定位、正式裁决及文件版本，文件服务另证明当前下载许可。 [AT-05 分项](../docs/architecture/appworks-functional-requirements.md#at-05-应用创建蓝图运行与文档分项) · [F-1 接续](07-04-plan-appworks-functional-requirements-optimization-blocked-evidence-recovery.md#一有材料的分项先验)
