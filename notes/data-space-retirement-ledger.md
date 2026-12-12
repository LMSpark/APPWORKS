# AppWorks 实施与验收台账

## 长期目标与执行授权

2026-12-12 已将 22 份旧专题计划与 3 份研读移交到[工作包承接索引](../docs/architecture/appworks-project-planning/legacy-acceptance-crosswalk.md#5-既有执行与取证资料)。旧文和原章节从固定 Git 提交读取。历史批次中关于暂留旧文件的决定由此次清理接续。N7、N8 的到期复查、未签收分项和 A–F 恢复条件均保留。

完成 AppWorks 全部 20 个业务包及当前新增正式入口、四文件交付、SmartBid 正式交付和五层治理。本台账是唯一进度与验收记录。目标范围沿用[完整 20 包验收表](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-10.md#appworks-20-package-acceptance)，治理和 SmartBid 的正式服务前置列在本页看板。

| 执行决策 | 本轮如何处理 |
| --- | --- |
| 领取阶段 | 每轮推进一个完整业务阶段。先排平台和 SPARK Data 公共断点，再选正式合同明确、属于定案范围且能独立回归的业务阶段，最后安排已授权的实服闭环。开工前核当前分支、远端、暂存与工作树、台账、现行计划、合同、文件范围和验证基线。多个在途事项争用同一范围时，先确定唯一实施项。 |
| 同类缺陷 | 按首次失效点用同一组反例盘点正式消费者，在责任层成组修复。保存归属、实际派发、原回执与按键回读沿 SPARK Data DataTable → DataView owner。各宿主消费该结果并呈现自己的业务状态。只读调查可以并行，共享文件由一人修改，高能力模型用于跨包、服务合同及复杂归因。 |
| 授权与止损 | 按根规约第 12 节「有界推进」执行：每批对应一个用户排定的工作令，写明来源条目、可改范围、退出条件和预算，达到即汇报并停止，不自行开始下一工作令。改后立即从实际入口烟测，失败当批定位、修复、复测。每批跑定向及受影响消费者测试，全量只在工作令出口对定版候选运行一次。剩余事项只依赖服务合同、实服样本或授权时，登记责任方、缺失项、受影响操作和恢复条件后停止，不到工作包矩阵外找本地工作。工作令出口只提交本批已验改动，推送后比对本地与远端提交哈希。实际入口烟测使用指定领码科技账号，凭据不写入目标、台账或证据。实服写入先核当前人、执行域、正式目标、适用授权、回执、回读、重开与恢复方式。 |
| 工作边界 | 只在主仓工作，保护共享工作树，只清理本批可重建的具名临时文件和批准的淘汰实现。不使用额外 worktree、破坏性 Git 清理或 Chrome。不改、编译、启动或部署 Java，不启动持久 Node 服务。凭据只经安全临时注入。 |
| 工程与业务出口 | 工程验收以定版源码、正式消费者、变更指纹和适用门禁为准。优先复用仍对应当前版本、范围与输入的证据。业务验收逐项核当前人和执行域、实际派发、正式分项回执、原键精确回读、独立重开与下游消费，同时验证部分成功、未知结果零重发和恢复。所有适用项取得业务证据且关键旁路、合同缺口与重复派发风险收口后，才完成整体目标。 |

## 工作包矩阵（G2 本地范围已确认）

2026-12-08 以 Windows 主仓 `main@a64fd59d0` 和现有未提交候选为基线，暂存为零，未见其它运行中的本仓验证进程。保留[完整 20 包](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-10.md#appworks-20-package-acceptance)及原 [G2 盘点](https://github.com/LMSpark/spark-view-vue/blob/eee6bd5de4faf17bbc122b2790de3fa8b65a520b/notes/research-course-correction-inventory.md)。按正式入口、当前实现与适用证据排入下方工作令。WO-04 目录联接沿用 12/12，WO-05 沿用定版全量通过，WO-06 保留全量退出 1 和单项复验通过。

| 包 | 当前本地排期及判定 | 阶段剩余输入与责任 |
| --- | --- | --- |
| 01 宿主与系统入口 | WO-05、WO-07 本地已验。已保存导航与个人授权、配置页装配复核各沿原调用链。 | A、D。发布方给部署地址、构建号和授权直链。企业责任方给非空默认项目及普通成员冷登录样本。 |
| 02 应用、菜单与蓝图 | WO-02 默认库及关联库选择已通过合并候选工程验收。DOCX 上传及绑定仍到显式拒绝入口。 | A、C、D、F。服务方补企业域负责人来源、引用键、正式附件及 Agent 接纳合同，以及文档原任务和产物。[文档合同复核](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-03.md#appworks-docx-contract-checkpoint) |
| 03 企业与应用申请 | 复用 WO-01、04 本地证据。 | B、D、E。服务方补初始化终态、跨企业同一请求键和条件审核。部署方补初始委派逐应用回读。 |
| 04 数据空间设计 | WO-08、WO-10 本地已验同模型树视图保真。WO-11 本地已验整表解绑后的新 Plan 模型范围与发布拦截。 | F。服务方补固定版来源、字段变更条件和正式发布后下游消费。 |
| 05 数据库与表视图 | 历史泛列的复制及同步已有命令实现与消费者用例，具体剩余交互待决。 | F。数据库服务方补跨页稳定键、DDL 及同步分项回执，先按原物理对象读回。 |
| 06 字典 | 整删当前由正式工作区显式拒绝，依赖完整范围和并发合同。 | F。字典服务方补完整引用和条件删除，验定义、条目及被引用反馈。 |
| 07 维度设计 | S2 已合并引用读取。维度来源、事件及策略回读已有本地证据。 | F。维度服务方补归属、并发版本、启用及生产投影。 |
| 08 编码 | 整方案删除未确认完整引用。 | F。编码服务方补规则授权、持久依赖以及正式领码回执。 |
| 09 逻辑视图 | 目录已提示现有视图重命名限制，整删和其他发布类型依赖正式合同。 | F。服务方补 `SaveView` 原请求终态、支持的发布类型、持久引用及条件删除。 |
| 10 数据工作流 | 触发表选择及触发条件配置已有原入口。整流删除与执行缺合同。 | F。服务方补正式建行领码、整流引用、触发执行及 merge 的终态。 |
| 11 JSON 与文件 | JSON 整定义删除须核下游、文件与定义各自回执。 | F。服务方补持久引用、原数字登记键及企业域文件范围。 |
| 12 Excel 导入 | 叶配置删除已接原范围。含 `lookup` 的旧版式可读原文，普通编辑保持原字节，清空须经显式动作及原配置保存。 | F。导入服务方补整方案依赖、版式查找与可读来源、规则版本和结果键，并明确原配置的条件更新或冲突回执。 |
| 13 PDF 专题 | 历史盘点中的读取归属需分执行准备、历史及恢复复核。当前恢复已捕获原视图与请求／任务身份。 | F。服务方补跨实例任务映射、原请求终态以及规则删除合同。 |
| 14 外部服务 API | 原命令与已有小程序入口沿现行证据。 | A、F。服务和数据空间责任方提供概览正式模型、Plan 及动作授权。 |
| 15 报表 | 报表头、版本入口已登记。设计与查看缺获准引擎和正式入口关系。 | F。报表负责人给 ReportHost 版本、原授权预览及模板导出合同。 |
| 16 业务审批流程 | WO-09 已验正式流程设计字段编辑、回执与独立重开。WO-06 目录沿已有定向与全量记录。 | F。审批服务方补正式表单候选、关联约束、`WFOBJ_FLOW_FORM` 唯一键及流程目录原请求终态。 |
| 17 组织、岗位与用户 | 旧盘点列的机构树、含下级和未分配已回到原入口，复用现行证据。 | C、E。企业与服务方确认唯一主数据项目、任职正式键／防重及共享与撤销。 |
| 18 系统运维 | BUG 写回和缓存核验须分别按明确目标及回执复验，泛列差距待决。 | F。资源责任方补软删除业务键、日志模型、缓存可恢复样本及发布版。 |
| 19 治理与授权裁决 | 脱敏维护已有正式页面。引用保护的完整范围与服务运行裁决仍待核。 | B、E。部署方补委派证据，服务方补当前人入口、完整引用和撤销合同。 |
| 20 工作台与四文件 | WO-07、WO-08、WO-10 本地已验装配来源与树配置保真。WO-11 本地已验解绑候选在首次归档前的拦截。四文件推广按具体登记、原消费者及现有发布样本对照。 | A、F。发布方补非标书正式发布样本、留存版本与条件提交、Plan v2 读取端版本。 Agent 首稿与整目录删除的正式条件、原命令及独立宿主消费分别待核。 [AT-17 Agent 取证](formal-acceptance-recovery.md#一有材料的分项先验) |

### G2 本地工作令队列

| 顺序 | 来源与阶段 | 可改范围 | 退出条件及预算 |
| --- | --- | --- | --- |
| WO-07 页面装配来源复核 | 第 01、20 包，A、F。旧公开回调断链及包检查阻断。[复核](https://github.com/LMSpark/spark-view-vue/blob/eee6bd5de4faf17bbc122b2790de3fa8b65a520b/notes/research-course-correction-inventory.md) | `spark-project-model` 的 `PageRuntime`、本包和实际发布路由回归、正式生成声明 | 旧名仍在场景装配后、交付前执行，拒绝时零交付；双名只调用现行回调；失效代次释放所装配场景。项目模型与组件类型、原发布入口、工程门禁及定版全量。1 批。 |
| WO-08 发布 Plan 树配置保真 | 第 04、20 包，F。保存和发布共同预检漏掉树查询及候选对照。[前期反例](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-02.md#aw05-tree-query-contract-roundtrip) | `spark-data/runtime-data-set-plan`、原设计生成和工作台发布入口、对应测试及生成声明 | 树节点身份、父字段、子标记和查询配置须从工作视图到候选再到独立重开保持语义。现有格式无表达时诊断到具体命名视图，拒绝错误新发布；旧 Plan 保持原读取。运行包与生成、发布消费者定向，工程门禁及定版全量。2 批。 |
| WO-09 流程设计正式字段编辑 | 第 16 包，F。6E462 已登记连线 `submitType` 与关联表单字段，原面板部分不可达。[连线](../src/views/features/workflow/flow-model/design/ui/edge-panel/flow-design-edge-panel.vue) · [表单](../src/views/features/workflow/flow-model/design/ui/form-panel/flow-design-form-panel.vue) | 现行流程设计连线、关联表单面板及原正式保存消费者、测试和生成声明 | 使用同一 DataView 和正式选项补齐已登记的编辑字段，核当前原关系、字段许可、原回执和独立重开。表单新增与删除等原关系管理待候选及引用合同。工程门禁及定版全量。1 批。 |
| WO-10 v1 已删除树视图的发布预检 | 第 04、20 包，F。WO-08 后复现同模型已删除树仍可随旧 Plan 切换发布指针。[隔离对照](../artifacts/appworks-implementation-takeover/g2-removed-tree-view-workbench.log) | 现有 `spark-data/runtime-data-set-plan` 预检、包级和原工作台回归、适用生成声明 | 工作定义、正式模型与运行命名视图按同一身份对照，旧候选滞留的树阻止新发布。核首读、装配后和指针前，保留合法普通表、默认别名及旧版冷读。包类型、跨层、工程门禁和一次定版全量。1 批，本地已验收。 |
| WO-11 原生工作绑定的 Plan 范围 | 第 04、20 包，F。已排定实施一批。[工作令与隔离对照](https://github.com/LMSpark/spark-view-vue/blob/eee6bd5de4faf17bbc122b2790de3fa8b65a520b/notes/plan-bounded-delivery-course-correction.md#2026-12-09-解除模型绑定后的-plan-范围) | SPARK Data Plan 生成及共同发布预检、包与原工作台回归、适用生成声明 | 仅投影正式绑定模型与字段，保留有效关系与旧版独立读取。已解除、缺失、注册名不一致在新发布时明确失败。定向、跨层、工程门禁和一次定版全量。 |

**RC-03 与 WO-11 提交拆分。** RC-03 的源码、测试与查询声明分片归 `d8c6712de`，WO-11 的源码、测试与 Plan builder 声明分片归 `4c6d179ff`。共用 ClassModel 索引、语义缺口报告及同一次正式生成刷新的依赖分片统一归入后续产物提交。合并候选的 17 个输入文件及 7 份验收日志与留存的 SHA-256 全部一致。交付以最终产物提交在三个远端的独立回读为准。

**2026-12-09 三远端交付回读。** `origin/main`、`gitlab/1031`、`github/master` 分别以 `git ls-remote --exit-code` 查询完整分支引用，三项均退出 0，均返回 `60752377430d17c85a56913d63cd85b3367079ce`。该提交包含 RC-03、WO-11 与同一次正式生成的完整 ClassModel 产物。A–F 实服恢复条件沿用下表，本批实服业务请求为零。

**WO-11 本地验收。** SPARK Data 按已保存的原生工作定义限定新 Plan 模型和字段，关系端点按正式模型名投影。发布在首次归档前拒绝含解绑模型的旧 Plan，以及新 Plan 中引用已解绑默认视图的页面。包／工作台跨层 51＋172 项、设计和运行消费者合计 152 项（含包级 51 项）、包类型、ClassModel 正式生成与根门禁均退出 0。定版全量 849 套、14,587 项，退出 0，用时 798.80 秒。主仓含并行改动与共用生成索引，本批候选未单独提交或推送。F 的正式部署、非标书发布后四文件独立消费、Plan v2 服务读取版本和指针条件提交仍待服务方，实服请求为零。[跨层](../artifacts/appworks-implementation-takeover/wo-11-cross-layer.log) · [定向](../artifacts/appworks-implementation-takeover/wo-11-targeted.log) · [门禁](../artifacts/appworks-implementation-takeover/wo-11-verify.log) · [全量](../artifacts/appworks-implementation-takeover/wo-11-full.log)

**历史自评待决。** 第 04、05、10、13、17、18、20 包的宽泛历史条目里已有现行实现或较新证据。以尚存的具体入口缺口和正式消费者为依据继续验收。第 06、08–12、15、19 包中受服务、运行引擎或引用约束的事项见各行。其余可后置加固另行排定。

### 全仓冗余清理接续事项

2026-12-10 用户确认登记移交清单 N1–N9，并排定 N1 的维度目录引用回读一批。沿用上方 20 个工作包和 A–F 恢复条件。[前轮方案与实施记录](https://github.com/LMSpark/spark-view-vue/blob/eee6bd5de4faf17bbc122b2790de3fa8b65a520b/notes/plan-whole-repo-redundancy-cleanup.md)

| 编号 | 范围与退出条件 | 当前排期及依赖 |
| --- | --- | --- |
| N1 | 逐处核对完整性语义。将当前正式查询中可等价收敛的判断交给 `DataView.isCompleteResult`，记录保留的分页、诊断、wire 及快照用法。 | 已验维度目录引用、组织登记、上级编号和运营号的空结果。本地 44 个原命中行现为 40 行。逻辑视图五处计数声明分别用于接纳原结果、复用含草稿的元数据视图或保护输出暂存，均已核实保留依据。[逐处研读](../artifacts/appworks-implementation-takeover/n1-completeness-inventory/review-notes.md) |
| N2 | 逐处核对独立查询的持有范围、名称与控制流。只迁移可由 `withQueryView` 保持业务语义和释放行为的独立回读。 | 本地 69 次调用已核定。其中 20 次已迁移，当前 36 行、49 次直接调用，分别为跨次会话或捕获 35 次、联合查询或跨助手持有 11 次及有同名保护的固定视图 3 次。[逐调用盘点](../artifacts/appworks-implementation-takeover/n2-query-lifecycle-inventory/call-lifecycle.tsv) · [定版口径与固定名称](../artifacts/appworks-implementation-takeover/n2-formal-query-lifetimes/final-inventory.txt) |
| N3 | 复扫剩余重复簇，逐项记录所属层、业务语义及共享条件。对获准的同层等价候选完成消费方回归。 | 原 36 组中 17 组合并（含首批第 06 组），2 组已共用，17 组保留领域合同；页面工具发布摘要单独计。[逐组处置](../artifacts/appworks-implementation-takeover/n1-n3-shared-consumers/cluster-outcomes.tsv) [原始簇逐项续查](../artifacts/appworks-implementation-takeover/n3-duplicate-body-inventory/rc05-original-cluster-decisions.md) |
| N4 | 在已获准工作令触及的文件内，核查声明式配置、公共入口及实际引用后移除可证多余的导出。 | 原扫描 213 项。随已排工作令累计收窄 16 个导出，其中第 18 批收窄目录装配模块内部使用的四个常量；196 个仍为导出声明。另 1 项 resolvedEndpoint 经源码核实是 CrudService 方法体内的局部变量，原扫描误计。[前阶段逐项核对](../artifacts/appworks-implementation-takeover/n1-n3-shared-consumers/exports-final.tsv) · [本批四项](../artifacts/appworks-implementation-takeover/n5-database-view-application-picker/n4-touched.tsv) · [原始候选](../artifacts/appworks-implementation-takeover/n4-export-candidate-inventory/rc01-original-local-export-candidates.tsv) |
| N5 | 核对页面对话框、选择器及标准组件的合同。 | 41 个候选中，37 个使用标准对话框，4 个 Excel 控制器由宿主渲染。第 18 批已完成数据库视图设计的应用选择器迁移与本地验收。其余入口已有标准组件或持有独立领域合同，保留依据见下文。[方案、源码与验收](#n5-picker-design) |
| N6 | 按接口、字典、人员主数据核对现有三类测试夹具，记录合并或保留的行为依据。 | 只读核对完成，保留三类夹具。接口命令失败、字典排序和写后回执、人员多主键分页具有不同测试需求。组织夹具已复用接口提供方的 `ApiBackend`。[保留依据](../artifacts/appworks-implementation-takeover/n6-test-transport-review/contract-notes.md) |
| N7 | RC-08 候选计划先核 30 天存活和现有引用，证据迁入台账后验证原链接及锚点，再清理获准移除的计划。 | 第 17 批已迁移两个旧计划的证据和入链，核通 11 处链接，旧版可从 Git 读取。流程监控计划等 2027-01-06 回填，维度目录的同期回填继续由度量台账跟踪。流程模型目录的证据已归并，原计划已转 Git 回查，2027-01-05 和 2027-01-07 的复查按期回填。[引用核验](../artifacts/appworks-implementation-takeover/n1-n3-shared-consumers/n7-links.log) [到期前引用盘点](../artifacts/appworks-implementation-takeover/rc08-references/readback-plan.md) [流程模型目录核验](#flow-model-directory-save-recovery) |
| N8 | 核对全仓冗余清理的原提交、后续差异与实际消费者，回填度量台账中的 30 天存活。 | 2027-01-08 到期，已留存八个原提交的完整哈希及改动范围。[Git 基线](../artifacts/appworks-implementation-takeover/rc08-references/survival-baselines.tsv) |
| N9 | 依据 A–F 恢复表，以正式合同、获准样本、原入口和独立回读完成实服验收。 | 等相应责任方补材料，沿已有工作包恢复。 |

<a id="n5-picker-design"></a>

**N5 实施与验收 · 数据库视图设计的应用选择**

迁移前，视图设计页从应用目录的选中行取应用键，从视图目录取目标视图键，随后只暂存该视图的 `modid`。页面按 `modid` 在应用目录当前页找展示名称，找不到时显示键。标准选择器会独占候选视图，首次打开时重置查询，并按原行键和所消费的字段回读；原版选择器只在显示本地错误消息时提供刷新按钮。[现行目标核验与名称回读](../src/views/features/data-platform/database-management/table-and-view/ui/use-view-application-picker.ts) · [现行应用候选登记](../src/platform-adapters/resources/database/catalog/table-view.ts) · [标准选择器](../packages/spark-component/src/components/fields/data-components/picker/FieldEntityPicker/DataViewEntityPickerDialog.vue)

批准的改动是在同一正式应用目录登记独立的平面、服务端分页候选视图，让选择器在正常状态也能按需手动刷新。确认前复核当前执行域、原设计视图键、应用键和允许展示的字段。选择第二页的应用后应能显示已确认名称。取消沿用打开前的设计草稿；确认只暂存原视图的 `modid`，由设计页现有保存命令提交。[原页接线](../src/views/features/data-platform/database-management/table-and-view/ui/table-and-view-page.vue) · [选择器输入合同](../packages/spark-component/src/components/fields/data-components/picker/FieldEntityPicker/DataViewEntityPickerDialog.props.ts)

本批验收分三步。先从第二页选应用，核对刷新后的改名、撤权和迟到响应，以及取消后原草稿、原目录分页与选中行。再确认目标视图未切换，核对选择时业务写入为零。在仅修改应用的用例中，设计保存应只提交原视图的 `modid`。最后模拟写后丢回执，按原提交核验，确认写入次数仍为一次，再在新实例中按原键读取。页面回归覆盖正常选名、第二页、取消、改名、撤权、迟到响应及原批次恢复。[原页面回归](../tests/runtime/page/database/catalog/table-and-view-page.catalog-and-dialogs.test.ts) · [按键回读回归](../packages/spark-component/src/tests/runtime/data-view-entity-picker-readback.test.ts)

其他候选沿各自的数据合同处理。应用管理选库已使用标准选择器。负责人选择仍需在关闭后用独立命名视图复核原人员。报表模型与版本须分别核对原报表头和启用版本，保留二次确认及分项保存。流程触发表、编码目录、Excel 规则及接口参数保留各自的级联、目录维护或草稿恢复，并继续使用现有标准容器和字段。[选库消费者](../tests/runtime/application/application-manager/application-database-picker.test.ts) · [负责人核验](../src/views/features/application/application-manager/model/application-owner-candidates.ts) · [报表模型](../src/views/features/integration/report/ui/report-model-dialog.vue) · [工作流触发表](../src/views/features/data-platform/structured-config/workflow-definition/ui/workflow-trigger-table-dialog.vue)

**2026-12-10 后续工作令。** 用户排定 N1 组织登记、N2 设计器正式元数据，按下列顺序实施。后续按已确认的清单范围逐批排定并记录验收。

| 顺序与来源 | 可改范围 | 退出条件及预算 |
| --- | --- | --- |
| 1. N1，第 17 包组织登记 | 机构关联登记及人员任职登记两个空结果提示、对应页面回归。 | 本次完整空结果显示空状态；缺页仍拒绝，同编号仍拒绝查登记；原查询指向同一机构或人员，写入为零。定向、跨层、根门禁及定版全量。1 批。 |
| 2. N2，第 04 包设计器正式元数据 | `DataSpaceDesignApi.readFormalQuery` 中已装配元数据的临时查询生命周期及对应回归。 | 保持原字段投影、查询范围、权限拒绝和过期处理；成功、拒绝及失效都释放临时视图。定向、跨层、根门禁及定版全量。1 批。 |
| 2a. N2，临时查询释放前置与原消费者 | 首次迁移在设计会话释放后遗留临时视图登记。接续批仅涵盖 `withQueryView` 原视图登记清理、对应包回归及已排元数据入口。 | DataSet 先销毁时仍移除原登记。原登记已移除时保留同名替换视图。包类型与测试、设计器跨层和相邻消费者、根门禁及一次定版全量。1 批。 |
| 3. N3，第 20 包页面工具发布摘要 | `use-page-design.ts` 中计算发布调用、内容与导航摘要的重复实现，复用现有 `sha256`。 | 摘要输入、实际字节、调用证明、待办恢复和发布指针条件保持原合同。原发布调用、证明消费、工程门禁及一次定版全量。1 批。 |
| 4. N2、N4，第 04 包输入参数保存回读 | `input-parameter-session.ts` 的正式回执后临时查询、同文件无外部消费者的函数导出及原设计器页面回归。 | 同一 `Base_DataSet` 行键和字段权限，保留确认/失败状态与后续草稿；成功、拒绝、失效后释放登记。跨层、原入口、根门禁及每个定版候选一次全量。1 批。 |
| 5. N1，第 17 包机构上级编号核对 | `department-parent-check.vue` 与原页面的上级编号回归。 | 保留重号跨页提示；完整空页给出原提示，少回一行即拒绝；同条件重试可定位正式机构行，写入为零。定向、跨层、相邻消费者、根门禁和定版全量。1 批。 |
| 6. N2、N3，第 05 包数据库目录回读及单选键 | 库目录保存回执后临时查询、同领域三个单选字符串键及原入口回归。 | 原列表外的已确认记录独立按正式键回读，成功或失败均释放临时视图，重试只读原键；三个原单选调用及权限合同保持。定向、跨层、受影响消费者、根门禁和一次定版全量。1 批。 |
| 7. N2，第 09 包逻辑视图输出来源回读 | 已存节点来源的临时查询、原页面生命周期回归。 | 保留四类来源的正式键与名称核验，覆盖首次定位及正式定义准备中途关页、迟到拒绝、释放原登记、独立重开及零写入。跨层、发布消费者、根门禁和一次定版全量。1 批。 |
| 7a. N1，第 17 包组织主数据入口验收 | 第 7 批全量中，原机构入口在场景加载提示期间提前断言。仅调整该双入口测试等候场景模块的时点。 | 保留两次真实导航、查询请求与行键和权限断言、原测试超时和零写入要求。组织目录整套、合并候选工程门禁与一次全量。1 批。 |
| 8. N2，第 16 包工作流来源编辑 | 修复来源消费者检查和原节点回读的两处临时视图释放。用户授权本批验收后按矩阵自行排定其余本地工作令。 | 设置过滤失败、查询拒绝、页面释放均清理原登记。保留原草稿，核验原提交不重复写入。定向、跨层、工程门禁和阶段全量。1 批。 |
| 9. N2，工作流正式定义 | 首绑与类型切换、边界、执行签名、操作输出、复制目标、删除前置和布局回读共八处。 | 比对原正式图，覆盖查询中关页，按原意图核验，数据库与布局各处理原回执。工作流消费者定向。1 批。 |
| 10. N2、N4，设计器模型 | 数组与主键提交前置核对、隔离模型回执后的正式读取。核查同文件的数组函数导出。 | 比对原模型、字段、引用与字段权限，保留原捕获，定向测试设计器与隔离消费者。1 批。 |
| 11. N2，引用查询 | 接口定义及 Excel 转换各自的短期正式引用查询。 | 保留各自模型、投影、权限及读全校验，以原引用、删除前检查及失败用例验收。1 批。 |
| 12. N2、N4，应用运行地址 | 回执后的原应用地址验证及同文件不对外的路径函数。 | 原应用键、地址证明与回执恢复，保留后续编辑，写后失败重试只读。原应用维护入口定向。1 批。 |
| 13. N1，运营号空状态 | 页面及标准组件对当前查询完整性的响应式读取。 | 页内两条独立查询、已报告与未报告总数、缺页、换查询和成功重读。组件与业务入口配对验证。1 批。 |
| 14. N3，标准组件 | 原组 02、23 的弹窗／抽屉显隐，21 的保留草稿及关闭，22、25、28 的列表作用域与点击。 | 验受控与非受控显示、原关闭保护、原记录恢复、实际行索引与事件。保留原组件及公开入口。1 批。 |
| 15. N3、N4，正式协议与类型 | 原组 07、08、14、31。复用共享记录判定、JSON 标量合同及蓝图根父键。核在途文件的内部导出。 | 覆盖项目模型、生成器、Workflow、登记和仓储启动时的真实公共包导入及下游消费。1 批。 |
| 16. N3，设计器与业务页 | 原组 03、10、15、17、26、36。收敛远端预览、只读文本、蓝图原节点守卫、Excel 数组引用、节点／连线待处理状态。 | 在双入口核原输入与草稿、执行域、异常、原行身份及实际下游。其余簇按原清单复核保留依据。1 批。 |
| 17. N7，两个已移交计划的引用 | 接管计划及原保存回执计划。迁移维度目录及 Plan 后续恢复的实测记录、链接和锚点，再清理两份旧计划。 | 原入口均能到达证据，A–F 与实服待验及 30 天回填可追溯。验证文档门禁、原计划无活动入链及历史版本可读取。1 批。 |
| 18. N5，数据库视图设计应用选择 | 标准选择器的显式刷新、应用候选与名称的正式查询、原视图草稿及验收用例。 | 跨页选名、取消保留草稿、变化或撤权拒绝、丢回执只查原提交并独立重开。定向、公共包、工程门禁、正式生成、构建与一次定版全量。1 批。 |
| 19. N7、N8，到期前交接 | 核流程监控旧计划的引用，逐路径对照八个原提交与已交付版本，复验受影响的代表性消费者。 | 列出所有原计划入链及证据目标，对八个提交分别确认祖先关系、原始路径数和后续差异，记录本地行为验证及到期剩余检查。1 批。 |

第 13 至 16 批分别定向，阶段出口统一生成正式 ClassModel、验受影响公共包、工程门禁、构建和全量。第 9 至 12 批已由三个远端独立回读 `190cd4595997d305b241b18d1e6b9e04634b3ae4`。

第 9 至 12 批在每批定向通过后顺序推进，共用一次阶段出口的工程门禁与定版全量。第 8 批提交 `9762ec13f836e5740d00a32c50d8e00ebb6ecf14` 已由三个远端分支独立回读。

<a id="n7-n8-precheck-20261210"></a>

**2026-12-10 第 19 批，到期前核对。** 固定产品提交 `344bc00aaefbf1148daa036f662773b5992899b8`，作为后续比较的中间版本。

**N7 流程监控。** 旧计划在三份已跟踪 Markdown 中有 8 处链接。度量台账 1 处和实施台账 2 处直达双键交付章节，归档台账 5 处指向计划全文。另外 4 处仅在文字中提及计划名。原计划的 7 处证据链接及所指章节均已核实。1 月 5 日复查同域姓名、人员业务引用与正式主键、目录及版本各自的命名视图和独立重开。1 月 6 日处理计划时，3 处章节链接应指向双键交付证据，5 处全文链接须能追溯各自历史节点，随后再验证入链。旧计划及其证据在本批均保留。[引用逐项定位](../artifacts/appworks-implementation-takeover/rc08-references/precheck-344bc00aa-flow-links.tsv)

**N8 全仓冗余清理。** 下表以每个原提交及其第一父提交确定变更范围。逐路径比较 Git 树条目的对象、类型、模式及存在性。同一路径在不同提交中分别计数。8 个提交均为产品提交的祖先。

| 工作令及原提交 | 触及路径 | 与该提交完成时相同 | 后续变化 | 与该提交之前相同 |
| --- | ---: | ---: | ---: | ---: |
| RC-01 `b225bb406` | 130 | 97 | 33 | 0 |
| RC-02 `82c8ae4e4` | 19 | 14 | 5 | 0 |
| RC-03 `129a32aba` | 174 | 131 | 43 | 0 |
| RC-03 接管复验 `d8c6712de` | 6 | 4 | 2 | 0 |
| RC-04 `8ca2e8161` | 45 | 39 | 6 | 0 |
| RC-05 `e640f13ff` | 278 | 245 | 33 | 0 |
| RC-06 `569f7dd95` | 6 | 2 | 4 | 0 |
| RC-07、RC-08 `6553ea0ff` | 27 | 24 | 3 | 0 |
| 合计 | 685 | 556 | 129 | 0 |

去重后共 616 个路径，有 102 个相对至少一份原提交发生了变化。2027-01-08 以届时提交重算全部路径，复核差异对应的现行声明、消费者及回归，再回填 30 天存活情况。[逐路径比较](../artifacts/appworks-implementation-takeover/rc08-references/precheck-344bc00aa-paths.tsv)

**本地行为验证。** 监控和报表的创建人读取、共享日志器、页面调用有效性、查询结果完整性、Schema 标准化、授权导航和页面实例架构规则共 8 套 260 项通过。耗时 22.99 秒。实服合同和授权样本继续按 A–F 表逐项核验。[消费方回归](../artifacts/appworks-implementation-takeover/rc08-references/precheck-344bc00aa-consumers.log)

**2026-12-10 第 18 批 N5 本地验收。** 从数据库目录打开 OrderView 的视图设计。标准选择器通过同一正式应用模型的独立分页视图浏览，以原键及 AppDesc、AppName 回读。显示名称由另一个命名视图按当前 modid 读取。用例从第二页选择 APP21，在重新打开的候选中选别行再取消，原草稿、原目录的页码及选中行均保持。原视图 V1 的字段差异只有 modid，选择期间业务写入为零。模拟服务已应用而回执丢失，点击原设计保存入口，核验请求限定在 `_Base_ViewList` 模型的 `rowid in [V1]`，数据库写请求合计一次。独立重开显示第二页的已存应用名。改名或字段撤权拒绝原选择，目标切换后忽略迟到回读。原 modid 隐藏时不查名称。公共包跨层 12＋53 项，组件包 239 项，目录 13 套 361 项通过。正式生成核实可选刷新、模型列和新宿主分片，旧弹窗分片随生成器移除。首轮全量中接口提供商页面首次挂载超时，另 14,611 项通过，原套件单独复验 18 项通过。生产代码的构建通过。收紧 N5 的正式模型和主键过滤断言后，工程门禁及定版全量 850 套、14,612 项通过。定版全量使用 8 个测试进程，用时 867.90s。旧弹窗已移除，受影响文件内四个装配常量收窄为内部声明。本批业务证据来自实际 Vue 入口和本地服务夹具，实服验收沿 A–F 恢复条件。[跨层](../artifacts/appworks-implementation-takeover/n5-database-view-application-picker/final-cross-layer.log) · [目录回归](../artifacts/appworks-implementation-takeover/n5-database-view-application-picker/database-consumers.log) · [生成核对](../artifacts/appworks-implementation-takeover/n5-database-view-application-picker/model-contract.log) · [工程门禁](../artifacts/appworks-implementation-takeover/n5-database-view-application-picker/final-engineering.log) · [构建](../artifacts/appworks-implementation-takeover/n5-database-view-application-picker/production-build.log) · [首次全量](../artifacts/appworks-implementation-takeover/n5-database-view-application-picker/first-full.log) · [超时套件复验](../artifacts/appworks-implementation-takeover/n5-database-view-application-picker/provider-suite-retry.log) · [定版全量](../artifacts/appworks-implementation-takeover/n5-database-view-application-picker/final-full.log)

**2026-12-10 N1、N3、N4 本地收尾。** 第 13 批在同一页面的两条独立视图验证运营号空状态。空结果需要本次查询完整，未报告总数、缺页、换查询均拒绝旧结论。完整性与页面分别通过 16＋10 项。第 14 批组件与记录编辑入口 43 项通过，另以实际虚拟卡片第二页验证插槽与点击使用同一原行和绝对索引。第 15 批正式模型、协议与登记消费者 324 项通过，第 16 批设计器及业务页 704 项通过。蓝图与导航跨层 26＋104 项，Schema 与公共入口 5＋2 项。四个公共包类型检查及 917 项包内测试通过。正式生成后的 manifest、三个视图类型的 completeResult、编辑器三个关闭／取消动作及三个新宿主分片逐项核验。工程门禁、生产构建、产物公共入口导入及定版全量 850 套、14,607 项通过（706.74 秒）。本批证据为源码、构建产物与本地夹具，真实服务样本沿 A–F 矩阵恢复。[跨层回归](../artifacts/appworks-implementation-takeover/n1-n3-shared-consumers/cross-final-empty.log) · [设计器消费者](../artifacts/appworks-implementation-takeover/n1-n3-shared-consumers/design-consumers.log) · [正式生成核对](../artifacts/appworks-implementation-takeover/n1-n3-shared-consumers/class-surface.log) · [门禁](../artifacts/appworks-implementation-takeover/n1-n3-shared-consumers/final-verify.log) · [构建](../artifacts/appworks-implementation-takeover/n1-n3-shared-consumers/final-build.log) · [全量](../artifacts/appworks-implementation-takeover/n1-n3-shared-consumers/final-full.log)

**2026-12-10 N7 已移交的计划与验收入口。** A–F 的后续责任方和恢复条件见下方现行矩阵。原版接管计划与保存回执计划可从提交 `190cd4595997d305b241b18d1e6b9e04634b3ae4` 复原，两个原文件的 Git 对象分别为 `ba8a9ed32a4a2a4a8ceca29210590715f9b554ce`、`6268c1280246faed281669d0551d5911eb00441d`。1 月 6 日的维度目录回填与流程监控计划仍单独跟踪。

<a id="n7-dimension-directory-readback"></a>

**维度定义与业务分类删除。** 从维度中心进入 88A4，按原键核本次编码及删除权限，通过四个命名视图确认完整空结果后沿原 DataView 提交。回执未知时仅核原批次，已确认后按键核消失并刷新列表。改前 34 项中 12 项复现缺口，改后八套 242 项通过（170.52 秒），ClassModel 五套 52 项通过。应用管理复用原键回读。服务端并发条件、真实删除回执和独立重开仍需服务方提供合同和获准样本。[合并回归](../artifacts/appworks-implementation-takeover/dimension-merged-smoke.log) · [生成指纹](../artifacts/appworks-implementation-takeover/dim-class-model-final.json) · [度量与到期回填](ai-code-metrics.md#2026-12-07-f-维度目录删除接续)

<a id="n7-plan-follow-up-receipt"></a>

**原保存回执与 Plan 后续恢复。** SPARK Data 先按原批次结算数据库并释放派发资格，再执行文件后续动作。已确认的数据库项保留原回执，Plan 明确失败只续办该文件，结果未知只读原文件核验。以独立文件资源读取已恢复的 Plan 并装配原 Orders 命名视图。原固定版公共包 62 套 1,481 项、设计链三套 471 项和全量 777 套 12,828 项通过，生产构建通过。正式写入、回执及实服重开仍在第 04 包待验。[归档验收](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-02.md#data-space-plan-follow-up-recovery-20261125) · [原度量](ai-code-metrics.md#2026-11-27-原保存回执和-plan-后续结果)

**2026-12-10 N2 短期查询收尾、N4 内部函数。** 第 9 批先复现工作流执行合同在正式回读中关页时残留临时登记。工作流八处迁移后 78 套 869 项通过。第 10 批收敛设计器三处读取，22 套 842 项通过。第 11 批接口定义和 Excel 正式引用保留各自投影与权限，33 套 460 项通过。第 12 批按原回执确认所属应用地址，2 套 103 项通过。本地追加迁移 14 次。工程门禁首轮发现应用模块命名导入超限，改为公共包门面后原入口 103 项、工程门禁与合并全量 849 套 14,602 项通过，耗时 724.89 秒。跨层 16＋7 项通过。正式全量生成后的模型及字段 schema 一致，27 个分片刷新生成信息，清单同时更新一处文档来源，语义缺口 33 个声明行号更新。三份固定名称视图保留重名保护。实服合同、样本及授权沿原包恢复。[执行关页反例](../artifacts/appworks-implementation-takeover/n2-formal-query-lifetimes/workflow-before-disposal.log) · [口径与保留依据](../artifacts/appworks-implementation-takeover/n2-formal-query-lifetimes/final-inventory.txt) · [生成对比](../artifacts/appworks-implementation-takeover/n2-formal-query-lifetimes/final-model-comparison.txt) · [门禁](../artifacts/appworks-implementation-takeover/n2-formal-query-lifetimes/final-verify.log) · [全量](../artifacts/appworks-implementation-takeover/n2-formal-query-lifetimes/final-full.log)

**2026-12-10 N2 工作流来源编辑本地验收。** 来源检查以原工作流、节点和模型核消费者，提交后只按原节点键与已捕获的字段意图回读。旧实现的两个过滤设置失败用例均残留同表临时视图。改后六个用例覆盖设置失败、查询拒绝和查询中关页。保存前拒绝的可用会话保留原预览，业务写入为零。节点写入后回读失败，重试核实原节点绑定，夹具仅收到一次节点写入。两套来源回归 81 项、跨层 16＋67 项、工程门禁和定版全量 849 套、14,601 项通过。N4 原候选未命中本批两个生产文件。实服写入和部署仍沿 F 的合同、授权及样本恢复。[原实现反例](../artifacts/appworks-implementation-takeover/n2-workflow-source-query-release/baseline-release-regressions.log) · [来源回归](../artifacts/appworks-implementation-takeover/n2-workflow-source-query-release/candidate-source-tests.log) · [跨层](../artifacts/appworks-implementation-takeover/n2-workflow-source-query-release/candidate-cross-layer.log) · [工程门禁](../artifacts/appworks-implementation-takeover/n2-workflow-source-query-release/candidate-verify.log) · [全量](../artifacts/appworks-implementation-takeover/n2-workflow-source-query-release/candidate-full.log)

**2026-12-10 逻辑视图输出来源回读与目录入口回归。** 输出发布从节点的已存类型、资源键及名称找到正式来源，临时查询由同表 `withQueryView` 持有至二次正式定义准备结束。旧实现分别在两次查询中途关页时残留临时登记。改后两例均拒绝迟到结果，原登记恢复，新实例能按原键回读，业务写入为零。跨层 16＋11 项，输出发布及设计消费者 110 项，参数消费者 8 项通过。首候选全量 14,594/14,595，唯一失败发生在组织目录加载提示，原设置单项复验通过。接续仅让双入口测试等待各自的场景模块，组织目录 69 项、工程门禁和合并候选全量 849 套、14,595 项通过。F 阶段的发布终态及实服样本仍待服务方提供。[原实现反例](../artifacts/appworks-implementation-takeover/n2-logic-view-source-readback/baseline-source-release.log) · [跨层](../artifacts/appworks-implementation-takeover/n2-logic-view-source-readback/candidate-cross-layer.log) · [发布消费者](../artifacts/appworks-implementation-takeover/n2-logic-view-source-readback/candidate-consumers.log) · [首轮全量](../artifacts/appworks-implementation-takeover/n2-logic-view-source-readback/candidate-full.log) · [定版全量](../artifacts/appworks-implementation-takeover/n2-logic-view-source-readback/combined-full.log)

**2026-12-10 N2、N3 数据库目录本地验收。** 原列表没有已回执记录时，`_base_dbInfo` 在同表经 `withQueryView` 按实际单一正式键读取；原回执、原列表和恢复流程均保留。按键读取中断后临时视图已释放，重试才读原键，业务写入一次。服务器、库目录和表目录已替换重复的单选实现，三个调用仍只接受一个字符串键。改前类型及六项聚焦通过；夹具曾把原列表刷新之前的同键读取计为临时查询，也曾以错误签名包裹 `refresh()`，两处均修正并留原证据。定版跨层 16＋31 项、消费者 163 项、根门禁和全量 849 套、14,593 项通过，全量耗时 845.52 秒。真实跨页稳定键、DDL 与分项回执仍沿 F 的合同和样本恢复。[改前聚焦](../artifacts/appworks-implementation-takeover/n2-n3-database-catalog/baseline-scoped-reads.log) · [首轮门禁](../artifacts/appworks-implementation-takeover/n2-n3-database-catalog/before-mock-signature-fix-verify.log) · [定版跨层](../artifacts/appworks-implementation-takeover/n2-n3-database-catalog/candidate-cross-layer.log) · [消费者](../artifacts/appworks-implementation-takeover/n2-n3-database-catalog/candidate-consumers.log) · [定版全量](../artifacts/appworks-implementation-takeover/n2-n3-database-catalog/candidate-full.log)

**2026-12-10 N1 机构上级编号核对本地验收。** 同一 `byParentCode` 正式视图按原档案的 `Prowid` 核 `DepID`，应用行键和字段读权限保持原合同。已报告总数可证明重号时保留原拒绝提示；其余由 `DataView.isCompleteResult()` 判定完整空页或唯一候选。三条同号记录跨页时拒绝匹配。报告一条但返回空页时保留原档案并提示不完整，按相同请求重试取得可见机构，业务写入为零。改前类型及聚焦 13 项通过。改后跨层 16＋69 项、相邻维护入口 35 项、工程门禁均通过。定版全量 849 套、14,592 项通过，耗时 829.30 秒。实服样本仍沿 C、E 恢复。[改前聚焦](../artifacts/appworks-implementation-takeover/n1-parent-code-completeness/baseline-parent-cases.log) · [改后跨层](../artifacts/appworks-implementation-takeover/n1-parent-code-completeness/candidate-cross-layer.log) · [相邻维护](../artifacts/appworks-implementation-takeover/n1-parent-code-completeness/candidate-maintenance.log) · [工程门禁](../artifacts/appworks-implementation-takeover/n1-parent-code-completeness/candidate-verify.log) · [定版全量](../artifacts/appworks-implementation-takeover/n1-parent-code-completeness/candidate-full.log)

**2026-12-10 N2、N4 输入参数保存回读本地验收。** `Base_DataSet.default` 仍先确认唯一目标的保存回执，再按原 `rowid` 和字段权限读回提交值。共用 `withQueryView` 保留失败核验状态、后续草稿和独立重开行为，释放已销毁会话的临时登记。新增回归在旧、新实现各通过。只收窄同文件内的 `createInputParameterEditHost` 导出，保留 ClassModel 已登记类型。首候选的全量与相邻测试、门禁重叠时，模型换源测试一次达到原 10 秒超时，14,590/14,591，退出 1。原设置独立复验 1/1 通过，测试用时 2.23 秒。定版改用串行调度，门禁、跨层 16＋64 项及全量 849 套、14,591 项均通过，全量耗时 815.87 秒。首候选相邻消费者 91 项通过。实服写入仍待 F 的正式样本及授权。[首轮全量](../artifacts/appworks-implementation-takeover/n2-input-parameter-readback/candidate-full.log) · [单项复验](../artifacts/appworks-implementation-takeover/n2-input-parameter-readback/candidate-source-binding-timeout-recheck.log) · [定版跨层](../artifacts/appworks-implementation-takeover/n2-input-parameter-readback/n4-scoped-candidate-cross-layer.log) · [定版全量](../artifacts/appworks-implementation-takeover/n2-input-parameter-readback/n4-scoped-candidate-full.log)

**2026-12-10 N3 页面发布摘要本地验收。** 发布调用、工作稿和导航证明统一复用现有 UTF-8 SHA-256 实现。原输入与等待时点沿原发布链。依 N4 核实该文件的预览类型和调用解析仍由页面消费者引用。改前、改后发布三套各通过 222 项，工程门禁退出 0。一次定版全量 849 套、14,590 项通过，耗时 723.58 秒。实服按阶段 F 恢复。[原发布入口回归](../artifacts/appworks-implementation-takeover/n3-page-publication-shared-digest/candidate-publication.log) · [工程门禁](../artifacts/appworks-implementation-takeover/n3-page-publication-shared-digest/candidate-verify.log) · [定版全量](../artifacts/appworks-implementation-takeover/n3-page-publication-shared-digest/candidate-full.log)

**2026-12-10 首轮过程清理。** 主仓仅有一条工作树登记，立即到期的试清理无目标。清理已完成工作令的 8 个已忽略脚本、标记和重复日志，共 8,269 字节。清理前后在制文件 SHA-256 一致。通过日志和反例保留在原证据路径。三份候选旧计划仍有台账或归档引用，继续按 N7 的到期和迁移条件处理。[过程文件清单](../artifacts/appworks-implementation-takeover/process-cleanup/2026-12-10-completed-validation.txt)

**2026-12-10 N2 正式元数据查询本地验收。** 只迁移宿主的候选先复现设计器释放后临时视图仍在表登记，包级复现 1 项失败。接续批让 `withQueryView` 按创建时的表、视图 ID 与原对象清理。设计器复用该工具，保留已装配元数据查询的原身份、字段权限和迟到拒绝。定版通过包级 1,714 项，跨层 16＋48 项，相邻设计入口 103 项，根工程门禁退出 0。定版全量 849 套、14,590 项通过，耗时 727.11 秒。正式部署和服务样本仍沿 F 阶段恢复条件。[宿主迁移反例](../artifacts/appworks-implementation-takeover/n2-design-metadata-query-scope/host-only-cross-layer.log) · [包级反例](../artifacts/appworks-implementation-takeover/n2-design-metadata-query-scope/helper-red.log) · [定版跨层](../artifacts/appworks-implementation-takeover/n2-design-metadata-query-scope/candidate-cross-layer.log) · [工程门禁](../artifacts/appworks-implementation-takeover/n2-design-metadata-query-scope/candidate-verify.log) · [定版全量](../artifacts/appworks-implementation-takeover/n2-design-metadata-query-scope/candidate-full.log)

**2026-12-10 N1 组织登记本地验收。** 机构关联及人员任职登记仍先核原编号，再由各自正式视图的 `isCompleteResult(0)` 决定是否显示空状态。新增机构完整空页验收，检查同一机构编号与零写入。人员空页、缺页、同编号及迟到结果由原页面回归覆盖。改前、改后跨层各通过数据包 14 项和页面 68 项，根门禁退出 0。一次定版全量 849 套、14,588 项通过，耗时 694.85 秒。实服材料沿 C、E 阶段恢复条件。[改后跨层](../artifacts/appworks-implementation-takeover/n1-hr-registration-empty-result/candidate-cross-layer.log) · [工程门禁](../artifacts/appworks-implementation-takeover/n1-hr-registration-empty-result/candidate-verify.log) · [定版全量](../artifacts/appworks-implementation-takeover/n1-hr-registration-empty-result/candidate-full.log)

**2026-12-10 N1 首批本地验收。** 基线为 `main@403859cd1`。维度定义和业务分类确认删除后，按原目录行键复核编码和删除许可，通过四个已登记命名视图验证正式引用。引用回读现调用 `DataView.isCompleteResult(0)` 确认当次结果为空。夹具验证了完整空引用进入原删除与按键回读链，有引用或未读全时零删除，以及未知回执按原批次核验。改前、改后跨层均为包级 14 项与页面 34 项，根工程门禁退出 0，一次定版全量 849 套、14,587 项通过，耗时 718.14 秒。源码与验证均在主仓，本批未暂存、提交或推送。F 阶段实服验收仍待服务方提供并发条件合同和获准样本。[改前跨层](../artifacts/appworks-implementation-takeover/n1-dimension-directory-complete-read/baseline-cross-layer.log) · [改后跨层](../artifacts/appworks-implementation-takeover/n1-dimension-directory-complete-read/candidate-cross-layer.log) · [工程门禁](../artifacts/appworks-implementation-takeover/n1-dimension-directory-complete-read/candidate-verify.log) · [定版全量](../artifacts/appworks-implementation-takeover/n1-dimension-directory-complete-read/candidate-full.log)

**2026-12-10 网关只读烟测。** 主仓候选的生产构建退出 0。通过独立回环端口和已配置网关选取正式租户并登录，应用目录已读取，机构列表和人员管理列表均装载，数据治理入口打开脱敏规则列表。业务写入与发布提交为零。两个组织登记原入口、正式维度引用、设计器和发布的实服用例沿对应阶段的样本、权限与回读条件继续。[烟测记录](../artifacts/appworks-implementation-takeover/live-scope-smoke/smoke-result.md)

**2026-12-10 本地工作令首轮交付。** 前四批已验代码随台账及度量提交 `51fb5129a7f20a02da18df86e81e1eaf3bfb422a` 交付。`origin/main`、`gitlab/1031`、`github/master` 推送及完整引用独立回读均退出 0，三处哈希一致。原在制文件保全，主仓只有一条工作树记录。临时生产预览已结束，2,251 个构建文件已清理。[三远端回读](../artifacts/appworks-implementation-takeover/delivery-2026-12-10/verified-refs.md)

## 当前推进看板

<a id="appworks-codex-handoff"></a>

### 2026-12-10 Codex 统一接续

AppWorks 持续迭代目标已在 Codex 侧栏「SPARK AppWorks · 统一接续」的「深度整合 Codex 进程」启用。该聊天统一接收材料、排定工作令和接收定时复查，目标范围与执行授权以本台账首页及根规约为准。原实施、移交及架构研读三个聊天已归档，可回查完整记录。并行研读和独立验收沿用现行分工，共享主仓同一时间只由一个已排定的工作令写入。交接记录只更新本看板，原日志和证据仍可从各批记录追溯。

- **本地实施。** G2 已排工作令均有本地验收记录。`607523774` 是 RC-03、WO-11 与正式生成物的交付提交。`344bc00aa` 是第 19 批比较用的产品基线，本次对账时主仓 `main` 为 `b519bad0e`，两者之间仅更新了本台账。当前无待实施的已排工作令。[G2 工作令](#g2-本地工作令队列) · [第 19 批](#n7-n8-precheck-20261210)
- **实服验收（N9）。** 任一阶段收到正式部署记录、服务合同或获准样本后，按对应责任方和原入口独立恢复。A 已回读原应用的登记地址。由发布方补齐同部署的在服版本、获准入口及原应用正式键映射后，按对应候选核产物、实际应用键及个人入口。[A–F 恢复条件](#appworks-formal-acceptance-resume)
- **到期复查。** 原定时复查已转至「深度整合 Codex 进程」，北京时间 2027-01-06 23:30 核 N7 的维度目录和流程监控计划，2027-01-08 23:30 核 N8 的 30 天留存。按第 19 批清单与届时主仓复核后，将证据回填本台账及度量记录。原云端「SPARK AppWorks 持续推进与纠偏」和「SPARK AppWorks 持续迭代交付」均已核实处于暂停状态。[到期前证据](#n7-n8-precheck-20261210) · [维度回填](#n7-dimension-directory-readback)

**2026-12-08 上轮 WO-04 至 WO-06 收口。** WO-05 定版全量 14,543/14,543 通过。WO-04 当时受阻的目录联接用例已在同一 Windows 主仓复验 12/12 通过。WO-06 根门禁通过，定版全量 14,548/14,549，退出 1。唯一超时用例按原设置单项复验 1/1 通过。下列各批记录中的“下一份”均指该批结束时的排期。[WO-05 定版全量](../artifacts/appworks-implementation-takeover/wo-05-final-full.log) · [WO-04 环境复验](../artifacts/appworks-implementation-takeover/wo-05-environment-check.log) · [WO-06 定版全量](../artifacts/appworks-implementation-takeover/wo-06-full-verification.log) · [超时用例复验](../artifacts/appworks-implementation-takeover/wo-06-designer-recheck.log)

服务责任方继续补齐企业域负责人候选及人员引用合同、跨企业申请的正式请求键及条件提交合同、流程模型原请求的终态核验合同。收到对应合同与获准样本后，分别核验原负责人入口、申请与审核双方按同键重开、流程模型丢回执后按原提交核验且零重发。[工作令与恢复条件](https://github.com/LMSpark/spark-view-vue/blob/eee6bd5de4faf17bbc122b2790de3fa8b65a520b/notes/plan-bounded-delivery-course-correction.md)

**2026-12-08 第 01、20 包 WO-07。** 旧 `verifyLoadedSource` 与现行 `verifyLoad` 共用一次装配后、交付前的来源核验，现行名优先。迟到或拒绝均释放本次 DataSet。跨层 48＋9 项和相邻生产入口 161 项通过，根门禁与定版全量 847 套 14,552 项退出 0。接续 WO-08。[本批记录](https://github.com/LMSpark/spark-view-vue/blob/eee6bd5de4faf17bbc122b2790de3fa8b65a520b/notes/plan-bounded-delivery-course-correction.md#wo-07-页面装配来源复核2026-12-08)

**2026-12-08 第 04、20 包 WO-08。** Plan 生成与发布核对正式命名视图的父字段、子标记和节点键。工作台冷开读取正式工作定义，按装配结果复核节点键；现有版本无法表达的显式节点查询停止新发布。跨层 46＋167 项、数据包 1,693 项、工程门禁及定版全量 847 套 14,570 项通过。现行格式推广仍需正式读取端及实服独立重开证据。接续 WO-09。[两批记录](https://github.com/LMSpark/spark-view-vue/blob/eee6bd5de4faf17bbc122b2790de3fa8b65a520b/notes/plan-bounded-delivery-course-correction.md#wo-08-独立-plan-树配置保真2026-12-08)

**2026-12-08 第 16 包 WO-09。** 流程连线复用正式提交类型选项，关联表单按同一 DataView 编辑原字段，尺寸按正式列类型保存。隔离验收通过原行、权限、原回执与新实例的独立回读。原入口和标准组件定向 42 套 232 项，门禁及定版全量 848 套 14,572 项通过。G2 排定的 WO-07 至 WO-09 已达本地出口，停在 A–F 外部前置。[本批记录](https://github.com/LMSpark/spark-view-vue/blob/eee6bd5de4faf17bbc122b2790de3fa8b65a520b/notes/plan-bounded-delivery-course-correction.md#wo-09-流程设计正式字段编辑2026-12-08)

<a id="appworks-formal-acceptance-resume"></a>

### G2 退出时的 A–F 恢复条件

| 阶段 | 责任方与待提供输入 | 具备条件后的首项验收 |
| --- | --- | --- |
| A 基线与目录 | 已按原应用正式键读到 `WebUrl=/apps/appworks`，路径段与正式键不同，已有结果只签该次登记读取。发布方提供生效站点、在服构建标识、获准测试者、原应用直链及同一部署下最终路由到原应用正式键的映射。 | 按在服版本比对入口 HTML、JS 和 ClassModel 清单。与 `607523774` 不同时取对应版本产物。获准冷开须将最终应用地址及实际项目键对到原应用正式键，同构建异项目停在身份核对。再核个人菜单、首页、直链对应的原节点、完整 Vue 目标、主场景和获准下游首笔查询。WO-05、WO-07 保留各自本地范围。 [A 取证对照](formal-acceptance-recovery.md#a-的留存对照与正式部署关联) |
| B 平台治理 | 部署方给出同一环境、正式部署身份、生效清单版本、完整应用和所有者键及逐应用委派记录。部署或服务方另给实际启用条件及对应裁决。平台服务方给出无应用域按当事人及有效委派返回正式入口的范围和完整性合同。 | 可先核已有同版清单、逐应用原回执及当前关系。实际启用核同一部署、现行清单、逐应用正式归属及适用委派证据的条件裁决。复核后到启用前变更须重新对账。现有 D99 原入驻只签该入口，正式治理空按无应用域本人入口的范围和完整性证明签收。再用同企业有权与无权样本按正式入口核同一节点，普通目录另按其范围复验。 [实际启用与治理投影](https://github.com/LMSpark/spark-view-vue/blob/8a21ca4c7540e838ef8d77d273131dfc6eb304cb/notes/02-02-plan-appworks-functional-requirements-optimization-delegation-and-sharing.md#实际启用与本人入口的证据对照) |
| C 企业主数据 | 企业和服务方确认独立 HR 项目及获准机构、人员或任职样本，补同版层级证明、企业域负责人候选、跨模型人员映射、持久原引用及许可。 | 先从获准的企业目录与已认领 HR 项目各验本次入口及正式键。组织列表装载只证明本次入口和投影。各层父子读取和任职首读核同一层级修订或权威同次范围，再按适用合同复验分页与独立重开。报表、监控与负责人可分别先核获准现态。跨模型及历史原身份按服务认可的人员映射取证，再复验实际消费及撤销。 [层级与人员接续](https://github.com/LMSpark/spark-view-vue/blob/8a21ca4c7540e838ef8d77d273131dfc6eb304cb/notes/02-04-plan-appworks-functional-requirements-optimization-personnel-identity.md#首读层级与跨模型身份) |
| D 企业开通与登录 | 企业方提供已设有效默认项目的获准普通成员。服务方补原初始化任务的正式关联、终态及配置项条件提交或原子更新。 | 从新会话按认证企业键读取 `tenantEnterprise`，核有效 `ent_config.defaultApplicationId`、本人实际业务首页和首笔正式查询。应用列表只签本次登录及目录读取。入驻现态按原企业键独立读取，开通须另核原初始化任务终态及实际消费。双入口按两种交错次序修改同一企业 `ent_config` 的不同配置项，按原企业键独立回读确认两项最终同存，再用获准普通成员的新会话核最终默认项目和实际落点。 [D 原入口](https://github.com/LMSpark/spark-view-vue/blob/8a21ca4c7540e838ef8d77d273131dfc6eb304cb/notes/02-01-plan-appworks-functional-requirements-optimization-enterprise-entry.md#2-d-的原键原次和实际落点) |
| E 应用使用与共享 | 服务方提供跨企业单次申请键、三模型映射、原操作关联、条件决定、原次终态、各侧获准原因投影，以及正式共享范围与撤销合同。 | 用获准既有关系可先从「我的申请」独立读当前状态。历史原决定须由两侧在各自获准会话按该轮单次申请键重开，并按原操作关联及原决定核该侧可读原因。两轮用获准首轮及允许的重申依次取证，逐轮读回，竞争在同一待审轮次单独验证。另核共享撤销对已开与新实例的影响。 [原次取证](https://github.com/LMSpark/spark-view-vue/blob/8a21ca4c7540e838ef8d77d273131dfc6eb304cb/notes/02-02-plan-appworks-functional-requirements-optimization-delegation-and-sharing.md#3-at-04-原次回读的接续方案) |
| F 页面交付与专题 | 发布方提供获准非标书直链、四段原指针、Plan 读取端及指针写入条件。审批服务方补原请求终态、正式键映射、表单候选和引用约束。 | 优先核 AI 工单原节点或其他合格页面，独立冷开核原版本、主场景和权限。流程样本按原请求查终态、按回执键回读、零重发。F-2 的审批与前置业务回执分别核验，回调所见参数与原命令实际派发分别登记。历史步骤可先按原对象、步骤及实际端点查询取证，实际连线另核当时执行修订和原关联。技术工作流可先由责任方提供一笔获准历史的原事件或原执行记录，按原键核实际定义修订、选边和后继采用结果。 F 整体签收核同一在服候选的 F-1、F-2 全部适用分项。已有历史样本按原版记录。原指针有保存回执但首次读回失败时，按原请求核原发布。获准确认后继指针生效时，另签后继实际冷开，原稿零重新归档和零指针重写。 [F-2 办理接续](https://github.com/LMSpark/spark-view-vue/blob/8a21ca4c7540e838ef8d77d273131dfc6eb304cb/notes/03-04-plan-appworks-functional-requirements-optimization-approval.md#前置业务回执与命令载荷) · [F-2 历史连线](https://github.com/LMSpark/spark-view-vue/blob/8a21ca4c7540e838ef8d77d273131dfc6eb304cb/notes/03-04-plan-appworks-functional-requirements-optimization-approval.md#同端点换边的历史步骤取证) · [AT-17 接续](https://github.com/LMSpark/spark-view-vue/blob/8a21ca4c7540e838ef8d77d273131dfc6eb304cb/notes/05-02-plan-appworks-functional-requirements-optimization-runtime-and-publication.md#指针已确认但正式入口尚未接续) · [AT-10 接续](formal-acceptance-recovery.md#一有材料的分项先验) · [正式签收条件](../docs/architecture/appworks-functional-requirements.md#72-外部前置及验收责任) |

各阶段开验前按[已定工作包](#工作包矩阵g2-本地范围已确认)和同一在服候选，使用[分项记录模板](formal-acceptance-recovery.md#分项证据记录模板)逐项登记。待服务、待授权和待验保留在原阶段分母，签收前用开验清单逐项对账。

AT-01／G-22 的用户注册与企业注册分别保留原注册分项。认证服务方提供各自的原请求键、正式回执、服务终态及获准按键读取入口。A 的目录入口和 D 的已有账号冷登录各签对应读取。原注册按原裁决及正式账号键单独对账。获准登录时另核该次注册账号的独立登录及实际权限。企业待审按原状态确认已注册但未建立登录会话。缺原请求或正式终态的分项维持待验。 [两类注册的原回执与认证接续](formal-acceptance-recovery.md#at-01-原注册回执与认证接续)

**等待正式验收材料。** 整表解除绑定已按 WO-11 完成本地验收。当前合并候选包含 RC-03 与 WO-11，以 `6553ea0ff` 为基线，已记录 17 个输入路径及 7 份日志的 SHA-256。指纹在全量结束后采集，输入文件时间均早于 WO-11 全量开始。合同目录与会话附件未发现新增材料。任一阶段取得上表所列的正式材料后，从对应原入口恢复。发布方优先提供正式构建地址与标识、原应用直链、获准测试者和最终路由到原应用正式键的映射。[合并候选指纹](../artifacts/appworks-implementation-takeover/wo-11-candidate-fingerprint.json) · [等待与接续规程](https://github.com/LMSpark/spark-view-vue/blob/eee6bd5de4faf17bbc122b2790de3fa8b65a520b/notes/plan-bounded-delivery-course-correction.md#五c分级执行独立验收与自动排令本轮用户授权)

**2026-12-09 A 阶段交付提交的本地产物复核。** 提交 `607523774` 经三个远端回读，17 个输入文件与合并候选指纹一致。`pnpm run verify:dist` 重建 7 个包并退出 0，ClassModel 52 项通过。正式包入口加载成功，生成并解析的 Plan 未保留已解绑模型。生产前端构建退出 0，共 2,251 个文件，36 个入口资源引用完整，ClassModel manifest 和 DataView、Plan 生成器的声明分片与仓内生成物一致。产物 SHA-256 为 `fd45e7f6766f60bba2ae27ea1e3da5384a46c9e1640bc440cf62428f917bc22d`。隔离浏览器 5 个用例通过，覆盖三个匿名入口、获准首页和直链、授权撤下后回目录、主场景不匹配回落。实服业务请求为零。主远端未找到该提交的推送构建或提交状态，GitLab 部署元数据返回 401。正式部署仍由发布方提供构建标识、地址及获准直链核验。[产物门禁](../artifacts/appworks-implementation-takeover/607523774-verify-dist.log) · [产物指纹](../artifacts/appworks-implementation-takeover/607523774-entry-integrity.log) · [匿名入口](../artifacts/appworks-implementation-takeover/607523774-anonymous-browser.log) · [登录后导航](../artifacts/appworks-implementation-takeover/607523774-authenticated-browser.log)

**2026-12-10 A 阶段正式应用地址回读。** 用获准账号经 `Base_AppSystemList@form` 按原应用键读取可见字段 `WebUrl`，完整结果为 `/apps/appworks`。交付提交 `607523774` 用 `window.location.origin` 解析相对路径，生产站点由部署侧确定。GitLab 环境页需要登录，匿名部署查询返回 401。个人菜单、首页和直链待正式环境验收，本次业务写入为零。正式登记回读和部署链路原记录留在本机 `artifacts/appworks-implementation-takeover/`。该候选的三项 SHA-256 如下。

| 构建文件 | SHA-256 |
| --- | --- |
| `index.html` | `4d2942f45454d9c2783d6f1736188f08073e23f7dc3c78a933ee8478b83b6da3` |
| `js/index-DLR7WSM-.js` | `71723be85bd838eec3f4cd6b746d039c4c52e78609f81cc8b3db61eda3dcf03c` |
| `dts-class-model/manifest.json` | `3cc4af7253832917af87fe6b0e5b172ef1d69f7a4ec3799711d29ae8c8b8b765` |

**2026-12-09 候选及工作令收口对账。** 本地 `main` 和 `origin/main` 跟踪引用均为 `a64fd59d0`。74 个已跟踪修改、12 个未跟踪路径，暂存 0。已固化 82 个非笔记变更路径的当前 SHA-256 及原测试日志摘要。上述路径的文件时间未晚于 WO-10 全量日志，当时未留完整源码指纹，保留各日志原验收范围。本次复核沿用 WO-04 联接复验 12/12、WO-05 定版全量 14,543/14,543，保留 WO-06 定版 14,548/14,549 退出 1 和单项 1/1。WO-07 至 WO-10 本地出口均已记录。当前拟排的整表绑定范围须另行排定，A–F 实服按上表独立验收。[候选与日志指纹](../artifacts/appworks-implementation-takeover/g2-delivery-candidate-fingerprint.json)

**2026-12-09 A 阶段当前前端产物与远端核验。** 只读查询远端 `refs/heads/main`，实际返回 `a64fd59d0018cdf9aa594a224e5bd7f1876bf68e`。现有 ClassModel 完整性校验及 `pnpm exec vite build --outDir artifacts/appworks-implementation-takeover/g2-release-candidate-dist` 退出 0，构建处理 4,314 个模块，有分包大小、动态导入提示。前端产物 2,232 文件，总指纹 `a82d0f46ba025d04cd4aec4a9723c06a16ab7ff5041fdf78b686724bf148b30e`。独立本地浏览器 3 项通过。登录直链显示表单，匿名平台与应用直链回公开首页，从实际登录链接可打开表单。首次脚本预期直链跳到登录，按正式守卫纠正了这个预期。外网和业务请求未转发，产物位于独立忽略目录，82 项候选源码及产物声明指纹与对账记录一致。已认证后的菜单、首页、正式直链与实服数据仍由发布方按 A 阶段恢复条件验证。[前端构建](../artifacts/appworks-implementation-takeover/g2-candidate-frontend-build.log) · [浏览器验证](../artifacts/appworks-implementation-takeover/g2-candidate-browser-smoke.log)

**2026-12-09 A 阶段发布产物门禁。** 当前候选 `pnpm run verify:dist` 退出 0。重建 5 个包，`spark-utils` 与 `spark-json-document` 复用经输入指纹检查的产物；类型、Lint、架构及全部规则通过，门禁内跨层 2＋15 项和 ClassModel 52 项通过，页面薄层检查仍列有待审诊断。Node 经两个正式包出口加载 `dist/index.js` 并确认 Plan 与页面运行 API。前端 `index.html` 直连的 36 个本地资源全部存在，入口 HTML 与 JS 的 SHA-256 已留存供部署核对。GitHub 对远端 `a64fd59d0` 返回零次 push 构建与零条提交状态，仓库可见 Releases、Actions artifacts 和远端 Git tags 均为空，仍需发布方提供这份候选所对应的正式构建地址及标识。82 个非笔记候选路径的指纹一致，暂存、提交、推送、部署和实服业务操作为零。沿用相同候选的 WO-10 全量结果。[完整门禁](../artifacts/appworks-implementation-takeover/g2-candidate-verify-dist.log) · [入口指纹](../artifacts/appworks-implementation-takeover/g2-candidate-build-entry-integrity.log)

**2026-12-09 A、D 已登录浏览器对照。** 仍用该前端产物，以两个独立浏览器会话从原登录表单提交。隔离响应提供企业默认项目、已保存蓝图及本人的菜单，原 HR 工作台按仓内项目、节点、主场景登记装配。一致时冷登录直达工作台，菜单可见；刷新原直链后再读菜单并重新挂载。菜单返回不同主场景时，默认落点回应用列表。两例通过，均发生一次替身登录；正例含重开共两次菜单请求，反例一次。首次夹具缺设计器的正式列及级联字段，补齐后现行产物按原合同装配。浏览器保持外部请求隔离，实服请求为零。正式构建的个人权限和持久化默认项目仍待获准样本。[已登录浏览器实测](../artifacts/appworks-implementation-takeover/g2-candidate-authenticated-navigation.log)

**2026-12-09 A、E 撤下个人入口后的原直链。** 用同一构建及同一隔离浏览器会话先打开已授权的 HR 工作台。保留正式蓝图候选、默认项目和原直链，替身个人菜单随后撤下对应节点。刷新原直链后第三次读取个人菜单，进入企业应用列表，旧菜单项和工作台均未挂载。主场景不匹配的独立冷登录复验也通过。实服请求为零。证据覆盖重新导航和实例重开；已打开实例下次业务 DataView 访问及共享权限撤销仍按正式服务合同验收。[浏览器实测](../artifacts/appworks-implementation-takeover/g2-candidate-navigation-revocation.log)

**2026-12-09 受阻链路研读。** F 在已知正式模型下删除整个命名树视图时，v1 旧 Plan 通过原共同预检。独立重开仍装配该视图，原发布工作台的隔离 owner 接纳 4 个快照、1 份工作 manifest 和一次指针切换。隔离候选按正式模型和运行视图身份反向核对，拒绝该分支，快照、manifest、指针均为零。匹配命名树、旧普通表视图和旧 Plan 的默认视图别名三组对照可继续发布，原版本可独立读取。相关研究 5/5，通过证据限本地源码与夹具。用户已补排 WO-10 一批。[源码探针](../artifacts/appworks-implementation-takeover/g2-removed-tree-view-probe.log) · [工作台对照](../artifacts/appworks-implementation-takeover/g2-removed-tree-view-workbench.log) · [推进方案](https://github.com/LMSpark/spark-view-vue/blob/eee6bd5de4faf17bbc122b2790de3fa8b65a520b/notes/plan-bounded-delivery-course-correction.md#2026-12-09-受阻链路的推进方案)

本轮把已有实服证据与最低恢复输入拆开。B 可从已核领码租户和原入驻蓝图接续逐应用委派。C 可先核一个企业正式认领的独立 HR 项目及原键只读样本。D 可使用已配置有效默认项目的普通成员样本先验冷登录。E 和 F 的流程目录可通过同一个实际 owner 核验原请求终态。各阶段剩余合同和上线条件按上表保留。[证据与恢复路径](https://github.com/LMSpark/spark-view-vue/blob/eee6bd5de4faf17bbc122b2790de3fa8b65a520b/notes/plan-bounded-delivery-course-correction.md#2026-12-09-受阻链路的推进方案)

**2026-12-09 第 04、20 包 WO-10。** 由共同预检对 v1 候选的同模型树视图反向核对，识别已从正式工作定义删除的命名树并阻止新发布。原工作台冷开、装配及指针准备三处通过，旧默认别名、普通表和旧 Plan 独立读取均通过。跨层 49＋170 项、相邻消费者 122 项、SPARK Data 1,696 项、工程门禁及定版全量 848 套 14,578 项通过。已批准补批达到本地工程出口，A–F 仍按正式材料独立接续。[本批验收](https://github.com/LMSpark/spark-view-vue/blob/eee6bd5de4faf17bbc122b2790de3fa8b65a520b/notes/plan-bounded-delivery-course-correction.md#wo-10-发布预检的本地验收2026-12-09)

**2026-12-09 整表解除绑定的发布边界。** 原设计入口确认保存解除绑定时保留正式模型，已用原设计套件复验明确回执、丢回执两例。原工作台的隔离对照显示，正式模型删除会阻拦装配；只保存解除绑定时，旧 Plan 仍可带回原命名树。原生成器即使排除了旧命名树，仍会收录正式模型，编译装配给它补默认视图，页面也能绑定并发布。候选按已保存原生工作定义收敛 Plan 模型，并核对待发布模型集合。过期 Plan 与引用已解除默认视图的候选均零快照、零指针；无工作定义的独立旧 Plan、仍绑定的模型及原生关系通过对照。9 项隔离对照通过，实服业务请求为零。拟另排生成及发布预检一批。[原设计入口](../artifacts/appworks-implementation-takeover/g2-unbound-workspace-design.log) · [生成及工作台对照](../artifacts/appworks-implementation-takeover/g2-unbound-tree-view-workbench.log) · [范围方案](https://github.com/LMSpark/spark-view-vue/blob/eee6bd5de4faf17bbc122b2790de3fa8b65a520b/notes/plan-bounded-delivery-course-correction.md#2026-12-09-解除模型绑定后的-plan-范围)

**2026-12-09 兼容面核实。** 现行 46 个登记场景经 `ScenarioViewConfig` 解析，21 个判定为原生，25 个沿用兼容定义。工作文件版本与原生关系声明必须同时成立；正式模型按稳定 ID 匹配。工作流编辑器的 Plan v2 文件与命令仍沿既有扩展资源，原生场景登记的文件和命令继续归各自资源策略。盘点结果已纳入拟排工作令。[场景解析结果](../artifacts/appworks-implementation-takeover/g2-native-plan-corpus-probe.log)

**2026-12-09 保留关系的别名对照。** 原生工作场景可用表别名装配关系。当前生成的 Plan 仍写入别名，独立装配按正式模型名校验端点失败。按已绑定的正式模型 ID 投影端点后，隔离装配保留了关系过滤和同一页面绑定。1 项对照通过，实服请求为零，已补入拟排工作令的验收条件。[对照日志](../artifacts/appworks-implementation-takeover/g2-native-plan-alias-relation.log)

**2026-12-09 原设计保存及独立读取对照。** 原设计会话解除部分及全部绑定后，现行 Plan 都保留两个模型。隔离候选分别写回一个模型和零模型，均经原文件视图回读并在新实例装配，保留的视图读到原记录。5 项对照通过。工作流编辑器的既有 Plan v2 布局文件和执行命令另在原读取器复验 1 项通过。实服请求为零，方案已加入空绑定和资源读取验收。[设计器对照](../artifacts/appworks-implementation-takeover/g2-native-plan-design-save.log) · [资源复验](../artifacts/appworks-implementation-takeover/g2-workflow-resource-plan-reread.log)

**2026-12-09 工作绑定的正式身份对照。** 正式模型已改名而工作绑定仍为原名时，新生成的 Plan 仍可发布。候选 Plan 漏掉已绑定模型且页面暂未引用时，现行工作台也会发布。隔离预检对照正式 ID、注册名和完整集合，两种缺口均零快照、零指针，完成改名同步的候选正常发布。原工作台 6 项隔离对照和正式改名 69 项回归通过，实服请求为零。[工作台对照](../artifacts/appworks-implementation-takeover/g2-native-plan-work-binding-identity.log) · [改名回归](../artifacts/appworks-implementation-takeover/g2-model-rename-reference-recheck.log)

**2026-12-09 跨会话解除绑定与发布指针。** 工作台打开时，发布开始前或首次装配期间的独立解绑均在首份归档前被发现。最后一次文件回读后，在正式模型复核或指针 owner 准备期间发生的解绑，在隔离存储中仍会切换旧候选指针。5 项时点对照通过，实服请求为零。F 由发布服务方补原指针及预检工作版本的条件提交与冲突回执，恢复后逐时点确认旧指针及已归档版本可核验。[时点对照](../artifacts/appworks-implementation-takeover/g2-native-plan-working-source-timing.log)

**2026-12-09 非标书冷开样本复核。** 既有两条非标书节点均有主场景，缺当前人的配置页授权和完整发布指针。AI 交付工单系统原节点 `F70CE533A11B9A1F10D01B8C24D5B305` 的菜单开关已启用，可优先由发布方核同节点的四段指针和验收人直链。现行收据的 5 项隔离对照确认授权与清单均为独立前提。退役接口样本配置校验通过。实服请求为零。[现行收据复验](../artifacts/appworks-implementation-takeover/g2-nonbid-publication-sample-replay.log) · [样本复核](https://github.com/LMSpark/spark-view-vue/blob/eee6bd5de4faf17bbc122b2790de3fa8b65a520b/notes/plan-bounded-delivery-course-correction.md#2026-12-09-受阻链路的推进方案)

**2026-12-09 非标书配置页构建产物烟测。** 在隔离 Edge 会话中，当前构建用模拟登录、个人菜单和正式蓝图查询落到配置首页，显示入口及发布内容。按同一节点与主场景直链冷开，重新读取 `r=2;s=3;t=4;m=6` 指定的三份工具文件和第三版发布清单，独立 Dataset Plan 取自清单原文，工作 Plan 读取为零。仅给 `2__rule.json` 增加换行后，重开保留原路由并报 `PAGE_NAVIGATION_RECEIPT_IDENTITY_CONFLICT`，原页面未挂载。浏览器烟测、发布 Plan 冷开单测 1/1 均退出 0。服务响应为本地夹具，实服请求为零。正式非标书验收仍待发布方提供上条所列材料。[浏览器记录](../artifacts/appworks-implementation-takeover/g2-candidate-nonbid-publication-browser.log)

**2026-12-09 第 12 包旧版式保存边界。** 用原 Excel 编辑器和 `Base_ImportData_Config` 的 DataView 核含 `lookup` 的模拟版式。改工作表名只提交名称，独立重开按原字节显示只读版式。显式清空先暂存，再由原配置保存提交同一根节点，明细配置保留。其他会话在最后一次正式读取前改变原版式，清空保存被拦截且零派发。在夹具的保存请求已到达、写入前改变原版式，清空仍覆盖该变更，独立重开为空。隔离对照 4/4、原定义和引用测试 20/20，实服请求为零。导入服务方需给原配置版本或原值的条件更新、冲突回执及正式 `lookup` 样本，随后按同一原键复验先后两种时序和实际工作簿输出。[保存原值预检](../src/platform-adapters/resources/semi-structured/excel-import/layout/references.ts#L44) · [原入口对照](../artifacts/appworks-implementation-takeover/g2-excel-lookup-layout-probe.log) · [现行回归](../artifacts/appworks-implementation-takeover/g2-excel-lookup-layout-original.log)

**2026-12-09 平台目录入口合同复核。** 原「入驻管理」菜单来自页面登记，执行域为应用目录。现行个人菜单读取要求先取得正式应用和导航根，可用于受托应用激活后的节点核验。服务方补无应用域按本人及有效委派返回正式入口的读取合同。隔离对照 1 项、既有授权 wire 和 DataView 回归 10 项通过，实服请求为零。[读取边界对照](../artifacts/appworks-implementation-takeover/g2-platform-pre-application-contract.log)

**2026-12-09 企业负责人引用合同复核。** 原负责人关系保存人员 `rowid`，查询行键为 `ID`。原入口会拒绝同一引用返回两行。隔离样本若使同一引用改指另一 `ID`，选择及保存仍能提交该引用。企业域迁移处置须由服务方确认引用的唯一性、不可重用条件或识别换人的方式，并提供有权读取对应姓名的正式入口。5 项隔离对照及 20 项原页面定向通过，实服请求为零。[入口对照](../artifacts/appworks-implementation-takeover/g2-owner-reference-identity.log)

**2026-12-09 人员引用的参考库约束。** 两份参考库定义均以 `ID` 和企业字段为组合主键，`rowid` 对应可空的 `row_id`，在参考表定义中没有唯一约束。2 组本地投影均允许同企业重复引用，停用一条后会只读到另一人。恢复 C 需实际部署方确认引用的生命周期约束，或给出按历史指派定位正式人员的映射。未连接真实库。[约束投影](../artifacts/appworks-implementation-takeover/g2-person-reference-constraints.log)

**2026-12-09 企业配置双入口的并发对照。** 默认项目和入驻配置用两个实例分别修改同一企业 JSON。顺序保存保留两项。隔离并发时各自回执和按原键回读都能通过，最终仍丢掉先落库的一项。3 项对照和两套 114 项原入口回归通过，实服请求为零。D 由服务方提供同一企业的条件提交或原子成员更新合同，恢复后按两种交错次序复验，并从普通成员冷登录核最终默认项目。[并发验证](../artifacts/appworks-implementation-takeover/g2-enterprise-config-concurrent-save.log) · [入口回归](../artifacts/appworks-implementation-takeover/g2-enterprise-config-original-entry-regression.log)

**2026-12-09 跨企业重申的原次回读边界。** 申请与审核各凭正式关系键读取当前状态。同一关系上再次拒绝时两侧结果与首笔相同，后续生效时两侧均只读到新的当前状态。2 项隔离对照、21 项原入口定向通过，实服请求为零。阶段 E 仍待服务方提供单次请求键及两侧映射、原次终态和条件决定；恢复后先用同一关系的两次真实获准办理验证。[隔离回读](../artifacts/appworks-implementation-takeover/g2-cross-enterprise-request-round.log) · [定向回归](../artifacts/appworks-implementation-takeover/g2-cross-enterprise-request-regression.log)

**2026-12-09 流程模型原提交的关联键。** 隔离传输复现编辑及新增已执行、回执丢失。本地批次 ID 未随通用保存发出。独立重开只能读现在的流程值或服务分配的新行键，原批次仍未知，两例均零重发。2 项隔离对照和 26 项原目录回归通过。服务方需补原请求定位、终态和新增正式键映射，实服请求为零。[保存传输对照](../artifacts/appworks-implementation-takeover/g2-flow-original-receipt-wire.log) · [目录回归](../artifacts/appworks-implementation-takeover/g2-flow-directory-receipt-regression.log)

**2026-12-09 05:50（北京时间）三远端交付回读。** VS Code Copilot 的本机 Git 执行记录显示，从 `main` 推送提交 `fb5df346ca5667c59f3a6cf17344c1487e5378be` 后，分别以 `git ls-remote` 查询 `origin` 的 `refs/heads/main`、`gitlab` 的 `refs/heads/1031` 和 `github` 的 `refs/heads/master`。三处返回的完整哈希均与该本地提交一致。

**2026-12-08 第 03 包 WO-04。** 授权申请、我的申请、审核和企业入驻授权已在首次提交前复核原查询与登录。隔离回归验证了同账号重登、同键记录重新查询和迟到回执。原批次根工程门禁通过，全量通过 14,534/14,536 项，因两项创建 NTFS 目录联接遇到 `EPERM` 而退出 1。WO-05 在同一主仓复验目录联接套件 12/12 后，WO-09 合并候选全量 848 套、14,572 项也通过。阶段 E 跨企业实服回读仍待正式申请键与条件提交合同。[原批次](https://github.com/LMSpark/spark-view-vue/blob/eee6bd5de4faf17bbc122b2790de3fa8b65a520b/notes/plan-bounded-delivery-course-correction.md#wo-04-授权首次派发与原登录回读2026-12-08) · [环境复验](../artifacts/appworks-implementation-takeover/wo-05-environment-check.log) · [合并候选全量](../artifacts/appworks-implementation-takeover/wo-09-full.log)

**2026-12-08 纠偏复核。** 第 03 包 U3-22 的原页面在模块撤销尚未核实生效时提示成功。现已接回正式关系核验，两个改前反例转绿，入驻管理、授权三页及运行导航共 243 项通过。第 02 包 WO-02 的负责人迁移等待服务责任方提供企业域正式候选来源及人员引用合同。恢复验证见[本批方案](https://github.com/LMSpark/spark-view-vue/blob/eee6bd5de4faf17bbc122b2790de3fa8b65a520b/notes/plan-bounded-delivery-course-correction.md)。

**2026-12-09 RC-03 完整读取接管验收。** 完整性和原查询证明复用已加载结果的有效性校验。输入再选、同输入刷新中、刷新失败三例均拒绝旧空结果。新查询成功后按当次元信息判定。包级 1,710 项、跨层 14＋32 项、相邻入口 191 项、工程门禁及定版全量 849 套 14,583 项通过。三远端回读均为接手基线 `6553ea0ff`，本批修复留在本地工作区。整表解除绑定补批及 A–F 正式验收按既定材料条件接续。[实施记录](https://github.com/LMSpark/spark-view-vue/blob/eee6bd5de4faf17bbc122b2790de3fa8b65a520b/notes/plan-whole-repo-redundancy-cleanup.md#rc-03-接管复验完整性须属于当次查询2026-12-09) · [全量日志](../artifacts/appworks-implementation-takeover/rc-03-followup-full.log)

**2026-12-08 第 01、02 包 WO-05。** 运行导航读取正式 `savedProjectNodes` 和当前人的授权，按完整 Vue 目标与主场景核对菜单、首页及直链。保留已使用的机构、人员目录项目入口及原企业入口。定向 8 套 296 项、工程门禁及根全量 847 套 14,543 项通过。此前阻塞 WO-04 的目录联接用例在本 Windows 会话复验 12/12，当前合并候选全量通过。正式部署入口及实服授权合同另按各阶段验收。[工作令与回归证据](https://github.com/LMSpark/spark-view-vue/blob/eee6bd5de4faf17bbc122b2790de3fa8b65a520b/notes/plan-bounded-delivery-course-correction.md#wo-05-运行导航第二批2026-12-08)

**2026-12-08 第 16 包 WO-06。** 87F0 目录只保存或取消当前记录，保留其他草稿。确认完成后按原模型正式键独立回读并比对提交值，新增取原回执映射键。未确认时核验原批次，回读失败只重读该记录。定向 11 套 68 项、正式 ClassModel 及根门禁通过。定版全量 14,548/14,549，唯一设计器用例超时，按原设置复验 1/1。流程模型丢回执后的真实终态仍待服务责任方提供正式合同及获准样本。[工作令与回归证据](https://github.com/LMSpark/spark-view-vue/blob/eee6bd5de4faf17bbc122b2790de3fa8b65a520b/notes/plan-bounded-delivery-course-correction.md#wo-06-流程模型目录2026-12-08)

**第 02 包 WO-02 本地拆单。** 新增应用的默认库、应用的关联库已接入标准实体选择器。两者沿 93DF 各自的正式模型读取，按原键验证候选，首次写入前重新验证。关联库只将完整、可读的原关系键传给候选查询。原应用管理入口及独立关系页共 13 项隔离回归通过。负责人继续走原入口及 FB29。持续队列依次接续 WO-04 剩余条目、WO-05 和 WO-06，服务方补齐负责人合同后再验迁移。[工作令及验收样例](https://github.com/LMSpark/spark-view-vue/blob/eee6bd5de4faf17bbc122b2790de3fa8b65a520b/notes/plan-bounded-delivery-course-correction.md) · [数据库入口回归](../tests/runtime/application/application-manager/application-database-picker.test.ts)

**WO-02 本地拆单的工程出口已核实。** 原批次根全量为 14,521/14,527，退出 1，组件单包类型检查退出 2。目录联接在 WO-05 复验 12/12。WO-07 修复 PageRuntime 兼容问题后，组件包及项目模型包类型检查通过。WO-09 合并候选根全量覆盖标准选择器 12 项、应用数据库入口 13 项和目录联接 12 项，全部通过。企业域负责人迁移仍待服务方提供正式候选、人员引用键和获准样本。[原批次及复验](https://github.com/LMSpark/spark-view-vue/blob/eee6bd5de4faf17bbc122b2790de3fa8b65a520b/notes/plan-bounded-delivery-course-correction.md#wo-02-本地拆单与-u3-22-验证记录2026-12-08)

**2026-12-08 纠偏 WO-01、WO-03 · S1、S2 修复。** 应用授权三页在回执丢失后提供原批次核验，已应用沿原成功路径呈现，零新派发；导航与维度目录的复制实现改用共用函数，项目管理页身份改读页面登记。全量 845 套 14,501 项与工程门禁通过。实服写入仍待既定合同。 [纠偏盘点](https://github.com/LMSpark/spark-view-vue/blob/eee6bd5de4faf17bbc122b2790de3fa8b65a520b/notes/research-course-correction-inventory.md)

**D／第 01、02 包 · 手动进入应用前复核原目录行，本批工程收尾。** 企业目录和应用管理共用项目导航守卫，在提交应用会话前复核用户点选的原查询行。来源行在等待中失效时保留原应用和页面。领码科技从两个正式入口进入同一人力资源工作台，后退回原地址，前进回目标节点。工程门禁通过，根全量及受影响套件复验合计 845 套 14,498 项通过。全量原报告有两项旧夹具失败，补装正式导航守卫后该套九项通过。交付基线 `01981e829`，本批交付后暂停。持久非空默认配置的正式冷登录仍待样本。 [阶段记录](../artifacts/.responsibility-layout-implementation/d-manual-application-entry-source/stage-log.md)

**C、D／第 02 包 · 恢复企业应用负责人分页、精确读取与派发前复核。** 选人、默认数据库沿各自视图共用标准选择弹窗。新增按原键确认主记录，再复核负责人草稿和三项依附。停用前在确认负责人后复读企业默认引用，原值变化时保留草稿。应用管理 88 项、相邻 7 套 127 项、工程门禁、生产构建及全量 845 套 14,494 项通过。领码科技从登记入口以隔离响应验证一笔保存、独立重开及失读后零追加派发。实服关系唯一性、正式保存及独立会话许可仍待服务合同与样本。 [阶段记录](../artifacts/.responsibility-layout-implementation/c-application-owner-restoration/stage-log.md)

**C／第 17 包 · CRM 三个原入口恢复任职分页核验与重试。** 客户权限、客户移交、外勤签到复用任职完整分页校验。服务少回记录时保留原业务详情，任职按原人员范围及页码重试，独立重开可确认完整零行。定向两套 16 项、工程门禁、生产前端构建及全量 845 套 14,486 项通过。领码科技沿正式 CRM 导航完成三入口烟测，九次任职查询使用隔离响应，实服业务行读取和写入均为零。正式跨应用共享授权与撤销仍待合同验收。 [阶段记录](../artifacts/.responsibility-layout-implementation/c-crm-reference-pagination-restoration/stage-log.md)

**C／第 17 包 · 独立人力资源项目恢复三条原主档链路。** 机构树、部门代字、工号、直属下级、适用岗位和任职详情重新连接原部门、人员、岗位入口。排序、人员资料、岗位说明和已有任职的指定字段沿原 DataView 提交并按原键回读。SPARK Data 恢复正式读取和首次写入的发送前校验，详情关闭及登录变动的五项回归均零派发。定向 4 套 373 项、数据包 69 套 1,684 项和全量 845 套 14,481 项通过。领码科技从正式人力资源工作台完成五组隔离烟测，实服业务行读取与写入均为零。企业对主数据项目的正式认领、任职新增和实服写入仍待既定合同验收。 [阶段记录](../artifacts/.responsibility-layout-implementation/c-hr-master-chain-restoration/stage-log.md)

**C／第 17 包 · 合并后恢复企业人员目录的两条查询入口。** 「按机构查任职」和「未分配人员」重新从原企业人员导航挂载。机构查询复用原任职实例、机构树及正式命名视图。未分配人员按标签独立装配，退出时释放，原任职筛选和机构选项的独立重试保留。八项改前反例全部转绿，合并 7 套 125 项，全量 844 套 14,414 项，工程门禁和前端生产构建通过。领码科技两次正式登录，从原入口按隔离数据核验两条流程，实服人员数据读取和业务写入为零。独立人力资源项目的正式企业归属仍按原合同验收。 [阶段记录](../artifacts/.responsibility-layout-implementation/c-enterprise-personnel-entry-restoration/stage-log.md)

**登录提交默认项目选择前复核。** 目录重组后的守卫已恢复远端 `a6f64603b` 已验的原企业配置复核。第一次读取的 `tenantEnterprise` 实例保留到导航结束，在平台提交应用会话前复核本次正式目录状态和同一企业原行，较晚的手动导航使旧选择失效。改前四种配置样本都缺第二次查询，改后三套 125 项通过。两份相关 ClassModel 由生成器更新，52 项门禁通过。领码科技实服登录后，两次按同一正式键读取企业行，结果为当前未配置默认项目，业务写入为零。源码已随 `eceade2fc` 推送，已配置目标在当前版本的实服落点仍待验。 [实施与验证](https://github.com/LMSpark/spark-view-vue/blob/eee6bd5de4faf17bbc122b2790de3fa8b65a520b/notes/plan-enterprise-default-activation-recheck.md)

**D · 默认项目配置区分字段漏返与正式空值。** 登录、设置、清除和停用前核引用共用原企业行验证及 `ent_config` 正式字段。查询漏返配置字段时显示读取失败，设置及停用校验零派发，清除收到回执后仍保留只读核验入口。明确的空值可按原合同设置，回读恢复只查原企业一行。三个改前反例均复现，改后五套 272 项通过。领码科技会话按同一认证企业原键读取两次，配置当前为空，业务读写为零。主仓标准门禁和 844 套、14,406 项全量回归均通过，核对报告与收集清单逐套一致，源码指纹在验收期间保持一致。非空默认项目的实服冷登录仍待获准样本。 [实施证据](https://github.com/LMSpark/spark-view-vue/blob/eee6bd5de4faf17bbc122b2790de3fa8b65a520b/notes/plan-enterprise-default-activation-recheck.md#默认项目原配置字段完整性) · [五套烟测](../artifacts/.responsibility-layout-implementation/d-default-configuration-projection-release/projection-smoke.log) · [实服只读](../artifacts/.responsibility-layout-implementation/d-default-configuration-projection-release/enterprise-default-live-evidence.json) · [全量回执](../artifacts/.responsibility-layout-implementation/d-default-configuration-projection-release/main-projection-full-coverage-acceptance.json)

**冻结源码的合并验收。** 上一轮旧工作区全量回归以 834 套通过、10 套失败结束，共 14,376 项通过、20 项失败；后续针对原失败文件的 293 项已通过。首次定版校验副本固定 5,190 个 Git 路径，类型和 Lint 通过，跨层门禁发现两条报表夹具仍将按键回读判为原请求终态。现已改为保留原批次并断言零重发，主仓跨层 2 项包用例与 15 项报表用例通过。 [首份定版门禁](../artifacts/.responsibility-layout-implementation/f-dimension-ledger-post-rebase-release/main-frozen-release-recheck/verify-frozen.log) · [回执门禁复测](../artifacts/.responsibility-layout-implementation/f-dimension-ledger-post-rebase-release/main-frozen-release-recheck/cross-layer-release-recheck.log)

**定版 Git 盘点。** 提交前主仓状态曾列出 1,028 项。754 项只变更 ClassModel 源文件时间，95 项按 Git 规则核算的对象哈希与原 HEAD 一致。其余 179 项通过暂存试运行，保留原时间戳的候选 ClassModel 包通过正式完整性检查。共享主仓随后产生合并提交 `eceade2fcf1946069a3ff78eafaa4af31b207577`，并已推送。远端 `refs/heads/main` 与本地 HEAD 的完整哈希相同，回读时工作区及暂存区为空。以 5,191 条冻结路径清单复查此提交，新增和缺失路径均为零，仅两份验收日志的内容与副本不同。类型、Lint 和规则检查退出 0，根目录检查用同一判定函数核对冻结的 Git 路径清单。 [定版范围清单](../artifacts/.responsibility-layout-implementation/f-dimension-ledger-post-rebase-release/main-frozen-release-recheck/git-frozen-scope-audit.json) · [暂存试运行](../artifacts/.responsibility-layout-implementation/f-dimension-ledger-post-rebase-release/main-frozen-release-recheck/git-scoped-stage-preview.json) · [提交源码校验](../artifacts/.responsibility-layout-implementation/f-dimension-ledger-post-rebase-release/main-frozen-release-recheck/committed-main-vs-frozen-v2.json) · [定版门禁](../artifacts/.responsibility-layout-implementation/f-dimension-ledger-post-rebase-release/main-frozen-release-recheck/verify-frozen-v2.log)

**远端提交后的全量验收。** 冻结回归的原失败范围在主仓复跑七套 273 项全部通过。调整来源替换和接口删除测试的等待条件，保留正式保存、回读及零派发断言。上一轮主仓回归完成 843 套 14,401 项，最后的组件单例检查在收集时扫描了 Git 已忽略的验收产物。确认剩余范围后结束旧 worker，改为按 Git 清单检查正式源码，原违规导入在源目录下被准确定位到第一行，忽略目录中的相同内容通过。修订后的单例检查在全量回归中用时 3.14 秒。主仓 `pnpm run verify` 及全量回归均退出 0，844 套、14,402 项全部通过，报告与收集清单逐套一致，测试前后文件指纹一致。 [全量验收回执](../artifacts/.responsibility-layout-implementation/f-dimension-ledger-post-rebase-release/main-frozen-release-recheck/main-v4-full-coverage-acceptance.json) · [前 843 套对照](../artifacts/.responsibility-layout-implementation/f-dimension-ledger-post-rebase-release/main-frozen-release-recheck/main-v3-partial-module-receipt.json) · [忽略目录反例](../artifacts/.responsibility-layout-implementation/f-dimension-ledger-post-rebase-release/main-frozen-release-recheck/singleton-scope-ignored-green.log) · [正式源码反例](../artifacts/.responsibility-layout-implementation/f-dimension-ledger-post-rebase-release/main-frozen-release-recheck/singleton-scope-source-red.log)

<a id="flow-model-directory-save-recovery"></a>

**流程模型目录原保存核验。** 87F0 目录和编辑弹窗通过同一处理函数调用标准 `DataSet.verifySaveJournalAndRead`，核验 `WFM_FLOW_MODLE` 的原保存批次。改前页面夹具中，丢失删除回执后目录缺少核验入口，定向反例失败 1 项。改后删除、编辑各验证一次派发、按原键只读核验及原批次仍未确认。终态未知时保留原捕获，锁住普通增删改及刷新。独立目录读不到已删除行时，原实例仍保留待核验结果。明确未生效时保留编辑上下文，目录回读失败单独反馈。原批三套 22 项、类型检查和三文件 ESLint 通过。[改前反例](../artifacts/.responsibility-layout-implementation/f-dimension-ledger-post-rebase-release/main-native-plan-node-release/flow-model-recovery-red.log) · [改后复测](../artifacts/.responsibility-layout-implementation/f-dimension-ledger-post-rebase-release/main-native-plan-node-release/flow-model-recovery-green.log)

**2026-12-10 N7 文档归并。** 本批只迁移原计划中的验收证据和一处台账入链。后续工程验收由 WO-06 接续。87F0 的正式服务编辑、删除、原请求终态和独立重开仍待服务合同、测试样本及写入授权。旧计划保留至两次 30 天复查完成，原文可从 `git show 6a6ebd5d113855a3b5405c309380794bd582f923:notes/plan-flow-model-directory-save-recovery.md` 读取。[后续工程验收](https://github.com/LMSpark/spark-view-vue/blob/eee6bd5de4faf17bbc122b2790de3fa8b65a520b/notes/plan-spark-data-save-batch-recovery.md#2026-12-06-第-16-包流程模型目录的原提交核验) · [2027-01-05 度量](ai-code-metrics.md#2026-12-06-第-16-包流程模型目录) · [2027-01-07 度量](ai-code-metrics.md#2026-12-08-第-16-包-wo-06-流程模型目录)

**合并回归重新核对。** 应用切换夹具沿当前目录 DataView 的完整读取、正式行投影和原行校验，保留成功只提示一次、切换失败保留来源目录的断言。应用切换及目录两套 16 项通过。覆盖旧全量报错和新增流程页面反例的集中复跑共 11 套 293 项通过，当前类型检查退出 0。原全量进程始于旧工作区版本，阶段 Git 定版仍待其结束和最终范围核对。 [集中复跑](../artifacts/.responsibility-layout-implementation/f-dimension-ledger-post-rebase-release/main-native-plan-node-release/current-original-failures-combined.log) · [应用目录](../artifacts/.responsibility-layout-implementation/f-dimension-ledger-post-rebase-release/main-native-plan-node-release/current-app-navigation-retest.log)

**变基后原生 Plan 与发布收据。** 主仓两条入口共用正式蓝图原节点视图。工作 Plan 先核原节点，再核当前人菜单和主场景。配置页核发布指针，保留装配后的原节点与授权复核。主仓 3 套 210 项通过，类型、定向 Lint、架构、页面配置、蓝图真源与 ClassModel 完整性检查退出 0。原生 Plan 候选已用领码科技会话独立装配两次，验证 6 个模型。主仓用同一企业会话独立两次核验 SmartBid Page04 的发布收据和原入口，业务行读取和业务写入为零。 [合并烟测及实服证据](../artifacts/.responsibility-layout-implementation/f-dimension-ledger-post-rebase-release/main-native-plan-node-release/main-git-backlog.md) · [原生实服证据](../artifacts/.responsibility-layout-implementation/f-dimension-ledger-post-rebase-release/native-plan-original-node.md)

**主仓 Git 积压。** 19:05 主仓工作区 1,019 项、暂存 0 项。ClassModel 生成目录占 903 项，18:45 逐文件核对中有 746 项只变更分片时间戳，85 项规范化后无内容差异。待推送的 12 笔提交仍含 7 个重复页面路径和 3 个重复场景，工作区已修复。文档检查跳过已忽略的产物目录后通过，整套规则门禁复跑退出 0。全量回归已观察到 18 项失败，报表、流程模型回执各有一条在独立复测中仍失败。该次工作区未提交或推送，远端 `main` 回读为 `cba611c41`。 [逐类核对、全量输出及复现](../artifacts/.responsibility-layout-implementation/f-dimension-ledger-post-rebase-release/main-native-plan-node-release/main-git-backlog.md)

**变基后原回执恢复与 ClassModel 收敛。** 主仓恢复按原 owner 严格只读核验，维度、流程、报表和包级回执共 103 项通过。企业配置回读与场景加载的候选均只有一个声明，类型、定向 Lint 和 ClassModel 门禁通过。候选验证场景消费者 162 项、默认项目 40 项、入驻配置 30 项、ClassModel 52 项。主仓在途改动选用了不同的场景入口落点，尚需核合并后的模型装配、原节点精确读取及个人授权。暂存为 0，远端仍为 `cba611c41`。 [本批验证与补丁](../artifacts/.responsibility-layout-implementation/f-dimension-ledger-post-rebase-release/class-model-contract-followup.md)

**变基后蓝图装配与保存核验。** 主仓共享装配器统一注册正式蓝图导航规则，定向 108 项及架构门禁通过。回执补丁在当前源码快照通过类型检查和 219 项跨层回归，待与主仓 DataView 同段在途改动合并。既有 ClassModel 仍有两项公开类型重名。当前暂存为 0，远端 `main` 回读为 `cba611c41`。 [本批实施与验收](../artifacts/.responsibility-layout-implementation/f-dimension-ledger-post-rebase-release/main-followup-receipt-and-blueprint.md)

**变基入口恢复。** 主仓清除 7 条页面和 3 条场景的重复登记，保留与远端发布相符的条目。Vue 登记回归 26 项通过。7 套业务烟测恢复收集，168 项通过，维度原回执两项与蓝图 DataSet Plan 导航校验一项失败。主仓暂存为 0，本地 12 个提交待合并验收。ClassModel 公开类型重复及 lint 结果见本批记录。 [Git 与入口恢复日志](../artifacts/.responsibility-layout-implementation/f-dimension-ledger-post-rebase-release/main-git-queue-audit.md)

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

<a id="cross-layer-refactor-acceptance"></a>

**A／F · 跨层验收接入根门禁。** 根门禁分别按 SPARK Data 和宿主的测试配置执行公开保存日志与真实报表页恢复。`1ad0eb557` 交付基线的报表目录与恢复用例位于同一文件，该次配对通过包侧 2 项和报表侧 42 项。隔离重放原日志旁路后，包侧两项和应用侧明确未生效后的原批次恢复均失败。缺文件、未收集、同层配对及部分跳过均退出 1。另以 PageRuntime 和页面场景输入配对 45、42 项，验证脚本适用于其他层。该候选的 Windows 冻结副本通过目录联接定向复验 12 项及全量 798 套、14,153 项，两项命令均退出 0。[实施及复验记录](../artifacts/.responsibility-layout-implementation/a-b-runtime-and-design-layout-release/stage-log.md)

**2026-12-06 原配对门禁验收。** 保存日志的公开投影用真实 DataSet 准备和取消验证。原批按包内与宿主各自的 Vitest 配置执行，DataSet 与拆分后的报表恢复用例配对通过 2＋15 项，PageRuntime 与页面场景输入配对通过 45＋42 项。重放直接读取内部日志的旁路使投影和宿主恢复用例失败。缺文件、同包配对、未收集及部分跳过的四项对照均退出 1。SPARK Data 包内 69 个测试文件、1,681 项与根工程门禁均通过。根应用总集通过 6,995 项、失败 1 项，退出 1。仓库场景存储的测试夹具在创建目录联接时遇到 Windows `EPERM`，当时尚未调用被测存储。原批使用本地夹具，实服业务操作为零。[原配对日志](../artifacts/cross-layer-refactor-acceptance-1796516830071/pair.log) · [原反例日志](../artifacts/cross-layer-refactor-acceptance-1796516830071/mutation.log) · [原全量中止记录](../artifacts/cross-layer-refactor-acceptance-1796516830071/host-tests.log)

**2026-12-10 RC-08 跨层验收计划退役。** 本批在旧计划、两处入链和本条台账内处理一次文档移交，出口核验两处链接直达本条并能从 Git 读取原文。原计划的阶段结论及后续复验已归入本条，两处入链已迁移。交付提交 `6a6ebd5d1` 对应的定版工作区再次通过根工程门禁和全量 850 套、14,612 项。2027-01-05 的 30 天存活验证在度量台账继续回填。原文通过 `git show 6a6ebd5d113855a3b5405c309380794bd582f923:notes/plan-cross-layer-refactor-acceptance.md` 查阅。[目录联接复验](../artifacts/.responsibility-layout-implementation/a-b-runtime-and-design-layout-release/repository-scenario-store.log) · [度量回填](ai-code-metrics.md#2026-12-06-公共包重构的跨层验收)

**C／第 17 包 · 主档详情先核原键再接纳行。** 机构、人员、岗位、CRM 和我的申请复用共享详情读取。正式结果在进入详情 DataView 前核对原列表调用、唯一正式键、范围条件和本次字段许可。回包不符时原视图不接纳该行。CRM 列表和详情共用客户设置类型校验，结束本次详情时只释放该次校验器。 [实施记录](../artifacts/.responsibility-layout-implementation/c-formal-master-detail-admission-release/stage-log.md) · [远端核验](../artifacts/.responsibility-layout-implementation/c-formal-master-detail-admission-release/remote-delivery.json)

**F／第 20 包 · 共用配置层在装载后复核发布来源。** 普通配置页、配置首页和显式重载共用 PageRuntime 的原收据复核。场景装配完成后再确认同一蓝图节点、个人入口、工具版本与主场景。复核失败时释放未公开的数据集，原脚本和业务查询未启动。原配置首页的无权候选仍按既有选路合同处理。旧代次晚到不得清除新场景。 [实施记录](../artifacts/.responsibility-layout-implementation/f-published-page-load-recheck-release/stage-log.md) · [远端核验](../artifacts/.responsibility-layout-implementation/f-published-page-load-recheck-release/remote-delivery.json)

**B／第 03 包 · 模块撤销按原关系与节点回读。** 入驻应用授权先由原 DataSet 核验正式删除回执，再查原企业的原关系和同节点是否仍有生效授权。查询失败、旧关系或另一有效关系仍存在时，沿当前弹窗核同一原目标，已确认撤销零重复派发。改前三项反例，专项 5 项、合并 19 套 468 项通过。正式服务写入及个人运行许可仍分别验收。 [实施记录](../artifacts/.responsibility-layout-implementation/b-module-revocation-readback-release/stage-log.md) · [远端核验](../artifacts/.responsibility-layout-implementation/b-module-revocation-readback-release/remote-delivery.json)

**C／第 02 包 · 创建应用时复核负责人草稿。** 从企业应用管理入口先按原键确认主记录。生成导航根后复用应用编辑的负责人意图校验。更换或撤回负责人时保留已入库主记录，三项依附均停止派发。显式再保存时用新核对的负责人及已确认的项目键，数据库、负责人和根导航分别独立回读。两项改前反例，合并 10 套 296 项通过。正式新增、服务端原请求终态及跨会话重开继续按服务样本核验。 [实施记录](../artifacts/.responsibility-layout-implementation/c-application-creation-partial-settlement-release/stage-log.md) · [远端核验](../artifacts/.responsibility-layout-implementation/c-application-creation-partial-settlement-release/remote-delivery.json)

**D／第 01、02 包 · 登录进入默认项目时核对正式项目状态。** 从 5914 按认证企业主键读默认项目。正式目录状态规则由保存预检和登录两个检查点共用。实际项目选择将同一正式目录结果的主键和可读状态交给应用会话提交前的同步检查，状态停用或不可读时恢复企业应用目录。三项改前反例，专项 181 项、合并 1,032 项通过。领码科技 Edge 正式登录，隔离样本有效状态进入人力资源工作台，另两路恢复目录且目标菜单未读取。实服业务记录和配置写入为零。 [实施记录](../artifacts/.responsibility-layout-implementation/d-default-project-activation-status-release/stage-log.md) · [Edge 烟测](../artifacts/.responsibility-layout-implementation/d-default-project-activation-status-release/default-project-status-browser-1796555633719.json) · [远端核验](../artifacts/.responsibility-layout-implementation/d-default-project-activation-status-release/remote-delivery.json)

**C／第 17 包 · 主数据引用读取核对原调用。** 部门上级、适用岗位、部门任职和人员编号核验在 HTTP 准备期间失去原档案时停止发送。由 SPARK Data 按本次视图代次和输入，在正式传输前核对。有效的相同查询继续共用在途请求，同键重开可独立读取。四个改前反例在隔离挂载复验，Edge 从领码科技正式工作台证明关闭的上级编号查询零派发、重开同档案仅发一次。业务样本在本地提供，实服组织、岗位、人员及任职记录读写为零。 [实施记录](../artifacts/.responsibility-layout-implementation/c-hr-formal-read-dispatch-release/stage-log.md) · [Edge 烟测](../artifacts/.responsibility-layout-implementation/c-hr-formal-read-dispatch-release/hr-formal-dispatch-browser-1796554652470.json) · [远端核验](../artifacts/.responsibility-layout-implementation/c-hr-formal-read-dispatch-release/remote-delivery.json)

**C／第 17 包 · 人力资源岗位详情保留原机构级别。** 从领码科技的人力资源工作台及原岗位节点进入 8F8C。详情同时查询原岗位 ID 与当前机构级别，列表和新详情都核对可读级别。同键调级后旧级别无详情，独立重开后选新级别才可读取。改前四项反例，定向 38 项、组织及相邻消费者 198 项通过。Edge 正式菜单配合隔离岗位覆盖正常读取、调级、独立重开及不可读级别。实服人员、组织和岗位业务读写为零。 [实施记录](../artifacts/.responsibility-layout-implementation/c-hr-job-detail-original-scope-release/stage-log.md) · [Edge 烟测](../artifacts/.responsibility-layout-implementation/c-hr-job-detail-original-scope-release/hr-job-browser-1796553848783.json) · [远端核验](../artifacts/.responsibility-layout-implementation/c-hr-job-detail-original-scope-release/remote-delivery.json)

**F／第 16 包 · 流程设计的数据库及文件分阶段保存。** 从 87F0 打开 6E462 后，数据库分项齐全才派发同一批次的原设计文件。文件按正式目标及提交字节核验。五个数据库模型的回执中断只读原键、等待正式终态，明确拒绝保留原草稿。已确认、工作区回读失败可独立重试读取。工程合并 1,039 项、Spark Data 1,672 项通过。实服数据库原请求终态及写入仍待源服务合同。 [本批记录](https://github.com/LMSpark/spark-view-vue/blob/eee6bd5de4faf17bbc122b2790de3fa8b65a520b/notes/plan-spark-data-save-batch-recovery.md#2026-12-06-第-16-包流程设计的数据库和文件原回执)

**F／第 16 包 · 流程模型目录按单行提交及回读。** 87F0 的新增、编辑、删除均按原流程模型键保存。收到回执后独立读正式键，遗漏或错值单独报告。编辑窗和目录共用原提交核验，回执中断时保留草稿、实例和原批次，避免重发。合并 1,036 项通过。领码科技用正式菜单和隔离样本复验新增及重开、编辑断线和删除断线，实服流程行零读写。真实保存与服务端原终态待验。 [本批记录](https://github.com/LMSpark/spark-view-vue/blob/eee6bd5de4faf17bbc122b2790de3fa8b65a520b/notes/plan-spark-data-save-batch-recovery.md#2026-12-06-第-16-包流程模型目录的原提交核验)

**F／第 02 包 · 应用数据库关联按原关系回读。** 应用管理弹窗与独立关联页经 93DF 共用新增和解除的保存合同。确认后按原应用、资源类型和关系键回读，回执中断只核原批次。定向 7 项，正式菜单下用隔离样本完成新增、独立重开和解除丢回执两条浏览器烟测。实服关联数据零读写。真实写入及原请求终态服务合同待验。 [本批记录](https://github.com/LMSpark/spark-view-vue/blob/eee6bd5de4faf17bbc122b2790de3fa8b65a520b/notes/plan-spark-data-save-batch-recovery.md#2026-12-06-第-02-包应用数据库关联保存闭环)

**F／第 15 包 · 报表按原提交核验。** 报表头及版本两个 DataTable 共用原请求核验策略，覆盖新增、编辑、删除、启用、模型绑定及版本维护。丢回执后匹配行保持待核验且零重发。合并 193 项、SPARK Data 1,672 项、ClassModel 52 项、根门禁与生产构建通过。领码科技从正式菜单用隔离样本核验报表头和版本编辑，实服报表业务行零读写。原请求终态服务合同和真实写入闭环待验。 [本批记录](https://github.com/LMSpark/spark-view-vue/blob/eee6bd5de4faf17bbc122b2790de3fa8b65a520b/notes/plan-spark-data-save-batch-recovery.md#2026-12-06-第-15-包报表原提交终态)

**AW-01 · 跨应用切换和浏览器历史已用定版构建接实服复验。** 领码科技从元数据管理原生页切到 SmartBid 发布页，目标菜单在途时同址重进两种调用均恢复原请求域并保留原历史条目。正常切换、后退和前进的独立页面重建通过，合计七项浏览器烟测和 193 项回归。代码基线 `bdaf4dd8b4dd73f7bdace6b128ce09d41310c10e`，实服业务零读写。独立部署站点仍待核对应构建。 [本批记录](https://github.com/LMSpark/spark-view-vue/blob/eee6bd5de4faf17bbc122b2790de3fa8b65a520b/notes/plan-application-navigation-scope-recovery.md#2026-12-06-应用切换的实际浏览器复验)

**E／AW-07 · 撤回、重申和审核共用原提交核验，已推送。** 申请方沿 47DA，审核方沿 C06D。通过和不通过的原键可在审核关窗后从列表核验。改后六项定向、八套 571 项合并、ClassModel 52 项、根门禁及构建通过。领码科技正式登录进入两路原界面，用本地样本复验四次丢回执，均待核验且零重发，实服业务零读写。远端 `e0e4cbad79f70d7369719e50164d633220d249ea` 已回读。真实双企业办理、服务正式终态、条件提交及共享撤回继续按正式合同验收。 [本批记录](https://github.com/LMSpark/spark-view-vue/blob/eee6bd5de4faf17bbc122b2790de3fa8b65a520b/notes/plan-enterprise-app-auth-save-receipt.md#2026-12-06-撤回重申与审核的原提交核验)

**E／AW-07 · 新增申请丢回执可核原提交，已推送。** 独立和内嵌申请共用 0221 原批次，通过正式数据库 owner 按原键只读。读到当前匹配行但缺原请求终态时保留待核验，禁止重发。合并 568 项、数据层 1670 项、ClassModel 52 项、根门禁与构建通过。领码科技正式入口以隔离样本复验两种丢回执，实服申请行零读写。远端 `590b0a105695f9a4fc04ea5dd4639a28c4d1827d` 已回读。审核办理、报表、库表目录和流程的原请求终态继续按正式合同逐项推进。 [本批记录](https://github.com/LMSpark/spark-view-vue/blob/eee6bd5de4faf17bbc122b2790de3fa8b65a520b/notes/plan-enterprise-app-auth-save-receipt.md#2026-12-06-申请方新增回执丢失后的原提交核验)

**AW-01 · 跨应用切换和浏览器历史已用定版构建接实服复验。** 领码科技从元数据管理原生页切到 SmartBid 发布页，目标菜单在途时同址重进两种调用均恢复原请求域并保留原历史条目。正常切换、后退和前进的独立页面重建通过，合计七项浏览器烟测和 193 项回归。代码基线 `bdaf4dd8b4dd73f7bdace6b128ce09d41310c10e`，实服业务零读写。独立部署站点仍待核对应构建。 [本批记录](https://github.com/LMSpark/spark-view-vue/blob/eee6bd5de4faf17bbc122b2790de3fa8b65a520b/notes/plan-application-navigation-scope-recovery.md#2026-12-06-应用切换的实际浏览器复验)

**F · 第三版 Dataset 发布清单读端已推送。** 配置页按已发布 Plan 原文和当前菜单装配，核主附场景、正式模型身份及执行规则。保留第一、二版读取。合并 431 项、应用壳 83 项、ClassModel 52 项、根门禁和构建通过。领码科技只读两次冷开 SmartBid 第一版正式配置页，并打开元数据管理原生页。远端 `bdaf4dd8b4dd73f7bdace6b128ce09d41310c10e` 已回读。设计器继续按现行格式写入，第三版启用待读端部署和正式存储、指针合同验收。 [本批记录](https://github.com/LMSpark/spark-view-vue/blob/eee6bd5de4faf17bbc122b2790de3fa8b65a520b/notes/plan-page-publication-scenario-proof.md#2026-12-06-第三版发布-dataset-读取端定版)

**E／AW-07 · 申请、审核结果与获批应用入口已推送。** 申请提交及审核按原回执和原关系键展示结果。原申请详情按本次可读的生效关系发起，由正式目录和本人导航决定首页。合并回归 324 项、ClassModel 52 项、根门禁与构建通过。领码科技真实登录和菜单下，以本地申请样本核目标工作台及菜单拒绝后重开原申请。实服申请行和写入均为零。远端 `0489fe3dc3fead23d05a361c945b871604be74d7` 已回读。真实双企业审批、条件提交与共享撤回按正式合同待验。 [本批记录](https://github.com/LMSpark/spark-view-vue/blob/eee6bd5de4faf17bbc122b2790de3fa8b65a520b/notes/plan-responsibility-based-directory-layout.md#2026-12-06-e-应用申请结果与业务入口定版)

**D · 停用与负责人同次办理的派发复核已推送。** 同一应用先核负责人，再按认证企业键重查默认引用。派发前复核停用与负责人原草稿，后来编辑保留。合并 274 项、ClassModel 52 项、根门禁及构建通过。领码科技实服配置为空，配置过默认项目的登录采用本地浏览器样本，业务零写入。远端 `142c00b054eb4be86482e98b7022186dcd90aca1` 已回读。服务端并发裁决、真实停用及持久默认项目后的普通成员登录仍待验。 [本批记录](https://github.com/LMSpark/spark-view-vue/blob/eee6bd5de4faf17bbc122b2790de3fa8b65a520b/notes/plan-responsibility-based-directory-layout.md#2026-12-06-d-停用与负责人同次办理的派发核验)

**C／AW-03 · 应用开通及负责人原关系核验已推送。** 原应用管理先确认主记录，再分别核对默认数据库、负责人、导航根的回执与回读。重复或失权的关系不派发，原回执丢失只核验，后到草稿保留。合并 265 项、ClassModel 52 项、根工程门禁和构建通过。领码科技核原企业应用管理和同一人力资源项目的原入口，人员业务数据零读取和零写入。远端 `426c34727a7fd07b3fcad180f8bc24d2c2e61c0d` 已回读。唯一主数据项目的正式认领、首位维护人实服权限及保存闭环待验。 [本批记录](https://github.com/LMSpark/spark-view-vue/blob/eee6bd5de4faf17bbc122b2790de3fa8b65a520b/notes/plan-responsibility-based-directory-layout.md#2026-12-06-c-应用主记录与首位负责人交付定版)

**F／AW-03 · 场景定义按原准备批次结算，已推送。** 数据空间历史、蓝图历史与工具栏及 AI 内联采用同一原批次校验。后来同键草稿保留，部分回执保持分项，未知只查原提交。应用合并 776 项、数据层 1670 项、ClassModel 52 项及工程门禁与构建通过。领码科技只读进入「软件项目管理」的蓝图内容设计并确认原节点绑定，场景历史与实服保存回读待验。远端 `501ca907cb4b115df2894568f7145e17461d610c` 已回读。 [本批记录](https://github.com/LMSpark/spark-view-vue/blob/eee6bd5de4faf17bbc122b2790de3fa8b65a520b/notes/plan-spark-data-save-batch-recovery.md#2026-12-06-f-场景定义原准备批次远端定版)

**D · 默认项目明确拒绝后保留后来配置，已推送。** 应用管理和租户门户共用原企业配置。原保存明确未应用时只处理原草稿，后来同键编辑保留，未知只核原批次。合并 120 项、ClassModel 52 项、工程门禁和构建通过。领码科技正式入口的写入对照与默认项目正向冷开采用本地样本。远端 `899726577296737f26f36a8e694d5008aaeabeaf` 已回读。实服配置写入和持久默认值的普通成员登录待验。 [本批记录](https://github.com/LMSpark/spark-view-vue/blob/eee6bd5de4faf17bbc122b2790de3fa8b65a520b/notes/plan-responsibility-based-directory-layout.md#2026-12-06-d-默认项目保存失败保留后来企业配置)

**F／AW-03 · 共用项目维度来源与规则整组保存已推送。** 两个原入口共用 SPARK Data 首次实际派发校验。准备或传输前发生修改时保留草稿并停止提交。原回执确认后按正式绑定及视图回读。维度及相邻消费者 320 项、数据包 1669 项、ClassModel 52 项、工程门禁和构建通过。领码科技只读核 7 个正式模型并经实际应用入口打开两个对话框，业务响应为本地样本。远端 `1ba83b8cfdd43b105a307f91c8eb052f690b2e15` 已回读。实服条件提交和历史台账待验。 [本批记录](https://github.com/LMSpark/spark-view-vue/blob/eee6bd5de4faf17bbc122b2790de3fa8b65a520b/notes/plan-spark-data-save-batch-recovery.md#2026-12-06-aw-03-维度完整原组的远端整合)

**F／AW-03 · 维度目录删除回读接入主仓。** 维度定义和业务分类按当前人原记录复核编码和删除许可，经四个命名视图核对正式引用，再沿原 DataView 捕获单行删除。回执未知只核原批次。已确认后按原键核记录消失，失败保留只读重试。应用管理复用原键回读。当前主仓八套 242 项离线合并回归通过，实服业务删除待验。待服务方确认并发条件并提供获准样本，再验真实回执及独立重开。 [本批记录](#n7-dimension-directory-readback)

**B／AW-07 · 入驻授权沿原关系定版推送。** 应用授权及撤销按原企业、应用、正式关系键回读。已有模块取消核父应用、导航和原查询，失效时只撤本次删除草稿。合并 174 项，SPARK Data 1662 项、工程门禁及构建通过。实服核两个正式模型并从原入驻入口做本地样本烟测，实服零业务写入。远端 fd0565923fdd2ea830447903eac94ba77134499c 已回读。模块新增、实服变更、撤销后权限与平台委派待验。 [本批记录](https://github.com/LMSpark/spark-view-vue/blob/eee6bd5de4faf17bbc122b2790de3fa8b65a520b/notes/plan-responsibility-based-directory-layout.md#2026-12-06-b-企业应用与模块原关系定版)

**C · 蓝图数据空间绑定已定版推送。** 新增、改绑和下游装配沿同一正式目录及原节点。待保存、原回执未知或回读未确认时，页面保持原已确认空间。合并 559 项、绑定专项 17 项、工程门禁与构建通过。领码科技从人力资源原蓝图核对两个节点和两个正式空间。远端 1dd0dd213d64dc2d5e04f4e47701903edca3b2f9 已回读。实际增改和正式主数据项目认领待验。 [本批记录](https://github.com/LMSpark/spark-view-vue/blob/eee6bd5de4faf17bbc122b2790de3fa8b65a520b/notes/plan-responsibility-based-directory-layout.md#2026-12-06-c-蓝图数据空间绑定定版)

**F／AW-03 · 第 20 包发布快照实际派发校验已推送。** 工具、清单与共享场景的主上传和回退沿原 DataView 核同一发布调用。已确定零派发按原编号结算，未知结果走原编号只读核验。合并 380 项，SPARK Data 1662 项及项目模型 339 项通过。领码科技只读核对 SmartBid 正式设计入口和发布页。远端 dabcf803569e6d63e11b1e24e78fec3fbc505b34 已回读。实服快照写入与原结果仍待样本。 [本批记录](https://github.com/LMSpark/spark-view-vue/blob/eee6bd5de4faf17bbc122b2790de3fa8b65a520b/notes/plan-page-publication-scenario-proof.md#2026-12-06-快照派发前核对原发布调用)

**F／AW-03 · 第 20 包原编号快照恢复已推送。** 重开后规则、脚本、样式、清单和共享场景可沿原正式文件编号查询。较晚保存的工作清单保留，缺失或异字节不结算。定版 291 项，根 13935 项和工程门禁通过。领码科技打开正式 SmartBid 已发布页面，核三文件哈希，实服写入为零。远端 9535cc343d75a43bfb1be1e79ec7d764dcbae350 已回读。真实丢回执与同编号并发留待正式样本。 [本批记录](https://github.com/LMSpark/spark-view-vue/blob/eee6bd5de4faf17bbc122b2790de3fa8b65a520b/notes/plan-page-publication-scenario-proof.md#2026-12-06-原编号快照恢复定版)

**C／第 15、18 包 · 创建人双键查询已推送并实服只读验收。** 监控、报表目录与版本共用原列表引用查人。领码科技两次独立打开正式监控，原键一致；从正式报表目录按一条原报表进入历史版本，目录和版本分别显示正式姓名。本轮实服写入为零，合并 7 套 155 项及工程门禁通过。远端 35ea0eadeb5542cf7c65bc77f4dc2a0f3d6f37a8 已回读。 [验收和证据](https://github.com/LMSpark/spark-view-vue/blob/eee6bd5de4faf17bbc122b2790de3fa8b65a520b/notes/plan-flow-monitor-creator-query.md#2026-12-06-监控与报表创建人双键交付)

**AW-08／第 16 包 · 节点授权保存核对原节点已推送。** 同键重读后撤下旧面板，面板保存及整页保存都在实际派发前核对同一原节点。失效不提交且保留草稿，已派发的原提交可按原回执核验。合并 13 套 234 项及 SPARK Data 1662 项通过。领码科技从正式入口打开设计并用本地样本显示节点授权。远端 268aca964724e7a90b1ea8cd1078e0021946dad8 已回读。实服写入和下游办理待验。 [验收和证据](https://github.com/LMSpark/spark-view-vue/blob/eee6bd5de4faf17bbc122b2790de3fa8b65a520b/notes/plan-workflow-design-row-identity.md#2026-12-06-节点授权面板和保存持续核对原节点)

**AW-03／第 04 包 · 工作 Plan 沿原查询核字段已推送。** 字段隐藏、脱敏或元数据查询被替换时保留已确认参数和 Plan 待处理，恢复后只续写原文件。6 项反例修复，合并 19 套 907 项、工程门禁和构建通过。领码科技从正式目录核四个模型的 45 个生成字段，真实工作 Plan 写入及原文件独立重开待验。远端 6b178eba21aceb8f5208fde1d7c1549fe275abde 已回读。 [验收和证据](https://github.com/LMSpark/spark-view-vue/blob/eee6bd5de4faf17bbc122b2790de3fa8b65a520b/notes/plan-spark-data-save-batch-recovery.md#2026-12-06-工作-plan-使用原查询的正式字段)

**F · 运行测试与 ClassModel Worker 归位已推送。** 本批按当前调用链迁移 69 份文件，62 套 2034 项迁前迁后全部通过，根收集 795 个测试文件。页面设计、流程消费、工程门禁和构建通过。Edge 执行唯一 Worker 并读取 DataSet 指南，领码科技实际冷开 SmartBid 正式发布页。远端 0191fc2b471a58daf9bbc2357a71994dbf0f5163 已回读。业务行以本地样本验证。 [验收和证据](https://github.com/LMSpark/spark-view-vue/blob/eee6bd5de4faf17bbc122b2790de3fa8b65a520b/notes/plan-responsibility-based-directory-layout.md#2026-12-06-f-运行测试与-classmodel-worker-归位交付)

**F · PDF 核验资源归位已推送。** 上传、初始化、只读投影和恢复日志归到资源专题，7 份测试随业务归位。定向 85 项前后等同，合并 14 套 384 项及门禁与构建通过。领码科技从正式 PDF 页面用本地样本完成历史、错请求拒绝、原任务回读和独立重开恢复。远端 2a212648ade2aaa20f5d50d4bc6abaefdf122e4f 已回读。实服业务办理待验。 [验收和证据](https://github.com/LMSpark/spark-view-vue/blob/eee6bd5de4faf17bbc122b2790de3fa8b65a520b/notes/plan-responsibility-based-directory-layout.md#2026-12-06-f-pdf-核验资源归位交付)

**AW-01 · 原生复合入口首读已推送。** 主目录和必需伙伴视图都通过原查询核验后才开放流程设计入口，失效后重试重新装配。领码科技从元数据管理正式导航进入，使用本地响应验证等待、伙伴失败、重试并只显示本次结果。合并 48 套 400 项、工程门禁与构建通过。远端 87078edf6830d43b344024e569d2980c6650a36f 已回读。正式业务记录授权与办理待验。 [验收和证据](https://github.com/LMSpark/spark-view-vue/blob/eee6bd5de4faf17bbc122b2790de3fa8b65a520b/notes/plan-responsibility-based-directory-layout.md#2026-12-06-原生复合入口首读交付)

**AW-03／第 20 包 · DataView 完成通知归原查询已推送。** 原查询被筛选、排序、自动定位或后继请求替换时，旧请求不触发配置页完成函数。列表、独立树、文件、本地与级联共用完成判定。合并 11 套 443 项、数据包 1662 项与工程门禁通过。根全量初跑 13900 项通过，既有数字夹具失败已校正并复测通过。领码科技从 SmartBid 已发布入口用本地响应复核零旧通知、一次重读通知。远端 37c137cdf5ec7df3ff8d3339b03851e3ec7279fb 已回读。带正式完成函数的已发布实服样本待验。 [验收和证据](https://github.com/LMSpark/spark-view-vue/blob/eee6bd5de4faf17bbc122b2790de3fa8b65a520b/notes/plan-spark-data-save-batch-recovery.md#2026-12-06-dataview-查询完成交付)

**F · 蓝图原型历史切换和原回执恢复已推送。** SmartBid 切节点、查询失败时隔离旧历史，重试仅显示当前节点版本。未知新增复用 SPARK Data 原视图分项回执，按其中的正式版本键回读。合并 3 套 295 项、数据包 1650 项、工程门禁和构建通过。领码科技从真实入口复核，历史版本为本地样本。远端 37ca41b31960c20e3e3ae995a6d7a0a5533f8bf3 已回读，实服保存和恢复待验。 [实施与证据](https://github.com/LMSpark/spark-view-vue/blob/eee6bd5de4faf17bbc122b2790de3fa8b65a520b/notes/plan-responsibility-based-directory-layout.md#2026-12-06-f-蓝图原型历史切换与原回执恢复交付)

**B · 入驻名单通用改密入口已退役。** 移除普通企业名单的按钮、弹窗和生成引用，原应用授权、审核及配置入口继续沿原场景。领码科技从实际入口复核，本地样本显示名单刷新后拒绝旧配置，重新选择另一企业时，配置与候选均按当前原键读取。合并 6 套 252 项、工程门禁和构建通过，远端 7927e0c5d8544a4867b29c888cbf8df4cdcc9cb0 已回读。平台应用正式委派及专用凭据办理仍待服务合同。 [实施与证据](https://github.com/LMSpark/spark-view-vue/blob/eee6bd5de4faf17bbc122b2790de3fa8b65a520b/notes/plan-responsibility-based-directory-layout.md#2026-12-06-b-退役入驻名单通用改密入口交付)

**C · 人力资源机构详情的岗位与任职已复验。** 远端 `32dd5021d5b95712ccc30e7ac968119ccaf5f013` 已包含两项读取。领码科技从正式人力资源工作台打开机构主档，实服核回部门场景的三个模型及字段主键。浏览器用本地业务行核同级岗位、同人多笔任职、越界响应拒收、原档重试和独立重开。组织相关 4 套 63 项回归通过。业务行转发和写入为零。企业唯一主数据项目认领、真实业务读取与维护仍待正式样本和合同。 [实施与证据](https://github.com/LMSpark/spark-view-vue/blob/eee6bd5de4faf17bbc122b2790de3fa8b65a520b/notes/plan-responsibility-based-directory-layout.md#2026-12-06-c-人力资源机构详情的正式模型和关联读取复验)

**D · 登录启动恢复与原业务直链已推送。** 损坏的会话和选中项目由当前标签页启动时定向清理，根地址或受保护地址进入原生登录并显示一次提示。领码科技从恢复页真实登录，打开并刷新元数据管理正式直链，两次均保留查询参数和锚点。九个静态浏览器场景、合并 15 套 384 项、应用壳 83 项、工程门禁与构建通过。远端 32dd5021d5b95712ccc30e7ac968119ccaf5f013 已回读。实服令牌续期及已设置默认项目的普通成员冷登录待验。 [实施与证据](https://github.com/LMSpark/spark-view-vue/blob/eee6bd5de4faf17bbc122b2790de3fa8b65a520b/notes/plan-responsibility-based-directory-layout.md#2026-12-06-d-登录启动恢复与原业务直链交付)

**F · 设计器工作文件通知按原 DataView 核验已推送。** 异项目明确路径忽略，仅有文件名时按当前工具原视图读取，同正文保留原编辑器。正文确有变化时提示并保留草稿及待核验提交。合并 50 套 2244 项、工程门禁和构建通过。领码科技从 SmartBid 正式进入并只读工作文件，本地测试流复核异项目零读取、当前文件一次原文核验。远端 e52ee904fad186783269744c4ccaea893e1784b8 已回读。正式事件样本和两个真实项目同键隔离待验。 [实施与证据](https://github.com/LMSpark/spark-view-vue/blob/eee6bd5de4faf17bbc122b2790de3fa8b65a520b/notes/plan-responsibility-based-directory-layout.md#2026-12-06-f-设计器工作文件通知按原-dataview-核验交付)

**F · 共用项目工作区认证与场景文件操作已推送。** 工作区沿认证会话及项目归属，场景文件、版本及引用逐次核当前应用及原操作。定向回归核实同会话往返后可新建快照、重新登录后隔离旧工作区、迟到上传零派发。118 套 4427 项、工程门禁与构建通过。领码科技从元数据管理切至 SmartBid 再切回，三个入口均取得唯一编辑实例，实服写入为零。远端 493c27299e323e7f1403126a051110513b13c367 已回读。实服快照创建、同号冲突、原操作回执与工作稿并发合同仍待验。 [实施与证据](https://github.com/LMSpark/spark-view-vue/blob/eee6bd5de4faf17bbc122b2790de3fa8b65a520b/notes/plan-responsibility-based-directory-layout.md#2026-12-06-f-共用项目工作区认证与场景文件操作交付)

**F · 配置页发布通知与原调用写入已推送。** 页面收到文件提示后按当前应用正式发布收据核对，同版本保持原实例。正式入口撤回时，数据库、文件及命令的新增派发沿当前页面检查阻断，保留原草稿和原回执。根合并 2437 项、数据包 1650 项、应用壳 83 项及工程门禁通过。实际入口的本地通知对照复用正式发布，实服业务写入为零。远端 9d20462a8a657eeac7f2ec78ed407feaa5fea728 已回读。正式服务事件及新发布验收待对应样本。 [实施与证据](https://github.com/LMSpark/spark-view-vue/blob/eee6bd5de4faf17bbc122b2790de3fa8b65a520b/notes/plan-responsibility-based-directory-layout.md#2026-12-06-f-配置页发布通知与原调用写入交付)

**D · 登录按本人获准的业务首页落点已推送。** 无可用业务入口时回企业目录，后发导航接管原落点。配置首页在提交前沿原发布装配并精确回读节点。定版 74 套 2,374 项，应用壳 83 项、项目模型 339 项、工程门禁和前端构建通过。领码科技只读验到目录回退、原生首页、配置首页及原节点精确回读。三个浏览器样本的默认值为本地模拟，实服写入为零。远端 21e561da7149f413a5f49508dcf3767848ccb6ad 已回读。普通成员按实服持久默认值冷登录待验。 [实施与证据](https://github.com/LMSpark/spark-view-vue/blob/eee6bd5de4faf17bbc122b2790de3fa8b65a520b/notes/plan-responsibility-based-directory-layout.md#2026-12-06-d-登录自动落点使用本人业务首页交付)

**D · 应用管理进入目标应用首页已推送。** 实际点击行保留项目正式键，由目标项目的个人授权导航选择可用首页。5 套 205 项、工程门禁及构建通过。领码科技从真实列表按正式项目键进入目标人力资源工作台，原节点和主场景匹配，实服写入为零。远端 25c8f18ceda8dfc7d63e301f0ffe5acd74be0901 已回读。已设置默认项目的正式冷登录仍待验。 [实施与证据](https://github.com/LMSpark/spark-view-vue/blob/eee6bd5de4faf17bbc122b2790de3fa8b65a520b/notes/plan-responsibility-based-directory-layout.md#2026-12-06-d-应用管理进入目标应用首页交付)

**D · 应用退出保护及原删除核验已推送。** 停用和删除共用本企业默认引用复核，原列表、主记录及依附检查后才能派发。未知回执按原批次核验，确认后按正式键回读。100 套 2,838 项、工程门禁及构建通过。定版从真实应用管理入口只读执行退出检查，两次均按原企业键得到唯一行，实服写入为零。远端 ddfcf2a4c71c5df4640a1f71f54acc619712d044 已复核。真实办理、跨企业引用和服务端并发条件仍待验。 [实施与证据](https://github.com/LMSpark/spark-view-vue/blob/eee6bd5de4faf17bbc122b2790de3fa8b65a520b/notes/plan-responsibility-based-directory-layout.md#2026-12-06-d-应用退出保护与原删除核验交付)

**D · 入驻默认项目按企业原键校验、回读，已推送。** 新设默认项按企业、项目、状态核唯一候选。原回执确认后按原企业读本次字段，失败可以只读重试。数字和开关保持继承状态，避免开窗产生额外草稿。应用侧 111 项、组件包 227 项、工程门禁与构建通过。实际资格读取与入口独立重开有证据，实服写入为零。远端 174fffb30f1dcfc79b68a0a94909b92c4f2aa5d2 已核。受托企业实服配置、并发条件提交和已设默认值的普通成员冷登录仍待验。 [实施与证据](https://github.com/LMSpark/spark-view-vue/blob/eee6bd5de4faf17bbc122b2790de3fa8b65a520b/notes/plan-responsibility-based-directory-layout.md#2026-12-06-d-入驻默认项目资格和原企业配置回读交付)

**B · 入驻办理保留最近操作已推送。** 切换企业、关闭弹窗或卸载使旧配置读取失效，旧成功和失败均不会覆盖当前窗口。两个相关套件 56 项、工程门禁和生产前端构建通过。领码科技浏览器独立打开现行平台目录原入驻入口两次，拦截企业名单查询，实服要求继续见平台委派与办理合同。远端 7f5182be801c85065b5db1c6f9095d8d8e2c7feb 已核。 [实施与证据](https://github.com/LMSpark/spark-view-vue/blob/eee6bd5de4faf17bbc122b2790de3fa8b65a520b/notes/plan-responsibility-based-directory-layout.md#2026-12-06-b-入驻办理保留最近操作独立交付)

**C · 流程模型保存与创建人显示独立交付，已推送。** 姓名查询沿当前流程列表读取原引用，姓名失败时主记录的原提交仍独立结清。17 套 135 项、工程门禁和构建通过。浏览器两次沿正式菜单节点独立重开，未读取流程或人员业务行，未写入实服。该批远端 0373b81d20cbea8c252bc10e6e619b695a705859 已核。 [实施与证据](https://github.com/LMSpark/spark-view-vue/blob/eee6bd5de4faf17bbc122b2790de3fa8b65a520b/notes/plan-responsibility-based-directory-layout.md#2026-12-06-c-流程模型保存与创建人显示独立交付)

**F · 工作文件和场景发布预检已推送。** 同一次页面调用的工作文件、旧场景及独立 Plan 在首个快照前核对，指针提交前重读独立 Plan。基线四项冲突在定版拦截。7 套 395 项、工程门禁和构建通过。本人正式入口独立两次读取已发布版本，实服写入为零。远端 454fe53f8c55eb51b03694d31c1977f17fa38b46 已复核。原子条件提交、非标书配置页及实服新发布仍待验证。 [实施与证据](https://github.com/LMSpark/spark-view-vue/blob/eee6bd5de4faf17bbc122b2790de3fa8b65a520b/notes/plan-responsibility-based-directory-layout.md#2026-12-06-f-工作文件和场景发布预检交付)

**D · 默认项目原提交恢复已推送。** 应用管理和租户门户共用原企业配置实例，回执未知按原批次和本企业行核验，已确认后的读取失败只重读。门户续办保留已确认的应用主记录。合并 6 套 202 项及工程门禁通过。浏览器从真实应用管理页模拟丢回执，保存请求一次并在转发前拦截，原键只读核验成功，实服配置及业务写入为零。远端 `c60fea21f6824092ae366a6f0b3db6e5db0c56d7` 已核。真实写入及已设置默认项目的正式冷登录仍待验。 [实施与验证](https://github.com/LMSpark/spark-view-vue/blob/eee6bd5de4faf17bbc122b2790de3fa8b65a520b/notes/plan-responsibility-based-directory-layout.md#2026-12-06-d-默认项目原提交恢复交付)

**D · 正式导航拒绝后的目录恢复已推送。** 同一会话和项目的临时菜单失败保留原页。当前项目正式菜单拒绝使旧页面实例失效，由守卫切回本人的企业目录，较晚导航保有控制权。合并 295 项、应用壳 83 项、定版专项 59 项和工程门禁通过。真实工作台和目录成功对照，500 与 403 由浏览器夹具注入，业务及权限写入均为零。远端 `7fd911aabd0d876177103c4f9199924f965cd04f` 已复核。真实撤权后的刷新及已设默认项目的冷登录继续待验。 [实施与验证](https://github.com/LMSpark/spark-view-vue/blob/eee6bd5de4faf17bbc122b2790de3fa8b65a520b/notes/plan-responsibility-based-directory-layout.md#2026-12-06-d-正式导航拒绝后的目录恢复交付)

**C · CRM 三个原入口与组织引用已推送。** 客户权限、客户移交及外勤签到沿原项目、原场景和个人授权导航进入。原键详情、可读任职与机构引用、签到日期筛选均纳入验证。合并 19 套 397 项、组件 28 套 227 项及工程门禁通过。实际构建复验三个原入口及客户权限独立重开，业务行读取与写入均为零。远端 `d907668d933d0d9a8fc592e194c59b8da6ad3a78` 已核。正式业务办理、企业主数据项目归属和共享撤销仍待合同。 [实施与验证](https://github.com/LMSpark/spark-view-vue/blob/eee6bd5de4faf17bbc122b2790de3fa8b65a520b/notes/plan-responsibility-based-directory-layout.md#2026-12-06-c-crm-原入口与组织引用交付)

**C · 人力资源原工作台与主档入口已推送。** 既有独立项目按原蓝图和本人正式授权恢复工作台、机构、岗位及人员入口。定版合并回归 16 套 355 项与完整工程门禁通过。领码科技会话完成四个入口和人员直链冷开，同名开发项目未派发原人员模型。实服业务行读取与写入均为零。远端 `71829cf5dc6edbc18f6acb5f8eb54e038ef1db79` 已复核。企业唯一主数据项目认领、正式维护及共享撤销等待服务合同。 [实施与验证记录](https://github.com/LMSpark/spark-view-vue/blob/eee6bd5de4faf17bbc122b2790de3fa8b65a520b/notes/plan-responsibility-based-directory-layout.md#2026-12-06-c-人力资源原工作台与主档入口交付)

**B · 入驻初始化受理和原企业状态分别核实，已推送。** 已收到本次实际派发的受理回执且按原企业键核得已入驻才结清命令。回执丢失时只读核验并保持原操作待核。通过和不通过共用正式状态查询，页面分别呈现受理、审核状态与开通待核。10 套 262 项合并测试、工程及定版 ClassModel 门禁通过，实服只读字典三项通过。实查远端 `main` 为 `9757d13f5827c84e3dbe54720b64876ea5fff3f6`。服务原任务键、跨会话查询及就绪链仍待验证。 [实施与交付](https://github.com/LMSpark/spark-view-vue/blob/eee6bd5de4faf17bbc122b2790de3fa8b65a520b/notes/plan-responsibility-based-directory-layout.md#2026-12-06-b-初始化受理与原企业审核状态独立交付)

**B · 入驻拒审按原企业回读已推送。** 确认原保存后，按正式企业键回读可见且完整的状态。确认与业务结果分别展示，读失败只重读，保存未知保留原批次。10 套 258 项合并回归和完整工程门禁通过。实际只读字典确认 `2` 为「未通过」，实服原审核办理及独立回读仍待正式样本和条件提交合同。按该批实查，远端 `main` 为 `1b56a1564f867c3d0302e36f939a23bebe6c3ebe`。 [实施与交付](https://github.com/LMSpark/spark-view-vue/blob/eee6bd5de4faf17bbc122b2790de3fa8b65a520b/notes/plan-responsibility-based-directory-layout.md#2026-12-06-b-拒审保存后按原企业回读独立交付)

**F · 配置页正式入口已推送。** 当前个人菜单需与原蓝图工具和主场景一致，首页候选与直链发布装配共用核对。8 套 226 项及完整工程门禁通过。实际产物从领码科技会话独立重开 SmartBid 已发布配置页两次，正式菜单、主场景、工具和三项文件摘要均匹配，元数据管理原生入口也解析成功。该批远端 `main` 实查 `927ce8df949a44cf981e9b3b2ce67bd705fa33eb`。 [实施与交付](https://github.com/LMSpark/spark-view-vue/blob/eee6bd5de4faf17bbc122b2790de3fa8b65a520b/notes/plan-responsibility-based-directory-layout.md#2026-12-06-f-配置页正式入口独立交付)

**D · 默认项目正式目录查询已推送。** 登录预检、设默认项与显式项目选择共用原项目键查询，回退区分不可见、停用和查询失败。两个正式样本三次查询均返回唯一匹配行并进入工作区，11 套 335 项合并测试通过，该批远端 `main` 实查 `bdb09b1ee1c6729eb27fa04b02fa55494d525fef`。E 候选对当时远端的 49 个独立源码路径通过只读检查，应用壳和生成索引待重新整合。 [实施与交付](https://github.com/LMSpark/spark-view-vue/blob/eee6bd5de4faf17bbc122b2790de3fa8b65a520b/notes/plan-responsibility-based-directory-layout.md#2026-12-06-d-按项目键读取正式目录)

**D／F · 企业配置原键与系统页缓存已推送。** 企业配置候选全部 790 套、13,641 项通过。D 冷登录读取唯一原企业行，真实空配置按提示进入目录。F 实际从元数据管理切到 SmartBid 再切回，三次均只显示一个工作区。五个路径分两笔正常快进推送，核实当时远端 `main` 为 `0fade7446ba32e511f14360e26d54d04c79cce66`，主仓未提交工作继续保留。已设置默认项目的真实正向冷登录、普通成员读取和服务端条件提交待验证。 [实施及推送证据](https://github.com/LMSpark/spark-view-vue/blob/eee6bd5de4faf17bbc122b2790de3fa8b65a520b/notes/plan-responsibility-based-directory-layout.md#2026-12-06-d-企业配置原键与-f-系统页缓存的独立交付)

**A／D · 独立交付已推送。** 该批推送后远端 `main` 实查 `80c7f20b6858c513925aa09b0f6ff45e4e326617`。按原迁移清单复放目录归位，吸收已批准的登录交接修复。真实原生页与已发布配置页三次冷开通过。整仓首轮 789 套、13,633 项通过，唯一应用列表夹具装载失败已通过两套 8 项复测，修订树只差该测试文件，完整工程门禁通过。主仓保留原提交和未提交工作。E 原 52 路径已平移成适配候选，四套 174 项通过，正式办理仍等原关系及条件提交合同。 [本阶段证据](https://github.com/LMSpark/spark-view-vue/blob/eee6bd5de4faf17bbc122b2790de3fa8b65a520b/notes/plan-responsibility-based-directory-layout.md#2026-12-06-a-纯目录归位的远端独立候选)

**D／F · 配置页入口核当前工具和主场景。** 共用导航复用发布收据的正式入口匹配。旧授权的工具或主场景与蓝图不一致时，菜单和默认首页候选均跳过该页。合并烟测 19 套 513 项通过，实际构建以独立会话核元数据管理原生页和 SmartBid 已发布页。新完成证据限导航装配与已发布原样本。真实已设默认项目、正式非标书发布及条件提交仍待验。 [实施与复测](https://github.com/LMSpark/spark-view-vue/blob/eee6bd5de4faf17bbc122b2790de3fa8b65a520b/notes/plan-responsibility-based-directory-layout.md#2026-12-06-d-与-f-配置页入口按当前菜单和原蓝图匹配)

**A · 主仓整仓回归和交付核对。** 外部接口参数回读夹具修订后，导航新改动前的主仓整仓复跑 840 套、14,309 项通过，前后指纹一致。F 清单的 82 个新位置全在主仓，旧路径全部退役。远端树缺原清单外的 25 个直接依赖，其中 19 个在本地提交中，6 个仍未提交。主仓超前 11 笔提交，E 定版补丁仍按自身输入和适用回归验收。 [阶段与远端依赖](https://github.com/LMSpark/spark-view-vue/blob/eee6bd5de4faf17bbc122b2790de3fa8b65a520b/notes/plan-responsibility-based-directory-layout.md#2026-12-06-a-主仓整仓回归和交付核对)

**F · 非标书配置页正式候选。** 「软件项目管理」和「AI 交付工单系统」两个原节点精确回读均有旧三文件指针，均缺发布清单，且个人菜单均无配置项。两项目共用设计工作区实际挂载。正式发布样本须同时有完整指针、主场景和本人的正式入口。 [原键回读](https://github.com/LMSpark/spark-view-vue/blob/eee6bd5de4faf17bbc122b2790de3fa8b65a520b/notes/plan-responsibility-based-directory-layout.md#2026-12-06-f-共用组件构建与已发布首页冷开)

**C · CRM 原入口与组织来源复验。** 客户权限、客户移交和外勤签到在 CRM 正式项目到达各自查询边界，客户权限可独立重开。按正式登记确认 8 条组织或人员模型与人力资源同物理来源，另有 3 条同名登记使用不同来源。业务行读取和写入均为零。企业主数据项目认领、行级共享许可和撤销仍待合同。 [实服入口和模型登记证据](https://github.com/LMSpark/spark-view-vue/blob/eee6bd5de4faf17bbc122b2790de3fa8b65a520b/notes/plan-responsibility-based-directory-layout.md#2026-12-06-c-crm-原入口与组织来源复验)

**A／F · 主仓工程门禁复验。** 来源快照说明归位，ClassModel 按正式来源生成，五处服务消费方源行号已同步。完整 `pnpm run verify` 退出 0，SPARK Data 1,679 项和四套宿主 267 项通过。生产构建与上一浏览器实测的应用文件逐字节一致，生成目录按原源声明更新。此轮的证据覆盖工程门禁、构建和定向回归，正式部署及业务验收继续按分阶段出口执行。 [主仓门禁和证据](https://github.com/LMSpark/spark-view-vue/blob/eee6bd5de4faf17bbc122b2790de3fa8b65a520b/notes/plan-responsibility-based-directory-layout.md#2026-12-06-a与f-主仓工程门禁复验)

**C · 人力资源原入口实服复验。** 正式测试项目冷开原工作台，部门、岗位和人员沿各自原节点及场景到达查询派发。人员直链独立重开成功，同名开发项目的旧直链回目录且零人员查询派发。业务行读取与写入均为零，六套 213 项合并烟测通过。正式企业唯一主数据项目认领、维护和实际业务行范围仍待验。 [入口和隔离证据](https://github.com/LMSpark/spark-view-vue/blob/eee6bd5de4faf17bbc122b2790de3fa8b65a520b/notes/plan-responsibility-based-directory-layout.md#2026-12-06-c-人力资源原入口实服复验)

**D · 默认配置核对完整的原企业结果。** 登录、保存前及原回执后均要求当前正式查询和唯一企业行。六套 320 项通过。领码科技 `wangtao` 从定版原登录重开，正式报一行且匹配认证企业键，当前未设默认值，目录实际挂载。已设默认项目的正向冷登录、正式成员读取和条件提交仍待样本与服务合同。 [实施与证据](https://github.com/LMSpark/spark-view-vue/blob/eee6bd5de4faf17bbc122b2790de3fa8b65a520b/notes/plan-responsibility-based-directory-layout.md#2026-12-06-d-默认配置核对完整的原企业结果)

**F · 共用组件构建与已发布首页冷开。** 组件扫描器改走公开入口，296 个登记的完整代码与声明摘要一致。实际首页采用第一版清单，领码科技 `wangtao` 两个独立会话均完成四文件读取、摘要校验和实例挂载。业务写入为零。正式非标书配置页、新版发布和条件提交继续待正式样本及合同。 [实施与证据](https://github.com/LMSpark/spark-view-vue/blob/eee6bd5de4faf17bbc122b2790de3fa8b65a520b/notes/plan-responsibility-based-directory-layout.md#2026-12-06-f-共用组件构建与已发布首页冷开)

**E／AW-07 · 申请与审核阶段门禁。** 定版 52 文件候选全仓复验 790 套 13,743 项通过，其中目录 3 项在同一无临时项源码单独复测。ClassModel 52 项和实际浏览器入口通过。领码科技 `wangtao` 两张关系列表当次为零条，真实办理、按键回读及进入获批应用等待两方有效样本和正式条件提交合同。 [候选与实服证据](https://github.com/LMSpark/spark-view-vue/blob/eee6bd5de4faf17bbc122b2790de3fa8b65a520b/notes/plan-responsibility-based-directory-layout.md#2026-12-06-e-整合候选的阶段门禁)

**E／AW-07 · 审核派发前重查原待审关系。** 与申请方共用同模型派生读取和原关系校验。新读核待审状态、目标及可读细节，原审核 DataView 保留意见并承担提交。没有修改意见时保持原办理动作。五套 297 项合并烟测通过。服务端按轮次条件提交和原操作归属待验。 [本批实施与证据](https://github.com/LMSpark/spark-view-vue/blob/eee6bd5de4faf17bbc122b2790de3fa8b65a520b/notes/plan-responsibility-based-directory-layout.md#2026-12-06-e-审核派发前重查原待审关系)

**E／AW-07 · 取消与重申按原关系办理和回读。** 用户确认后先按原键核当前状态，待审关系已经生效时零派发。原更新回执与当前状态分别展示。申请、审核和申请方动作共用正式关系行核对。五套 291 项合并烟测通过。服务端原轮次及条件提交、未知原操作、已撤销后的重申合同待核。 [本批实施与证据](https://github.com/LMSpark/spark-view-vue/blob/eee6bd5de4faf17bbc122b2790de3fa8b65a520b/notes/plan-responsibility-based-directory-layout.md#2026-12-06-e-取消与重申按原关系显示结果)

**B · 入驻办理入口核原企业查询。** 行操作使用当前 SPARK DataView 的正式原行。名单更新后，旧配置读取结果退出办理。退役普通名单的改密入口及弹窗，企业配置与业务授权沿原场景。五套 226 项烟测通过。平台受托入口和专用凭据回执仍待核。 [本批实施与证据](https://github.com/LMSpark/spark-view-vue/blob/eee6bd5de4faf17bbc122b2790de3fa8b65a520b/notes/plan-responsibility-based-directory-layout.md#2026-12-06-b-入驻办理入口核原企业查询)

已复核 A 至 F 的当前交付、正式服务依赖、发布差距及同类查询的复用情况。 [总体方案对账](https://github.com/LMSpark/spark-view-vue/blob/eee6bd5de4faf17bbc122b2790de3fa8b65a520b/notes/plan-responsibility-based-directory-layout.md#2026-12-06-总体方案对账)

**C · 新增蓝图节点先核原空间（本地候选）。** 单条、批量及新增加更新按本次目录原键核候选。已派发的原批次可继续核验，明确未应用后再次派发须重查。按原父节点与正式行键读回可读空间绑定。八套 256 项合并烟测通过。企业唯一认领、正式引用资格和独立重开待验。 [本批实施与证据](https://github.com/LMSpark/spark-view-vue/blob/eee6bd5de4faf17bbc122b2790de3fa8b65a520b/notes/plan-responsibility-based-directory-layout.md#2026-12-06-c-新增节点引用原数据空间)

**C · 蓝图改绑确认前沿用原空间身份（本地候选）。** 原 DataView 已应用编辑、回执未知及回读未完成时，设计和场景装配继续使用已确认身份判定并保持待核。收到原回执且按同一项目和节点读到可读的新绑定后切换。六套 324 项合并烟测通过。实际服务改绑、独立重开及企业主数据项目认领待验。 [本批实施与证据](https://github.com/LMSpark/spark-view-vue/blob/eee6bd5de4faf17bbc122b2790de3fa8b65a520b/notes/plan-responsibility-based-directory-layout.md#2026-12-06-c-改绑确认前沿用原数据空间身份)

**C · 蓝图改绑前重查拟引用的数据空间（本地候选）。** 在原蓝图保存入口按场景键核本次目录可读候选，旧目录选择失效时不应用草稿。领码科技的人力资源执行域核回本项目部门和人员空间，也读到直属元数据管理的原机构空间。7 套 205 项合并烟测通过。独立项目认领、正式引用资格、真实业务权限和条件提交待验。 [本批实施与证据](https://github.com/LMSpark/spark-view-vue/blob/eee6bd5de4faf17bbc122b2790de3fa8b65a520b/notes/plan-responsibility-based-directory-layout.md#2026-12-06-c-蓝图改绑前重查拟引用的数据空间)

**C · 既有蓝图节点复用原空间前核对原绑定（本地候选）。** 单独、合并及多节点保存按正式项目和节点键核旧绑定，遇后来变更、重复结果或本窗改选时保留草稿。领码科技的原人力资源项目实服只读核回部门和人员两个空间引用。8 套 322 项合并与发布回归、定向 12 项和 ClassModel 52 项通过。独立项目正式认领和服务端条件提交待验。 [本批实施与证据](https://github.com/LMSpark/spark-view-vue/blob/eee6bd5de4faf17bbc122b2790de3fa8b65a520b/notes/plan-responsibility-based-directory-layout.md#2026-12-06-c-复用原空间前核对蓝图原绑定)

**D · 入驻配置保存后独立回读原企业。** 明确收到回执后只重读本次修改字段，核原登录、原企业键和字段权限。回读失败可只读重试，原回执未知仍按原批次。5 套 255 项合并烟测、补充定向 10 项和 ClassModel 52 项通过。实际服务写入、受托企业、独立账号消费和跨会话接续待验。 [本批实施与证据](https://github.com/LMSpark/spark-view-vue/blob/eee6bd5de4faf17bbc122b2790de3fa8b65a520b/notes/plan-responsibility-based-directory-layout.md#2026-12-06-d-入驻配置回执后按原企业回读)

**D · 入驻配置新设默认项目先复核候选。** 同一入驻空间按正式企业键、项目键、非空非停用状态取唯一候选，只输出项目键。资格变化保留草稿，清除旧默认及只改其他配置仍可办理。领码科技同企业样本通过正式只读核对，5 套 233 项离线烟测通过。受托跨企业、服务端条件提交和部署验收待办。 [本批实施与证据](https://github.com/LMSpark/spark-view-vue/blob/eee6bd5de4faf17bbc122b2790de3fa8b65a520b/notes/plan-responsibility-based-directory-layout.md#2026-12-06-d-入驻配置提交前核默认项目资格)

**D · 应用停用和删除先核本企业默认项目。** 按认证企业键重读原配置。目标仍被引用或配置未确认时，停用保留草稿，删除不暂存依附记录。已停用或状态不可读的应用不能新设为默认，历史明确停用的默认应用登录回应用列表。六套 299 项合并烟测及 ClassModel 52 项通过。并发原子裁决、跨企业引用及真实独立重开待验。[本批实施与证据](https://github.com/LMSpark/spark-view-vue/blob/eee6bd5de4faf17bbc122b2790de3fa8b65a520b/notes/plan-responsibility-based-directory-layout.md#2026-12-06-d-应用退出先核企业默认项目)

**C · 人员主档按原编号查看可见任职。** 人员详情以原物理键回读，以可读编号核唯一可见档案。当前人具备同一应用的原部门入口时，点击后按原任职表分页。摘要旁路已退役。撤权保留人员档案并清除任职，原页翻页零派发。八套 203 项通过。正式项目、实际行范围、排他归属和维护待验。[本批实施与证据](https://github.com/LMSpark/spark-view-vue/blob/eee6bd5de4faf17bbc122b2790de3fa8b65a520b/notes/plan-responsibility-based-directory-layout.md#2026-12-06-c-人员主档按原编号查看可见任职)

**C · 机构详情接入适用岗位。** 同级岗位按原归属区分本机构和级别通用，按原物理键及当前字段权限验证。岗位和任职视图各自查询、分页和释放。八套 201 项合并烟测通过。真实应用范围、独立主数据项目登记和维护待验。[本批实施与证据](https://github.com/LMSpark/spark-view-vue/blob/eee6bd5de4faf17bbc122b2790de3fa8b65a520b/notes/plan-responsibility-based-directory-layout.md#2026-12-06-c-机构详情的适用岗位)

**C · 机构详情接入原场景的任职登记。** 按获准的原编号确认唯一可见机构，再以编号和名称查正式任职明细。使用同一人的逐条记录与字段许可，分页、重开和后发档案分别验证。八套 196 项合并烟测通过。正式主数据项目登记、实际人员范围及维护仍待验。[本批实施与证据](https://github.com/LMSpark/spark-view-vue/blob/eee6bd5de4faf17bbc122b2790de3fa8b65a520b/notes/plan-responsibility-based-directory-layout.md#2026-12-06-c-机构详情的任职登记)

**D · 已开应用被正式拒绝后回到企业目录。** 原应用正式菜单拒绝使旧页面和标签退出，清除本地应用选择后装配当前人的企业目录。目录失败也保留旧应用不可用，后发导航可接管。七套 202 项合并烟测、应用壳 83 项及 ClassModel 52 项通过。目标部署中的真实拒绝与目录装配待验。[本批实施与证据](https://github.com/LMSpark/spark-view-vue/blob/eee6bd5de4faf17bbc122b2790de3fa8b65a520b/notes/plan-responsibility-based-directory-layout.md#2026-12-06-d-已开应用正式导航被拒后的目录恢复)

**D · 默认项目原提交可在同一登录中续办。** 应用列表与表单门户复用原企业配置实例。回执未知按原批次只读核验，已确认后回读失败只重读原企业。六套 282 项烟测通过，原提交与续办合计一次业务写入派发。服务端原请求终态、跨会话接续及部署版仍待验。[本批实施与证据](https://github.com/LMSpark/spark-view-vue/blob/eee6bd5de4faf17bbc122b2790de3fa8b65a520b/notes/plan-responsibility-based-directory-layout.md#2026-12-06-d-默认项目原提交续办)

**D · 悬空默认项目可按企业原配置清除。** 已设置的项目键独立于应用目录显示。设置或清除前按原企业键重读并核所见旧值，设置另查当前人正式目录。保留最新其他配置成员，旧值冲突不写入。六套 276 项本地合并烟测通过。正式条件提交、目标部署及普通成员冷登录待验。[本批实施与证据](https://github.com/LMSpark/spark-view-vue/blob/eee6bd5de4faf17bbc122b2790de3fa8b65a520b/notes/plan-responsibility-based-directory-layout.md#2026-12-06-悬空默认项目可按企业原配置清除)

**E／AW-07 · 申请方按已生效原关系进入业务首页，工程定版已推送。** 申请详情及提交结果由原授权行发起切换，提交选择前复核原行。守卫按正式目录、个人导航及业务候选装配首页，并恢复被拒后的原合法入口。部署版独立会话及实际业务数据权限待验。 [定版记录](https://github.com/LMSpark/spark-view-vue/blob/eee6bd5de4faf17bbc122b2790de3fa8b65a520b/notes/plan-responsibility-based-directory-layout.md#2026-12-06-e-应用申请结果与业务入口定版)

**E／AW-07 · 审核回执与当前关系状态独立呈现。** 收到原审核更新回执后，展示本次提交的决定，按原关系键核当前状态。待审列表刷新挂起仍可重查，错目标及状态不可读保持回执，未知保存继续走原批次。五套 407 项本地合并烟测通过。正式申请轮次、初始化依据和部署版两会话及实际使用权限待验。[本批实施与证据](https://github.com/LMSpark/spark-view-vue/blob/eee6bd5de4faf17bbc122b2790de3fa8b65a520b/notes/plan-responsibility-based-directory-layout.md#2026-12-06-审核回执与当前关系状态独立呈现)

**E／AW-07 · 申请提交按回执关系键核对。** 独立申请就地显示结果，内嵌申请将正式关系键交给「我的申请」。按原办理人、企业和应用核当前可读状态，复用已有生效关系时显示已生效，回读失败仅重试读取。四套 346 项本地合并烟测通过。部署版双会话及原操作和申请轮次合同待验。[本批实施与证据](https://github.com/LMSpark/spark-view-vue/blob/eee6bd5de4faf17bbc122b2790de3fa8b65a520b/notes/plan-responsibility-based-directory-layout.md#2026-12-06-申请提交按回执关系键核对)

**E／AW-07 · 审核摘要与决定共用原审核详情。** 核同一待审来源中原关系的完整唯一行，逐项比对原目标企业、应用和可辨识的时间与备注。摘要取本次审核读取原值，意见草稿独立显示。重号、目标变化或原查询失效时停止决定，未知仍按原批次核实。五套 395 项本地合并烟测通过。正式识别申请轮次、服务条件提交和双会话验收待完成。[本批实施与证据](https://github.com/LMSpark/spark-view-vue/blob/eee6bd5de4faf17bbc122b2790de3fa8b65a520b/notes/plan-responsibility-based-directory-layout.md#2026-12-06-审核摘要与决定共用原审核详情)

**E／AW-07 · 申请方按原关系键回读当前结果。** 「我的申请」按原关系键定位并查询同一企业的 `REQUEST`。另会话审核后重开能查当前状态，较新申请、同键异企和列表旧筛选不影响回读。记录备注和初始化失败信息分别呈现，遵守本次字段许可。七套 194 项本地合并烟测通过。部署版的双会话验收、独立申请轮次与拒绝原因合同仍待完成。[本批实施与证据](https://github.com/LMSpark/spark-view-vue/blob/eee6bd5de4faf17bbc122b2790de3fa8b65a520b/notes/plan-responsibility-based-directory-layout.md#2026-12-06-申请方按原关系键回读当前结果)

**F · 同一发布清单编号发生内容冲突时拒绝替换。** 同次认证会话按项目、工具和清单文件编号比对已核验摘要，识别长短键、顺序和前导零等价的指针。发现冲突时保留已打开页面和草稿，刷新前提示冲突，同一浏览器经关闭重开或切项目返回也拒绝接纳冲突编号。新的正式版本仍可打开。6 套 144 项合并烟测、应用壳 83 项及 ClassModel 52 项通过。新会话首次冷开仍需服务提供不可变发布文件或绑定的正式摘要。[本批实施与证据](https://github.com/LMSpark/spark-view-vue/blob/eee6bd5de4faf17bbc122b2790de3fa8b65a520b/notes/plan-page-publication-scenario-proof.md#2026-12-05-同一发布清单编号按已核验摘要约束)

**F／D · 共享场景交付前复核发布与个人入口。** 原工具文件和场景按已确认的发布版本装配，整组就绪后只再核同一项目、节点、指针及个人入口。装配期间撤权或指针更新阻止旧页面交付，临时数据集一起释放。已开页面收到正式撤下结果后，旧调用停止新读写并保留草稿，恢复授权后通过新调用续办。默认首页撤下则检查下一项正式候选。8 套 259 项合并烟测、项目模型 339 项、应用壳 83 项和 ClassModel 52 项通过。实服双项目与授权生效时点待验。[本批实施与证据](https://github.com/LMSpark/spark-view-vue/blob/eee6bd5de4faf17bbc122b2790de3fa8b65a520b/notes/plan-page-publication-scenario-proof.md#2026-12-05-共享场景交付前复核发布与个人入口)

**AW-03 · 只读子结果随本次父行生效。** 子读取记录父结果就绪时的当前行。父行切走再返回时，已发出的子读取停止接纳，需要沿当前父行重新读取。覆盖 owner 返回前、异步校验中及空结果发布过程。父查询只读取一次，非法子投影在发起父读取前失败。7 套 216 项合并烟测和 SPARK Data 1679 项通过。目标环境的实际页面及可见字段验收待做。[本批实施与证据](https://github.com/LMSpark/spark-view-vue/blob/eee6bd5de4faf17bbc122b2790de3fa8b65a520b/notes/plan-spark-data-save-batch-recovery.md#2026-12-05-只读子结果随本次父行生效)

**AW-03 · 可写明细按原父查询恢复。** 原生编码设计的分段视图依据正式父视图、可读主键与实际过滤恢复草稿。切换方案时停用旧分段查询权限，回到原方案后允许显式读取并续办。扩大父选择即使仍包含同一分段，也不能接纳原新增的晚到编辑。合并烟测 8 套 239 项及 SPARK Data 1679 项通过。父查询内嵌结果使用现有只读合同，服务部署与独立重开待验。[本批实施与证据](https://github.com/LMSpark/spark-view-vue/blob/eee6bd5de4faf17bbc122b2790de3fa8b65a520b/notes/plan-spark-data-save-batch-recovery.md#2026-12-05-可写明细按原父查询恢复)

**AW-03 · 树形草稿按原节点回读。** `SelfRefData` 的子节点与父节点全量结果沿原节点、方向、模型主键及父字段回读，使用新查询的行与权限。原树节点已移动、草稿会改树结构、键重复或回读期间切换时，保留草稿。已确认新增后的晚到草稿仅在原树查询同一正式行归位。合并烟测 8 套 282 项、树形组件 4 项、SPARK Data 1679 项及 ClassModel 52 项通过。树的增量加载、查找过滤和目标部署待验。[本批实施与证据](https://github.com/LMSpark/spark-view-vue/blob/eee6bd5de4faf17bbc122b2790de3fa8b65a520b/notes/plan-spark-data-save-batch-recovery.md#2026-12-05-树形草稿按原节点回读)

**AW-03 · 混合草稿保留待新增与待删除。** 显式回读在新查询复核新增、同视图父子关系和待删除原值，保留生成键语义、显式键、原编辑覆盖与本地删除意图。读取零写入，下一次明确保存使用新凭据。分次保存同视图其他行后仍可续办子行和原查询回读。9 套 292 项合并烟测及 SPARK Data 1679 项通过。[本批实施与证据](https://github.com/LMSpark/spark-view-vue/blob/eee6bd5de4faf17bbc122b2790de3fa8b65a520b/notes/plan-spark-data-save-batch-recovery.md#2026-12-05-混合草稿保留待新增与待删除)

**AW-03 · 已失效原查询的未知回执只读核验。** 回到原输入后，工作文件与场景定义只核原文件结果，可按原批次确认，独立实例读到已提交内容。正式数据库按原键只读，缺原请求终态时继续保留原未知批次、草稿和同键防重。两个来源的核验均不得绕入保存。9 套 348 项合并烟测、SPARK Data 1679 项、项目模型 339 项通过。目标部署、通用数据库原请求可查询的分项终态仍待验证。[本批实施与证据](https://github.com/LMSpark/spark-view-vue/blob/eee6bd5de4faf17bbc122b2790de3fa8b65a520b/notes/plan-spark-data-save-batch-recovery.md#2026-12-05-已失效原查询的未知回执只读核验)

**AW-03 · 混合草稿按原查询无损回读。** 显式回读核对原执行域、实际查询参数、正式主键、字段权限与原值。已有行的暂存修改和编辑覆盖随新结果先装配，回读完成通知后仍是原查询才恢复已确认新增的后到草稿。冲突保留原草稿，下一次显式保存使用新凭据。10 套 448 项合并烟测及 SPARK Data 1675 项通过，目标部署待验。[本批实施](https://github.com/LMSpark/spark-view-vue/blob/eee6bd5de4faf17bbc122b2790de3fa8b65a520b/notes/plan-spark-data-save-batch-recovery.md#2026-12-05-混合草稿按原查询无损回读) · [原回执与离页保护](https://github.com/LMSpark/spark-view-vue/blob/eee6bd5de4faf17bbc122b2790de3fa8b65a520b/notes/plan-spark-data-save-batch-recovery.md#2026-12-05-已返回回执和后到新增草稿)

**AW-03 · 维度规则整组首派前核对原变更。** 规则、条件或结果任一原目标撤回，整个原组在写入前停止。正式规范化与选项回填只推进对应字段的预期。零派发可解除原批次并保留草稿，实际分项全部确认后沿原键回读。7 套 194 项合并烟测及 SPARK Data 1675 项通过。目标版正式回执与独立重开待验。[本批实施](https://github.com/LMSpark/spark-view-vue/blob/eee6bd5de4faf17bbc122b2790de3fa8b65a520b/notes/plan-spark-data-save-batch-recovery.md#维度规则整组保存首派前完整性)

**AW-03／第 20 包 · 场景定义按原批次逐项确认。** 原生历史、蓝图历史及工具栏、AI 内联共用原准备批次与回执规则。场景先于独立文件上传捕获，按每个视图确认实际行数。未知只核原提交，同键后来编辑与新行均留待显式下一笔。7 套 279 项合并烟测、SPARK Data 1668 项及 ClassModel 52 项通过。实服设计者的独立重开及下游发布待验。[本批实施与证据](https://github.com/LMSpark/spark-view-vue/blob/eee6bd5de4faf17bbc122b2790de3fa8b65a520b/notes/plan-spark-data-save-batch-recovery.md#场景定义的原准备批次与结算)

**C／AW-03 · 默认数据库与导航根按原回执回读。** 默认数据库使用回执映射的正式关系键，导航根须与原应用键一致。两项分别在原范围核唯一可读行及实际提交值。错键、错值及读取失败保留「核验开通关联」，不重发原保存。5 套 289 项合并烟测及 ClassModel 52 项通过。实服开通、独立访问及跨会话续办仍待验收。[本批实施与证据](https://github.com/LMSpark/spark-view-vue/blob/eee6bd5de4faf17bbc122b2790de3fa8b65a520b/notes/plan-responsibility-based-directory-layout.md#2026-12-05-默认数据库与导航根按原回执回读)

**C／AW-03 · 应用主记录确认后再建立依附。** 先核真实新增回执及同一原应用键的独立回读。主记录撤回、回执缺失或回读不一致时，依附项不派发。导航根取正式回读的原值，后来主表草稿在同窗显式另存。5 套 254 项合并烟测通过。默认数据库关联及导航根的正式独立回读、部署入口和开通续办继续验证。[本批实施与证据](https://github.com/LMSpark/spark-view-vue/blob/eee6bd5de4faf17bbc122b2790de3fa8b65a520b/notes/plan-responsibility-based-directory-layout.md#2026-12-05-应用主记录确认后再建立依附)

**C · 应用负责人按原关系提交和回读。** 提交前独立核当前应用、角色、分类、关系和原人员。关系变化或无权时保留草稿。原回执未知只核原批次，确认后按正式关系和人员回读，失败保留只读入口。4 套 196 项本地合并烟测及 ClassModel 52 项通过。企业唯一认领、服务器并发唯一性和首位维护人实际业务许可仍待验收。[本批实施与证据](https://github.com/LMSpark/spark-view-vue/blob/eee6bd5de4faf17bbc122b2790de3fa8b65a520b/notes/plan-responsibility-based-directory-layout.md#2026-12-05-应用负责人按原关系提交和回读)

**C · 机构详情按登记编号核对可见机构。** 在原机构详情中按可读的 `Prowid` 精确查询同一正式空间的 `DepID`。只有获准且完整唯一的匹配可展示名称。重号、无可见行、失权、根标记和失败分别处理，换档即释放原查询。8 套 349 项本地合并烟测通过。目标版业务行、企业内正式父边、机构树和独立项目认领待验。[本批实施与证据](https://github.com/LMSpark/spark-view-vue/blob/eee6bd5de4faf17bbc122b2790de3fa8b65a520b/notes/plan-responsibility-based-directory-layout.md#2026-12-05-机构详情按登记编号核对可见机构)

**C · 人员详情原摘要读取已由逐条任职登记替换。** 初版曾按原物理 `ID` 读取摘要。历史源码对照、元数据和本地验证保留在原批记录。当前状态以人员主档任职登记批次为准。[历史证据](https://github.com/LMSpark/spark-view-vue/blob/eee6bd5de4faf17bbc122b2790de3fa8b65a520b/notes/plan-responsibility-based-directory-layout.md#2026-12-05-人员任职摘要按原档案键读取) · [现行实现](https://github.com/LMSpark/spark-view-vue/blob/eee6bd5de4faf17bbc122b2790de3fa8b65a520b/notes/plan-responsibility-based-directory-layout.md#2026-12-06-c-人员主档按原编号查看可见任职)

**C · 恢复原岗位入口与级别查询。** 人力资源工作台按当前个人导航显示岗位入口。原岗位场景以选中级别限制名单，按原岗位键独立读取详情。实服核回三个模型、11 个可读机构级别和 2 个可读岗位类型，业务行读取和写入均为零。8 套 213 项本地合并烟测通过。部署冷开业务行、机构维护及企业唯一主数据项目待正式验收。[本批实施与证据](https://github.com/LMSpark/spark-view-vue/blob/eee6bd5de4faf17bbc122b2790de3fa8b65a520b/notes/plan-responsibility-based-directory-layout.md#2026-12-05-恢复原岗位入口与级别查询)

**C · 两本主档按原键读取详情。** 机构沿原场景 `rowid` 读取并显示获准的原上级编号，人员沿物理 `ID` 读取。同编号分别打开，源查询改变或切页后释放旧详情。8 套 210 项本地合并烟测通过。正式机构树、归属维护和企业唯一项目仍待核。[本批实施与证据](https://github.com/LMSpark/spark-view-vue/blob/eee6bd5de4faf17bbc122b2790de3fa8b65a520b/notes/plan-responsibility-based-directory-layout.md#2026-12-05-两本主档按原键读取详情)

**D · 默认项目按正式主键查询。** 登录及显式项目切换在当前人的正式目录按项目原键限量读取，完整零行才视为不可见。核错键、重复、不完整、无读取权、切会话及原首页守卫。8 套 312 项合并烟测及相关门禁通过。普通成员的默认项目读取、跨企与业务状态资格和持久配置后的目标版冷登录待实服验收。[本批实施与证据](https://github.com/LMSpark/spark-view-vue/blob/eee6bd5de4faf17bbc122b2790de3fa8b65a520b/notes/plan-responsibility-based-directory-layout.md#2026-12-05-默认项目按正式主键查询)

**F · 配置页打开时复核原节点发布。** 文件读取前后核当次本人入口与原项目、节点、工具和主场景，按原节点键精确回读发布指针。期间回退、改绑、撤下或撤权阻止旧调用装配。实际路由验证再次打开读取新发布。8 套 310 项合并烟测、项目模型 8 套 339 项通过。目标版双项目验收及服务原子关联待验。[本批实施与证据](https://github.com/LMSpark/spark-view-vue/blob/eee6bd5de4faf17bbc122b2790de3fa8b65a520b/notes/plan-responsibility-based-directory-layout.md#2026-12-05-配置页打开时复核原节点发布)

**B／AW-07 · 入驻应用授权按原关系回读（本地候选）。** 新建、重新授权和撤销收到原回执后，按原企业、应用和关系键读预期状态。新增使用原回执映射的正式关系键。错范围、换关系、状态不可读或未生效均仍待核，页面仅重试读取，原提交未知则仍按原批次核验。5 套 288 项合并烟测与 ClassModel 52 项通过。正式平台应用委派、服务条件提交和部署业务样本待核。[本批实施与证据](https://github.com/LMSpark/spark-view-vue/blob/eee6bd5de4faf17bbc122b2790de3fa8b65a520b/notes/plan-responsibility-based-directory-layout.md#2026-12-05-入驻应用授权按原关系回读)

**C · 测试版人力资源恢复原工作台和两本主档。** 原项目的工作台沿本人正式菜单显示获准部门及人员入口，撤权即移除链接。两本主档各用原场景和原模型，人员按物理键一档一行，保留无任职档案。工作台零业务查询，两页零写入。8 套 193 项本地合并烟测通过。部署版获准样本、企业唯一主数据项目认领和正式维护仍待验。[本批实施与证据](https://github.com/LMSpark/spark-view-vue/blob/eee6bd5de4faf17bbc122b2790de3fa8b65a520b/notes/plan-responsibility-based-directory-layout.md#2026-12-05-恢复人力资源工作台和主档目录)

**AW-08 · SmartBid 正文与递交只消费本次查询。** Page11 正文装配、项目头、分册策划、首候选和候选比对分别核各自的原读取，已完成的并行视图也须在交付前仍有效。Page09 和 Page11 共用固定基线递交事项读取。失效的标准按钮调用不显示后继结果、零下游派发，显式重试可读取。28 套 408 项合并烟测、ClassModel 52 项通过。正式节点、授权样本及独立重开待部署验收，本批无实服操作。[本批实施与证据](https://github.com/LMSpark/spark-view-vue/blob/eee6bd5de4faf17bbc122b2790de3fa8b65a520b/notes/plan-smart-bid-authoring-host-selection.md#2026-12-05-原项目修订和递交依据读取)

**AW-03 · 第 03 包应用授权保留后来草稿。** 独立与内嵌申请、撤回、重申、审核通过和拒绝，在原请求明确未应用时只清理与原批次相同的草稿。批次冲突或同键后来编辑保留原表单与未提交内容。未知回执继续按原批次只读核验。合并烟测 6 套 282 项、SPARK Data 68 套 1667 项和 ClassModel 52 项通过。本批无实服操作，跨企业同请求键、审核方精确回读和服务端并发裁决仍待正式服务验证。[本批实施与证据](https://github.com/LMSpark/spark-view-vue/blob/eee6bd5de4faf17bbc122b2790de3fa8b65a520b/notes/plan-enterprise-app-auth-save-receipt.md#2026-12-05-第-03-包仅清理原授权草稿)

**C 项目退出前置 · 普通应用删除核验原回执和原键。** 原页面保留原批次和暂存快照，核验只读。关联回执核明后，尚未发送的主阶段维持未提交，可明确结束原办理。全批回执确认后按各自正式行键回读；失败保留只读核验入口。后来同键草稿和未知回执均不会被撤回。7 套 309 项本地合并烟测和 ClassModel 52 项通过。主数据项目正式退出、跨会话终态和服务并发裁决待验。本批无实服操作。[本批实施与证据](https://github.com/LMSpark/spark-view-vue/blob/eee6bd5de4faf17bbc122b2790de3fa8b65a520b/notes/plan-responsibility-based-directory-layout.md#2026-12-05-普通应用删除核验原回执和原键)

**C 项目退出前置 · 普通应用删除核对原应用和关联。** 在原列表与确认之间换查询、归属或状态失效、子节点结果缺计数、根不唯一或存在其他草稿时，删除零派发。此次可见关联先核范围与正式行键；未知回执保留原批次，已确认关联但主记录被拒时按实际回执显示。7 套 306 项本地合并烟测及 ClassModel 52 项通过。主数据项目替换与实际停用仍需服务确认完整依赖、默认引用和并发条件。本批无实服操作。[本批实施与证据](https://github.com/LMSpark/spark-view-vue/blob/eee6bd5de4faf17bbc122b2790de3fa8b65a520b/notes/plan-responsibility-based-directory-layout.md#2026-12-05-普通应用删除核对原应用和关联)

**C 第二主数据消费项目 · CRM 外勤签到原只读入口已接入。** 原地址沿当前人的正式菜单打开。初次查询截至本月今日，客户筛选保留日期，明确重置可查看历史。详情按原签到键独立读取，原姓名快照和当前获准任职分别显示，隐藏或脱敏的人员引用不启动查询。实服只读核定七个正式模型。本地合并 316 项、组件包 227 项和 ClassModel 52 项通过。正式部署、业务样本和签到维护仍待验。[本批实施与证据](https://github.com/LMSpark/spark-view-vue/blob/eee6bd5de4faf17bbc122b2790de3fa8b65a520b/notes/plan-responsibility-based-directory-layout.md#2026-12-05-恢复-crm-外勤签到原只读入口)

**C 第二主数据消费项目 · CRM 客户移交原只读入口已接入。** 旧地址沿本人原导航打开，以独立的正式模型读取移交设置、客户、任职和机构。与客户数据权限共用列表和详情代码，各自按记录类型及原场景读取。切换和撤权释放原实例，不可核对设置类型时停止关联读取。正式目录只读确认五个模型，8 套 292 项本地合并烟测通过。部署入口及真实业务行待验。执行移交仍需明确条件提交、两目标回执和客户负责人独立回读。[本批实施与证据](https://github.com/LMSpark/spark-view-vue/blob/eee6bd5de4faf17bbc122b2790de3fa8b65a520b/notes/plan-responsibility-based-directory-layout.md#2026-12-05-恢复-crm-客户移交原只读入口)

**C 第二主数据消费项目 · CRM 客户权限详情已接入正式关联读取。** 当前个人通过原 CRM 入口进入，仅在设置详情的原引用可读时查询客户与任职。同人多条任职按各自原键展示，选中任职才独立读取唯一机构。设置中的原部门名称照常展示。退出、换设置或撤权使旧结果失效。8 套 278 项本地合并烟测通过。部署待验当前人可进入、可读字段及正式查询结果。机构客户映射键与权限办理的条件提交、回执和重开仍缺服务合同。[本批记录](https://github.com/LMSpark/spark-view-vue/blob/eee6bd5de4faf17bbc122b2790de3fa8b65a520b/notes/plan-responsibility-based-directory-layout.md#2026-12-05-crm-客户权限按原引用读取客户任职和机构) · [原只读入口](https://github.com/LMSpark/spark-view-vue/blob/eee6bd5de4faf17bbc122b2790de3fa8b65a520b/notes/plan-responsibility-based-directory-layout.md#2026-12-05-恢复-crm-客户数据权限原只读入口)

**AW-01 原生复合入口核对本次首读 · 本地合并烟测通过。** 流程目录等入口在全部必需视图完成后复核本次原查询。同键后继读取、筛选往返和排序变化使旧入口失效，显式重试重新装配。岗位和人员的名单与机构选项维持独立读取。定版 44 套 702 项、页面设计 479 项和 ClassModel 52 项通过。部署版待复验。[实施与证据](https://github.com/LMSpark/spark-view-vue/blob/eee6bd5de4faf17bbc122b2790de3fa8b65a520b/notes/plan-responsibility-based-directory-layout.md#2026-12-05-原生复合入口核对本次首读)

**AW-03 正式数据库保存沿实际发送结算 · 本地合并烟测通过。** 能确认零发送时保留草稿供显式重试。发送边界复核原执行域、取消信号和逐模型上下文，任一失效时整批停止。缺少观测或发送后丢回执时按原键只读核验，零自动重发。501 项合并烟测、SPARK Data 1,667 项和 ClassModel 52 项通过。实服原请求终态、分项确认与按键重开待验。本批无实服操作或推送。[实施与证据](https://github.com/LMSpark/spark-view-vue/blob/eee6bd5de4faf17bbc122b2790de3fa8b65a520b/notes/plan-spark-data-save-batch-recovery.md#2026-12-05-正式数据库保存沿实际发送结算)

**AW-03／第 20 包 DataView 查询完成归原查询 · 本地合并烟测通过。** 列表、文件、树和本地查询在原查询仍有效时才发出完成通知。状态和自动定位回调改变输入时，旧页面脚本零调用，后发查询可独立完成。407 项合并烟测、SPARK Data 1,667 项及 ClassModel 52 项检查通过。目标发布版的正式配置页待验。本批无实服操作或推送。[实施与证据](https://github.com/LMSpark/spark-view-vue/blob/eee6bd5de4faf17bbc122b2790de3fa8b65a520b/notes/plan-spark-data-save-batch-recovery.md#2026-12-05-查询完成归原查询)

**B／AW-07 入驻管理核对应用与模块授权原关系 · 本地候选历史。** 不可读、错范围或关系有歧义时显示待确认。取消模块授权复核原企业、父应用的有效授权和原模块关系，确认或暂存期间失效时不提交。模块新增及重新授权待正式关系与服务条件提交合同。245 项合并烟测、52 项 ClassModel 及类型、定向 ESLint、架构和文件规模门禁通过。本批无实服操作。[本批记录](https://github.com/LMSpark/spark-view-vue/blob/eee6bd5de4faf17bbc122b2790de3fa8b65a520b/notes/plan-responsibility-based-directory-layout.md#2026-12-05-入驻管理核对应用与模块授权原关系)

**D 应用末级导航失败自动恢复 · 本地合并烟测通过。** 候选目标装配后若遭末级守卫拒绝，当前有效意图自动恢复原应用请求域及正式页面实例。原入口撤权或默认首页被拦时进入正式目录。已选中的浏览器历史条目按实际步长撤回，新导航和退出登录均使旧恢复失效。262 项合并烟测、52 项 ClassModel 及相关门禁通过。目标部署未验，无实服操作或推送。[本批记录](https://github.com/LMSpark/spark-view-vue/blob/eee6bd5de4faf17bbc122b2790de3fa8b65a520b/notes/plan-responsibility-based-directory-layout.md#2026-12-05-应用末级导航失败自动恢复)

**D 应用晚提交时重进原地址沿用历史条目 · 本地合并烟测通过。** 新提交可在应用装配完成后重进原地址，沿用原历史条目并恢复正式请求域、导航与页实例。旧等待结束不会改变最新的稳定重复语义。254 项合并烟测和 52 项 ClassModel 检查通过。部署端同版验收待做。本批无实服操作或推送。[本批记录](https://github.com/LMSpark/spark-view-vue/blob/eee6bd5de4faf17bbc122b2790de3fa8b65a520b/notes/plan-responsibility-based-directory-layout.md#2026-12-05-应用晚提交时重进原地址沿用历史条目)

**F 发布快照实际派发 · 本地候选历史。** 候选 481 项烟测、两包类型与回归和本地指纹仍可查。当前代码、推送、合并验证和实服边界见 [定版日志](https://github.com/LMSpark/spark-view-vue/blob/eee6bd5de4faf17bbc122b2790de3fa8b65a520b/notes/plan-page-publication-scenario-proof.md#2026-12-06-快照派发前核对原发布调用)。

**F 发布快照原编号恢复 · 本地候选历史。** 本地候选的 253 项烟测、ClassModel 和源文件指纹用于追溯。当前代码、远端与实服边界以 [2026-12-06 定版](https://github.com/LMSpark/spark-view-vue/blob/eee6bd5de4faf17bbc122b2790de3fa8b65a520b/notes/plan-page-publication-scenario-proof.md#2026-12-06-原编号快照恢复定版) 为准。

**F 新 Dataset 发布独立于后续工作稿 · 本地合并烟测通过。** 第三版清单固定发布时确认的场景原文，工作稿改写或删除后仍可独立重开，本次正式空间与模型读取继续受当前登录人约束。旧清单及在途发布按原格式核验。313 项合并烟测、应用壳 83 项及 ClassModel 52 项通过。部署先更新读取端，正式可见范围、容量和快照留存继续待验。无实服操作或推送。[本批记录](https://github.com/LMSpark/spark-view-vue/blob/eee6bd5de4faf17bbc122b2790de3fa8b65a520b/notes/plan-responsibility-based-directory-layout.md#2026-12-05-新-dataset-发布独立于后续工作稿)

**F 新 Dataset 发布核对正式模型执行规则 · 本地合并烟测通过。** 新版摘要覆盖绑定场景的正式执行属性，包括值函数、默认分组、去重、筛选和结构性输入。发布指针提交前及新实例装配核同一份摘要。分组变化时原明细发布拒绝装配，按新模型发布后读取到只读汇总。历史摘要和原在途发布继续按当时版本核验。213 项合并烟测、应用壳 83 项和 ClassModel 52 项通过。部署需先更新读取端，运行中模型变化与业务请求的原子版本保证仍待服务。本批未访问实服或提交、推送。[本批记录](https://github.com/LMSpark/spark-view-vue/blob/eee6bd5de4faf17bbc122b2790de3fa8b65a520b/notes/plan-responsibility-based-directory-layout.md#2026-12-05-新-dataset-发布核对正式模型执行规则)

**F 新 Dataset 发布绑定正式模型来源和主键 · 本地合并烟测通过。** 发布清单和在途记录按场景固化正式模型身份、来源及有效主键。切换发布指针前及独立打开时各自复核。来源或主键变化时停止运行装配，已确认的旧快照仍可追溯。已有旧清单和未结清旧意图保留原字节。205 项合并烟测、应用壳 83 项和 ClassModel 52 项通过。部署仍需先更新读取端，旧发布补证、值函数／分组版本及服务条件提交待核。未访问实服、提交或推送。[本批记录](https://github.com/LMSpark/spark-view-vue/blob/eee6bd5de4faf17bbc122b2790de3fa8b65a520b/notes/plan-responsibility-based-directory-layout.md#2026-12-05-新-dataset-发布绑定正式模型来源和主键)

**C 正式树读取拦截有歧义的节点键 · 本地合并烟测通过。** 正式查询在 DataView 接纳前检查声明的树节点键，发现重复、数字与文本占同一键或键值无效时报告查询失败。失败保留原行快照，独立平面查询仍按正式行键读取。300 项合并烟测、SPARK Data 1651 项和 ClassModel 52 项通过。机构树上线仍须正式父行关系和服务范围内唯一性，参考自引用查询有在返回前丢弃重号的分支。本批未访问实服、提交或推送。[本批记录](https://github.com/LMSpark/spark-view-vue/blob/eee6bd5de4faf17bbc122b2790de3fa8b65a520b/notes/plan-responsibility-based-directory-layout.md#2026-12-05-正式树读取拦截有歧义的节点键)

**B／D 入驻审核与开通就绪分别确认 · 本地合并烟测通过。** 本次异步任务受理和同一企业审核状态各自确认。受理回执丢失时，读到已入驻仍保留原命令待核，并提供只读核验。两项均确认时，页面提示企业开通仍待核。入驻、授权与默认项目登录合并 106 项烟测，ClassModel 52 项通过。跨会话按原任务续办、唯一开通作业及独立项目和默认项目就绪合同待服务。本批无实服操作、提交或推送。[本批记录](https://github.com/LMSpark/spark-view-vue/blob/eee6bd5de4faf17bbc122b2790de3fa8b65a520b/notes/plan-responsibility-based-directory-layout.md#2026-12-05-入驻审核与开通就绪分别确认)

**C 机构和人员按正式项目节点打开 · 本地合并烟测通过。** 独立项目可复用现有两页、原机构数据空间与原模型。项目导航核对当前人的节点、目标和场景，再由该节点创建页面实例。旧企业目录依旧按原节点和无应用执行域读取。181 项合并烟测、52 项 ClassModel 检查通过。正式唯一项目登记、首位维护人、机构和人员主档维护及服务端切换验收继续待核。本批无实服访问、提交或推送。[本批记录](https://github.com/LMSpark/spark-view-vue/blob/eee6bd5de4faf17bbc122b2790de3fa8b65a520b/notes/plan-responsibility-based-directory-layout.md#2026-12-05-机构和人员按正式项目节点打开)

**F 配置页改绑后停止原调用的写入 · 本地合并烟测通过。** 相同主场景下调换附加场景或静态入参，也会停止挂载旧调用并留在原实例保存草稿和待处理状态。普通数据保存、文件和命令在各自准备结束后复核，已派发的数据库回执仍归原捕获。375 项合并烟测、1651 项 SPARK Data 回归和 83 项应用壳回归通过。旧场景原操作独立恢复与原生页草稿处置待正式合同。无实服操作或推送。[本批记录](https://github.com/LMSpark/spark-view-vue/blob/eee6bd5de4faf17bbc122b2790de3fa8b65a520b/notes/plan-responsibility-based-directory-layout.md#2026-12-05-配置页改绑后停止原调用的写入)

**A 跨项目引用路由与回归按职责归位 · 文件规模门禁通过。** 跨项目地址解析落入原路由模块，动态路由复用导航路径规则。保存回执和页面文件回归按职责分组，分别核对原 88 项和 124 项。路由及两组业务回归合并 342 项通过，三处超限全部解除。工程候选已核指纹，无实服操作或推送。[本批记录](https://github.com/LMSpark/spark-view-vue/blob/eee6bd5de4faf17bbc122b2790de3fa8b65a520b/notes/plan-responsibility-based-directory-layout.md#2026-12-05-跨项目引用路由与回归按职责归位)

**F 发布与回退按原主场景核验 · 本地合并烟测通过。** 新清单随原发布保存项目、节点、主场景及声明摘要。两种旧格式只回退指针均无法装配错角色，恢复原声明后独立重开读原场景。195 项合并烟测、83 项应用壳回归、52 项 ClassModel 检查通过。文件规模门禁列出三个本批未改文件的超限。正式回退的服务条件提交和部署顺序待验，无实服操作或推送。[本批记录](https://github.com/LMSpark/spark-view-vue/blob/eee6bd5de4faf17bbc122b2790de3fa8b65a520b/notes/plan-responsibility-based-directory-layout.md#2026-12-05-发布与回退按原主场景核验)

**F 维度来源绑定按正式定义和台账核验 · 本地合并烟测通过。** 共用项目配置按原定义键核唯一可读版本和启用状态。已有正式台账引用的绑定，在派发前拦截同码换定义、增删映射和执行字段变更。164 项合并烟测及 52 项 ClassModel 检查通过。部署验收仍需公共／私有定义可用范围、按业务日期解析版本、服务并发保护和历史结果回读合同。本批未访问实服维度数据或推送。[本批记录](https://github.com/LMSpark/spark-view-vue/blob/eee6bd5de4faf17bbc122b2790de3fa8b65a520b/notes/plan-responsibility-based-directory-layout.md#2026-12-05-维度来源绑定按正式定义和台账核验)

**F 同一执行域刷新导航时保留原页面 · 本地合并烟测通过。** 登录和应用代次仍对应原导航时，暂时读取或注册失败保留页面及待处理工作，原入口可重试。正式菜单拒绝或执行代次失效时，原生及配置页均释放，旧路由不能恢复原实例。171 项合并烟测通过。旧场景改绑时的草稿和原操作恢复仍待正式合同和部署验收。[本批记录](https://github.com/LMSpark/spark-view-vue/blob/eee6bd5de4faf17bbc122b2790de3fa8b65a520b/notes/plan-responsibility-based-directory-layout.md#2026-12-05-同一执行域刷新导航时保留原页面)

**C 流程监控创建人按人员双键核验 · 本地合并烟测通过。** 人员正式 `ID` 核原行，`rowid` 匹配当前流程的可读 `CrtUserID`。流程监控和两路报表共用读取逻辑，分别保留原场景及人员视图。已验姓名查询失败、重复映射、缺键、部分可见、晚到及重开。与报表和流程模型目录合并 103 项通过。仍需部署版获准流程样本核权限和结果。[本批记录](https://github.com/LMSpark/spark-view-vue/blob/eee6bd5de4faf17bbc122b2790de3fa8b65a520b/notes/plan-responsibility-based-directory-layout.md#2026-12-05-流程监控创建人按人员双键核验)

**C 报表目录和历史版本按原引用读取创建人 · 本地烟测通过。** 两个列表各自读取可见原引用对应的姓名。姓名读取失败可单独重试，报表和版本照常可看。已核隐藏字段、旧响应及人员双键。报表与蓝图文件闭环合并烟测 191 项、页面设计 551 项通过。正式历史引用和姓名权限待部署样本核对，企业独立主数据项目仍待唯一关系及维护合同。[本批记录](https://github.com/LMSpark/spark-view-vue/blob/eee6bd5de4faf17bbc122b2790de3fa8b65a520b/notes/plan-responsibility-based-directory-layout.md#2026-12-05-报表目录和历史版本按原引用读取创建人)

**D 入驻配置只保存明确编辑的策略 · 本地合并烟测通过。** 选择默认项目后，独立重开原企业配置只读到默认项目变化，未编辑规则和其他成员保持原值。明确关闭、主动清除与继承已分别验证。82 项合并烟测、227 项组件回归、52 项 ClassModel 检查通过。真实服务默认、注册及登录消费和并发成员保护待核。[本批记录](https://github.com/LMSpark/spark-view-vue/blob/eee6bd5de4faf17bbc122b2790de3fa8b65a520b/notes/plan-responsibility-based-directory-layout.md#2026-12-05-入驻配置只保存明确编辑的策略)

**D 入驻配置按正式企业键读取项目候选 · 本地合并烟测通过。** 配置原行和自有应用候选复用所选企业原键，简称不可读或被复用时仍按正确范围读取。空候选和晚到结果已验，114 项合并烟测通过。跨企业候选及保存时的正式资格和条件提交待核。该批没有实服访问或推送。[本批记录](https://github.com/LMSpark/spark-view-vue/blob/eee6bd5de4faf17bbc122b2790de3fa8b65a520b/notes/plan-responsibility-based-directory-layout.md#2026-12-05-入驻配置按正式企业键读取项目候选)

**F 设计器的工作文件通知按原视图核验 · 本地合并烟测通过。** 旧文件提示经已加载的当前工作文件 DataView 只读核原正文，异项目明确路径忽略。同正文保持原工具状态。远端实际变化时提示并保留草稿和原回执。237 项合并烟测与 52 项 ClassModel 检查通过。正式事件载荷和实服发布隔离仍待核验。本轮无实服读写或推送。[本批日志](https://github.com/LMSpark/spark-view-vue/blob/eee6bd5de4faf17bbc122b2790de3fa8b65a520b/notes/plan-responsibility-based-directory-layout.md#2026-12-05-设计器的工作文件通知按原视图核验)。

**F 运行页的发布通知按当前应用核验 · 本地合并烟测通过。** 旧文件提示触发当前已打开调用的正式发布核验。异项目同键提示不再误报新发布，合法新版本与正式撤回分别呈现。核验保持原配置、实例及业务编辑。合并 91 项、`spark-app` 83 项及 ClassModel 52 项通过。设计器工作文件读取已在后续阶段接入。正式带作用域事件合同及实服部署验收未取得。本轮无实服读写或推送。[本批日志](https://github.com/LMSpark/spark-view-vue/blob/eee6bd5de4faf17bbc122b2790de3fa8b65a520b/notes/plan-responsibility-based-directory-layout.md#2026-12-05-运行页的发布通知按当前应用核验)。

**F 蓝图原型归档与恢复回执 · 本地已验。** 正文缺失或无权读取时禁止归档，原新增回执可恢复时沿正式键读取实际版本。同名同内容的异键版本不能补证。137 项合并烟测、1648 项数据包回归、页面规则与蓝图职责门禁、52 项 ClassModel 检查通过。服务改键且原回执不可取得时，仍需按原操作查询正式键的服务合同。无实服访问、写入及推送。[本批日志](https://github.com/LMSpark/spark-view-vue/blob/eee6bd5de4faf17bbc122b2790de3fa8b65a520b/notes/plan-responsibility-based-directory-layout.md#2026-12-05-蓝图原型归档与恢复回执)。

**C 人员任职与岗位目录独立恢复 · 本地合并烟测通过。** 名单和机构选项沿同一页面实例内各自的正式 DataView 查询。机构选项出错可单独重试，名单继续提供获准结果、筛选和分页。七套 148 项、根类型检查及定向 ESLint 通过。该批页面规则另报原型历史状态，已在后续 F 阶段处理。企业独立主数据项目的唯一关系、正式初始化和维护合同继续待核。实服访问、写入和推送为零。[本批日志](https://github.com/LMSpark/spark-view-vue/blob/eee6bd5de4faf17bbc122b2790de3fa8b65a520b/notes/plan-responsibility-based-directory-layout.md#2026-12-05-人员任职与岗位目录独立恢复)。

**D 登录启动恢复与既有会话直链 · 本地已验。** 本标签页格式损坏或缺正式身份时，启动前只清会话和选中项目。真实登录页一次提示，已有可续期会话和明确业务直链沿各自入口处理。生产静态构建的九个隔离 Edge 场景与七套 203 项合并烟测通过。实际部署的续期、撤权和企业默认落点待现场核对，实服写入和推送均为零。[本批日志](https://github.com/LMSpark/spark-view-vue/blob/eee6bd5de4faf17bbc122b2790de3fa8b65a520b/notes/plan-responsibility-based-directory-layout.md#2026-12-05-登录启动恢复与既有会话直链)。

**F 原型历史按原节点隔离 · 已本地验收。** 以蓝图原场景的正式版本查询确认历史范围，当前正文独立读取，应用和删除核同次查询的原版本、字段及原节点。五套 106 项、根类型检查、定向 ESLint、蓝图职责门禁及 ClassModel 52 项通过。正式节点样本的跨节点操作和原行回读待实服验收。未访问实服或推送。[本批实施日志](https://github.com/LMSpark/spark-view-vue/blob/eee6bd5de4faf17bbc122b2790de3fa8b65a520b/notes/plan-responsibility-based-directory-layout.md#2026-12-05-蓝图原型历史按原节点隔离)。

**F 共用工作区认证隔离及快照请求代次 · 本地已验。** 同会话续期和项目往返复用，换登录身份淘汰旧工作区。场景、项目引用和上传回读核原操作，同一原企业和人员重开可恢复自己的正文捕获。合并七套 242 项，追加原身份回读回归 42 项通过。正式快照的同号竞争、原操作回执及动态工作稿条件保存等待部署版本和服务合同，未访问实服或推送。见[本批记录](https://github.com/LMSpark/spark-view-vue/blob/eee6bd5de4faf17bbc122b2790de3fa8b65a520b/notes/plan-responsibility-based-directory-layout.md#2026-12-05-共用工作区的认证和请求隔离)。

**D 默认项目配置首页 · 本地实现及合并烟测通过。** 正式授权业务候选按菜单顺序检查，发布文件和场景视图核对通过后才移交 PageRuntime。明确未发布或正式入口撤下时继续判断候选，读取或装配失败由本次自动落点恢复目录。九套 249 项烟测及 52 项 ClassModel 检查通过。缺具备实际默认配置且本人获准的已发布配置页样本，真实冷登录及首笔业务查询待验。未修改实服配置、业务记录和授权。见[实施与核验记录](https://github.com/LMSpark/spark-view-vue/blob/eee6bd5de4faf17bbc122b2790de3fa8b65a520b/notes/plan-responsibility-based-directory-layout.md#2026-12-05-默认项目配置首页就绪与交接)。

**全仓目录重规划 · A、F 本地工程验证通过。** 主仓以 `9da1d5841` 为本批基线。项目场景网关、页面文件传输和运行装配已解除循环依赖，正式场景登记与数据执行合同沿用。根测试 823 套／13,701 项、包级 161 套／2,676 项以及发布门禁均通过。目录工作、页面设计和生产 Worker 验证详见[实施方案](https://github.com/LMSpark/spark-view-vue/blob/eee6bd5de4faf17bbc122b2790de3fa8b65a520b/notes/plan-responsibility-based-directory-layout.md#实施记录)。B 至 E 仍待已部署合同和实服核验。此项暂未提交、推送或改变任何业务包实服验收状态。

### 历史交接记录

以下三条保留当时的版本和待验条件。现行排期与恢复入口见[统一接续](#appworks-codex-handoff)。

1. **AW-03 JSON／Excel 新增确认后目录回读 · 已推送，待实服。** 远端 `origin/main` 已普通快进到 `745971842bda15c8c14a4fd01330ef5f499b4968`，父提交 `a18916b8`，树 `20da49bb957bce75d577b58f1d22589961317f02` 只含这五个文件，blob 与已验树 `24b63ca05c733a0a383796e69bb4551bf4dc683c` 相同。本地 `main` 仍是 `585d35ed`，领先 40、落后 40。原根门禁、6 套 195 项、全量 782 套 13,403 项及生产构建对应同字节候选，本轮未重跑。实服另需明确授权。场景历史保存仍待确认两路入口和公共接点范围。 [本轮证据与实服出口](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-01.md#aw03-confirmed-directory-read-20261130) [场景历史范围](#aw03-scenario-history-decision-evidence)
2. **D99 审批工作台等来源修正。** 最新授权只读复核仍在模型装配处停止。表单来源 17 个字段有两个非租户主键标记，其他三个工作台模型通过来源键检查。模型及源服务责任方交付正式逐表单唯一键、物理约束与同实例多表单样本后，再冷装配一次工作台。 [服务接手和复验条件](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-01.md#d99-approval-workbench-source-key-20261125)
3. **AW-05 Plan v2 继续独立待发布，暂不推送。** 树配置沿现有 `DataView.treeConfig` 读取，预检追同一视图声明。补齐发布负责人、目标环境对应构建和部署顺序后，依次核读取端升级、两版独立冷开、启用新版写入。其他已批准且可独立验证的批次可继续推进。 [树配置与发布边界](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-02.md#aw05-tree-label-release-boundary)

### 批次入口与出口

| 决策 | 执行口径 |
| --- | --- |
| 何时开工 | 同一事项同时具备已批准范围、正式合同和可复验入口。候选已通过时复用其反例及基线，并核实现有差异。 |
| 同类问题怎么改 | 先用同一组反例盘点相同首次失效点的正式消费者，再在责任层统一修复。保存批次、原回执和精确回读属于 SPARK Data。各宿主按分项结果结算自己的业务流程。 |
| 何时重新验证 | 复用对应版本及范围的工程证据。服务、发布及授权事项在对应输入变化后重验。回归时记录第一个失效点和触发条件，再决定是否扩展验证范围。 |
| 何时收口 | 工程收口核对变更范围、候选版本和复验结果。实服收口另核执行域、正式回执、原键回读、独立重开及下游消费。 |
| 何时结束本轮迭代 | 按定案验收矩阵逐项对账。约定交付项均取得各自的验收证据，阶段提交已推送并核对远端后结项。已具备条件的事项全部收尾、剩余项均依赖正式合同、样本、发布或授权时，记录缺失输入、责任方和恢复验证条件后停止本轮推进。定案之外的优化单独登记。 |
| 提交推送从哪里起步 | 先回读实际远端分支，按候选文件核对变更是否已入库。当前本地与远端提交各自演进，后续独立批次从实际远端基线构造候选，验证精确文件范围及待发布提交排除条件。 |

### 工程队列

<a id="aw03-scenario-history-decision-evidence"></a>

按下表确定先后。只有范围获批、合同明确、能独立复验的工作才进入实施。上游依赖未满足时，继续核对其他已批准项。

| 优先级与状态 | 责任层及本批改法 | 何时能开工，怎样算做完 |
| --- | --- | --- |
| 2 · 第 2 层 SmartBid 与 AI 对照，已写出，无候选 | `data-entry` 继续直接依赖 `spark-data`。两层运行 snapshot 不合并。SmartBid 不抽包，业务 binding 不搬。 | 对照见[原研读](https://github.com/LMSpark/spark-view-vue/blob/f4f19c1c281692e90a36864c221f820eb4cb6b9d/notes/research-smartbid-ai-comparison.md)。无代码改动，无候选，未跑 `verify:ai-business-boundaries`。未移动本地 main，未推送。 [证据](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-12.md#layer2-smartbid-ai-comparison-20261202) |
| 2 · 第 2 层设计会话六块收回，候选已生成，未推送 | 元数据与 Plan、入参、字段、模型、关系和预览的准备与校验回到已经负责这些事的文件。类保留打开、释放、句柄获取和同名公开入口。失败句未改。 | 定向 4 套 278 项通过。`pnpm run typecheck`、`verify:page-design` 退出码 0。候选 `a9febf835e05f6d7cb270f55ae25beb691a0c3d8`，父提交为蓝图工作区切开 `8a60e64`，只含十五个文件，不含 `useDevState` 与 AW-05。未移动本地 main，未推送。 [证据](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-12.md#layer2-design-session-split-20261202) |
| 2 · 第 2 层蓝图工作区类切开，候选已生成，未推送 | 节点表单、子节点、模块候选、数据空间影响和叶子移动的类型与命令准备拆到同目录五个文件。公开方法仍留在工作区类上。失败句未改。 | 定向 4 套 385 项通过。`pnpm run typecheck`、`verify:page-design`、`verify:project-blueprint-ssot`、`verify:project-planning` 退出码 0。候选 `8a60e64ce505cbae782dc853cbe3642c069d34eb`，父提交为页面文件绑定 `723d08d7`，只含七个文件，不含 AW-05。未移动本地 main，未推送。 [证据](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-12.md#layer2-blueprint-workspace-split-20261202) |
| 2 · 第 2 层蓝图 owner 持有与页面文件绑定，候选已生成，未推送 | scope 指纹、当前持有的租约和页面文件绑定从 `useDevState` 移入项目服务。保存与恢复编排仍留在页面。失败句未改。 | 定向 3 套 358 项通过。`pnpm run typecheck`、`verify:page-design`、`verify:project-blueprint-ssot` 退出码 0。候选 `723d08d7cbad7ac9e7b4c089dc856fbc7cfe68b2`，父提交为租约候选 `0c563c694`，只含四个文件，不含 AW-05。未移动本地 main，未推送。 [证据](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-12.md#layer2-blueprint-page-file-binding-20261202) |
| 2 · 第 2 层蓝图 owner 租约，候选已生成，未推送 | 租约登记与代次只由 `BlueprintWorkspaceDataView` 签发。页面不再持有模块级 WeakMap。另一认证上下文不能续接，已被其他工作区接管则失败。 | 定向 3 套 358 项通过。`pnpm run typecheck`、`verify:page-design`、`verify:project-blueprint-ssot` 退出码 0。候选 `0c563c694a8a91636ba008354a5239ff3d4d0c1b`，父提交为第 1 层 `bab3b099`，只含三个文件，不含 AW-05。未移动本地 main，未推送。 [证据](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-12.md#layer2-blueprint-owner-lease-20261201) |
| 1 · 第 1 层 lowcode-runtime 拆分与 AjaxResult 收严，候选已生成，未推送 | 运行时拆成 http、页面文件、导航和应用入口。导航授权 wire 只由资源 DataView 持有，首次读取才绑定 HTTP。设计资源与流程只接受 Code 200。 | 工作树 typecheck 通过。根 verify 首次因 eslint 堆内存不足退出 134，堆上限提到 8192MB 后退出 0。全量 782 套里 7 项在负载下超时，这 5 个文件单独重跑共 588 项通过。候选 `bab3b09903249d8a451e9e510689ccf0b8be5479`，父提交为当前 `origin/main` `df9200866`，保留同址重入修复，不含 AW-05 与生成物，未移动本地 main，未推送。实服另需授权。 [证据](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-12.md#layer1-lowcode-runtime-split-20261201) |
| AW-01 · 第 01 包认证请求传输终检，候选提交已生成，未推送，待实服 | 平台门面的登录、退出与续期在实际派发前核原认证证明，原操作已失效时零传输。 | 根门禁与分段全仓 782 套、13,501 项通过。候选提交 `5caaab27f4007b2bc80439c1a7cbed7f158b70c4` 父提交为 `745971842`，只含四个文件，未移动本地 `main`，未推送。部署版须复核正常认证流程及独立重开。 [反例和证据](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-02.md#aw01-authentication-dispatch-owner-20261130) |
| AW-03 · 正式数据库保存的实际派发归属，本地合并通过，待部署验收 | SPARK Data 在实际发送前检查原执行域、取消信号、逐模型上下文和调用方守卫。可确认零派发时保留草稿，已发或缺少观测时走原结果核验。报表删除及无应用企业申请已离线复验。 | 用对应部署版核原请求终态、逐模型分项确认、按原正式键独立重开和权限。 [实施与证据](https://github.com/LMSpark/spark-view-vue/blob/eee6bd5de4faf17bbc122b2790de3fa8b65a520b/notes/plan-spark-data-save-batch-recovery.md#2026-12-05-正式数据库保存沿实际发送结算) |
| AW-03 · 公共后置读取筛选归属，工程已验，待入库和实服 | `DataView.requestRefresh` 固定原筛选和查询代次。同步通知改筛选时，未派发的旧读取停止，已派发的旧响应不能作为当前结果确认。 | 按本批明确授权入库。部署版以 `wangtao` 核原业务回执、原键读取、独立重开和下游消费。 [反例和工程证据](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-01.md#aw03-refresh-filter-revision-20261130) |
| AW-03／第 20 包 · DataView 查询完成通知，本地合并通过，待部署验收 | DataView 在自动定位及 `Loaded` 回调后复核原输入与请求代次。普通结果、文件 owner、树及两种级联共用完成判定，服务器响应给出的合法分页继续接纳。 | 在目标部署的正式配置页复验筛选切换、树或级联及独立后发查询，核旧请求零完成函数、当前请求正常完成一次。 [实施与证据](https://github.com/LMSpark/spark-view-vue/blob/eee6bd5de4faf17bbc122b2790de3fa8b65a520b/notes/plan-spark-data-save-batch-recovery.md#2026-12-05-查询完成归原查询) |
| AW-01 · 原生复合入口首读，已推送 | 主视图和必需伙伴按 DataView 原查询结果就绪，同一组逐次复核。流程入口已用正式导航和本地响应复验。 | 目标部署用正式获准的模型行复核流程设计与原权限。 [本批证据](https://github.com/LMSpark/spark-view-vue/blob/eee6bd5de4faf17bbc122b2790de3fa8b65a520b/notes/plan-responsibility-based-directory-layout.md#2026-12-06-原生复合入口首读交付) |
| **AW-08／第 18 包 · 监控创建人双键查询已推送并实服只读验收** | 姓名沿原流程列表的可读引用匹配人员业务键，人员正式主键独立确认。远端 35ea0eadeb5542cf7c65bc77f4dc2a0f3d6f37a8 已回读。 | 正式监控两次从本人入口按同一首屏原键独立读取，姓名按此次实际响应呈现。读取失败的独立重试与办理和详情参数由应用挂载回归证明，正式办理继续沿第 16、18 包的既定出口验收。 [本批证据](https://github.com/LMSpark/spark-view-vue/blob/eee6bd5de4faf17bbc122b2790de3fa8b65a520b/notes/plan-flow-monitor-creator-query.md#2026-12-06-监控与报表创建人双键交付) |
| AW-08 · 第 18 包恢复登记的原目标，已推送，待实服 | 恢复和撤销共用应用、数据库、表的原选择证明。异域登记不能撤销，所选目标已变化时停止原派发或后续列表读取。 | 远端 `a18916b8e` 已回读，固定候选类型、目标 ESLint 及定向回归通过。实服待软删除正式业务键以及原登记和原业务行的独立回读合同。 [本轮证据](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-01.md#aw08-recovery-registration-target-20261130) |
| 1 · AW-03 场景定义保存，原回执与部分确认候选待审 | **SPARK Data** 区分首派与原批次核验，并保留实际分项。仅切换核验入口时，两路历史会把同一视图的部分落盘误报为全部确认。AI 内联交付另证同一视图的另外一项或同键后来草稿会进入旧交付，丢回执后仍误判全部。 | 确认两路历史、蓝图工具栏、AI 内联交付及公共回执投影的同一实施范围。按原键核验，未知零重发，部分确认须与原目标逐项对照，后到草稿留待显式下一笔。定版后再验正式消费者、ClassModel 与实服。 [原回执及部分结算](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-01.md#aw03-scenario-history-original-recovery-20261130) [AI 交付反例](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-01.md#aw03-inline-scene-original-rows-20261130) [拟改范围](https://github.com/LMSpark/spark-view-vue/blob/eee6bd5de4faf17bbc122b2790de3fa8b65a520b/notes/plan-spark-data-save-batch-recovery.md#场景定义的原准备批次与结算补充范围待审) |
| 2 · AW-03 应用新增主从保存，工程已验 | 远端 426c34727 实现原主记录确认后三项依附分项回执及回读。新增与编辑沿同一负责人意图检查，新增在根导航暂存后同步复核，再进入原 DataSet 保存。 | 领码科技正式服务仍需具名可恢复样本，验证新增回执、同一项目键下的数据库和负责人及导航根、首位维护人的个人许可、原请求终态及独立重开。 [原新增回执](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-01.md#aw03-application-phased-original-receipts) |
| 3 · AW-03 维度规则整组编辑，隔离修订通过，公共范围待审 | 保存预检及编辑期在途的正式回填均能按原批次结算。首派前撤回目标、同期用户改值及回填通知中新增的编辑均零派发。组外回填留在本地。 | 批准公共严格保存与编辑期回填运行层后，按现行主仓接入并补正式生成与定版门禁。沿原视图、键、查询范围和分项回执复验部分确认、原结果未知及实服独立重开。 [公共原组复验](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-01.md#aw03-required-phase-formal-writeback-20261130) [调用方裁定](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-01.md#aw03-required-phase-consumers) |
| AW-07 · 企业应用及模块授权，现有办理已接入原关系核验 | 远端 fd0565923 已交付原应用授权与模块撤销的范围前置。本批模块撤销在原删除回执之后，按原企业及原关系或节点核有效结果。 | 新授、再授仍须正式关系有无、原键、服务端条件提交与回读合同。验证目标企业独立会话中本人实际获得或失去节点与数据许可。 [模块关系合同缺口](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-02.md#aw07-module-authority-active-projection-20261130) |
| AW-03 · 第 02、03 包企业默认项目归属，主键与状态工程已验 | 5914 的 tenantEnterprise 按认证企业主键查询。设置、清除、原行回读及登录消费均沿该企业，登录的实际项目切换再核本次正式目录状态。2026-12-07 领码科技冷登录按认证企业主键读取唯一原行，当前未设置默认项目，进入应用目录。参考服务的共享租户开通分支创建默认应用的使用授权，登录落点仍以原企业配置为准。 | 按获准企业配置维护目标验证设置、清除的正式回执及原企业行回读，再独立冷登录验证正式项目和个人菜单。 [原主键改前证据](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-01.md#aw03-enterprise-default-identity-20261130) |
| 1 · AW-03 场景定义保存，工程定版已推送 | 两路历史、蓝图工具栏、AI 内联均以原批次逐项核对确认行数。原回执未知只核验，后到草稿保持待存。 | 以具有正式设计权的样本复验历史读取、正式提交回执、按原键独立重开及下游使用。 [本批实施](https://github.com/LMSpark/spark-view-vue/blob/eee6bd5de4faf17bbc122b2790de3fa8b65a520b/notes/plan-spark-data-save-batch-recovery.md#2026-12-06-f-场景定义原准备批次远端定版) [原回执及部分结算](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-01.md#aw03-scenario-history-original-recovery-20261130) [AI 交付反例](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-01.md#aw03-inline-scene-original-rows-20261130) |
| 2 · AW-03 应用新增主从保存，工程定版已推送 | 主记录原键回执及独立回读放行依附。默认数据库、负责人和导航根分别核原回执及独立读取，后到草稿另存。 | 目标版服务核实际新增、按正式键可读、项目可打开、首位维护人的个人许可及跨会话续办。 [原反例](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-01.md#aw03-application-late-main-edit-20261130) · [本批实施](https://github.com/LMSpark/spark-view-vue/blob/eee6bd5de4faf17bbc122b2790de3fa8b65a520b/notes/plan-responsibility-based-directory-layout.md#2026-12-06-c-应用主记录与首位负责人交付定版) |
| 3 · AW-03 维度规则与来源整组保存，已推送，待实服审定 | 首派前核原组及经声明的字段写回。同期用户改值、撤回目标及同步通知中新加的编辑均停止首派。取消零派发原批次保留草稿。 | 目标版沿原视图、键、查询范围和实际回执复验部分确认、未知及独立重开。 [本批实施](https://github.com/LMSpark/spark-view-vue/blob/eee6bd5de4faf17bbc122b2790de3fa8b65a520b/notes/plan-spark-data-save-batch-recovery.md#维度规则整组保存首派前完整性) [公共原组复验](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-01.md#aw03-required-phase-formal-writeback-20261130) [调用方裁定](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-01.md#aw03-required-phase-consumers) |
| AW-07 · 企业应用及模块授权，入口防护本地合并通过，模块新增待服务 | 当前主仓的授权弹窗拒用不可读或范围不符的关系，取消模块时复核原企业、父应用有效授权、原导航和原模块行。8 套 245 项合并烟测通过。 | 模块新增及重新授权须由平台服务提供完整关系有无、原键、并发条件提交与回读合同。恢复后分别验证新建、复用、并发决定及已开实例在撤销后实际失去访问。 [本批记录](https://github.com/LMSpark/spark-view-vue/blob/eee6bd5de4faf17bbc122b2790de3fa8b65a520b/notes/plan-responsibility-based-directory-layout.md#2026-12-05-入驻管理核对应用与模块授权原关系) [历史隔离对照](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-02.md#aw07-module-authority-active-projection-20261130) |
| AW-03 · 第 02、03 包企业默认应用归属，隔离复验通过，待确认服务合同及实施范围 | `5914` 的 `tenantEnterprise` 以正式简称筛选。现行宿主将唯一返回的行键用于登录落点和默认应用的设置、清除及回读，未核本企业来源。隔离候选核登录提供的企业键和查询可读字段。 | 认证与企业模型责任方确认登录企业键与目录行键的同源关系、缺键情形及简称等值规则，再审定服务和正式视图回归。实服核原企业、设置／清除正式回执和登录冷开。 [同一正式视图的反例与复验](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-01.md#aw03-enterprise-default-identity-20261130) |
| AW-08 · 第 20 包历史恢复的版本目录原行，工程已验，待入库和实服 | 恢复动作由当前 PageRuntime 的正式版本视图核原行与版本定位字段。同值复制行、同键重读替换后的旧行均不进入恢复。 | 根门禁和分段全仓 782 套、13,503 项通过。入库待本批明确授权。部署验收须按已获准的版本与工作文件键核实际恢复、原回执及独立重开。 [版本目录反例及回归](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-01.md#aw08-tool-version-row-proof-20261130) |
| AW-01 · 第 20 包四文件预览的查询生命周期，工程已验，待入库及实服 | 预览的自身 DataView 通知只更新工作区状态。外部定义改变仍撤销原调用，文件与投影在相同预览和执行域内可继续读。 | 按本批明确授权入库。实服对应同一版本验证工作稿预览、同实例连续读取及重开。 [本轮证据](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-02.md#aw01-preview-own-revision-20261130) |
| AW-03 · 第 20 包目录删除与创建补偿，主仓已实施，根门禁及分段回归已验 | 文件操作层只续办原删除。工作正文有暂存或原上传待核时，清理不上传或覆盖草稿。蓝图解绑前后使用同一检查，原文件删除未知按原批次核验。 | 按本批明确授权入库。实服需指定当前人、测试工具和可恢复文件，并按原键核回执、独立重开及条件删除。 [本轮证据](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-01.md#aw03-tool-file-cleanup-preserves-drafts-20261130) |
| AW-03 · 明确未应用的原草稿清理，入驻授权与默认项目已推送 | 入驻授权与默认项目调用公共单记录入口，按原批次清理并保留后来编辑。报表取消、维度规则放弃及原生文件注册已有隔离证据。 | 以现行源码复核另三类入口的原 owner、原捕获及同步事件，按完整业务阶段接入与回归。原生文件注册仍需明确用户可达的结算入口。 [第 03 包本批证据](https://github.com/LMSpark/spark-view-vue/blob/eee6bd5de4faf17bbc122b2790de3fa8b65a520b/notes/plan-enterprise-app-auth-save-receipt.md#2026-12-05-第-03-包仅清理原授权草稿) [同步事件对照](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-01.md#aw03-file-registration-cleanup-late-edit-20261130) [注册挂载证据](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-01.md#aw03-file-registration-not-applied-cleanup) |
| AW-08 · SmartBid 正文项目和递交事项读取，主仓本地已验，待部署 | Page11 按原正式查询装配正文和读取项目、修订及策划依据。Page09 与 Page11 在同一读取器检查原固定基线及本次事项读取。实际按钮、命令及后续显式重试通过。 | 在目标版本分别进入两页的正式个人入口，使用已授权的原草稿与原基线样本验证当前查询、显式重读和独立重开。 [定版烟测与服务验收](https://github.com/LMSpark/spark-view-vue/blob/eee6bd5de4faf17bbc122b2790de3fa8b65a520b/notes/plan-smart-bid-authoring-host-selection.md#2026-12-05-原项目修订和递交依据读取) |
| **AW-08 · 第 16 包原节点授权保存，已推送待实服** | 原节点证明覆盖面板显示、两条新保存入口和正式请求首次派发。原提交回执可独立核验。远端 268aca964724e7a90b1ea8cd1078e0021946dad8 已回读。 | 从获准流程的正式节点完成一次授权变更，用原记录键回读并独立重开，再验证下游实际权限。 [定版记录](https://github.com/LMSpark/spark-view-vue/blob/eee6bd5de4faf17bbc122b2790de3fa8b65a520b/notes/plan-workflow-design-row-identity.md#2026-12-06-节点授权面板和保存持续核对原节点) |
| AW-03 · 第 20 包工具及场景原快照恢复已定版推送 | 独立核原编号，不依赖后来工作稿。正常续办仍检查原整组摘要及基线。 | 服务侧验证留存、同编号冲突及真实丢回执。 [验收记录](https://github.com/LMSpark/spark-view-vue/blob/eee6bd5de4faf17bbc122b2790de3fa8b65a520b/notes/plan-page-publication-scenario-proof.md#2026-12-06-原编号快照恢复定版) |
| 独立候选 · AW-01 共享消息流与 Agent 原连接归属，待范围放行 | 平台会话、共享 SSE、通知及设计宿主按原证明接纳。原流结束时 Agent 保留可归属的启动回执，替代流同键事件不执行。工具回传等待本次握手。 | 确认会话观察、通知、共享桥接、Agent 和设计宿主范围后成组接入。远端定版时排除 AW-05 Plan v2 预检差异，再验应用壳、项目策划、页面设计、SmartBid 实服派发和原键核验。 [Agent 和 SmartBid 合版对照](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-01.md#aw01-sse-agent-original-connection-20261130) [原归属证据](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-01.md#aw01-realtime-lifetime-candidate) |
| AW-01 · 跨应用切换中的同址重进，已推送并复验 | 同址 `push`、`replace` 在切换期间重入原守卫，保留原浏览器条目。无在途提交时保留原重复语义，独立回归覆盖第三个导航意图。 | 当前定版构建从正式元数据管理和 SmartBid 入口验证菜单在途、请求域恢复及前进后退。部署站点的版本对应关系继续列在独立验收。 [本批记录](https://github.com/LMSpark/spark-view-vue/blob/eee6bd5de4faf17bbc122b2790de3fa8b65a520b/notes/plan-application-navigation-scope-recovery.md#2026-12-06-应用切换的实际浏览器复验) |

同类保存复用一套反例：首派前撤回、明确拒绝、部分确认、丢回执、确认后回读失败、晚到草稿。每次只复验变动的合同与受影响的消费者。首次失效位置相同的入口，用同一 AW 编号归并。

关系保存和级联保存已分别进入远端 `3dcb61756`、`bd3ecaf12`，生产文件和回归与各自本地提交逐文件一致。当前实际远端 `main` 为 `745971842`，在 `a18916b8e` 上普通快进了 JSON／Excel 目录回读五个文件。`a18916b8e` 已含注册续办修订、半结构化回执 ClassModel 更新、Plan v1 预检及第 18 包恢复登记原目标修订。待发布的 Plan v2 `7df78e88b` 仍在本地。

### 独立验收与外部依赖

| 状态 | 谁提供什么 | 收口条件 |
| --- | --- | --- |
| **AW-01 启动直链与应用切换恢复 · 已推送，待部署版确认及实服** | 启动 `0a02ae27a` 与浏览器历史 `736f6dcce` 均在当前远端。发布方提供获准前端地址及对应构建号或部署提交。仓内配置的网关根地址未返回 AppWorks 前端入口。 | 在定版上用领码科技 `wangtao` 冷开 D99 流程监控的伴随详情原链接，核正式导航、执行域、新实例及两项原键。再验前进后退、选择失败与授权导航读取失败、目录恢复后重试及未登录落点。 [部署核对](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-01.md#aw01-navigation-deployment-proof-20261130) [启动与运行证据](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-01.md#application-navigation-entry-ownership-20261125) |
| **AW-03 工作文件原回执 · 已推送，待实服** | 工作台业务责任方在实服写入获准后指定测试工具、工作文件及可恢复版本。远端工程提交为 `031592aff`。 | 普通保存及历史恢复以同一原文件尝试核验，确认一次写入、原批次结清，独立新实例按正式文件键重开并消费。 [工程证据](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-01.md#aw03-working-file-original-journal) |
| **AW-03 报表绑定 · 已推送，待实服** | 报表业务责任方在实服写入获准后指定测试报表及启用版本。远端工程提交为 `0e711d3fd`。 | 两表原回执均可核，新实例按报表和版本原键回读，下游实际消费。 [工程与实服出口](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-01.md#aw03-report-model-binding-readback) |
| **AW-03 数据空间原回执与工作 Plan 续办 · 已推送，待实服** | 原回执与独立续办沿 b45f8a2e1，当前原查询及所用字段复核已随 6b178eba21aceb8f5208fde1d7c1549fe275abde 交付。正式目录与四个模型的 45 个字段已只读核对。 | 用获准设计空间验证拒绝时保持原参数已确认、零文件写入，恢复后只写一次 Plan。再按同一原文件键独立重开并消费。若已派发但回执丢失，核原尝试。 [本批证据](https://github.com/LMSpark/spark-view-vue/blob/eee6bd5de4faf17bbc122b2790de3fa8b65a520b/notes/plan-spark-data-save-batch-recovery.md#2026-12-06-工作-plan-使用原查询的正式字段) |
| **第 02 包蓝图文档导出 · 待任务合同** | 文档服务方提供能跨实例核验的原请求键、提交终态及生成文件定位。应用管理和蓝图工作台共用同一接点。 | 首次提交丢回执后，两路入口均能按同一原键核验，零新增任务。已完成任务按原文件键独立下载和核对，明确未提交才允许重新发起。 [两入口反例](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-10.md#blueprint-document-original-task) |
| **D99 既有坏 Plan 精确恢复 · 待服务合同** | 元数据责任方确认异常字段身份与引用。文件服务责任方提供原文件版本来源、服务端条件替换合同及可复验的原文件恢复定位。现有文件摘要只核字节。 | 候选先过严格解析和实际装配。服务合同先验原版本过期时拒绝且当前文件不变，再对获准目标替换一次，按同一原键独立重开。 [D99 诊断与接续条件](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-02.md#d99-code-receipt-plan-metadata-reconciliation-20261125) |
| **AW-05 Plan v2 · 待发布** | 远端 `7c6192306` 已含 Plan v1 树标签预检。基于该提交形成的 v2 独立候选留在仓内隔离目录，尚未推送。定向、生产构建、根门禁和 13,400 项全量回归均通过。发布负责人仍须提供目标构建、读取端升级和新版写入启用顺序。 | 先用定版候选验显式树标签的失真配置被挡住，再升级读取端。同一授权入口分别冷开旧版和新版，布局按原键读回，重开零命令派发，再启用新版写入。 [发布条件](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-02.md#aw05-plan-view-control-roundtrip-20261128) [独立候选](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-02.md#aw05-tree-label-release-boundary) |
| **第 16 包审批、关联第 18 包流程监控 · 办理待服务** | 工作台模型与源服务责任方确认 `WFOBJ_FLOW_FORM` 逐表单行的正式唯一键和物理约束，提供同一实例含多个表单的样本，并同步修正来源和模型声明。节点授权及监控重试已入远端，监控详情有按键独立只读证据。 | 先在 D99 同一授权入口冷装配实际工作台，验证待办和办理均到达各自的首次正式读取。再分别验节点授权、办理回执、原键重开和监控消费。 [工作台失败边界](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-01.md#d99-approval-workbench-source-key-20261125) [监控工程与只读证据](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-01.md#flow-monitor-creator-retry-20261129) |
| **第 18 包数据恢复 · 待服务** | 恢复服务及正式模型责任方提供软删除源行正式业务键、执行域内唯一性证明和原业务行精确回读合同。 | 按原登记键独立核状态 0／1，再按原业务键核恢复、撤销和下游读取。正式写入另行批准。 [源与登记证据](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-01.md#aw03-data-recovery-paired-readback-20261129) [原目标约束](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-01.md#aw08-recovery-registration-target-20261130) |
| **第 14、18 包新增入口 · 四项已接，概览和日志待场景** | 渠道概览已有原场景键，数据空间方补正式模型和工作 Plan。日志节点先由蓝图及数据空间责任方绑定正式场景，服务方分别提供搜索、TraceId 链路、队列读取的个人权限与命名视图合同。 | 保留两个原 URL 和节点键。补齐来源后，通过实际登记进入各自场景，验一次原范围筛选及链路原键回读。四个已接小程序入口保留现有回归。 [六入口现状](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-03.md#d99-added-entries-current-routing) |
| **SmartBid Page08 → Page11 · 待工作场景及宿主接入** | 项目数据与服务责任方先确认阶段值和空指针语义。数据空间按范围、冻结依据、移交三组交付 8 个命名视图，任务责任方提供原签收来源，再接正式 Page08 宿主。 | Page08 按原项目回查，当前作者明确选择可读草稿，Page11 独立重开按原项目与原草稿键重新验权。 [原键回包](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-02.md#d849-page08-formal-scope-projection) [工作与发布对照](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-02.md#d849-page08-working-published-handoff) |
| **SmartBid Page11–13 · 待模型、发布及授权** | 模型责任方先落实 D3 的 `SaveReceipt`、`SubmissionAttempt` 登记或授权；数据空间与发布负责人补原请求视图及发布。授权负责人给出 Page12 当前人的入口决定。 | 同版证明正式发布入口、原请求终态、按键独立重开及下游消费。 [模型目录](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-03.md#d849-formal-model-directory-gate) [正式链路](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-01.md#d849-parent-child-acceptance-evidence-20261128) |
| **SmartBid Page14 · 原截止回读工程已入库，待入口及数据** | 授权方先确认当前人的正式节点。数据空间责任方提供 `SubmissionReconciliation@originalDeadline`，截止责任方提供同范围的渠道凭据、义务及履行证据。原办理、接收凭据和阶段结果各按现行视图合同交付。 | 同一发布版冷开后逐个触发四个正式读取按钮，核原键及零写入。缺渠道证据时只确认原截止时点和待核义务。 [原截止回读](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-03.md#smartbid-page14-deadline-read-20261127) [四项验收](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-01.md#d849-parent-child-acceptance-evidence-20261128) |
| **SmartBid Page15 · 原结果读取已入库，待原请求交接、模型及发布** | Page15 宿主与动作 43/44 责任方明确已授权的原请求来源，以及回执丢失后如何交接原项目、原请求键、原摘要和适用的检查键或问题键及预期版本。模型责任方落实 `CheckFinding` 正式主键与个人授权，数据空间和发布责任方给两个正式节点各自发布版装配 `originalFindingRegistration` 和 `originalRecheckResult`，提供原登记、原复验授权样本各一条。 | 从原尝试独立进入两个正式节点并回读同笔结果，核查询身份、精确原键及零重发。普通菜单保持可开，错项目、错摘要或字段无权拒绝，完整空结果保持未知。 [原结果回查](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-01.md#aw05-page15-original-results) [本轮入口对照](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-01.md#aw05-page15-recovery-entry-context-20261130) |
| **SmartBid Page19 · 当前指针筛选归属已修订，实服待模型及回执** | 领码科技复核 D849 正式发布 READY，当前主场景已装配九个模型。仍缺 ConfigChannel@currentChannel、ConfigVersion@originalVersion、ConfigurationRelease@originalRelease 三个授权绑定。服务方补精确查询零行与拒绝访问的区别、条件提交和原请求回执。 | 当前按钮隔离验证启用、停用、精确空结果及附加条件零派发。模型和发布补齐后，用当前人独立重开，核正式决定、条件提交、原回执和下游选版。 [实际按钮和实服复核](../artifacts/.responsibility-layout-implementation/f-smart-bid-current-channel-proof-release/stage-log.md) |
| **五层治理 · 待部署、服务** | 部署方给出平台应用清单、领码稳定租户键和逐应用委派证据；平台服务方补个人无应用入口、原申请条件提交、可授权的拒绝原因归属及共享撤销合同。 | 按应用回读委派；申请方与审核方按同一正式键独立重开，逐项核同笔决定、可读拒绝原因及其来源；撤销在既有实例下次访问及新实例均有效。 [治理依赖](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-02.md#governance-directory-application-auth-20261125) [拒绝原因回读](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-02.md#aw07-app-auth-rejection-reason-readback-20261130) |

### 交接索引

- [问题清单与统一改法](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-01.md#问题清单与统一改法)用 AW 编号查责任层和公共修复点，同类问题回到原编号。
- [20 个业务包验收表](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-10.md#appworks-20-package-acceptance)记录正式业务入口、验收终点和缺失条件。
- [保存批次索引](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-01.md#aw03-save-consumer-inventory)用于复用已核验的消费者、反例和证据。

首页只更新会改变排期或验收的事实。证据摘要只保留适用入口与版本、决定下一步的结果和复验触发条件。日志、夹具和原始输出留在原位置，通过证据索引追溯。

## 历史证据归档

台账原“历史依据与详细证据”及其后的全部章节已原文切出到 `notes/archive/ledger/`，按原顺序分块，章节标题、锚点和正文未改，只重写了相对链接。归档不再更新，仍可作历史证据引用，是否现行以当前源码与实服回读为准；新的批次与交接只写在本文件的看板里。

- [ledger-history-part-01.md](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-01.md)：历史依据与详细证据（454 KB）
- [ledger-history-part-02.md](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-02.md)：2026-11-26 第 17 包标准人员选择的取消和清空（455 KB）
- [ledger-history-part-03.md](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-03.md)：2026-11-25 D99 同路径系统页的主场景复核（450 KB）
- [ledger-history-part-04.md](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-04.md)：已核删除范围（453 KB）
- [ledger-history-part-05.md](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-05.md)：2026-10-26 B2 TableAndView 旧路径 Router alias（450 KB）
- [ledger-history-part-06.md](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-06.md)：2026-10-29 PageTool DataView 查询入口与命令 owner 复核（453 KB）
- [ledger-history-part-07.md](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-07.md)：2026-11-02 分类新增、按行取消与独立目录保存（450 KB）
- [ledger-history-part-08.md](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-08.md)：2026-11-05 merge输出结构正式引用检查（452 KB）
- [ledger-history-part-09.md](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-09.md)：2026-11-07 模板最终Added空值纠偏及实服补验（未提交）（477 KB）
- [ledger-history-part-10.md](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-10.md)：2026-11-14 S4 Agent 工作流整目录删除命令（CW 续）（579 KB）
- [ledger-history-part-11.md](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-11.md)：I13 流程目录新建语义接续（2026-11-17，implementing）（635 KB）
- [ledger-history-part-12.md](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-12.md)：四文件统一验收口径（80 KB）
