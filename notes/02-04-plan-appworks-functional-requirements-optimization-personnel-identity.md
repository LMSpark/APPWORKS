状态：draft

# 既有取证 02-04 · 人员主数据与引用

既有专项执行和取证资料。现行承接工作包为 [W-13](../docs/architecture/appworks-project-planning/plan-tree/05-use-scope/05-04-enterprise-configuration.md#w-13)、[W-08](../docs/architecture/appworks-project-planning/plan-tree/04-definition-delivery/04-01-application-release.md#w-08)、[W-18](../docs/architecture/appworks-project-planning/plan-tree/07-capabilities/07-02-extended-capabilities.md#w-18)、[W-19](../docs/architecture/appworks-project-planning/plan-tree/07-capabilities/07-03-operations-recovery.md#w-19)。

依据原工作包职责、当前源码与正式证据推进，对应工作包、用例和前置以父计划为索引。 [专题取证说明](02-plan-appworks-functional-requirements-optimization-governance-identity.md) · [既有任务及取证索引](../docs/architecture/appworks-project-planning/legacy-acceptance-crosswalk.md) · [需求说明书](../docs/architecture/appworks-functional-requirements.md)

## 4. 人员主数据、写入引用与只读反查

| 要求与追踪 | 源码证据和业务入口 | 验收任务与边界 |
| --- | --- | --- |
| FR-17-01 · DX-05 · AT-15 | 当前租户的机构、岗位、人员任职投影为 `enterprise` 入口。同名 HR 工作台和维护入口在已登记 HR `legacyProjectId` 下，`/workbench`、`/depmangement`、`/jobmangement`、`/usermangement` 为 `app`，保留原导航和主场景。租户机构经 `Base_DepartInfo@directoryTree`，任职范围经 `View_UserDJAndDepCSR@byDepartmentScope`、`View_NoJobUsers@default`；HR 维护各自使用 `Base_DepartInfo@byId`、`Base_JobInfo@byId`、`Base_UserInfo@byId` 和 `Base_User_DJ` 的按岗、按部门及按人员任职视图。 [入口身份](../config/navigation/vue-pages.json) · [租户组织场景](../config/pages/organization/organization-structure/pagedata.json) · [HR 部门及任职](../config/pages/organization/hr-department-master/pagedata.json) · [岗位](../config/pages/organization/hr-job-master/pagedata.json) · [人员](../config/pages/organization/hr-personnel-master/pagedata.json) | 区分企业目录投影与已认领 HR 项目的正式主数据维护。逐项记录原视图主键、部门 `DepID/Prowid` 层级语义、岗位、人员正式键与业务引用、任职原键和归属。防重与并发条件写入由服务承担。 |
| FR-17-02 · DX-05 · AT-05/14/15 · G-07 | 02 的负责人使用报表场景 `FB291E325272007AEED8921C28B93CFD@Base_UserInfo@applicationOwnerCandidates` 分页选择，再经同表 `applicationOwnerByKey` 按 `rowid` 精确读一行。两视图声明 `rowid`、`UserName`，读取时另核正式主键 `ID`，负责人关系仅保存 `rowid`。审批的默认候选来自原节点的 `id/name`，获准扩选分支读取当次目录的 `rowid/UserName`，按动作原步骤承接。 [负责人候选](../src/views/features/application/application-manager/model/application-owner-candidates.ts) · [报表场景](../config/pages/integration/report-management/pagedata.json) · [负责人关系](../src/views/features/application/application-manager/model/application-owner-relation.ts) · [审批命令](../src/platform-adapters/resources/system/workflow/manage/flow-run-page/command/flow-run-command-resource.ts) | 把应用负责人、审批办理人及业务人员选择按照有实际写回合同的关系分别串联。负责人实体和创建人反查核 `Base_UserInfo.ID`、`rowid`、同源与可读唯一。审批候选与人员正式键的映射须由适用服务合同确认。G-07 保留负责人来源及持久 `rowid` 改指缺口，服务负责不重用或提供可核历史映射。 |
| FR-17-02 · DX-05 · AT-13/16 · G-07 | 报表头 `Base_ReportInfo.createuser` 对 `Base_UserInfo@default`；版本 `Base_Report.createuser` 对同场景 `Base_UserInfo@versionCreators`；流程监控按 `CrtUserID` 对监控场景 `Base_UserInfo@default`。三条链均从本次业务视图读取引用，以人员双键核对后展示姓名。 [报表头只读字段](../src/views/features/integration/report/ui/tool/rule.json) · [版本反查](../src/views/features/integration/report/ui/report-version-dialog.vue) · [监控反查](../src/views/features/system/flow-monitor/ui/flow-monitor-page.vue) | 把 FR-17-02 现行数据链的「02、15、16、18 各保存引用」改为 02 与 16 的获准关系写回，以及 15 的头/版本和 18 的流程监控只读反查。同步 DX-05、FR-15-01/18-02 和 AT-13/16：独立重开原报表头键、版本键（另核 `RptID` 所属）与原流程列表身份，核各自原引用、唯一人员及当次姓名可读性，姓名重试只发读取。 |

**验收步骤**

1. AT-15 分别从租户投影和获准 HR 应用冷开，记录租户、项目、原节点与主场景。取同名跨源机构、岗位和人员，核分页、含下级、未分配、按岗、排序、主兼职和父子层次。按各自原正式键新增或更新，逐项读回；用两会话并发写相同任职，按服务约束与分项回执证明防重。错域、同名替换、未读全、重复候选或权限不足发生于写前时零派发。
2. AT-05/14 按原应用或原审批对象与步骤追到实际消费者，选择之前核唯一可读双键、所属域、适用任职和可办理字段。取消、清除和切域后旧候选失效。确认后沿原应用关系或审批原对象/步骤回读，再由独立实例核原关系对应的人员。重复、错源或引用改指导致映射不唯一时停止采纳，历史引用无权威映射时保持待核。
3. AT-13/16 分别查报表头、历史版本和流程监控当前页的原引用。各入口对照同名不同 `ID`、重复 `rowid`、不可见姓名、完整空结果和读取失败，区分尚可显示的原编号与不可靠姓名。对页码、表头/版本、流程、查询或会话快切，旧姓名查询不能覆盖新一轮。按原键独立重开再读，姓名重试和监控反查业务写入为零。报表目录和版本显示获准子集，部分不可用提示保留可读原编号。监控按现有配置用 `—` 表示未匹配项。源引用隐藏、脱敏或为空时零查询；返回人员的正式键无权、重复、错键或结果不完整时，整次姓名查询拒绝，只重试本次姓名读取。
4. AT-15 的跨应用分项按 FR-19-03、DX-03 验消费应用查询。以已授权的原人员键和正式引用核来源、可读字段、越界拒绝及消费应用自己的执行域。撤销后复验已开实例的下次实际访问及新实例，分别记录原 HR 查询与消费查询的证据。 [共享与撤销](02-02-plan-appworks-functional-requirements-optimization-delegation-and-sharing.md)

### HR 部门详情的上级编号核对

AT-15 从获准 HR 应用的原 `/depmangement` 详情按 `rowid` 打开部门。以本次可读 `Prowid` 经同场景 `Base_DepartInfo@byParentCode` 精确查 `DepID`。根标记 `000000`、未返回、空值、不可读或自引时，上级编号查询零派发。跨页同号拒绝唯一匹配，报告一条却返回空页记为读取不完整并仅重试原查询。完整空只证明本次未见匹配；完整唯一结果须确认返回行的正式键和吻合的 `DepID`，名称可读时才展示，证明的是该次编号查询，企业唯一父边及祖先范围另取正式层级证据。关闭或换档复验原实例失效及迟到结果不被采用，全程零业务写入。现有登记、夹具及实施台账的本地记录仅覆盖工程证据；本候选由获准实际入口和完整投影取得 E2。 [上级编号视图](../config/pages/organization/hr-department-master/pagedata.json#L32) · [实际消费](../src/views/features/organization/master-directory/ui/department-parent-check.vue) · [隔离用例](../tests/runtime/organization/master-directory/hr-master-directory-entry.test.ts#L879)

## 5. 企业任职范围与 HR 原关系

对应 [AT-15 分项](../docs/architecture/appworks-functional-requirements.md#at-15-组织范围与任职归属分项)。企业任职范围和未分配查询未提供可写的正式任职关系键。已有任职按 HR 的 `Base_User_DJ.rowid` 定位，部门和岗位入口核 `DepID/DepName`，岗位另核业务 `JobID`，人员入口先核档案 `ID/rowid` 再用 `UserID` 关联。岗位档案的正式主键与任职引用按各自模型核对。 [企业视图](../config/pages/organization/organization-structure/pagedata.json#L68) · [HR 任职视图](../config/pages/organization/hr-department-master/pagedata.json#L109)

| 原入口 | 已验证行为与范围 | 按原次验收 |
| --- | --- | --- |
| 企业按机构查任职 | 选择先保留 `DepID`，首次查看才锁定该编号当前返回的 `rowid`。隔离中刷新为同编号另一档案后仍派发查询。含下级首读后，分页、姓名查询沿用已返回的机构编号集合，迁出子机构仍有结果。重新点击「查看人员」才重算该集合。 | 按原档案键和编号识别改指。逐层父链、无权、缺页及迟到查询按本次证明核验；层级移动后核分页、姓名查询及独立重开。正式固定快照须有可核时点、有效范围和版本。 [选源与范围](../src/views/features/organization/user-management/ui/department-appointment-scope.vue#L79) · [逐层读取](../src/views/features/organization/user-management/ui/read-department-scope.ts#L36) · [企业目录夹具](../tests/runtime/organization/user-management/user-management-page.test.ts) |
| HR 部门、岗位和人员任职 | 部门和岗位路径的查询未投影 `UserID`，显示姓名不能充正式人员键。隔离在岗位列表至详情之间、以及写后回读前分别变更同一任职的人员编号，现有路径仍核对职责保存。人员入口核本次人员编号；隔离中原任职换部门及岗位后仍按该人员范围核对职责。 | 保留原任职、人员、部门和岗位按键关系及适用条件版本。按原回执和独立查询分辨原次写入与后到迁移。当前部门和岗位使用 `DepID + DepName` 过滤。隔离中冷开同一正式部门键改名后的登记，原任职仍保有旧名称而目录返回空。正式验收需核改名后的任职引用、名称适用时点及完整可见范围。 [部门与岗位校验](../src/views/features/organization/master-directory/ui/department-related-register.vue#L206) · [人员双键与任职](../src/views/features/organization/master-directory/ui/personnel-appointment-register.vue#L87) · [保存与回读](../src/views/features/organization/master-directory/ui/organization-record-editor.vue#L91) · [任职入口夹具](../tests/runtime/organization/master-directory/hr-master-directory-entry.test.ts) |
| 人员主档和任职入口的许可 | 原 `/usermangement` 从人员档案出发，独立装配同一 HR 项目原部门节点 `/depmangement` 的任职场景，实际查询仍按本次 DataView 许可。 | 对照仅有人员主档入口、同时有原部门入口、已开页时原部门权限撤回。仅获主档入口或部门节点与项目、场景失配时，任职查询零派发。撤回后释放任职实例、清除旧结果并核后续分页零任职查询，保留仍获准的原人员档案。按当次授权结算，不记录为任职查询的完整空。 [实际装配](../src/views/features/organization/master-directory/ui/personnel-appointment-register.vue#L35) · [撤回夹具](../tests/runtime/organization/master-directory/hr-master-directory-entry.test.ts#L1129) |
| 已有字段维护、新增或主兼职调整 | 已有任职的正式编辑字段是 `JobRespon/Memo`。部门排序、岗位说明、人员资料各用原档案键和独立回读。新增及主兼职调整的正式条件和并发裁决仍待 C 取证。 | 先从已有获准样本按不同入口读回原任职和实际字段。新增或主兼职单列候选、原关系、适用时点、原子防重和服务签收，独立验证同人多条关系、各自可见性及后续消费。 [实际编辑字段](../src/views/features/organization/master-directory/ui/hr-record-maintenance.ts#L18) · [主数据验收台账](data-space-retirement-ledger.md#工作包矩阵g2-本地范围已确认) |

## 6. 人员键改指与显示对照

G-07 先区分获准当前人员读取和可验证的持久引用。涉及正式关系写入时，要在实际派发前证明仍对应原正式人员。

| 链路 | 当前实现证据 | 接续验证 |
| --- | --- | --- |
| 候选至负责人关系 | 选择器和 `applicationOwnerByKey` 两边各捕获查询行的正式 `ID`。选择时只把 `rowid` 交给精确查询，同时确认原选择行仍在原结果。保存前再按 `rowid` 查询；原选择、精确查询和保存前查询未显式比对同一 `ID`。关系字段 `UserIdField` 仅保留业务 `rowid`。 [候选选择](../src/views/features/application/application-manager/model/application-owner-candidates.ts) · [保存前核验](../src/views/features/application/application-manager/model/application-manager-model.ts) | 同一引用原选 `ID=A`，独立重读仅有 `ID=B`，含两人同名的对照；一并测两行同时可见、只有 B、只返回 A、姓名隐藏及旧选中失效。后续获准修复时，同一次指派须从选中到派发证明仍是原 `ID`，检测换人后提示重新选择，派发为零。历史关系另用正式历史映射。 |
| 审批默认与扩选 | 默认 `UserId/UserName` 来自原步骤的节点选项，显式允许扩选且上限大于零时才读目录 `rowid/UserName`。两路在当前候选表按标识字面去重与合并。 [候选装配](../src/platform-adapters/resources/system/workflow/manage/flow-run-page/query/candidates-binding.ts) | 由服务方核默认候选、扩选条目、既有办理人及实际提交使用的身份映射。用同名不同正式 `ID`、不同来源同字面标识、停用及换域对照，分别核允许扩选与不允许扩选、被排除人员及两端原步骤；字段可读取只证明当前候选，历史提交按原命令及服务原终态回读。 |
| 报表与监控的反查及呈现 | 三路人员读取均用业务引用原值精确匹配 `rowid`，校验当次正式 `ID`。报表头和版本字段缺显式单值分隔配置，默认裁剪带空格的文本。当前监控显式保留空格。公共显示按字符串匹配候选；数值与相同文本若能同时获准返回，还会发生匹配冲突。 [姓名原值查询](../src/views/features/shared/runtime/use-creator-reference-lookup.ts) · [字段显示](../packages/spark-component/src/components/fields/options/useFieldOptions.ts) · [既有实服只读](plan-flow-monitor-creator-query.md#2026-12-06-监控与报表创建人双键交付) | 对三个入口分别对账原值、wire 投影、获准 `ID` 和最终姓名，加入带空格与不带空格的同页原键，混合类型先由服务确认允许范围。未取到姓名按入口现状呈现，禁止匹配其他人员。可先复用既有获准原报表、原版本或监控页只读复验当前姓名。 |

**历史引用恢复。** 企业确认正式 HR 项目及人员原样本。服务方给出适用域内 `rowid` 全生命周期的正式规则，或提供按原业务记录及原发生时点可核的人员映射。选已有负责人或创建人记录，按原业务键、原人员引用和正式 `ID` 对账当前人、历史人员和映射依据。停用导致当前权限交集少行、同引用曾换人及获准迁移各自观察。跨应用由消费应用使用自己的执行域重开原引用，再核已开实例下次访问和新实例的撤销结果。缺历史映射时历史原身份保持待核；缺正式共享合同只复验各自已获准的读。任职防重验证仍依 C，审批终态仍依 F-2。

现有回归覆盖候选分页、精确回读、原关系写回、节点扩选限制和读取代次失效。引用在两次完整查询间改指及显示边界另按上表对照。 [负责人入口回归](../tests/runtime/application/application-manager/application-manager-page.test.ts) · [办理候选回归](../tests/runtime/page/structured-config/workflow/flow-run-page/query/candidates-binding.test.ts)

### 标准选人在原业务入口的组织范围

企业目录的本级、含下级和未分配查询已有原入口与留存读取。标准选人仍须从实际负责人或原审批步骤核本次业务候选，组织范围只能取其授权范围内的交集。负责人使用独立分页候选及原键回读；当前审批标准弹窗把已给出的候选快照交给应用壳，姓名搜索只在快照内筛选。既有本页搜索或企业目录读取不能替代实际选人的服务分页。 [组织查询留存](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-02.md#d99-organization-selector-delivery) · [应用壳实际搜索](../packages/spark-app/src/shell/page-ui/AppPageUiHost.vue#L122) · [原范围方案](plan-organization-person-selector-scope.md)

从获准业务入口复验本级、含下级、未分配、同名异键、服务端姓名查询与下一页，分别核取消、显式清空、单选、多选和移动调用。分支未读全、跨模型映射不明或候选迟到时保留原范围及草稿。确认仅更新本次获准原字段，原业务写入另按负责人关系或审批命令结算。 [实际选人夹具](../tests/runtime/page/structured-config/workflow/flow-run-page/query/candidates-picker.test.ts)

## 7. 任职状态、归属与下游身份复验

### 首读层级与跨模型身份

逐层读取各自完整只证明该次可见子集。隔离对照先读取根机构 A 到分支 B，再将 B 从 A 移到另一根，同时才把末级 C 挂到 B。首个任职查询仍包含 A、B、C 的编号并显示 C 的任职，实际没有一个时点存在 A→B→C。稳定层级对照同样取得末级结果。现有页面的代次保护固定选中根和查询生命周期，后续请求只发送收集到的编号。 [逐层查询](../src/views/features/organization/user-management/ui/read-department-scope.ts#L36) · [首笔任职读取](../src/views/features/organization/user-management/ui/department-appointment-scope.vue#L119)

服务方提供覆盖根、每层关系和任职首读的同一层级修订，或提供权威同次范围查询及实际任职投影的对应证据。两次入口读取值相同仅可对照观察，不能证明中间层级始终不变。缺一致依据时保留分次读取和实际显示，统一范围待核。已证失配后从原入口重取完整链，不能只补读末层来拼接。后续分页、姓名查询和独立重开按快照或实时合同分别验证。单独验收未分配视图时只记录其正式范围。

各入口的 `Base_UserInfo` 是注册名。以下三组当前使用不同正式模型，分别按场景、执行域、模型及原业务引用取证。

| 消费入口 | 当前登记 | 独立签收范围 |
| --- | --- | --- |
| HR 主档与任职 | [正式人员主档](../config/pages/organization/hr-personnel-master/pagedata.json) | 按主档 `ID`、业务 `rowid` 和持久任职关系核原人及获准字段 |
| 负责人、报表头及版本 | [报表与负责人目录](../config/pages/integration/report-management/pagedata.json) | 负责人核候选和原关系写回，报表头与版本各用自己的创建人命名视图只读 |
| 流程监控、审批获准扩选 | [监控与扩选目录](../config/pages/system/flow-monitor/pagedata.json) | 监控只读反查 `CrtUserID`，扩选按本次原步骤及正式许可查询，默认候选另取原步骤选项 |

对照错项目或错注册模型仍返回相同的字面双键及姓名，只签各自获准读取。跨模型承接以服务认可的人员映射核原业务引用、源与消费模型、实际对象和适用时点。报表姓名读回不能直接签监控姓名或审批办理资格。原引用缺历史映射时，可按现有入口先验各自获准现态。 [现有只读取证](plan-flow-monitor-creator-query.md#2026-12-06-监控与报表创建人双键交付)

### 任职与人员反查的回归对照

| 路径 | 当前隔离证据 | 正式验收与接续 |
| --- | --- | --- |
| 同一任职的状态范围 | 原任职的删除标记为 `null` 时，部门列表及详情可读原键及原职责，岗位列表可读该任职，人员按原编号读取却返回完整空。标记为 1 的对照未进入岗位列表，既有用例中标记为 0 的原任职可由两个入口各自冷开。登记显示部门及岗位列表和详情采用 `0` 或 `null`，人员列表和详情采用 `0`。 | 按同一正式任职键对照三入口的实际过滤、授权和状态口径，由服务方明确历史空标记、有效任职、正式未分配及已删除的映射。当前读取空集只签本次投影。任职新增、主兼职调整及防重范围以原关系、正式时点及原回执另验。 [三入口状态登记](../config/pages/organization/hr-department-master/pagedata.json#L109) · [跨入口隔离夹具](../tests/runtime/organization/master-directory/hr-master-directory-entry.test.ts) |
| 同编号换档案 | 首次按 `U-222` 核对档案 `P-KEY-B` 后、任职查询返回前，将同名同编号的档案换为新 ID。隔离实际页面仍保留原档案 ID，并显示改指后的任职。两个查询均读取同一业务编号。继续在原详情修改职责时，隔离保存按原任职键派发一次并显示回读完成，正式资料写入的归属条件依服务裁决。 | 在任职响应、适用资料保存条件和独立读回中，均须关联原正式人员 ID 与原任职键。服务提供同次来源映射、编号不重用承诺或按原发生时点可核的历史关联。人员编号再次匹配仅证明该次读取，无法单独确认原档案。归属不明时暂停后续消费或新写。 [人员编号核验](../src/views/features/organization/master-directory/ui/personnel-appointment-register.vue#L105) · [任职结果校验](../src/views/features/organization/master-directory/ui/personnel-appointment-register.vue#L136) |
| 正式查询键被折叠 | 模拟监控人员模型与回包同时改用 `rowid` 为主键，并使 `ID` 不可读。监控仍查询业务 `rowid` 并显示姓名，零业务写入。共享反查采用当前结果主键进行检查。报表及负责人入口各用自身正式模型复验。 | 分别核模型预期的 `Base_UserInfo.ID`、服务结果键及业务 `rowid`，对照模型声明和回包同时变化或仅一侧变化。原 `ID` 未获证时保留允许显示的原业务引用，等待正式人员映射。 [共享姓名查证](../src/views/features/shared/runtime/use-creator-reference-lookup.ts#L59) · [原反查夹具](../tests/runtime/application/flow-monitor/flow-monitor-page.test.ts) |
| 追加候选中的已有人员 | 既有参与人列表内，同一原关系的 `ReceiveUserId` 变成 `null`，原步骤仍为原办理人。隔离追加命令发出时，原人员和另一候选均进入默认请求。 | 核该行是否权威未分配、实际参与人不可辨或读取不全。在影响可增范围时须先按原关系确认。正式命令和逐目标结果按 AT-14 与 F-2 继续核验。 [追加候选隔离对照](03-04-plan-appworks-functional-requirements-optimization-approval.md#追加前的既有参与人键) |
