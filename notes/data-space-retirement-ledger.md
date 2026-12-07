# AppWorks 实施与验收台账

## 长期目标与执行授权

完成 AppWorks 全部 20 个业务包及当前新增正式入口、四文件交付、SmartBid 正式交付和五层治理。本台账是唯一进度与验收记录。目标范围沿用[完整 20 包验收表](archive/ledger/ledger-history-part-10.md#appworks-20-package-acceptance)，治理和 SmartBid 的正式服务前置列在本页看板。

| 执行决策 | 本轮如何处理 |
| --- | --- |
| 领取阶段 | 每轮只推进一个完整业务阶段。先排平台和 SPARK Data 公共断点，再选正式合同明确、范围已批准且能独立回归的业务阶段，最后安排已单独授权的实服闭环。开工前核当前分支、远端、暂存与工作树、台账、现行计划、合同、文件范围和验证基线。多个在途计划争用同一范围时，先说明冲突并确定唯一实施项。 |
| 同类缺陷 | 按首次失效点用同一组反例盘点正式消费者，在责任层成组修复。保存归属、实际派发、原回执与按键回读沿 SPARK Data DataTable → DataView owner。各宿主消费该结果并呈现自己的业务状态。只读调查可以并行，共享文件由一人修改，高能力模型用于跨包、服务合同及复杂归因。 |
| 授权与止损 | 定案范围内直接实施，每批立即烟测，失败当批修复复测，并记录结果。阶段合并验收后只提交本批已核改动，推送并核对远端提交。实质范围、正式数据合同或实服写入前提改变时，记录缺口、责任方和恢复条件，继续推进独立事项。实服写入另行核定当前人、执行域、正式目标、回执、回读、重开和恢复方式。 |
| 工作边界 | 只在主仓工作，保护共享工作树，只清理本批可重建的具名临时文件和批准的淘汰实现。不使用额外 worktree、破坏性 Git 清理或 Chrome。不改、编译、启动或部署 Java，不启动持久 Node 服务。凭据只经安全临时注入。 |
| 工程与业务出口 | 工程验收以定版源码、正式消费者、变更指纹和适用门禁为准。优先复用仍对应当前版本、范围与输入的证据。业务验收逐项核当前人和执行域、实际派发、正式分项回执、原键精确回读、独立重开与下游消费，同时验证部分成功、未知结果零重发和恢复。所有适用项取得业务证据且关键旁路、合同缺口与重复派发风险收口后，才完成整体目标。 |

## 当前推进看板

**F／第 07 包 · 来源绑定保存前按原键查台账引用。** 每次独立使用 07D2 正式 DataView 查询该绑定，排除确定已删除的历史。只有获准读取的原键和有效结果可用于判断引用，空结果以完整查询回执为准。并行核验不会复用另一个目标的结果。引用读取与维度目录共享独立查询与释放。已只读核对 07D2 的结果、明细、事实、对象身份四模型。生产投影状态、权限全集和服务端原子裁决仍需验证。 [阶段日志](../artifacts/.responsibility-layout-implementation/f-dimension-ledger-read-proof-release/stage-log.md)

**F／第 07 包 · 来源提交协议按正式版本与事实行核对。** 原蓝图绑定、策略和事实按 88A4 的既有命名视图读取。共用正式 DataSet 整阶段回执，确认后逐键核本次版本、字段、事实归属及有序 JSON 路径。原回执不明时只核原提交，原回执已确认但回读失败时只读原版本。成功后展示原不可变版本，另有明确的下一版草稿入口。真实启用与服务端并发版本裁决仍待验。 [阶段日志](../artifacts/.responsibility-layout-implementation/f-dimension-policy-exact-readback-release/stage-log.md)

**F／第 07 包 · 蓝图数据模型事件按原回执和原行核对。** 从人力资源项目蓝图的已确认数据模型来源进入原 88A4 事件视图。按原事件编码与正式 rowid 核对完整查询、字段读取权限和本次提交值。回执未知只核原请求，已确认但回读不符只重读原事件。来源绑定和数据模型事件共用正式阶段保存与核对，分别保留绑定子集合、来源模型和事件条件。来源提交协议的确切版本及事实字段另需闭环。 [阶段日志](../artifacts/.responsibility-layout-implementation/f-dimension-event-exact-readback-release/stage-log.md)

**F／第 07 包 · 维度来源保存后核对原提交内容。** 蓝图应用、节点、绑定、映射和子集合沿原 88A4 视图。确认保存后仍按同一查询范围对照已提交字段、可见原键及完整子项集合。已确认保存且回读不符时锁定编辑，只提供原批次的回读。原回执未确认时要求服务给出原请求终态。 [本批记录](../artifacts/.responsibility-layout-implementation/f-dimension-binding-exact-readback-release/stage-log.md)

**C／第 17 包 · 从机构、人员或岗位维护已有任职。** 三处使用同一份任职详情、字段许可、原回执和回读。机构按原编号和名称缩小范围，人员通过原档案编号和当前人获准的部门入口装配原任职资源，岗位继续限制原机构与岗位引用。有效记录和软删除条件沿各入口的原名单。分别按 Base_User_DJ 原键打开、保存职责和备注，再从另一入口独立重开验证。 [本批记录](../artifacts/.responsibility-layout-implementation/c-hr-roster-appointment-detail-release/stage-log.md)

**D／第 02、17 包 · 应用负责人按正式人员视图选择。** 企业应用管理的新增、编辑复用原 FB29 场景，按姓名搜索和分页。打开已有应用按其负责人引用读取姓名。人员正式键为 ID，关系仍保存此前使用的人员 rowid。原应用关系和选中人员在提交前分别复核，仍按原负责人关系回执回读。数据库选择共用标准分页弹窗并保留本来的正式视图。 [本批记录](../artifacts/.responsibility-layout-implementation/c-app-owner-person-selection-release/stage-log.md)

**C／第 17 包 · 独立人力资源项目的岗位定义维护。** 岗位管理原 8F8C 场景在选定机构级别后按 Base_JobInfo.ID 维护岗位职责和任职要求，复用正式字段编辑、原回执及按键回读。DE97 的适用岗位详情在原机构和岗位范围内独立重开读取同一正式资源。岗位定义与人员任职的职责、备注各持原模型及保存范围。 [本批记录](../artifacts/.responsibility-layout-implementation/c-hr-job-definition-maintenance-release/stage-log.md)

**C／第 17 包 · 独立人力资源项目的人员资料维护。** 从 4119 原人员管理按 Base_UserInfo.ID 读取和维护通讯地址、档案备注。列表和按人员编号核任职的视图各自保留原投影。原人员、部门排序和岗位任职共用标准字段编辑、原回执及按键回读流程，各入口保留模型、字段权限和来源范围。部门排序明确拒绝后可放弃原未生效草稿。 [本批记录](../artifacts/.responsibility-layout-implementation/c-hr-personnel-profile-maintenance-release/stage-log.md)

**C／第 17 包 · 独立人力资源项目的已有岗位任职维护。** 从 DE97 已确认岗位的任职登记，按原任职 rowid、机构编号和名称、原岗位引用读取详情。职责和备注独立消费本次正式字段权限，按原行保存并精确回读。已保存但回读未获证实时保留核对入口，原回执未知时沿原来源只读核验。新增任职和主兼职调整仍待原子防重复、冲突处理和正式人员候选合同。 [本批记录](../artifacts/.responsibility-layout-implementation/c-hr-assignment-details-maintenance-release/stage-log.md)

**C／第 17 包 · 独立人力资源项目的岗位任职。** DE97 的已确认岗位详情提供岗位任职查询。原机构编号、名称和当前岗位可读 rowid 限定任职 JobID，按任职原行键分页。机构范围变动、岗位引用不可读或缺失时停止岗位任职读取。机构任职及独立岗位入口继续沿各自原视图。 [本批记录](../artifacts/.responsibility-layout-implementation/c-hr-position-appointments-release/stage-log.md)

**C／第 17 包 · 独立人力资源项目的机构适用岗位详情。** 从 DE97 的原机构详情进入适用岗位，可按当前可读岗位 ID 查看职责和任职要求。详情继承原机构级别、本机构和同级通用范围及未删除条件。返回权限不足时保持原机构详情，切换机构后释放旧岗位读取。独立岗位入口复用标准详情显示，继续按 8F8C 的原级别及本次权限查询。 [本批记录](../artifacts/.responsibility-layout-implementation/c-hr-applicable-position-detail-release/stage-log.md)

**C／第 17 包 · 独立人力资源项目的机构树。** 原部门管理入口以 DE97 中的命名机构视图读取可读根和显式展开的下级，选中节点后按该视图原行键打开已有机构详情。列表与树各自保留查询范围及相应详情入口，企业目录和人员任职仍沿 4138。 [本批记录](../artifacts/.responsibility-layout-implementation/c-hr-department-tree-release/stage-log.md)

**C／第 17 包 · 企业机构树与人员任职入口。** 企业机构目录从原 4138 场景显示当前可读根，按用户显式展开加载下级。任职入口复用同一树，按正式档案键核对选中机构后交给原任职范围视图。不可读父关系和读不全均保留重试，重开从根层读取。 [本批记录](../artifacts/.responsibility-layout-implementation/c-enterprise-organization-tree-release/stage-log.md)

**C／第 17 包 · 企业人员目录按本级与下级机构查询任职。** 原任职目录从当前企业的正式机构候选选择查询根，按需核对可读父子键。人员分页和姓名筛选由原任职模型的独立命名视图执行，始终受本次 `DepID in` 约束。分支不可读、编号重复、结果越界和切换后的旧读取均有独立处理。 [本批记录](../artifacts/.responsibility-layout-implementation/c-enterprise-department-scope-release/stage-log.md)

**C／第 17 包 · 企业人员目录读取未分配任职人员。** 原企业人员入口保留任职和机构筛选，另按显式标签选择装配 4138 中的正式 `View_NoJobUsers`。未分配目录按姓名正式筛选和分页，人员编号用于展示。查询失败保留重试，退出标签释放本次调用。机构及人员主档继续由独立人力资源项目维护。 [本批记录](../artifacts/.responsibility-layout-implementation/c-enterprise-unassigned-directory-release/stage-log.md)

**C／第 17 包 · 人力资源主档按部门代字和工号检索。** 企业从独立人力资源工作台进入原部门、人员目录。机构代字和工号由原正式模型输出，列表和详情复用标准字段展示，搜索由原场景 DataView 执行。机构和人员的详情分别按原 `rowid` 和 `ID` 精确读取，人员任职继续用登记人员编号。源模型、真实入口及业务行隔离烟测见本批记录。 [本批记录](../artifacts/.responsibility-layout-implementation/c-hr-master-reference-fields-release/stage-log.md)

**D／第 01、02 包 · 企业应用目录明确读取状态并可按原入口重试。** 应用卡片和蓝图跨项目候选共用当前人的正式目录视图、完整结果及唯一应用主键。失败保留提示，重试重新装配原目录，合法空结果独立显示。卡片只在原查询和原行有效时发出切换意图，后续继续由正式应用入口守卫确认。 [本批记录](../artifacts/.responsibility-layout-implementation/d-enterprise-catalog-read-recovery-release/stage-log.md)

**C／第 03、17 包及 CRM · 主档详情在正式派发前保留原列表和查询范围。** 机构、人员、岗位、客户权限、外勤签到和我的申请共用现有详情编排。参数通知后及结果接纳时核原列表行、命名视图、主键、范围、分页和字段投影。原筛选、级别或企业身份变化时停止旧请求。六条改前反例均产生一笔额外详情请求。 [本批记录](../artifacts/.responsibility-layout-implementation/c-scoped-record-detail-read-release/stage-log.md)

**F／第 02、20 包 · 共用已保存蓝图查询在派发前复核原范围。** 运行导航、跨项目引用、蓝图工作区、配置页发布及原生工作 Plan 沿各自正式视图，在配置通知后和结果接纳时复核原模型、查询条件、原键与字段投影。跨项目引用保留实际运行应用和被查项目两个身份。四条改前反例覆盖项目或条件变化，定向 133 项通过。 [本批记录](../artifacts/.responsibility-layout-implementation/f-blueprint-original-query-scope-release/stage-log.md)

**F／SmartBid · 原请求回查按正式查询范围取结果。** 委托、资源、原问题登记、复验及配置记录的共用读取器校验完整业务键集合，拒绝额外的常驻过滤、临时过滤、级联或父结果来源。查询参数通知前后、回包与原结果消费共用同一检查。Page15 的两个结果入口和 Page19 的指针回查打通同一读取校验，合法空结果保持各原业务语义。 [实施与验收](../artifacts/.responsibility-layout-implementation/f-smart-bid-exact-original-reads-release/stage-log.md)

**C／第 17 包 · CRM 当前可见任职按原范围核整页。** 客户权限、客户移交与外勤签到各沿原场景的 Base_User_DJ 读取，复用人力资源项目的分页条数、任职键和人员可读范围校验。任职页失败时保留业务详情与其他已证引用，重试同一页及范围。新详情从第一页读取，完整零行仍为合法结果。 [实施与验收](../artifacts/.responsibility-layout-implementation/c-crm-appointment-pagination-release/stage-log.md)

**C／第 17 包 · 原机构详情读取直接下级。** 人力资源项目按原机构行键确认可读编号，经同一正式部门模型核当前人可见编号唯一后，按 Prowid 精确分页读取直接下级。直属下级、适用岗位和任职登记复用关系查询校验，各持独立命名视图。拒绝根占位、歧义、父字段不可读及已切换详情的迟到结果。工程、正式入口及隔离样本证据见本批记录。 [实施与验收](../artifacts/.responsibility-layout-implementation/c-hr-direct-reports-release/stage-log.md)

**C／第 17 包 · 独立人力资源项目维护原部门排序。** 机构详情按原行键和当次字段读写许可提供排序调整，只提交 Base_DepartInfo 原行的 DepCode。在正式派发前核原会话与原查询，已确认后按原键回读，目录按正式排序字段重新读取。丢回执只核原批次，现态相同仍待请求终态。另核人员主档的正式模型和角色所在场景。 [本批记录](../artifacts/.responsibility-layout-implementation/c-hr-master-maintenance-release/stage-log.md)

**D／第 01、02、03 包 · 默认项目保存与登录按正式企业配置衔接。** 企业应用管理设定、清除和入驻配置共用正式企业模型的原回执要求，提交实际派发前复核原会话和原查询。回执丢失后只读原键，配置现态一致仍等原请求终态。已确认的整字段回读与独立登录继续按正式默认项目读取。六条改前反例，定向 132 项通过。 [本批记录](../artifacts/.responsibility-layout-implementation/d-default-project-original-receipt-release/stage-log.md)

**B／第 03 包 · 入驻管理直授与撤销在派发前复核原会话及办理对象。** 授权新增、恢复授权、撤销应用和撤销模块共用正式模型派发校验，并与申请审核复用同一保存入口。原页面分别保留企业、原应用、模块和父授权的查询证明。原请求丢回执后只按原批次核验，看到关系现态仍等待原请求终态。九条改前反例，定向 173 项通过。 [本批记录](../artifacts/.responsibility-layout-implementation/b-enterprise-direct-authorization-dispatch-release/stage-log.md)

**B／第 03 包 · 应用申请与审核在实际派发前复核办理对象。** 取消和重申按原关系键重查状态及状态、操作人两列的写权限。独立及内嵌申请、取消、重申、通过和不通过共用正式 DataTable 的首次派发检查，捕获原用户会话、当前执行域和各自查询或草稿。原回执仍按原批次核验。八条改前反例，定向 93 项通过。 [本批记录](../artifacts/.responsibility-layout-implementation/b-app-auth-action-dispatch-release/stage-log.md)

**D／第 01、02、03 包 · 两处默认项目维护共用原企业配置回读。** 企业应用管理设置和清除只编辑原 `ent_config` 的默认成员，和入驻管理共用唯一企业行、源列读取及整字段比较。默认值符合但同列登录设置缺失，或回读默认值不同，均保留已确认提交的只读核验。JSON 对象键重排不影响确认，数组仍按顺序比较。 [本批记录](../artifacts/.responsibility-layout-implementation/d-default-application-config-readback-release/stage-log.md)

**F／第 03、20 包 · 维度目录删除按原引用与原行回读。** 维度定义与业务分类确认后按原键复核当前编码和删除许可，正式引用查询为空且完整后才暂存。保存确认后复用应用管理的原模型主键回读，确认删除但回读失败时可只重试读取。未知回执保留原批次入口。 [本批记录](../artifacts/.responsibility-layout-implementation/f-dimension-directory-removal-release/stage-log.md)

**C／第 17 包 · 企业主数据关系页核对完整条数。** 机构适用岗位、机构任职与人员任职共用原分页接纳规则。根据当前页码、页长及正式返回的可见总数校验应返回条数，有行但缺项或末页以后仍有返回行时保留原档案并提示重试。机构任职重试保留原页和范围。四条改前反例，定向 50 项通过。 [本批记录](../artifacts/.responsibility-layout-implementation/c-hr-relation-page-completeness-release/stage-log.md)

**B／第 01、02 包 · 原生业务导航核对目标应用个人授权。** 普通 Vue 页与历史 Vue 页都按当前项目、原节点、授权类别、完整目标和主场景匹配。菜单、首页和跨应用直链共用投影，工作 Plan 复用目标与场景匹配。旧授权不生成入口，切换失败恢复原应用和原页面。六条改前反例已复现，合并 18 套 481 项通过。 [本批记录](../artifacts/.responsibility-layout-implementation/b-native-navigation-grant-release/stage-log.md)

**F／第 02、20 包 · 蓝图保存执行原生页面作用域。** 正式蓝图的 Base_NavigationInfo 在场景和运行 Plan 装配时注册同一保存规则。新增及实际修改导航地址先核页面登记作用域。单条、批量、命名视图及已暂存修改共用 DataTable 校验，子节点批量命令暂存前复用判定。原回执恢复、旧值未修改时的其他编辑及合法应用目标继续沿原合同。七条改前反例，定向 40 项通过。 [本批记录](../artifacts/.responsibility-layout-implementation/f-blueprint-navigation-save-scope-release/stage-log.md)

**A/B／第 01、02 包 · 原生页面按登记作用域装配。** 应用蓝图、交付核验与原生工作 Plan 共用登记范围。应用菜单和落点移除不属应用的公共、平台及企业目录页面。已登记的同域入口沿原个人导航与场景，公司机构目录和平台入驻仍各从原目录进入。七条改前反例已复现，实施及定向、合并、浏览器复验见日志。平台应用的部署委派继续按正式合同核验。 [本批记录](../artifacts/.responsibility-layout-implementation/b-native-navigation-declared-scope-release/stage-log.md)

**D／第 02、03 包 · 入驻管理保存前核对原企业配置。** 设置、清除默认项目及修改登录策略统一经原企业命名视图的查询 owner 无缓存回读本次修改字段。已观察到原列冲突或等待时草稿变化，保留原草稿并停止提交；已确认及未知提交仍使用原回执和独立回读。四条改前反例和定向 73 项已通过。领码科技实服只读核对相同企业原行和字段，保存冲突通过隔离比较输入模拟，实服写入为零。保存前核验至服务写入之间的并发控制继续依赖正式服务合同。 [本批烟测](../artifacts/.responsibility-layout-implementation/d-admission-config-origin-release/stage-log.md)

**D／第 01、02 包 · 提交默认项目会话前复核原企业配置。** 登录保留原企业 DataView，到正式目录和导航根返回后再次按原企业键读取默认项目。变更、清除或回读失败时，按原导航恢复应用目录。异步核验晚于新导航时，原选择不能提交。 [本批验收](../artifacts/.responsibility-layout-implementation/d-default-tuple-before-activation-release/stage-log.md)

**C／第 02、20 包 · 跨项目蓝图引用复用正式节点视图。** 引用目录按目标项目参数读取 savedProjectNodes，工作区仍持原认证执行域。查询完整才投影可读节点，保留隐藏伴随页，失效回包丢弃。原生入口、配置页和引用共用正式蓝图模型装配，场景加载职责移出运行宿主。 [本批验收](../artifacts/.responsibility-layout-implementation/c-blueprint-reference-saved-view-release/stage-log.md)

**F／第 02、20 包 · 发布页和原生工作 Plan 按同一蓝图视图读取原节点。** 配置页首读和装配后回读、原生入口的工作 Plan 前置核验共用目录场景的 savedProjectNode。项目、节点、唯一结果和所需字段以同次正式查询为准。原生入口只查目标节点，维护节点停止后续授权及 Plan 读取。 [本批验收](../artifacts/.responsibility-layout-implementation/f-exact-blueprint-view-release/stage-log.md)

**F／第 20 包 · 已发布页面的清单与三文件共用正式文件资源。** 按当前人的应用、蓝图节点和正式导航核对版本指针后，同一个目录场景 DataSet 的 ProjectToolFile 依序读取清单及对应的规则、脚本和样式。缺正式文件资源时零文件读取，清单缺失与不可读分别呈现，独立重开重新装配。工作版本继续使用原设计入口。 [本批验收](../artifacts/.responsibility-layout-implementation/f-publication-file-owner-release/stage-log.md)

**D／第 01、02 包 · 应用入口归位并复用项目蓝图登记。** 应用切换、历史恢复和离页保护归入应用入口。企业应用管理与维度来源从同一系统页登记组装项目蓝图目标，保留原项目与节点定位。登记缺失即在发起跳转前提示。 [本批验收](../artifacts/.responsibility-layout-implementation/d-application-entry-placement-release/stage-log.md)

**D／第 01、02 包 · 应用导航读取正式已保存蓝图。** 运行导航与设计发布前核验共用已保存节点 DataView。运行入口只读取同项目已保存节点和当前人的授权菜单，编辑覆层由设计工作区使用。视图缺失或无法证明完整结果时，停止后续菜单查询。 [实施与验收](../artifacts/.responsibility-layout-implementation/d-runtime-blueprint-saved-view-release/stage-log.md)

**C／第 02 包 · 蓝图工作区与页面文件归位。** 正式蓝图 DataView、租约、节点模型及命令协作者集中到已有工作区目录。蓝图负责核验租约持有者和操作代次，页面交付负责把核验接入文件 DataView。功能管理、授权导航、项目策划和数据空间设计沿各自原入口使用。 [本批验收](../artifacts/.responsibility-layout-implementation/c-blueprint-workspace-placement-release/stage-log.md)

**D／第 01、02 包 · 默认项目读取区分缺字段与确实未设置。** 登录、应用管理设置及启停删除前共用原企业配置读取。原查询漏回配置字段时，登录提示读取失败，设置及退出保护停止办理，清除收到回执后仍保留同一原行的回读。四条改前反例，定向 43 项通过。 [本批验收](../artifacts/.responsibility-layout-implementation/d-default-configuration-proof-release/stage-log.md)

**C／第 17 包 · 企业主数据关系查询校验。** 机构适用岗位、机构任职和人员任职复用分页与正式关系键校验，各自保留原查询范围及字段许可。回包声称当前页仍有记录却未返回行时，保留原档案和原键读取入口，允许手动重试。实际空范围和已确认越界页照原合同处理。 [本批验收](../artifacts/.responsibility-layout-implementation/c-hr-relation-pagination-release/stage-log.md)

**A · DataView 查询接纳与刷新职责归位。** 加载委托接纳列表、独立树和本地级联结果，刷新委托编排分页、排序和筛选。列表与独立树共用原展示证明，在回包接纳前复核根行、子关系、已声明字段和值。三条改前反例分别触发列表子行、树根行及父子关系被覆盖。改后 93 项定向通过，显式重读可接纳新结果。`data-view.ts` 文件基线从 2,993 收紧到 2,895 行。 [本批验收](../artifacts/.responsibility-layout-implementation/a-dataview-query-load-owner-release/stage-log.md)

**F／第 20 包 · 应用入口与配置页发布归位。** 应用导航继续投影整棵授权业务菜单，配置页发布读取统一到页面交付层。冷开和装配后复核按同一应用、节点原键读取发布字段，保留当前人的正式菜单检查。原生入口校验依赖原蓝图和授权，数据空间与导航模块的循环引用解除。测试迁入正式收据，旧入口删除。改前复现每页 50 行的蓝图查询，改后定向 173 项、合并 29 套 595 项通过。 [本批验收](../artifacts/.responsibility-layout-implementation/f-publication-authorized-entry-placement-release/stage-log.md)

**F／第 20 包 · 维护中的配置页停止读取发布文件。** 当前个人授权和蓝图身份核对后，普通配置页、配置首页候选及已开页的发布复核共用正式蓝图状态。缓存菜单保留旧入口时，当前维护节点按不可进入处理，零清单、工具及场景读取。装配后的原节点复核继续覆盖在途撤下。两项改前反例，定向 29 项，发布运行及导航合并 471 项通过。 [本批验收](../artifacts/.responsibility-layout-implementation/f-published-maintenance-entry-release/stage-log.md)

**B／第 03 包 · 企业应用申请结果保留原登录归属。** 新申请、取消、重申和审核将提交时的登录证明交给共用结果组件。关系回读发起前、迟到回包接纳时及从结果进入应用前均复核原登录。同人重新登录后旧回执不借新会话读取，独立查看当前关系仍须新实例的正式查询。双企业实服回执及个人入口继续按服务合同验收。 [本批验收](../artifacts/.responsibility-layout-implementation/b-app-auth-result-session-release/stage-log.md)

**SmartBid／Page19 · 配置指针拒绝附加筛选。** 当前指针、启用准备及停用准备共用按种类、键、作用域和作用域 ID 的原查询。临时筛选、附加常驻条件、级联与参数变化通知均不可隐去原停用指针。共享登记读取在参数通知后复核实际原查询。正式模型、个人授权、精确空结果语义和启停原回执仍按服务及发布前置验收。 [本批验收](../artifacts/.responsibility-layout-implementation/f-smart-bid-current-channel-proof-release/stage-log.md)

**B／第 03 包 · 入驻审核在发送前复核原列表草稿。** 企业初始化从审核页以原企业键、可写状态和英文简称捕获命令。经传输准备后再用同一规则复核，原企业或同列表其他企业出现编辑时均未派发，保留用户草稿。审核通过和拒绝继续共用正式企业状态读取，命令与回读归入驻管理资源，平台 API 持有原初始化请求。真实初始化任务终态及开通就绪仍待正式合同。 [本批验收](../artifacts/.responsibility-layout-implementation/f-enterprise-admission-dispatch-resource-release/stage-log.md)

**F／第 14 包 · 外部接口调用保留原结果未知。** 外部服务管理按当前提供商、接口原行及完整参数查询捕获测试命令。Body 和 FormData 在发送后收到普通服务错误时保留原命令。参数查询代次已换时，迟到回执也进入待确认。同一原命令零自动重发。外部服务资源负责输入与回执，平台 API 负责传输。服务端按原请求查询终态及真实外部执行尚待正式合同。 [本批验收](../artifacts/.responsibility-layout-implementation/f-registered-interface-receipt-resource-release/stage-log.md)

**F · 数据工作流测试按精确合同接纳回执。** 单节点和整流测试继续经过同一命令 DataView。执行状态只接受正式字符串，输出条数须为非负整数。已派发后收到无效回执时，保留原命令未知且禁止重跑。执行资源归工作流目录，两个已有 POST 留在平台接口适配。 [本批验收](../artifacts/.responsibility-layout-implementation/f-workflow-execution-receipt-resource-release/stage-log.md)

**F · 构建期组件扫描入口。** Vite 配置和组件注册器使用组件扫描包公开入口，AppWorks 持有页面按需加载范围。既有测试与真实宿主配置消费同一页面路径。公开入口按 Node ESM 在包内解析实际源文件。构建前后逐行对照虚拟组件注册模块。 [本批验收](../artifacts/.responsibility-layout-implementation/f-component-catalog-boundary-release/stage-log.md)

**F／第 18 包 · 运维资源目录。** 缓存分页和单键命令由缓存资源管理，软删除来源分页由数据恢复资源管理。缓存的下一页探测、原行权限和未知命令保留原流程。数据恢复继续以来源回执的总数及库表绑定读取，不从分页缺行推断恢复结果。平台 API 出口归还三项资源，正式导航和场景登记保持原接入。 [本批验收](../artifacts/.responsibility-layout-implementation/f-system-operations-resource-placement-release/stage-log.md)

**F · 数据编码初始化归回资源目录。** 组合投影、顺序值校验及初始化视图归属编码资源，与已有初始化工作区共用正式数据链。初始化弹窗继续按现有规则、节点与原分配记录查询和回读。平台适配保留原组合读取接口。编码示例和 Excel 领码维持各自执行链。 [本批验收](../artifacts/.responsibility-layout-implementation/f-data-code-initialization-placement-release/stage-log.md)

**F · 字典工作区归回资源目录。** 字段校验、方案和数据工作区及只读字典候选绑定集中在字典资源目录。方案设计、数据维护、Excel、数据库字段类型和流程选项使用同一资源能力，各自按当前执行域查询。定向 249 项、下游 234 项通过。领码科技从元数据管理的正式入口以隔离样本验证方案、原键条目与独立重开。实服业务数据零读写。已推送并核对远端 d56720d5。 [本批验收](../artifacts/.responsibility-layout-implementation/f-dictionary-resource-placement-release/stage-log.md)

**A · SPARK Data 运行责任目录。** DataView、DataSet 与正式模型查询、传输和保存分别归位。42 个文件、379 条模块引用逐一核对，公开包入口的 324 个导出保持同一声明。SPARK Data 68 套 1,674 项通过。远端定版 d806a080 的根全量 803 套、14,206 项通过。 [本批执行与验收](../artifacts/.responsibility-layout-implementation/a-spark-data-owner-placement-release/stage-log.md)

**A · 四包测试归回责任目录。** 项目模型、Spark AI、应用壳和组件的 29 个既有测试各归所属包的 src/tests。逐文件移转原有用例，保留正式远端对蓝图存储的后续断言。根 Vitest 从 798 套增至 803 套，应用壳四套和组件一套进入根回归。项目模型生产声明排除新测试目录，ClassModel 与项目模型校验命令同步定位新路径。前一交付版的根全量为 798 套、14,153 项通过。 [本批执行记录](../artifacts/.responsibility-layout-implementation/a-package-test-placement-release/stage-log.md) · [前批全量记录](../artifacts/.responsibility-layout-implementation/a-b-runtime-and-design-layout-release/full-root-test.log)

**F · 标书领域归入业务应用。** 将原全局 services 中 136 个领域文件连同相应测试归入标书应用，同步已发布页面调用方与架构索引。定向合并保留当前远端的页面目标与发布逻辑。五套烟测 159 项通过，覆盖发布调用、原候选读取、事实哈希、候选工作区和 Page11 配置。ClassModel 正式重生成 1,749 个分片，索引现有 135 个标书应用领域声明，旧领域路径为零。 [实施与验收](../artifacts/.responsibility-layout-implementation/f-smart-bid-domain-placement-release/stage-log.md)

**A／F · 跨层验收接入根门禁。** 根门禁分别按 SPARK Data 和宿主的测试配置执行公开保存日志与真实报表页恢复。默认配对为包侧 2 项、报表 42 项。隔离重放原日志旁路后，包侧两项和应用侧明确未生效后的原批次恢复均失败。缺文件、未收集、同层配对及部分跳过均退出 1。另以 PageRuntime 和页面场景输入配对 45、42 项，验证脚本适用于其他层。当前基线的仓库场景路径测试使用目录 junction，12 项通过。 [实施及复验记录](../artifacts/.responsibility-layout-implementation/a-b-runtime-and-design-layout-release/stage-log.md)

**C／第 17 包 · 主档详情先核原键再接纳行。** 机构、人员、岗位、CRM 和我的申请复用共享详情读取。正式结果在进入详情 DataView 前核对原列表调用、唯一正式键、范围条件和本次字段许可。回包不符时原视图不接纳该行。CRM 列表和详情共用客户设置类型校验，结束本次详情时只释放该次校验器。 [实施记录](../artifacts/.responsibility-layout-implementation/c-formal-master-detail-admission-release/stage-log.md) · [远端核验](../artifacts/.responsibility-layout-implementation/c-formal-master-detail-admission-release/remote-delivery.json)

**F／第 20 包 · 共用配置层在装载后复核发布来源。** 普通配置页、配置首页和显式重载共用 PageRuntime 的原收据复核。场景装配完成后再确认同一蓝图节点、个人入口、工具版本与主场景。复核失败时释放未公开的数据集，原脚本和业务查询未启动。原配置首页的无权候选仍按既有选路合同处理。旧代次晚到不得清除新场景。 [实施记录](../artifacts/.responsibility-layout-implementation/f-published-page-load-recheck-release/stage-log.md) · [远端核验](../artifacts/.responsibility-layout-implementation/f-published-page-load-recheck-release/remote-delivery.json)

**B／第 03 包 · 模块撤销按原关系与节点回读。** 入驻应用授权先由原 DataSet 核验正式删除回执，再查原企业的原关系和同节点是否仍有生效授权。查询失败、旧关系或另一有效关系仍存在时，沿当前弹窗核同一原目标，已确认撤销零重复派发。改前三项反例，专项 5 项、合并 19 套 468 项通过。正式服务写入及个人运行许可仍分别验收。 [实施记录](../artifacts/.responsibility-layout-implementation/b-module-revocation-readback-release/stage-log.md) · [远端核验](../artifacts/.responsibility-layout-implementation/b-module-revocation-readback-release/remote-delivery.json)

**C／第 02 包 · 创建应用时复核负责人草稿。** 从企业应用管理入口先按原键确认主记录。生成导航根后复用应用编辑的负责人意图校验。更换或撤回负责人时保留已入库主记录，三项依附均停止派发。显式再保存时用新核对的负责人及已确认的项目键，数据库、负责人和根导航分别独立回读。两项改前反例，合并 10 套 296 项通过。正式新增、服务端原请求终态及跨会话重开继续按服务样本核验。 [实施记录](../artifacts/.responsibility-layout-implementation/c-application-creation-partial-settlement-release/stage-log.md) · [远端核验](../artifacts/.responsibility-layout-implementation/c-application-creation-partial-settlement-release/remote-delivery.json)

**D／第 01、02 包 · 登录进入默认项目时核对正式项目状态。** 从 5914 按认证企业主键读默认项目。正式目录状态规则由保存预检和登录两个检查点共用。实际项目选择将同一正式目录结果的主键和可读状态交给应用会话提交前的同步检查，状态停用或不可读时恢复企业应用目录。三项改前反例，专项 181 项、合并 1,032 项通过。领码科技 Edge 正式登录，隔离样本有效状态进入人力资源工作台，另两路恢复目录且目标菜单未读取。实服业务记录和配置写入为零。 [实施记录](../artifacts/.responsibility-layout-implementation/d-default-project-activation-status-release/stage-log.md) · [Edge 烟测](../artifacts/.responsibility-layout-implementation/d-default-project-activation-status-release/default-project-status-browser-1796555633719.json) · [远端核验](../artifacts/.responsibility-layout-implementation/d-default-project-activation-status-release/remote-delivery.json)

**C／第 17 包 · 主数据引用读取核对原调用。** 部门上级、适用岗位、部门任职和人员编号核验在 HTTP 准备期间失去原档案时停止发送。由 SPARK Data 按本次视图代次和输入，在正式传输前核对。有效的相同查询继续共用在途请求，同键重开可独立读取。四个改前反例在隔离挂载复验，Edge 从领码科技正式工作台证明关闭的上级编号查询零派发、重开同档案仅发一次。业务样本在本地提供，实服组织、岗位、人员及任职记录读写为零。 [实施记录](../artifacts/.responsibility-layout-implementation/c-hr-formal-read-dispatch-release/stage-log.md) · [Edge 烟测](../artifacts/.responsibility-layout-implementation/c-hr-formal-read-dispatch-release/hr-formal-dispatch-browser-1796554652470.json) · [远端核验](../artifacts/.responsibility-layout-implementation/c-hr-formal-read-dispatch-release/remote-delivery.json)

**C／第 17 包 · 人力资源岗位详情保留原机构级别。** 从领码科技的人力资源工作台及原岗位节点进入 8F8C。详情同时查询原岗位 ID 与当前机构级别，列表和新详情都核对可读级别。同键调级后旧级别无详情，独立重开后选新级别才可读取。改前四项反例，定向 38 项、组织及相邻消费者 198 项通过。Edge 正式菜单配合隔离岗位覆盖正常读取、调级、独立重开及不可读级别。实服人员、组织和岗位业务读写为零。 [实施记录](../artifacts/.responsibility-layout-implementation/c-hr-job-detail-original-scope-release/stage-log.md) · [Edge 烟测](../artifacts/.responsibility-layout-implementation/c-hr-job-detail-original-scope-release/hr-job-browser-1796553848783.json) · [远端核验](../artifacts/.responsibility-layout-implementation/c-hr-job-detail-original-scope-release/remote-delivery.json)

**F／第 16 包 · 流程设计的数据库及文件分阶段保存。** 从 87F0 打开 6E462 后，数据库分项齐全才派发同一批次的原设计文件。文件按正式目标及提交字节核验。五个数据库模型的回执中断只读原键、等待正式终态，明确拒绝保留原草稿。已确认、工作区回读失败可独立重试读取。工程合并 1,039 项、Spark Data 1,672 项通过。实服数据库原请求终态及写入仍待源服务合同。 [本批记录](plan-spark-data-save-batch-recovery.md#2026-12-06-第-16-包流程设计的数据库和文件原回执)

**F／第 16 包 · 流程模型目录按单行提交及回读。** 87F0 的新增、编辑、删除均按原流程模型键保存。收到回执后独立读正式键，遗漏或错值单独报告。编辑窗和目录共用原提交核验，回执中断时保留草稿、实例和原批次，避免重发。合并 1,036 项通过。领码科技用正式菜单和隔离样本复验新增及重开、编辑断线和删除断线，实服流程行零读写。真实保存与服务端原终态待验。 [本批记录](plan-spark-data-save-batch-recovery.md#2026-12-06-第-16-包流程模型目录的原提交核验)

**F／第 02 包 · 应用数据库关联按原关系回读。** 应用管理弹窗与独立关联页经 93DF 共用新增和解除的保存合同。确认后按原应用、资源类型和关系键回读，回执中断只核原批次。定向 7 项，正式菜单下用隔离样本完成新增、独立重开和解除丢回执两条浏览器烟测。实服关联数据零读写。真实写入及原请求终态服务合同待验。 [本批记录](plan-spark-data-save-batch-recovery.md#2026-12-06-第-02-包应用数据库关联保存闭环)

**F／第 15 包 · 报表按原提交核验。** 报表头及版本两个 DataTable 共用原请求核验策略，覆盖新增、编辑、删除、启用、模型绑定及版本维护。丢回执后匹配行保持待核验且零重发。合并 193 项、SPARK Data 1,672 项、ClassModel 52 项、根门禁与生产构建通过。领码科技从正式菜单用隔离样本核验报表头和版本编辑，实服报表业务行零读写。原请求终态服务合同和真实写入闭环待验。 [本批记录](plan-spark-data-save-batch-recovery.md#2026-12-06-第-15-包报表原提交终态)

**AW-01 · 跨应用切换和浏览器历史已用定版构建接实服复验。** 领码科技从元数据管理原生页切到 SmartBid 发布页，目标菜单在途时同址重进两种调用均恢复原请求域并保留原历史条目。正常切换、后退和前进的独立页面重建通过，合计七项浏览器烟测和 193 项回归。代码基线 `bdaf4dd8b4dd73f7bdace6b128ce09d41310c10e`，实服业务零读写。独立部署站点仍待核对应构建。 [本批记录](plan-application-navigation-scope-recovery.md#2026-12-06-应用切换的实际浏览器复验)

### 接手就按这三条执行

1. **AW-03 JSON／Excel 新增确认后目录回读 · 已推送，待实服。** 远端 `origin/main` 已普通快进到 `745971842bda15c8c14a4fd01330ef5f499b4968`，父提交 `a18916b8`，树 `20da49bb957bce75d577b58f1d22589961317f02` 只含这五个文件，blob 与已验树 `24b63ca05c733a0a383796e69bb4551bf4dc683c` 相同。本地 `main` 仍是 `585d35ed`，领先 40、落后 40。原根门禁、6 套 195 项、全量 782 套 13,403 项及生产构建对应同字节候选，本轮未重跑。实服另需明确授权。场景历史保存仍待确认两路入口和公共接点范围。 [本轮证据与实服出口](archive/ledger/ledger-history-part-01.md#aw03-confirmed-directory-read-20261130) [场景历史范围](#aw03-scenario-history-decision-evidence)
2. **D99 审批工作台等来源修正。** 最新授权只读复核仍在模型装配处停止。表单来源 17 个字段有两个非租户主键标记，其他三个工作台模型通过来源键检查。模型及源服务责任方交付正式逐表单唯一键、物理约束与同实例多表单样本后，再冷装配一次工作台。 [服务接手和复验条件](archive/ledger/ledger-history-part-01.md#d99-approval-workbench-source-key-20261125)
3. **AW-05 Plan v2 继续独立待发布，暂不推送。** 树配置沿现有 `DataView.treeConfig` 读取，预检追同一视图声明。补齐发布负责人、目标环境对应构建和部署顺序后，依次核读取端升级、两版独立冷开、启用新版写入。其他已批准且可独立验证的批次可继续推进。 [树配置与发布边界](archive/ledger/ledger-history-part-02.md#aw05-tree-label-release-boundary)

### 批次入口与出口

| 决策 | 执行口径 |
| --- | --- |
| 何时开工 | 同一事项同时具备已批准范围、正式合同和可复验入口。候选已通过时复用其反例及基线，并核实现有差异。 |
| 同类问题怎么改 | 先用同一组反例盘点相同首次失效点的正式消费者，再在责任层统一修复。保存批次、原回执和精确回读属于 SPARK Data。各宿主按分项结果结算自己的业务流程。 |
| 何时重新验证 | 复用对应版本及范围的工程证据。服务、发布及授权事项在对应输入变化后重验。回归时记录第一个失效点和触发条件，再决定是否扩展验证范围。 |
| 何时收口 | 工程收口核对变更范围、候选版本和复验结果。实服收口另核执行域、正式回执、原键回读、独立重开及下游消费。 |
| 提交推送从哪里起步 | 先回读实际远端分支，按候选文件核对变更是否已入库。当前本地与远端提交各自演进，后续独立批次从实际远端基线构造候选，验证精确文件范围及待发布提交排除条件。 |

### 工程队列

<a id="aw03-scenario-history-decision-evidence"></a>

按下表确定先后。只有范围获批、合同明确、能独立复验的工作才进入实施。上游依赖未满足时，继续核对其他已批准项。

| 优先级与状态 | 责任层及本批改法 | 何时能开工，怎样算做完 |
| --- | --- | --- |
| 2 · 第 2 层 SmartBid 与 AI 对照，已写出，无候选 | `data-entry` 继续直接依赖 `spark-data`。两层运行 snapshot 不合并。SmartBid 不抽包，业务 binding 不搬。 | 对照写在 `notes/research-smartbid-ai-comparison.md`。无代码改动，无候选，未跑 `verify:ai-business-boundaries`。未移动本地 main，未推送。 [证据](archive/ledger/ledger-history-part-12.md#layer2-smartbid-ai-comparison-20261202) |
| 2 · 第 2 层设计会话六块收回，候选已生成，未推送 | 元数据与 Plan、入参、字段、模型、关系和预览的准备与校验回到已经负责这些事的文件。类保留打开、释放、句柄获取和同名公开入口。失败句未改。 | 定向 4 套 278 项通过。`pnpm run typecheck`、`verify:page-design` 退出码 0。候选 `a9febf835e05f6d7cb270f55ae25beb691a0c3d8`，父提交为蓝图工作区切开 `8a60e64`，只含十五个文件，不含 `useDevState` 与 AW-05。未移动本地 main，未推送。 [证据](archive/ledger/ledger-history-part-12.md#layer2-design-session-split-20261202) |
| 2 · 第 2 层蓝图工作区类切开，候选已生成，未推送 | 节点表单、子节点、模块候选、数据空间影响和叶子移动的类型与命令准备拆到同目录五个文件。公开方法仍留在工作区类上。失败句未改。 | 定向 4 套 385 项通过。`pnpm run typecheck`、`verify:page-design`、`verify:project-blueprint-ssot`、`verify:project-planning` 退出码 0。候选 `8a60e64ce505cbae782dc853cbe3642c069d34eb`，父提交为页面文件绑定 `723d08d7`，只含七个文件，不含 AW-05。未移动本地 main，未推送。 [证据](archive/ledger/ledger-history-part-12.md#layer2-blueprint-workspace-split-20261202) |
| 2 · 第 2 层蓝图 owner 持有与页面文件绑定，候选已生成，未推送 | scope 指纹、当前持有的租约和页面文件绑定从 `useDevState` 移入项目服务。保存与恢复编排仍留在页面。失败句未改。 | 定向 3 套 358 项通过。`pnpm run typecheck`、`verify:page-design`、`verify:project-blueprint-ssot` 退出码 0。候选 `723d08d7cbad7ac9e7b4c089dc856fbc7cfe68b2`，父提交为租约候选 `0c563c694`，只含四个文件，不含 AW-05。未移动本地 main，未推送。 [证据](archive/ledger/ledger-history-part-12.md#layer2-blueprint-page-file-binding-20261202) |
| 2 · 第 2 层蓝图 owner 租约，候选已生成，未推送 | 租约登记与代次只由 `BlueprintWorkspaceDataView` 签发。页面不再持有模块级 WeakMap。另一认证上下文不能续接，已被其他工作区接管则失败。 | 定向 3 套 358 项通过。`pnpm run typecheck`、`verify:page-design`、`verify:project-blueprint-ssot` 退出码 0。候选 `0c563c694a8a91636ba008354a5239ff3d4d0c1b`，父提交为第 1 层 `bab3b099`，只含三个文件，不含 AW-05。未移动本地 main，未推送。 [证据](archive/ledger/ledger-history-part-12.md#layer2-blueprint-owner-lease-20261201) |
| 1 · 第 1 层 lowcode-runtime 拆分与 AjaxResult 收严，候选已生成，未推送 | 运行时拆成 http、页面文件、导航和应用入口。导航授权 wire 只由资源 DataView 持有，首次读取才绑定 HTTP。设计资源与流程只接受 Code 200。 | 工作树 typecheck 通过。根 verify 首次因 eslint 堆内存不足退出 134，堆上限提到 8192MB 后退出 0。全量 782 套里 7 项在负载下超时，这 5 个文件单独重跑共 588 项通过。候选 `bab3b09903249d8a451e9e510689ccf0b8be5479`，父提交为当前 `origin/main` `df9200866`，保留同址重入修复，不含 AW-05 与生成物，未移动本地 main，未推送。实服另需授权。 [证据](archive/ledger/ledger-history-part-12.md#layer1-lowcode-runtime-split-20261201) |
| AW-01 · 第 01 包认证请求传输终检，候选提交已生成，未推送，待实服 | 平台门面的登录、退出与续期在实际派发前核原认证证明，原操作已失效时零传输。 | 根门禁与分段全仓 782 套、13,501 项通过。候选提交 `5caaab27f4007b2bc80439c1a7cbed7f158b70c4` 父提交为 `745971842`，只含四个文件，未移动本地 `main`，未推送。部署版须复核正常认证流程及独立重开。 [反例和证据](archive/ledger/ledger-history-part-02.md#aw01-authentication-dispatch-owner-20261130) |
| AW-03 · 正式数据库保存的实际派发归属，隔离候选通过，公共范围待审 | SPARK Data 正式保存请求区分 HTTP 准备失败与已派发后失去回执。执行域失效须在写入适配器前拦截。实际报表删除及无应用企业申请已对照。 | 审定正式请求层和三处现有回归范围。定版核零派发、原捕获结算、原键只读核验和实服独立重开。 [四条反例及复验](archive/ledger/ledger-history-part-01.md#aw03-formal-save-transport-owner-20261130) |
| AW-03 · 公共后置读取筛选归属，工程已验，待入库和实服 | `DataView.requestRefresh` 固定原筛选和查询代次。同步通知改筛选时，未派发的旧读取停止，已派发的旧响应不能作为当前结果确认。 | 按本批明确授权入库。部署版以 `wangtao` 核原业务回执、原键读取、独立重开和下游消费。 [反例和工程证据](archive/ledger/ledger-history-part-01.md#aw03-refresh-filter-revision-20261130) |
| AW-03／第 20 包 · DataView 查询完成通知，隔离候选通过，实施范围待审 | `Loaded` 通知改变筛选、页码或排序后，原加载仍发出 `requestCompleted`，四文件渲染器会执行当前视图配置的完成函数。 | 审定 DataView 的完成通知、独立树结果及三个新增回归文件。保持当前输入正常完成一次，旧查询零完成动作，显式重读仍可完成。 [公共断点与挂载对照](archive/ledger/ledger-history-part-01.md#aw03-query-completion-owner-20261130) |
| AW-01 · 原生复合入口首读，隔离候选通过，待确认修订范围 | 岗位主视图和流程目录跨场景选项视图各有两种同键后继读取被原入口认领的反例。首次失效点是共享宿主等待全部读取后才检查各视图的当前状态。 | 审定共享宿主和两份实际页面回归，合并时保留同文件已有的导航变更。核原首读被替换时入口关闭，以及显式重开、零业务写入和并列区域独立加载。 [原生首读证据](archive/ledger/ledger-history-part-01.md#aw01-native-required-initial-query-20261130) |
| AW-08／第 18 包 · 监控创建人回包归属，工程已验，待入库和实服 | 人员回包入视图前复核原流程页和可读原键。失效时停止接纳，正常可读子集仍可呈现。 | 按本批明确授权入库。对应部署版核现场原查询、姓名、单区重试及办理和详情原键。 [本轮对照及门禁](archive/ledger/ledger-history-part-01.md#aw08-flow-monitor-creator-result-scope-20261130) |
| AW-08 · 第 18 包恢复登记的原目标，已推送，待实服 | 恢复和撤销共用应用、数据库、表的原选择证明。异域登记不能撤销，所选目标已变化时停止原派发或后续列表读取。 | 远端 `a18916b8e` 已回读，固定候选类型、目标 ESLint 及定向回归通过。实服待软删除正式业务键以及原登记和原业务行的独立回读合同。 [本轮证据](archive/ledger/ledger-history-part-01.md#aw08-recovery-registration-target-20261130) |
| 1 · AW-03 场景定义保存，原回执与部分确认候选待审 | **SPARK Data** 区分首派与原批次核验，并保留实际分项。仅切换核验入口时，两路历史会把同一视图的部分落盘误报为全部确认。AI 内联交付另证同一视图的另外一项或同键后来草稿会进入旧交付，丢回执后仍误判全部。 | 确认两路历史、蓝图工具栏、AI 内联交付及公共回执投影的同一实施范围。按原键核验，未知零重发，部分确认须与原目标逐项对照，后到草稿留待显式下一笔。定版后再验正式消费者、ClassModel 与实服。 [原回执及部分结算](archive/ledger/ledger-history-part-01.md#aw03-scenario-history-original-recovery-20261130) [AI 交付反例](archive/ledger/ledger-history-part-01.md#aw03-inline-scene-original-rows-20261130) [拟改范围](plan-spark-data-save-batch-recovery.md#场景定义的原准备批次与结算补充范围待审) |
| 2 · AW-03 应用新增主从保存，工程已验 | 远端 426c34727 实现原主记录确认后三项依附分项回执及回读。新增与编辑沿同一负责人意图检查，新增在根导航暂存后同步复核，再进入原 DataSet 保存。 | 领码科技正式服务仍需具名可恢复样本，验证新增回执、同一项目键下的数据库和负责人及导航根、首位维护人的个人许可、原请求终态及独立重开。 [原新增回执](archive/ledger/ledger-history-part-01.md#aw03-application-phased-original-receipts) |
| 3 · AW-03 维度规则整组编辑，隔离修订通过，公共范围待审 | 保存预检及编辑期在途的正式回填均能按原批次结算。首派前撤回目标、同期用户改值及回填通知中新增的编辑均零派发。组外回填留在本地。 | 批准公共严格保存与编辑期回填运行层后，按现行主仓接入并补正式生成与定版门禁。沿原视图、键、查询范围和分项回执复验部分确认、原结果未知及实服独立重开。 [公共原组复验](archive/ledger/ledger-history-part-01.md#aw03-required-phase-formal-writeback-20261130) [调用方裁定](archive/ledger/ledger-history-part-01.md#aw03-required-phase-consumers) |
| AW-07 · 企业应用及模块授权，现有办理已接入原关系核验 | 远端 fd0565923 已交付原应用授权与模块撤销的范围前置。本批模块撤销在原删除回执之后，按原企业及原关系或节点核有效结果。 | 新授、再授仍须正式关系有无、原键、服务端条件提交与回读合同。验证目标企业独立会话中本人实际获得或失去节点与数据许可。 [模块关系合同缺口](archive/ledger/ledger-history-part-02.md#aw07-module-authority-active-projection-20261130) |
| AW-03 · 第 02、03 包企业默认项目归属，主键与状态工程已验 | 5914 的 tenantEnterprise 按认证企业主键查询。设置、清除、原行回读及登录消费均沿该企业，登录的实际项目切换再核本次正式目录状态。2026-12-07 领码科技冷登录按认证企业主键读取唯一原行，当前未设置默认项目，进入应用目录。参考服务的共享租户开通分支创建默认应用的使用授权，登录落点仍以原企业配置为准。 | 按获准企业配置维护目标验证设置、清除的正式回执及原企业行回读，再独立冷登录验证正式项目和个人菜单。 [原主键改前证据](archive/ledger/ledger-history-part-01.md#aw03-enterprise-default-identity-20261130) |
| AW-08 · 第 20 包历史恢复的版本目录原行，工程已验，待入库和实服 | 恢复动作由当前 PageRuntime 的正式版本视图核原行与版本定位字段。同值复制行、同键重读替换后的旧行均不进入恢复。 | 根门禁和分段全仓 782 套、13,503 项通过。入库待本批明确授权。部署验收须按已获准的版本与工作文件键核实际恢复、原回执及独立重开。 [版本目录反例及回归](archive/ledger/ledger-history-part-01.md#aw08-tool-version-row-proof-20261130) |
| AW-01 · 第 20 包四文件预览的查询生命周期，工程已验，待入库及实服 | 预览的自身 DataView 通知只更新工作区状态。外部定义改变仍撤销原调用，文件与投影在相同预览和执行域内可继续读。 | 按本批明确授权入库。实服对应同一版本验证工作稿预览、同实例连续读取及重开。 [本轮证据](archive/ledger/ledger-history-part-02.md#aw01-preview-own-revision-20261130) |
| AW-03 · 第 20 包目录删除与创建补偿，主仓已实施，根门禁及分段回归已验 | 文件操作层只续办原删除。工作正文有暂存或原上传待核时，清理不上传或覆盖草稿。蓝图解绑前后使用同一检查，原文件删除未知按原批次核验。 | 按本批明确授权入库。实服需指定当前人、测试工具和可恢复文件，并按原键核回执、独立重开及条件删除。 [本轮证据](archive/ledger/ledger-history-part-01.md#aw03-tool-file-cleanup-preserves-drafts-20261130) |
| AW-03 · 明确未应用的原草稿清理，隔离修订通过，公共范围待审 | 报表取消、维度规则放弃及原生文件注册复核原批次草稿。第 03 包的取消、重申、独立申请、内嵌申请和审核另证实，旧请求明确失败后按行键清理会删除同键后来草稿。 | 统一审定 SPARK Data 原批次清理及 `saveRecord` 的适用范围。同步核申请表单保留和其他按行键清理的入口。原生文件注册还需批准可达的清理动作。定版后执行公共及宿主门禁，再做适用实服验收。 [同步事件对照](archive/ledger/ledger-history-part-01.md#aw03-file-registration-cleanup-late-edit-20261130) [注册挂载证据](archive/ledger/ledger-history-part-01.md#aw03-file-registration-not-applied-cleanup) [第 03 包单行对照](archive/ledger/ledger-history-part-01.md#aw03-application-auth-original-draft-cleanup-20261130) |
| AW-08 · SmartBid 正文项目和递交事项读取，隔离修订通过，待范围确认 | Page11 的正文初始化、当前项目头、分册策划、首候选及候选比对可能把同键后来结果当作本次读取。Page09 的递交事项与 Page11 共用同一读取器。 | 审定四份宿主及领域源码与既有回归范围，复用 DataView 本次读取结果，不扩接口。定版核失效后零后续查询、显式重读及实际按钮，再按正式来源逐项验收。 [原查询及实挂载按钮](archive/ledger/ledger-history-part-02.md#aw08-smartbid-project-obligation-read-20261130) |
| AW-08 · 第 16 包已显示的节点授权失效，待确认保存范围 | 原节点被移除或由同键新查询替换时，授权面板仍消费旧结果。面板保存和整页保存均可在请求准备后派发旧授权。 | 审定审批设计宿主、面板、整页保存和正式保存 owner 的同一次原节点证明。首次派发前失效须零传输、保留草稿，已派发的原提交只核原回执。 [两入口隔离证据](archive/ledger/ledger-history-part-02.md#aw08-approval-node-auth-after-acceptance-20261130) |
| AW-03 · 第 20 包工具及场景原快照恢复，隔离修订通过，日志合同待审 | 工具快照回执丢失后，工作稿变化会阻断原核验。当前草稿未保存或 Plan 读取失败也会阻断原场景快照核验。 | 审定发布日志的逐文件原摘要及原工作台恢复入口。工作稿变化时本次动作只读核验原快照，另一次明确发布才处理新稿。定版复验旧日志、缺失及异字节、独立重开与零重发。 [发布恢复证据](archive/ledger/ledger-history-part-01.md#aw03-publication-snapshot-recovery-after-work-change-20261130) |
| 独立候选 · AW-01 共享消息流与 Agent 原连接归属，待范围放行 | 平台会话、共享 SSE、通知及设计宿主按原证明接纳。原流结束时 Agent 保留可归属的启动回执，替代流同键事件不执行。工具回传等待本次握手。 | 确认会话观察、通知、共享桥接、Agent 和设计宿主范围后成组接入。远端定版时排除 AW-05 Plan v2 预检差异，再验应用壳、项目策划、页面设计、SmartBid 实服派发和原键核验。 [Agent 和 SmartBid 合版对照](archive/ledger/ledger-history-part-01.md#aw01-sse-agent-original-connection-20261130) [原归属证据](archive/ledger/ledger-history-part-01.md#aw01-realtime-lifetime-candidate) |
| AW-01 · 跨应用切换中的同址重进，已推送并复验 | 同址 `push`、`replace` 在切换期间重入原守卫，保留原浏览器条目。无在途提交时保留原重复语义，独立回归覆盖第三个导航意图。 | 当前定版构建从正式元数据管理和 SmartBid 入口验证菜单在途、请求域恢复及前进后退。部署站点的版本对应关系继续列在独立验收。 [本批记录](plan-application-navigation-scope-recovery.md#2026-12-06-应用切换的实际浏览器复验) |

同类保存复用一套反例：首派前撤回、明确拒绝、部分确认、丢回执、确认后回读失败、晚到草稿。每次只复验变动的合同与受影响的消费者。首次失效位置相同的入口，用同一 AW 编号归并。

关系保存和级联保存已分别进入远端 `3dcb61756`、`bd3ecaf12`，生产文件和回归与各自本地提交逐文件一致。当前实际远端 `main` 为 `745971842`，在 `a18916b8e` 上普通快进了 JSON／Excel 目录回读五个文件。`a18916b8e` 已含注册续办修订、半结构化回执 ClassModel 更新、Plan v1 预检及第 18 包恢复登记原目标修订。待发布的 Plan v2 `7df78e88b` 仍在本地。

### 独立验收与外部依赖

| 状态 | 谁提供什么 | 收口条件 |
| --- | --- | --- |
| **AW-01 启动直链与应用切换恢复 · 已推送，待部署版确认及实服** | 启动 `0a02ae27a` 与浏览器历史 `736f6dcce` 均在当前远端。发布方提供获准前端地址及对应构建号或部署提交。仓内配置的网关根地址未返回 AppWorks 前端入口。 | 在定版上用领码科技 `wangtao` 冷开 D99 流程监控的伴随详情原链接，核正式导航、执行域、新实例及两项原键。再验前进后退、选择失败与授权导航读取失败、目录恢复后重试及未登录落点。 [部署核对](archive/ledger/ledger-history-part-01.md#aw01-navigation-deployment-proof-20261130) [启动与运行证据](archive/ledger/ledger-history-part-01.md#application-navigation-entry-ownership-20261125) |
| **AW-03 工作文件原回执 · 已推送，待实服** | 工作台业务责任方在实服写入获准后指定测试工具、工作文件及可恢复版本。远端工程提交为 `031592aff`。 | 普通保存及历史恢复以同一原文件尝试核验，确认一次写入、原批次结清，独立新实例按正式文件键重开并消费。 [工程证据](archive/ledger/ledger-history-part-01.md#aw03-working-file-original-journal) |
| **AW-03 报表绑定 · 已推送，待实服** | 报表业务责任方在实服写入获准后指定测试报表及启用版本。远端工程提交为 `0e711d3fd`。 | 两表原回执均可核，新实例按报表和版本原键回读，下游实际消费。 [工程与实服出口](archive/ledger/ledger-history-part-01.md#aw03-report-model-binding-readback) |
| **AW-03 数据空间原回执与工作 Plan 续办 · 原回执已推送，Plan 字段权限待修订** | 远端 `b45f8a2e1` 已覆盖原回执和独立续办。第 04 包隔离复现空间、模型、字段、旧格式关系的生成输入不可读，或原查询在文件派发前被替换时仍写出工作 Plan。候选使用原 DataView 结果和实际所用字段的读取证明，13 个新增对照全部通过。数据空间宿主责任方需确认独立修订范围和回归归属，适配文件同时承载 AW-05 Plan v2。 | 原元数据只派发一次。生成所需字段不可读或原查询被替换时，保持原回执、Plan 待续办且零文件写入。恢复后只续写 Plan，独立重开核原模型、视图和关系。文件已派发而回执丢失时，只读核原尝试。 [已有工程证据](archive/ledger/ledger-history-part-01.md#aw03-metadata-canonical-verification) [本轮字段权限反例](archive/ledger/ledger-history-part-01.md#aw03-runtime-plan-metadata-field-permission-20261130) |
| **第 02 包蓝图文档导出 · 待任务合同** | 文档服务方提供能跨实例核验的原请求键、提交终态及生成文件定位。应用管理和蓝图工作台共用同一接点。 | 首次提交丢回执后，两路入口均能按同一原键核验，零新增任务。已完成任务按原文件键独立下载和核对，明确未提交才允许重新发起。 [两入口反例](archive/ledger/ledger-history-part-10.md#blueprint-document-original-task) |
| **D99 既有坏 Plan 精确恢复 · 待服务合同** | 元数据责任方确认异常字段身份与引用。文件服务责任方提供原文件版本来源、服务端条件替换合同及可复验的原文件恢复定位。现有文件摘要只核字节。 | 候选先过严格解析和实际装配。服务合同先验原版本过期时拒绝且当前文件不变，再对获准目标替换一次，按同一原键独立重开。 [D99 诊断与接续条件](archive/ledger/ledger-history-part-02.md#d99-code-receipt-plan-metadata-reconciliation-20261125) |
| **AW-05 Plan v2 · 待发布** | 远端 `7c6192306` 已含 Plan v1 树标签预检。基于该提交形成的 v2 独立候选留在仓内隔离目录，尚未推送。定向、生产构建、根门禁和 13,400 项全量回归均通过。发布负责人仍须提供目标构建、读取端升级和新版写入启用顺序。 | 先用定版候选验显式树标签的失真配置被挡住，再升级读取端。同一授权入口分别冷开旧版和新版，布局按原键读回，重开零命令派发，再启用新版写入。 [发布条件](archive/ledger/ledger-history-part-02.md#aw05-plan-view-control-roundtrip-20261128) [独立候选](archive/ledger/ledger-history-part-02.md#aw05-tree-label-release-boundary) |
| **第 16 包审批、关联第 18 包流程监控 · 办理待服务** | 工作台模型与源服务责任方确认 `WFOBJ_FLOW_FORM` 逐表单行的正式唯一键和物理约束，提供同一实例含多个表单的样本，并同步修正来源和模型声明。节点授权及监控重试已入远端，监控详情有按键独立只读证据。 | 先在 D99 同一授权入口冷装配实际工作台，验证待办和办理均到达各自的首次正式读取。再分别验节点授权、办理回执、原键重开和监控消费。 [工作台失败边界](archive/ledger/ledger-history-part-01.md#d99-approval-workbench-source-key-20261125) [监控工程与只读证据](archive/ledger/ledger-history-part-01.md#flow-monitor-creator-retry-20261129) |
| **第 18 包数据恢复 · 待服务** | 恢复服务及正式模型责任方提供软删除源行正式业务键、执行域内唯一性证明和原业务行精确回读合同。 | 按原登记键独立核状态 0／1，再按原业务键核恢复、撤销和下游读取。正式写入另行批准。 [源与登记证据](archive/ledger/ledger-history-part-01.md#aw03-data-recovery-paired-readback-20261129) [原目标约束](archive/ledger/ledger-history-part-01.md#aw08-recovery-registration-target-20261130) |
| **第 14、18 包新增入口 · 四项已接，概览和日志待场景** | 渠道概览已有原场景键，数据空间方补正式模型和工作 Plan。日志节点先由蓝图及数据空间责任方绑定正式场景，服务方分别提供搜索、TraceId 链路、队列读取的个人权限与命名视图合同。 | 保留两个原 URL 和节点键。补齐来源后，通过实际登记进入各自场景，验一次原范围筛选及链路原键回读。四个已接小程序入口保留现有回归。 [六入口现状](archive/ledger/ledger-history-part-03.md#d99-added-entries-current-routing) |
| **SmartBid Page08 → Page11 · 待工作场景及宿主接入** | 项目数据与服务责任方先确认阶段值和空指针语义。数据空间按范围、冻结依据、移交三组交付 8 个命名视图，任务责任方提供原签收来源，再接正式 Page08 宿主。 | Page08 按原项目回查，当前作者明确选择可读草稿，Page11 独立重开按原项目与原草稿键重新验权。 [原键回包](archive/ledger/ledger-history-part-02.md#d849-page08-formal-scope-projection) [工作与发布对照](archive/ledger/ledger-history-part-02.md#d849-page08-working-published-handoff) |
| **SmartBid Page11–13 · 待模型、发布及授权** | 模型责任方先落实 D3 的 `SaveReceipt`、`SubmissionAttempt` 登记或授权；数据空间与发布负责人补原请求视图及发布。授权负责人给出 Page12 当前人的入口决定。 | 同版证明正式发布入口、原请求终态、按键独立重开及下游消费。 [模型目录](archive/ledger/ledger-history-part-03.md#d849-formal-model-directory-gate) [正式链路](archive/ledger/ledger-history-part-01.md#d849-parent-child-acceptance-evidence-20261128) |
| **SmartBid Page14 · 原截止回读工程已入库，待入口及数据** | 授权方先确认当前人的正式节点。数据空间责任方提供 `SubmissionReconciliation@originalDeadline`，截止责任方提供同范围的渠道凭据、义务及履行证据。原办理、接收凭据和阶段结果各按现行视图合同交付。 | 同一发布版冷开后逐个触发四个正式读取按钮，核原键及零写入。缺渠道证据时只确认原截止时点和待核义务。 [原截止回读](archive/ledger/ledger-history-part-03.md#smartbid-page14-deadline-read-20261127) [四项验收](archive/ledger/ledger-history-part-01.md#d849-parent-child-acceptance-evidence-20261128) |
| **SmartBid Page15 · 原结果读取已入库，待原请求交接、模型及发布** | Page15 宿主与动作 43/44 责任方明确已授权的原请求来源，以及回执丢失后如何交接原项目、原请求键、原摘要和适用的检查键或问题键及预期版本。模型责任方落实 `CheckFinding` 正式主键与个人授权，数据空间和发布责任方给两个正式节点各自发布版装配 `originalFindingRegistration` 和 `originalRecheckResult`，提供原登记、原复验授权样本各一条。 | 从原尝试独立进入两个正式节点并回读同笔结果，核查询身份、精确原键及零重发。普通菜单保持可开，错项目、错摘要或字段无权拒绝，完整空结果保持未知。 [原结果回查](archive/ledger/ledger-history-part-01.md#aw05-page15-original-results) [本轮入口对照](archive/ledger/ledger-history-part-01.md#aw05-page15-recovery-entry-context-20261130) |
| **SmartBid Page19 · 当前指针筛选归属已修订，实服待模型及回执** | 领码科技复核 D849 正式发布 READY，当前主场景已装配九个模型。仍缺 ConfigChannel@currentChannel、ConfigVersion@originalVersion、ConfigurationRelease@originalRelease 三个授权绑定。服务方补精确查询零行与拒绝访问的区别、条件提交和原请求回执。 | 当前按钮隔离验证启用、停用、精确空结果及附加条件零派发。模型和发布补齐后，用当前人独立重开，核正式决定、条件提交、原回执和下游选版。 [实际按钮和实服复核](../artifacts/.responsibility-layout-implementation/f-smart-bid-current-channel-proof-release/stage-log.md) |
| **五层治理 · 待部署、服务** | 部署方给出平台应用清单、领码稳定租户键和逐应用委派证据；平台服务方补个人无应用入口、原申请条件提交、可授权的拒绝原因归属及共享撤销合同。 | 按应用回读委派；申请方与审核方按同一正式键独立重开，逐项核同笔决定、可读拒绝原因及其来源；撤销在既有实例下次访问及新实例均有效。 [治理依赖](archive/ledger/ledger-history-part-02.md#governance-directory-application-auth-20261125) [拒绝原因回读](archive/ledger/ledger-history-part-02.md#aw07-app-auth-rejection-reason-readback-20261130) |

### 交接索引

- [问题清单与统一改法](archive/ledger/ledger-history-part-01.md#问题清单与统一改法)用 AW 编号查责任层和公共修复点，同类问题回到原编号。
- [20 个业务包验收表](archive/ledger/ledger-history-part-10.md#appworks-20-package-acceptance)记录正式业务入口、验收终点和缺失条件。
- [保存批次索引](archive/ledger/ledger-history-part-01.md#aw03-save-consumer-inventory)用于复用已核验的消费者、反例和证据。

首页只更新会改变排期或验收的事实。证据摘要只保留适用入口与版本、决定下一步的结果和复验触发条件。日志、夹具和原始输出留在原位置，通过证据索引追溯。

## 历史证据归档

台账原“历史依据与详细证据”及其后的全部章节已原文切出到 `notes/archive/ledger/`，按原顺序分块，章节标题、锚点和正文未改，只重写了相对链接。归档不再更新，仍可作历史证据引用，是否现行以当前源码与实服回读为准；新的批次与交接只写在本文件的看板里。

- [ledger-history-part-01.md](archive/ledger/ledger-history-part-01.md)：历史依据与详细证据（454 KB）
- [ledger-history-part-02.md](archive/ledger/ledger-history-part-02.md)：2026-11-26 第 17 包标准人员选择的取消和清空（455 KB）
- [ledger-history-part-03.md](archive/ledger/ledger-history-part-03.md)：2026-11-25 D99 同路径系统页的主场景复核（450 KB）
- [ledger-history-part-04.md](archive/ledger/ledger-history-part-04.md)：已核删除范围（453 KB）
- [ledger-history-part-05.md](archive/ledger/ledger-history-part-05.md)：2026-10-26 B2 TableAndView 旧路径 Router alias（450 KB）
- [ledger-history-part-06.md](archive/ledger/ledger-history-part-06.md)：2026-10-29 PageTool DataView 查询入口与命令 owner 复核（453 KB）
- [ledger-history-part-07.md](archive/ledger/ledger-history-part-07.md)：2026-11-02 分类新增、按行取消与独立目录保存（450 KB）
- [ledger-history-part-08.md](archive/ledger/ledger-history-part-08.md)：2026-11-05 merge输出结构正式引用检查（452 KB）
- [ledger-history-part-09.md](archive/ledger/ledger-history-part-09.md)：2026-11-07 模板最终Added空值纠偏及实服补验（未提交）（477 KB）
- [ledger-history-part-10.md](archive/ledger/ledger-history-part-10.md)：2026-11-14 S4 Agent 工作流整目录删除命令（CW 续）（579 KB）
- [ledger-history-part-11.md](archive/ledger/ledger-history-part-11.md)：I13 流程目录新建语义接续（2026-11-17，implementing）（635 KB）
- [ledger-history-part-12.md](archive/ledger/ledger-history-part-12.md)：四文件统一验收口径（80 KB）
