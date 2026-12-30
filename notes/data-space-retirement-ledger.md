# AppWorks 实施与验收台账

## 长期目标与执行授权

2026-12-12 已将 22 份旧专题计划与 3 份研读移交到[工作包承接索引](../docs/architecture/appworks-project-planning/legacy-acceptance-crosswalk.md#5-既有执行与取证资料)。旧文和原章节从固定 Git 提交读取。历史批次中关于暂留旧文件的决定由此次清理接续。N7、N8 的到期复查、未签收分项和 A–F 恢复条件均保留。

从[总目标](plan-tree/00-appworks-plan.md#持续实施目标)核对企业接入到运维移交的全部交付，覆盖治理、两类页面、正式入口和 SmartBid。实施进度与验收只在本台账登记。按[工作包矩阵](#appworks-current-work)的 20 个业务包和用户排定的工作令判断本地范围。[原 20 包验收表](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-10.md#appworks-20-package-acceptance)用于追溯。[业务追踪表](../docs/architecture/appworks-project-planning/requirements-traceability.md)的 22 个工作包还涉及范围与复核等任务，编号不能直接与本矩阵配对。[公共包逐项验收表](#appworks-package-lines-1263)只核部分工程能力。治理、工单及 SmartBid 的正式条件见[当前推进看板](#appworks-codex-handoff)。

| 执行决策 | 本轮如何处理 |
| --- | --- |
| 领取阶段 | 每轮推进一个完整业务阶段。先排平台和 SPARK Data 公共断点，再选正式合同明确、属于定案范围且能独立回归的业务阶段，最后安排已授权的实服闭环。开工前核当前分支、远端、暂存与工作树、台账、现行计划、合同、文件范围和验证基线。多个在途事项争用同一范围时，先确定唯一实施项。 |
| 节点接续 | 先按计划树查主责叶的验收项，再查叶、父节点及协作节点的实施日志和本台账原批证据。记录原批、尚缺的验收项及本次触发依据。已验且输入未变的直接复用。只缺外部证据的保留责任方和恢复条件。有新失败、影响该项的变更、新合同或明确未实施的本地工作才开批。编号只排序具备条件的工作，不能用上一批末尾的接续建议替代核对。 |
| 同类缺陷 | 按首次失效点用同一组反例盘点正式消费者，在责任层成组修复。保存归属、实际派发、原回执与按键回读沿 SPARK Data DataTable → DataView owner。各宿主消费该结果并呈现自己的业务状态。只读调查可以并行，共享文件由一人修改，高能力模型用于跨包、服务合同及复杂归因。 |
| 授权与止损 | 按根规约第 12 节「有界推进」执行：每批对应一个用户排定的工作令，写明来源条目、可改范围、退出条件和预算，达到退出条件或预算即结束本令并汇报。用户一次排定多个工作令时，按序接续其中已就绪的事项。未排定的不开工，已耗尽预算的不得改名续批。改后立即从实际入口烟测，失败当批定位、修复、复测。每批跑定向及受影响消费者测试，全量只在工作令出口对定版候选运行一次。剩余事项只依赖服务合同、实服样本或授权时，登记责任方、缺失项、受影响操作和恢复条件后停止，不到工作包矩阵外找本地工作。提交与推送以用户明确授权为限。只交本批已验改动，三端按完整引用各自回读。正式验证使用获准人员及对应企业、应用和版本，凭据不写入目标、台账或证据。当前实服限获准只读查证。实际写入、部署和正式签收须另核授权，不能从工作令、测试账号或历史结果推定。 |
| 工作边界 | 只在主仓工作，保护共享工作树，只清理本批可重建的具名临时文件和批准的淘汰实现。不使用额外 worktree、破坏性 Git 清理或 Chrome。不改、编译、启动或部署 Java，不开 Node 服务。测试、核验和构建仅使用执行完即退出的无监听方式。凭据只经安全临时注入。 |
| 工程与业务出口 | 工程验收以定版源码、正式消费者、变更指纹和适用门禁为准。优先复用仍对应当前版本、范围与输入的证据。业务验收逐项核当前人和执行域、实际派发、正式分项回执、原键精确回读、独立重开与下游消费，同时验证部分成功、未知结果零重发和恢复。所有适用项取得业务证据且关键旁路、合同缺口与重复派发风险收口后，才完成整体目标。 |
<a id="appworks-current-work"></a>
## 工作包矩阵（G2 本地范围已确认）

矩阵每个工作包只保留当前结论与下一项取证条件。按正式入口、源码与接收方验证策划，发现反例在原行修订。工作令和验收证据按原编号定位，交付状态以当前版本为准。

| 包 | 当前本地排期及判定 | 阶段剩余输入与责任 |
| --- | --- | --- |
| 01 宿主与系统入口 | 原生页隔离子调用。按本人菜单、应用和原节点核直达、分组与新窗口。配置页装配前再核发布，调用失效不收迟回。 | A、D。发布方给部署地址、构建号和授权直链。企业责任方给非空默认项目及普通成员冷登录样本。 |
| 02 应用、菜单与蓝图 | 默认库和关联库按原键选取。应用壳核本人子功能。导航与宿主可逐行撤回无效改选。[项目模型包](#appworks-planning-1360)对指定选区只接受原键和文字。按获准节点区分内容与位置，允许模块改字、插入子页和单独排序。混合批独立查原值，冲突不写，失联只核原批。个人 DOCX 可按原件键复核。 | A、C、D、F。服务方补企业域负责人来源、引用键、正式附件及 Agent 接纳合同，以及文档原任务和产物。 同一版本交错提交须核保存方裁决。 |
| 03 企业与应用申请 | 申请、我的申请、审核和入驻授权在派发前复核登录与原查询。重登和同键重查后不沿用原权限，失联可核原批。 | B、D、E。服务方补初始化终态、跨企业同一请求键和条件审核。部署方补初始委派逐应用回读。 |
| 04 数据空间设计 | 明确选表后按字段和已有登记预览。装配核资源、场景、模型版本与有效主键，换域后拒收迟回。同模型树视图保留配置，整表解绑后复核发布范围。 | F。服务方补固定版来源、字段变更条件和正式发布后下游消费。 |
| 05 数据库与表视图 | 按库与名称读登记，选字段后再核原物理表。跨页核原关系，失效不回填。表和视图按原键恢复，重开不重复登记。复制和同步有调用方，扩展交互待定。[元数据同步](plan-tree/03-04-06-02-service-evidence.md#验收标准)在宿主以 POST 执行，兼容 GET 同样写入。两种方法已分别静态登记，不作实服只读探测。 | F。数据库服务方补跨页稳定键、DDL 及同步分项回执，先按原物理对象读回。 |
| 06 字典 | 按所属应用、类型和条目键区分删除、受限、未查到和异常。写前查占用与原值，写后分别核八项选值，缺项不重挂，部分拒读仍查其余来源。整删未开放。 | F。字典服务方补完整引用和条件删除，验定义、条目及被引用反馈。 |
| 07 维度设计 | 定义、来源和规则按原绑定复核版本、有效期、父链与循环。启用和重开核原事件与结果。保留映射，归属和跨期取版最后研究。 | F。维度服务方补归属、并发版本、启用及生产投影。 |
| 08 编码 | 目录按原调用嵌入或弹出设计器。Excel 与工作流按本人既有分配回写，冲突或失联不重领。移除号段前反查流水和业务占用，整方案删除待核完整引用。 | F。编码服务方补当前人可读的已存规则、持久依赖以及正式领码回执。 |
| 09 逻辑视图 | 目录提示现有视图重命名限制。整删及其他发布类型待核。 | F。服务方补 `SaveView` 原请求终态、支持的发布类型、持久引用及条件删除。 |
| 10 数据工作流 | 初版停用，按原键领号并恢复。按业务主键发起，迟到只查原次。原行事件可与起始执行、实例或后继执行联查。历史查证只读当时记录。改版前后核在途。运行版本、人工任务和停发裁决待证。 | F。按部署样本验应用规则和本人原分配，核整流引用、触发执行及 merge 的终态。 |
| 11 JSON 与文件 | 按原会话复查文件和处理版本。工具与场景可核版本及长目录分配。整删须分别核下游引用、文件和定义回执。 | F。服务方补持久引用、原数字登记键及企业域文件范围。 |
| 12 Excel 导入 | 已保存方案和即时配置区分受理、明确失败、回包未知。严格转换报错可按原件核对无过滤的唯一明细流。原凭据独立重开核文件、可见分表及授权目标。冲突停交，不重发。 | F。日志键已核。按源行取得转换结果、目标、失败原因和可续办范围，核整方案引用、规则版本及条件更新。 |
| 13 PDF 专题 | 按原请求和任务查上传件、ZIP 成员、页内问题及规则位置。重开核报告与原件，同号换件不确认。 | F。服务方补缺历史清单时的原件对应、报告版本以及规则删除条件。 |
| 14 外部服务 API | 可导入、编辑并显式保存。已有命令及小程序入口仍按原授权范围执行。 | A、F。服务和数据空间责任方提供概览正式模型、Plan 及动作授权。 |
| 15 报表 | 按获准业务行、模板版本、主表和可达明细出件。凭出件号与摘要独立复取并复查入口许可。目录不授予使用权。 | F。报表负责人给 ReportHost 版本、原授权预览及模板导出合同。须有完整范围、原任务与不可变产物及撤权回读。 |
| 16 业务审批流程 | 六个写动作核受理回包。收发双方按原步骤、分支、实际执行人和后继分别核汇合、退回和撤回。执行人不可见时不确认无人结束。流程设计字段可独立重开。 | F。审批服务方补正式表单候选、关联约束、`WFOBJ_FLOW_FORM` 唯一键及流程目录原请求终态。仍需原申请、生效决定及后继接收的正式关联。 |
| 17 组织、岗位与用户 | 原入口支持机构树、含下级和未分配查询。 | C、E。企业与服务方确认唯一主数据项目、任职正式键／防重及共享与撤销。 |
| 18 系统运维 | 运行图按节点及连线筛选作废步骤。BUG 写回和缓存核验分别按原目标及回执复验。 | F。资源责任方补软删除业务键、日志模型、缓存可恢复样本及发布版。 |
| 19 治理与授权裁决 | 脱敏维护已有正式页面。引用保护的完整范围及服务端裁决待核。 | B、E。部署方补委派证据，服务方补当前人入口、完整引用和撤销合同。 |
| 20 工作台与四文件 | [工作台](#appworks-planning-1360)按原键多选，局部生成名称或说明，逐项采纳、修订或拒绝，只交接获准节点。原值冲突不登记待核，回执丢失按原工具组查证。原件按本人和会话隔离，预览不能派发正式文件动作。四文件按原场景和已验发布版本装配。 | A、F。发布方补非标书正式发布样本、留存版本与条件提交、Plan v2 读取端版本。 Agent 首稿与整目录删除的正式条件、原命令及独立宿主消费分别待核。 [AT-17 Agent 取证](formal-acceptance-recovery.md#一有材料的分项先验) |

### G2 本地工作令队列

<!-- iteration:ledger -->
<a id="appworks-iteration"></a>

#### 2026-12-30 · 00 持续运行基础设施

[总计划及本令](plan-tree/00-appworks-plan.md#iteration-order) · 仅负责独立执行、互斥、恢复、运行健康与验收。接收方为主仓工作令执行者及交付复核人。以原工作包矩阵和 G2 为准，不增加业务工作包。完成两轮独立只读取证后，本令还须按当前脚本、计划树、提交树及三端回读校验，方可启用实施。下一步是首次全项目对账，不能按已接通包数推算整体完成率。

**接管与交付**　原会话已按授权在第 1362 批后暂停。主仓 main 初始为 113e5a7235ba0a0e658de41c69b780d5323a6b66，三端一致。原 44 份差异按原字节摘要逐项复核，用户另行授权纳入并单独交付。复核同步写入使用 POST，兼容 GET 仍有写入副作用，未请求实服。核准 79 个类型化条目，静态登记 626 条、消费表达式 266 条。修正流程说明误作实现证据和重复历史回读行号，独立候选静态核对 9,994 处链接和锚点。单独提交 d35ff0dc18611bd6b0b3ea87d70a0fc204358364，三个正式引用均由 git ls-remote 独立回读一致。持续运行代码与目标正文未混入该提交。

**可复核的验收记录**　时间按本机东八区。控制器与测试在 `tools/appworks-iteration/`，运行原件在本机忽略目录 `artifacts/appworks-iteration/`。测试只在临时状态副本中制造故障，不操作真实业务及远端。

| 项次 | 执行与结果 | 证据范围及恢复条件 |
| --- | --- | --- |
| 1 | Windows 任务初查 195 项未见本项目入口，两项旧云端任务暂停，无本地重复调度。安装后核对唯一任务 SPARK-AppWorks-Continuous-Delivery | 单一任务，登录后一分钟、每 15 分钟及错过补执行，调试用单次定时已过期。IgnoreNew，最低权限，限当前用户已登录，单次保护上限 48 小时 |
| 2、3、14 | 17:11:20 至 17:12:11，第 12 代 94ac53fe0f7b427688839cc2e32adfee 读到原业务行与流程事件联合核对。17:13:36 至 17:14:44，第 13 代 2216dafb6f1341dd893b5274f35f93c2 读回前次标识并核对停发和在途并发另验 | 两次 Windows 自动触发各一实例，独立 CLI 实际读命令成功数分别为 3 和 2，第二轮另有一次辅助命令未找到。目标、主仓、随机校验值、交接顺序和不同取证原文均吻合，CLI 与任务退出均为 0。无人工代跑、无业务写入、无常规通知。详见 state.json 内 proofs 和 events.jsonl |
| 4 至 8 | 6 进程同抢，1 个持权，5 个退出。62 秒进程跨续租点，另验模拟越过原租期，持有者存活不接管。异常退出后 Windows 作业关闭子进程，后继接续检查点 | 过期或代次变更的持有者不可更新或推送。损坏主快照回退校验过的恢复副本，双损坏拒绝重置 |
| 9、10 | 验证暂存中断和已提交候选的父提交及树、模拟部分推送后只补缺端、全部一致不再发送。复用同输入有效测试结果，未收集不能通过 | 旧进程存活时不重开验证。遇工作区或索引归属不明保留现场。无有效完成记录才补验 |
| 11 至 13 | 网络退避依次 15、30、60 分钟，最长 6 小时。额度以服务返回为先。核暂停、停止、显式恢复、外部输入未变安静退出、有变化恢复及独立工作优先 | 16:54 网络失败后中间定时未启动模型。旧 CLI 模型无权、后台 shell 不可用、见证文本不符和 17:10:05 入口缩进失败均未计入成功。按实际可用目录、已安装运行时及原文匹配纠正。通知本机去重，通知显示受系统设置影响 |
| 15 | 核 Windows 任务定义、当前登录用户、补执行及实际启动，不使用 SYSTEM | 采用用户登录触发。未强制重启、注销、断电或睡眠，真实重启、重新登录、断电及唤醒恢复待实测。未开启睡眠唤醒 |

**运行与处置**　在主仓用 `python -B -X utf8 tools/appworks-iteration/run.py health` 查看调度、持权、代次、工作令、心跳、证据、失败及三端。末参数可换为 `status`、`pause`、`stop`、`resume`。暂停在下一安全边界阻止继续派发，停止会在检查点终止本任务拥有的子进程。手动恢复只解除人工限制，仍须满足原重试、合同与现场条件。不要直接删除锁或状态，不另建调度。真实业务结果未知只核原次。工程运行记录不代表部署、正式服务验证、业务验收或运维签收。

**工程核验**　改前 pnpm run typecheck 退出 0。按同一工程输入复用 pnpm run verify 退出 0，模型扫描 2 条警告、1 条提示。pnpm run verify:lowcode-contracts 和定向 vitest run 五文件 184 项通过。原会话 pnpm run test:run 的 959 文件 21,938 项通过，本次后续增量仅 Markdown 及独立 Python、PowerShell 与输出结构，未改动根测试输入，不重跑根全量。python -B -X utf8 tools/appworks-iteration/test_recovery.py -v 实跑 22 项，64.936 秒，退出 0。脚本版本、时间与输出摘要保留于 controller-tests.json，原工程验证摘要见 infrastructure-verify.json。文档和计划树按定版再次核查。未执行产品构建、部署或实服写入。

**写入范围复验**　17:18:33 进入首次对账，CLI 进程退出 0，但文件命令成功数为 0，控制器拒收，未改业务与台账。Windows 受限沙箱未能为主仓根目录准备写入范围。改为仅从当前用户可用的 notes 开始，实测沙箱内读原仓 HEAD 与 AGENTS.md，随机独占临时文件写入并读回同一字节，关闭后确认已清除。对账、复核仅允许维护 notes，工程实施先以只读方式核最小业务目录，限制目录类型并核实际差异。禁止提权或手工修改安全设置。改前类型检查通过。首次复验入口误以在途空提交为上次结果，已改查独立交付记录，未运行时未计通过。定向恢复及目录边界共 23 项通过。重启原对账令前须先核无已写成果和修正提交三端一致。此次修正未改动根工程和 Vitest 输入，复用原工程门禁。
<!-- /iteration:ledger -->

<a id="appworks-process-1362"></a>

#### 第 1362 批 · 2026-12-30 原业务行与流程事件联合核对

**工作令**　main 改前 7b4042f7facf75da7e037796bbb24436276413cb，主仓干净，类型检查通过。工作包 10 的 [02、03](plan-tree/03-07-06-02-process-instance.md#验收标准)合并一批。目标是从有权业务行上的实例或后继引用核对当前事件，拒绝错次与中途变化，交给步骤视图。历史查证保留独立语义。维度最后研究。

**策划复核**　《后端全景》接口目录 88、198–200、301–302。只读参考仓 e1eccc1b56c225212481ba276302d5e6b288e883，WorkflowController 38–47、WorkflowServiceImpl 116–148、173–253、819–877。同步接口返回起点结果，不能当成实例号。多次事件可同文，当前值与历史输入也可不同。已有正式引用时应按引用查同一定义的唯一起点，再核原行物理主键、事件列和成功输出顺序。共享参数可能出现在多个节点，不能据此判定具体连线。

**调用与恢复**　[宿主装配](../src/main.ts#L340) → [发布命令](../src/platform-adapters/resources/shared/business-file-host.ts#L146) → [原行与字段](../src/platform-adapters/resources/structured-config/workflow-definition/business-run.ts#L276) → [实例](../src/platform-adapters/resources/structured-config/workflow-definition/instance.ts#L169)与[后继](../src/platform-adapters/resources/structured-config/workflow-definition/instance.ts#L208) → [事件](../packages/spark-process/src/instance.ts#L245)和[交付摘要](../packages/spark-process/src/instance.ts#L370)。business.verifyWorkflow 用 event-instance 或 event-step 同查当前事件，后者只交当前引用的执行。实例字段和执行字段互斥。历史独立读取，结果状态不可混传。发布入口、执行域、行或字段权限失效即停止。查询不触发运行、补写、重放或回退历史。

**本地验收**　[业务按钮](../tests/runtime/page/structured-config/catalog/formal-topic-pages.test.ts#L319)以同一行业务键、两次事件和另外 21 条同文记录验证定向读取。步骤视图收到指定实例或单个后继，不含业务正文、事件值和失败原文。[同键同状态反例](../tests/runtime/page/structured-config/catalog/workflow-event-review.fixture.ts#L36)在两次单条查询之间改换步骤输出，两次实例明细相同仍须拒收。另验换次、换挂、重名起点和撤权。[类型用例](../tests/scripts/public-definition-imports.test.ts#L208)约束漏传和混传。定向 45 项、spark-process 21 项、跨层配对 15 项与 218 项通过。重新生成 ClassModel 并核对 2,015 个分片索引、输入与回包声明。完整 verify 通过。共享主仓根全量 959 个文件、21,938 项通过，用时 49 分 37 秒，包含并行任务新增的元数据接口用例。各范围重叠，未相加。

**现场边界**　使用本地页面及服务夹具。未写实服，未改 Java，未启动 Node 服务。应用维护方需确认正式发布动作及原行引用，授权接收人以原业务键在独立会话回读。服务与流程负责人需提供同次触发受理、实际定义版本、连线裁决、任务与签收键。核对原任务及业务消费后再验 02、03。04 的停发和在途并发另验。66 项中 53 项本地接通，13 项部分接通。

**滚动清理**　合并流程节点的重复说明，原用例转入同目录 workflow-event-review.fixture.ts 复用。修编前可按上列主仓提交恢复 notes/plan-tree/03-07-06-02-process-instance.md、notes/data-space-retirement-ledger.md、tests/runtime/page/structured-config/catalog/formal-topic-pages.test.ts。Git 均为 LF，工作区后两份沿用 CRLF。保留并行修改，不另存版本。

<a id="appworks-excel-1361"></a>

#### 第 1361 批 · 2026-12-30 正式导入失败与原件复核

**工作令**　main 基线 <code>3320b70f35aa71222c6009a4a5d190bac755e47c</code>，改前主仓干净，类型检查通过。工作包 12 一个本地合并批。[03-07-05-02](plan-tree/03-07-05-02-batch-results.md#验收标准)的 02、04 共用同一命令。目标是纠正失败回包丢失，串起公共包、正式导入、本人同意后的原件复核与禁止重发。包内和调用方分别验证，按同一候选合并验收。维度最后研究。

**策划复核**　《后端全景》接口目录 275–276 与 SheetDataController 57–70、144–164 对应。即时配置返回异常消息，已保存方案经 ExceptionMessages 49–65 包装根因。AjaxResult 102–107 把失败置于业务信封。[原命令](../src/platform-adapters/resources/semi-structured/excel-import/import-command.ts#L33)保留数字状态、类型和结果的区别。严格转换可能早于日志生成，不能把“所有失败都先查到日志”和“明细序号就是工作表行号”当作前提。SheetDataServiceImpl 257–289、788–814、1175–1182 先按条件筛选再转换，ExcelTransformPipeline 45–104、486–493 使用输入序号。按名称推断规则键或从报错推断事务回滚均无依据。

**调用与接收**　[发布页宿主](../src/main.ts#L340)装配[业务命令](../src/platform-adapters/resources/shared/business-file-host.ts#L220)，须由已授权页面显式声明。本人原应用及选行经正式 DataView、方案、运行输入与文件复核后只派发一次。[公共回包](../packages/spark-batch/src/excel-import/import-reply.ts#L16)区分受理与明确失败，失联及矛盾信封保留未知。[编辑器](../src/views/features/data-platform/semi-structured/excel-import/ui/excel-import-editor-page.vue#L234)不回显原始异常。[业务页](../src/platform-adapters/resources/semi-structured/excel-import/business-import.ts#L201)发现报错与原上传登记冲突即停止交接。本人确认后复用目录 262、266 的版式预览与网格读取，只读复核同一原件。单根无过滤且明细顺序可证时，[逐格查证](../packages/spark-batch/src/excel-import/import-reply.ts#L66)可把第 2 条定位至第 7 行。换配置不报坐标，切域或撤权不交付。原凭据仍可供独立重开，错误不触发再次导入。

**边界与清理**　15 包 66 项仍为 53 本地接通、13 部分接通、0 缺交付。文件日志键及目标外键可核，首条转换错误无法说明全部源行的裁决。按原操作逐行核拆并、换键、确认写入、失败、未执行与可续办范围后才签收。证据来自源码和本地夹具，本批未请求实服、未改 Java、未开 Node 服务。计划页滚动合并重复说明，既有历史验收保留在原台账。按origin/main、gitlab/1031、github/master同一基线及仓内原路径可取回 <code>notes/plan-tree/03-07-05-02-batch-results.md</code> 和 <code>notes/data-space-retirement-ledger.md</code>，已核 Git 原文均为 LF，工作区计划页保留 LF，台账保留 CRLF。仅主工作树。

**验收记录**　定向 111 项，spark-batch 63 项，跨层配对 23 项和 77 项通过。重新生成 ClassModel，核对 2,015 个分片索引及回包结构。完整 verify 通过。根全量 959 个文件、21,923 项通过，耗时 54 分 38 秒。统计范围重叠，未相加。 批量包类型检查与 lint 通过。首次 verify 在消费端索引过期处中止，正式生成器仅将两个调用调至 66、71 行。后端定义未变，重验 625 个端点、266 处消费引用。根全量覆盖新索引读取测试。合并门禁保留 2 条模型警告和 92 条页面复核提示，未命中本批文件。生成器报告 51 处既有语义缺口，新增回包分片未列入。测试期间抽查 3 个 Vitest 进程，TCP 监听为 0。

<a id="appworks-planning-1360"></a>

#### 第 1360 批 · 2026-12-30 蓝图指定节点重新生成与逐项采纳

**工作令**　main 基线 <code>dbed59d905569a970a241738ca9ead5bd148f41f</code>，改前主仓干净，类型检查通过。G2 工作包 02、20 一个合并批。按[总目标](plan-tree/00-appworks-plan.md#公共包剩余功能的实施与验收顺序)核 [03-02-03-02-02](plan-tree/03-02-03-02-ai-candidates.md#03-02-03-02-02)、06、10 和[采纳交接](plan-tree/03-02-04-02-design-adoption.md#03-02-04-02-05)。限项目模型包、AI 包、工作台策划、测试与原记录。验收以一次提交、拒绝项和选区外人工内容不被覆盖、重开只交接获准键为准。

**策划复核**　[功能需求](../docs/architecture/appworks-project-planning/appworks-platform-functional-requirements.md#L293)要求按指定范围重新生成。[A-08](../docs/architecture/appworks-project-planning/project-governance-regression.md#a-08)落到本次工作台的明确选区。脚本只读范围和整树替换各自都不能满足。工作台可按节点键多选并重新生成名称或说明，含空说明节点。父级入选不含子级，未选与拒绝项保留人工内容。运行时按需取得每个属性的本次投影，直接读取整树仍被拒绝。[节点选择](../src/views/features/application/application-function-management/ui/blueprint-planning/ProjectPlanningDocumentImportDialog.vue#L45)、[原窗口](../src/views/features/application/application-function-management/ui/blueprint-state/dev-state-ai-workflows.ts#L748)、[固定选区](../src/services/project-planning/project-planning-ai-runner.ts#L511)、[局部提案](../src/services/project-planning/project-planning-agent-workflow-binding.ts#L576)、[文字差异](../packages/spark-project-model/src/io/blueprint-adoption.ts#L160)、[按需读取](../packages/spark-ai/src/agent/native-runtime/native-script-sandbox.ts#L84)。

**验收链**　当前工作区按应用、原节点键、父级和材料复核所选节点，换版要求重开。局部提案由项目模型包按原树计算，沿原视图核实际获准行和字段。夹具在同名三节点中选两项，人工修订一项、拒绝一项，按原键一次保存。新 DataView 重开读到修订稿、被拒原稿和未选行在刷新前的最新人工说明，页面只认领第一项。空选区、选区过期、越界、整树提交和取消均无保存。[未选子树](../packages/spark-project-model/src/tests/io/blueprint-adoption.test.ts#L141)、[同名多选](../tests/app/features/application/application-function-management/application-function-page-entry.ai-and-prototype.test.ts#L144)、[空说明与重开](../tests/app/dev/dev-state-project-planning.test.ts#L253)、[脚本指令](../tests/app/services/project-planning/grouped-planning-contract.test.ts#L856)、[采纳和独立重开](../tests/app/services/project-planning-ai-runner.test.ts#L1007)、[脚本按需读取](../packages/spark-ai/src/tests/script-runtime/native-script-sandbox.test.ts#L6)。

**服务边界**　按当前《后端全景》85、88 行和参考源码核实，节点文字修改沿原视图按主键提交 Changed。需求修订与附件的正式绑定、同版本并发裁决和跨会话原批回执仍需各自的服务证据。维度最后研究。 参考仓 e1eccc1b56c2 的 BasicFunServiceImpl 1139–1163 行按键处理修改。实服验收仍需按原需求键及修订核原件和处理版本，用两个同版请求核保存方裁决，按原工具组和回执重开，未决不重发。66 项中 53 项本地、13 项部分、0 项缺交付。未改 Java，未启动 Node 服务，未写实服。

**验证与清理**　改前类型检查、项目模型包和 AI 包的类型检查与 lint 通过。两包分别通过 505、440 项。跨层配对分别为 17 与 151 项、3 与 151 项，工作台联测 670 项，原生脚本 13 项，离线策划 249 项，模型一致性 340 项，各组有重叠。TypeScript 5 个合法调用通过，15 个漏传、错传或误用回包的调用均编译报错。重新生成 2,014 份 ClassModel 分片，核验参数和返回类型，51 处语义缺口均在改动之外。实际清单执行 1 个合法脚本，5 个错误输入均在调用前被拒。宿主脚本仅能读所选节点，越界未送审，合法提案进入审查一次，取消后原稿不变。`pnpm run verify` 通过，2 条模型告警和 92 条页面待审提示均在改动之外。`pnpm run test:run --maxWorkers=2 --silent=true --reporter=verbose` 退出 0，959 文件 21,910 项全部通过，用时 2,724.53 秒。抽查 3 个测试进程 TCP 监听数为零。 计划树 03-02、03-02-03、03-02-04 已合并为现行验收条件。正文整理前经三端回读和 git show 核实，恢复点为上述 main 基线，原路径为 notes/plan-tree/ 下的 03-02-requirements.md、03-02-03-ai-kernel.md 和 03-02-04-design-workbench.md，均为 LF。工作台选区和待核操作复用测试夹具，现行指令和核查页不叠加旧版。

<a id="appworks-planning-1359"></a>

#### 第 1359 批 · 2026-12-30 策划修改已有模块、插入与独立排序

**工作令**　主仓 main 改前干净，基线 <code>dd33d931651a106f11783fbc125b51ebffa497bb</code>。G2 工作包 02、20。按[总目标](plan-tree/00-appworks-plan.md#实施时验证策划)接续[核交付授权](plan-tree/03-02-03-02-ai-candidates.md#03-02-03-02-06)和[确认采用](plan-tree/03-02-04-02-design-adoption.md#03-02-04-02-05)。限一个本地合并批。项目模型包、原视图、策划工作流、回归与现行计划。按原行核一次提交、接收范围和独立重开，禁止越权、串单或重放。

**策划复核**　[T-11](../docs/architecture/appworks-project-planning/requirements-traceability.md#t-11)以实际获准变更为准。旧实现拒绝有下级的模块改说明、非末尾插入和无重挂的排序。新增 16 个用例在旧实现中有 15 个未通过，另一个已能拒绝未提供正式排序变化的换序。排序值 20 改为 5 越过 10 时，值为 10 的原行不得因视图下标变化而额外写入。新父节点还没有本人的原行新增权，不得携子同批创建。非叶重挂及删除继续拒绝。

**本地证据**　同一批可改已有模块和页面的名称、说明，也可向已有父级按正式顺序插入叶节点。新增和修改各自核权，混合批在子项准备后按原键独立核对修改前的值和父键。位置批次支持单独排序或移动原有叶节点，未改排序值的相邻行不写入。只按本次批准的键回读并交给页面。新实例复核模块、子页和顺序。拒读写、无父行新增权、原值变化或子页换父均不能提交整批，保留已发生的其他编辑。[批次合同](../packages/spark-project-model/src/io/blueprint-adoption.ts#L323)、[相邻行不改写](../packages/spark-project-model/src/tests/io/blueprint-adoption.test.ts#L85)、[策划派发](../src/services/project-planning/project-planning-agent-workflow-binding.ts#L482)、[独立原值](../src/platform-adapters/project/blueprint-workspace/blueprint-workspace-save.ts#L164)、[混合复核](../src/platform-adapters/project/blueprint-workspace/blueprint-workspace-child-batch.ts#L234)、[排序列类型](../src/platform-adapters/project/blueprint-workspace/blueprint-leaf-move.ts#L240)、[重开与冲突](../tests/app/services/project-planning/grouped-planning-contract.test.ts#L79)、[来源范围](../tests/app/services/project-planning-ai-runner.test.ts#L1078)。

**反例复核**　混合批可以进入准备阶段，随后因原值变化退出。旧逻辑此时仍登记了未发出的请求。现由[项目模型包](../packages/spark-project-model/src/io/blueprint-save-receipt.ts#L97)核原视图和整批键，[运行器](../src/services/project-planning/project-planning-ai-runner.ts#L326)复核会话后在保存前登记一次。[错批与失效](../packages/spark-project-model/src/tests/io/blueprint-batch-readback.test.ts#L134)不保存，[原值冲突](../tests/app/services/project-planning-ai-runner.test.ts#L954)不登记，派发后回执丢失仍可查原批。

**合同边界**　只读核对《后端全景》85、88 行和参考仓 e1eccc1b56c2。BasicFunController 141–162 行声明接口，BasicFunServiceImpl 1139–1163 行分别收集 Added 和 Changed，修改按主键核目标。新增动作与既有节点修改各查本次权限。派发前重读只能发现已可见的冲突。保存方仍需提供同版本交错提交的条件裁决、原批回执及独立回读，不能由前端复查证明互斥。66 项中 53 项本地、13 项部分接通，0 项缺交付。未写实服、未改 Java、未开 Node 服务，维度后置。

**验证与清理**　改前类型检查、项目模型包类型与 lint 通过，包内 498 项，批次采纳跨层 10 与 82 项，恢复登记跨层 29 与 144 项，宿主与公共包联测 547 项，离线策划 241 项，模型一致性 333 项，各组有重叠。TypeScript 10 个合法调用通过、30 个误用编译失败。重新生成 2,014 份 ClassModel 分片，核对内容、位置和保存前登记的类型及消费者，51 处语义缺口均在改动之外。`pnpm run verify` 通过，2 条模型告警和 92 条页面待审提示均在改动之外。首次全量 21,888 项通过，数据空间设计页 1 项超过 15 秒，原文件单进程 17 项通过，该例耗时 3.465 秒。修正恢复登记后，定版 `pnpm run test:run --maxWorkers=2 --silent=true --reporter=verbose` 退出 0，959 文件 21,893 项全部通过。该设计页用例用时 2.233 秒。守卫 2 项、场景 7 项及组件加载 6 项均在根全量内。未放宽超时，抽查测试进程 TCP 监听为零。 已移除仅叶更新、末尾追加和排序需伴随重挂的重复分支，淘汰对应的旧断言。总目标、候选和采用节点按验收对象修编，20 行工作包只列当前结论和责任。保留 93 份计划和 263 个末级编号，核对 7,601 处本地引用。主仓仅一棵工作树，交付后清理可重建的检查日志。

<a id="appworks-ai-1358"></a>

#### 第 1358 批 · 2026-12-30 蓝图逐项采纳和修订复核

**工作令**　main 基线 <code>9c20609cce8dd93b06ccf93515420927d01426de</code>。从[总目标](plan-tree/00-appworks-plan.md#公共包剩余功能的实施与验收顺序)进入工作包 02、20 的[固定人工决定](plan-tree/03-02-03-02-ai-candidates.md#03-02-03-02-02)与[工作台 05](plan-tree/03-02-04-02-design-adoption.md#03-02-04-02-05)。限一批本地合并，项目模型包、原 DataView 入口、工作台、测试与既有记录。退出条件是按原键独立采纳、修订复核、拒绝零写入及重开交接。维度后置。

**验证策划**　[T-11](../docs/architecture/appworks-project-planning/requirements-traceability.md#t-11)及[审查与完善](../docs/architecture/appworks-project-planning/appworks-platform-functional-requirements.md#L236)要求人能分项决定。原逻辑对照 6 例失败 4 例。缺少审查回调的领域入口能直接写入夹具。只接受第二个新增时，过滤原命令仍留下错误的同级位置。另发现原菜单未展示时，整行投影会把无关排序差异误判为更新过期。改从当前可见原行装配，只应用已审名称与说明，仍逐字段核读写和原值。

**本地结果**　[获准树](../packages/spark-project-model/src/io/blueprint-adoption.ts#L344)、[移动联动](../packages/spark-project-model/src/tests/io/blueprint-adoption.test.ts#L118)、[工作台决定](../src/views/features/application/application-function-management/ui/blueprint-state/dev-state-ai-tool-display.ts#L84)、[修订与取消](../tests/app/dev/dev-state-project-planning.test.ts#L711)、[独立回读](../tests/app/services/project-planning/grouped-planning-contract.test.ts#L17)、[页面来源](../tests/app/services/project-planning-ai-runner.test.ts#L1123)。同一登录工作台对两条同名建议分别决定。修订或多项确认后，按原树重算，原候选回调和缺项不得写，只有最终清单进入原 DataView、回执和重开范围。拒绝项留原稿，中止、整批拒绝和迟回无提交。移动与两侧排序联动。确认原命令后只让该批回读成功的节点携带候选来源。

**只读依据及边界**　《后端全景》第 85、306、544、546 行，参考源码 e1eccc1b56c2。使用现有批量 CRUD。操作日志的表和数量不能证明逐项决定，个人文件查询和下载也不能证明项目修订引用。需由项目配置和服务责任方按需求修订、原候选及正式文件键提供决定记录、附件版本和发布结果，再用新会话核撤权与重开。未改 Java、未开 Node 服务、未写实服。66 项中 53 项本地接通、13 项部分接通、0 项缺交付。

**验证与清理**　改前类型检查、项目模型包类型与 lint 通过，包内 494 项，跨层 7 与 69 项，宿主 558 项，离线策划 223 项，模型一致性 328 项通过，范围有重叠。TypeScript 5 个合法调用通过、15 个误用编译失败。重新生成 2,014 份 ClassModel 分片，核对决定、修订和工作台回调，现有 51 处语义缺口均在改动之外。`pnpm run verify` 通过，保留 2 条模型告警和 92 条页面待审提示。`pnpm run test:run --maxWorkers=2 --reporter=verbose` 退出 0，959 文件 21,871 项全部通过，测试 Node 进程抽查 TCP 监听为零。 主仓仅一棵工作树，交付后清理可重建的检查日志。旧差异实现可由三远端已核对的 <code>9c20609cce8dd93b06ccf93515420927d01426de</code> 的 <code>src/services/project-planning/project-planning-blueprint-diff.ts</code> 恢复，已用 git show 核原文，仅工作区换行可能不同。现行实现归项目模型包，原主项目路径及布尔审批入口不保留。

<a id="appworks-ai-1357"></a>

#### 第 1357 批 · 2026-12-30 蓝图采纳未应用与工具中断恢复

**工作令**　main 基线 <code>e9c8c3e315b2f1261e9b9e784eab9dddb5d96161</code>。从[总目标](plan-tree/00-appworks-plan.md#公共包剩余功能的实施与验收顺序)按文件名核工作包 02、20 的[采纳交付](plan-tree/03-02-03-02-ai-candidates.md#03-02-03-02-06)和[中断恢复](plan-tree/03-02-03-02-ai-candidates.md#03-02-03-02-10)。限一个本地合并批，维度后置。改前两例均失败。首派明确拒绝、失联后原批查明未应用都没有把结论交给原策划请求。首派拒绝还会留下查证入口。

**只读依据**　《后端全景》85、306、479–480、483–484、494 行，参考源码 e1eccc1b56c2。批量 CRUD、工具回传、轮次受理及会话快照各有独立用途。BasicFunServiceImpl 1144–1163 行先按主键检查，更新条件仍是主键相等。操作日志虽可按请求号查，但普通 CRUD 的 createCrudLog 1851–1864 行只记目标表、动作及提交数量。BasicFunController 141–142 行未启用日志正文，OperationLog 37–40 行默认关闭请求与响应记录。日志缺少整批键、冲突项和新增映射，不能作为原批分项确认。AgentChatService 365–389 行先移除待处理轮次，再追加消息并继续生成。旧轮次已消费不能证明工具已记录、命令已落库或生成已完成。当前[数据库适配器](../packages/spark-data/src/query/formal-owner/request/runtime-api.ts#L697)按键读回后仍要求原请求终态。失联后明确未应用的分支由提供原批证明的测试来源覆盖，未证当前数据库服务会返回此证明。

| 编号 | 本地实现与反例 |
| --- | --- |
| 06 | [项目模型包](../packages/spark-project-model/src/io/blueprint-save-receipt.ts#L11)按原批、视图、完整键集和确认数区分确认与未应用。部分成功、旧日志、错行、回执冲突均不认作整批拒绝。[新增](../src/platform-adapters/project/blueprint-workspace/blueprint-workspace-child-batch.ts#L380)与[修改、移动和排序](../src/platform-adapters/project/blueprint-workspace/blueprint-workspace-save.ts#L192)只对明确未应用且没有后到编辑的原批撤回暂存。草稿改变则保留，阻止旧操作重发。[直接与迟回](../tests/app/services/project/blueprint-workspace-dataview.test.ts#L1073)均只派发一次。 |
| 10 | [策划执行](../src/services/project-planning/project-planning-ai-runner.ts#L400)保留原请求及候选号。工具即使截获异常也返回未应用。[新工作台](../tests/app/dev/dev-state-project-planning.test.ts#L540)在原登录与项目重新取得读取权后显示原批未应用的节点，另一次同值修改不能补签。[消息中断](../tests/app/services/ai-host.test.ts#L616)保留定位，原组回传与连续答复齐全时可结束拒绝项查证。已确认保存仍须核原节点。浏览器刷新后只恢复定位，不保存凭证或业务结论。 |

**策划复核**　[T-11](../docs/architecture/appworks-project-planning/requirements-traceability.md#t-11)要求逐项确认。两个独立变更只批准一个时，现有布尔回调无法表示差异。用 TypeScript 验证，整批同意与拒绝均可编译，两种分项表达均报 TS2322。[工作台 05](plan-tree/03-02-04-02-design-adoption.md#03-02-04-02-05)保留为本地缺口，回填到 AI 02。移动同时改变两侧排序，不能直接过滤命令列表。原批明确未应用时等待节点变成目标值会误判另次同值写入，按原批拒绝结束业务核验，消息未决仍保留。

**验收边界**　06、10 均部分接通。保存方须核同版本两次交错提交仅一次生效，按原请求返回冲突及持久结果。生成服务须按受理轮次与工具调用号提供可独立读回的生成终态。实服保持只读，未执行写入。66 项中 53 项本地接通、13 项部分接通、0 项缺交付。

**验证与清理**　原测试按回执分支更新。只有主工作树，复用原计划与指令，交付后清理本轮可重建日志和临时脚本。改前类型检查、项目模型包类型与 lint 通过，包内 487 项、跨层 28 与 124 项、宿主另 341 项、离线策划 216 项、模型一致性 327 项通过，范围有重叠。TypeScript 6 个合法调用通过、19 个误用编译失败。另证整批决定可编译，两种逐项决定均被当前类型拒绝。重新生成并核对 2,013 份 ClassModel 分片中的回执与消费声明，51 处语义缺口未涉及改动文件。`pnpm run verify` 通过，保留两条模型工厂告警和 92 条页面待审提示。`pnpm run test:run --maxWorkers=2 --reporter=verbose` 退出 0，958 文件 21,851 项全部通过，测试 Node 进程抽查 TCP 监听为零。

<a id="appworks-process-1356"></a>

#### 第 1356 批 · 2026-12-30 原实例重开与普通撤回查证

**工作令**　main 基线 <code>a0166e36ed927330e3f31aeb998523fb2c6e513a</code>。从[总目标](plan-tree/00-appworks-plan.md#公共包剩余功能的实施与验收顺序)按文件名核工作包 10 的[触发、交接和退役](plan-tree/03-07-06-02-process-instance.md#03-07-06-02-02)及 16 的[决定和双方查证](plan-tree/03-07-07-02-decision-tracking.md#03-07-07-02-03)。限一个本地合并批，维度最后研究。原行保存实例号但没有执行号时，发布动作无法按实例定位历史。服务明确撤回但不提供逐轮恢复关系时，历史查询拒收整图。新增入口反例分别为 8 例中 7 例失败、4 例全部失败。

**只读依据**　《后端全景》目录 88、190–191、195、198–200 行，参考源码 e1eccc1b56c2。WorkflowServiceImpl 115–137、173–222、224–254 行将定义及状态写入实例，节点按所属实例和节点号记录输入输出。共享输入会变更，节点记录异步保存。同步响应不保证带实例号。FlowServiceImpl 1493–1535 行普通撤回时子步 STATUS=1、StepState=2，写撤回执行人并重开原发送步骤，自动结束子步也可能被撤回。FlowHistoryService 22–44 行要求本步收发身份。FlowHistoryGraphBuilder 72–77、234–243 行给撤回步骤和可定位父步标记 REVOKE_RESUME_UNKNOWN，未保存每次恢复的对应。未操作实服。

| 编号 | 本地实现与反例 |
| --- | --- |
| 06-02-02 | [发布动作](../src/platform-adapters/resources/shared/business-file-host.ts#L146)按声明的 instanceField 从原查询读取，禁止与执行字段混用。[公共包](../packages/spark-process/src/instance.ts#L221)的历史输入必须含实例号，起始执行换挂即停。原事件晚到、当前值改变、实例引用被换、原业务入口权限撤销均不另发命令。 |
| 06-02-03 | [实例与后继](../src/platform-adapters/resources/structured-config/workflow-definition/instance.ts#L154)共用当前定义下的唯一起点查询。前后复核起点、原行和授权。[发布按钮和结果视图](../tests/runtime/page/structured-config/catalog/formal-topic-pages.test.ts#L357)只交付可见步骤摘要。事件列与业务主键同时命中才认领原行。重复起点、错行和查不到原件均中止。 |
| 06-02-04 | 按原实例可重开历史。沿用[在途检查](../src/platform-adapters/resources/structured-config/workflow-definition/instance.ts#L275)，没有改变定义保存、调度或删除规则。 |
| 07-02-03 | [原分支](../packages/spark-approval/src/input/branches.ts#L143)单列已撤回的无人员结束步骤。桌面和移动端[办理页](../tests/runtime/page/structured-config/workflow/flow-run-page/flow-run-page-mount.test.ts#L1064)区分普通撤回、强撤及整笔实例状态。保持原回执、原分支和后继键，不裁决并发胜者。 |
| 07-02-04 | [审批包](../packages/spark-approval/src/step-handover.ts#L237)仅在恢复轮次不明且无其他警告时，按本人所选步骤、唯一普通连线、原收发人、节点、状态和实例读回可见撤回记录。双方在[详情页](../tests/runtime/page/structured-config/workflow/flow-run-detail/bus-flow-detail-page-mount.test.ts#L283)独立重开，执行人隐藏时不补人，失权撤下旧结果。无关联、来源冲突和夹杂其他警告均拒收。 |

**验收边界**　五项均部分接通。运行方仍须核原请求受理、实际版本、正式分支、调度停发与在途竞争。审批方仍须核普通分支原请求的并发生效次数、撤回后的逐次恢复关系。接收方按本人任务键核签收和业务消费。原业务行没有实例引用时不补写，不以操作时间或最近一条代替。66 项中 53 项本地接通、13 项部分接通、0 项缺交付。

**验证与清理**　复用原起点查询，撤回记录与普通后继分开。更新原测试和引用，不新增服务或工作树。已核本轮临时文件的再生成方法，交付后移除。改前 `pnpm run typecheck` 通过。流程包 21 项、审批包 16 项及各自类型检查通过。`pnpm run verify:cross-layer` 三组均通过，流程 15 与页面 204，审批 16 分别与详情 75 和办理 122 配对。公共入口 11 项通过。按仓库 TypeScript 配置在内存编译，7 个合法调用通过，15 个漏传、错传和结果误用被拒。ClassModel 生成 2,013 份分片，核实必传实例号、撤回记录与结果枚举，原有 51 处语义缺口未涉及本批文件。`pnpm run verify` 通过，保留两条模型工厂告警，625 个端点、266 处静态消费，仅更新原调用的行号。`pnpm run test:run --maxWorkers=4 --reporter=verbose` 单次退出 1，21,834 项通过，[关系编辑器](../tests/runtime/page/design/native/relation/data-space-relation-editor.test.ts#L136) 1 项超时。用原命令指定该文件，改 `--maxWorkers=1`，30 项全过，原用例 15.277 秒降至 2.031 秒。按用例名与次数逐项核对，合计覆盖 958 文件 21,835 项。未放宽 15 秒限制，并发超时风险保留。测试进程树抽查 TCP 监听为零。

<a id="appworks-excel-1355"></a>

#### 第 1355 批 · 2026-12-30 Excel 原件网格与分表复核

**工作令**　主仓 main，基线 `8572b56fc136b46cb4d3566065938548fef99f6f`。按[总目标](plan-tree/00-appworks-plan.md#公共包剩余功能的实施与验收顺序)、[导入行](plan-tree/03-07-05-02-batch-results.md#03-07-05-02-02)和[批次恢复](plan-tree/03-07-05-02-batch-results.md#03-07-05-02-04)实施工作包 12 的一个合并批。维度后置。原实现遇到展示网格截断一律丢失定位，7 个入口用例改前 6 个失败。补读期间改动目标分表写入量或另一分表的记录，2 个反例均误收旧结果。

**只读依据**　《后端全景》目录 88、262、266、275–276 行及参考源码 `e1eccc1b56c2`。ExcelTransformController 230–268 行接受同一工作簿与工作表序号。SheetLayoutV3Engine 153–192、368–408 行先解析明细再生成网格。SheetGridSnapshots 23–40、52–101 行的默认网格为 2,000 行和 128 列，完整网格上限为 10,000 行和 512 列。SheetDataServiceImpl 1180–1197、1660–1705 行在行数变化时可移除主键，写入时给每个目标标记本次日志号。按库表计数没有给出源行到正式目标的历史对应。未操作实服。

| 复核位置 | 本地调用和结果 |
| --- | --- |
| 02 原工作簿、原场景与当前人 | [原页面确认](../src/platform-adapters/resources/semi-structured/excel-import/business-import.ts#L95)说明可能补读，原 DataView 在[再次核权](../src/platform-adapters/resources/semi-structured/excel-import/layout-preview.ts#L119)后用同一 File 查询指定工作表。仅超出默认范围且无其他警告时补读一次。模板、规则、运行参数、执行域及原查询仍须有效。普通预演、试算及导入不触发补读。 |
| 02 按正式键复核 | [公共包](../packages/spark-batch/src/excel-import/preview.ts#L70)先核完整网格和旧网格重叠值，再按原格及停止条件定位。[第 129 列](../packages/spark-batch/src/tests/source-position.test.ts#L192)用包内夹具核对。[已发布动作夹具](../tests/runtime/page/semi-structured/excel-import/excel-import-formal-editor.input.test.ts#L460)首次导入后在另一实例核第 2,009 行和第 101 页，跨页重键与不可见键不出现在结果中，累计写请求仍为一次。 |
| 04 核对期间发生变化 | [批量包](../packages/spark-batch/src/excel-import/import-ledger.ts#L121)按分表键逐项核文件、状态、库表和原写入量。[原件页](../src/platform-adapters/resources/semi-structured/excel-import/business-import.ts#L109)与[精确目标](../src/platform-adapters/resources/semi-structured/excel-import/business-import.ts#L165)共用判断。表顺序变化可通过。补读失败、撤权、切域、尾格不符或任一分表改量均拒绝，禁止重发。 |

**未证条件**　两个编号仍部分接通。原件同键与当前目标可见不能证明当时的逐行执行结果。由导入责任方按原日志核实拆分、合并和换键后的输入输出、具体失败或未处理行及可续办范围。66 项维持 53 项本地接通、13 项部分接通、0 项缺交付。

**清理与验证**　统一原始分表与独立重开的核对方法，移除页面单表判断。合并重复证据链接，清理本轮日志与临时脚本。改前 `pnpm run typecheck` 通过。`spark-batch` 类型检查和 61 项包测通过。`pnpm run verify:cross-layer` 分别核原件定位 21 项、分表及批次 31 项，均与同一组 66 项主项目用例配对通过。公开入口 11 项通过，另用仓库 TypeScript 配置在内存编译，4 个正确调用通过，12 个漏传、错传或错误终态调用全部拒绝。已生成 ClassModel 并核对网格请求 3 个必填参数和分表结果 8 个必填字段。`pnpm run verify` 通过，625 个端点、266 处静态消费，其中网格补读的路径和方法唯一匹配。DataViewFilter 和 ScenarioViewConfig 的两条既有告警保留。`pnpm run test:run --maxWorkers=4 --reporter=verbose` 定版执行一次，958 个文件 21,820 项全过，测试期间抽查该进程树 TCP 监听为零。

<a id="appworks-reference-1354"></a>

#### 第 1354 批 · 2026-12-30 撤回失效选值与字典定义复查

**工作令**　主仓 main，改前 `bdecd1dc552b46cf33fb1c508f30992a308238dd`，工作包 02、06，一个合并批。按[总目标](plan-tree/00-appworks-plan.md#公共包剩余功能的实施与验收顺序)及[字典](plan-tree/03-06-07-02-resource-references.md#03-06-07-02-02)、[核引用变更](plan-tree/03-06-07-02-resource-references.md#03-06-07-02-04)的原验收条件执行。维度最后研究。选项撤下后，原下拉框转为只读。原测试直接改写编辑值，页面无法单独放弃改选。新增的 5 个页面场景复现缺少操作入口。另有 4 个包内反例证实定义已删除、标记受限、格式异常和归属变化合并成同一种结果。

**只读依据**　《后端全景》接口目录 88、104 行及 Java `e1eccc1b56c2`。DictServiceImpl 301–332 行按键或名称查定义，再按正式类型键分页。DictData 16–60 行含原值、名称、扩展值、类型与顺序。DefaultFields 21 行声明逻辑删除字段，MetaDataServiceImpl 184 行使用值 1。后者只说明系统标记语义。本次消费仍经原 DataView 按类型键独立查定义，明确读到原应用和标记才判定定义删除。条目无权、查无记录和业务停用各自保留边界。未操作实服。

| 原业务操作 | 已证本地行为 | 仍需核实 |
| --- | --- | --- |
| 02 本人在原企业和应用改选并提交 | [字典包](../packages/spark-reference-data/src/dictionary/consumer.ts#L82)按原定义区分删除、受限、缺项及归属变化。标记异常保留回执。[主项目](../tests/app/features/application/application-function-management/application-function-page-entry.dimension-and-delivery.test.ts#L1152)恢复后只复查，累计一次写入。 | 字典责任方按同一条目键核停用依据、有效时间和允许读取的历史值。不可借用其他表的状态。 |
| 04 选值失效，仍要保留同一行的其他修改 | [DataView](../packages/spark-data/src/data-view/data-view.ts#L2142)捕获原查询、行键、字段或 JSON 成员，[原查询委托](../packages/spark-data/src/strategies/request/discard-pending-delegate.ts#L59)同时处理编辑和暂存差异。撤回不写服务，不取消待新增行。新查询、同值重选、[字段或行权限改变](../packages/spark-data/src/tests/query/data-view-discard-characterization.test.ts#L276)后旧操作不能恢复。 | 资源责任方按原业务引用核撤销范围、时间及不可见依赖。本人空集不能判定可以删除。 |
| 04 三个编辑入口和后续消费 | [导航](../src/views/features/application/application-function-management/ui/application-function-page.vue#L135)、[桌面](../src/views/features/application/application-function-management/ui/blueprint-navigation/blueprint-desktop-dialog.vue#L39)、[宿主](../src/views/features/application/application-function-management/ui/blueprint-navigation/blueprint-nav-host-dialog.vue#L42)共用[原行业务动作](../src/views/features/application/application-function-management/ui/blueprint-navigation/blueprint-node-save.ts#L94)。[实际点击](../tests/app/features/application/application-function-management/application-function-page-entry.dimension-and-delivery.test.ts#L993)恢复原跳转方式，保留名称并另行提交。[新增和组合字段](../tests/app/features/application/application-function-management/application-function-page-entry.dimension-and-delivery.test.ts#L1025)保留桌面正式键、参数属性和无关成员。已确认写入不允许撤回。 | 撤销前已开实例与新实例按原人重新取得正式授权，分别核拒绝新选、保留允许读取的历史依据。 |

**清理与验证**　替换直接清空失效选值的旧用例，补齐桌面夹具的中文简称，复用既有测试文件。按官方命令收紧 DataView 行数上限至 2,888。校准引用，按清单清理本批日志和脚本，只有主仓一个工作树。66 项仍为 53 项本地接通、13 项部分接通、0 项缺交付。改前 `pnpm run typecheck` 通过。`spark-data` 与 `spark-reference-data` 类型检查及包测通过，分别为 2,003 项、145 项。`pnpm run verify:cross-layer` 分别验数据包 25 项、字典包 24 项，均与同一份 74 项页面测试配对通过。重新生成 ClassModel 并核对撤回参数、字典结果的 3 个必填字段与 10 种状态，补齐两处既有说明，全仓缺口 53 降为 51。`pnpm run verify` 通过，核实 625 个端点和 265 处静态消费，DataViewFilter 和 ScenarioViewConfig 两条既有模型告警保留。`pnpm run test:run --maxWorkers=4 --reporter=verbose` 定版执行一次，958 文件 21,806 项全过，已含上述跨层文件及公开入口 11 项。

<a id="appworks-ai-1353"></a>

#### 第 1353 批 · 2026-12-30 蓝图原批回执与策划工具复查

**工作令**　主仓 main，改前 `fa9588d2cba8351d644d0365390d6c17798c6737`，工作包 02、20，一个合并批。按[总目标](plan-tree/00-appworks-plan.md#公共包剩余功能的实施与验收顺序)及[策划候选](plan-tree/03-02-03-02-ai-candidates.md#03-02-03-02-06)原验收条件执行。02 的修订归属仍沿原件查证，维度后置。本批在 06、10 复现以下缺口。原实现只有纯修改在核完现值后通知保存，新增已保存却可能丢失确认。单条新增第一次回读不符后还会沿用旧快照。工作台收到非空答复时可能提前清除待核组。

**只读依据**　《后端全景》接口目录 85、88 行与 Java `e1eccc1b56c2`。BasicFunController 141–161 行返回批处理结果，BasicFunServiceImpl 939–941、1139–1163 行分别收集新增、修改和删除，普通修改先核全部目标再按主键更新。目录 483–484 行有两个创建轮次的映射，494、496、499、501 行可按会话查消息与工具、按 V1 轮次查状态与工具。AgentChatService 365–389 行取出并移除待处理轮次，记录工具结果后继续处理。追加结果会改变状态，不能拿来查询。

**同表能否直接复查**　AgentController 87–98 行经 ConversationService 154 行调用 TurnStore 44–55 行。它与 V1TurnStore 71–75 行都用 BASE_AI_CONVERSATION_TURN，但前者构造新记录时没有显式写入 user_id，后者按当前人和轮次键查询。V1TurnApplicationService 322–335 行分别核轮次或会话归属。AgentRunLoop 348–364、410–423 行把后端工具记入执行表，前端续接写入消息。故应按实际路由和本人原键验证，不能由同表推定旧轮次均可查，也不能将工具消息当作 CRUD 回执。未操作实服。

| 原查询及动作 | 本地实现和反例 | 验收边界 |
| --- | --- | --- |
| 06 当次登录人采纳本项目的节点 | [项目模型包](../packages/spark-project-model/src/io/blueprint-save-receipt.ts#L48)在[人工采纳后](../src/services/project-planning/project-planning-agent-workflow-binding.ts#L467)固定原视图、项目与命令。拒绝错视图、重复或多余的键，核增改数、失败项和返回的新增映射。[单条及跨父新增、混合](../tests/app/services/project/blueprint-workspace-dataview.test.ts#L1104)与[移动](../tests/app/services/project/blueprint-workspace-dataview.test.ts#L433)均接入。 | 保存服务方在同一执行域以两个同版工作区交错提交，按原键和各自回执验证最终写入的预期版本与冲突。 |
| 06 已保存后改值、断线或晚到 | [单条新增](../tests/app/services/project-planning/grouped-planning-contract.test.ts#L427)按原批重新取数。原确认保留，差异另报。未知时[只核原保存日志](../packages/spark-project-model/src/io/blueprint-save-receipt.ts#L116)，[错批、错视图、部分结果](../packages/spark-project-model/src/tests/io/blueprint-batch-readback.test.ts#L171)不补签，明确未应用也不自动重发。 | 当前值可以恢复，不能据此证明是谁写入或并发仅生效一次。 |
| 10 同一会话连续两组工具 | [策划运行](../src/services/project-planning/project-planning-ai-runner.ts#L191)区分未确认、已确认、已核树。[工作台](../src/services/ai/ai-turn-bridge.ts#L196)在收到答复且未核清节点时保留原组。[按原消息复查](../tests/app/services/ai-host.test.ts#L633)先见节点被改，恢复后解除待核，两次复查写入均为零。刷新不继承确认。 | 会话与保存服务方提供原受理号对应的生成终态及原次持久回执。新会话实例重开，在同名工具两次执行时仍可分别核清。 |

**清理与验证**　删除仅纯修改且等回读成功后才通知的回调，单条策划新增复用批次回读。沿用包和主项目现有测试文件，[公开类型用例](../tests/scripts/public-definition-imports.test.ts#L352)覆盖漏传与错传。校准计划树引用。仅主仓一个工作树，按本批清单清理临时日志和脚本。66 项仍为 53 项本地接通、13 项部分接通、0 项缺交付。改前 `pnpm run typecheck` 通过。`spark-project-model` 类型检查及 481 项包测通过。`pnpm run verify:cross-layer` 包内 22 项、工作区 118 项，策划与公共入口另测 5 文件 337 项，均通过。重新生成 ClassModel 并核对回执四个必填字段、两个方法的参数和说明。原有 53 处说明缺口均在本批文件以外。`pnpm run verify` 通过，核实 625 个端点和 265 处静态消费，DataViewFilter 和 ScenarioViewConfig 保留既有模型告警。定版 `pnpm run test:run --maxWorkers=4 --reporter=verbose` 执行一次，958 文件 21,785 项全部通过。

<a id="appworks-process-1352"></a>

#### 第 1352 批 · 2026-12-30 数据流程迟到执行和审批原后继的连续复查

**工作令**　主仓 main，改前 `d1f5872cd8f238cd406dec8f856fc6cdce87914b`，工作包 10、16，限一个合并批。按[总目标](plan-tree/00-appworks-plan.md#公共包剩余功能的实施与验收顺序)、[流程实例](plan-tree/03-07-06-02-process-instance.md#03-07-06-02-02)、[审批查证](plan-tree/03-07-07-02-decision-tracking.md#03-07-07-02-03)的五项原验收条件复核。维度最后研究。先以原实现复现流程包 1 项、发布动作 1 项、办理页 3 项失败。首次同步返回时看不到实例，原实现就未保存复核时才出现的执行。审批每次重新比对，后继换键仍可显示已核结束步骤，执行人缺失也可能认作空值。

**只读依据**　《后端全景》接口目录 88、184、191、195、198 行及参考源码 `e1eccc1b56c2`。WorkflowServiceImpl 116–149、176–208 行分别登记实例和节点执行，节点可异步落库。Run 返回同步输出。FlowServiceImpl 836–879 行对结束分支按原步骤、实例、未办状态和接收人作条件更新，再写新结束步骤、原步骤键及空接收人。FlowController 78–88 行把非启动请求交给 flowSubmit。FlowServiceImpl 410–418 行先核步骤和本人，436 行过滤已不存在的接收人，普通路径 1012–1020 行按步骤键更新，466–467 行重算待办后返回 `ok`。选过某人不等于已给此人建单。退回时 2625、2641 行可能清除执行人和改派。GetData 可读原步骤，GetStepHistory 可查可见关系，CanAutoSubmitAfter 5459–5491 行检查同节点其他活跃步骤，判断能否接续。均不直接给出普通分支同批并发生效次数。未登录或写入实服。

| 当次登录人和应用下的原查询 | 本地已验证的行为 | 仍须独立验证 |
| --- | --- | --- |
| 02 同行业务事件甲后选乙 | [发布动作](../src/platform-adapters/resources/structured-config/workflow-definition/business-run.ts#L174)只读甲，[流程包](../packages/spark-process/src/run-sequence.ts#L116)从第一次可信命中开始固定实例和起始执行。换实例或起点不弹出乙的确认。 | 服务运行方按原请求提供实际采用版本和手动、表操作、定时触发的受理关联。 |
| 03 甲的后继在第二次才可见 | [步骤复核](../packages/spark-process/src/tests/workflow-graph.test.ts#L255)按执行键与节点累计，允许调序、同键推进。缺行、重号、改挂不可替代原步骤。 | 业务接收人按原任务独立重开核分支、签收和消费。 |
| 04 已见步骤仍在运行，或本次取消 | [主项目场景](../tests/runtime/page/structured-config/catalog/formal-topic-pages.test.ts#L242)恢复同键全部成功后，只允许另行确认乙一次。取消后原键仍有效，过期并行结果不能放行。 | 运行方验证同版本停发与并发启动的先后、生效结果及历史保留。 |
| 03 本人提交后按原分支复核 | [审批包](../packages/spark-approval/src/input/branches.ts#L157)接收已选目标及提交前正式键。只保留原步骤与分支、所选人序号的对应。[同人多条](../packages/spark-approval/src/tests/approval.test.ts#L77)不能因后来少一行变成唯一。 | 审批运行方按普通分支原操作对照独立并发结果与实际生效次数。 |
| 04 办理页查结束步骤和实例 | [办理适配](../src/platform-adapters/resources/system/workflow/manage/flow-run-page/query/handling-readback.ts#L162)在权限和本人决定复查后才更新后继。缺列或不可见独立编码。桌面、移动端[换键撤下结论](../tests/runtime/page/structured-config/workflow/flow-run-page/flow-run-page-mount.test.ts#L1083)，恢复后可复查。原命令失联不补回执，不重发。 | 原业务双方各自重开，按同一任务复验签收、决定与原业务继续的条件。 |

**清理与验证**　移除审批逐次孤立比对的公共入口及旧签名，更新原入口用例、包文档和源码定位。仅主仓一个工作树，按清单清理本批临时脚本和日志。五项均仍有独立验收条件，维持 66 项中 53 项本地接通、13 项部分接通、0 项缺交付。改前 `pnpm run typecheck` 通过。定版 `spark-process`、`spark-approval` 类型检查通过，包测分别 21、15 项。`pnpm run verify:cross-layer` 流程包 15 项、发布动作所在文件 196 项，审批包 15 项、办理页 120 项，公共入口另验 10 项，均通过。重新生成 ClassModel 并按清单核实实例、节点执行、可见空值与不可读状态的必填字段。原有 53 处说明缺口均在本批文件以外。定版 `pnpm run verify` 通过，含 625 个端点和 265 处静态消费核对。`pnpm run test:run --maxWorkers=4 --reporter=verbose` 执行一次，958 文件 21,765 项全部通过。

<a id="appworks-excel-1351"></a>

#### 第 1351 批 · 2026-12-30 Excel 参数行指定目标换批后的原件复查

**工作令**　主仓 main，基线 `e0288f433d480b827728c882ea46f4b102c15934`。按 [00 总目标](plan-tree/00-appworks-plan.md#公共包剩余功能的实施与验收顺序)、[Excel 导入](plan-tree/03-07-05-02-batch-results.md#03-07-05-02-02)、[汇总与恢复](plan-tree/03-07-05-02-batch-results.md#03-07-05-02-04)实施。工作包 12，限一个合并批。原业务行已有独立复核，参数行指定另一个目标时遇到换批却直接抛错，丢失原文件登记和分表核对。改前同一工作簿两次提交的 12 个入口用例中 4 个失败。

**后端与现行调用**　只读核对《后端全景》接口目录 88、262、275–276 行及参考源码 `e1eccc1b56c2`。SheetDataController 57–70 行描述提到逐行结果，实现把调用结果交给 AjaxResult。SheetDataServiceImpl 275–305、1660–1705 行将同一日志号写入业务行、文件与分表，提交后另行归档，实际成功值为“导入成功”。ImportLedgerWriter 44–64 行登记上传名、文件键和分表写入数。文件登记不能证明附件归档或每条转换结果，目标当前的日志引用只证明本次可见关系。未登录或写入实服。

| 复核范围 | 已验证的交付与恢复 |
| --- | --- |
| 本人原应用、参数行与指定业务目标 | [批量包](../packages/spark-batch/src/excel-import/import-ledger.ts#L279)单独要求原凭据和目标键。[公开类型](../tests/scripts/public-definition-imports.test.ts#L132)拒绝缺失任一项或用首次提交替代复核。原行与参数行的凭据不可互换。 |
| 指定目标仍属原批 | [精确复核](../src/platform-adapters/resources/semi-structured/excel-import/catalog/submission.ts#L96)按原模型、授权查询、正式主键及日志号核对分表和目标。[原件预演入口](../src/platform-adapters/resources/semi-structured/excel-import/business-import.ts#L136)只从已核准的唯一目标定位原格，参数行不会成为被导入的目标。 |
| 目标在重开前已换批或引用明确为空 | [实际业务入口夹具](../tests/runtime/page/semi-structured/excel-import/excel-import-formal-editor.input.test.ts#L626)从新实例用第一笔凭据查原文件和可见分表。目标和来源行均为空，不输出另一批次号或指定目标键，不上传预演，两次原提交后复核没有第三次写入。 |
| 目标在核对中换批，或目标不可读、原标记重复、作废后仍关联 | 终止本次交付。重新查询须按原凭据重新核对。[已知日志键与失联凭据](../packages/spark-batch/src/tests/batch.test.ts#L312)均不推断执行状态，不派发。 |

**未证条件**　导入责任方按原业务操作提供拆分、合并和改键后的源行、输出及正式目标，分别核实已执行、未执行、失败或未知，再验证续办范围。现有整文件状态、分表原写入量和当前目标外键无法替代这些事实。两项保留部分接通，66 项仍为 53 项本地接通、13 项部分接通、0 项缺交付。维度最后研究。

**清理与验证**　移除参数行指定目标换批就抛错的旧分支，两种入口共用一次精确复核流程。删除原件预演里两处已由公共包统一裁决的状态判断。扩展原有双批次测试并校准定位。主仓仅一个工作树，按本批清单清理临时脚本与日志。改前 `pnpm run typecheck` 通过。定版 `spark-batch` 类型检查和 4 文件 56 项通过。首次合并检查发现预演入口仍重复判断成功状态，修正后 `pnpm run verify:cross-layer` 包内 30 项、主项目 57 项通过，公共入口另验 9 项。重新生成 ClassModel，实查原凭据、目标键及回包必填字段，53 处原有说明缺口均在本批文件之外。`pnpm run verify` 通过，含 ClassModel 5 文件 66 项、接口 625 个和调用 265 处。2 条模型警告和 92 处页面待审提示均未指向本批文件。`pnpm run test:run --maxWorkers=4 --reporter=verbose` 定版一次，958 文件 21,761 项通过，退出码 0。未改 Java，未启动 Node 服务，未写实服。

<a id="appworks-dictionary-1350"></a>

#### 第 1350 批 · 2026-12-30 多个字典来源的独立复核与原提交恢复

**工作令**　主仓 main，基线 `2c5cef7e8658b04e645ba47dd0315b9766408c26`。按 [00 总目标](plan-tree/00-appworks-plan.md#公共包剩余功能的实施与验收顺序)、[维护字典值](plan-tree/03-06-07-02-resource-references.md#03-06-07-02-02)、[核引用变更](plan-tree/03-06-07-02-resource-references.md#03-06-07-02-04)实施。工作包 02、06，限一个合并批。本人在原企业和应用的蓝图中改选两个字段，首个来源拒读，第二个来源已变化。修复前写前、写后分别只查到一个来源，后续候选仍可见。

**当前合同和接收方**　[公共包](../packages/spark-reference-data/src/dictionary/consumer.ts#L268)按原类型键一次查定义，再按命名视图各查一次条目。原始查询、行字段权限和本次撤回范围各自独立。每笔回读都要返回完整性和有序分项。分项有原业务行、字段和状态，未读全与读全后不可见分别表达。切域或改稿终止整批，迟回不清新查询。原数组、缺完整性或缺分项均不能通过[类型断言测试](../tests/scripts/public-definition-imports.test.ts#L324)。

| 情况 | 实际消费与恢复 |
| --- | --- |
| 提交前 | [同批复核](../packages/spark-reference-data/src/tests/consumer.test.ts#L107)中，第一项拒读仍核其余来源，变动项撤下，有效来源保留。共用定义未读全时不读取条目。保留原编辑，不发送保存。 |
| 保存已确认 | [导航](../src/platform-adapters/project/blueprint-workspace/blueprint-workspace-save.ts#L101)保留原批，[页面](../src/views/features/application/application-function-management/ui/use-application-function-page.ts#L841)区分跳转方式未读全与水平对齐不可见，不展示原值、标签或原始报错。[桌面和宿主](../src/views/features/application/application-function-management/ui/blueprint-navigation/blueprint-node-save.ts#L211)也在读全前保留原记录。 |
| 恢复 | [真实入口夹具](../tests/app/features/application/application-function-management/application-function-page-entry.dimension-and-delivery.test.ts#L1087)覆盖写前与写后。修正后按原引用回读，发现换键仍提示。业务写入始终只有一次。 |

**服务边界**　只读核对后发《后端全景》接口目录第 88、104 行和参考 Java `e1eccc1b56c2`。GetData 按正式模型查，DictServiceImpl 301–336、561–608 行按类型筛选并按定义处理编码。条目拒读不能证明业务停用。字典维护方需按原条目提供停用范围和生效时间，引用责任方需按业务发生时的原引用与版本核实撤销及不可见依赖，分别在已开页下一次操作和新实例验证。未登录或写入实服。两项保留部分接通，66 项仍为 53 项本地接通、13 项部分接通、0 项缺交付。维度最后研究。

**清理与验证**　撤下首项拒读即中断后续读取的逻辑，更新旧回包断言，复用多来源夹具。校准相关定位。主仓仅一个工作树，按清单清理本批临时日志和脚本。改前 `pnpm run typecheck` 通过。初次合并检查拦下仍要求旧数组的公开类型断言，已改为同时约束必填项和分项状态。定版 `spark-reference-data` 类型检查和 9 文件 140 项通过。`pnpm run verify:cross-layer` 包内 19 项、主项目 67 项通过，公开入口另验 9 项。重新生成 ClassModel，实查清单与分片中的必填字段及 8 种分项状态，原有 53 处说明缺口均不在本批文件。`pnpm run verify` 通过，含 ClassModel 5 文件 66 项、接口 625 个及调用 265 处。2 条模型警告和 92 处页面待审提示均未指向本批文件。`pnpm run test:run --maxWorkers=4 --reporter=verbose` 定版一次，958 文件 21,752 项全部通过，退出码 0。未改 Java，未启动 Node 服务，未写实服。

<a id="appworks-ai-1349"></a>

#### 第 1349 批 · 2026-12-30 策划原件迟回与中断后接续

**工作令与复现**　主仓 main，工作包 02、20，一个合并批。承接[第 1345 批](#appworks-planning-1345)，按 [00 总目标](plan-tree/00-appworks-plan.md#公共包剩余功能的实施与验收顺序)进入[策划与采纳](plan-tree/03-02-03-02-ai-candidates.md#03-02-03-02-02)。改前新增或调整的用例中 15 例失败，包含新返回类型断言。实际发现三个问题。关窗可能丢掉已派发登记的回执，也可能把明确拒绝留作待核。消息查询失败导致工作台跳过蓝图复查。工具组只向后找答复，忽略前序缺项和已结束的对话。

**02 原件与修订**　《后端全景》接口目录 542、544、546 行对应登记、元数据与原件下载。前端对照原始字节，走 `/download`。[文件命令](../src/platform-adapters/resources/shared/planning-file-resource.ts#L118)在派发和读取时核当前窗口。仅已派发命令收到合格回包后，可由同一登录、应用、原工作区租约和原修订接收登记结果，仍须核 DataView 原命令键。[工作台](../src/views/features/application/application-function-management/ui/blueprint-state/dev-state-ai-workflows.ts#L632)重开只提供复查。重新取得授权的登记、文件字节和第二次登记一致后才交付文件号。关闭窗口本身不触发下载。[原件用例](../tests/app/dev/dev-state-project-planning.test.ts#L126)覆盖迟回、明确拒绝、切域、更换修订、同名异文与未知。未决只读，原上传只发生一次，不修改项目绑定。

**06 原候选与保存结果**　消息读取与蓝图复查原先串在一个成功分支。[宿主](../src/services/ai/ai-turn-bridge.ts#L453)先核人、执行域、原场景和工具调用号。消息失败只标明该来源未核实。原请求可保留本人的原批确认，刷新后的定位没有该确认。当前工作区用原授权视图按原项目和候选键取得逐节点现值。[两节点用例](../tests/app/dev/dev-state-project-planning.test.ts#L448)核断网、隐藏字段和登录变化，保留未提交编辑。恢复网络后重读原消息，不重放工具或提交蓝图。[同一批](../tests/app/services/ai-host.test.ts#L646)即使保存已确认且节点相符，消息未读时也保留待核。

**10 工具接续**　接口目录 483、484、494、499、501 行分别区分同路径服务、会话消息、V1 轮次和工具。[公共包](../packages/spark-ai/src/agent/conversation/turn/ai-tool-receipt.ts#L174)从首条需求出发，仅在上一条助手指令的全部工具结果齐备时接续。按调用号、名称、参数与结果核单项，回传顺序可不同。[工作台](../src/views/features/application/application-function-management/ui/blueprint-state/dev-state-ai-run-state.ts#L113)能分清首组、连续接续、断链和未见原指令。消息缺失与消息查询失败分别呈现。前序缺项或中间已有独立答复时，即使本组内容完全一致也不能认领后到答复。[并行回传与中间缺项](../packages/spark-ai/src/tests/agent/conversation/turn/ai-turn-resource.test.ts#L155)、[重开待核](../tests/app/dev/dev-state-project-planning.test.ts#L522)均未重发。

**仍需取得的证据**　只读参考 Java `e1eccc1b56c2`。V1AiController 42、54、117–122 行和 CreateTurnRequest 18–39 行可按轮次携带附件与幂等键。策划当前受理使用 TurnRequestDto 7–9 行，AgentChatService 101–113、232–248、292–300、368–389 行先建会话，再按工具子轮次续跑。ConversationStore 57–78、284–298 行按会话序列存消息。两种轮次标识不能互填。02 由项目需求方按原修订回读实际采用的文件与处理版本。06 对照接口目录 85 行及 BasicFunServiceImpl 848–853、908–917、1147–1161 行，由保存方核目标模型实际更新条件及两个同版请求的逐行裁决。10 由受理方按原调用核生成终态，保存方提供重开可查的逐项持久回执。本批未写实服，未补造附件归属、权限或历史。三项保留部分接通，全表 53 项本地接通、13 项部分接通、0 项缺交付。维度最后研究。

**清理**　移除旧的关窗和消息失败处理分支，替换要求迟到回执永久不可核对的断言。合同生成器仅刷新 13 处源码行号，接口和调用不变。主仓只有一个工作树，按本批文件清单清理可再生脚本与临时日志。

**验证**　改前与定版 `pnpm run typecheck` 通过。`spark-ai` 类型检查及全包 39 个文件、439 例通过。两组 `verify:cross-layer` 分别通过包 91 例与工作台 89 例、包 91 例与 AI 宿主 37 例。DOCX 定向 21 例通过。7 个漏传、错传和改写只读结果的编译反例均按预期报错。ClassModel 正式生成后核清单及分片，消息来源和文件操作阶段均为明确枚举，53 处说明缺口未涉及本批文件。`pnpm run verify` 通过，含 ClassModel 66 例和 625 个端点、265 处调用登记。门禁期间补充一条类型说明，核实差异后重新生成并复核类型。`pnpm run test:run --maxWorkers=4 --reporter=verbose` 定版一次通过 958 个文件、21,746 例。定版检查退出码均为 0。

<a id="appworks-approval-1348"></a>

#### 第 1348 批 · 2026-12-30 退回重办的后继与双方查证

**工作令与复现**　主仓 main，工作包 16，承接[第 1342 批](#appworks-approval-1342)与[决定和交接](plan-tree/03-07-07-02-decision-tracking.md#03-07-07-02-03)，仅一个合并批。原步骤 A 转交 B，退回 A 后再次交给同一人。B 和新步骤共用前序键 A。原办理页将两次转交一起计数，新件未到时又可能拿 B 顶替。详情页只沿普通连线找后继，漏掉恢复后的实际转交。改前桌面及移动办理 3 例、详情 6 例均复现。

**已有接口与实现**　按《后端全景》接口目录 88、187、191、195 行，分别核 GetData、FlowBack、FlowSubmitOrStart 与 GetStepHistory。只读参考 Java `e1eccc1b56c2`。FlowServiceImpl 829–833、1136–1141、1957–1958、2011–2065 行区分向后连线与普通退回，恢复原步骤时沿用原键。WFOBJFLOWRELATIONLINESTEP 572–596 行另记退回。FlowHistoryService 27–48 行核本人收发身份。FlowHistoryGraphBuilder 171–193、218–244 行将恢复连线合到退回记录。业务行前序与图上连线各有用途，不以时间或名称推断轮次。

**提交本人决定**　[办理页](../src/platform-adapters/resources/system/workflow/manage/flow-run-page/query/handling-readback.ts#L80)在提交前核对本次完整历史、模型与原实例，保留已见正式步骤键。若办理选项刷新了历史，须核刷新后的正式结果。刷新后仍沿本人、原业务、原步骤与所选分支读取。[审批包](../packages/spark-approval/src/input/branches.ts#L157)要求调用方传入原步骤键集合，只单列本次仍可见的旧后继，再按人员、分支及结束条件比对新可见记录。未见新件时保持待核，失联只复查，不重发。新出现的记录本身不能证明某次请求生效。[桌面和移动端](../tests/runtime/page/structured-config/workflow/flow-run-page/flow-run-page-mount.test.ts#L1049)覆盖同一接收人、旧件与迟到新件。原无人员结束步骤也不能重复计入。

**双方查证**　[审批包](../packages/spark-approval/src/step-handover.ts#L195)逐条核 `ROLLBACK`、`ROLLBACK_TARGET` 与恢复后的 `FLOW`。原业务行的 `LastStepID` 仍应指向恢复目标。收发人、节点、实例和本人可见行须对应。[工作台](../src/platform-adapters/resources/system/workflow/manage/flow-run-page/query/history-binding.ts#L171)把普通退回、向后连线、等待重办和恢复后转交交给业务与运行详情。不可见的编号不从图中补出，撤权后收回说明。[同一目标两次退回](../packages/spark-approval/src/tests/approval.test.ts#L336)验证乱序、隐去分支和重复连线。[两端分别打开](../tests/runtime/page/structured-config/workflow/flow-run-detail/bus-flow-detail-page-mount.test.ts#L296)使用各自的 DataView，空前序仍须核原创建人。

**剩余验收**　03 由流程运行方按同一原步骤追踪两个并发请求、分别取得回执并逐键核生效次数。FlowServiceImpl 841–845 行对结束分支有条件更新，普通路径 410–417、1012–1020 行仍须单独取证。04 由接收人及业务方分别按原任务、业务行重开，核签收及原决定产生的业务结果。转交、已读和执行人均不能代替这些证据。本批仅执行本地夹具，未启动服务、未写实服。两项保留部分接通，合计 53 项本地接通、13 项部分接通、0 项缺交付。维度最后研究。

**清理**　删除混算旧后继的逻辑及展示不可读步骤编号的断言，沿用原调用和用例。复用步骤历史核验及图路径校验。更新受影响的行号引用。主仓仅一个工作树，仅清理本批可再生脚本与日志。

**验证**　改前 `pnpm run typecheck` 通过。审批包类型、静态检查和 14 例通过。两组 `verify:cross-layer` 分别通过包 14 例与办理页 119 例、包 14 例与详情页 71 例。公共入口 9 例通过。直接编译包调用，漏传集合、数字键、漏目标、未知类型及两种改写只读数组的 6 例均按预期报错。正式生成 ClassModel 并核清单和审批分片，退回记录 6 字段必填，53 处说明缺口未涉及改动文件。`pnpm run verify` 通过，含 ClassModel 66 例、625 个端点与 265 处调用登记核查。`pnpm run test:run --maxWorkers=4 --reporter=verbose` 一次通过 958 个文件、21,729 例。定版检查退出码均为 0。

<a id="appworks-flow-1347"></a>

#### 第 1347 批 · 2026-12-30 同页工作流的迟到记录与下一事件

**工作令与复现**　主仓 main，工作包 10，承接[第 1341 批](#appworks-workflow-1341)和[推进流程实例](plan-tree/03-07-06-02-process-instance.md#03-07-06-02-02)，限一个合并批。本人在同一应用的已发布业务页选中原行，事件甲已同步返回原行。起点稍后落库或后继仍在运行时，原宿主保留整行派发锁。即使步骤后来成功，用户选中乙仍被拦下。改前[两种时序](../tests/runtime/page/structured-config/catalog/formal-topic-pages.test.ts#L235)均复现。

**合同依据**　按用户后发的《后端全景》接口目录 88、198–200 行核对。GetData 读取已授权的原始记录。正式 Run 只发原行物理主键。参考 Java `e1eccc1b56c2` 的 WorkflowServiceImpl 118–151、173–219、229–251 行分别处理实例状态、异步写入节点及共享输入。同步输出没有实例号，起始输入中的业务主键和事件列可定位可见执行。不得从试跑、同值备注、最新记录或共享输入推认实际版本和人工签收。本批没有调用实服或启动服务。页面薄化检查提示 business-run.ts 的 JSON 序列化需审查。此处只比对原查询的定义投影和登记标识，未保存业务行或代替 DataView 编辑状态。

**本地实施与验收**　[公共包](../packages/spark-process/src/run-sequence.ts#L101)接管原先分散在宿主的逐事件防重。仅在确认原行回执后保留本页事件和待核的原次身份。[宿主](../src/platform-adapters/resources/shared/business-file-host.ts#L155)按场景、模型、原行和定义隔离。原按钮和本次业务视图重新核验个人入口、功能标签及字段，原行变为乙时仍按甲复查。[读取端](../src/platform-adapters/resources/structured-config/workflow-definition/instance.ts#L231)区分完整查询零命中与错误。仅前者允许等待起点。已见实例、起始执行、后继执行和节点须一致，步骤消失时不得用缩小后的结果认定成功。[新事件](../src/platform-adapters/resources/structured-config/workflow-definition/business-run.ts#L163)须另行确认、按自身事件查重并复核来源，取消不消费乙。旧事件、失联、冲突、显式失败或回执与原行不符保持拦截。用例证明前次未决不再派发，核清后乙只发一次，切回甲不发。独立重开仍按授权读取原事件或指定执行，不传递页面状态。

**审批交接边界**　对照接口目录 191、193–195 行和 FlowServiceImpl 410–417、841–845、1012–1021 行。结束分支有本人、实例、待办状态与步骤状态组合条件。普通分支另有按原步骤键更新的路径，不能从结束分支推出所有普通办理都有同一种并发决定保证。保留[审批原次复核](../src/views/features/workflow/flow-runtime/run-page/ui/use-flow-run-page.ts#L195)，不调用提交或刷新待办接口。

**未满足条件**　02 的正式受理与实际采用版本由工作流运行方提供原执行关联。03 由任务接收方和流程运行方按正式任务及原键核签收和实际分支。04 由部署运行方核原版本停止接收新触发、并发在途裁决及历史保留。三项共用一次本地修复，整项验收仍为部分接通。全表 53 项本地接通、13 项部分接通、0 项缺交付。维度按用户最新顺序最后研究。

**清理**　移除只在同步返回当下判定成功的旧分支。把当前与历史事件共用的目录和候选构造归入[现有夹具](../tests/runtime/page/structured-config/catalog/formal-topic.fixture.ts#L25)，现有宿主测试降至 1,485 行，未调高门禁。主仓仅一个工作树，仅清理本批可再生的辅助脚本和临时日志。

**验证**　`pnpm run verify` 退出 0，含 625 个接口、265 个调用点。`pnpm run test:run --maxWorkers=4 --reporter=verbose` 退出 0，958 文件、21,719 项通过，Vitest 用时 1,569.07 秒。改前类型检查、spark-process 类型检查和 20 项包测、公共入口 9 项通过。`verify:cross-layer` 退出 0，流程包 14 项、宿主 196 项通过，与包测及全量有重叠。重新生成并核对 ClassModel 清单及相关分片，既有 53 个语义缺口不在本批文件内。

<a id="appworks-reference-1346"></a>

#### 第 1346 批 · 2026-12-29 字典冲突与多工作表查证

**范围与判据**　工作包 02、06、12，一个合并批。按 [00 总目标](plan-tree/00-appworks-plan.md#公共包剩余功能的实施与验收顺序)、[字典与引用](plan-tree/03-06-07-02-resource-references.md#03-06-07-02-02)、[原件查证](plan-tree/03-07-05-02-batch-results.md#03-07-05-02-02)展开。本人在原企业、应用、页面实例通过原数据视图选值或复核，保留本次权限边界。按用户最新顺序，维度方案及实现最后研究，本次未改维度。

**服务与调用**　以用户后发的《后端全景》及同目录《接口目录》为入口，只读核对 lowcode-jdk17 e1eccc1b5。未登录或写入实服。以下行号为该版源码和接口目录定位，运行结果来自本地夹具。

| 路径 | 本次接通和反例 | 尚需验收的业务证据 |
| --- | --- | --- |
| 字典 02、引用 04 | 目录 88、104 行。DictServiceImpl 561–608 行区分原定义与值的输出类型。[公共包](../packages/spark-reference-data/src/dictionary/consumer.ts#L135)复用维护侧的比较规则，只在同为文本时按定义查重。原生数字和文本分开定位。数值型文本 3 和 03、字符型大小写及空白等价项有冲突时，撤下对应查询。独立来源可选，已编辑的业务行保留。[蓝图保存](../tests/app/features/application/application-function-management/application-function-page-entry.dimension-and-delivery.test.ts#L947)修正后只派发一次。[原次复查](../packages/spark-reference-data/src/tests/consumer.test.ts#L301)只读恢复。 | 字典责任方提供原条目的业务停用状态及适用时间。引用责任方按原操作核正式撤销范围和不可见依赖，分别用旧页和新实例验收。重码、删除和不可见均不能用作停用证明。 |
| Excel 02、04 | 目录 262、275–276 行。SheetDataServiceImpl 213–231、256–266、662–689、719–730 行按多个根节点分别办理，另有主表写入。原先前端限定整个方案只能有一个节点。[批量包](../packages/spark-batch/src/excel-import/source-position.ts#L169)现按原节点键选独立根，核其他主表和明细路由，拒绝共写。规则按原节点归属，其他节点的转换不串入。主项目的[单行与分页复核](../src/platform-adapters/resources/semi-structured/excel-import/business-import.ts#L84)重开后再次核原分表及本人可读目标。[两种导入](../tests/runtime/page/semi-structured/excel-import/excel-import-formal-editor.input.test.ts#L460)均只导入一次，换批不重发。 | 1175–1217、1660–1695 行显示改变行数时可移除原主键再生成，原日志号标注当前目标。导入责任方按原操作核源行、拆并后目标、失败和未处理记录及可续办条件。命中同批目标只表明可定位，不能认定逐行成功。 |

**工作表身份**　ExcelTransformController 231–243 行向解析器传入原工作表号。SheetLayoutV3Engine 147–153、188–191 行按区域读取，网格由 SheetGridSnapshots.fillSheet 73–109 行填入，页号可能未回显。[原件定位](../packages/spark-batch/src/excel-import/source-position.ts#L87)只接受原请求与三区一致的工作表。缺页号须同时核网格行数、每个明细原格、高亮和解析明细。明确错页、网格截断、缺格或异值一律不认领。导出编辑仍限首表。原件页在整张目标明细区查重后每次最多核 20 个键。[反例](../packages/spark-batch/src/tests/source-position.test.ts#L82)还覆盖另一主表写同一目标、外应用、错误父级和规则串入。

**流程对照**　目录 198–200 行分开正式执行与试跑。WorkflowServiceImpl 118–151、173–219、229–251 行分别保存实例状态、异步写步骤，再把同一输入传给后继。共享输入无法证明命中条件或人工签收。保留原执行号复核，未运行真实流程。

**结论与清理**　四个末级项补齐上述本地路径，未把一个路径通过计为整项完成。共 53 项本地接通、13 项部分接通、0 项缺交付。撤下单节点和首表限定的旧路径，扩充原测试，保留现行模型产物。仅清理本批临时日志、进度快照与辅助脚本。主仓只有一个工作树。

**验证**　`pnpm run verify` 退出 0，含 625 个接口与 265 个调用方的现有合同检查。`pnpm run test:run --maxWorkers=4 --reporter=verbose` 退出 0，958 文件、21,716 项通过，用时 1,480.47 秒。改前类型检查、两包类型和定向 ESLint 通过。spark-reference-data 136 项、spark-batch 54 项通过。两次 `verify:cross-layer` 分别通过字典 15＋蓝图 65、原件 17＋业务导入 50，均与包测及根回归有重叠。重新生成并核对 ClassModel 的清单与分片，2,011 文件、53 个语义缺口。

<a id="appworks-planning-1345"></a>

#### 第 1345 批 · 2026-12-29 策划采纳与原批回执

**范围与判据**　工作包 02、20，一个合并批。按计划文件名从 [00](plan-tree/00-appworks-plan.md#公共包剩余功能的实施与验收顺序) 进入 [03-02-03-02](plan-tree/03-02-03-02-ai-candidates.md#现状与建设计划)。02 核材料，06 验证冲突时零写入，10 验证只有原请求收到本批回执且独立读回相符才能结束蓝图待核。保持本人、租户、应用、项目、原会话与命令边界。实服仅读取元数据，未写配置或业务数据。

**输入与服务**　依据用户后发链接对应的《后端全景》（lowcode-jdk17 e1eccc1b5）及同目录《接口目录》。下列行号对应接口目录或所列源码。未把文档收录、建表和当前账号可按模型查询合并为一个结论。

| 对象 | 现有入口和实证 | 继续验收的依据 |
| --- | --- | --- |
| 02 修订材料 | 544–545 行 V1 文件元数据与内容可核本人原件。实服所查 Base_NavigationInfo、Base_AppSystemList 模型中未识别到由需求修订持有的 planningAttachmentRef。 | 需求与文件方按原项目、原修订取得原件引用和处理版本，换同名文件后重开验证。原型说明、发布版本和个人上传号都不能替代。 |
| 06 纯修改 | 85 行批量 CRUD。BasicFunServiceImpl 848–853、908–917 行分派系统表，普通编辑第 1147–1161 行核主键存在后按键更新。306–307 行日志查询仅限获准管理员。该实现第 872–873、1851–1864 行的通用修改日志按库表记提交条数，不能逐行认领原批。 | 保存方按实际部署的目标模型核最终更新条件。用两个同版工作区都通过预检后交错写入的证据，逐行核成功与冲突。客户端查询与最终写入之间仍有时间差。 |
| 10 中断恢复 | 483–484 行同路径 POST /api/ai/turns 分属两服务。494、496、499、501 行分别读 V1 消息、会话工具、轮次及其工具。AgentChatService 292–300、368–389 行及 ConversationStore 192–221 行表明旧子轮次先置为已消费，再追加工具消息并继续。V1TurnStore 71–75、266–282 行另按会话用户核轮次。 | 会话方须按原受理号、子轮次与调用号核所属协议和生成终态。保存方须能从重开实例检索原批逐行回执。查到消息或相同现值不能补认。不得把旧子轮次号套入 V1。 |

**只读结果**　两个独立账号在当前执行域按物理来源各查到一笔 base_ai_conversation_turn 表登记及 35 条字段登记，包含 id、conversation_id、status、user_id、tool_call_json、status_version。按对应 MetaName 未读到可绑定的 Base_DataModel。此结论限于本次账号、应用和筛选条件。没有据此登记模型、扩大授权或读取会话正文。

**前端交接**　[spark-project-model](../packages/spark-project-model/src/io/blueprint-batch-readback.ts#L226) 按批准的完整节点、父键、字段集合及目标值比对。主项目[策划动作](../src/services/project-planning/project-planning-agent-workflow-binding.ts#L540)直接返回异步结果，统一走原工作区 [DataView](../src/platform-adapters/project/blueprint-workspace/blueprint-workspace-save.ts#L134)。原值已变保留草稿，普通保存和选中行保存也须重查。[原批接收](../src/platform-adapters/project/blueprint-workspace/blueprint-workspace-save.ts#L500)只通知同一次捕获对象。带节点的[工具复核](../src/services/ai/ai-turn-bridge.ts#L101)要求原批确认、原组消息、后续答复和每个节点的独立回读均相符。未获凭据只保留定位，不保存正文、不重发。

**覆盖与后续**　[工作区实测](../tests/app/services/project-planning/grouped-planning-contract.test.ts#L427)使用真实前端工作区、数据视图和本地数据夹具，正常采纳只写一次，预检发现冲突时零写入。[恢复反例](../tests/app/services/ai-host.test.ts#L642)对比原请求和刷新后恢复的请求，验证同值不销项。53 项本地接通、13 项部分接通、0 项缺交付。06 和 10 解决了可复现的前端缺口，仍各有上表所列未证条件。其余十项沿公共资源、Excel、流程、审批的原编号继续。

**清理范围**　保留一个主工作树及现行模型产物。撤下单节点旧分支、同步方法替换与重复轮询。完成交接后仅清本批已核对的临时日志、辅助脚本和进度快照。

**验证与交接**　`pnpm run verify` 与 `pnpm run test:run --maxWorkers=4 --reporter=verbose` 均退出 0。根测试 958 文件 21,709 项通过，用时 1738.02 秒。spark-project-model 独立类型检查和 472 项、跨层原批 13 项与工作区 61 项、定向 509 项和串行复测 223 项通过，覆盖有交叉。TypeScript 6.0.3 拒绝 10 组缺参、错参、漏回执和同步误读。早期验证遇到进程中断、并行内存不足与用例超时，改为串行。旧测试的 3 个发布用例在指针复查结束前取值。8 处轮询改成等待实际交付状态后再断言，未放宽时限。发布文件 310 项独立通过。补齐 2 条声明说明后重新生成 ClassModel，所改 7 个生产文件均无成员语义缺口。既有 2 条 AI 模型警告和 92 条页面审查提示均未命中改动文件。

<a id="appworks-navigation-1344"></a>

#### 第 1344 批 · 2026-12-29 本人菜单与编码设计回传

**范围与判据**　从 00 按文件名展开，工作包 01、02、08，一个合并批。原 [01-01-03-02-03](plan-tree/01-01-03-02-navigation-entry.md#01-01-03-02-03) 核验直达。本地接通要求原节点、当前人、正式引用和原调用相符，撤回一方不准另一路补发，独立重开不能接收旧结果。[A-10](../docs/architecture/appworks-project-planning/project-governance-regression.md#a-10) 的配置页交 Vue 页、发布版本与生产验收仍须联合核实。起点 main `1fc20e40c224534fbe5092b8267bd69895a7f6d6` 干净，改前类型检查通过。

**后端与执行域**　按用户后发链接的《后端全景》（lowcode-jdk17 e1eccc1b5）核《接口目录》132、136 行与《前端开发入门》106 行。L1 GET /api/FormDesign/GetNavigationMenus/{sysId}/{beginNodeId} 给出本人树形菜单。L1 GET /api/Function/GetNavChildPermissions/{rowId} 按父节点取子功能。路由快照将后者指向 .NET，实际读取以当前域回包为据。两账号分别核同一配置应用。各读 47 个菜单项，其中 46 项打开方式 0，35 项为 Vue。编码目录各唯一命中，设计节点不在菜单，子功能中原键唯一且 granted 为 true。按原应用及各自 rowid 读回两个节点，核父子、场景和显示状态。两者均为方式 0，设计节点 URL 为空。引用依据是目录直接导入的设计组件和正式登记，未用同名、空 URL、子功能许可或相同键值推定页面。实服只读，未改 Java、未开 Node 服务。

**实现与复验**　可见原生入口取本人菜单与原节点交集。隐藏子页另经授权 DataView 查精确子键，拒绝非布尔、重复和错域。应用壳冻结节点、页面、场景与方式。目录固定被管理应用和编码目标，隐藏子页不能从地址栏自行装载。取消仅撤本次编辑，提交前和回传前再核。提交前撤权零派发，确认途中撤权保留已确认提示、零回传。关闭、父页重载或换域后原调用失效，重开独立核验。业务读写仍由原场景视图及个人数据权限决定。

**覆盖与后续**　原 66 项本地接通 53、部分接通 13、缺交付 0。10 包在表内全部本地接通。实服弹窗、已存编码的真实修改与多入口联合验收另核。其余 5 包见[逐项实施与验收顺序](plan-tree/00-appworks-plan.md#公共包剩余功能的实施与验收顺序)，13 项分别标出已提供的 API、可读证据、首个未证条件与接收人。现有服务不按路径同名推定适用，通用接口未读到行时区分执行域、字段和原记录。只读限制继续有效。

**验证与交接**　`pnpm run verify` 与 `pnpm run test:run --maxWorkers=5 --reporter=verbose` 均退出 0，根全量 958 文件 21,702 项通过，耗时 1651.79 秒。spark-app 独立类型检查和 142 项通过。`pnpm run verify:cross-layer` 原生会话 16 项、编码目录 17 项通过。定向 22 文件 423 项，调整签名后另验 3 文件 142 项。TypeScript 6.0.3 拒绝 11 组漏传、错传与误读。各组覆盖有交叉，不累加。 初始两个反例均失败。修复后曾误挡普通设计入口，收窄至内部节点身份。初次门禁拦下四个位置参数，将蓝图记录归入具名输入，撤下旧候选全量，不计通过。最终门禁含 2 条 AI 模型警告、92 条页面审查提示，均未命中本次改动文件。

**合同与清理**　自动登记 625 个端点、265 处静态消费，新增 GET 子功能按路径及方法均唯一匹配。ClassModel 重建 2011 份声明，核主清单、openChild、四个必需字段、两种打开方式与消费者。删除编码设计页地址参数回退，统一目录交付，更新两份场景说明和计划源码定位。仅主工作树，清理范围为本批可重建日志，保留现行计划与生成模型。三远端以交付时独立回读为准。

<a id="appworks-reference-1343"></a>

#### 第 1343 批 · 2026-12-29 AI 会话归属与字典定义复查

**工作令**　工作包 02、06、12、20，[维护字典值](plan-tree/03-06-07-02-resource-references.md#03-06-07-02-02)及[核引用变更](plan-tree/03-06-07-02-resource-references.md#03-06-07-02-04)。预算一个合并批。main 改前干净，三远端一致，类型基线通过。限资源引用包、字典场景、蓝图及 Excel 字典选用、AI 回执包和工作台恢复、对应测试和现行记录。Excel 按同一原定义拒绝采用已删除的输出，回执恢复只查原提交。按八个视图的原类型集中查定义，新选、提交前和原提交回读均核可见性及原归属。原定义消失、改挂或失权时不可借旧条目提交，其他可用来源与草稿保留。新实例独立查询，失联只复查。逻辑删除与业务停用分开。不改 Java，不开 Node 服务，实服只读。

**合并验收前补入的实服反例**　[原会话恢复](plan-tree/03-02-03-02-ai-candidates.md#03-02-03-02-10)在两个已授权会话均出现登录行键和会话归属键不一致。仍按一个合并批交付。只在 V1 核验中区分两键，当前人或服务归属变化均不得读旧会话，原项目重开要能核本人回传。保留平台登录键、企业和应用边界，不发起模型生成或正式写入。

**调用与依据**　按计划文件名先核 01-01-03-02。参考仓的 application-blueprint-root.ts 和 application-function-contracts.ts 分别把 FromId 设为应用键和本行键，不能用它授权另一工具。Base_NavigationInfo 的 60 个模型字段有 41 个输出，版本表 15 个字段全输出。原型正文版本与策划附件引用仍分开，不能由 VersionId 代填 planningAttachmentRef。

**03-02-03-02-10**　V1 的 TenantContext.current 先取 ID，缺值再取行键。会话按 user_id 查询，平台登录优先 ROWID。两个独立账号按本人会话列表各限一条，均查到 ID 与 ROWID 不同且 user_id 与 ID 相同。原工作台直接传平台行键，复现本人被拒和只变服务用户时旧入口未失效。采纳前、工具回传、重开与读取前后均核分开的身份。没有会话读取权时禁止显示或重发。两个账号按本人列表返回的原会话键分别只读复查详情。会话键、Agent 键、归属、状态、版本、消息计数在列表和详情均一致，详情均满足工作台快照的类型和取值范围。未请求消息内容、工具执行或生成，不据此认领任何工具回传。会话计数更新中的版本条件不证明蓝图修改也按预期版本写入。

**03-06-07-02-02、04**　两个独立账号在原企业和配置应用按 8 个类型键各执行一次 GetData 集合查询。均返回 8 个唯一键，删除值均为 0，7 个归属其他应用，7 个编码标记为空，键与必要字段无隐藏或脱敏标记。只核身份和字段可读性，未按归属应用推导授权。定义 26 个模型字段全部输出，条目 21 个字段有 13 个输出，物理表分别 27、22 列。条目删除标记未输出。按同一组键验证定义后才交付候选。重开刷新、保存前及回读各自查证，区分归属改挂、编码类型变更、缺定义和单项撤回。Excel 只扩展本次定义投影，失联仅核原字段回执。没有改动共享维护视图或系统字段保护。

**实施与复验**　旧版在定义撤回、删除、改挂三例中误放行，Excel 暂存引用遇到已删除定义仍会写入。改为按视图投影，避免把共享场景的字段要求扩散到数据空间。系统删除标记只在本次定义里检查，不加入原业务行捕获。清理绕过真实页面刷新的测试入口及重复模型。AI 身份分离反例在修复前 7 项失败。V1 包要求 conversationUserId，原标签页中仅含旧 userId 的工具定位不参与新核验。旧候选全量在新反例确认后终止，不计通过。合并版全量启动后修正 AI 身份检查的严格比较和可选链写法，原受影响用例尚未执行，另重跑 AI 包和宿主配对、策划页 80 项及根门禁。AI 包 431 项、资源引用包 135 项通过，两包类型检查与 lint 均通过。两组跨层配对为 AI 83 与宿主 37 项、字典 14 与页面 64 项。Excel、字典及数据空间 7 文件 211 项，工作台与公共入口 2 文件 89 项。TypeScript 6.0.3 拒绝 20 组漏传、错传和误读回包。结果有交叉，不累加。`pnpm run verify` 和 `pnpm run test:run --maxWorkers=4 --reporter=verbose` 均退出 0，根全量 958 文件 21,694 项通过，耗时 1607.81 秒。

**合同与交接**　625 个 API、264 处静态消费，仅更新自动登记行号。重建 ClassModel，核 2010 个文件清单及 8 个分片。V1 输入必填 6 项，选值引用必填 8 项，字段核验回包有 7 种状态。带回调的 OptionRequest 和 ReceiptReader 以 TypeScript 约束调用者，生成的 JSON Schema 未完整列出其必传键，不用于校验这些运行参数。全仓另有 50 处语义缺口、2 条 AI 模型警告和 92 条页面待审提示。66 项中 52 项本地接通、14 项部分接通。原工具持久操作、单条选值停用和跨应用历史撤销仍分别待核。原指令与核查表按忽略规则留在主仓，验收摘要入仓。仅清本轮可重建日志，不留凭据或实服响应原文。

<a id="appworks-approval-1342"></a>

#### 第 1342 批 · 2026-12-29 审批结束分支与原实例查证

**工作令**　工作包 16，[本人决定](plan-tree/03-07-07-02-decision-tracking.md#03-07-07-02-03)及[双方查证](plan-tree/03-07-07-02-decision-tracking.md#03-07-07-02-04)。预算一个合并批。main 改前干净，三远端一致，类型基线通过。限审批包、办理与历史查询、工作台场景、对应测试与现行记录。按服务原节点类型和人数条件接通无人员结束分支，普通分支不扩大范围。按原步骤与实例区分重复、冲突、分支完成和整笔结束。办理与独立重开核本人可读结果，失联只读复查，失权不复用。禁止推断并发胜者或业务签收。不改 Java，不开 Node 服务，实服只读。

**实现与依据**　参考后端 e1eccc1b5 的 FlowServiceImpl 第 3507、3714–3715、4257–4259 行返回结束节点 TYPEID 9 与 ExecUser(null, 0, 0, "0", nodeId)。参考前端 1147b00ee 的 flow-run-page.vue 可处理空名单。原审批包强制所有名单为数组，导致桌面和移动端无法打开这类办理选项。现仅在对应节点、零上下限且不可扩选时接收，提交明确空数组。普通候选、人员范围和权限约束保留。提交成功后页面重新查询原实例，原有行读取证明随之失效。现按原模型、实例和业务行在同一视图捕获新证明，失联保留原证明。原人和步骤前后核对，额外人员、分支及同人多步显式提示冲突。

**验收边界**　同一服务第 836–878、1063–1082、1258–1288 行分别处理结束条件、无人员记录、仍有开放步骤、实例结束及业务表更新。办理页通过 handlingInstance 重读原实例，接收双方另从本人新实例读取状态。空接收人、步骤已办、实例结束均不能证明原业务更新或签收。普通提交第 410–418、1012–1020、1051–1060 行有按键更新路径，第 467 行返回 ok。只读查证能说明可见后继、实际执行人与原选择是否相符，不能证明同人两次请求哪次生效。恢复时按原请求与步骤核正式并发有效次数、被拒一方、后继人实际办理及原业务消费。未在实服提交或改配置。

**验证**　旧实现新增反例 18 项失败。接收空候选后，4 个双端用例仍未查后继。真实 DataView 重读后旧行证明失效，改为确认后沿同一视图核原键取新证明，未决命令仍守原查询。只读回包与本地检查方法分开描述。重建 ClassModel，核对 2010 个分片清单和 6 个相关分片，交接结果 8 个业务字段均为必填。625 个后端接口、264 个调用点登记无变化。全仓另有 50 项语义缺口、2 条 AI 模型警告及 92 条页面待审提示。审批包类型检查、lint 和 13 项测试通过。主项目定向 4 文件 198 项通过。`verify:cross-layer` 审批包 13 项、主项目 116 项配对通过。TypeScript 6.0.3 拒绝 12 组漏传、错传及误用结果。`pnpm run verify` 退出 0。分离只读回包和实例检查后再次通过类型检查、lint 与模型核验。首次全量 21,688 项通过、3 项失败，均为旧节点选项断言漏了必传的 end。补齐明确预期，保留完整结构比较，该文件 4 项通过。`pnpm run test:run --maxWorkers=4 --reporter=verbose` 退出 0，958 文件、21,691 项通过，耗时 1702.71 秒。

**实服只读**　两次独立登录均匹配本人、企业、配置应用与唯一导航根。按工作台正式模型键、场景键和名称核 Base_DataModel，WFOBJ_FLOW 和 WFOBJ_FLOW_RELATIONLINE_STEP 各唯一。模型字段分别 22、42 项，物理列分别 23、43 项。办理实例需要的 4 个字段、后继需要的 11 个字段逐个同名唯一且设为输出，均以 rowid 为主键。实例用 status，步骤用 STATUS。阅读时间 ReadTime、执行时间 ExecutTime 和处理时间 ProcessingTime 不能单独确认哪次提交生效。仅查元数据，未读取审批正文，未提交审批或修改实服配置。本机默认登录返回业务码 1003，改用用户授权的独立会话。首次目录过滤缺少条件类型，发现返回范围不符即丢弃，按 DataViewFilter 的完整条件重新精确查询。未保存凭据或响应原文。

**范围**　未改 Java，未开 Node 服务。原 66 项中 52 项本地接通、14 项部分接通。将原办理页重复使用的实例替身换成实际视图，按原编号补反例和更新行号。原指令与核查表本机原位更新，验收摘要入仓，仅清理本批可重建的测试过程日志。

<a id="appworks-workflow-1341"></a>

#### 第 1341 批 · 2026-12-29 同行多次触发、后继步骤复查与在途变化

**工作令**　工作包 10，[触发](plan-tree/03-07-06-02-process-instance.md#03-07-06-02-02)、[交接](plan-tree/03-07-06-02-process-instance.md#03-07-06-02-03)和[退役](plan-tree/03-07-06-02-process-instance.md#03-07-06-02-04)。预算一个合并批。main 改前干净，三远端一致，类型基线通过。限流程包、原业务按钮宿主、运行记录与定义状态版本复核、对应消费测试和原记录。原事件被确认后，允许按新查询的新事件再次发起，禁止重发、换字段或跳过待核。后继接收人用原行的步骤执行键核同实例起点与原事件，缺权、歧义和换键中止。比较保存前后可见历史，发现期间已结束的执行变化时只复查不重写。不改 Java，不开 Node 服务，实服只读。

**改前事实**　[运行接口](../backend-api-contracts/endpoints.ts#L623)按定义发起。参考 Java e1eccc1b5 的 WorkflowServiceImpl 77–137、173–254、856–877 行表明手动与表操作均可按原业务键读取并执行。同步响应为起点输出，实例保存定义键和状态，步骤异步记录执行键、实例、节点和共用输入。条件决定是否沿连线继续。WorkflowTimeJob 47–62 行调用 runWorkflowTest，不能拿试跑代替部署调度证明。参考前端 1147b00ee 的 workflow-definition-page.vue 提供定义状态编辑，未给出按原操作确认停发的依据。

**触发**　原页面按模型、行和定义锁定一次派发，原行换事件后无法继续。[业务命令宿主](../src/platform-adapters/resources/shared/business-file-host.ts#L155)只在同步回包命中、事件唯一、实例成功、本人可见步骤没有未决矛盾时记录完成。下一次仍从原查询的同列取不同事件，再核本人标签、版本、原行、事件和确认。旧值、字段切换、失联和未绑定不放开。[同页两次触发](../tests/runtime/page/structured-config/catalog/formal-topic-pages.test.ts#L222)分别核两个实例，切回前次事件不派发。失联后即使查到实例也不补发。

**交接**　[后继入口](../src/platform-adapters/resources/structured-config/workflow-definition/business-run.ts#L302)显式选 lookup=step，原行的 executionField 提供步骤执行号。[正式查询](../src/platform-adapters/resources/structured-config/workflow-definition/instance.ts#L176)从该次执行取实例，按定义唯一起点及同实例起始执行查当时的事件，再复读原步骤和起点。[流程包](../packages/spark-process/src/instance.ts#L354)核对指定执行的归属、状态与输入。[发布按钮](../tests/runtime/page/structured-config/catalog/formal-topic-pages.test.ts#L357)在同一节点两次执行时只交付原行指向的一条。原输入不可读、起点重复、换实例和误传起始号均拒绝。保留历史标识，不传原事件值、业务正文或其他步骤。

**退役**　[保存前后](../src/platform-adapters/resources/structured-config/workflow-definition/instance.ts#L303)仍按原定义查 READY 和 RUNNING，另由[流程包](../packages/spark-process/src/instance.ts#L381)核本人可见总数与按原键排序的首页。两次在途查询之间已结束的执行也能引起差异。[跨页和同量换键](../tests/runtime/page/structured-config/catalog/formal-topic-pages.test.ts#L1207)出现差异后只读重核，保存仅一次。相同总数和首页不能排除后续页等量替换、权限盲区或并发启动。

**验证**　改前公共包 2 项、主项目 12 项反例失败。首次跨层核查发现夹具未启用分页，按原服务分页重验。编译检查发现总数报告标记可能缺失，只在明确返回时认可。重建 ClassModel，在 2010 个分片的清单内核四个源码分片，流程包四个类型的 22 项只读成员均有说明。625 个接口、264 个调用点已核，正式登记只更新运行调用行号。全仓仍有 50 项语义缺口、2 条 AI 模型警告和 92 条页面待审提示。流程包类型检查、lint 和 2 文件 19 项通过。主项目定向 3 文件 76 项通过。`verify:cross-layer` 流程包 13 项、主项目 194 项配对通过。TypeScript 6.0.3 在内存编译中拒绝 12 组漏传、错传和误读结果。`pnpm run verify` 退出 0。`pnpm run test:run --maxWorkers=2 --reporter=verbose` 退出 0，958 文件、21,683 项全部通过，耗时 3693.68 秒。

**待复验**　未修改 Java、未启动 Node 服务、未操作实服。运行方按部署的原请求核实际版本和正式调度的持久实例，按原定义及生效时点核并发启动与定时停发。技术步骤共享输入不能证明实际连线和签收。接收方按正式任务键核本人办理与原业务继续的记录。无新依据时按 03-07-07-02-03、04 接续审批决定和双方核收，普通分支与结束分支分别查证。

<a id="appworks-excel-1340"></a>

#### 第 1340 批 · 2026-12-29 Excel 转换后的直接键与原次登记恢复

**工作令**　工作包 12，[Excel 导入](plan-tree/03-07-05-02-batch-results.md#03-07-05-02-02)与[汇总及恢复](plan-tree/03-07-05-02-batch-results.md#03-07-05-02-04)，预算一个合并批。main 改前干净，三远端一致，类型基线通过。限批量包、原导入及复查入口和直接消费者。按正式执行规则核一行对应一行且不写主键的转换，新实例可复核原件和目标。按原凭据恢复同文件两次导入，核换批、重复标记、失联和作废。文件登记和逐行结果分开，恢复不重发。不改 Java，不开 Node 服务，实服只读。

**核对已有 API**　[即时配置](../backend-api-contracts/endpoints.ts#L1207)与[保存方案](../backend-api-contracts/endpoints.ts#L1232)的原调用都进入参考 Java e1eccc1b5 的 SheetDataServiceImpl.importExcelData。273–305 行在提交前按同一日志键写登记，成功返回文本。1663、1691–1704 行更新目标时改写日志外键。ImportLedgerWriter 35–78 行按文件和库表保存原写入量。ExcelTransformController 173–191 行的 preview 只做试算，e2e/results 只读专用测试表。不能用二者说明生产批次的逐行落库。参考前端 1147b00ee 的 excel-import/model/transform-rule-model.ts 用于对照规则类型和作用域。

**原件与目标**　原实现拒绝所有导入转换。按 SheetDataServiceImpl 192–209、809–814、1175–1196 和 ExcelTransformPipeline 106–161、710–712 的实际执行顺序，[批量包](../packages/spark-batch/src/excel-import/source-position.ts#L148)先核单明细、无过滤、直接可读文本主键。八类逐行规则中只有不写主键的组合可沿用原格。目标列为空时按来源列判断。改变行数的规则即使最终行数相等也不配对。[保存方案与即时配置](../tests/runtime/page/semi-structured/excel-import/excel-import-formal-editor.input.test.ts#L460)共用原件定位。

**同一行两次导入**　过去原行外键改写后查不回第一笔。[原行和参数行](../packages/spark-batch/src/excel-import/import-ledger.ts#L203)共用标记解析，按原用途核凭据、输入摘要、上传名、文件键和状态。[主项目](../src/platform-adapters/resources/semi-structured/excel-import/catalog/submission.ts#L59)按完整标记唯一查找，再依正式键复查登记及分表。新提交须取得本笔新外键。重开前原行已换批或明确为空时，[复查结果](../packages/spark-batch/src/excel-import/import-ledger.ts#L312)仅返回原登记，区分 different-log 与 no-log。[接收端](../src/platform-adapters/resources/semi-structured/excel-import/business-import.ts#L136)不再取现行目标或上传解析原件。重复命中、状态变化或核对期间换批均中止。

**验证**　改前公共包 10 项、主项目 6 项反例失败。[独立实例](../tests/runtime/page/semi-structured/excel-import/excel-import-formal-editor.input.test.ts#L626)两次导入同一文件，另开实例按第一笔已确认或回包失联的凭据核对，覆盖作废、重名和迟变。恢复没有第三次派发。重建 ClassModel 并核清单、CurrentTarget、原件定位与两个主项目分片。合同核对 625 个接口、264 个调用点。全仓仍有 50 项语义缺口、2 条 AI 模型警告和 92 条页面待审提示。批量包类型检查、lint 和 4 文件 52 项通过。主项目定向 3 文件 211 项通过。`verify:cross-layer` 分别用登记 28 项和原件定位 15 项配对主项目 47 项，均通过。TypeScript 6.0.3 在内存编译中拒绝 12 组漏传、错传和误读结果。`pnpm run verify` 退出 0。`pnpm run test:run --maxWorkers=2 --reporter=verbose` 退出 0，958 文件、21,670 项全部通过，耗时 3859.37 秒。

**仍待查证**　未修改 Java，未启动 Node 服务，未操作实服。导入方按原日志键核源工作表、行号、转换输出、目标主键或失败原因。先用同一输入拆到不同输出、不同输入合到同一输出各一笔，验证重开能逐项追溯。续办另核原操作的执行状态及允许范围。没有依据的行保持未知，不重发。原文件登记可查不代表以上两项完整。前序无新证据时按 03-07-06-02 接续事件、交接和退役，再核 03-07-07-02 审批决定和接收。

<a id="appworks-references-1339"></a>

#### 第 1339 批 · 2026-12-29 选项撤回与新旧实例重开

**工作令**　工作包 02、06，[核引用变更](plan-tree/03-06-07-02-resource-references.md#03-06-07-02-04)，预算一个合并批。main 改前干净，三远端一致，类型基线通过。限参考数据包和蓝图导航、桌面及宿主消费链，更新原计划的分项实施策略。提交前、确认后和重开按原查询验换键、失权、漏页、重选及交错回包。旧候选不得继续供选，不动业务草稿、无关视图或较新查询，恢复不重发。实服不写，不用不可见推断停用或删除。

**改前事实**　原选择器和独立复查是两次查询。[正式装配](../src/views/features/application/application-function-management/ui/blueprint-state/dev-state-workspace-runtime.ts#L133)按当前页面、项目及工作区代次查八个字典。独立查询已发现换键或丢行，原查询仍能返回可选，页面依旧显示下拉框。原测试还要求保留旧条目。[场景用例](../tests/app/dev/blueprint/navigation-dictionary-options.test.ts)核对原类型过滤和字段。参考仓 1147b00ee 的 packages/data/spark-api/tests/runtime-dictionary-options.test.ts 覆盖分页读取，不能由空页推断停用或正式撤销。

**实施**　[参考数据包](../packages/spark-reference-data/src/dictionary/consumer.ts#L268)在提交前及确认后按类型读全，按原生值、原键和标签对照该视图已展示的候选。分项结果仍按原业务行与字段交付。同一来源其他选项被撤回也停止新选。只让[原查询](../packages/spark-reference-data/src/dictionary/consumer.ts#L231)清空自身，新查询不受旧回包影响。改稿只终止该次提交。已确认的数据回读失败时按原提交恢复。[蓝图导航、桌面及宿主](../src/views/features/application/application-function-management/ui/blueprint-navigation/use-blueprint-navigation.ts#L47)接收清空事件，按业务字段权限展示原值，保留其他来源和未提交修改。刷新或离开后释放监听。

**验证**　改前 4 个包用例、8 个页面用例失败。首次跨层复验发现草稿更新误清候选、页面仍显示选择器，分别修复。[原页面和独立重开](../tests/app/features/application/application-function-management/application-function-page-entry.dimension-and-delivery.test.ts#L908)分别复现撤回与拒读，无业务写入。[确认后换键与不可见](../tests/app/features/application/application-function-management/application-function-page-entry.dimension-and-delivery.test.ts#L1062)只派发一次，按字段显示差异，旧选择器同时退出。刷新后的新查询不受迟回干扰。重建 ClassModel 并核对清单、DictionaryConsumer 和 BlueprintNavigationInput 分片。本次涉及文件未见语义缺口。服务合同核对 625 个接口、264 个调用点。全仓仍有 50 项语义缺口、2 条 AI 模型警告和 92 条页面待审提示。参考数据包类型检查、lint 和 9 文件 135 项通过。主项目定向 3 文件 38 项通过。`verify:cross-layer` 公共包 14 项、蓝图页 61 项通过。TypeScript 6.0.3 在内存编译中拒绝 12 组漏传、错传和误读结果。`pnpm run verify` 退出 0。`pnpm run test:run --maxWorkers=2 --reporter=verbose` 退出 0，958 文件、21,653 项全部通过，耗时 3658.70 秒。

**下一步**　未改 Java、未启动 Node 服务、未向实服写入。字典当前不可见不能证明历史停用。资源与业务责任方按原业务版本、原授权范围及生效时间，分别核不可见依赖、导入引用与维度绑定的已开实例和新实例。前序无新证据时按 03-07-05-02-02、04 先核同文件两次导入的源行、转换、目标键及逐行续办，再验流程和审批。模型可读性仅限制相应用途的实服验证。

<a id="appworks-dimension-1338"></a>

#### 第 1338 批 · 2026-12-29 启用维度规则的原定义与结果复核

**工作令**　工作包 07，[维度定义](plan-tree/03-06-07-02-resource-references.md#03-06-07-02-03)与[引用变更](plan-tree/03-06-07-02-resource-references.md#03-06-07-02-04)，预算一个合并批。main 改前干净，三远端一致，类型基线通过。限参考数据包、规则编辑和直接消费者。用两个执行域的同名异键、版本或期间变化、原结果被替换、失联及只读重试核对原批归属。派发前有冲突保留草稿，已确认后复查失败不重发。实服保持只读，不推断历史归属。

**业务事实**　[正式台账场景](../config/pages/structured-config/dimension-ledger/pagedata.json#L18)当前投影仅提供结果行键、来源绑定键和删除标志。参考项目 `1147b00ee` 的 `packages/data/spark-api/src/dimension/projection-versions.ts` 第 319、342 行写入和核对的是来源绑定版本。相同目录 `runtime-api.ts` 第 690、691、717 行分别读来源应用、节点和目标定义。对照参考 Java 仓 `e1eccc1b5`，未取得业务发生时所用定义版本与原归属的对应证明。上述字段不能推导正式部署、企业公共或应用私有归属。

**实施**　[公共包](../packages/spark-reference-data/src/dimension-rule-activation.ts#L181)按原规则、账套和每个结果行键核对取码方式和原码，查询唯一事件。启用前查未编辑的结果和原规则。首次确认及失联恢复后按原范围独立复查，不用重查结果替换原批。固定编码按正式定义键、版本及有效期比对。按字段取码保留路径。同一事件允许多个来源，[复核时](../packages/spark-reference-data/src/dimension-source-binding.ts#L99)至少一项原应用、节点、模型或平台合同、绑定键、版本、载荷及期间仍匹配。[规则编辑器](../src/views/features/data-platform/structured-config/dimension-definition/ui/dimension-rule-editor.vue#L340)对已启用且无待处理修改的规则提供只读入口，改稿、换域或再查失败即清除旧结果。核验结果不授予权限。[暂存原值复查](../packages/spark-reference-data/src/dimension-rule-activation.ts#L186)仅按本次暂存行键重查原归属与变化前的字段。编辑器沿用 DataSet 的原草稿核对，不再自行序列化整行。

**验证**　原实现复现 14 个业务反例，另有 3 项查询次数断言失败，独立重开缺原入口。[交错更新](../tests/runtime/application/dimension/dimension-rule-editor.test.ts#L953)覆盖同码换键、换应用、节点、版本、事件、期间、账套、增改结果、撤权和失联。已确认的原回执只复读，未确认时仍只核原批。[独立重开](../tests/runtime/application/dimension/dimension-rule-editor.test.ts#L1028)首次查到旧定义，新版生效后再查改为新键及新版。收窄权限或改稿后原结论不再显示，整个核对过程零写入。暂存替换行原先会被当成原查询行拒绝。现已覆盖暂存字段与回读不符、原值变化、跨账套、撤权及核验期间改稿。正式重建 ClassModel 并核对清单、公共包和消费分片，补齐三处本批新增的声明说明，本批文件没有语义缺口。625 个接口、264 个调用点核验通过。全仓仍有 50 项语义缺口、2 条模型警告，页面待审提示由 94 条降为 92 条。参考数据包类型检查、lint 和 9 文件 132 项通过。主项目定向 3 文件 236 项通过。`verify:cross-layer` 公共包 36 项、规则编辑页 116 项通过。TypeScript 6.0.3 在内存编译中拒绝 12 组漏传、错传和误读结果。`pnpm run verify` 退出 0。`pnpm run test:run --maxWorkers=2 --reporter=verbose` 退出 0，958 文件、21,648 项全部通过，耗时 3769.34 秒。

**仍待核**　未写实服、未改 Java、未启动 Node 服务。业务与维度责任方须用已有原业务键、定义键、对应节点及发生时版本核公共或私有归属，按原应用和消费人重开，验证同名异键、跨期、正式撤销与历史解释。当前可用来源的交集不能证明实际执行业务的是其中哪一个。前序无新依据时按 03-06-07-02-04 接续已开实例下次调用及新实例的原引用撤销。

<a id="appworks-dictionary-1337"></a>

#### 第 1337 批 · 2026-12-29 字典编码并发与选值分项复核

**工作令**　工作包 02、06，[维护字典值](plan-tree/03-06-07-02-resource-references.md#03-06-07-02-02)及[原选值撤回](plan-tree/03-06-07-02-resource-references.md#03-06-07-02-04)，预算一个合并批。main 改前干净，三远端一致，类型基线通过。限参考数据包、原字典工作区、蓝图导航与桌面宿主消费者及测试。用两个工作区交错验证同码、换键、改名、权限变化及同批多项，冲突保留修改，已确认的保存只复核，不重复提交。不写实服。

**事实与边界**　参考项目 `1147b00ee` 的字典编辑和导航选用帮助定位消费入口。当前[场景](../config/pages/data-platform/data-dictionary/pagedata.json#L20)按类型查正式模型。只读对照参考 Java 仓 `e1eccc1b5` 的 `data/heec/mysql-init/platform-schema.sql` 第 6100 至 6127 行，物理键与删除标志不能充当业务行键和停用依据，未见适用于本次改码的唯一约束。未访问实服。该结论限所读版本，不推断部署行为。

**本地实施**　[维护工作区](../packages/spark-reference-data/src/dictionary/workspace.ts#L405)沿原 DataView 对定义与同类型条目分别独立查询。调整类型、改码或新增时核应用、原编码、原字段权限、同类型占用和原草稿。按接收类型折算编码，仅为本次改码或移除让出原值。未改编码的旧重复不妨碍改名。原 DataSet 仍是唯一提交入口。[选值合同](../packages/spark-reference-data/src/dictionary/consumer.ts#L157)要求业务行与字段，提交前复核，确认后按原顺序逐项回读。同一视图合并读取。[蓝图、桌面及宿主](../src/views/features/application/application-function-management/ui/blueprint-navigation/blueprint-node-save.ts#L54)按字段提示，不返回条目内容，结果失联只核原提交。

**验证**　旧实现 9 个新增用例失败。修复后[两工作区](../tests/runtime/page/dictionary/workspace-numeric-codes.test.ts#L96)复现另一人先写入等值编码、改应用、改类型、失权与改稿。拦截后可改正，再由独立工作区重开。另核空字典切换类型与暂存原值变化。[主项目](../tests/app/features/application/application-function-management/application-function-page-entry.dimension-and-delivery.test.ts#L1062)同一笔导航提交同时报告换键和不可见，只写一次。重建 ClassModel 并检查清单及四个分片。本次核对 625 个接口和 264 处静态调用。原有 50 项声明语义缺口、2 条模型警告和 94 条页面待审提示仍在，本批文件未命中。参考数据包类型检查、lint 和 9 文件 131 项通过。定向 10 文件 251 项通过，再补两项后编码专项 17 项通过。定版 `verify:cross-layer` 公共包 11 项、主项目 59 项通过。TypeScript 6.0.3 在内存编译中拒绝 11 组漏传、类型错误与回包误用。`pnpm run verify` 退出 0。`pnpm run test:run --maxWorkers=2 --reporter=verbose` 退出 0，958 文件、21,625 项全部通过，耗时 3613.54 秒。

**待核与接续**　字典方用正式原类型、原键核历史可读、明确停用和撤权。引用方提供正式撤销范围与不可见依赖，按旧实例下次操作及新实例分别复验。前端复查至服务落库之间仍可能有另一笔提交，需同码竞争的原次服务回执与独立回读证明唯一性。本次未改 Java、未开 Node 服务、未写实服。前序没有新证据时按 03-06-07-02-03 续核维度发生时版本和原归属。

<a id="appworks-ai-1336"></a>

#### 第 1336 批 · 2026-12-29 策划中断按原调用与采纳节点核验

**工作令**　工作包 02、20，[中断后恢复](plan-tree/03-02-03-02-ai-candidates.md#03-02-03-02-10)，一个合并批。main 改前干净、三远端一致、类型基线通过。限 AI 与项目模型包、宿主回传、策划与原工作台及测试。核回传准备、消息已落库与蓝图保存后三种中断。刷新后核同一工具的参数、结果与本次节点，查无、冲突或换域不误清、不重发，不用现值认定原提交。不写实服。

**首处差异**　从 00 总目标按文件名核过导航、策划附件和并发修改，没有新的发布、修订或服务裁决依据。继续核中断恢复。旧调用在建立回传连接后才登记，人工采纳进入蓝图写入后至回传前缺定位。下一组指令也会清除前组。第二轮业务命令与模型子轮次编号不同，直接比本地轮次会找不到原工具。

**合同依据**　参考 Java e1eccc1b5 的 AgentChatService 第 233–249、285–325、365–398 行。当前宿主采用服务会话和受理轮次，前端工具另有待处理轮次。服务先保存助手指令，再派工具。追加先移除待处理项，再保存工具结果并续跑，追加成功与生成答复分开。ConversationStore 第 284–298 行的消息没有原策划子轮次，另一套同路径控制器的单工具接口不能补作本调用的回执。参考仓 1147b00ee 的应用功能页 use-application-function-page.ts 第 3139–3171 行用本地修订控制建树，不提供原次保存证明。

**本人身份如何核**　[前端登录](../src/platform-adapters/api/platform/lowcode-platform-api.ts#L273)优先 ROWID，其次 ID。参考 Java 的 UserInfo 第 18–25 行把两者分开声明，ConversationStore 第 256–258 行按 rowId 记会话，TenantContext 第 33–38 行取 ID 优先。V1ConversationStore 第 28–32 行和 V1TurnStore 第 71–75 行都核 user_id。先在既有授权会话比较两字段是否存在且一致，再按同一会话键和本人结果核对。缺项、不同或不可读时不做别名匹配，不据此断言部署必然失败。旧服务先把待处理轮次置为 2，再追加结果，这个状态也不能当生成终态。

**从业务调用到独立重开**　[策划采纳](../src/services/project-planning/project-planning-ai-runner.ts#L351)在原命令开始时同步登记，未开始的候选不入账。[宿主](../src/services/ai/ai-turn-bridge.ts#L204)按会话、受理轮次、工具轮次和调用号配对。回传前一次替换原组摘要。没有结果须显式传空标记，参数和结果不能漏传。标签页只保存身份、字段名和摘要。[AI 包](../packages/spark-ai/src/agent/conversation/turn/ai-tool-receipt.ts#L199)前后比对会话头，逐项核首条需求下的原指令、参数和结果，只沿完整连续指令看答复。未收到答复、已换域或失联不靠重发恢复。[项目模型包](../packages/spark-project-model/src/io/blueprint-batch-readback.ts#L349)定义候选命令，主项目差异计划复用。新工作区在本人原企业与应用、原项目租约中通过[独立视图](../src/platform-adapters/resources/shared/ai-tool-recovery.ts#L134)限项目与正式行键读取，核父键、权限及目标字段，不覆盖未提交编辑。[工作台](../src/views/features/application/application-function-management/ui/blueprint-state/dev-state-ai-run-state.ts#L100)分别展示消息、连续答复和节点现值，原保存由蓝图账本确认。

**验证**　旧实现复现参数被替换、不同需求串接、缺答复和等待连接时丢失定位。修复[第二轮采纳](../tests/app/services/ai-host.test.ts#L559)与[七种重开情形](../tests/app/dev/dev-state-project-planning.test.ts#L402)。回归发现字段不符被误归为不可读，已恢复原回读对两种情况的区分。公共入口按现有规则收拢准备与恢复操作。正式再生 625 个接口与 264 个调用点，只有 2 处消息查询与 8 处测试源码行号变化。重建 ClassModel 并核对原参数、答复、候选、差异命令和宿主结果的模型分片，本批文件没有语义缺口。全仓原有 50 项语义缺口、2 条模型警告和 94 条页面待审提示仍单列。`pnpm run verify` 退出 0。AI 包类型检查、lint、39 文件 431 项通过，项目模型包类型检查、lint、12 文件 472 项通过。两次 `verify:cross-layer` 分别通过 AI 包 83 项与宿主 37 项、项目模型包 13 项与工作台 80 项。主项目定向 7 文件 522 项通过。收拢公共入口后另验 2 文件 143 项。TypeScript 6.0.3 拒绝 15 组漏参、错传及误用结果的编译反例。`pnpm run test:run --maxWorkers=2 --reporter=verbose` 退出 0，958 文件、21,613 项全部通过，耗时 3145.55 秒。

**仍待核**　未访问或写入实服，未改 Java，未启动 Node 服务。会话责任方须用本人既有记录核部署用户映射、受理轮次及工具子轮次与持久操作、生成终态的对应。保存责任方须把原次回执关联到候选和逐节点受理结果。用同值不同次的两笔验证，节点相符不能代替原回执。没有新输入时按 03-06-07-02-02 接续字典旧值与新选，核同值异键、改名、停用和撤权。

<a id="appworks-ai-1335"></a>

#### 第 1335 批 · 2026-12-29 策划多节点修改按原行核对冲突与回执

**工作令**　工作包 02、20，[核交付授权](plan-tree/03-02-03-02-ai-candidates.md#03-02-03-02-06)，一个合并批。main 改前干净，三远端一致，类型基线通过。限项目模型包、蓝图工作区和对应测试。两个工作区从同一原值编辑，派发前发现冲突不提交，派发后逐项核对原项目、父键、节点和字段。缺原批回执不得用现值放行，重查不得重发。不写实服。

**断点**　从 00 总目标按文件名核到导航和 AI。前序无新的入口或正式修订依据，按既有顺序复现同版编辑。纯修改以前只核保存数和首个字段差异，受理标记早于计数检查。计数异常后再次保存有机会凭现值确认。策划窗口的逐项查证只覆盖新增与混合批次。

**依据**　[策划修改](../src/services/project-planning/project-planning-agent-workflow-binding.ts#L526)在人工决定后按同父叶节点暂存，多个节点用一次 DataSet 提交。[原查询回执](../packages/spark-data/src/strategies/query-save/query-save-receipt-delegate.ts#L38)先按键匹配修改行，DataSet 给调用方的汇总数不能分派给单行。参考 Java `e1eccc1b5` 的 BasicFunServiceImpl 第 1139–1163 行按主键更新并追加 changed，未见按预期修改版本拒绝的条件。VersionId 为发布指针，不送作修改版本。参考仓 `1147b00ee` 的应用功能页 use-application-function-page.ts 第 3139–3171 行用 treeAiSaveRevision 约束界面有效期，提交的是 createNodes，不能据此推定服务会比较原行版本。

**实际消费**　[项目模型包](../packages/spark-project-model/src/io/blueprint-batch-readback.ts#L218)从原 DataView 固定项目、正式键、父键和逐字段原值与目标，应用编辑后核对暂存差异。派发前[独立视图](../src/platform-adapters/project/blueprint-workspace/blueprint-workspace-save.ts#L175)限原项目与本批键，无缓存读本次字段。已变化就保留草稿，普通保存同样复核。原批受理须核唯一视图、动作和计数。[工作台](../src/views/features/application/application-function-management/ui/blueprint-state/useDevState.ts#L370)沿原租约查证，原日志未知时只用 verifyViewSave 且要求原回执，未获确认时独立读取现值也不能以此放行。回执成立才刷新原视图，逐项相符才释放。新增、混合与纯修改共用逐项结果，不返回字段值。没有新写入口。

**验证**　改前[双工作区与逐项核验](../tests/app/dev/dev-state-blueprint-workspace.test.ts#L669)六项均失败。改后覆盖两人从同一版出发、次批单行冲突、乱序回执、一项相符另一项冲突、字段不可读、计数不符、失败带正数和失联。重复核验未再写入。[原回执找回](../tests/app/features/application/application-function-management/application-function-page-entry.entry-and-data-space.test.ts#L644)后允许本批完成，旧按钮不能确认下一批。合并回归发现拖动树节点误走同父字段修改。仅换父键、调顺序时沿移动路径，[取消后保存与失联核验](../tests/app/services/project/blueprint-workspace-dataview.test.ts#L385)均复验，普通字段修改仍核原值。重建 ClassModel 并核对 BlueprintUpdateBatch 类型、账本、保存和工作台模型。原有 50 个语义缺口、2 条模型警告和 94 条页面待审提示仍单列。`pnpm run verify` 退出 0。项目模型包类型检查、lint、12 文件 471 项通过。跨层验证包内 12 项、工作台 71 项通过。策划、页面与公共入口 5 文件 317 项通过。TypeScript 6.0.3 拒绝 11 组漏参、错传及误用结果的编译反例。首轮根全量 21,593 项中移动节点 2 项失败。修正分流后，工作区、移动和功能页 3 文件 229 项通过，跨层复测 12 项和 71 项通过。定版 `pnpm run test:run --maxWorkers=2 --reporter=verbose` 退出 0，958 文件、21,593 项全部通过，耗时 2508.89 秒。

**仍待核**　未访问或写入实服，未改 Java，未启动 Node 服务。预检与更新之间仍可能有另一提交。保存责任方须按同一原版本、两次均已过预检的操作，提供实际更新条件、分项受理或拒绝回执及重开结果。未取得该依据时不把现值差异写成服务已裁决。无新证据时接续 03-02-03-02-10，核派发前、写消息后、保存后三处中断。

<a id="appworks-ai-1334"></a>

#### 第 1334 批 · 2026-12-29 项目策划发起前核实节点材料与个人原件

**工作令**　工作包 02、20，[固定人工决定](plan-tree/03-02-03-02-ai-candidates.md#03-02-03-02-02)，一个合并批。main 改前干净，三远端一致，类型基线通过。限文件包、策划文件 DataView、工作台与策划运行器及对应测试。节点需求、场景或引用换版不得沿用窗口决定。个人原件可按原键只读复核，异常撤下确认，不重传，不代替项目绑定。不写实服。

**断点**　按计划文件名先核导航再核 AI。未见新的弹窗与嵌入目标来源。沿第 1331 批同名换件和材料换版的测试入口查到，窗口只展示项目级输入，运行器先同步正式树，再固定节点范围。项目要求未变时，新节点与原节点的换版可能未展示就参与策划。个人原件核对成功后释放读取器，状态版本只在单次核验内可比，旧文件 ID 仍随候选展示。

**依据**　[项目输入](../src/services/project-planning/project-planning-agent-workflow-binding.ts#L312)按已有入选规则组装，空白节点与有引用节点分开。节点 VersionId 是发布指针，需求原型版本也不能替代附件版本。参考 Java `e1eccc1b5` 的 AiFileApplicationService 第 149–158 行核本人及可读状态，AiFileResponse 的 statusVersion 是处理状态版本。[登记详情](../backend-api-contracts/lowcode-endpoint-ledger.json#L1514)与[原件下载](../backend-api-contracts/lowcode-endpoint-ledger.json#L1544)可按本人文件键分别读，不提供项目修订的采用证明。

**实际消费**　[工作台](../src/views/features/application/application-function-management/ui/blueprint-planning/ProjectPlanningDocumentImportDialog.vue#L47)按本轮节点展示标题、正式键、场景、需求及附件引用。[运行器](../src/services/project-planning/project-planning-ai-runner.ts#L215)重读树后复用原节点及命令范围比较，在激活工作流前核对已审材料。工作区改后还原、同名新键、节点缺失或换版都须重开。去掉窗口的一次性附件覆盖。窗口命令同时要求原 DataView 和审查依据，额外指令与覆盖范围在[类型和脚本入口](../tests/app/services/project-planning-ai-runner.test.ts#L872)均拒绝。

[文件包](../packages/spark-files/src/registered-file.ts#L44)固定本次选择的原字节和最近核到的处理状态，每次重新读登记、下载、再读登记。即使下载中断，已见版本也不能回退。[原件 DataView](../src/platform-adapters/resources/shared/planning-file-resource.ts#L83)沿原租约复用读取器。重查期间及失败后撤掉可复制的旧确认。个人件不替代项目材料，关闭释放已确认件，未知登记保留只核原次的限制。展示逻辑归入原工具展示模块。

**验证**　改前新增 4 个反例均失败。改后[工作台](../tests/app/dev/dev-state-project-planning.test.ts#L199)覆盖登记后与已有原件重查、撤权、退版、恢复、重开同名节点。修正测试的会话身份、节点类型和重复条件，保留真实权限校验。重建 ClassModel 并查原件读取器、策划窗口与工作台消费分片。首次门禁指出接口消费行号过期，正式生成后仅 3 处行号变更，625 个端点及 264 处消费不变。原有 50 个语义缺口、2 条 AI 模型警告及 94 条页面待审提示。`pnpm run verify` 退出 0。文件包类型、lint 和 22 项测试通过。跨层文件包 17 项、工作台 73 项通过，运行器、页面与公共入口 3 文件 250 项通过。TypeScript 6.0.3 拒绝 16 个参数与回包误用反例。`pnpm run test:run --maxWorkers=2 --reporter=verbose` 退出 1，958 文件共 21,585 项，21,584 项通过，耗时 2425.82 秒。数据空间设计页切换数据库视图用例在 12,675 毫秒时报错，超出原 10 秒限制。随后用 `pnpm exec vitest run --maxWorkers=1 --reporter=verbose` 只复测 data-space-design-page.entry-source-binding.test.ts，退出 0，原文件 45 项通过，该例 2136 毫秒。未改该文件及超时配置，首次超时原因未定。

**仍待核**　未写入或访问实服，未修改 Java，未启动 Node 服务。需求与文件责任方须按同一需求修订和正式附件引用读出对应原件及版本，再由本人独立重开，验证同名换件和撤权。核对本轮 Agent 实际采用的材料前保留部分接通。不得将个人登记键回填项目引用。下一项按原编号核 03-02-03-02-06，先比对同版并发时逐对象的条件与回执。

<a id="appworks-approval-1333"></a>

#### 第 1333 批 · 2026-12-29 从发起步骤和汇合双方查证审批交接

**工作令**　工作包 16，[双方查证](plan-tree/03-07-07-02-decision-tracking.md#03-07-07-02-04)，一个合并批。main 改前干净，类型基线通过。限审批包、工作台实例字段、原历史查询及业务与运行详情的消费验证。原申请人从首步核后继，汇合双方仅展示自己可查的来源或后继，撤权后撤回。只读，不重发审批，不改变服务和授权。

**断点**　按计划文件名核当前证据。导航与 AI 的原引用、公共资源的版本、导入的源行转换和数据流程的受理键未取得新映射。回到第 1317 批的申请人样本，发现当时只点后一步。若申请人点自己的发起记录，原查询和包同时拒绝空前序，历史请求发不出去。汇合回包已有多条来源，原先只给总数。历史投影视图单独释放时，旧结果也未撤回。

**合同**　参考 Java `e1eccc1b5` 的 FlowServiceImpl 第 194–207、230–249 行将当前人写入实例 CrtUserID，按分支创建已办的自收发发起步骤。WFOBJFLOWRELATIONLINESTEP 第 427–462 行将该类步骤的 LastStepID 初始化为空字符串。FlowController 第 40–45 行与[登记接口](../backend-api-contracts/lowcode-endpoint-ledger.json#L3664)使用原步骤键。FlowHistoryService 第 27–46 行只准原步骤收发人查图。FlowHistoryGraphBuilder 第 90–100、121–149、218–243 行按主来源和贡献来源交付 FLOW、MERGE，与退回引用分开。参考仓 `1147b00ee` 工作台 workbench.ts 第 55 行的 createuser 过滤仍用于列表，不能代替实例的 CrtUserID。

**实际消费**　[原流程实例](../config/pages/workflow/flow-workbench/pagedata.json#L392)带回创建人。[原行查证](../src/platform-adapters/resources/system/workflow/manage/flow-run-page/query/history-binding.ts#L49)只在明确空前序时复核本人创建人字段。[审批包](../packages/spark-approval/src/step-handover.ts#L264)核同一业务实例和步骤。仅图与原行明确空前序、创建人与收发人一致、普通已办且图无主入边时，交付无前序的发起记录。历史图不完整或存在问题时仍拒绝。汇合需唯一主来源和明确贡献边，已办状态与步骤键相符。接收方核本人可读的来源，贡献方核后继，不冒领普通交接。业务详情、运行详情和办理页共用[本次交接结果](../src/views/features/workflow/flow-runtime/use-flow-step-handover.ts#L46)，任一证据视图释放即撤回。未新增业务接口、数据副本或命令。

**验证**　[挂载反例](../tests/runtime/page/structured-config/workflow/flow-run-detail/bus-flow-detail-page-mount.test.ts#L308)改前 7 例失败，另复现单独释放历史视图后旧内容残留。改后核首步、汇合双方、换人、隐藏、迟回和撤权。包内反例拒绝未办贡献步骤。首次静态检查发现两处冗余判断，简化后通过。首次 39 文件 762 项中，桌面与移动端 2 例的历史图缺少来源状态。按正式回包补齐[原样本](../tests/runtime/page/structured-config/workflow/flow-run-page/flow-run-page-mount.test.ts#L329)，两端另验不可见人员不显示。复测覆盖同一收集范围的根全量。重新生成 ClassModel 并核 2,009 个分片及审批范围、来源和后继结构。已有 50 个语义缺口、2 条 AI 模型警告及 94 条页面待审提示。接口检查覆盖 625 端点和 264 处消费。`pnpm run verify` 退出 0。审批包类型、lint、11 项测试通过。跨层审批包 11 项、业务及运行详情 63 项通过。办理页双端、接口、场景与公共入口 4 文件 132 项通过。TypeScript 6.0.3 拒绝 12 个漏传、错传或误用回包的编译反例。`pnpm run test:run --maxWorkers=2 --reporter=verbose` 退出 0，958 文件、21,569 项全部通过，耗时 2317.80 秒。

**仍待核**　仅在本地使用受控回包。未请求实服，未改 Java，未启动 Node 服务。审批服务方须按同一原操作核普通分支并发结果和有效次数。FlowServiceImpl 第 836–847 行的结束节点条件更新不覆盖第 1012–1020 行按行键写的普通路径。由后继人在独立会话按原任务核签收，业务方核原业务行何时凭这笔决定继续。

<a id="appworks-dictionary-1332"></a>

#### 第 1332 批 · 2026-12-29 蓝图八个字典分项读取和历史值显示

**工作令**　工作包 02、06，[03-06-07-02-02、04](plan-tree/03-06-07-02-resource-references.md#03-06-07-02-02) 一个合并批。main 改前干净，类型基线通过。限 spark-reference-data、蓝图导航、桌面与宿主的字典消费、回读及用例。一项读取失败时只停该项选用，按原行权限保留历史显示，其他有效字段可选，切域弃用旧候选，复查失败不丢原处理方式。

**定位**　顺序核导航发起引用和 AI 附件、版本、持久操作，无新的正式映射。按第 1331 批的原字段与改选反例复查公共资源。原实现读八个视图时抛出首个异常，导航隐藏全部选项，桌面和参数表单却可能仍绑定上批结果。宿主重选先清 type 再刷新，拒读或空集导致草稿丢值。

**依据**　参考仓 `1147b00ee` 的 use-application-function-page.ts 第 1312–1332 行分别载入导航、桌面及宿主选项，第 2787–2788、2861–2862 行将 type、name 分开读写。现行蓝图通过同一 DataView 的原文档合并，保留其他成员。参考 Java `e1eccc1b5` 的 DictData 定义 rowid、typeid、val、txt。platform-schema.sql 第 6100 行的 _Base_DictData 有删除标记，未核到正式停用依据。没有借用其他表的 Status，也没有把本人查不到解释成删除。沿用[已有场景](../config/pages/data-platform/data-dictionary/pagedata.json#L20)及各自的 DataView，不新增接口、物理表或权限。实服保持只读，本批未请求，未改 Java 或启动 Node 服务。

**接通**　[字典消费](../packages/spark-reference-data/src/dictionary/consumer.ts#L414)按完整视图键、原实例和查询代次交付 ready、empty、unavailable。[宿主装配](../src/views/features/application/application-function-management/ui/blueprint-state/dev-state-workspace-runtime.ts#L129)核项目与工作区。清掉旧候选后，[导航](../src/views/features/application/application-function-management/ui/blueprint-navigation/blueprint-navigation-config.vue#L29)和[桌面](../src/views/features/application/application-function-management/ui/blueprint-navigation/blueprint-desktop-dialog.vue#L25)按本次可选结果装配选择器，其他字段绑定原业务行只读值。[复合参数](../src/views/features/application/application-function-management/ui/blueprint-navigation/blueprint-nav-host-dialog.vue#L37)的两个成员仍合并回同一 JSON 列。仅刷新处理方式时，[重选](../src/views/features/application/application-function-management/ui/blueprint-navigation/use-blueprint-nav-host.ts#L227)核有候选、原视图、原行、编辑权限及草稿未变后才清空类型。

**反例**　[处理方式](../tests/app/features/application/application-function-management/application-function-page-entry.dimension-and-delivery.test.ts#L392)拒读、空结果与期间改稿改前三例均失败，改后保留原输入，重试只移除类型。[属性名称](../tests/app/features/application/application-function-management/application-function-page-entry.dimension-and-delivery.test.ts#L459)在原表单拒读后可编辑，恢复时未提交的名称仍在。桌面与导航分别复验旧结果残留时的只读显示和恢复。按正式原类型核停用值、按业务原引用查历史版本和不可见依赖后，再在已开及新实例分别复验。没有补造历史标识。

**合并验收**　首次架构检查拦截未声明的 spark-utils 依赖。改用包内同类错误的处理方式并对未知异常给出固定提示，单独复验架构通过。ClassModel 重新生成 2,009 个分片，复核字典请求、状态及读取器，既有 50 个语义缺口未增加。625 个端点和 264 处静态消费检查通过。AI 模型仍有 2 条警告，页面检查列出 94 条待审提示。`pnpm run verify` 退出 0。spark-reference-data 类型检查和 131 项测试通过。跨层字典包 11 项、蓝图主项目 58 项通过。公共入口、工作区、蓝图页面与 Excel 引用等 9 文件 459 项通过。TypeScript 6.0.3 拦截 12 个漏传、错传和误用回包示例。`pnpm run test:run --maxWorkers=2 --reporter=verbose` 退出 0，958 文件、21,558 项全部通过，耗时 2442.74 秒。

<a id="appworks-strategy-1331"></a>

#### 第 1331 批 · 2026-12-29 公共包剩余 14 项的接通策略与定向验证

**范围**　工作包 01、02、04、06、07、10、12、16、20。按用户要求设计完整解决步骤，预算一批。以主仓 main 的 `9c8348c57ccf440c0a2d569f8faf0d34c58a50b7` 为基线。沿[原编号与测试入口](plan-tree/00-appworks-plan.md#公共包剩余功能的实施与验收顺序)列出本地反例、可复用的调用、只读取证责任及关闭条件。只调整执行指引和验收记录，业务源码、测试与工作包分母不变。

**查证结果**　[第 1324 批](#appworks-excel-1324)只读证据限当时应用和两会话。四个来源影响 Excel 2 项和流程 3 项的部分回读，另外 9 项独立。参考 Java `e1eccc1b5` 的 SheetDataServiceImpl 第 289 行在单文件 Excel 路径两次传入同一 logId，ImportLedgerWriter 第 47–63 行分别记录文件号、批号和分表写入量。流程在途查询只用实例，事件回读另核起点定义与节点输入。FlowServiceImpl 第 836–846 行结束分支锁实例并核条件，普通分支第 1012–1021 行按步骤键写，仍需核同笔并发决定。参考仓 `1147b00ee` 的 DimensionSourceBinding 第 157 行解析绑定版本，不能证明业务使用时的版本。以上源码未证明部署行为。

**验证**　`pnpm run typecheck` 退出 0。六包按 `pnpm --filter @spark-appworks/<包名> exec vitest run --maxWorkers=1 --reporter=verbose <用例路径>` 定向验证，spark-app 20、spark-ai 94、spark-reference-data 69、spark-batch 43、spark-process 12、spark-approval 9，13 文件共 247 项。主项目 `pnpm exec vitest run --maxWorkers=1 --reporter=verbose <用例路径>` 覆盖业务入口、建模、发布、回读及恢复，20 文件 1,396 项。七组均退出 0，合计 1,643 项通过。`pnpm run verify` 退出 0，文档门禁覆盖 255 个文件。AI 模型检查仍有 2 条警告，页面检查有 94 条待审提示，均未阻断门禁。这些是现有用例，新增验收场景仍按原编号逐项举证。代码和测试收集范围未变，根全量沿用[第 1330 批](#appworks-ai-1330)同一代码结果，本批未重跑。

**接续**　原 66 项仍为 52 项本地接通、14 项部分接通、0 项缺交付。先查同页两个入口的原目标引用。无新输入时继续处理下一个有实际差异的编号。遇到能复现的前端缺口，修主责包与实际消费路径。模型可见后按各自原键独立核验，审批无需等待四个模型。当前未访问实服，未修改 Java 或启动 Node 服务，未增加计划副本或测试产物。

<a id="appworks-ai-1330"></a>

#### 第 1330 批 · 2026-12-29 策划工具回传失联后刷新重开

**工作令**　工作包 02、20，[03-02-03-02-10](plan-tree/03-02-03-02-ai-candidates.md#03-02-03-02-10) 一个合并批。main 改前干净，类型基线通过。限 AI 包、策划工具回传、工作台、登录与应用变更清理及对应测试。同一标签页刷新后按原人、租户、应用、项目及原次工具核对。只保留定位与摘要，已核清理，错域不交接，未决不重发。

**定位**　按计划树从 01-01-03-02 的独立发起引用核起。未以子菜单代替页面引用，个人文件未冒充项目附件，也未借发布指针判断业务行修改版本。03-02-03-02-10 的原入口只在项目实例的 WeakMap 内保存。浏览器重载会释放它，工具已经送出但回执未到时，连失败回调也可能没有执行。

**已有服务**　只读对照 Java `e1eccc1b5`。AgentChatService 第 86–113、233–248、292–300、365–398 行以首条用户消息建立服务会话，按工具生成待处理轮次，接到回传先追加消息再续跑。ConversationStore 第 128–157、284–298 行按顺序保存角色、内容、调用号和指令，更新 message_count，消息不带该批策划子轮次。参考前端 `1147b00ee` 的 spark-llm-conversation-transport.ts 第 75–85 行按本次内存轮次取完成消息，不能在刷新后作为服务终态。沿用本人 V1 会话头和消息的既有两个 GET。未修改 Java，未开 Node 服务，未操作实服。

**实现**　[spark-ai](../packages/spark-ai/src/agent/conversation/turn/ai-tool-receipt.ts#L275)从定位与摘要重建只读核验。核可选系统提示之后的首条用户消息，不跨后续用户输入配对。[派发前](../src/services/ai/ai-turn-bridge.ts#L327)保留原命令、受理轮次、待处理轮次、工具号及摘要，不存正文、令牌、授权结果或派发能力。[同标签页](../src/platform-adapters/resources/shared/ai-tool-recovery.ts#L87)隔离正在等待的请求。禁用存储时明确提示刷新会丢失入口。[重新进入](../src/views/features/application/application-function-management/ui/blueprint-state/dev-state-ai-run-state.ts#L131)按原登录、企业、执行应用、目标项目定位。只有点击“只核工具回传”后才用当前工作区租约装配只读 DataView，前后核本人、Agent、会话和整组消息。确认且有后续才清本笔，正常回传和接续完成也清理，切换登录或执行应用时清空。不会重发或改写蓝图。

**验证与恢复**　[刷新模块](../tests/app/services/ai-host.test.ts#L695)模拟网络已发、回执未到。[新工作区](../tests/app/dev/dev-state-project-planning.test.ts#L473)覆盖跨域、同名多笔、冲突、迟到及分项清理。只证明同一标签页原登录下的工具消息可以恢复。待部署方核本人映射及持久操作记录，续验关闭标签页后的原次定位、服务生成终态与蓝图原批逐节点独立回读。缺项与无权限都不判成功，助手答复不代表原提交已生效。

**合并验收**　ClassModel 重新生成 2,009 个分片，复核消息与派发声明，既有 50 项说明缺口未增加。接口清单 625 个端点、264 处消费，生成结果只调整 10 个行号。`pnpm run verify` 通过。spark-ai 类型检查和 426 项测试通过。跨层 AI 包 78 项、主项目 30 项通过。公共入口、平台作用域、策划与工作台 331 项通过。TypeScript 6.0.3 拦截 12 个漏传、错传和误用回包示例。`pnpm run test:run --maxWorkers=2 --reporter=verbose` 退出 0，958 文件、21,552 项全部通过，耗时 3272.52 秒。

<a id="appworks-workflow-1329"></a>

#### 第 1329 批 · 2026-12-28 同一业务行多次触发后核对指定执行

**工作令**　工作包 10，[03-07-06-02-02、03](plan-tree/03-07-06-02-process-instance.md#03-07-06-02-02) 一个合并批。main 改前干净，类型基线通过。限流程包、主项目流程读取、已发布动作和对应测试。以同一行两次触发后可重开指定起始执行、排除同值误命中、原键变化或撤权不交付、历史只读和合并回归为出口。

**问题与依据**　按文件序接续 03-07-06-02。原行触发第二次后，原核查用当前事件值比对旧执行，旧事件无法重开。按事件查时，备注或其他节点含相同文本也会影响唯一性。参考 Java `e1eccc1b5` 的 WorkflowServiceImpl 第 77–137、173–220、230–251、855–878 行表明，正式运行按主键取数，执行记录以 workflow_instance_id 关联实例，起点输入以节点键存放原行，成功时输出原行。表操作可进入同一执行路径。WorkflowTimeJob 第 43–60 行调用 runWorkflowTest，后者第 355–424 行使用内存结果。参考前端 `1147b00ee` 的 data-workflow/runtime-api.ts 也调用试跑。两者均不能证明当前部署有定时持久实例。

**公共实现和消费**　[spark-process](../packages/spark-process/src/instance.ts#L199)只在起始节点的原生事件列和业务主键上确认唯一候选。[宿主](../src/platform-adapters/resources/structured-config/workflow-definition/instance.ts#L201)在派发前后下推原起点和文本条件，仅使用单页完整的可见候选，超过 20 条不猜测。[历史复核](../packages/spark-process/src/instance.ts#L219)必传定义、执行、物理事件列和原行，禁止传入当前事件值。由指定执行还原原行当时的事件，核成功输出和同实例步骤。[已发布动作](../src/platform-adapters/resources/shared/business-file-host.ts#L164)显式用 lookup=history 和 executionField，[业务核查](../src/platform-adapters/resources/structured-config/workflow-definition/business-run.ts#L276)前后重读登记、权限与原行引用。结果视图逐行携带 startExecutionId 与 eventState，不交付业务正文或事件值。

**验收与恢复**　[公共包反例](../packages/spark-process/src/tests/workflow-graph.test.ts#L147)排除同键重复、其他列同值、跨行、缺失或损坏输入。[页面运行池中的真实按钮](../tests/runtime/page/structured-config/catalog/formal-topic-pages.test.ts#L357)用本地夹具验证同一行两次事件，旧执行仅交付原实例两步，当前行不变，不发起运行。报表与流程共用该按钮夹具。当前核查不自动降为历史。原行不再保留该执行引用、改绑、撤权或输出冲突时不交付。沿用第 1324 批只读事实。恢复时先查本应用中原模型、起点记录和本人可见范围，再按原受理记录核手动、表操作与调度各自实际采用的版本。按实际分支与正式任务原键，由下一位接收人独立查签收和业务消费。技术节点共享输入不能证明人工交接，失联不重发。未访问实服，未改 Java，未启动 Node 服务。

**合并验收**　重建 2,008 份 ClassModel 分片，复核流程输入声明，本批无新增说明缺口，历史 50 项仍在。已复核页面门禁的 JSON 提示，business-run.ts 第 119 行仅在本次动作前后比对正式定义和字段登记，未接管 DataView 编辑基线。首次门禁指出业务调用位置过期，按生成器刷新，只有 business-run.ts 的行号由 157 移至 179。接口清单 625 个端点、264 处消费通过核查。`pnpm run verify` 通过。spark-process 类型检查和 18 项测试通过。跨层流程包 12 项、主项目 182 项通过。公共入口、报表与 Excel 66 项通过。TypeScript 6.0.3 拦截 12 个漏传、错传和误用回包示例。`pnpm run test:run --maxWorkers=2 --reporter=verbose` 退出 0，958 文件、21,525 项全部通过，耗时 2388.71 秒。

<a id="appworks-excel-1328"></a>

#### 第 1328 批 · 2026-12-28 从原批定位首屏以外的导入目标

**工作令**　工作包 12，[03-07-05-02-02、04](plan-tree/03-07-05-02-batch-results.md#03-07-05-02-02) 一个合并批。main 改前干净，类型基线通过。限批量包、宿主与已发布业务动作。验收原行反查和原参数凭据重开能读到未知键的后页目标，越界、截断、换批与撤权不交付，未决不重发。

**原问题与依据**　按文件序接续 03-07-05-02。原件已能按明细页核直接键，指定正式主键可查询首屏以外的行。新增换键或拆并时，接收人事先不知道实际目标键，两处业务入口只交付前 20 条。4 个新用例复现缺口。参考 Java `e1eccc1b5` 的 SheetDataServiceImpl 第 275–295、1635–1705 行将文件日志号写入目标的 lingma_sys_task_id。ImportLedgerWriter 第 44–64 行按库表合并写入数。可按该日志号查正式目标，写入数不能用作当前人可见总量。

**公共实现与业务接收**　[目标页](../packages/spark-batch/src/excel-import/target-page.ts#L80)按本次可见总数选页。原应用中，[原行反查](../src/platform-adapters/resources/semi-structured/excel-import/catalog/import-ledger.ts#L80)和[原参数行复核](../src/platform-adapters/resources/semi-structured/excel-import/catalog/submission.ts#L148)在两次分表读取之间查询目标，最后复读文件。目标 DataView [先过滤后指定页码](../src/platform-adapters/resources/semi-structured/excel-import/catalog/import-target.ts#L127)，避免过滤重置到首页。临时视图只查日志投影与主键，保留原选择和原查询范围。[已发布入口](../src/platform-adapters/resources/shared/business-file-host.ts#L170)选页前后核本人的菜单与标签。正式提交只预览首页。复查交付当页目标、可见总量和后页标志。无调用方的目录业务行入参已移除。

**验收与恢复条件**　[原行](../tests/runtime/page/structured-config/catalog/formal-topic-pages.test.ts#L452)可见 23 条、分表原写入 31 条时第 2 页只交付 3 条。[同一工作簿回包失联](../tests/runtime/page/semi-structured/excel-import/excel-import-formal-editor.input.test.ts#L420)后，原参数行在新实例复查第 2 页共 7 条，包含第 27 个正式键。两条路径均不重发。取消、撤权、乱序、缺总数、跨页重复、截断和跨批均拒绝。目标页与原件页不能按位置配对。沿用第 1324 批只读证据。恢复实服核验时先按库、表、空间核日志模型与当前人投影，再由导入责任方按同一原操作核源行到转换输出及实际目标的对应、失败原因和可续办范围。对同内容两次导入、拆并、换键和部分作废独立复查。未决保持禁止重发。本批未访问实服，未改 Java，未启动 Node 服务。

**合并验收**　生成 2,008 份 ClassModel 分片，复核本批声明无新增说明缺口，历史 50 项仍在。接口清单 625 个端点、264 处消费通过核查。`pnpm run verify` 通过。spark-batch 类型检查和 43 项测试通过。跨层批量包 28 项、主项目 39 项通过。目录与入口 174 项通过，ClassModel 66 项通过。TypeScript 6.0.3 拦截 12 个漏传、错传和误用回包示例。`pnpm run test:run --maxWorkers=2 --reporter=verbose` 退出 0，958 文件、21,508 项全部通过，耗时 2607.07 秒。

<a id="appworks-dictionary-1327"></a>

#### 第 1327 批 · 2026-12-28 从选用到重开核对原字典条目

**工作令**　工作包 02、06，[03-06-07-02-02、04](plan-tree/03-06-07-02-resource-references.md#03-06-07-02-02) 一个合并批。main 改前干净，类型基线通过。限字典包、蓝图保存及导航、宿主、桌面消费者。以选后换键、暂存、明确重选、已确认或未知只核原次和合并回归为出口。

**原问题与依据**　按文件序接续 03-06-07-02。原实现到提交才按值查键，选项刷新后会把同值新条目当成原选择。已暂存的导航修改还会跳过页面的编辑覆盖检查。确认写入但回读字典失败时，原批的选用依据也未保留。先用 7 个页面失败用例复现，另复现核验期间改标题被带入上一笔提交。沿用已授权的本地工作令，实服保持只读。

**公共实现与业务接收**　[编辑事件](../packages/spark-reference-data/src/dictionary/choice-draft.ts#L64)记录本次选用的视图、类型、条目键、原生值和显示名，不保存权限。只改宿主参数名时不替换原选择。[原行复核](../packages/spark-reference-data/src/dictionary/choice-draft.ts#L90)合并编辑覆盖及已暂存的差异，重新按本人当前查询核可见字段。刷新、跨页签和暂存不会改用同值新键。缺值不再可选，核验期间继续编辑则两个修改均留在草稿。[导航工作区](../src/platform-adapters/project/blueprint-workspace/blueprint-workspace-save.ts#L428)取代旧页面提交前按值临时查键，回执确认后分别核原蓝图字段和原字典。失联走原提交核验，确认后查询失败显示重试回读。[恢复](../src/platform-adapters/project/blueprint-workspace/blueprint-workspace-save.ts#L367)不重复写入。桌面和宿主沿用原记录提交与回读。页面允许原窗刷新后明确清空重选。

**验收与恢复条件**　[换键和重选](../tests/app/features/application/application-function-management/application-function-page-entry.dimension-and-delivery.test.ts#L839)、[原批只读恢复](../tests/app/features/application/application-function-management/application-function-page-entry.dimension-and-delivery.test.ts#L870)、[等待时再编辑](../tests/app/features/application/application-function-management/application-function-page-entry.dimension-and-delivery.test.ts#L897)及[切走后撤回](../tests/app/features/application/application-function-management/application-function-page-entry.dimension-and-delivery.test.ts#L993)均按主项目实际调用核对。参考 Java `e1eccc1b5` 中 DictServiceImpl 第 264–267 行按原键删除，platform-schema.sql 第 6100 行的 _Base_DictData 有删除标志，不能据此推断停用。不可见不等于已删除。参考仓 `1147b00ee` 的 projection-versions.ts 第 319 行记录来源绑定版本，不能代替节点发生版本。字典责任方须给出该原类型的逐项停用依据。引用责任方须提供发生时的正式归属、节点及版本和完整撤销样本。分别用原业务历史、新选择、已开实例下次使用和独立新实例查证。没有本次实服读写、Java 修改或 Node 服务。

**合并验收**　生成 2,007 份 ClassModel 分片，原有 50 个说明缺口，本批涉及模块无新增。接口清单 625 个端点、264 处调用，重新生成无差异。`pnpm run verify` 通过。spark-reference-data 类型检查和 131 项测试通过。跨层原条目 11 项、页面 52 项全部通过，ClassModel 66 项通过。TypeScript 6.0.3 拦截 12 个漏传、错传和误用回包示例。`pnpm run test:run --maxWorkers=2 --reporter=verbose` 退出 0，958 文件、21,490 项全部通过，耗时 2650.69 秒。

<a id="appworks-ai-1326"></a>

#### 第 1326 批 · 2026-12-28 重开项目核策划工具回传及后续消息

**工作令**　工作包 02、20，[03-02-03-02-10](plan-tree/03-02-03-02-ai-candidates.md#03-02-03-02-10) 一个合并批。主仓 main 改前干净，类型基线通过。限 spark-ai、原消息读取所需 JSON 和 HTTP、策划工作台与回归。以原页面释放、迟到、换域、不重发及合并验收为出口。

**按序核实**　菜单参数与来源页关系分开。参考仓 `role-auth-page.vue` 第 330 行只将 navParams 用作链接后备值，不能确定弹窗来源。策划私有文件的归属和发布版本的条件写入也不能互相推导。沿 03-02-03-02-10 复现了独立缺口，策划工具回传时离页，旧页释放会丢失核验入口。追加已确认但接续流中断，仍需查原消息。

**已有接口**　只读研读 Java 参考提交 `e1eccc1b56c225212481ba276302d5e6b288e883`。AgentChatService 第 233–249、365–389 行先记录消息再结束推送。ConversationStore 第 126–136、284–298 行没有写入策划工具子轮次的 turnId。V1TurnApplicationService 第 194–208 行按本人核会话。V1MessageStore 使用长整型键。[消息查询](../packages/spark-ai/src/agent/conversation/turn/ai-tool-receipt.ts#L184)保留整数精度，前后核会话版本、状态和总数，超过可完整读取的范围即保留未决。仅此读取显式启用长整数文本解析。

**本地验收**　[回传前](../src/services/ai/ai-turn-bridge.ts#L316)固定原调用和摘要。[离页回调](../src/views/features/application/application-function-management/ui/blueprint-state/dev-state-ai-workflows.ts#L807)只向发起项目交接待核项。[新页面](../src/views/features/application/application-function-management/ui/blueprint-state/dev-state-ai-run-state.ts#L37)按当前项目、本人、场景和新租约复核，拒绝迟回、切域和换人。缺项、同号内容冲突、后续消息未明都保留入口。只有同组工具结果齐全且无冲突，才识别紧随的答复或新指令，不跨新用户消息。已核组下次打开移除。[重开用例](../tests/app/dev/dev-state-project-planning.test.ts#L540)覆盖独立页面。全程不自动重发、不落盘、不传递原查询权限。

**未决与恢复**　仅限登录期间仍持有的同一项目工作区。由服务方核实当前部署下策划请求、本人、原会话与工具子轮次的持久对应。取得可读原操作后，在刷新后的新工作区复查对应消息和生成终态，再沿原蓝图保存回执逐节点复查。仅凭助手答复不能判定已生成或已保存。03-02-03-02-10 仍部分接通。本批未访问实服、未改 Java、未开 Node 服务。

**合并验收**　正式生成 2,006 份 ClassModel 分片，原有 50 个说明缺口，本批涉及模块无新增。接口清单 625 个端点、264 处消费，仅源行号变化。`pnpm run verify` 通过。spark-ai、spark-json-document、spark-utils 类型检查及 417、87、57 项测试通过。三组跨层分别 69、37、12 项，均配对同一组宿主 23 项，JSON 包另配对表单 48 项，其他 4 个消费文件 298 项通过。TypeScript 6.0.3 拒绝 11 个漏传、错传或回包误用示例。首轮根测试 21,472 项通过，表单纠正和取消 2 项失败。恢复溢出字段路径提示并保留原用例。修正后 `pnpm run test:run --maxWorkers=2 --reporter=verbose` 退出 0，958 文件、21,475 项全部通过，耗时 2336.78 秒。

<a id="appworks-model-1325"></a>

#### 第 1325 批 · 2026-12-28 从原表创建 Excel 和工作流回读模型

**工作令**　工作包 04、10、12，[03-04-05-02-02](plan-tree/03-04-05-02-data-execution.md#03-04-05-02-02) 一个合并批。主仓 main 改前干净，类型基线通过。限 SPARK Data、模型新增、Excel 与流程消费和回归。以明确选表、原通道确认、新实例读取及变更拒绝为出口。

**核实与实施**　[来源读取](../src/platform-adapters/data-space/model-source/model-source-reader.ts#L50)通用默认只输出主键。[原记录读取](../src/platform-adapters/data-space/registered-table.ts#L77)还要求同名、非计算、具有正式身份的业务输出。两者直接衔接会漏掉批次号、实例键和状态等必需列。SPARK Data 统一业务主键选择与输出投影，剔除企业隔离键。[指定目录清单](../src/platform-adapters/resources/shared/record-sources.ts#L25)给设计器与实际业务读取共用。普通来源沿用原有策略。

**本地验收**　当前设计者在 Excel 或工作流运行目录选表，页面先展示库名、用途和所选输出。取消不写。确认时再取来源成员键和已登记模型，经原 DataView 复核模型及字段新增许可。由原 DataSet 提交当次范围，逐项回读。文件日志、分表日志、实例、节点实例和起点定义分别改注册名后在新实例装配正式模型和命名视图读取。节点输入用于核事件，普通列表不强制读取。无关列不输出，缺列、同名换键、并发登记、权限收回均拒绝。客户端重核只能发现查询时已可见的冲突，服务端唯一性仍须由服务保证。

**恢复顺序**　沿用[第 1324 批只读结果](#appworks-excel-1324)，本批不访问实服。先由配置方核当前目录的模型身份与可见范围。四张表有物理登记，两个会话未读到对应模型。另需核运行目录的起点定义，不能用设计目录权限替代。已登记先核原模型和本人查询结果。确未登记且另获变更授权后才考虑新增。复验须由独立业务会话核文件日志与分表、原事件与实例。逐行转换、失败与续办或异步发起的受理和版本仍依原操作核实。审批步骤已有可读模型，独立核普通决定分支的并发条件。未改实服、Java 代码或开启 Node 服务。

**合并验收**　包内先复现 2 项、主项目先复现 8 项失败。正式生成 2,006 份 ClassModel 分片，原有 50 个说明缺口，涉及模块无新增。接口清单 625 个端点、264 处消费，无变更。`pnpm run verify` 通过。SPARK Data 包类型检查与 1,994 项测试通过。跨层 17 与 84 项，另 5 个消费文件 459 项通过。TypeScript 6.0.3 拒绝 8 个漏传、错传或只读结果误用示例。`pnpm run test:run --maxWorkers=2 --reporter=verbose` 退出 0，958 文件、21,453 项全部通过，耗时 2962.25 秒。

<a id="appworks-excel-1324"></a>

#### 第 1324 批 · 2026-12-28 按原件明细分页复读 Excel 同批目标

**工作令**　工作包 12，[03-07-05-02-02](plan-tree/03-07-05-02-batch-results.md#03-07-05-02-02)、[04](plan-tree/03-07-05-02-batch-results.md#03-07-05-02-04)，一个合并批。主仓 main 改前干净，类型基线通过。限公共批量包、业务命令、正式预检视图及直接消费者。重开参数行按原批和唯一直接文本键核对，换批、撤权不交付，未决不重发。

**核实与实施**　参考仓 f22cf9e83 的 crmSettingDataModels.ts 第 122 行声明导入日志字段。后端 e1eccc1b5 的 SheetDataController 第 68、161 行分别接即时配置与已存方案。SheetDataServiceImpl 第 275–305、1636–1704 行将文件日志号写到目标 lingma_sys_task_id。ImportLedgerWriter 第 23–63、295 行登记文件、库表和数量。已有主键会更新并改写日志号，转换和新增还可换行、换键。接口返回的成功消息不足以还原每行历史。工作流 WorkflowServiceImpl 第 84、117–137、176–178、200、874–877 行按主键重载、生成实例，节点记录带实例键、节点键和输入输出，执行接口返回节点结果。表操作触发未向原发起人返回该实例号。审批 FlowServiceImpl 第 410–418、836–844、1012–1015 行先核原步骤。结束分支锁实例，并校验步骤、实例、待办状态和步骤状态。普通分支的当前步骤更新按键写入。结束分支的并发测试不能证明普通分支按原请求只生效一次。

**实际调用**　[核对按钮](../src/platform-adapters/resources/shared/business-file-host.ts#L211)在原参数行输入页码，不改行。确认上传后，[预检视图](../src/platform-adapters/resources/semi-structured/excel-import/layout-preview.ts#L135)接收[批量包](../packages/spark-batch/src/excel-import/source-position.ts#L325)解析的页。限直接文本主键、v3 单明细、无过滤和转换。空行不计，跨页重复与缺键不查。[目标视图](../src/platform-adapters/resources/semi-structured/excel-import/catalog/import-target.ts#L120)把日志等值和本页键集一起下推，每页最多 20 条。[业务接收](../src/platform-adapters/resources/semi-structured/excel-import/business-import.ts#L112)前后复读分表及目标，依原件顺序交付，仅回显同批可见键。未核到、换批、撤权或截断均不重发。

**实服只读**　同一配置应用的两个独立会话均通过企业、登录人、目录和导航根核对。按来源精确查询，Excel 文件日志、分表日志、流程实例、节点实例在 View_TblList 各命中一条。Base_TblField 分别读到 19、16、13、18 个字段，含 rowid 主键和当前调用必需列。按来源查可见 Base_DataModel 和按目录场景加来源复查，四项均为 0。审批步骤表作为对照，按来源可见 8 个模型，当前场景唯一命中，正式模型返回 42 个字段。按 [readTableModel](../src/platform-adapters/api/platform/data-space/design/data-space-design-api.ts#L449) 与[可见模型查询](../src/platform-adapters/api/platform/data-space/design/data-space-design-api.ts#L472)核空结果。通过命令行载入实际登录、激活、查询模块，界面组件未渲染。未写入模型、权限或业务数据，会话已退出。无凭据或业务行落盘。仅说明本次执行域可见情况，未认定全库缺模型或后端缺接口。

**接续**　按用户选择保持实服只读。由应用配置责任方核查以下来源的实际登记与本人可读字段。按正式应用、原空间、库表与模型键核一致性，不借设计域权限，不另建同名表。模型可见后在新会话重开原参数行，验证同内容两次导入、转换合并、部分失败及撤权。事件需联查原定义、起点、实例与实际版本。并发审批须另验普通分支同笔竞争、后继本人接收与业务消费。

| 当前场景 | 应核来源 | 复读字段 |
| --- | --- | --- |
| Excel 导入目录 | Base_ImportData_log | rowid、batch_id、type、import_status、uploadFileName |
| Excel 导入目录 | Base_ImportData_log_table | rowid、log_id、db_name、table_name、row_count |
| 工作流目录 | Base_Workflow_Instance | rowid、workflow_id、status |
| 工作流目录 | Base_Workflow_NodeInstance | rowid、workflow_instance_id、node_id、status、input_params。另按本人读取权核 output_params、retry_count、error_message |

**合并验收**　新用例先复现包内 2 项、主项目 6 项失败。合并同一工作簿的提交和复查准备，覆盖原行不变、跨页重复、缺键、换批、撤权、可见集合变化和截断。ClassModel 正式生成 2,004 份分片，涉及模块无说明缺口，原有 50 项。正式生成 625 个接口与 264 处静态消费，只有两处引用行号移动。未改后端代码，未启动 Node 服务。`pnpm run verify` 通过。批量包类型检查和 30 项测试通过。跨层 6 与 38 项，另 3 个主项目文件 190 项通过。TypeScript 6.0.3 拒绝 17 个漏传、错传或回包误用样例。`pnpm run test:run --maxWorkers=2 --reporter=verbose` 退出 1，958 文件，21,438/21,439 项通过，0 跳过，无未处理异常报告，含 2 项禁监听守卫自测。Excel 设计器 targets-and-nodes 的原物理列复核超出 15 秒。未改阈值，同一候选 `pnpm exec vitest run --maxWorkers=1 tests/runtime/page/semi-structured/excel-import/excel-import-formal-editor.targets-and-nodes.test.ts` 单独复跑该文件，20 项全部通过，退出 0。保留全量首次失败结果。

<a id="appworks-tool-receipt-1323"></a>

#### 第 1323 批 · 2026-12-28 核验原策划工具回传

**工作令**　工作包 20，[03-02-03-02-10](plan-tree/03-02-03-02-ai-candidates.md#03-02-03-02-10)，一个合并批次。主仓 main 改前干净，类型基线通过。限 AI 公共包、策划宿主及直接消费测试。按原会话逐调用复查，换人、撤权或证据不完整不确认，不重发。

**核实与实施**　参考仓 f22cf9e83 的 application-ai-resources.ts 第 206–213 行可按会话查消息，tool-result-recovery.ts 第 46–58 行核唯一调用与结果。对照 e1eccc1b5 的 AgentChatService 第 365–398 行，先结束待处理标记，再追加消息并继续生成。ConversationStore 第 128–136、284–298 行写入会话消息但不写 V1 轮次。V1AiController 第 117、140 行及 V1TurnApplicationService 第 194–208 行可查本人会话与消息。原服务取 rowId，V1 优先取 ID。两者不能相互代填。

**实际调用**　[公共包](../packages/spark-ai/src/agent/conversation/turn/ai-tool-receipt.ts#L184)按原正式场景装配独立 DataView，两次核本人、Agent、状态、消息数及版本，核消息完整序号、同一助手指令、调用号、工具名及原回传摘要。窗口上限 500，超过或缺项不能宣告全批成功。[回传桥](../src/services/ai/ai-turn-bridge.ts#L316)在已发出且回执未明时保留防重状态，向[工作区](../src/views/features/application/application-function-management/ui/blueprint-state/dev-state-ai-workflows.ts#L806)移交只读入口。同工作区重开后用[只核工具回传](../src/views/features/application/application-function-management/ui/blueprint-planning/ProjectPlanningDocumentImportDialog.vue#L30)逐项复查。读后释放视图，不另存消息正文。蓝图仍按原命令核对。

**验收与恢复**　替换两组重复的策划窗口测试操作，保留原始业务断言。覆盖回传失联、混合结果、跨指令、迟到、撤权和换人。同名工具、前端批号或待办消失均不证明原次完成。服务与应用责任方需在同部署用本人原次回传核两端身份及消息映射，凭原调用持久记录核继续生成与业务分项终态，再退出工作区独立重开，验证换人或撤权不接收、不重发。仅源码与夹具，无实服写入。未改 Java，未开 Node 服务。

**合并验收**　新增合同先复现包内 20 项、宿主 3 项失败。ClassModel 正式生成 2,004 份分片，核涉及模块无语义缺口，全仓原有 50 项。正式生成接口消费台账，625 个接口、264 处静态消费，含新增的会话详情、消息列表两处生产引用和一处测试引用。`pnpm run verify` 通过。AI 包类型检查和 406 项测试、主项目 189 项定向测试通过，跨层复核 58 与 21 项通过，范围重叠。TypeScript 6.0.3 拒绝 16 个漏传、错传及回包误用样例。`pnpm run test:run --maxWorkers=2 --reporter=verbose` 退出 0，958 文件、21,429 项通过，用时 2,676.87 秒。

<a id="appworks-approval-1322"></a>

#### 第 1322 批 · 2026-12-28 按原审批提交复查后继办理结果

**工作令**　工作包 16，[03-07-07-02-03](plan-tree/03-07-07-02-decision-tracking.md#03-07-07-02-03)、[04](plan-tree/03-07-07-02-decision-tracking.md#03-07-07-02-04)，一个合并批。main 改前干净，类型基线通过。按 00 及六份文件名复核 14 项。入口原页引用、AI 原件版本与调用、字典历史和维度归属仍按原对象核对。Excel 日志与工作流事件已可查到同键对象，拆并源行和自动触发实际版本不能由同键推出。审批回读只取已办列表的状态，漏掉抢签、强退、强撤和驳回。确认后的原选择也在第一次回读后丢失。

**接口核实**　Java e1eccc1b5 的 WFOBJFLOWRELATIONLINESTEP 第 89、208–210、239–253 行区分步骤状态、办理标志、执行人、委托和返回。参考仓 f22cf9e83 的 flow-append-user-model.ts 第 26–28 行用未办和步骤状态核可撤回。FlowServiceImpl 第 556–563、1004–1020、1885–1889、2375–2379、2504–2511 行分别写办理、抢签、强制撤回、强退和驳回。第 836–847 行结束分支更新有原状态及接收人条件。普通分支第 410–418 行先查，第 1018–1020 行按行键更新。FlowDeliveryStore 的投递版本不能证明决定生效次数。

**交付与消费**　[后继视图](../config/pages/workflow/flow-workbench/pagedata.json#L138)按本人发送、原实例、上一步及提交、委托、返回三种类型查可见记录。撤下旧回读视图，工作台已办页保持原有范围。[审批包](../packages/spark-approval/src/input/branches.ts#L157)按原选择和人员顺序交付只读步骤结果，未指定人员时按分支查，隐藏或未核到执行人不猜测。[回读](../src/platform-adapters/resources/system/workflow/manage/flow-run-page/query/handling-readback.ts#L67)前后比较原步骤状态、办理标志和执行人，保留各行读取守卫。[桌面与移动](../src/views/features/workflow/flow-runtime/run-page/ui/use-flow-run-page.ts#L215)用“核验原办理结果”查迟到变化，读取失败时撤下旧状态，重试不派发。失联单独保留待核，查询命中不复写命令状态。

**验收边界**　[办理页用例](../tests/runtime/page/structured-config/workflow/flow-run-page/flow-run-page-mount.test.ts#L1099)覆盖执行人不可用、后继被抢签或驳回、同一人多步、步骤状态变化但提示相同，以及确认后复查、查询失败和再恢复。[业务与运行详情](plan-tree/03-07-07-02-decision-tracking.md#03-07-07-02-04)仍按各自可读历史独立查证。服务与业务责任方按同一正式申请和普通分支的并发原请求，分别核哪次有效、后继接收人独立签收和原业务继续。未连接实服，未修改 Java，未启动 Node 服务。

**合并验收**　先复现包内 2 项、场景与页面 6 项，再复现桌面与移动确认后无法重查的 2 项。替换原已办范围测试，核实际调用及拒绝路径。重建 ClassModel 2,003 份分片，相关 6 模块无新增语义缺口。保留原有两条工厂方法告警。`pnpm run verify` 通过。审批包类型检查通过，包内 9 项、办理页 112 项跨层配对通过，工作台场景、公共入口和两类详情 122 项通过。TypeScript 6.0.3 拒绝 18 个错误调用。`pnpm run test:run --maxWorkers=2 --reporter=verbose` 退出 0，958 文件、21,406 项通过，用时 2,533.08 秒。

<a id="appworks-workflow-1321"></a>

#### 第 1321 批 · 2026-12-28 手动工作流按原事件核正式实例和步骤

**工作令**　工作包 10，[03-07-06-02-02](plan-tree/03-07-06-02-process-instance.md#03-07-06-02-02)、[03](plan-tree/03-07-06-02-process-instance.md#03-07-06-02-03)，一个合并批。main 改前干净，类型基线通过。由 00 按文件名复核剩余 14 项。直达还须原页引用，AI 附件、并发与接续须对应原修订、修改条件和调用，字典与维度仍须原状态和历史版本。Excel 已有日志与原件直接键，转换结果按源行另核。流程业务页已有发起和核对两个动作，发起时未消费事件，漏了同步回包与正式记录的衔接。

**服务依据**　Java e1eccc1b5 的 WorkflowController 第 38–47 行和 WorkflowServiceImpl 第 77–84、115–137、173–254、617–645 行按主键取业务行，创建实例，异步写节点，起点返回业务行。实例头只给出定义、实例和状态。参考仓 f22cf9e83 的 payroll-roster-seed-workflow.ts 第 112 行与 assessment-task-progress-start.ts 第 1703 行调试跑，Java 第 397–417、473–487 行的虚拟实例不能当作正式受理。审批 FlowServiceImpl 第 836–847 行结束分支有保护，普通分支第 1012–1020 行按键写入。第 2950–2953 行和 FlowDeliveryStore 第 43–61 行仅证待办投递，不裁决普通分支并发决定。

**公共包与消费**　[流程包](../packages/spark-process/src/run.ts#L26)要求调用方明确传入事件或 null。已授权的[业务动作](../src/platform-adapters/resources/shared/business-file-host.ts#L152)从原行取事件，核物理登记及原投影，确认后[查同事件候选](../src/platform-adapters/resources/structured-config/workflow-definition/instance.ts#L201)，已存在或读不全则不发起。[派发](../src/platform-adapters/resources/structured-config/workflow-definition/business-run.ts#L163)只提交物理主键。按原行与事件核同步回包，另查唯一可见起点、正式实例和步骤。失联后命中实例仍保留 unknown。新开只读核对复用[步骤摘要](../packages/spark-process/src/instance.ts#L324)，不外传原行。已派发后撤权、同事件多候选或记录未齐均不交付实例。

**恢复条件**　[主项目用例](../tests/runtime/page/structured-config/catalog/formal-topic-pages.test.ts#L148)覆盖迟到后另开页面只查不发、回包丢失、后端重取行时事件变化、已有记录及撤权。本人可见空集不证明全局防重。服务与业务责任方按原触发键给出异步、定时和失联请求对应的受理及实际版本，补同一节点不同分支的实际裁决和人工任务原键。接收人独立重开核签收和后继使用。仓内实际接入点是动态发布页 host-command。测试按 r-button 装配，未取得实服已发布按钮或真实执行记录。未操作实服，未改 Java，未启动 Node 服务。

**合并验收**　定向初验包内 2 项、主项目 10 项未通过。加严起始记录复核后类型检查和烟测均发现局部变量遮蔽，已改名并复验。重建 ClassModel 2,003 份分片，核对 6 个相关模块，无新增语义缺口。保留 DataViewFilter 与 ScenarioViewConfig 两条原有工厂方法告警。刷新 625 个端点、261 处静态消费，仅变更 Run 调用行号。滚动更正计划树和台账行号，保留主工作树和有效测试，替换过时回包断言。`pnpm run verify` 通过。流程包类型检查和 16 项测试通过，跨层配对 10 项和 163 项，公共入口 7 项通过。TypeScript 6.0.3 拒绝 14 个错误调用。根全量 `pnpm run test:run --maxWorkers=2 --reporter=verbose` 运行 2,780.71 秒，退出 1。21,401 项通过，1 项在认证账号页签等待数据时超时，无跳过或未处理异常。同一候选按原时限补验 `pnpm exec vitest run --maxWorkers=1 --reporter=verbose tests/runtime/page/api-provider/api-pages.providers-and-receipts.test.ts`，19 项通过，用时 46.99 秒，退出 0。合并覆盖 958 文件、21,402 项，首次并发超时风险保留。

<a id="appworks-excel-1320"></a>

#### 第 1320 批 · 2026-12-28 Excel 试算问题和原件同键行定位

**工作令**　工作包 12，[03-07-05-02-02](plan-tree/03-07-05-02-batch-results.md#03-07-05-02-02)、[04](plan-tree/03-07-05-02-batch-results.md#03-07-05-02-04) 一个合并批。main 改前干净，类型基线通过。按 00 和六份末级文件名依序展开 14 项。直达核原入口，AI 核原件、并发版本和会话，字典及维度核原状态与归属。批量导入发现两处可交付差额。试算只能看前十二项摘要，输入明细序号也不能直接指向原工作表。业务页已有日志到指定目标的精确复核，却没有把目标和原件同键行联起来。

**服务依据**　参考 Java e1eccc1b5 的 SheetDataServiceImpl 第 275–305、1636–1705 行，单文件日志与目标的 lingma_sys_task_id 有关联，导入只返回成功文本。第 788–817、1175–1223 行会替换引用、过滤、转换或重建主键。参考仓 f22cf9e83 的 HR attendance/info/index.vue 第 164 行也只列导入任务号。ExcelTransformController 第 173–184、229–244 行已有试算和只读版式预检。SheetLayoutV3Engine 第 367–414、582–590 行记录零基行列和原格，空行即使向下填充也按原格处理。ExcelTransformPipeline 第 45–54 行跟踪从 1 开始的输入明细序号。专用测试表的查询不代替生产回执。

**公共包与消费**　[批量包](../packages/spark-batch/src/excel-import/source-position.ts#L78)逐格对齐明细，原格不足仅保留输入序号。[试算](../packages/spark-batch/src/excel-import/rule-trial.ts#L48)向原只读 DataView 提供完整问题位置，不透传原值和服务消息。[设计器实测](../tests/runtime/page/semi-structured/excel-import/excel-import-formal-editor.input.test.ts#L248)十五项逐行渲染，跨域后旧结果消失。[已发布复核命令](../src/platform-adapters/resources/shared/business-file-host.ts#L206)可指定 sourceNodeId，本人新开页面，凭原件、原输入凭据和当前查询精确核原批目标。[正式目标字段](../src/platform-adapters/resources/semi-structured/excel-import/catalog/import-target.ts#L160)按资源投影取得直接文本主键。本人另行确认上传后按[唯一同键](../packages/spark-batch/src/excel-import/source-position.ts#L307)核对表号、物理行及明细序号。[复查](../src/platform-adapters/resources/semi-structured/excel-import/business-import.ts#L134)再次核批次、分表、原输入和目标，按 sources 交付坐标。[独立重开](../tests/runtime/page/semi-structured/excel-import/excel-import-formal-editor.input.test.ts#L460)拒绝取消后上传和换批后交付，全程只导入一次。rowOutcome 仍为 unknown，禁止重发。

**剩余验收**　66 项中 52 项本地接通、14 项部分接通。重解析同键不能裁定转换、拆并、生成键、失败或部分作废后的每行去向。需服务责任方按原批、原件和源行出示实际输出键、失败原因及可续办范围。流程按事件或执行号已能核实例，WorkflowServiceImpl 第 117–119、176–181、476–481 行不能证明异步实际执行版本与人工签收。FlowServiceImpl 第 836–847 行对结束分支加锁并检查影响行数，第 1012–1020 行普通办理按步骤键更新。需原次受理与不同办理人并发结果分别证明有效决定次数及下游消费。未操作实服，未改 Java、未启动 Node 服务。

**清理与恢复**　替换只返回摘要的旧试算结果和布尔分支，原调用、用例与文档同步修改。三远端恢复点 `afccc5c8bacb9c331141ff1e55876bdfb57296db`，按原路径 git show 核对 26 个既有文件，换行交 Git 处理。正式生成器只更新预检和试算两处消费行号，端点登记未变。新增 source-position.ts 及对应包测试。仅主工作树。度量记录仍指向两处 Excel 历史回执目录，保留独有取证原件。

**合并验收**　包内反例初验 3 项失败，设计器与业务复核初验 2 项失败。修正本地投影总数检查，将上传请求与表格读取守卫分开，实测 15 条问题均显示。正式重建 ClassModel 2,003 份分片并核对 12 个模块，相关语义缺口为 0，全仓已有 50 处。根门禁首次在静态消费行号失效处中断，重新生成后端点登记 625 项、静态消费 261 处。复核 66 项引用时修正领码、文件登记、审批待办、页面退出四处空行定位，未改业务结论。`pnpm run verify` 通过。批量包类型检查和 28 项测试通过，跨层配对 4 项和 30 项，设计器与公共入口定向 37 项通过。TypeScript 6.0.3 拒绝 14 个错误调用。首次全量中断，未计通过。确认原进程退出、候选内容未变后，按原时限用 `pnpm run test:run --maxWorkers=2 --reporter=verbose` 恢复验证，退出 0，958 文件、21,394 项通过，用时 2,532.35 秒。

<a id="appworks-dictionary-1319"></a>

#### 第 1319 批 · 2026-12-28 蓝图八个字典值的选用与保存后回读

**工作令**　工作包 06、02，[03-06-07-02-02](plan-tree/03-06-07-02-resource-references.md#03-06-07-02-02)、[04](plan-tree/03-06-07-02-resource-references.md#03-06-07-02-04) 一个合并批。主仓 main 改前干净，类型基线通过。按 00 和六份末级文件名核 14 项。前序的弹窗与嵌入目标、原需求修订、并发版本和 Agent 原会话仍须分别验收。第 1306 批核了导航四项和桌面三项。第八项 DataCatalogParamType 虽已加载和显示，宿主却把含新选值的参数文档直接交给原记录保存。新增反例证实同值换键时仍会写入。

**已有合同**　只读对照参考仓 f22cf9e83 的 ApplicationFunMan.ts 第 175–176、636、1249、1295 行及 use-application-function-page.ts 第 2380–2382、2445–2452 行。宿主按文本存 type、name。参考 Java e1eccc1b5 的 platform-schema.sql 第 2369、6100–6126 行，宿主 paramType 为文本，_Base_DictData 有删除标志，未见逐项停用字段。按本仓[正式类型视图](../config/pages/data-platform/data-dictionary/pagedata.json#L22)读 rowid、typeid、val、txt。不能借 SysDictData.Status。参考仓的来源协议版本、绑定版本与定义原版分属不同对象，当前台账场景以原绑定查引用，未提供发生时分类节点与版本。

**调用与恢复**　[一份选项映射](../src/views/features/application/application-function-management/ui/blueprint-navigation/blueprint-choice-keys.ts#L13)用于加载、展示和提交。[参考数据包](../packages/spark-reference-data/src/dictionary/consumer.ts#L441)按原生字符串或数字核对原条目，派发前校验旧查询，已确认后独立读原类型。[导航](../src/views/features/application/application-function-management/ui/use-application-function-page.ts#L831)、[桌面](../src/views/features/application/application-function-management/ui/blueprint-navigation/use-blueprint-desktop.ts#L172)与[宿主](../src/views/features/application/application-function-management/ui/blueprint-navigation/use-blueprint-nav-host.ts#L243)分别反馈原值不可见和原条目已变化。[原窗重选](../src/views/features/application/application-function-management/ui/blueprint-navigation/blueprint-nav-host-dialog.vue#L43)明确清空方式后刷新候选，保留属性名。仅修改名称时保留未改动的历史方式。[单记录保存](../src/views/features/application/application-function-management/ui/blueprint-navigation/blueprint-node-save.ts#L207)仍以原 DataSet 回执和精确行重读为准，字典读取失败恢复时只读原提交。导航已保存而字典读取失败时保留已保存提示。[页面反例](../tests/app/features/application/application-function-management/application-function-page-entry.dimension-and-delivery.test.ts#L414)覆盖编辑、同值换键、刷新与已确认后重读。无真实业务写入。

**参考仓边界**　f22cf9e83 中考勤页 attendance/info/index.vue 第 164 行展示导入任务 ID，未将转换前源行映射到新键。FlowRunPage.ts 第 631–651 行提交业务行、原步骤和实例，返回通用操作回包。runPageSubmission.ts 第 91–103 行区分启动和办理。1147b00ee 的 DataWorkFlow.ts 与 ExcelImportConfig.ts 分别维护工作流定义和导入配置，不能由配置推断事件实际版本或逐源行裁决。

**剩余验收**　字典责任方仍需按原条目区分停用、删除和不可见，维度按发生时归属、节点与版本验跨应用撤销。Excel 的 SheetDataServiceImpl 第 275–289、1663 行已关联任务键与目标，分表数量不足以还原转换前每行。WorkflowServiceImpl 第 117–119、176–178、476–478 行关联流程定义、实例、节点和输入，异步事件实际执行版本及人工任务仍须按原次核实。FlowServiceImpl 第 841–847 行结束节点条件更新，普通分支第 410–418、1012–1020 行先读再按键更新，须核并发有效决定及签收。66 项中 52 项本地接通、14 项部分接通。未改 Java、未启动 Node 服务。

**清理与恢复**　删除运行时第二份八项列表和宿主单独拼键，保留原字典与主项目测试，扩展原有断言。三远端已核恢复点 `dd82a44075952351c443632c90d565d91b4c6ed1`，按原路径 git show 核过 14 个既有实现与测试文件。新增 blueprint-navigation/blueprint-choice-keys.ts，换行按仓库处理。仅主工作树，保留未入库的独有取证原件。另核 `artifacts/aw03-dictionary-exact/src/platform-adapters/api/platform/resources/structured-config/dictionary/workspace.test.ts`。旧用例从三端主线可达提交 `76aa924ab752c456478e276d178066f6522e143c` 的 `src/platform-adapters/api/platform/resources/structured-config/dictionary/workspace.test.ts` 恢复，第 2–1281 行用 CRLF，其他行 LF，逐字节比对 74,298 字节一致，SHA-256 `fe223fa8a8de753543199649270ac2a726d0d4854a80e98bddc8e879b79906a1`。现行测试在 tests/runtime/page/dictionary。原目录 225 份模型元数据与其他留存件不同，导航检查点及旧合同取证保留。 自动审批以策略限制为由拒绝删除这份旧测试副本，缩小至单文件仍未获准，已核对原件仍在忽略目录，不计入已清理。

**合并验收**　新增反例初验 3 项失败。补条目键与名称类型收窄，参考数据包类型检查和 9 文件 125 项通过。补测保存后选项消失时桌面夹具缺 AppType，按正式模型补列后 4 文件 58 项通过。跨层配对包内 5 项、实际页面 43 项通过。TypeScript 6.0.3 拒绝 14 个漏参、错传及回包误用样例。正式重建 ClassModel 2,002 份分片并核对 11 个模块，相关语义缺口为 0，全仓已有 50 处。`pnpm run verify` 退出 0，服务登记 625 项、静态消费 261 处。DataViewFilter 与 ScenarioViewConfig 原有工厂方法提示 2 项。定版 `pnpm run test:run --maxWorkers=2` 退出 1，957 文件、21,389 项中 21,388 项通过。数据空间排序保存与重开用例耗时 16,133 毫秒，超过 15 秒。保持候选和时限，单独复跑 data-space-design-page.entry-history-arrays.test.ts 全部 48 项通过，原用例耗时 2,615 毫秒，退出 0，用时 55.45 秒。

<a id="appworks-blueprint-1318"></a>

#### 第 1318 批 · 2026-12-28 项目策划窗口按原批逐节点查证

**工作令**　工作包 02、20，[03-02-03-02-06](plan-tree/03-02-03-02-ai-candidates.md#03-02-03-02-06)、[10](plan-tree/03-02-03-02-ai-candidates.md#03-02-03-02-10) 一个合并批。主仓 main 改前干净，类型基线通过。按 00 和 6 个末级文件名核 14 项。弹窗和嵌入仍缺本次授权的正式发起关系。AI 的个人 DOCX 登记不等于需求采用。批量新增和混合修改在首次读取时检查字段权限，阻断后再查却只比较内容，可能把不可读字段和不完整回执误认成整批已确认。策划窗口原先只能提示退出并另找核验入口。

**已有服务与主项目**　只读 Java e1eccc1b5。BasicFunController 第 141–161 行返回 BatchOperateTableByCRUD 结果。CrudModelReturn 分增、改、删返回各表行，BasicFunServiceImpl 第 939–941、1139–1163 行追加原操作行，普通修改先核目标集合，再按主键更新。SPARK Data [动作回执](../packages/spark-data/src/query/formal-owner/save/save-result.ts#L79)及[正式行键](../packages/spark-data/src/query/formal-owner/query/query-context.ts#L498)已核模型、行数、显式新增键及修改行范围。尚不能证明服务使用预期版本进行条件更新。AiController 第 26、43 行分别为创建轮次和追加工具结果，AgentChatService 第 365 行追加结果不能当作恢复查询。

**参考仓核对**　只读 E:/r/sparkproject。远端 origin/codex/correct-single-web-20260917 回读为 `1147b00ee53a1476d4ee715c61368b453a215192`。该提交的 apps/appworks/src/data/api/ApplicationFunMan/project-blueprint-owner.ts 第 408–439 行核新增回执键集合，再按应用与已接收键复查唯一行和父节点。本仓由 SPARK Data 核正式增改键，再从原工作区的完整查询逐目标核字段。参考仓当前提交 `f22cf9e83112ab2955522099fa50738f5e393c87` 的 packages/data/ai-runtime/src/tool-result-recovery.ts 第 46–58 行还需原轮次、工具调用号、执行版本和未截断的原结果。不能用本地蓝图命令号或其他会话代替。

**实际接收**　[项目模型包](../packages/spark-project-model/src/io/blueprint-batch-readback.ts#L79)复用正式蓝图补丁类型，按原批顺序返回只读结论，不携带字段值。按获准项目和同一 DataView 逐对象核身份、父键及可读字段。首次和再次回读[共用原批](../src/platform-adapters/project/blueprint-workspace/blueprint-workspace-child-batch.ts#L314)，回执不足时各项相符也不放行。已受理但读失败时保留原次，字段恢复后只读。策划人从[原窗口](../src/views/features/application/application-function-management/ui/blueprint-planning/ProjectPlanningDocumentImportDialog.vue#L23)使用[工作台](../src/views/features/application/application-function-management/ui/blueprint-state/useDevState.ts#L370)只核原批节点，换人、换项目或换批不得核对另一批。未知沿原 DataSet 日志复核，明确未应用不由该按钮重发。成功后重建树投影，要求重开窗口核对需求。

**验收边界**　[混合提交](../tests/app/dev/dev-state-blueprint-workspace.test.ts#L504)、[部分结果与撤权](../tests/app/dev/dev-state-blueprint-workspace.test.ts#L739)和[实际按钮](../tests/app/features/application/application-function-management/application-function-page-entry.fixtures.ts#L472)均用本地夹具。仍须由蓝图服务方按同一目标和预期版本证实冲突处理，AI 服务方按原会话和工具调用号证实可独立恢复的终态。不得拿工作区批次替代 Agent 会话，不因回读相符重发未知请求。66 项中 52 项本地接通、14 项部分接通，未执行真实保存或服务并发。未改 Java，未启动 Node 服务。

**清理与恢复**　合并原两套回读逻辑，移除阻断后只按值比较及直接清除原批的路径。改用真实工作台与策划按钮验证既有样本，无新测试入口或临时文件。三远端核实恢复点 `960f0cea77390f0860e4792ece73281daf288209`，已按原路径 git show 核过 10 个既有实现与测试文件。新增文件为项目模型包的 io/blueprint-batch-readback.ts 和 tests/io/blueprint-batch-readback.test.ts。换行按仓库规则处理，仅主工作树，保留独有取证原件。

**合并验收**　工作台及策划按钮初验 7 项失败。修正后原范围 14 项通过，按名称跳过 158 项。项目模型包类型检查和 12 文件 470 项通过，`verify:cross-layer` 包内 11 项、工作台 65 项通过。首次合验同时生成 ClassModel 时调用方有 1 项未读到分片，分开执行后 6 文件 457 项通过。TypeScript 6.0.3 拒绝 14 个漏传、错传和修改只读回包的调用。修正 5 个静态检查错误，补 4 处类型说明。重建 2,001 份模型分片，7 个受影响模块无语义缺口，全仓保留既有 50 处。`pnpm run verify` 退出 0，服务登记 625 项、静态消费 261 处。定版 `pnpm run test:run --maxWorkers=2` 退出 0，957 文件、21,387 项通过，用时 2,701.23 秒。

<a id="appworks-approval-1317"></a>

#### 第 1317 批 · 2026-12-28 从业务与运行详情独立查证审批交接

**工作令**　工作包 16，[03-07-07-02-03](plan-tree/03-07-07-02-decision-tracking.md#03-07-07-02-03)、[04](plan-tree/03-07-07-02-decision-tracking.md#03-07-07-02-04) 一个合并批。主仓 main 改前干净，类型基线通过。按 00 和六份末级计划文件名核 14 项。第 1311 批已打通工作台步骤到运行实例。实际查证仍只能从办理页发起，申请人重开业务详情及工作台进入运行详情均未消费已装配的 ApprovalHistory。验收要求为本人可用原查询完成交接核对，不进入办理、不再提交。

**服务依据**　只读 Java e1eccc1b5。FlowHistoryService 第 27–60 行先查原步骤，限本步发送人与接收人，再取同一实例。FlowHistoryGraphBuilder 第 90–120、176–192、258–276 行保留当前步骤及前后关系，历史图不提供实际执行人，须由本人当前可读原行补证。FlowServiceImpl 第 850–887 行给结束分支写空接收人、类型 0 及两个状态 1。这类记录不能直接当作已签收或整个流程已结束。第 836–847 行结束分支的条件更新不能外推至 1012–1020 行普通分支。

**并发依据**　FlowPartialEndPersistenceTest 第 197–200、260–274 行用同一办理人对步骤 A 两次提交到 END，断言后到者收到拒绝，A 仅有一条后继记录，实例在途且待办 B 保留。第 277–306 行另核结束与撤回竞争及双撤回。FlowServiceImpl 第 1564–1571 行对运行中的实例加锁，第 1490 行在撤回自动结束记录时使用，普通办理无此调用。TransactionCommitAspect 第 24–46 行管理事务提交与回滚，不能证明同一决定只生效一次。以上均为只读源码，未执行 Java 测试。

**实际接收**　[审批包](../packages/spark-approval/src/step-handover.ts#L264)声明只读原步骤与交接回包，单一普通直连时复核前序人和节点，汇合、退回和恢复不代猜。业务详情、运行详情与办理页[共用只读查询](../src/views/features/workflow/flow-runtime/use-flow-step-handover.ts#L37)。按本人、原业务行、模型、实例和指定步骤，经[原查询](../src/platform-adapters/resources/system/workflow/manage/flow-run-page/query/history-binding.ts#L218)读交接图及可见行。无设计图不影响已有完整步骤的查证。变更原人、实例、状态或关联行读取权限时丢弃迟回或撤回展示。[挂载验证](../tests/runtime/page/structured-config/workflow/flow-run-detail/bus-flow-detail-page-mount.test.ts#L48)覆盖两方重开、非参与人、无人员步骤、换人、撤权、图缺失及原查询变化。使用本地夹具，未执行实服写入、真实并发或签收。

**未证条件**　原 66 项中 52 项本地接通、14 项部分接通。审批服务与业务负责人仍需按原申请和步骤核同人并发时的有效决定次数、原次回执及迟回，下一办理人独立签收后以原业务行确认消费。缺少这些证据时只查原次，不重发、不增加办理资格。未改 Java，未开 Node 服务。

**清理与恢复**　删除办理页私有的异步回显逻辑，更新旧的必有接收人断言，测试复用工作台场景字段和既有双端挂载。仅有主工作树。三端已回读恢复点 `b8315275ffd5b6b5b3d4b7cf78d92d390c593fb2`，原有 16 个实现、配置和测试文件已按原路径 git show 核实。新增文件为 `src/views/features/workflow/flow-runtime/use-flow-step-handover.ts`，换行按仓库规则处理。

**合并验收**　审批包先见 2 项失败，详情页首组 9 项失败。追测撤权及原状态变化时发现 2 项旧结果未撤回，修正后定向通过 17 项，按名称跳过 37 项。审批包类型检查及 8 项用例通过。两次 `verify:cross-layer` 各执行审批包 8 项，分别配对详情 54 项、办理 109 项，均退出 0。工作台、公共入口等 4 文件 86 项通过。TypeScript 6.0.3 拒绝缺项、错型和修改只读回包等 12 个错误调用。首轮根检查发现权限夹具未判空，修正后 `pnpm run verify` 退出 0，服务登记 625 项、静态消费 261 处。生成并复验 ClassModel，2,000 份分片，10 份受影响声明无语义缺口，全仓仍有 50 处。首轮根全量 956 文件，21,370 项通过，2 项失败。共用查询把步骤键重复与实例、模型不符归为同一错误。拆分无效键、重复键、实例不符及模型不符的提示，保留原有唯一性断言。办理运行时原文件复测 65 项通过，详情页 4 项仍断言合并提示，改为逐场景核对实例和模型错误，仍验证错误数据不展示。重新生成 ClassModel 后跨层配对与根校验均通过。定版 `pnpm run test:run --maxWorkers=2` 退出 0，956 文件、21,372 项通过，用时 2,336.91 秒。

<a id="appworks-excel-1316"></a>

#### 第 1316 批 · 2026-12-28 由原批独立核对指定目标

**工作令**　工作包 12，[03-07-05-02-02](plan-tree/03-07-05-02-batch-results.md#03-07-05-02-02)、[04](plan-tree/03-07-05-02-batch-results.md#03-07-05-02-04) 一个合并批。主仓 main 改前干净，类型基线通过。按 00 和六份末级计划文件名核 14 项。验收要求为当前人能在原应用用原日志核对指定对象，包括首屏以外的目标。错配、失权、结果未知不得重新派发。

**依据**　只读 Java e1eccc1b5。DefaultFields.java 第 29 行与 FieldEnsureAsyncService 第 44–59 行确认 lingma_sys_task_id 为系统字段。SheetDataServiceImpl 第 1635–1642、1661–1710 行对转换后的行或原行写日志键，新增可能生成新主键。ImportLedgerWriter 第 45–78 行按物理库表记录数量。20260919_ImportFileLedger.sql 与 ImportLedgerWriter 第 47–63 行确认外键指向文件日志 rowid。Excel 第 289 行以同一个 logId 写文件键和批次键。多文件不能按共享批次键区分目标，分表数不能给出工作表每行的落库键和失败原因。系统列不得绕过[原查询限制](../packages/spark-data/src/strategies/query/read-result-delegate.ts#L288)。

**已接收**　[批量包](../packages/spark-batch/src/excel-import/import-ledger.ts#L162)以只读范围、日志和分表明细键区分原批、当前可见目标和逐源行结果。提交前限定原应用和方案库表。[原业务视图](../src/platform-adapters/resources/semi-structured/excel-import/catalog/import-target.ts#L57)复核正式主键、登记字段及日志可读别名，按应用库关系和物理表匹配分表。[业务页](../src/platform-adapters/resources/shared/business-file-host.ts#L230)对当前行重开复读。参数行凭原方案、工作簿和回执独立复核，可用 targetKeyField 从本人原查询指定主键。目标和最多 20 条的预览分开，不能把普通同值列当外键。[重新打开](../tests/runtime/page/semi-structured/excel-import/excel-import-formal-editor.input.test.ts#L418)核首屏以外第 27 条，并覆盖换行、换批、错库表、撤权和结果未知。

**关联核查**　WorkflowServiceImpl 第 173–187 行把本次节点执行与实例键关联，异步落记录。WorkflowQuartzSyncService 第 19–24 行按企业和定义号寻址调度任务，不足以证明原次执行版本。FlowServiceImpl 第 836–847 行只对结束分支锁定原实例并核待办条件。普通分支第 410–418、1012–1020 行按状态预读后按键更新。FlowDeliveryFacade 第 41–48、72–78 行按配置投递，FlowDeliveryStore 第 43–54 行核投递版本，不能代替原步骤并发裁决。ReadTime 列及后继待办均不能证明本人签收。沿原执行号、原申请及决定键核迟回和独立接收，未决只读。

**仍需核实**　原 66 项为 52 项本地接通、14 项部分接通。导入服务与业务模型责任方需按原批给出源工作表、原行、转换及逐目标结果的关联，核合并行、部分成功、作废及不可见行。未证明时保留 rowOutcome=unknown、replayAllowed=false。业务模型未提供可读投影时不开放目标反查。未操作实服，未修改 Java，未启动 Node 服务。

**清理与恢复**　移除首屏代替原行的读法、重复取号及仅凭同值列断言成功的样本，重用现有入口测试，更新受影响的计划引用。唯一主工作树。恢复点 `5acb41e76573ec785628df593c3a4e3c2c02562a` 的三条正式远端引用独立回读一致。按原路径 git show 已核原有 17 个实现、测试与说明文件，新增文件为 `src/platform-adapters/resources/semi-structured/excel-import/catalog/import-target.ts`。换行按仓库规则处理。

**合并验收**　改前定向测试 2 个包级、10 个宿主反例失败。改后定向 44 项通过，另 140 项按名称未选。批量包类型和测试 24 项通过。跨层 batch 与目录页 15 和 155 项、input 与导入编辑页 6 和 29 项，公共入口 7 项通过。10 个错误调用被编译器拒绝。生成 1,999 份 ClassModel 分片，核清单、9 份相关分片和实际入口。全局 51 条原语义缺口，相关文件 0 条。接口登记 625 项、消费 261 处一致。根 verify 退出 0。初次根全量 21,359 项通过，接口页面新增输出权限提示 1 项未等到，退出 1。原文件单独复测 110 项通过，未能复现。改为分别核原接口本次样本和权限提示，仍要求只取样一次、无草稿、无保存。更新后定向 3 项通过，107 项按名称未选。定版 `pnpm run test:run --maxWorkers=2` 退出 0，956 文件、21,360 项通过，用时 2,140.80 秒。

<a id="appworks-event-1315"></a>

#### 第 1315 批 · 2026-12-28 原业务事件定位工作流实例

**工作令**　工作包 10，[03-07-06-02-02](plan-tree/03-07-06-02-process-instance.md#03-07-06-02-02)、[03](plan-tree/03-07-06-02-process-instance.md#03-07-06-02-03) 一个合并批。主仓 main 改前干净，类型基线通过。按 00 及六份末级计划文件名核 14 项，沿第 1311 批业务页追到原事件输入。验收要求为本人在原应用获准的按钮可独立查到同一原行、事件、执行、实例及步骤，错配与结果未知不得重发。

**依据**　只读 Java e1eccc1b5。WorkflowController 38–47、WorkflowServiceImpl 77–137、173–254 的 Run 返回起点输出。递归下游未改写返回值。起点参数按节点键保存。ConvertObjUtils 75–96、131–133 将 Map 和 List 写成 JSON。节点新增、更新由执行器异步派发，原实例 BaseWorkflowInstance 只带行键、定义键及状态。433–446 处理试跑输出，不能将其截断规则推到正式执行。platform-schema.sql 3900–3920 的 input_params 为文本，已登记原生列才可作候选过滤。按键回读不证明实际采用的版本。Excel 的 LM_TASK_ID 定位文件批次，VoidImportPlanner 的作废范围不能裁决每个源行。审批 FlowServiceImpl 836–847 的条件结束不能外推至 410–418、1012–1020 的普通按键更新。

**已接收**　[公共包](../packages/spark-process/src/run.ts#L113)要求单行同步回包命中原主键，异常只交待核。[已发布动作](../src/platform-adapters/resources/shared/business-file-host.ts#L161)用 eventField 指向原查询事件列，另选 executionField 或 lookup=event，不混用。后者在同一定义内定位起点，在该节点内以原事件文本[预选执行](../src/platform-adapters/resources/structured-config/workflow-definition/instance.ts#L201)。两次均限首屏两条，只接受完整唯一的可见候选。[按原始输入复核](../packages/spark-process/src/instance.ts#L236)物理行键和独立事件，成功还核输出位置。[主项目](../src/platform-adapters/resources/structured-config/workflow-definition/business-run.ts#L276)复核原行、定义、登记、实例和本人权限后交逐步状态与可见交接摘要，禁止交原文或重发。多候选和未读全均待核，不能选最新一次。

**余项**　[逐项验收表](#appworks-package-lines-1263)仍为 52 项本地接通、14 项部分接通。数据流负责人须按原次验证异步表触发、定时与失联迟到时的采用版本和分支。流程与审批接收人须以本人查询对上人工任务及签收。未修改 Java、未启动 Node 服务、未操作实服。

**测试与清理**　流程包类型及两文件 16 项通过。`pnpm run verify:cross-layer packages/spark-process/src/tests/workflow-graph.test.ts tests/runtime/page/structured-config/catalog/formal-topic-pages.test.ts` 退出 0，10/10 和 149/149。公共入口 7 项，10 个编译反例逐条拒绝。生成并核对 1,998 份 ClassModel 分片清单和相关类型，既有语义缺口 51 处，本批改动文件无缺口。正式生成接口消费索引，仅 Run 行号变化。625 个接口、261 处消费。`pnpm run verify` 退出 0。定版 `pnpm run test:run --maxWorkers=2` 退出 0，956 文件、21,351 项通过，用时 2,329.13 秒。同一组[业务页用例](../tests/runtime/page/structured-config/catalog/formal-topic-pages.test.ts#L148)净增 13 项，替换无主键的旧成功样本和仅计数组长度的断言。单一主工作树，无独立临时副本。恢复点 `10243f38d317500ae42e2a56251c8fc9cbf32974` 三远端回读一致，按原路径核过 `git show`，由 Git 按仓库规则处理换行。

<a id="appworks-contract-cleanup-1314"></a>

#### 第 1314 批 · 2026-12-28 三文件操作范围及过时测试清理

**工作令**　用户新增测试清理要求。主仓 main 改前干净，`pnpm run typecheck` 基线通过。工作包 02、20，一个合并批。按 [03-02-03-02-06](plan-tree/03-02-03-02-ai-candidates.md#03-02-03-02-06)、[页面生产](plan-tree/03-05-01-page-production.md)、[04-01-03-02-04](plan-tree/04-01-03-02-page-runtime.md#04-01-03-02-04)、[05-01-03-02-03](plan-tree/05-01-03-02-component-interactions.md#05-01-03-02-03)核正式输入、暂存和接收。范围为项目与组件包测试、宿主操作范围、类型检查收集、离线验收和原文档。要求同一文件的操作判断一致，失效零写回，类型约束继续生效，验收脚本收集准确。

**实际修复**　原用例以未接入任何对象的保存替身、空节点树和同一操作的重复否定代替部分行为。重写后规则、脚本、样式各复现一次项目读取未落实操作范围。页面设计的项目入口和页面工具按同一操作范围读写三文件。异步树编辑在原运行失效后不能暂存，当前运行只改原文件视图。按 PageToolFileName 和现行模型成员核方法与文件映射，清除已退役的版本恢复方法登记。[操作范围](../src/services/page-design/page-design-operation-guard.ts#L37)、[同一文件的两个入口](../tests/app/services/page-design-operation-guard.test.ts#L45)、[异步编辑](../tests/app/services/page-design-operation-guard.test.ts#L71)。3 个反例从失败转为通过。当前人逐对象许可、基准版本、并发拒绝和混合提交分项仍按原命令核实，没有据此认定整项接通。仍为 52 项本地接通、14 项部分接通、0 项缺交付。

**测试取舍**　从根配置覆盖的 958 个文件提取测试声明、同名和相同回调候选。逐项核拟删内容及其实际消费者，参数化标题和回调相同不能单独证明重复。正式子查询入口和冲突图的输入集不同，Excel 配置删除与修改的原行、子表重读也不同，保留各自回归。未按年代或数量批删。

| 旧覆盖 | 当前覆盖及数量变化 |
| --- | --- |
| 项目模型 2 项旧方法名断言、宿主 9 项 | 合并重复工作区断言，宿主 10 项覆盖现行入口和原始操作限制，包含三文件各一组、真实文件视图编辑的有效与失效两组。净减 1 项。离线验收改用 [精确收集](../scripts/verify-model-convergence-offline.mjs#L15)核当前记录存储和设计门面。 |
| 下拉字段 14 项 | [4 个业务场景](../tests/ui/field/choice/field-select.test.ts#L67)。两种所谓来源实际传入同一组选项。核原生值和显示名、空值及开关、非空连续选择、0 和文本零、清空、显式值与回调取消。净减 10 项。 |
| 共享属性 1 项恒真断言 | [15 组纯类型约束](../packages/spark-component/src/tests/field-shared-props.typecheck.ts#L40)归组件包。双侧编译并查全部可选键，净减 1 项运行测试。 |

**验证**　主仓 verify 通过，含类型、lint、规则和接口清单。两包独立类型与测试通过，项目模型 459 项、标准组件 536 项。定向 196 项设计与 62 项字段回归通过。模型离线验收 7 文件 313 项，跨层实际执行项目运行 133 配门面 10、字段变更 5 配下拉 4，另核文件字段属性 3 项。各组有重合。5 个内存编译反例均被拒绝，包括删除可选属性、错填与退役方法、漏列样式和错填操作域。重生成 ClassModel，核 1,998 分片清单及操作门面、RSelectProps、PageTool、ProjectBlueprint 来源，原有 51 处说明缺口未增加。定版 `pnpm run test:run --maxWorkers=2` 退出 0，956 文件、21,338 项通过，用时 2,439.25 秒。相较上轮 958 文件、21,350 项，减少 2 个测试文件和 12 个运行用例，与上表相符。

**恢复**　删除前独立回读三端，均为 `3db0011f86eb1924d8b58736a1539a78ca04aaaf`。原路径 `packages/spark-project-model/src/tests/io/navigation-tree-sync.test.ts` 和 `tests/ui/field/field-shared-props-contract.test.ts` 已经 Git 逐文件核对，原对象 SHA-256 分别为 `2dcda9718072088b4f44a55651a86b5b3c1ba5b65fceadb770d98b6703441aba`、`6944492a40ca3de67b94c8c0014cc77cea6e2bcebcf4d9a2c0ac85ea30448fbc`。校验按 Git 原字节，工作区换行由 Git 处理。仅主工作树，保留当前测试与原始证据。未修改 Java、未开 Node 服务、未操作真实业务。

<a id="appworks-navigation-mode-1313"></a>

#### 第 1313 批 · 2026-12-28 按本人菜单和蓝图打开新窗口

**工作令**　主仓 main，改前干净，类型基线通过。工作包 01、02 的 [01-01-03-02-03](plan-tree/01-01-03-02-navigation-entry.md#01-01-03-02-03)，限一个合并批。蓝图包、应用壳和主项目接通菜单打开方式，核同域新窗口、撤权、独立装载和文件读完后的变化。修复现行计划的失效定位。原 10 项中只有蓝图移交补齐独立接收，上批工作流首建再完成一项。现有 14 项里仍有前端遗漏。本批接通新窗口，弹窗与嵌入仍列原编号，按 52 项本地接通、14 项部分接通、0 项缺交付计。

**新增依据**　参考 Java `e1eccc1b56c225212481ba276302d5e6b288e883` 的 FormDesignServiceImpl.java 95、133–160、403–419 和 MenuItemModel.java 28 给出本人树形菜单的整数 NavigationType。平铺接口的 navigationType 不能代入。原项目 `00adb6e83f20fe3d4ee5b42d5e7d05b162f49bed` 的 packages/platform/menu/src/menu/menu.ts 432–443 可核五种编码。原消费者丢弃该字段，两处单节点查询也未取列。此前用完整节点作夹具无法暴露这两处断点。

**接收结果**　蓝图模型统一登记 0 嵌入、1 弹窗、2 新窗口、3 当前窗口、4 子系统。未配置独立保留，清空写 null，不能写成 0。本人树形菜单和已保存节点共同核打开方式。新窗口保留正式应用、原节点、参数及片段，跳过自动首页。配置页读完文件再核，原生工作计划沿用相同入口判断。打开前再次检查当前菜单、父级、应用、页面工具与场景。入口变化时拒绝旧点击。[本人菜单](../src/platform-adapters/resources/shared/navigation-authorization-wire.ts#L137)、[原节点查询](../src/platform-adapters/project/blueprint-node-read.ts#L133)、[直达条件](../src/platform-adapters/application-access/blueprint-navigation-authorization.ts#L56)、[菜单投影](../src/platform-adapters/application-access/lowcode-navigation.ts#L406)、[新窗口交接](../packages/spark-app/src/navigation/useNavigation.ts#L559)、[主项目开页](../tests/runtime/auth-nav/navigation/navigation-entry-identity.test.ts#L246)、[文件读后复核](../tests/runtime/page-delivery/publication/lowcode-page-publication.test.ts#L843)。

| 计划树末级编号 | 已核事实与恢复条件 |
| --- | --- |
| 01-01-03-02-03 | 树形菜单的 NavigationType 明确打开方式。弹窗和嵌入还需本次发起入口与目标页面的正式引用，在原页撤权和独立重开时核对。子功能许可和数据菜单关系均不能代替页面引用。入口维护方需给出该引用的适用范围，核发起、选择、取消和提交回传。 |
| 03-02-03-02-02、06、10 | 个人 DOCX、蓝图整树和工具轮次可分别重读。AgentChatService 365–399、ConversationStore 192–220 在追加工具结果前已移除待处理项。会话方需核原修订附件、逐对象冲突结果和本次工具是否接纳。不能以待办消失判定成功。 |
| 03-06-07-02-02、03、04 | TableConstant 199、DictServiceImpl 217–255 指向 _Base_DictData。不能借 SysDictData.Status。资源方应按同源版本核可选性、维度归属及业务发生时的版本，分开复验历史引用和当前访问。 |
| 03-07-05-02-02、04 | SheetDataServiceImpl 1356–1377、1623–1704 新增和更新均写 LM_TASK_ID。ImportLedgerWriter 44–63 可定位原批次、表和数量。转换预览 sourceRow 不能证明提交后对应的主键。按原批核方案版本、合并行及一对多目标的写入和失败分项。 |
| 03-07-06-02-02、03、04 | 已能按原事件、起始执行号查实例和同步结果。WorkflowServiceImpl 433–446 处理试跑大输出，正式执行另核异步记录，WorkflowTimeJob 47–62 检查状态后再执行。流程方需核异步受理的版本、实际分支和人员交接，复验在途时停用及重开。 |
| 03-07-07-02-03、04 | FlowController 78–87 进入 FlowServiceImpl 398、410–418、836–847、1012–1020。结束分支有条件更新，普通分支先读再按步骤键写。TransactionCommitAspect 24–46 与 platform-schema.sql 5996–6000、6038–6040 不能单独证明同一步只生效一个决定。审批方需按原键核冲突回执、申请人和后继接收结果。 |

**工程验收**　首轮反例 17 项失败，修复后通过。spark-project-model、spark-app 独立类型检查和包测试分别 461、141 项通过。两组 `pnpm run verify:cross-layer` 各退出 0。记录存储 33 项配发布装载 108 项，菜单点击 11 项配主项目入口 14 项。TypeScript 6.0.3 内存编译通过正确调用，拒绝 9 个缺参、混用和只读反例。已执行 `generate:class-model-surface`，核清单、相关分片与消费方，现有 51 条说明缺口未新增。首次 verify 指出 3 处接口消费行号漂移。以 `generate:lowcode-contracts` 刷新，625 端点和 261 处消费不变。复验 `pnpm run verify` 及 2 文件 110 项通过。各组覆盖有重合。

**本地范围**　定版 `pnpm run test:run --maxWorkers=2` 退出 0，958 文件、21,350 项通过，用时 2,710.79 秒。根全量期间仅刷新消费清单的行号并同步文档，源码与测试候选未变。真实路由使用内存历史，网络回包和浏览器开窗使用替身。未修改 Java、未启动 Node 服务、未操作真实业务数据。实服部署、窗口策略及本人权限另验。

**清理与恢复**　只登记主工作树。合并总目标过时队列，移除宿主重复的空值修补。按历史声明和当前调用修正 177 处空行或越界、9 处失效区间及本表 16 处移动引用，刷新需求文件现状。旧版在三端回读一致的 `dd607869fe0a8f77bf7844760780ddb0cbbb0e8e`，按原路径 `notes/plan-tree/` 回查。已核 Git 对象及 `00-appworks-plan.md` 原第 143、316–324 行，Git LF 版 SHA-256 `709aa00cbd9578cebcd9a2f01b6500e5c17298090e37b85747cc1f648367fce7`。工作区沿用各文件原换行，不保留旧版副本。

<a id="appworks-creation-1312"></a>

#### 第 1312 批 · 2026-12-27 工作流首建和原号恢复

**工作令**　用户委托继续逐项接通，本批对应工作包 10 和 [03-07-06-02-01](plan-tree/03-07-06-02-process-instance.md#03-07-06-02-01)，编号包协作。主仓 main 改前干净，类型基线通过。预算一个合并批，限公共包、原场景与主项目消费、测试和对应文档。新依据为原项目 sparkproject 提交 `3a6bf50be3ec174998bce932e7abbe3dca7c2b98` 的 `packages/data/metadata/src/api/StructuredConfig/DataWorkFlow.ts` 第 14、178–200、309–329 行，明确先存未赋码的空字符串，按原行和指定规则取得编码后只更新该列。参考 Java `e1eccc1b56c225212481ba276302d5e6b288e883` 的 platform-schema.sql 3771–3775、CrudServiceImpl 781–788、CodeServiceImpl 145–184 支持该顺序。须核本域可见的实际规则、建行、分配、回写、失败恢复和独立重开。无正式来源不派发，不向实服写数据。

**本地结果**　工作包 10 中的定义流程从部分接通转为本地接通。编号包比对应用、规则、物理表、主键和指定编码列。流程包把停用初版与已赋码交接分开，Java BaseWorkflowDefinition 24–27 明定 1 启用、2 停用，库表默认 0 不能替代停用。原目录按当前人查询状态和规则，核分配登记后才建行。原新增确认后只派发一次领号，查本人原分配，只回写该键编码。重查原行后才交设计。新实例对已有未赋码行只能按本人分配补写。遇任一步失联只核原批次，不重复建行、领码或回写。未取得原请求终态、分配冲突或登记变化时保留未决。此前“没有首建顺序依据”的记录由本批新证据承接。指定规则键来自原业务调用，不推断当前部署已经配置。

**有序复核**　从 00 总目标按六份文件名和末级号对照原 15 项。原来推进 10 项时，只有应用蓝图移交补齐独立接收。本批再完成 1 项。原 66 项现有 52 项本地接通、14 项部分接通、0 项缺交付。按[原表](#appworks-package-lines-1263)的行级证据判断，不按新增方法计数。

| 计划节点 | 本轮对照与可复验边界 |
| --- | --- |
| 01-01-03-02-03 | 菜单与子功能查询在原客户端也按入口和功能消费。缺本人、发起节点、目标引用及弹窗或嵌入方式的对应，撤销内部引用后须独立重开。 |
| 03-02-03-02-02、06、10 | 文件版本与原需求修订附件需共同查证。蓝图整树回读不能替代逐对象版本冲突结果。V1 工具明细不能接管另一项目策划会话的未决调用。 |
| 03-06-07-02-02、03、04 | TableConstant 199 指向 _Base_DictData，DictServiceImpl 217–255 使用原表。platform-schema.sql 4272 的 SysDictData.Status 不属于 6100 的原表。维度还须核业务发生版本和实际归属，历史引用与当前授权分别验证。 |
| 03-07-05-02-02、04 | 已有目标日志键、文件及分表结果。按原表映射核转换后多个目标或合并行还缺逐源行结果，不能按行号猜配、用汇总推导失败或重发。 |
| 03-07-06-02-01 至 04 | 首建由原定义和分配共同查证。同步输出、起始执行和实例可分别查，异步事件受理与实际版本、后继分支及人员交接、并发停用仍须执行方证明。 |
| 03-07-07-02-03、04 | 普通处理与结束节点分支不同。FlowServiceImpl 410–418、836–847、1012–1020 的读写约束不能互用。需核同一决定唯一生效及申请人和后继双方实际签收。 |

**合并验收**　`pnpm run verify` 退出 0，含类型检查、lint、规则、ClassModel 与 625 个服务端点和 261 处静态消费核对。`pnpm --filter @spark-appworks/spark-{numbering,process} run typecheck` 及各包 `run test:run --maxWorkers=1` 逐包执行，退出均为 0。编号 32 项，流程 16 项。两组 `pnpm run verify:cross-layer` 分别为编号 32、流程图 10 和同一 formal-topic-pages 136 项，去重 178 项。内存编译的 21 个缺参、类型、状态与只读反例全部被拒绝。`generate:lowcode-contracts`、`generate:class-model-surface` 已执行，核 5 个模型分片及消费者。全仓原有 51 条说明缺口，本次改动文件 0 条。

首次根全量退出 1，958 文件中 3 个失败，21,326 项中 12 项失败。目录尚未领码就读取人员，两组触发配置测试未装配新命令。将身份固定推迟至首次处理，续办仍核原人。两组触发测试共用真实目录绑定，普通设置取领码人员或规则即报错。定向 5 文件 25 项通过，重新生成模型、检查主仓和跨层验证全部通过。定版 `pnpm run test:run --maxWorkers=2` 退出 0，958 文件、21,326 项通过。本地夹具独立重开核设计、错人、错应用、错表、编码冲突、丢建行回执、丢领码回执及丢写回回执。未修改 Java、未启动 Node 服务，未实施生产写入或实服验收。

**清理与恢复**　清理前只登记主工作树。核正式引用、构建脚本与运行状态后，按标记、目录内容和时间逐一检查旧的 `artifacts/.responsibility-layout-implementation/*-release/source/dist` 及同层 `packages/*/dist`。限定仓内绝对路径，不跟随重解析点。共移除 93 个旧前端输出、560 个旧包输出，247,446 个文件共 1,657,775,105 字节，再移除 689 个空目录。当前构建可由 `pnpm run build:packages` 和 `pnpm run build:fe` 再生成。保留当前生成物、原始取证、补丁、未核清的历史恢复资料及在用配置。取消旧的固定拒绝首建逻辑，不保留兼容入口。

**滚动归档**　清理前按 `origin/main`、`gitlab/1031`、`github/master` 独立回读并验证提交可达。用 `git show 14f7b3b869dbf24f99bff67f31b12c1dc4b124a7:notes/data-space-retirement-ledger.md` 核第 1909–4659 行和旧看板。Git 原文件 SHA-256 为 `3ec5c9404b74da1dc84a50854a0682c407b410e8a1de1c973aea9e90ea81a778`。按 LF 对比旧段一致后以固定提交链接承接，保留原有 107 个定位锚点、正式取证条件、工作包矩阵和待回填记录。

<a id="appworks-handoff-1311"></a>

#### 第 1311 批 · 2026-12-27 核实正式业务执行与原次交接

工作令来自[现有 15 项](#appworks-package-lines-1263)。主仓 main 从 `906e8257a048064c650af752503e2956c814fb7f` 起，改前干净，类型检查通过。按六份计划文件名依次核业务要求、正式模型、服务执行与主项目消费者。预算一个合并批，限现有公共包与业务入口、测试和对应文档。只在已发布的明确动作和本人获准的查询内接入，核正式输入、命令回执、按原件及原键读回、无权和未决恢复。Java 只读，不开服务、不写真数据。

**本地结果**　按六份平铺计划核 15 项，按原编号统计仍为 51 项本地接通、15 项部分接通、0 项缺交付。上批 10 项有调用变化，只有应用蓝图移交补齐了独立运行接收。本批从 4 条业务链补上 3 个未消费端点和审批实例查询。下表区分本地可验的新增行为和验收时仍需的事实，逐项证据在[原 66 项](#appworks-package-lines-1263)。

| 计划节点 | 本地实现和实测边界 | 剩余依据与恢复方法 |
| --- | --- | --- |
| 01-01-03-02 | GetNavigationMenus 返回菜单引用，GetNavChildPermissions 核子功能，原入口可重验本人菜单。 | 由发布与调用方给出本次弹窗或嵌入从发起节点到目标的绑定，撤权后分别核旧页和新页。 |
| 03-02-03-02 | V1AiController 103、V1TurnApplicationService 322–327 按本人原轮次取工具执行。等待时保留会话和轮次，重开按调用号两读，只显示名称及状态。原件登记与项目修订分开，蓝图整树回读不作逐命令归因。 | 由项目持久记录提供修订与文件的绑定、逐命令裁决。AiController 的追加协议独立，按其原会话及调用号恢复未决，不能用另一协议回包授权重发。 |
| 03-06-07-02 | _Base_DictData 核 val、txt、typeid，未借用 SysDictData 的状态。维度绑定与目标现行定义各自有版本。 | 取原值停用记录、历史业务行归属与节点版本、有效期和撤销样本，独立验新旧实例及不可见依赖。 |
| 03-07-05-02 | SheetDataController 57–70 的 importExcelData 只收原件和 sheetConfigs。批量包按完整保存方案组装父子工作表、映射及启用规则，确认前后比对。同次登记及分表核完，按日志外键分页复查当前人可见的正式目标，复查不再次导入。 | SheetDataServiceImpl 275–305、1663 与 ImportLedgerWriter 47–63 给文件及分表依据。转换、插入和合并需要源行与实际目标的对应，按原操作核失败、未执行及可续办范围。 |
| 03-07-06-02 | WorkflowController 38–47、WorkflowServiceImpl 77–137、618–645 区分正式同步运行、按主键重读和返回列表。本人获准且确认后只发原主键。新实例可用原业务行已有的事件键、起始执行号核同次执行。 | 由原业务回执提供实际版本、同一对象多次受理和执行的对应。分支命中与人工任务另取证。首建赋码、触发停止与并发启动需按实际服务顺序核实。 |
| 03-07-07-02 | 已办、传阅、详情和钻取从 WFOBJID 回到原实例。核本人查询、模型和可选别名一致性。重读实例后撤销旧入口。 | FlowServiceImpl 410–418、836–847、1012–1020 的事前读取、结束节点条件更新和普通按键更新不同。由服务方按原请求核同人并发有效次数，申请人和接收人分别重开核原业务。 |

参考 Java `e1eccc1b56c225212481ba276302d5e6b288e883` 只读。本地未调用实服。未确认的业务操作只核原次，不重复写入。

**合并验收**　定版候选 `5fb60fbf51d2`，`pnpm run verify` 退出 0。类型、lint、架构、页面、依赖、ClassModel 和服务合同检查通过。页面薄层扫描提示复查 business-run.ts 的 JSON 比对，已核只对照确认前后的定义字段和来源标识，未复制编辑基线。生成清单 1,996 个分片，现存 51 处说明缺口，本批文件 0 处。静态消费从 258 到 261 处，共登记 625 条端点。AI、批量、流程、审批逐包类型和测试均退出 0，45 文件 429 项。`pnpm run verify:cross-layer` 四组实际执行 AI 16 + 121、批量 5 + 27、流程 9 + 121、审批 7 + 43，退出均为 0。AI 与流程复用 121 项主项目用例，四组共执行 349 次，去重 228 项。TypeScript 内存反例 31 个全部拒绝，覆盖错误模式、漏填版本与只读回执。

`pnpm run test:run --maxWorkers=2` 定版一次，958 文件、21,309 项均通过，退出 0，用时 2,466.30 秒。与第 1310 批相比根测试增加 22 项。未开启 Node 服务、未启动或修改 Java，未做正式部署、真实业务写入、并发或双人验收。

**清理与恢复**　主仓仅 main，无附加工作树。已办、传阅删除对步骤模型别名的强制投影，复用正式实例查询。文件和工作流共用原 DataTable 命令派发，不保留第二条提交路径。错误调用在内存编译，生成目录供现行模型消费者使用，不纳入提交。改前文件可从三端回读一致的起点提交按原路径回查。

<a id="appworks-handoff-1310"></a>

#### 第 1310 批 · 2026-12-27 从原提交到接收实例

工作令取自[功能表](#appworks-package-lines-1263)。用户所说的 18 项中，上一批已接通固定批次和按次报表生成。本批从 main `75357bfa02ebfabd2d3e3f68f74c6e1dc281017a` 按计划树文件名展开剩余 16 项。预算为一个合并批，范围限上述功能的公共包、主项目消费者、场景和回归。出口核对实际入口、本人查询、正式关联及失败恢复，拒绝用本地检查替代实服证据。参考 Java 只读，不启动服务，不写真实业务。

**本地结果**　改前类型检查通过，主仓无未提交改动。按六份平铺计划核 16 项，本批改动涉及 10 项，08 移交应用蓝图新增本地接收证据。66 项现为 51 本地接通、15 部分接通、0 缺交付，9 个包在列明范围内全部接通。其余各项分别保留到主责节点，不能用本地接通替代实服验收。

| 计划节点 | 本次可复验的操作 | 尚需由原服务或业务方提供的依据 |
| --- | --- | --- |
| 01-01-03-02 与 03-02-03-02 | 设计者发布后刷新本人菜单，重新取正式节点，用独立运行实例验证版本后释放，不触发页面动作。装载失败保留发布回执。 | 接收人在已启用企业复验撤权及换版。弹窗/嵌入须核发起节点。AI 文件与原修订的绑定、批量命令逐项授权和会话工具分项结果仍需原始对应关系。 |
| 03-06-07-02 | 维度绑定回执后重新核原目标身份及有效版本。目标换版保留待复读状态，恢复后仅核原写入。 | 字典需本模型的逐值停用依据。维度需发生时的企业或应用归属及原节点版本，以跨期记录和撤销前后两个实例核验。 |
| 03-07-05-02 | SheetDataServiceImpl 275–305、1623–1705 和 ImportLedgerWriter 49 可追文件登记与增改。参数来源用完整上传标记精确查唯一可见记录，再用正式登记键复读文件、分表及标记。目标来源坚持核原行外键。回包丢失、同名换件、重复标记均禁止重发。 | 单文件日志与分表写入数量不能证明每条源行结果。须以原行到实际写入键、失败或未执行结果核分项续办。 |
| 03-07-06-02 | WorkflowServiceImpl 117–137、178–202、855–878 将匹配行交给起始节点。通过原执行号及事件字段和文本键核起点、成功输出和实例，再核同实例的共享输入。起点重复、事件冲突或记录变化不交接。 | 同一对象多次触发时，受理回执需能对应唯一执行。共享输入不证明实际分支和人工签收。另需首建编码来源、并发停用与历史保留依据。 |
| 03-07-07-02 | 由 WFOBJID 回到 WFOBJ_FLOW 核 WFMID 和业务行，另核本人待办及可见后继。FlowServiceImpl 1004–1015、1889、2379、2511 支持区分被抢签、强撤、强退、驳回。 | 410–418 先读状态和接收人，836–847 结束节点有条件更新，1012–1020 普通更新按步骤键。TransactionCommitAspect 管事务，不能证明同人两次并发只有一次生效。需凭原请求分辨有效决定及次数，再由申请人和下一办理人独立核实业务消费。 |

参考 Java `e1eccc1b56c225212481ba276302d5e6b288e883` 仅静态核对。正式请求、企业样本和并发实测没有执行。无新输入时保留未决，不推测授权、不重发业务。恢复以原提交、原人和执行域、独立回读及下游消费为准。

**合并验收**　五组跨层验证退出码均为 0。发布装载 8 / 310、维度引用 23 / 141、批次定位 15 / 25、流程事件 8 / 112、审批决定 7 / 109，斜线前为包内用例数，后为主项目用例数，合计 758 项。五包独立类型检查和 32 文件 307 项测试通过。两组结果有重叠，不与全量累加。22 个错误调用均被编译器拒绝。

接口登记再生为 625 端点、258 消费者，内容无差异。正式生成 ClassModel 共 1,993 份分片，抽核变更模型，既有 52 个语义缺口未涉及改动文件。主仓 `pnpm run verify` 通过，包含类型、静态检查及规则。页面设计的 JSON 序列化提示分别是内容摘要和发布清单生成，未另建编辑基线。

`pnpm run test:run --maxWorkers=2` 退出码 0。根全量 958 文件、21,287 项一次通过，用时 2,177.20 秒。复核源文件与配置摘要，验收前后一致。全程未启动 Node 服务，未修改、编译或启动 Java。

**清理与恢复**　主仓只有 main，无附加工作树。移除步骤对非实体列的强制依赖，复用原运行入口及上传规则，不保留第二套路径。未落盘临时反例，生成目录留给现行模型消费者，未纳入提交。修改前内容可从三端已核实的起点提交按原路径回查。

<a id="appworks-handoff-1309"></a>

#### 第 1309 批 · 2026-12-27 按原批、起始执行、办理步骤和出件号交接

工作令取自[功能表](#appworks-package-lines-1263)剩余 18 项。main 起点 `552080516260d782aae6afbcd34ddb5bc8ca96db`，参考 Java `e1eccc1b56c225212481ba276302d5e6b288e883` 只读。预算一个合并批，沿 00 及七份平铺节点按文件名展开。以公共包、主项目正式调用、独立重开及反例通过为本地出口。不得写 Java、启动服务或操作真实业务数据。

上批减少两项源于正式表登记和 PDF 复核各补齐末段。没有每批两项上限。本批按原编号接入 **7 项**，其中固定批次和生成正式成果满足本地出口，Excel 导入、汇总恢复、触发、本人决定和双方查证仍有下游条件。其余 11 项核清现有边界，没有用回读次数折抵。**15 包共 66 项，50 本地接通、16 部分接通、0 缺交付。** 九包在本表内全部本地接通。

- **01-01-03-02、03-02-03-02、03-06-07-02**　按主责文件逐项核了 1、4、3 项。本人菜单与 GetNavChildPermissions 未给出本次发起和目标的配对。个人 DOCX 与 planningAttachmentRef、整树与逐命令结果、发布清单与企业实际启用、V1 草稿与 AgentChatService 工具调用分别缺原次对应。_Base_DictData 不能借 SysDictData.Status。维度 binding_version 不指向历史节点，Excel 视图现行版本也不能补写为历史。恢复时由相应模型或执行域提供原引用、版本、权限及撤销样本，分项重开。没有改写这些业务记录。
- **03-07-05-02**　SheetDataServiceImpl 第 115–117、275–305、1663 行和 ImportLedgerWriter 第 47–63 行可证方案、同事务日志、目标外键和文件名上限。接口回成功提示，未直接交付日志键。发布按钮声明目标 logField 后，按原授权行主键前后复读。只用新外键查文件日志及分表。确认显示含随机号和合并摘要的上传名，本地文件不动。原业务可按现有保存许可留存 proofs 中的 receipt。新实例用 business.verifyExcelImport 及 evidenceField 核原凭据、工作簿和当前方案，拦截同内容不同次。无原字段不猜键，丢包不重发。第 1188、1372、1394 行可变换输入和生成键，须有逐源行结果才可判定续办。
- **03-07-06-02**　WorkflowServiceImpl 第 110–137、398–430、483 行和 WorkflowTimeJob 第 62 行区分正式运行与虚拟实例。可由节点执行 rowid 查 workflow_instance_id，复核定义起点和对应输入，重读实例、步骤和原起点。只输出输入条数。原业务保存或时间事件仍须有同次触发标识。首建编码非空而领码先读已有行，人工步骤无同一办理键，停用无并发启动裁决，三项维持原限制。
- **03-07-07-02**　FlowServiceImpl 第 410–418、836–847、968、1039–1061 行证明原接收人限制、结束节点条件更新及汇合代结。独立 handlingDecision 查询以 Executor 核实际执行人，核原步骤、模型、实例与接收人。未知回执不刷新原待办凭据，不重交。FlowHistoryService 第 27–44 行只证本步收发范围。普通分支和同人两次提交要分别核唯一生效决定，下游按原业务键另验。
- **03-07-08-02**　ExportController 第 156–171、287–318 行选择启用版并按业务键命名。用户确认后按获准目录追加本次 outputId，原回执记录范围、版本和字节摘要。两次生成同名同内容文件也能各自重开。实服仍需在同一授权域核子目录、换版竞争、留存及撤权，前后复读不能证明执行瞬间使用的模板版。

**验证与交接**　改前类型基线、合并候选的类型、静态检查和架构门禁均通过。`pnpm run verify` 通过。四包独立类型检查及 7 文件 54 项测试通过。五组跨层测试通过，15 个错误调用均被编译器拒绝。`pnpm run test:run --maxWorkers=2` 一次跑完 958 文件，21,272 项全部通过，用时 2,199.85 秒。跨层按包内及主项目实际执行数记录，批量输入 4 与 22、日志 14 与 22、流程 7 与 108、审批 7 与 107、报表 13 与 20，各组退出 0。两次 22 为同一文件，不累计。服务登记 625 条、消费 258 处。重建并核对 ClassModel 清单及十个分片，52 个既有说明缺口均不在本批文件中。

主仓仅一个工作树。测试过程未新增持久日志、临时工作树或独立计划。保留正式生成的模型缓存及本机忽略的原指令，服务消费清单按工具更新。未启 Node 服务，未改、编译或运行 Java，未对真实业务写入。计数仅反映源码与本地测试，未验正式部署、企业成员权限、双企业操作或服务并发。

<a id="appworks-handoff-1308"></a>

#### 第 1308 批 · 2026-12-27 从正式目录、核验报告及原轮次接续

工作令来自用户指定的[剩余 20 项](#appworks-package-lines-1263)。沿 00 及七份主责文件依次核对，预算一个合并批。main 从 `c1965c76c31cdf5186c30eaa006ba5f5d8490864` 开始，改前类型检查通过。参考 Java `e1eccc1b56c225212481ba276302d5e6b288e883` 只读。未启动 Java 或 Node 服务，未操作真实业务数据。

上批补齐的是按原分配续办、解除单笔模板引用。计数按业务接收结果，每个编号最多计一次。本批对照现有场景，两项有了从业务入口到独立重开的本地证据。**15 包共 66 项，48 本地接通、18 部分接通、0 缺交付。** 五个包的代码有变化，8 个包的表内项目全部本地接通。测试数据无法证明正式部署、业务签收或跨人授权。

| 计划文件与编号 | 本次主项目调用及可复现结果 | 未核边界 |
| --- | --- | --- |
| 01-01-03-02 · 03 | 本人菜单、发布指针和原直达路径核对有效。 | 仍须由发起节点和目标引用共同核准嵌入与弹窗。 |
| 03-02-03-02 · 02、06、08、10 | V1 已受理的时间表达式草稿可复查。只读原 Agent、会话和轮次，用户确认后更新原草稿。异会话、原字段已改均不采用，生成只派发一次。 | 项目需求采用哪版材料、逐项写入裁决、企业启用指针与旧会话的未决工具是四种独立证据。 |
| [03-06-07-02 · 01](plan-tree/03-06-07-02-resource-references.md#03-06-07-02-01)、02 至 04 | 表和视图新批登记前用原库及候选名查正式目录。已有登记显示正式键。旧名单重开仍只有一次登记。读 BaseViewList.version，Excel 独立重开核当前版本，同键换版拒绝选择或保存。表按正式身份和字段类型核查。 | 首项限当前可选目录。表无同名版本列，空版不补值。尚缺逐值停用、历史维度归属与原引用历史版本。 |
| [03-07-05-02 · 03](plan-tree/03-07-05-02-batch-results.md#03-07-05-02-03)、01、02、04 | PDF 按 InspectionModels.FileResult 的来源键定位原 PDF 或 ZIP。清单含原件摘要及本次结果摘要，不含路径与正文。倒序结果、同名换内容、跨实例重开、同名 ZIP 成员和规则实测值变化均有反例。Excel 业务按钮按原行日志键查当前模型可见目标，最多返回首屏 20 行。 | 本地清单仅供持有人复核，不能视作服务器签章或授权。Excel 首次响应未回本次日志键，未从可见行反推原模板、源行或重试资格。 |
| 03-07-06-02 · 01 至 04 | 运行记录按定义和状态分页，不默认选中。第二条实例独立核节点执行、失败及重试，另一个定义不混入。 | 缺同次首建赋码、事件到实例、执行到人工任务的关系和停用时的并发裁决。 |
| 03-07-07-02 · 03、04 | FlowHistoryGraphBuilder 与已办原查询共同核直接后继。桌面和移动端按当前收发参与人复查后继步骤、接收人和状态。 | 不能由普通连线推断本人并发胜出或对方签收，须双会话按决定键复查。 |
| 03-07-08-02 · 02 | 复核原过滤、模型、模板与产物摘要。 | ExportController 在执行时取版，仍须由本次任务标识实际版和首份文件。 |

**本批验证**　`pnpm run verify` 通过。5 包独立类型检查及 54 文件 541 项测试通过。7 组跨层验证通过，12 个错误调用均被编译器拒绝。`pnpm run test:run --maxWorkers=1` 跑完 958 文件，21,255 / 21,256 项通过，数组表头编辑用例超出 15 秒。原限时单独复跑所在文件 48 / 48 通过。根全量用时 4153.52 秒，退出 1。`pnpm exec vitest run --maxWorkers=1 tests/runtime/page/design/native/design-page/data-space-design-page.entry-history-arrays.test.ts` 用时 42.93 秒，退出 0。未修改该用例、放宽限时或重跑同一候选全量。其余上述检查均退出 0。`pnpm run verify:cross-layer` 包内及主项目分别通过 AI 10 / 103、登记 10 / 59、视图 10 / 36、Excel 13 / 103、PDF 13 / 40、流程 6 / 103、审批 6 / 107 项，复用文件不累加。`generate:lowcode-contracts` 重建 625 个端点、258 处消费。`generate:class-model-surface` 重建并核对 1,989 个分片，`verify:class-model` 通过。既有 52 处说明缺口、2 条模型警告和 93 条页面复查提示仍保留。代码和配置摘要与定版候选一致。`git diff --check` 通过，仅主工作树，无新增过程副本，生成目录不提交。

<a id="appworks-handoff-1307"></a>

#### 第 1307 批 · 2026-12-27 从原分配续办和解除指定模板引用

工作令取自用户指定的[原 22 项](#appworks-package-lines-1263)，按平铺文件名及末级编号核 9 份计划，限一个合并批。主仓 main 从 `d822b2786b5e9c2dbf7f2c16d8fdd3f173a075f0` 开始，改前类型检查通过。范围含两个公共包、登记配置、原宿主入口和测试。参考 Java `e1eccc1b56c225212481ba276302d5e6b288e883` 只读，未启动 Java 或 Node 服务，未操作真实业务数据。

**22 项沿用的是整项验收口径。** 此前可核一笔分配或一个模板路径，尚缺重新打开后怎么办理。本批按原计划中选用的业务场景交付两项。15 包共 66 项，46 本地接通、20 部分接通、0 缺交付。8 个包的表内条目均有本地接收方。正式部署、权限样本和并发裁决另验。

| 计划节点 | 实际业务路径和本地退出证据 | 仍须独立核实 |
| --- | --- | --- |
| [编号 03](plan-tree/03-06-08-02-number-allocation.md#03-06-08-02-03) | CodeServiceImpl 第 128 至 184 行按规则和业务行查原分配。Excel 目录“核对领码”按当前人、业务行和规则重读唯一登记，确认后只写缺失编码。原写被拒、关页重开、回写成功，领码总数仍为 1。编号设计“核对业务占用”只取可见记录键，删除既存分段时重查流水和分配。第一次空查后新增占用也阻止移除。 | 仅覆盖现有规则分段移除，无整套规则注销、放号或历史清理。正式执行域需提供原分配表登记与可读样本，核跨会话并发和历史保留。 |
| [文件 03](plan-tree/03-06-09-02-file-reference.md#03-06-09-02-03) | Base_Import_solution.templatePath 可空。Excel 目录“模板关联”按业务键查同路径方案，读取原件摘要前后核对可见清单，确认后只清空该方案路径。原回执确认后按键重读，并从新实例核另一方案原件内容未变。 | 当前查询的可见清单不推定全局引用。无文件删除。无跨请求事务保证。实服要用当前人原查询验撤权、并发换挂和其他可见方案。 |
| 输入和回包 | 编号包交付只读分配凭据与独立的占用结果，文件包固定原件版本、对象和剩余引用。编译反例覆盖漏业务键、漏分配键、漏摘要、错传引用键类型。 | 服务运行时仍核原身份、内容和状态。已确认但回读失败只复查，未决不重发。 |

**余下 20 项按文件名继续定位。** 每项保留[实际调用与复验条件](#appworks-package-lines-1263)。以下限制来自当前使用的接口与模型，不能由前端自行补出权威结果。

- 导航 1 项。原入口和目标引用需共同确认弹窗或嵌入，子功能许可不代替调用许可。
- AI 4 项。个人文件版本未指明原项目修订采用的材料，整批 CRUD 不能拆作逐命令授权和版本，发布清单不能代替企业启用指针，另一套按轮查询与当前会话、工具操作尚未证实同键。
- 资源 4 项。来源版本、字典值停用、维度历史与撤销后解释分开验证。参考库第 4272 行的 SysDictData.Status 不属于第 6100 行的 _Base_DictData，当前调用使用后者的 val、txt 和 typeid。
- 批量 4 项。导入和关联维护已共用模板定位。原批模板和行、导入结果关联、PDF 原件与报告、可逐行恢复的证据仍需按原操作取回，不能按名称或时间配对。
- 流程 4 项。首建编码非空且领号先读业务行。正式触发和实例、执行和人工任务仍须按原键相连。两次在途空查不能证明服务已停止接收新触发。
- 审批 2 项。本人并发决定和双方独立查证要区分，下一步骤可见不证明是本人提交生效。
- 报表 1 项。请求范围已固定，执行时所用版本和首份文件须由本次任务标明，不能在核验不清时自动再生成。

**本批验证**　两包独立类型检查和 52 项测试通过。三组跨层分别为编号 31 与方案 45、编号 31 与设计器 34、文件 16 与模板 48，均退出 0。8 个错误调用被编译器拒绝。首轮全量 1 项设计器独立加载失败，改为核占用时才读取登记能力，定向 78 项通过。下一候选有 1 项数据空间设计页超时，原文件单进程 43 项通过。模板缺字段与空值混同的反例已复现并修复。定版 `pnpm run verify` 和 `pnpm run test:run --maxWorkers=1` 均退出 0，958 文件、21,246 项通过，耗时 3,975.54 秒，未跳过用例，未放宽超时。正式生成并核对模型清单及相关分片，本批无新增成员说明缺口。保留原有模型说明缺口 52 处、模型规范提示 2 条、页面审查提示 93 条。未启动 Node 服务，未修改参考 Java。只在主仓操作，已清除临时诊断，反例编译未写磁盘。源码、测试及配置指纹 `5051ef6246c8355133ffbb0a7199158befbef5359623aabd60596973a895092a`。

<a id="appworks-handoff-1306"></a>

#### 第 1306 批 · 2026-12-27 公共包与主项目的 22 项交接

来源为用户指定的第 1304 批剩余 14 项和 7 项业务依据，以及第 1305 批已经提交的模板摘要。按平铺文件名和末级编号查 9 个节点，预算一个合并批。主仓 main 起点 `07062fe1ae315dc2b3609b2bdec88aaed1ebfb1d`，改前类型通过。范围限 7 个公共包、宿主、测试、生成的引用定位及原记录。只读参考服务工作区及提交 `e1eccc1b56c225212481ba276302d5e6b288e883`。验收期间参考工作区原有差异由外部清除。按同一提交的当前源码重新生成两份登记，627 变 625 的差额只来自 NoticeSourceController 的两条 SmartBid 接口，257 处消费者未引用它们。该差异不说明线上接口已下线。未改、编译或启动 Java，未启动 Node 服务，未操作实服业务数据。

**上次 15 项是发生改动的功能数。** 仅 03-04-05-02-01 生效绑定具备本项完整本地证据，正向能独立装配，反向覆盖换源、撤权、跨域迟回。其余 14 项在下列文件内继续实现，可逐项查[原编号、实际调用、未满足条件与复验入口](#appworks-package-function-review)。这批没有整项新增接通。15 包仍为 44 本地、22 部分、0 缺交付。共享检查可覆盖多项，不重复计作独立成果。

- 01-01-03-02 至 03-02-03-02。核原入口打开方式、策划树父子与顺序、AI 工具原轮次。主项目使用 AiController 和 AgentChatService，已确认工具回传没有发出才恢复。V1AiController 的按轮查询与当前通道尚未证实共用原服务键。查服务记录时须证明同一会话、轮次与工具调用。
- 03-06-07-02 至 03-06-09-02。核原表和库、字典选值、已有引用。字典当前不可见不能推断停用，引用现状不能解释旧版。验证历史语义要用来源方原登记和原业务行。
- 03-07-05-02。按 ImportLedgerWriter 的日志与分表关系独立读全两次，同键换库表或数量变化不交付。SheetDataServiceImpl 的提示不能绑定本次操作与日志。PDF 按 InspectionModels 检查证据区域变化。另核第 1305 批固定批次，摘要加取件后重查关联仍需原批版本和输入行。
- 03-07-06-02 至 03-07-08-02。WorkflowServiceImpl 异步写步骤，先到的终态可能未对齐，提示只复查。审批核其他接收人、不可核人员及交接状态。报表出件身份纳入主从模型、来源库表、正式关系与过滤摘要。旧回执缺少该依据时拒绝交付，不自动再次出件。触发事件、人工任务、本人并发决定、双方独立读取及实际导出版本各需按原键查证。

**七项依据逐条复核**。以下序号为各节点尾号。前端先消费已核字段，业务接收条件在原编号保持独立。

| 计划项 | 参考服务可核事实 | 本地动作与还需核实的责任 |
| --- | --- | --- |
| AI 02 | AiFileApplicationService 存摘要，AiFileResponse 暴露个人文件键和处理版本 | 固定两次读值和原企业执行域。项目方按原修订核实际采用材料。 |
| AI 08 | 发布证明可核调用地址摘要和主场景 | 决定与清单按原目标匹配。应用方按发布指针核企业实际启用与装载。 |
| 来源 03 | Bil_Dimension_Definition 有版本、状态和有效期，绑定另有版本 | 读完父绑定再核目标。维度使用方按原行核公共或私有归属和历史节点。 |
| 编号 03 | CodeServiceImpl 445 至 448、533 至 536 行使用 NodeCode，流水的 NodeDesignId 可能未填 | 删除号段前核目标及无法判归属的流水。编号方还须核业务回写、未结引用和保留条件。 |
| 文件 03 | V2FileController 的定位、属性及删除只能说明文件操作 | 取件后原方案改挂即停。业务方按双引用验证解除其一后另一条仍可读。 |
| 流程 01 | platform-schema.sql 3774 行要求非空工作流编码，CodeServiceImpl 169 行先读业务行 | 仅核证。定义服务需明确首建赋键或同次创建并赋键的调用，沿正式键重开。新增保持零写入。 |
| 流程 04 | WorkflowQuartzSyncService 60 至 66 行依状态、触发类型及表达式同步定时任务 | 同一登记合查待执行和运行中，保存后再核。服务方核并发启动、停止触发与保留历史。 |

**入参及回包**　[登记查询](../src/platform-adapters/data-space/registered-table.ts#L121)以必读字段决定回调输入。主键、非空过滤、日志明细、分配流水、节点与交接步骤在调用处检查，服务原值经原查询权限与字段校验后交领域包收窄。不会把缺列、不可读或非法数量解释为零。原业务实例头来自服务回读。流程包固定四种状态、步骤执行键、重试次数、原因和输出状态，页面只显示摘要。只读分表记录不允许重放。见[编译反例](../tests/scripts/public-definition-imports.test.ts#L60)和[服务回包反例](../tests/runtime/page/structured-config/catalog/formal-topic-pages.test.ts#L426)。

**本批验证**　改前类型通过。7 个公共包独立类型检查通过，19 文件 222 项。跨层 7 组包内 89 项、宿主 365 项，均退出 0。按包列为参考数据 8＋34、编号 30＋14、文件 15＋54、批量 12＋40、流程 5＋97、审批 6＋107、报表 13＋19。各组与根验收有重叠，不叠加计数。

以当前 tsconfig.typecheck.json 在内存分别删去 UesCode、row_count、node_id、userId、STATUS、scopeHash 及改传空号段，7 个真实调用均报 TS2345。测试文件另有输入与输出的可编译类型断言。生成 1,985 份模型分片，核对 13 个变更文件的模型及定义。修正新增说明后原有 52 个缺口均在本次改动外。

**合并验收**　首轮根全量 958 文件 21,213 项，21,208 通过、5 失败。策划树结构检查先于原目标正式回读，丢失了已经保存的状态。已把树冲突作为同次回读的必填信息，原目标及提交值先核，已确认保存时保留该回执，工作区不接管、不重发。新增未审调序反例，策划与混合命令 178 项通过。

定版候选非文档文件指纹 `585479b6eb61df51be2f7cc4b82c81612a93afcbbc60cc35362d7aefbb795ae0`。改前及定版类型通过，`pnpm run verify` 退出 0，保留 2 条模型提示和 93 条页面审查提示。无监听根全量 `pnpm run test:run --maxWorkers=2` 958 文件、21,214 项全部通过，2,231.18 秒，退出 0。

本批在主仓完成。保留本地原 MD 和可再生成的现行模型分片，未创建额外工作树或遗留本批临时文件。提交与三端核验按同一提交号从 Git 回查。已确认的保存和结果未知均不重发。正式部署、成员样本、双企业授权及生产版本未验。

<a id="appworks-template-digest-1305"></a>

#### 第 1305 批 · 2026-12-27 固定 Excel 导入模板内容版本

来源 [03-07-05-02-01](plan-tree/03-07-05-02-batch-results.md#03-07-05-02-01)，预算一批。第 1303 批已交付 `4b0b14771b92d736610212f18ee3ec75144ea892`，第 1304 批已交付 `5fd8218f291f44efafe3b50167a85a597c2575ae`，三端回读一致。独占后主仓 main 起点即该提交，单一工作树，改前类型通过。范围限批量包输入基准、Excel 输入复核宿主、既有 `readFileHash`、对应测试和现行记录。未改 Java，未启动 Node 服务，未写真实业务数据。

- [ExcelImportInput](../packages/spark-batch/src/excel-import/input.ts#L47) 要求小写 64 位十六进制 `templateDigest`。比较基准增加「模板内容」。缺项、非小写十六进制、同路径摘要变化均拒绝固定或派发。工作簿仍按文件名和字节摘要配对，文件名不能单独配批。路径、最后修改时间和本地缓存不能代替内容摘要。
- [输入复核](../src/platform-adapters/resources/semi-structured/excel-import/input-review.ts#L35)在读完方案路径后，按上传回执合同 `/{tenant-id}/xlsxtemp/{fileName}` 定位 `{appType:'xlsxtemp', customPath:'xlsxtemp', fileName}`，调用既有 [readFileHash](../src/platform-adapters/api/design/lowcode-design-api.ts#L195)。路径不能定位、模板不可读、摘要格式不符、异步前后执行域变化均拒绝。设计器和[正式导入](../src/platform-adapters/resources/semi-structured/excel-import/business-import.ts#L64)共用该复核。
- 定向测试：批量包 `typecheck` 与 `test:run` 3 文件 19 项；包内输入测试与宿主输入复核 2 文件 19 项；`verify:cross-layer` 包内 4 项、宿主 15 项；Excel 导入消费者 29 文件 384 项，均退出 0。`generate:class-model-surface` 1,985 分片、3,808 符号、52 处说明缺口。`pnpm run verify` 退出 0，保留 2 条模型工厂提示和 93 条页面待审提示。
- 无监听根全量先执行 `node scripts/ensure-class-model-bundle.mjs`，再执行 `pnpm exec vitest run --maxWorkers=3`。958 文件、21,188 项一次通过，2,428.86 秒，退出 0。
- [03-07-05-02-01](#appworks-package-lines-1263) 仍部分接通。本地已能按本次模板字节拒绝换版和不可读，正式批次、输入行与结果键仍待导入服务方提供。66 项保持 44 本地接通、22 部分接通、0 缺交付。

<a id="appworks-scope-1304"></a>

#### 第 1304 批 · 2026-12-27 公共包与主项目逐项核对原 23 项

用户指定按平铺文件名展开 10 个节点的 23 项，预算一个合并批，限公共能力、业务调用、测试与现行记录。main 起点 `4b0b14771b92d736610212f18ee3ec75144ea892`，改前类型通过。保留既有 Excel 模板摘要 4 处改动。参考服务 `e1eccc1b` 仅读取，未改动、编译或启动 Java，未启动 Node 服务或操作真实数据。

- [66 项逐行结果](#appworks-package-function-review)按原编号保留。15 项改了实现或实际接收路径。03-04-05-02-01 按正式模型、原库、对象、字段和发布摘要完成本地接通。同一应用两家企业各自重开同键记录，换库、换模型或三种请求头单独变化时，旧读取和迟到响应均被拒绝。实际客户来源归属和生产授权另验。
- 另 14 项补齐了部分步骤。01-01-03-02 的 03 核已开入口，03-02-03-02 的 06、10 核混合回读与轮次，03-06-07-02 的 01、02、04 核跨页关系、原值及撤销，03-07-05-02 的 02、03、04 核分表与文件结果，03-07-06-02 的 02、03 核实例和节点，03-07-07-02 的 03、04 核指定人及恢复连线，03-07-08-02 的 02 核读取后交接。
- 其余 8 项不重复改写。AI 材料与启用、维度归属、编号退役、文件解除、流程首建与退役共 7 项须核正式关系、规则或提交结果。固定批次另有在改现场，保留模板摘要变更，原批与模板版本仍待权威关联。
- 只读核 FormDesignServiceImpl 的个人菜单和功能查询、AgentController 的轮次、DictData 的字段、CodeServiceImpl 的先读行、SheetDataServiceImpl 和 ImportLedgerWriter 的回包及日志粒度、WorkflowServiceImpl 的异步节点、FlowHistoryService 的参与人及 FlowHistoryGraphBuilder 折叠恢复边、ExportController 按启用版本出件。可见后继不证明本人决定或对方签收。已确认出件后交接失败只核原件。
- 7 组 pnpm run verify:cross-layer 均退出 0，包内 / 主项目实际执行数分别为入口与报表 8 / 19、物理来源与 Excel 6 / 33、字典与蓝图 5 / 41、批量与 PDF 12 / 40、批量与原批 12 / 92、流程与实例 5 / 92、审批与实际页面 6 / 107。各组含重复用例。
- 5 个改动包独立类型及 test:run --maxWorkers=1 均通过。spark-app 139、spark-reference-data 121、spark-batch 19、spark-process 11、spark-approval 6，共 32 文件 296 项。pnpm run verify 退出 0，保留 2 条模型工厂提示和 93 条页面待审提示。正式生成服务引用和 ClassModel，核 1,985 份分片清单与 7 个模型及 schema。补蓝图页面模块说明后说明缺口从 53 降至 52，本批改动文件无缺口。
- pnpm run test:run --maxWorkers=2 无监听根全量 958 文件、21,188 项一次通过，2,169.76 秒，退出 0。
- 合并测试在主仓现有工作区运行，包含未纳入本批的 4 处 Excel 改动。已核三端改前版本、一份主工作树和 4 处原始内容摘要。没有新增过程文档或验证目录。保留可再生成的本地模型及原忽略指令，按明确路径交付。

<a id="appworks-business-file-1303"></a>

#### 第 1303 批 · 2026-12-27 发布业务页调用 Excel 和报表

用户指定接通第 1302 批留下的 4 个上游调用点，预算一批。主仓 main 改前为 `75dacc033`，单一工作树、无暂存和其他改动，改前 pnpm run typecheck 退出 0。按平铺文件名先做 [Excel](plan-tree/03-07-05-02-batch-results.md#03-07-05-02-02)，再做[报表 3 项](plan-tree/03-07-08-02-report-output.md#03-07-08-02-01)。范围限公共包、应用壳、平台适配器、正式页面、消费者登记、测试和现有计划。出口为原按钮可派发、误配和撤权拒绝、结果可交接，未确认不自动重发。

- 应用壳在已核发布摘要、当前导航和主场景后装配主项目命令。核按钮静态声明、原业务视图的明确选择及可读字段。专属宿主不被覆盖，未发布、换页、改稿、未决编辑和切域均不得沿用原调用。
- 只读对照 FormDesignController 第 179 行、FormDesignServiceImpl 第 599 行与 PermissionUtil 第 919、1495、1557–1734 行。[本人功能查询](../backend-api-contracts/endpoints.ts#L605)按应用与本人分页返回 Count、Items。宿主用命令 DataView 按节点 rowid、空间 conid 和 permCodes 的标签键定位，要求 hasPermission 为真且 status 为 1。缺项、重复、未启用或查询异常拒绝。入口、确认后和交付字节前分别复核适用许可。
- 发布页的 r-button 使用 host-command，静态 input 指明完整 dataViewKey 和正式 tagId。business.importExcel 需要 schemeId、paramsField、valuesField。business.readExcelImport 通过 logField 定位原批和分表。只从原行读取值，不把系统列、同名工作簿或时间顺序当成外键。
- business.exportReport 使用 reportId、version、format、saveType、directory、savePathField。结果声明 resultPath 为 records，resultDataViewKey 绑定本次本地结果视图，可接收 rowId、reportId、version、fileName、sha256、receipt。business.verifyReport 与 business.downloadReport 另用 evidenceField 取原业务行留存的回执。回执不授予访问权。实际字节核验后才交下载器。没有自动写入业务表、保存第二份权限或为旧页面另开通道。
- 上批 16 项含两处回包修正和 14 项子步骤，报表两项从缺交付转为部分接通。此批 4 项都已有主项目上游。模板选择、具备原件和留存回执的再访问满足本地接收条件。Excel 仍需本次原批与逐行键，生成仍需服务执行版本与目标原件。原 66 项现为 43 本地接通、23 部分接通、0 缺交付。其余 21 个原部分项沿用各自未证条件。
- 5 组 pnpm run verify:cross-layer 均退出 0，按包与主项目实际执行数记录。运行池和发布按钮 7/18，工作簿和导入 4/13，批量与专题目录 12/89，报表与管理页 13/27，字节摘要与文件接口 1/58。覆盖真实渲染器点击和结果视图投影、撤权、切行、取消、重复派发、同名工作簿、换件及下载。各组与根测有重叠。
- 改动包独立 typecheck 与 test:run --maxWorkers=1 通过。spark-app 138、spark-batch 19、spark-report 13、spark-utils 56，共 28 文件、226 项。已重生成 627 个接口和 257 个消费记录，模型清单 1,985 份分片、3,805 个符号。核过发布宿主、导入、报表及文件命令的分片和定义。53 项存量说明缺口均在本批之外。
- 合并检查初次发现报表回执类型漏引入、规则遍历与表达式告警，已修复。pnpm run verify 退出 0，含模型验证 5 文件 66 项，另行复跑根类型通过。存量模型工厂提示两处及页面检查提示不影响退出。无监听根全量按 test:run 的原收集范围，先执行 node scripts/ensure-class-model-bundle.mjs，再执行 pnpm exec vitest run --maxWorkers=2。958 文件、21,166 项一次全过，3,815.09 秒，退出 0。未放宽超时或跳过用例。
- 过程数据仅刷新正式生成物，模型分片不入库。保留原工作区和历史证据。未修改、编译或运行 Java，未启动 Node 服务，未用真实业务数据。验收是源码、夹具和组件消费。部署方与业务方需以正式发布按钮、模型字段、本人许可、留存策略及独立接收人复验，未宣称生产已授权或已交付。

<a id="appworks-local-integration-1302"></a>

#### 第 1302 批 · 2026-12-27 公共包和主项目 16 项本地接入

用户指定一批，主仓 main 改前为 `6451272fa`，单一工作树、无暂存和其他改动，改前类型检查通过。先纠正 08 编码与 16 审批，再按[计划文件和末级编号](#appworks-package-lines-1263)推进 AI 4、字典 1、批量 4、数据工作流 2、报表 3。范围限公共包、宿主适配、原页面与测试、自动生成的接口消费记录和现有计划。出口是原对象可验证、失配拒绝、未知不重发，执行定向及合并验证。

- 领码在成功信封未给结果时仅把消息当候选。原分配核本人、原行、规则和唯一编码再回写。审批六种写动作接受 true 或精确的 ok，仍需本人原步骤的决定证据。复用编号和审批原包，未把特定接口文案下沉到通用客户端。
- 工作台分列原修订、材料与个人文件，原命令回读后列出对象，发布核节点、工具和文件。原工具回传丢失时保留本次调用标识并拒绝重发。字典值区分数字和字符串。批量按同次输入复核，逐项保留来源。工作流按执行键查诊断，定义改状态或版本前核 READY 和 RUNNING。
- Excel 方案页和报表管理页消费原调用的一次授权，共用 DataTable 命令及 DataView 提交。前者只确认返回文案，用业务可读外键反查原日志。后者按业务行核启用版本、逐项回执与文件摘要。只读复查不再出件。目录没有签发授权的职责，现有生产入口未传入这四项所需的业务许可。报表新增两条接收路径，66 项改为 41 本地接通、25 部分接通、0 缺交付，保留 25 个独立验收出口。
- 本地定向与夹具按组验收，含重叠用例，不相加。领码及审批 238 项，AI 与发布 597 项，字典 54 项，批量 146 项，工作流及相关回归 128 项，报表 39 项。另增两条成功字段与错误类型冲突的反例，先复现两项失败，再统一拒绝。七组 verify:cross-layer 分别通过包与宿主 AI 11/19、字典 5/3、选项 14/14、Excel 3/7、PDF 12/40、工作流及目录 5/88、报表 13/27，退出 0。
- 改动六包独立 typecheck 和 test:run --maxWorkers=1 退出 0。AI 377、字典 119、组件 536、批量 18、工作流 11、报表 13。已修正加签旧断言、系统保留列误读、参数类型与注释、AI 公共出口测试。按正式命令刷新接口消费与 ClassModel，1,981 份分片、3,800 个符号，53 个存量语义缺口均在本次改动外。已核对清单和文件命令、导入与报表分片。
- 合并验证。早期类型、注释和接口引用行号检查分别报错，修正声明并重新生成记录后，定版 `pnpm run verify` 退出 0，含 ClassModel 5 文件 66 项及接口登记 627 个端点、256 处消费。首轮根测试期间新增反例，2 项回包冲突、3 项 Excel 布局超时，退出 1。上述 5 项在定版均通过。
- 定版先执行 `node scripts/ensure-class-model-bundle.mjs`，退出 0，再执行 `pnpm exec vitest run --maxWorkers=3`。956 个文件、21,138 项，21,136 通过，2 项超过 15 秒，退出 1，耗时 2,939.09 秒。没有跳过、未处理异常或意外监听拦截报告。两例分别耗时 15,574 和 16,530 毫秒。
- 原候选按原超时补验 `pnpm exec vitest run --maxWorkers=1 tests/runtime/application/dimension/dimension-rule-editor.test.ts tests/runtime/page/semi-structured/json-data-page.test.ts`，2 文件 150 项通过，退出 0，181.60 秒。两次结果合并覆盖 956 文件、21,138 项，不重复计算。全量单次未全绿，并发下仍有超时风险。未更改超时、收集范围、断言或监听守卫。未跑构建发布或全部包的独立脚本。
- 收尾核对 16 个编号的 47 处引用、66 行分类和原指令链接。仅主仓一个工作树，无新增临时导出及测试副本。保留在用模型、构建缓存和历史资料。按仓库忽略规则，原 Cursor 指令只在本地更新，提交及三端回读凭据从原指令和 Git 核查。
- 只读参考服务源码。未修改 Java，未开启 Node 服务，未调用实服或写业务数据。业务接入方须从原查询提供明确许可、原行与模板、正式批次关联和存储策略。接收方用同一对象重开验件，另验换版、撤权与并发。真实会话与部署样本由对应业务方提供，未用夹具代替。

<a id="appworks-formal-source-1301"></a>

**2026-12-23 第 1301 批（1 批，本地已验）。** 工作包 04、05，I-02、T-07、T-33，[03-04-05-02-01](plan-tree/03-04-05-02-data-execution.md#03-04-05-02-01)。承接[第 1285 批](#appworks-integration-1285)和[第 1284 批](#appworks-connections-1284)按登记装配和正式查询的实现。main 起点 `744649a177ab600e1d6ae5a6f6f0583eb27f82d2`，三端一致，工作区干净，改前 typecheck 通过。

按文件名核 93 个节点及 15 包 66 项。已有 GetData 返回物理表和字段登记。原装配器采用来源主键前未核本次字段许可，实例前后两查只核相同状态。限 spark-data 正式字段、模型投影、登记表只读装配、流程复查、相关消费者测试及计划证据。包内统一业务主键输出判定。验收单查、批查拒绝不可读和矛盾来源，保留同表复用和非表语义。前后查同一实例时来源改变须停止，允许不同表独立登记。核工作流、导入日志、领码的正常及失败路径、跨层及全量回归。不请求线上服务，不改后端或业务数据。

**追加参数合同要求**　用户明确要求漏传在编译时失败。定向通过后全量首轮 9 文件 29 项报错。嵌套读取的 id 和设计工具的来源主键共用空串，新增表还丢失了显式输入。按同一根因扩至模型投影全部 46 处、单查批查、设计编辑及关联测试。失效输入必须由 TypeScript 拒绝。动态服务值还要在原查询校验，非表可明确选择按模型字段解析。重建元数据与消费位置，保留全部用例及原断言语义并合验。

**按表拦截漏传和错键**　按用户补充要求，核对共用 DataTable 的命名视图、派生视图、父子查询、缓存复用和原查询新写入。正式数据库表须有唯一可用的业务键。保留本地复合键和只读汇总，不更改权限、原提交回读和写入范围。

| 检查位置 | 失败条件与验证 |
| --- | --- |
| [formal-model 134](../packages/spark-data/src/query/formal-owner/model/formal-model.ts#L192) 与 [data-space-design-api 355](../src/platform-adapters/api/platform/data-space/design/data-space-design-api.ts#L355) | 来源键和按模型解析用不同的具名输入。表类型已知时只接收来源字段。[data-space-design-api.test 1201](../src/platform-adapters/api/platform/data-space/design/data-space-design-api.test.ts#L1201) 固定参数数量及两种类型字段名。因新增表与数组分别传参，TypeScript 语法树复核原 46 处，现 47 处均有第三参。编译器探针拒绝漏传、旧布尔开关、裸空串、缺 name、数据库表误选模型分支等 8 个错误调用，通过 5 个有效调用。服务返回的字符串和动态行另核。 |
| [primary-key-delegate 156](../packages/spark-data/src/strategies/primary-key-delegate.ts#L156) 与 [data-table 636](../packages/spark-data/src/data-table.ts#L636) | DataView 计算 _pk，可能已有查询结果、显式覆盖、复合键或默认 id。正式表在 [assembler 207](../src/platform-adapters/data-space/assembler.ts#L207) 进入 [runtime-api 229](../packages/spark-data/src/query/formal-owner/request/runtime-api.ts#L229)，按模型输出别名与真实列校验。没有、重名、多个标记、计算列、隔离列和冲突覆盖均失败。id 只有实际登记为业务主键才可用。 |
| [query-cache 111](../packages/spark-data/src/query/formal-owner/query/query-cache.ts#L111) 与 [runtime-api 729](../packages/spark-data/src/query/formal-owner/request/runtime-api.ts#L729) | 查询派发、分页、缓存接纳与新写入均复核。按次检查函数不参与缓存键。已发出但结果未知的提交只按原捕获核验，不重发。[data-view-primary-key.test 353](../packages/spark-data/src/tests/data-view/data-view-primary-key.test.ts#L353) 和 [data-space-model-alias.test 767](../tests/runtime/data-space/formal-owner/data-space-model-alias.test.ts#L767) 覆盖两种绑定、查询前与在途变列。[data-space-model-alias.test 806](../tests/runtime/data-space/formal-owner/data-space-model-alias.test.ts#L806) 验证改键后新写入未发送。 |

**后端已有能力和本次补齐的调用**　按[应用宿主与数据绑定](../docs/architecture/appworks-project-planning/appworks-platform-functional-requirements.md#L57)及[双企业同键条件](../docs/architecture/appworks-project-planning/requirements-traceability.md#L60)逐层核。参考 Java 只读取提交 `e1eccc1b56c225212481ba276302d5e6b288e883` 的实现并比对本地相同行为。BasicFunServiceImpl 工作副本行号有偏移，以下按提交行号。没有调用线上服务。

| 已有输入或行为 | 本地修改与接收证据 |
| --- | --- |
| BasicFunController 284–315 接 TableInput。BasicFunServiceImpl 1409–1426 按 FormKey 合并权限模型，1482–1491 投影返回字段别名和业务键，1507–1539 对逗号分隔的主键排除企业隔离列。 | 旧代码直接把整串声明当字段名。[formal-model 158](../packages/spark-data/src/query/formal-owner/model/formal-model.ts#L216) 统一验证，去掉隔离列后只认一个与来源相符的业务键，再映射别名。沿用包内字段语义比较，移除宿主重复实现。保留原登记与无键只读来源。多业务键不挑第一列。[formal-primary-key.test 26](../packages/spark-data/src/tests/query/formal-primary-key.test.ts#L46)、[data-space-design-api.test 982](../src/platform-adapters/api/platform/data-space/design/data-space-design-api.test.ts#L982) 覆盖不同库和联合键前后顺序。 |
| TableFieldServiceImpl 390 按企业和库查询，826 记录 IsPKey，1444–1446 排除隔离键。元数据读取原已验证模型及字段，物理登记的权限没有同样被消费。 | [data-space-design-api 113](../src/platform-adapters/api/platform/data-space/design/data-space-design-api.ts#L113) 沿原查询验证实际使用的列。[data-space-design-api 693](../src/platform-adapters/api/platform/data-space/design/data-space-design-api.ts#L692) 在单查、批查按库和表名核 View_TblList.rowid，再按 tblid 核 Base_TblField 的 enname 和 IsPKey。缺失、遮蔽、冲突、数组冒充键及普通 id 冒充登记均失败。未使用的说明字段受限不阻断。[data-space-design-api.test 937](../src/platform-adapters/api/platform/data-space/design/data-space-design-api.test.ts#L937)、[data-space-design-api.test 1127](../src/platform-adapters/api/platform/data-space/design/data-space-design-api.test.ts#L1127) 验证不交付残缺结果。 |
| 同一模型、物理表、业务行和登录人各有身份。数据库 ID 与表登记行键也不同。 | [registered-table 69](../src/platform-adapters/data-space/registered-table.ts#L69) 在按原对象查询前核模型、数据库、物理登记和本次输出。[instance 32](../src/platform-adapters/resources/structured-config/workflow-definition/instance.ts#L33) 在读取节点明细前后重查同一实例，换库、重登记或字段换键时不显示旧摘要。节点表可另库。[import-ledger 30](../src/platform-adapters/resources/semi-structured/excel-import/catalog/import-ledger.ts#L31) 和 [allocation-readback 37](../src/platform-adapters/resources/structured-config/data-code/allocation-readback.ts#L37) 共用这一装配并按各自原键读取，不新增写入。 |

**原 27 项怎样对账**　上次 11＋4＋1＋2 只列了 18 项。其余 9 项补过步骤，仍在同一分母内。按[原编号与调用证据](#appworks-package-lines-1263)回查，不能把全部余项归为后端无接口。

| 原分组 | 现状及可复查条件 |
| --- | --- |
| 原判缺合同 11 | [领号与回查](#appworks-integration-1285)、[上传与登记](#appworks-planning-files-1287)已本地接通。余 9 项中，直达 1 项核当前人的目标入口，AI 4 项核正式修订、原对象条件写、同版启用、原轮次恢复，数据 1 项核双企业生效范围，维度 1 项核归属与历史版本，流程 1 项核事件到实例，审批 1 项核原决定和并发结果。已有查询和命令分开验，不要求重建整组接口。 |
| 补过步骤 9 | 字典与引用 2 项核逐值有效性和撤销，批处理 4 项核原工作簿与映射版本、导入批号与源行、核验原报告、逐行结果与恢复。流程交接 1 项核节点执行到实际接收人，审批查证 1 项核双方各自重开。报表选模 1 项要带入实际获准单据。沿用[原逐项核对](#appworks-integration-1285)，已知实例查证本批增加来源一致性。 |
| 规则 4 | 查分配占用、文件登记、已有流程与实例均有路径。仍须编号方核结清退役，文件方核解除一条引用后其他引用及原件保留，流程方核首个 workflow_key 以及停用后的在途任务与历史。不能通过删原件或试跑确定这些规则。 |
| 联合验证 1，缺交付 2 | 表和视图已能发现登记，目录方核不同关系跨页、换源及撤权。报表已有导出入口，原业务单据、存储策略和生成结果的版本关联待核。业务方、报表和文件方按原件验证再次生成、独立下载与撤权。 |

**本项保留部分接通的依据**　数据库和登记键只能证明当前可读来源。按同一应用同一节点，数据与应用方分别取两企业实际生效的来源、范围、适用版本和同键工单。核 A 被拒且无写，B 凭本次许可按原键写入并重开，A 重开未变。没有这组正式许可及独立回读时，不把设计归属、请求头、局部查询或本地夹具当成该项签收。

**本地验证**　日志 `artifacts/appworks-implementation-takeover/1301-*.log`。先复现物理登记与实例复查 24 项失败，另有 4 项通过。追踪服务联合键后新增 10 个反例与对照，旧实现 5 项失败。修正错误提示兼容和静态规则后，`pnpm run verify:cross-layer` 包内 15 项、宿主 205 项，数据空间及工作流、导入、领码、聚合、发布等 17 文件 650 项，均退出 0。已重建 ClassModel 并核对清单和 FormalModelDescriptor 分片，sourceTableId 可选且为字符串，语义缺口 0。

**合验前复查**　整表和单视图绑定先复现 2 项错误，显式覆盖再复现 1 项。把漏标键的正式表测试补上已登记列，无键读取用数据库视图。两项缓存复用检查发现同一查询请求两次，移出每次变化的校验函数后，22 文件 1,156 项通过。定版两组跨层分别为正式投影 15 与 206 项、表键 18 与 59 项，均退出 0。重新生成后补齐 2 个类型及 1 个属性说明，复核公开索引、私有声明所在分片、必传参数与登记键 Schema，缺口 0。

复查[第 1298 批](#appworks-consumer-paths-1298)的 34 条相关路径，22 条按字面、归一或实际分派匹配，余 12 条按原记录逐条区分用途。后端登记未变，627 个端点、254 处调用记录，本批只更新一处 GetData 测试行号。接口存在、前端传参完整和实服按权生效分别验收。

**接续合验**　上一会话在改夹具期间启动的全量于 10:42 结束，22 文件 702 项失败，不能作为定版证据。接续后在当前候选上重跑这 22 文件，21 文件通过；余下 1 项是并行负载下的 10 秒超时，原文件单独复跑 43 项通过。夹具已按正式表、字典和 `_Base_ParamList.parid` 对齐登记键。当前候选 `pnpm run typecheck`、`lint`、spark-data 79 文件 1,979 项、ClassModel 1,947 分片且语义缺口 0、两组跨层 15＋206 与 18＋59、`pnpm run verify`、`pnpm run test:all`、`pnpm run build` 与 `pnpm run verify:dist` 均退出 0。根 951 文件 20,892 项，15 包 220 文件 3,689 项。根配置已收集包内测试，不相加。产物含正式主键拦截与登记复查，入口 2,390 个文件、46 个引用。未请求线上服务。

**版本交接**　产品提交 `e7ff0bb6e84624760fe3b50a9230e65a0c2b7222` 经 git ls-remote 独立回读 origin/main、gitlab/1031、github/master，三个提交一致。[构建指纹](#appworks-build-digests)覆盖 2,390 个文件、46 个入口引用。整包与反例通过。已逐项读回 `artifacts/appworks-implementation-takeover` 下的 `e7ff0bb6e-release-dist.zip`（7,905,593 字节，SHA-256 `57c5a499fd6e8a8fcc09bcf1fc5cb68f2edc26e1f365c1124aa21da9ae587287`）及 `e7ff0bb6e-acceptance-forms.zip`（SHA-256 `ea6d91e07ec0fee45040dfb5cc2772e793ff719780f854609a99567b167727ec`）。仅作本地构建和移交，未部署。

<a id="appworks-agent-turn-binding-1300"></a>

**2026-12-23 第 1300 批（1 批，本地已验）。** 工作包 02、20，I-03，FR-02-03、DX-18、[03-02-03-02](plan-tree/03-02-03-02-ai-candidates.md#03-02-03-02-02) 的 02、06、08、10、11。承接[第 1265 批](#appworks-tool-origin-1265)的工具来源及[第 1298 批](#appworks-consumer-paths-1298)的同路径控制器区分。main 起点 `528e64c7732f1a083315549344a3536d7be3ba30`，工作区干净，三端回读一致，改前 typecheck 通过。

按文件名复核 93 个节点、15 包 66 项。沿策划、页面、SmartBid 共用的轮次入口核原工具身份。参考实现按子轮登记待处理工具，旧宿主却把收到的不同子轮放在第一笔下。工具循环还可能从已落历史的说明文本恢复调用，派发后才发现无法回传。限 spark-ai 工具循环与类型、宿主轮次适配、原交付与审查、消费测试和节点记录。保留原会话身份和正式来源，按原调用核结果，换轮、迟到、冲突或缺配对均不得错误执行或重复派发。验收覆盖旧实现反例、真实工具循环、人工审查及异常交接、包和主项目合验。不改服务、保存权限、正式项目附件或实服数据。

**服务已有能力和本地错误**　参考提交 `e1eccc1b56c225212481ba276302d5e6b288e883`。本次只读核对参考 Java 和正式前端，使用本地夹具，不操作线上服务或业务数据。

| 按调用顺序核实 | 实施与失败恢复 |
| --- | --- |
| mainbody 的 AiController 26–38 给出会话和受理轮次。AgentChatService 241、248 分开工具与普通正文，297–299 保存工具子轮次并逐个发事件。ToolDispatcher 57、58、82 同时给调用号、名称和原始调用。 | [ai-turn-bridge 547](../src/services/ai/ai-turn-bridge.ts#L547) 核会话、当前轮次或直接子轮次，[ai-turn-bridge 680](../src/services/ai/ai-turn-bridge.ts#L680) 核内外调用身份。相同事件去重，内容冲突或同批不同待处理键在进入工具前拒绝。[tool-loop-runner 204](../packages/spark-ai/src/agent/tool-loop/tool-loop-runner.ts#L204) 对已记录的答复只消费结构化工具。保留本地未持久化文本的原处理。 |
| ConversationStore 192–220 用待处理键存取，AgentChatService 368–389 取出后改变状态，再续跑同一会话。[tool-loop-runner 49](../packages/spark-ai/src/agent/tool-loop/tool-loop-runner.ts#L49) 已要求逐轮执行。 | [ai-turn-bridge 272](../src/services/ai/ai-turn-bridge.ts#L272) 要求结果逐个对应，缺项、重号均不回传。同一业务会话只按原本地轮次接续，迟到的原调用不能重做。[tool-loop-runner 308](../packages/spark-ai/src/agent/tool-loop/tool-loop-runner.ts#L308) 让完成摘要留在本地，正式结果只回传一次，结束后释放监听。服务没有给同一回复下多个独立待处理键的合并完成方式，不串成一笔或连续启动多个后继。 |
| 工作台需要区分本地请求、人工选定的候选、生成这份文件的工具调用和保存回执。 | [tool-call-executor 135](../packages/spark-ai/src/agent/tool-loop/tool-call-executor.ts#L135) 固定正式会话、受理和工具轮次，[工具审批来源](../src/views/features/application/application-function-management/ui/blueprint-state/dev-state-ai-tool-display.ts#L52) 用于审查与采纳反馈，[dev-state-ai-workflows 454](../src/views/features/application/application-function-management/ui/blueprint-state/dev-state-ai-workflows.ts#L447) 逐文件保留实际写稿的调用。[ai-delivery-port 93](../src/services/ai/ai-delivery-port.ts#L93) 在蓝图保存后发生异常时仍能定位原调用。回传中断只提示核对原结果，保存与否仍依原业务回执和回读。 |

**四项剩余条件**　[02、06、08、10 的逐项接收](plan-tree/03-02-03-02-ai-candidates.md#03-02-03-02-02)按原编号保留。需求方和 Agent 方核原件在项目修订中的正式绑定和实际采用。保存方按原对象验证旧版本拒绝与分项结果。发布方按同一采纳版本查到企业启用和新实例。服务方核中断后的原次查询。llm-agent 的 AgentController 87–101 要求 clientId 并返回另一种回执，V1AiController 28、40、53、103 属于 v1。二者都不能仅凭同名路径或表名认领 mainbody 的受理轮次。

**本地验证**　见 `artifacts/appworks-implementation-takeover/1300-*.log`。第一次范围核对的变量名有误，按 `scopefixed` 复核。旧实现 [agent-complete-domain-action.test 274](../packages/spark-ai/src/tests/workflow-host/agent-complete-domain-action.test.ts#L274) 等包内 3 项、宿主 13 项失败。端到端工具夹具补正式动作后，[ai-host.test 162](../tests/app/services/ai-host.test.ts#L162) 另复现完成后错误追加摘要。修正空值判断后 11 文件 lint 通过。[ai-host.test 377](../tests/app/services/ai-host.test.ts#L377) 覆盖中断与重复回传，[dev-state-project-planning.test 687](../tests/app/dev/dev-state-project-planning.test.ts#L687) 和 [page-design-ai-runner.test 721](../tests/app/services/page-design-ai-runner.test.ts#L721) 核原审批、保存后异常和多文件来源。

- `pnpm run verify:cross-layer` 实际执行 spark-ai 35 项和宿主 19 项，均退出 0。扩大验证首次有 SmartBid 18 项失败，执行与重新生成模型目录重叠。同一候选在生成结束后重跑原范围，10 文件 614 项通过，未改测试与门禁。不能据此认定失败的唯一原因。
- `generate:class-model-surface` 刷新 1,947 个分片、2,591 个索引项，语义缺口 0。按清单回读轮次请求、结果、回传、工具来源四个模型，核三个来源字段、续接键和结束标记。首次核验脚本漏处理无必填项与布尔枚举，已按实际 Schema 复核，见 `schemaok`。

- `pnpm run verify`、`pnpm run test:all`、`pnpm run build` 与 `pnpm run verify:dist` 均退出 0。根 950 文件 20,844 项，15 包 219 文件 3,673 项。根配置已收集包内测试，不相加。含 spark-ai 的 typecheck、lint、包测试和 `verify:class-model` 的 5 文件 66 项。产物逐个核对 1,948 个模型元数据文件，应用工作台和公共包均消费本次改动。既有页面序列化与 CodeMirror 分包提示保留。同步 105 处受源码改动影响的引用，复查时修正落到空行或前一用例结尾的历史行号，按标题实际锚点复核。原 66 项仍为 41 项本地接通、23 项部分接通、2 项缺交付，正式跨会话结果另验。

**版本交接**　产品提交 `c63705c3f993d69d69dca89b3db8fe6ed34064d8` 经 git ls-remote 独立回读 origin/main、gitlab/1031、github/master，三个提交一致。[构建指纹](#appworks-build-digests)覆盖 2,390 个文件、46 个入口引用。整包与反例通过。已逐项读回 `artifacts/appworks-implementation-takeover` 下的 `c63705c3f-release-dist.zip`（7,848,895 字节，SHA-256 `deb14405be1b2259f1df04f0a78dd06cdbb4dbfbd1b6b4bf69d893725bc903ce`）及 `c63705c3f-acceptance-forms.zip`（SHA-256 `3abddafeefb03e0b9a5a840df7f147a0e02476c7705cf7db988f64ed1df9ef4b`）。仅作本地构建和移交，未部署。

<a id="appworks-navigation-scope-1299"></a>

**2026-12-23 第 1299 批（1 批，本地已验）。** 工作包 01、02，I-01、I-05，FR-01-02、DX-01、01-01-03-02-02／03。沿[第 1298 批](#appworks-consumer-paths-1298)的 GetNavigationMenus 追到 MenuItemModel，发现正式返回的应用、父节点及维护状态在进入授权视图前被丢弃。既有守卫仍核执行域和导航代次，蓝图和授权之间的身份冲突尚未核对。main 起点 `3c69f6f8808fc5b28b01e20df1ef44e12b4bf576`，工作区干净、三端一致、改前 typecheck 通过。

限宿主授权读取、DataView 载荷核验、蓝图与导航适配器及定向测试。按原请求应用和根核对正式字段，保留左栏分离的实际父键。沿菜单、首页、直达、发布复查和原生页面计划验证换项目、换父项及转维护，保留同级正常入口与原无附加字段的返回。以旧实现复现、正式调用链定向验证和合并验收为出口。沿用 spark-app、spark-project-model 和 spark-data，不改接口、运行授权、前端路由地址或实服数据。

**前提与复现**　按计划树文件名复核 93 份节点、15 个包的 66 项功能，本批只处理 01-01-03-02 的应用导航和直达。[appworks-functional-requirements 175](../docs/architecture/appworks-functional-requirements.md#L175)要求按同一应用、当前人和节点核蓝图及正式入口。参考版本 `e1eccc1b56c225212481ba276302d5e6b288e883` 的 FormDesignServiceImpl.java 87–115、131–156、380–417 和 MenuItemModel.java 14–43 已逐段核对。服务给出 SysId、pid 与 status，左栏子项可以与其父项分属两个集合。旧读取仅按节点、目标和主场景继续匹配。同名同目标场景下，切换父组或组已维护，订单直链仍有匹配，原生计划仍可通过，配置入口仍继续取发布指针。

| 处理点 | 正常路径 | 失效及恢复 |
| --- | --- | --- |
| [navigation-authorization-wire 115](../src/platform-adapters/resources/shared/navigation-authorization-wire.ts#L115) 与 [navigation-authorization-resource 182](../src/platform-adapters/resources/shared/navigation-authorization-resource.ts#L182) | 按正式请求目标应用和根核对返回字段。请求应用可以与当前执行应用分开。原 DataView 保留读取前后执行域检查，左栏子项携带明确的父键。 | 应用冲突、顶栏或嵌套父键矛盾、非文本身份和父键循环按响应异常处理，不转成 403 或空菜单。旧响应未给附加字段时沿用已有身份、目标和场景核对，不补造字段。 |
| [blueprint-navigation-authorization 22](../src/platform-adapters/application-access/blueprint-navigation-authorization.ts#L22) 与 [lowcode-navigation 488](../src/platform-adapters/application-access/lowcode-navigation.ts#L488) | 业务菜单、首页和路由共用同一投影。分别按蓝图与正式菜单的维护状态收窄入口。保留独立同级节点和原有隐藏规则。 | 父键无法与已保存的蓝图对应时不登记该分支，不把下级提升到顶层。顶部已维护时，分列在左栏中的下级也不能直达。应用壳继续负责路由刷新和实例释放。 |
| [lowcode-navigation 274](../src/platform-adapters/application-access/lowcode-navigation.ts#L274) 与 [blueprint-navigation-authorization 131](../src/platform-adapters/application-access/blueprint-navigation-authorization.ts#L131) | 配置页首次读取、文件加载后、发布复查和原生计划装配复用同一入口判断。 | 读取期间更换分组或转为维护，不交付原页面证明。按已恢复的正式入口独立重开，重新验证发布清单和文件。未改业务数据权限。 |

**验证记录**　`artifacts/appworks-implementation-takeover/1299-*.log`。仅使用本地测试数据，未访问实服或修改参考服务。首次夹具多包一层 HTTP 响应，修正后在旧实现复现 14 项失败。修正代码中的可选链和严格空值比较。`lintfix` 未执行有效命令，以 `lintchecked` 六文件检查退出 0 为准。

- [navigation-authorization-wire.test 86](../tests/runtime/auth-nav/navigation/navigation-authorization-wire.test.ts#L86)与[navigation-entry-identity.test 155](../tests/runtime/auth-nav/navigation/navigation-entry-identity.test.ts#L155)共 28 项通过。[navigation-entry-identity.test 210](../tests/runtime/auth-nav/navigation/navigation-entry-identity.test.ts#L210)在获取文件时改变上级或状态，核本次回执未交付文件和清单，重开后模拟第二次变化，确认原证明不能继续使用。
- 跨层 `verify:cross-layer` 按[dynamic-untargeted-config-page.test 22](../packages/spark-app/src/tests/router/dynamic-untargeted-config-page.test.ts#L22) 3 项及入口交接 8 项验证，均退出 0。主项目导航、配置发布、运行池与场景读取 17 文件 991 项通过。生成合同登记只更新 GetNavigationMenus 所在行，627 条后端映射和 254 处引用不变。
- [入口主责节点](plan-tree/01-01-03-02-navigation-entry.md#01-01-03-02-03)仍为部分接通。部署方和应用方须按同一正式版本及本人入口核侧栏和直链的撤权与重开。弹窗及嵌入须以本人、发起节点、目标引用和打开方式取得联合结果。未把菜单可见或本地夹具当作该结果。

- `pnpm run verify`、`pnpm run test:all`、`pnpm run build`、`pnpm run verify:dist` 均退出 0。根项目 950 文件 20,829 项，15 包 219 文件 3,670 项。保留既有页面行序列化核查、测试转换及 CodeMirror 构建提示。产物包含应用与父节点冲突、父键循环和原生入口拒绝处理。1,948 个模型元数据文件逐一比对一致。

**原 27 项的核算**　[原交接分组](#appworks-integration-1285)中，11 项服务待核、4 项规则、1 项联合验证和 2 项报表交付合计 18 项。另有 9 项已补部分操作，仍须由下游接收。原 11 项里的编号分配和文件登记已本地接通。余下 9 项中，本批核实导航请求已携带应用与根，修复了宿主丢字段导致的入口误判。此处还要核弹窗和嵌入，不整项销账。按[原 66 行](#appworks-package-lines-1263)计，41 项本地接通、23 项部分接通、2 项缺交付。逐项根据返回字段、对应原操作和后续消费判断下一步，[34 条路径](#appworks-consumer-paths-1298)在参考实现均有映射。

**版本交接**　产品提交 `97480dfbcd87bb52ea0ab98a7bb38aec42862329` 经 git ls-remote 独立回读 origin/main、gitlab/1031、github/master，三个提交一致。[构建指纹](#appworks-build-digests)覆盖 2,390 个文件、46 个入口引用。整包与反例通过。已逐项读回 `artifacts/appworks-implementation-takeover` 下的 `97480dfbc-release-dist.zip`（7,846,934 字节，SHA-256 `7ad86d9553dfb76ad218ca50571347d98abea089bf938ebf55a766538e720c6d`）及 `97480dfbc-acceptance-forms.zip`（SHA-256 `a97dc5a9928156c8d104a431a07671e45eff86168990633bc99fd91fdc6089e3`）。仅作本地构建和移交，未部署。

<a id="appworks-consumer-paths-1298"></a>

**2026-12-23 第 1298 批（1 批，本地已验）。** 工作包 01、02、05、13，I-02、I-07，P09 对接 P10。按 03-04-06-01、03-04-06-02-02／04 复核用户指定的原 27 项实际调用，承接[第 1285 批](#appworks-integration-1285)端点登记与[第 1297 批](#appworks-rule-source-1297)的调用位置。改前核对主仓 main `dcd4ec3aea877754fc6bd95fd09e251fb773618e` 及三端一致，工作区干净，typecheck 通过。原门禁通过时仍漏读编码调用并将测试和注释混入。限现有合同生成工具、同一份消费者登记、脚本测试及主责说明。按语法提取原文件和行号，分开主项目、包、测试及工具。按实际调用核定静态分派，保留未知和多候选，追查未直接对应的 12 条路径。以错误样例、真实消费者、重新生成及检查、原端点内容不变和分组复核为出口。不改 Java、业务请求、权限或数据，不调用实服。

**本批对原清单的结论**　按[功能编号](#appworks-package-lines-1263)和计划树文件名，逐项核对[原分组](#appworks-integration-1285)的 27 项、20 个参考控制器、34 条相关路径。34 条均有映射。业务项与路径是多对多关系，同一个 GetData 可以承担多种查询。原 11 项中编号分配、原文件登记已本地接通，另外 9 项仍需业务结果。加上原先补过步骤的 9 项、4 项规则和 1 项联合核验，现为 23 项部分接通。另 2 项报表缺交付。全表仍为 41／23／2。本批关闭登记漏报，没有新增业务派发。

**如何复核登记**　[consumer-paths 96](../tools/lowcode-contracts/consumer-paths.ts#L96)读取 JS、TS 和 Vue 脚本，过滤注释和类型，按路径区分主项目、包、测试和工具。[consumer-paths 29](../tools/lowcode-contracts/consumer-paths.ts#L29)只跟踪同类私有实例方法中实际传入的枚举常量。[consumer-paths 74](../tools/lowcode-contracts/consumer-paths.ts#L74)对可覆盖的方法保留未知。[generate-ledgers 147](../tools/lowcode-contracts/generate-ledgers.mjs#L147)统计同形路径和已知请求方法的候选数。见[登记口径](../backend-api-contracts/README.md#怎样核对一条调用)、[lowcode-consumers.test 5](../tests/scripts/lowcode-consumers.test.ts#L5)和[lowcode-endpoints.test 36](../tests/scripts/lowcode-endpoints.test.ts#L36)。

- 端点登记 627 条未变。消费者从 247 处到 254 处。产品引用原有 78 处，剔除 13 处注释，补 14 个表达式，现为主项目 63、包 16。[lowcode-realtime-api 384](../packages/spark-ai/src/agent/conversation/transport/lowcode-realtime-api.ts#L384)同一行两个分支归一到同一路径，按行和路径去重会少计一次。测试从 169 处到 175 处。全范围字面未命中从 97 到 102，包含测试、模板和默认地址。
- 79 处产品引用中 72 处路径形状唯一，5 处各有两条候选。AI 文件详情和上传由 GET、POST 分开，另外 3 处同方法仍有多个匹配。另 2 处是数据包按表名构造的通用地址和 PDF 模板。[task-api 158](../src/platform-adapters/api/platform/resources/semi-structured/pdf-inspect/task-api.ts#L158)的 init、recover、result、history 均有实际调用和对应 POST，不把模板当作一次请求。
- 34 条相关路径中，11 条字面相同，2 条 AI 文件的占位名不同，6 条通过编码函数插值，3 条通过 PDF 分派定位，合计 22 条。余下 12 条按下表核查。`/ai/workflow/create` 不属于生成器的 `/api/` 前缀，另从工作流入口及参考源码核对。未直接引用专用 URL 不代表功能缺失。

**12 条路径的实际用途及交付条件**　Java 行号按参考提交 `e1eccc1b56c225212481ba276302d5e6b288e883`。`tracefinal` 逐文件核对，BasicFunServiceImpl 和 V1TurnStore 的本地文件与参考提交有差异，仅采用两版相同的代码段，保留两套行号。没有修改或运行参考服务。

| 计划节点、路径数 | 已有调用和服务事实 | 仍需证明的业务结果 |
| --- | --- | --- |
| 01-01-03-02-03，2 | [navigation-authorization-wire 249](../src/platform-adapters/resources/shared/navigation-authorization-wire.ts#L249)按应用及起始节点请求。FormDesignServiceImpl 132 用当前人过滤。614 按指定 userId 标注分页菜单。FunctionServiceImpl 152、164 返回当前人对直接子项的判断。 | 后两者不能单独决定任意直链。宿主按原应用、节点、蓝图和个人导航核打开方式。 |
| 03-02-03-02-10，1 | [ai-turn-bridge 254](../src/services/ai/ai-turn-bridge.ts#L254)保留会话与轮次。TurnStore 53 和 V1TurnStore 59 写同一轮次表。后者 71–76 按 id 与 user_id 查本人。V1TurnApplicationService 322–327 先核归属，再按 turn_id 查工具执行。 | 两个控制器均声明 POST /api/ai/turns。服务方须从当前部署的原受理键核本人轮次及原工具执行对应。重开只查证，不重发。 |
| 03-04-05-02-01、03-06-07-02-02／03，3 | 旧 GetTableData 调用 getOldTableData。[request-config 47](../packages/spark-data/src/query/formal-owner/request/request-config.ts#L47)走 GetData。[query-tree 13](../packages/spark-data/src/query/formal-owner/query/query-tree.ts#L13)与[query-table 236](../packages/spark-data/src/query/formal-owner/query/query-table.ts#L236)传树输出和父键。[application-query 50](../src/platform-adapters/api/platform/resources/structured-config/dictionary/application-query.ts#L50)传字典类型。BasicFunServiceImpl 1456–1466 分派自引用、普通表和字典。按名称读取的 getDictData 另查 typeid。 | 有通用查询。仍须分别核企业内资源归属、逐值有效状态、维度历史版本与引用范围。不能用同名或一页结果替代。 |
| 03-07-05-02-02／04，2 | SheetDataServiceImpl 117、275–305、1663 两种导入共用写入，服务生成 logId，登记分表数，在数据行写任务键，返回“导入成功”。ExcelTransformController 187–190 的 e2e/results 查指定测试表。 | 导入方核本次交付给调用人的日志键、逐行结果及接续范围。旧日志可复查，作废有文件结果。不能拿最新一笔、文件名或测试表配对。 |
| 03-07-06-02-01／02，2 | AiWorkflowServiceImpl 55 操作 ai_workflow。[workflow-definition-page 148](../src/views/features/data-platform/structured-config/workflow-definition/ui/workflow-definition-page.vue#L148)对应 Base_WorkflowDefinition。WorkflowServiceImpl 117–137 建实例并返回 finalResult，176 关联节点。 | 建行键与触发实例键分开。已有实例可按键核节点。触发方须证明原事件和实例对应，断线后才能独立查证。 |
| 03-07-08-02-01／02／03，2 | ExportController 129–196 按模板及单据查询，287、315–317 按单据和格式命名，返回文件名、状态、路径。DownloadFileService 66–72 按上传文件 ID 定位。FileModels 21、28 的定位与元数据分开。LocalStorageDriver 70 的 etag 为空，S3StorageDriver 68 才回传存储标记。 | 业务方给出获准单据、模板及存储目标。报表与文件方需核导出路径与原件键或版本的对应。再次导出后由接收人重开首版比对原件。 |

**按原功能区分可复用的实现、尚未接线的业务和待核依据**　其余分项仍在[原行](#appworks-package-lines-1263)维护，既有 9 项的[接收条件](#appworks-integration-1285)继续有效。当前源码复核增加以下依据。

- 原 11 项中还有 3 项 AI 采纳、授权和蓝图移交。AiFileAsset 14、19、24 有所有人、文件摘要和处理状态版本。需求修订、对象采纳版本与发布版本须分别追到项目。宿主缺这三段实际对应，不能把文件处理状态当作项目修订。原 1 项联合验证已有登记和查询。实际同库多关系跨页需按原物理对象重开。
- PDF 的 InspectionModels 98–106 在冻结文件和压缩包条目保存摘要，54–56、81、104–106 中的结果和历史未交付相应摘要或规则版本。[task-api 142](../src/platform-adapters/api/platform/resources/semi-structured/pdf-inspect/task-api.ts#L142)可以核任务和来源。复核原版还需按任务取回可比对的字节或版本。
- 流程的技术节点按实例核执行，人工交接另核任务引用。审批 FlowServiceImpl 414、417 及 1928、1933 核步骤状态和接收人，467、1966 返回 ok。[flow-run-page-client 258](../src/platform-adapters/resources/system/workflow/manage/flow-run-page/flow-run-page-client.ts#L258)查步骤，FlowHistoryService 42 限该步骤的发送人或接收人。[flow-run-command-resource 212](../src/platform-adapters/resources/system/workflow/manage/flow-run-page/command/flow-run-command-resource.ts#L212)保留原提交未决，不能凭下一步骤推断该次决定或申请人可见范围。
- 编号与文件两项退役规则各有已定部分。CodeServiceImpl 135 复用分配，PlatformAgentDomainToolService 616、632 分别涉及占用和删除。原件删除在 FileServiceImpl 1439 与 PlatformFileService 96 都触及存储。编号方核历史留存和所有未结引用，文件方核同版两处引用只解除一处。宿主不可用删除原件代替解除。
- 两项工作流规则按[appworks-functional-requirements 255](../docs/architecture/appworks-functional-requirements.md#L255)核对。platform-schema.sql 3774 要求建行时提供非空值，CodeServiceImpl 169–172 又会查已有业务行。须明确有效初始键的来源及领后失败接续。WorkflowServiceImpl 822、877 按状态筛选触发，WorkflowTimeSyncDbServiceImpl 91–92、118 有启用筛选和定时触发移除。停用后的在途步骤如何办理、何时可以退役仍需流程方给出依据。

**第 1298 批验证**　取证位于 `artifacts/appworks-implementation-takeover/1298-*.log`。只读参考代码，未调用实服、变更授权或部署。

- 原登记通过旧检查，新测试在 GetCodeString 漏报处失败。修正插值测试字符串、类型收窄及方法候选后，生成和只读校验通过。脚本 2 文件 12 项，主项目发码、登记、PDF 6 文件 250 项，导航和模型查询 4 文件 291 项，AI 包 2 文件 46 项，均退出 0。分组与全量有重合。
- `trace` 在参考工作区存在差异时停止，`tracefinal` 按两个版本的相同片段复核，`results` 另核返回字段。`compare` 首次按去重数检查发现同一行有两个分支，`comparefinal` 改按表达式出现次数并断言旧登记为 1 处、现为 2 处。`contracts` 按文件名逐条核控制器，`static` 独立解析 79 处产品引用，登记无遗漏。未放宽仓库门禁。
- `verify`、`verify:dist` 退出 0，包含跨层保存日志 4 项、报表恢复 20 项。保留既有模型工厂和页面序列化提示。变更限合同生成工具、静态登记、测试及说明。`release` 核前端输入无变化，复用[第 1297 批](#appworks-rule-source-1297)已验构建 `ea3bafeddf6ecd7480a651b6d6acd72ebd1681a1`。发布 ZIP 和 dist 逐文件核对 2,390 项，入口引用 46 项，整包指纹相同。

- `pnpm run test:all` 退出 0。根项目 949 文件 20,811 项，15 包 219 文件 3,670 项。未改包实现、公共导出或 ClassModel 声明。原 27 项的状态与逐项要求保留在对应节点，后续按正式输入和新发现的本地断点推进。

**第 1298 批 Git 交付**　主仓 main 提交 `2807b9cf9897a8fba31b34b8be9409febe06b02b`。推送后分别用 `git ls-remote` 回读 origin/main、gitlab/1031、github/master，三处完整哈希均与该提交一致。未新增发布包，保留原构建及本批脱敏核对日志。未另开工作树，无待清理的临时源码副本。

<a id="appworks-rule-source-1297"></a>

**2026-12-23 第 1297 批（1 批，本地已验）。** 工作包 07、I-03、I-07、P12、T-25。依据 FR-07-02、DX-08、03-06-03-02、03-06-07-02-03，从[第 1296 批](#appworks-source-handoff-1296)复现的规则启用误接收追到同一来源的新增映射。限参考数据包、现有来源编辑器、规则编辑器、原页面与包测试及所属说明。共用正式模型与合同身份、绑定及载荷版本校验，映射须继承有效版本。首轮用原来源编辑器复现保存前父绑定已换版仍被覆盖，同批补核原绑定本身、主行与明细变更及只读恢复。规则首次启用及零派发重试按事件查当次完整可读来源，允许多个来源，验证候选混合、定义及有效期变化、原提交未知和独立重开。保留现有查询、保存和恢复入口，不改服务或部署，不写实服。main 起点 `9f905726f3113f0e1f77c413dc6efa871690ec69`，工作区干净且三端一致，改前 typecheck 退出 0。

**已解决的本地问题**　规则编辑器和来源编辑器都能从已登记的同一正式模型核对来源。沿 SPARK Data 原查询、原保存、按键回读和原批次核验处理，未新增业务接口。此前[第 1296 批](#appworks-source-handoff-1296)观察到的四种错误启用均已拦截。

| 使用者 | 核验时点、输入和结果 | 本地业务反例与恢复 |
| --- | --- | --- |
| 蓝图来源与字段映射 | [binding-editor 302](../src/platform-adapters/resources/structured-config/dimension-source/binding-editor.ts#L302)在创建子行前分别核对绑定和载荷版本，子行只继承绑定版本。[binding-editor 498](../src/platform-adapters/resources/structured-config/dimension-source/binding-editor.ts#L498)在首次派发前按 byId 独立查原父记录，核原版本、事件、模型或合同、投影用途、状态、期间等。 | [dimension-source-binding-editor.test 991](../tests/runtime/application/dimension/dimension-source-binding-editor.test.ts#L991)无效版本不创建子行。[dimension-source-binding-editor.test 1030](../tests/runtime/application/dimension/dimension-source-binding-editor.test.ts#L1030)仅改明细也不得沿用换版、缺失或不可读的原行。[application-function-page-entry.dimension-and-delivery.test 319](../tests/app/features/application/application-function-management/application-function-page-entry.dimension-and-delivery.test.ts#L319)在应用功能管理验证未派发时保留输入，已确认时只回读。 |
| 维度规则首次启用 | [dimension-rule-editor 330](../src/views/features/data-platform/structured-config/dimension-definition/ui/dimension-rule-editor.vue#L330)用[pagedata 66](../config/pages/structured-config/dimension-design/pagedata.json#L66)按正式事件查询一次。[dimension-source-binding 128](../packages/spark-reference-data/src/dimension-source-binding.ts#L128)确认来源字段完整可见。候选逐行核模型与合同互斥、应用及节点、绑定编码、两项版本、状态与有效期。同事件有一个有效来源即可。 | [dimension-rule-editor.test 867](../tests/runtime/application/dimension/dimension-rule-editor.test.ts#L867)覆盖超出安全整数、进制、指数、布尔、非整数、混合身份。[dimension-rule-editor.test 878](../tests/runtime/application/dimension/dimension-rule-editor.test.ts#L878)交换合法和错误候选的顺序均能找到可用来源。查询失败、缺列或额外筛选不派发。 |
| 固定编码与原次重试 | 读取事件和定义后再查来源。[dimension-reference 204](../packages/spark-reference-data/src/dimension-reference.ts#L204)检查等待期间原定义未过期，其他同码定义未进入有效期。[dimension-rule-editor.test 931](../tests/runtime/application/dimension/dimension-rule-editor.test.ts#L931)只有明确零派发才再次复查，未知只查原回执。 | [dimension-design-page.test 774](../tests/runtime/application/dimension/dimension-design-page.test.ts#L774)在原页面保留草稿，修正后按规则和结果各自的正式键重开。[dimension-rule-editor.test 610](../tests/runtime/application/dimension/dimension-rule-editor.test.ts#L610)确认未知时不重发。 |

**原第 2 版能否覆盖他人第 4 版**　edges 和 edges2 使用相同初始数据与原编辑器。首次只复核明细，原绑定已更新到 4，旧页面仍可将 3 写入夹具并交给下游。事件、载荷、节点、状态四种变化在写后才发现。修正后正常写入一次且回读确认，旧版非法不能进入编辑，五种漂移均零写入，第 4 版保留。这仍不能替代服务方对最终写入时并发条件的强制核验。

**原 27 项与 34 条相关服务路径分别核对**　[原分组](#appworks-integration-1285)的 11＋4＋1＋2 为 18，另 9 项补过步骤。本次按[原编号](#appworks-package-lines-1263)回查，原 11 项中的正式编号分配与原文件登记已有本地证据，其余 9 项含本次维度。另 9 项补接、4 项规则、1 项联合核验仍为部分接通，2 项报表仍缺交付。规则涉及编号退役、文件单条解除、流程首次用键、停用后在途实例。每项所需的正式结果分别见[现行依据](#appworks-planning-files-1287)及分项行。不能由 27 个功能推断要新增 27 个接口。

contracts 按原 27 项逐个核了参考提交 `e1eccc1b56c225212481ba276302d5e6b288e883` 的 20 个控制器和 34 个不同路径。全仓共有 627 条端点登记、247 处静态表达式。路径数量不等于运行成功次数。

- 其中 11 条能直接对上非测试源码表达式，另 2 条 AI 文件路径的动态参数名不同。static 用 TypeScript 解析跟踪中的 src 和 packages 直接表达式，另找到 6 条含函数调用的模板。原生成器的字符范围漏掉插值里的括号。包括[assignment-resource 80](../src/platform-adapters/api/platform/resources/structured-config/data-code/assignment-resource.ts#L80)、[example-client 37](../src/platform-adapters/api/platform/resources/structured-config/data-code/example-client.ts#L37)、[ai-turn-resource 234](../packages/spark-ai/src/agent/conversation/turn/ai-turn-resource.ts#L234)、[dataset-extensions 134](../src/platform-adapters/resources/database/dataset-extensions.ts#L134)、[dataset-extensions 411](../src/platform-adapters/resources/database/dataset-extensions.ts#L411)、[dataset-extensions 485](../src/platform-adapters/resources/database/dataset-extensions.ts#L485)。这些已有读取或命令实现，无需重复接入。
- deep 另沿[task-api 158](../src/platform-adapters/api/platform/resources/semi-structured/pdf-inspect/task-api.ts#L158)核 history、result、recover 三项分派，共 22 条有前端路径证据。当批只读对照未修改登记。[第 1298 批](#appworks-consumer-paths-1298)已补参数化表达式、注释、字面量和实际分派检查。
- 剩余 12 条未匹配直接调用。菜单与子功能 2 条需核当前人和打开方式。旧表、自引用和字典读取 3 条与现有 GetData 的定位不同。AI 流程创建写入 ai_workflow，不能代填工作流定义的首次键。工具执行查询要求原 v1 轮次，工作流正式运行返回业务结果。另两条 Excel 导入均走已写入后返回文本的服务，报表导出与文件下载还需已授权单据及原版成果对应。未匹配不能判定缺接口或必须新增接线。
- deep 已将两条导入、工作流实例、审批与文件导出对应的实现与参考提交逐文件比对。SheetDataServiceImpl 117、305 行返回导入成功文本，WorkflowServiceImpl 117、137 行分别建实例键和返回业务结果，FlowServiceImpl 467 行返回 ok，ExportController 315–317 行返回文件名、状态、路径。按原次核验需要稳定对应。真实部署、当前人可见性、维度归属、历史适用版本和生产运行结果均未由参考源码证明。

**第 1297 批验证**　`artifacts/appworks-implementation-takeover/1297-*.log` 保存取证记录。未改 Java，未写实服，无额外工作树。

- 第一轮定向 22 项中 18 项失败，修正后 22 项通过。修正包测试缺少 default 视图及一处布尔表达式。补查原绑定后 redparent 在旧实现复现 21 项，bpre 包内 35 项、主项目 139 项通过。另两组跨层分别核来源 35、有效期 23 与同一规则编辑器 95 项。参考数据包 9 文件 119 项、消费者 9 文件 479 项、页面设计 19 文件 957 项通过，各组有重合。
- 早期候选全仓测试出现 P19 企业切换失败，因发现父绑定换版仍写入，停止该候选回归。P19 单独复核通过。定版重新生成 ClassModel，语义缺口 0。核对参数、用途枚举、清单和全部 1,947 份分片与发布包的字节。
- 复建比对 435 份输出与 4,283 个模块。1,540 组直接包引用中仅类型 383、保留 1,109、未保留 48。参考数据包 2、17、0。构建保留两个实际消费者，已按 11 个源码和测试文件取定版校验值。
- 定版 `pnpm run verify`、`pnpm run build`、`pnpm run verify:dist`、`pnpm run test:all` 均退出 0。根 948 文件 20,800 项，1375.41 秒。另 15 包 219 文件 3,670 项。保留已有构建、AI 模型及页面序列化提示。93 份计划按文件名顺序对照，15 个主责节点与 66 条功能行分别核 243、250 处定位，41 项本地接通、23 项部分接通、2 项缺交付。

**版本交接**　产品提交 `ea3bafeddf6ecd7480a651b6d6acd72ebd1681a1` 经 git ls-remote 独立回读 origin/main、gitlab/1031、github/master，三个提交一致。[构建指纹](#appworks-build-digests)覆盖 2,390 个文件、46 个入口引用。整包与反例通过。已逐项读回 `artifacts/appworks-implementation-takeover` 下的 `ea3bafedd-release-dist.zip`（7,846,585 字节，SHA-256 `0fc60ac522633b046e5de005b8805e6ce88e96f6884c882597085f0c47102229`）及 `ea3bafedd-acceptance-forms.zip`（SHA-256 `8620b0c9d76632d25d6474ffde1d1d45b880c4c232ca1471e93025b33aa91fb6`）。仅作本地构建和移交，未部署。

<a id="appworks-source-handoff-1296"></a>

**2026-12-23 第 1296 批（1 批，本地已验）。** 工作包 07、I-03、I-07、P12、T-25。按 FR-07-01／02、DX-08、03-06-03-02、03-06-07-02-03，在[第 1295 批](#appworks-source-mapping-1295)实际复现的两处差异上，核蓝图来源交给事件与提交协议后的独立重查。范围限参考数据包、原绑定、两编辑器与模型规则、现有应用功能管理入口、测试及现行说明。共用同一正式身份校验，分别保留数据模型事件与协议条件。打开、首写和回读按原绑定复核，覆盖版本、编码、模型、平台注册合同、投影用途和当前节点。缺字段、异动及迟到不得接收或写旧草稿，已确认只读重试，结果未知只查原提交，验证新实例。未调整服务、发布或启用，不写实服。main 起点 `7cb51dc14d318db3bff58ba2e773873cba0bae79`，工作区干净且三端一致，改前 typecheck 退出 0。

**原绑定交给事件和协议**　应用功能管理在[use-application-function-dimension-source 482](../src/views/features/application/application-function-management/ui/use-application-function-dimension-source.ts#L482)和[use-application-function-dimension-source 514](../src/views/features/application/application-function-management/ui/use-application-function-dimension-source.ts#L514)取同一已确认的绑定。[pagedata 113](../config/pages/structured-config/dimension-design/pagedata.json#L113) 已声明按原键读全。原绑定、事件、策略和事实各有正式视图。查询和提交沿用 GetData 和 BatchTableOperateRequestByCRUD。两处漏核可由现有字段和接口解决。

| 位置 | 修正及本地证据 |
| --- | --- |
| 交接身份 | [binding-editor 208](../src/platform-adapters/resources/structured-config/dimension-source/binding-editor.ts#L208)只交当前可读的标识。[dimension-source-binding 175](../packages/spark-reference-data/src/dimension-source-binding.ts#L175)保留应用、节点、主数据空间、绑定键、类别、模型键与注册名、合同键、事件编码、绑定及载荷版本、投影用途共 12 项。[model-rules 22](../src/platform-adapters/resources/structured-config/dimension-source/model-rules.ts#L22)在原模型规则中分开核两种版本。[dimension-source-binding-editor.test 111](../tests/runtime/application/dimension/dimension-source-binding-editor.test.ts#L111)验修正后再写。 |
| 重新打开 | [source-readback 113](../src/platform-adapters/resources/structured-config/dimension-source/source-readback.ts#L113)从 byId 所在原表独立读取。[dimension-source-binding 188](../packages/spark-reference-data/src/dimension-source-binding.ts#L188)核原键、查询范围、完整性、字段可见、目标、用途和原始身份。事件只维护模型来源。提交协议只允许业务结果，平台事件另按登记合同核编码和载荷。[application-function-page-entry.dimension-and-delivery.test 340](../tests/app/features/application/application-function-management/application-function-page-entry.dimension-and-delivery.test.ts#L340)从实际页面分别打开，拒绝版本或编码改变，恢复后重开且零写入。 |
| 事件首写与回读 | [event-editor 256](../src/platform-adapters/resources/structured-config/dimension-source/event-editor.ts#L256)在规则和其他引用读取后复核，等待中更改事件也停止。确认后[event-editor 164](../src/platform-adapters/resources/structured-config/dimension-source/event-editor.ts#L164)把事件回读与绑定重查一并核对。[dimension-source-event-editor.test 215](../tests/runtime/application/dimension/dimension-source-event-editor.test.ts#L215)及[dimension-source-event-editor.test 235](../tests/runtime/application/dimension/dimension-source-event-editor.test.ts#L235)验证保留草稿、已写只读、独立实例读回原键和说明。 |
| 协议与事实首写 | [commit-policy-editor 474](../src/platform-adapters/resources/structured-config/dimension-source/commit-policy-editor.ts#L474)核原绑定和版本、未启用草稿、格式与配置版本，逐行核事实的策略键。模型注册名重名拒绝，目录同键换名不建草稿。[dimension-source-commit-policy-editor.test 393](../tests/runtime/application/dimension/dimension-source-commit-policy-editor.test.ts#L393)及[dimension-source-commit-policy-editor.test 383](../tests/runtime/application/dimension/dimension-source-commit-policy-editor.test.ts#L383)验零派发。[dimension-source-commit-policy-editor.test 332](../tests/runtime/application/dimension/dimension-source-commit-policy-editor.test.ts#L332)验合同变更后不写，原合同恢复后可提交。 |
| 协议重开 | [commit-policy-editor 378](../src/platform-adapters/resources/structured-config/dimension-source/commit-policy-editor.ts#L378)在原策略和事实均读取后复核来源。[dimension-source-commit-policy-editor.test 435](../tests/runtime/application/dimension/dimension-source-commit-policy-editor.test.ts#L435)验原协议已确认只读恢复，并在独立实例按原键重开。[dimension-source-commit-policy-editor.test 461](../tests/runtime/application/dimension/dimension-source-commit-policy-editor.test.ts#L461)验历史策略可引用先前版本，现行绑定发生变化时保留原选择。配置版本不能精确递增时不建下一版。 |

**当时规则启用处复现的差异**　同一来源还供[dimension-rule-editor 330](../src/views/features/data-platform/structured-config/dimension-definition/ui/dimension-rule-editor.vue#L330)按事件查找有效绑定。当时用 Number 转换版本，并分别判断模型或合同是否存在。按[dimension-rule-editor.test 80](../tests/runtime/application/dimension/dimension-rule-editor.test.ts#L80)的原测试场景，临时在内存中运行真实规则编辑器和本地存储夹具，每次只替换一项。正常来源可启用，版本为零或缺模型键时零派发。但绑定版本为十六进制文本、超过安全整数范围，载荷版本为指数文本，或数据模型同时携带平台合同键时，四项均在夹具存储中得到已启用状态及页面确认。日志 edges 记录当时的七种夹具结果。[第 1297 批](#appworks-rule-source-1297)已按事件修正。

规则按事件找可用来源，区别于子窗口按绑定主键核对原记录。[第 1297 批](#appworks-rule-source-1297)已核首次启用、确认零派发后重试、多个候选、来源过期和原提交未知。服务端仍须核正式投影归属、条件提交和实际生效。

**第 1296 批验证**　证据在 `artifacts/appworks-implementation-takeover/1296-*.log`。本批未写实服、未改 Java，未另建工作树。沿用[第 1295 批](#appworks-source-mapping-1295)的来源映射和原查询范围。

- red 在旧实现复现 24 项。包内首轮有 15 项只判断抛错，收紧到具体原因后 redspec 在缺实现时 17 项均失败。后续补测修正已启用绑定缺映射的夹具、测试可选值及三处写法。proofred 复现 8 项，包括另一个绑定或事实归属已写后才失败。predraft 另证 3 种异常历史版本仍能建草稿。
- 包类型通过，包内 9 文件 105 项。跨层分别核包内 22 项和主项目事件 34 项、协议 47 项、绑定 114 项。主项目定向 7 文件 333 项，页面设计 19 文件 957 项。各组有重叠。首次生成发现 BindingUsage 和 BindingInput 缺说明，补齐后重新生成 1,947 份分片，语义缺口 0。已核 12 项身份、5 个方法参数、清单及全部分片的构建字节。
- 内存复建 435 份输出与发布目录一致，共 4,283 个模块。主项目 1,540 组直接包引用中仅类型 383、构建保留 1,109、未保留 48。参考数据包由 16 组增至 19 组，新增来源回读、提交协议两处值引用和事件编辑器一处类型引用。
- `pnpm run verify`、`pnpm run build`、`pnpm run verify:dist` 和 `pnpm run test:all` 退出 0。根 948 文件 20,744 项，1402.80 秒。15 包 219 文件 3,656 项。保留既有编译、动态导入和页面序列化提示。定版 15 份源码及测试校验值未变。按文件名对照 93 份计划、15 个主责节点和 66 条功能，节点和台账分别核 239、246 处定位。41 项本地接通、23 项部分接通、2 项缺交付。

**版本交接**　产品提交 `89d4f854ccf7f8498f8d7eb5dfec4eb7c9b8a62d` 经 git ls-remote 独立回读 origin/main、gitlab/1031、github/master，三个提交一致。[构建指纹](#appworks-build-digests)覆盖 2,390 个文件、46 个入口引用。整包与反例通过。已逐项读回 `artifacts/appworks-implementation-takeover` 下的 `89d4f854c-release-dist.zip`（7,845,738 字节，SHA-256 `635fa6e4f706ef647f2bdac8c84dd9f1826c18daa59766806aad9a4c35c8f23b`）及 `89d4f854c-acceptance-forms.zip`（SHA-256 `835f078eb041855abb57c05c80bebefaca469ccda68a80d079e72e897a80890e`）。仅作本地构建和移交，未部署。

<a id="appworks-source-mapping-1295"></a>

**2026-12-23 第 1295 批（1 批，本地已验）。** 工作包 07、I-03、I-07、P12、T-25。按 FR-07-01、DX-08、03-06-03-01／02、03-06-07-02-03，核来源字段映射的原键、版本及事件与协议接收。[第 1294 批](#appworks-source-collections-1294)沿用的来源集合已核结构，映射未改列仍只核原键和归属，也未在启用或编辑前核对原映射。限参考数据包、绑定编辑器、DataTable 规则、真实页面与包测试以及现行记录。出口为两类来源按本次原绑定打开，拒绝不完整或失效的查询，首写复查同键换目标、版本及删改，失败保留草稿。按原键回读一致后才交给事件和协议，已确认只读重试，新实例核保存结果。保留未改历史映射的编辑语义，不把映射版本解释为定义版本，不写实服。main 起点 `24e7942183f66ba4fdc6d645e8918464e6518ea0`，改前工作区干净，三端同版，根 typecheck 退出 0。

**在应用功能管理核字段映射**　从已绑定数据空间的蓝图节点进入维度来源。原场景 [pagedata 720](../config/pages/structured-config/dimension-design/pagedata.json#L720) 在数据模型下选正式字段，[pagedata 787](../config/pages/structured-config/dimension-design/pagedata.json#L787) 在平台注册事件下选合同字段。两者都用当前绑定键查完整映射，前者按目标定义回填编码，后者按字段限定目标编码。字段可见性、写许可和保存仍由原查询及 SPARK Data 处理。复用上批核过的 GetData 和 BatchTableOperateRequestByCRUD，无需另建接口。

| 交接位置 | 原问题与现在的处理 |
| --- | --- |
| 选定来源 | [dimension-binding-rows 29](../packages/spark-reference-data/src/dimension-binding-rows.ts#L29) 供集合和映射共同核原表、过滤、完整性、行键与字段可读。[dimension-mapping 40](../packages/spark-reference-data/src/dimension-mapping.ts#L40) 按原来源字段键和目标定义键判重，拒绝混入、缺键和被遮蔽的映射。[binding-editor 388](../src/platform-adapters/resources/structured-config/dimension-source/binding-editor.ts#L388) 等待各自的原查询，载入其他明细期间主行或映射已刷新就不再交接。 |
| 输入版本 | [model-rules 48](../src/platform-adapters/resources/structured-config/dimension-source/model-rules.ts#L48) 在原模型保存规则中核常量及映射版本。[dimension-reference 37](../packages/spark-reference-data/src/dimension-reference.ts#L37) 共用正整数解析。[dimension-source-binding-editor.test 905](../tests/runtime/application/dimension/dimension-source-binding-editor.test.ts#L905) 验小数、十六进制、超安全范围及修正。新实例读回绑定版本 2、映射版本 4、正式定义版本 7，三者分别保留。未据此为历史映射补写目标版本。 |
| 首次提交 | [binding-editor 488](../src/platform-adapters/resources/structured-config/dimension-source/binding-editor.ts#L488) 在台账与目标定义核实后，按原 binding_id 从同一 DataTable 临时视图独立重读。只核原绑定，原编辑视图和草稿保持不动。[dimension-source-binding-editor.test 812](../tests/runtime/application/dimension/dimension-source-binding-editor.test.ts#L812) 和 [dimension-source-binding-editor.test 922](../tests/runtime/application/dimension/dimension-source-binding-editor.test.ts#L922) 验启用、编辑、删除、二页异动、读取失败及其他绑定不干扰。改挂、晚到或等待中再编辑均不写入。只改停用绑定说明不重选历史定义。 |
| 已确认的提交 | 原先按改动列回读，会接收未编辑行的同键换目标。[binding-readback 56](../src/platform-adapters/resources/structured-config/dimension-source/binding-readback.ts#L56) 同时核对来源、目标、成员、映射方式、常量、必填、版本及顺序。[binding-readback 35](../src/platform-adapters/resources/structured-config/dimension-source/binding-readback.ts#L35) 保持未指定与否的区别。[application-function-page-entry.dimension-and-delivery.test 303](../tests/app/features/application/application-function-management/application-function-page-entry.dimension-and-delivery.test.ts#L303) 通过页面命令核到回读不符时事件和提交协议都不可进入，原键恢复后只重读，写入一次。 |
| 重开与失败恢复 | [dimension-source-binding-editor.test 969](../tests/runtime/application/dimension/dimension-source-binding-editor.test.ts#L969) 核平台事件绑定首写前变更，恢复后只改本条映射，独立重开复核。[dimension-source-binding-editor.test 958](../tests/runtime/application/dimension/dimension-source-binding-editor.test.ts#L958) 核读权变化后不重发。原提交未知仍由原批次回执判断，不能按当前值推测是否成功。 |

**下游独立重查的差异**　首写复核与提交之间的并发裁决、归属及正式生效仍须服务证据。除此之外还发现独立的本地问题。用两种现有编辑器的本地夹具调用 load，只读同一绑定，不修改产品或测试文件。[pagedata 113](../config/pages/structured-config/dimension-design/pagedata.json#L113) 的来源绑定按 id 取原行。发生在绑定回读成功之后、打开子窗口之前的变更有以下结果，见 edges 日志。观察断言验证现状，未将异常放行计为业务通过。

| 同一绑定条件 | 事件编辑器 | 提交协议编辑器 |
| --- | --- | --- |
| 原记录不变 | 打开 | 打开 |
| 根模型换键 | 拒绝 | 拒绝 |
| 绑定版本改变或版本不可读 | 仍打开 | 拒绝 |
| 事件编码改变 | 拒绝 | 仍打开 |

当时事件只比对编码、提交协议只比对绑定版本。[第 1296 批](#appworks-source-handoff-1296)按 FR-07-01／02 修复了这两处差异，现行入口见[event-editor 197](../src/platform-adapters/resources/structured-config/dimension-source/event-editor.ts#L197)和[commit-policy-editor 474](../src/platform-adapters/resources/structured-config/dimension-source/commit-policy-editor.ts#L474)。

**第 1295 批验证**　证据在 `artifacts/appworks-implementation-takeover/1295-*.log`。主仓 main，未另建工作树，未改服务、未操作真实数据。沿用[原 27 项核对](#appworks-source-collections-1294)，本次消除来源映射的本地缺口，不改变整项维度的接通判定。

- redunit 复现 14 项缺公共方法，redred 在旧产品复现编辑器 27 项和页面 1 项失败。首轮跨层 99／105，修正测试共用样本和单次请求含多个表分项的计数。red3 增测发现空必填标志重读不匹配，另修正等值条件在请求中实际为 equal 的断言。修改后通过包类型、代码检查和文件门禁。
- 参考数据包 8 文件 83 项。cross 分别验证包内 14 项与绑定编辑器 112 项。host 6 文件 179 项，页面设计 19 文件 956 项。数据包完整查询与原行检查 69 项，宿主查询、回执和未知结果 134 项。以上有交叠。另有两组编辑器的 10 项临时只读观察，第二次明确核实每种结果并保留输出。
- 首次生成发现 BoundSelection 缺模型说明。已在首次声明补充并重新生成。定版 1,946 份 ClassModel 分片，语义缺口 0。核对两项模型、字段与三种方法的参数结构，清单和分片与 dist 逐字节一致。Vite 内存复建 435 份输出一致，4,282 个模块中保留了映射及共用查询检查。仍有 1,537 组宿主直接引用，类型 382、保留值引用 1,107、未保留 48。
- `pnpm run verify`、`pnpm run build`、`pnpm run verify:dist` 和 `pnpm run test:all` 退出 0。根 947 文件 20,680 项，1418.67 秒。15 包 218 文件 3,634 项。保留既有编译、动态导入和页面序列化提示。定版 12 份源码及测试校验值未变。按文件名对照 93 份计划、15 个主责节点和 66 条功能，节点和台账分别核 236、243 处定位。41 项本地接通、23 项部分接通、2 项缺交付。

**版本交接**　产品提交 `c86a0c7ee062575ece71ea445557b69afa629770` 经 git ls-remote 独立回读 origin/main、gitlab/1031、github/master，三个提交一致。[构建指纹](#appworks-build-digests)覆盖 2,389 个文件、46 个入口引用。整包与反例通过。已逐项读回 `artifacts/appworks-implementation-takeover` 下的 `c86a0c7ee-release-dist.zip`（7,841,578 字节，SHA-256 `cc87a2ffce07caef2e2caa680ce724e915d262b1e00eeb63ba3774250a84656c`）及 `c86a0c7ee-acceptance-forms.zip`（SHA-256 `be7db90c88eccaf7b28495ceb7048736d438f2e8bdfd3456d727c67162124ec5`）。仅作本地构建和移交，未部署。

<a id="appworks-source-collections-1294"></a>

**2026-12-23 第 1294 批（1 批，本地已验）。** 工作包 07，I-03、I-07、P12、T-25。按 FR-07-01、DX-08、03-06-03-01 及 03-06-07-02-03，核蓝图节点维度来源的子集合与父集合候选。[第 1293 批](#appworks-dictionary-hierarchy-1293)已验证字典项父码。来源集合按父集合键关联。原先开窗时子项尚未读成就能取得绑定，回读父候选只核键和归属，其他行被改挂也可能通过。范围为参考数据包、原绑定编辑器和回读、实际页面与包测试、现行记录。出口为同绑定两视图精确对账，未读全、隐藏、循环、混入异键或换父时不交给事件和协议。首写前变化保留草稿，已确认只读重试，独立重开核原键与父链。沿用既有查询、回执和验证命令，不写真实数据，不改服务。主仓 main 从 `42fa3236e8300d5f08b95562653e2cc2c9c5c063` 开始，改前干净，三端同版，根 typecheck 退出 0。

**在应用功能管理复核**　选择有数据空间的正式蓝图节点，打开维度来源，选择数据模型。原场景 [pagedata 251](../config/pages/structured-config/dimension-design/pagedata.json#L251) 已提供同一绑定的完整明细和父候选。[blueprint-dimension-source 44](../src/views/features/application/application-function-management/ui/blueprint-dimension-source.vue#L44) 使用原控件。查询仍走 [request-config 47](../packages/spark-data/src/query/formal-owner/request/request-config.ts#L47)，提交仍走 [request-config 30](../packages/spark-data/src/query/formal-owner/request/request-config.ts#L30)。这次修复的是选择、首写和确认后的接收条件，没有增加服务入口。

| 原问题 | 已改行为与反例 |
| --- | --- |
| 选来源后父候选尚未读成，事件和提交协议已经能拿到绑定 | [binding-editor 274](../src/platform-adapters/resources/structured-config/dimension-source/binding-editor.ts#L274) 等待映射、明细及父候选，失败只释放本次未完成的新建行。[dimension-collection 69](../packages/spark-reference-data/src/dimension-collection.ts#L69) 在同一空间、同一绑定内按原键核 5 项候选字段，两次读取同键换名、换模型名或顺序号不同均拒绝。任一查询失效后不得沿用。[application-function-page-entry.dimension-and-delivery.test 260](../tests/app/features/application/application-function-management/application-function-page-entry.dimension-and-delivery.test.ts#L260) 由实际页面入口验证失败后禁用、重新选择后恢复，保存次数为零。 |
| 父关系不全、同级重名或模型与关联字段有歧义 | [dimension-hierarchy 17](../packages/spark-reference-data/src/dimension-hierarchy.ts#L17) 共用迭代遍历。字典按类型内父码，集合按绑定内父键。[dimension-collection 38](../packages/spark-reference-data/src/dimension-collection.ts#L38) 拒绝跨绑定、重复键、缺项和环。[collection-rules 53](../src/platform-adapters/resources/structured-config/dimension-source/collection-rules.ts#L53) 核正式模型和字段的身份及归属。[dimension-collection.test 27](../packages/spark-reference-data/src/tests/dimension-collection.test.ts#L27) 覆盖 12,000 层与独立环。 |
| 开窗时没有子项，启用时已新增，或删除前别处加了下级 | [binding-editor 468](../src/platform-adapters/resources/structured-config/dimension-source/binding-editor.ts#L468) 在已有绑定变更集合、启用数据模型绑定或需全核的受保护修改前，按原绑定独立查询，对照原结构。等待时改动待提交内容也中止，保留草稿。[dimension-source-binding-editor.test 711](../tests/runtime/application/dimension/dimension-source-binding-editor.test.ts#L711) 验拒绝后恢复原集合，只删已选子项。[dimension-source-binding-editor.test 662](../tests/runtime/application/dimension/dimension-source-binding-editor.test.ts#L662) 验新实例重开原键和父项。查询至实际写入间的竞争仍需服务端裁决。 |
| 已确认，只核改动列会漏过其他行换父或根模型漂移 | [binding-readback 55](../src/platform-adapters/resources/structured-config/dimension-source/binding-readback.ts#L55) 先对照主行身份、版本和生效条件，再对照每个集合的原键与结构字段共 13 列。[dimension-source-binding-editor.test 681](../tests/runtime/application/dimension/dimension-source-binding-editor.test.ts#L681) 与 [dimension-source-binding-editor.test 762](../tests/runtime/application/dimension/dimension-source-binding-editor.test.ts#L762) 验原提交只派发一次。待核期间 [use-application-function-dimension-source 194](../src/views/features/application/application-function-management/ui/use-application-function-dimension-source.ts#L194) 不交给事件和协议。重读一致后才恢复。 |

**原 27 项复核结果**　按文件名从 93 份计划核到 15 个主责节点。原表 11＋4＋1＋2 共 18，另有 9 项曾补过局部步骤。以[功能行和实际消费者](#appworks-package-lines-1263)为准。contracts 核了原 27 项的源码位置及 34 个相关路径，逐项比对参考仓 `e1eccc1b56c225212481ba276302d5e6b288e883` 的 20 个控制器文件及处理方法。627 条登记按方法和路径模板合并得 622 组。247 条消费表达式包括测试和工具。34 个路径中，11 个能在非测试源码中直接匹配，calls 从代码拼接又核到 11 个。另 12 个未通过这两种方式对应到调用，不能据此判定缺接口。多个动作共用一个路径，也有一个功能需多个服务。以下按计划文件顺序核交接，不把测试、预览、参考实现或路径相似计为实服验收。

| 主责和原分组 | 可以直接利用的实现 | 还要证明的业务结果 |
| --- | --- | --- |
| 01-01 导航，原合同 1 | 更正两处现状。[navigation-authorization-resource 133](../src/platform-adapters/resources/shared/navigation-authorization-resource.ts#L133) 由 DataView 发起，[navigation-authorization-wire 249](../src/platform-adapters/resources/shared/navigation-authorization-wire.ts#L249) 传应用及起始节点。运行导航用 GetNavigationMenus。另有按用户分页的 menus/withPermissions 和按功能查许可的 GetNavChildPermissions，后两者未用于这段导航。 | [lowcode-runtime-navigation.test 1365](../tests/runtime/auth-nav/navigation/lowcode-runtime-navigation.test.ts#L1365) 核蓝图及当前授权。四类打开方式仍须在原执行域撤权前后重开。 |
| 03-02 策划，原合同 4 | 本人文件可读，采纳、对象保存和发布分别有依据。[ai-turn-resource 234](../packages/spark-ai/src/agent/conversation/turn/ai-turn-resource.ts#L234) 可读 v1 轮次，V1AiController.java 第 103 行提供工具执行记录。 | 需求修订与原附件、采纳版本与逐对象写许可、同版蓝图至发布、旧会话与原工具执行需分别配对。不能把 v1 轮次键直接套在另一会话的恢复上。 |
| 03-04 数据，原合同 1 | 当前通用查询是 GetData。 | 在不同企业核生效资源宿主和可读版本，不能借设计归属。 |
| 03-06 来源，联合 1、已补 2、原合同 1 | [dataset-extensions 134](../src/platform-adapters/resources/database/dataset-extensions.ts#L134) 读物理候选，表和视图均能登记。字典项和引用已有消费。维度来源本批补齐同绑定父链交接。 | 多关系跨页目录须联合核稳定键。字典停用后的新选与历史值、撤销后旧引用分别核。维度归属、历史适用版本和正式投影由维度服务方以同名不同键、不同作用域举证。 |
| 03-06 编号和文件，原合同 2、规则 2 | [assignment-resource 80](../src/platform-adapters/api/platform/resources/structured-config/data-code/assignment-resource.ts#L80) 有正式分配，[planning-file-resource 85](../src/platform-adapters/resources/shared/planning-file-resource.ts#L85) 可逐字节核本人登记文件。这两项已在前批本地接通。 | 另两项已有部分规则。占用限制不覆盖退役留存，删除原件也不能代替解除一条关系。分别核未结引用和同件双引用解除其一。 |
| 03-07 批量，已补 4 | Excel 可预览和查原日志。[task-api 132](../src/platform-adapters/api/platform/resources/semi-structured/pdf-inspect/task-api.ts#L132) 按请求恢复，另按任务查结果及历史。 | 固定原件与配置版本，按原导入取得批次及每个源行的目标键，PDF 要核原件和报告版本。按分项结果只续未执行项。 |
| 03-07 流程，规则 2、原合同 1、已补 1 | [workflow-execution-api 39](../src/platform-adapters/api/platform/resources/structured-config/workflow/workflow-execution-api.ts#L39) 做试运行。WorkflowController.java 第 38 行另有完整运行。已知实例可核节点。 | 首次建行需要有效 workflow_key，不能把另一张表的创建当作领码。运行要从原事件取实例键，再核实际分支和办理对象。停用后须区分新触发、在途和历史。 |
| 03-07 审批，原合同 1、已补 1 | [flow-run-page-client 157](../src/platform-adapters/resources/system/workflow/manage/flow-run-page/flow-run-page-client.ts#L157) 已有提交，另可退回及查步骤。 | 两次决定竞争时只认本人的原回执。申请人与后继人用各自权限按同一请求重开。 |
| 03-07 报表，已补 1、缺交付 2 | 模板可核主表。ExportController.java 第 122、285–318 行按原业务行生成文件，返回名称、路径与状态。[lowcode-design-api 182](../src/platform-adapters/api/design/lowcode-design-api.ts#L182) 已有文件元数据读取，FileModels.java 第 21–28 行含文件定位和 etag。 | 模板要带入获准单据，生成需要业务方确定存储目标。FileDownloadController.java 第 56 行接上传文件 ID。不能把导出路径当作该 ID。V2 读取当前文件也不能证明同路径二次生成后仍可取到第一版。报表和文件方须验证原成果定位及接收人撤权后的结果。 |

**本批之后的映射核对**　原先未改动映射只核键和归属。[第 1295 批](#appworks-source-mapping-1295)已复现同键换目标，核对与修复证据见该批。

**第 1294 批验收记录**　证据保留在 `artifacts/appworks-implementation-takeover/1294-*.log`，原工作区未另建工作树，未改 Java、未发实服请求。本批修复的来源集合问题可使用现有接口。

- redunit 复现 10 项缺包能力，redred 复现绑定编辑器和页面共 14 项失败。首轮修正后 more 又暴露 6 项，包括空集合启用、四种身份歧义和确认后同键换模型。修正后另验字段所属模型。初次查询方法的检查窗口未覆盖长注解，contracts 已逐一按声明核对。
- 包类型及 7 文件 69 项通过。跨层包内 10 项、绑定编辑器 78 项。下游 6 文件 178 项，导航 3 文件 126 项，页面设计 19 文件 955 项。组间有重合。verify、构建通过，ClassModel 66 项，生成 1,944 份分片，语义缺口 0。保留既有编译、动态导入、模型工厂与页面序列化提示。
- 清单和分片逐一核对构建字节，核集合引用结构、只读字段及三项方法参数。内存复建 435 份输出一致。主项目 1,537 组直接引用，仅类型 382，构建保留 1,107，未保留 48。新增一组为绑定回读实际引用参考数据包。
- 数据包完整查询及原行读取 69 项，宿主查询、保存、回执与未知状态 134 项通过。`pnpm run verify:dist` 和 `pnpm run test:all` 退出 0。根 946 文件 20,631 项，1397.56 秒。15 包 217 文件 3,620 项。定版 11 份源码及测试的校验值未变。核对 93 份计划、15 个主责节点和 66 条功能，现状与台账分别有 234、241 处定位。41 项本地接通、23 项部分接通、2 项缺交付。

**版本交接**　产品提交 `166f725e9f162e746d0e3707dd993ab75a0961ca` 经 git ls-remote 独立回读 origin/main、gitlab/1031、github/master，三个提交一致。[构建指纹](#appworks-build-digests)覆盖 2,387 个文件、46 个入口引用。整包与反例通过。已逐项读回 `artifacts/appworks-implementation-takeover` 下的 `166f725e9-release-dist.zip`（7,837,253 字节，SHA-256 `eaed70f4ee87f310e7afc4087f41e728496dcae656834302b2875f1d2e1a1192`）及 `166f725e9-acceptance-forms.zip`（SHA-256 `a157f1c1bfca66c2c2f8a970ee84b88a9ee30f73981b24a08c12e2116fb1624e`）。仅作本地构建和移交，未部署。

<a id="appworks-dictionary-hierarchy-1293"></a>

**2026-12-23 第 1293 批（1 批，本地已验）。** 工作包 07，I-03、I-07、P12、T-25。承接[第 1292 批](#appworks-definition-version-1292)发现的已有映射未消费父项编码。按 03-06-03-01、03-06-07-02-03 和 FR-07-01，从正式字典类型及 byType 级联核可读父链和循环。范围为参考数据包、维度中心原只读页、测试和现行记录。验同类型多级、同码歧义、缺项、循环、切换、重开、权限不足与不完整结果。不追加查询或写入，不推断企业归属、通用维度父键或服务写入约束。跑包、跨层、生成、合并和构建门禁。main 起点 `bf18a34d60bb24bf8324b6dd680c69b902c0d3bb` 干净，三端同版，改前 typecheck 退出 0。

**在维度中心复核**　进入“已有映射（只读）”，选择字典类型，再点明细行。原场景 [pagedata 1517](../config/pages/structured-config/dimension-design/pagedata.json#L1517) 已经将类型编码绑定到 byType，[pagedata 1393](../config/pages/structured-config/dimension-design/pagedata.json#L1393) 所在模型两处视图都查了父码。原列和接收方没有使用该值。现在 [dimension-design-page 232](../src/views/features/data-platform/structured-config/dimension-definition/ui/dimension-design-page.vue#L232) 显示父项编码，[dimension-design-page 189](../src/views/features/data-platform/structured-config/dimension-definition/ui/dimension-design-page.vue#L189) 将本次目录与明细视图直接交给参考数据包。首选与重开都不自动选行。切换后迟到的旧循环不会覆盖当前路径。失败在原明细重试，选择不增加查询或写入。

| 业务判断 | 实际核对 |
| --- | --- |
| 能否判定父链 | [dimension-dictionary 70](../packages/spark-reference-data/src/dimension-dictionary.ts#L70) 核同一数据空间、命名视图、正式行、当前类型的精确筛选和完整结果。[dimension-dictionary 45](../packages/spark-reference-data/src/dimension-dictionary.ts#L45) 仅在同类型内按原始编码配对，保留前导零和大小写。父码为 null 或空串表示未填。字段缺失、不可读、被遮蔽、值异常或有重码均不拼路径。可读结果内找不到父项时，只提示本次不能定位。 |
| 何时提示循环 | [dimension-dictionary 36](../packages/spark-reference-data/src/dimension-dictionary.ts#L36) 优先走选中项，再核其他分支。发现环则指出涉及的编码。独立的正常分支仍可查路径。[dimension-dictionary.test 67](../packages/spark-reference-data/src/tests/dimension-dictionary.test.ts#L67) 和 [dimension-dictionary.test 92](../packages/spark-reference-data/src/tests/dimension-dictionary.test.ts#L92) 核独立分支与 620 层反序链。路径不改变服务顺序。来源集合另按 [dimension-collection 38](../packages/spark-reference-data/src/dimension-collection.ts#L38) 的 parent_collection_id 核编辑草稿，不能用字典项编码代替。 |
| 谁接收，怎样恢复 | [dimension-design-page.test 1118](../tests/runtime/application/dimension/dimension-design-page.test.ts#L1118) 验原查询只发一次，真实表格点击显示三级路径，清空选择移除旧提示，新实例重新定位。[dimension-design-page.test 1144](../tests/runtime/application/dimension/dimension-design-page.test.ts#L1144) 验迟返及只重读原明细。[dimension-design-page.test 1174](../tests/runtime/application/dimension/dimension-design-page.test.ts#L1174) 和 [dimension-design-page.test 1191](../tests/runtime/application/dimension/dimension-design-page.test.ts#L1191) 验同码、隐藏与脱敏。全部为本地装配与 HTTP 夹具。 |

**已有服务能提供什么**　[request-config 47](../packages/spark-data/src/query/formal-owner/request/request-config.ts#L47) 沿原查询取完整明细。[query-tree 10](../packages/spark-data/src/query/formal-owner/query/query-tree.ts#L10) 已支持 SelfRefData，[query-resource 86](../packages/spark-data/src/query/formal-owner/query/query-resource.ts#L86) 将它与逐页读全分开。参考 Java 的 BasicFunController.java 第 228、318 行分别登记 GetData 和 GetSelfRefData。BasicFunServiceImpl.java 当前文件第 1383、2735、2830–2900 行显示，自引用支持向上查且防环。起点按指定键查询，向上每级把父项下的子项加入结果，可能包含同级项。没有依据把这个集合直接排成选中项的祖先链，也没有依据把只在同类型内配对的 item_code 当作全表主键。本批沿用现有按类型查询，无新 HTTP 路径或服务改动。

**归属怎样核**　参考服务提交 `e1eccc1b56c225212481ba276302d5e6b288e883` 的 CrudServiceImpl.java 第 1706–1716、1775–1804、1843–1848、1872–1881 行已经处理应用范围。对适用的普通业务表，存在物理列 lingma_sys_appid 且有当前应用等条件满足时，读取当前应用行和本租户共享行，新增绑定应用，编辑保留归属。设计表等另有规则。当前维度定义及字典项的显式字段没有给出这项归属。下一步由模型和部署方核目标表类型、物理列、模型输出和当前人的可读性。用同码异键的企业公共项和应用私有项，在原应用、另一应用及新实例按键回读，验证版本、启用和撤销。不能据请求头或来源应用名自行分类。参考仓 BasicFunServiceImpl.java 有既存本地改动，本批只读。hierarchy3 逐段核上述四段逻辑与该提交一致，记录两套行号。未运行 Java、未请求实服、未证明部署或生产权限。

**原 27 项按文件名复核**　[原分组](#appworks-integration-1285)中 11、4、1、2 合计 18，另有 9 项已补部分步骤。[原 11 项与 4 条规则逐项依据](#appworks-planning-files-1287)及[现行接收条件](#appworks-package-lines-1263)仍是明细。本批 contracts 逐项读取 27 条原计划的主项目定位，按登记找到 34 个相关路径及处理方法。这里包括可复用入口、相邻用途和需排除的入口，调用情况另核源码。627 条登记按方法和路径模板归并为 622 组，主项目登记 247 处消费表达式。

| 原组 | 已有能力与尚需验证的事实 |
| --- | --- |
| 11 项服务 | 编号正式分配、文件上传登记此前已本地接通。余下 9 项含导航直达 1、AI 采纳及恢复 4、生效绑定 1、分类维度 1、流程触发 1、本人审批 1。均有相关入口。维度本次补了父链接收。流程 Run 已在 WorkflowServiceImpl.java 第 117–137 行建立实例，返回业务结果。还需将本次触发与正式实例键对应。审批要分别查本次决定回执及后继步骤。 |
| 4 项规则 | 编号不兼容更新检查与整删清理不同，退役要核未结引用及留存。文件可删除原件，单条解除要从原业务对象保存后回读两处引用。AiWorkflowServiceImpl.java 第 49–56 行的 create 先校验已有编码，写 ai_workflow，不能用来为 Base_Workflow 首次建行领码。流程停用对后续触发已有处理，在途任务如何结算仍应沿原实例核实。 |
| 9 项已补步骤、1 项联合验证 | 字典、引用变更需核历史值与撤销。批次、Excel、PDF、恢复还需对上原件、批次、逐行结果及报告版本。步骤、双方查证和模板选择还需正式业务对象、不同办理人独立回读。来源目录已有登记接口，需同库多关系跨页验证，不新增同义接口。 |
| 2 项报表交付 | ExportController.java 第 120–138、285–318 行已有 report/export，按业务行键与格式命名，成功返回文件信息。目录尚未带入获准的原单据、模板及存储目的地。同路径再次出件后，需由接收人用原成果版本独立打开。文件名和路径不能证明版本。 |

**第 1293 批验收记录**　主仓 main，证据在 `artifacts/appworks-implementation-takeover/1293-*.log`。保留当前方案、反例和交接材料。未建工作树。

- 最初包夹具缺默认视图，修正后 redunit2 复现 11 项缺公开读取方法，redpageunit 复现父码与不可读提示两处缺失。首改修正重复闭合标签、可选值返回及布尔判断，随后补充迟返、重码、缺列与长链。核验脚本区分查询和字段级联、默认投影及参考仓既存差异。最初 verify 命令未展开，未计入通过，实际以 verify2 为准。
- 参考数据包类型通过，包测试 6 文件 59 项。cross 实际通过包内 13 项及主项目设计页 86 项，host 另 3 文件 140 项，页面设计 19 文件 954 项。各组有重合。构建、verify、verify:dist 退出 0。保留既有编译选项、动态导入及页面序列化复核提示。
- ClassModel 共 1,942 份分片，语义缺口 0。已核 DictionaryReading 的 4 个只读成员及路径数组，发布目录清单与全部分片逐字节一致。内存复建 435 份输出一致。主项目 1,536 组直接引用含仅类型 382 组、构建保留值引用 1,106 组及未保留 48 组，维度设计页本次新增一组保留值引用。
- 数据空间查询协议 111 项通过。`pnpm run test:all` 退出 0。根 945 文件 20,598 项，1359.22 秒。15 包 216 文件 3,610 项。ClassModel 校验 66 项。定版 6 份源码及测试的校验值未变。复核 93 个计划文件、15 个主责节点、66 条功能，计划现状及台账分别有 231、238 处定位。41 项本地接通、23 项部分接通、2 项缺交付。

**版本交接**　产品提交 `54d7c519884c958f80d82e69ecba732f3f690a18` 经 git ls-remote 独立回读 origin/main、gitlab/1031、github/master，三个提交一致。[构建指纹](#appworks-build-digests)覆盖 2,385 个文件、46 个入口引用。整包与反例通过。已逐项读回 `artifacts/appworks-implementation-takeover` 下的 `54d7c5198-release-dist.zip`（7,831,947 字节，SHA-256 `25908ce064425a9cdb02e48ad17ba140470f7374e8c8bda4668af7404be6fb76`）及 `54d7c5198-acceptance-forms.zip`（SHA-256 `bd1408da5553ccc1305af80d54284445580a0bca60f998723dbafc5f650c6b35`）。仅作本地构建和移交，未部署。

<a id="appworks-definition-version-1292"></a>

**2026-12-23 第 1292 批（1 批，本地已验）。** 工作包 07，I-03、I-07、P12、T-25。承接[第 1291 批](#appworks-directory-save-1291)的版本输入核对。沿 FR-07-01、DX-08、AT-09 和 03-06-03-01、03-06-07-02-03，核定义从维护到来源、规则消费的同一版本。范围为参考数据包、维度场景装配、原页面及相关测试和现行记录。验证新增、改版、改期、启用的版本和期间，已有定义变更时核原键及已读版本是否仍相符。拒绝后保留原窗修正，只改名称不查重，分类无定义版本，旧提交未知只核原回执。按独立实例和实际接收方验收，跑包、跨层、生成、合并及构建门禁。版本递增、跨归属适用及服务端写入时的竞争裁决仍取正式合同。main 起点 `94761a755cb498d8e91eefb9f2a1aa44585b405d` 干净，三个远端同版，改前 typecheck 退出 0。本地实施，不写实际业务数据。 页面反例在模型拒绝后，原生数字框又把超出安全整数的输入改为最大安全整数。依据 05-02-02-02 原值不得因展示回写的要求，纳入同一业务交付。限数字框、单值与区间的包和宿主验证。保留显式上下限与原权限。

**沿用的正式入口**　定义目录与 bindingValidation 已取 id、definition_code、version_no、起止时间、状态。[model-rules 84](../src/platform-adapters/resources/structured-config/dimension-source/model-rules.ts#L84) 把宿主的 formalBit 传给参考数据包。两处场景装配均注册同一规则，未新增端点。原执行域的 DataView 用 [request-config 47](../packages/spark-data/src/query/formal-owner/request/request-config.ts#L47) 读取，以 [request-config 30](../packages/spark-data/src/query/formal-owner/request/request-config.ts#L30) 提交。wire 查验 627 条登记、622 组方法和归一化路径、247 处消费表达式。

| 原操作与风险 | 本次从输入到接收的核验 |
| --- | --- |
| 新增或改版可提交零、负值、小数或不安全整数，来源和规则随后拒收 | [dimension-reference 59](../packages/spark-reference-data/src/dimension-reference.ts#L59) 与正式读取使用相同正整数检查，先验证十进制文本，再判断可精确表示的范围。新增未填的日期允许无界，改版、改期或启用还核期间。[dimension-design-page.test 270](../tests/runtime/application/dimension/dimension-design-page.test.ts#L270) 失败零派发，保留原窗更正。[dimension-design-page.test 285](../tests/runtime/application/dimension/dimension-design-page.test.ts#L285) 改正后仅写一次，新实例在原规则查询中采用，原键换版后拒绝沿用旧确认。 |
| 编辑期间原版本、期间、状态或键已变化 | [dimension-directory 42](../packages/spark-reference-data/src/dimension-directory.ts#L42) 和 [dimension-directory 63](../packages/spark-reference-data/src/dimension-directory.ts#L63) 在首写前复核。改版、改期或状态变化按原键取本次记录，不因同码历史版而误报重码。改码复用本批编码占用查询。原键不匹配、不可读、原值漂移及等待中再改均零写。等价的 1 与 true 按宿主状态解释。原值未变的旧错误可单独停用或修正。[dimension-design-page.test 327](../tests/runtime/application/dimension/dimension-design-page.test.ts#L327) 模拟断线后只核原回执，不重发。分类无此版本，单改名称不触发。 |
| 标准数字控件在校验后自行改写草稿 | 原生输入将未配置边界的 9007199254740992 变成 9007199254740991。[FieldNumber 118](../packages/spark-component/src/components/fields/data-components/value/FieldNumber/FieldNumber.vue#L118) 对未设置的一端传入 Number 的有限边界。[number-input.test 8](../packages/spark-component/src/tests/runtime/number-input.test.ts#L8) 单值和范围展示不再触发修改，[field-basic-value-controls.test 696](../tests/ui/field/value/field-basic-value-controls.test.ts#L696) 键入大值后可修正，显式上下限和只读行为有回归。版本规则仍由模型负责。 |

**尚未证实的交付**　原 11 项中编号分配、文件登记已本地接通。本批处理其中的维度维护。模型登记已支持上述预检，实际企业公共或应用私有归属、历史适用版本、写入时的并发条件仍由维度服务方核实。用同码不同归属、两人同键改版和历史重开核对原读权限、冲突回执、正式终态及下游采用版本。未推定必须加一或自动补版本，未写真实业务数据。原 27 项的[分组与接收条件](#appworks-integration-1285)继续逐项对照，未把本次修复重复计为整项接通。

**同节点下一处交接**　03-06-03-01 要求核层级与循环。[pagedata 1393](../config/pages/structured-config/dimension-design/pagedata.json#L1393) 所在的字典项默认视图和 byType 已取父项编码。[第 1293 批](#appworks-dictionary-hierarchy-1293)已在原页面验证父项展示和循环，未开放改挂或推定通用维度父键。

**第 1292 批验收记录**　主仓 main。证据在 `artifacts/appworks-implementation-takeover/1292-*.log`，保留当前方案、反例和构建交接文件。未创建工作树。

- red 有 11 项页面误派发和 4 项版本文本误读。green1 尚有 1 项草稿被控件改写，numred 单值、区间和键入 3 项均复现。修正后原 15 项和 3 项均通过。adjust 另有 1 项将不同表示的启用状态误判成变化，改用同一状态解析后通过。修正了测试投影、可选值声明和测试索引访问，未调门禁。
- 参考数据包 46 项、组件包 391 项，分别验证包类型。按目录和设计页、版本和来源绑定、数字框和宿主三组执行跨层验证，依次通过 10／82、22／56、2／35 项。其他 10 份消费者测试共 212 项，页面设计 19 文件 954 项。各组有重合。
- ClassModel 生成 1,941 份分片，语义缺口 0。proof 首次核对缺少本机比对变量，proof2 复核了草稿方法参数、字段模型、清单和全部分片，逐字节与发布目录一致。内存复建 435 份输出一致。主项目直接引用 1,535 组，含类型 382 组、构建保留值引用 1,105 组、未保留 48 组。
- `pnpm run verify`、`pnpm run build`、`pnpm run verify:dist`、`pnpm run test:all` 退出 0。根 944 文件 20,581 项，1382.67 秒。15 包 215 文件 3,597 项。ClassModel 66 项，既有编译选项、动态导入与页面序列化复核提示保留。定版 10 份源码与测试的校验值未变。核 93 个平铺计划、15 个主责节点、66 条功能，计划现状与台账分别有 229、236 处定位。41 项本地接通、23 项部分接通、2 项缺交付。

**版本交接**　产品提交 `912a9614714c74b5ab0bd3c3271475ea9521ec9d` 经 git ls-remote 独立回读 origin/main、gitlab/1031、github/master，三个提交一致。[构建指纹](#appworks-build-digests)覆盖 2,384 个文件、46 个入口引用。整包与反例通过。已逐项读回 `artifacts/appworks-implementation-takeover` 下的 `912a96147-release-dist.zip`（7,829,201 字节，SHA-256 `e1c919d0522e7ad85a69286d84a06ef26c9b0e6095194321598ed493a58f0dcd`）及 `912a96147-acceptance-forms.zip`（SHA-256 `2bd1b4d19eceae4586813d8d1f78f307a97cb32c93beeef7d4f0f2895ea5959a`）。仅作本地构建和移交，未部署。

<a id="appworks-directory-save-1291"></a>

**2026-12-23 第 1291 批（1 批，本地已验）。** 工作包 07，I-03、I-07、P12、T-25。按 FR-07-01、DX-08、AT-09 和 03-06-03-01、03-06-07-02-03 核对上批发现的目录查重。定义与分类原页面只查内存，模型尚未在首写前重查拟用编码。限参考数据包、场景规则装配、原目录编辑入口、关联测试和现行记录。新增或修改编码走原 DataTable 保存预检，按实际目标及原编码核冲突。不可读、未读全、身份漂移和同批冲突零写入，保留草稿。无关字段编辑、删除及原提交未知不触发新查重。以正式模型装配夹具、页面重试与独立重开、包和合并门禁验收。仅本地，不替服务裁决跨范围和并发唯一性。main 起点 `5c6436aa1255eb0987a8efcdeae50a94bc329a9c` 干净，三个远端同版。改前 typecheck 退出 0。 页面反例在首写预检拒绝后只剩丢弃操作，无法按要求原窗改码。纳入同一工作令的共享记录编辑器和两层回归，限定本次单记录、确认零派发、原身份仍一致的预检拒绝。原提交待核、已派发、已有批次和跨目标均不得释放。 组件交付复建发现本版文件选择字段的值类型受相邻控件编译顺序影响。按发布差异回归一并核四个同类字符串文件控件、开发和生产编译实参及组件构建，限已确认的类型偏差。

**现有接口覆盖到哪一步**　按计划文件名回到[原 11 项和 4 项规则](#appworks-planning-files-1287)。其中 03-06-07-02-03 已有 [GetData](../packages/spark-data/src/query/formal-owner/request/request-config.ts#L47) 和 [BatchTableOperateRequestByCRUD](../packages/spark-data/src/query/formal-owner/request/request-config.ts#L30)。[pagedata 1280](../config/pages/structured-config/dimension-design/pagedata.json#L1280) 取 id、definition_code，[pagedata 1437](../config/pages/structured-config/dimension-design/pagedata.json#L1437) 取 rowid、biz_category_code。两处目录装配沿用当前场景的 DataTable 和个人查询。主项目原来只比较弹窗所在的内存列表。未新增接口、授权判断或提交路径。

**请求与参考实现的对应**　[query-table 235](../packages/spark-data/src/query/formal-owner/query/query-table.ts#L235) 发页码及页长。wireplus 逐段核到 TableParam.java 55–75、QueryCondition.java 17–24、Operator.java 26、SqlConditionBuilder.java 145–149 已声明过滤条件及 in 集合。BasicFunServiceImpl.java 2465–2467 把单表条件传入分页查询。PageParam.java 45–47 默认要总数，PageQuerySupport.java 16–17 仅显式关闭才跳过。CrudServiceImpl.java 3236–3269 读取总数，PageResult.java 20–21 返回 Count。当前参考仓受版本管理的 Java 与 SQL 中没有搜到两张目录表名或这两个编码列名。仅由这套通用读取与批量保存代码无法判定实际库中的唯一约束。

| 业务操作与原缺口 | 公共包、原入口和验证结果 |
| --- | --- |
| 登录人打开目录后出现停用同码。改码时原记录也可能已换码 | [model-rules 84](../src/platform-adapters/resources/structured-config/dimension-source/model-rules.ts#L84) 装配[dimension-directory 139](../packages/spark-reference-data/src/dimension-directory.ts#L139)。只核本次新增、实际改码的原值和拟用值。单页按编码集合查键和编码，禁缓存，核查询范围、完整性、字段可读及原键。原键正确才排除本人这条记录。额外过滤、同批重码、不可读、缺行、原键换码和查重期间再次编辑均未派发。仅改名称不查重。 |
| 存量编码含首尾空白，精确匹配有遗漏 | [dimension-design-page.test 174](../tests/runtime/application/dimension/dimension-design-page.test.ts#L174) 两个入口均曾多发一次。现在只追加原目录已读且可见的同码写法，隐藏、脱敏和无关值不带入。新结果中占用已释放即可提交。未读到的其他写法及库端比较规则仍需正式服务核实。 |
| 预检明确拒绝后只剩丢弃操作 | [dimension-design-page 85](../src/views/features/data-platform/structured-config/dimension-definition/ui/dimension-design-page.vue#L85) 复用[useDataViewRecordEditing 221](../packages/spark-component/src/components/containers/support/crud/useDataViewRecordEditing.ts#L221)。仅释放本窗首写、原错误相同、单阶段单记录且未派发的失败日志。保留原草稿，[dimension-design-page.test 153](../tests/runtime/application/dimension/dimension-design-page.test.ts#L153) 改码后一次写入、独立实例按原键读到新码和名称。调用前已有批次仍归调用方。[dimension-design-page.test 199](../tests/runtime/application/dimension/dimension-design-page.test.ts#L199) 模拟写后断线，只核原回执，未重查占用或重发。 |
| 文件控件的值会被当成布尔开关 | [file-field-value-props.test 35](../packages/spark-component/src/tests/runtime/file-field-value-props.test.ts#L35) 交替编译图片、文件路径、浏览、上传与复选框、开关、选中标签。显式传入字符串类型后，开发编译的两项值为字符串，生产编译不再对它们做布尔转换。原布尔控件仍做布尔转换。 |

**本批实际减少的缺口**　维度新增和改码的重查、未派发草稿的原窗修正、文件字段编译顺序偏差已有本地验证。原表 11＋4＋1＋2 共 18 项，另有[补过步骤的 9 项](#appworks-integration-1285)。编号分配、文件登记已从原 11 项转为本地接通。余 9＋9＋4＋1 项仍部分接通，另 2 项缺报表交付。维度归属、历史版本和写入时的裁决仍须维度服务方证明。恢复时按企业公共和应用私有分别核同码不同键，再以两个会话竞争同码核实际回执和独立重开。未调用真实业务服务，未改参考后端。[第 1292 批](#appworks-definition-version-1292)已复现并修复版本输入与接收不一致，未推定版本递增规则。

**第 1291 批验收记录**　主仓 main，本机日志 `artifacts/appworks-implementation-takeover/1291-*.log`。保留现行计划、夹具和构建证据。无额外工作树。

- wire 核到 627 条登记、按方法和归一化路径 622 组、247 处消费表达式及两个装配入口。定义夹具的版本和状态改用页面默认值对应的数值。red2 有 4 项多写，green1 阻止写入但 4 项无法修正。组件和宿主各复现 1 项，修复后两层 2／47 项通过。补空白差异反例 2 项，修复后参考数据包与维度页两层 8／68 项通过。测试中字段隐藏状态按正式枚举改用 invisible，并补 masked。
- 首轮复建差异涉及 244 份输出名或内容，沿入口依赖查到文件字段值类型偏差。三组编译顺序反例均复现。修正四个文件控件泛型后，包与文件生命周期跨层 3／63 项通过，字段消费者另 35 项。目录与编辑相关消费者首轮 17 文件 574 项。各范围有重合。
- 首次全量启动后，补入的空白差异反例在旧实现上有 4 项失败（两个目录各含查询和页面一项），其余 20,551 项通过，未进入分包测试。修正后的新进程在根配置下重跑原 4 项通过，再从头跑定版。定版根回归也收集到首轮启动后新增的 3 项文件编译测试。参考数据包 40 项、组件包 389 项，分别核类型。ClassModel 生成 1,941 份分片，说明缺口 0。proof3 已逐字节对照构建清单与全部分片，核四个文件控件的 8 项字符串声明和产物。graph6、graph7 分别独立复建，435 份输出均一致。主项目 1,535 组包引用中仅类型 382 组，构建保留值引用 1,105 组，未保留 48 组。
- 定版 `pnpm run verify`、`pnpm run build`、`pnpm run verify:dist`、`pnpm run test:all` 退出 0。根 943 文件 20,558 项，1177.93 秒。15 包 214 文件 3,589 项。页面设计 19 文件 954 项，ClassModel 66 项。编译选项、动态导入与页面序列化的既有复核提示仍在。按文件名核 93 个平铺计划、15 个主责节点及 66 条功能，计划现状与台账分别 225、232 处定位。

**版本交接**　产品提交 `f05ce232484a498e1f6b4e0bc6d07274639bc9a4` 经 git ls-remote 独立回读 origin/main、gitlab/1031、github/master，三个提交一致。[构建指纹](#appworks-build-digests)覆盖 2,384 个文件、45 个入口引用。整包与反例通过。已逐项读回 `artifacts/appworks-implementation-takeover` 下的 `f05ce2324-release-dist.zip`（7,828,419 字节，SHA-256 `7b2aabf433ab923b416ed9c62fd2033ba2ede5d07dd2668b8944159ef4f4e12c`）及 `f05ce2324-acceptance-forms.zip`（SHA-256 `6d2747115f8e5f319fe12d93df29f86525f27a7879b0b62454d656af04c91203`）。仅作本地构建和移交，未部署。

<a id="appworks-directory-check-1290"></a>

**2026-12-23 第 1290 批（1 批，本地已验）。** 工作包 07，I-03、I-07、T-25，P12。承接[第 1289 批](#appworks-rule-activation-1289)的同类路径复核，按 03-06-03-01、03-06-07-02-03／04 核目录删除。仅改参考数据包、维度适配、原页面、对应测试和现行记录。确认前捕获原次可读目标，确认后逐个核已登记引用范围，暂存前以原键复查目标。版本、期间、状态、名称或引用范围变化时零派发。保持未启用及过期记录的原删除裁决，原请求未知和回读失败不重发。以包和页面反例、独立重开、合并门禁验收。main 起点 `9e48662cb5e6de734359f8a39e9a2e54dea2c347` 干净，三端同版，改前 typecheck 退出 0。只用本地夹具。

**本批核实的接口和主项目责任**　[pagedata 1277](../config/pages/structured-config/dimension-design/pagedata.json#L1277) 和 [pagedata 1434](../config/pages/structured-config/dimension-design/pagedata.json#L1434) 已有目录原键、名称、编码与状态，定义另有版本和起止日期。本机 1290-wire.log 按方法及规范化路径核到 622 组。六个登记模型没有另配 API 或 CRUD 策略。[request-config 47](../packages/spark-data/src/query/formal-owner/request/request-config.ts#L47) 和 [request-config 30](../packages/spark-data/src/query/formal-owner/request/request-config.ts#L30) 两处 POST 分别对应正式登记的 [lowcode-endpoint-ledger 2184](../backend-api-contracts/lowcode-endpoint-ledger.json#L2184) 和 [lowcode-endpoint-ledger 2154](../backend-api-contracts/lowcode-endpoint-ledger.json#L2154)。四个命名引用视图每次查一行并检查服务计数。[dimension-design-page 399](../src/views/features/data-platform/structured-config/dimension-definition/ui/dimension-design-page.vue#L399) 仍由原视图暂存、saveRecord 提交、查原回执并按原键回读。没有增加端点、假定分类版本或放大当前人权限。

| 原来漏查的情形 | 改动和本地证据 |
| --- | --- |
| 原键和编码未变，但对象换版、改期、改名或状态变化 | [dimension-reference 46](../packages/spark-reference-data/src/dimension-reference.ts#L46) 供来源引用和目录删除共用。只比较正整数版本和有效期两端。来源新增引用还核当前时点，删除历史定义按原许可执行。[directory-reference-check 99](../src/platform-adapters/resources/structured-config/dimension-source/directory-reference-check.ts#L99) 在展示确认前保留原次可读行，名称、编码、定义版号用于确认。[dimension-design-page.test 414](../tests/runtime/application/dimension/dimension-design-page.test.ts#L414) 覆盖改期、非法日期、改版、停用和改名。 |
| 只查了部分引用却得到空结果 | [directory-reference-check 41](../src/platform-adapters/resources/structured-config/dimension-source/directory-reference-check.ts#L41) 要求 byDefinition 按定义键或编码任一命中，byDimCode 按编码，两个 byCategory 分别查规则及事件。使用登记的筛选和本次输入。额外范围、筛选缺支、参数错配、换视图或无法证明精确零行均不能放行。[dimension-design-page.test 444](../tests/runtime/application/dimension/dimension-design-page.test.ts#L444) 各放一条真实匹配的夹具行，四种视图被收窄都在首读前拒绝。[dimension-design-page.test 461](../tests/runtime/application/dimension/dimension-design-page.test.ts#L461) 逐一验证两分支。 |
| 先查目标后等引用，等待中原状态已变 | [directory-reference-check 80](../src/platform-adapters/resources/structured-config/dimension-source/directory-reference-check.ts#L80) 在引用核完后按原键查最多两行，要求唯一，所有核对字段可读，删除动作仍可用。跨等待核原视图、原行和两引用范围。[dimension-design-page.test 426](../tests/runtime/application/dimension/dimension-design-page.test.ts#L426) 和 [dimension-design-page.test 500](../tests/runtime/application/dimension/dimension-design-page.test.ts#L500) 核后到变更、确认期间刷新、隐藏版本及取消。 |
| 不能误挡合法历史记录，不能用重试重复删除 | [dimension-design-page.test 527](../tests/runtime/application/dimension/dimension-design-page.test.ts#L527) 在停用且过期但仍有原删除许可的情况下只提交一次，新 PageRuntime 独立查询得到完整零行。[dimension-design-page.test 620](../tests/runtime/application/dimension/dimension-design-page.test.ts#L620) 覆盖撤回、派发后未知、原次已确认但按键回读失败及只读重试。 |

**与原 27 项的关系**　原表 11＋4＋1＋2 只列出 18 项，漏列的 9 项见[接收条件](#appworks-integration-1285)。按编号去重，本批补的是原 11 项中的维度定义和原 9 项中的引用变更，两项共有一条目录删除路径。原 11 项已有编号分配、文件登记 2 项本地接通。其余 9＋9＋4＋1 项仍部分接通，另 2 项缺正式报表交付。总计 66 项中 41 项本地接通、23 项部分接通、2 项缺交付。本地已能阻止上述误删。维度服务方仍须证明跨权限依赖、正式归属与历史版本，并用同键两次读取间新增引用或变更版本核对写入条件。只读结果不能保证写入瞬间的并发裁决。无实服写入、部署或参考服务修改。

**同一工作包的后续核对**　当时查重只比对原目录内存行，未覆盖开窗后新增的同码记录。[第 1291 批](#appworks-directory-save-1291)已在模型预检中覆盖新增和改码，原次未知不走查重。

**定向验收**　本机 `artifacts/appworks-implementation-takeover/1290-*.log` 保存脱敏输出。改前 red 的 13 个反例各观察到一次不应发出的夹具删除，历史记录正例通过。修复后参考数据包类型与 4 文件 32 项、跨层 18／18 和 54／54、主项目 9 文件 305 项及改动文件 lint 通过。host 初次命令未展开，按实际用例重跑 host2。ClassModel 正式生成 1,940 份分片，说明缺口 0。分片和清单与构建逐字节相同，新类型、方法、页面及 8 处产物文字已核。

- 首轮独立内存复建入口名不一致。比对发现 Vue 条件分支输出有差异。统计程序把编译器载入移到构建后，strictgraph 逐字节比对 435 份产物一致，diffgraph 也核得 0 差异。生产代码与构建配置未因检查调整。含声明文件、排除测试后，15 包在主项目共 1,535 组引用，仅类型 382 组，构建保留值引用 1,105 组，涉及 620 个文件。未保留 48 组，涉及 34 个文件。
- 首轮 verify 拦下构造器参数内的两条说明。移到构造器后，生成器未将参数说明归到字段。改成声明处带说明的只读属性，复核 revision、period 两项语义和读入、比对方法。与启动全量时相比，ES2020、ES2022、ESNext 去注释转译字节均相同。定版重新执行包类型、包测试、跨层、生成、构建及 graph3 和 proof3，合并门禁通过。编译选项、动态导入和页面序列化的既有复核提示仍在。
- `pnpm run verify`、`pnpm run build`、`pnpm run verify:dist`、`pnpm run test:all` 退出 0。根回归 940 文件 20,529 项，1993.78 秒。15 包 211 文件 3,576 项，含参考数据包 32 项。页面设计 19 文件 954 项，ClassModel 66 项。各组有重合。按文件名核对 93 个平铺计划、15 个包主责节点和 66 条功能，计划现状与台账分别有 221 和 228 处源码定位。服务登记 627 条、消费表达式 247 处。

**版本交接**　产品提交 `3a1e8ecbb6bf7c0b1710f245add0b17a1faa75af` 经 git ls-remote 独立回读 origin/main、gitlab/1031、github/master，三个提交一致。[构建指纹](#appworks-build-digests)覆盖 2,383 个文件、45 个入口引用。整包与反例通过。已逐项读回 `artifacts/appworks-implementation-takeover` 下的 `3a1e8ecbb-release-dist.zip`（7,826,629 字节，SHA-256 `0f0053397f0f094e70214a44b231924192a1aa56952cea82045f5d2da80bff4d`）及 `3a1e8ecbb-acceptance-forms.zip`（SHA-256 `8a4436dd79e2bb5db5708aa6fe04ca4583f41f04437fc5e502750397a496aaa9`）。仅作本地构建和移交，未部署。

<a id="appworks-rule-activation-1289"></a>

**2026-12-23 第 1289 批（1 批，本地已验）。** 工作包 07，I-03 / I-07，T-25、FR-07-01/02、AT-09、P12、03-06-03-01/02 和 03-06-07-02-03。主仓 main 起点干净，三端同为 `9d9925b06b6ce2efd412bb5b4a0dd0b9b279e059`，类型基线通过。由 00 按文件名查到维度设计和参考数据包。沿用第 887 批重试及第 1288 批期间判定。本批限公共包、维度设计页和编辑器、原测试及交接。首次启用也须按码重读事件，规则结果的固定编码必须唯一解析到有效定义。验证停用、换键、重码、过期、未决只查原次、原批次定义变化不重派及有效规则保存重开。动态取值不当作固定编码，不推定历史归属或正式发布。

**原合同能够支撑的工作**　维度设计的 [pagedata 1277](../config/pages/structured-config/dimension-design/pagedata.json#L1277) 已登记定义。按来源映射查的 byCode 只含键、编码、名称和状态。[dimension-design-page 128](../src/views/features/data-platform/structured-config/dimension-definition/ui/dimension-design-page.vue#L128) 直接绑定同模型已有的 bindingValidation 视图，可读版本、有效期两端和状态。模板和来源分别复用原事件视图、validationByEvent。三次读取都用本次 PageRuntime 和 DataView 的正式查询能力，仍走原 GetData 合同，不增加接口、视图或业务字段。

| 旧行为和影响 | 当前处理与验收 |
| --- | --- |
| 事件已停用或同码换键，首次启用仍能写入 | [dimension-rule-editor 306](../src/views/features/data-platform/structured-config/dimension-definition/ui/dimension-rule-editor.vue#L306) 保留原事件键和查询行。查来源后按原编码重查事件，须有唯一已启用行，核原键及业务分类。检查期间换规则、改内容或取消原批次均不继续。[dimension-rule-editor.test 353](../tests/runtime/application/dimension/dimension-rule-editor.test.ts#L353) 覆盖停用、替换、多匹配、分类变化与字段收窄。 |
| 结果只校验是否填写，固定编码未定位正式定义 | [dimension-rule-editor 292](../src/views/features/data-platform/structured-config/dimension-definition/ui/dimension-rule-editor.vue#L292) 区分 CONST 和 FIELD。[dimension-reference 151](../packages/spark-reference-data/src/dimension-reference.ts#L151) 对固定编码去重，以 in 限定本次取值，逐码核当前可见的唯一启用且有效定义、原生键和正整数版本。只按字段取码时不查固定定义，不解释动态字段。定义和事件视图额外筛选可能把多项缩成一项，拒绝据此证明唯一。[dimension-rule-editor.test 426](../tests/runtime/application/dimension/dimension-rule-editor.test.ts#L426) 验混合输入、同码复用、停用同码、无关不可读行和目录不变。 |
| 零派发重试可能采用已变化的同码定义 | [dimension-rule-editor 335](../src/views/features/data-platform/structured-config/dimension-definition/ui/dimension-rule-editor.vue#L335) 在原预检批次核定义集合及每个键、版本、期间，查询等待后核来源当前有效性。[dimension-rule-editor.test 821](../tests/runtime/application/dimension/dimension-rule-editor.test.ts#L821) 证实变化时零写入，放弃原批次保留草稿，显式重新确认才可保存。已有未知回执或已确认待回读均沿原次处理，不用新查询替代。 |
| 实际接收 | [dimension-design-page.test 749](../tests/runtime/application/dimension/dimension-design-page.test.ts#L749) 从维度中心新增并启用规则。定义缺失时规则和结果均未写入。补齐定义后原窗口保存，独立 PageRuntime 按原规则键重开核状态、事件和结果，不补写正式定义键或改挂历史记录。 |

**剩余边界**　参考数据包的 03-06-07-02-03 消除首次事件漏查和固定编码漏查。企业公共与应用私有的正式范围、历史适用版本、字段取码的实际解释和写入瞬间的条件核验仍由服务方证明。消费方以同码不同归属各一条、同键变更和已撤销记录在新实例核实际采用的版本。时间判法沿用[第 1288 批](#appworks-dimension-validity-1288)，本地时钟不证明服务时点。本批无实服写入、部署和 Java 修改。66 项仍为 41 项本地接通、23 项部分接通、2 项缺交付。

**同类路径核对**　当时删除仅核原键和编码，引用视图额外筛选也可能得到局部空集。[第 1290 批](#appworks-directory-check-1290)已按同键同码变版、同版改期、引用被收窄和原回执未知成组修复及复验。

**验证日志**　在本机 `artifacts/appworks-implementation-takeover/1289-*.log`。首次针对性回归 17 项失败，包含无有效定义仍提交两表。补测又复现附加筛选掩盖重码。时点用例改为点击后再推进时间，避免模拟时间早于页面监听器注册。修正静态规则和主键类型收窄后，`pnpm run verify:cross-layer` 包内 16/16、规则编辑器 78/78，定向 9 文件 287 项。正式生成 ClassModel，说明缺口 0，清单及 1,940 个分片与发布目录一致。内存重建 435 个输出与 dist 逐字节一致，核到公共包、编辑器、路由页面和选项查询执行代码。

- `pnpm run verify`、`pnpm run build`、`pnpm run verify:dist`、`pnpm run test:all` 均退出 0。根回归 940 文件 20,509 项，1483.03 秒。15 包 211 文件 3,574 项，其中参考数据包 4 文件 30 项。页面设计 19 文件 954 项、ClassModel 66 项。各组有重合。原有编译选项、导入与页面序列化复核提示仍在。
- 复核 93 个平铺计划文件的顺序，15 个主责节点 66 项，计划现状和台账分别 218 和 225 处源码定位。跨包新增能力复用现有根入口和调用文件。原登记 627 条服务、247 处表达式未变。

**版本交接**　产品提交 `98935f00b71b41bd5252ded1f0dee3a46d3637ff` 经 git ls-remote 独立回读 origin/main、gitlab/1031、github/master，三个提交一致。[构建指纹](#appworks-build-digests)覆盖 2,383 个文件、45 个入口引用。整包与反例通过。已逐项读回 `artifacts/appworks-implementation-takeover` 下的 `98935f00b-release-dist.zip`（7,825,099 字节，SHA-256 `0297fdbe7809a33e9ff73729cbaa2167619b3eb93da15f7b1a912569fa23cc80`）及 `98935f00b-acceptance-forms.zip`（SHA-256 `2cda2cff2b608b30af7bb31a466055876e053cd7057cd7eeff5cf5f39da5d975`）。仅作本地构建和移交，未部署。

<a id="appworks-dimension-validity-1288"></a>

**2026-12-22 第 1288 批（1 批，本地已验）。** 工作包 07，T-25、FR-07-01/02、P12、03-06-03-01/02、03-06-07-02-03。主仓 main 开始时干净，三端为 `c6be3369e1427e228e15e4bc5f549aa4e7da3b4a`，类型基线退出 0。按 00 入口和文件名复核 93 个节点文件的顺序及 66 项供给，继承第 887、888 批的启用和待核处理。第 1287 批发现默认视图有起止时间，保存复查只取键、编码、状态与版本。工作令限参考数据包、维度场景与既有编辑器、测试和交接。以同版改期拒绝、有效选择可保存重开、隐藏与失效零写入、历史绑定不被重挂、原提交未决不重发、两层与合并回归为出口。服务端正式归属、运行时点和写入瞬间裁决仍单独核验。

**为什么这项能在前端解决**　[正式查询登记](../backend-api-contracts/lowcode-endpoint-ledger.json#L2184)有 POST /api/DataOperation/GetData。参考 BasicFunController.java 第 284–315 行接收查询，BasicFunServiceImpl.java 第 1336–1360 行结合数据空间、权限模型和模型名处理。[pagedata 1277](../config/pages/structured-config/dimension-design/pagedata.json#L1277) 的默认视图原本就取两个时间字段。独立核验视图少了这两列，导致同一版推迟生效或提前失效仍能通过。本次沿原模型、原 DataView 查询，不增加端点。参考服务与正式部署分别核验。

| 业务位置 | 实施结果及可重现的验证 |
| --- | --- |
| 新建或编辑期间 | [dimension-validity 25](../packages/spark-reference-data/src/dimension-validity.ts#L25) 供 [model-rules 63](../src/platform-adapters/resources/structured-config/dimension-source/model-rules.ts#L63) 的定义及来源绑定两组 DataTable 约束、[dimension-rule-editor 330](../src/views/features/data-platform/structured-config/dimension-definition/ui/dimension-rule-editor.vue#L330) 的规则启用共用。新增可不填边界，正式读取只认 null 与空串为未限定，缺字段、不可读、非法日期与倒置区间拒绝。设计允许未来生效，未改期的历史记录不因此重写。沿用原时点判法，两端含界，纯日期按 UTC 零点，无时区日期时间按浏览器本地时区，显式偏移按传入值。 |
| 选用与启用 | [binding-editor 450](../src/platform-adapters/resources/structured-config/dimension-source/binding-editor.ts#L450) 处理新增、改选、启用和启用状态下的受保护变更及改期。先固定本次查询，集合、台账核完后才由 [dimension-reference 81](../packages/spark-reference-data/src/dimension-reference.ts#L81) 在同一 DataTable 的独立视图按键查，核编码、启用、定义版本与两个时点。映射版本单独保留。同码异键、等待期间过期或同版改期均不派发。[dimension-source-binding-editor.test 489](../tests/runtime/application/dimension/dimension-source-binding-editor.test.ts#L489) 覆盖检查先后顺序。 |
| 失败后继续 | 在蓝图的“维度来源设计”用 [blueprint-dimension-source 61](../src/views/features/application/application-function-management/ui/blueprint-dimension-source.vue#L61) 刷新候选，[use-application-function-dimension-source 452](../src/views/features/application/application-function-management/ui/use-application-function-dimension-source.ts#L452) 保留原绑定、字段和映射。核对版本与起止时间后显式保存。[application-function-page-entry.dimension-and-delivery.test 234](../tests/app/features/application/application-function-management/application-function-page-entry.dimension-and-delivery.test.ts#L234) 点按钮验证刷新无写入，同码第二行未替换原键。[dimension-source-binding-editor.test 452](../tests/runtime/application/dimension/dimension-source-binding-editor.test.ts#L452) 启用后按原键回读，新实例再查原映射。已有未决或已确认待回读时，沿原次核验，禁止刷新绕过或重发。 |
| 仍待完成 | [dimension-rule-editor 306](../src/views/features/data-platform/structured-config/dimension-definition/ui/dimension-rule-editor.vue#L306) 首次启用从已加载事件选行，重试才查询事件。[dimension-field-spec 113](../src/views/features/data-platform/structured-config/dimension-definition/ui/dimension-field-spec.ts#L113) 检查集合路径。[pagedata 1316](../config/pages/structured-config/dimension-design/pagedata.json#L1316) 供平台注册事件映射按码查候选，尚未为规则固定编码核对唯一有效定义。下步先以已打开页期间发生的停用、同码换键和同码多项复现，区分固定编码与运行取字段，保留原回执待核。 |

**原 27 项按编号核对**　表内 11＋4＋1＋2 只有 18 项。另[9 项已补过步骤](#appworks-integration-1285)分别是字典值与引用、批次、Excel、PDF、逐行恢复、流程交接、双方查证、模板适用。已能选用、读取或复查局部事实，仍需历史解释及撤销、原方案与文件版本、原操作到目标行、分支到实际办理、同键双方重开和模板对应业务单据。原 11 项中，编号分配和文件登记已本地接通，余 9 项见[逐项服务与消费者对照](#appworks-planning-files-1287)。本次消除维度有效期漏查，不将其归为无接口。4 项规则已有部分依据，分别是编号占用、文件原件与引用分离、流程初始编码非空、停用后不再触发。历史退役、单独解除、如何首次取码和在途处理仍需分别证明。联合验证 1 项为跨页目录，缺交付 2 项为报表出件和再访问。

**交付边界**　维度服务方需提供同码不同归属的正式定义、适用版本和时间口径，按同一键在启用和并发变更后核最终裁决。消费方用原对象在新实例核历史版本及撤销后的实际解释。来源应用 ID 不代表定义归属。当前 66 项中仍有 41 项本地接通、23 项部分接通、2 项缺交付。主项目未向实服写入，未改 Java、部署或代作正式授权。

**验收记录**　日志在本机 `artifacts/appworks-implementation-takeover/1288-*.log`。

- 首轮 15 项失败，复现同版改期、无效锚点、缺失期间及草稿倒置。调整查台账与复查定义的先后顺序，补回候选被替换时的明确提示。修正两处测试类型及两处说明缺口。首次跨层命令多传了命令前缀，未收集，改成两条真实文件路径后单独核验。
- `pnpm run verify:cross-layer` 包内 13/13、主项目 56/56。定向 9 文件 266 项，页面设计 19 文件 954 项，包和根类型均通过。继承原服务登记 627 条及消费者表达式 247 处。正式生成 ClassModel，缺口 0，校验 66 项。内存重建 434 个输出与 dist 一致，三个新增宿主引用在生产构建均保留。
- `pnpm run verify`、`pnpm run build`、`pnpm run verify:dist`、`pnpm run test:all` 退出 0。根回归 940 文件 20,485 项，1781.92 秒。15 包 211 文件 3,571 项，其中参考数据包 4 文件 27 项。定向与全量有重合。现有动态导入、编译选项与页面序列化复核提示保留。
- 93 份计划按文件名核对，15 个节点 66 项，计划现状列与台账分别有 216 和 223 处源码定位。清单与 1,940 个分片逐字节核同。按原分组回查，27 个编号无重复，编号分配和文件登记两项已在此前接通。

**版本交接**　产品提交 `bda3d25e2edfd2cf9d98f49cb9ba947e79cdba9a` 经 git ls-remote 独立回读 origin/main、gitlab/1031、github/master，三个提交一致。[构建指纹](#appworks-build-digests)覆盖 2,382 个文件、45 个入口引用。整包与反例通过。已逐项读回 `artifacts/appworks-implementation-takeover` 下的 `bda3d25e2-release-dist.zip`（7,822,583 字节，SHA-256 `c2b60044e8e391cef2c0608850da5700b1fdcf697f2a43bc82d29425a2d50696`）及 `bda3d25e2-acceptance-forms.zip`（SHA-256 `7048f435d816d17914ab7ec10d92f66e7180eb54b9903d9ac0790d5854e6fd7b`）。仅作本地构建和移交，未部署。

<a id="appworks-planning-files-1287"></a>

**2026-12-22 第 1287 批（1 批，本地已验）。** 工作包 02、T-24、P14、03-02-01、03-02-03-02 的 02 和 03-06-09-02 的 02。主仓 main 改前干净，三端同为 `86eb638c53bc87aabac764d78d8a8557d10da10e`，根类型基线退出 0。沿 00 与文件名顺序核对 93 份计划、上批 66 条和策划 FR-02-03、文件及业务引用独立交接第 7.3 节。上批两端显式拒绝。复核服务后可先完成本人 AI 文件的独立登记、按键读取与原件核对。仅改文件包、原策划工作台与适配、合同登记、相关测试与交接。以用户确认登记、有键只读复核、错件拒绝、切域及关闭丢弃迟到结果、未决不重传、既有绑定与 AI 输入不变、工程回归通过为出口。不操作真实数据，不把个人登记自动改作项目附件。

**本次接通及用法**　进入项目工作台的 AI 策划窗口。使用“登记 DOCX”，选中原件并明确确认后登记到当前企业下的本人 AI 文件。受权核对后可复制文件 ID。重新进入时选“核对已有文件”，填入原 ID 并选择本地原件比对。核对已有文件不上传。原项目未绑定附件时，登记不会使空需求自动具备策划条件。

| 业务步骤 | 实际责任与验证 |
| --- | --- |
| 明确用途及输入 | [ProjectPlanningDocumentImportDialog 156](../src/views/features/application/application-function-management/ui/blueprint-planning/ProjectPlanningDocumentImportDialog.vue#L224) 区分本人文件登记和只读核对。取消、空文件、空键或换窗口不派发登记。[project-planning-attachments 25](../src/services/project-planning/project-planning-attachments.ts#L25) 核原租约、目标项目与实际执行域，独立命令不提交蓝图草稿。 |
| 登记及核对 | 上传由 [planning-file-resource 126](../src/platform-adapters/resources/shared/planning-file-resource.ts#L126) 的单行保存命令派发。核提交成功、原命令行和服务返回的文件键。[planning-file-resource 82](../src/platform-adapters/resources/shared/planning-file-resource.ts#L82) 按原键读本人资产，受权下载后再读登记。[registered-file 44](../packages/spark-files/src/registered-file.ts#L44) 核原名、大小、字节、版本与处理状态。状态允许向前变化，退版或同版异态均拒绝。 |
| 失败恢复 | [dev-state-ai-workflows 639](../src/views/features/application/application-function-management/ui/blueprint-state/dev-state-ai-workflows.ts#L661) 在原工作区保留已知回执。只读核验失败可按原回执重查，不重传。未获可靠回执时无法按本地命令键找回服务登记，原工作区保留待核并拦截再次上传。离开工作区后需要独立的正式回执，不能按同名文件猜测。关闭后重开、切域、换版和迟返均不得写项目或交给 Agent。 |
| 工作台独立接收 | [application-function-page-entry.ai-and-prototype.test 100](../tests/app/features/application/application-function-management/application-function-page-entry.ai-and-prototype.test.ts#L100) 验按钮、确认及复制键。[dev-state-project-planning.test 154](../tests/app/dev/dev-state-project-planning.test.ts#L154) 从登记结果取得键，在两个新工作区用同一键分别核回相同字节，再验同名换件和撤权。共 1 次 POST、12 次 GET，未新增或改写项目绑定。另核拒绝、未知、处理版本变化和读到隔离状态。 |

**重新核对服务分工**　参考 AiFileController.java 第 49–69、91–100 行和 AiFileApplicationService.java 第 61–125、149–158 行。上传由服务生成文件键，原件存储与登记同一调用。个人文件登记不带项目需求修订，AiFileResponse.statusVersion 只供处理状态变更。文件处理失败也可能允许本人下载原件。原件可读取与模型可用分别判断。参考服务现有 627 条登记，正则登记的路径表达式由 244 增至 247，包含测试和注释。两条带动态 ID 的 GET 已按方法和路径模板核对，静态字符串未直接匹配不构成缺接口。

**还需接通的地方**　V1TurnApplicationService.java 第 105–114、141–166、338–364 行已接收 attachmentIds，按本人文件权限和处理状态决定能否进入轮次。前端 [ai-turn-resource 251](../packages/spark-ai/src/agent/conversation/turn/ai-turn-resource.ts#L251) 的 v1 资源没有装配附件，当前项目策划的 [ai-turn-bridge 253](../src/services/ai/ai-turn-bridge.ts#L253) 仍只提交 agentId 和 message。v1 会话附件与原项目正式绑定有不同责任。后续可按原轮次核附件的主动选用、范围和回读。项目方须给出原应用、需求修订、附件键的正式条件绑定与独立回读，Agent 方按原轮次验证实际接纳的原件和版本。不以个人文件 ID 替换 planningAttachmentRef。

**范围变化**　按[原 66 项](#appworks-package-lines-1263)核对。03-06-09-02-02 的接收输出为对象编辑人取得可用的文件键。此前通用上传已有字节核验，工作台缺登记与接收。本次补齐并由独立读取验证，转本地接通。03-06-09-02-03 负责对象关联与解除，03-02-03-02-02 负责原需求和人工决定，两项仍部分接通。合计 41 项本地接通、23 项部分接通、2 项缺交付。未改 Java，未向实服上传、绑定、启动 AI 或部署。文件服务方需用获准账号与样本核本次部署、当前人登记及受权重开，并提供缺失回执的原请求查证方法。

**为什么不能按未匹配数判断缺接口**　当批生成器用正则收集路径，现由[generate-ledgers 133](../tools/lowcode-contracts/generate-ledgers.mjs#L133)按语法提取，见[第 1298 批](#appworks-consumer-paths-1298)。按 HTTP 方法和路径模板回查 97 处未直接匹配，81 处在测试、12 处在注释，产品代码 4 处为本人文件详情与下载、导航读取及 PDF 操作。导航按 sysId 和 beginNodeId 寻址，PDF 的 init、recover、result、history 分别核对 POST 映射。这 4 处均可找到服务方法。反向用 TypeScript 语法树和 Vue 脚本复核 src、packages 下 1,970 个非测试文件，79 处以 /api/ 开头的字符串或模板中，13 处未被正则收录。其中 1 处为按表名生成通用地址，另 12 处为 AI 3 处、编码 2 处、数据库与视图 7 处，均可按方法和路径找到候选。含编码函数的模板会漏扫。表达式数不等于接口数，语法树也不覆盖运行时生成的所有地址。见本机 1287-requestpaths.log。

**同一地址的两套轮次合同**　[lowcode-realtime-api 230](../packages/spark-ai/src/agent/conversation/transport/lowcode-realtime-api.ts#L230) 发 agentId、sessionId 和 message，要求返回会话键和轮次键。[lowcode-realtime-api 254](../packages/spark-ai/src/agent/conversation/transport/lowcode-realtime-api.ts#L254) 回传 toolResults 列表，读取 SparkEnvelope。参考 lowcode-mainbody 的 AiController.java 第 26–49 行与此相符。lowcode-llm-agent 的 AgentController.java 第 87–113 行也映射 POST /api/ai/turns 和 POST /api/ai/sessions/{id}/turn/append，前者另需 SSE 的 clientId，后者接收单个 toolCallId 和 result，返回 AjaxResult 中的布尔值。参考配置 data/heec/nacos-config/prod/gateway-prod.yml 第 30–33 行把 /api/ai/** 指向 lowcode-agent-java。配置样例无法证明当前环境的转发。网关与 Agent 服务方按当前域核对生效路由、建轮回执和同轮工具回执，宿主再选对应的请求和回读方法。禁止失败后自动换协议重发。

**原 27 项的去向**　[上次列出的四组](#appworks-integration-1285)共 18 项，另有 9 项已补过步骤。原判为缺服务的 11 项已有编号分配和文件登记 2 项完成本地接收，余 9 项须逐条核对范围、版本与原操作。加上此前补过步骤的 9 项、4 项规则、1 项联合验证及 2 项报表交付，共余 25 项。以上分组只为追溯旧结论，各项以[当前接收条件](#appworks-package-lines-1263)为准。

**按文件名回查原 11 项中仍未完整交接的 9 项和 4 项规则**　下表对应上方原分组。参考服务 627 条 Spring 登记，按方法及路径归并占位符名称后为 622 组。4 组 AI 路径有两套控制器，另 1 组文件修改时间查询由 fileUrl 参数区分。具体请求仍需看字段、服务和响应。23 段依据及 13 处计划编号的接收方见本机 1287-scopeaudit.log。

| 计划编号与职责 | 已有行为和源码依据 | 尚需核对的业务事实 |
| --- | --- | --- |
| 01-01-03-02-03 直达 | FormDesignServiceImpl.java 607–615 为指定用户标记分页菜单。FunctionServiceImpl.java 131–165 以登录人取子功能，返回 id、name、granted。 | 宿主按蓝图节点与本次结果相交。对同一目标区分直链、弹窗和嵌入，核是否都以该入口许可裁决及撤权结果。 |
| 03-02-03-02 的 02、06、08、10 | 02 已接本人文件。06 采纳前重核差异，BasicFunServiceImpl.java 746–895 有增删改结果。08 可分别核采纳内容、蓝图节点及发布组。10 需先判别上述两套会话合同。 | 依次核需求修订所绑定的原件、各对象实际获准写入的版本、企业启用和采纳版本的对应、原会话和原工具执行键。已登记的 v1 查询可用于同协议的原轮次。 |
| 03-04-05-02-01 模型绑定 | BasicFunController.java 49–60 按表名调用 getOldTableData，284–315 接收 TableInput。BasicFunServiceImpl.java 1336–1360 在 GetData 中取表单键、权限模型并合并正式模型。 | 现有装配器走 GetData。用两个企业的同应用核每个资源的服务归属及版本，不能改调旧表名入口。 |
| 03-06-07-02-03 维度 | 原核对时 bindingValidation 只读键、编码、状态和版本。[第 1288 批](#appworks-dimension-validity-1288)已补期间，[第 1289 批](#appworks-rule-activation-1289)已核固定编码，[第 1290 批](#appworks-directory-check-1290)在目录删除前复核同版期间和引用范围。[第 1291 批](#appworks-directory-save-1291)新增与改码已核原键及拟用码。[第 1292 批](#appworks-definition-version-1292)目录版本输入已校验，[第 1293 批](#appworks-dictionary-hierarchy-1293)已有映射的父链和循环已接现有查询。[第 1294 批](#appworks-source-collections-1294)同一来源的集合、父候选和原模型已在本地对账。[第 1295 批](#appworks-source-mapping-1295)映射按原键读回来源、目标和版本。[第 1296 批](#appworks-source-handoff-1296)核事件和协议实际接收的来源及草稿版本。[第 1297 批](#appworks-rule-source-1297)已核首次启用及零派发时的来源、固定编码有效范围和映射初始版本。 | 来源应用标识不能证明定义归属，公共或私有范围、生效时点与并发条件仍取正式结果。 |
| 03-06-08-02-03 编号规则 | PlatformAgentDomainToolService.java 613–633 的占用检查用于不兼容更新。529–539 的删除分支另调 deleteCodeRuntime 清理流水和分配。 | 不能沿用修改时的保护推断删除会保留历史。先由编号方确定历史留存和引用结清条件，已有分配不做删除试验。 |
| 03-06-09-02-03 文件规则 | FileServiceImpl.java 1405–1440 删除路径上的原件。AiFileMutationService.java 100–113 把本人资产转入删除并建立任务。 | 两者目标都不是单条业务引用。解除须沿原对象修订提交，独立复核另一引用和原件仍可读。 |
| 03-07-06-02-01 首次定义规则 | platform-schema.sql 3774 建行要求 workflow_key。CodeServiceImpl.java 169–173 新分配前查业务行，空行直接拒绝。 | [第 1312 批](#appworks-creation-1312)按原业务实现核清先建未赋码初版、再领号和回写。空字符串只表示未赋码，不能启用或当作正式编号。 |
| 03-07-06-02-02 正式触发 | 表事件经 WorkflowServiceImpl.java 860–877 调 runWorkflowSync，117–137 写实例后返回业务结果。WorkflowTimeJob.java 47–62 定时调用 runWorkflowTest，前述服务 397–430 创建虚拟实例，472–487 异步写节点。 | 表事件核原事件和持久实例的对应。定时触发另核调度记录与节点，不能用节点记录推定必有正式实例头。试跑也不能当作无副作用的查证。 |
| 03-07-06-02-04 停用规则 | WorkflowServiceImpl.java 588–596、738、822 有定义变更刷新和启用过滤。WorkflowQuartzSyncService.java 60–66 对不再满足条件的定义移除定时触发器。 | 后续触发已有规则。在途任务是否继续、如何收尾、运行历史如何留存须另验，不能在改状态时顺带移除定义。 |
| 03-07-07-02-03 本人决定 | FlowServiceImpl.java 400–467、1922–1966 核当前步骤和接收人，提交与普通退回返回 ok。836–847 的结束节点分支另有实例锁和步骤条件更新。FlowHistoryService.java 35–60 按本人相关步骤构图。 | 不应笼统认定缺并发控制。分别验结束、普通提交和退回。断线后若同人对同一步骤有两次不同决定，须能查明原命令与胜出的决定，不能补发。 |

**第 1287 批验收记录**　主仓 main。源码、夹具、构建及只读合同核对，日志在 `artifacts/appworks-implementation-takeover/1287-*.log`。保留现行节点、构建、验证与交接证据。未创建额外工作树或旧方案副本。

- 初始 19 项失败。首轮修复后 4 项仍失败，单对象详情不能依赖分页总数，改核按键唯一行和可读字段。再用 2 个关闭后重开反例修正原命令的保留与重查。修复测试 DOM 类型、静态规则及 17 处声明说明缺口。一次组合命令未取得有效退出码，已用 combined1 核验。
- `pnpm run verify:cross-layer` 文件包 14/14、工作台 53/53。页面操作、状态与公共入口 3 文件 166 项，`pnpm run verify:page-design` 19 文件 952 项，文件包独立类型通过。按方法核 3 条新增文件表达式及全部原登记，服务登记 627 条未变。
- `pnpm run verify`、`pnpm run build`、`pnpm run verify:dist`、`pnpm run test:all` 退出 0。定版根回归 939 文件 20,456 项，2153.89 秒。15 包独立回归 210 文件 3,558 项。各组有交集，不累计。已有构建导入提示、esbuild 与 oxc 选择提示及页面复核提示保留。
- ClassModel 正式重生成，说明缺口 0，校验 66 项，发布清单与 1,938 个分片按字节核同。内存重建 434 个输出一致，共 4,098 个模块。文件核验、DataView、命令派发和策划窗口均保留在产物。复核 93 份计划，66 项的计划与台账分别有 213 和 220 处源码定位。

**版本交接**　产品提交 `954433c3f98d36c86f59ac297fc6a36e07543e58` 经 git ls-remote 独立回读 origin/main、gitlab/1031、github/master，三个提交一致。[构建指纹](#appworks-build-digests)覆盖 2,380 个文件、45 个入口引用。整包与反例通过。已逐项读回 `artifacts/appworks-implementation-takeover` 下的 `954433c3f-release-dist.zip`（7,817,213 字节，SHA-256 `e5e341303935680a589f1bc39b52cfba1446e3f95913e8538d5fc66f62dbc9bb`）及 `954433c3f-acceptance-forms.zip`（SHA-256 `f56a107b7a852aec264516e43b98e1a837a0e8327df59b10f88525ff235e7623`）。仅作本地构建和移交，未部署。

<a id="appworks-import-log-1286"></a>

**2026-12-22 第 1286 批（1 批，本地已验）。** 继承第 1285 批确认的 Excel 导入日志，工作包 12、T-27、03-07-01-02 与 03-07-05-02 的 01、02、04。由原请求定位日志仍待核，但按现存正式日志独立重开无需导入响应。原目录只有方案和试算入口，运维人缺少按原批次核历史记录的入口。主仓 main 改前干净，起点 `22bf47d3d2a237b5bea56c38a71574dc40ecd58c`，根类型基线退出 0。范围为批量包、同空间登记查询、原 Excel 目录入口、测试及交接。以本人在当前应用独立分页选择，按键查逐表明细、核作废与迟回、原方案不变、未派发写入和工程回归为出口。不将批次与选中方案配对，不做真实导入、作废或跨应用查询。

**本次接通的业务步骤**　原目录已能保存方案和预检工作簿。现在运行人员可在应用内使用[导入批次](../src/views/features/data-platform/semi-structured/excel-import/ui/rule.json#L19)独立查询已存文件，按批次或原文件名筛选，选中后核对原写入数。无应用目录没有此操作。打开方案目录不会预查批次，也不取当前或首条方案作为日志归属。

| 执行与交接 | 本批依据与实测边界 |
| --- | --- |
| 按正式空间分页 | [excel-import-history-dialog 54](../src/views/features/data-platform/semi-structured/excel-import/ui/excel-import-history-dialog.vue#L52) 新建本次调用的独立 PageRuntime，[registered-table 102](../src/platform-adapters/data-space/registered-table.ts#L102) 按同一空间内唯一正式表登记取得模型名。头表每次查 20 条，原始条件使用 DataView 的 scopeFilter。只读视图和配置目录的选中、编辑、权限、释放独立。 |
| 按原键核对 | [import-ledger 31](../src/platform-adapters/resources/semi-structured/excel-import/catalog/import-ledger.ts#L32) 仅接收 type 为 excel 且 batch_id 与文件日志键一致的单文件记录。选择器按原范围精确回读，按 log_id 读取本人可见的全部分表记录，再独立重查原行与状态。期间换应用、原行变化、字段遮蔽或读取不全均不交结果。 |
| 解释写入量 | [import-ledger 23](../packages/spark-batch/src/excel-import/import-ledger.ts#L23) 检查批次、文件、状态、分表身份和服务记录的原写入数，拒绝跨批、重复记录、负数和不安全的整数。无可见明细时明确提示。原记录 success 在部分作废后仍可能保留，voided 表示整文件作废。原写入量不作为存量，也不合计可见分页。 |
| 回归与纠正 | [formal-topic-pages.test 163](../tests/runtime/page/structured-config/catalog/formal-topic-pages.test.ts#L201) 覆盖同名两批、整文件作废、无明细、遮蔽、换域、核对期间作废。切换为 22 条 Excel、101 条分表记录后追加同号其他类型。第一次筛选得到 2 条，定位到用户条件可替换 filterExpression，改用常驻范围后只剩 1 条。逐次检查原类型约束，首尾明细与隔离结果符合预期。共用入口同时复验编号分配和流程实例。 |

**合同依据与剩余边界**　参考 SheetDataServiceImpl.java 第 275–305、1663、1704 行及 ImportLedgerWriter.java 第 35–78、182–224 行。迁移脚本 20260919_ImportFileLedger.sql 第 1–8、42–79 行还区分文件日志键与多文件批次键。第 290–305 行在业务事务提交后归档，归档失败仍返回成功。已知业务行的 lingma_sys_task_id 可用于对照文件键，不能还原来源行次。物理表和字段登记不能证明 Excel 目录空间已有可读的两个正式模型。详见[登记和复验条件](../config/pages/semi-structured/excel-import-catalog/README.md#导入批次)。数据空间方须以同一应用本人的真实读取证实两表登记和字段。业务方用同名两批、已作废和受限明细各自重开。导入方还要核工作簿与模板映射版本、原请求定位 logId、源行到目标键及失败分项。没有据此重发、作废、提交导入、查询其他应用或更改服务。

[原 66 项](#appworks-package-lines-1263)保留 40 项本地接通、24 项部分接通、2 项缺交付。03-07-05-02 的 01、02、04 从只能试算或看相邻回执，增加独立查看原批及逐表记录。未计入逐行落库、版本确认或可接续范围。

**第 1286 批验收记录**　主仓 main，本地夹具和生产构建。日志保留在 `artifacts/appworks-implementation-takeover/1286-*.log`。

- 补入口前包函数、页面选择均未实现。首轮改为经实际按钮派发，随后用同号异类复现搜索条件覆盖问题。改用常驻范围后，`pnpm run verify:cross-layer` 的批量包 12 项和目录接收方 81 项均通过。另核公开导入和 Excel 建行等 2 文件 39 项。批量包独立类型检查、页面设计 19 文件 947 项、服务登记 627 条与调用清单 244 条复核均退出 0。
- `pnpm run verify`、`pnpm run verify:dist`、`pnpm run build` 和 `pnpm run test:all` 退出 0。定版根回归 939 文件 20,427 项，用时 2097.71 秒。15 包 210 文件 3,550 项。各组有交集，不累计。ClassModel 正式重生成，说明缺口 0，校验 66 项，发布清单与 1,936 个分片逐字节一致。
- 首次独立内存构建出现入口文件名差异。通过 pnpm exec 在项目环境重新比较，433 个输出与 dist 字节一致。12 个位置覆盖选择器、原键回读、目录、批量包、编号及流程，见 `1286-graph2.log`。保留已有编译选项、动态拆包和页面审查提示。按文件名核 93 份计划、15 个包主责节点、66 项功能、208 处计划源码引用和 216 处台账源码引用。
- 继承上批的[原 27 项逐组说明](#appworks-integration-1285)。本次减少的本地缺口是已有日志缺独立核对入口。后续先依本人可见的原批次核两表和已知业务行，再核原始回执与版本。缺关联时保留未确认，不能取最新一条代替或再次导入。未操作真实业务数据。

**版本交接**　产品提交 `465572b7665244337c4b67b0aeed79200246abdc` 经 git ls-remote 独立回读 origin/main、gitlab/1031、github/master，三个提交一致。[构建指纹](#appworks-build-digests)覆盖 2,377 个文件、45 个入口引用。整包与反例通过。已逐项读回 `artifacts/appworks-implementation-takeover` 下的 `465572b76-release-dist.zip`（7,808,925 字节，SHA-256 `003049f95a6bd0169a34513fa942a9d462c3c986ceced702767c14de580445d0`）及 `465572b76-acceptance-forms.zip`（SHA-256 `c311ca06421be371b452b93ee3fe4a8e0c8e94a8db52a6635dd1a5c6af454f27`）。仅作本地构建和移交，未部署。

<a id="appworks-integration-1285"></a>

**2026-12-22 第 1285 批（1 批，本地已验）。** 用户指定第 1284 批原 27 项，特别复查 9 项补接、11 项判为缺合同与 4 项业务规则。main 改前干净，起点 `ece14feb503c41adcc58a70cc44759760ca7d3ec`，根类型检查退出 0。按 00 和计划树文件名展开，工作令限原节点、公共包、原调用、测试及交接。用原输入与实际返回对照上下游，验证独立重开、错配和迟到，原合同可组合时直接接通。以原行逐项给出可实现范围、验证结果和剩余步骤、完成合并回归为出口。不改服务或生产数据。

**先纠正分母与归因**　上次列出的 11＋4＋1＋2 只覆盖 18 项，漏列的是当批补过步骤但仍未满足整项交付条件的 9 项。按[原计划编号逐项查](#appworks-package-lines-1263)，这 27 项原为 25 项部分接通、2 项缺交付。第 1285 批仅将 03-06-08-02-02 模拟与正式分配转为本地接通。15 包 66 项现为 **40 项本地接通、24 项部分接通、2 项缺交付**。本地接通以代码、调用及正反例为据，未取得新实服证据。

**怎样核对接口**　先查配置、主项目调用及运行状态，再用[服务登记生成器](../tools/lowcode-contracts/generate-ledgers.mjs#L72)回查参考控制器。原扫描器在请求注解后只找 1,800 个字符，长说明遮住了实际方法。改为在下一条路由声明前查找。生成清单由 611 条增至 627 条，原条目全保留。补回的 16 条包括 [GetData](../backend-api-contracts/lowcode-endpoint-ledger.json#L2184)、导航读取、表注册、视图发现及登记、视图读写、JSON 与登录等。调用清单 244 条是静态表达式统计，不能覆盖所有动态地址。服务源码、当前执行域登记和真实授权是三个不同的核对步骤。

| 按原分组回查 | 现有依据与能做的部分 | 下一步可验证的差异 |
| --- | --- | --- |
| 原 11 项中，编号分配 1 项 | [正式分配](../backend-api-contracts/lowcode-endpoint-ledger.json#L1884)本身可能产生新号。参考 CodeServiceImpl.java 124–135、175–184 行按规则和对象查找并写入 Creator、UesCode，platform-schema.sql 413–435 行约束企业内有效分配唯一。可走正式模型只读回查。 | 原命令失联后，Excel 只认原企业应用域、本人、原规则、业务行和唯一可读分配。未决不重领。下一次明确保存只回写原对象。实服另核原空间确有登记与该人的字段读取许可。 |
| 原 11 项中，直达、资源绑定、维度 3 项 | [导航子功能](../backend-api-contracts/lowcode-endpoint-ledger.json#L3764)有本人功能许可。GetData 可按当前执行域读模型。资源与维度设计均有维护入口。 | 分别核跨节点打开方式、逐资源运行宿主和版本、公共与私有维度归属。同名、同键跨域和撤权用例待联合核。 |
| 原 11 项中，人工决定、交付授权、蓝图移交、中断恢复、文件登记 5 项 | [AI 文件资产](../backend-api-contracts/lowcode-endpoint-ledger.json#L1494)、[v1 工具执行记录](../backend-api-contracts/lowcode-endpoint-ledger.json#L1764)、对象保存和发布加载均有依据。主项目的附件上传与需求绑定分别拒绝，建设会话使用旧版 turns。 | 先核正式需求修订与资产引用、逐对象采纳版本与许可、企业启用版本、原会话与原调用的对应。不能把资产处理版本、旧轮次号或表级成功直接传给另一种接收方。两项附件工作共用同一真实样例。 |
| 原 11 项中，正式触发、本人决定 2 项 | [运行流程](../backend-api-contracts/lowcode-endpoint-ledger.json#L5344)会写实例与节点。WorkflowServiceImpl.java 116–149、173–214 行同步返回业务结果。已接已知实例核对。审批有命令及[步骤历史](../backend-api-contracts/lowcode-endpoint-ledger.json#L3664)。 | 执行方核原事件能否取得这个实例键。审批方核并发时最终决定与本人原命令的对应。缺实例键不能找最后一条，待办消失不能证明本人成功。 |
| 原 4 项规则 | Excel 已建行才领号，回写失败保留。参考 PlatformAgentDomainToolService.java 613–633 行有流水与分配占用检查。RemoveFile 操作原文件。流程已有定义、实例和节点记录。 | 仅余具体边界要裁决。编号方核全部引用结清后的退役，文件方核单条解除后其他引用保留，流程方核非空 workflow_key 的首次来源以及停用后的在途任务与历史。后两项不可由单笔运行结果推导。 |
| 原 1 项联合验证 | 表、视图发现登记都有实现。补回扫描遗漏，沿用既有目录与跨页复查。 | 目录方以同库两个关系、跨两页、换源及撤权核版本与可见范围。 |
| 原 2 项缺交付 | [报表导出](../backend-api-contracts/lowcode-endpoint-ledger.json#L3334)按一条业务记录展开明细。ExportController.java 177–196、283–317、651–739 行定位主表及目标路径，返回 state、fileName、filePath。 | 业务方给获准原单据和存储策略，接收方按原任务与不可变版本再开。两次生成同名文件后能否取得第一次内容、撤权是否生效仍待验。 |

**原 9 项还差哪一步**　已有字典归属、试算、ZIP 来源、审批历史与报表目录从原批继承。逐项保留以下验收界线。

| 原编号末段 | 已经取得的依据 | 完整接收还差什么 |
| --- | --- | --- |
| 03-06-07-02 的 02、04 | Excel 选用和保存前均查 AppId。平台表 _Base_DictData 的 val、txt、typeid 与 SysDictData 的 Status 属不同声明。 | 02 核逐值停用后的历史解释。04 核原绑定版本与撤销时点，已开和新开页各查一次。不能借另一张表的状态。 |
| 03-07-05-02 的 01、02、04 | [导入入口](../backend-api-contracts/lowcode-endpoint-ledger.json#L3204)有真实写入。SheetDataServiceImpl.java 115–117、275–305、1663、1704 行表明服务在事务中写业务行与日志，文件归档在提交之后。ImportLedgerWriter.java 45–78 行按 logId 写 Base_ImportData_log 和 Base_ImportData_log_table。原批有状态及分表行数，成功响应只返回“导入成功”。 | 01 核原工作簿、方案及映射版本与批次。02 核原操作到 logId 和源行到目标键。04 核逐行已确认、失败、未知及可接续范围。业务行的 lingma_sys_task_id 能按已知原批追目标，未证明原行对应。目录没有本次 logId，不能靠同名文件或时间匹配，不能用作废命令试查。 |
| 03-07-05-02 的 03 | [核验历史](../backend-api-contracts/lowcode-endpoint-ledger.json#L3234)可重开。InspectionModels.java 98–107 行区分冻结文件、去重原件及展开总数。本批把清单接回结果并交叉检查任务、原件、ZIP 成员和问题页。 | 03 仍须按原报告版本打开对应字节及规则版本。旧清单缺失、数量冲突和外来文件均不证明原件已核。 |
| 03-07-06-02 的 03，03-07-07-02 的 04 | 原实例的可见节点已能核执行键与状态。审批原步骤可核汇合、退回。FlowHistoryService.java 41 行要求发送人或接收人。 | 前者核实际分支、输出与人工办理引用。后者由原申请人和下一办理人各自按同一请求查证。两者不能互相代验。 |
| 03-07-08-02 的 01 | 已从报表头、应用、唯一启用版本追到空间、主表键和关联明细。 | 核实际单据与模板适用条件和参数。目录的 rowid 不能代业务行，范围核对不生成文件。 |

**主项目实际接收**　表登记回读共用原执行域、正式模型和 SPARK Data 视图。按 MetaName 在原空间核唯一登记，以正式 Name 和模型键装配，精确过滤、逐字段复核后释放。未登记、跨域或不可读即保留失败或未决。编号使用原命令的核验分支，流程只读已知实例，均没有新写入口。报表复用正式模型和关系读取。无实服写入、导出、删除、作废、发布或部署。

**第 1285 批验收记录**　主仓 main，原分支与其他工作保留。可复查日志在 `artifacts/appworks-implementation-takeover/1285-*.log`。

- 先复现服务登记遗漏 1 项、PDF 重开 3 项、编号与正式表读取 8 项、流程 5 项、报表 3 项。补正式主键来源和测试响应类型后，模型读取 181 项通过。补测物理 row_id 时首次回读报字段不可读，再核 CrudServiceImpl 的 row_id 到 rowid 投影，修正测试端并断言实际查询字段，未放宽字段守卫。修正首轮静态规则 12 处和新增声明语义 9 处。
- `pnpm run verify:cross-layer` 包内与主项目配对分别为批量 10 / 40、编号 29 / 33、流程 5 / 74、报表 12 / 20，退出均为 0。最终入口、报表、PDF、流程、服务扫描 5 文件 141 项通过。4 包独立类型及 15 包 `pnpm run test:packages:run --maxWorkers=1 --silent=true` 通过，共 210 文件 3,548 项。
- `pnpm run verify`、`pnpm run verify:dist`、`pnpm run test:run --maxWorkers=3 --silent=true` 与 `pnpm run build` 均退出 0。定版根回归 939 文件 20,418 项，2334.61 秒。ClassModel 重新生成后说明缺口 0，验证 66 项。清单及 1,933 个分片逐字节一致。第二次内存构建 432 个输出与磁盘逐字节相同，4,092 个模块中核到 16 处实际消费。保留已有页面薄层审查提示、构建混用静态与动态导入、测试转换选项提示。
- 按文件名复核 93 份计划文件和 15 个主责节点，66 个编号与上批一一对应。10 个节点涉及原 27 项。逐行复核 199 处计划源码引用、207 处台账路径行号，分包计数、各类调用、构建及清单见 `1285-matrixfinal.log`。本次没有清理既有现场或更改参考服务。
- 后续按输入触发。原工作空间可读样本到位，优先验证编号原分配和流程原实例。正式导入先核原请求到批次键的对应，再核业务行。审批、出件与跨域授权分别验收，不能复用本地夹具作为正式证据。

**版本交接**　产品提交 `168b2b63867dd5ead8390d138bc5320dea3ad1a3` 经 git ls-remote 独立回读 origin/main、gitlab/1031、github/master，三个提交一致。[构建指纹](#appworks-build-digests)覆盖 2,373 个文件、45 个入口引用。整包与反例通过。已逐项读回 `artifacts/appworks-implementation-takeover` 下的 `168b2b638-release-dist.zip`（7,802,680 字节，SHA-256 `6bdbdcdd062f15da8b35539e3719c562bc8f3efe2b4bdfaafb376a22718e47b7`）及 `168b2b638-acceptance-forms.zip`（SHA-256 `b640917e6b30fc3194fa91d065479ee89043f0cacfd33d640239ca308c7dc052`）。仅作本地构建和移交，未部署。

<a id="appworks-connections-1284"></a>

**2026-12-22 第 1284 批（用户指定 25 项部分接通、2 项缺交付，1 批，本地已验）。** 从 00 沿文件名展开到 10 份主责叶。固定原 15 包 66 项，对照业务 T-07、10 至 12、14、19、23 至 25、27 至 29、31、33、包源码、服务登记、参考实现和宿主。改动限 27 项的公共包、原入口、场景、测试与交接。以实际可复现的本地缺口有消费与反例、逐项注明余缺和恢复办法、工程验证与证据归档为出口。不派发真实业务写入，不替服务裁决。改前 main 干净，`ec85264ae9559fe493f2a2acb23d828a17d82ec7`，根类型检查退出 0。

**这一批修正了什么**　按[原编号逐项核对](#appworks-package-lines-1263)，25 项部分接通和 2 项缺交付中，9 项涉及可在本地接通的步骤，合并为下列 5 处改动，落在 4 个公共包和原主项目入口。另 18 项中，4 项先缺业务裁决，1 项需联合复验，11 项先缺服务合同，2 项同时缺业务场景和正式交付合同。每项只按下一步所需的首个条件计一次。此前的 39 项本地接通逐项保留，本批没有将局部接通折算成完整交付。

| 原计划编号 | 已有能力和遗漏 | 本次实现与接收结果 | 验收仍需 |
| --- | --- | --- | --- |
| 03-06-07-02 的 02、04 | `_Base_DictType.AppId` 在维护页已使用。Excel 保存只核名称、字段和定义键。同键改归属的反例曾实际进入测试写入。 | `spark-reference-data` 读取可见的正式归属，选择器和映射以原编辑行固定来源，派发前重查。换应用或字段不可见时保留草稿，未决写入仍只查原回执。 | 当前选用可核，服务仍须补逐值停用、跨次历史版本与撤销范围。 |
| 03-07-05-02 的 01、02 | 版式解析已有，明细规则试算接口没有消费端。 | `spark-batch` 选当前节点已启用的导入及双向规则。本人明确选择“上传并试算明细规则”，原工作簿及配置一致才由原只读 DataView 依次请求 `layout/preview` 和 `excel-transform/preview`。仅返回数量和明细序号、规则键。拒绝截断、混表、同序、不符的回执和超过 2,000 条的试算。 | 试算使用解析明细，未模拟正式父键、引用替换及筛选。导入服务须提供正式批次、逐行结果和目标键。 |
| 03-07-05-02 的 03、04 | `inspect/recover` 与 `inspect/result` 有展开来源、执行状态、逐件结论和证据页。此前一旦含 ZIP 就跳过清单。 | `spark-batch` 区分原上传序号、展开成员键和结果序号。按 `sourceFileId` 对应原件，允许不同键的同名成员。按服务返回区分执行失败与核验不通过，标出规则及页码。无来源键显式待核，保留历史读取能力。 | 不从文件名推断版本。冷开未保留原清单时只显示本次可读结果。缺跨实例原件、规则及报告版本证明。 |
| 03-07-06-02 的 03、03-07-07-02 的 04 | 步骤历史可返回主线、并行汇合及退回目标。原接收链只认一条普通连线。 | `spark-approval` 按本人原步骤核主连线、同节点汇合来源数或唯一退回目标。桌面及移动使用同一查询结果。混入其他实例、重复来源、退回无目标、关系不完整或换人均拒绝。 | 技术流程的实际命中与人工任务、申请人原决定及后继接收仍待服务关联。 |
| 03-07-08-02 的 01 | 报表目录只复核了所属应用键值，未独立读取该应用系统。 | `spark-report` 经同一实例的 `Base_AppSystemList` 按原键精确查询，把可读应用名称与键交给“核对出件来源”。同名替换或版本键不适于模板定位时拒绝。 | 应用系统引用不授予业务记录访问权，仍需参数和适用范围。 |

**两项缺交付**　`03-07-08-02-02` 和 `03-07-08-02-03` 共用同一出件链。参考 `ExportController` 以报表键查模板版本和模型，以业务行键查获准主表和子表，要求调用方指定存储类型与路径。目录没有提供原业务行与完整过滤，宿主没有对应的出件与取件入口。按行键及扩展名生成的文件可被覆盖，`state/filePath/fileName` 也缺少原请求到不可变版本的关联。待业务方确定获准来源、过滤和存储位置，报表与文件方提供任务回查和接收资格后，先测跨页内容与丢回执不重发，再由接收人在源数据更新、访问撤销前后独立重开。未拿设计记录试写、未调用真实业务服务。

**本地验收**　日志在 `artifacts/appworks-implementation-takeover/1284-*.log`。以日志末行的实际退出码及收集数核算。未启动命令的 xb2、xd、lint2 三份记录不计。初次字典反例在包和页面分别复现。Excel 页面夹具补等节点选中，报表独立测试补原资源绑定。首次 lint 七处和新声明 DictionaryKeys 的一处说明缺口均已修正。

- 五组 `pnpm run verify:cross-layer` 的包内与主项目通过数依次为字典 5 / 13、Excel 8 / 5、PDF 9 / 29、审批 6 / 107、报表 10 / 20，退出均为 0。Excel 和 PDF 共用批量包测试文件，不累计。另核字段引用、初始化及公共导入 3 文件 46 项通过。
- 四个改动包独立类型检查通过。15 包 `pnpm run test:packages:run --maxWorkers=1 --silent=true` 通过 210 文件、3,543 项。重新生成服务登记的 611 个端点中新增一处既有接口消费，主项目登记 243 → 244。未增加服务端点。
- `pnpm run generate:class-model-surface` 和 `pnpm run verify:dist` 退出 0，含根类型、lint、规则与 ClassModel 验证。分片 1,926，说明缺口 0。已核变更模型及其调用。生产构建 `pnpm run build` 退出 0，独立内存复建 432 个文件字节一致，14 个相关模块均保留执行代码。静态与动态导入重叠的构建提示仍在。

- 首轮根回归 20,399 项中 2 项失败。共享字典场景追加 AppId 影响数据空间原有字典读取。首轮执行跨越修复，新加的投影用例在该进程也未读到 includeApplicationId。已恢复共享场景，改由 Excel 选择器单独请求归属字段，包内重开 5 项通过。数据空间、逻辑视图、导航与 Excel 共 6 文件 207 项定向通过。修正后的候选执行 `pnpm run verify` 与 `pnpm run test:run --maxWorkers=3 --silent=true`，退出均为 0，根回归 938 文件 20,399 项通过，耗时 1516.15 秒。
- 按文件名核 93 份计划与 66 项功能，核对计划和逐项表的源码位置。PDF 接口路径由动作拼接，已按调用动作和动态登记一起核实。未把本地夹具和构建结果计作实服验收。

**版本交接**　产品提交 `bb70eb7d924c263b6dcb75a5b767675afbfbb4ae` 经 git ls-remote 独立回读 origin/main、gitlab/1031、github/master，三个提交一致。[构建指纹](#appworks-build-digests)覆盖 2,366 个文件、44 个入口引用。整包与反例通过。已逐项读回 `artifacts/appworks-implementation-takeover` 下的 `bb70eb7d9-release-dist.zip`（7,787,126 字节，SHA-256 `77e0ebff086d126a1bba5d95416b797fbfb30442c342289f9f13b5b153e80ec5`）及 `bb70eb7d9-acceptance-forms.zip`（SHA-256 `654348996a8eca1aa2a7b28a0977471463774fbeda931db2a64dce0c88a6d0ee`）。仅作本地构建和移交，未部署。

<a id="appworks-delivery-1283"></a>

**2026-12-22 第 1283 批（用户指定缺交付 4 项及部分接通 27 项，1 批，本地已验）。** 沿 00 及文件名顺序在原 15 包 66 项内复核 31 项。对照 T-07、10 至 12、14、19、23 至 25、27 至 29、31、33，改动限公共包、原宿主和场景、相应测试与记录。以原业务输出已有可复验的本地接收路径为本地接通依据，正式服务证据另列。入口不得扩大许可、未确认不得重发，不用预检代写入、可见步骤代决定或可变路径代产物版本。改前 main 干净，提交 `40ee26a5930f5547b824f845b12ac54603f6ae8e`，根类型检查退出 0。

**范围变化**　[按原编号逐项核对](#appworks-package-lines-1263)。第 1280 批的五项修复解决了局部问题，第 1281、1282 批继续沿用当时的外部交付分类。原列同时承担源码接收和实服验收，已具备本地接收路径的条目没有重新计数。本批按每项业务接收方重新核对，单独保留实际环境的取证要求。没有把前几批写好的功能记作本批新开发。

| 原来 | 本地接通 | 部分接通 | 缺交付 | 合计 |
| --- | ---: | ---: | ---: | ---: |
| 本地接通 | 35 | 0 | 0 | 35 |
| 部分接通 | 4 | 23 | 0 | 27 |
| 缺交付 | 0 | 2 | 2 | 4 |
| 当前 | 39 | 25 | 2 | 66 |

沿 93 份平铺计划的文件名及直属编号复核 11 个节点、31 项。原 27 项中有四项改判。工作台能独立接收[同名蓝图候选与人工节点](../tests/app/dev/dev-state-project-planning.test.ts#L60)及[原页面候选](../tests/app/services/page-design-ai-runner.test.ts#L284)。建设人能区分[文件确认、场景失败及原次恢复](../tests/app/services/page-design-inline-delivery.test.ts#L745)。调用方能[隔离同组双节点的错版和缺视图](../tests/runtime/page/runtime/page-runtime-publication-generation.test.ts#L815)。办理人打开[两笔同名任务](../tests/runtime/page/structured-config/workflow/flow-run-page/flow-run-page-runtime.test.ts#L97)，原对象、表单和步骤分别定位，交叉使用步骤键失败。跨工作区材料修订、跨会话失联命令、在服发布与真实待办分别留给对应合同或实服验证。

**原四项缺交付的处理**　复查 611 条参考服务登记、243 处消费登记和实际装配。参考控制器和本地夹具只能证明接口形状及前端路径。没有调用正式服务、上传真实文件或修改业务数据。

| 原编号及接收方 | 现有服务及本地接入 | 缺失事实及恢复验证 |
| --- | --- | --- |
| 03-07-05-02-02 导入人员 | [版式预检](../backend-api-contracts/endpoints.ts#L1013)按 `file`、`layoutJson`、`sheetIndex` 解析。固定与复核不上传。主动预检先核工作簿原件及全部已保存配置，再从原行限定同一工作表。扫描范围可能包含空行，单列网格截断、解析明细和额外提示。 | `SheetDataController` 的 `importExcel`、`importExcelData` 是写入。参考实现的日志与计数不足以对应原始行和实际业务键。导入方须按原批给目标键与分项终态，含已写入后归档失败，重开核对，未决不重发。 |
| 03-07-07-02-04 申请人及后继人 | [步骤历史](../backend-api-contracts/endpoints.ts#L565)由错误的实例参数 `wfId` 改为 `stepId`。查本人发送或接收的原行，核实例、接收人、节点、上一步及唯一普通连线。回退、归并和缺边不作普通交接确认。 | `FlowHistoryService` 只允许该步的发送人或接收人。申请人可能不在其中。审批方须给原申请、并发生效的决定和后继接收的关联，申请人和下一办理人独立重开，不能用历史图代签。 |
| 03-07-08-02-02 出件人员 | [单笔出件](../backend-api-contracts/endpoints.ts#L1003)已登记。目录的“核对出件来源”分别读报表、唯一启用版本和模型，拒绝旧目录或缺模型。 | `ExportController` 按业务 `rowid` 和 `reportid` 取主记录及子表，另需 `savePath` 和 `saveType`。设计目录无原业务行和获准存储位置。业务宿主和引擎须明确完整过滤、出件范围及原任务查询。拿同一授权范围跨页核实际输出，未从目录代调。 |
| 03-07-08-02-03 接收人 | 现有成功响应含 `state`、`filePath`、`fileName`。同一行以行键和格式命名，路径可能复用。 | 缺同一任务对应的不可变产物及接收资格。引擎和文件方须提供原版本、内容依据与访问范围。连续生成两次，分别取回核内容，再核撤权后的已开与新实例。未用模板版本、浏览器缓存或路径代替。 |

**其余 23 项**　逐项边界见原表。直达 1 项，人工决定、授权、移交和中断 4 项，生效绑定 1 项，来源、字典、维度和引用 4 项，编号及文件各 2 项，固定批次、PDF 和恢复 3 项，流程 4 项，提交决定和选择模板各 1 项。字典值停用和旧值解释须核单值有效范围，整字典删除另验。步骤图不能核定技术分支命中，编号未决仍禁止重领。相同外部依赖复用原记录。

**本地验收**　日志在 `artifacts/appworks-implementation-takeover/1283-*.log`。改前、改后根类型检查及三个改动包的独立类型检查均退出 0。

- 三组 `pnpm run verify:cross-layer` 均退出 0。按批量、审批、报表顺序，包内与消费端分别为 7 与 4、6 与 107、9 与 20。覆盖显式重选、失败后手动重试、两端按步骤查证和换人拒绝、模型消失以及启用版本改变。
- 另核候选、原次回执、同组双节点、字典、编号和公共入口，9 文件 466 项通过。扩大回归 36 文件中 30 项首次失败。报表操作新增后旧断言只允许四项，改为逐一核五项及完整视图键。Excel 目标测试漏装只读投影，三套独立装配改用同一夹具。测试运行中切换夹具曾读到旧导出，定版后连同同名任务四文件 181 项通过。不同运行有重叠，未相加。
- `pnpm run generate:lowcode-contracts`、`pnpm run generate:class-model-surface` 及 `pnpm run verify:dist` 通过，含 `verify:rules`、`verify:class-model` 的 5 文件 66 项。新增声明初次 22 处说明缺口，补齐后为 0。改动文件最终 lint 通过。15 包 `pnpm run test:packages:run --maxWorkers=1 --silent=true` 退出 0，210 文件 3,538 项。
- `pnpm run build` 退出 0，独立内存复建 432 文件字节一致，发布清单和 1,925 个分片与生成目录一致。复核 15 包 66 项、计划现状 163 处源码定位和分项表 162 处链接。主项目 1,514 组导入中仅类型 378 组，构建保留 1,088 组，未保留 48 组。构建告警含已有静态和动态导入重叠。已保留验证材料，无新增工作树、临时导出或重复计划。

- 定版根测试 `pnpm run test:run --maxWorkers=3 --silent=true` 一次，938 文件、20,391 项全部通过，用时 1,508.08 秒，退出 0。第 1283 批工作令已执行，25 项部分接通、2 项缺交付仍按各自的接收条件跟踪。

**版本交接**　产品提交 `8943c795d3d7bd40563f5bc11b2b6d930c992591` 已用 git ls-remote 独立回读 origin/main、gitlab/1031、github/master，三个提交一致。[构建指纹](#appworks-build-digests)覆盖 2,365 个文件、44 个入口引用，整包和四个反例通过。已将 `8943c795d-release-dist.zip`（7781630 字节，SHA-256 `e8bf1b821839c4009e89459e5c268f600ac86086e62c3c5b4c358e8607abd18b`）和 `8943c795d-acceptance-forms.zip`（SHA-256 `78f76eac85eb447cddd380bb47769cc66ad6a1350dba07af149ec75b98fc95b1`）留在 `artifacts/appworks-implementation-takeover`，逐项回读路径和内容。提交前 `pnpm run verify` 退出 0。上述版本仅作本地构建和交接，未部署。

<a id="appworks-contracts-1282"></a>

**2026-12-22 第 1282 批（用户指定原表服务待核 10 项、规则待定 4 项，1 批，全仓首轮 4 项失败，修复后受影响两目录通过）。** 从 00 按数字顺序核 T-07、10 至 12、14、23 至 25、27、28、31、33 的 14 个原节点。main 及三远端同为 `f63c45d95a58e634c6609e1ae4b8eaa490ebb0e2`，工作树干净，改前根类型检查退出 0。限本地公共包、原宿主、回归及现行记录。退出要求为核清现有登记与实际使用，按本次资源、原键和动作复验，失效不沿用、未知不重发。外部版本和留存规则分别交接，不扩分母。

从 00 展开 93 个编号文件，按工作内容顺序复核[业务追踪](../docs/architecture/appworks-project-planning/requirements-traceability.md)、[公共包分工](../docs/architecture/appworks-project-planning/platform-capability-projects.md)、15 包 66 项和 133 处调用定位。其中部分接通 27 项、54 处定位，本批只处理用户指定的 14 项。对照 611 条接口登记、改前 241 处消费登记，并沿动态地址、表配置和实际入口补查。重生成后 242 处，新增 1 处来自模板测试对上传次数的断言。登记用于定位能力，不能证明正式部署或写入。下表中 11 项改了相关生产路径，领码模拟补换键反例，另 2 项沿原拒绝和回读核实。5 个公共包有修改。没有新开业务接口、正式租户写入或发布。

| 计划项 | 本批本地工作 | 核到的能力、剩余条件和复验 |
| --- | --- | --- |
| [01-01-03-02-03](plan-tree/01-01-03-02-navigation-entry.md#01-01-03-02-03) 核验直达 | 直达与撤销 | 应用壳检查[已提交的应用投影](../packages/spark-app/src/router/page-runtime-pool.ts#L472)。缺失或根应用不一致时拒绝直达，恢复同一投影也不复用旧实例。[个人菜单](../backend-api-contracts/lowcode-endpoint-ledger.json#L3704)与[子节点权限](../backend-api-contracts/lowcode-endpoint-ledger.json#L3724)不能证明弹窗或嵌入。平台方须按当前人、发起节点、目标引用及打开方式返回结果，撤销后复查旧标签与新实例。 |
| [03-02-03-02-02](plan-tree/03-02-03-02-ai-candidates.md#03-02-03-02-02) 固定人工决定 | 复核已有拦截 | [原策划窗口](../src/views/features/application/application-function-management/ui/blueprint-state/dev-state-ai-workflows.ts#L615)核蓝图修订、会话及原文，[个人原件核对](../src/views/features/application/application-function-management/ui/blueprint-state/dev-state-ai-workflows.ts#L694)可独立登记，项目绑定仍待核。[AI 文件](../backend-api-contracts/lowcode-endpoint-ledger.json#L1494)不证明已归属该需求。策划与文件方须按原需求修订、文件版本和人工决定独立重开，换版后重新确认。与上传登记共用证据。 |
| [03-02-03-02-06](plan-tree/03-02-03-02-ai-candidates.md#03-02-03-02-06) 核交付授权 | 交付范围 | 核[工具许可](../packages/spark-ai/src/agent/tool-loop/tool-call-executor.ts#L175)及[蓝图命令](../src/services/project-planning/project-planning-agent-workflow-binding.ts#L416)后，[交付清单](../src/services/page-design/page-design-inline-delivery.ts#L291)拒绝重复或缺项，[场景保存](../packages/spark-project-model/src/scenario/scenario-definition-save.ts#L80)拒绝重复视图或行键。[批量保存](../backend-api-contracts/lowcode-endpoint-ledger.json#L2154)不证明会话批准覆盖所有对象。各写入方须按当前人、对象、版本及动作逐项核权并回读。 |
| [03-02-03-02-10](plan-tree/03-02-03-02-ai-candidates.md#03-02-03-02-10) 中断后恢复 | 恢复原请求 | [活动请求](../src/services/page-design/page-design-gates.ts#L101)不能被同键覆盖，[原日志核验](../packages/spark-project-model/src/scenario/scenario-definition-save.ts#L102)不让一项匹配掩盖多选。人工采纳记录原工具与目标，重开核本人消息、连续答复和逐节点现值。迟到确认只交给原请求，缺原凭据时保留定位。生成终态单独核对，未决不重发。 |
| [03-04-05-02-01](plan-tree/03-04-05-02-data-execution.md#03-04-05-02-01) 解析生效绑定 | 固定装配登记 | [装配登记](../src/platform-adapters/data-space/assembler.ts#L171)在调用工厂和配置视图之前固定本次投影、文件和命令执行方。变更仅影响下次装配。[模型读取](../backend-api-contracts/lowcode-endpoint-ledger.json#L2144)不证明跨企业生效关系。资源方须按同一应用、不同企业逐资源提供宿主、执行范围及版本，切域后重开对照。 |
| [03-06-07-02-02](plan-tree/03-06-07-02-resource-references.md#03-06-07-02-02) 维护字典值 | 核对保存动作 | [字典保存](../packages/spark-reference-data/src/dictionary/workspace.ts#L470)调用[数据包](../packages/spark-data/src/dataset/dataset-save-journal-support.ts#L157)核选中行与新增、修改、删除分项，等量删除不能确认改名。[删除字典](../backend-api-contracts/lowcode-endpoint-ledger.json#L2264)未证明依赖已查全。字典方须回读历史解释、全量引用和停用结果，再开放整组移除。 |
| [03-06-07-02-03](plan-tree/03-06-07-02-resource-references.md#03-06-07-02-03) 提供分类维度 | 复查来源 | [来源选择](../src/platform-adapters/resources/structured-config/dimension-source/binding-editor.ts#L543)按原模型键、可读字段和空间复查候选，等绑定时同键刷新也不能沿用。已有[应用、节点及绑定版本](../src/platform-adapters/resources/structured-config/dimension-source/binding-editor.ts#L425)约束。绑定版本无法代替维度版本。维度方须返回公共或私有归属、有效期和原版，验证同名、跨应用、历史重开。 |
| [03-06-08-02-02](plan-tree/03-06-08-02-number-allocation.md#03-06-08-02-02) 模拟与正式分配 | 补模拟反例 | [预览](../src/platform-adapters/api/platform/resources/structured-config/data-code/example-client.ts#L37)只更新示例草稿，换键迟到拒绝。[正式领码](../backend-api-contracts/lowcode-endpoint-ledger.json#L1884)已有资源适配，[原请求查询](../src/platform-adapters/api/platform/resources/structured-config/data-code/assignment-resource.ts#L96)明确拒绝。编号方须按原次返回已发、未发或未决，核首次回执丢失后只查原单，不再领号。未开正式自动领号。 |
| [03-06-08-02-03](plan-tree/03-06-08-02-number-allocation.md#03-06-08-02-03) 关联与退役 | 核设计保存与移除 | [编码设计保存](../src/platform-adapters/resources/structured-config/data-code/design-ops.ts#L38)按原动作数核分项，[移除确认](../src/platform-adapters/resources/structured-config/data-code/design-ops.ts#L251)固定原键并拒绝重复。[已存引用](../src/platform-adapters/resources/structured-config/data-code/reference-ops.ts#L147)不证明在途分配已清。编号与对象方须共同决定对象失败后的保留、补偿及退役条件，用建行成功和失败两笔复核，不自动释放。 |
| [03-06-09-02-02](plan-tree/03-06-09-02-file-reference.md#03-06-09-02-02) 上传与登记 | 失效旧确认 | [文件包](../packages/spark-files/src/upload-attempt.ts#L58)在复核期间或失败后停止提供旧确认，仅保留原次核验能力。[上传](../backend-api-contracts/lowcode-endpoint-ledger.json#L3374)与[下载](../backend-api-contracts/lowcode-endpoint-ledger.json#L2864)不能证明登记已落库。文件与策划方须按原上传查证、固定文件版本及需求修订，丢失回执时验证无重传。 |
| [03-06-09-02-03](plan-tree/03-06-09-02-file-reference.md#03-06-09-02-03) 关联与解除 | 统一释放核验 | [发布与未发布释放](../src/platform-adapters/api/platform/resources/semi-structured/excel-import/template-upload-resource.ts#L104)共用原命令、唯一只读行、私有回执和同步证明复查。只释放本次持有的原件。[物理删除](../backend-api-contracts/lowcode-endpoint-ledger.json#L3294)不能承担解除引用。文件与业务方须确定其他引用可见范围、留存及回收条件，以两对象共用一版复核。 |
| [03-07-05-02-01](plan-tree/03-07-05-02-batch-results.md#03-07-05-02-01) 固定批次 | 恢复原模板 | [模板恢复](../src/platform-adapters/resources/semi-structured/excel-import/catalog/template.ts#L62)保留原命令定位供字节复核，保存与释放仍须复核成功。测试覆盖路径写入前后失败、仅保留和不重传。[导入数据](../backend-api-contracts/lowcode-endpoint-ledger.json#L3184)与设计预览未证实正式批次。导入方须固定模板字节版本、规则版本、输入行与结果，独立重开核对。 |
| [03-07-06-02-01](plan-tree/03-07-06-02-process-instance.md#03-07-06-02-01) 定义流程 | 核对派生结果 | [工作流定义](../src/platform-adapters/resources/structured-config/workflow-definition/save-receipt.ts#L78)按原视图核参数与派生输出，重复分项不能确认两个目标。[试跑](../backend-api-contracts/lowcode-endpoint-ledger.json#L5364)不证明正式建行。[新建入口](../src/views/features/data-platform/structured-config/workflow-definition/ui/workflow-definition-page.vue#L123)仍受限。流程与编号方须定建行、领号、回写次序及失败处理，沿用编号关联同次裁决。 |
| [03-07-06-02-04](plan-tree/03-07-06-02-process-instance.md#03-07-06-02-04) 结束和退役 | 复核已有边界 | [步骤删除](../src/platform-adapters/resources/structured-config/workflow-definition/node-removal.ts#L197)会复核原依赖，[监控入口](../src/views/features/system/flow-monitor/ui/flow-monitor-page.vue#L45)按原行打开实例。[历史](../backend-api-contracts/lowcode-endpoint-ledger.json#L3634)、撤回和 AI 工作流删除均不能证明业务定义可退役。流程方须定在途处理、依赖阻断和历史保留，并用旧实例与新入口分别重开。 |

**验证与差异**

- 改前 6 个交付、装配、场景及原件反例未通过，修改后 5 文件 254 项通过。收紧原件确认后有 5 个 Excel 恢复用例失败，改用原定位重新核验，2 文件 47 项通过。字典、编码及流程 4 个反例先失败，补公共核对及调用后连同导入检查 5 文件 175 项通过。维度切域、同键刷新 2 个反例先失败，修后 2 文件 79 项通过。导航 3 个反例先失败，修后 3 文件 150 项通过。模拟换键原已有保护，保留测试。
- 六组 `pnpm run verify:cross-layer` 分别退出 0。应用壳输入 6 项对发布页 59 项，数据包 5 项对工作流参数 33 项，文件包分别 6 项对 Excel 模板 32 项、6 项对 PDF 执行 27 项，参考数据 5 项对字典工作区 116 项，项目模型 11 项对场景定义 84 项。数据包首轮夹具无原查询却调用丢弃，改为换选和追加，未放开丢弃约束。默认配对另有 4 项对 19 项。五包类型检查及 `pnpm run test:packages:run --maxWorkers=1 --silent=true` 均退出 0，独立收集 15 包 210 文件 3,536 项。
- 清理 6 处 lint 问题，补齐 SaveSelection 声明说明，按正式脚本刷新测试消费登记，未改接口及门禁基线。`pnpm run generate:class-model-surface` 复跑后缺口 0。核 17 份相关分片、清单及数据包两个导出。`pnpm run verify:dist` 最终退出 0，含根类型、lint、规则及 ClassModel 5 文件 66 项。仍有 DataViewFilter 与 ScenarioViewConfig 两处工厂警告及原 94 处页面序列化待审。
- `pnpm run build` 退出 0，保留构建分块与混合导入提示。修复后内存复建出现入口文件名变化。另在同进程复建三次，每次 432 个输出。第一次全部与磁盘逐字节一致，后两次应用块中至少 FieldCheckbox 的 modelValue 和 value 从布尔声明变为空对象，关联文件名与页面指纹随之变化。磁盘入口 index-ihFPmpdQ.js，应用块 spark-app-BWGHXzxh.js，核 FieldCheckbox、FieldCheckTag、FieldSwitch、FieldTreeSelect 的布尔类型与源声明一致。保留磁盘版本，未覆盖。稳定复建未通过，交组件与构建方核 Vue 泛型属性编译，同进程和冷启动均需复核。组件编译不属于本次 14 项，模型清单与 1,920 份分片逐字节相同。核 7 条提示已进入构建。按第 1258 批口径，主项目非测试源码与包引用合计 1,509 组，仅类型 376 组，610 个文件的 1,085 组值引用进入主线程产物，34 个文件的 48 组未保留。编码设计、工作流定义对数据包分别从仅类型改为实际调用。
- 根 `pnpm run test:run --maxWorkers=3 --silent=true` 按阶段只跑一次，938 文件，20,381 项通过、4 项失败，退出 1。判定为两处意外回归。分类、顺序号、编码定义的派发前撤回须提示未提交，已按有效零回执与错项分别处理。[PDF 原件](../src/platform-adapters/resources/semi-structured/pdf-inspect/upload-resource.ts#L75)失效后须保留原次只读恢复，[任务派发](../src/platform-adapters/resources/semi-structured/pdf-inspect/init-resource.ts#L67)仍要求重新核定字节。修后 25 文件 332 项通过，另加总数非零但缺分项的反例，复现并修正后两目录 25 文件 333 项全部通过。未重跑整仓，包测试及定向数与根测试不累加。各阶段退出记录在 `artifacts/appworks-implementation-takeover/1282-*.log`。
- 15 包 66 项保留本地接通 35、部分接通 27、缺交付 4。以上仅为本地实现和夹具，未取真实账户、部署或授权证据。按上表各责任方提供原次可核的合同、样本或规则后再分别重开。没有新增项目目录、工作树或历史副本，保留定向日志和构建校验材料。

**版本交接**　产品提交 `af41be4dbdfc8f3ca13f4aa23968638b96bd2969` 已用 git ls-remote 独立回读 origin/main、gitlab/1031、github/master，三个提交一致。[构建指纹](#appworks-build-digests)覆盖 2,360 个文件、44 个入口引用，整包和四个反例通过。已将 `af41be4db-release-dist.zip`（7769432 字节，SHA-256 `c49ef53aef33ded06668db0993cb379d4ee9f590e713bb1c8b2b7425caa9517f`）和 `af41be4db-acceptance-forms.zip`（SHA-256 `ff889a77143e1ca5d6af7d08b577493f954f751110925245adf4b7a9647ce566`）留在 `artifacts/appworks-implementation-takeover`，逐项回读路径和内容。仅此磁盘版本已核对，复建差异见上，未部署。

<a id="appworks-joins-1281"></a>

**2026-12-22 第 1281 批（工作包 02、12、15、16、20，I-02、I-03、I-06、I-07，1 批，全仓首次 28 项失败，受影响文件串行与并行复验通过）。** 本次用户指定[逐项表](#appworks-package-lines-1263)中 6 项跨端衔接及 2 项联合验证。原 main 干净，三远端均为 `faa817649ec44d2e842925b3d2c33cc43424a18e`，改前根类型检查退出 0。按文件名从 03-02 到 03-07 逐项核需求、现有接口、包、宿主和接收证据。限原入口及其公共包、测试和计划记录。退出条件为按原来源逐件核对、未决不重发、各项分别说明本地证据与未证合同。不得从版本名称、同一库、关联后继或模板预览推断授权或正式接收。

- **核对口径**　从 00 开始顺排 93 个计划文件，核对 15 个包的 66 项功能名、节点、133 处原调用及 27 个部分接通项的 54 处原定位。八项沿原编号更新，不加分母。逐一对照[需求追踪](../docs/architecture/appworks-project-planning/requirements-traceability.md)、611 条服务登记和 241 处宿主消费登记。7 项补生产调用，1 项在已有运行池补联合反例。均为本地源码、装配和夹具，无正式租户写入或发布。
- **03-02-03-02-03、07、08**　T-11、T-12、T-14、T-23。[页面决定](../src/views/features/application/application-function-management/ui/blueprint-state/dev-state-ai-workflows.ts#L451)只携带已校验的本次蓝图摘要，[发布对照](../tests/app/dev/dev-state-page-file-closed-loop.batch.test.ts#L763)核原请求、候选和未泄露附件路径。[工作文件](../src/views/features/application/application-function-management/ui/blueprint-state/dev-state-workspace-runtime.ts#L196)复用 DataSet.saveRecord 检查原键、动作及单件数量，[错项回执](../tests/app/dev/dev-state-page-file-closed-loop.test.ts#L611)不能覆盖后来的草稿。已有[文本读取](../backend-api-contracts/lowcode-endpoint-ledger.json#L2844)和[文件上传](../backend-api-contracts/lowcode-endpoint-ledger.json#L3374)。跨会话由策划与发布方提供需求修订、分项提交及整组采纳和启用回执，按原提交查未知项、不重发，再从新实例独立核同一发布组。
- **03-03-03-02-02**　T-14、T-19。[双节点共用发布组](../tests/runtime/page/runtime/page-runtime-publication-generation.test.ts#L815)先读第一节点，第二节点文件与清单不符在场景加载前拒绝，缺命名视图时释放本次失败空间。纠正后独立打开，撤下入口后迟到响应不覆盖原行。发布方须用真实发布组与获准双入口复验同组切换和独立重开。
- **03-06-07-02-01、04**　T-07、T-25。[原关联视图](../config/pages/shared/business-table-selector/pagedata.json#L9)已投影 rowid、sysid、conid、conName。[参考数据包](../packages/spark-reference-data/src/physical-source.ts#L238)保存本次读到的原库关系集合，[旧引用再选](../src/platform-adapters/resources/semi-structured/excel-import/field-reference.ts#L184)及[保存前](../src/platform-adapters/resources/semi-structured/excel-import/mapping-references.ts#L70)独立复查，拒绝用同名新关系承接。未指定应用时允许仍可见的另一条原关系。重开仅依当前获准的目录重新解析。目录服务需给跨页版本、撤销范围与生效依据，撤销后分别以已开、新开实例核实际访问并保留历史说明。
- **03-07-06-02-03**　T-28。[工作流试跑](../backend-api-contracts/lowcode-endpoint-ledger.json#L5364)、[审批提交](../backend-api-contracts/lowcode-endpoint-ledger.json#L3594)和[步骤历史](../backend-api-contracts/lowcode-endpoint-ledger.json#L3634)是分立入口。[审批包](../packages/spark-approval/src/input/branches.ts#L45)按原选中分支归集[本人获准的关联后继](../src/platform-adapters/resources/system/workflow/manage/flow-run-page/query/handling-readback.ts#L130)，显示缺项和额外节点。[原命令核对](../tests/runtime/page/structured-config/workflow/flow-run-page/flow-run-page-mount.test.ts#L985)失败仅重读，条数不作接收人数。待执行方提供实际命中、人工任务键和原决定映射，由后继人独立查同一任务。
- **03-07-08-02-01**　T-29。[报表包](../packages/spark-report/src/version-scope.ts#L30)统一[历史选择](../src/views/features/integration/report/ui/report-version-dialog.vue#L85)及[模型绑定](../src/views/features/integration/report/ui/report-model-dialog.vue#L90)的目录核验，[冲突状态](../tests/runtime/application/report/report-management-page.multi-record-failure.test.ts#L1022)不展示、恢复不写入。登记有[报表导出](../backend-api-contracts/lowcode-endpoint-ledger.json#L3304)，未在消费登记找到该导出的正式调用。引擎方需明确模板版本、适用范围、完整过滤参数、原任务和产物键，由获准使用人重开取件。

- **反例与修正**　改前 5 个文件定向筛选 23 项，11 项失败。蓝图来源失效用例去掉无关场景变化后单独仍失败。修复后，页面设计、批量文件和运行池 3 文件 204 项，Excel 选择器及引用 2 文件 43 项，审批、报表及公共入口 3 文件 197 项通过。收紧双节点断言后单测通过。报表测试夹具补资源身份，并把状态异常放在查询输入，避免只命中原行被篡改的保护。历史版本 7 个反例重验通过。
- **跨层验收**　三个变更包类型检查通过。三次配对按包测试及实际主项目消费文件执行 `pnpm run verify:cross-layer`。参考数据 physical-source 4/4 对 Excel 引用 30/30，审批 approval 5/5 对办理页 107/107，报表 report 9/9 对多记录和回读恢复 84/84，均退出 0。报表首次包测试 8/9，以上为纠正夹具后结果。默认保存日志 4/4 对报表创建恢复 19/19 也通过。
- **构建检查**　初次 lint 有 6 处格式问题，ClassModel 缺 HandlingTarget 声明说明。修正源文件后 `pnpm run generate:class-model-surface` 生成 1,920 份声明，语义缺口 0。核物理来源及办理目标分片、独立函数包导出和导入测试。根 `pnpm run typecheck`、`pnpm run verify:dist` 和 `pnpm run build` 均退出 0。包括 lint、架构、页面、正式服务登记及 ClassModel 5 文件 66 项。保留 DataViewFilter、ScenarioViewConfig 两项工厂警告、94 处页面待审及构建分块和混合导入提示。办理输入原有两处序列化用于提交签名复核，未新增编辑基线。
- **主项目调用**　核生产构建与同配置内存输出，432 个文件相同。清单和全部 1,920 份分片与生成目录逐字节相同。按第 1258 批口径复算 Git 主项目非测试源码与包关系 1,509 组，仅类型 378 组，609 个引用文件的 1,083 组值引用在主线程有非空输出，其余 34 个文件的 48 组未保留。审批包实际值引用文件从 8 增至 9。核产物中蓝图来源、工作文件、已存引用、分支差异、版本冲突五处提示。构建证明代码进入产物，业务结果仍依接收端验收。
- **包回归**　`pnpm run test:packages:run --maxWorkers=1 --silent=true` 独立执行 15 包 210 文件 3,532 项，退出 0。参考数据 12、审批 5、报表 9。与根测试重复收集的用例不累加。日志在 `artifacts/appworks-implementation-takeover/1281-*.log`。

- **合并回归**　定版生产代码运行一次 `pnpm run test:run --maxWorkers=3 --silent=true`。938 文件中 936 通过、2 失败。20,367 项中 20,339 通过、28 失败，退出 1。报表创建人用例的启用版本未给 State，[场景](../config/pages/integration/report-management/pagedata.json)原本查询该字段。只在[测试记录](../tests/runtime/application/report/report-creator-lookup.test.ts#L33)补启用状态，保留对缺失和无效状态的拒绝。另 27 项均在人事主档仍显示读取时超出等待期，数据空间入口文件通过但有进程退出超时提示。人事和数据空间代码、断言与时限均未改。
- **分文件复验**　上述三文件按 `--maxWorkers=1` 和 `--maxWorkers=3` 各重跑一次，均 3 文件 133/133 通过、退出 0。人事等待失败和进程退出超时未复现，根因未确定。补齐夹具后 `pnpm run verify` 退出 0。未重跑全仓，不把复验折算成全仓通过。保留 `1281-root.log`、`1281-recheck.log`、`1281-recheck-parallel.log` 及定向验收日志。
- **范围交接**　沿原 66 项保留本地接通 35、部分接通 27、缺交付 4。8 项的本地改动和联验已交接，尚不能签为正式接收。本次未改外部服务、未新增部署和业务数据证据，未改既有治理前提。主仓原位交付，未新增工作树、独立计划或重复来源，保留本次日志与构建，未执行历史删除。

**版本交接**　产品提交 `f139c512de343c25f0f6416022eef98ac42ac72b` 已用 git ls-remote 独立回读 origin/main、gitlab/1031、github/master，三个提交一致。[构建指纹](#appworks-build-digests)覆盖 2,360 个文件、44 个入口引用，整包和四个反例通过。已将 `f139c512d-release-dist.zip`（7767912 字节，SHA-256 `c403886e2b26057aeecc69d2a6ae030ab0b13456b5205864548c7a79491e40e6`）和 `f139c512d-acceptance-forms.zip`（SHA-256 `27b77d5a090f3e7557035953ae509a5bb29ceaedea119d653ceb50e41adb153d`）留在 `artifacts/appworks-implementation-takeover`，逐项回读路径和内容。这是本地构建，未部署。

<a id="appworks-partial-1280"></a>

**2026-12-22 第 1280 批（I-03、I-06、I-07，工作包 10、13、16，P15、P16、P17，1 批，本地定向与分文件复验通过，全量并行有 3 项失败）。** 用户要求按文件名复核[原表](#appworks-package-lines-1263)中的 27 项，逐项分开公共包、主项目、正式合同与验收。原 main 工作树干净，三远端同为 `db5ed22ab47aa73f7ad068b59d5f0f6cbf6354f7`，改前根类型检查退出 0。依 T-27、T-28，接续第 1272 批 PDF 原请求与原办理工作区。按 W-18 限批量包、流程包、审批包、原调用者及测试面板、相关用例和原计划记录。原图和服务回执均有键，主项目只显示总体状态，无法逐项定位。先验反例，再核包与实际消费者和合并回归。只对原命令已有输入与结果作判断，不扩展接口，不操作实服。

- **复核范围**　按[需求追踪](../docs/architecture/appworks-project-planning/requirements-traceability.md)对 11 份节点的 27 项逐项查正式输入、包出口、主项目调用和接收结果。上次按在办工作令统计，漏掉了已拿到的文件清单、图和本人选择可以支持的核对。原表已按处理方向逐行标记，5 项有本地修复、2 项联合验证、6 项跨端衔接、10 项服务待核、4 项规则待定。步骤输出的改进不能代签人员交接或定义退役。保持 15 包 66 项，35 项本地接通、27 项部分接通、4 项缺交付。
- **正式合同**　对照[服务入口](../backend-api-contracts/lowcode-endpoint-ledger.json#L1)的 611 条映射和[前端消费](../backend-api-contracts/appworks-consumer-ledger.json#L1)的 241 条记录。映射仅证明登记，消费清单也不覆盖全部动态调用。以下均未向真实服务发请求。
  - [领码与预览](../backend-api-contracts/lowcode-endpoint-ledger.json#L1884)分别存在。[适配器](../src/platform-adapters/api/platform/resources/structured-config/data-code/assignment-resource.ts#L96)拒绝用再次领码查原次。流程新建和编号关联共同等待建行、领码、回写及失败补偿规则。
  - [Excel 测试结果](../backend-api-contracts/lowcode-endpoint-ledger.json#L2974)不能证明正式批次逐行写入。[PDF 历史和恢复](../backend-api-contracts/lowcode-endpoint-ledger.json#L3204)能提供本地核对所用任务字段，未确定跨实例原件和规则版本。[报表导出](../backend-api-contracts/lowcode-endpoint-ledger.json#L3304)已登记，未据此确定模板、过滤、输出及原次回查合同。
  - [整流试跑](../backend-api-contracts/lowcode-endpoint-ledger.json#L5364)、[审批提交](../backend-api-contracts/lowcode-endpoint-ledger.json#L3594)与[步骤历史](../backend-api-contracts/lowcode-endpoint-ledger.json#L3634)各有入口。仍缺正式事件到人工任务的共同键及本人命令的并发裁决。待服务方提供原键和条件提交语义后，由原申请人和后继人分别重开核定。
- **原件与规则**　[批量包](../packages/spark-batch/src/pdf-inspect/task-identity.ts#L45)按原请求记首次明确规则键。历史和恢复冲突时不改已记结果，普通文件总数与原清单不合即拒绝。按上传顺序展示待核清单，补齐后[配置页](../tests/runtime/page/semi-structured/pdf-inspect/pdf-inspect-formal-editor.test.ts#L288)清除提示。未持有原清单和 ZIP 展开成员不套用普通文件规则。
- **技术工作流**　[流程包](../packages/spark-process/src/workflow-receipts.ts#L53)按本次返回键从起点检查连通性。允许乱序和汇合，失败与覆盖分开。[资源适配器](../src/platform-adapters/resources/structured-config/workflow-definition/execution/workflow-execution-resource.ts#L152)仍核工作流、节点、计数与回执行，原命令承载差异。[面板](../src/views/features/data-platform/structured-config/workflow-definition/design/ui/workflow-execution-panel.vue#L33)仅在本次结果、完整性和明细均可见时展示，重开不重发。条件路径即使连通也不确认实际命中。
- **本人办理**　[审批包](../packages/spark-approval/src/input/branches.ts#L19)按原分支集合生成确认信息与命令。服务只接收一个返回标志，所选分支不一致时拒绝派发。[办理工作区](../src/platform-adapters/resources/system/workflow/manage/flow-run-page/input/approval-input-workspace.ts#L167)保留人员核验和确认后复核。多个强退目标由本人明确选择，单目标行为不变。[反例](../tests/runtime/page/structured-config/workflow/flow-run-page/business/approval-input-workspace.test.ts#L69)覆盖改选、异常键和未选分支残留。
- **复现与纠正**　PDF 与审批改前 7 项失败，修复后烟测 5 文件 46 项、相关回归 34 文件 619 项通过。流程改前 7 项失败。面板用例先把条件节点误当必经节点，按原图改为只报下游路径断开，数量差异按实际返回的 N1 核对。[必经节点缺失和条件路径](../tests/runtime/page/structured-config/workflow/workflow-design.graph-and-execution.test.ts#L610)均已复验。
- **跨层验收**　三个包类型检查、变更范围 lint 及三次 `pnpm run verify:cross-layer` 均退出 0。批量包 batch 6/6 对 PDF 执行资源 27/27，流程包 workflow-graph 4/4 对设计与试跑面板 55/55，审批包 approval 4/4 对本人办理工作区 3/3。均使用本地装配与夹具，不合计重复用例。

- **构建核对**　`pnpm run generate:class-model-surface` 生成 1,920 份声明，语义缺口 0。核分支、回执和原任务三个分片以及产物清单，全量分片与生成目录逐字节一致。`pnpm run verify:dist` 退出 0，含 15 包构建、根类型、lint 和规则，ClassModel 5 文件 66 项通过。保留模型规范 2 项警告及页面 94 项待审。`pnpm run build` 退出 0，有大分块与混合导入提示。首次内存构建未指定生产环境，入口不一致，弃用该轮。明确生产环境后 432 个输出与构建逐字节一致。
- **主项目使用**　依第 1258 批口径，扫描受 Git 管理的非测试源文件，含声明内类型导入。1,508 组文件与包关系中，378 组仅类型，1,082 组含值且引用方进入产物，涉及 608 个文件。其余 48 组涉及 34 个未保留的文件。主项目引用流程包从 7 个文件增至 8 个，新增试跑执行适配器。已在产物中核对审批选择、试跑节点差异和 PDF 逐件提示。
- **包回归**　`pnpm run test:packages:run --maxWorkers=1 --silent=true` 独立执行 15 包 210 文件 3,529 项，退出 0。批量包 11 项、流程包 10 项、审批包 4 项。见 `artifacts/appworks-implementation-takeover/1280-packages.log`。根回归也收集包用例，不能相加。

- **合并回归与限制**　`pnpm run test:run --maxWorkers=4 --silent=true` 在定版候选只执行一次，935 文件通过、3 文件失败，20,352 项通过、3 项失败，退出 1。数据空间设计页的类型与树配置、工作流的计算字段弹窗均超过 15 秒。接口输出页在等待期内未见公共参数不可读提示。未改代码、断言和时限，三个用例单独复验 3/3，三份完整文件按 `--maxWorkers=1` 复验 213/213，均退出 0。未复现功能丢失，未确定并行失败根因，不能把全量标为通过。日志分别为 `artifacts/appworks-implementation-takeover` 下的 `1280-root.log`、`1280-recheck.log`、`1280-recheck-files.log`。
- **交接**　按 93 个文件的数字顺序核表内 66 个节点与名称，27 项保留原列 54 处调用定位并补包与测试证据。已确认的三个本地改动不授权正式出件、发号、退役或重复提交。未向正式系统写入。没有新增工作树、历史计划副本或清理对象。保留变更、测试日志、构建及其核验所需产物。

**版本交接**　产品提交 `ffa122d08dc31b3aac1cbf440496511a4a5558dc` 已用 git ls-remote 独立回读 origin/main、gitlab/1031、github/master，三个提交一致。[构建指纹](#appworks-build-digests)覆盖 2,360 个文件、44 个入口引用，整包和四个反例通过。已将 `ffa122d08-release-dist.zip`（7766060 字节，SHA-256 `bfda1eca267dc314f2fb1f5a7793de5939d3d9e0a1426586b2849767028dcee9`）和 `ffa122d08-acceptance-forms.zip`（SHA-256 `3c3241dfb2ce31d51a463da1970d87ab1ecda1e79de472ed69a55f4a619adab5`）留在 `artifacts/appworks-implementation-takeover`，逐项回读路径和内容。这是本地构建，未部署。

<a id="appworks-physical-sources-1279"></a>

**2026-12-22 第 1279 批（I-02、I-03、I-07，工作包 12，P12、G-21，1 批，本地已验）。** main 原工作树干净，三个正式分支一致为 `e67ecb811d2bdaa65a7ef5ff83c31716b0f2032b`。改前根类型检查退出 0。按 [03-06-07-02-01、04](plan-tree/03-06-07-02-resource-references.md#03-06-07-02-01)、[03-07-01-01](plan-tree/03-07-01-import-inspection.md#03-07-01-01)核 G-21。第 1277 批核已保存模板声明和工作簿，第 1278 批核字典。原换表已核旧映射和关联，不覆盖确认之后新表字段变化。限参考数据包、Excel 换表和物理引用原消费者、测试及对应节点。退出要求为原目录、原键和所用字段变化后首写前停止，未提交草稿可取消或恢复，未决只核原批次。无正式版本时不声称跨查询事务一致。

- **差异与复现**　原选择器通过正式视图暂存目标。[整表用例](../tests/runtime/page/semi-structured/excel-import/excel-import-formal-editor.targets-and-nodes.test.ts#L68)中，确认后将 int 改为 bigint，两者同属 Excel 数值，原配置和字段均被写入。[字段引用](../tests/runtime/page/semi-structured/excel-import/excel-import-formal-editor.reference-selector.test.ts#L175)确认后改变文本列标题，原字段仍写入。改前两项均失败。原工作簿与字典成果沿用。
- **公共包**　[选定来源](../packages/spark-reference-data/src/physical-source.ts#L206)核级联条件、原键和可见列，沿用已登记数据库过滤，不要求表模型输出 dbid。[表与视图路径](../packages/spark-reference-data/src/physical-source.ts#L226)统一判别物理名、主键别名及表优先。通过原 DataTable 的独立 DataView 重查，拒绝失效、隐藏必需列、身份不一致、重名或读取不全。只读目录，释放查询视图，不动原选择，不读取业务行。
- **两条实际路径**　[换表命令](../src/platform-adapters/resources/semi-structured/excel-import/configuration-edit.ts#L191)核旧映射与规则后再核[整表](../packages/spark-reference-data/src/physical-source.ts#L269)，按原键逐列核名称、标题和换算前的类型，不按结果次序配对。[引用选择器](../src/platform-adapters/resources/semi-structured/excel-import/field-reference.ts#L132)将点选的未持久化身份与原编辑行关联，[模型首写前](../src/platform-adapters/resources/semi-structured/excel-import/mapping-references.ts#L50)只对本次变更的映射复查[两个输出](../packages/spark-reference-data/src/physical-source.ts#L248)。旧引用不猜测应用关系。清空、删除和普通编辑不要求重新选源。原字典规则与物理规则同属一个映射模型，原文件见产品提交 `9cc2e7a03ffbe1ab458d36d20f75cbf785223f27` 的 src/platform-adapters/resources/semi-structured/excel-import/dictionary-references.ts。
- **恢复**　[原关系变化](../tests/runtime/page/semi-structured/excel-import/excel-import-target.test.ts#L140)拒绝派发，取消换表后保留原工作表名称草稿。改回正式原列后只保存本次映射。[回执未知](../tests/runtime/page/semi-structured/excel-import/excel-import-target.test.ts#L120)仍核原批次，目录已变化也不重新提交。整表换列和单列引用都有同名换键反例。
- **纠偏**　早期单测目录缺可过滤的 dbid，按正式配置补查询条件列。首轮选择器与公共入口 43 项通过、1 项失败，原因是强制独立装配的原命令提供页面。改为复查选择时已有的来源解析器，注入页面的运行路径同时核原 PageRuntime。保留原断言，复查 5 文件 87 项通过。另验[来源释放与已存引用](../tests/runtime/page/semi-structured/excel-import/excel-import-field-reference.test.ts#L40)、取消及未知四项通过。

- **定向与跨层**　参考数据包 typecheck 与 test:run 通过，3 文件 11 项。根类型、15 个变更文件的 ESLint 及文件规模检查通过。两组 `pnpm run verify:cross-layer` 均退出 0，包内[物理来源](../packages/spark-reference-data/src/tests/physical-source.test.ts#L56) 3/3 分别对原换表设计器 20/20 和字段引用选择器 13/13。均为本地装配与测试服务。
- **工程验收**　`pnpm run generate:class-model-surface` 生成 1,918 份声明，语义缺口 0。核原清单及分片，PhysicalSource 四个方法均有说明，原字典规则模块已由映射规则模块承接。`pnpm run verify:dist` 退出 0，覆盖包构建、类型、lint 和规则，ClassModel 5 文件 66 项。模型规范 2 项警告，页面待审 94 项。`pnpm run build` 退出 0，保留大分块与混合导入提示。生产构建与独立内存构建 432 项逐字节一致。打包后的 ESM 入口可直接取得四个方法和原字典核验。
- **构建与调用**　主项目共 1,507 组文件与包的直接引用，其中 378 组仅类型，1,081 组含值且所在文件进入构建，涉及 608 份主项目源码。另 48 组未保留，涉及 34 份文件。参考数据包从 7 处增至 9 处构建保留值引用。核换表、映射保存及原引用恢复实际使用同一包。清单和全部分片与生成目录一致。
- **合并验收**　`pnpm run test:run --maxWorkers=3 --silent=true` 根 938 文件 20,348 项通过，退出 0，见 artifacts/appworks-implementation-takeover/1279-root.log。`pnpm run test:packages:run --maxWorkers=2 --silent=true` 十五包 210 文件 3,525 项通过，退出 0。两段覆盖 test:all，不合计重复项。
- **交付范围**　按文件名数字段及直属编号对 93 份计划、263 个末级项和 8 个交付点核对。19 个规划包对应 87 项、217 处源码引用，组合宿主另计 5 项。15 包的 66 项核 163 处计划源码和 147 处验收定位。两条使用路径由确认后沿用旧值变为提交前核对，03-06-07-02-01、04 仍部分接通。目录方须补跨页稳定身份与范围，服务方须在正式写入时核并发版本和撤销。按原键测试换版、已开与新开实例及已发结果恢复。未调用正式导入或写入业务数据，未取得正式部署、默认应用成员、双企业工单及已存编码规则的新证据。

**版本交接**　产品提交 `9733dd868c66e4cc6124ac3922e3c0e41fb5ee75` 经 git ls-remote 独立回读 origin/main、gitlab/1031、github/master 一致。按[构建指纹](#appworks-build-digests)核 2,358 个文件和 44 个入口引用，整包及四个反例通过。`artifacts/appworks-implementation-takeover` 留存按路径和原字节逐项回读的 `9733dd868-release-dist.zip`（7814409 字节，SHA-256 `a1c08846027d0be0896e1fc13ab30b814bfb813cd66c8aaae0183e2ac0c297d2`）和 `9733dd868-acceptance-forms.zip`（SHA-256 `52e34781f805b38c163ce36122ec5cb54027f95b21f8393a31847f8bc79a223a`）。模板均未填报，未部署。无本批临时脚本或解包目录待清理。

<a id="appworks-dictionary-consumers-1278"></a>

**2026-12-22 第 1278 批（I-02、I-03、I-07，工作包 02、06、12，G-09、DX-08，1 批，本地已验）。** 主仓 main 干净，三个正式分支回读均为 `5bd9ab84f3662527c88bd33d76f9bf71a5e7e7ec`，改前根类型检查通过。继承第 1266 批维护页、第 1277 批工作簿输入核对。两者均未覆盖 [03-06-07-02-02、04](plan-tree/03-06-07-02-resource-references.md#03-06-07-02-04) 实际消费者。G-09 记录的蓝图非空视图复用和 Excel 暂存引用未重查仍见于现行调用。限原字典包、DataTable 引用规则、原宿主、相关测试和计划。退出要求为同实例再选可见新值，读取失败无旧选项，新增或更改字典映射在原定义换键或输出改变后零派发，恢复后只保存原映射。普通编辑和原次核验不扩大读取，不以本地重查代替服务并发裁决。

- **复现**　原 [Excel 映射](../tests/runtime/page/semi-structured/excel-import/excel-import-formal-editor.reference-selector.test.ts#L213)确认 D1 后，同名 D2 取代 D1，字段仍写入旧引用。[导航配置](../tests/app/dev/blueprint/navigation-dictionary-options.test.ts#L65)同一实例再次读取，旧选项仍在。两项反例均先失败，前者未检查暂存以后发生的变更，后者把非空行当作再次读取依据。原维护页和原件上传的验收结论保留。
- **公共能力**　[字典包](../packages/spark-reference-data/src/dictionary/consumer.ts#L117)刷新命名视图，等待全部结果并复核原查询。引用选择与[采用前复核](../packages/spark-reference-data/src/dictionary/consumer.ts#L194)共用可读输出列和标题。按定义原键独立查询所需列，拒绝不完整、重复、换键、改名或不可读。未触碰选择器视图，也不查询字典业务条目。
- **提交范围**　原行可能未设置任何引用。[DataTable 引用规则](../packages/spark-data/src/data-table.ts#L78)允许仅需新引用的更新规则明确不投影旧依赖，仍核原行唯一、列权限、拟提交值和实际变化，其他规则默认及删除原值不变。[字段模型](../src/platform-adapters/resources/semi-structured/excel-import/mapping-references.ts#L77)限新增或变更的引用组，核原运行实例、定义键、typeid 过滤与两个输出，出错保留原草稿。恢复定义后可一次提交。[回执丢失](../tests/runtime/page/semi-structured/excel-import/excel-import-formal-editor.reference-selector.test.ts#L229)只核原次，没有二次字典查询或重发。
- **原消费者**　[蓝图宿主](../src/views/features/application/application-function-management/ui/blueprint-state/dev-state-workspace-runtime.ts#L129)按原项目和工作区代次重查八个命名视图。[页签切换](../tests/app/features/application/application-function-management/application-function-page-entry.dimension-and-delivery.test.ts#L675)等待读取完成后才挂载字典选择，失败展示原因，恢复后重新读取。未赋予入口、共享或数据权限。

- **纠偏与定向验收**　独立设计来源只带节点和转换规则。首轮受影响测试 35 文件中 587 项通过、1 项失败，原因是装配器无条件要求字段模型。改为有映射模型才校验身份与装配规则，原[独立场景](../tests/runtime/page/semi-structured/excel-import/excel-import-design-source.test.ts) 3/3 通过。未改原断言。两个包的类型检查通过。三组 `pnpm run verify:cross-layer` 退出 0，数据包引用规则 66/66 与原 Excel 选择器 12/12，字典包 3/3 与蓝图导航 3/3，字典包 3/3 与 Excel 选择器 12/12。覆盖读取不全、重复定义、不可读输出、拒绝后再进和未知回执。均为本地装配和夹具。
- **工程与构建**　`pnpm run generate:class-model-surface` 生成 1,917 份声明，语义缺口 0，核对清单与字典消费者、原值投影、导航读取的分片。`pnpm run verify:dist` 含包构建、类型、lint、规则与 ClassModel 5 文件 66 项，退出 0。仍有模型规范警告 2 项和页面待审 94 项。`pnpm run build` 退出 0，保留大分块与混合导入提示。清单及 1,917 个分片与生成结果一致。
- **构建复核**　首次独立内存构建与磁盘对照，432 项中 243 项未匹配，入口为 `index-B8ayuHSE.js`，退出 1。源码未变，再次对照及三次限次定位均与磁盘 432 项逐字节一致。未留首轮分块正文，无法确认差异根因。交接只使用磁盘原包 `index-jNvKW8J8.js`，按该包清单确认 62 个页面登记与 431 项资源摘要，不以重建结果替换。
- **实际引用**　[原设计页](../src/views/features/data-platform/semi-structured/excel-import/ui/excel-import-editor-page.vue#L403)传入本次运行实例，[映射表](../src/platform-adapters/resources/semi-structured/excel-import/resource.ts#L66)装配模型规则。[蓝图页签](../src/views/features/application/application-function-management/ui/use-application-function-page.ts#L319)通过原工作区读取候选。两处宿主均进入生产构建，字典包在主项目的含值引用由 5 处增至 7 处。按主项目文件与包统计，1,505 组直接引用中 378 组仅类型，1,079 组含值且所在文件进入构建，涉及 608 份主项目源码。未保留 48 组，涉及 34 份文件。
- **合并验收**　`pnpm run test:run --maxWorkers=3 --silent=true` 根 937 文件 20,340 项通过，退出 0，见 artifacts/appworks-implementation-takeover/1278-root.log。`pnpm run test:packages:run --maxWorkers=2 --silent=true` 十五包 209 文件 3,522 项通过，退出 0。两段覆盖 test:all，不相加计算用例数。
- **范围和待验**　按文件名数字段和直属编号核 93 份计划、263 个末级项和 8 个交付点。19 个规划包对应 87 项、217 处源码引用，另计组合宿主 5 项。15 包的 66 项核 163 处计划源码及 147 处验收定位。修复两处字典使用缺口，03-06-07-02-02、04 仍部分接通。字典服务方需确认整组依赖、历史解释及并发撤销，再按原定义、原条目和受影响映射，在撤销前后分别核已开和新开实例。未发真实写入，未取得部署、有效默认应用、双企业工单或已存编码规则的新证据。

**版本交接**　产品提交 `9cc2e7a03ffbe1ab458d36d20f75cbf785223f27` 经 git ls-remote 独立回读 origin/main、gitlab/1031、github/master 一致。按[构建指纹](#appworks-build-digests)核 2,357 个文件和 44 个入口引用，整包及四个反例通过。`artifacts/appworks-implementation-takeover` 留存按路径和原字节逐项回读的 `9cc2e7a03-release-dist.zip`（7807542 字节，SHA-256 `f31de4e30b17e57adcb4900c0bfef1d076418788fc556b08729d88ec251c5522`）和 `9cc2e7a03-acceptance-forms.zip`（SHA-256 `f4f79fa3388d8d19eae39d5f040dfc77fd76fc125963c7bd7a75daab428621ec`）。模板均未填报，未部署。无本批临时脚本或解包目录待清理。

<a id="appworks-excel-input-1277"></a>

**2026-12-22 第 1277 批（I-03、I-07，工作包 12，P15，[03-07-01-01](plan-tree/03-07-01-import-inspection.md#03-07-01-01)、[03-07-05-02-01](plan-tree/03-07-05-02-batch-results.md#03-07-05-02-01)，1 批，本地已验）。** 主仓 main 干净，三个正式分支回读均为 `0119cf883bd4d8199e556cfcd298a34c4b5204aa`，改前根类型检查退出 0。现有模板上传可核原件，设计器无法比较本次待导入文件与各节点保存的参数。本批限批量包、原 Excel 配置 DataView、原设计工具和对应测试。退出要求为重选原件可复核，同名换件、非当前节点映射或规则变化可定位，查询不全、越界、未保存和实例失效均不得通过。不写业务数据，不将模板路径视为模板内容，不调用两个结果仍为 unknown 的正式导入命令。

- **办理与接收**　导入配置设置的[三个动作](../src/views/features/data-platform/semi-structured/excel-import/ui/design-tool/rule.json#L51)由[原设计实例](../src/views/features/data-platform/semi-structured/excel-import/ui/excel-import-editor-page.vue#L190)接收。首次选择待导入文件，在[独立 DataView](../src/platform-adapters/resources/semi-structured/excel-import/input-review.ts#L42)按本方案键查询方案、节点与规则，按所有节点键核映射。复用已有的完整结果和可读列检查，不动当前选择。每段异步核原执行域、实例与草稿。取消、缺列或读取失败没有一致结论。
- **包与主项目分工**　[批量包](../packages/spark-batch/src/excel-import/input.ts#L127)核父链、目标、键、映射归属及重复项，按正式键和列名排序，比较文件名、原件字节和已保存声明的摘要。仅保留本实例的比对依据和界面摘要，复核不改原基准。明确解除固定后方可换版。无业务写入、上传、导入或持久化。四次查询没有服务端事务快照，模板同路径替换仍须文件服务及导入执行方提供原版本证明。
- **反例**　接入前[包内核对](../packages/spark-batch/src/tests/input.test.ts#L18)与[挂载设计器](../tests/runtime/page/semi-structured/excel-import/excel-import-formal-editor.input.test.ts#L64)各 2 项失败。首次宿主测试替身直接返回文件，类型检查发现与页面服务合同不符，改经正式页面服务返回选择项并读取其中原件，增加[切换企业](../tests/runtime/page/semi-structured/excel-import/excel-import-formal-editor.input.test.ts#L110)反例。后续修正可选值声明、非空断言及复核请求的模型说明。

- **合并前纠偏**　Excel 目录首轮 352 项通过、7 项失败。字段选择、目标配置与方案开关的七个回归均因新提示无条件产生 alert。中止当时已启动的旧候选根测试，保留 `1277-root.log`（退出 -1，不计通过）。改用普通状态提示，实际比对有差异时才警告，保留既有断言。

- **定向验收**　`pnpm --filter @spark-appworks/spark-batch run typecheck` 和 `run test:run` 通过（3 文件 9 项）。按上列包内和宿主用例执行 `pnpm run verify:cross-layer`，分别 2/2 和 3/3 通过。原方案配置两张工作表，改第二张表的字段和同名工作簿，依次复核发现差异且未推进基准，检查只读、取消、未保存与换企业。修正提示后，设计器 5 文件 64 项通过。均为本地用例。
- **工程与构建**　`pnpm run generate:class-model-surface` 后核清单和批量包、适配分片，1,915 份声明，语义缺口 0。`pnpm run verify:dist` 退出 0，含公共包构建及 verify 的类型、lint、规则，ClassModel 5 文件 66 项。提示改动后重新执行类型检查通过。仍有模型规范 2 项警告、页面 94 项待审。`pnpm run build` 退出 0，保留分块和混合导入提示。核实生产设计器同一分块含复核适配并导入批量包，独立内存构建 432 项逐字节一致，清单与全部分片对上 dist。
- **反向核验**　TypeScript、Vue 与生产构建共核主项目 1,501 组文件与包直接引用，376 组仅类型，1,077 组保留值引用，涉及 607 份主项目源码。未保留的 48 组仍涉及 34 份文件。批量包现有 15 个直接引用文件，1 个仅类型，14 个构建保留。数据包多 1 个仅类型引用。

- **合并验收**　`pnpm run test:run --maxWorkers=3 --silent=true` 根 936 文件 20,332 项通过，退出 0，见 artifacts/appworks-implementation-takeover/1277-final-root.log。`pnpm run test:packages:run --maxWorkers=2 --silent=true` 十五包 208 文件 3,518 项通过，退出 0。两段覆盖 test:all，交集不重复计数。
- **交付状态**　按计划文件名数段和直属编号核 93 份计划、263 个末级项和 8 个交付点。19 个规划包对应 87 项和 217 处源码，另计组合宿主 5 项。15 包的 66 项核 163 处计划源码和 147 处验收定位。固定批次新增工作簿及声明复核，仍属部分接通。模板上传核原件与版式校验沿用原成果。未新增实服证据。导入服务方须提供可追溯的方案、模板与规则版本、批次及各行结果键，方能验证同名换版、单行拒绝、未知恢复和接收人按键重开。其他未交付路径与原四项外部依赖未变化。

**版本交接**　产品提交 `619363ec2e08cc600a9fdb599b9c9f7a6fdc066c` 经 git ls-remote 独立回读 origin/main、gitlab/1031、github/master 一致。按[构建指纹](#appworks-build-digests)核 2,355 个文件和 44 个入口引用，整包及四个反例通过。`artifacts/appworks-implementation-takeover` 留存按路径和原字节逐项回读的 `619363ec2-release-dist.zip`（7802023 字节，SHA-256 `f3b77338a713e888ca3262b0224c33e0fec52cfbc54f9223900b1873f4b75ba8`）和 `619363ec2-acceptance-forms.zip`（SHA-256 `a047bfdc9e1049a3c176d5db9620f5fb9d8f33d90e4d3b09ff5fafb62589b0a3`）。模板均未填报，未部署。无本批临时脚本或解包目录待清理。

<a id="appworks-dialog-controls-1276"></a>

**2026-12-22 第 1276 批（I-03、I-06、I-07、I-08，工作包 14、16、18、20，WO-07，[01-04-01-02](plan-tree/01-04-01-operations.md#01-04-01-02)、[03-07-04-01](plan-tree/03-07-04-external-services.md#03-07-04-01)，1 批，本地已验）。** 接第 1275 批只读观察，原测试遗漏用户输入入口。主仓 main 干净，三端同 `8c270873f9ae88f975c074d5a871415a1fca521d`，改前根类型检查退出 0。按计划文件名先核步骤查询再核接口导入。限原页面、规则、脚本和挂载测试，复用标准字段与容器。按节点和连线独立筛选、原查询不被改写、导入无效输入不覆盖、有效输入仅进原接口编辑行、显式保存一次及分域合并回归验收。保留现场权限、原实例守卫和服务合同。

- **同类调用**　从标准字段登记反查 46 份规则。改前 406 个字段类节点中 4 个在常见字段容器之外。移动审批的方向列由[脚本](../src/views/features/workflow/flow-runtime/run-page/ui/tool/script.js#L46)放回节点表格，另外三个在弹窗只显示值，未出现可用输入。另查主项目 Vue 模板的 413 个 Field 前缀节点，按值、模型和变更事件筛出 32 个，均有表单、表格、树或过滤容器祖先。此项是静态筛选，不代替真实交互。
- **流程监控**　[节点](../src/views/features/workflow/flow-runtime/detail/ui/tool/rule.json#L157)和[连线](../src/views/features/workflow/flow-runtime/detail/ui/tool/rule.json#L205)保留各自的复选框与选项卡，使用标准筛选容器表达交互。[原脚本](../src/views/features/workflow/flow-runtime/detail/ui/tool/script.js#L48)把筛选状态交给标准渲染器，无业务字段写入。旧挂载检查能看到明细表，但实际控件只有“否”。恢复输入后，节点查询返回三行，界面只显示两行，旧待办标记还在读已释放的视图。同名派生视图重建时，[表格](../src/views/features/workflow/flow-runtime/detail/ui/flow-run-detail-step-table.vue#L10)按本次查询代次重建。原步骤、端点、范围和字段核验不变。
- **按原实例验收**　挂载流程运行详情，在[节点弹窗](../tests/runtime/page/structured-config/workflow/flow-run-detail/bus-flow-detail-page-mount.test.ts#L524)勾选后只增加收件节点匹配的作废行。转入[连线弹窗](../tests/runtime/page/structured-config/workflow/flow-run-detail/bus-flow-detail-page-mount.test.ts#L548)默认关闭，勾选后只增加起止点匹配的作废行，取消即撤下。原查询仍为四行，无编辑变化。此为只读监控，不能证明后继办理人收到决定。
- **接口定义**　[标准表单](../src/views/features/integration/api-management/ui/interface-list/interface-json-import-dialog.vue#L9)承载绑定本次弹窗的 JSON 文本，关闭自动字段。经[原编辑器](../tests/runtime/page/api-provider/api-pages.interface.test.ts#L342)的可编辑区域输入，jsdom 只补文字布局测量。输入还在处理时[阻止采用](../src/views/features/integration/api-management/ui/interface-list/interface-json-import-dialog.vue#L71)。原测试直接给字段发完成事件，实际没有输入框。恢复输入后复现重名键仍交给行、数值精度丢失继续转换。使用 JSON 包的[严格解析](../packages/spark-json-document/src/core/parse.ts#L37)和对象判断。Body 保留合法原文的小数尾零、空格和数字字符串。[FormData](../tests/runtime/page/api-provider/api-pages.interface.test.ts#L365)只接收对象数组，超精度数字或错形时保留原行，正确输入仅进入原接口编辑行，点击页面保存后收到一笔模拟提交。
- **改动范围**　复用组件包已有语境和 JSON 包校验，未给所有详情字段开放编辑。未增公共声明、发布入口或业务存储。服务端是否接收原始请求、生产部署及后继人交接分别待证。

- **交互复验**　节点与导入两个挂载反例最初均失败。先恢复容器，再按代次重建表格。JSON 编辑器测试曾移除 ResizeObserver，干扰滚动条，另一次模拟加载失败未触发后备模式，均未采用。最终使用实际 CodeMirror 可编辑区域，jsdom 补 Range 布局测量，弹窗错误从挂载到 body 的内容验证。重复键和精度丢失两项反例改前失败，未完成输入也单独验证。最终按名称筛选两文件 3 项通过，另 150 项未选。
- **定向与跨层**　改动代码及测试的 ESLint 退出 0。流程详情、标准表单、JSON 字段和复选框 8 文件 230 项通过。执行 `pnpm run verify:cross-layer packages/spark-json-document/src/tests/json-document-roundtrip.test.ts tests/runtime/page/api-provider/api-pages.interface.test.ts`，包内 35/35、接口宿主 110/110，退出 0。37 处既有引用按改前行内容迁移，不改变原验收条件。
- **反向核验**　用 TypeScript 和 Vue 脚本重查主项目 1,498 组文件与包引用，374 组仅类型，1,076 组所在主项目文件保留在构建中，涉及 606 份主项目源码。另 48 组未保留，仍为两个开发宿主与 32 个 SmartBid 文件。接口导入原文件新增一处 JSON 包值引用，该包在主项目有 79 个直接引用文件，其中 19 个仅类型、60 个构建保留。所有 15 包均有生产构建接收方。该项只证明打包。
- **交付检查**　`pnpm run verify:dist`、`pnpm run build` 退出 0，含类型、lint、规则、代码生成规则 2,974 文件和 ClassModel 5 文件 66 项。无公共模型变化。清单和 1,913 个分片与生成目录一致。生产模式内存构建 432 份输出与磁盘逐一匹配。流程脚本及规则、接口规则在生产脚本内与工具原文一致。保留模型扫描 2 项提示、94 项页面待审、混合导入与分块提示。

- **合并验收**　`pnpm run test:run --maxWorkers=3 --silent=true` 根 934 文件 20,327 项通过，退出 0，留存 artifacts/appworks-implementation-takeover/1276-root.log。公共包源码未改，沿用第 1274 批十五包 207 文件 3,516 项，覆盖与根回归有交集。
- **复查与边界**　按文件名数段和直属编号核 93 份计划、263 个末级项与 8 个交付点。19 个包项目核 87 项、217 处计划源码，另计组合宿主 5 项。十五包核 66 项与 163 处计划源码、147 处验收定位，仍为本地接通 35、部分接通 27、缺交付 4。主项目 views 下另两处直接创建派生查询的代码按构造或组件实例生成独立键，未发现与本次步骤表相同的原地重建证据。Excel 逐行回执、审批后继接收、报表生成及成果再访问仍须[对应责任方提供正式合同和证据](#appworks-package-lines-1263)。未改变四项外部待验条件。

**版本交接**　产品提交 `5aeaa1c0f3c87d9a529812cdf0937a75a54c8c8a` 经 git ls-remote 独立回读 origin/main、gitlab/1031、github/master 一致。按[构建指纹](#appworks-build-digests)核 2,353 个文件和 44 个入口引用，整包及四个反例通过。`artifacts/appworks-implementation-takeover` 留存按路径和原字节逐项回读的 `5aeaa1c0f-release-dist.zip`（7794912 字节，SHA-256 `a27fd0d1a129d311c799485584a6e01eacd442c7a13c13be86d158fb50bae7d7`）和 `5aeaa1c0f-acceptance-forms.zip`（SHA-256 `771239e2b000f186271615899d71a80aeab4a2c305c5ef6b073eb97c8b62f2b2`）。模板均未填报，未部署。无本批临时脚本或解包目录待清理。 第 18 页三文件与第 1273 批逐件相同，沿用[同版工具源](#appworks-operation-handoff-1273)供发布方核对。

<a id="appworks-config-consumers-1275"></a>

**2026-12-22 第 1275 批（I-03、I-07，工作包 14、15、20，[03-07-03-01](plan-tree/03-07-03-reports.md#03-07-03-01)、[03-07-04-01](plan-tree/03-07-04-external-services.md#03-07-04-01)，1 批，本地已验）。** 接第 1274 批从业务规则到组件目录的反查。报表字段使用未传入列投影的 align，接口表单的 labelPosition 写在透传范围外。第 1093 批的报表回填和接口原参数结论仍有效。起点 main 干净，三端同 `d00fad29f62a45abffb7b345db558e195318554b`，改前根类型检查退出 0。范围为报表目录、接口定义与结果页原规则及原挂载测试，保留全部业务字段、绑定、可见性和回执。按三个列值居中、四个表单标签在上方、值函数原有控件与分域回归验收。

- **报表**　原报告已正确读取应用和版本。本轮沿[报表工具](../src/views/features/integration/report/ui/tool/rule.json#L10)到标准字段，再到表格列，发现填在 align 的值没有进入列。改用已有的 [valueAlign](../packages/spark-component/src/components/fields/context/useFieldContext.ts#L147)，[原页挂载](../tests/runtime/application/report/report-management-page.create-and-recovery.test.ts#L29)读取列投影。改前期望居中、实际靠左。改后三列居中，报表名称仍靠左，未发生保存。该项不证明报表引擎生成或已有正式成果。
- **接口**　[参数表单](../src/views/features/integration/api-management/ui/interface-list/rule.json#L54)、两种请求体和[调用结果](../src/views/features/integration/api-management/ui/interface-list/rule.json#L116)共四处，把 labelPosition 交到标准表单的 formProps，保留原实例与显隐条件。[原入口选择接口](../tests/runtime/page/api-provider/api-pages.providers-and-receipts.test.ts#L338)后切入 Params，原视图键不变。改前表单无顶部标签，改后挂载的底层表单已取得顶部标签样式。另移除请求头值函数上无读取方的 showCellControl，值函数仍按单元格本身的显示和权限处理，其他字段的同名配置保留。
- **规则核对**　逐层比较两个 JSON 树，只允许上述三处列属性、四处表单属性和一处多余标记变化。未改命令、字段、场景、脚本、样式、接口和保存。两项消费者反例修前均失败，修后均通过。定向名称筛选另 36 项未选。随后对报表、API 提供方、接口、字段对齐和表单范围合并回归，12 文件 455 项全部通过，退出 0。改动测试 ESLint 退出 0。
- **公共包取舍**　沿用第 1274 批公开配置，无新增同义属性、包入口或脚本分支。按同一知识 Worker 对照 46 份规则、29 类组件和 1,117 个带属性的节点。组件与属性名去重后从 292 组变为 289 组，少了四组旧配置，新增一组已声明的 formProps，valueAlign 原有其他消费者。239 组可直接查属性或方法指南。其余 50 组归[上一批列出的运行、布局与宿主约定](#appworks-component-guides-1274)。角色标记、样式是否传到实际元素需由对应页面单独证明。

- **合并验收**　`pnpm run test:run --maxWorkers=3 --silent=true` 根 934 文件 20,325 项，退出 0，保留 artifacts/appworks-implementation-takeover/1275-root.log。公共包代码未改，沿用第 1274 批十五包 207 文件 3,516 项结果，范围与根回归重叠。
- **产物**　`pnpm run verify:dist`、`pnpm run build` 退出 0，含类型、lint、规则、代码生成规则 2,974 文件和 ClassModel 5 文件 66 项。无公共声明变化。构建清单及 1,913 个分片与生成目录一致。从 report-management-page-BElc5jEm.js 和 api-interface-list-page-DBtcK-tD.js 各读取一份实际规则，分别为 9,380 和 22,113 个字符，逐字匹配原工具。保留模型扫描两项提示、94 项页面待审、分块和混合导入提示。未向外部接口派发，没有部署或调用报表引擎。
- **反向核对**　93 份计划的 263 个末级项均有交付归属，19 个包项目 87 项核 217 处源码引用，另计组合宿主 5 项。按顺序核[十五包](#appworks-package-lines-1263)的 66 项功能、163 处计划源码和 147 处验收定位。仍为本地接通 35 项、部分接通 27 项、缺交付 4 项。
- **新增证据**　从其余样式配置反查流程运行图。原挂载测试能显示步骤表，另行只读观察节点和连线弹窗的复选框，两处实际均仅为只读文本“否”。原有步骤表测试从外部直接切换作废标记，不能证明人能操作。同理检查接口导入弹窗，原测试直接发出字段更新，实际没有 JSON 编辑器。接续工作包 14、16、18、20 的同一缺口，限两个入口的标准字段上下文。

**版本交接**　产品提交 `0a116dc48f8aa8352356eb01c2271a863aa4b5cc` 经 git ls-remote 独立回读 origin/main、gitlab/1031、github/master 一致。按[构建指纹](#appworks-build-digests)核 2,353 个文件和 44 个入口引用，整包及四个反例通过。`artifacts/appworks-implementation-takeover` 留存按路径和原字节逐项回读的 `0a116dc48-release-dist.zip`（7794723 字节，SHA-256 `b8086a373c21b8f8e6057e807a65292228b487f4ef60ab09e0a3f42ddabcce77`）和 `0a116dc48-acceptance-forms.zip`（SHA-256 `37b5efd9f410c413873bad798ad5609b5369621baf9fcd975920831d6460b3cd`）。模板均未填报，未部署。无本批临时脚本或解包目录待清理。 第 18 页三文件与第 1273 批逐件相同，沿用[同版工具源](#appworks-operation-handoff-1273)供发布方核对。

<a id="appworks-component-guides-1274"></a>

**2026-12-21 第 1274 批（I-03、I-07，工作包 20，WO-07，[03-02-04-02-03、04](plan-tree/03-02-04-02-design-adoption.md#03-02-04-02-03)、05-01-01、05-01-03-02-01，1 批，本地已验）。** 第 223、1235 批分别核按名与根查询。第 1273 批从正式页面规则反查，确认两种入口会一起遗漏表格视图键等组合属性，还会把同一个变更回调同时列在属性和方法中。主仓 main 干净，三端同 `50a0132541cb0bb0dac629c00155b4b8f0334ff4`，改前根类型检查退出 0。限 AI 包的组件成员投影与指南、组件包公开配置声明及设计器消费者测试。以原声明区分同源和重名，核限定选取、字段筛选、列标题和内部数据线。按跨分片反例、原组件与正式页面配置对照、构建和合并验收关闭。保留类型源、真实分片校验和现有页面行为，不扩权、不改业务数据。

- **缺口来源**　[第 1235 批](plan-tree/03-02-04-02-design-adoption.md#验收标准)已证明同版按名和根查询结果相同。沿第 1273 批的按钮说明反查其他组件，表格和表单实际使用的 dataViewKey 两边都没列出。跨分片反例和设计器消费者改前 10 项失败、2 项通过。只修同源识别后，数字框、多行文本、树形选择器通过，仍有 7 项失败。原因分别是选取字段丢失、运行数据线被当作配置、列标题和筛选符没有声明。
- **从原声明取成员**　[AI 包知识服务](../packages/spark-ai/src/class-model/knowledge/dts-bundle-class-model-knowledge-service.ts#L176)沿已登记且无歧义的直接声明遍历。仅由命名类型组合而成的中间类型不再贡献第二份缓存，直接声明仍优先。真实重名不猜，联合类型不展开独有分支。[组件交叉类型中的 Pick](../packages/spark-ai/src/class-model/class-model/declaration/type-alias-member-projection.ts#L94)只读取明确列出的属性，并查选取结果和最终类型是否指向同一个原始属性。关系图只取得视图键，过滤表达式取得六个选项。未把编辑器的 applyError 引入过滤组件。
- **公开配置与运行注入**　[组件字段](../packages/spark-component/src/components/shared-types.ts#L156)和[筛选执行](../packages/spark-component/src/components/containers/runtime/container-filter.ts#L174)共用数据包操作符类型。[列分组标题](../packages/spark-component/src/components/fields/non-data-components/FieldContextRenderer.props.ts#L13)按[表格实际读取](../packages/spark-component/src/components/containers/data-views/RendererTable/RendererTable.vue#L295)交接。表格、表单、列表、树、详情和虚拟卡片的 dataSource 仍由宿主注入，不再指导页面填写实例。查询仍按当次调用解析 view key，未改字段权限、脚本 API 或后端。
- **双版本验证**　以 Node 工作线程承载上版及本版构建的知识 Worker，通过 Comlink 分别读取各自原清单、分片和组件指南。两个版本都按 240 个声明各自初始化，根入口与按名所得本声明不一致数均为 0。按所属声明计，公开成员从 3,024 项变为 3,430 项。45 个声明增加 428 个属性条目，含 35 个筛选操作符引用。移除 16 个与方法重复的 onChange 属性和 6 个内部 dataSource，16 个回调的方法全部保留。同一属性被不同组件采用会分别计数，与第 1226 批成员说明分开统计。此为本机构建验证，未更换线上工作线程。
- **按实际页面复核**　读取 src 和 config 的 46 份规则，在 29 种标准组件中找到 1,117 个有属性的节点。按组件与属性名去重有 292 组，逐个请求属性或方法指南。直接可查由 210 组增至 238 组，恢复 28 组、共 271 处使用。包括 85 处视图键、100 处元信息开关和 8 处表格行点击。成员说明缺口为 0 不能证明实际用到的成员全可查。
- **剩余 54 组的归属**　[渲染器](../packages/spark-component/src/components/SparkComponentRenderer.vue#L110)处理 onBeforeRender、on 和 colSpan 共 33 组，[显示条件](../packages/spark-component/src/components/support/beforeRender.ts#L89)两组。class、style 和 role 共 12 组属于节点样式及标记，不据此认定每个组件都透传。工作流[按钮命令号](../src/views/features/workflow/flow-runtime/run-page/ui/tool/script.js#L17)一组由脚本取走，[必填标记](../src/views/features/shared/record/feature-record-dialog.vue#L43)两组由记录窗口读取。另四组中，[值函数单元格](../packages/spark-component/src/components/fields/data-components/value/FieldValueFunction/FieldValueFunction.vue#L9)已按权限显示控件，原 showCellControl 为多余配置。接口页四处 labelPosition 应传入 [formProps](../packages/spark-component/src/components/containers/data-views/RendererForm/RendererForm.vue#L92)，报表页三处 align 应由 [valueAlign](../packages/spark-component/src/components/fields/context/useFieldContext.ts#L147) 传入。归同一项消费端修正，未在公共包新增同义属性。
- **定向核对**　生成清单和 1,913 份分片，说明缺口 0。定向 2 文件 12 项全部通过，`pnpm run verify:cross-layer packages/spark-ai/src/tests/class-model/component-member-sources.test.ts tests/scripts/class-model/component-manifest.test.ts` 退出 0，[包内层层组合、同名及选取](../packages/spark-ai/src/tests/class-model/component-member-sources.test.ts#L51) 1/1，[设计器真实配置与指南](../tests/scripts/class-model/component-manifest.test.ts#L73) 11/11。根、AI 包及组件包类型检查通过。两次传递文件列表时 ESLint 未收集，一次参数合并，一次混入换行提示。按实际 12 个类型脚本文件重新执行退出 0。

- **合并验收**　`pnpm run test:run --maxWorkers=3 --silent=true` 根 934 文件 20,323 项，保留 artifacts/appworks-implementation-takeover/1274-root.log。`pnpm run test:packages:run --maxWorkers=2 --silent=true` 十五包 207 文件 3,516 项，含 AI 包 39 文件 373 项、组件包 36 文件 384 项。两者均退出 0，覆盖范围重叠。
- **发布物**　`pnpm run generate:class-model-surface`、`pnpm run verify:dist`、`pnpm run build` 退出 0，包含类型、lint、规则、代码生成规则 2,974 文件及 ClassModel 5 文件 66 项。构建内清单和全部 1,913 个分片逐件与生成目录相符。保留模型扫描两项提示、94 项页面待审、分块与混合导入提示。未操作正式数据或部署。
- **归属**　93 份计划的 263 个末级项均有交付归属，19 个包项目 87 项核 217 处源码引用，另计组合宿主 5 项。此次涉及 I-03、I-07。十五包核 66 项、163 处计划源码和 147 处验收定位。仍为本地接通 35 项、部分接通 27 项、缺交付 4 项。指南修复不影响原批导入逐行回执、审批后继接收和报表引擎及原产物的外部条件。

**版本交接**　产品提交 `d7925c2686f6f61b5ad9aba776fc38a21ab40133` 经 git ls-remote 独立回读 origin/main、gitlab/1031、github/master 一致。按[构建指纹](#appworks-build-digests)核 2,353 个文件和 44 个入口引用，整包及四个反例通过。`artifacts/appworks-implementation-takeover` 留存按路径和原字节逐项回读的 `d7925c268-release-dist.zip`（7794882 字节，SHA-256 `4ed8ada7c281f6baf9999ce6f96ce8410e746e0967ad08ec00f636becd00c322`）和 `d7925c268-acceptance-forms.zip`（SHA-256 `f6a1008e06e80a5857ae935f3c4b1f3be79799704673801160137869390f2387`）。模板均未填报，未部署。无本批临时脚本或解包目录待清理。 第 18 页三文件与第 1273 批逐件相同，沿用[同版工具源](#appworks-operation-handoff-1273)供发布方核对。

<a id="appworks-operation-handoff-1273"></a>

**2026-12-21 第 1273 批（I-03，工作包 01、20，WO-07，[03-05-05-02-03](plan-tree/03-05-05-02-bid-delivery.md#03-05-05-02-03)、04-03-01、05-01-03-02-01、04，1 批，本地已验）。** 接第 680、866 批原派发与参数回查、第 1259 批逐命令就绪。用第 18 页原规则、标准动作执行器与真实页面宿主接隔离派发器复现，派发成功后四个接收动作都在解析尚未提供的路由 JSON 时中止，宿主一次也未收到回查。原摘要比对仍有效。主仓 main 干净，起点三端同 `4733bd4b1f9650199350ed218482ff6cb7a3d3b0`，改前根类型检查退出 0。限组件包声明式参数、第 18 页规则与宿主、相关测试和交接。按本次实例、操作和请求定向交接，显式原件独立核验，缺证或换代不重发、不交返工输入。核包内、挂载、跨层和合并回归，不改外部协议、发布身份或服务数据。 对照 84 个标准宿主命令按钮发现动作描述器支持、按钮模型缺少的结果方法、参数和提示输入，纳入同一接收链核验。

- **原规则反例**　原测试能手动把派发返回值交给宿主。沿第 18 页真实按钮点击，地址里并没有这份返回值。改前包内动作 1 项失败、48 项通过，页面配置 1 项失败、3 项通过。修正后直接调用已通，挂载仍发现首轮装载前创建的宿主未通知按钮。把[首次派发的代次和已核结果](../src/views/features/application/smart-bid/authoring/ui/entry/content-operation-script-host.ts#L46)纳入本次实例的响应式状态后，[挂载验证](../tests/app/features/application/smart-bid/domain/operation/readers/content-operation-guide-reader.test.ts#L153)中派发一次，原派发按钮停用、回执按钮启用，能取回同一回执，地址不含派发结果。
- **职责分开**　[标准动作](../packages/spark-component/src/page/actions/action-executor.ts#L114)只为明确选用的可选 JSON 区分缺键与解析失败。[第 18 页规则](../src/views/features/application/smart-bid/authoring/page18/rule.json#L68)传操作和请求标识，[宿主](../src/views/features/application/smart-bid/authoring/ui/entry/content-operation-target.ts#L40)固定本次入口。原实例按操作与请求唯一匹配，显式交接仍须核原摘要，空值、损坏、错键和重新装载均不能取本页其他结果顶替。原派发器继续约束在途重复，主项目保留业务证据判断。直接模块返回一般业务结果，不冒充 Agent 的 SSE 回执。
- **交接结果**　[同一规则的三种结果](../tests/app/features/application/smart-bid/domain/operation/readers/content-page18-config.test.ts#L92)均只派发一次。已办理时可查发起参数、原试次和业务回执，按输入原因准备返工参数。未知或未获动作回执时仅能核本次派发，返工显示缺证，不返回可用输入、不重发。参数是客户端派发内容。执行端原文、独立重开和下游实际采用仍待服务回读。
- **按钮说明**　[按钮模型](../packages/spark-component/src/components/containers/layout/action/RendererButton/RendererButton.props.ts#L108)沿用动作合同补结果方法、参数和输入提示，命令及输入说明各归原成员。检查 src、config 下 46 份规则，在 313 个标准按钮中定位 16 份规则的 84 个宿主命令按钮。原模型即使说明缺口为 0，仍漏列第 05、17、18 页使用的这 3 个属性。生成后按钮属性及 Schema 均为 51 项，覆盖这些按钮用到的全部宿主命令配置。结果方法 5 处、方法参数 3 处、提示 1 处。未把页面自定义标识计为通用属性。
- **定向验收**　首次检查发现测试挂载的类型和代码格式问题，修正后根与组件类型检查、组件 lint、改动文件 ESLint、文件规模、页面配置及代码生成规则 2,973 文件通过。配置及相关调用 21 文件 349 项，权限资源补验 4 文件 81 项。执行 `pnpm run verify:cross-layer packages/spark-component/src/tests/runtime/action-confirmation.test.ts tests/app/features/application/smart-bid/domain/operation/readers/content-page18-config.test.ts` 退出 0，[组件动作](../packages/spark-component/src/tests/runtime/action-confirmation.test.ts#L174) 49/49，主项目原规则 6/6。

- **合并验收**　首个全仓进程中断，未留下结束记录。核对进程和测试缓存后，以相同范围重新执行 `pnpm run test:run --maxWorkers=3 --silent=true`，根 933 文件 20,313 项，退出 0，留存 artifacts/appworks-implementation-takeover/1273-root.log。独立执行 `pnpm run test:packages:run --maxWorkers=2 --silent=true`，十五包 206 文件 3,515 项，含组件包 36 文件 384 项，退出 0。两种统计范围重叠。
- **构建核对**　`pnpm run generate:class-model-surface`、`pnpm run verify:dist`、`pnpm run build` 退出 0，类型、lint、规则与 ClassModel 5 文件 66 项通过，成员说明缺口 0。构建目录与生成目录的清单和 1,913 个分片逐件相同。保留两项模型工厂提示、94 项页面待审和分块、混合导入提示。
- **实际使用**　按 TypeScript 语法树及 Vue 脚本查 1,497 组主项目直接引用。374 组仅类型，1,075 组保留在构建，覆盖 15 包和 606 个主项目文件。包间 37 组依赖，517 组文件引用。生产模式内存构建的 432 份输出与磁盘逐字节一致，保留了第 18 页宿主对工具包和项目模型包的调用。未保留的 48 组与[第 1258 批](#appworks-package-consumers-1258)逐一相同，涉及 2 个开发宿主文件及 32 个 [SmartBid 文件](plan-tree/03-05-05-03-bid-acceptance.md#验收标准)。本批未接入这些文件或操作实服。
- **反向核对**　按文件名复核 93 份计划，263 个末级项均映射到八项交付，本批关联 I-03 至 I-08。19 个包项目的 87 项有 217 处计划源码引用，另计组合宿主 5 项。15 包的 66 项、163 处源码定位和 147 处佐证引用保持 35 项本地接通、27 项部分接通、4 项缺交付。四项仍待导入批次每行回执与正式键、后继人对同一审批决定的独立接收、报表生成及原产物重开。
- **接续依据**　从本版构建按真实知识服务的属性和方法指南查询 46 份规则，涉及 29 类、1,117 个带属性的标准节点，292 组组件与属性组合。发现 44 处表格 dataViewKey、37 处表单 dataViewKey 依赖的指南均查不到。第 1235 批验证过根和按名查询一致，两种查询仍可能同时漏掉同一属性。中间组合类型和原声明重复提供同一成员，被当成多源冲突。另见按 Pick 选用的视图键及标题、表格实际读取的列分组标题和筛选条件。按[设计器目录](plan-tree/03-02-04-02-design-adoption.md#03-02-04-02-03)与[组件登记](plan-tree/05-01-03-02-component-interactions.md#05-01-03-02-01)统一核实。布局、事件、宿主脚本字段与组件属性各自查证。

**版本交接**　产品提交 `869dc93d70416cb814a87879892eb118458bb73f` 经 git ls-remote 独立回读 origin/main、gitlab/1031、github/master 一致。按[构建指纹](#appworks-build-digests)核 2,353 个文件和 44 个入口引用，整包及四个反例通过。`artifacts/appworks-implementation-takeover` 留存按路径和原字节逐项回读的 `869dc93d7-release-dist.zip`（7790896 字节，SHA-256 `6a3cf9dcf4262c07f3368824ed2f1909a7ba4dfa323d5f1cbf60f67f6d413f3c`）和 `869dc93d7-acceptance-forms.zip`（SHA-256 `59af21f9fe54602463f5d7123d8784546e4144da7882ced177c97631a64c63af`）。模板均未填报，未部署。无本批临时脚本或解包目录待清理。

**页 18 交接**　静态包交付宿主，页面规则由发布服务装载。另附同目录 `869dc93d7-page18-tool-source.zip`（SHA-256 `563051a676327aad34027f094591cc08c98645b4c8d7ae099ca226a6c28b081a`）。从同一产品提交以 Git 原文提取 rule.json、空 script.js 和 style.css，逐个回读并核对四处接收动作的参数。正式启用由发布方按实际工具字节、场景、清单和指针同版核验。重开后须另按原请求查到执行结果。静态包和工具源均不能证明正式发布或业务回执。

<a id="appworks-pdf-task-1272"></a>

**2026-12-21 第 1272 批（工作包 13，[03-07-05-02-03、04](plan-tree/03-07-05-02-batch-results.md#03-07-05-02-03)，1 批，本地已验）。** 接第 932 批原任务回读与第 1263 批文件核验。本地两次独立保存得到同一任务号，第二笔仍被接纳且两笔恢复定位都已清空。主仓 main 改前干净，三端同 `62e0b44f0210c7e04825bd1d4bbc0aa91fadd7e7`，根类型检查退出 0。限批量包、PDF 命令与历史结果消费、用例及交接。核一个实例内的请求、任务与原文件，冲突只核原请求，不能重发或结清他笔。定向、跨层和合并回归，保留跨实例与 ZIP 合同边界，不写正式业务。

- **两次误结算**　沿[第 994 批](plan-tree/03-07-05-02-batch-results.md#现状与建设计划)的原请求恢复查到，历史列表在同页拒绝重复编号，原命令此前只在单笔内比对。[两笔独立提交](../tests/runtime/page/semi-structured/pdf-inspect/init-resource.test.ts#L71)返回同一任务号，改前第二笔也报成功，恢复定位全空。[冷开后清理失败](../tests/runtime/page/semi-structured/pdf-inspect/pdf-execution-resources.test.ts#L143)，重查原请求换成另一任务也会清掉定位。两个宿主用例改前均失败，同轮 34 项通过。
- **原次交接**　同一企业、本人、应用和场景的原 DataView 独立持有[批量包的配对记录](../packages/spark-batch/src/pdf-inspect/task-identity.ts#L25)。[初始化](../src/platform-adapters/resources/semi-structured/pdf-inspect/init-resource.ts#L75)、[核原命令](../src/platform-adapters/resources/semi-structured/pdf-inspect/init-resource.ts#L86)、[只读恢复](../src/platform-adapters/resources/semi-structured/pdf-inspect/init-command.ts#L402)及[历史结果](../src/views/features/data-platform/semi-structured/pdf-inspect/ui/pdf-inspect-list-page.vue#L245)共用请求号和任务号的双向核对。保留的原清单先核规则回显和普通 PDF 文件键，错项不能占号。配对记录不保存路径、凭据、文件内容或第二份业务行。
- **恢复边界**　提交回执冲突，原命令保留未知。先核验冲突结果，再取得同一请求的独立任务号，才确认并清理。两笔总共各初始化一次。冷开无原清单时只记本次视图已读到的对应关系，换号不清理。跨实例原件、规则与报告版本和 ZIP 展开仍由任务服务补证。未改变数量口径或替服务判定任务完成。
- **定向验收**　包与根类型检查、包 lint、改动文件 ESLint、文件规模、代码生成规则 2,973 文件均通过。PDF 专题与公共入口 9 文件 129 项、批量包 2 文件 7 项通过。`pnpm run verify:cross-layer packages/spark-batch/src/tests/batch.test.ts tests/runtime/page/semi-structured/pdf-inspect/init-resource.test.ts` 退出 0，[包内双向冲突和明细](../packages/spark-batch/src/tests/batch.test.ts#L15) 4/4，原命令视图 10/10。沿用包根导出，核对 ClassModel 索引、任务核验类、原清单及宿主分片。

- **合并验收**　首轮根测试与其他门禁并行，4 个进程下数据空间设计切换数据库视图和新建后重开命名视图超过原 10 秒与 15 秒限制，20,307 项通过、2 项超时，退出 1。按名称单进程定向复查 3 项均通过（4.676、7.413、7.468 秒），其余 80 项未选。未改代码、断言、超时或验收范围。独立复跑 `pnpm run test:run --maxWorkers=3 --silent=true` 根 933 文件 20,309 项，`pnpm run test:packages:run --maxWorkers=2 --silent=true` 十五包 206 文件 3,514 项。两项均退出 0，范围重叠。用构建后的公共入口复跑同一双请求反例，第一笔仍对应原任务，第二笔无任务号、保留未知且仅剩它的恢复定位。
- **构建核对**　`pnpm run generate:class-model-surface`、`pnpm run verify:dist`、`pnpm run build` 退出 0。类型、lint、规则及 ClassModel 5 文件 66 项通过，说明缺口 0。构建与生成目录的清单和 1,913 个分片逐件一致。保留两项模型工厂提示、94 项页面待审和分块、混合导入提示。
- **实际使用**　按 TypeScript 语法树和 Vue 脚本统计 1,497 组主项目直接引用。374 组仅类型，构建保留 1,075 组。包间 37 组依赖、517 组文件引用。生产模式内存构建的 432 份输出与磁盘逐字节一致，15 包均有主项目保留的引用，含 PDF 命令对批量包的调用。未保留的 48 组按路径和包与[第 1258 批](#appworks-package-consumers-1258)逐一相同，2 个开发宿主文件及 32 个 [SmartBid 文件](plan-tree/03-05-05-03-bid-acceptance.md#验收标准)。局部测试不计为正式入口接通。
- **反向核对**　按文件名核 93 份计划，263 个末级项均落入八项交付。此次涉及 I-03、I-07。核 19 个包项目的 87 项、217 处计划源码引用，另有 5 项组合宿主。15 包的 66 项、163 处源码定位与 147 处证据保留 35 项本地接通、27 项部分接通、4 项缺交付。本次只核本地原次任务对应关系，未操作实服数据。按[四处交付缺口](#appworks-package-lines-1263)与[工作包矩阵](#工作包矩阵g2-本地范围已确认)收取正式合同、原批次分项结果与独立接收证明。

**版本交接**　产品提交 `82380f941acd8d1573bf43f9dddc31ae7696549f` 经 git ls-remote 独立回读 origin/main、gitlab/1031、github/master 一致。按[构建指纹](#appworks-build-digests)核 2,353 个文件和 44 个入口引用，整包及四个反例通过。`artifacts/appworks-implementation-takeover` 留存按路径和原字节逐项回读的 `82380f941-release-dist.zip`（7790037 字节，SHA-256 `39abe8c0dd80b001ba00b008082297efa6fd889dc687fe0071c11d624c3173c6`）和 `82380f941-acceptance-forms.zip`（SHA-256 `efa77747046952ca6bbfff2d17e953aa2a0e36bab77431485d31baee6fecdbc0`）。模板均未填报，未部署。无本批临时脚本或解包目录待清理。

<a id="appworks-report-delete-1271"></a>

**2026-12-21 第 1271 批（工作包 15，[03-07-03-01](plan-tree/03-07-03-reports.md#03-07-03-01)，1 批，本地已验）。** 接第 974 批的删除范围和第 1248 批的报表包。第 1270 批复现两表删除回执与目录刷新都成功，但仍有原键却报成功。主仓 main 改前干净，三端同 `f752e78c0ee63071b35dc00c7fde5fe6571a2173`，根类型检查退出 0。限报表包、原管理页、相关用例及交接。确认后按原报表键和版本范围核当次授权可见结果，目录分页不能代替原键查询。回读矛盾或失败只重读，原回执未知仍只核原提交。定向、跨层与合并验收。不触及引擎或正式业务写入。

- **实际缺口**　继承第 974 批已验证的确认前后二次版本范围、第 1248 批两表保存与第 1270 批的矛盾回读。报表头目录按页显示，原名称也可能被修改。改前挂载原管理页验证 6 项失败，包括原报表仍在、改名后被筛选隐藏、原版本仍在、原版本改挂、新增关联版本和目录失败后缺重读入口。包内再复现缺版本归属却未拦截。
- **职责和交接**　[原页面](../src/views/features/integration/report/ui/report-management-page.vue#L328)在标记前捕获本人原执行域、实例、原报表键和全部授权版本键。沿原两表 DataView 同批提交。[报表包](../packages/spark-report/src/report-deletion.ts#L25)在保存流程完成两表刷新后，复用[独立原键查询](../packages/spark-data/src/data-view/data-view-query-scope.ts#L37)再核报表头，保留原筛选。按未附加筛选的完整版本目录核键与归属，拒绝缺项、错域与迟到响应。未新增接口、权限推断、持久副本或第二写入通道。
- **两条恢复路径**　[未取得原回执](../tests/runtime/application/report/report-management-page.multi-record-failure.test.ts#L150)保留原批、按原键核实，不凭目录空判成功。[已收回执但回读失败](../tests/runtime/application/report/report-management-page.multi-record-failure.test.ts#L185)或[仍见原对象](../tests/runtime/application/report/report-management-page.multi-record-failure.test.ts#L218)时，[重读删除结果](../src/views/features/integration/report/ui/report-management-page.vue#L91)锁住新编辑，只刷新原两表并复核。冲突保留，纠正后恢复，不新增保存。原授权范围内不再可见不能证明物理清除或生产环境已生效。
- **定向验收**　初轮用例误读了上一例的页面消息，调整为观察本次消息，另将回读成功与删除成功的提示分开。补[核验途中换源、额外筛选、原键改挂、缺失归属](../packages/spark-report/src/tests/report.test.ts#L38)。报表包与根类型、改动文件 ESLint、文件规模通过，定向 8 文件 153 项通过。跨层 `pnpm run verify:cross-layer packages/spark-report/src/tests/report.test.ts tests/runtime/application/report/report-management-page.multi-record-failure.test.ts` 退出 0，包内 8/8，挂载管理页 82/82。首轮 verify:dist 在代码生成规则处退出 1，页面从报表包具名导入 9 项。改为直接通过报表包统一入口引用，未修改门禁。修正后 verify:ai-codegen 检查 2,972 文件通过，跨层 8 和 82 项与相关定向 37 项通过。公共入口沿用原导出路径，补导入验证，已核生成清单、DeletionTarget 分片及四项成员。再从构建后的两个公共入口复验版本改挂，拦截后改正，前后两次独立查询均使用同一原键，临时视图均已释放。生产构建中报表页引用报表包分块，原键查询和重读操作均保留。

- **合并验收**　定版 `pnpm run test:run --maxWorkers=4 --silent=true` 根 933 文件 20,305 项，`pnpm run test:packages:run --maxWorkers=2 --silent=true` 十五包 206 文件 3,512 项。两项退出 0，测试范围有交集。调整宿主导入前启动的首轮根测试虽为 933 文件 20,305 项通过，仍以修正后的完整复验为准。独立包及测试输入未变，复用该次包内结果，修正后根测试单独验收。
- **构建与引用**　`pnpm run generate:class-model-surface`、`pnpm run verify:dist`、`pnpm run build` 退出 0。类型、lint、规则及 ClassModel 5 文件 66 项通过，清单与 1,912 个分片同构建逐件一致，说明缺口 0。保留两项模型工厂提示、94 项页面待审和分块、混合导入提示。重扫主项目 TypeScript 与 Vue 脚本直接引用 1,498 组，375 组仅类型。15 包各自清单内的工作区依赖与总计划一致。报表包仍有 4 个主项目直接消费者，包间 37 组依赖、516 组文件引用。
- **反向核对**　沿第 1217 批审核和第 1263 批逐项证据，按文件名核 93 份计划，263 个末级项均落入八项交付。本次涉及 I-03、I-07。核 19 个包项目的 87 项、217 处计划源码引用。另核 5 项组合宿主，未加入公共包分母。对照 15 包的 66 项、163 处源码定位与 147 处证据，保留 35 项本地接通、27 项部分接通、4 项缺交付。原报表管理的回读缺口已消除，未增加正式产物或交付结论。下一步按[四处交付缺口](#appworks-package-lines-1263)及[工作包矩阵](#工作包矩阵g2-本地范围已确认)收取原批终态、独立接收与正式服务合同，仅在有新事实时恢复相关项。未操作实服数据。

**版本交接**　产品提交 `1446522ab410367271e2dd078f1ddae1598aa576` 经 git ls-remote 独立回读 origin/main、gitlab/1031、github/master 一致。按[构建指纹](#appworks-build-digests)核 2,352 个文件和 44 个入口引用，整包及四个反例通过。`artifacts/appworks-implementation-takeover` 留存按路径和原字节逐项回读的 `1446522ab-release-dist.zip`（7787099 字节，SHA-256 `2325e2ea98231889174b9a0b684edd725284a6f85f36158cecda34ef9a7a32eb`）和 `1446522ab-acceptance-forms.zip`（SHA-256 `0b12c389efd256a8123c0b8c3553d44385603fca97ad8b381de82c17ca722fb9`）。模板均未填报，未部署。无本批临时脚本或解包目录待清理。

<a id="appworks-snapshot-identity-1270"></a>

**2026-12-21 第 1270 批（工作包 11、20，[03-06-09-02-01](plan-tree/03-06-09-02-file-reference.md#03-06-09-02-01) 与 [04](plan-tree/03-06-09-02-file-reference.md#03-06-09-02-04)，1 批，本地已验）。** 主仓 main 改前干净，三端同 `37a2f51fdfb2aa4da0879dff8b127d43d278239c`，根类型检查退出 0。第 1247 批已统一目录识别，工具预览仍把空串、01、1e1 当 0、1、10 读取。15 万条历史在取最大值时栈溢出，工具与场景各自解析历史及核对回执。限定文件包、原工具与场景快照消费、包依赖、相关测试及交接。核非规范输入不发请求，零号可读，长目录与重复或错名时的分配及原次只读恢复，定向、跨层、合并构建验收。保持发布指针和原场景编号类型，不代替实服证明。

- **消费差异**　[工具预览](../src/platform-adapters/page-delivery/page-tool-file-dataview.ts#L343)曾把空白读成 0、补零读成 1、指数文本读成 10。[工具原视图](../tests/app/dev/page-tool-file-operations.test.ts#L410)、[错名目录与重复回执](../tests/app/dev/page-tool-file-operations.test.ts#L425)和[场景恢复](../packages/spark-project-model/src/tests/scenario/scenario-version-history.test.ts#L4)改前 3 项失败，另证[负编号仍能拼发布文件名](../packages/spark-project-model/src/tests/page/page-tool-publication-version.test.ts#L16)。裸文件、版本 0、旧导航指针与现有发布证明保持各自语义。
- **公共能力**　[文件包](../packages/spark-files/src/snapshot.ts#L23)只接受非负安全整数及其原样十进制文本。扫描混合目录仍跳过其他文件，收到已限定单文件的目录则必须[逐条核原名、编号和唯一性](../packages/spark-files/src/snapshot.ts#L44)。按最大编号顺序扫描取下一号，15 万条倒序项已验，工具适配在 0 至 149999 的目录上得到 150000__script.js，捕获处即停，未实际上传。历史上限仍可读，不再分配新号。项目模型直接声明文件包依赖，场景和发布文件共用原命名入口，补 TS 路径、包测试别名与根导入验证。
- **失败与恢复**　[版本目录](../src/platform-adapters/resources/repository/project-tool-version-resource.ts#L69)核限定范围，恢复仍须捕获原查询行及原页面身份。[创建工具快照](../src/platform-adapters/page-delivery/page-tool-file-dataview.ts#L352)先核目录，歧义时零上传。已发后重复项不确认，纠正后核原编号及原文，合计一次上传。[场景核验](../packages/spark-project-model/src/project/project-workspace.ts#L594)同号异名时保持未知，接续仅回读原次。无跨来源事务，候选编号不预留，服务侧并发、持久引用及撤权另验。
- **定向验收**　初轮测试的多余右括号和字符串拼接已改。8 文件 375 项通过，发布指针 1 文件 13 项通过。两包及根类型、改动源码 ESLint、文件规模通过。`pnpm run verify:cross-layer packages/spark-files/src/tests/snapshot.test.ts tests/app/dev/page-tool-file-operations.test.ts` 退出 0，文件包 5/5、工具消费者 56/56。首轮模型生成检出 SnapshotEntry 漏说明，补首次声明后重生并核版本字段、文件名、Schema、构建声明及项目模型导入。构建的 file-resource-registry 从 platform-adapters 导入并在投影目录行前调用同一核验函数。

- **合并验收**　定版 `pnpm run test:run --maxWorkers=4 --silent=true` 根 933 文件 20,295 项，`pnpm run test:packages:run --maxWorkers=2 --silent=true` 十五包 206 文件 3,507 项，含文件包 2 文件 10 项，项目模型包 12 文件 452 项。两项退出 0，范围重叠。生产与测试指纹未变。
- **构建**　`pnpm run generate:class-model-surface`、`pnpm run verify:dist`、`pnpm run build` 退出 0。根类型、lint、规则及 ClassModel 5 文件 66 项通过，清单和 1,911 个分片与产物逐件一致，说明缺口 0。保留两项模型工厂提示、94 项页面待审及构建分块、混合导入提示。TypeScript 与 Vue 脚本重查主项目直接引用 1,498 组，其中 375 组仅类型，包间 37 组依赖涉及 515 组引用。新增项目模型到文件包，工作区和发布文件均从包入口导入。
- **范围和接续**　按平铺计划文件名核 93 份计划、263 个末级项，八项交付去重后无遗漏。文件节点关联 I-02、I-05、I-07。逐项核 66 条功能、163 处计划源码引用、147 处对照证据，仍为 35 项本地接通、27 项部分接通、4 项缺交付。独立核到[报表目录](plan-tree/03-07-03-reports.md#03-07-03-01)在两表回执与刷新均返回成功时，仍可见原键却提示删除成功。用当前页面删除逻辑、已构建报表包和本地返回记录复现，下一项工作限元数据原键回读，不推断报表引擎合同。

**版本交接**　产品提交 `04c8ec8e655d26233126774c3cca20fd95769e1f` 经 git ls-remote 独立回读 origin/main、gitlab/1031、github/master 一致。按[构建指纹](#appworks-build-digests)核 2,351 个文件和 44 个入口引用，整包及四个反例通过。`artifacts/appworks-implementation-takeover` 留存按路径和原字节逐项回读的 `04c8ec8e6-release-dist.zip`（7784789 字节，SHA-256 `b314b3741c0fc423e6fcb3d933f4efb7a07a313e8301bbfac1edeb69bfbb5046`）和 `04c8ec8e6-acceptance-forms.zip`（SHA-256 `0ff52bb7f960c4e3492f1966c14103473626f780951d6b2ef9bf6c307caa27fc`）。模板均未填报，未部署。无本批临时脚本或解包目录待清理。

<a id="appworks-numbering-records-1269"></a>

**2026-12-21 第 1269 批（工作包 08，[03-06-08-02-01](plan-tree/03-06-08-02-number-allocation.md#03-06-08-02-01)，1 批，本地已验）。** 主仓 main 改前干净，本地和三端均为 `5cbcf29a154e5b05e4d371e947b07db34a49e4f4`，根类型检查退出 0。第 1251 批已拦截缺列和组合内重复。新增事实为显式空键与原查询同前缀的正式记录相冲突时，投影仍按新增返回可写。混合批次只按非空键查询，未覆盖待新增前缀。只复开组合与正式分配记录的对应。限编号包、原初始化查询与投影、相关测试及计划和验收记录。首次读取不能把已有记录当新记录，回读不能以部分或有歧义的记录证明保存，纠正后仅复核原次。保留旧记录空节点、正式权限和原键，按定向、跨层和合并构建验收。第 1252 批实服样本仍待编号方，未重开领号与部署。

- **反例**　同一设计的顺序段已有前缀 B，组合却显式给空键。单一新增、混合新旧、旧数据节点为 null 或空串四种情况都进入可编辑投影。保存时若同前缀再出现另一正式键，旧实现仍报告成功。改前 5 项测试均失败。编号服务没有提供原次领号核验，不用领号请求复现此问题。
- **分工**　[编号包](../packages/spark-numbering/src/initialization-records.ts#L26)按已保存的设计限制本批范围。查原键时不能漏掉已改挂的行。查前缀时只取当前顺序段和允许保留的旧版空节点，不因同前缀把记录改挂或补成正式键。空组合不查询整条规则。主项目的[原分配视图](../src/platform-adapters/resources/structured-config/data-code/initialization-resource.ts#L60)按包给出的条件读取，未读全即停止。[投影](../src/platform-adapters/resources/structured-config/data-code/initialization-projection.ts#L39)先核每个原键、字段可读性和归属，再从这次查询取得 Code 字段或新增权限。没有新增 API 或写入口。
- **消费与恢复**　[首次读取](../tests/runtime/page/structured-config/data-code/initialization/resource.test.ts#L163)发现占用时不建行，原接口补回正确键后只显示同一条正式记录。[保存后](../src/platform-adapters/resources/structured-config/data-code/initialization-resource.ts#L123)沿同一查询复核，不能用单条正确值掩盖第二条记录。[回读反例](../tests/runtime/page/structured-config/data-code/initialization/resource.test.ts#L180)保留待核，冲突未解除时复查仍报错，纠正后确认，期间只提交一次。另核[总数缺失、前缀不可见和空组合](../tests/runtime/page/structured-config/data-code/initialization/resource.test.ts#L196)。
- **验证边界**　改动文件 ESLint、文件规模、编号包与根类型检查通过。初轮定向 8 文件 108 项，增补后资源文件 24 项。跨层 `pnpm run verify:cross-layer packages/spark-numbering/src/tests/numbering.test.ts tests/runtime/page/structured-config/data-code/initialization/resource.test.ts` 退出 0，编号 28/28、主项目资源 24/24。原公共入口、workspace 依赖、TS paths、Vite 和 Vitest 均复用，已补根导入测试。生成后核清单、CodeInitializationRecords 分片、Schema 和主项目引用。正式过滤行为、并发唯一性、不可见记录及跨企业重开仍由服务方证明，本地过滤只核本次允许读取的记录。未部署或写入真实编号。

- **合并验收**　定版 `pnpm run test:run --maxWorkers=4 --silent=true` 根 932 文件 20,288 项，`pnpm run test:packages:run --maxWorkers=2 --silent=true` 十五包 205 文件 3,502 项，含编号包 1 文件 28 项。两项退出 0，覆盖 test:all 两段，范围重叠。按 15 包逐项核对，测试与生产源码指纹未变。
- **构建**　`pnpm run generate:class-model-surface`、`pnpm run verify:dist`、`pnpm run build` 退出 0。类型、lint、规则及 ClassModel 5 文件 66 项通过，清单、1,911 个分片与构建逐件一致，说明缺口 0。保留两项模型工厂提示、94 项页面待审及分块和混合导入提示。主项目资源分块引用编号包的查询和身份核对。TypeScript 与 Vue 脚本重查 1,497 组主项目与包的文件引用，其中 375 组仅类型。编号包仍为 12 个主项目文件，包间 36 组依赖涉及 513 组文件引用。
- **计划范围**　按计划树文件名核 93 份计划、263 个末级项，八项交付去重后无遗漏。本节点涉及 I-02 数据、I-05 启用范围和 I-07 复用。沿第 1268 批核 66 项功能、163 处源码定位和证据区 147 处行号，本次补已接通功能的本地反例，仍为 35 项本地接通、27 项部分接通、4 项缺交付。编码服务方须交本人可读的已存规则，核同范围跨页、并发写入、原查询撤权及独立重开。正式领号、整方案删除和服务端唯一性未签收。

**版本交接**　产品提交 `2ea3cbd5226805d7520c7c2a781fdc228006282a` 经 git ls-remote 独立回读 origin/main、gitlab/1031、github/master 一致。按[构建指纹](#appworks-build-digests)核 2,351 个文件和 44 个入口引用，整包及四个反例通过。`artifacts/appworks-implementation-takeover` 留存按路径和原字节逐项回读的 `2ea3cbd52-release-dist.zip`（7784828 字节，SHA-256 `c9d7bd1b3bf2bff968ce8b72aaab2879f88555c3bf965f9ed373aaebe1a596d6`）和 `2ea3cbd52-acceptance-forms.zip`（SHA-256 `06adfdb09891fb735598a0b1ed556c195f43727f4bb653c9128d66f6eb0eb80e`）。模板均未填报，未部署。无本批临时脚本或解包目录待清理。

<a id="appworks-planning-revision-1268"></a>

**2026-12-21 第 1268 批（工作包 02、20，[03-02-03-02-02、03](plan-tree/03-02-03-02-ai-candidates.md#03-02-03-02-02)、[03-02-04-02-05](plan-tree/03-02-04-02-design-adoption.md#03-02-04-02-05)、[03-03-03-02-02](plan-tree/03-03-03-02-node-invocation.md#03-03-03-02-02)，1 批，本地已验）。** 主仓 main 改前干净，三端同为 `4506534d538cca63199828878ce8e92ca22acc02`，根类型检查退出 0。第 1159 批已核项目资料变更，第 1168 批核蓝图调用值，第 1265 批核工具来源。原页面决定只在读取时比较材料。工作区实测单次更换附件能拦截，两次检查之间改回相同引用、改回项目需求或调用目标仍被接受。只重开原次审查的有效性。限项目模型包、蓝图及页面策划消费者、对应回归与原记录。原项目材料与目标路径按实际修订失效，同版重载、无关节点及未采用的备用资料不影响决定。按定向、跨层、合并及构建验收关闭。无新增写入、发布和审批授权。

- **业务和复现**　蓝图审核人确认的是本轮材料及调用。曾在批准前改写节点说明再恢复，仍可进入加载。原蓝图确认后附件改回、页面审查后项目附件、祖先材料、目标附件或调用目标改回，原决定都没有失效。改前两组定向运行分别留下 5 项与 1 项失败。一次更换后立即读取能拦截，说明只在读取时比值会漏掉两次读取之间的修订。
- **公共责任**　[项目模型](../packages/spark-project-model/src/blueprint/project-blueprint-node.ts#L256)在编辑和重绑时分别记录节点身份与材料、调用目标与逻辑绑定的变化。仅目标检查调用，祖先检查路径和材料。模型名重排保留，重复次数改变失效。根节点未提供的[项目资料](../packages/spark-project-model/src/project/project-blueprint.ts#L169)实际改变才记录，未采用的备用资料不影响决定。记录限本工作区，不写入蓝图、不代替服务版本或个人许可。
- **主项目消费**　[蓝图策划](../src/services/project-planning/project-planning-ai-runner.ts#L237)在首发前核原节点。按命令核正式投影时仍允许已批准的名称或说明变化，确认后[另取回读版本](../src/services/project-planning/project-planning-ai-runner.ts#L587)。[页面设计](../src/services/page-design/page-design-agent-workflow-binding.ts#L74)只核目标与祖先，沿用[工作台](../src/views/features/application/application-function-management/ui/blueprint-state/dev-state-ai-workflows.ts#L323)原次来源。失效时发布读取拒绝旧决定，新读取为空，用户草稿保留，未上传或重提。
- **验证**　包级 typecheck、根 typecheck、改动文件 ESLint、6 文件 354 项均通过。跨层 `pnpm run verify:cross-layer packages/spark-project-model/src/tests/project-model.test.ts tests/app/dev/dev-state-page-file-closed-loop.batch.test.ts` 退出 0。[模型](../packages/spark-project-model/src/tests/project-model.test.ts#L43) 25/25、[工作台](../tests/app/dev/dev-state-page-file-closed-loop.batch.test.ts#L428) 80/80。另核[审批期间和确认后](../tests/app/services/project-planning-ai-runner.test.ts#L421)直接编辑、同版重载和无关节点。独立实例实测 4 种变动拒绝、同版重载接受。
- **引用与恢复**　用 TypeScript 及 Vue 脚本重查 15 包。主项目 1,497 组文件与包的直接引用，375 组仅类型，包间 36 组依赖涉及 512 组文件与包。调用比较迁入[原包类](../packages/spark-project-model/src/blueprint/project-blueprint-node.ts#L183)，原入口和依赖保持。删除宿主 `src/services/project-planning/blueprint-invocation.ts` 前核对三端所载 `4506534d538cca63199828878ce8e92ca22acc02`，以 git show 按原路径恢复，Git 文本按 LF 比对，blob `9634d81c69355da06d3cfa52128a58c3f85ae1b2`。已将两处索引转向项目模型，原测试仍在。
- **计划与缺口**　沿第 1217 批反向审核，按文件名数字顺序核 93 份计划、263 个末级项。八项交付分别覆盖 41、98、156、51、144、109、89、78 项，去重后无遗漏。本次核 I-02 原需求、I-03 应用建设，I-06 沿用节点引用，不新增工单证明。复核 66 条功能、163 处实现引用与证据区 147 处行号，修正原审查、回读和报表保存的定位。仍为 35 项本地接通、27 项部分接通、[4 项缺交付](#appworks-package-lines-1263)。跨会话交接须由需求与文件服务提供同一正式材料版本、原写入键和独立回读。未作实服写入、正式发布或租户授权。

- **合并验收**　定版 `pnpm run test:run --maxWorkers=4 --silent=true` 根 932 文件 20,280 项，`pnpm run test:packages:run --maxWorkers=2 --silent=true` 十五包 205 文件 3,501 项，含项目模型 11 文件 450 项。两项退出 0，覆盖 test:all 的两段，范围重叠。按 15 包逐项核对。合验与交付的源码、测试一致。
- **生成与生产构建**　`pnpm run generate:class-model-surface`、`pnpm run verify:dist`、`pnpm run build` 退出 0，覆盖类型、lint、规则及 ClassModel 5 文件 66 项。清单、1,910 个分片与构建逐件一致，说明缺口 0。核对节点的两个检查方法、项目资料修订只读属性与宿主，工作台和 spark-app 产物均保留三者。沿用两项模型工厂提示。过滤表达式走 DataViewFilter.parse，场景按标识和正文构造 ScenarioViewConfig，未增加无调用的别名。另有 94 项页面待审和构建分块、混合导入提示。

**版本交接**　产品提交 `3212b60ffc4301959aac4912ba87d1cc036e02d6` 经 git ls-remote 独立回读 origin/main、gitlab/1031、github/master 一致。按[构建指纹](#appworks-build-digests)核 2,350 个文件和 44 个入口引用，整包及四个反例通过。`artifacts/appworks-implementation-takeover` 留存按路径和原字节逐项回读的 `3212b60ff-release-dist.zip`（7781880 字节，SHA-256 `56f6511564bf1da10872ff7503f9e636d98d80d42e2602a732648c6554a68b34`）和 `3212b60ff-acceptance-forms.zip`（SHA-256 `72839e791e6066d8a91c5098dbefa2e4cb3ec807d2097598e113543727ba304a`）。模板均未填报，未部署。无本批临时脚本或解包目录待清理。

<a id="appworks-workflow-links-1267"></a>

**2026-12-21 第 1267 批（工作包 10、[03-07-02-01](plan-tree/03-07-02-workflow-approval.md#03-07-02-01)、[03-07-06-02-01](plan-tree/03-07-06-02-process-instance.md#03-07-06-02-01)，1 批，本地已验）。** 主仓 main 改前干净，三端同为 `d20cd3ef46c625d33349d41ed2239db9b750a6da`，根类型检查退出 0。按[重复连线复现](#appworks-process-graph-gap)只重开第 937、999 批之间的输入来源判断。流程包负责有向端点、环和遍历顺序，宿主保留原视图、权限、节点位置、条件与提交。连线维护、输入候选及校验、单节点与整流试跑在同一路径拒绝重复。不同来源汇合仍按原顺序提供一次输出，投影按明示移除的边计算，无关支路不扩大校验。改动限流程包、直接消费者、回归、既有计划和记录。完成跨层、合并回归及构建核验后关闭。无建行、领号、正式触发或跨人办理。

- **改前差异**　第 937 批已覆盖连线编辑，第 999 批核过整流回执。两条不同键的连线同时从 START 指向 QUERY，编辑和整流拒绝，原输入却先按上游节点去重，仍提供 START.code。原定义、字段权限和输入值未变。工作区用例改前实测错误提示为空，未阻止采用。只重开此判断。
- **公共职责**　[流程包](../packages/spark-process/src/workflow-graph.ts#L30)接收正式视图核过的有向端点，保留键的原始类型和顺序。新增检查重复及反向路径，输入逆向按祖先顺序给出来源，整流从起点按首次到达顺序检查。两条支路引用同一来源时只列一次，同一有向端点重复时拒绝采用。保留无关支路、删除投影、连线原键排除及数字键与字符串键的区别。
- **主项目接收**　[连线编辑](../src/platform-adapters/resources/structured-config/workflow-definition/connectors.ts#L62)继续核原键、端点位置、修改字段和写权限。[查询输入](../src/platform-adapters/resources/structured-config/workflow-definition/fields/query-inputs.ts#L73)核原视图、正式归属与投影后调用流程包，查询与共享模型字段、合并来源、删除预览和单节点输入沿用这一结果。[整流试跑](../src/platform-adapters/resources/structured-config/workflow-definition/execution/execution-context.ts#L83)仍按完整节点集、条件和必经分支办事。构图不触发业务写入，原保存与回执路径不变。
- **定向验收**　[主项目复现与恢复](../tests/runtime/page/structured-config/workflow/fields-output/workflow-query-inputs.test.ts#L81)核输入候选清空、改值及单节点输入拒绝，原连线不被自动删除。去掉重复边后恢复原候选。流程目录、公用入口和包内路径 80 文件 1,575 项通过。根、spark-process 类型检查退出 0。变更 TS 首轮 lint 有 4 项数组类型及非空断言错误，修正后退出 0。`pnpm run verify:cross-layer packages/spark-process/src/tests/workflow-graph.test.ts tests/runtime/page/structured-config/workflow/fields-output/workflow-query-inputs.test.ts` 包内 3/3、宿主 14/14 通过，退出 0。`pnpm run generate:class-model-surface` 生成 1,911 份分片，说明缺口 0。清单已列流程图和三个消费者。WorkflowLink 分片中 source、target 均必需，键类型取自源码泛型。三个函数由原包根入口导出并经导入测试核对。

- **构建和反向核对**　`pnpm run verify:dist` 含包构建、类型、lint 和规则，ClassModel 5 文件 66 项通过，保留模型规范 2 项警告与页面 94 项待审。`pnpm run build` 保留分块及混合导入提示。两项退出 0。生产构建的连线面板、查询输入和运行时均引用同一 spark-process 分块。清单与 1,911 个分片逐件核对相同。TS、Vite、Vitest 与主项目依赖原已指向该包根，无新增子路径。按[代码落点 P16](../docs/architecture/code-map/README.md#project-p16)核对三个引用。5 处计划引用随源码移动，原语句未变。
- **计划与余项**　接续第 1217 批反向审核，按数字段重算 93 份计划、356 个节点和 263 个末级项。八项交付覆盖全部末级项，分别 41、98、156、51、144、109、89、78 项，跨点不相加。本次字典关联 I-02、I-05、I-07，技术流程关联 I-03、I-07。沿原表核对 15 包、66 项、163 处源码定位和 147 处行号，35 项本地接通、27 项部分接通、4 项缺交付。归属无遗漏不能作为交付签收。四项分别待导入方提供按原批逐行目标键、审批方提供决定与后继任务对应、报表引擎提供生成任务和原件版本、下游按原版本独立访问。技术工作流的建行领码、执行结果和正式人员交接仍由服务方确认。未部署、未登录实服或操作真实业务。

- **合并回归**　按 `test:all` 的两个入口执行，`pnpm run test:run --maxWorkers=4 --silent=true` 根 932 文件 20,274 项，含第 1266 批拆分后的字典测试和本批流程路径测试。`pnpm run test:packages:run --maxWorkers=2 --silent=true` 十五包 205 文件 3,500 项，其中 spark-process 2 文件 9 项。两项退出 0，范围重叠。定版源码与测试指纹未变。逐包用例数与[主项目消费表](#appworks-package-function-review)一致。

**版本交接**　产品提交 `84421d5803924464ed56eb78837bab83794416ad` 经 git ls-remote 独立回读 origin/main、gitlab/1031、github/master 一致。按[构建指纹](#appworks-build-digests)核 2,351 个文件和 44 个入口引用，整包及四个反例通过。`artifacts/appworks-implementation-takeover` 留存按路径和原字节逐项回读的 `84421d580-release-dist.zip`（7782514 字节，SHA-256 `c9232a8dfb51a06959b070d36489e3588c7deadacf628be5c83f4e1954470ef3`）和 `84421d580-acceptance-forms.zip`（SHA-256 `7b79c0ec85180d96cfdce37b0583376abcfd534cd89105b2bafdaf40c9fa1051`）。模板均未填报，未部署。无本批临时脚本或解包目录待清理。

<a id="appworks-dictionary-origin-1266"></a>

**2026-12-21 第 1266 批（工作包 06、[03-06-02-01](plan-tree/03-06-02-dictionary.md#03-06-02-01)、[03-06-07-02-02](plan-tree/03-06-07-02-resource-references.md#03-06-07-02-02)，1 批，本地已验）。** 主仓 main 改前干净，三端同为 `187bfe4b13f3af2b8f25bc21a333ceb1f8ec0f19`，根类型检查退出 0。第 884、885、1249 批已核原编码、删除和候选比较，未包括原定义被单独刷新后仍用旧条目改显示名、扩展字段、设置排序和新增。本批限定参考数据包、字典实际消费者及回归与现有记录。沿原定义和条目查询复现，提交前失效保留草稿且零派发，确认后变化不冒认新归属，普通条目排序和部分结果改名称仍可用。定向、跨层、合并验收通过即关闭。整删、正式引用裁决及实服业务均不变。

- **复现**　[字典数据维护](plan-tree/03-06-02-dictionary.md#03-06-02-01)由目录打开独立实例，使用本地 HTTP 夹具。定义 D1、条目 E1 的原归属可读。改名称后仅刷新定义，返回同键、另一应用。修复前点“保存数据”仍派发了一次旧草稿。排序仍可用，AI 会话也能打开。改前宿主 7 项、包内 1 项失败，接入页面前另核按钮与候选会话 2 项失败。
- **归属与提交**　[参考数据包](../packages/spark-reference-data/src/dictionary/workspace.ts#L518)以原定义查询和可读所属应用为准，不要求共享来源与登录应用同名或同键。新增、排序、名称和扩展字段保存、候选上下文共用检查。改编码和删除还按原条目范围核验。保留部分结果单改名称及当前显示顺序。保存后[核原视图与分项总数](../packages/spark-reference-data/src/dictionary/workspace.ts#L484)。原提交结果未知时只查原次。已确认但重读时发现归属变化，保留确认并提示勿重发。
- **接收与恢复**　[字典工作区](../src/views/features/data-platform/structured-config/data-dictionary/ui/dictionary-data-page.vue#L60)向[三文件动作](../src/views/features/data-platform/structured-config/data-dictionary/ui/entries-tool/script.js#L25)提供失效状态。旧草稿不套用新定义标题，编辑、保存、排序和 AI 候选暂停，[适配器](../src/platform-adapters/resources/structured-config/dictionary/resource.ts#L107)在会话、取上下文、预检和追加时复核。保留显式核验与重读，未确认时不能丢弃或重发。[目录实页](../tests/runtime/page/dictionary/dictionary-catalog.workspace-host.test.ts#L307)旧改动在、写入 0 次。[丢回执和回读换应用](../tests/runtime/page/dictionary/workspace-definition-origin.test.ts#L35)核本地日志最终已执行，显式重读后仍只写 1 次。
- **定向验收**　根和 spark-reference-data 类型检查、变更 TS 的 ESLint、字典与蓝图选项 9 文件 238 项均退出 0。`pnpm run verify:cross-layer packages/spark-reference-data/src/tests/reference-data.test.ts tests/runtime/page/dictionary/dictionary-catalog.workspace-host.test.ts` 包内 5/5、宿主 11/11 通过，退出 0。`pnpm run generate:class-model-surface` 生成 1,910 个分片，说明缺口 0。清单指向字典工作区，分片声明 entryDefinitionCurrent 为布尔值，原生页和适配器均读取。

- **门禁与合并回归**　首次 `verify:dist` 在文件大小门禁失败。将 7 项新增场景按原定义与提交归属独立成 [workspace-definition-origin.test.ts](../tests/runtime/page/dictionary/workspace-definition-origin.test.ts)，原文件恢复改前内容。未调整基线。`pnpm run verify:dist` 重跑退出 0，含 ClassModel 5 文件 66 项。保留 AI 模型规范 2 项警告和页面 94 项待审。`pnpm run build` 退出 0，保留分块与混合导入提示。字典数据页、运行时与参考数据包的构建分块均包含原定义状态，清单及 1,910 个分片逐件与生成结果相同。
- **测试范围**　按 `test:all` 的两个入口执行，`pnpm run test:run --maxWorkers=4 --silent=true` 根 930 文件 20,263 项。全量启动后测试文件拆分，根统计未收集新文件。另用 `pnpm exec vitest run tests/runtime/page/dictionary/workspace.test.ts tests/runtime/page/dictionary/workspace-definition-origin.test.ts --maxWorkers=1 --silent=true` 复验拆分后两个文件 122 项。`pnpm run test:packages:run --maxWorkers=2 --silent=true` 十五包 204 文件 3,497 项，含参考数据 1 文件 5 项，均退出 0。按实际收集分列，范围有重叠。定版产品源码及配置指纹未变。
- **反向核对**　按 I-07 核公共能力、I-02 核原数据范围。计划和 66 项分表中 19 处引用随源码移位，原语句未变。复核 15 包、163 处实现引用和分表证据区 147 处行号，保持 35 项本地接通、27 项部分接通、4 项缺交付。沿用其他交付点的有效证据。字典整删仍需服务方补完整依赖、条件与分项回读，未登录实服、未操作真实数据、未部署。后续按[已复现的流程连线问题](#appworks-process-graph-gap)接续。

**版本交接**　产品提交 `458f0d042fdf794451c4ed5b142666f2ff7219f2` 经 git ls-remote 独立回读 origin/main、gitlab/1031、github/master 一致。按[构建指纹](#appworks-build-digests)核 2,350 个文件和 44 个入口引用，整包及四个反例通过。`artifacts/appworks-implementation-takeover` 留存按路径和原字节逐项回读的 `458f0d042-release-dist.zip`（7780578 字节，SHA-256 `9a3c81183dd47ffba0f2316450ccd808ff695737281478eb7869767364b57d7f`）和 `458f0d042-acceptance-forms.zip`（SHA-256 `5b3a76e09ad7d412ff7e89e875b24b640f712f1324c7266cb19ade040aa4de0f`）。模板均未填报，未部署。无本批临时脚本或解包目录待清理。

<a id="appworks-process-graph-gap"></a>

**工作包 10 的流程重复连线**（改前复现，见[第 1267 批解决记录](#appworks-workflow-links-1267)）　[03-07-06-02-01](plan-tree/03-07-06-02-process-instance.md#03-07-06-02-01) 要求定义与试跑对同一组正式连线采用一致约束。第 937 批已验证连线保存拒绝重复，第 999 批已覆盖整流后继。按[查询输入夹具](../tests/runtime/page/structured-config/workflow/fields-output/workflow-query-inputs.test.ts)在内存装配工作流 W，保留 START→QUERY 的原边 E，再增加独立键 E2 指向同一对端点。查询仍提供 START.code，输入校验接纳，单节点试跑仍提供 START 组。连线保存和完整试跑均要求端点对唯一。反向边构成环时原查询能拒绝。范围限原图已读部分的判断及消费者，不依赖新建领号、正式触发或结果服务。

<a id="appworks-tool-origin-1265"></a>

**2026-12-21 第 1265 批（工作包 20、[03-02-03-02-07](plan-tree/03-02-03-02-ai-candidates.md#03-02-03-02-07)、[11](plan-tree/03-02-03-02-ai-candidates.md#03-02-03-02-11)，1 批，本地已验）。** 第 1230 批核过脚本实参，第 1244 批核过定义提交范围。第 1263 批对账发现，执行记录有轮次和调用号，编辑器、各文件候选和场景原键结算未取得对应来源。本次只重开此段。主仓 main 改前干净，三端同为 `f746543d576e5922a369742c23e401d898c7e8e5`，改前根类型检查退出 0。限 spark-ai 工具派发、原蓝图策划和页面设计宿主、人工审查与对应回归及记录。以同轮多次工具写入能逐文件、逐定义键核对原次，人工稿和只读调用不冒认，原审批及保存条件不变，跨层与合验通过为出口。不改服务、不写真实业务。

- **业务与复现**　[I-03](plan-tree/03-02-03-02-ai-candidates.md#03-02-03-02-07) 的接收人要知道每份待审稿来自哪次工具操作。第 1230、1244 批已验的参数和定义范围继续有效。正式页面设计定义与本地工具轮次中，第一次脚本同时写规则和脚本，第二次只改脚本。正文正确，审查时却只能查到共同请求。会话和页面 9 项、蓝图拒绝再采纳和审查 3 项在改前失败。
- **公共包与主项目**　[工具循环](../packages/spark-ai/src/agent/tool-loop/tool-call-executor.ts)固定轮次、轮内序号、调用号和登记工具名，交给原会话历史、运行实例和回调。来源不带脚本、参数或行内容，调用号仅用于配对本轮记录。[工作流装配](../src/services/ai/agent-workflow-bindings.ts)把来源绑定到该次编辑门面。[策划运行器](../src/services/project-planning/project-planning-ai-runner.ts)按真正进入写入阶段的命令集合取回采纳候选及来源，前一稿被拒绝、同名候选和后续调用不能替换。蓝图回读后把来源交给同工作区页面策划。已确认再失败时仍展示原调用，禁止重发。
- **逐对象消费**　[页面运行器](../src/services/page-design/page-design-ai-runner.ts)只把改变正文的调用按文件记录，同一调用修改多次只列一次，读、同文写和完成动作不占用来源，恢复原稿后重新计。交付只给仍属本轮的候选关联来源。[工作台](../src/views/features/application/application-function-management/ui/blueprint-state/dev-state-ai-workflows.ts)展示每份文件的改动来源并纳入人工决定摘要，沿用原发布清单比对。[场景交付](../src/services/page-design/page-design-inline-delivery.ts)按原表、命名视图和原类型键对照本轮草稿和日志，撤回重编不带回旧来源，未变更的人工行不进本批。行来源不推断逐行成功，不修改分项、权限、提交内容或核验策略。
- **验证**　六个文件定向执行 419 项通过，含工具拒绝再采纳、同轮多次写入、撤回、人工覆盖及确认后失败。根和 spark-ai 类型检查、变更文件 ESLint 均通过。`pnpm run verify:cross-layer packages/spark-ai/src/tests/workflow-host/agent-complete-domain-action.test.ts tests/app/services/page-design-ai-runner.test.ts` 包内 32/32、宿主 84/84，退出 0。`pnpm run generate:class-model-surface` 退出 0，核对工具、运行上下文、两个宿主及交付分片，成员说明缺口 0。`pnpm run verify:dist` 覆盖包构建、类型、lint 和规则，含 ClassModel 5 文件 66 项，退出 0，保留模型规范 2 项提示和页面 94 项待审。`pnpm run build` 退出 0，保留分块及混合导入提示。应用域功能管理入口产物包含策划、文件和定义行的原次处理，构建清单及 1,910 个分片与生成目录逐字节一致。

- **合并回归**　按 `test:all` 的两个入口分别执行。`pnpm run test:run --maxWorkers=4 --silent=true` 根 930 文件 20,261 项，`pnpm run test:packages:run --maxWorkers=2 --silent=true` 十五包 204 文件 3,496 项，含 spark-ai 38 文件 372 项，均退出 0。两处范围重叠。定版源码及测试指纹未变。核对计划树和分项表受影响的 339 处引用，303 处行号移动，其中改写的派发与采纳语句按原职责重新定位。
- **反向核对和余项**　按[八项交付](plan-tree/00-appworks-plan.md#八项交付的证据边界)回查。应用建设从原工作流定义、工具、工作区和候选追至决定及本地回执，能力复用涉及蓝图、文件和场景定义。未增加保存路径，未改人员、发布或运维合同。沿用[逐项对照](#appworks-package-lines-1263)的 66 项，35 项本地接通、27 项部分接通、4 项缺交付。本批消除调用来源丢失，03-02-03-02-07 仍须建设方和服务方在同一正式修订下核原提交键、逐项回读及跨会话独立接收。未获新外部证据，不以本地工具号替代服务端键。未登录实服、未部署、未写真实业务。

**版本交接**　产品提交 `48cc73fd412c98da3732328a4ccaff9f14e1a789` 经 git ls-remote 独立回读 origin/main、gitlab/1031、github/master 一致。按[构建指纹](#appworks-build-digests)核 2,350 个文件和 44 个入口引用，整包及四个反例通过。`artifacts/appworks-implementation-takeover` 留存按路径和原字节逐项回读的 `48cc73fd4-release-dist.zip`（7779885 字节，SHA-256 `282cc93fcb081a1f7d54ec9f994ffcbcfab5edeaa215f1ccc0d8e35be76401e8`）和 `48cc73fd4-acceptance-forms.zip`（SHA-256 `acb624b5bad826b9d8a0e701d32f1506b08b55f768936df88b43a5ea62025def`）。模板均未填报，未部署。无本批临时脚本或解包目录待清理。

<a id="appworks-catalog-recovery-1264"></a>

**2026-12-21 第 1264 批（工作包 05、[03-04-05-02-05](plan-tree/03-04-05-02-data-execution.md#03-04-05-02-05)，1 批，本地已验）。** 从第 1263 批的分项核验追至服务器管理。第 1246 批已验库、表新增及服务器编辑原次，未覆盖注册已确认而列表过滤、未见原键或编辑后续失败。命令仍走普通保存，页面按查询报错推断回读阶段，未见原键仍可点确定和测连。main 改前干净，三端同为 `8780e2b458ab8a4a4fb17059b21beccbb3cfa5a7`，根类型检查退出 0。限原 SPARK Data 单条合同、三个目录适配、服务器工具及其用例、原计划和证据。复现后统一按原次核验，确认后只读原键，不能借用其他实例、改变原筛选或再次派发。定向、跨层及合验通过即关，不触及在服业务。

- **同批删除与按键回读（本地已验）**　服务器确认框仅存名称，派发时重新取选择，原删除待核或回读仍见目标也无专用恢复。核对同源库、表、视图删除的原行回执和读取状态。限工作包 05 的实际消费者及数据包单主键独立查询。要求原对象不能转移，确认后读完整结果，读不到总数或读回他键不证明删除；待核与重读各不重写。

- **差异与复现**　[原登记](../src/platform-adapters/resources/database/server/view-ops.ts#L145)改前 5 项失败。正常与丢失回执在筛选外都不能交接，核验重新进入普通保存，目录尚未看见新行时仍显示确定。未观测到重复注册请求。[撤权](../tests/runtime/page/database/server/catalog.test.ts#L81)另复现 1 次错误派发，改后为 0，未提交可取消，已发命令仍能查原次。[删除](../tests/runtime/page/database/server/service-management-page.test.ts#L327)改前 3 项失败，显示第一行后换选会删除第二行，丢失回执及确认后仍见原键均无恢复动作。均为本地夹具。
- **接收路径**　[数据包按键核对](../packages/spark-data/src/data-view/data-view-query-scope.ts#L37)先核正式单列主键和原查询来源，在接纳前核原生键；不继承页面筛选或展示权限。读全且唯一命中才算可见，缺总数、换来源、复数和他键均拒绝。查空只说明当次授权范围未见。原视图、选择和草稿保留，临时视图退出即释放。[目录新增与编辑](../src/platform-adapters/resources/database/catalog/catalog-save.ts#L48)共用单条回执与原次核验，新增回读只认正式映射。服务器、库、表、视图及表关系的[目录删除](../src/platform-adapters/resources/database/catalog/object-view-ops.ts#L68)共享原键恢复。未确认只核验，确认后重读不重发。库目录原测试以再次调用普通保存伪造核验，改用丢失回执的实际 DataSet 和一次写入、一次原键核验。没有删除物理库表。
- **修正与验收**　首次合验发现筛选后原选择丢失及上一例消息残留，改为仅恢复目录中仍有的原键并核本次新消息。首次跨层暴露文本列会把数字键转为文本，转为在原查询返回时先核键。删除待核测试改为核本次新成功消息和最后请求的目标键。根类型与数据包类型通过，目录、公共入口定向 22 文件 632 项通过，追加撤权反例后 `pnpm run verify:cross-layer packages/spark-data/src/tests/query/read-scope/record-presence.test.ts tests/runtime/page/database/server/catalog.test.ts` 包内 6 项、主项目 36 项，均退出 0。文件大小及定向 lint 通过，未扩基线。
- **合同与构建**　`pnpm run generate:class-model-surface` 生成 1,910 份分片，2,576 个类索引，成员说明缺口 0。按清单核对回执键、目录身份与原键说明。独立导出函数不进入 ClassModel 的类成员表，核根入口声明和 ESM 实际调用，分别验证唯一命中、查空、未报总数、他键及释放。沿用数据包主入口，未新增子路径或依赖。按主项目改动的 9 个 TS／Vue 模块比对，仅目录删除从类型转为运行引用，15 包仍是 1,491 组，逐项表核 66 项、163 处定位。
- **阶段出口**　`pnpm run verify:dist` 退出 0，包括包构建、类型、lint、规则和 ClassModel 5 文件 66 项。保留模型规范 2 项提示和页面 94 项待审。追加注册权限检查后对定版再跑根类型和两处相关 ESLint，均退出 0。按 `test:all` 的两段分别执行，`pnpm run test:run --maxWorkers=4 --silent=true` 930 文件 20,259 项，`pnpm run test:packages:run --maxWorkers=2 --silent=true` 15 包 204 文件 3,496 项，均通过且范围重叠。其中数据包 78 文件 1,961 项。全量前后文件指纹一致。`pnpm run build` 退出 0，保留原分块和混合导入提示。按 vue-page-build 核企业域服务器、库、表和视图三个入口均引用共用目录逻辑和两种恢复动作。清单和 1,910 份分片逐字节一致。与第 1263 批归档相比，去掉生成时间后仅目录保存及服务器两份分片内容变化。
- **反向核对**　沿[八项交付](plan-tree/00-appworks-plan.md#八项交付的证据边界)和[逐功能对照](#appworks-package-lines-1263)定位本次影响，补 03-04-05-02-04、05 同一目录办理链的授权、核验和恢复。已复现问题均在本地关闭。15 包仍为 35 项本地接通、27 项部分接通及 4 项缺交付，按[原合同缺口](#appworks-package-lines-1263)分别取证。未操作真实数据。服务方仍须按同一企业、本人的原始请求和正式主键，在重新开页及下游核在服登记和撤销范围。正式部署、有效默认应用成员、双企业工单授权、可读编号样本沿原条件接续。

**版本交接**　产品提交 `e289c41d08b63b41f439df04e7dbb5f448f129be` 经 git ls-remote 独立回读 origin/main、gitlab/1031、github/master 一致。按[构建指纹](#appworks-build-digests)核 2,350 个文件和 44 个入口引用，整包及四个反例通过。`artifacts/appworks-implementation-takeover` 留存按路径和原字节逐项回读的 `e289c41d0-release-dist.zip`（7777197 字节，SHA-256 `555231830213d86b8458d3112e7ff93b649cedd01d3f979ee4a75e9cab8e84f5`）和 `e289c41d0-acceptance-forms.zip`（SHA-256 `36084d3a1c15dbe05d3b32f8b206645295d02934323088df03fba02536d50c6f`）。模板均未填报，未部署。无本批临时脚本或解包目录待清理。

<a id="appworks-package-review-1263"></a>

**2026-12-21 第 1263 批（工作包 05、公共包 03-04-05-02-03／04，1 批，本地已验）。** 按本次 15 包 66 项委托逐条对照。主仓 main 干净，三端同为 `6e4424a677b316f8d7be23b04c399cbdc2351215`，改前根类型检查退出 0。第 1246 批已验库表新增回执与原次核验，未覆盖首次提交时的父查询。三个目录各判加载和空闲，新增表可直接读取父库原字段，库、表的只读归属未在派发前复核。限 DataView 查询状态、数据库目录适配与对应消费者用例、原节点和证据。要求复现失效、不可读和改绑，确保在途变化只撤本次暂存、提交前拒绝且保留可取消草稿，核原次与回读不重发。按文件名逐条登记功能及边界，定向、跨层与合验通过即关，不操作在服业务。

- **同批文件交接（工作包 12、13，03-06-09-02、03-07-05-02，本地已验）**　第 1247 批已核原件上传与字节回读。沿调用继续查到 PDF 发起和 Excel 发布释放只复核部分回执字段，富文本也单独核路径。限文件包、三个原适配及用例。要求能拒绝改名、改大小或换域，恢复只核原次，不据同名推断内容，不重传。与目录合并验收。

- **核对范围**　[66 项逐条记录](#appworks-package-lines-1263)按 15 个计划文件顺序核输入、接收、失败分支和 163 处原定位。主项目 TypeScript、声明及 Vue 脚本按文件及目标包去重，含新增的目录适配共 768 个文件、1,491 组引用，其中 129 个文件仅类型使用。导入数量只描述引用范围。[新增父项检查](../src/platform-adapters/resources/database/catalog/catalog-parent.ts#L20)进入库、表两个正式适配。
- **库表**　改前十个新场景中九个失败，同键重查已有保护。[数据包](../packages/spark-data/src/strategies/query/read-result-delegate.ts#L203)统一判断正式查询是否可开始下一项操作，保留各目标动作许可。[新增表](../src/views/features/data-platform/database-management/table-and-view/ui/use-table-and-view-objects.ts#L121)暂存后重核，失效只撤本次。首次提交前拒绝改绑、父级选择或原值变化，保留可取消草稿。[确认后恢复](../tests/runtime/page/database/catalog/table-view-ops.test.ts#L352)只查原键，不向已切换的目录插入目标。
- **文件**　改前四个新场景全部失败。[文件包](../packages/spark-files/src/upload-attempt.ts#L58)统一原名、原生大小、回执和执行域复核。三个入口各查正式命令和可读路径。[Excel](../src/platform-adapters/api/platform/resources/semi-structured/excel-import/template-upload-resource.ts#L117)在释放原件前复核独立采用依据，[PDF](../src/platform-adapters/resources/semi-structured/pdf-inspect/upload-resource.ts#L72)在任务及字节复查前后核同一行。富文本沿原命令领取已核图片路径。
- **主项目调用**　主项目 639 个文件包含值引用，605 个文件至少一组导入在输出模块图中命中且保留非零代码。新增目录适配、三目录操作及三类上传适配均命中。首次在解析 Vue 后才指定生产环境，431 份资产有 243 份不一致，弃用该轮统计。先指定生产环境再载入编译器和 Vite，内存重建的 431 份输出与 dist 全部逐字节一致。此证据不表示所有导出函数均已在生产调用。
- **修正与复核**　初轮服务器原行变化时抛出底层错误，改为禁用新增并保留原查询错误。目录重查后的独立回读不应出现在新范围内，保留原列表场景另测按键查证。首轮模型发现 1 处编辑模式说明缺失，补回原库编辑含义。定向检查修正 5 条类型导入与条件问题。首次发布门禁因 DataView 超出原文件上限 2 行停止，收拢同段转调后为 2,889 行。编译后语法树逐节点一致，未放宽基线。
- **定向验证**　两个改动包的 typecheck 均退出 0。定版 `pnpm run verify:cross-layer` 两组退出 0，数据包查询 16/16 与表目录 98/98，文件包上传 5/5 与 PDF 9/9。另用 `pnpm exec vitest run` 复验库、服务器、Excel、图片及 PDF 共 5 文件 78 项通过。以上包含同一 PDF 文件，不能相加。
- **模型**　正式生成后按清单核 DataView、文件上传和三个目录相关分片，确认公开方法及返回类型，1,910 份分片，语义缺口 0。构建中的清单和全部分片与生成结果一致。相对第 1262 批归档，10 份模型分片有增量，均对应本批生产源码。

- **全量差异**　首轮根项目 929 文件中 928 通过，20,244 项中 2 项失败。均为 PDF 上传未确认时误用了信息不符提示。恢复未确认提示，保留元数据不符的单独错误，未降低原断言。上传与初始化 2 文件 35 项通过。
- **公开入口**　用 Node 从两个包的正式 ESM 导入运行隔离样例。查询 9 行中返回 1 行，当前可用且未读全，执行域失效或实例释放后不可用。命令模拟一次派发、两次原件读取，拒绝换名、大小转文本和失效执行域。
- **合并验收**　`pnpm run verify:dist` 退出 0，含包构建和 verify 全套类型、lint、规则及 ClassModel 5 文件 66 项，保留既有模型工厂 2 项提示和页面 94 项待审。定版 `pnpm run test:run --maxWorkers=4 --silent=true` 929 文件 20,244 项通过。`test:all` 的包段 `pnpm run test:packages:run --maxWorkers=2 --silent=true` 15 包 203 文件 3,490 项通过。包段与根测试重叠，提示调整仅涉及主项目。`pnpm run build` 退出 0，保留大分块和 CodeMirror 混合导入提示。
- **交接**　沿[八项交付](plan-tree/00-appworks-plan.md#八项交付的证据边界)核包、配置、主项目入口、失败与恢复。沿用第 1246～1248 批的目录回执、原文件字节和独立包分工。两类复现缺陷已消除。按[四处缺口](#appworks-package-lines-1263)分别等导入服务、审批服务、报表引擎及文件服务交付可判定的合同。未操作在服数据，未增加包或改变业务分母。

**版本交接**　产品提交 `177d58f7a090c9f539b6365558264f069cee5969` 经 git ls-remote 独立回读 origin/main、gitlab/1031、github/master 一致。按[构建指纹](#appworks-build-digests)核 2,349 个文件和 44 个入口引用，整包及四个反例通过。`artifacts/appworks-implementation-takeover` 留存按路径和原字节逐项回读的 `177d58f7a-release-dist.zip`（7775421 字节，SHA-256 `5997223f384cbdb32f2816b5772f4b03f70733ae91a7b92d74714f503e38473d`）和 `177d58f7a-acceptance-forms.zip`（SHA-256 `68f4e1d9f26332bde8cb4bfe2f8410ed59bce5cf511bc5e17f3daf00a4297722`）。模板均未填报，未部署。无本批临时脚本或解包目录待清理。

<a id="appworks-draft-recovery-1262"></a>
**2026-12-21 第 1262 批（I-03，工作包 01、20，WO-07，03-05-05-02-01-13-04，1 批，本地已验）。** 主仓 main 干净，三端同为 `4c6f8d61ea425d9bad54510ca983e12770dfd623`，改前根类型检查退出 0。第 670、1261 批已核回执与版本，页 11 原请求用例始终有可打开的本人草稿。新差异在当前草稿的读取依赖。首次未办可能查全零行，编辑器前置导致原办理也无法查询。反向核对还发现按钮核顶层证明，未消费附带的当前稿比对证明。限编制宿主、发布入口、页 11 脚本、直接用例与交接。要求完整原键、可读项目及本人指定草稿精确读全零行时，仅能核原次。未读全、无权、失效或换人不得降级，版本对照过期必须撤下。普通编辑仍须有本人原行，禁止创建、重发、写入或修改在服配置。用实际工具及原命名视图复现，定向、跨层及合验通过即关。

- **差异与修复**　改前实际挂载 3 例和组合结果 1 例失败。发布页收到完整原请求，本人指定草稿查询精确读全零行，保留可读项目和两次原查询的证明，复用数据包 isCompleteResult(0) 与组件包 supportsCommand。只可按原定位查询 SaveReceipt，区分已保存、明确未办和未知。缺原键、不完整或失败的查询、隐藏字段、附加筛选均不能转为此入口。真实草稿出现、原查询换代、换人、切企业或实例释放后旧结果失效。没有新增模型、草稿或写入口。当前稿对照与原回执一起展示时，两份证明都须有效。单独核原回执不依赖本地编辑。
- **定向与模型**　首次补测发现异常摘要在视图查询前才被拒绝，改为入口与原回查共用格式校验。5 文件 138 项通过。定向 lint 的可选链和模板表达式两项已修复，复验与文件大小通过。两次 `pnpm run verify:cross-layer` 分别为数据包读取完整性 53 项和组件包命令 9 项，均与同一编制宿主 57 项通过，退出 0。`pnpm run generate:class-model-surface` 生成 1,909 份，语义缺口 0。按 manifest 核 ContentAuthoringHost 两个 open 签名和 ContentReceiptScope 的 6 个必需字段，原生编制仍只交有原行的编辑绑定。
- **合并与产物**　`pnpm run verify:dist` 退出 0，15 包源码未变，含 verify 的类型、lint、规则和 ClassModel 5 文件 66 项。保留既有模型工厂 2 项提示、页面待审 94 项。`pnpm run test:run --maxWorkers=3 --silent=true` 929 文件 20,226 项通过。test:all 包段按输入复用，AI 包消费模型，独立重跑 38 文件 372 项通过，其余 14 包复用第 1260 批 165 文件 3,116 项，与根测试重叠。`pnpm run build` 退出 0，保留大分块与 CodeMirror 混合导入提示。清单和 1,909 份模型分片逐字节一致。与第 1261 批比对，4 份分片变化，均对应本次改动。
- **接续**　依[八个交付点](plan-tree/00-appworks-plan.md#八项交付的证据边界)核受影响的编制、页面装配与公共包消费。沿用 15 个包的分工。无当前草稿时的原保存查证已在本地接通。正式部署、原请求留存、同版工具与场景、本人查询以及后继采用仍待发布和服务方举证。未改变其他受阻项，未发现已具备条件的剩余独立工作令。

**版本交接**　产品提交 `80a492e9a790ee4e007c9f507bb2153b340b0132` 经 git ls-remote 独立回读 origin/main、gitlab/1031、github/master 一致。按[构建指纹](#appworks-build-digests)核 2,348 个文件和 44 个入口引用，整包及四个反例通过。`artifacts/appworks-implementation-takeover` 留存按路径和原字节逐项回读的 `80a492e9a-release-dist.zip`（7772441 字节，SHA-256 `6885d732f404b5dc37ad49b6f5ad8e7e6a23e09b806050838e035db0664db69d`）和 `80a492e9a-acceptance-forms.zip`（SHA-256 `5feaf47a3461b65ea9efff84908fdd6fc50672b23ac2be89efb251c7911b7484`）。模板均未填报，未部署。无本批临时脚本或解包目录待清理。

**页 11 交接**　前端静态包包含宿主校验，页面规则另由发布服务装载。同目录 `80a492e9a-page11-tool-source.zip`（SHA-256 `7f42706b9467a9b44af62bd7551af52322c252dc246e1a0f23329d3c0e8253dc`）按产品提交的 Git 原文 LF 提取并逐件比对，含 rule.json、script.js、style.css。仅供发布方核对工具源。正式接入须与获准场景、发布清单和指针一起验证，按实际发布字节取证。独立实例核本人草稿精确查空后只查原请求，未办、未知和已办以原回执为准。核切人、切企业、重新读取后旧结果停用，重查零写入。不能仅由静态包推断页面版本已启用。

<a id="appworks-authoring-receipt-1261"></a>
**2026-12-21 第 1261 批（I-03，工作包 01、20，WO-07，03-05-05-02-01-13-04，1 批，本地已验）。** 主仓 main 干净，三端同为 `b7451d7a149e7a12c5bbe5b0d86c42c1df6d9ae1`，改前根类型检查退出 0。第 670 批已验证原保存视图和版本比对，第 1260 批收紧按钮必填项，但页 11 原保存预期旧版可不带，动作未声明空版本，宿主将缺项和数组强制转成字符串。原结论缺少新草稿及可选单值参数到原视图的验证。限页 11 规则、编制宿主、直接用例和交接。以同一命令入口区分无旧版、明确版本和不合法的单值输入，保留允许多值的新增节点清单。要求原请求可独立重查，不匹配不得确认，无重发，定向和合并回归通过即关。保留项目、本人草稿和原回执的独立查询约束，不改服务及在服文件。

- **差异与修复**　改前规则漏传 null，首次保存的已保存和未知状态均取不到原回执。传入两个版本还会被拼成一个含逗号的版本，误配另一条原办理。沿用标准组件的路由默认值和数组保真，页 11 声明无旧版，编制宿主按原标识检查六项命令。可选首批、候选头、原表、采用与保存的单值标识不能传数组，新增节点清单保留多值。项目、作者或草稿不可读时不放宽宿主准入。未增加公共接口。
- **实测**　改前 5 项失败，其中 4 项复现上述差异，候选预演反例初版漏调动作。补实派发并区分本次弹窗与正在关闭的上一次弹窗。5 文件 122 项通过。路由、真实页 11 三文件与发布池接隔离查询，按同项目、草稿、会话作者、原请求键和摘要读取 SaveReceipt。已有版本和无旧版分别覆盖已保存、未知。回查可重复且零保存，明确未保存保留终态引用，原版本不符不确认。`pnpm run verify:cross-layer` 标准按钮 9 项和编制页 11 项通过，退出 0。
- **合并与产物**　`pnpm run verify:dist` 退出 0，15 包无输入变更。包含 verify 的根类型、lint 及规则，ClassModel 5 文件 66 项通过。保留模型工厂 2 项提示、页面待审 94 项。`pnpm run test:run --maxWorkers=3 --silent=true` 929 文件 20,210 项通过。test:all 的包段与第 1260 批输入相同，复用独立执行 203 文件 3,488 项，范围重叠。`pnpm run build` 退出 0，保留大分块及 CodeMirror 混合导入提示。清单与 1,909 份模型分片逐字节一致。入口脚本包含单值核对，页面规则由发布方交付。
- **接续**　按[包项目明细](#appworks-package-function-review)及[八个交付点](plan-tree/00-appworks-plan.md#八项交付的证据边界)复核实际影响。通用参数解析仍归组件包，首次保存的版本含义归编制工具。15 包位置及依赖未变。页 11 本地输入缺口已关闭。正式保存、原次终态和下游采用仍待服务与发布方提供同版工具、原查询与获准样本。静态构建和夹具不能证实上线。未发现其他已有实施条件的本地工作令。

**版本交接**　产品提交 `a39d580807ecd8510d6b925ed8ace683b93e4f12` 经 git ls-remote 独立回读 origin/main、gitlab/1031、github/master 一致。按[构建指纹](#appworks-build-digests)核 2,348 个文件和 44 个入口引用，整包及四个反例通过。`artifacts/appworks-implementation-takeover` 留存按路径和原字节逐项回读的 `a39d58080-release-dist.zip`（7771112 字节，SHA-256 `1f7cd5bbbaed700f4b0f539a8c28462d222538bdda6586e9f7677b1ae3335e47`）和 `a39d58080-acceptance-forms.zip`（SHA-256 `154b27ea413e3761dd157e2c850203c47da24ea152cd7835dcd2f8f9f7958caa`）。模板均未填报，未部署。无本批临时脚本或解包目录待清理。

**页 11 交接**　前端静态包包含宿主校验，页面规则另由发布服务装载。同目录 `a39d58080-page11-tool-source.zip`（SHA-256 `82f93e61a5cf48380b4dbd1a95f68125d55da415416f5d5c81638a966b3d0b4f`）按产品提交的 Git 原文 LF 提取并逐件比对，含 rule.json、script.js、style.css。仅供发布方核对工具源。正式接入须与获准场景、发布清单和指针一起验证，按实际发布字节取证。独立实例以本人原项目、草稿及请求核无旧版、已有版、保存未知及回执不符，重查不得再次提交。不能仅由静态包推断页面版本已启用。

<a id="appworks-submission-route-1260"></a>

**2026-12-21 第 1260 批（I-03，工作包 01、20，WO-07，03-05-05-03-02、04-03-01，1 批，本地已验）。** 主仓 main 干净，三端同为 `5da192f0597599337adfacc8aff33920d89630dc`，改前根类型检查退出 0。第 685 批要求回查链接中的原请求键、试次不能再交动作 51 办理，第 1247 批保留路由重复值，第 1259 批按命令来源启用。新差异是重复参数为数组，单值比较不能识别原办理，标准按钮也会将数组当成有效单值。限同次路由条件、标准按钮与命令合同、原递交宿主、页 13 本地规则、直接测试及交接。兼核首次递交未指定撤回目标时的严格 JSON 输入。用路由器、原规则、发布池和本地提交观察点复现。退出时要求原标识不明、沿用原键或试次均零提交，独立新计划、原回查与同页其他办理不受牵连，跨层和合并回归通过。不变更原查询、服务决定、权限、在服版本及真实业务数据。

- **复现与修复**　原规则用相同请求键或不同试次的重复值、缺少原试次、空摘要四种移交复现。带撤回目标时，按钮和宿主直调各能到达本地提交观察点。另两种沿用原键或试次的单值请求已被宿主拒绝，按钮仍可点。普通首次递交因撤回目标为 undefined 未通过严格 JSON 校验，提交次数为零。按[标书验收](plan-tree/03-05-05-03-bid-acceptance.md#验收标准)核原线索和新计划，无撤回时显式传 null。由[标准组件](plan-tree/04-03-actions.md#验收标准)统一核单值路由和同名命令的固定动作。未给回查补造标识，未放宽 JSON 校验。
- **定向**　页 13 及组件反例先后验证 8 项不同失败。修复后 `pnpm exec vitest run` 四文件 203 项通过。`pnpm run verify:cross-layer` 组件按钮路由 9 项、标书发布页 159 项通过，退出 0。组件包、根类型检查和改动源码 lint 均退出 0。正式生成 ClassModel，语义缺口 0。直接核对清单与分片，PageCommandHost 的 supportsCommand 必填名称、可选输入和布尔返回与声明一致，按钮模型已写明重复参数处理。
- **合并与产物**　`pnpm run verify:dist` 退出 0，重建组件包、应用壳，复用其他 13 包。覆盖 verify 的类型、lint、规则，ClassModel 5 文件 66 项通过。保留原有模型工厂 2 项提示和页面待审 94 项。`pnpm run test:run --maxWorkers=3 --silent=true` 929 文件 20,204 项、`pnpm run test:packages:run --maxWorkers=2 --silent=true` 15 包 203 文件 3,488 项均通过，分别覆盖 test:all 的两段，范围重叠。`pnpm run build` 退出 0，保留大分块与 CodeMirror 混合导入提示。清单与 1,909 份模型分片逐字节一致。静态包含宿主校验，页 13 规则由发布服务按正式清单装载。工作令本地关闭，未改在服版本或业务数据。

**版本交接**　产品提交 `db7accd838829d47f7fc5b5d982ffd3bbfa5113a` 经 git ls-remote 独立回读 origin/main、gitlab/1031、github/master 一致。按[构建指纹](#appworks-build-digests)核 2,348 个文件和 44 个入口引用，整包及四个反例通过。`artifacts/appworks-implementation-takeover` 留存按路径和原字节逐项回读的 `db7accd83-release-dist.zip`（7770956 字节，SHA-256 `845b942c8a87f0be4f1e6a07f527efc5ffab76022838c49d9e9f2a17841621a9`）和 `db7accd83-acceptance-forms.zip`（SHA-256 `8b7832b65cbdd3c6c8c708311b707c27c6622fd821930ed5d03c7b4c4e386c78`）。模板均未填报，未部署。无本批临时脚本或解包目录待清理。

**页 13 交接**　前端静态包包含宿主校验，页面规则另由发布服务装载。同目录 `db7accd83-page13-tool-source.zip`（SHA-256 `0c64fd69fc790189dfff69e0a8fa09b0e5eb0a268383f1701f80d64c4c257475`）按产品提交的 Git 原文 LF 提取并逐件比对，含 rule.json、script.js、style.css。仅供发布方核对工具源。正式接入须与获准场景、发布清单和指针一起验证，按实际发布字节取证。新实例按原项目核首次递交、合并撤回、重复移交和回执未知。不能仅由静态包推断页面版本已启用。

<a id="appworks-command-support-1259"></a>

**2026-12-21 第 1259 批（I-03，工作包 01、20，WO-07，04-03-01、03-05-05-03，1 批，本地已验）。** 主仓 main 干净，三端同为 `b5be479ba0fb5e7992e0b57133c5c20041116533`，改前根类型检查退出 0。第 691、1258 批已区分可办理和待来源命令。新增差异是同一工具有宿主时，标准按钮按整页就绪，未按命令核实是否有执行入口。限运行池、渲染与命令合同、标书页 12、13、15、19 的宿主、直接测试和交接。先按发布规则挂载复现，只改可重复失败的部分。以缺来源不派发、已支持的同页操作与原结果回查保留、既有初始化和权限守卫不变、跨层与合并验证通过为出口。无正式来源的业务仍按原项待验。

- **差异与修复**　改前四次挂载及一次脚本直调均失败。页 12、13、15、19 分别有 7、8、3、4 个缺来源的按钮可点。由[组件包](plan-tree/04-03-actions.md#验收标准)提供命令宿主合同，运行池按实例传递，按钮与脚本均按命令核验。[标书宿主](plan-tree/03-05-05-03-bid-acceptance.md#验收标准)使用实际分派条件。仅改变无执行来源的交互，保留回查、有效提交、原权限与回执校验。对照第 1258 批明细，运行池新增一处对组件包的类型引用，沿用已有依赖。包间直接引用从 511 组增至 512 组，主项目仍为 1,490 组。上版构建明细只对应上版产品。
- **验证**　定向挂载、脚本、配置决定及渲染回归 4 文件 211 项通过。两次 `pnpm run verify:cross-layer` 分别执行运行池 4 项、组件 9 项，各自与同一标书页面 152 项通过，退出 0。组件包、应用壳和根类型检查均通过。首次定向 lint 的路径被合并成单个参数，改用原生参数数组后查出一处联合类型判断，已改为显式核对 undefined。正式生成 ClassModel，语义缺口 0，清单可定位 PageCommandHost，supportsCommand 参数为字符串，返回布尔值。应用壳和渲染器分片引用同一合同。
- **合并与构建**　`pnpm run verify:dist` 退出 0，重建组件包及应用壳，复用 13 包，含 verify 的根类型、lint 和规则检查，ClassModel 5 文件 66 项通过。保留原有 2 条模型工厂提示和 94 条页面待审提示。`pnpm run test:run --maxWorkers=3 --silent=true` 929 文件 20,196 项、`pnpm run test:packages:run --maxWorkers=2 --silent=true` 十五包 203 文件 3,487 项分别退出 0，覆盖 test:all 两段，范围有重叠。更新[逐包表](#appworks-package-function-review)的实测列。`pnpm run build` 退出 0，保留大分块与 CodeMirror 混合导入提示。发布清单及 1,909 份分片与生成源逐字节相同。本地工作令关闭，未写实服，未改变正式验收状态。

**版本交接**　产品提交 `a1747ec80ae8e1b1adcf1b65506358190dc77605` 经 git ls-remote 独立回读 origin/main、gitlab/1031、github/master 一致。按[构建指纹](#appworks-build-digests)核 2,348 个文件和 44 个入口引用，整包及四个反例通过。`artifacts/appworks-implementation-takeover` 留存按路径和原字节逐项回读的 `a1747ec80-release-dist.zip`（7771155 字节，SHA-256 `1be844f75d1668a2d1344906be6144515b538d33430c36160db2bc98a1881d29`）和 `a1747ec80-acceptance-forms.zip`（SHA-256 `cea728899955b083f040df5e4d1049d99d59b3a193b3c32c611df76b4caedf39`）。模板均未填报，未部署。无本批临时脚本或解包目录待清理。

<a id="appworks-package-consumers-1258"></a>

**2026-12-21 第 1258 批（I-07，01-03-02-04，工作包 01、20，1 批，补交本地构建证据）。** [包项目交付合同](../docs/architecture/appworks-project-planning/platform-capability-projects.md#5-每个包项目的交付合同)要求区分实现导入、类型、构建工具与运行注入。第 1254～1257 批的[逐包表](#appworks-package-function-review)原先仅计源码引用。沿用产品 `59d631b2c9bb3106138cee59abf0a09468d7d0c5`，主仓 main 与三个远端起点 `ee25b69bb6644a34cf82020c77f95a1a01375f68`，干净。仅补核消费者与交接，范围到 15 包、主项目、独立 Worker 及同版发布包。不改应用、配置、权限或构建规则。

- **源码与依赖**　用 TypeScript 语法树和 Vue 单文件脚本核对受版本管理的 TS、TSX 和 Vue，排除测试。统计公共入口、子入口的直接导入、再导出、字面量动态导入与类型导入。同一文件既引用值又引用类型时按值引用计。主项目 1,490 组文件与包的对应关系，包间 511 组。36 组跨包依赖与清单一致，其中审批包和批量包对数据包、组件包对项目模型包仅引用类型。目录插件不计入 15 包。
- **同版核对**　以生产模式在内存中取得 Vite 主线程和 Worker 模块图。关闭构建写盘与静态模型复制。首轮未预设生产环境，431 份输出仅 188 份一致，弃用该轮数据。加载配置前指定 `NODE_ENV=production`，沿项目 pnpm 环境重取。430 份页面资产和 `vue-page-build.json` 全部与留存 ZIP 逐字节一致。1,909 份 ClassModel 分片和清单沿用第 1257 批核对。
- **直接使用范围**　按文件去重，主项目 767 个文件中 129 个仅引类型，638 个含值引用。对后者再核 Vite 导入边与引用方输出模块的 `renderedLength > 0`，主线程保留 603 个，另有 1 个 [ClassModel Worker](../src/services/class-model-artifacts/artifact-urls.ts#L11)。15 个包均有输出代码和保留的主项目引用方。此数不证明每个导出函数都被执行，宿主按运行时注入的间接关系也不按直接导入计。
- **34 个未保留文件**　[仓内场景](../src/platform-adapters/resources/repository/scenarios/resource.ts#L77)的客户端和协议限开发环境。另 32 个是 [SmartBid](plan-tree/03-05-05-03-bid-acceptance.md#验收标准) 源文件，25 个虽经主线程解析但未保留代码，7 个未进入主线程图。局部宿主测试不能替代正式分派。按原节点核工具、来源、本人授权及独立接收，不按页号补造发布身份。
- **交接**　[逐文件明细](../artifacts/appworks-implementation-takeover/59d631b2c-package-consumers.csv)在本地发布包旁留存，2,001 行，SHA-256 `9a2626f33e3d8e778484c120997413125ed1499aa00a1c45eb9558bf7075b050`。按产品提交、包名、声明版本、计划节点、引用方、原路径和分类核对，路径均在主仓。包间记录只说明源码引用。新增记录的路径及行号已核，`pnpm run verify:docs` 通过 255 个文件，`git diff --check` 退出 0。产品和用例未变，沿用上批工程验收。未新增实服样本，两个不同应用的选版、启用、运行及退役仍按[采用节点](plan-tree/01-03-02-capability-adoption.md#验收标准)各自取证。

<a id="appworks-batch-directions-1257"></a>

**2026-12-21 第 1257 批（I-03，工作包 12，03-07-05-02-01、02，1 批，本地已验）。** 主仓 main 干净，三端同为 `2a81cafebf3d53a4390019c7118c4da226a59dfb`，改前根类型检查退出 0。第 1254 批已验证单条规则执行方向的修正。本批发现，宿主先按导入、导出方向筛选整组规则。同一节点下还有另一条规则方向无效时，宿主会提前报错，批量包无法比较修改前后的依赖。本次限批量包、原 DataSet 保存预检、直接用例与交接。先以原视图分批修复、单独更新导出映射依赖复现，再核无效改稿、下游断链、非原行和异常 JSON 均不得借此放行。不改变实际执行、权限、回执或服务范围。

- **差异与回归**　改前 2 个文件 3 项失败。两条原规则方向都不合法，逐条修正时报旧方向错误。旧错误还会阻止无关的导出修改，并掩盖删除上游规则后缺少输入字段的提示。改后由[批量包](../packages/spark-batch/src/excel-import/transform/definition.ts#L60)统一判断启用状态与查询方向。只有本次重读后原样保留的对象能隔离其旧方向错误，不能借此提供字段。同键替换须重新校验，损坏或包含重复键的 JSON 仍拒绝。宿主按选定范围重读物理列，完整前后规则均交原依赖检查。两条原规则分两次修正，每次只提交目标行，未借用未修复字段，断链时不提交并保留草稿。导出查询仍到原应用的物理字段视图。
- **验证**　五文件定向 43 项通过。调整数组类型写法并合并未启用规则的分组判断后，批量包类型和 lint、宿主定向 lint、`pnpm run verify:cross-layer` 包内 3 项和[原视图 12 项](../tests/runtime/page/semi-structured/excel-import/transform/references.test.ts#L66)退出 0。`pnpm run verify:dist` 含包构建、根类型、lint、规则和 ClassModel 5 文件 66 项。`pnpm run test:run --maxWorkers=3 --silent=true` 根 929 文件 20,190 项，`pnpm run test:packages:run --maxWorkers=2 --silent=true` 十五包 203 文件 3,485 项，覆盖 test:all。以上及 `pnpm run build` 均退出 0。保留 2 项模型提示、94 条页面待审诊断、编译选项提示与 4 条动态导入提示。
- **统计口径**　[根配置](../vitest.config.ts)已含 726 个主项目文件和 203 个包测试文件。各包用自己的配置独立运行，文件与根项目重叠。第 1254～1256 批根执行 20,186 项、包内执行 3,484 项亦分别计数，不能相加作独立用例总数。
- **构建范围**　`pnpm run generate:class-model-surface` 退出 0。1,909 个分片、3,683 个符号、2,574 个类型索引，语义缺口 0。13,449 个属性和 4,471 个方法说明非空。与 `40e4777f4` 比较，类型和组件索引一致。忽略生成时间，仅转换定义及导出来源声明的分片变化。清单和分片与生产构建逐项比对一致。两个公共函数由包构建入口直接导入验证。未调用业务服务，未证实实际导入、行键和任务结果。

**版本交接**　产品提交 `59d631b2c9bb3106138cee59abf0a09468d7d0c5` 经 git ls-remote 独立回读 origin/main、gitlab/1031、github/master 一致。按[构建指纹](#appworks-build-digests)核 2,348 个文件和 44 个入口引用，整包及四个反例通过。`artifacts/appworks-implementation-takeover` 留存按路径和原字节逐项回读的 `59d631b2c-release-dist.zip`（7770375 字节，SHA-256 `98e14b3ec4570ee815fb40d75eade1f062b87bec7cb8820aaa62167b237cda8c`）和 `59d631b2c-acceptance-forms.zip`（SHA-256 `64810450e91f7f6c5192697951062742e91804f78f936d33569ced4d13b81600`）。模板均未填报，未部署。无本批临时脚本或解包目录待清理。

<a id="appworks-report-scope-1256"></a>

**2026-12-21 第 1256 批（I-07，工作包 15，03-07-08-02-01，1 批，本地已验）。** 同主仓和基线。报表三个入口各自检查版本总数，需区分过滤后读全和原范围读全。限报表包、原场景、三个使用方及回归。退出核额外筛选、异常身份、同报表完整范围及原回读，不接入正式引擎。

<a id="appworks-package-coverage-1254"></a>

**2026-12-21 第 1254、1255 批（I-03、I-07，工作包 12、16，各 1 批，本地已验）。** 用户要求逐包从策划追到实际消费。主仓 main 改前干净，三端同为 `6a48d507a5d827bef84008fd5e787069f7c4fb55`，改前根类型检查退出 0。按文件名核 15 个运行与建设包，保留原 20 项矩阵。第 1248 批拆包后，Excel 导出物理列仍由宿主独立计算，普通退回仍用展示文本判断历史候选。按所属节点分别复现、修复和跨层验收，合并验收一次。限包、直接消费者、用例和交接记录，不改服务及业务数据。

<a id="appworks-package-function-review"></a>

**运行与建设包功能核对**　按[包项目分工](../docs/architecture/appworks-project-planning/platform-capability-projects.md)和[逐项验收表](#appworks-package-lines-1263)核对 15 个节点的 66 项功能。先按主责编号查实现、消费者、恢复与未证条件，再按包汇总。各包用例取各自最近记录，不能相加作为同一候选的全量结果。

引用文件和构建分布沿用[原统计方法](#appworks-package-consumers-1258)及原批快照。各包内按文件去重，仅类型、含值且构建保留、含值但构建未保留三项之和为该包引用文件数。同一文件可引用多个包。目录插件仅参与构建。构建保留不能证明本人实际使用。

| 节点 | 实体包入口 | 功能条数 | 本地接通 / 部分接通 / 缺交付 | 原引用文件 | 仅类型 / 构建保留 / 未保留 | 包内最近通过用例 | 本地实现和接收方 | 尚不能签收的部分 |
| --- | --- | ---: | ---: | ---: | ---: | ---: | --- | --- |
| [01-01-03-02](plan-tree/01-01-03-02-navigation-entry.md#现状与建设计划) | [spark-app](../packages/spark-app/src/index.ts) | 4 | 4 / 0 / 0 | 73 | 9 / 63 / 1 | 139 | [第 1344 批](#appworks-navigation-1344)本人菜单与隐藏设计分别核原节点、场景与原生页面来源。[第 1313 批](#appworks-navigation-mode-1313)新窗口只用当前应用的本人菜单和已保存节点，首页跳过，点击保留原节点。按应用路径解析执行域，按节点键投影本人导航，直达复核，切换即释放旧实例。运行池按实例传递命令支持范围。仅在已核发布页装配公共业务命令，复核原实例、入口和规则原文。 | 本地已验编码目录与设计页。两名用户均只读核到嵌入，未验实服弹窗、真实编码保存或跨页联合签收。其他内部引用须逐个核对。 |
| [03-02-03-02](plan-tree/03-02-03-02-ai-candidates.md#现状与建设计划) | [spark-ai](../packages/spark-ai/src/index.ts) | 12 | 9 / 3 / 0 | 30 | 14 / 16 / 0 | 378 | [第 1357 批](#appworks-ai-1357)策划重开分别核拒绝节点和未决工具项。 [第 1353 批](#appworks-ai-1353)收到答复时仍核原批和节点，不提前清除。 [第 1349 批](#appworks-ai-1349)策划材料迟回、工具指令来源和断网时的节点复查已接入工作台。 [第 1345 批](#appworks-planning-1345)纯修改共用采纳范围，原请求可接收迟到确认。 [第 1311 批](#appworks-handoff-1311)V1 按原轮次核工具分项。 [第 1310 批](#appworks-handoff-1310)移交应用蓝图后核本人实际装载的发布指针。 [第 1308 批](#appworks-handoff-1308)定时草稿可按 V1 原会话与轮次只读复查。蓝图采纳和文件候选保留实际服务轮次，场景定义按原派发查证。运行前校验与结果、工具许可、分项交接、蓝图移交、治理拦截、恢复、会话与定义采用各有接点。工作台按原修订、命令与工具调用核对候选和回传。 | 工作流编辑器按本人 V1 会话和原轮次核每个工具执行，重开只读。项目个人原件、整树命令和另一会话协议分别保留待核项。 |
| [03-03-03-02](plan-tree/03-03-03-02-node-invocation.md#现状与建设计划) | [spark-project-model](../packages/spark-project-model/src/index.ts) | 4 | 4 / 0 / 0 | 207 | 95 / 101 / 11 | 481 | [第 1353 批](#appworks-ai-1353)统一接收策划原命令的直接及迟到回执。 区分材料与调用修订，装载核声明，调用按显式场景映射输入，回传核实例。 | 节点、页面和参数的正式版本由发布方确认，原生页不补造工具。 |
| [03-04-03-02](plan-tree/03-04-03-02-identity-results.md#现状与建设计划) | [spark-utils](../packages/spark-utils/src/index.ts) | 3 | 3 / 0 / 0 | 252 | 20 / 203 / 29 | 56 | 共用类型和引用守卫区分空值与零值，响应解包保留失败和未知。视图分项由数据包核。文件内容摘要支持按字节视图的实际范围计算。 | 跨企业同键的实际隔离须由原服务证明。 |
| [03-04-04-02](plan-tree/03-04-04-02-schema-validation.md#现状与建设计划) | [spark-json-document](../packages/spark-json-document/src/index.ts) | 3 | 3 / 0 / 0 | 79 | 19 / 60 / 0 | 85 | Schema 解析引用并按路径校验，严格 JSON 往返保留原值。第 1254 批切型和显示、第 1276 批接口导入复用严格解析。 | 业务方提供外部定义及版本。兼容旧值不自动改写存档。 |
| [03-04-05-02](plan-tree/03-04-05-02-data-execution.md#现状与建设计划) | [spark-data](../packages/spark-data/src/index.ts) | 5 | 5 / 0 / 0 | 575 | 200 / 369 / 6 | 2,003 | [第 1354 批](#appworks-reference-1354)按原行撤回单字段或 JSON 成员，保留其他草稿。 装配原来源与模型合同，视图执行查询级联、编辑和原批回读。发布来源绑定和同应用跨企业切换已验本地接收。 | 有效绑定、条件提交、字段许可和跨企业来源须按原人原域取证。 |
| [03-06-07-02](plan-tree/03-06-07-02-resource-references.md#现状与建设计划) | [spark-reference-data](../packages/spark-reference-data/src/index.ts) | 4 | 1 / 3 / 0 | 19 | 2 / 17 / 0 | 145 | [第 1354 批](#appworks-reference-1354)字典定义按原归属区分删除、受限和缺项，异常只复查。 [第 1350 批](#appworks-dictionary-1350)各来源独立核对，写后任一来源未读全只允许重读。 [第 1346 批](#appworks-reference-1346)同类重码按原定义识别，冲突来源独立恢复。 [第 1311 批](#appworks-handoff-1311)区分历史引用版本与现行绑定。 [第 1310 批](#appworks-handoff-1310)绑定回执后复读原版定义。 [第 1308 批](#appworks-handoff-1308)本人可见目录查已有登记。视图当前版参与选择与派发复核。维护页和 AI 共核字典定义、编码及回执，蓝图重读选项。Excel 再选与保存前复核已存引用的原库关系及输出，换表核原应用、库、表及字段。维度中心按当前字典类型核已有映射的父链和循环。来源集合与字段映射按原绑定核完整范围，分别核父候选和目标及版本。主窗与事件、协议共用原绑定身份及版本检查。来源绑定复核原定义键、版本和有效期，规则及模型约束共用期间检查。启用前按固定编码核唯一有效定义，原批次重试拒绝换版。目录删除核原行、定义期间及映射、结果、规则与事件的引用范围。选择与保存前按原 AppId 核字典定义，原键同名换应用时拒绝。字典值按原类型核可见性及唯一性。 | 核原值、版本和绑定消费。字典删除、逐项停用、绑定版本和业务发生时的节点版本分别认定。 |
| [03-06-08-02](plan-tree/03-06-08-02-number-allocation.md#现状与建设计划) | [spark-numbering](../packages/spark-numbering/src/index.ts) | 3 | 3 / 0 / 0 | 13 | 2 / 11 / 0 | 31 | 核正式分配、原方案回写与设计占用。已领未写可重开处理，不重领，已存分段删除前同时查流水和业务分配。 | 需核正式分配登记、原人读取、并发及保留策略，未开放整套规则注销。 |
| [03-06-09-02](plan-tree/03-06-09-02-file-reference.md#现状与建设计划) | [spark-files](../packages/spark-files/src/index.ts) | 4 | 4 / 0 / 0 | 16 | 0 / 15 / 1 | 21 | 上传、登记、只读及解除分别办理。方案核正式内容摘要与可见关联，只解除本笔。 | 实服需核模板登记、并发更新和撤权。项目 DOCX 的修订归属另按 AI 02 核。 |
| [03-07-05-02](plan-tree/03-07-05-02-batch-results.md#现状与建设计划) | [spark-batch](../packages/spark-batch/src/index.ts) | 4 | 2 / 2 / 0 | 17 | 1 / 16 / 0 | 63 | [正式导入和原件复核](#appworks-excel-1361)由批量包、编辑器及业务页共同交付。文件、分表、目标与原件定位分别核实，PDF 凭原请求和上传键复查。 | 原次逐行写入、拆并和改键后的对应关系、可续办范围仍待核。PDF 另验跨人授权和服务版本。 |
| [03-07-06-02](plan-tree/03-07-06-02-process-instance.md#现状与建设计划) | [spark-process](../packages/spark-process/src/index.ts) | 4 | 1 / 3 / 0 | 9 | 0 / 9 / 0 | 21 | [按原实例或后继核当前事件](#appworks-process-1362)。保存的引用和原行业务事件分开核证，条件不符停止，不补发。历史与当前分开交付。 | 实际受理与采用版本、分支、人工签收、后续业务和停发裁决分别待证。 |
| [03-07-07-02](plan-tree/03-07-07-02-decision-tracking.md#现状与建设计划) | [spark-approval](../packages/spark-approval/src/index.ts) | 4 | 2 / 2 / 0 | 10 | 0 / 10 / 0 | 16 | [第 1356 批](#appworks-process-1356)收发双方可查普通撤回，无人员结束步骤被撤回后不认作结束。 [第 1352 批](#appworks-process-1352)同一决定多次查证沿用原分支对应的后继键，执行人不可见时不确认结束步骤。 [第 1348 批](#appworks-approval-1348)重办区分旧后继和新可见步骤，按正式连线核对双方交接。 [第 1311 批](#appworks-handoff-1311)已办传阅用原实例核模型。 [第 1310 批](#appworks-handoff-1310)按原实例查模型和并发执行人。 [第 1309 批](#appworks-handoff-1309)原业务和流程交叉核对，回读执行人及后继。 [第 1308 批](#appworks-handoff-1308)电脑和移动端均能查询普通交接的直接后继。原选项定位任务，单次决定按所选分支核返回意图。普通退回按完整历史，多个强退目标由本人选择。回读按所选节点和指定人核可见后继步骤。桌面和移动端按原步骤核普通转交、汇合、退回目标及恢复连线。六个写动作识别精确受理回包。 | 已办、传阅和详情按步骤外键独立查实例，原证据失效立即撤销交接。普通分支同人并发和双方实服消费另验。 |
| [03-07-08-02](plan-tree/03-07-08-02-report-output.md#现状与建设计划) | [spark-report](../packages/spark-report/src/index.ts) | 3 | 3 / 0 / 0 | 5 | 0 / 5 / 0 | 13 | [第 1309 批](#appworks-handoff-1309)按次生成、保存出件号及摘要，独立复取。 已发布业务页核本人标签、单据和模板版本，确认后按原行出件。接收人持原回执独立核验、下载，换件或撤权拒绝。 | 实服核子目录、留存、并发换版和实际执行模板。 |
| [04-01-03-02](plan-tree/04-01-03-02-page-runtime.md#现状与建设计划) | [spark-page-delivery](../packages/spark-page-delivery/src/index.ts) | 5 | 5 / 0 / 0 | 3 | 1 / 2 / 0 | 2 | 发布包核清单、快照与原次。原生与配置装载、调用、布局事件、重核以及退出分别由运行池、项目模型和组件消费。 | 正式发布指针、原生版本与实际装载须独立核对。 |
| [05-01-03-02](plan-tree/05-01-03-02-component-interactions.md#现状与建设计划) | [spark-component](../packages/spark-component/src/index.ts) | 4 | 4 / 0 / 0 | 232 | 20 / 212 / 0 | 536 | 目录扫描与运行登记分开。按实例绑定命名视图，字段消费读写状态，事件按原行和生命周期执行。[按钮与脚本](#appworks-command-support-1259)按命令核验执行来源，按[固定动作标识](#appworks-submission-route-1260)区分同名命令。导航和桌面区分同形异值。 | 隐藏、脱敏、只读和撤权的正式结果由当次查询提供。 |

<details>
<summary>引用、构建和包内复验的原批证据</summary>

- 引用及调用变化见 [1263](#appworks-package-review-1263)、[1264](#appworks-catalog-recovery-1264)、[1265](#appworks-tool-origin-1265)、[1266](#appworks-dictionary-origin-1266)、[1267](#appworks-workflow-links-1267)、[1268](#appworks-planning-revision-1268)、[1269](#appworks-numbering-records-1269)、[1270](#appworks-snapshot-identity-1270)、[1271](#appworks-report-delete-1271)、[1272](#appworks-pdf-task-1272)、[1273](#appworks-operation-handoff-1273)、[1276](#appworks-dialog-controls-1276)、[1277](#appworks-excel-input-1277)、[1278](#appworks-dictionary-consumers-1278)、[1279](#appworks-physical-sources-1279)、[1280](#appworks-partial-1280)、[1281](#appworks-joins-1281)、[1282](#appworks-contracts-1282)、[1283](#appworks-delivery-1283)、[1284](#appworks-connections-1284)、[1285](#appworks-integration-1285)、[1286](#appworks-import-log-1286)、[1287](#appworks-planning-files-1287)、[1288](#appworks-dimension-validity-1288)、[1289](#appworks-rule-activation-1289)、[1290](#appworks-directory-check-1290)、[1291](#appworks-directory-save-1291)、[1292](#appworks-definition-version-1292)、[1293](#appworks-dictionary-hierarchy-1293)、[1294](#appworks-source-collections-1294)、[1296](#appworks-source-handoff-1296)。例如[目录删除](../src/platform-adapters/resources/database/catalog/object-view-ops.ts#L68)调用数据包独立回读。
- 分包复验见 [1311](#appworks-handoff-1311)、[1310](#appworks-handoff-1310)、[1309](#appworks-handoff-1309)、[1308](#appworks-handoff-1308)、[1307](#appworks-handoff-1307)、[1306](#appworks-handoff-1306)、[1305](#appworks-template-digest-1305)、[1304](#appworks-scope-1304)、[1303](#appworks-business-file-1303)、[1302](#appworks-local-integration-1302)、[1300](#appworks-agent-turn-binding-1300)。第 1304 批包含当时未提交的模板摘要改动。各批沿用结果与当次复验范围分开核对。
- 更早的逐批统计可用 `git show 7b4042f7facf75da7e037796bbb24436276413cb:notes/data-space-retirement-ledger.md` 查“运行与建设包功能核对”。

</details>

<a id="appworks-package-lines-1263"></a>

#### 公共包逐项验收表

按计划树文件名、文件内编号排序。编号链接到业务输入、动作、接收方和失败条件，右侧链接到本次采用的调用或停止位置。包名表示计划主责，宿主装配、其他包和正式服务也参与交付。

本表按主责编号逐行判定。已有相邻能力但无交付路径列缺交付，已有可用步骤但尚缺必要环节或合同列部分接通，主责实现、实际入口、适用的失败恢复与独立接收均有有效本地证据才列本地接通。一个编号只计一次。测试、源码或实服只读的证据边界分别登记，工程接通不替代正式签收。

接通统计以本表的判断列为准，按主责包向上汇总。对照[业务追踪表](../docs/architecture/appworks-project-planning/requirements-traceability.md)和[主责计划](plan-tree/00-appworks-plan.md#公共包剩余功能的实施与验收顺序)核接收条件。部署版本、普通成员默认应用、双企业工单及编码可读样本按[责任与恢复条件](#appworks-codex-handoff)另验。

| 计划和功能 | 主责包 | 判断 | 当前调用及未覆盖边界 | 实现或调用位置 |
| --- | --- | --- | --- | --- |
| [01-01-03-02-01](plan-tree/01-01-03-02-navigation-entry.md#01-01-03-02-01) 公共与企业入口 | spark-app | 本地接通 | 路径解析和菜单登记分开处理公共、企业和应用入口。无应用目录不补应用头，个人准入须由服务另证。 | [application-scope 24](../src/platform-adapters/application-access/application-scope.ts#L24)、[system-navigation 37](../src/platform-adapters/application-access/system-navigation.ts#L37) |
| [01-01-03-02-02](plan-tree/01-01-03-02-navigation-entry.md#01-01-03-02-02) 投影应用导航 | spark-app | 本地接通 | 按原 ID 求交，核返回的所属应用和父键。节点移组时旧分支不提升，维护组保留禁用展示。分组与隐藏任务保留各自语义，同名菜单不能替代授权。 | [blueprint-navigation-authorization 22](../src/platform-adapters/application-access/blueprint-navigation-authorization.ts#L22)、[lowcode-navigation 490](../src/platform-adapters/application-access/lowcode-navigation.ts#L490) |
| [01-01-03-02-03](plan-tree/01-01-03-02-navigation-entry.md#01-01-03-02-03) 核验直达 | spark-app | 本地接通 | T-14 · 核入口组合。本人菜单和已存蓝图核节点、目标、场景及打开方式。新窗口保留应用、节点与参数。配置工具读取后再核发布，已登记且菜单可见的 Vue 页允许嵌入应用壳。目录直接引用设计组件，隐藏子页另核原父节点、本人子功能与登记。嵌入和弹窗只向原实例回传，取消、撤权、切域或旧调用迟回均不能接管新实例。本地已验编码目录与设计页。两名用户均只读核到嵌入，未验实服弹窗、真实编码保存或跨页联合签收。其他内部引用须逐个核对。 | [本人菜单](../src/platform-adapters/resources/shared/navigation-authorization-wire.ts#L137)、[原节点查询](../src/platform-adapters/project/blueprint-node-read.ts#L133)、[直达条件](../src/platform-adapters/application-access/blueprint-navigation-authorization.ts#L56)、[菜单投影](../src/platform-adapters/application-access/lowcode-navigation.ts#L406)、[新窗口交接](../packages/spark-app/src/navigation/useNavigation.ts#L559)、[主项目开页](../tests/runtime/auth-nav/navigation/navigation-entry-identity.test.ts#L246)、[文件读后复核](../tests/runtime/page-delivery/publication/lowcode-page-publication.test.ts#L843)、[应用壳](../packages/spark-app/src/router/native-page-runtime-session.ts#L161)、[本人子功能](../src/platform-adapters/resources/shared/navigation-authorization-wire.ts#L227)、[授权视图](../src/platform-adapters/resources/shared/navigation-authorization-resource.ts#L47)、[正式引用](../src/platform-adapters/resources/structured-config/data-code/design-entry.ts#L32)、[编码目录](../src/views/features/data-platform/structured-config/data-code/ui/data-code-list-page.vue#L127)、[保存回传](../src/views/features/data-platform/structured-config/data-code/ui/data-code-editor-page.vue#L221)、[独立调用](../packages/spark-app/src/tests/native-page-runtime-session.test.ts#L19)、[入口撤权](../tests/runtime/auth-nav/navigation/navigation-entry-identity.test.ts#L91)、[取消与回传](../tests/runtime/page/structured-config/data-code/data-code-list.test.ts#L92) |
| [01-01-03-02-04](plan-tree/01-01-03-02-navigation-entry.md#01-01-03-02-04) 刷新与退出 | spark-app | 本地接通 | 守卫拒绝迟到的认证结果，运行池释放旧调用。换企业仍须用本人新会话验撤权。 | [project-navigation-guard 270](../src/services/project/navigation/project-navigation-guard.ts#L270)、[page-runtime-pool 906](../packages/spark-app/src/router/page-runtime-pool.ts#L906) |
| [03-02-03-02-01](plan-tree/03-02-03-02-ai-candidates.md#03-02-03-02-01) 限定建设意图 | spark-ai | 本地接通 | 规划绑定限制可选节点，页面运行器按设计模式检查。冲突意图不能同时发起修改。 | [project-planning-agent-workflow-binding 264](../src/services/project-planning/project-planning-agent-workflow-binding.ts#L264)、[page-design-ai-runner 218](../src/services/page-design/page-design-ai-runner.ts#L218) |
| [03-02-03-02-02](plan-tree/03-02-03-02-ai-candidates.md#03-02-03-02-02) 固定人工决定 | spark-ai | 部分接通 | T-10、T-11 · 核原决定及需求修订。工作台可按节点键多选并重新生成名称或说明，含空说明节点。父级入选不含子级，未选与拒绝项保留人工内容。独立节点可分别采纳、修订送审文字或拒绝，移动与两侧排序共同决定。多项或修订后重算清单，再确认一次。拒绝项保留原稿，页面来源限原批回读的节点。DOCX 已派发后才关窗，同一租约和修订可接收迟回。重开只提供原件复查，核对前不展示文件号。工作台按本次策划范围展示节点需求、场景和附件引用。刷新正式树后先比对原节点、材料和调用范围，换版须重开确认。个人原件可以按原键只读复查，跨次保留处理版本，失败撤下确认。个人登记不进入策划输入和采纳依据。[节点选择](../src/views/features/application/application-function-management/ui/blueprint-planning/ProjectPlanningDocumentImportDialog.vue#L45)、[原窗口](../src/views/features/application/application-function-management/ui/blueprint-state/dev-state-ai-workflows.ts#L748)、[固定选区](../src/services/project-planning/project-planning-ai-runner.ts#L511)、[局部提案](../src/services/project-planning/project-planning-agent-workflow-binding.ts#L576)、[文字差异](../packages/spark-project-model/src/io/blueprint-adoption.ts#L160)、[按需读取](../packages/spark-ai/src/agent/native-runtime/native-script-sandbox.ts#L84)。两个账号当前可见的应用与导航模型均未读到需求修订持有的 planningAttachmentRef。个人文件、原型说明及发布版本均不代填。按项目和修订定位正式引用，核同名换件、处理版本与读取权撤销。 | [planning-file-resource.ts 39](../src/platform-adapters/resources/shared/planning-file-resource.ts#L39)、[registered-file.ts 63](../packages/spark-files/src/registered-file.ts#L63)、[planning-file-resource.ts 53](../src/platform-adapters/resources/shared/planning-file-resource.ts#L53)、[dev-state-project-planning.test.ts 86](../tests/app/dev/dev-state-project-planning.test.ts#L86)、[节点材料](../src/views/features/application/application-function-management/ui/blueprint-planning/ProjectPlanningDocumentImportDialog.vue#L47)、[核已审范围](../src/services/project-planning/project-planning-ai-runner.ts#L215)、[重开确认](../tests/app/dev/dev-state-project-planning.test.ts#L281)、[换版与调用变更](../tests/app/services/project-planning-ai-runner.test.ts#L915)、[只核原件](../tests/app/dev/dev-state-project-planning.test.ts#L199)、[处理版本](../packages/spark-files/src/registered-file.ts#L75)、[planning-file-resource.ts 118](../src/platform-adapters/resources/shared/planning-file-resource.ts#L118)、[project-planning-attachments.ts 25](../src/services/project-planning/project-planning-attachments.ts#L25)、[dev-state-ai-workflows.ts 632](../src/views/features/application/application-function-management/ui/blueprint-state/dev-state-ai-workflows.ts#L632)、[dev-state-ai-workflows.ts 688](../src/views/features/application/application-function-management/ui/blueprint-state/dev-state-ai-workflows.ts#L688)、[dev-state-project-planning.test.ts 54](../tests/app/dev/dev-state-project-planning.test.ts#L54)、[dev-state-project-planning.test.ts 126](../tests/app/dev/dev-state-project-planning.test.ts#L126)、[ProjectPlanningDocumentImportDialog.vue 78](../src/views/features/application/application-function-management/ui/blueprint-planning/ProjectPlanningDocumentImportDialog.vue#L78)、[dev-state-ai-workflows.ts 797](../src/views/features/application/application-function-management/ui/blueprint-state/dev-state-ai-workflows.ts#L797)、[project-planning-ai-runner.ts 109](../src/services/project-planning/project-planning-ai-runner.ts#L109)、[grouped-planning-contract.test.ts 253](../tests/app/services/project-planning/grouped-planning-contract.test.ts#L253)、[获准树](../packages/spark-project-model/src/io/blueprint-adoption.ts#L344)、[移动联动](../packages/spark-project-model/src/tests/io/blueprint-adoption.test.ts#L118)、[工作台决定](../src/views/features/application/application-function-management/ui/blueprint-state/dev-state-ai-tool-display.ts#L84)、[修订与取消](../tests/app/dev/dev-state-project-planning.test.ts#L711)、[独立回读](../tests/app/services/project-planning/grouped-planning-contract.test.ts#L17)、[页面来源](../tests/app/services/project-planning-ai-runner.test.ts#L1123) |
| [03-02-03-02-03](plan-tree/03-02-03-02-ai-candidates.md#03-02-03-02-03) 生成蓝图与页面 | spark-ai | 本地接通 | T-11、T-12。[页面生成和决定](../src/views/features/application/application-function-management/ui/blueprint-state/dev-state-ai-workflows.ts#L321)按本次蓝图回读、项目和节点复核原材料，来源失效即作废。工作台分别接收[蓝图节点](../tests/app/dev/dev-state-project-planning.test.ts#L310)、登记及[独立页面候选](../tests/app/services/page-design-ai-runner.test.ts#L284)，生成不写生产行。跨工作区的正式材料修订仍由 02、08 核对。 | [project-planning-ai-runner 209](../src/services/project-planning/project-planning-ai-runner.ts#L209)、[page-design-ai-runner 217](../src/services/page-design/page-design-ai-runner.ts#L217) |
| [03-02-03-02-04](plan-tree/03-02-03-02-ai-candidates.md#03-02-03-02-04) 接入验证规则 | spark-ai | 本地接通 | 运行器提交前调用设计检查，核页面目标和可用操作。蓝图引用需另查。 | [page-design-gates 172](../src/services/page-design/page-design-gates.ts#L172)、[page-design-ai-runner 218](../src/services/page-design/page-design-ai-runner.ts#L218) |
| [03-02-03-02-05](plan-tree/03-02-03-02-ai-candidates.md#03-02-03-02-05) 交付验证结论 | spark-ai | 本地接通 | 可读本次检查状态并输出失败原因。复核只接纳实际运行的检查，未执行项另列。 | [page-design-gates 157](../src/services/page-design/page-design-gates.ts#L157)、[page-design-gates 334](../src/services/page-design/page-design-gates.ts#L334) |
| [03-02-03-02-06](plan-tree/03-02-03-02-ai-candidates.md#03-02-03-02-06) 核交付授权 | spark-ai | 部分接通 | T-11、T-12 · 核对象版本。同一批可改已有模块和页面的名称、说明，也可向已有父级按正式顺序插入叶节点。新增和修改各自核权，混合批在子项准备后按原键独立核对修改前的值和父键。位置批次支持单独排序或移动原有叶节点，未改排序值的相邻行不写入。只有即将调用原视图保存时才登记待核依据。派发前冲突保留草稿，普通保存和选中行保存也要复查。原批核完整键集、动作计数与新增映射。明确未应用时终止原决定，只撤回未变的原批暂存。后到编辑保留，另批或部分成功不作整批拒绝。已接纳仍核节点及整树，失联只查原批。已证原值变化时派发为零。普通 CRUD 的更新条件按行键定位，两次预检均通过后仍可能覆盖。保存方须核实际执行域是否带预期版本，同版交错提交应只受理一方，按原批返回冲突行。发布指针不充当编辑版本。 | [blueprint-workspace-dataview.test.ts 1073](../tests/app/services/project/blueprint-workspace-dataview.test.ts#L1073)、[blueprint-workspace-dataview.test.ts 1055](../tests/app/services/project/blueprint-workspace-dataview.test.ts#L1055)、[blueprint-workspace-dataview.test.ts 404](../tests/app/services/project/blueprint-workspace-dataview.test.ts#L404)、[blueprint-save-receipt.ts 11](../packages/spark-project-model/src/io/blueprint-save-receipt.ts#L11)、[blueprint-save-receipt.ts 84](../packages/spark-project-model/src/io/blueprint-save-receipt.ts#L84)、[blueprint-save-receipt.ts 138](../packages/spark-project-model/src/io/blueprint-save-receipt.ts#L138)、[blueprint-workspace-child-batch.ts 380](../src/platform-adapters/project/blueprint-workspace/blueprint-workspace-child-batch.ts#L380)、[blueprint-workspace-save.ts 192](../src/platform-adapters/project/blueprint-workspace/blueprint-workspace-save.ts#L192)、[blueprint-batch-readback.test.ts 210](../packages/spark-project-model/src/tests/io/blueprint-batch-readback.test.ts#L210)、[public-definition-imports.test.ts 363](../tests/scripts/public-definition-imports.test.ts#L363)、[blueprint-batch-readback.ts 226](../packages/spark-project-model/src/io/blueprint-batch-readback.ts#L226)、[blueprint-workspace-save.ts 134](../src/platform-adapters/project/blueprint-workspace/blueprint-workspace-save.ts#L134)、[project-planning-agent-workflow-binding.ts 171](../src/services/project-planning/project-planning-agent-workflow-binding.ts#L171)、[project-planning-agent-workflow-binding.ts 540](../src/services/project-planning/project-planning-agent-workflow-binding.ts#L540)、[grouped-planning-contract.test.ts 379](../tests/app/services/project-planning/grouped-planning-contract.test.ts#L379)、[grouped-planning-contract.test.ts 427](../tests/app/services/project-planning/grouped-planning-contract.test.ts#L427)、[page-design-operation-guard.ts 37](../src/services/page-design/page-design-operation-guard.ts#L37)、[page-design-operation-guard.test.ts 45](../tests/app/services/page-design-operation-guard.test.ts#L45)、[page-design-operation-guard.test.ts 71](../tests/app/services/page-design-operation-guard.test.ts#L71)、[blueprint-batch-readback.ts 79](../packages/spark-project-model/src/io/blueprint-batch-readback.ts#L79)、[blueprint-workspace-child-batch.ts 314](../src/platform-adapters/project/blueprint-workspace/blueprint-workspace-child-batch.ts#L314)、[blueprint-batch-readback.ts 218](../packages/spark-project-model/src/io/blueprint-batch-readback.ts#L218)、[blueprint-workspace-save.ts 237](../src/platform-adapters/project/blueprint-workspace/blueprint-workspace-save.ts#L237)、[dev-state-blueprint-workspace.test.ts 669](../tests/app/dev/dev-state-blueprint-workspace.test.ts#L669)、[dev-state-blueprint-workspace.test.ts 692](../tests/app/dev/dev-state-blueprint-workspace.test.ts#L692)、[application-function-page-entry.entry-and-data-space.test.ts 644](../tests/app/features/application/application-function-management/application-function-page-entry.entry-and-data-space.test.ts#L644)、[dev-state-blueprint-workspace.test.ts 739](../tests/app/dev/dev-state-blueprint-workspace.test.ts#L739)、[project-planning-agent-workflow-binding.ts 402](../src/services/project-planning/project-planning-agent-workflow-binding.ts#L402)、[project-planning-ai-runner.ts 252](../src/services/project-planning/project-planning-ai-runner.ts#L252)、[project-planning-ai-runner.test.ts 685](../tests/app/services/project-planning-ai-runner.test.ts#L685)、[grouped-planning-contract.test.ts 179](../tests/app/services/project-planning/grouped-planning-contract.test.ts#L179)、[ai-turn-bridge.ts 453](../src/services/ai/ai-turn-bridge.ts#L453)、[ai-turn-bridge.ts 461](../src/services/ai/ai-turn-bridge.ts#L461)、[dev-state-ai-run-state.ts 104](../src/views/features/application/application-function-management/ui/blueprint-state/dev-state-ai-run-state.ts#L104)、[ai-host.test.ts 646](../tests/app/services/ai-host.test.ts#L646)、[dev-state-project-planning.test.ts 448](../tests/app/dev/dev-state-project-planning.test.ts#L448)、[blueprint-workspace-dataview.test.ts 1104](../tests/app/services/project/blueprint-workspace-dataview.test.ts#L1104)、[blueprint-workspace-dataview.test.ts 433](../tests/app/services/project/blueprint-workspace-dataview.test.ts#L433)、[blueprint-save-receipt.ts 48](../packages/spark-project-model/src/io/blueprint-save-receipt.ts#L48)、[blueprint-save-receipt.ts 116](../packages/spark-project-model/src/io/blueprint-save-receipt.ts#L116)、[project-planning-agent-workflow-binding.ts 467](../src/services/project-planning/project-planning-agent-workflow-binding.ts#L467)、[blueprint-workspace-dataview.ts 444](../src/platform-adapters/project/blueprint-workspace/blueprint-workspace-dataview.ts#L444)、[blueprint-workspace-save.ts 500](../src/platform-adapters/project/blueprint-workspace/blueprint-workspace-save.ts#L500)、[blueprint-workspace-child-batch.ts 320](../src/platform-adapters/project/blueprint-workspace/blueprint-workspace-child-batch.ts#L320)、[批次合同](../packages/spark-project-model/src/io/blueprint-adoption.ts#L323)、[相邻行不改写](../packages/spark-project-model/src/tests/io/blueprint-adoption.test.ts#L85)、[策划派发](../src/services/project-planning/project-planning-agent-workflow-binding.ts#L482)、[独立原值](../src/platform-adapters/project/blueprint-workspace/blueprint-workspace-save.ts#L164)、[混合复核](../src/platform-adapters/project/blueprint-workspace/blueprint-workspace-child-batch.ts#L234)、[排序列类型](../src/platform-adapters/project/blueprint-workspace/blueprint-leaf-move.ts#L240)、[重开与冲突](../tests/app/services/project-planning/grouped-planning-contract.test.ts#L79)、[来源范围](../tests/app/services/project-planning-ai-runner.test.ts#L1078)、[冲突不登记](../tests/app/services/project-planning-ai-runner.test.ts#L954) |
| [03-02-03-02-07](plan-tree/03-02-03-02-ai-candidates.md#03-02-03-02-07) 按对象原次回读 | spark-ai | 本地接通 | T-12、T-23。工具和定义行分项处理。[文件整批保存](../src/views/features/application/application-function-management/ui/blueprint-state/dev-state-workspace-runtime.ts#L196)按原行逐件调用数据包，核动作与数量，保留后来编辑。[文件已确认而场景失败](../tests/app/services/page-design-inline-delivery.test.ts#L745)时保留原调用及逐行结果，未知只核原提交。跨会话取回失联命令归 10。 | [page-design-inline-delivery 211](../src/services/page-design/page-design-inline-delivery.ts#L211)、[page-design-inline-delivery 217](../src/services/page-design/page-design-inline-delivery.ts#L217) |
| [03-02-03-02-08](plan-tree/03-02-03-02-ai-candidates.md#03-02-03-02-08) 移交应用蓝图 | spark-ai | 本地接通 | T-11、T-14 · 核蓝图同版。人工决定与发布清单对照后，宿主重新加载当前人的应用菜单。以独立 PageRuntime 装载已发布工具和场景，核节点、发布指针及整组修订。成功给出实例键，失败保留已确认的发布，不重发。实服按企业与接收人另验启用、撤权和换版。装载复核不会触发页面动作，也不代表使用者获得业务数据权限。 | [use-page-design.ts 412](../src/views/features/application/application-function-management/ui/page-design/use-page-design.ts#L412)、[publication-delivery.ts 79](../src/platform-adapters/project/publication-delivery.ts#L79)、[published-delivery.ts 29](../packages/spark-app/src/router/published-delivery.ts#L29)、[page-runtime-pool.ts 413](../packages/spark-app/src/router/page-runtime-pool.ts#L413)、[page-publication-ai-review.ts 605](../tests/app/dev/page-publication-ai-review.ts#L605) |
| [03-02-03-02-09](plan-tree/03-02-03-02-ai-candidates.md#03-02-03-02-09) 限制治理工具 | spark-ai | 本地接通 | 工具先取执行指令，再调用登记操作。宿主按任务区分只读与可写范围。 | [tool-call-executor 162](../packages/spark-ai/src/agent/tool-loop/tool-call-executor.ts#L162)、[tool-call-executor 198](../packages/spark-ai/src/agent/tool-loop/tool-call-executor.ts#L198) |
| [03-02-03-02-10](plan-tree/03-02-03-02-ai-candidates.md#03-02-03-02-10) 中断后恢复 | spark-ai | 部分接通 | T-23、T-31 · 核原工具调用。策划按本人、企业、应用、项目、服务会话、受理轮次、工具组和调用号定位。重开核原需求、参数、逐项回传和连续答复。保存已确认而整树未通过时，收到答复仍保留原工具组，重读节点相符才解除。原批明确未应用时工作台列出拒绝节点，后来同值不改判。消息缺项或断链仍可看原批结论，保留未核项。刷新仅恢复定位，切域失效，未决不重发。时间表达式沿 V1 查原轮次。两个账号均核到会话 user_id 对应登录 ID，另核登录行 ROWID。旧工具子轮次的消费状态早于消息追加和后续生成。正式数据库只读复核只返回现值，无法单凭现值结算失联操作。需按原受理轮次与调用号核生成终态及持久保存回执，并在新实例按原批核节点。存储不可用只在内存保留。 | [project-planning-ai-runner.test.ts 1157](../tests/app/services/project-planning-ai-runner.test.ts#L1157)、[project-planning-ai-runner.ts 400](../src/services/project-planning/project-planning-ai-runner.ts#L400)、[ai-turn-bridge.ts 115](../src/services/ai/ai-turn-bridge.ts#L115)、[ai-turn-bridge.ts 460](../src/services/ai/ai-turn-bridge.ts#L460)、[dev-state-ai-run-state.ts 108](../src/views/features/application/application-function-management/ui/blueprint-state/dev-state-ai-run-state.ts#L108)、[ai-host.test.ts 616](../tests/app/services/ai-host.test.ts#L616)、[dev-state-project-planning.test.ts 540](../tests/app/dev/dev-state-project-planning.test.ts#L540)、[runtime-api.ts 712](../packages/spark-data/src/query/formal-owner/request/runtime-api.ts#L712)、[blueprint-workspace-save.ts 500](../src/platform-adapters/project/blueprint-workspace/blueprint-workspace-save.ts#L500)、[project-planning-ai-runner.ts 184](../src/services/project-planning/project-planning-ai-runner.ts#L184)、[ai-turn-bridge.ts 101](../src/services/ai/ai-turn-bridge.ts#L101)、[ai-turn-bridge.ts 461](../src/services/ai/ai-turn-bridge.ts#L461)、[ai-host.test.ts 642](../tests/app/services/ai-host.test.ts#L642)、[useDevState.ts 370](../src/views/features/application/application-function-management/ui/blueprint-state/useDevState.ts#L370)、[ProjectPlanningDocumentImportDialog.vue 23](../src/views/features/application/application-function-management/ui/blueprint-planning/ProjectPlanningDocumentImportDialog.vue#L23)、[application-function-page-entry.fixtures.ts 472](../tests/app/features/application/application-function-management/application-function-page-entry.fixtures.ts#L472)、[ai-turn-resource.ts 190](../packages/spark-ai/src/agent/conversation/turn/ai-turn-resource.ts#L190)、[ai-turn-draft-runner.ts 145](../packages/spark-ai/src/agent/conversation/turn/ai-turn-draft-runner.ts#L145)、[cron-assistance.ts 24](../src/platform-adapters/resources/structured-config/workflow-definition/trigger/cron-assistance.ts#L24)、[workflow-definition-page.vue 36](../src/views/features/data-platform/structured-config/workflow-definition/ui/workflow-definition-page.vue#L36)、[ai-turn-draft-runner.test.ts 76](../packages/spark-ai/src/tests/agent/conversation/turn/ai-turn-draft-runner.test.ts#L76)、[formal-topic-pages.test.ts 930](../tests/runtime/page/structured-config/catalog/formal-topic-pages.test.ts#L930)、[ai-turn-bridge.ts 369](../src/services/ai/ai-turn-bridge.ts#L369)、[ai-tool-receipt.ts 184](../packages/spark-ai/src/agent/conversation/turn/ai-tool-receipt.ts#L184)、[ai-turn-bridge.ts 316](../src/services/ai/ai-turn-bridge.ts#L316)、[project-planning-ai-runner.ts 189](../src/services/project-planning/project-planning-ai-runner.ts#L189)、[dev-state-ai-run-state.ts 37](../src/views/features/application/application-function-management/ui/blueprint-state/dev-state-ai-run-state.ts#L37)、[dev-state-ai-workflows.ts 806](../src/views/features/application/application-function-management/ui/blueprint-state/dev-state-ai-workflows.ts#L806)、[ProjectPlanningDocumentImportDialog.vue 30](../src/views/features/application/application-function-management/ui/blueprint-planning/ProjectPlanningDocumentImportDialog.vue#L30)、[ai-turn-resource.test.ts 49](../packages/spark-ai/src/tests/agent/conversation/turn/ai-turn-resource.test.ts#L49)、[ai-host.test.ts 485](../tests/app/services/ai-host.test.ts#L485)、[dev-state-project-planning.test.ts 696](../tests/app/dev/dev-state-project-planning.test.ts#L696)、[application-function-page-entry.fixtures.ts 468](../tests/app/features/application/application-function-management/application-function-page-entry.fixtures.ts#L468)、[ai-tool-receipt.ts 131](../packages/spark-ai/src/agent/conversation/turn/ai-tool-receipt.ts#L131)、[parse.ts 37](../packages/spark-json-document/src/core/parse.ts#L37)、[ajax-result.ts 45](../packages/spark-utils/src/http/ajax-result.ts#L45)、[ai-turn-resource.test.ts 182](../packages/spark-ai/src/tests/agent/conversation/turn/ai-turn-resource.test.ts#L182)、[ai-tool-receipt.ts 275](../packages/spark-ai/src/agent/conversation/turn/ai-tool-receipt.ts#L275)、[ai-tool-recovery.ts 87](../src/platform-adapters/resources/shared/ai-tool-recovery.ts#L87)、[ai-turn-bridge.ts 479](../src/services/ai/ai-turn-bridge.ts#L479)、[dev-state-ai-run-state.ts 131](../src/views/features/application/application-function-management/ui/blueprint-state/dev-state-ai-run-state.ts#L131)、[dev-state-project-planning.test.ts 473](../tests/app/dev/dev-state-project-planning.test.ts#L473)、[ai-host.test.ts 695](../tests/app/services/ai-host.test.ts#L695)、[ai-turn-bridge.ts 204](../src/services/ai/ai-turn-bridge.ts#L204)、[project-planning-ai-runner.ts 351](../src/services/project-planning/project-planning-ai-runner.ts#L351)、[ai-turn-resource.test.ts 127](../packages/spark-ai/src/tests/agent/conversation/turn/ai-turn-resource.test.ts#L127)、[blueprint-batch-readback.ts 349](../packages/spark-project-model/src/io/blueprint-batch-readback.ts#L349)、[ai-tool-recovery.ts 134](../src/platform-adapters/resources/shared/ai-tool-recovery.ts#L134)、[dev-state-project-planning.test.ts 402](../tests/app/dev/dev-state-project-planning.test.ts#L402)、[ai-host.test.ts 559](../tests/app/services/ai-host.test.ts#L559)、[ai-host.test.ts 412](../tests/app/services/ai-host.test.ts#L412)、[ai-turn-bridge.ts 388](../src/services/ai/ai-turn-bridge.ts#L388)、[ai-tool-receipt.ts 95](../packages/spark-ai/src/agent/conversation/turn/ai-tool-receipt.ts#L95)、[ai-tool-receipt.ts 174](../packages/spark-ai/src/agent/conversation/turn/ai-tool-receipt.ts#L174)、[ai-tool-receipt.ts 218](../packages/spark-ai/src/agent/conversation/turn/ai-tool-receipt.ts#L218)、[ai-turn-resource.test.ts 155](../packages/spark-ai/src/tests/agent/conversation/turn/ai-turn-resource.test.ts#L155)、[dev-state-ai-run-state.ts 113](../src/views/features/application/application-function-management/ui/blueprint-state/dev-state-ai-run-state.ts#L113)、[dev-state-project-planning.test.ts 522](../tests/app/dev/dev-state-project-planning.test.ts#L522)、[public-definition-imports.test.ts 93](../tests/scripts/public-definition-imports.test.ts#L93)、[ai-host.test.ts 633](../tests/app/services/ai-host.test.ts#L633)、[ai-turn-bridge.ts 196](../src/services/ai/ai-turn-bridge.ts#L196)、[ai-turn-bridge.ts 464](../src/services/ai/ai-turn-bridge.ts#L464)、[project-planning-ai-runner.ts 191](../src/services/project-planning/project-planning-ai-runner.ts#L191)、[project-planning-ai-runner.ts 333](../src/services/project-planning/project-planning-ai-runner.ts#L333)、[blueprint-batch-readback.test.ts 171](../packages/spark-project-model/src/tests/io/blueprint-batch-readback.test.ts#L171)、[public-definition-imports.test.ts 363](../tests/scripts/public-definition-imports.test.ts#L363) |
| [03-02-03-02-11](plan-tree/03-02-03-02-ai-candidates.md#03-02-03-02-11) 管理会话与工具调度 | spark-ai | 本地接通 | 会话请求绑定命令视图，内核按本轮参数和前置指令调用工具。跨会话不继承批准。 | [ai-turn-resource 212](../packages/spark-ai/src/agent/conversation/turn/ai-turn-resource.ts#L212)、[tool-call-executor 198](../packages/spark-ai/src/agent/tool-loop/tool-call-executor.ts#L198) |
| [03-02-03-02-12](plan-tree/03-02-03-02-ai-candidates.md#03-02-03-02-12) 核 Agent 定义的正式来源 | spark-ai | 本地接通 | 定义页先保存再发布并重读，规划运行器按定义创建宿主。定义版、候选版、采纳版分别确认。 | [WorkflowDesigns 926](../src/views/app/WorkflowDesigns.vue#L926)、[publication 110](../src/platform-adapters/resources/repository/agent-workflow/publication.ts#L110)、[project-planning-ai-runner 262](../src/services/project-planning/project-planning-ai-runner.ts#L262) |
| [03-03-03-02-01](plan-tree/03-03-03-02-node-invocation.md#03-03-03-02-01) 组织蓝图节点 | spark-project-model | 本地接通 | 蓝图登记节点种类和导航，主项目投影正式节点。无页分组不发起调用。 | [project-blueprint-node 27](../packages/spark-project-model/src/blueprint/project-blueprint-node.ts#L27)、[blueprint-node-read 187](../src/platform-adapters/project/blueprint-node-read.ts#L187) |
| [03-03-03-02-02](plan-tree/03-03-03-02-node-invocation.md#03-03-03-02-02) 核对页面声明 | spark-project-model | 本地接通 | T-14、T-19。项目模型核[必需绑定](../packages/spark-project-model/src/page/runtime-page.ts#L447)，[宿主](../src/main.ts#L338)按节点装配。[同组双节点](../tests/runtime/page/runtime/page-runtime-publication-generation.test.ts#L815)第二节点文件与证明不符、指定视图缺失均拒绝，失败实例释放，原节点可用，纠正后独立打开。发布环境须另核在服版本、两节点入口及实际查询权限。 | [runtime-page 146](../packages/spark-project-model/src/page/runtime-page.ts#L146)、[page-runtime-pool 612](../packages/spark-app/src/router/page-runtime-pool.ts#L612) |
| [03-03-03-02-03](plan-tree/03-03-03-02-node-invocation.md#03-03-03-02-03) 绑定本次输入 | spark-project-model | 本地接通 | 运行池拒绝路由和宿主重复输入。模型按显式场景映射并保留零值，不猜首个场景。 | [runtime-page 414](../packages/spark-project-model/src/page/runtime-page.ts#L414)、[page-runtime-pool 425](../packages/spark-app/src/router/page-runtime-pool.ts#L425) |
| [03-03-03-02-04](plan-tree/03-03-03-02-node-invocation.md#03-03-03-02-04) 调用与返回 | spark-project-model | 本地接通 | 独立实例按原调用检查存活。投标协作宿主在异步返回前复核，已释放实例不能接收。 | [runtime-call 18](../packages/spark-project-model/src/page/runtime-call.ts#L18)、[bid-findings-script-host 40](../src/views/features/application/smart-bid/collaboration/tasks/bid-findings-script-host.ts#L40) |
| [03-04-03-02-01](plan-tree/03-04-03-02-identity-results.md#03-04-03-02-01) 范围与引用 | spark-utils | 本地接通 | 工具包提供节点种类和类型守卫，模型树据此判别引用。资源范围和跨企业隔离由实际执行方核。 | [index 109](../packages/spark-utils/src/index.ts#L109)、[project-blueprint-tree 32](../packages/spark-project-model/src/blueprint/project-blueprint-tree.ts#L32) |
| [03-04-03-02-02](plan-tree/03-04-03-02-identity-results.md#03-04-03-02-02) 缺值与类型 | spark-utils | 本地接通 | 基础类型和自身属性检查保留空值、0 与 false。默认值只在约定缺值时生效。 | [index 15](../packages/spark-utils/src/index.ts#L15)、[runtime-page 414](../packages/spark-project-model/src/page/runtime-page.ts#L414) |
| [03-04-03-02-03](plan-tree/03-04-03-02-identity-results.md#03-04-03-02-03) 分项结果 | spark-utils | 本地接通 | 通用结果保留失败和未知，数据包核回执分项，组件再次比对本次目标。不能用顶层成功替代。 | [dataset-save-journal-delegate 276](../packages/spark-data/src/strategies/dataset/dataset-save-journal-delegate.ts#L276)、[action-data 903](../packages/spark-component/src/page/actions/action-data.ts#L903) |
| [03-04-04-02-01](plan-tree/03-04-04-02-schema-validation.md#03-04-04-02-01) 读取声明 | spark-json-document | 本地接通 | 规范化声明后按路径解析引用。缺少外部定义须补原版本，不能推测字段。 | [schema-standardize 94](../packages/spark-json-document/src/schema/schema-standardize.ts#L94)、[index 101](../packages/spark-json-document/src/index.ts#L101) |
| [03-04-04-02-02](plan-tree/03-04-04-02-schema-validation.md#03-04-04-02-02) 校验业务值 | spark-json-document | 本地接通 | 校验器供 AI 任务检查实际输入并返回字段错误。校验不改写业务值。 | [schema-validator 197](../packages/spark-json-document/src/schema/schema-validator.ts#L197)、[business-task 183](../packages/spark-ai/src/agent/business/business-task.ts#L183) |
| [03-04-04-02-03](plan-tree/03-04-04-02-schema-validation.md#03-04-04-02-03) 兼容与往返 | spark-json-document | 本地接通 | 装配和编辑按严格 JSON 解析原值。重开保留旧类型，不用新版默认值覆盖。 | [index 58](../packages/spark-json-document/src/index.ts#L58)、[assembler 193](../src/platform-adapters/data-space/assembler.ts#L193) |
| [03-04-05-02-01](plan-tree/03-04-05-02-data-execution.md#03-04-05-02-01) 解析生效绑定 | spark-data | 本地接通 | T-07、T-33 · 核资源宿主。装配器核逻辑场景、来源空间、正式模型及字段。发布版本核来源库、对象和绑定摘要。主项目固定完整执行域，同应用切租户、访问租户或文件目录时拒绝迟回和旧实例。本地已验同页同键分域重开、换库换模型、字段许可及旧版拒绝。生产数据方另核两家获准企业的实际归属、版本和可读范围。请求头本身不授予数据权。 | [assembler.ts 344](../src/platform-adapters/data-space/assembler.ts#L344)、[runtime.ts 168](../src/platform-adapters/data-space/runtime.ts#L168)、[runtime.ts 435](../src/platform-adapters/data-space/runtime.ts#L435)、[lowcode-runtime-scenario-loader.test.ts 275](../tests/runtime/data-space/lowcode-runtime-scenario-loader.test.ts#L275)、[lowcode-runtime-scenario-loader.test.ts 994](../tests/runtime/data-space/lowcode-runtime-scenario-loader.test.ts#L994)、[lowcode-page-publication.test.ts 1357](../tests/runtime/page-delivery/publication/lowcode-page-publication.test.ts#L1357) |
| [03-04-05-02-02](plan-tree/03-04-05-02-data-execution.md#03-04-05-02-02) 装配模型合同 | spark-data | 本地接通 | DataTable 接收 CRUD 和模型身份，装配器绑定执行方。各命名视图保留独立查询和编辑。选中指定目录的原表后，按消费清单投影字段，显式确认前复核来源、字段身份与已登记模型。 | [data-table 663](../packages/spark-data/src/data-table.ts#L663)、[assembler 195](../src/platform-adapters/data-space/assembler.ts#L195)、[formal-model.ts 70](../packages/spark-data/src/query/formal-owner/model/formal-model.ts#L70)、[read-model-projection.ts 27](../src/platform-adapters/data-space/model-source/model/read-model-projection.ts#L27)、[design-session-model-workspace.ts 145](../src/platform-adapters/data-space/view-design/session/design-session-model-workspace.ts#L145)、[model-create-session.ts 301](../src/platform-adapters/data-space/model-source/model/model-create-session.ts#L301)、[DataSpaceModelSource.vue 266](../src/views/features/data-platform/data-set-management/design/model/source/DataSpaceModelSource.vue#L266)、[data-space-model-create.test.ts 58](../tests/runtime/page/design/native/model/data-space-model-create.test.ts#L58) |
| [03-04-05-02-03](plan-tree/03-04-05-02-data-execution.md#03-04-05-02-03) 查询和级联 | spark-data | 本地接通 | 级联监听与选择分开。三目录共用有效空闲查询判断，分页可操作单行，不能据此宣称读全。 | [cascade-delegate 98](../packages/spark-data/src/strategies/cascade/cascade-delegate.ts#L98)、[view-ops 103](../src/platform-adapters/resources/database/catalog/table/view-ops.ts#L103) |
| [03-04-05-02-04](plan-tree/03-04-05-02-data-execution.md#03-04-05-02-04) 编辑与条件提交 | spark-data | 本地接通 | 保存沿原查询复核改项。库表新增再核单选父行和只读归属，异常保留草稿，不扩大写入。 | [query-save-validation-delegate 154](../packages/spark-data/src/strategies/query-save/query-save-validation-delegate.ts#L154)、[db-view-ops 218](../src/platform-adapters/resources/database/catalog/db-view-ops.ts#L218) |
| [03-04-05-02-05](plan-tree/03-04-05-02-data-execution.md#03-04-05-02-05) 分项核验和释放 | spark-data | 本地接通 | 数据包保留原次和分项。目录未知只核原次，确认后独立查正式键，释放不触发重发。 | [dataset-save-journal-delegate 284](../packages/spark-data/src/strategies/dataset/dataset-save-journal-delegate.ts#L284)、[catalog-save 24](../src/platform-adapters/resources/database/catalog/catalog-save.ts#L24) |
| [03-06-07-02-01](plan-tree/03-06-07-02-resource-references.md#03-06-07-02-01) 发现来源 | spark-reference-data | 本地接通 | T-07、T-25 · 核目录跨页。选表核正式库、登记、字段及原类型。视图用 BaseViewList.version 显示并核当前版，选择、重开和保存期间同键换版都拒绝。新批登记前按原库和所选名称查正式目录，已有登记返回原键，重开后总共只发一次注册。本地验收限当前目录发现与使用。未标版返回空值，物理表另按正式登记和字段复核。实服核可见范围、并发登记及版本列输出，未宣称能还原旧引用版本。 | [physical-source.ts 230](../packages/spark-reference-data/src/physical-source.ts#L230)、[physical-source.ts 251](../packages/spark-reference-data/src/physical-source.ts#L251)、[use-table-and-view-register.ts 126](../src/views/features/data-platform/database-management/table-and-view/ui/use-table-and-view-register.ts#L126)、[table-and-view-page.catalog-and-dialogs.test.ts 951](../tests/runtime/page/database/catalog/table-and-view-page.catalog-and-dialogs.test.ts#L951)、[excel-import-field-reference.test.ts 396](../tests/runtime/page/semi-structured/excel-import/excel-import-field-reference.test.ts#L396) |
| [03-06-07-02-02](plan-tree/03-06-07-02-resource-references.md#03-06-07-02-02) 维护字典值 | spark-reference-data | 部分接通 | T-25 · 核值有效性。按原应用和原类型键区分定义已删除、字段受限、未查到、归属或编码变化。删除标志异常时保留回执，只按原次复查。同批改选多项时，首项拒读仍检查后续来源，保留其余有效候选。定义未读全时所有依赖字段都标为未读全，不能推断停用。同一类型下的文本按正式编码规则查重，原生数字和文本仍按各自原值选择。新增、改码和转换类型在提交前按原应用、定义与条目重查，按目标类型查重。冲突保留草稿，允许互换编码。导航、桌面与宿主八处选值固定业务行、字段、类型、条目键、原生值和名称。同批按原键查一次定义，保留跨应用归属与原编码标记。定义不可用时拒绝新选，读全为空和不可用分开。改处理方式先查候选，改属性名保留原方式。同一提交逐字段呈现同值换键、改名、改码与不可见。实服 _Base_DictType 输出逻辑删除标记。_Base_DictData 物理表有 22 列，正式模型 21 个字段仅 13 个输出，条目删除标记未输出，未见独立停用列。SysDictData.Status 属于另一张表。须由字典责任方核原类型的停用依据，分别验明确停用、删除和本人不可见。 | [choice-draft.ts 34](../packages/spark-reference-data/src/dictionary/choice-draft.ts#L34)、[consumer.ts 441](../packages/spark-reference-data/src/dictionary/consumer.ts#L441)、[use-blueprint-nav-host.ts 243](../src/views/features/application/application-function-management/ui/blueprint-navigation/use-blueprint-nav-host.ts#L243)、[application-function-page.vue 133](../src/views/features/application/application-function-management/ui/application-function-page.vue#L133)、[application-function-page-entry.dimension-and-delivery.test.ts 839](../tests/app/features/application/application-function-management/application-function-page-entry.dimension-and-delivery.test.ts#L839)、[consumer.test.ts 248](../packages/spark-reference-data/src/tests/consumer.test.ts#L248)、[consumer.ts 414](../packages/spark-reference-data/src/dictionary/consumer.ts#L414)、[dev-state-workspace-runtime.ts 129](../src/views/features/application/application-function-management/ui/blueprint-state/dev-state-workspace-runtime.ts#L129)、[blueprint-navigation-config.vue 29](../src/views/features/application/application-function-management/ui/blueprint-navigation/blueprint-navigation-config.vue#L29)、[blueprint-nav-host-dialog.vue 37](../src/views/features/application/application-function-management/ui/blueprint-navigation/blueprint-nav-host-dialog.vue#L37)、[application-function-page-entry.dimension-and-delivery.test.ts 697](../tests/app/features/application/application-function-management/application-function-page-entry.dimension-and-delivery.test.ts#L697)、[application-function-page-entry.dimension-and-delivery.test.ts 459](../tests/app/features/application/application-function-management/application-function-page-entry.dimension-and-delivery.test.ts#L459)、[workspace.ts 405](../packages/spark-reference-data/src/dictionary/workspace.ts#L405)、[workspace-numeric-codes.test.ts 96](../tests/runtime/page/dictionary/workspace-numeric-codes.test.ts#L96)、[application-function-page-entry.dimension-and-delivery.test.ts 1062](../tests/app/features/application/application-function-management/application-function-page-entry.dimension-and-delivery.test.ts#L1062)、[application-function-page-entry.dimension-and-delivery.test.ts 968](../tests/app/features/application/application-function-management/application-function-page-entry.dimension-and-delivery.test.ts#L968)、[consumer.ts 93](../packages/spark-reference-data/src/dictionary/consumer.ts#L93)、[consumer.ts 135](../packages/spark-reference-data/src/dictionary/consumer.ts#L135)、[application-function-page-entry.dimension-and-delivery.test.ts 947](../tests/app/features/application/application-function-management/application-function-page-entry.dimension-and-delivery.test.ts#L947)、[consumer.test.ts 107](../packages/spark-reference-data/src/tests/consumer.test.ts#L107)、[consumer.ts 253](../packages/spark-reference-data/src/dictionary/consumer.ts#L253)、[consumer.ts 312](../packages/spark-reference-data/src/dictionary/consumer.ts#L312)、[consumer.ts 464](../packages/spark-reference-data/src/dictionary/consumer.ts#L464)、[consumer.test.ts 357](../packages/spark-reference-data/src/tests/consumer.test.ts#L357)、[consumer.ts 67](../packages/spark-reference-data/src/dictionary/consumer.ts#L67)、[consumer.ts 82](../packages/spark-reference-data/src/dictionary/consumer.ts#L82)、[application-function-page-entry.dimension-and-delivery.test.ts 1152](../tests/app/features/application/application-function-management/application-function-page-entry.dimension-and-delivery.test.ts#L1152)、[blueprint-node-save.ts 60](../src/views/features/application/application-function-management/ui/blueprint-navigation/blueprint-node-save.ts#L60)、[public-definition-imports.test.ts 316](../tests/scripts/public-definition-imports.test.ts#L316) |
| [03-06-07-02-03](plan-tree/03-06-07-02-resource-references.md#03-06-07-02-03) 提供分类维度 | spark-reference-data | 部分接通 | T-25 · 核维度归属。按原映射核定义，规则启用前后按原账套、事件、规则和全部结果键复查。原应用、节点及来源版本须仍有匹配，固定编码核定义键、版本和有效期。已确认的提交只复读。独立重开可核对本次定义与版本，动态取码保留字段表达式。须从原业务行取得企业公共或应用私有归属、节点键和当时版本。binding_version 是绑定版本。按同名异键和跨有效期新开重查。 | [dimension-reference.ts 81](../packages/spark-reference-data/src/dimension-reference.ts#L81)、[binding-editor.ts 198](../src/platform-adapters/resources/structured-config/dimension-source/binding-editor.ts#L198)、[binding-readback.ts 70](../src/platform-adapters/resources/structured-config/dimension-source/binding-readback.ts#L70)、[dimension-source-binding-editor.test.ts 1008](../tests/runtime/application/dimension/dimension-source-binding-editor.test.ts#L1008)、[dimension-rule-activation.ts 181](../packages/spark-reference-data/src/dimension-rule-activation.ts#L181)、[dimension-rule-editor.vue 340](../src/views/features/data-platform/structured-config/dimension-definition/ui/dimension-rule-editor.vue#L340)、[dimension-rule-editor.test.ts 1028](../tests/runtime/application/dimension/dimension-rule-editor.test.ts#L1028) |
| [03-06-07-02-04](plan-tree/03-06-07-02-resource-references.md#03-06-07-02-04) 核引用变更 | spark-reference-data | 部分接通 | T-07、T-25 · 核撤销范围。原选项被撤回后，当前业务行可单独撤回本次改选，保留同一行其他修改、待新增身份和宿主属性名。旧查询、切行或收到保存回执后均不能借此改稿。一笔保存同时遇到拒读和撤回时，按原行及字段区分未读全与不可见。写前保留草稿，写后逐项提示，保留原回执直到重读完整，不重复提交。原次复核遇到新重码时只撤下该来源，原行保留，修复后按原凭据再查。Excel 引用和维度绑定复查原版本。规则回读能识别同码换键、跨应用改挂、事件替换及未修改的结果被改动。字典按原行和字段核选值，同一视图只查一次。编辑、提交和回读区分定义变化、定义不可用和单项变化。Excel 选用、重开和保存前均检查原定义可用性。撤回、换键、拒读或未读全时，导航、桌面和宿主收回原查询的候选，保留草稿及其他来源。迟回不清新查询，保存已确认后只重读。新实例按当次可见范围重新选用。仍须按业务发生时的原引用和版本核撤销范围。由引用责任方核不可见依赖和正式撤销记录，在旧实例下次操作和新实例分别验撤销。不能按可见空集删除。 | [dimension-reference.ts 81](../packages/spark-reference-data/src/dimension-reference.ts#L81)、[binding-readback.ts 70](../src/platform-adapters/resources/structured-config/dimension-source/binding-readback.ts#L70)、[blueprint-node-save.ts 207](../src/views/features/application/application-function-management/ui/blueprint-navigation/blueprint-node-save.ts#L207)、[blueprint-nav-host-dialog.vue 43](../src/views/features/application/application-function-management/ui/blueprint-navigation/blueprint-nav-host-dialog.vue#L43)、[stored-reference.ts 90](../src/platform-adapters/resources/semi-structured/excel-import/stored-reference.ts#L90)、[field-reference.ts 215](../src/platform-adapters/resources/semi-structured/excel-import/field-reference.ts#L215)、[blueprint-workspace-save.ts 428](../src/platform-adapters/project/blueprint-workspace/blueprint-workspace-save.ts#L428)、[blueprint-workspace-save.ts 367](../src/platform-adapters/project/blueprint-workspace/blueprint-workspace-save.ts#L367)、[application-function-page-entry.dimension-and-delivery.test.ts 870](../tests/app/features/application/application-function-management/application-function-page-entry.dimension-and-delivery.test.ts#L870)、[application-function-page-entry.dimension-and-delivery.test.ts 993](../tests/app/features/application/application-function-management/application-function-page-entry.dimension-and-delivery.test.ts#L993)、[use-blueprint-nav-host.ts 227](../src/views/features/application/application-function-management/ui/blueprint-navigation/use-blueprint-nav-host.ts#L227)、[blueprint-desktop-dialog.vue 25](../src/views/features/application/application-function-management/ui/blueprint-navigation/blueprint-desktop-dialog.vue#L25)、[application-function-page-entry.dimension-and-delivery.test.ts 392](../tests/app/features/application/application-function-management/application-function-page-entry.dimension-and-delivery.test.ts#L392)、[application-function-page-entry.dimension-and-delivery.test.ts 510](../tests/app/features/application/application-function-management/application-function-page-entry.dimension-and-delivery.test.ts#L510)、[navigation-dictionary-options.test.ts 65](../tests/app/dev/blueprint/navigation-dictionary-options.test.ts#L65)、[consumer.ts 268](../packages/spark-reference-data/src/dictionary/consumer.ts#L268)、[blueprint-node-save.ts 54](../src/views/features/application/application-function-management/ui/blueprint-navigation/blueprint-node-save.ts#L54)、[application-function-page-entry.dimension-and-delivery.test.ts 1062](../tests/app/features/application/application-function-management/application-function-page-entry.dimension-and-delivery.test.ts#L1062)、[dimension-source-binding.ts 99](../packages/spark-reference-data/src/dimension-source-binding.ts#L99)、[dimension-rule-activation.ts 268](../packages/spark-reference-data/src/dimension-rule-activation.ts#L268)、[dimension-rule-editor.test.ts 953](../tests/runtime/application/dimension/dimension-rule-editor.test.ts#L953)、[consumer.ts 231](../packages/spark-reference-data/src/dictionary/consumer.ts#L231)、[use-blueprint-navigation.ts 47](../src/views/features/application/application-function-management/ui/blueprint-navigation/use-blueprint-navigation.ts#L47)、[application-function-page-entry.dimension-and-delivery.test.ts 908](../tests/app/features/application/application-function-management/application-function-page-entry.dimension-and-delivery.test.ts#L908)、[excel-import-formal-editor.reference-selector.test.ts 213](../tests/runtime/page/semi-structured/excel-import/excel-import-formal-editor.reference-selector.test.ts#L213)、[stored-reference.ts 66](../src/platform-adapters/resources/semi-structured/excel-import/stored-reference.ts#L66)、[consumer.ts 67](../packages/spark-reference-data/src/dictionary/consumer.ts#L67)、[consumer.test.ts 301](../packages/spark-reference-data/src/tests/consumer.test.ts#L301)、[application-function-page-entry.dimension-and-delivery.test.ts 947](../tests/app/features/application/application-function-management/application-function-page-entry.dimension-and-delivery.test.ts#L947)、[application-function-page-entry.dimension-and-delivery.test.ts 1087](../tests/app/features/application/application-function-management/application-function-page-entry.dimension-and-delivery.test.ts#L1087)、[application-function-page-entry.dimension-and-delivery.test.ts 1122](../tests/app/features/application/application-function-management/application-function-page-entry.dimension-and-delivery.test.ts#L1122)、[blueprint-node-save.ts 211](../src/views/features/application/application-function-management/ui/blueprint-navigation/blueprint-node-save.ts#L211)、[blueprint-workspace-save.ts 101](../src/platform-adapters/project/blueprint-workspace/blueprint-workspace-save.ts#L101)、[use-application-function-page.ts 841](../src/views/features/application/application-function-management/ui/use-application-function-page.ts#L841)、[application-function-page-entry.dimension-and-delivery.test.ts 1025](../tests/app/features/application/application-function-management/application-function-page-entry.dimension-and-delivery.test.ts#L1025)、[application-function-page-entry.dimension-and-delivery.test.ts 1135](../tests/app/features/application/application-function-management/application-function-page-entry.dimension-and-delivery.test.ts#L1135)、[data-view-discard-characterization.test.ts 225](../packages/spark-data/src/tests/query/data-view-discard-characterization.test.ts#L225)、[data-view-discard-characterization.test.ts 276](../packages/spark-data/src/tests/query/data-view-discard-characterization.test.ts#L276)、[data-view.ts 2142](../packages/spark-data/src/data-view/data-view.ts#L2142)、[discard-pending-delegate.ts 59](../packages/spark-data/src/strategies/request/discard-pending-delegate.ts#L59)、[blueprint-node-save.ts 94](../src/views/features/application/application-function-management/ui/blueprint-navigation/blueprint-node-save.ts#L94)、[application-function-page.vue 135](../src/views/features/application/application-function-management/ui/application-function-page.vue#L135)、[blueprint-desktop-dialog.vue 39](../src/views/features/application/application-function-management/ui/blueprint-navigation/blueprint-desktop-dialog.vue#L39)、[blueprint-nav-host-dialog.vue 42](../src/views/features/application/application-function-management/ui/blueprint-navigation/blueprint-nav-host-dialog.vue#L42) |
| [03-06-08-02-01](plan-tree/03-06-08-02-number-allocation.md#03-06-08-02-01) 定义适用规则 | spark-numbering | 本地接通 | 分段、预览、初始化已接入。按原键与前缀查冲突，待可读正式样本核应用范围。 | [design-ops 226](../src/platform-adapters/resources/structured-config/data-code/design-ops.ts#L226)、[reference-ops 147](../src/platform-adapters/resources/structured-config/data-code/reference-ops.ts#L147) |
| [03-06-08-02-02](plan-tree/03-06-08-02-number-allocation.md#03-06-08-02-02) 模拟与正式分配 | spark-numbering | 本地接通 | T-25 · 本地接通。TestGetCodeString 仅预览。Excel 实际领号回执丢失后，原命令查 Base_CodeAndBusInfo，核原规则、业务行、本人及 UesCode。唯一命中才转待回写，下一次明确保存回写原行。实服需在原空间核表登记和字段可见。无行、遮蔽、换人、重复均保留未决，不再调用 GetCodeString。退役另验。 | [assignment-resource 82](../src/platform-adapters/api/platform/resources/structured-config/data-code/assignment-resource.ts#L82)、[assignment-resource 99](../src/platform-adapters/api/platform/resources/structured-config/data-code/assignment-resource.ts#L99)、[allocation 40](../packages/spark-numbering/src/allocation.ts#L40)、[allocation-readback 32](../src/platform-adapters/resources/structured-config/data-code/allocation-readback.ts#L32)、[creation 107](../src/platform-adapters/resources/semi-structured/excel-import/catalog/creation.ts#L107)、[excel-creation.test 97](../tests/runtime/page/structured-config/catalog/excel-creation.test.ts#L97) |
| [03-06-08-02-03](plan-tree/03-06-08-02-number-allocation.md#03-06-08-02-03) 关联与退役 | spark-numbering | 本地接通 | T-25、T-28 · 核规则退役。Excel 目录按本人、规则和原业务行读取唯一分配，区分已写、只读、可回写。重新打开只回写原编号，不重领。编号设计可查占用，移除已存分段前复查原流水和业务分配，无法归段的历史占用也保留。本地范围是已有方案和现有分段移除入口。实服须核两场景的分配表登记、本人权限及并发裁决。整套规则注销、释放号码和清理历史均未开放。 | [allocation.ts 40](../packages/spark-numbering/src/allocation.ts#L40)、[creation.ts 139](../src/platform-adapters/resources/semi-structured/excel-import/catalog/creation.ts#L139)、[excel-import-list-page.vue 111](../src/views/features/data-platform/semi-structured/excel-import/ui/excel-import-list-page.vue#L111)、[design-ops.ts 242](../src/platform-adapters/resources/structured-config/data-code/design-ops.ts#L242)、[data-code-editor-page.vue 209](../src/views/features/data-platform/structured-config/data-code/ui/data-code-editor-page.vue#L209)、[excel-creation.test.ts 335](../tests/runtime/page/structured-config/catalog/excel-creation.test.ts#L335)、[data-code-editor.test.ts 542](../tests/runtime/page/structured-config/data-code/data-code-editor.test.ts#L542) |
| [03-06-09-02-01](plan-tree/03-06-09-02-file-reference.md#03-06-09-02-01) 识别文件版本 | spark-files | 本地接通 | 文件包按原名、唯一编号核工具和场景历史。目录错名或重号不能新建、确认或恢复。 | [file-resource-adapter 114](../packages/spark-data/src/query/file-resource-adapter.ts#L114)、[snapshot 44](../packages/spark-files/src/snapshot.ts#L44) |
| [03-06-09-02-02](plan-tree/03-06-09-02-file-reference.md#03-06-09-02-02) 上传与登记 | spark-files | 本地接通 | T-24 · 工作台按原文件主动登记，保留正式文件键并核对原件。持有键时可独立重查，先后读取登记并比对实际下载字节。缺回执时禁止重发。新工作区两次只读比对，拒绝同名换件和撤权。登记是独立分项，项目绑定仍在下一项。 | [upload-attempt 65](../packages/spark-files/src/upload-attempt.ts#L65)、[registered-file 44](../packages/spark-files/src/registered-file.ts#L44)、[planning-file-resource 126](../src/platform-adapters/resources/shared/planning-file-resource.ts#L126)、[planning-file-resource 82](../src/platform-adapters/resources/shared/planning-file-resource.ts#L82)、[ProjectPlanningDocumentImportDialog 176](../src/views/features/application/application-function-management/ui/blueprint-planning/ProjectPlanningDocumentImportDialog.vue#L244)、[dev-state-project-planning.test 154](../tests/app/dev/dev-state-project-planning.test.ts#L154) |
| [03-06-09-02-03](plan-tree/03-06-09-02-file-reference.md#03-06-09-02-03) 关联与解除 | spark-files | 本地接通 | T-24 · 核解除条件。Excel 目录按方案键、租户模板路径与内容摘要显示当前可见引用。确认后只清空该方案路径，回读原方案、原件和其余引用。两方案共用一份模板时，另一方案可独立重开。未知只核原提交。本地范围是 Excel 模板。实服以两个授权方案共用同一模板验证原件、剩余引用和并发改挂。其他业务的附件仍须核各自的原始关联，不能据可见空集删除原件。 | [file-references.ts 32](../packages/spark-files/src/file-references.ts#L32)、[template-reference.ts 213](../src/platform-adapters/resources/semi-structured/excel-import/catalog/template-reference.ts#L213)、[excel-import-list-page.vue 133](../src/views/features/data-platform/semi-structured/excel-import/ui/excel-import-list-page.vue#L133)、[excel-template.test.ts 264](../tests/runtime/page/structured-config/catalog/excel-template.test.ts#L264)、[formal-topic-pages.test.ts 522](../tests/runtime/page/structured-config/catalog/formal-topic-pages.test.ts#L522) |
| [03-06-09-02-04](plan-tree/03-06-09-02-file-reference.md#03-06-09-02-04) 只读消费 | spark-files | 本地接通 | 工具预览拒绝空白、补零和指数写法，文档快照按来源读取。实服仍须核授权版本。 | [file-resource-adapter 375](../packages/spark-data/src/query/file-resource-adapter.ts#L375)、[page-tool-file-dataview 343](../src/platform-adapters/page-delivery/page-tool-file-dataview.ts#L343) |
| [03-07-05-02-01](plan-tree/03-07-05-02-batch-results.md#03-07-05-02-01) 固定批次 | spark-batch | 本地接通 | T-27 · 核批次版本。指定导入目标的发布页将工作簿、方案、模板字节、映射、规则和运行参数合成摘要。提交前再查，重开用原凭据、可读日志键、工作簿及保存的方案复核。相同内容重复导入也按原次区分。限业务模型已提供正式日志引用且保留凭据的场景。标记不是服务签章。换版、同名换件、引用被覆盖均停止交付。实服另验上传名保留和读权。逐源行落库见 02。 | [input.ts 200](../packages/spark-batch/src/excel-import/input.ts#L200)、[import-ledger.ts 203](../packages/spark-batch/src/excel-import/import-ledger.ts#L203)、[business-import.ts 42](../src/platform-adapters/resources/semi-structured/excel-import/business-import.ts#L42)、[excel-import-formal-editor.input.test.ts 335](../tests/runtime/page/semi-structured/excel-import/excel-import-formal-editor.input.test.ts#L335) |
| [03-07-05-02-02](plan-tree/03-07-05-02-batch-results.md#03-07-05-02-02) Excel 导入 | spark-batch | 部分接通 | T-27 · 核行级结果。两种正式导入均能识别服务明确失败。仅当异常格式与该端点一致才摘取转换输入序号。本人同意后，按同一工作簿、方案、模板和规则重读，单根、无过滤且不改行数的 v3 明细可逐格定位。序号仅供排查，不能推定写入。从参数行复核指定目标，原凭据和目标键分别必填。按原应用、方案、模板、映射和规则复查工作簿。多个根节点按发布时指定的节点及物理目标排除共写。仅 v3 单明细区、逐行规则未改键时按原格查证。默认网格截断时可经本人同意补读一次同一原件，验证工作表、重叠值及明细区。上限 10,000 行、512 列。直接文本键整件排重后每页查 20 条，同批目标页另按正式键排序。拆并后能找回可见目标，不能据顺序推算原行。文件日志号已写入目标的 lingma_sys_task_id，分表日志按库表汇总。严格转换可在日志生成前失败。由导入责任方核原次源行、转换输出和正式目标或失败原因，覆盖同内容两次导入、拆并与换键。 | [import-reply.ts 40](../packages/spark-batch/src/excel-import/import-reply.ts#L40)、[import-reply.ts 66](../packages/spark-batch/src/excel-import/import-reply.ts#L66)、[source-position.test.ts 33](../packages/spark-batch/src/tests/source-position.test.ts#L33)、[input-review.ts 148](../src/platform-adapters/resources/semi-structured/excel-import/input-review.ts#L148)、[import-command.ts 33](../src/platform-adapters/resources/semi-structured/excel-import/import-command.ts#L33)、[excel-import-editor-page.vue 234](../src/views/features/data-platform/semi-structured/excel-import/ui/excel-import-editor-page.vue#L234)、[public-definition-imports.test.ts 164](../tests/scripts/public-definition-imports.test.ts#L164)、[source-position.test.ts 219](../packages/spark-batch/src/tests/source-position.test.ts#L219)、[preview.ts 70](../packages/spark-batch/src/excel-import/preview.ts#L70)、[layout-preview.ts 127](../src/platform-adapters/resources/semi-structured/excel-import/layout-preview.ts#L127)、[source-position.ts 78](../packages/spark-batch/src/excel-import/source-position.ts#L78)、[source-position.ts 325](../packages/spark-batch/src/excel-import/source-position.ts#L325)、[source-position.ts 148](../packages/spark-batch/src/excel-import/source-position.ts#L148)、[source-position.ts 169](../packages/spark-batch/src/excel-import/source-position.ts#L169)、[business-import.ts 188](../src/platform-adapters/resources/semi-structured/excel-import/business-import.ts#L188)、[import-command.ts 66](../src/platform-adapters/resources/semi-structured/excel-import/import-command.ts#L66)、[submission.ts 154](../src/platform-adapters/resources/semi-structured/excel-import/catalog/submission.ts#L154)、[excel-import-formal-editor.input.test.ts 466](../tests/runtime/page/semi-structured/excel-import/excel-import-formal-editor.input.test.ts#L466)、[public-definition-imports.test.ts 170](../tests/scripts/public-definition-imports.test.ts#L170)、[snapshot.ts 81](../packages/spark-batch/src/excel-import/snapshot.ts#L81)、[rule-trial.ts 48](../packages/spark-batch/src/excel-import/rule-trial.ts#L48) |
| [03-07-05-02-03](plan-tree/03-07-05-02-batch-results.md#03-07-05-02-03) PDF 校验 | spark-batch | 本地接通 | T-27 · 核报告版本。从完成任务的结果序号定位原上传键，ZIP 按成员键回到原包。原页面可取回原件、导出复核清单。新实例经正式历史及结果再次授权后，用本人持有的原件与清单核任务、规则键、报告和字节摘要，换内容拒绝。本地仅证实两次读取的报告内容与自持清单一致。清单没有服务签章，不能证明服务内部规则快照或授予下载权。跨实例不保留原件和路径，历史缺来源键不开放取件。实服另验跨人授权。 | [task-identity.ts 269](../packages/spark-batch/src/pdf-inspect/task-identity.ts#L269)、[init-command.ts 458](../src/platform-adapters/resources/semi-structured/pdf-inspect/init-command.ts#L458)、[pdf-inspect-list-page.vue 306](../src/views/features/data-platform/semi-structured/pdf-inspect/ui/pdf-inspect-list-page.vue#L306)、[pdf-inspect-formal-editor.test.ts 305](../tests/runtime/page/semi-structured/pdf-inspect/pdf-inspect-formal-editor.test.ts#L305)、[batch.test.ts 251](../packages/spark-batch/src/tests/batch.test.ts#L251) |
| [03-07-05-02-04](plan-tree/03-07-05-02-batch-results.md#03-07-05-02-04) 汇总与恢复 | spark-batch | 部分接通 | T-27 · 核逐项接续。命令受理、服务明确失败、派发后未知分开返回。报错与原上传登记冲突时保留凭据，不交付目标。取消定位、配置变化或原格不全不推算行号，切域或撤权停止交付。原行和参数行按原凭据复查。重开前目标已换批或日志引用为空时只核原文件及分表，不上传原件。单行定位和明细页均复核本人可见的所有分表，允许重排。改量、换键、路由变化、撤权、网格仍截断或缺格均中止。原件页只交付同批可见的唯一键，目标页另核可见总数及原键顺序。不重复导入。服务报告的首处失败不能分配给整批。可见总数、作废状态与分表写入量不能区分失败、未执行和不可见。按原操作核每行裁决及可续办范围，缺少依据一律不重发。 | [business-import.ts 201](../src/platform-adapters/resources/semi-structured/excel-import/business-import.ts#L201)、[submission.ts 84](../src/platform-adapters/resources/semi-structured/excel-import/catalog/submission.ts#L84)、[excel-import-formal-editor.input.test.ts 260](../tests/runtime/page/semi-structured/excel-import/excel-import-formal-editor.input.test.ts#L260)、[excel-import-formal-editor.input.test.ts 578](../tests/runtime/page/semi-structured/excel-import/excel-import-formal-editor.input.test.ts#L578)、[excel-import-formal-editor.input.test.ts 466](../tests/runtime/page/semi-structured/excel-import/excel-import-formal-editor.input.test.ts#L466)、[import-ledger.ts 121](../packages/spark-batch/src/excel-import/import-ledger.ts#L121)、[batch.test.ts 185](../packages/spark-batch/src/tests/batch.test.ts#L185)、[business-import.ts 109](../src/platform-adapters/resources/semi-structured/excel-import/business-import.ts#L109)、[business-import.ts 165](../src/platform-adapters/resources/semi-structured/excel-import/business-import.ts#L165)、[source-position.ts 307](../packages/spark-batch/src/excel-import/source-position.ts#L307)、[source-position.ts 369](../packages/spark-batch/src/excel-import/source-position.ts#L369)、[target-page.ts 80](../packages/spark-batch/src/excel-import/target-page.ts#L80)、[import-target.ts 120](../src/platform-adapters/resources/semi-structured/excel-import/catalog/import-target.ts#L120)、[submission.ts 109](../src/platform-adapters/resources/semi-structured/excel-import/catalog/submission.ts#L109)、[excel-import-formal-editor.input.test.ts 658](../tests/runtime/page/semi-structured/excel-import/excel-import-formal-editor.input.test.ts#L658)、[business-file-host.ts 212](../src/platform-adapters/resources/shared/business-file-host.ts#L212) |
| [03-07-06-02-01](plan-tree/03-07-06-02-process-instance.md#03-07-06-02-01) 定义流程 | spark-process | 本地接通 | T-28 · 核首行编码。已按原目录创建停用的第 1 版。先核应用、规则、物理表和主键，再按新增回执领码，只写回本人分配的 workflow_key。按原键复读后独立打开设计。丢回执只查原次，重开只能补写已有原号，未赋码不得启用或正式运行。本地已接通。实服另验执行域内规则与登记、本人写权限、原分配和重开。实际触发和实例关联分别按 02 至 04 验收。 | [allocation.ts 101](../packages/spark-numbering/src/allocation.ts#L101)、[definition.ts 24](../packages/spark-process/src/definition.ts#L24)、[creation.ts 332](../src/platform-adapters/resources/structured-config/workflow-definition/creation.ts#L332)、[workflow-definition-page.vue 142](../src/views/features/data-platform/structured-config/workflow-definition/ui/workflow-definition-page.vue#L142)、[formal-topic-pages.test.ts 1288](../tests/runtime/page/structured-config/catalog/formal-topic-pages.test.ts#L1288)、[formal-topic-pages.test.ts 1348](../tests/runtime/page/structured-config/catalog/formal-topic-pages.test.ts#L1348) |
| [03-07-06-02-02](plan-tree/03-07-06-02-process-instance.md#03-07-06-02-02) 核触发并启动 | spark-process | 部分接通 | T-28 · 核触发关联。正式运行按业务主键发起。按事件文本查证只接受完整候选，最多 20 条。按原起始执行号可直接核对当前事件，lookup=history 从起始输入读当时事件。原行已保存实例号时，lookup=event-instance 按实例键和定义的唯一起点核对当前事件及业务主键，不受同文候选干扰。成功起点还核同序输出，原引用改变或错次即停。lookup=instance 查当时事件，不代替当前核对。同步回包无实例号，迟到只查原事件，失联不重发。前次原实例及已见步骤均成功后才可单独确认新事件。手动与表触发仍须查原请求受理和实际版本。参考定时任务调用试跑，须另查部署调度路径及持久记录，不能将试跑作为正式实例。 | [README.md 20](../packages/spark-process/README.md#L20)、[instance.ts 245](../packages/spark-process/src/instance.ts#L245)、[instance.ts 101](../src/platform-adapters/resources/structured-config/workflow-definition/instance.ts#L101)、[instance.ts 169](../src/platform-adapters/resources/structured-config/workflow-definition/instance.ts#L169)、[instance.ts 227](../src/platform-adapters/resources/structured-config/workflow-definition/instance.ts#L227)、[business-run.ts 163](../src/platform-adapters/resources/structured-config/workflow-definition/business-run.ts#L163)、[business-run.ts 307](../src/platform-adapters/resources/structured-config/workflow-definition/business-run.ts#L307)、[business-file-host.ts 146](../src/platform-adapters/resources/shared/business-file-host.ts#L146)、[formal-topic-pages.test.ts 149](../tests/runtime/page/structured-config/catalog/formal-topic-pages.test.ts#L149)、[formal-topic-pages.test.ts 319](../tests/runtime/page/structured-config/catalog/formal-topic-pages.test.ts#L319)、[workflow-event-review.fixture.ts 65](../tests/runtime/page/structured-config/catalog/workflow-event-review.fixture.ts#L65)、[workflow-graph.test.ts 165](../packages/spark-process/src/tests/workflow-graph.test.ts#L165)、[workflow-graph.test.ts 185](../packages/spark-process/src/tests/workflow-graph.test.ts#L185)、[public-definition-imports.test.ts 241](../tests/scripts/public-definition-imports.test.ts#L241) |
| [03-07-06-02-03](plan-tree/03-07-06-02-process-instance.md#03-07-06-02-03) 步骤与人员交接 | spark-process | 部分接通 | T-28 · 核人工交接。原行保存后继执行号时，lookup=event-step 同时核当前事件，lookup=step 只核历史。将指定后继的首尾两次单条查询与中间两次实例明细对照。身份、状态、输入或输出在任一次不一致，即使末次恢复也拒收。业务步骤视图只接收指定执行的摘要。按实例复核则保留全部可见执行及迟到记录，不交付事件值、业务正文和失败原文。参考引擎的共享输入不能证明实际分支，技术节点不记录人工签收。须按实际连线裁决和任务原键，由后继接收人独立核收件、办理和业务消费。 | [instance.ts 338](../packages/spark-process/src/instance.ts#L338)、[instance.ts 370](../packages/spark-process/src/instance.ts#L370)、[instance.ts 101](../src/platform-adapters/resources/structured-config/workflow-definition/instance.ts#L101)、[instance.ts 208](../src/platform-adapters/resources/structured-config/workflow-definition/instance.ts#L208)、[business-run.ts 308](../src/platform-adapters/resources/structured-config/workflow-definition/business-run.ts#L308)、[business-file-host.ts 164](../src/platform-adapters/resources/shared/business-file-host.ts#L164)、[workflow-graph.test.ts 164](../packages/spark-process/src/tests/workflow-graph.test.ts#L164)、[formal-topic-pages.test.ts 319](../tests/runtime/page/structured-config/catalog/formal-topic-pages.test.ts#L319)、[workflow-event-review.fixture.ts 36](../tests/runtime/page/structured-config/catalog/workflow-event-review.fixture.ts#L36)、[workflow-event-review.fixture.ts 72](../tests/runtime/page/structured-config/catalog/workflow-event-review.fixture.ts#L72)、[public-definition-imports.test.ts 208](../tests/scripts/public-definition-imports.test.ts#L208) |
| [03-07-06-02-04](plan-tree/03-07-06-02-process-instance.md#03-07-06-02-04) 结束和退役 | spark-process | 部分接通 | T-28 · 核在途退役。每次核验都保留新增步骤，取消或并行复核不放行失配的新事件。保存前后按原定义查 READY 和 RUNNING，复核可见总数及首页键。查到变化时只读重核。重开历史从当前原行绑定查原实例，不能按当前定义版本推定历史版本、停止新触发或删除记录。定时同步另核启用状态和表达式。按原版本取得停止新触发与并发启动的正式裁决，核定时任务和历史保留。两次查无在途记录不能证明期间无启动，不据此删除。 | [workflow-graph.test.ts 154](../packages/spark-process/src/tests/workflow-graph.test.ts#L154)、[instance.ts 169](../src/platform-adapters/resources/structured-config/workflow-definition/instance.ts#L169)、[instance.ts 302](../src/platform-adapters/resources/structured-config/workflow-definition/instance.ts#L302)、[formal-topic-pages.test.ts 319](../tests/runtime/page/structured-config/catalog/formal-topic-pages.test.ts#L319)、[instance.ts 332](../src/platform-adapters/resources/structured-config/workflow-definition/instance.ts#L332)、[resource.ts 83](../src/platform-adapters/resources/structured-config/workflow-definition/resource.ts#L83)、[workflow-definition-page.vue 377](../src/views/features/data-platform/structured-config/workflow-definition/ui/workflow-definition-page.vue#L377)、[formal-topic-pages.test.ts 1149](../tests/runtime/page/structured-config/catalog/formal-topic-pages.test.ts#L1149)、[instance.ts 400](../packages/spark-process/src/instance.ts#L400)、[instance.ts 330](../src/platform-adapters/resources/structured-config/workflow-definition/instance.ts#L330)、[formal-topic-pages.test.ts 1134](../tests/runtime/page/structured-config/catalog/formal-topic-pages.test.ts#L1134)、[run-sequence.ts 116](../packages/spark-process/src/run-sequence.ts#L116)、[workflow-graph.test.ts 236](../packages/spark-process/src/tests/workflow-graph.test.ts#L236)、[formal-topic-pages.test.ts 236](../tests/runtime/page/structured-config/catalog/formal-topic-pages.test.ts#L236)、[workflow-graph.test.ts 264](../packages/spark-process/src/tests/workflow-graph.test.ts#L264)、[run-sequence.ts 120](../packages/spark-process/src/run-sequence.ts#L120)、[formal-topic-pages.test.ts 243](../tests/runtime/page/structured-config/catalog/formal-topic-pages.test.ts#L243) |
| [03-07-07-02-01](plan-tree/03-07-07-02-decision-tracking.md#03-07-07-02-01) 领取和打开 | spark-approval | 本地接通 | T-28。办理时从原人待办核实例、步骤、节点和当前表单。[两笔同名任务](../tests/runtime/page/structured-config/workflow/flow-run-page/flow-run-page-runtime.test.ts#L97)各取本笔原表单及业务键，串用步骤即拒绝。多目标由本人选择。正式待办样本和跨端并发另验。 | [use-flow-run-page 322](../src/views/features/workflow/flow-runtime/run-page/ui/use-flow-run-page.ts#L358)、[handling-waiting 30](../src/platform-adapters/resources/system/workflow/manage/flow-run-page/command/handling-waiting.ts#L30)、[flow-run-page-runtime 240](../src/platform-adapters/resources/system/workflow/manage/flow-run-page/flow-run-page-runtime.ts#L244) |
| [03-07-07-02-02](plan-tree/03-07-07-02-decision-tracking.md#03-07-07-02-02) 核表单前置 | spark-approval | 本地接通 | 声明必需保存时，缺保存能力或原保存依据即停止决定。各业务表单仍要提供本身的版本。 | [flow-run-business-submit 11](../src/views/features/workflow/flow-runtime/run-page/model/flow-run-business-submit.ts#L11)、[use-flow-run-page 386](../src/views/features/workflow/flow-runtime/run-page/ui/use-flow-run-page.ts#L423) |
| [03-07-07-02-03](plan-tree/03-07-07-02-decision-tracking.md#03-07-07-02-03) 提交本人决定 | spark-approval | 部分接通 | T-28 · 核决定归属。同一决定前后核原步骤、执行人、本人业务行和原选人。按提交前步骤键区分旧后继，原次换键、改配、同一接收人的多条记录只剩一条时不改判唯一。桌面及移动办理页区分普通撤回、强撤、抢签、退回、强退和驳回。无人员结束分支只允许类型 9、零人数、禁扩选并提交空人员。唯一可见无人员记录撤回时单列，撤下原结束判断，实例状态另查。失联只查不发。FlowServiceImpl 第 836–847 行结束节点有条件更新。FlowPartialEndPersistenceTest 第 197–200、260–274 行只覆盖同人并发提交到结束节点，断言后到者被拒且仅新增一条结束记录。普通分支第 410–418、1012–1020 行先读再按键写。仍需按原请求核普通分支并发有效次数、迟回和后继，不明不重发。 | [flow-run-page-mount.test.ts 1064](../tests/runtime/page/structured-config/workflow/flow-run-page/flow-run-page-mount.test.ts#L1064)、[flow-run-page-mount.test.ts 1100](../tests/runtime/page/structured-config/workflow/flow-run-page/flow-run-page-mount.test.ts#L1100)、[branches.ts 143](../packages/spark-approval/src/input/branches.ts#L143)、[step-handover.ts 416](../packages/spark-approval/src/step-handover.ts#L416)、[approval.test.ts 61](../packages/spark-approval/src/tests/approval.test.ts#L61)、[public-definition-imports.test.ts 265](../tests/scripts/public-definition-imports.test.ts#L265)、[public-definition-imports.test.ts 303](../tests/scripts/public-definition-imports.test.ts#L303)、[flow-run-detail-runtime.ts 108](../src/platform-adapters/resources/system/workflow/manage/flow-run-detail/flow-run-detail-runtime.ts#L108)、[flow-run-detail-runtime.test.ts 132](../tests/runtime/page/structured-config/workflow/flow-run-detail/flow-run-detail-runtime.test.ts#L132)、[step-handover.ts 414](../packages/spark-approval/src/step-handover.ts#L414)、[handling-waiting.ts 95](../src/platform-adapters/resources/system/workflow/manage/flow-run-page/command/handling-waiting.ts#L95)、[handling-readback.ts 67](../src/platform-adapters/resources/system/workflow/manage/flow-run-page/query/handling-readback.ts#L67)、[decision.ts 54](../src/platform-adapters/resources/system/workflow/manage/flow-run-page/query/decision.ts#L54)、[flow-run-page-mount.test.ts 1161](../tests/runtime/page/structured-config/workflow/flow-run-page/flow-run-page-mount.test.ts#L1161)、[branches.ts 157](../packages/spark-approval/src/input/branches.ts#L157)、[handling-readback.ts 130](../src/platform-adapters/resources/system/workflow/manage/flow-run-page/query/handling-readback.ts#L130)、[pagedata.json 138](../config/pages/workflow/flow-workbench/pagedata.json#L138)、[flow-run-page-mount.test.ts 1099](../tests/runtime/page/structured-config/workflow/flow-run-page/flow-run-page-mount.test.ts#L1099)、[flow-run-exec-users.ts 31](../packages/spark-approval/src/flow-run-exec-users.ts#L31)、[branches.ts 137](../packages/spark-approval/src/input/branches.ts#L137)、[handling-readback.ts 86](../src/platform-adapters/resources/system/workflow/manage/flow-run-page/query/handling-readback.ts#L86)、[handling-readback.ts 148](../src/platform-adapters/resources/system/workflow/manage/flow-run-page/query/handling-readback.ts#L148)、[flow-run-page-mount.test.ts 1081](../tests/runtime/page/structured-config/workflow/flow-run-page/flow-run-page-mount.test.ts#L1081)、[handling-readback.ts 80](../src/platform-adapters/resources/system/workflow/manage/flow-run-page/query/handling-readback.ts#L80)、[handling-readback.ts 162](../src/platform-adapters/resources/system/workflow/manage/flow-run-page/query/handling-readback.ts#L162)、[flow-run-page-mount.test.ts 1049](../tests/runtime/page/structured-config/workflow/flow-run-page/flow-run-page-mount.test.ts#L1049)、[approval.test.ts 66](../packages/spark-approval/src/tests/approval.test.ts#L66)、[public-definition-imports.test.ts 300](../tests/scripts/public-definition-imports.test.ts#L300)、[approval.test.ts 77](../packages/spark-approval/src/tests/approval.test.ts#L77)、[handling-readback.ts 83](../src/platform-adapters/resources/system/workflow/manage/flow-run-page/query/handling-readback.ts#L83)、[public-definition-imports.test.ts 288](../tests/scripts/public-definition-imports.test.ts#L288) |
| [03-07-07-02-04](plan-tree/03-07-07-02-decision-tracking.md#03-07-07-02-04) 双方查证 | spark-approval | 部分接通 | T-28 · 核双方可见。业务详情、运行详情和办理页按个人权限查原行、实例与步骤。完整图核发起、普通交接、汇合及逐次退回。仅提示普通撤回恢复轮次不明时，限定本人所选的直接关系，按原发送和撤回步骤、可见执行人及双方状态查证。不配对其他后继，撤权或历史视图释放撤下结果。无人员结束记录要求执行人可读为空，撤回另核。FlowHistoryService 仅准本步收发人查证。原步骤、执行人与后继可独立读回。普通撤回后每次恢复与新步骤的对应须另取正式记录。还需核同笔并发决定的有效次数、后继本人签收及原业务何时按该决定继续，不把已读或后继存在当作签收。 | [bus-flow-detail-page-mount.test.ts 283](../tests/runtime/page/structured-config/workflow/flow-run-detail/bus-flow-detail-page-mount.test.ts#L283)、[approval.test.ts 153](../packages/spark-approval/src/tests/approval.test.ts#L153)、[step-handover.ts 237](../packages/spark-approval/src/step-handover.ts#L237)、[history-binding.ts 147](../src/platform-adapters/resources/system/workflow/manage/flow-run-page/query/history-binding.ts#L147)、[public-definition-imports.test.ts 279](../tests/scripts/public-definition-imports.test.ts#L279)、[flow-workbench-row.ts 85](../src/platform-adapters/resources/system/workflow/manage/flow-workbench/flow-workbench-row.ts#L85)、[flow-workbench-todo-panel.vue 91](../src/views/features/workflow/flow-workbench/ui/flow-workbench-todo-panel.vue#L91)、[flow-run-detail-runtime.ts 266](../src/platform-adapters/resources/system/workflow/manage/flow-run-detail/flow-run-detail-runtime.ts#L266)、[flow-workbench-page.test.ts 46](../tests/runtime/page/structured-config/workflow/flow-workbench-page.test.ts#L46)、[bus-flow-detail-page-mount.test.ts 450](../tests/runtime/page/structured-config/workflow/flow-run-detail/bus-flow-detail-page-mount.test.ts#L450)、[step-handover.ts 264](../packages/spark-approval/src/step-handover.ts#L264)、[bus-flow-detail-page.vue 73](../src/views/features/workflow/flow-runtime/bus-detail/ui/bus-flow-detail-page.vue#L73)、[flow-run-detail-page.vue 88](../src/views/features/workflow/flow-runtime/detail/ui/flow-run-detail-page.vue#L88)、[bus-flow-detail-page-mount.test.ts 48](../tests/runtime/page/structured-config/workflow/flow-run-detail/bus-flow-detail-page-mount.test.ts#L48)、[bus-flow-detail-page-mount.test.ts 341](../tests/runtime/page/structured-config/workflow/flow-run-detail/bus-flow-detail-page-mount.test.ts#L341)、[history-binding.ts 218](../src/platform-adapters/resources/system/workflow/manage/flow-run-page/query/history-binding.ts#L218)、[use-flow-run-page.ts 215](../src/views/features/workflow/flow-runtime/run-page/ui/use-flow-run-page.ts#L215)、[flow-run-page-mount.test.ts 1131](../tests/runtime/page/structured-config/workflow/flow-run-page/flow-run-page-mount.test.ts#L1131)、[pagedata.json 392](../config/pages/workflow/flow-workbench/pagedata.json#L392)、[step-handover.ts 118](../packages/spark-approval/src/step-handover.ts#L118)、[step-handover.ts 314](../packages/spark-approval/src/step-handover.ts#L314)、[bus-flow-detail-page-mount.test.ts 308](../tests/runtime/page/structured-config/workflow/flow-run-detail/bus-flow-detail-page-mount.test.ts#L308)、[bus-flow-detail-page-mount.test.ts 314](../tests/runtime/page/structured-config/workflow/flow-run-detail/bus-flow-detail-page-mount.test.ts#L314)、[use-flow-step-handover.ts 46](../src/views/features/workflow/flow-runtime/use-flow-step-handover.ts#L46)、[history-binding.ts 224](../src/platform-adapters/resources/system/workflow/manage/flow-run-page/query/history-binding.ts#L224)、[bus-flow-detail-page-mount.test.ts 281](../tests/runtime/page/structured-config/workflow/flow-run-detail/bus-flow-detail-page-mount.test.ts#L281)、[step-handover.ts 195](../packages/spark-approval/src/step-handover.ts#L195)、[decision.ts 56](../src/platform-adapters/resources/system/workflow/manage/flow-run-page/query/decision.ts#L56)、[history-binding.ts 171](../src/platform-adapters/resources/system/workflow/manage/flow-run-page/query/history-binding.ts#L171)、[approval.test.ts 336](../packages/spark-approval/src/tests/approval.test.ts#L336)、[bus-flow-detail-page-mount.test.ts 296](../tests/runtime/page/structured-config/workflow/flow-run-detail/bus-flow-detail-page-mount.test.ts#L296)、[public-definition-imports.test.ts 284](../tests/scripts/public-definition-imports.test.ts#L284)、[flow-run-page-mount.test.ts 1083](../tests/runtime/page/structured-config/workflow/flow-run-page/flow-run-page-mount.test.ts#L1083)、[flow-run-page-mount.test.ts 1073](../tests/runtime/page/structured-config/workflow/flow-run-page/flow-run-page-mount.test.ts#L1073)、[handling-readback.ts 162](../src/platform-adapters/resources/system/workflow/manage/flow-run-page/query/handling-readback.ts#L162)、[branches.ts 157](../packages/spark-approval/src/input/branches.ts#L157) |
| [03-07-08-02-01](plan-tree/03-07-08-02-report-output.md#03-07-08-02-01) 选择模板 | spark-report | 本地接通 | T-29 · 核单据范围。主项目在已核发布内容的业务页装配命令，按登录人、应用、节点和主场景核有效标签，按原行业务模型、模板、启用版本及明细范围提示确认。确认后复核，切行、换版或撤权即拒绝。本地范围为当前应用已声明的单据与模板。实服用正式发布动作和本人授权核对允许及拒绝各一例，普通目录与预览不授予出件权。 | [main.ts 340](../src/main.ts#L340)、[business-file-permission.ts 27](../src/platform-adapters/resources/shared/business-file-permission.ts#L27)、[business-output.ts 25](../src/platform-adapters/resources/integration/report/business-output.ts#L25)、[output.ts 56](../packages/spark-report/src/output.ts#L56)、[business-file-host.test.ts 137](../tests/runtime/application/report/business-file-host.test.ts#L137) |
| [03-07-08-02-02](plan-tree/03-07-08-02-report-output.md#03-07-08-02-02) 生成正式成果 | spark-report | 本地接通 | T-29 · 核出件输入。按获准主从范围及单据出件。每次生成独立 outputId 并在原获准目录下分开存放。回执固定原范围摘要、版本、出件号和文件摘要。同一单据多次出件可各按原回执独立取件。本地证明接收人能复核原次文件。ExportController 在执行时选启用模板，未回显执行瞬间的模板版本。实服另核目录权限、换版竞争、原件留存及撤权。 | [output.ts 55](../packages/spark-report/src/output.ts#L55)、[business-output.ts 35](../src/platform-adapters/resources/integration/report/business-output.ts#L35)、[output-command.ts 63](../src/platform-adapters/resources/integration/report/output-command.ts#L63)、[business-file-host.test.ts 170](../tests/runtime/application/report/business-file-host.test.ts#L170) |
| [03-07-08-02-03](plan-tree/03-07-08-02-report-output.md#03-07-08-02-03) 交付与再访问 | spark-report | 本地接通 | T-29 · 核原件交付。结果视图可接收原行、模板版本、文件名、摘要与回执。新实例从有权读取的原业务行取回执，重新核接收资格、企业与原件，下载前比对实际字节并再次核许可。换件或撤权拒绝，不重新出件。本地范围为原回执已按业务规则留存且原件可取。实服需由业务方按原模型保存并重开回执，核独立接收、撤权与原件保留。摘要不能恢复被覆盖的版本。 | [business-output.ts 77](../src/platform-adapters/resources/integration/report/business-output.ts#L77)、[output-command.ts 56](../src/platform-adapters/resources/integration/report/output-command.ts#L56)、[lowcode-design-api.ts 152](../src/platform-adapters/api/design/lowcode-design-api.ts#L152)、[business-file-host.test.ts 108](../tests/runtime/application/report/business-file-host.test.ts#L108) |
| [04-01-03-02-01](plan-tree/04-01-03-02-page-runtime.md#04-01-03-02-01) 解析正式来源 | spark-page-delivery | 本地接通 | 运行池校验发布指针，原生会话独立核来源。两类版本不互认，预览不能替代发布。 | [page-runtime-pool 557](../packages/spark-app/src/router/page-runtime-pool.ts#L557)、[native-page-runtime-session 116](../packages/spark-app/src/router/native-page-runtime-session.ts#L116) |
| [04-01-03-02-02](plan-tree/04-01-03-02-page-runtime.md#04-01-03-02-02) 接收调用 | spark-page-delivery | 本地接通 | 接收调用时按声明解析必需视图。无场景或可选缺失按声明处理，不猜默认视图。 | [runtime-page 433](../packages/spark-project-model/src/page/runtime-page.ts#L433)、[page-runtime-pool 612](../packages/spark-app/src/router/page-runtime-pool.ts#L612) |
| [04-01-03-02-03](plan-tree/04-01-03-02-page-runtime.md#04-01-03-02-03) 布局与事件 | spark-page-delivery | 本地接通 | 按实例装载渲染器、脚本和事件，动作持有原次目标。双实例互不共享运行状态。 | [SparkPageRenderer 382](../packages/spark-component/src/page/renderer/SparkPageRenderer.vue#L382)、[action-executor 548](../packages/spark-component/src/page/actions/action-executor.ts#L548) |
| [04-01-03-02-04](plan-tree/04-01-03-02-page-runtime.md#04-01-03-02-04) 重核与交付 | spark-page-delivery | 本地接通 | 确认后按原目标提交，核对实际回执。未确认或部分成功保留逐项处理依据。 | [action-executor 178](../packages/spark-component/src/page/actions/action-executor.ts#L178)、[action-data 903](../packages/spark-component/src/page/actions/action-data.ts#L903) |
| [04-01-03-02-05](plan-tree/04-01-03-02-page-runtime.md#04-01-03-02-05) 取消与退出 | spark-page-delivery | 本地接通 | 原生会话释放与本地撤改分离。已发请求按原回执接续，退出不代替撤销服务写入。 | [native-page-runtime-session 198](../packages/spark-app/src/router/native-page-runtime-session.ts#L198)、[action-data 961](../packages/spark-component/src/page/actions/action-data.ts#L961) |
| [05-01-03-02-01](plan-tree/05-01-03-02-component-interactions.md#05-01-03-02-01) 登记能力 | spark-component | 本地接通 | 构建扫描和运行登记分工，按原声明查组合属性和方法。目录不提供业务许可。 | [vite.config 156](../vite.config.ts#L156)、[register-renderers 247](../packages/spark-component/src/components/register-renderers.ts#L247) |
| [05-01-03-02-02](plan-tree/05-01-03-02-component-interactions.md#05-01-03-02-02) 实例与视图 | spark-component | 本地接通 | 实例按声明解析命名视图，标准表格消费绑定结果。缺失、重名不退回首项。 | [runtime-page 433](../packages/spark-project-model/src/page/runtime-page.ts#L433)、[RendererTable 16](../packages/spark-component/src/components/containers/data-views/RendererTable/RendererTable.vue#L16) |
| [05-01-03-02-03](plan-tree/05-01-03-02-component-interactions.md#05-01-03-02-03) 展示与输入 | spark-component | 本地接通 | 字段按读写状态分别呈现隐藏、脱敏或可编辑，必填不授予可读。数字框未设限时按实际有限数值交由模型校验，显式上下限和只读约束保留。本窗首写预检明确拒绝且未派发时保留原行修正。四个文件控件值均为字符串。缺权限载荷的含义仍待服务确认。 | [useFieldPermission 98](../packages/spark-component/src/components/fields/context/useFieldPermission.ts#L98)、[FieldText 56](../packages/spark-component/src/components/fields/data-components/text/FieldText/FieldText.vue#L56)、[useDataViewRecordEditing 221](../packages/spark-component/src/components/containers/support/crud/useDataViewRecordEditing.ts#L221)、[file-field-value-props.test 35](../packages/spark-component/src/tests/runtime/file-field-value-props.test.ts#L35)、[FieldNumber 118](../packages/spark-component/src/components/fields/data-components/value/FieldNumber/FieldNumber.vue#L118)、[field-basic-value-controls.test 696](../tests/ui/field/value/field-basic-value-controls.test.ts#L696) |
| [05-01-03-02-04](plan-tree/05-01-03-02-component-interactions.md#05-01-03-02-04) 事件与销毁 | spark-component | 本地接通 | 表格确认后核原选择。按钮区分缺少可选参数和错误交接，按原实例回查，释放不沿用。 | [RendererTable 614](../packages/spark-component/src/components/containers/data-views/RendererTable/RendererTable.vue#L614)、[RendererButton 272](../packages/spark-component/src/components/containers/layout/action/RendererButton/RendererButton.vue#L272) |

**四处交付缺口的合同依据**

| 原计划 | 已查到的正式接口或参考位置 | 仍缺的接收条件 |
| --- | --- | --- |
| 03-07-05-02-02 | [按工作表](../backend-api-contracts/endpoints.ts#L1184)和[按方案](../backend-api-contracts/endpoints.ts#L1209)均声明 `AjaxResult<unknown>`。主仓消费登记未列出两条导入调用。 | 导入服务需给原批、分项、原行与正式目标键、各项终态和未决查询。先混合成功、失败、未知及未处理，再由接收方按键核对。 |
| 03-07-07-02-04 | [决定提交](../backend-api-contracts/endpoints.ts#L469)与[步骤历史](../backend-api-contracts/endpoints.ts#L565)均有[主项目调用](../backend-api-contracts/appworks-consumer-ledger.json#L1412)。 | 审批服务需给原决定、实际生效人和后继任务的键映射。双会话提交只能一笔生效，后继人按原任务独立查收。 |
| 03-07-08-02-02 | [导出路径](../backend-api-contracts/lowcode-endpoint-ledger.json#L3304)仅有参考源码特征记录。正式端点定义和主项目消费登记中均未定位这一报表调用。 | 引擎需给版本、完整授权过滤、执行请求与任务回执。按跨页样本核对输出范围，不能以保存版本或 Excel 通用导出代替。 |
| 03-07-08-02-03 | [版本维护](../src/views/features/integration/report/ui/report-management-page.vue#L344)与文件快照未用正式产物键串联。 | 引擎和文件服务需给产物定位、版本和访问裁决。接收人独立打开核内容，撤销后旧入口和新实例均须复验。 |

**继续抽象的边界**

- **已合并**　同一查询是否足以开始新操作，由数据包判断。原文件与上传回执是否仍相符，由文件包判断。批量包核 PDF 原文件清单与任务对应关系。标准按钮统一处理宿主命令的可选 JSON 和结果参数，原次回执由业务宿主核对。库表只读归属、任务派发、模板采用和图片插入由各自宿主复核。
- **保留现有分工**　模型新建与改名都显示已派发状态，但新建按新增映射、改名按原引用重查。级联和关系编辑器共用忙碌提示，变更目标不同。登录、人员注册和企业注册的提交入口相似，各有独立表单和命令。未据相似代码建立新包或合并回执。
- **待合同后接入**　导入服务交原批、行键和逐行终态，批量包据此汇总。审批服务交决定键、后继任务和双方独立回读，审批包核原决定。报表引擎交授权过滤、任务及产物键，报表包接收，文件包按原版本重开。四项均需独立接收方验证，不能从模板保存、历史记录或文件目录推导。

**如何核对余项**　原功能表中，28 条标为验证复用，17 条核定合同，14 条补齐功能，7 条解除限制。这是策划时的处理方向。14 条中，AI 候选占 4 条，项目模型 2 条，基础类型、结构化数据、参考数据各 1 条，批量处理 3 条，报表和页面交付各 1 条。逐条对照后续日志可见，部分能力已在本地接通。例如[批量处理](plan-tree/03-07-05-02-batch-results.md#现状与建设计划)第 993、994 批已按原上传键恢复 PDF 任务，跨实例核原件和报告仍缺任务服务的版本合同。[报表](plan-tree/03-07-08-02-report-output.md#现状与建设计划)能维护目录和版本，生成、交付及再次访问仍须由引擎提供正式任务和产物键。不能把这 14 条直接当成未开发数，也不能把包内用例数折算成业务完成率。

**实施与反例**　宿主继续负责原执行域、原查询和业务差异。八个宿主源码文件共增 27 行、减 62 行。第 1254 批核到规则方向、同序依赖和分组字段，额外模拟规则结果少一行时，现有 SPARK Data 已报缺页，未另设页面总数判断。第 1255 批将普通退回接到已有唯一候选校验。第 1256 批将报表归属改为常驻过滤，三入口共用版本范围判断。没有新建服务、授权、查询或提交入口。

**跨层验收**　三个包的类型检查、lint 和 `pnpm run verify:cross-layer` 均退出 0。第 1254 批[包内 2 项和原视图 11 项](plan-tree/03-07-05-02-batch-results.md#现状与建设计划)，第 1255 批[包内 3 项和命令 159 项](plan-tree/03-07-07-02-decision-tracking.md#现状与建设计划)，第 1256 批[包内 3 项和页面 77 项](plan-tree/03-07-08-02-report-output.md#现状与建设计划)。普通退回遇多份候选、重复键或非标量键未发命令。额外过滤或错误版本引用的删除反例改前各保存两次，改后均无保存，原两个版本均保留。以上为本地回归，未取得新的实服样本。

**声明与构建**　`pnpm run generate:class-model-surface` 生成 1,909 个分片、3,683 个符号、2,574 个类型索引项。13,449 个属性和 4,471 个方法均有非空说明，语义缺口 0。与 `32246c64e` 留存包比较，类型与组件索引相同，忽略生成时间后，转换规则定义有变化，新增物理列计算和版本范围两个模块。构建清单和全部分片逐个比对一致。通过 Node 从三个包的构建入口导入并检查新旧 API。

**合并验收**　`pnpm run verify:dist` 含构建包、根类型检查、lint、规则和 ClassModel 5 文件 66 项。`pnpm run test:run --maxWorkers=2 --silent=true` 根 929 文件 20,186 项，`pnpm run test:packages:run --maxWorkers=2 --silent=true` 十五包 203 文件 3,484 项。两组覆盖 test:all 范围。上述命令和 `pnpm run build` 均退出 0。保留 2 项模型提示、94 条页面待审诊断、编译选项提示和 4 条动态导入提示。现有 15 包承接本轮公共规则，未扩展权限、服务或部署范围。[正式取证](formal-acceptance-recovery.md#三项材料独立核对)仍按原责任方分项核验，编号另按[原应用样本](#appworks-numbering-catalog-1252)恢复。

**版本交接**　产品提交 `40e4777f4207f818eaceaa5a5cc6966b9d6ae41d` 经 git ls-remote 独立回读 origin/main、gitlab/1031、github/master 一致。按[构建指纹](#appworks-build-digests)核 2,348 个文件和 44 个入口引用，整包及四个反例通过。`artifacts/appworks-implementation-takeover` 留存按路径和原字节逐项回读的 `40e4777f4-release-dist.zip`（7770072 字节，SHA-256 `736a96afd48816c22860356477930f109e4089a2901ae8c90847ffe481a8147e`）和 `40e4777f4-acceptance-forms.zip`（SHA-256 `54434ee04e4f6eb5921336188ba2d46d9e92b7e43ab841b86ad13b45db84ed0c`）。模板均未填报，未部署。无本批临时脚本或解包目录待清理。

<a id="appworks-system-page-switch-1253"></a>

**2026-12-21 第 1253 批（I-01、I-05，工作包 01，01-01-03-02-04，1 批，本地及单企业切换已验）。** 第 1252 批首次切换观察到临时身份错误。原 `e8590fe5f` 只覆盖身份锁定期。用当前 P07 解析器和内存路由重现，A 的实例已释放，B 的入口登记已装好而路由仍待确认时，原地址显示“原页面身份已失效”，随后 B 正常提交。主仓 main 改前干净，三端同版 `5120233e82cc9858b2819b9ca508398abe624ba6`，改前根类型检查退出 0。由应用壳核对切换提示的结束时机，保留旧身份和页面立即失效、目标独立解析及取消后的真实错误。范围限身份解析器、包内与宿主回归、所属计划和交接记录。验导航重定向、确认等待、终止、被新切换取代及非导航刷新。不改个人准入或应用选择。

- **前后差异**　原登记完成后解除身份锁，原路由尚未离开，宿主将无实例解读为入口失效。改前内存路由在 A → B 之间取得 `switching=false`，B 提交后解析正常。改后[解析器](../packages/spark-app/src/router/system-page-identity/system-page-identity-resolver.ts#L181)分别处理实例锁和提示。重置时立即释放旧实例，新登记就绪后允许核定目标身份。提示跟随本次导航及其重定向，提交、取消或异常时结束，旧导航迟到不终止后一次。独立刷新没有在途导航时仍按原规则显示真实错误。原反例中 A 无实例且提示切换，B 确认后有新实例且提示解除。
- **回归检查**　改前[包内](../packages/spark-app/src/tests/router/system-page-switch.test.ts#L32) 4 项及[宿主](../tests/runtime/auth-nav/navigation/enterprise-default-commit.ts#L39) 1 项反例均失败。改后 `pnpm run verify:cross-layer` 包内 4/4、项目导航守卫 85/85 通过。宿主在企业默认项末次核对期间已清原节点，尚未挂载新运行页，只显示切换状态，确认后挂载一次。动态路由、系统页签及应用列表 3 文件 134 项通过。包内类型检查初次退出 2，重定向来源比规范化路由更宽。沿用 Vue Router 的 `redirectedFrom` 声明后，包类型检查与变更文件 ESLint 退出 0。校正 3 个计划文件中 5 处受影响的源码定位。
- **浏览器只读烟测**　Edge 159 本地生产构建经仓库同源代理，一次冷登录，73 个不同键与 73 张应用卡。原登记应用按键和卡片核对后进入，个人菜单的目标路径和实际页面一致。监测从点击前至数据编码入口就绪的 DOM 插入和绘制帧，出现切换提示 1 次，身份错误节点和原身份失效文案均为 0。屏蔽消息推送及离线消息各 1 次，无脚本异常，未再选编码筛选项、未读组合、未写业务数据。只验入口切换，未替代部署、默认应用或双企业授权证明。
- **模型**　`pnpm run generate:class-model-surface` 退出 0。1,907 个分片、3,683 个符号、2,574 个索引项。13,449 个属性和 4,471 个方法说明均非空，语义缺口 0。与 `111dd9682` 比较，类型和组件索引均一致，仅 SystemPageIdentityResolver 的声明变化。生成与构建的清单及各分片相同，清单 SHA-256 `57f87eab4a21764bd858b80a53921ff6d66ba459737a9a7384cea748b9dda76e`。
- **合并验收**　`pnpm run verify:dist` 含根类型、lint、规则及 ClassModel 5 文件 66 项，`pnpm run build` 及 test:all 两段均退出 0。根项目 `pnpm run test:run --maxWorkers=2 --silent=true` 928 文件 20,174 项通过。十五包 `pnpm run test:packages:run --maxWorkers=2 --silent=true` 202 文件 3,480 项通过，重叠不相加。保留 2 项模型工厂提示、94 处行序列化待审和 4 项动态导入提示。正式接口 611 个端点、241 处静态消费。
- **接续**　工作包 01 的本次误报已关闭。按原矩阵与[八项交付](plan-tree/00-appworks-plan.md#八项交付的证据边界)复核，未取得其他本地工作令的新输入。部署方待补在服版本与逐应用委派，企业方待补有效默认应用普通成员，工单方及两企业待补正式应用、同键样本及办理授权。编号按第 1252 批等候可读方案。预览和隔离浏览器均已关闭。
- **版本交接**　产品提交 `32246c64e8bdb7e2d5197900bb8888fba4125122` 已通过 git ls-remote 独立回读 origin/main、gitlab/1031、github/master，三端同版。[构建指纹](#appworks-build-digests)已登记，入口、整包 2346 项、44 处入口引用及四项反例通过。前版提交被拒绝，材料工具 9/9，三种空表各退出 2。Edge 159 分别从构建目录与 ZIP 打开首页。知识 Worker 命中 15 个成员说明，含切换、原实例释放和入口登记，3 个内部类型未公开。两次离线检查均无外部请求或浏览器异常。主仓 `artifacts/appworks-implementation-takeover` 留存逐项回读的 `32246c64e-release-dist.zip`（7716063 字节，SHA-256 `705d1e683ae2a0f55241aedeb1acb397c1ed1f0880eedfdd4268ecb38e9c0a0e`）及 `32246c64e-acceptance-forms.zip`（SHA-256 `7d5f6f5dd491702d73ac6664c09eb868b6f8d0d579b847396005d2a7af62ba90`）。未部署，无本批临时脚本或解包目录待清理。

<a id="appworks-numbering-catalog-1252"></a>

**2026-12-21 第 1252 批（I-03、I-07，工作包 08，03-06-08-02-01，1 批，目录实服只读已验，组合待样本）。** 第 1251 批收紧组合字段检查，包、资源和工作区已本地验证。原 `7f149c14d` 的 `evidence/data-chain-smoke/2026-11-02-code-initialization-service-audit.json` 只证明当时接口读到 18 个组合。本次用产品 `111dd9682` 的本地构建经仓库同源代理，按当前人从应用目录、本人导航、应用选择到[编码目录](../src/views/features/data-platform/structured-config/data-code/ui/data-code-list-page.vue)核对能否重开该规则。限正常登录和页面只读查询，未直接调用组合接口。

- **实际入口**　主仓 main 及三个正式远端起点 `cf1778b2e5cc7c43f204c124475859d4505ca654`。Edge 159 一次冷登录。应用目录 73 个不同键，原登记键与历史样本的应用键一致，卡片唯一。首次进入及同会话重开目录后再进入，本人菜单均包含数据编码目标，实际应用路径和目录场景匹配。首次切换期间观察到原页面身份失效的临时提示，等待期间再次定位旧卡片超时，未再次派发。重开观察到目录、切换中和目标页，未捕获持续的错误页。隔离消息推送与离线消息各两次，未转发到服务。
- **结果与下一步**　当前人可选应用仅一项，键与原登记一致。首次选择、原目录刷新及重开再选共三次 `Base_CodeDesign` 查询均返回 0 行。刷新和重开复核 HTTP 与业务码均为 200，Count 为 0，应用头、场景头均匹配。重开时核准[级联](../config/pages/structured-config/data-code-catalog/pagedata.json#L29)的 `AppID in` 使用原应用键，页面 0 行、空态可见、方案设计禁用、目录无告警。组合查询、领号及业务写入均为 0。不能据此判断原规则已删除或用户无权。编码方提供当前可见、已保存且有顺序号和循环段的规则及可用查询身份后，按原键重开并对照组合与正式记录。无在服前端版本、初始化写入或正式分配证据。
- **工程边界**　仅交接取证结果。程序、配置及测试未变，沿用第 1251 批合并验收。预览进程和隔离浏览器均已关闭，未留登录资料、原始响应或临时脚本。原三项正式输入及其他 A–F 缺口按[恢复条件](formal-acceptance-recovery.md#一有材料的分项先验)分别接续。

<a id="appworks-initialization-combinations-1251"></a>

**2026-12-21 第 1251 批（I-03、I-07，工作包 08，1 批，本地已验）。** 03-06-08-02-01。第 1250 批已核初始化目标。继续反查组合到正式记录的映射，发现宿主将缺列当空值。只读样本删除第二段后 `A202611` 缩为 `A`，删除 `rowid` 或 `InitVal` 后仍可进入新增编辑。主仓 main 改前干净，三端同版 `2a38278be5574a925a03feff630ebbb579039ac3`，根类型检查退出 0。P13 根据已保存规则统一核循环列、区间、待用值、正式键及重复组合，宿主用同一结果选择原查询与投影。保留显式空值、旧记录空节点归属、原权限及既有回执。退出核缺项不误查、不误建，保存后缺项不确认，纠正后只核原次。范围含包、初始化资源、消费者与验证记录，不涉及正式领号或实服写入。

- **承接与缺陷**　按[计划树](plan-tree/00-appworks-plan.md#包项目功能与计划)文件名复核 19 项、87 个交付项和 217 处源码定位。延续第 1248 批的六个独立包和四项原承载。六包根入口在 `src/` 被 46 个生产文件及 1 个测试夹具直接引用。与拆分前 `88428e424` 相比，`src/` 按 Git 不识别改名统计净减 2,739 行。本批只复开工作包 08。改前[资源测试](../tests/runtime/page/structured-config/data-code/initialization/resource.test.ts#L120)13 项通过，4 个反例失败。原实现可将缺循环段的行匹配到另一个前缀，缺键时误走新增，缺待用值时生成空串。原段值为空且回读漏列时，前缀未变，旧实现误报成功。
- **原组合与正式查询**　[编号包](../packages/spark-numbering/src/initialization-combinations.ts#L44)核本次已存规则的列序、完整字段、区间、前缀及正式键唯一性。显式空值沿用已有合同，数字 0 保留，非文本正式键不转为字符串。[宿主](../src/platform-adapters/resources/structured-config/data-code/initialization-resource.ts#L60)用同一批结果选择正式记录及构造编辑投影。仍由原查询判断归属、可见性及新增或修改权。保存已生效而回读缺列时保留原批次，禁止切月与关闭，响应恢复后按原批次和原键核验，不重发。
- **跨层验收**　`pnpm run verify:cross-layer` 两次各核包内 27/27，分别配对[资源](../tests/runtime/page/structured-config/data-code/initialization/resource.test.ts#L137) 17/17 和[工作区](../tests/runtime/page/structured-config/data-code/initialization/workspace.test.ts#L36) 4/4，退出 0。本地夹具覆盖历史空节点归属、拒绝新增、字段隐藏、漏列及纠正、原行修改和跨月新增。选择 12 月录入 009，回读缺列后重核，保持一次写入，重新打开 12 月仍读到同键与 009。编号消费及公共入口定向 19 文件 226 项通过，后增工作区恢复反例计入第二次跨层与全量。构建包 ESM 10 项断言通过。
- **声明交付**　`pnpm run generate:class-model-surface` 退出 0。1,907 个分片、3,683 个符号，13,449 个属性和 4,471 个方法说明均非空，语义缺口 0。对照 `0ae4cac79`，索引新增 CodeInitializationCombination，原有项只变更 CodeInitializationTarget 的类型声明，输入和规则的 6 个字段均可见。无索引丢失，组件索引未变。生成与构建清单及分片逐项相同，清单 SHA-256 `ef3a399f537c9ce96b1bb23afdcd96cdffd841d6d7f9c879524747e9d3a27e80`。
- **合并验收**　编号包类型检查、变更文件 ESLint、`pnpm run verify:dist`（含根类型、lint、规则及 ClassModel 5 文件 66 项）、`pnpm run build` 及 test:all 的两个范围均退出 0。`pnpm run test:run --maxWorkers=2 --silent=true` 根 927 文件 20,169 项通过。`pnpm run test:packages:run --maxWorkers=2 --silent=true` 十五包 201 文件 3,476 项通过，重叠不相加。接口检查 611 个端点、241 处静态消费。保留既有 2 条模型工厂提示、94 条行序列化待审、4 条动态导入提示。
- **接续**　工作包 08 的本次缺项已关闭。未新增实服证据。编号方仍需确认正式分配查证、并发和对象建立次序。核原矩阵与[八项交付](plan-tree/00-appworks-plan.md#八项交付的证据边界)，未发现其他已具备输入的本地工作令。按[独立验收条件](formal-acceptance-recovery.md#三项材料独立核对)分别接收部署方的在服版本与逐应用委派、企业方的有效默认应用普通成员样本、工单方与两企业的正式版本和按原键办理授权。
- **版本交接**　产品提交 `111dd96826a5659de56a11cbc88cf9f8db10edb9` 已通过 git ls-remote 独立回读 origin/main、gitlab/1031、github/master，三端同版。[构建指纹](#appworks-build-digests)已登记，入口、整包 2346 项、44 处入口引用及四项反例通过。前版提交被拒绝，材料工具 9/9，三种空表各退出 2。Edge 159 分别从构建目录与 ZIP 打开首页。知识 Worker 命中组合 5 个字段、目标循环列和 6 项既有方法说明，3 个内部类型未公开，无外站请求或浏览器异常。主仓 `artifacts/appworks-implementation-takeover` 留存逐项回读的 `111dd9682-release-dist.zip`（7716009 字节，SHA-256 `60e029687827b5eef629a7f87fd9190401a7509fcaf0f07570b2cb6dc11d9b98`）及 `111dd9682-acceptance-forms.zip`（SHA-256 `a6a8edcbd369b6423bce0c01a00476f5d33803dd315b3d0a1b6e646849b6964a`）。未部署，无本批临时脚本或解包目录待清理。

<a id="appworks-edit-scope-1250"></a>

**2026-12-21 第 1250 批（I-02、I-03、I-07，工作包 04、08、10、12、16，1 批，本地已验）。** 03-04-05-02-03、04 与 03-06-08-02-01。第 1248 批将编号规则移入 P13，第 1249 批修复字典维护的数值身份。沿实际编号消费者反查，分段保存未用预览的段号条件，类型字典取首条文本，初始化取首个顺序号。RC-03 只覆盖无草稿的读取完整性。改前视图按显示行数核总数。先在 14 个宿主文件定位 16 处增删计算，再沿调用链找到另两处用变量计算的同类判断。主仓 main 改前干净，三端同版 `f158e01f1a7fb6f64d0c5fccbaf556c788c4c1bc`，根类型检查退出 0。复现不完整结果被草稿补齐与编号规则歧义。由 P03 核原查询和结构编辑，P13 统一段号、类型及初始化目标。按实际范围接回模型和视图设计、流程、Excel 及编号。保留按原键的局部编辑、授权、原回执恢复及正式分配边界。验证未读全或歧义不发命令，完整编辑、纠错、保存及回读可用。

- **按文件名核对**　继承第 1217 批全仓反向审核、第 1248 批拆包及第 1249 批的字典输出约束。沿[计划树](plan-tree/00-appworks-plan.md#包项目功能与计划)核 19 个项目、87 项内容和 217 处源码定位。现有 15 个运行与建设包，目录插件另计。六个新包的根入口均有实际使用方，按 `src/` 内直接引用去重共 46 个 TS 或 Vue 文件。P10 的执行域、P11 的工作台人工采用流程、P09 的合同库、P19 的外部结果保留原责任方。未另开请求、授权或保存入口。
- **P03**　[正式结果与整组编辑](plan-tree/03-04-05-02-data-execution.md#验收标准)先核原查询身份、加载代次、总数及分页状态。服务报两行只返回一行时，补一行草稿不能通过。完整结果暂存增删可继续编辑，增删相抵仍不能算正式回读。整合原 18 处计算，连同编号，宿主 17 个文件有 23 处调用。主键预检在筛选变化后拒绝未刷新的原视图，重查后仍只核指定模型与字段。仅工作流输入投影显式接纳无模型、接口、CRUD 配置及 owner 的静态数据。连线变化时拒绝依赖旧图的新提交，允许在原工作流、原节点和原批次核验未知回执或取消本地草稿，未重发保存。
- **P13**　[编号分段](plan-tree/03-06-08-02-number-allocation.md#验收标准)按当前设计有效值查重。重复或超出安全整数范围不新增，原分段未读全不能重编描述。按 `Dict_CodeNodeType.nodeTypeValue` 查唯一可读值，`2` 与 `02` 同时存在时不取首条。当前初始化命令没有目标选择器，多个顺序号串只阻止初始化。父编码的日期同样核对段号。模拟应用 A 的 C1 编辑，冲突时零保存，纠正后提交并刷新主表和分段，示例与初始化排序一致。类型未读全仍可单独改名，不改描述。未执行真实领号或业务写入。
- **定向与返工**　改前 7 个反例失败、50 项通过。首轮 3 个宿主测试文件 25 项失败，另有新增编码提示 1 项失败。修正静态投影与提示先后，主键用例补筛选变更拒绝及重新读取，5 文件 171 项通过。扩查来源后 3 项恢复测试失败，分离提交与原次复核。包类型检查曾报测试的可选键，ESLint 曾报可选链，新增类型首次生成有 1 个说明缺口。均在源码纠正。首轮 6 组 `pnpm run verify:cross-layer` 退出 0。数据包 53/53、编号包 13/13 分别与编号宿主 9/9 配对。数据包另核主键 31/31、工作流 119/119、审批图 41/41 和 Excel 15/15。构建入口 ESM 9 项通过。
- **全量回归发现的文件预览问题**　首轮根 927 文件中 925 个通过。20,145 项通过，2 项失败，都因新视图预览将已完整读取的场景文件判为未读全。项目模型包未声明总数来源。补包内反例，改前 1 项失败，补全测试夹具中正式模型 ID 和名称后，[文件查询](../packages/spark-project-model/src/scenario/scenario-definition-resource.ts#L315)在文件存在时采用筛选后、分页前的计数。保存结果与选中范围的键集合不符时不作读全证明。完整文件允许单个新增视图草稿预览，缺文件、部分页、其他视图未结修改仍拦截。追加两组跨层验收，项目模型包各 11/11，设计会话 57/57、页面 5/5，均退出 0。未放宽测试和门禁。
- **模型与交付面**　`pnpm run generate:class-model-surface` 退出 0。1,906 个分片、3,679 个符号，13,435 个属性和 4,471 个方法说明均非空，语义缺口 0。与 `1b3e8bb91` 对照，新增 WorkflowFieldCommand 索引，无类型丢失，已有声明仅 DataView 与 QueryReadResultDelegate 变化，组件索引一致。生成与构建清单及分片逐份相同，清单 SHA-256 `d3276977a46c3f4681963a111cc7d5bf3e5a29026b7174c6c781a6ad77851ef1`。
- **合并验收**　数据、编号、项目模型三个包的类型检查通过。定版 `pnpm run verify:dist` 含根类型检查、lint、规则及 ClassModel 5 文件 66 项，`pnpm run build` 及两段全量测试均退出 0。根 `pnpm run test:run --maxWorkers=2 --silent=true` 927 文件 20,150 项通过。十五包 `pnpm run test:packages:run --maxWorkers=2 --silent=true` 201 文件 3,462 项通过。覆盖 test:all，两段有重叠，分别计数。保留 2 条模型提示、94 条行序列化待审和 4 条动态导入提示。接口检查仍为 611 个端点、241 处静态消费。
- **接续**　工作包 04、08、10、12、16 本次复开的本地问题已验。按原矩阵和[八项交付](plan-tree/00-appworks-plan.md#八项交付的证据边界)核对，没有新增已定案且具备输入的本地工作令。场景文件按实际 owner 的本地夹具验证，尚需服务方的正式版本、资源绑定、条件写入和下游证据。编号方仍须确认正式分配、并发及引用条件。未新增实服证明。部署方补在服版本和逐应用委派，企业方补有效默认应用的普通成员，工单方及两企业补正式版本、原键和办理授权。按最早具备条件的交付点独立复验。
- **版本交接**　产品提交 `0ae4cac7943f6328d7170e032003ad9761b75456` 已通过 git ls-remote 独立回读 origin/main、gitlab/1031、github/master，三端同版。[构建指纹](#appworks-build-digests)已登记，入口、整包 2345 项、44 处入口引用及四项反例通过。前版提交被拒绝，材料工具 9/9，三种空表各退出 2。Edge 159 分别从构建目录与 ZIP 打开首页，知识 Worker 命中场景文件查询、整组编辑、完整读取、原结果与原行捕获、顺序号前驱六项说明，两个内部类型未被公开。无外站请求或浏览器异常。主仓 `artifacts/appworks-implementation-takeover` 留存逐项回读的 `0ae4cac79-release-dist.zip`（7713506 字节，SHA-256 `787d3a27e2cb7f21e81a7d48f3cd2840173d53b3221dc953505c2355cd7f58b6`）及 `0ae4cac79-acceptance-forms.zip`（SHA-256 `b67a3067b228657c787c58e2009d5251da3d1851521f936f7cd7de4a324f61d6`）。未部署，无本批临时脚本或解包目录待清理。

<a id="appworks-dictionary-keys-1249"></a>

**2026-12-21 第 1249 批（I-02、I-03、I-07，工作包 04、06、09，1 批，本地已验）。** 依据 03-06-02-01 和 03-06-07-02-02 的业务值查重与正式来源交接。第 884 批按文本核过重复，第 1248 批迁入参考数据包。拆包后反查实际接收端，发现数据空间将数值编码声明为 double，维护、候选追加和转数值仍按文本占位。主仓 main 改前干净，三端基准 `e2a642e589deab63153139093244982bdda4d8da`，根类型检查退出 0。只复开编码比较，保留旧设计读取、原查询、身份、字段权限及存储值。以正式数据视图、表单、候选和来源模型验证数值同值拒绝，字符编码保留前导零，冲突零写入，修正后只提交一次。

- **根因与范围**　工作包 06 主责，04、09 接收。按 P12 的 03-06-07-02-02 及 03-06-02-01 核对已保存的字典定义、维护行与来源字段。原来只比较修剪后的文本。表单把 `0.0` 加入已有 `00` 的数值字典，转型也允许两项在消费时合并。保留第 884 批原查询与读全检查。参考数据包统一 `DictionarySchema.valueFieldType`、`comparisonKey` 及有限十进制检查，来源装配消费同一输出类型。正式标记 `1` 依下游 double 比较正负零、补零、指数及精度相同的编码。字符值仍只去首尾空白、忽略大小写后比较。原编码、显示名和正式行键分别保留。
- **业务交接**　字典维护人在原查询修改、追加或改类型时，分别按最终编辑值、候选整批、转型后完整范围查重。冲突不发保存，既有编辑留原视图，候选整批不入草稿。仅改名称不重写历史编码。修正后只提交一次，另一实例重开原字典并核对原值，再追加同值仍拒绝。模型来源及逻辑视图保留原读取合同，未迁移历史行。模拟正式格式的数据视图、表单及请求，未取得真实并发唯一性、停用、版本或跨应用采用证明。
- **定向**　改前 `pnpm exec vitest run` 两文件 7 项反例失败、152 项通过。初修 4 文件 228 项通过。增加重开和历史维护检查，首次 `pnpm run verify:dist` 因工作区测试文件 1,545 行退出 1。数值用例独立成文件，原文件保持原样，未放宽限制。定版 `pnpm run verify:cross-layer` 包内每次 4/4，数值工作区 7/7、既有工作区 115/115、维护表单 38/38、模型来源 65/65，均退出 0。产物独立 ESM 导入 7 项通过。
- **模型和构建**　`pnpm run generate:class-model-surface` 退出 0。1,906 个分片、3,676 个符号，13,425 个属性、4,469 个方法说明无空缺，语义缺口 0。对比 `cc3518235` 交付包，2,572 个类型索引及组件索引一致，只有 DictionarySchema 声明变化。生成与构建清单及分片逐份相同，清单 SHA-256 `3ecf9208f2d96372f0ac058bc5a84d9673125f788ada5a421ee5f9ac99e4ba6f`。
- **历次交接核对**　从第 1216 批 `316902c10` 至 `e2a642e58` 主线 61 次提交中，28 版构建 ZIP 的入口、脚本、清单、逐文件整包指纹及入口引用数与登记一致。前两版仅交构建包。另 26 份验收表包均校验目录、CRC 和指南版本。`518cc1448` 版验收表未记压缩包摘要，仅能确认现存结构和指南版本，当前 SHA-256 `008baa84afc9eca36c7163d8817215c07df81140df0b46df098d4888a689b04f`。保留原件。表格为空白取证模板，不计入正式验收。
- **合验**　参考数据包类型检查、ESLint、修正后的 `pnpm run verify:dist`（含 verify 和 ClassModel 5 文件 66 项）、`pnpm run build` 均退出 0。根 `pnpm run test:run --maxWorkers=2 --silent=true` 926 文件 20,124 项通过。十五包 `pnpm run test:packages:run --maxWorkers=2 --silent=true` 201 文件 3,445 项通过，覆盖 test:all 的两段，不累加。保留 2 条模型提示、94 条行序列化待审及 4 条动态导入提示。未改变 611 个端点或 241 处静态消费。
- **接续**　04、06、09 本次复开的比较问题本地已验。并发唯一性及停用仍待字典服务方给出条件与正式回执。没有新的部署、企业成员或工单输入，未重开实服主题。按[八项交付](plan-tree/00-appworks-plan.md#八项交付的证据边界)恢复，优先核企业接入的在服版本与个人入口，只收到其他证据时单独核对应交付。
- **版本交接**　产品提交 `1b3e8bb915b4a5127432b6c778b169383b641a7d` 已通过 git ls-remote 独立回读 origin/main、gitlab/1031、github/master，三端同版。[构建指纹](#appworks-build-digests)已登记，入口、整包 2345 项、44 处入口引用及四项反例通过。前版提交被拒绝，材料工具 9/9，三种空表各退出 2。Edge 159 分别从构建目录与 ZIP 打开首页，知识 Worker 命中字典输出类型、查重、条目校验、候选及数据保存五项说明，两个内部类型未收录，无外站请求及浏览器异常。主仓 `artifacts/appworks-implementation-takeover` 留存逐项回读的 `1b3e8bb91-release-dist.zip`（7711104 字节，SHA-256 `6e913e1228959149a1daf286b0e648acedfea1f6ca4439c60c73f278b2eacb86`）及 `1b3e8bb91-acceptance-forms.zip`（SHA-256 `7722e55e90129ccdb26ea62c5b288229189ff0130a9be54d1efd1fe1d7a3fa7a`）。未部署，无本批临时脚本或解包目录待清理。

<a id="appworks-domain-packages-1248"></a>

**2026-12-20 第 1248 批（I-03、I-06、I-07，工作包 01、02、06、08、10、11、12、13、14、15、16、20，1 批，本地已验）。** 用户指定从计划树按文件编号核对剩余十个包项目并实施独立建包与继续抽象。主仓 main 改前干净，三端同一提交 `88428e4242b4ef62216b2b9be82f27e95d6894f8`。根 `pnpm run typecheck` 退出 0。以 19 个项目 87 项内容和 217 处源码定位为起点。按正式输入、独立约束、失败恢复和实际消费者判断归属。范围含所属包及宿主接线、测试、工作区装配与对照记录。字典字段来源改为调用方注入，领号与预览分离，任务恢复只读原次，审批不扩选，报表回读仍核原范围，发布不跨调用。保留原页面、正式模型与服务协议。跨域、缺失、歧义和损坏输入应及早拒绝。退出核包入口、受影响消费者、全量与构建交接。不改实服或授权。

- **先后和承接**　沿[总目标](plan-tree/00-appworks-plan.md#包项目功能与计划)按文件名展开。沿用已有九包及目录插件，核对 19 个项目的 87 项和 217 处源码位置。十项中六项新建包，四项保留原承载。目录插件单计，现有 15 个运行与建设包。45 个宿主生产文件直接接用六个新入口。按 `git diff --no-renames --numstat` 排除测试，`src/` 净减 2,765 行，包内 `src/` 净增 2,873 行。独立包的增加含对外入口、合同说明与异常检查。
- **01-01-04-02、03-02-04-02、03-04-06-02**　P10 的登录人、企业和执行域由平台适配层装配。P11 的候选采用涉及工作台当前蓝图和人工确认。P09 保持 `backend-api-contracts` 为唯一服务合同库。三项均未增加运行包。接口检查仍为 611 个端点、241 处静态消费。
- **03-06-07-02、03-06-08-02**　P12 `spark-reference-data` 承接字典定义、条目、变更字段和原次回执。使用方只注入本次可用字段，文本编码也拒绝非有限数。P13 `spark-numbering` 统一规则分段、初始化日期和序号区间。负向步长、跨下界和大整数按原区间处理，预览不领取编号。
- **03-07-05-02、03-07-07-02、03-07-08-02、03-07-09-02**　P15 `spark-batch` 承接 Excel 版式、转换及 PDF 校验与恢复，后续规则不得用数组冒充上游编号。P17 `spark-approval` 统一移动、桌面和命令的人员、分支、人数约束，拒绝重复候选，正式后继结果仅接受布尔值。P18 `spark-report` 提交前核对原实例与回读视图，保留原版本及模型绑定的分项结果。报表生成仍须正式引擎合同。P19 的接口命令与渠道接收缺统一终态合同，保留原适配并复用 JSON 文档解析器，在派发前拒绝 Body 和 FormData 的重复键。
- **04-01-03-02 及共用执行**　P06 `spark-page-delivery` 承接工具三文件、共享场景、清单、快照与原次恢复。五段发布定位不完整时不取得锁或执行发布。Web Crypto 摘要归 `spark-utils`。`spark-data` 抽取 `verifyViewSave` 和单记录核验的公共检查。视图或原键不一致即拒绝，结果未知仅核原批次。文件、Excel、PDF 与 JSON 等 8 个宿主文件共 12 处调用 `settleViewSave`。工作流 5 个文件 7 处调用 `settleWorkflowSave`，复用上述核验并保留其专有批次处理。两处原同名 `save-receipt.ts` 分开统计。
- **迁移与恢复**　基准提交 `88428e4242b4ef62216b2b9be82f27e95d6894f8` 在 origin/main、gitlab/1031、github/master 逐一回读同版。下列原路径逐项用 `git show` 核对，源码及调用者已迁移，字典中转文件已退役。需要旧版可按该提交及仓内原路径取回，文本比对统一 LF，检出换行遵循 Git 设置。原文件为 `src/platform-adapters/resources/structured-config/dictionary/schema.ts`、`src/platform-adapters/resources/structured-config/dictionary/workspace.ts`、`src/platform-adapters/resources/structured-config/data-code/code-sequence-range.ts`、`src/platform-adapters/resources/structured-config/data-code/initialization-plan.ts`、`src/platform-adapters/resources/structured-config/data-code/initialization-date.ts`、`src/platform-adapters/resources/semi-structured/excel-import/layout/definition.ts`、`src/platform-adapters/resources/semi-structured/excel-import/layout/layout-shared.ts`、`src/platform-adapters/resources/semi-structured/excel-import/transform/definition.ts`、`src/platform-adapters/resources/semi-structured/excel-import/transform/forms.ts`、`src/platform-adapters/resources/semi-structured/excel-import/transform/expression.ts`、`src/platform-adapters/resources/semi-structured/excel-import/transform/validation.ts`、`src/platform-adapters/resources/semi-structured/excel-import/transform/pipeline.ts`、`src/platform-adapters/resources/semi-structured/pdf-inspect/rule-config.ts`、`src/platform-adapters/resources/semi-structured/pdf-inspect/recovery-journal.ts`、`src/platform-adapters/resources/system/workflow/manage/flow-run-page/flow-run-exec-users.ts`、`src/platform-adapters/resources/system/workflow/manage/flow-run-page/flow-run-handle-options.ts`、`src/platform-adapters/resources/system/workflow/manage/flow-run-page/flow-run-auto-submit.ts`、`src/platform-adapters/resources/system/workflow/manage/flow-run-page/input/handling-people.ts`、`src/platform-adapters/resources/system/workflow/manage/flow-run-page/input/user-selection.ts`、`src/views/features/integration/report/ui/report-save.ts`、`src/views/features/integration/report/ui/report-format.ts`、`src/platform-adapters/page-delivery/page-tool-publication.ts`、`src/platform-adapters/sha256-shared.ts`、`src/platform-adapters/resources/semi-structured/save-receipt.ts`、`src/platform-adapters/resources/structured-config/dictionary/workspace-contract.ts`。
- **烟测**　`pnpm exec vitest run` 的 7 个文件中 9 个反例先失败，修改后 85/85 通过。扩大至 29 文件 620 项通过。`pnpm run verify:cross-layer` 九组包与消费者分别通过，退出码均为 0。字典 2/2 与 115/115，编号 2/2 与 9/9，PDF 2/2 与 8/8，人员 2/2 与 1/1，报表 2/2 与 18/18，发布 2/2 与 26/26，视图与工作流保存 41/41 与 55/55，Excel 2/2 与 4/4，审批后继 2/2 与 1/1。六包构建后以 Node ESM 从正式入口直接导入，10 个断言通过。
- **模型**　`pnpm run generate:class-model-surface` 退出 0。1,906 个分片共 3,676 个符号，递归核对 13,425 个属性、4,467 个方法，未发现空说明，语义缺口 0。与 `47ce4ba29` 交接包对比，2,572 个索引名称和组件索引保留，5 个同名模型的声明变化。生成与构建清单及分片逐项相同，清单 SHA-256 `4f9cce3804a4004201cd23c9a64e437848eb6fcd2ff44b92fded08a279a7ef5e`。
- **合验**　2026-12-21 主仓 `pnpm run verify:dist`（含 verify、ClassModel 5 文件 66 项）、`pnpm run build`、工作区包类型检查、定版后八个改动包的独立类型检查均退出 0。`pnpm run test:run --maxWorkers=2 --silent=true` 925 文件 20,114 项通过，`pnpm run test:packages:run --maxWorkers=2 --silent=true` 十五包 201 文件 3,443 项通过。两段覆盖 test:all，范围重叠不相加。保留 2 条模型提示、94 条行序列化待审、构建体积及 4 条动态导入提示。93 个计划文件、263 个末级交付与 16 个工作区包可按现行入口对账。测试和本机浏览器仅作本地证据。
- **剩余工作**　十项均已明确承载，本次未留需独立建包的已核实能力。后续对外受理与业务接收若形成独立的通用合同，再据实际消费核定 P19。沿用[正式取证条件](formal-acceptance-recovery.md#三项材料独立核对)，部署方提供在服版本及逐应用委派证明，企业方提供有效默认应用的普通成员样本，工单方提供双企业授权及同一正式请求键的独立回读。未部署、未触碰业务数据或变更权限。
- **版本交接**　产品提交 `cc35182356b35250645d7ba101bdad4c417cb78f` 已通过 git ls-remote 独立回读 origin/main、gitlab/1031、github/master，三端同版。[构建指纹](#appworks-build-digests)已登记，入口、整包 2345 项、44 处入口引用及四项反例通过。前版提交被拒绝，材料工具 9/9，三种空表各退出 2。Edge 159 分别从构建目录与 ZIP 加载首页并运行知识 Worker，字典校验、序号前驱、PDF 恢复、发布恢复与原视图核验五处方法说明命中。两个内部类型未暴露为正式模型。无外站请求或浏览器异常。主仓 `artifacts/appworks-implementation-takeover` 留存逐项回读的 `cc3518235-release-dist.zip`（7710778 字节，SHA-256 `f47271f703a5b0162abc9ac6cd5b8448923998131b10a2bf8c381c44beb90352`）及 `cc3518235-acceptance-forms.zip`（SHA-256 `6a407ee856e26d38306f884dd0c9b6aff262600997563da96adf6035e30c14a4`）。未部署，无本批临时脚本或解包目录待清理。

<a id="appworks-capabilities-1247"></a>

**2026-12-20 第 1247 批（I-03、I-06、I-07，工作包 01、02、05、06、08、09、10、11、12、13、16、20，另含 14、15 等页面的路由输入，1 批，本地已验）。** 用户要求按文件名继续深化其余 17 个项目，依据真实消费者独立建包。改前 main 干净，起点 `2d3f796ba7e280da87d071140c70e980fffdc9c0`，根 `pnpm run typecheck` 退出 0。本批沿 [19 项职责](#appworks-shared-host-1246) 从入口到页面、设计候选、文件上传和流程图交接实施。差异清单为路由参数与原路由共享、候选冻结规则重复、三类上传各自维护派发和核验、两类流程图重复解析及逐节点全图重写。隔离输入、拒绝损坏折线、合并核验与批量编辑是预期变化。保留首次捕获的输入、当前人本次查询、原文件与回执、历史流程格式及正式端点限制。范围含公共包、消费者、包构建和登记、验证与对应计划。退出须经原次不重传、两种图格式正常及异常、跨页面输入隔离、实际消费者和合并门禁验证，不动外部业务数据。

- **逐项核定**　按计划树文件名复核上批两项以外的 17 个项目共 78 项，结论分别在对应节点。连同上批共 19 项、87 条建设内容，复核 217 个源码定位。按共用输入、失败恢复和实际接收方划分，新增两个实体包。应用壳、AI、公共原语、标准组件、数据五个包承接通用规则。JSON 文档和项目模型沿用原包，报表引擎、正式领码、外部任务与审批决定各有独立服务前提，不合并业务结果。仓内现有 9 个运行与建设包及 1 个构建插件。主项目生产源码 60 个文件净减 335 行，包内生产源码 16 个文件净增 516 行。减少的是主项目重复逻辑，新增代码还承担输入校验和状态保护。
- **文件**　[文件包](../packages/spark-files/README.md)统一快照命名、原目录版本及三类单文件命令。原视图保存 Excel 模板、PDF 资料和富文本图片时，包捕获原件，宿主检查执行域并核对服务回执与原字节。后选同名文件不能替换，回执丢失或核验中断禁止重传。构建后直接从 ESM 入口模拟一次上传、两次读取，确认原回执，另核版本 0 和含分隔符的文件名。对同一实例同时调用 50 次只派发一次、回读一次。路径登记与发布仍由原命令另核。
- **图形**　[流程包](../packages/spark-process/README.md)在一次技术工作流排版中解析、写出各一次。800 节点测试覆盖批量输入。用构建后的两个包再验 1,200 节点和 1,199 条连线，未知属性逐项一致，反向一条边只排除该边的折线。保留未知成员，拒绝重复目标、非有限坐标和残缺折线。原删除把数字键转成文本，可能误删。现在排版、删除均核原生键类型。审批旧图只向当前定义投影，显式端点必须双端同向。办理入口、原模型权限和正式审批结果留在宿主。
- **调用输入**　应用壳、组件和 29 处原生页面共用[路由捕获](../packages/spark-component/src/runtime/page-route.ts)，异步加载期间改写外部数组不影响当前实例。AI 轨迹与设计候选共用[自有数据冻结](../packages/spark-utils/src/clone.ts)，订阅者不能篡改下一位看到的工具执行状态。数据包只读原选中值，组件把读取异常交给字典、编码、逻辑视图和工作流目录显示。无权读取时不猜操作对象。
- **兼容与清理**　三端已核对原提交 `2d3f796ba7e280da87d071140c70e980fffdc9c0`，原路径 `src/platform-adapters/resources/structured-config/workflow-definition/layout/layout-document.ts`、`src/platform-adapters/api/platform/resources/upload-outcome-shared.ts`、`src/platform-adapters/resources/repository/file-snapshot-name.ts` 已逐件以 git show 核对并迁移消费者。可从该提交按原路径恢复，换行按仓库检出规则处理。旧快照身份类型随内部解析函数退役。接口台账用 `pnpm run generate:lowcode-contracts` 刷新，只有六个调用行号改变，仍为 611 个端点和 241 处静态消费。
- **烟测**　8 个反例先失败后通过。定向 `pnpm exec vitest run` 路由 8 文件 211 项、文件 4 文件 30 项、流程 18 文件 236 项、选择 21 文件 515 项，补核布局 9 项。八组 `pnpm run verify:cross-layer` 包内与消费者均退出 0。路由与渲染 2/2、26/26，轨迹与壳 4/4、11/11，冻结与差异 2/2、12/12，选择与编码 1/1、13/13，快照与设计 2/2、58/58，上传与 PDF 4/4、7/7，图形与审批 6/6、5/5，图形与节点删除 6/6、35/35。均为本地夹具。
- **模型**　`pnpm run generate:class-model-surface` 退出 0。1,900 个分片有 3,676 个模型符号，递归核 13,425 个属性、4,465 个方法，说明无空缺。与 `381fd53b2` 对照，组件索引不变。类型索引增加三类文件及审批能力和两个具名流程类型，移除旧 `FileSnapshotIdentity`，共 2,572 项。工作流批量排版替代逐点 move，已核全部调用者。生成与构建的清单及分片逐份相同，清单 SHA-256 `04b5f59043cb91e457715406b9cebf5cfb412096ed75055be3799a1dabe11e3a`。
- **合验**　十包类型检查、`pnpm run verify:dist`（含 verify 和 ClassModel 5 文件 66 项）、`pnpm run build` 均退出 0。根 `pnpm run test:run --maxWorkers=2 --silent=true` 首轮 917 文件通过，流程办理、缓存管理两文件共 122 项失败，16 次未处理异常。同一根因是两处模拟路由缺少正式参数集合。补齐夹具并随输入计算完整地址，未改产品或断言。两文件 127 项复测、ESLint、根类型检查和最终全量 919 文件 20,098 项均退出 0。九包 `pnpm run test:packages:run --maxWorkers=2 --silent=true` 195 文件 3,429 项通过，流程包补键类型反例后单包重跑 6/6，替代原 5 项，合计 3,430 项。覆盖 test:all 两段，不叠加重复用例。沿用 2 项模型提示、94 条行序列化待审、4 条动态导入提示。
- **剩余工作**　已完成本次具备消费者及验收条件的公共能力抽取。沿用[正式取证条件](formal-acceptance-recovery.md#三项材料独立核对)，部署方仍需提供在服版本和逐应用委派证明，企业方提供有效默认应用的普通成员样本，工单方提供双企业授权与同一请求键的独立回读。未触及生产数据，未更改权限。
- **版本交接**　产品提交 `47ce4ba296fe71e2aa939b6b971f0eabdaa058e9` 已通过 git ls-remote 独立回读 origin/main、gitlab/1031、github/master，三端同版。[构建指纹](#appworks-build-digests)已登记，入口、整包 2336 项、40 处入口引用及四项反例通过。前版提交被拒绝，材料工具 9/9，三种空表各退出 2。Edge 159 在本机直接读取 ZIP 首页，知识 Worker 命中上传、核验、排版、删除、审批投影和单选六项方法说明，两种内部类型均未公开。无外部请求和页面异常。主仓 `artifacts/appworks-implementation-takeover` 留存逐项回读的 `47ce4ba29-release-dist.zip`（7701673 字节，SHA-256 `3501be1446e67010a4d5744e1b68b5c46e13ccc93ebd28f1592f7cb508a1d455`）及 `47ce4ba29-acceptance-forms.zip`（SHA-256 `ed893920d98fab8a97d35ef6788b8c3f215b514674024c4bb1be648a444acb5c`）。未部署，无本批临时脚本或解包目录待清理。

<a id="appworks-shared-host-1246"></a>

**2026-12-20 第一千二百四十六批（[03-04-05-02-05](plan-tree/03-04-05-02-data-execution.md#03-04-05-02-05)、[03-03-03-02-02](plan-tree/03-03-03-02-node-invocation.md#03-03-03-02-02)，I-03、I-07，工作包 04、05、15、20，1 批，本地已验）。** 用户要求逐项核查 19 个公共包并将主项目的共用规则归回责任包。main 改前干净，三端一致 `6422789df53e83842afba227f09ce4666d4c90d0`，改前 `pnpm run typecheck` 退出 0。以报表入口到保存为实际交接，核对模型定义、复制表和目录登记的实际消费者。范围限数据包的多视图结果、目录登记共用的单记录回执和原键回读、模型包的内置工具装载、直接调用方、测试及原记录。退出条件为原目标和分项一一对应，原次待核不重发，三份正文齐备才交付独立工具，查询授权、编辑与发布证明仍走原路径。

- **装载**　[内置工具](../packages/spark-project-model/src/page/page-tool.ts#L103)替代 30 处装载顺序和完成标志，主项目页面净减 153 行。逐个对照改前工具 ID 表达式、三份输入与调用时点，保留流程办理的路由捕获和待办规则序列化。Edge 159 在本机用实际输入分别走原装载和新入口，30 组工具、55 个根节点的定义相同。同页各装两次，释放一个后另一个仍可用。无外部请求，未模拟正式授权。
- **回执**　[数据包](../packages/spark-data/src/dataset/dataset-save-journal-support.ts#L149)每批只建立一个表名、视图名索引，逐项核新增、修改、删除计数并消费对应分项。[报表](../packages/spark-report/src/report-save.ts#L127)、[设计](../src/platform-adapters/data-space/model-source/data-space-definition-save.ts#L159)、[复制表](../src/platform-adapters/resources/database/catalog/table/copy-view-ops.ts#L438)沿用各自的范围和恢复规则。报表等待期间追加选择不再影响原结果。注入额外、重复分项不报成功，报表原值按键重开，每例只提交一次。
- **原次核验**　[单记录核验](../packages/spark-data/src/dataset/dataset.ts#L761)在查询前核本实例、本视图和唯一原生行键。服务器、数据库编辑及库表新增不再各自搜索原批次。库表新增共用[登记与回读](../src/platform-adapters/resources/database/catalog/catalog-save.ts#L18)，正式键只取原行映射，回读中断后只重查。撤回草稿零写入，丢失新增回执时保留原次，无法证明服务端替换键时继续待核。原夹具只设置未确认标志、缺日志却模拟成功，现须拒绝，另保留真实 DataSet 在本地传输夹具丢回执的恢复用例。

**19 个包项目的复用复核**　从[业务边界与稳定性标准](../docs/architecture/appworks-project-planning/platform-capability-projects.md#2-从业务需求确定包的边界)回到[包项目功能与计划](plan-tree/00-appworks-plan.md#包项目功能与计划)。按平铺文件的数字编号核 87 项和 217 处源码引用，实施时先改公共供给，再改接收方。下表记录本次取舍，正式运行条件仍按各节点验收。数量为该节点建设项数。

| 节点与建设项 | 核到的业务决定及源码 | 本次处理与保留边界 |
| --- | --- | --- |
| [P07 导航，4](plan-tree/01-01-03-02-navigation-entry.md#现状与建设计划) | 菜单按授权节点投影，直达还需核当前会话和路由 | 保留壳的实例失效和宿主的正式入口核对。菜单命中不能代替直达授权。 |
| [P10 适配，4](plan-tree/01-01-04-02-service-adaptation.md#现状与建设计划) | `lowcodeRequestHeaders` 确定请求范围，装配器注入传输 | 库、表、服务器只传原视图和键。单条原次核验归 P03，主项目保留在服协议及目录回读。 |
| [P08 AI，12](plan-tree/03-02-03-02-ai-candidates.md#现状与建设计划) | 蓝图和页面生成分别接入工具调度与会话存储 | 单份候选规则解析不代表完整页面。保留 AI 解析和工具许可，不调用整组装载。 |
| [P11 设计，9](plan-tree/03-02-04-02-design-adoption.md#现状与建设计划) | 设计会话捕获元数据目标，预览绑定工作文件原行 | 原表、视图、动作计数交 P03。保留草稿签名、人工接纳、逐文件变化复核。 |
| [P04 模型，4](plan-tree/03-03-03-02-node-invocation.md#现状与建设计划) | 30 处宿主自行装填三文件并决定加载完成 | 收入 `PageTool.fromBundledFiles`。显式空脚本与缺文件分开，加载失败不返回工具。 |
| [P01 原语，3](plan-tree/03-04-03-02-identity-results.md#现状与建设计划) | 同一表的不同行键可有不同原生类型 | 单条核验用原生键判等，视图按表名和视图名二元组索引。查询语义留在 P03。 |
| [P02 结构，3](plan-tree/03-04-04-02-schema-validation.md#现状与建设计划) | 结构化正文要保留类型，页面规则还需通过节点树解析 | 沿用原解析器，整组装载不自行改写 JSON、空值、脚本或样式。 |
| [P03 数据，5](plan-tree/03-04-05-02-data-execution.md#现状与建设计划) | 报表、定义、复制表各做一次多视图动作校对。原次核验分散在各目录 | `compareSaveTargets` 统一逐项比对。单记录走 `saveRecord` 与 `verifyRecordSave`。通用动作仍允许未改视图省略分项。 |
| [P09 合同，4](plan-tree/03-04-06-02-service-evidence.md#现状与建设计划) | 服务定义登记查询、条件写入、原请求查证 | 缺正式键映射时不采用临时键。不新增端点、权限默认值或第二次写入。 |
| [P12 来源与参考，4](plan-tree/03-06-07-02-resource-references.md#现状与建设计划) | 字典列表、设置、条目及库表目录均需装载工具 | 三个字典页面共用 P04，来源归属、字典引用和删除条件仍由各专题解释。 |
| [P13 编号，3](plan-tree/03-06-08-02-number-allocation.md#现状与建设计划) | `assignment-resource` 区分预览、领号和原次查证 | 保存计数不能证明正式领号，保留原分配请求的核验限制。 |
| [P14 文件，4](plan-tree/03-06-09-02-file-reference.md#现状与建设计划) | 文件目录使用内置工具，文件版本由文件视图读取 | 目录装载改用 P04，上传、登记、旧版只读及 DOCX 合同仍分开。 |
| [P15 导入，4](plan-tree/03-07-05-02-batch-results.md#现状与建设计划) | Excel 编辑器使用树工具，PDF 列表使用目录工具 | 复用装载，分别保留树和目录的文件来源。批次、原件、模板及任务键不能由页面工具推断。 |
| [P16 流程，4](plan-tree/03-07-06-02-process-instance.md#现状与建设计划) | 模型列表和流程监控各自读取定义和实例 | 共用工具装载，保留版本、实例、后继步骤各自的业务前提。 |
| [P17 审批，4](plan-tree/03-07-07-02-decision-tracking.md#现状与建设计划) | 办理页捕获路由，待办面板从导入的规则对象生成文本 | 保留捕获时点与规则序列化。装载、审批表单前置、原决定回执分开验证。 |
| [P18 报表，3](plan-tree/03-07-08-02-report-output.md#现状与建设计划) | 报表头和版本按实际变化分开选行，提交后曾重读调用者的选择 | 派发前固定动作和数量，零改动不派发。回执交 P03，版本启用、模型绑定、目录回读仍由报表处理。 |
| [P19 外部服务，4](plan-tree/03-07-09-02-external-outcomes.md#现状与建设计划) | 接口管理和接口列表都有本地声明，外部调用持有独立结果 | 复用声明装载，原账号、渠道和外部任务终态仍归服务接入方。 |
| [P06 页面交付，5](plan-tree/04-01-03-02-page-runtime.md#现状与建设计划) | 原生会话和动态运行池的文件来源不同 | 使用内置三文件的原生入口接收独立工具，发布页仍按整组证明装载，设计预览仍核原查询。 |
| [P05 组件，4](plan-tree/05-01-03-02-component-interactions.md#现状与建设计划) | 标准组件按当前视图消费字段和事件，页面动作允许部分视图未编辑 | 保留组件动作对已接纳分项的扣减。整组必写规则仅限已经明确每个目标动作的提交。 |

- **适用范围**　主项目 37 个生产文件净减 125 行，两包 4 个生产文件净增 75 行。保留工作文件预览和设计的逐件核验。报表新增可部分确认并要补读权限，字段设计按整视图提交，均不能假定所有目标具有固定动作数。注册命令另核命令结果。已按这几处调用差异核对保留理由。
- **烟测**　改前报表 3 例、目录 5 例可复现，改后通过。三组 `pnpm run verify:cross-layer` 均退出 0。多视图比对 4/4、报表 18/18，内置工具 5/5、岗位页面 15/15，记录身份 40/40、数据库目录 32/32。`pnpm exec vitest run` 定向 6 文件 272 项，数据库专题 13 文件 430 项，均退出 0。只涉及本地传输和页面夹具。
- **合验**　`pnpm run generate:class-model-surface`、八包类型检查、`pnpm run verify:dist`（含 verify 和 ClassModel 5 文件 66 项）和 `pnpm run build` 均退出 0。根 `pnpm run test:run --maxWorkers=2 --silent=true` 913 文件 20,074 项，七包 `pnpm run test:packages:run --maxWorkers=2 --silent=true` 189 文件 3,412 项，均通过。覆盖 `test:all` 两段，重叠不累加。沿用 2 项模型提示、94 条行序列化待审与 4 条动态导入提示，未改门禁。
- **模型**　生成 1,894 个分片、3,663 个模型符号。递归核 13,407 个属性和 4,456 个方法，说明无空缺。与 `91d12af13` 对照，2,568 个公开定义的索引和 240 项组件索引保持一致。公开成员仅增加 `DataSet.verifyRecordSave`、`PageTool.fromBundledFiles` 和 `DatabaseCatalogTableEditState.savedId`，三份说明均由构建后的知识 Worker 在 Edge 中读出。生成与构建的清单及分片逐份相同，清单 SHA-256 `65d62f23925c729fc69ed164ef96df31746aa279590c83f7f033cd1d817c6825`。
- **剩余工作**　复核上述 19 项职责后，本次能独立验收的公共装载和保存核验已实施，未发现需要单独新建实体包的消费者。沿用[八项交付的证据边界](plan-tree/00-appworks-plan.md#八项交付的证据边界)与[正式取证条件](formal-acceptance-recovery.md#三项材料独立核对)。部署方待交在服版本及逐应用委派回读，企业方待交有效默认应用的普通成员样本，工单方待交双企业授权和同键回读。未重开正式操作。
- **版本交接**　产品提交 `381fd53b269be9e8532c5686a055dbac85759752` 已通过 git ls-remote 独立回读 origin/main、gitlab/1031、github/master，三端同版。[构建指纹](#appworks-build-digests)已登记，入口、整包 2329 项、39 处入口引用及四项反例通过。前版提交被拒绝，材料工具 9/9，三种空表各退出 2。Edge 159 直接读取本机 ZIP 的首页和知识 Worker，三项新增成员说明均命中，两个内部类型未公开。无外部请求或页面异常。主仓 `artifacts/appworks-implementation-takeover` 留存逐项回读的 `381fd53b2-release-dist.zip`（7691195 字节，SHA-256 `80d0c653a676d8bbd44775c19fe6363da54a1831a29951f3dbfb52948e4b00d7`）及 `381fd53b2-acceptance-forms.zip`（SHA-256 `7be597dfbd67ff0b3570b16fc8b407bdc11030d3ce20e492ac79d7769ac34102`）。未部署，无本批临时脚本或解包目录待清理。

<a id="appworks-blueprint-drafts-1245"></a>

**2026-12-20 第一千二百四十五批（[03-03-01](plan-tree/03-03-blueprint.md#03-03-01)、[03-02-01](plan-tree/03-02-requirements.md#03-02-01)，I-02、I-03，工作包 02、20，1 批，本地已验）。** main 改前干净，三端同版 `94e9559c2d596aa86c9aa41691bc0295a5ad1fd0`，改前 `pnpm run typecheck` 退出 0。第 1244 批的工作区判断正确，但蓝图页未订阅场景修订，先改节点会保留旧操作，先改场景在撤销后不能恢复保存和取消。第 90、183 批已保护原型原行与图片，未覆盖同一保存入口受场景和文件阻断时提前改动正文。限蓝图页、原型流程、原入口测试及记录。复用项目模型包的未决判断，覆盖两种顺序，受阻不改正文、零派发，解除后原节点能保存、取消或采用原版本。保留独立版本核验、预览和场景保存。

- **改前证据**　[蓝图页](../src/views/features/application/application-function-management/ui/application-function-page.vue#L24)使用了工作区的即时判断，但只跟随节点和工具文件刷新。用实际页面、节点 DataView 及项目工作区先后编辑，场景变更后仍可见取消，反向操作在场景撤销后无保存及取消入口。原型路径的三个反例均在零派发时留下了历史正文，人工草稿在保存被拒前也被清洗。五项改前失败。
- **改动**　[原宿主](../src/views/features/application/application-function-management/ui/use-application-function-page.ts#L157)在读取工作区时订阅已有场景修订。保存、取消、保存名称与[原型](../src/views/features/application/application-function-management/ui/use-application-function-prototype.ts#L220)共用文件和场景的限制，蓝图保存仍按当次状态检查。原型应用中出现新编辑时沿原检查点只撤回本次改动，保存为历史版本需动正文时先复核。独立预览、原版本核验、未改正文的版本操作保持原合同。首轮按钮恢复后发现仍显示旧拦截消息，现由[当前状态](../src/views/features/application/application-function-management/ui/use-application-function-page.ts#L292)直接给出提示。未改包、模型权限及存储入口。同步 5 份计划的 15 处源码定位。
- **本地验收**　[场景和节点](../tests/app/features/application/application-function-management/application-function-page-entry.entry-and-data-space.test.ts#L303)、[场景或文件对原型的影响](../tests/app/features/application/application-function-management/application-function-page-entry.entry-and-data-space.test.ts#L370)及[保存版本弹窗](../tests/app/features/application/application-function-management/application-function-page-entry.entry-and-data-space.test.ts#L420)随 7 个文件 397 项定向通过。与上批项目模型包做 `pnpm run verify:cross-layer`，包 8/8，页面 46/46，退出 0。Edge 159 以内存数据挂载蓝图页、真实路由实例池与场景定义视图。先改节点再改场景，撤销场景并取消名称，两者零写入。先改场景时，正常保存及丢回执两种路径各写一次场景，核验完成后名称各保存一次，页大小从 10 改为 30。场景有草稿时原型仍可预览，撤销后采用原版只写节点一次。浏览器初次装载缺系统页实例，补挂原生页实例池后通过。未访问外部站点，未取得正式服务回执。
- **合验**　`pnpm run generate:class-model-surface`、八包类型、`pnpm run verify:dist`（含 verify 和 ClassModel 5 文件 66 项）与 `pnpm run build` 均退出 0。根 `pnpm run test:run --maxWorkers=2 --silent=true` 911 文件 20,056 项，七包 `pnpm run test:packages:run --maxWorkers=2 --silent=true` 187 文件 3,402 项通过，覆盖 test:all，重叠不累加。沿用 2 项模型提示、94 条行序列化待审与 4 条动态导入提示。1,893 个分片、3,659 个模型、13,395 个属性和 4,454 个方法，说明无空缺。与 `0f142ff5c` 比对，2,568 个公开定义仅 ApplicationFunctionPrototypeInput 增加回调，核过其说明和 Schema，公开索引与 240 项组件索引不变。生成与构建清单及分片一致，清单 SHA-256 `7bdb0bd459660a19c534fcb1c936a8a301337efd0a4acc7c7a05c47f00f4f6e2`。
- **剩余工作**　复核此项涉及的工作区、蓝图编辑、场景正文、原型和版本，没有其他已确认的独立本地工作令。沿用[八个交付点](plan-tree/00-appworks-plan.md#八项交付的证据边界)与[正式取证条件](formal-acceptance-recovery.md#三项材料独立核对)。在服版本及委派、非空默认应用普通成员、双企业工单授权和实服结果均未新增，未重开正式操作。
- **版本交接**　产品提交 `91d12af13c37d3b609353b8abc7d4233681508ac` 已通过 git ls-remote 独立回读 origin/main、gitlab/1031、github/master，三端同版。[构建指纹](#appworks-build-digests)已登记，入口、整包 2328 项、39 处入口引用及四项反例通过。前版提交被拒绝，材料工具 9/9，三种空表各退出 2。Edge 159 在本机打开压缩包首页，含入口的 50 次请求均与构建目录逐字节一致，无外部请求和页面错误。主仓 `artifacts/appworks-implementation-takeover` 留存逐项回读的 `91d12af13-release-dist.zip`（7689250 字节，SHA-256 `854f4d24c24cfbb8a8de98538f59a4941847f5df961b66808e3161fe68acaae8`）及 `91d12af13-acceptance-forms.zip`（SHA-256 `7f47e8f366ff022f1560778d998078ca201dc29263094a07c4933058690745c9`）。未部署，无本批临时脚本或解包目录待清理。

<a id="appworks-definition-scope-1244"></a>

**2026-12-20 第一千二百四十四批（[03-04-05-02-04](plan-tree/03-04-05-02-data-execution.md#03-04-05-02-04)、[03-04-05-02-05](plan-tree/03-04-05-02-data-execution.md#03-04-05-02-05)、[03-02-03-02-07](plan-tree/03-02-03-02-ai-candidates.md#03-02-03-02-07)，I-02、I-03、I-07，工作包 04、20，1 批，本地已验）。** main 改前干净，三端同版 `e8b4ea4267452c59a7363606ec482e0c862810f0`，改前 `pnpm run typecheck` 退出 0。第 1243 批固定了草稿，但直接给工作区装配数据库视图时仍提交了非定义行。正式设计元数据空间 21 表含 5 个场景定义资源，工作区整空间保存与第 785 批限定定义视图的做法不一致。限项目模型包、既有定义提交和消费者、验证及原记录。按表、资源、目标空间和原命名视图区分，沿原次日志核准选中行，保留其他编辑和原次恢复。用正式装配的混合空间验证无附带数据库写入、定义独立重开、丢回执零重发。保留设计器显式多来源提交及页面分项操作。

- **反向核对**　第 1243 批验证了工作区内部的 `saveAll`。现行[文件编辑器](../src/views/features/application/application-function-management/ui/page-design/DevFileEditor.vue#L17)、[保存场景视图](../src/views/features/application/application-function-management/ui/blueprint-data-space/DevDataSetDesigner.vue#L19)和核验入口分别办理。本次沿[工作台](../src/views/features/application/application-function-management/ui/blueprint-state/dev-state-scenario-document.ts#L170)、[空间历史](../src/views/features/data-platform/data-set-management/design/ui/use-data-set-design-history.ts#L67)与[页面设计交付](../src/services/page-design/page-design-inline-delivery.ts#L174)核实各自选定的视图和行。保留现有页面分工，未恢复已退役的整组保存按钮。
- **改前证据**　沿[正式装配](../src/platform-adapters/data-space/runtime.ts#L725)与[登记](../config/pages/data-platform/data-space-design/pagedata.json)使用本地服务夹具。[仅数据库草稿与混合编辑](../tests/runtime/data-space/metadata/chain/data-space-chain.main.test.ts#L930)各多发一次数据库写入。场景文件回执丢失后，原次核实完仍把数据库草稿归入场景定义。另在[同视图不同正式行](../tests/runtime/data-space/view-design/scenario-definition-resource.test.ts#L1165)复现第一行丢回执、改选第二行却得到第一行的已确认结果。
- **公共合同**　[工作区](../packages/spark-project-model/src/project/project-workspace.ts#L277)仅捕获定义资源登记中指向目标空间的待处理视图。[原批结算](../packages/spark-project-model/src/scenario/scenario-definition-save.ts#L76)按正式表、文件资源、目标空间及命名视图核对。显式指定行时复核同组原行键，范围不符不收取回执，原批保留。确认、未提交、部分确认、后续处理失败分开处理。数据库草稿由原操作处理，[切换及蓝图保存](../packages/spark-project-model/src/project/project-workspace.ts#L397)仍检查整个空间的未结编辑。未改设计器独立发起的联合保存。
- **职责移交**　原 `src/services/project/scenario-definition-save-receipt.ts` 经 Git 核对后迁入项目模型包，[根入口](../packages/spark-project-model/src/index.ts#L23)供三处宿主和包内工作区复用。主项目生产源码净减 124 行。包路径、TS、Vite、Vitest 映射和依赖不变，根入口导入测试通过。原路径在改前基线 `e8b4ea4267452c59a7363606ec482e0c862810f0` 上可用 git show 回查，三端已独立核对，原字节与 Git 一致。同步八个计划节点文件中的 25 处源码定位。
- **行为验证**　改前四项失败，补齐原批行键检查和范围隔离。修正数组类型与条件表达式后，`pnpm run verify:cross-layer` 项目模型包 8/8、元数据装配 51/51 退出 0。相关工作台、历史恢复、行键选择、页面设计和包入口等定向 10 文件 497 项通过。Edge 159 本机与构建后的包入口各核三组。仅数据库草稿未写入，重开页大小为 10 和 15。混合编辑、丢回执均只写一次定义，重开为 37 和 15。错误行不能核销原批，三组均零数据库写入，数据库编辑仍在且切换保护生效。使用内存数据，未操作正式服务。
- **合验**　重新生成 ClassModel。八包类型、`pnpm run verify:dist`（含 verify 和 ClassModel 5 文件 66 项）、`pnpm run build` 均退出 0。七包 `pnpm run test:packages:run --maxWorkers=2 --silent=true` 187 文件 3,402 项，其中项目模型包 441 项。根 `pnpm run test:run --maxWorkers=2 --silent=true` 911 文件 20,050 项通过。两段覆盖 test:all，重叠不累加。保留 2 项模型提示、94 条行序列化待审、4 条动态导入提示。1,893 个分片、3,659 个模型、13,395 个属性、4,453 个方法，成员说明无空缺。与 `ca01023e7` 比对，三个内部类型随实现迁移。公开及组件索引不变，2,568 个公开定义仅 ProjectWorkspace 变化。生成与构建清单及分片一致，清单 SHA-256 `3ec0ccd90c8a64a4962727d28d0e857f7637573da44f4826d7e042099f77241c`。
- **接续**　沿用第 1217 批八项交付对账及第 1241 批 19 个包项目的归属，按本次变动追到配置、实际入口和独立重开。原 [20 个工作包](#工作包矩阵g2-本地范围已确认)不变。发布和部署方交在服版本及逐应用委派回读，企业方交有效默认应用普通成员样本，工单方和两家企业交授权、本人入口与同键样本。分别按[正式验收步骤](formal-acceptance-recovery.md#三项材料独立核对)接续。
- **版本交接**　产品提交 `0f142ff5c41a355c92ae08ec198e8b557aa4a243` 已通过 git ls-remote 独立回读 origin/main、gitlab/1031、github/master，三端同版。[构建指纹](#appworks-build-digests)已登记，入口、整包 2328 项、39 处入口引用及四项反例通过。前版提交被拒绝，材料工具 9/9，三种空表各退出 2。Edge 159 在本机从压缩包载入平台首页，50 次请求与构建逐项一致，无缺件、站外请求或页面异常。主仓 `artifacts/appworks-implementation-takeover` 留存逐项回读的 `0f142ff5c-release-dist.zip`（7688792 字节，SHA-256 `b7ce3f1577c57dccbf9cb6285fadb455a6d173f59093dfff4e3151d095826c8e`）及 `0f142ff5c-acceptance-forms.zip`（SHA-256 `7675d09edbf833552dfecadfe0941a43b1ba46d57a68b39899da8eadea6c12f5`）。未部署，无本批临时脚本或解包目录待清理。

<a id="appworks-scenario-save-scope-1243"></a>

**2026-12-20 第一千二百四十三批（[03-04-05-02-04](plan-tree/03-04-05-02-data-execution.md#03-04-05-02-04)，[03-02-03-02-06](plan-tree/03-02-03-02-ai-candidates.md#03-02-03-02-06)，I-02、I-03、I-07，工作包 02、04、20，1 批，本地已验）。** main 改前干净，三端同版 `e74c2659d5c8ab01d90c23a2a8fad456f553d621`，改前 `pnpm run typecheck` 退出 0。第 384 批固定了工具文件，第 1242 批核对回执。反查工作区时，本机两个场景均准备提交页大小 20，首项派发期间把第二项改为 87，未再次确认就将 87 一并写入。首项完成回调失败也会继续下一项并正常返回。同轮工具文件上传期间新增或更改蓝图备注也各误写一次，首载与恢复工作区共用同一复核。限项目模型包、工作台全部保存、页面设计操作边界、测试与原记录。复用数据包已有捕获，保存前固定已装配的原目标和草稿，变化不派发，明确再保存才处理新修改。区分已确认和后续处理失败，保留原次核验，不新增文件写入路径。验正常、变更、未知、切域、独立重开及脚本隔离，按跨层、包和工程合验关闭。

- **公共包**　[ProjectWorkspace](../packages/spark-project-model/src/project/project-workspace.ts#L275)先取原场景清单、DataSet 与 [captureSaveTarget](../packages/spark-data/src/strategies/dataset/dataset-save-journal-delegate.ts#L73) 的检查函数。未读定义不装载，不复制业务行。准备后仅能执行一次。原立即保存方法继续可用。每次派发与返回核宿主和作用域。换稿、撤回后同值重填、切域均停止后项。写入已确认但完成回调失败单独报告。公共包沿用原导出、路径映射和依赖。
- **工作台**　[全部保存](../src/views/features/application/application-function-management/ui/blueprint-state/dev-state-blueprint-load-save.ts#L227)在首个等待前准备场景。沿用工具文件原行核验，[首载与接管](../src/views/features/application/application-function-management/ui/blueprint-state/dev-state-workspace-runtime.ts#L241)合用一处会话登记，上传后按原蓝图视图核对编辑与待核状态。新增或替换的节点备注本轮零写入。再次明确保存只写新稿，不重发已确认文件。[脚本边界](../src/services/page-design/page-design-operation-guard.ts#L27)禁止候选调用准备方法。单节点、创建、删除和原次核验仍由原操作负责。
- **反例与回归**　改前[包内](../packages/spark-project-model/src/tests/scenario/scenario-definition-save.test.ts#L47)五项中四项未过，含三项误报成功和切域报错定位不准。[工作台场景](../tests/app/dev/use-dev-state-page-data-history.scene-history-and-preview.test.ts#L322)新增与换稿均把 88 带入本轮。[蓝图](../tests/app/dev/dev-state-page-file-closed-loop.batch.test.ts#L764)新增或替换备注均多写一次。首轮定向 9 文件 747 项，补齐蓝图复核后相关 4 文件 237 项通过。跨层 `pnpm run verify:cross-layer` 项目模型包 7/7、工作台 63/63，退出 0。定向 ESLint 和文件规模检查通过。
- **重开**　Edge 159 本机和构建后的公共包根入口分别用内存文件跑正常、换稿、后续处理失败和丢回执，均独立重开两处定义。后三项首次只写 A。换稿再次确认后读到 20 与 87，其余读到 20 与 20。各组 A、B 最终各一次写入，未知先核原次，未访问站外服务。
- **合验**　重新生成 ClassModel，八包类型、定版 `pnpm run verify:dist`（含 verify、ClassModel 5 文件 66 项）、`pnpm run build` 退出 0。七包 `pnpm run test:packages:run --maxWorkers=2 --silent=true` 187 文件 3,401 项，其中项目模型包 440 项。根 `pnpm run test:run --maxWorkers=2 --silent=true` 911 文件 20,044 项通过。两段覆盖 test:all，重叠不累加。保留 2 项模型提示、94 条行序列化待审、4 条动态导入提示。1,893 个分片、3,659 个模型、13,394 个属性及 4,453 个方法，成员说明无空缺。与 `aa21d3353` 比对，公开及组件索引不变，2,568 个公开定义只有 ProjectWorkspace 变化。核到新增方法的参数、返回、说明和旧方法说明变更。生成清单及分片与构建逐件一致，清单 SHA-256 `4918312a98523e7190596d69e1b4f211198e4a6aa28a0ba65363269805b4d8ee`。
- **交接**　沿用第 1241 批的 19 个包项目、87 项建设内容与实际依赖核对，修正本次源码变更影响的计划树定位。原 [20 个工作包](#工作包矩阵g2-本地范围已确认)不增减。未操作真实业务数据。发布和部署方补在服版本、委派逐应用回读，企业方补有效默认应用普通成员样本，工单方及两家企业补授权、本人入口与同键回读。依[三项独立恢复步骤](formal-acceptance-recovery.md#三项材料独立核对)接续。
- **版本交接**　产品提交 `ca01023e73994bf26b85e346762f620fa0154f1d` 已通过 git ls-remote 独立回读 origin/main、gitlab/1031、github/master，三端同版。[构建指纹](#appworks-build-digests)已登记，入口、整包 2329 项、39 处入口引用及四项反例通过。前版提交被拒绝，材料工具 9/9，三种空表各退出 2。Edge 159 在本机按压缩包原路径载入平台首页，50 次请求逐项比对构建结果，无站外请求、缺件或页面异常。主仓 `artifacts/appworks-implementation-takeover` 留存逐项回读的 `ca01023e7-release-dist.zip`（7689488 字节，SHA-256 `2b7d088d28a0920a3f1cd340d940996d36d63eca1979d70b7e995765e752c055`）及 `ca01023e7-acceptance-forms.zip`（SHA-256 `57eebbb7d5c7f0bc334dbc54737d0a356a9a9c7ec59baac33dace906185f2b26`）。未部署，无本批临时脚本或解包目录待清理。

<a id="appworks-view-receipt-1242"></a>

**2026-12-20 第一千二百四十二批（[03-04-05-02-05](plan-tree/03-04-05-02-data-execution.md#03-04-05-02-05)，[01-03-02-01](plan-tree/01-03-02-capability-adoption.md#01-03-02-01)，I-02、I-03、I-06、I-07，工作包 02、04、05、20，1 批，本地已验）。** main 改前干净，三端同版 `df7800a6df11fc2fbe84e7ba59cb2f70ef110aa8`，改前 `pnpm run typecheck` 退出 0。继承第 619、620 批页面动作、第 1205 批单记录和第 1241 批服务原封包。蓝图独立核对 DataSet 时，汇总编辑 1 行而分项 0 行、两侧各 0.5 行、成功标志为字符串 false 均误判通过。限数据包已有公共入口与保存判断、标准组件、原宿主视图回执消费者、测试及原记录。统一通用汇总和单视图定位，业务保留原键、预期操作、原批次和恢复规则。验合法空提交、部分失败、异常零续办和原次零重发，按跨层、包和工程合验关闭。

- **共同判断**　[批次汇总](../packages/spark-data/src/dataset/dataset-save-journal-support.ts#L105)对视图去重，核新增、修改、删除和编辑行数为非负安全整数，汇总与分项一致且没有失败明细。[单视图定位](../packages/spark-data/src/dataset/dataset-save-journal-support.ts#L128)另核原表及命名视图。未编辑的视图可无分项。零写入不作为保存成功。显式失败、部分确认、已确认后续办失败各按原分支处理。保留原包入口、路径映射和依赖。构建后从包根导入两函数，七项判断通过。
- **主项目减负**　[蓝图](../src/platform-adapters/project/blueprint-workspace/blueprint-workspace-receipt.ts#L20)、输入参数、运行方案文件、页面文件删除、表注册、设计器内联交付、开发态工作文件七处改用同一单视图核对。联合定义保存与[页面动作](../packages/spark-component/src/page/actions/action-save-receipt.ts#L35)使用同一汇总检查，各自核对原目标和操作。标准记录编辑沿用单视图定位。上述八处宿主净减 30 行，两处组件净减 16 行。数据包生产代码净增 53 行，增加了视图汇总和通知前的校验。蓝图允许的新增、更新数和文件删除条件仍由业务决定。多阶段目标、原批次的续办和回读未合并。
- **故障范围**　定向改前 [DataSet](../packages/spark-data/src/tests/crud/validation/single-record-receipt.test.ts#L40)、[记录编辑](../tests/runtime/component/data-view-record-editing.test.ts#L369)、[蓝图](../tests/app/services/project/blueprint-workspace-dataview.test.ts#L1033)共九个反例失败。首轮 30 文件 1,196 项通过后，沿调用顺序在视图返回时注入五类矛盾，[完成回调](../packages/spark-data/src/tests/crud/validation/single-record-receipt.test.ts#L59)均被提前执行。改在通知之前核对，保留原派发的已应用证明，不从异常汇总重建日志。修正类型收窄及可选链写法。定版 39 文件 1,355 项通过，跨层 `pnpm run verify:cross-layer` 数据包 23/23、蓝图 111/111。
- **浏览器**　Edge 159 本机使用内存 HTTP 及真实 DataSet。第一次在数据集返回时改汇总、非整数计数、成功标志、失败明细、视图或重复分项，六种异常均待核，按同一模型独立重开读到 20。第二次在视图返回时改分项、带入失败明细、非布尔成功、改视图或加回执，五种异常的完成与恢复回调均为零。两次正常样本均确认，各情形只写一次，无站外访问。未替代企业授权、两应用选版与正式业务回读。
- **合验**　生成合同及 ClassModel，补齐通知前校验后重新生成。八包类型、`pnpm run verify:dist`（含 verify、ClassModel 5 文件 66 项）及 `pnpm run build` 退出 0。七包 `pnpm run test:packages:run --maxWorkers=2 --silent=true` 186 文件 3,394 项，其中数据包 1,944 项。根 `pnpm run test:run --maxWorkers=2 --silent=true` 910 文件 20,030 项。两段覆盖 test:all，重叠范围不累加。保留 2 项模型提示、94 条行序列化待审和 4 条动态导入提示。Schema、语义和引用检查通过，1,893 分片、3,659 模型、13,394 属性及 4,452 方法，成员说明无空缺。对比 `86cff51da` 公开与组件索引、2,568 项公开定义和去除来源定位后的模型一致。清单及分片与构建逐件相同，清单 SHA-256 `f4eb3ec2a219aa9c5a4bd875eec805dd12e3b21a147f5419053bf13f4fa97c34`。
- **接续**　按文件名复核包项目归属及源码链接，87 个原编号及 26 条依赖仍对应。沿用 [20 个工作包](#工作包矩阵g2-本地范围已确认)及原验收结论。此次已复现的问题本地关闭，未操作真实业务数据。发布方和部署方补同版在服证明及委派回读，企业方补有效默认应用普通成员，工单方与两家企业补授权、本人入口和同键样本。收到哪一项就从[对应交付点](formal-acceptance-recovery.md#三项材料独立核对)恢复。
- **版本交接**　产品提交 `aa21d335317fe39b1ef0246e501b35dcfdd28f91` 已通过 git ls-remote 独立回读 origin/main、gitlab/1031、github/master，三端同版。[构建指纹](#appworks-build-digests)已登记，入口、整包 2329 项、39 处入口引用及四项反例通过。前版提交被拒绝，材料工具 9/9，三种空表各退出 2。Edge 159 自压缩包加载平台首页，50 次读取逐件与构建比对，未请求外站，无页面异常。主仓 `artifacts/appworks-implementation-takeover` 留存逐项回读的 `aa21d3353-release-dist.zip`（7688886 字节，SHA-256 `5af36a37b325bf3f63c15f160bc179b2fc2982161757cf4124a579eb10dad1d9`）及 `aa21d3353-acceptance-forms.zip`（SHA-256 `9446b642842f3dac04c4c952540ed9e67e08cb4950b3214ddaf9e829f6e93e0d`）。未部署，无本批临时脚本或解包目录待清理。

<a id="appworks-save-actions-1241"></a>

**2026-12-20 第一千二百四十一批（[03-04-05-02-05](plan-tree/03-04-05-02-data-execution.md#03-04-05-02-05)，[01-03-02-01](plan-tree/01-03-02-capability-adoption.md#01-03-02-01)，I-02、I-06、I-07，工作包 03 接收，1 批，本地已验）。** main 改前干净，三端同版 `4820243e4edcbd2206663a970fd26db9676501aa`，改前 `pnpm run typecheck` 退出 0。继承第 1202 批状态冲突和第 1205 批唯一分项核验。直接调用 P03 发现只提交 K 的修改时，同层或内层另有 B 的修改回执、另有 B 的删除回执均仍只返回 K，数组也能充当修改行。既有核验拿不到被丢弃的分项。限公共保存回执解析、包内用例、企业申请及审核接收用例与原记录。按原提交校对全部动作，保留空动作数组、合法分段和业务字段，结果不唯一时保留原批次待核，不重发。按本轮追加要求，在同一批用 P03 作实例深化现有 19 个包项目的业务抽象、主项目减负及稳定性验收，修正实际依赖图和索引。保留原主责、包入口和服务边界。本批封包解析和方案核对本地关闭。

- **业务分工**　[19 个包](../docs/architecture/appworks-project-planning/platform-capability-projects.md#2-从业务需求确定包的边界)逐个连接现有供给、首验与 WBS，给出应用保留的条件和反例。[减负验收](../docs/architecture/appworks-project-planning/platform-capability-projects.md#51-主项目减负与稳定性验收)记录公共判断的位置、变化范围、原次写入和旧版消费。按文件名核 87 个原编号，217 个源码定位覆盖 104 个文件。84 项在本节点有带编号的批次记录，Excel 正式导入与报表生成、再访问三项由[应用层合并归属](plan-tree/03-application.md#非主编号的验收归属)承接。原分类中 17 项补齐、8 项解除限制共 24 项有本节点记录，余下报表再访问有合并记录。记录数只说明可追溯范围。正式批次和逐行结果、报表引擎与原产物仍待服务方交付。
- **依赖**　按八包清单和非测试源码核对，修正[数据与项目模型的结构化数据依赖](../docs/architecture/code-map/README.md#策划包项目的实施落点)。[系统图](../docs/architecture/system-architecture.md#包分层与依赖方向)补 AI 会话使用数据命令、宿主使用基础值和结构化数据。根及运行包之间 26 条直接依赖与清单一致。静态依赖、运行时注入和策划中的业务合作分开取证。
- **实际行为**　[动作解析](../packages/spark-data/src/query/formal-owner/save/save-result.ts#L70)与状态沿同一组 data/result 封包检查，不进入业务行。大小写或嵌套位置不能决定选哪份回执。改前[包内](../packages/spark-data/src/tests/query/save-result.test.ts#L5)10 项和[企业申请、取消及审核](../tests/runtime/application/enterprise-app-auth/enterprise-app-auth-receipt.test.ts#L188)9 项失败。首轮定向回归发现单纯新增也可带空的修改分段，原实现调整过严导致 17 项失败。保留空行列表，额外实际记录仍待核。修正 3 项数组类型写法后，定版 32 文件 1,471 项通过。跨层 `pnpm run verify:cross-layer` 包内 25/25、页面 87/87，原批不显示成功卡，核验零重发。
- **独立重开**　Edge 159 本机使用数据包公共入口与内存 HTTP，正常回执一次确认。额外删除、重复修改、嵌套失败和数组冒充行均保留 unknown。普通模型按 K 查询后新实例也读到 20，每组只写一次。企业授权要求原提交终态时保留待核。未访问外站。
- **合验**　八包类型检查、`pnpm run verify:dist`（含 verify、ClassModel 5 文件 66 项）、`pnpm run build` 均退出 0。七包 `pnpm run test:packages:run --maxWorkers=2 --silent=true` 186 文件 3,384 项通过，其中 spark-data 1,934 项。根 `pnpm run test:run --maxWorkers=2 --silent=true` 910 文件 20,014 项通过。按 test:all 范围分段，不累加重叠项。保留 2 项模型提示、94 条行序列化待审、4 条动态导入提示。生成服务合同及 ClassModel，校正空动作后按定版再生成。Schema、语义和引用检查通过，1,893 个分片、3,659 个模型、13,394 个属性及 4,452 个方法，成员说明无空缺。与 `33580fd79` 比对公开及组件索引、2,568 个公开定义、去除来源定位的模型内容一致。清单与分片和构建逐件一致，清单 SHA-256 `d1c93189dafea83a79833ffa2776d7bb7a155a119c2c333e5ccbb924a49b6bc6`。
- **接续**　[蓝图批次判断](../src/platform-adapters/project/blueprint-workspace/blueprint-workspace-receipt.ts#L20)在收到 DataSet 汇总编辑 1 行、分项 0 行，两侧各 0.5 行和成功标志为字符串 false 时均仍放行。此处为下游结果核验，下一批收拢公共判断。未操作真实业务数据。正式部署、企业默认应用成员及双企业工单授权按[原责任与材料](formal-acceptance-recovery.md#三项材料独立核对)恢复。
- **版本交接**　产品提交 `86cff51dadf9e4a464482c888cd01b1e4658a6cd` 已通过 git ls-remote 独立回读 origin/main、gitlab/1031、github/master，三端同版。[构建指纹](#appworks-build-digests)已登记，入口、整包 2329 项、39 处入口引用及四项反例通过。前版提交被拒绝，材料工具 9/9，三种空表各退出 2。Edge 159 本机从压缩包装载平台首页，50 次资源请求逐件比对，外站请求、缺件和页面异常均为零。计划树初检提示两个链接标签与编号混淆，改为业务名称后通过。主仓 `artifacts/appworks-implementation-takeover` 留存逐项回读的 `86cff51da-release-dist.zip`（7688779 字节，SHA-256 `d699f21f08a52bf3dca0f162993d53519f1fefdd7677b79d5319241e508dfe12`）及 `86cff51da-acceptance-forms.zip`（SHA-256 `0b654e6693654127e9ec860b5336f92896be657f6b2b1ac041ac92910c981bcf`）。未部署，无本批临时脚本或解包目录待清理。

<a id="appworks-blueprint-layout-1240"></a>

**2026-12-20 第一千二百四十批（[01-01-03-02-02](plan-tree/01-01-03-02-navigation-entry.md#01-01-03-02-02)，[03-03-02](plan-tree/03-03-blueprint.md#03-03-02)接收，I-01、I-03，工作包 01、02，1 批，本地已验）。** main 改前干净，三端同版 `c59f8287eca01103fd2b78133a00d113fa654e4f`，改前 `pnpm run typecheck` 退出 0。继承第 605 批维护组、第 730 批授权交集及第 1239 批配置页活动节点。Edge 以同一组个人入口及已保存行格式分别解码 Left、Top、Parent、根 Left 和隐藏子项，五次均在侧栏显示两个工单、把登记列为首页，BeginGroup 分组消失，应用设计还排在业务项之前。限 P07 区域投影、宿主导航装配和菜单渲染、相关测试与原记录。按正式根和分组读取现有顶部、左侧及跟随父项配置，显示开关和分隔随获准顺序投影。保留同区上级及同级菜单，隐藏子项不作登录候选，直达仍核原节点和权限。本次本地差额关闭。

- **蓝图到菜单**　[导航表单](../src/views/features/application/application-function-management/ui/blueprint-navigation/blueprint-navigation-config.vue#L20)的子项位置和显示开关可读回，原适配未交给应用壳。[同项目祖先检查](../src/platform-adapters/application-access/lowcode-navigation.ts#L638)区分维护和子项隐藏。原查询明确返回关闭值时，获准子项保留原身份和直达登记，取消菜单展示与[首页候选](../src/platform-adapters/application-access/lowcode-navigation.ts#L450)，分组未投影也生效。查询未提供该字段或字段不可见时不推断为关闭。维护组仍禁止入口。未改个人授权、发布证明、数据权限或蓝图写入。
- **区域与顺序**　[同级投影](../src/platform-adapters/application-access/lowcode-navigation.ts#L364)按授权后的可见顺序处理 BeginGroup。[应用设计](../src/platform-adapters/application-access/system-navigation.ts#L96)保留在业务项后。[区域分配](../packages/spark-app/src/navigation/useNavigation.ts#L257)保留根和同级项，顶层和左侧不再被子级整体替换。[顶栏](../src/layout/NavHeaderBar.vue#L73)及[侧栏](../src/layout/AppSidebar.vue#L121)按当前区域展开，使用[标准菜单](../packages/spark-component/src/components/containers/layout/navigation/RendererMenu/RendererMenuNode.vue#L54)呈现分隔线。两字标题原被箭头覆盖，现文字末端与箭头相隔 6 像素。根在左侧时切到组外再返回，顶部子项不重复出现在左侧。
- **反例及烟测**　[包内区域](../packages/spark-app/src/tests/use-navigation-actions.test.ts#L17)及[宿主菜单](../tests/runtime/auth-nav/navigation/blueprint-maintenance-routes.test.ts#L44)改前七例均失败。修复后补左右混排和组外切换，最终定向 ESLint、22 文件 636 项通过。`pnpm run verify:cross-layer` 包内 8/8、宿主 18/18。Edge 159 本机挂载两个菜单和面包屑，六组覆盖顶部、左侧、跟随父项、左侧根、混排和隐藏。可见组从登记点到派单并后退，未获准项不注册，隐藏后仅独立页可自动进入。再用仓内[保存后查询视图](../config/pages/application/project-blueprint/pagedata.json#L30)及 DataSet、字段可见性夹具核五组，每组只读一次，原查询隐藏的三个展示字段不进入投影。未访问外站。
- **合验**　八包类型、`pnpm run verify:dist`（含 verify、ClassModel 5 文件 66 项）、`pnpm run build` 均退出 0。七包 `pnpm run test:packages:run --maxWorkers=2 --silent=true` 186 文件 3,373 项通过，含 spark-app 129 项和 spark-component 379 项。根 `pnpm run test:run --maxWorkers=2 --silent=true` 910 文件 19,994 项通过。按 test:all 范围分段执行，重叠项不累加。保留两条模型工厂提示、94 条行序列化待审、四条动态导入提示。生成服务合同与 ClassModel，Schema、语义和引用检查通过。1,893 个分片、3,659 个模型、13,394 个属性及 4,452 个方法，成员说明无空缺。对照 `c533f85e3` 的公开及组件索引、2,568 个公开定义与去除来源定位的模型内容一致。清单与分片逐件比对构建一致，清单 SHA-256 `eeac27103810476f1cf4a30df38f9cd93b32e600526efe58cbc2e5a76a7d4dde`。
- **交接范围**　P07 与 P04 核到 03-03-02，P05 接收分组显示。校正 7 份原节点 21 个源码位置与台账 3 个链接。沿用 93 文件、263 个末级项及八项交付对账。限现有 header、sidebar、parent 展示合同，未给右侧、页签或弹窗自定映射。第 731 批通用弹窗和嵌入仍待正式发起入口及调用方式合同。[三项正式验收](formal-acceptance-recovery.md#三项材料独立核对)沿用原责任方与恢复条件，待在服版本和应用键映射、有效企业默认应用成员、双企业获准范围及同一工单请求键。未操作真实业务数据。
- **版本交接**　产品提交 `33580fd79534974d61ed267d2313c2394d60537d` 已通过 git ls-remote 独立回读 origin/main、gitlab/1031、github/master，三端同版。[构建指纹](#appworks-build-digests)已登记，入口、整包 2329 项、39 处入口引用及四项反例通过。前版提交被拒绝，材料工具 9/9，三种空表各退出 2。Edge 159 直接读取本机压缩包的首页和模块，入口及 spark-app 脚本命中，50 次资源读取逐项与构建相符，无缺件、外部请求及页面异常。主仓 `artifacts/appworks-implementation-takeover` 留存逐项回读的 `33580fd79-release-dist.zip`（7689291 字节，SHA-256 `300caa26e2190c7b9a62b5434ea15d2deb0ae9b957a0b1993acb4d6d93c7f9ed`）及 `33580fd79-acceptance-forms.zip`（SHA-256 `2c79068aa5c38837de2db65572698768c9fd9bd1ad88a61a8a43ba001d48b0a2`）。未部署，无本批临时脚本或解包目录待清理。

<a id="appworks-config-navigation-1239"></a>

**2026-12-20 第一千二百三十九批（[01-01-03-02-02](plan-tree/01-01-03-02-navigation-entry.md#01-01-03-02-02)，I-01，工作包 01，1 批，本地已验）。** main 改前干净，三端同版 `bae911f90b2cb0bc20dd34e49246dd8f40567fd6`，改前 `pnpm run typecheck` 退出 0。继承第 78 批已确认路由恢复模块参数、第 730 批按节点投影和撤权的结论。上批构建包实测工单直链和菜单均命中 ORDER 节点，带 scenarioId 时活动路径和侧栏却为空，team=B 未恢复。路径清理还会截断查询值与锚点末尾的斜杠。仅重开公共导航对节点身份、调用参数的处理及消费者联验，限 spark-app、应用蓝图导航测试及原记录。以当前树、路由登记和应用归属还原面包屑、活动项和模块选择，保留调用内容，禁用、撤权、切域不借用同名项。本次本地差额已关闭。

- **原因与修复**　原逻辑将菜单完整目标与不含参数的路由路径比较。相同工具被多个任务引用时，通过标题或去掉查询再匹配都无法证明是哪次入口。[应用壳](../packages/spark-app/src/navigation/useNavigation.ts#L219)现在按动态路由登记的节点、应用、工具和蓝图主场景核对当前树，父级禁用、工具改绑和跨应用均不选。原生页仍须已有身份解析成功。[路径规范化](../packages/spark-app/src/navigation/runtime-target.ts#L56)只处理查询或片段之前的路径。未改入口授权、发布校验、页面实例、数据权限及保存。
- **反例与消费**　[包内用例](../packages/spark-app/src/tests/use-navigation-actions.test.ts#L47)复现同路径错选和末尾斜杠丢失，[宿主用例](../tests/runtime/auth-nav/navigation/blueprint-maintenance-routes.test.ts#L109)用蓝图记录和授权夹具实际装配动态路由、挂载面包屑，改前三项均失败。修复后定向 16 文件 341 项，定版 `pnpm run verify:cross-layer` 包内 6/6、宿主 11/11，定向 ESLint 通过。新包重放直链与菜单都返回 GROUP、ORDER 及侧栏，地址含 team=B 时恢复乙组。
- **浏览器**　Edge 159 在内存页挂载 AppSidebar、AppBreadcrumb、NavContextSelector 和 Vue Router。带 WORK 场景进入工单，面包屑显示任务、工单，选择器显示乙组。点击同组、同名、同工具的另一项，只高亮目标。按原参数约定，新地址未指定 team 且无默认值时不选，后退恢复原选择及 `folder=docs/#detail/`。父组禁用和当前项移除时侧栏、选择器清空，保留当前路由自身标题。无外部请求和页面错误。此处仅核导航树变化，不代替实服撤权。
- **生成与合验**　服务合同、ClassModel 正式生成，Schema 和语义检查通过。1,893 个分片、3,659 个模型声明、13,394 个属性和 4,452 个方法，成员说明无空缺。与上版 `a65833323` 对照，公开及组件索引、2,568 个公开定义和去除来源定位的模型内容一致。生成与构建清单和分片逐字节一致，清单 SHA-256 `67f093d50ab71af481018fd95fcf5bec894a3cfc5a4f8b79cb5eadc3c72e5e7a`。八包类型检查、`pnpm run verify:dist`（含 verify 类型、lint、规则及 ClassModel 5 文件 66 项）、`pnpm run build` 退出 0。保留原有两条模型工厂提示、94 条行序列化待审和四条动态导入提示。按 `test:all` 范围分段执行，`pnpm run test:packages:run --maxWorkers=2 --silent=true` 七包 186 文件 3,371 项通过，含 spark-app 16 文件 127 项。根 `pnpm run test:run --maxWorkers=2 --silent=true` 910 文件 19,985 项通过。两者重叠不累加。
- **接续**　P07 供给 03-03 的导航投影及 01-01-03-02 的直链交接已核，5 份原节点同步 6 个源码定位。承接八项交付、93 个文件与 263 个末级项的对账，19 个包项目 87 项建设内容及组合宿主 5 项的归属不变。按文件编号接续检查 01-01-04、01-01-05，沿用原次结果、执行范围和装配结论。没有新的正式输入，不重开已有服务边界。[三项正式核验](formal-acceptance-recovery.md#三项材料独立核对)仍待部署方交实际在服版本、入口和应用键映射，企业方交有效默认应用普通成员样本，申请及审核双方交独立授权、范围及同一请求键。未操作实服数据。
- **版本交接**　产品提交 `c533f85e3a60306600b0f3343f02a71411951f8f` 已通过 git ls-remote 独立回读 origin/main、gitlab/1031、github/master，三端同版。[构建指纹](#appworks-build-digests)已登记，入口、整包 2329 项、39 处入口引用及四项反例通过。前版提交被拒绝，材料工具 9/9，三种空表各退出 2。Edge 159 在本机从压缩包打开平台首页，入口与 spark-app 脚本均命中，50 次资源读取与构建文件一致，外部请求、缺件及页面异常为零。主仓 `artifacts/appworks-implementation-takeover` 留存逐项回读的 `c533f85e3-release-dist.zip`（7688540 字节，SHA-256 `1d5523deec61444fd836ea984eeeccc255b95ace2a7e311d91823c23922bbc32`）及 `c533f85e3-acceptance-forms.zip`（SHA-256 `c4f328dad8d37341207a55f445b9aac7d7fb95a8f3e253727b25bf932e3758bb`）。未部署，无本批临时脚本或解包目录待清理。

<a id="appworks-navigation-exit-1238"></a>

**2026-12-20 第一千二百三十八批（[01-01-03-01](plan-tree/01-01-03-application-shell.md#01-01-03-01)，I-01，工作包 01，1 批，本地已验）。** main 改前干净，三端同版 `a3b80e0fbd003fc64b209f913353d71a18eb1437`，改前 `pnpm run typecheck` 退出 0。沿用第 213 批多标签关闭和第 1237 批切换模式的结果。本次在已处于单页模式的原生页及配置页分别重放。导航等待期间原页产生未完成操作，地址已进入详情，监听器抛错，活动标签仍在原页。处理完原操作后再次申请同址仍未进入。另从菜单切走已有草稿的页面，两种调用均产生未处理的拒绝。限 spark-app 离开检查、导航错误交接、宿主消息和相关测试。在地址提交前复核，拒绝时保留原址、原调用和草稿，用户可见原因，处理后可进入同一详情并释放旧实例。保留多页签、取消及强制失效规则。

- **原因和修复**　旧逻辑只在导航开始时检查活动页，等到原页真正释放前复查，地址已经改变。现由[应用壳](../packages/spark-app/src/navigation/useTabPages.ts#L149)在当前导航已有的异步守卫后、地址提交前，再按当前模式检查原调用。新导航或实例释放移除先前检查，迟到结果不能控制新调用。只有路由实际提交后才释放旧页。[菜单及模块选择](../packages/spark-app/src/navigation/useNavigation.ts#L408)将 push 和 replace 的拒绝交[宿主消息](../src/App.vue#L428)，保留普通取消语义。直接等待路由的调用方仍收到原异常。未改变应用选择、强制登出、权限或保存合同。
- **反例和回归**　修复前[配置页](../packages/spark-app/src/tests/tab-navigation.test.ts#L160)的 replace 和[原生页](../tests/runtime/page/runtime/system-page-identity-tabs.test.ts#L922)的菜单导航两项失败，等待期间转多页签的对照通过。修复后核对原地址、活动实例、未决操作、提示一次、解除后重试及原实例释放。定向 lint、类型和 12 文件 145 项通过。定版 `pnpm run verify:cross-layer` 包内 8/8、宿主 32/32。构建后用两个真实实例池重放，拒绝时仍在原址，处理完同一目标可达，监听器无异常。已有草稿的两种菜单调用各收一条错误，未处理拒绝为零。
- **浏览器**　Edge 159 在内存页用 Vue Router 浏览器历史、useNavigation 和 useTabPages，分别挂接本地原生页和配置页。先点 50，等待中编辑，保留原地址和实例。取消 52 后再点 50，等待中点 51，旧导航返回取消，51 保持活动。再次点 50 正常到达。两组页面的地址与活动标签一致，各提示一次，无页面异常或外部请求。
- **生成和构建**　生成服务合同和 ClassModel，指南 Schema、语义检查通过。1,893 个分片含 3,659 个模型声明、13,394 个属性和 4,452 个方法，成员说明非空。核对 useNavigation 分片内的 [onNavigationError](../packages/spark-app/src/navigation/useNavigation.ts#L110)及参数，内部选项未进入公开索引。对照上版 `a71e4c5e8`，公开及组件索引、2,568 个公开定义及模型内容（不含来源定位）未变。生成与构建清单和分片逐字节一致，清单 SHA-256 `5dd5cbbef4b13de2cde9a51b531af300e490b8a5d4828796665d2c1485c4b0b4`。
- **合验**　八包类型检查、`pnpm run verify:dist`（含 verify 类型、lint、规则和 ClassModel 5 文件 66 项）、`pnpm run build` 退出 0。保留两项模型工厂、94 条行序列化待审及 4 条动态导入提示。按 `test:all` 范围分段执行，`pnpm run test:packages:run --maxWorkers=2 --silent=true` 七包 186 文件 3,369 项通过，含 spark-app 16 文件 125 项。`pnpm run test:run --maxWorkers=2 --silent=true` 根 910 文件 19,982 项通过。两者重叠不累加。
- **接续**　承接八项交付对账，补核 P07、01-01-03、04-03 的用户切换及异常恢复。三份计划校正四处原源码链接。原 93 个文件、263 个末级项、19 个包项目的 87 项建设内容和 5 项组合宿主归属不变，I-01 本次本地差额关闭。[三项正式核验](formal-acceptance-recovery.md#三项材料独立核对)仍分别由部署方交在服版本、入口和应用键映射，企业方交有效默认应用普通成员样本，工单双方交独立授权、操作范围和同一正式请求键。未操作实服数据或权限。
- **版本交接**　产品提交 `a65833323ee115ac1a02f79a73470043132faa8f` 已通过 git ls-remote 独立回读 origin/main、gitlab/1031、github/master，三端同版。[构建指纹](#appworks-build-digests)已登记，入口、整包 2329 项、39 处入口引用及四项反例通过。前版提交被拒绝，材料工具 9/9，三种空表各退出 2。Edge 159 从压缩包在本机冷开平台首页，读取 50 个资源并逐项与 dist 比对，含应用壳脚本，无外部请求或页面异常。主仓 `artifacts/appworks-implementation-takeover` 留存逐项回读的 `a65833323-release-dist.zip`（7688442 字节，SHA-256 `f0b908ddca39a050213db07774faa40083474823b45af4611a6510ae175d0d1b`）及 `a65833323-acceptance-forms.zip`（SHA-256 `44cbbce41645b85beefcf5cca2c613cce659f799501b9f24cff2c79995c43f62`）。未部署，无本批临时脚本或解包目录待清理。

<a id="appworks-single-mode-1237"></a>

**2026-12-20 第一千二百三十七批（[01-01-03-01](plan-tree/01-01-03-application-shell.md#01-01-03-01)，I-01，工作包 01，1 批，本地已验）。** main 改前干净，三端同版 `b5aab9fb75b283d557d2cf5fb2ac413e69a01310`，改前 `pnpm run typecheck` 退出 0。第 728、1236 批已验多标签手动关闭与首页保护。既有单页用例未设固定首页。用上批构建包从原生或配置首页进入同节点详情，切单页后均留两个实例。原生首页有草稿时仍切成功，下次路由已经到达新地址，活动标签仍是旧详情，监听器才抛错。限 spark-app 单页切换、应用壳设置及实际控件与相关验证。切换前整组核对后台实例，拒绝时保留模式、实例、设置并告知用户，解除阻碍后重试只保留当前调用，保持多页签手动关闭规则。

- **原因和修复**　[单页切换](../packages/spark-app/src/navigation/useTabPages.ts#L228)原来只收集可手动关闭的标签，下一次路由更新却要释放所有后台实例，导致固定首页的检查推迟到地址改变之后。两处现用同一条件识别受管实例。切换时整组检查通过后再开始释放，保持原来的静态入口和多页签手动关闭规则。[应用壳](../src/App.vue#L263)处理设置恢复和用户操作的错误，按实际模式保存偏好。[设置面板](../src/layout/ThemeConfigurator.vue#L238)从宿主取回最终模式，回写原 DataView，不重发切换事件。
- **反例和回归**　改前[配置页](../packages/spark-app/src/tests/tab-navigation.test.ts#L103)漏检首页草稿，[原生页](../tests/runtime/page/runtime/system-page-identity-tabs.test.ts#L812)未提示待核验，[开关](../tests/ui/component/host-layout-local-state.test.ts#L98)与宿主不一致。修正用例清理时未解除草稿、草稿来源未分离及 5 处测试字符串拼接。定向 lint、10 文件 108 项通过，含十二标签、导航刷新、设置隔离及切换。定版 `pnpm run verify:cross-layer` 包内 6/6、宿主 31/31。先前打开的干净页和首页在拒绝时均保留，原本机设置未变。核验后再切换，后台首页解除挂载，当前详情草稿保留，多页签重开首页获得新实例。
- **独立复核**　Edge 159 在内存页装配真实 ThemeConfigurator、FieldSwitch、Vue Router 和两个实例池。分别点击切换并核对开关恢复、再次点击成功、首页释放与详情换参。另用构建后的 spark-app 重放三组原反例，两类干净首页均从两个实例降至一个，有未决操作的原生首页留在多页签，后续地址和活动实例一致，无监听器异常。上游导航用本地样本，未发外部请求。
- **生成和构建**　重新生成服务合同和 ClassModel，指南 Schema 及语义检查通过。1,893 个分片含 3,659 个模型声明，13,394 个属性和 4,451 个方法均有说明。与 `cd699ec69` 发布包对照，公开及组件索引、2,568 个公开定义及声明内容（不含来源定位）相同。构建产物和生成目录清单及分片逐字节一致，清单 SHA-256 `d6372c53fa807b174c4bf8df5e7e12bb87ed63630051b05096fc7e685d7d4100`。
- **门禁核对**　两项静态工厂提示由方法名规则触发，[过滤器](../packages/spark-data/src/query/filter/data-view-filter.ts#L167)已有可报告问题的 parse，[场景配置](../packages/spark-project-model/src/scenario/scenario-view-config.ts#L107)构造时须与外部场景 ID 比对。保留已有读取合同。94 条行序列化提示来自 50 文件 87 行，数据空间适配 48 条，资源适配 30 条，页面 16 条。同一行可有多个调用。逐行查用途，抽查上下游，包括[字段引用变更](../src/platform-adapters/data-space/model-source/removal/field-remove-references.ts#L222)、[提交前重核](../src/platform-adapters/resources/structured-config/workflow-definition/source/query-source-edit.ts#L118)、[发布清单](../src/views/features/application/application-function-management/ui/page-design/use-page-design.ts#L805)及[树投影更新](../src/views/features/data-platform/data-set-management/design/ui/use-data-set-design-hierarchy.ts#L207)。本次未据此确认替代 DataView 的编辑基线，保留全部提示和四条动态导入提示，未放宽门禁。
- **合验**　八包类型检查、`pnpm run verify:dist`（含 verify 的类型、lint、规则和 ClassModel 五文件 66 项）、`pnpm run build` 退出 0。按 `test:all` 范围分段执行，`pnpm run test:packages:run --maxWorkers=2 --silent=true` 七包 186 文件 3,367 项通过，含 spark-app 16 文件 123 项。`pnpm run test:run --maxWorkers=2 --silent=true` 根项目 910 文件 19,979 项通过。两者重叠不相加。
- **接续**　沿用八项交付的对账，核 P07、01-01-03、组合宿主和 04-03 的设置、生效与退出。四份计划校正八处既有源码定位。93 份文件、263 个末级项、19 个包项目的 87 项建设内容与组合宿主 5 项归属不变，I-01 本次本地缺口关闭。[正式核验](formal-acceptance-recovery.md#三项材料独立核对)仍需部署方交在服版本、入口与应用映射，企业方交已启用默认应用的普通成员样本，工单双方交独立授权、操作范围与同一正式请求键。未改变实服业务数据和权限。
- **版本交接**　产品提交 `a71e4c5e80ab800bdb7c820fa1ea3ad2545757ab` 已通过 git ls-remote 独立回读 origin/main、gitlab/1031、github/master，三端同版。[构建指纹](#appworks-build-digests)已登记，入口、整包 2329 项、39 处入口引用及四项反例通过。前版提交被拒绝，材料工具 9/9，三种空表各退出 2。Edge 159 从压缩包在本机冷开平台首页，读取 50 个资源并逐项与 dist 比对，含应用壳脚本，无外部请求或页面异常。主仓 `artifacts/appworks-implementation-takeover` 留存逐项回读的 `a71e4c5e8-release-dist.zip`（7688196 字节，SHA-256 `31ad5a62db9493169082cc966d268507ffa3e6a4f3e7f327882a06b9c74760d7`）及 `a71e4c5e8-acceptance-forms.zip`（SHA-256 `294951d6f2ab5afa6f92b2ca940e049950d438e8fb1821495da03f5ab866ba72`）。未部署，无本批临时脚本或解包目录待清理。

<a id="appworks-home-tabs-1236"></a>

**2026-12-20 第一千二百三十六批（[01-01-03-01](plan-tree/01-01-03-application-shell.md#01-01-03-01)，I-01，工作包 01，1 批，本地已验）。** main 改前干净，三端同版 `16d73648b6758b746f6b5263dd9defd588f9eb4c`，改前 `pnpm run typecheck` 退出 0。第 728 批已验固定首页及关闭其他，原生页还验证了同一路径两个不同节点。用构建包、Vue 路由与真实实例池，分别从原生首页和配置首页在同一节点增传 orderId=50。两次均产生独立实例，但两个标签都不能关闭，关闭详情后仍留两个实例。改首页到详情后原标签仍固定。限 spark-app 标签管理和原生及配置页面的实际标签栏验证。只固定本次导航定义的首页调用，保持原调用的参数、脏状态与释放检查。以换参和换片段可关闭、等价调用复用、重新投影同步及原实例保留为出口。

- **原因和修复**　原生页只比首页节点，配置页按路径结尾判断，名为 home 的工具也会被固定，后台标签保留创建时的判定。[应用壳](../packages/spark-app/src/navigation/useTabPages.ts#L59)现在按当前导航的唯一节点、路由查询和片段匹配声明的首页调用。原生页区分节点标记与业务参数，保留普通重复参数的顺序。配置页的附加场景按集合核对。公共、平台和应用标签分别跟随所属首页更新。保留无实例旧入口的固定方式。[关闭](../packages/spark-app/src/navigation/useTabPages.ts#L200)等待导航完成后，重核原标签是否仍可关闭及原实例是否有未决事项。未改变路由准入、运行池和保存合同。
- **实测**　[包内](../packages/spark-app/src/tests/tab-navigation.test.ts#L39)和[实际标签栏](../tests/runtime/app/app-tab-bar.test.ts#L51)用两类页面复现 4 项失败。修正前一用例残留标签的测试隔离后，详情仍无关闭按钮。修复后核同一参数不同排列、重复值、片段、导航等待期间改首页和关闭全部。原候选先保留，新首页以外的旧调用经再次操作正常释放。定向 lint 首次指出 6 处测试字符串拼接，修正后通过。定版 `pnpm run verify:cross-layer` 包内 5/5、宿主 3/3。脏状态、十二标签、原生身份、导航刷新及维护路由 5 文件 65 项通过。
- **浏览器与构建**　用现行 Vite 配置中的包解析和组件注册插件，在内存测试页装配实际 AppTabBar、Vue Router、两个实例池。Edge 159 分别点击关闭、重开同一详情、刷新首页及通过右键菜单关闭全部。两种页面均回到原首页实例，重开产生新身份，改首页后最终仅保留指定详情。未发外部请求。另从构建后的 spark-app 重放改前两组失败，核原首页保留、详情释放及首页切换。上游导航为本地样本，未验证实服个人入口。
- **生成**　重新生成服务合同与 ClassModel，指南 Schema 与语义检查通过。1,893 个分片、3,659 个文件内声明，13,394 个属性及 4,451 个方法说明非空。对照 `ee722bc60` 交付包，2,568 个公开定义、声明内容（不含来源定位）、公开及组件索引一致。构建清单及全部分片逐字节一致，清单 SHA-256 `6f0d7f9f0ad8b1d321d220917391545c20266ce0d462ba3a94c872e2b086cdc9`。
- **合验**　八包类型检查、`pnpm run verify:dist`（含 verify 的类型、lint、规则和 ClassModel 五文件 66 项）、`pnpm run build` 退出 0。保留两条模型工厂提示、94 条页面待审和四条动态导入提示。按 `test:all` 覆盖范围分段执行，`pnpm run test:packages:run --maxWorkers=2 --silent=true` 七包 186 文件 3,366 项通过，含 spark-app 16 文件 122 项。`pnpm run test:run --maxWorkers=2 --silent=true` 根项目 910 文件 19,977 项通过。两者重叠不累加。
- **接续**　复用八个交付点的既有对账，本次补查 P07、01-01-03 和 04-03 的调用与关闭，两个计划文件同步五处源码定位。既有 93 个计划文件、263 个末级项、19 个包项目的 87 项建设内容及 5 项组合宿主归属不变。I-01 本次本地差额关闭。[三组正式核验](formal-acceptance-recovery.md#三项材料独立核对)仍需部署方交在服版本、入口与应用映射，企业方交已启用默认应用的普通成员样本，工单双方交独立获准身份、操作范围及同一正式请求键。未变更实服数据或权限。
- **版本交接**　产品提交 `cd699ec69f57e2b1dfa1ad19dc2d2b5cec773d53` 已通过 git ls-remote 独立回读 origin/main、gitlab/1031、github/master，三端同版。[构建指纹](#appworks-build-digests)已登记，入口、整包 2329 项、39 处入口引用及四项反例通过。前版提交被拒绝，材料工具 9/9，三种空表各退出 2。Edge 159 只从交付压缩包读取静态资源，进入「平台首页 - SPARK」。50 次响应均与本地构建文件逐字节一致，包含主入口及 spark-app 脚本。页面异常、缺失资源及外部请求均为 0。主仓 `artifacts/appworks-implementation-takeover` 留存逐项回读的 `cd699ec69-release-dist.zip`（7688259 字节，SHA-256 `cf273553fdb62aa9a2bb192e69fcbee2e487228c0c9805d82f3f986fe43592bd`）及 `cd699ec69-acceptance-forms.zip`（SHA-256 `60fb30d60eb81357de47eec672ca0b117c351ad2cdc1974af8ae8e4ae60bbd87`）。未部署，无本批临时脚本或解包目录待清理。

<a id="appworks-component-members-1235"></a>

**2026-12-20 第一千二百三十五批（[03-02-04-02-03～04](plan-tree/03-02-04-02-design-adoption.md#验收标准)，I-03，工作包 20，1 批，本地已验）。** main 改前干净，三端同版 `876611046cdf49ed37d64f7f1d2518f2cba1e54e`，改前 `pnpm run typecheck` 退出 0。第 223 批验证了按名称和组件分类查继承成员，第 1099 批验证了工作流设计器按根查询，第 1234 批核对脚本参数。沿工作流设计器实际入口独立读取同一版 240 个组件声明，按根与按名所得成员在 120 个声明上不同。按所属声明计，根查询少列 1,270 个属性、102 个方法，多列 4 个内部属性。人员选择器按名查一次再回根查询，模型数从 176 变为 184。限 spark-ai 知识检索、跨分片与工作流消费者验证。按原始根可达声明选范围，再为本次查询合成公开成员，保留独立的按名、组件分类和原声明指南。以成员、关键词、缺片恢复、查询顺序、全目录及发布物验证为出口。

- **实现**　[分片知识服务](../packages/spark-ai/src/class-model/knowledge/dts-bundle-class-model-knowledge-service.ts#L114)保留装载器从原始声明得到的可达名称。合成属性、方法及按关键词筛选时复用按名查询的规则。[查询结果](../packages/spark-ai/src/class-model/knowledge/class-model-knowledge-service.ts#L233)在该范围内生成。基类可提供成员，不因一次查阅而变成根目录条目。按组件名或分类检索仍可查根以外的组件。原始声明、脚本 API 和授权不变。
- **实际差额**　用每个组件声明独立初始化，按[工作流查询](../src/views/app/workflow-designs/workflow-design-class-model.ts#L137)与按名查询对照名称、说明、类型和签名，原 120 处差异降至 0。根查询的成员从 1,653 项变为 3,021 项，剔除 RCheckboxGroupProps 和 RRadioProps 的 dataSource、RMentionProps 的 options、RMentionOption 的 persistedValue。成员按所属声明计，同一基类被多处采用会重复计入，不与第 1226 批 8,778 条说明相加。240 次再次查询、92 处嵌套组件与按名结果一致。220 个有具名成员的声明各抽一个关键词，均可在不展开成员的情况下检出对应声明。余下 20 个是联合类型、数组、回调、索引签名或空类型，没有具名成员。
- **回归**　[工作流面板](../tests/scripts/class-model/component-manifest.test.ts#L10)读取正式生成的 RMentionProps 和 RMentionOption，[跨分片用例](../packages/spark-ai/src/tests/class-model/read-dts-class-model-bundle-json.projection-and-shards.test.ts#L560)验证返回人员选择器、缺共享声明报错、恢复重取、联合分支排除、刷新与关键词。改前面板漏列 permissionDeniedMode。自建样本的无解析器属性引用生成 unknown，改用有明确返回签名的方法建立可达关系。两项定向通过，`pnpm run verify:cross-layer` 包内 15/15、宿主 2/2 通过。
- **生成与构建**　执行 `pnpm run generate:lowcode-contracts`、`pnpm run generate:class-model-surface` 及指南 Schema 与语义校验。1,893 个分片、3,659 个文件内声明，13,394 个属性和 4,451 个方法无空说明。对照前版 `5f4fe3c84`，2,568 份公开模型定义、公开索引与组件索引一致。新增一个内部来源类型。公开模型仅两处 query 方法的说明变化。构建清单及全部分片与生成结果逐字节相同，清单 SHA-256 `42913eaaa119f40bcb1ad5a5d6620596d282970ee8015e90fff68bb4e5cc562a`。
- **合验**　八包类型检查、`pnpm run verify:dist`（含 verify 的类型、lint、规则和 ClassModel 五文件 66 项）、`pnpm run build` 退出 0。保留原有两条模型工厂提示、94 条页面待审及四条动态导入提示。按 `test:all` 覆盖范围分别执行，不叠加计数。七包 `pnpm run test:packages:run --maxWorkers=2 --silent=true` 186 文件 3,364 项通过。根项目三进程首次 19,972/19,973，[组件单例导入检查](../packages/spark-component/src/tests/capability/forbiddenSingletons.test.ts#L37)调用 git ls-files 超时，另有一个测试进程退出超时提示。相同 Git 命令独立读取 3,598 个文件用时 211 毫秒，单例检查独立执行 1.261 秒通过。未证实首次超时的具体原因。保留断言与时限，`pnpm run test:run --maxWorkers=2 --silent=true` 完整复验 910 文件 19,973 项通过，退出 0。
- **接续**　沿用第 1217 批以来八项交付反查与已验证分支，按 05-01-01、03-02-04-02-03～04、01-03-01 复核组件声明、成员检索、工作流面板及消费证据。两个节点文件同步四处源码定位。93 个计划文件、263 个末级项、19 个包项目的 87 项建设内容与 5 项组合宿主归属未变。I-03 本次已确认的本地差额关闭。[正式核对](formal-acceptance-recovery.md#三项材料独立核对)仍需发布方交部署版本、入口和应用映射，企业方交有效默认应用的普通成员样本，工单双方交独立身份、获准操作范围及同一正式请求键。没有进行正式部署、实服写入或授权变更。
- **版本交接**　产品提交 `ee722bc605544050e56c32fa6f4cdbb2b5bd3077` 已通过 git ls-remote 独立回读 origin/main、gitlab/1031、github/master，三端同版。[构建指纹](#appworks-build-digests)已登记，入口、整包 2329 项、39 处入口引用及四项反例通过。前版提交被拒绝，材料工具 9/9，三种空表各退出 2。Edge 159 在本机运行构建包的知识 Worker，核验 26 项成员指南、两条回调、16 次内部模型拒绝及三组跨文件引用刷新前后六次拒绝。另验人员选择、自动完成、复选组、单选、提及和提及选项六个声明的根查询、按名查询、关键词和刷新，四个内部属性未列出。本机 508 次响应，外部请求和异常响应均为 0。主仓 `artifacts/appworks-implementation-takeover` 留存逐项回读的 `ee722bc60-release-dist.zip`（7688102 字节，SHA-256 `3d416ab6c544d8dbf037dc1ef7f8ed98070e902c8bfe9cb4fa9d455f7652919b`）及 `ee722bc60-acceptance-forms.zip`（SHA-256 `d60ef519c20d7c0621fb677f70859d66e357cbf5109232058449fad7b2be6ad3`）。未部署，无本批临时脚本或解包目录待清理。

<a id="appworks-shard-reference-1234"></a>

**2026-12-20 第一千二百三十四批（[03-02-04-02-02～04](plan-tree/03-02-04-02-design-adoption.md#验收标准)，I-03，工作包 20，1 批，本地已验）。** main 改前干净，三端同版 `2ff0befda832d312e4247aa6b4cdd10d0c206783`，改前 `pnpm run typecheck` 退出 0。第 1233 批验证了 2,568 个公开来源和同分片内部引用，未验证跨文件指向内部声明的参数。以该版发布物逐项解析引用，目标定义全部存在，4 处公开声明与 136 处内部声明的引用未指向同名公开来源，其中 8 处与其他公开名称冲突。80 个引用方中 9 个从公开模型可达。NativePageRuntimeSession、LowcodeDataSpaceAssembler、BlueprintWorkspaceDataView、BlueprintWorkspaceChildBatch 和 BlueprintChildBatchHost 各自装配脚本元数据均失败，涉及 NodeInputRule、DataSpaceFormalRelation 和 BlueprintSource。限 spark-ai 分片加载、引用与参数绑定和对应消费者验证。按同版清单精确定位，保留公开查询限制和原始签名，以声明编译、真实构建、递归及错误来源拒绝、脚本执行和刷新为出口。

- **修复与边界**　[装载器](../packages/spark-ai/src/class-model/class-model/bundle/dts-class-model-bundle-loader.ts#L176)按引用所在分片与完整相对指针核清单，公开声明沿原索引读取，内部声明只从唯一匹配且核过摘要的文件读取。保留同一版本、同一分片的[定义来源](../packages/spark-ai/src/class-model/class-model/declaration/dts-model-links.ts#L42)，[参数绑定](../packages/spark-ai/src/class-model/class-model/schema/class-model-runtime-schema.ts#L108)回到原文件处理递归。内部数据不取得同名公开类的动作，也不能通过名称直接检索。
- **编译及脚本**　[宿主用例](../tests/scripts/class-model/type-reference-identity.test.ts#L236)从真实声明生成 Omit 的成员引用。没有同名公开类时原实现报缺定义，有同名类时原实现拒绝合法值。补核部分装载的 surface，复现缺分片时借用同名类。三种情况修复后核目标读取失败、按原请求重取、刷新再读、递归字段及脚本实调。符合声明的样本只调用一次测试实例，非法参数未调用。原生页面会话、蓝图工作区、数据空间、工作流和页面设计在内的定向 9 文件 394 项通过。`pnpm run verify:cross-layer` 包内 10 项、宿主 21 项通过。
- **正式生成**　执行 `pnpm run generate:lowcode-contracts`、`pnpm run generate:class-model-surface`、指南 Schema 与语义核验。1,893 份分片、3,658 个文件内声明，13,392 个属性与 4,451 个方法无空说明，语义缺口 0。对照 `9c2a1a468` 上版交付包，2,568 份公开模型定义、公开索引和 240 个组件索引一致。新增的分片来源声明为内部类型。构建清单与正式生成清单及各分片逐字节相同，清单 SHA-256 `f2fa0e7f148c5260746f048b285b1728e1b21e3f7620a55bed5efe391dd47e96`。
- **实际消费**　按参数 Schema 引用反查可能受影响的 53 个公开模型。每个模型单独初始化加载器，全部装配成功。120 份参数的 5,043 处引用均能定位到本次绑定的定义，公开目录和脚本登记未多出内部名称。从 acquire、assemble 和 addAndUpdateChildNodes 的参数分别取回 NodeInputRule、DataSpaceFormalRelation 和 BlueprintSource，各自核一个合法值和三个错误值，结果符合声明。上述为本机元数据与参数约束验证，未执行真实页面操作或数据写入。
- **合并验收**　八个包类型检查通过。`pnpm run verify:dist` 覆盖 verify 和 ClassModel 5 文件 66 项，`pnpm run build` 退出 0。保留原有 2 项模型提示、94 项页面待审及构建导入提示。按 test:all 范围分别执行七包与根项目，重叠不相加。`pnpm run test:packages:run --maxWorkers=2 --silent=true` 七包 186 文件 3,364 项通过。根项目四进程首次 19,971/19,972，唯一失败为 [JSON 目录三文件](../tests/runtime/page/semi-structured/json-data-page.test.ts#L68) 15.179 秒超时，退出 1。未发现此处调用本次装载器。按原 15 秒限制单独执行文件，55 项全过，原用例 2.106 秒。保留原代码、断言和超时，`pnpm run test:run --maxWorkers=3 --silent=true` 完整复验 910 文件 19,972 项通过，退出 0。首次超时原因未单独证实。
- **接续**　沿用八项交付反查，在原责任节点核实本次参数投影、生成清单、加载器、签名绑定、实际脚本与页面消费者。四个计划文件同步 13 处源码定位。93 份节点文件、263 个末级交付及 19 个包项目的 87 项建设内容与 5 项组合宿主归属不变。I-03 本次本地缺口关闭。按照[三组材料独立恢复步骤](formal-acceptance-recovery.md#三项材料独立核对)，正式采用仍需发布方提供部署版本、入口和应用映射，企业方提供有效默认应用的普通成员，两企业提供独立获准的工单身份、操作范围及同一业务键。未增加正式验收结论。
- **版本交接**　产品提交 `5f4fe3c841dd1c3a3bca21edacf277a2d43ac98d` 已通过 git ls-remote 独立回读 origin/main、gitlab/1031、github/master，三端同版。[构建指纹](#appworks-build-digests)已登记，入口、整包 2329 项、39 处入口引用及四项反例通过。前版提交被拒绝，材料工具 9/9，三种空表各退出 2。Edge 159 在本机运行构建包的知识 Worker，26 项成员说明或签名与两个回调命中，原四个内部名称在四个检查点的 16 次查询均被拒绝，未请求外部站点。以原生页面、数据空间和蓝图三类公开模型分别初始化并刷新，三份目标分片各读取两次，六次方法指南与公开目录核对均通过，六次内部名称直查均被拒绝。242 次响应只涉及 81 份本机预期资源。主仓 `artifacts/appworks-implementation-takeover` 留存逐项回读的 `5f4fe3c84-release-dist.zip`（7687642 字节，SHA-256 `85b78f02b4bb2643cc4a2e69b1af747d981afd15971a1e0f200602c80babbf70`）及 `5f4fe3c84-acceptance-forms.zip`（SHA-256 `38704cc6f08f0108eb7a1309e9a59158550cbcaed4f34811141d0b2ab73b718c`）。未部署，无本批临时脚本或解包目录待清理。

<a id="appworks-shard-scope-1233"></a>

**2026-12-20 第一千二百三十三批（[03-02-04-02-03、04](plan-tree/03-02-04-02-design-adoption.md#验收标准)，I-03，工作包 20，1 批，本地已验）。** main 改前干净，三端同版 `fa7f6bcff4153a4da1955a3eeefeefce8ffbe9a2`，`pnpm run typecheck` 退出 0。第 645 批已验证私有别名可达外部定义，第 1232 批验证两次内部查询被拒，未覆盖同分片的已登记模型先打开。第 1232 批构建包中，先查 DictionarySchema 或 ContentCandidateFactBinding 后，原先按名称找不到的 DictionaryField 或 ComputedTable 可被直接查询。互换两个模型的装载次序，Input 指向先读文件。公开清单仍有效，受影响的是已加载目录与引用的解析。限于 spark-ai 清单和分片装载、指南、运行时参数及直接消费者测试，按同文件声明确定局部引用，按正式索引确定对外查询，保持清单协议、已登记来源和合法跨文件引用。以冷启动、已装载、刷新、同名反序和并发、参数校验及构建消费为出口。

- **改前复现**　[分片用例](../packages/spark-ai/src/tests/class-model/read-dts-class-model-bundle-json.projection-and-shards.test.ts#L280)中，FirstApi 的可达目录含内部 Props。[真实声明编译用例](../tests/scripts/class-model/type-reference-identity.test.ts#L233)里两个文件各有 Input，一个按 ticket 字符串校验，另一个按 tenant 数字校验。先装载的声明决定了两个方法接受的参数，正序、反序、并发三项均失败。继续核同名公开类时，本地值 Worker 还被挂上外部 Worker.run。五个反例均先失败再通过。
- **修复**　[公开目录](../packages/spark-ai/src/class-model/class-model/bundle/dts-class-model-bundle-loader.ts#L136)只登记清单指定分片的公开符号。[声明引用](../packages/spark-ai/src/class-model/class-model/declaration/dts-model-links.ts)通过原对象关联分片，装载和知识查询共用同一套遍历，沿局部别名继续查找外部声明。[参数校验](../packages/spark-ai/src/class-model/class-model/schema/class-model-runtime-schema.ts)在原分片作用域内解析递归定义。[脚本接口](../packages/spark-ai/src/class-model/class-model/dts-surface-to-runtime-api.ts)按来源区分显式导入的类和同名内部值。缓存清空、独立重读和跨文件引用均有用例。
- **实际产物**　执行 `pnpm run generate:lowcode-contracts`、`pnpm run generate:class-model-surface`、指南 Schema 及语义缺口检查。1,893 份分片、3,657 个文件内声明，13,390 个属性和 4,451 个方法无空说明，语义缺口 0。对照上版 `cdbca64eb`，公开索引、240 个组件索引和 2,568 份公开模型定义一致。新增一份内部声明。生成目录与构建目录逐片一致，清单 SHA-256 `1b46a957c29ea2782ca02b61f845de72bacf8b7536535195a811e791dc16ee2d`。
- **整目录回读**　以公共包构建入口反序读取全部分片。公开目录 2,568 项与清单指定文件的声明对象逐项相同，840 个仅在文件内声明的名称均拒绝直接查询，1,894 次读取含清单，无重复。以 ProjectWorkspace 读七个方法指南并装配脚本运行时，实际读取 57 个不同文件，255 个可达模型和 39 个脚本登记对象均有公开来源。
- **回归与纠正**　定向六文件 208 项通过，覆盖工作流和页面设计。首次 `pnpm run verify:dist` 在根类型检查退出 2，新用例两处误读实现字段 className，改用合同字段 kind。定向 ESLint 及 `pnpm run verify:cross-layer` 包内 15 项、宿主 19 项通过。八个包类型检查通过。定版 `pnpm run verify:dist` 含 verify 全部门禁及 ClassModel 五文件 66 项，`pnpm run build` 通过。按 test:all 范围执行 `pnpm run test:packages:run --maxWorkers=2 --silent=true` 七包 186 文件 3,364 项和 `pnpm run test:run --maxWorkers=4 --silent=true` 根 910 文件 19,970 项，均退出 0，范围重叠不累加。保留原有两项模型提示、94 项页面待审及构建导入提示。
- **接续**　沿用第 1217 批八项交付反查，按依赖和文件名数字段核对本次受影响的包、宿主、指南和页面消费。93 个计划文件、263 个末级项、19 个包项目的 87 项建设内容和 5 项组合宿主归属不变。同步四个节点文件的 16 处定位。工作包 20 本次本地缺口关闭。部署方仍需提供同一部署的版本、入口及应用映射，企业方需提供有有效默认应用的普通成员样本，两家企业需各自提供获准的工单身份、同笔业务键与操作范围。按[原收件与恢复步骤](formal-acceptance-recovery.md#三项材料独立核对)独立接续。本批无正式数据读写，未认定业务验收。
- **版本交接**　产品提交 `9c2a1a4682ad1d307f72b2fb4ea9551cd326bb85` 已通过 git ls-remote 独立回读 origin/main、gitlab/1031、github/master，三端同版。[构建指纹](#appworks-build-digests)已登记，入口、整包 2329 项、39 处入口引用及四项反例通过。前版提交被拒绝，材料工具 9/9，三种空表各退出 2。Edge 159 在本机运行构建包的知识 Worker，26 项既有说明或签名命中。首次装载和刷新前后分别按正序、反序打开四个公开模型，DictionaryField、ComputedTable、ResolvedPolicy、Input 在四个检查点的 16 次查询均被拒绝，未请求外部站点。另核两条节点树回调，32 次响应均为本机预期资源。主仓 `artifacts/appworks-implementation-takeover` 留存逐项回读的 `9c2a1a468-release-dist.zip`（7686362 字节，SHA-256 `e514127f646ff90dc1337a402ba1dd421936bfa83718cced1f8a13e2f0fde9e9`）及 `9c2a1a468-acceptance-forms.zip`（SHA-256 `65c1c189f41f3e671996b47635d9c6fce1e9c11d49595a9233c7689e4dae3031`）。未部署，无本批临时脚本或解包目录待清理。

<a id="appworks-member-meaning-1232"></a>

**2026-12-20 第一千二百三十二批（[03-02-04-02-01～04](plan-tree/03-02-04-02-design-adoption.md#验收标准)，I-03，工作包 20，1 批）。** 主仓 main 改前干净，三端同版 `65b281b5123ff290198b228b42bf37ebdb069dc6`，改前 `pnpm run typecheck` 退出 0。第 1226 批已补 8,778 条空说明，第 1228 批已核 202 条模型名复述。本次由 getChildNodes 指南“读取 Child Nodes”追到同类遗漏。按原声明核对现有使用方式、输入与结果，覆盖七包及宿主。保留第 1217 批工作包矩阵及分母。

- **成员 600 条**　[生成器](../packages/spark-ai/src/class-model/class-model/bundle/build-dts-class-model-bundle.ts#L572)改前无法指出仅有名称的构造、取值、调用和改名前的字段说明。[原用例](../packages/spark-ai/src/tests/class-model/read-dts-class-model-bundle-json.bundle-loader-and-reflection.test.ts#L673)先复现，再覆盖回调、枚举以及有实际约束的短文。初筛 576 条，回到枚举声明补入 24 条。改前正式生成报告命中 440 条属性、128 条方法、32 条构造说明，报告 SHA-256 `1a73867862cc9f89db8b85d67fc18f532caf62e7a02499d9326dbebe1bb6d8ae`。按 109 份源码修 596 处，另 4 条沿 FieldPermissionProps 和 RequestConfig 的原声明更新。逐项核对来源、模型、成员和公开性，600 条全部匹配。
- **模型 273 条**　知识刷新请求原文误写成服务配置，补入“调用配置”等原规则未识别的模板。先定位 258 条，加上有 @property 标签但正文仍复述名称的 3 条，正式报告命中 261 条。再核到组件属性、缓存构造参数和 Logger API 三处标签。新增模块用例使原首个模型缺说明的检查失败。[读取器](../packages/spark-ai/src/class-model/class-model/declaration/dts-jsdoc-reader.ts#L9)在语法节点和前导注释两条路径分离 @module，恢复缺失判定。正式生成另报 9 处误用文件头，含数据包中拆行的 2 处和宿主 7 处，已按类型的实际用途补齐。
- **模块 54 条**　48 份组件模块说明只给出路径和符号，其中 22 份仍写迁移前目录。重写职责、边界和使用场景，修正 AI 与数据包另 6 处旧路径提示。保留模块标识。最后一轮修复前，生成器对 48 条模块模板、3 条模型标签和 9 处缺失逐条报出，报告 SHA-256 `5f200bd4bd295ef74044ad6a5bb19d9a43bf67369206a11e32caedefac955152`。6 处路径另由声明与清单对照核实。
- **差异核对**　与上批 `6f7f7b266` 交付包比较，54 个模块、273 个模型和 600 个成员的目标说明已更新，另 1 条说明解释报告字段。公开模型及成员改动 730 条，内部 144 条。3,557 个 Schema 定义中，仅 DtsClassModelSemanticGap.reason 增加 `weak-member-jsdoc`。公开索引、组件索引、业务成员签名及模块身份未变。未调整原门禁，属性与方法的诊断仍随报告提供。重新生成服务合同与 ClassModel，1,892 个分片、3,656 个文件内模型、2,568 个公开索引、240 个组件，13,390 个属性及 4,451 个方法无空说明，模型未再误用模块头，已识别的语义缺口为 0。生成物未入库。
- **回归与纠正**　首轮根项目 19,965/19,966，唯一失败为[页面设计工具链](../tests/app/services/page-design-ai-runner.test.ts#L625)超过 60 秒。原配置单文件 84/84，目标用例 32.722 秒。对已构建的包用同版清单、ProjectWorkspace 根模型复现，首次后仍对每段类型文本重复枚举全索引和构造正则。[加载器](../packages/spark-ai/src/class-model/class-model/bundle/dts-class-model-bundle-loader.ts#L162)在同次可达遍历内复用原顺序的名称列表，[公共匹配方法](../packages/spark-ai/src/class-model/declaration-model-shared.ts#L37)先排除不含原名的文本，保留完整单词判定。对照上版 2,592 组名称和边界，结果一致。Node 24 单次本机对照，7 次方法指南与运行时 API 装配合计约 26.14 秒降至 1.20 秒。两次均涉及 57 个不同文件，指南、按对象引用编号的运行时结果及按首次访问排序的请求计数合并摘要均为 `fa4e881844e888465343fa4c7ebb585bde2b085b8ff0084ae1c283cbc0ca13a8`。未提高超时阈值。
- **定版验收**　重新生成后 `pnpm run verify:cross-layer` 两组通过，声明装载 24 项，页面设计工作台 84 项，工作流设计器 56 项。8 个工作区项目类型检查通过。按 test:all 范围分别执行 `pnpm run test:packages:run --maxWorkers=2 --silent=true` 七包 186 文件 3,364 项和 `pnpm run test:run --maxWorkers=4 --silent=true` 根 910 文件 19,966 项，均退出 0，重叠范围不相加。`pnpm run verify:dist` 含 verify 全部门禁及 ClassModel 5 文件 66 项，`pnpm run build` 通过。保留两项模型工厂提示、94 项页面待审及构建导入提示。生成与构建清单和全部分片逐字节一致，清单 SHA-256 `bc8bdc6d870cd301213265aad610a8a15b1e1a1036ed5dad2473d48acf3b4421`。Edge 从本机构建目录加载知识 Worker，730 处公开变更可读，2 个内部模型拒绝访问。
- **接续**　沿用第 1217 批八项交付反查，对受影响的公共声明、生成配置、浏览器查询、脚本执行、页面候选与回归证据重新核对。19 个包项目的 87 项建设内容和 5 项组合宿主归属不变。修正 10 处源码定位。I-03 本次本地问题已消除。正式部署由发布方提供同部署版本、入口和应用映射，企业方提供有效默认应用普通成员，工单双方提供独立获准身份、同笔业务键及可核对的操作范围。按[原收件与恢复步骤](formal-acceptance-recovery.md#三项材料独立核对)分别恢复，未写实服，未认定正式采用。
- **版本交接**　产品提交 `cdbca64eb7a00ebfa9d08be314ae54e893437b0b` 已通过 git ls-remote 独立回读 origin/main、gitlab/1031、github/master，三端同版。[构建指纹](#appworks-build-digests)已登记，入口、整包 2328 项、39 处入口引用及四项反例通过。前版提交被拒绝，材料工具 9/9，三种空表各退出 2。Edge 159 在本机运行构建包的知识 Worker，730 条公开变更及 26 项既有说明或签名命中，两个内部模型拒绝，未请求外部站点。按上版与本次整包逐项比较，浏览器还核对两个节点树回调，212 次请求均为本机预期资源。主仓 `artifacts/appworks-implementation-takeover` 留存逐项回读的 `cdbca64eb-release-dist.zip`（7684778 字节，SHA-256 `ac211c58ca0c7bc0780f1a5a69be96685b20800e3818745ed0fb64d16b3b87bb`）及 `cdbca64eb-acceptance-forms.zip`（SHA-256 `4098c026b32dd651f8bb95ae90cb7922978ad2e41137a66b34ba3e5fe20016b6`）。未部署，无本批临时脚本或解包目录待清理。

<a id="appworks-results-1231"></a>

**2026-12-20 第一千二百三十一批（[03-02-03-02-11](plan-tree/03-02-03-02-ai-candidates.md#验收标准)，I-03，工作包 20，1 批，本地验收）。** 主仓 main 改前干净，三端同版 432ee95b58e3f83c3513ee17ceb757b0ead2143b，改前 `pnpm run typecheck` 退出 0。继承第 1229 批回调和第 1230 批输入验证，重开同一工具结果交给脚本的步骤。正式分片配本地工作区、蓝图、数据集，缺页和缺视图的六条读取均误得对象，蓝图子节点、扁平行及表视图列表丢失数组形态。限 spark-ai 结果处理、对应测试和页面设计工作流验证。按实际返回保留缺失、数据和集合，模型成员继续按声明执行。以脚本分支与原生一致、错误调用不进实例、原候选仍待审及跨层和定版合验为出口。不改变授权、原生模型和持久化。

- **来源与复现**　承接 [P08 工具调度和 P11 候选审查](../docs/architecture/appworks-project-planning/platform-capability-projects.md#p08)，按平铺计划文件名编号复核 19 个包项目的 87 项与 217 个源码位置，另核组合宿主 5 项。工作区和蓝图的 5 种缺页访问原生返回 null，数据集缺少命名视图返回 undefined。修前脚本直接读取和等待后均拿到对象。实际子节点和视图列表无法遍历，表和视图的键名列表均为空。修前两组内核测试和页面设计测试均失败，规则和脚本候选从预期 2 份变为 0 份。扩展键值集合时也先复现了空键与子项调用失败。
- **结果处理**　[脚本上下文](../packages/spark-ai/src/agent/native-runtime/native-script-context.ts)按实际返回区分空值、普通数据、模型与数组。按原生属性读取保留未定义，异步普通字段和指定结果路径的同级字段不再套用父模型。当前分片在 Schema 标题保存 Record 声明，仅当字符串键和子模型名完全匹配时逐键装配。数组与字典使用独立容器，成员动作仍按声明校验。授权、审批和保存路径不变。
- **交接核对**　正式分片配本地 ProjectWorkspace、ProjectBlueprint、DataSet 实例，6 种空值均与原生一致。空蓝图的直接子项和扁平列表均为空数组。Orders、default 和 detail 键名与顺序一致，脚本删除副本中的 detail 不改原视图。[脚本执行](../packages/spark-ai/src/tests/script-runtime/ai-api-script-context.test.ts)另核异步字符串、false、0 和嵌套结果。列表和字典传错参数均拒绝，实例只收到两次有效读取。正式页面设计工作流定义配模拟工具轮次，查空后核对真实节点和已打开页面相符，规则和脚本两份候选保留待审，原文件未写入。
- **验收**　[声明映射](../packages/spark-ai/src/tests/class-model/dts-surface-to-runtime-api.test.ts)及脚本执行 30/30。类型检查发现内部字段 className 未在公共类型中声明，改用 kind。包类型和变更文件 ESLint 复验通过。`pnpm run verify:cross-layer` 的声明映射 10/10、[页面工作台](../tests/app/services/page-design-ai-runner.test.ts) 84/84。七包 186 文件 3,364 项通过。定版 `pnpm run test:run --maxWorkers=4 --silent=true` 根项目 910 文件 19,966 项通过。按 test:all 的两个范围分开统计，重叠部分不累加。
- **构建**　重新生成服务合同及 ClassModel，生成产物未入库。1,892 个分片、3,656 个文件内模型、2,568 个公开索引、240 个组件，13,390 个属性、4,451 个方法无空说明。现行语义报告缺口 0，尚未识别重复成员名的模板说明。`pnpm run verify:dist` 覆盖类型、lint、规则和 ClassModel 5 文件 66 项，`pnpm run build` 均退出 0。生成与构建的清单和全部分片逐字节一致，清单 SHA-256 `c5fc154d95a0e7657b68ee0c51ec6e4a78a1cfe032633972a5984af9f0f512c9`。保留两项模型工厂提示、94 项页面待审及导入提示。校正 10 处计划链接。
- **接续**　I-03 本次工具返回问题已消除。查阅 getChildNodes 指南时发现仅写“读取 Child Nodes”。按名称和原声明核出 576 条需要补充的说明，其中属性 416、方法 128、构造函数 32，含 4 条派生说明。归入原工作包 20 的 [03-02-04-02](plan-tree/03-02-04-02-design-adoption.md#验收标准)，作为一项独立增量。部署、企业默认应用和双企业工单仍沿原责任方补验，未操作正式服务。
- **版本交接**　产品提交 `6f7f7b2661b1e658545db0285c73b26952c2bbb4` 已通过 git ls-remote 独立回读 origin/main、gitlab/1031、github/master，三端同版。[构建指纹](#appworks-build-digests)已登记，入口、整包 2328 项、39 处入口引用及四项反例通过。前版提交被拒绝，材料工具 9/9，三种空表各退出 2。Edge 159 在本机运行构建包的知识 Worker，26 个成员说明或签名命中，两个内部模型拒绝，未请求外部站点。两个回调入口均可定位 SparkNodeTree.replaceRoot。新增空目标、节点集合、表与视图等 8 个成员的说明或签名核对，22 个本机响应逐一匹配。主仓 `artifacts/appworks-implementation-takeover` 留存逐项回读的 `6f7f7b266-release-dist.zip`（7663329 字节，SHA-256 `2989c652b6db6728e18e916ad5f5e71b46b295a607e75d6b1057682d8b89f908`）及 `6f7f7b266-acceptance-forms.zip`（SHA-256 `5fc722fea6aee8057745b295b321808457d6c4a675fab3ac0c45abc11fa857a3`）。未部署，无本批临时脚本或解包目录待清理。

<a id="appworks-arguments-1230"></a>

**2026-12-20 第一千二百三十批（[03-02-03-02-11](plan-tree/03-02-03-02-ai-candidates.md#验收标准)，I-03，工作包 20，1 批，本地验收）。** 主仓 main 改前干净，三端同版 aca584bd78e8ee5abef1296457a17bb199b864fc，改前 `pnpm run typecheck` 退出 0。第 789 批已核工具审批输入，第 1227 批核 JSON 有效值，第 1229 批核节点树回调。本次只重开从脚本实参到原生调用的交接。正式 ProjectBlueprint 的 readPageFileText 单传文件名，原生可读，脚本误报文件名缺失。额外位置参数会被截断。按正式 PageTool 元数据配记录方法，同一 text 属性先校验为字符串，执行却收到数字。限 spark-json-document、spark-ai、原页面设计消费与测试，不改宿主授权、审批或保存。按原声明保留省略、具名、对象和剩余实参，校验并派发同一份快照。以真实目录及工作流接收正确候选、错误实参零调用、跨层和定版合验为出口。

- **对照范围**　沿用 93 份平铺计划及 263 个末级项，按数字段复核 19 个包项目的 87 项、217 个源码定位，再对照组合宿主 5 项。按公开索引的原文件和模型名，排除同名多签名及名称带 static 前缀的方法。改前筛得 3,725 个方法，其中 260 个多参方法在首参之后的参数都可省略，9 个有剩余参数，4 个采用对象解构。这是声明覆盖范围，不能据此推定全部都已开放给脚本或发生过故障。
- **根因**　脚本把单个位置实参按具名参数处理，缺参又可被重新包装成空对象。多余位置被截断，解构对象拆成了多个实参，剩余参数的数组没有按声明还原。校验器已核快照，执行器却重读源对象，异步子对象就绪后才读取传入内容。修前五组新增或扩展测试失败，其中四组覆盖实际行为，一组是新增快照接口的先行测试。异步样本发起时行值为 1，等待中原数组改为 9，方法收到了 9。
- **修复**　[参数校验器](../packages/spark-json-document/src/schema/schema-validator.ts)交付校验过的快照，原诊断接口形状保持不变。[声明投影](../packages/spark-ai/src/class-model/class-model/dts-surface-to-runtime-api.ts)保留解构与剩余参数的调用约定。[脚本分派](../packages/spark-ai/src/agent/native-runtime/native-script-context.ts)在等待子对象前完成一次实参整理和校验。只向方法交付快照，声明的回调仍单独传递。省略、显式空对象、原生对象和具名实参分别核对，拒绝未声明位置和错误成员。未改变宿主的任务、工具、场景与文件操作授权。
- **实测**　原分片对照中，按文件名读取当前页、指定页与具名方式得到同一原稿，额外位置的读写均先拒绝。动态文本由两次读取降为一次。实际 DataSet 读取 Orders 的 default、detail 各自命中。正式 DataView 与 LoggerApi 元数据加记录方法验证 defer 为 false、五个剩余参数保序。正式页面设计工作流定义配模拟工具轮次，按当前页原稿生成规则及脚本候选，接到第一次读取并通过校验的正文，原文件未提交。
- **验收**　五文件定向 128/128。两组 `pnpm run verify:cross-layer` 退出 0。[JSON 校验](../packages/spark-json-document/src/tests/json-schema-validator.test.ts) 11/11、[脚本执行](../packages/spark-ai/src/tests/script-runtime/ai-api-script-context.test.ts) 19/19、[声明映射](../packages/spark-ai/src/tests/class-model/dts-surface-to-runtime-api.test.ts) 9/9、[工作台](../tests/app/services/page-design-ai-runner.test.ts) 84/84。修正索引访问和 lint 后两包类型检查及改动文件 ESLint 通过。七包 186 文件 3,362 项通过。定版 `pnpm run test:run --maxWorkers=4 --silent=true` 根 910 文件 19,964 项全通过。按 test:all 的两个测试范围分开计数。
- **构建**　重新生成服务合同及 ClassModel，生成结果未入库。1,892 个分片、3,656 个文件内模型、2,568 个公开索引、240 个组件，13,390 个属性、4,451 个方法无空说明，报告缺口 0，公开索引原文件校验通过。定版 `pnpm run verify:dist` 含类型、lint、规则与 ClassModel 5 文件 66 项，`pnpm run build` 均退出 0。清单 SHA-256 `ec24f254eecde3783a955cdd04072322ac26c97e10fac47882fe512c6002c513`，全部分片逐字节一致。保留两项模型工厂提示、94 项页面待审和构建导入提示。同步 18 个受影响计划链接。
- **接续**　I-03 此组 1 项可复现工作令本地已验，组内待实施 0 项。沿用工作包矩阵及八项交付口径。项目正式采纳和使用仍需原候选版本及下游记录，发布、默认应用和工单各沿原责任方补验。没有部署或实际业务写入。
- **版本交接**　产品提交 `09e92d85f715499d779763c775a8600711ca51ed` 已通过 git ls-remote 独立回读 origin/main、gitlab/1031、github/master，三端同版。[构建指纹](#appworks-build-digests)已登记，入口、整包 2328 项、39 处入口引用及四项反例通过。前版提交被拒绝，材料工具 9/9，三种空表各退出 2。Edge 159 在本机运行构建包的知识 Worker，18 个成员说明命中，两个内部模型拒绝，未请求外部站点。两个回调入口均可继续定位到 SparkNodeTree.replaceRoot。新增参数快照、解构和剩余参数说明以及四个使用方签名已核，共 20 个本机响应。主仓 `artifacts/appworks-implementation-takeover` 留存逐项回读的 `09e92d85f-release-dist.zip`（7663278 字节，SHA-256 `a7f6c77b7fec1350eaa11b61d6de9e167b262679c9696c894c5c8285b84006de`）及 `09e92d85f-acceptance-forms.zip`（SHA-256 `8f70584c8ed7f6efc697dc5b4ec1a6d43aa39171921511474f2296eb9108e7d3`）。未部署，无本批临时脚本或解包目录待清理。

<a id="appworks-callback-1229"></a>

**2026-12-20 第一千二百二十九批（[03-02-04-02-01](plan-tree/03-02-04-02-design-adoption.md#验收标准)，工作包 20，1 批，本地验收）。** 主仓 main 改前干净，三端同版 4a37642c21588bc67938a5535f0c7e7e59fd2529，改前 `pnpm run typecheck` 退出 0。第 1227 批验证了手工声明 `run: true` 的脚本回调，第 1228 批验证了目录说明。新证据为正式分片下 PageTool、ProjectBlueprint 的 editNodeTree 各以直接函数和 { run } 调用均报 SCHEMA_VALIDATION_FAILED，4 次请求均未进入编辑方法。仅重新核验 I-03 动作参数与候选交接。限 spark-ai 元数据投影、脚本分派及实际页面设计消费验证。保留声明、指南、普通 JSON 约束、宿主操作域及人工采纳边界。以两种回调写法可产生正确候选、普通同名参数按声明传递、无效调用不修改原稿、包内与宿主合验及构建回归为出口。

- **同一回调的指南续查**　核对已生成的 1,892 个分片和对应公共包导入，定位到 PageTool、ProjectBlueprint 两份声明里 5 个结构化引用指向本地别名 `SparkNodeTreeModel`。指南所示名称无法在公开目录查到，正式导出 `SparkNodeTree` 已有 `replaceRoot`。本工作令一并覆盖 spark-project-model 的两处类型导入和引用，保留原运行类及导出边界。要求由回调形参能继续查到编辑指南，不增加同义模型或改写生成目录。
- **同一回调的写回条件**　接续 [03-02-04-02-05](plan-tree/03-02-04-02-design-adoption.md#03-02-04-02-05) 和原候选归属验证。真实 DataSet、文件适配夹具显示，回调等待期间同视图同值刷新，或撤销人工稿后重写相同文本，均导致原来源失效，但迟到节点仍进入新编辑行。稳定来源正常。纳入 PageTool 在回调前后复核原正式查询和原编辑稿，原查询不再有效、草稿被替换或未确认时不得交付迟到节点。原工作区切换与取消检查保留，不扩大保存范围。
- **实现与反例**　[运行时投影](../packages/spark-ai/src/class-model/class-model/dts-surface-to-runtime-api.ts)按单个必需 run 参数的结构化函数签名设置回调标记。[脚本分派](../packages/spark-ai/src/agent/native-runtime/native-script-context.ts)检查自有函数及其他实参，普通同名数据按原 schema 传入。保留显式注册的回调形态。包内生成样本与真实页面设计工作流在修前均失败，后者工具已结束但没有候选文件。初版把显式回调的附加字段和可选声明当成单参，定向测试 2 项失败。恢复原注册合同，保留新旧断言，4 文件 121 项均通过。
- **实际消费**　按清单加载两个模型，直接函数与 { run } 均恰好执行 1 次。两份声明直接使用 SparkNodeTree，5 处别名引用归零。按回调签名查 replaceRoot 从两次查无模型变为两次命中。[页面工具](../packages/spark-project-model/src/page/page-tool.ts)在回调前后复用 captureFileEditSource。沿正式工作流定义和模拟工具轮次，从 ProjectWorkspace 读取 PageTool，再读 editNodeTree 和 replaceRoot 指南。规则编辑行含工单文本节点，脚本候选正文匹配，两个文件原稿未提交。原查询同文刷新、撤稿后重写同值及重新绑定均阻断迟到修改。没有替换正式文件 owner 或新增保存通道。
- **跨层**　`pnpm run verify:cross-layer` 两组退出 0。[结构化动作](../packages/spark-ai/src/tests/class-model/dts-surface-to-runtime-api.test.ts) 8/8 与[页面设计](../tests/app/services/page-design-ai-runner.test.ts) 84/84，[项目运行时](../packages/spark-project-model/src/tests/page-runtime.test.ts) 131/131 与[工作台文件闭环](../tests/app/dev/dev-state-page-file-closed-loop.test.ts) 63/63。七包测试 186 文件 3,358 项通过。调整节点树声明和写回后，两个受影响包定版补验 spark-ai 366/366、spark-project-model 433/433，均有独立类型检查。
- **合验**　正式生成 ClassModel，1,892 个分片、3,655 个文件内模型、2,568 个公开模型、240 个组件。13,387 个属性、4,450 个方法说明均非空，固定模板及报告缺口 0，索引错连 0。定版 `pnpm run verify:dist` 含类型、lint、规则及 ClassModel 5 文件 66 项，`pnpm run build` 均退出 0。清单 SHA-256 `87e17e045092e1b077a040ea2e5593fc692040f1a881056c5d04aac0e040b906`，全部分片逐字节核对通过。保留 DataViewFilter、ScenarioViewConfig 工厂提示、94 项页面待审及动态导入提示。定版 `pnpm run test:run --maxWorkers=4 --silent=true` 910 文件 19,960 项全通过，退出 0。根与包内按 test:all 两段分别计算，不累加。
- **剩余范围**　按文件名数字段核对 93 个节点文件，19 个包项目 87 项、组合宿主 5 项。公共包 217 处定位涉及 104 份实现，同步本批影响的 9 处行号。沿用原 20 包矩阵与八项交付口径。I-03 本轮新证据对应 1 个独立工作令，本地已验 1 个，此组待处理 0 个。正式采纳、发布、个人入口和双企业隔离仍依赖原责任方补证，未写入正式数据。
- **版本交接**　产品提交 `ba7dfbdc0eed52fc4dc66ed41b312594e87ad43f` 已通过 git ls-remote 独立回读 origin/main、gitlab/1031、github/master，三端同版。[构建指纹](#appworks-build-digests)已登记，入口、整包 2328 项、39 处入口引用及四项反例通过。前版提交被拒绝，材料工具 9/9，三种空表各退出 2。Edge 159 在本机运行构建包的知识 Worker，11 个成员说明命中，两个内部模型拒绝，未请求外部站点。两个编辑入口均按回调形参找到 SparkNodeTree.replaceRoot，新增 runCallback 说明可读。共 16 个本机响应。主仓 `artifacts/appworks-implementation-takeover` 留存逐项回读的 `ba7dfbdc0-release-dist.zip`（7662305 字节，SHA-256 `52d31ef2892c11a0ec87bdf40eb12f75131c2510c4b7f2e33445cd7c92fbccba`）及 `ba7dfbdc0-acceptance-forms.zip`（SHA-256 `c4eba9be4cae7964fcfb1b59067c4a0ffb0cf32fdefe9d01be1d0f4bc7fa35a6`）。未部署，无本批临时脚本或解包目录待清理。

<a id="appworks-models-1228"></a>

**2026-12-20 第一千二百二十八批（[03-02-04-02-01～04](plan-tree/03-02-04-02-design-adoption.md#验收标准)，工作包 20，1 批，本地验收）。** 主仓 main 改前干净，三端同版 f8ce17e676316ec7794501987b522227f3770345，改前类型检查退出 0。承接第 1226 批成员及第 1227 批目录核查。限模型用途说明、生成缺口识别与实际消费验收。按原 100 份文件 202 个声明逐一核对，报告可区分模型说明缺失和只有名称，保留已有属性说明及公共索引边界。以定向、包内、跨层、全量和构建后指南核验为出口。

- **按原计划对照**　按平铺文件名数字段核对 93 个节点文件。19 个包项目的 87 项建设内容含 217 处源码引用，涉及 104 份现行实现。另有组合宿主 5 项。37 项验证复用、17 项补齐功能、25 项核定合同、8 项解除限制属于原计划分类，不能直接相加当作未完任务。优先核公共包的声明及实际使用，再核宿主与构建消费。
- **遗漏根因**　成员复核只证实成员存在且说明非空。原模型检查把拆开的类型名加“的语义模型”算作说明。以[生成反例](../packages/spark-ai/src/tests/class-model/read-dts-class-model-bundle-json.bundle-loader-and-reflection.test.ts)验证，修前 1 项失败。仅识别该固定模板，允许带具体用途的正文。报告新增 `weak-model-jsdoc`，与无注释分开，沿用原模型级检查。仅换生成器再读旧说明，正式报告从 0 找回 200 项，均定位到原始来源。其中 197 项只有该句，另 3 项附有效属性说明。还有两项内部动作类型不在生成目录。
- **实施**　按用途、输入输出、调用约束和取值语义逐条核对 100 份源码，补齐公共包 193 处和宿主 9 处。spark-utils 8、spark-json-document 11、spark-data 25、spark-component 53、spark-ai 74、spark-app 22。保留 `@property`、原成员和导出边界。另核 3 个沿用类说明的构造器，更新原因类型及生成诊断，未修改业务执行。
- **原件复读**　重新生成 ClassModel，指南结构和缺口核验通过。以源路径、模型名制表符分隔后排序，每条以 LF 结束，UTF-8 的 SHA-256 为 `2f3561a343e5510fb39423cb69a63f106e14eb6e1d51d4e6c3b4963790213694`，与原 200 条缺口完全一致。200/200 命中，现有报告全部类别 0 项。对照前一构建，1,892 个分片、3,655 个文件内模型及 2,568 个公开索引、240 个组件索引保持一致。13,386 个属性、4,450 个方法全部有说明。检查覆盖本批明确的模板及来源，不等同全仓所有说明均经人工审校。
- **合验**　七包类型检查及包内 186 文件 3,357 项通过。按 `pnpm run verify:cross-layer` 验生成与加载 24/24、引用身份 15/15。服务台账 611 端点、241 消费者未产生差异。同步一处计划行号。`pnpm run verify:dist` 和 `pnpm run build` 均退出 0，含 ClassModel 5 文件 66 项。保留 2 条模型工厂提示、94 项页面待审及构建导入提示。
- **实际消费**　清单 SHA-256 为 `da4fc107d34bcb0d926be525b3b97d99cd94b5da175e781e04312084c67b352e`，清单和全部分片与生成目录逐字节一致。Edge 159 从本机构建启动知识 Worker，原 200 个模型中直接公开的 178 个均按名读取并命中新说明，其余 22 个按原文件内声明核对。11 个成员指南通过，2 个内部模型拒绝。共读取 101 个 Worker、清单和分片响应，外部请求 0。
- **定版回归与接续**　固定生成目录单独执行 `pnpm run test:run --maxWorkers=4 --silent=true`，910 文件 19,956 项全通过，退出 0。第 1227 批接口切换时序断言本轮通过，原断言和超时未变。根与包内结果重叠，分别计数。已复查第 1217 批工作包矩阵，原成员缺口和本次固定模板均已处理，按实际消费差额及正式证据分别接续。未写入正式业务数据，仍按[三项材料独立核对](formal-acceptance-recovery.md#三项材料独立核对)分别验收。
- **版本交接**　产品提交 `a9858906290c1ae0d7de4eafeb149b743319a8d2` 已通过 git ls-remote 独立回读 origin/main、gitlab/1031、github/master，三端同版。[构建指纹](#appworks-build-digests)已登记，入口、整包 2328 项、39 处入口引用及四项反例通过。前版提交被拒绝，材料工具 9/9，三种空表各退出 2。Edge 159 在本机运行构建包的知识 Worker，11 个成员说明命中，两个内部模型拒绝，未请求外部站点。从压缩包再次读取 178 个公开模型指南，全部命中新说明。主仓 `artifacts/appworks-implementation-takeover` 留存逐项回读的 `a98589062-release-dist.zip`（7662064 字节，SHA-256 `eef7ab86110ccf1079a16586953a0135acfb0e5d7190896f0caf20e432a3c41c`）及 `a98589062-acceptance-forms.zip`（SHA-256 `e92c23a8e8e643adf7026e823f2baed56dc4ee062c5b58db88a7b22939ccdbc5`）。未部署，无本批临时脚本或解包目录待清理。

<a id="appworks-values-1227"></a>

**2026-12-20 第一千二百二十七批（[03-04-04-02-02、03](plan-tree/03-04-04-02-schema-validation.md#验收标准)，工作包 20 联动 04、05、11，1 批，本地实施，根回归一项隔离补验通过）。** 主仓 main 改前干净，三端同版 309cda89b2d1e44ccabd887f2c762d2aaadfc395，改前根类型检查退出 0。按公共包优先对照平铺计划树。实测 AI 参数与查询接受重名字段，页面输入发生数值舍入，严格转换改变数组位置，宽松 Schema 接受非有限数。限公共 JSON 包及其录入、工具、查询、配置与交付消费链，保留显式宽松转换和普通文本用途。错误输入须在采用或执行前被拒绝，合法输入原值不变。定向反例、消费者、公共包、全量及产物合验，实服三项沿原证据边界。

- **复核依据**　第 1225 批的公共解析器已有同对象重名和数值往返检查。按平铺文件编号和供给顺序，先核 03-04-03、04、05，再核 AI 录入、页面交付、标准组件及其宿主。原文进入后先由原生解析器覆盖或舍入，后段即使用了 Schema 也无法恢复原值。在 101 份生产文件中初筛 134 个原生解析调用，本批替换或删除其中 71 处。其他调用有缓存、内部复制、已经过同文校验的二次读取及独立专题，不能按总数推断缺陷。
- **改动与边界**　公共 JSON 值按原路径读取，宽松约束也报告非有限数、缺项、循环和不可表示值。严格转换拒绝丢项和键冲突，显式宽松转换保留用途。项目模型声明直接依赖，页面输入复用公共检查，删除重复扫描器。AI 候选在确认前拒绝，工具正规参数和文本恢复均不采用冲突值，同轮独立有效调用保留。查询、设计文件和发布清单在原文进入时核对，字段编辑保留错误草稿。未改变业务身份、接口、权限或发布条件。
- **本地复现**　改前定向 7 文件 10 项失败，修复后扩至 10 文件 594 项通过。追加设计文件保存和租户 Agent 映射反例，另发现原非有限值提示发生变化，恢复原提示。18 个文件 466 项通过。按同一设计行提交后，冲突回读保持未确认，再按原件核验成功，写入计数始终为 1。未覆盖真实业务请求。
- **公共合同**　六个受影响包分别通过类型检查。按 `pnpm run verify:cross-layer` 核 [JSON 值](../packages/spark-json-document/src/tests/json-input-integrity.test.ts) 2/2、[设计消费与回读](../tests/runtime/page/structured-config/design-clients.test.ts) 51/51，退出 0。新用例按场景输入归组，未提高大文件上限。按包清单同步项目模型的依赖图与主表，校正 34 份计划中的 178 处引用。重新生成服务台账，仅变动 5 个来源行号，611 个端点及 241 个消费者通过。
- **目录与构建**　`pnpm run generate:class-model-surface`、指南 Schema 检查、语义检查及 `pnpm run build` 退出 0。实际复读 1,892 个分片、3,655 个文件内模型，13,386 个属性与 4,450 个方法均有说明。2,568 个公开索引及 240 个组件索引逐项核对来源。构建中清单与全部分片和生成件一致，清单 SHA-256 为 `68f9356d4025ac1cf7ed0d780271f58fd75b17f9fbe9183e03433d2d4abdd40b`。模型缺口报告为 0，但全文核对另有 197 个模型的整段说明只重述名称，175 个在公开索引。另 3 个模型的首句同样空泛且附有属性说明，2 个内部声明未进入模型清单。按 03-02-04-02-01～04 的实际指南消费独立接续。
- **工程验收**　`pnpm run verify:dist` 退出 0，含包构建、根类型、lint、全部规则，ClassModel 5 文件 66 项，AI 生成规则 2,913 文件。保留 2 条工厂提示、94 项页面待审和构建导入提示。
- **回归与补验**　包内首次遇到 6 个原生脚本回调失败。Schema 接受 JSON 任意值仍不允许函数，原生脚本在明确声明 `run: true` 时分开检查回调与 JSON 参数，执行只收原函数，额外字段、非有限数和嵌套函数仍拦截。修复后的脚本及工具 23/23，AI 包重查类型通过。根首次执行时加载了修复前的脚本代码，回调含新增反例共 7 项失败，另有页面设计工具流程 1 项超时，19,948/19,956，退出 1。生成后固定清单，独立补验两文件 98/98。七包分段 186 文件 3,357 项通过，和根测试重叠。
- **定版根回归**　`pnpm run test:run --maxWorkers=5 --silent=true` 执行 910 文件 19,956 项，19,955 通过，退出 1。前述八项通过。唯一失败位于[切换接口时的引用回读](../tests/runtime/page/api-provider/api-pages.interface.test.ts#L732)，在触发读前等待标记未到。未改超时、断言或业务逻辑，单独重跑原文件 109/109 通过。已核原查询与当前行检查、接口切换后不写入旧样本、仅调用一次及无保存。全量与补验分别记录，不认定单次全绿。后续模型说明批再随定版跑全量。
- **正式范围**　未写实服、未部署。本地验证不替代逐应用部署、普通成员默认应用或双企业同键工单回读。沿用[各方取证与恢复条件](formal-acceptance-recovery.md#三项材料独立核对)。
- **版本交接**　产品提交 `351c5625c22e2282157d721da3f33cb019fe09a1` 已通过 git ls-remote 独立回读 origin/main、gitlab/1031、github/master，三端同版。[构建指纹](#appworks-build-digests)已登记，入口、整包 2328 项、39 处入口引用及四项反例通过。前版提交被拒绝，材料工具 9/9，三种空表各退出 2。Edge 159 在本机运行构建包的知识 Worker，11 个成员说明命中，两个内部模型拒绝，未请求外部站点。主仓 `artifacts/appworks-implementation-takeover` 留存逐项回读的 `351c5625c-release-dist.zip`（7653000 字节，SHA-256 `4a8ee40b679d40012056389254f1eb9dd52a119d1e9d15dfd1026db549216c24`）及 `351c5625c-acceptance-forms.zip`（SHA-256 `07f0fd7d6e39cce6193a12ba3a3c714c891c996a3828e8bac9367387de1fdc00`）。未部署，无本批临时脚本或解包目录待清理。

<a id="appworks-members-1226"></a>

**2026-12-19 至 20 日第一千二百二十六批（03-02-04-02-01～04，工作包 20，1 批，本地验收）。** 按用户明确排定的 [ClassModel 成员说明](plan-tree/03-02-04-02-design-adoption.md#验收标准)实施。改前主仓 main 干净，三端同版 8f213804f8da9835abff958f83ee4736d6e797b4，改前根类型检查退出 0。按平铺计划树的文件名数字段展开，先核公共包 2,691 项，再核宿主与服务合同 6,087 项。

- **判断与范围**　第 1225 批的语义门禁只对模块、模型与构造器作阻断判断。把门禁通过当成说明齐全，漏排了可在本地补齐的属性和方法。原报告来自 712 份源码的 1,798 个文件内声明，7,027 项有直接成员，1,751 项需沿别名、映射、继承或返回类型追溯。原清单按 sourceFile、className、kind、memberName 四列排序，列间制表符，每行含 LF，UTF-8 的 SHA-256 为 `1f707146786289a403a04df24fc564125888876b2f1ead20dde9a963d514d097`。
- **实现与反例**　先复现 Required 投影丢方法说明、同一属性的成对读写访问器无法继承说明。生成端优先采用成员自身说明，只追溯项目内唯一来源。成对读写须在同一声明体，跨声明同名、多重签名、库声明及重复标签均不任选。参数属性、有限键映射和编译后丢失成员注释的返回值由所属类型的 `@property` 明确说明。24 处内联参数的 98 条说明移至具名类型，并补核二次投影。回归覆盖[声明来源和歧义](../tests/scripts/class-model/type-reference-identity.test.ts)。未改门禁规则、业务接口或权限。
- **原成员复查**　执行 `pnpm run generate:class-model-surface`，指南结构及语义检查通过。用正式读取器逐份打开 1,892 个分片，覆盖 3,655 个文件内模型、13,386 个属性、4,450 个方法。按原四列匹配，属性 7,016/7,016、方法 1,762/1,762 均在且有说明，全部类别缺口 0。七包 spark-utils、spark-json-document、spark-data、spark-project-model、spark-component、spark-app、spark-ai 分别 23、17、1,383、528、161、159、420 项。服务合同 10 项，平台适配 2,789 项，服务 186 项，页面 3,083 项，布局与登记 19 项。逐条核对成员存在及说明非空，按领域抽核语义。
- **实际消费**　`pnpm run build` 退出 0。构建目录中清单及其引用的全部分片共 1,893 份与生成目录逐字节一致，清单 SHA-256 为 `2fd82c9b2ee9895d769deb06b39bf2fb30108dd69545031f5e12b0026f3a05e5`。本机 HTTP 读取构建目录，调用知识 Worker 的属性与方法指南，字段必填、企业默认应用写入条件、原查询行键等 11 个公开成员返回预期内容。两个内部模型不在公共索引，查询均被拒绝。
- **变更复核**　与改前主仓按 TypeScript 语法标记比对，696 份源码中仅 4 份 ClassModel 投影和读取文件有逻辑变化，其余 692 份未变更执行逻辑，Vue 模板与样式保持原样。重新生成服务台账，611 个端点、241 个消费者核验通过，差异限 55 个来源行号。同步 83 份计划树文档中的 1,223 个源码行号引用。
- **定向验收**　七包分别执行类型检查和包内测试，183 个文件 3,345 项通过。用 `pnpm run verify:cross-layer` 核文件投影与分片、声明身份两层，各 15/15。说明移位后 SmartBid 消费者 139 个文件 1,273 项通过。各项退出 0。
- **合并验收**　`pnpm run verify:dist` 退出 0，覆盖包构建、根类型、lint 及全部规则，含 ClassModel 5 文件 66 项、AI 代码生成规则 2,910 文件。保留 AI 模型 2 条警告、页面职责 94 项待审及构建导入提示。初次根测试与模型重新生成重叠，页面设计读取蓝图分片时报 ENOENT，19,937/19,938，退出 1。生成完成后该文件 81/81。说明位置和投影代码定版后固定清单，单独执行 `pnpm run test:run --maxWorkers=5 --silent=true`，907 个文件 19,938 项全通过，退出 0。根与包内用例不累加。
- **版本交接**　产品提交 `0de96a710d8a8bfad6d004ab0af3429ccad5d415` 已用 git ls-remote 逐一回读 origin/main、gitlab/1031、github/master，三端一致。按[构建指纹](#appworks-build-digests)核入口、整包和四项反例，2,328 个文件及 39 个 HTML 引用通过。错用前版提交退出 1。独立 Edge 159 在本机回环地址运行留存包里的知识 Worker，脚本、清单及分片共 12 个响应与构建原件一致，11 个成员说明命中，两个内部模型拒绝，无外部或业务请求。材料工具 9/9，三类空表各退出 2。
- **留存与接续**　主仓 `artifacts/appworks-implementation-takeover` 保留 `0de96a710-release-dist.zip`（7,651,828 字节，SHA-256 `8bb8d5bac72efef2f59be585cd04de4fd636049731a14b331a26dfb3ecd2da06`）与 `0de96a710-acceptance-forms.zip`（SHA-256 `dfb8c0dcf620181cde4dc40ffbe4036ea89d7757a239962295e14f60150c09a7`）。两包均逐件回读，仅存本地，未部署。已清理本批 17 份可重建过程文件，保留原始成员清单的复核方法和摘要。沿用第 1217 批反向审核，按文件编号核对 93 份节点、263 项末级交付与本次影响的包、消费、测试及取证，成员说明待补 0 项。按 20 包矩阵核对，当前无其他已定案且具备输入的独立本地工作令。
- **发布记录核对**　2026-12-20，产品 `0de96a710` 与验收记录 `2d4279633` 已分别交付。两处 GitHub 仓库对这两个提交均未返回推送工作流、检查运行或提交状态，发布列表为空。三端的标签及 gh-pages、deploy、prod、release 分支中，未找到指向这两个提交的引用。公开接口限流解除后，北京时间 01:27:17 和 01:27:18 分别查询 [APPWORKS 部署记录](https://api.github.com/repos/LMSpark/APPWORKS/deployments?per_page=100) 与 [spark-view-vue 部署记录](https://api.github.com/repos/LMSpark/spark-view-vue/deployments?per_page=100)，均返回 HTTP 200、空数组，无下一页。两仓库均无可用于验收的 GitHub 部署记录，其他渠道的实际部署状态未知。正式核对仍按发布方确认的站点、应用键映射和实际构建选择对应指纹。
- **正式范围**　本批未写入正式业务数据。部署记录及获准直链、有效默认应用的普通成员、双企业工单的独立授权与同键回读，仍按[三项材料独立核对](formal-acceptance-recovery.md#三项材料独立核对)由各责任方提供并分别验证。

<a id="appworks-keys-1225"></a>

**2026-12-19 第一千二百二十五批（03-04-04-02-02、03，工作包 01 主责，03、20 接收，1 批）。** 从 main 三端同版 bc592c9c584d4762dd59904dbc642f30e75da718 接续。按 I-01、I-04、I-05、I-06，先修 [P02 历史配置往返](plan-tree/03-04-04-02-schema-validation.md#验收标准)，由 [P03 字段编辑](plan-tree/03-04-05-02-data-execution.md#验收标准)、[企业默认应用](plan-tree/02-01-organization.md#验收标准)及[材料核对](plan-tree/01-01-05-02-platform-assembly.md#验收标准)接收。范围限原始文本、消费者回归及本地取证。冲突要可定位，原值不丢、不误入、不误认正式结果，修正后按原次恢复。

- **复现依据**　第 1193 批处理树还原，第 1224 批处理数值，两者未处理解析时重名覆盖。改前导入构建包，两个指向不同应用的同名键会自动取后值，嵌套策略有两个冲突的开关值，改默认项会丢掉第一个，回读还判为相同。第 1223 批核对命令把普通成员批准和 B 分派许可分别先否后是的两份材料均判为一致，退出 0。改前类型通过。新增 8 个产品反例及 1 组命令反例改前均失败。
- **实施结果**　同一对象内按解码后的键逐个比对，重名即拒绝，位置从原文本起算。不同对象的同名键、转义和字符串内容保留。企业登录退回目录并提示，清除冲突原值零编辑零写入，确认后重读出现冲突则仅核原次，原件修正后总计仍只保存一次。命令从公共入口读取文本，旧包拒绝核对并提示更新。三组材料中有重名时整份拒收且不回显原值，来源方保留原件并核对冲突，各组可分别送验。已经在上游变成对象的输入不能据此找回被覆盖字段。
- **定向复核**　修正数组类型、非空断言、类型收窄和测试字符串后，定向 ESLint、两个命令文件的 node --check、数据包及文档包类型检查均退出 0。两次 pnpm run verify:cross-layer 沿文档 35/35 → 数据 10/10 → 企业 97/97 验证，均退出 0。node --test tools/appworks-observations.test.mjs 为 9/9。编译包另验 140 组同级冲突和分属不同对象的合法输入。扫描 backend-api-contracts、config、public、src 和 packages 下已跟踪的 JSON，排除测试夹具、包清单及编译配置，172 份通过。
- **合并出口**　pnpm run generate:class-model-surface、pnpm run build、pnpm run verify:dist 均退出 0。后者含 verify 的类型、lint 和全部规则，含 ClassModel 5 文件 66 项。ClassModel 补验时按[本版构建指纹](#appworks-build-digests)对照生成与发布候选的清单，二者逐字节一致。实际报告经 `node scripts/verify-class-model-semantic-gaps.mjs` 验证退出 0，模块、模型和构造器缺口均为 0。另有 7,016 条属性和 1,762 条方法说明待补，合计 8,778 条，涉及 712 份源码，均能定位到清单，未命中本次修改的 parse.ts。保留 AI 模型 2 条警告、页面职责 94 项待审提示及 VueUse 注释、CodeMirror 导入提示。pnpm run test:run --maxWorkers=5 --silent=true 为 907 文件 19,937 项，pnpm run test:packages:run --maxWorkers=2 --silent=true 为七包 183 文件 3,345 项。均退出 0，按 test:all 两段执行，范围重叠。复核 2,328 个文件、39 个入口引用，1,892 份模型分片与生成目录逐件一致。隔离 Edge 159 在回环地址加载含本次修复的模块，50 个响应与构建原件相同，没有外部或业务访问。
- **反向核对**　沿用第 1217 批全仓对账及各层合验，按变更回查第 1216 批之后的产品入口。五级 93 个计划文件、356 个数字节点，263 个不同叶节点均有交付点，各点去重数量仍为 41、98、156、51、144、109、89、78。原八点到验收卡的引用均存在。核对受影响的主责、包、源码、配置、测试、实际消费与取证，修正原企业入口测试的定位行。正式签收仍按[八项交付](plan-tree/00-appworks-plan.md#八项交付的证据边界)逐项判断。
- **正式验收**　企业保存只使用 DataView 与测试服务。未部署、未改企业或工单，也未认领正式授权。仍由发布方核在服版本、站点和原应用映射，企业方提供已设置有效默认应用的获准普通成员冷登录，工单方核 A 创建的 X、B 需求及采用发布，两企业分别核正式授权和同键查询。各项按[三项材料独立核对](formal-acceptance-recovery.md#三项材料独立核对)接续。
- **交付后取证**　2026-12-19 对产品 `40462d542` 及记录 `db3c5637b` 查两处 GitHub 仓库，均无关联的 push 工作流或提交状态。三个远端的标签以及 gh-pages、release、deploy、prod 分支中，未找到指向本版的引用。此结果不能推断在服状态。自第 1223 批命令交付以来，主仓交接目录及可用的邮件、共享文件和消息检索未取得三项新增正式材料。第 1223～1225 批的同一组外部条件仍在，按原节点独立接续，不另开本地工作令。
- **版本交接**　产品提交 `40462d542fc47b1d05a27e2d31ce320543d8689b` 已经 git ls-remote 独立回读 origin/main、gitlab/1031、github/master，完整哈希一致。主仓 `artifacts/appworks-implementation-takeover` 留存 `40462d542-release-dist.zip`（7,396,147 字节，SHA-256 `71201b75803cc9b85075cce831f8fdcf0dbed3f3098149be21d749edcfadd430`）和 `40462d542-acceptance-forms.zip`（SHA-256 `427c2802688a0bb759638102a3ac57e09a4a3571ddf4ffdf7803ed37c67f061d`）。两包均逐件回读，三张空表各退出 2。按[构建指纹](#appworks-build-digests)对本版核入口、整包及自检均退出 0，错配前版退出 1。旧包保留取证，未上传或部署 ZIP。

<a id="appworks-member-1224"></a>

**2026-12-19 第一千二百二十四批（03-04-05-02-04、05，工作包 01 主责，03 接收，1 批）。** 主仓 main 从三端同一提交 `6cf605e1ccb7a666372a2f80fb617786a418c062` 接续。I-01、I-05 的 FR-03-02 使用 P02 → P03 的字段处理。[结构化数据](plan-tree/03-04-04-02-schema-validation.md#验收标准)及[数据空间](plan-tree/03-04-05-02-data-execution.md#验收标准)先修公共读写，[企业默认应用](plan-tree/02-01-organization.md#验收标准)验原配置、实际改项及独立回读。范围限这条链路及构建依赖，退出条件为错误不改草稿、不写库、不误认回读，修正后原键一次保存及受影响消费者合验。

- **新增事实**　第 1139 批已核其他配置被服务改写的情形，第 1222 批已核文档格式化。新复现在此二者之间。改默认项时同字段的 `1e400` 变 null 且被判相等，长整数尾数变化，嵌套缺项丢失，不存在的同名成员还可读到内置方法。修复后文本和原生写入共用 JSON 校验，先检查源值再合并，真实 null 和删除分开。等值指数、原键及其他合法成员保留。原生只读取所指成员，树按自身合同判断排序。按 P02、P03 依赖同步 manifest、锁文件、路径、构建顺序及架构图，未新增应用接口或服务授权。
- **复现与修正**　改前 `pnpm run typecheck` 退出 0。两轮反例各 5 项先失败。首版根回归 907 文件 19,928 项中 2 文件 5 项失败。3 项树排序错误类型被提前替换，另 2 项构建顺序仍按旧依赖。包级在数据包同 3 项失败后停止。恢复原生只读路径，保留整字段写入校验，构建顺序断言明确要求先有结构化数据包。树缓存、组件字段、草稿和构建顺序 4 文件 36/36。两次 `pnpm run verify:cross-layer` 分别核 json-document 的 json-document-roundtrip 29/29 → data 的 data-view-field-member 9/9，以及同 9 项 → enterprise-landing 95/95，均退出 0。两条链不累加。
- **定版合验**　改前根类型检查及改后 JSON、数据、项目模型包类型检查退出 0。已按工作区原版本离线更新依赖，仅增加数据包到 JSON 文档包的链接。正式执行 `pnpm run generate:class-model-surface`、`pnpm run build` 和 `pnpm run verify:dist`，均退出 0。后者含根 verify 的类型、lint 和全部规则，含 ClassModel 5 文件 66 项。AI 模型 2 条警告和页面职责 94 项待审提示保留。`pnpm run test:run --maxWorkers=5 --silent=true` 907 文件 19,928 项、`pnpm run test:packages:run --maxWorkers=2 --silent=true` 七包 183 文件 3,338 项均退出 0。按 test:all 两段执行，范围重叠。重验构建包实际导入，设定和清除成员保留其它值，5,054 组等值数字写法均通过。校验 2,328 个文件、39 个入口引用及 1,892 个模型分片，复核成员声明、DataView 和企业消费者。Edge 在回环地址挂载平台首页，49 个 HTML、JS、CSS 响应与构建一致，未访问业务接口。
- **证据边界**　企业原查询及保存使用 DataView 和服务夹具，原值错误时零编辑零提交，修正后按原企业仅写一次并按键回读。实际普通成员样本仍待企业方提供。正式站点与部署版本由发布方映射，X 及两企业适用授权由工单方和企业分别核实。按[三项核对](formal-acceptance-recovery.md#三项材料独立核对)分别恢复，未写真实配置、未办理工单或部署。旧构建 ZIP 与原文件逐件一致，作为历史对照保留。未扩大工作包分母。
- **版本交接**　产品提交 `c06fc6ced99d575693c3f3af955fc2af762cd024` 已推送，`git ls-remote` 独立回读 origin/main、gitlab/1031、github/master 三支完整哈希一致。[构建台账](#appworks-build-digests)及[取证示例](formal-acceptance-recovery.md#三项材料独立核对)已按此产品提交接续。主仓 `artifacts/appworks-implementation-takeover/` 留存 `c06fc6ced-release-dist.zip`（7,395,888 字节，SHA-256 `7833d191fd838fb237e1f41a1f6b2f2bd862fefd949a0b3995e512f7cc1a9122`）及 `c06fc6ced-acceptance-forms.zip`（SHA-256 `f17c0b99621772deea5a77d632e98a46d739a62bf3deb88283b9535066e10109`）。ZIP 内原件逐项回读。入口、整包和内存自检均退出 0，错配上一版退出 1。三张空白模板分别退出 2。交付包只在本地，未上传或切换生产版本。

<a id="appworks-observations-1223"></a>

**2026-12-19 第一千二百二十三批（01-01-05-02-05，工作包 01 主责，20 协作，1 批）。** 用户指定部署、默认应用和双企业工单三项接续。主仓 main 从三端同一提交 `928ece575ad0e8c5498c29065d2cf1de579acdca` 续做。按公共依赖先验已交付包及装配，再由 02-01-01、03-05-04-02 接收。范围限本地发布原件、核对工具、测试和现行记录。退出条件为逐字节复核、材料可分组独验、缺项及错配明确可辨。保留原工作包分母和外部验收状态。

- **静态交付**　产品提交 `518cc1448cd6be078b775880d9411666d1f4003d` 不变。[原指纹](#appworks-build-digests)复算 2,328 个文件、39 个入口引用及 1,892 个模型分片。`artifacts/appworks-implementation-takeover/` 下 `518cc1448-release-dist.zip` 解压逐件与 dist 相同，7,395,423 字节，ZIP SHA-256 为 `b28f738b9270c5a2ddd41f27c4e95efbca229e05ecf0c3b1e6ea4e21600f1b5d`。独立的 `518cc1448-acceptance-forms.zip` 含指南及三张空表，部署表只列 40 个路径，不含预期摘要和响应。三张分别回读均退出 2。两份本地交付物均未加入 Git。
- **部署实测边界**　仅本机回环地址提供 ZIP 原件，禁止外部及 API 请求。首次预演遇并发脚本连接失败，改用可保持连接的本机 HTTP 服务并扩大监听队列后，Edge 冷开夹具深链，51 个响应、无请求失败或页面异常。核入口、预载和动态资源共 49 项，另探测清单 1 项，共 50 项匹配。缺失脚本、样式及清单分片均返回 404。因未登录，文档终址仍为原深链，应用最终回到平台首页。旧判法误收，现按 `landed` 退出 1。仅在内存把最终路径改为同项目的正例退出 0。另一轮本机服务器将正确主脚本标为 HTML、清单回退入口原文，Edge 拒绝执行，页面未挂载，工具退出 1。
- **实现与验收**　[指南](formal-acceptance-recovery.md#三项材料独立核对)内联算法迁入[同一命令](../tools/verify-appworks-delivery.mjs)，由[分组检查](../tools/appworks-observations.mjs)消费核过的整包。旧段可由上列起点提交的 `notes/formal-acceptance-recovery.md` 回查，三端已核，迁移按文本换行处理。入口、整包、四项自检各退出 0，错版、未登记、短提交及多余参数各退出 1。改前 `pnpm run typecheck` 与本批 `pnpm run verify` 退出 0，AI 模型 2 条警告及页面职责提示保留。三文件 `node --check` 通过。先见身份扩展、路由落点、单方保留和独立启用用例失败，修正后 `node --test tools/appworks-observations.test.mjs` 8/8，覆盖部署 18、普通成员 19、工单 37 个变异输入。根 Vitest 不收集这些 mjs，产品及公共包未改，沿用下方定版回归，不重复计数。
- **正式部署待核**　两个正式 GitHub 仓的目标提交未取得可关联的工作流，公开部署查询受限，亦未取得自托管发布记录。检索可用资料未发现新签认，不能据此断定从未部署。发布方给出当前流量、部署与构建映射、原应用键及获准入口后，取同版实际响应、路由落点、个人菜单、首页及原直链首笔查询。平台应用初始委派仍由部署方逐应用独立回读。
- **默认应用待核**　沿用[第 1222 批](#appworks-common-1222)获准企业原行缺默认项的实服观察。企业方以已有有效默认项的获准普通成员独立冷登录，核同一人的企业配置、目录、实际目标和首笔查询。没有配置维护授权时不代设。配置并发写及未知原次另验。
- **双企业工单待核**　[第 1218 批](#appworks-smoke-1218)所见同名候选无本人目标，不能确定 X。工单方核 A 创建、B 需求修订、人工采纳及正式发布链。两企业各核使用关系、启用配置、组件和绑定、独立会话及本方同键 K，再比 A 只读与 B 本次行权和独立 Vue 入口。单方结果可保留。未代理授权、未改业务数据。跨源拒绝、一次分派、独立接单和 A 同键保持仍按原条件实验。

<a id="appworks-common-1222"></a>

**2026-12-19 第一千二百二十二批（03-04-04-02-02、03-04-04-02-03，工作包 11 主责，20 接收，1 批）。** 主仓 main，接续下方第 1221 批，按公共包优先合并验收。第 823、1193 批对树建模和导出仍有效。新增事实为直接格式化时非有限数字、数组空位被写成 null，编辑器清空数字时发出 0，传入不可用的原生文档时未能显示错误和恢复。

- **交付与复验**　[结构化数据包](plan-tree/03-04-04-02-schema-validation.md#验收标准)读取原值一次，序列化已校验的独立副本。首个无效位置保留原键与数组下标。标准树编辑器接收失败不回写、不展示旧树，不把另一份文本当作原文。合法文档重装后可切回文本。清空或无效数字不触发写回，显式零可写。原公共导出路径不变，不增设业务保存入口。
- **反例与通过范围**　改前文档 4 项、组件 2 项失败。改后 `pnpm run verify:cross-layer packages/spark-json-document/src/tests/json-document-roundtrip.test.ts packages/spark-component/src/tests/filter/json-tree-value-root.test.ts` 两层分别 24/24、13/13，退出 0。两个包的 typecheck 和涉及文件 ESLint 均退出 0。未验证特定生产文档和独立发布。

**两批共同出口。** 产品提交 `518cc1448cd6be078b775880d9411666d1f4003d` 已推送，分别以 `git ls-remote` 回读 `origin/main`、`gitlab/1031`、`github/master`，三个完整提交相同。已按[本版构建指纹](#appworks-build-digests)执行指南中的入口、整包与四项反例自检，均退出 0。错配上一版、未登记及短提交均退出 1。改前 `pnpm run typecheck` 退出 0。仅认证首版根项目 907 文件 19,899 项通过。恢复及包代码变更后，过渡构建的 `verify:dist` 因新增测试导入使两处消费者行号过期而退出 1。运行 `pnpm run generate:lowcode-contracts` 后只变更 9 处行号（含登录门面 7 处），611 端点和 241 引用复核通过。以下为定版，不能用过渡构建代替。

- `pnpm run generate:class-model-surface`、指南 Schema、语义核验、`pnpm run verify:class-model`（5 文件 66 项）、`pnpm run verify`、`pnpm run build`、`pnpm run verify:dist` 均退出 0。复核编辑器、目录与认证声明，生成目录和产物清单、1,892 份分片逐字节一致。入口 39 个引用齐全，整包 2,328 份。构建仍有既有体积与工具选项提示。
- `pnpm run test:run --maxWorkers=5 --silent=true` 907 文件 19,917 项。`pnpm run test:packages:run --maxWorkers=3 --silent=true` 183 文件 3,329 项。两条均退出 0。两套收集有重叠，不加总。计划树、文档及 `git diff HEAD --check` 另核。
- **实服只读**　隔离 Edge 使用本地定版和原同源代理，一次登录，人员企业字段和正式企业键一致。企业配置缺默认应用，目录 73 个不同键、73 张卡片，目录无应用头。原应用 61 个许可节点，48 个有目标且与蓝图逐键一致。数据空间管理首屏 10 行，刷新原地址后复用原登录，菜单应用键、10 个对象键及顺序相同，两次页面名称均与各自查询逐行一致。主动阻断消息推送和离线消息各两次，浏览器记四次请求失败。未做真实注册、业务写入、部署、撤销或跨企业代验。保留前版 `2271c0c97` 的 2,328 份唯一取证包，SHA-256 `1264a19053cba94a2e579a249813f7489ab32c8100fd46db09aa283249734ea4`。临时预览已退出，仅主仓，无新增工作树。

<a id="appworks-common-1221"></a>

**2026-12-19 第一千二百二十一批（03-04-03-02-03、03-04-03-03，工作包 01、03、09，1 批）。** 改前 main 与三个正式引用同为 `b2c1f5c30a04903fdc324ac32164c803e9ba89ff`。接续 [01-01-02 两项](plan-tree/01-01-02-identity-session.md#验收标准)，用户明确公共部分优先后，先按[基础类型与结果约定包](plan-tree/03-04-03-02-identity-results.md#验收标准)处理共同接收问题。第 619、620 批的分项对照未覆盖公共解包器。构造数字溢出的合法 JSON 文本，原实现传出非有限拒绝码，注册与逻辑视图都将其视作明确拒绝。

- **公共包**　状态码非有限时沿用协议错误 0，正常失败码与成功载荷照旧。改前包内 4 项、接收方 3 项失败。以 `packages/spark-utils/src/tests/http-client-base.test.ts` 分别配对 `tests/runtime/page/structured-config/design-clients.test.ts`、`src/platform-adapters/api/platform/resources/auth/tests/platform-auth-resource.test.ts` 运行 `pnpm run verify:cross-layer`，分别 11/11 与 48/48、11/11 与 23/23，均退出 0。逻辑视图按原键补读，内容相同仍不替代原请求终态。两类注册重复保存均不重发。数据包原查询与保存已核有限状态码，沿用原领域规则。
- **认证接收**　按文件名先对照 01-01-01 四项，原申请与条件审核合同待核。第 81、167 批未覆盖同页晚回与会话落盘前后，原第 71、72、727、735 批仍保留。两类注册晚回只保留原回执，不覆盖新会话或退出。空或否定结果保持待核。登录、存量和目录共用企业原键校验，人员归属缺省仍可使用正式企业，冲突时不清空后继应用。内存启动对照缺企业键或冲突时均停止恢复，旧记录按原启动流程失效。改前时序与回执 9 项、存量 5 项失败，修复后认证定向 7 文件 280 项通过，后增的溢出反例计入跨层。正式申请键、服务终态和有效默认应用成员仍待供证。

<a id="appworks-deployment-1220"></a>

**2026-12-19 第一千二百二十批（01-01-05-02-05，工作包 01 主责，20 协作，1 批）。** main 改前及本轮产品提交 `2271c0c9754aaa2d09d97ace4ef3ac1b3d2edc75`。首推两个 GitHub 连接中断，重读两支均保留上一版，按原目标正常补推。`git ls-remote` 独立回读 `origin/main`、`gitlab/1031`、`github/master` 三支完整提交相同。修复[交付运行记录](plan-tree/01-01-05-02-platform-assembly.md#验收标准)的本地构建核验入口。范围限现行指南、台账、计划及度量，退出条件为按完整产品提交选择可信构建，正确接受对应版本、拒绝缺件和错版。

- **已消除的断点**　照原命令读取报 `ItemNotFoundException`，即使给现行路径也只接受历史版。现在[核验命令](formal-acceptance-recovery.md#a-的留存对照与正式部署关联)读取本文件的[构建指纹](#appworks-build-digests)，不从待验目录推算期望值。清单按 SHA-256 核原字节。整包按相对路径小写分段排序，逐项累加原 POSIX 路径的 UTF-8、零字节、文件 SHA-256 二进制值，最后取 SHA-256。
- **实测**　从指南提取 PowerShell 原命令，现版三项、整包和自检均退出 0。按 Git 映射恢复旧版 1,833 份并与 418 份留存原件合并，上一版按压缩原件复核。三个版本整包及各四个内存反例均通过。两套历史副本各缺清单时均拒绝，已按原字节核对并移除全部临时副本。错版、未登记和短提交均退出 1，内存注入同提交多行、指纹不全和异常表头均拒绝。产品输入未变，复用[第 1219 批](#appworks-runtime-1219)全量及七包证据，计划树、文档和差异检查另验。
- **部署取证**　对历史候选站 `appworks.lingmacn.com` 匿名读取，`/apps/appworks` 与 `/dts-class-model/manifest.json` 均为 404。`/` 与 `/index.html` 为 200，均为 308 字节、指向公司首页的跳转文档，无主模块，SHA-256 `a42f6bd1597c7c33f2f6093d640f82abb3e21a615eb023c4f5d818052d8710cd`。未向该站发送登录资料。两个 GitHub 仓库对本轮产品提交均返回 0 条可见 push 工作流和 0 条提交状态。以上无法判定现网部署位置或是否已发布。
- **恢复顺序**　发布方提供生效站点、在服构建与产品提交对应、原应用映射及获准入口，先核 SPA 直链与各真实静态响应，再按同版同项目核本人菜单、场景和首笔查询。企业方独立提供已配置有效默认应用的普通成员，按企业配置、可见目录、首页和实际查询顺序核对。工单方和两企业提供正式应用、同次需求修订、采用与发布版本、双方启用和本人许可，按同键已授权样本分别核重开及隔离。正式写入仍按授权和原回执接续。[其余阶段及责任方](#appworks-formal-acceptance-resume)不变。

<a id="appworks-runtime-1219"></a>

**2026-12-19 第一千二百一十九批（04-01-03-02-01，工作包 01、20，1 批）。** main 改前 `73d510d190ba9dcb82fde3eb600305ec08722c8a`，三个正式引用一致。按新增清理与深入排障要求，沿[页面运行实例](plan-tree/04-01-03-02-page-runtime.md#验收标准)核第 1030 批和 WO-07 的发布来源交接。仅改项目模型、同层用例与直接引用的锚点。退出条件为旧回调无消费者、缺复核零装载、正常复核仍在交付前发生、合并门禁和实服读取分开验收。

- **已复现并修复**　生产运行池只传 `verifyLoad`。删除旧别名、回退及双名优先级测试。包内 `published tools without a verifier` 先报预期拒绝却成功，现已发布工具未传复核即报 `PAGE_RUNTIME_VERIFIER_REQUIRED`，工具和场景加载均零次。保留装配后拒绝、等待期释放与正常顺序覆盖。原生页、设计和预览无新增要求。
- **工程验收**　改前类型检查通过。`pnpm run verify:cross-layer packages/spark-project-model/src/tests/page-runtime.test.ts tests/runtime/page-delivery/publication/lowcode-page-publication.test.ts` 两层 131、105 项通过。项目模型与应用壳包类型、根 `verify`、重新生成 ClassModel、`verify:class-model` 66 项、指南 Schema 与语义缺口检查、构建和发布门禁均退出 0。新构建与生成目录的清单及 1,892 份分片逐字节一致，运行实例的参数与模型只保留现行复核名。入口 39 项引用都存在。既有薄页诊断及打包提示保留。
- **合并回归**　根 `pnpm run test:run --maxWorkers=5 --silent=true` 首轮 907 文件中 906 通过，19,889 项中 19,888 通过，退出 1。唯一失败为 `tests/runtime/page/api-provider/api-pages.interface.test.ts:667`，原生接口页确认原定义为空后，断言时未读到三个预期输出草稿。该页使用 NativePageRuntimeSession，已完成装载。按原断言独立运行该文件 109/109，错开其他重负载任务后同一命令全量 907 文件 19,889/19,889。接续 `pnpm run test:packages:run --maxWorkers=3 --silent=true`，七包 183 文件 3,318/3,318，复验均退出 0。两套范围有重叠。复验未改代码、超时或门禁，首轮原因未确定。
- **实服只读**　用本地新构建经同源代理连接既有真实网关，Edge 冷登录后按本企业唯一配置行解析 `ent_config`，对象存在且无 `defaultApplicationId`。两次打开无应用目录均为 73 个唯一原键及 73 张卡，按原键点入。原应用蓝图 94 项，个人菜单含子项 61 个，48 个非空目标逐一匹配节点、可见标记、地址和场景，全部为 Vue。工单名称候选蓝图 5 项中 3 个带地址，本人仅获 1 个无地址节点，进入项目蓝图。两处数据空间首屏各 10 个原键，页面逐行名称相符。按实际 URL 刷新，原项目与候选均取得同项目新菜单及同序 10 键。候选首次刷新 16 秒内未出现表格，独立会话扩大观察窗口后通过，保留首轮超时，不作性能结论。分段观察另见两个旧页查询在刷新时由浏览器取消，新页已重新查询。屏蔽消息连接、离线消息及范围外请求，无业务写入。无可签收的发布配置页实服装配或双企业工单办理证据。
- **工作区**　主仓唯一工作树。保留有实际消费者的不同版本场景快照及独有取证资料。按完整路径、重解析点、引用和原字节逐项核对，清除 6 组相同目录副本及 3 个缓存片段，共 433 份文件、73,392,369 字节，另清 126 个空目录。本批提交正文记录每组源、目标、摘要、换行及 Git 恢复依据。另保留前版 2,328 份构建原件的单个压缩包 `artifacts/appworks-implementation-takeover/316902c10-release-dist.zip`，逐文件复算一致，7,554,942 字节，SHA-256 `eb73c626d471ba1d761fb8505cb95abe7e50c416cdb1d7ec326e735691acac7d`。两项相抵减少 65,837,427 字节，未计重新构建等变化。
- **继续处理**　核查生效版本时发现[正式验收命令](formal-acceptance-recovery.md#a-的留存对照与正式部署关联)仍指向已撤文件，脚本固定使用历史构建。下一批在交付运行记录节点修复现有命令并验证跨版本拒绝。企业与工单方分别提供已设默认项目的普通成员、同一正式应用及两企业获准办理关系，按[原交付条件](#appworks-formal-acceptance-resume)独立重开。

<a id="appworks-smoke-1218"></a>

**2026-12-19 第一千二百一十八批（01-01-02、01-01-03-02、02-01-01、03-05-04，工作包 01 主责，02、03、04 协作，1 批）。** main 改前 0842bdbaaaf0f53631cfa9ecc5a5399b3d90a4ba，三端一致。新增获准企业会话，按[企业接入](plan-tree/00-appworks-plan.md#企业接入交付复核)补第 727、732、1139～1140 批本地证据。沿用说明书 0.7.1 的 AT-01 与 AT-03 登录分项，追至工单启用前的个人入口。退出条件为核清登录落点、目录往返、原键菜单及首屏消费，遇到缺失的业务入口即记录实际边界。仅更新原节点、看板、台账及度量。

北京时间 11:43 完成同一会话联验。Edge 使用本地第 1216 批构建，经同源代理连接已配置的真实网关。入口 HTML、主 JS 和 ClassModel 清单的 SHA-256 依次为 `835d57f9fd98c1042e73423f5e5a53ff1ce8d9180124139f0948f44160b2386c`、`6857ac78a9fa1208e087cc1566ac79faab474ddf3da90561ad4b4166e6c4375c`、`52e04e9552019db9fbbd1772babcfe0812d24346e3617422237a1f45431fb799`。未取得同一在服前端版本证明，保留实服读取观察，正式 E2 待验。

- **D 登录与 A 目录**　[冷登录](plan-tree/02-01-organization.md#验收标准)后，`Base_Enterprise_Info` 返回一行，未见默认应用键，实际提示未设置并落在 `/apps/homepage/app-list`。目录刷新仍显示 73 张卡片。联验中一次登录，从目录进入原应用，再重开原目录进入工单候选。两次 `Base_AppSystemList` 均为 20、20、20、13 行，73 个不同原键，目录查询不带 `X-AppId`。两次选取前都复核目录原键、唯一对应卡片及进入动作，路由与菜单请求均匹配所选键。
- **A 原应用**　[个人菜单](plan-tree/01-01-03-02-navigation-entry.md#验收标准)与蓝图分别读取。原应用登记 `WebUrl=/apps/appworks` 的路径段与正式键不同。按目录原键进入数据编码。`Base_NavigationInfo` 返回本应用 94 个不同节点，`GetNavigationMenus` 顶部 14 项、左侧 33 项，按 `items` 展开共 61 个不同键，均命中本应用菜单发布节点。其中 13 项无目标，48 项非空目标与主场景字段均匹配。未逐页打开。
- **F 工单前置**　[目录候选](plan-tree/03-05-04-work-order.md#验收标准)有 5 个不同蓝图节点，其中 3 个目标非空。个人菜单顶部 1 项、左侧 0 项，含子项仅 1 个键，命中无目标节点。手动进入及刷新均打开项目蓝图。未见可办理入口，未猜测目标或借用设计权限。工单方须先确认正式 X、需求修订和发布页，企业方提供各自启用与人员入口，再核同键独立办理及回读。第 1213、1214 批夹具结论不变。
- **下游读取**　两应用分别从可见入口打开[数据空间管理](../src/views/features/data-platform/data-set-management/ui/data-set-list-page.vue#L21)。各自 `Base_DataSet` 列表查询携带所选应用键，业务码 200，首屏各 10 个不同正式行键，表格各 10 行，名称和顺序逐行相符。原应用另验刷新后查询及显示仍各 10 行。未核工单业务行、双企业隔离或公共能力选版。

预查中切页前未读完的响应体不计通过，返回目录的临时脚本作用域错误已修正。最终联验先读取各段结果再换页，退出 0。为避免消息确认，主动隔离实时连接及离线消息各两次，四次请求失败均排除在验收范围外。未写业务数据，预览已关闭。[计划树核验](verify-appworks-plan-tree.md#重跑命令)覆盖 93 份节点文档、263 个叶节点及 8 个交付点，pnpm run verify:docs 检查 247 份文档，连同 git diff HEAD --check 均退出 0。产品、测试及配置未改，复用第 1216 批工程门禁及第 1217 批对账。未发现需要新开工作令的前端故障。按[恢复条件](#appworks-formal-acceptance-resume)优先接收同版部署和有效默认应用成员样本。Git 按本批所在提交及三端正式引用独立回读核交付。

**2026-12-13 至 12-19 历史工作令**　[第 1217 批及此前逐批原文](https://github.com/LMSpark/spark-view-vue/blob/14f7b3b869dbf24f99bff67f31b12c1dc4b124a7/notes/data-space-retirement-ledger.md#L1909-L4659)按原路径回查。现行编号和验收条件以[计划树](plan-tree/00-appworks-plan.md)、工作包矩阵和[当前看板](#appworks-codex-handoff)为准。复用第 493、842、1214 批的工单同键验证及第 879、1082 批标书记录。旧模型说明统计已由当前生成结果取代。旧批次末尾的接续建议不自动排期。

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

### 当前工作与恢复条件

从[唯一计划树的八项交付](plan-tree/00-appworks-plan.md#八项交付的证据边界)进入。实际进度取[工作令记录](#g2-本地工作令队列)、主责节点的验收日志和当前主仓。旧聊天与历史批次末尾的接续建议只供回查。每批交接记录原编号、完成的业务结果、已满足与仍缺的验收条件、证据位置、当前候选和下一步触发依据。当前汇总只保留一处，历史批次保留原始取证用途。修编前的资料按 `7b4042f7facf75da7e037796bbb24436276413cb` 和各文件仓内原路径回查，原版以 Git 中的换行为准，已核对三端同一提交。

- **剩余工作**　按[公共包依赖](plan-tree/00-appworks-plan.md#包项目功能与计划)和计划树文件名展开。以[逐项验收表](#appworks-package-lines-1263)核实际接收，按[包汇总](#appworks-package-function-review)交叉核对。其余末级项从[总计划](plan-tree/00-appworks-plan.md#wbs-与需求覆盖)按主责追到实际消费者。状态冲突时核同一候选、执行域与原始证据，先纠正失效摘要，再决定能否接续。包 05 的复制和同步、包 18 的运维只按可复现差额恢复。扩展交互及其他待决事项见[决策与阻断](../docs/architecture/appworks-project-planning/project-governance-contracts.md#决策与阻断)。
- **本地合并验收**　运行结果随[当批工作令](#g2-本地工作令队列)记录，包内、跨层和主仓收集范围重叠，分别计数。[旧看板与分批结果](https://github.com/LMSpark/spark-view-vue/blob/14f7b3b869dbf24f99bff67f31b12c1dc4b124a7/notes/data-space-retirement-ledger.md#L4807)仅供回查。保留[第 19 批原对照](#n7-n8-precheck-20261210)。
- **正式验收（N9）**　[第 1252 批](#appworks-numbering-catalog-1252)已把编号实服复验定位到原应用目录空结果，待可见规则样本。A、D 已用本地构建核空默认配置登录、目录往返、原键菜单和数据空间首屏。企业方仍须提供有效默认应用的普通成员。发布方补齐同部署的在服版本、获准入口和原应用正式键映射后，按原候选独立冷开，核对实际应用键与本人入口。其他事项分别按[A–F 恢复条件](#appworks-formal-acceptance-resume)接收输入。DOCX 上传仍受文件合同阻断。工单候选的本人菜单无业务目标。工单方补同一需求修订、正式应用和 Vue 分派版本，两企业补各自启用、本人入口、绑定和同键样本。[SmartBid](plan-tree/03-05-05-03-bid-acceptance.md#验收标准)另由投标方和渠道交签后实件、递交记录与原回执。
- **到期复查**　按[第 19 批清单](#n7-n8-precheck-20261210)，北京时间 2027-01-06 23:30 核 N7 的维度目录和流程监控计划，2027-01-08 23:30 核 N8 的 30 天留存。按届时主仓回填本台账及度量记录。[维度回填](#n7-dimension-directory-readback)。日期是复查安排，未核实自动化运行状态。

### 历史工作令交接

**2026-12-08 上轮 WO-04 至 WO-06 收口。** WO-05 定版全量 14,543/14,543 通过。WO-04 当时受阻的目录联接用例已在同一 Windows 主仓复验 12/12 通过。WO-06 根门禁通过，定版全量 14,548/14,549，退出 1。唯一超时用例按原设置单项复验 1/1 通过。下列各批记录中的“下一份”均指该批结束时的排期。[WO-05 定版全量](../artifacts/appworks-implementation-takeover/wo-05-final-full.log) · [WO-04 环境复验](../artifacts/appworks-implementation-takeover/wo-05-environment-check.log) · [WO-06 定版全量](../artifacts/appworks-implementation-takeover/wo-06-full-verification.log) · [超时用例复验](../artifacts/appworks-implementation-takeover/wo-06-designer-recheck.log)

服务责任方继续补齐企业域负责人候选及人员引用合同、跨企业申请的正式请求键及条件提交合同、流程模型原请求的终态核验合同。收到对应合同与获准样本后，分别核验原负责人入口、申请与审核双方按同键重开、流程模型丢回执后按原提交核验且零重发。[工作令与恢复条件](https://github.com/LMSpark/spark-view-vue/blob/eee6bd5de4faf17bbc122b2790de3fa8b65a520b/notes/plan-bounded-delivery-course-correction.md)

**2026-12-08 第 01、20 包 WO-07。** 旧 `verifyLoadedSource` 与现行 `verifyLoad` 共用一次装配后、交付前的来源核验，现行名优先。迟到或拒绝均释放本次 DataSet。跨层 48＋9 项和相邻生产入口 161 项通过，根门禁与定版全量 847 套 14,552 项退出 0。接续 WO-08。[本批记录](https://github.com/LMSpark/spark-view-vue/blob/eee6bd5de4faf17bbc122b2790de3fa8b65a520b/notes/plan-bounded-delivery-course-correction.md#wo-07-页面装配来源复核2026-12-08)

**2026-12-08 第 04、20 包 WO-08。** Plan 生成与发布核对正式命名视图的父字段、子标记和节点键。工作台冷开读取正式工作定义，按装配结果复核节点键；现有版本无法表达的显式节点查询停止新发布。跨层 46＋167 项、数据包 1,693 项、工程门禁及定版全量 847 套 14,570 项通过。现行格式推广仍需正式读取端及实服独立重开证据。接续 WO-09。[两批记录](https://github.com/LMSpark/spark-view-vue/blob/eee6bd5de4faf17bbc122b2790de3fa8b65a520b/notes/plan-bounded-delivery-course-correction.md#wo-08-独立-plan-树配置保真2026-12-08)

**2026-12-08 第 16 包 WO-09。** 流程连线复用正式提交类型选项，关联表单按同一 DataView 编辑原字段，尺寸按正式列类型保存。隔离验收通过原行、权限、原回执与新实例的独立回读。原入口和标准组件定向 42 套 232 项，门禁及定版全量 848 套 14,572 项通过。G2 排定的 WO-07 至 WO-09 已达本地出口，停在 A–F 外部前置。[本批记录](https://github.com/LMSpark/spark-view-vue/blob/eee6bd5de4faf17bbc122b2790de3fa8b65a520b/notes/plan-bounded-delivery-course-correction.md#wo-09-流程设计正式字段编辑2026-12-08)

<a id="appworks-formal-acceptance-resume"></a>

### G2 退出时的 A–F 恢复条件

| 阶段 | 责任方与待提供输入 | 具备条件后的首项验收 |
| --- | --- | --- |
| A 基线与目录 | 已按原应用正式键读到 `WebUrl=/apps/appworks`，路径段与正式键不同，已有结果只签该次登记读取。[第 1218 批](#appworks-smoke-1218)另验本地构建按目录原键进入。发布方提供生效站点、在服构建标识、获准测试者、原应用直链及同一部署下最终路由到原应用正式键的映射。 | 按在服版本比对入口 HTML、JS 和 ClassModel 清单。与 `607523774` 不同时取对应版本产物。获准冷开须将最终应用地址及实际项目键对到原应用正式键，同构建异项目停在身份核对。再核个人菜单、首页、直链对应的原节点、完整 Vue 目标、主场景和获准下游首笔查询。WO-05、WO-07 保留各自本地范围。 [A 取证对照](formal-acceptance-recovery.md#a-的留存对照与正式部署关联) |
| B 平台治理 | 部署方给出同一环境、正式部署身份、生效清单版本、完整应用和所有者键及逐应用委派记录。部署或服务方另给实际启用条件及对应裁决。平台服务方给出无应用域按当事人及有效委派返回正式入口的范围和完整性合同。 | 可先核已有同版清单、逐应用原回执及当前关系。实际启用核同一部署、现行清单、逐应用正式归属及适用委派证据的条件裁决。复核后到启用前变更须重新对账。现有 D99 原入驻只签该入口，正式治理空按无应用域本人入口的范围和完整性证明签收。再用同企业有权与无权样本按正式入口核同一节点，普通目录另按其范围复验。 [实际启用与治理投影](https://github.com/LMSpark/spark-view-vue/blob/8a21ca4c7540e838ef8d77d273131dfc6eb304cb/notes/02-02-plan-appworks-functional-requirements-optimization-delegation-and-sharing.md#实际启用与本人入口的证据对照) |
| C 企业主数据 | 企业和服务方确认独立 HR 项目及获准机构、人员或任职样本，补同版层级证明、企业域负责人候选、跨模型人员映射、持久原引用及许可。 | 先从获准的企业目录与已认领 HR 项目各验本次入口及正式键。组织列表装载只证明本次入口和投影。各层父子读取和任职首读核同一层级修订或权威同次范围，再按适用合同复验分页与独立重开。报表、监控与负责人可分别先核获准现态。跨模型及历史原身份按服务认可的人员映射取证，再复验实际消费及撤销。 [层级与人员接续](https://github.com/LMSpark/spark-view-vue/blob/8a21ca4c7540e838ef8d77d273131dfc6eb304cb/notes/02-04-plan-appworks-functional-requirements-optimization-personnel-identity.md#首读层级与跨模型身份) |
| D 企业开通与登录 | [第 1218 批](#appworks-smoke-1218)核实空默认配置时进入目录。企业方提供已设有效默认项目的获准普通成员。服务方补原初始化任务的正式关联、终态及配置项条件提交或原子更新。 | 从新会话按认证企业键读取 `tenantEnterprise`，核有效 `ent_config.defaultApplicationId`、本人实际业务首页和首笔正式查询。应用列表只签本次登录及目录读取。入驻现态按原企业键独立读取，开通须另核原初始化任务终态及实际消费。双入口按两种交错次序修改同一企业 `ent_config` 的不同配置项，按原企业键独立回读确认两项最终同存，再用获准普通成员的新会话核最终默认项目和实际落点。 [D 原入口](https://github.com/LMSpark/spark-view-vue/blob/8a21ca4c7540e838ef8d77d273131dfc6eb304cb/notes/02-01-plan-appworks-functional-requirements-optimization-enterprise-entry.md#2-d-的原键原次和实际落点) |
| E 应用使用与共享 | 服务方提供跨企业单次申请键、三模型映射、原操作关联、条件决定、原次终态、各侧获准原因投影，以及正式共享范围与撤销合同。 | 用获准既有关系可先从「我的申请」独立读当前状态。历史原决定须由两侧在各自获准会话按该轮单次申请键重开，并按原操作关联及原决定核该侧可读原因。两轮用获准首轮及允许的重申依次取证，逐轮读回，竞争在同一待审轮次单独验证。另核共享撤销对已开与新实例的影响。 [原次取证](https://github.com/LMSpark/spark-view-vue/blob/8a21ca4c7540e838ef8d77d273131dfc6eb304cb/notes/02-02-plan-appworks-functional-requirements-optimization-delegation-and-sharing.md#3-at-04-原次回读的接续方案) |
| F 页面交付与专题 | 发布方提供获准非标书直链、四段原指针、Plan 读取端及指针写入条件。审批服务方补原请求终态、正式键映射、表单候选和引用约束。 | 优先核 AI 工单原节点或其他合格页面，独立冷开核原版本、主场景和权限。流程样本按原请求查终态、按回执键回读、零重发。F-2 的审批与前置业务回执分别核验，回调所见参数与原命令实际派发分别登记。历史步骤可先按原对象、步骤及实际端点查询取证，实际连线另核当时执行修订和原关联。技术工作流可先由责任方提供一笔获准历史的原事件或原执行记录，按原键核实际定义修订、选边和后继采用结果。 F 整体签收核同一在服候选的 F-1、F-2 全部适用分项。已有历史样本按原版记录。原指针有保存回执但首次读回失败时，按原请求核原发布。获准确认后继指针生效时，另签后继实际冷开，原稿零重新归档和零指针重写。 [F-2 办理接续](https://github.com/LMSpark/spark-view-vue/blob/8a21ca4c7540e838ef8d77d273131dfc6eb304cb/notes/03-04-plan-appworks-functional-requirements-optimization-approval.md#前置业务回执与命令载荷) · [F-2 历史连线](https://github.com/LMSpark/spark-view-vue/blob/8a21ca4c7540e838ef8d77d273131dfc6eb304cb/notes/03-04-plan-appworks-functional-requirements-optimization-approval.md#同端点换边的历史步骤取证) · [AT-17 接续](https://github.com/LMSpark/spark-view-vue/blob/8a21ca4c7540e838ef8d77d273131dfc6eb304cb/notes/05-02-plan-appworks-functional-requirements-optimization-runtime-and-publication.md#指针已确认但正式入口尚未接续) · [AT-10 接续](formal-acceptance-recovery.md#一有材料的分项先验) · [正式签收条件](../docs/architecture/appworks-functional-requirements.md#72-外部前置及验收责任) |

各阶段开验前按[已定工作包](#工作包矩阵g2-本地范围已确认)和同一在服候选，使用[分项记录模板](formal-acceptance-recovery.md#分项证据记录模板)逐项登记。待服务、待授权和待验保留在原阶段分母，签收前用开验清单逐项对账。

AT-01／G-22 的用户注册与企业注册分别保留原注册分项。认证服务方提供各自的原请求键、正式回执、服务终态及获准按键读取入口。A 的目录入口和 D 的已有账号冷登录各签对应读取。原注册按原裁决及正式账号键单独对账。获准登录时另核该次注册账号的独立登录及实际权限。企业待审按原状态确认已注册但未建立登录会话。缺原请求或正式终态的分项维持待验。 [两类注册的原回执与认证接续](formal-acceptance-recovery.md#at-01-原注册回执与认证接续)

**等待正式验收材料。** 整表解除绑定已按 WO-11 完成本地验收。当时合并候选包含 RC-03 与 WO-11，以 `6553ea0ff` 为基线，已记录 17 个输入路径及 7 份日志的 SHA-256。指纹在全量结束后采集，输入文件时间均早于 WO-11 全量开始。当时合同目录与会话附件未发现新增材料。第 1218 批新增只读烟测记录，正式签收仍按上表分项核对。任一阶段取得上表所列的正式材料后，从对应原入口恢复。发布方优先提供正式构建地址与标识、原应用直链、获准测试者和最终路由到原应用正式键的映射。[合并候选指纹](../artifacts/appworks-implementation-takeover/wo-11-candidate-fingerprint.json) · [等待与接续规程](https://github.com/LMSpark/spark-view-vue/blob/eee6bd5de4faf17bbc122b2790de3fa8b65a520b/notes/plan-bounded-delivery-course-correction.md#五c分级执行独立验收与自动排令本轮用户授权)

**2026-12-09 A 阶段交付提交的本地产物复核。** 提交 `607523774` 经三个远端回读，17 个输入文件与合并候选指纹一致。`pnpm run verify:dist` 重建 7 个包并退出 0，ClassModel 52 项通过。正式包入口加载成功，生成并解析的 Plan 未保留已解绑模型。生产前端构建退出 0，共 2,251 个文件，36 个入口资源引用完整，ClassModel manifest 和 DataView、Plan 生成器的声明分片与仓内生成物一致。产物 SHA-256 为 `fd45e7f6766f60bba2ae27ea1e3da5384a46c9e1640bc440cf62428f917bc22d`。隔离浏览器 5 个用例通过，覆盖三个匿名入口、获准首页和直链、授权撤下后回目录、主场景不匹配回落。实服业务请求为零。主远端未找到该提交的推送构建或提交状态，GitLab 部署元数据返回 401。正式部署仍由发布方提供构建标识、地址及获准直链核验。[产物门禁](../artifacts/appworks-implementation-takeover/607523774-verify-dist.log) · [产物指纹](../artifacts/appworks-implementation-takeover/607523774-entry-integrity.log) · [匿名入口](../artifacts/appworks-implementation-takeover/607523774-anonymous-browser.log) · [登录后导航](../artifacts/appworks-implementation-takeover/607523774-authenticated-browser.log)

**2026-12-10 A 阶段正式应用地址回读。** 用获准账号经 `Base_AppSystemList@form` 按原应用键读取可见字段 `WebUrl`，完整结果为 `/apps/appworks`。交付提交 `607523774` 用 `window.location.origin` 解析相对路径，生产站点由部署侧确定。GitLab 环境页需要登录，匿名部署查询返回 401。个人菜单、首页和直链待正式环境验收，本次业务写入为零。正式登记回读和部署链路原记录留在本机 `artifacts/appworks-implementation-takeover/`。按[构建指纹](#appworks-build-digests)取该候选完整提交对应的一行。

<a id="appworks-build-digests"></a>

| 产品提交 | 入口 HTML | 主模块路径 | 主模块 | ClassModel 清单 | 文件数 | 引用数 | 整包 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `60752377430d17c85a56913d63cd85b3367079ce` | `4d2942f45454d9c2783d6f1736188f08073e23f7dc3c78a933ee8478b83b6da3` | `js/index-DLR7WSM-.js` | `71723be85bd838eec3f4cd6b746d039c4c52e78609f81cc8b3db61eda3dcf03c` | `3cc4af7253832917af87fe6b0e5b172ef1d69f7a4ec3799711d29ae8c8b8b765` | 2251 | 36 | `fd45e7f6766f60bba2ae27ea1e3da5384a46c9e1640bc440cf62428f917bc22d` |
| `316902c10e5a96055c4656450ad10d0e384308e0` | `835d57f9fd98c1042e73423f5e5a53ff1ce8d9180124139f0948f44160b2386c` | `js/index-CDiHXcIN.js` | `6857ac78a9fa1208e087cc1566ac79faab474ddf3da90561ad4b4166e6c4375c` | `52e04e9552019db9fbbd1772babcfe0812d24346e3617422237a1f45431fb799` | 2328 | 39 | `1d39852f5500c8ef7db45deb8bb27010093e73b816fb5094e4fa6367626abf6b` |
| `2271c0c9754aaa2d09d97ace4ef3ac1b3d2edc75` | `0ee39c5991edfddecacac8c0ead816802736f8c5a2a1db783a3a1b6081f605ad` | `js/index-GTIsqfHk.js` | `1e82028bbc7c2ba4c655983398a85a85f7a78f16c20fc376ac8ed43a80f6b800` | `91da552d043b9c19e054cfd03aa485ad9ed67480c530bdcc6c6e4825ed85c060` | 2328 | 39 | `a8b2f8466e99efd9b60dab8c70450888218cfed0606532d370ac808fccd80cc2` |
| `518cc1448cd6be078b775880d9411666d1f4003d` | `81b723ee3a570f64b58695636ca62ecc7461a7749b2e4806c5bee7e276524aaf` | `js/index-tP0HRgkB.js` | `ded82e8bb3d73c9ff5376fe059e90de6744ed8f37dcdf8146ee1f7b2606b7c21` | `785249a7335041c5b1624be391daa4efcece66c8c668de9142b609646daa59a6` | 2328 | 39 | `19acd3fc4efaf36993c1be5ca0cdc998ca89cbaa1b29eb1a68bfd705a0ad6a89` |
| `c06fc6ced99d575693c3f3af955fc2af762cd024` | `aa058db32f5c90023b613f224c5eebf44e536ae40693884dd9b5d343cc565366` | `js/index-CKf-rEMh.js` | `e8e8c8d9b57c4bfc95c44e46cdf339c5f695fe2752cd3043b8355cef17e2a432` | `846afe45cd48dc04c5e1d59fd82ab082a61b3ebf131d471e53bda981244d7c8e` | 2328 | 39 | `8e7af2c8ff345438242f1182db9a56a7b6df864b74f1c35750fac4ac12304a62` |
| `40462d542fc47b1d05a27e2d31ce320543d8689b` | `7635b38df641ecfa0d5a2c96c1b3c55805ac7c059b88b5ac15a63ea5d8b3b2a1` | `js/index-BONGgCRi.js` | `13dbd113a078a94de891908877e42fd650fd4d05e8e7891117ada1e4d0b93c6d` | `bb803cb00cec71b4db094d09a1ae1d2f1f8e9be28eef3e4b1d71d9abd72d8f79` | 2328 | 39 | `5f5478e0c5a67fbfd8b59691248313b40b39427efef42559225812ae4edb204e` |
| `0de96a710d8a8bfad6d004ab0af3429ccad5d415` | `12a1d01df124ddc5d6e274c37ac190603fc6a0db1636b98db2601caea6e42ec1` | `js/index-BRGyYlkf.js` | `84e9eb9208951200e0d1c54cf02a5f7ce9602d3a7b5b5fa28a7213185142dba3` | `2fd82c9b2ee9895d769deb06b39bf2fb30108dd69545031f5e12b0026f3a05e5` | 2328 | 39 | `757a3337cc02b68e1ff7074ae2b60dbf79918e80a7a89c6c403e926bac57b503` |
| `351c5625c22e2282157d721da3f33cb019fe09a1` | `9745b57a04da95208a343495ad48c83841474fbd9d80d11695d0ba226768f010` | `js/index-CgMu-39Z.js` | `66dcaec38956ef884dce19e98c018403f705ae2ac6c80c8963f374fbe24305d1` | `68f9356d4025ac1cf7ed0d780271f58fd75b17f9fbe9183e03433d2d4abdd40b` | 2328 | 39 | `7fb0145bd5264829ef061684fed27861d9dec334bfa9e25f205c03bbd3b04c63` |
| `a9858906290c1ae0d7de4eafeb149b743319a8d2` | `9745b57a04da95208a343495ad48c83841474fbd9d80d11695d0ba226768f010` | `js/index-CgMu-39Z.js` | `66dcaec38956ef884dce19e98c018403f705ae2ac6c80c8963f374fbe24305d1` | `da4fc107d34bcb0d926be525b3b97d99cd94b5da175e781e04312084c67b352e` | 2328 | 39 | `f07a8e8ea79d90dd1640d2ad84e384eabd2b4ccb931459264b932d3e76379291` |
| `ba7dfbdc0eed52fc4dc66ed41b312594e87ad43f` | `34ad2b4047f2d9812d00a7f19f667db9963c7f1c743afe3ddfa797099d8aa47d` | `js/index-k61uyd8R.js` | `619e10a1a47c2c56ad210954d78bdc517a137ac06138955969fff04619545c25` | `87e17e045092e1b077a040ea2e5593fc692040f1a881056c5d04aac0e040b906` | 2328 | 39 | `24625cb5fe5cd48c73c0ea126070e2536dbed91e493192e78fff613f6fcb4a8f` |
| `09e92d85f715499d779763c775a8600711ca51ed` | `715a176709a16adeb3294b209ce52b32707bae0374782d6f9aa89b781d982eb2` | `js/index-CDyn7mkW.js` | `3c10de6fdcbb4d7315040d81f0a5c42dd78bf4e5a5ef8d7c2fae426e83519606` | `ec24f254eecde3783a955cdd04072322ac26c97e10fac47882fe512c6002c513` | 2328 | 39 | `936643f04d5ea09f2b99b9ffbfa07035662e5b6721d35dfe67735b2f9d8e54e2` |
| `6f7f7b2661b1e658545db0285c73b26952c2bbb4` | `e9425a795976b4cd1921bc881884c4cf7dfe10c8f49e3d10ac7eacbaf152901c` | `js/index-B3cU-ppB.js` | `7b5385e7f7bfe553ddf0e76908e22cd62400fdeb9d825885f48fd14cd866ac2e` | `c5fc154d95a0e7657b68ee0c51ec6e4a78a1cfe032633972a5984af9f0f512c9` | 2328 | 39 | `b66d8baa73eba5eb2e322788bce914b8d7ddcb7346752942606377ca99706546` |
| `cdbca64eb7a00ebfa9d08be314ae54e893437b0b` | `ad3f90dd9030b80ff75ff79147770b96498feec76bc6ec7a6b5723fa54e63618` | `js/index-CUGZhHJb.js` | `b1387675b28f98db3b59f0487eb2a40283d127d716bb6feed77e422c15a09d4d` | `bc8bdc6d870cd301213265aad610a8a15b1e1a1036ed5dad2473d48acf3b4421` | 2328 | 39 | `06dec3bf0ffcb9ddb8e5263be853e44aa9396ce26032ca9df2e2e032949264ee` |
| `9c2a1a4682ad1d307f72b2fb4ea9551cd326bb85` | `f68f7316ee8fdad9f93c81245ce9d1ee867ac486278fcf3ba4d702b713d0d3a1` | `js/index-Da2qSjEM.js` | `c2ee5fde80563fb6be8ad03c7456960badbef8aaaa686873ef156f416273ea2c` | `1b46a957c29ea2782ca02b61f845de72bacf8b7536535195a811e791dc16ee2d` | 2329 | 39 | `ed6b377051048f4e9aff93522bdef2c41db7966b6eb3e63fb4c57f9ff4cfdb9f` |
| `5f4fe3c841dd1c3a3bca21edacf277a2d43ac98d` | `00f7a38fd0b2b7d36172f6f744b69f96e69032642af716f36953629d6abf068e` | `js/index-BxwKeTCL.js` | `8810ef3157a666d28fc8e60b2537f669df9dff3d274dd1e3faea0f819a1e849c` | `f2fa0e7f148c5260746f048b285b1728e1b21e3f7620a55bed5efe391dd47e96` | 2329 | 39 | `8622f6457cad4649d8e1af1c3c8cc317aabe94ccd1cb0d580d24a3371882fce3` |
| `ee722bc605544050e56c32fa6f4cdbb2b5bd3077` | `7ebbb14f3e4091336028a75658331631bfa9a24f6ab6d5d82a67d6ebb6834563` | `js/index-6cHnxDb4.js` | `ce1a7ee9fbbfe9e928334fe8627103de7d2a9e680cdd258f8bd333104b78dcf3` | `42913eaaa119f40bcb1ad5a5d6620596d282970ee8015e90fff68bb4e5cc562a` | 2329 | 39 | `473fa9c370b365d2a4271e2dba0751783becf037c8dbbf6b49e8699812d77080` |
| `cd699ec69f57e2b1dfa1ad19dc2d2b5cec773d53` | `f95b8f3f14c12b0d470b033a86f93b23c6dc70c50ed9056d0cfe9252b08656d7` | `js/index-D1zvNcFX.js` | `c5b8cd36b0db5cdd46a56327e4701990cba4e97c7b174ff0538030400a226a79` | `6f0d7f9f0ad8b1d321d220917391545c20266ce0d462ba3a94c872e2b086cdc9` | 2329 | 39 | `df1f6e11d351af3e9cea15eee89965cbb512d2955e678ea35e913c3d059ef4c5` |
| `a71e4c5e80ab800bdb7c820fa1ea3ad2545757ab` | `1322c5b71d8be6ce31d5ee5f275c2291cc758b5142827f9bc1030f66a28e33a6` | `js/index-BmeJQnbi.js` | `7e7e14b5092cbfb3126cd246f84ca4a2412a10ba94aff49264aff18f4451a389` | `d6372c53fa807b174c4bf8df5e7e12bb87ed63630051b05096fc7e685d7d4100` | 2329 | 39 | `f41d0e0d65f503c080f037cb2f24cda0ce36612548494202efe02e0d2c235bf1` |
| `a65833323ee115ac1a02f79a73470043132faa8f` | `92af9f30488d87a3dab807e3d2cd2d758e0332bbfe5cbb6f56bb209fd477f3e9` | `js/index-DYyVj_-L.js` | `8949f82cd25f650107bfaae110f29fdc0ddae0ed2b7c13bbbae48c8b373d3d01` | `5dd5cbbef4b13de2cde9a51b531af300e490b8a5d4828796665d2c1485c4b0b4` | 2329 | 39 | `9009f2a06e9138284bc5d8971acd7b7438371b4fe60f9fa61b12b442adf62e43` |
| `c533f85e3a60306600b0f3343f02a71411951f8f` | `f5ec1168e275450ab8ccde8e049d4bcfad8bb604cb184277cf719c8aec501265` | `js/index-DK2SE_Nw.js` | `98b4f192759ec9243884b17812abaca81886077dbf9d1e5ad83257742505bec8` | `67f093d50ab71af481018fd95fcf5bec894a3cfc5a4f8b79cb5eadc3c72e5e7a` | 2329 | 39 | `49c109029616416c3aedcef1ac288e912a3a306186b0f5ff591515eff79fbd06` |
| `33580fd79534974d61ed267d2313c2394d60537d` | `8f40a97d545bcb938d5303e4863855ea54a7216850d83c2e66a2c44d718ffb0c` | `js/index-Lpq7j1JF.js` | `d1b433c12989f83805019eda5a803c31a96199c3e9f0937eec1f9eea75b1507a` | `eeac27103810476f1cf4a30df38f9cd93b32e600526efe58cbc2e5a76a7d4dde` | 2329 | 39 | `2be6fcc84a732181ec6dff479a244763ff71dc111bd97af511b664e7bf1da047` |
| `86cff51dadf9e4a464482c888cd01b1e4658a6cd` | `64bc03e6943b23b463b16ff0d2737230966c23e29038c75d84b1604516aa3bf2` | `js/index-BplQlrsf.js` | `d30731c4af99e339871ab40e958740e2cbf6c2c89355caa6dd731aa06d96db1e` | `d1c93189dafea83a79833ffa2776d7bb7a155a119c2c333e5ccbb924a49b6bc6` | 2329 | 39 | `0a440e75289d3362ef33fe4e1842da9e461fc59e314dc515027a7b15e7dd9615` |
| `aa21d335317fe39b1ef0246e501b35dcfdd28f91` | `2cba4f1bf58344aa856afda08d6b3128c52da1febf046da51bcc2350e9f9bad3` | `js/index-BKbKPQHS.js` | `92152154dbf2d1fc19ee9a29decca62c084a48ea19e4ed97b58c3b3151354f93` | `f4eb3ec2a219aa9c5a4bd875eec805dd12e3b21a147f5419053bf13f4fa97c34` | 2329 | 39 | `a7cd966eaac91ab505792812176080b470736d3dd29aa30794f482185b53653b` |
| `ca01023e73994bf26b85e346762f620fa0154f1d` | `0c1c159f47062e2fd58ffa2662afb84fdfa7aec85051891f4a15c8f6385976b4` | `js/index-D4pzgRG-.js` | `9aeb404654358a5a02bd5ae406a16e4c8839a58a9f91d93b1568f5d0fa0862e1` | `4918312a98523e7190596d69e1b4f211198e4a6aa28a0ba65363269805b4d8ee` | 2329 | 39 | `bbbff4b79df4cc8f1c140ac136446d4c89361ffe905e1992e2330d8f1273fa54` |
| `0f142ff5c41a355c92ae08ec198e8b557aa4a243` | `36e6be1035eecc78e32fe9c1b0e5a8bd126eb39d49b3dc571d5feb8a257243d7` | `js/index-BmUcECIc.js` | `eb2fd64bc96358113acc9f88006efbaac44c9ddb5b67495d4ccc813c56ad66d4` | `3ec0ccd90c8a64a4962727d28d0e857f7637573da44f4826d7e042099f77241c` | 2328 | 39 | `a90f199ca2144d48592515d91c2e0b64306ff081aab74238ac247ee11d0e1926` |
| `91d12af13c37d3b609353b8abc7d4233681508ac` | `74d47e77b84a514e3c83d60139d7ff97ce3c9912781a70d019393df5043f6029` | `js/index-Bt5n4tpY.js` | `f930690615eebbfb795c085f389631602d904d8000ec4061f3907e1238577c81` | `7bdb0bd459660a19c534fcb1c936a8a301337efd0a4acc7c7a05c47f00f4f6e2` | 2328 | 39 | `eda7d5479e6e55331220cf2ec52a83aead214aeb3bee3268394bcfd48daea004` |
| `381fd53b269be9e8532c5686a055dbac85759752` | `7e84cf9b2d4fdfa263ac97d745d9606c6a1006288ba9f00f0b5582b5df8c776f` | `js/index-BiVJidyg.js` | `256bbddef4df329be229f5826c54b74d519635c00d1c723a34d8c2cd4c0fc85e` | `65d62f23925c729fc69ed164ef96df31746aa279590c83f7f033cd1d817c6825` | 2329 | 39 | `986af83677ff38064f11cf8309692124301daedc966931cdabf3223f5a6a90fd` |
| `47ce4ba296fe71e2aa939b6b971f0eabdaa058e9` | `90a8d2672d6790aaa9afffe689f4ca26000899a6b14454bcd58e1efeea56db65` | `js/index-BnVg8o99.js` | `b98f513ab8f2e0907fc4fd42e42eae2f1d8a582090ab94cb67545dab548fe41b` | `04b5f59043cb91e457715406b9cebf5cfb412096ed75055be3799a1dabe11e3a` | 2336 | 40 | `e078fff27572e8c2153e15444034c98952a0efa28f0b16813e0f71dc2047c24d` |
| `cc35182356b35250645d7ba101bdad4c417cb78f` | `e0d0553354168db6bd4c5f6038b1524aab3d96ff3ea06d8ddeff48c31d403b20` | `js/index-BZhBnmGH.js` | `30a2840a32b82b69d417e1fa289389ed31b22ccfcfcfec3953892705f1183a30` | `4f9cce3804a4004201cd23c9a64e437848eb6fcd2ff44b92fded08a279a7ef5e` | 2345 | 44 | `8d84e132c4c3e4218cc5b0f6bd59605a4f98749b8e183826632f03e11391cb43` |
| `1b3e8bb915b4a5127432b6c778b169383b641a7d` | `1f0944b2805c3d20d967c085dacbe0151a604017fbd3c1cd50d399b6158412ef` | `js/index-DcEckzwj.js` | `e1a7f4fbc0c8fa4d3bb3b1c6cd08a8651924381401d9514fc72774d62e9da4ee` | `3ecf9208f2d96372f0ac058bc5a84d9673125f788ada5a421ee5f9ac99e4ba6f` | 2345 | 44 | `22e1715a411f0c945f46d1fc4dc3245fa3ab4804d3475213437034d00573857f` |
| `0ae4cac7943f6328d7170e032003ad9761b75456` | `56b3ded5b969ff9b83c84dbb1e8e73913463dcfa14b30e95093a545f731853d6` | `js/index-DOsRL-dv.js` | `66789705d3b28f14d49e06396a42556c7482f32eb409c964ee4faae0e0eee3c4` | `d3276977a46c3f4681963a111cc7d5bf3e5a29026b7174c6c781a6ad77851ef1` | 2345 | 44 | `45c0d8994c7b181525a3374a6d2a5f8ec566f530f7a780f7613c7de4fae39ab3` |
| `111dd96826a5659de56a11cbc88cf9f8db10edb9` | `b8e18d42bc1e25d3cb70377239a6efacc405f6aca87b5bc3c145e2b456eeb561` | `js/index-CFBRes54.js` | `0e511114eae5c4b372818d3a8d0a8a52d2b8b56f355da9d6fd5da20609a676b6` | `ef3a399f537c9ce96b1bb23afdcd96cdffd841d6d7f9c879524747e9d3a27e80` | 2346 | 44 | `4ce543e2b3092463e28ee6948694329943b59540c593590ef3da88e4216b70a8` |
| `9733dd868c66e4cc6124ac3922e3c0e41fb5ee75` | `348d8ad8fb327066232babeb4aa75e58392b26421e4c7089dc64967d33d0bbf2` | `js/index-BXpEJW7b.js` | `54a7f19ceccfdda6e46927813d941a702526c21b3982d29838075c74bef8aa6c` | `23c183a6b517b10115beab33cca425fdaad4580991abf51e6abd6f6bbdb8df93` | 2358 | 44 | `9d0d557d12a0d5d17053a76634d9e4fbea0d13b867efc074114c0d851258e04c` |
| `ffa122d08dc31b3aac1cbf440496511a4a5558dc` | `de276950bd1fa9fd77c4fc257baf084b40cffbb7372f5fbad6da84754b45cd0f` | `js/index-DvSTmW1S.js` | `970303903347981726bd5ca341d3fc74171523b2b3242005bfaf8b505192177b` | `b9e5a98d364905fd6477f12a99fb65e0f8f3b6b07aa98821ccde058e3caf4a37` | 2360 | 44 | `0a93155fb70b93c9eaef3d221237f87a0b9830718fec215e6749ddff72532f49` |
| `f139c512de343c25f0f6416022eef98ac42ac72b` | `8c431d703437410f0e53dff39a8a8d1408e5aa207a44f43dfc90df3aac6afb8d` | `js/index-D8NjwxSD.js` | `d70b1623ecbbe1a5dee66de3c14bd61fce18478429608a1d1882f67ed84ca997` | `890a732f7d0a303ede5f5ef03bf5527793ee1802c15b6cff864a1f8b8b942238` | 2360 | 44 | `7c209632562a1a1d289690cb157fc4feacde29b8e0e05a604224a35652631b9a` |
| `af41be4dbdfc8f3ca13f4aa23968638b96bd2969` | `62b60bf30d6d3e61f01733d68df44015c34fb99f2d932ea15ba0b685bc2c27dc` | `js/index-ihFPmpdQ.js` | `b722df82608f40fca001c80fc7c1c0cf7f57d1c4787d179f5a0e0ef7fced1054` | `6a6e024ea7b3f8ff7bd9b1d8b9fdd94ca313951bdc020de23d8fadc4ea5f41af` | 2360 | 44 | `d703ac893cb561842616c0e6be53e22f77533a6d4615865844fb59967979c988` |
| `8943c795d3d7bd40563f5bc11b2b6d930c992591` | `bb25a9838a096ef97cb4cfed7002caa1b5c74a58937e8ba2b55bd3c3db2ed347` | `js/index-CmeOke56.js` | `d9e8213c7d72a202f5b8b98476337d368fe451edc3123aef7343f3cb188316d8` | `eed4f4c29354e83bfe622299657b243a68637f052e62b381c2448e6b698fd94f` | 2365 | 44 | `2d8a0410424689960d1b5f22138e50d4ec72c5900e17976983369b5acf6e1976` |
| `bb70eb7d924c263b6dcb75a5b767675afbfbb4ae` | `8776cd97acabc60498c138f78dead2e7e1bc19f64e6b2df4bf3fa3b7df6088b1` | `js/index-BhT2CadL.js` | `3bfeeb664c5ef5d0018a42fbedeab0a6717631b0747f279df71a89e00e18aac7` | `9cb78d69e1ba3eaf9f41e64ec1ba4aece2f370a4697f6241a33c198184f2085e` | 2366 | 44 | `4f7266a1f78bcc4e029b5bb45944550c349bf60f715df41d971a848b674186a2` |
| `168b2b63867dd5ead8390d138bc5320dea3ad1a3` | `bb76bc93193c455d663148033a55be314176493acde57fd082c2392df81f2c22` | `js/index-D_-x3eCL.js` | `ced212075a1fb00c4f178d7a6716fe1e018fca5631dea96d170a12351497aa65` | `81366d2a4ebd53e534f537b15e620ba554b23fb77357e2cd23230c4cead3f7a5` | 2373 | 45 | `805727b4eaae56114c1bd6ab97e3d87799a36ac8837fd45d016cdb4e9279e1df` |
| `465572b7665244337c4b67b0aeed79200246abdc` | `0e7b076bd61bec39dcdd91baaf94d42372b58eebab6326634ccfcd891fbb9627` | `js/index-BU5700UZ.js` | `503b81ccb9458174e2fa53d35b3e30ab65a343e72b41ab70e1224a0e717b5419` | `db01dd1826aa5790bd31c1f912ba7d4beca2e1b826c3528e0e89f743a54521d7` | 2377 | 45 | `79657779d15425b1f01c3fa3e103e9c9496af24ce9ee905624cec0d980a3bdac` |
| `954433c3f98d36c86f59ac297fc6a36e07543e58` | `1b901b17444f9b5c36a8cc14ac3e47d183892402ca4f5dbed830c2e864b916ed` | `js/index-aUng8M0j.js` | `c165d39047efcc02893be6eebe1ee62bc5ba65c4280d7a6681091a4680e15b53` | `d8cc8af4fc97b910ffc4ddfc14e4877e512ffa59fb396aa684604955385b4628` | 2380 | 45 | `8807438e0c8ba00506ea69730660394a1207e7b740bbbe3463dfda45587fd2cc` |
| `bda3d25e2edfd2cf9d98f49cb9ba947e79cdba9a` | `8b1fbcc7b738a122d521acb845844bd012c6fe28c7dfb6488e4165883456221f` | `js/index-Bv39PwfX.js` | `1a18b21374ef680b6311878c22dd2e3eade9bc05acb119099fa9f36985f191d8` | `4e2b199c4d599b72f045b1add2986716622886ede8abdae807a26ab17b68fb3d` | 2382 | 45 | `3ec39f55051f1406b9b35560069701f32a870147a7e3a5f56b3b511462031bb5` |
| `98935f00b71b41bd5252ded1f0dee3a46d3637ff` | `030d1ccd81a795662471b624e132918c548d756f8a9891ea1125e14636a3c26c` | `js/index-DFI7CRxY.js` | `9116c0b1a6823bfb9fb6a20e32fea51f4727b43aca10d05046dad9bb3acb6623` | `6afb2af1cc7d4b3e0c5bbbe06e2c9ff645e069067bb13bc7824f9cc4e5955f88` | 2383 | 45 | `0624eee46960cc80717a4c476a46e576fd65a6fd424d83c25294187c8f54a36e` |
| `3a1e8ecbb6bf7c0b1710f245add0b17a1faa75af` | `710d4089d26f4be84f5cc0f40ff886feb1ed8b84b01787b673872ad52678dc38` | `js/index-BaM2sZKh.js` | `90cf9fe42b529e6594032ab417dc0c094f1fd30415d0a443d51b603d0593b711` | `eaf543eea80fb821932d12c7127e44e9460ad705bf3edb6e5a20e0c8a1cae319` | 2383 | 45 | `288039d4b3f633fbd3d15f10a13a6b358d605e62f3e7b0c7c6b7d2c684daa2bc` |
| `f05ce232484a498e1f6b4e0bc6d07274639bc9a4` | `49a41d1d5c1f4e76adc4edbc1cdfce076e4de910f3014dbe265978990b5219e1` | `js/index-bGZJl_1l.js` | `574b1411636a8e89678790966120a4ed4f696c79ed93c2e26db3d06cdc82f934` | `a919ee612ff773b4f488a6b4a4b976e34e6e7b1859a1077befa127f0a71ec5ce` | 2384 | 45 | `b7e7b03425c9f91d12df70f68658efa60a516f8d793194d3f7edc41c8dd4f630` |
| `912a9614714c74b5ab0bd3c3271475ea9521ec9d` | `10709992b82646922a562df232a23f6a76b6021ebf6957b10d74393779245d14` | `js/index-7QLOoWP_.js` | `67479f84ecafacd364ceb4325bbc20ecdf7ded6bbf3624d46bb398b8acecf4b0` | `341a565387eaba9f4b19257d06d3e28ec081b3bf6ab8e61ba6d5d9bab4ecf14a` | 2384 | 46 | `4b25cf63dbe3f28a213c634afa88f158f685feea1f2f46c354ae2d243c4d484a` |
| `54d7c519884c958f80d82e69ecba732f3f690a18` | `31b11f85a24aba44d0b6367397bf281f9d35bd6b19f743f5e91fbf3dfa49f1aa` | `js/index-CEHyjRxB.js` | `9a2e52dd4797d4e70fad9e1f092c9f9ef1c9e25c3becab718cbb8f4d52df6ba6` | `d7fad60cca43442b4d9ac18e5f083dd45d0798f95b644fe7eab269a3540ab31b` | 2385 | 46 | `ef57a79a35f4a4ffb7c5361f04d94d396209ae4eb182b95a864b6f045138588f` |
| `166f725e9f162e746d0e3707dd993ab75a0961ca` | `eeb35220bd097e61d58cb3882bda6e76176b481f4803f771bba96e4c906c109e` | `js/index-BRe7MBs-.js` | `81e05677baccdf02c81a5e560384f017f3404743fe2cf842298b326307b499ee` | `06ec1078bfe444c8e5de547bb0cb55d71eaf8c9c98f38c9ab877bcb76188ceeb` | 2387 | 46 | `0660d706710f5b11f4b3319e6972ea9c55307c89152cf54a4fc1a7bf5affac0d` |
| `c86a0c7ee062575ece71ea445557b69afa629770` | `35602296f3e93b135e199626657b3a64c70c756d9a6832960ac4557bf2ce7202` | `js/index-qNXb2Zpq.js` | `205fc8dc0d13cb6d55073053cdbaa8c1ddd489134c5da372a0223d84450be155` | `be603a91f49d308fa5230669f1fa734c3bf7580cf6a6718421f44ed109d093fc` | 2389 | 46 | `39477c340f0a3fff4adb6f3288140d10f5e35b0fa0007bfa6df00a989e3e9199` |
| `89d4f854ccf7f8498f8d7eb5dfec4eb7c9b8a62d` | `32d805f1e1e7a7ae6001308cf7b46bb40540e31aa83b757936838224887061f9` | `js/index-D6E-Mb9y.js` | `77e345fc5fed82168a92ad8f13d22de2355626b7b2d4035b1010ced07a190a98` | `a4366934c0ff49beee3c1e1e7b0546f207513483e7f1cfd02ddab7e5ed2ab68f` | 2390 | 46 | `2a945f32061dd13eee11f234c6a42ebc094546c2086810df5e0853f5764abb4b` |
| `ea3bafeddf6ecd7480a651b6d6acd72ebd1681a1` | `8c644e758f0c3c37180da5523c8c6d3460f63e6bd5f5f7415972832b1c5f379f` | `js/index-DD7X-HCj.js` | `781cdbfe99efb2f0d8fcf480ab62d00060fcc38802dfcb99c0d8afd3c28d6cac` | `9e4e78b1ca0b16eeed7444d5c4de9008d52fd7c1a6f8216b6843cff8fa81c854` | 2390 | 46 | `fc51560c6e6453791b198c3b52ffe79c61d1aade4605323752362570bccff971` |
| `97480dfbcd87bb52ea0ab98a7bb38aec42862329` | `cb050ec9a57495de3c97150f43d93eb0652b59ca460eeff1dc3e127d147d849f` | `js/index-Dow5aGnV.js` | `286a8fde36d80d366c3448f39a21736e6c43a83fd2489f955facfa8985ce703e` | `9e4e78b1ca0b16eeed7444d5c4de9008d52fd7c1a6f8216b6843cff8fa81c854` | 2390 | 46 | `4e4df4ca640066e95051fbf68e94d551453a9cdeebe2e0a4cb34cbcccbfcd063` |
| `c63705c3f993d69d69dca89b3db8fe6ed34064d8` | `02b9e70c85c05ac959c4b2828c48aab3acf48443eb87b037b42e742a03255250` | `js/index-CV8GmwTt.js` | `734932aeb5c48ad1c1d43d66a588a381fb7bf833db9790eef68af9c1e3b4bc87` | `a748604ad6cfa1b5b896bcb30b38623381d80491ca5a0e8413568654a9f33a81` | 2390 | 46 | `ef8b0c8baf3e3b4927786cbce25e101b2463cffa625674436ea8ca6294686855` |
| `e7ff0bb6e84624760fe3b50a9230e65a0c2b7222` | `e09f176f6c025bf3eec38cdb71fdf54e0a4f8818cb18b8a15f52dcae27384ef9` | `js/index-CT9c9Fjv.js` | `9894a62c49d71a696d18e55da118965a1500207b41093c336fc8b4c7a76c0382` | `44fb04e3a097e4bc1791340f7cb12fa7f41ef51257173dd2e697ee8a3786d2b5` | 2390 | 46 | `a943de40f723d69e2be86ee1cfd116510cab8a708ec4f9524c929f182fc7d61d` |
| `9cc2e7a03ffbe1ab458d36d20f75cbf785223f27` | `9ac71892d82abba9cb5157c4aebdcdc321d12f91149383f4ae9251e466338265` | `js/index-jNvKW8J8.js` | `8701831f0b5b02c4d0c89b864f7a426e7ba1d1c5f0b42ffe94614ddd50a440b7` | `dd1c64bda4c8b22b7dde038103e4fded631045671125f4f5d4a36d469ee81661` | 2357 | 44 | `c2c271dd26485cf807426144445236e09532bddcf9ac91275335e559d5b17cb4` |
| `619363ec2e08cc600a9fdb599b9c9f7a6fdc066c` | `8753d968f3303d3c4792abbf9eeb382e392dba21ed4765b55bebf8473679175b` | `js/index-CrzCK9is.js` | `cfde781b6870b2cbc094ed1bc9f003a9c4d5b884daf2361893491f3e66865098` | `35bcf247f92b29ef2552cd95fe72287b7e92302fa8e57d873de7e410784f1389` | 2355 | 44 | `565064dcf1a338768967a84d708fe61994b1041228701c49af48b5539c198feb` |
| `5aeaa1c0f3c87d9a529812cdf0937a75a54c8c8a` | `22de8ab110e11b684ba2d09b1163d125e097c3206b0d04f66041dfb7e991a674` | `js/index-Ft-gFfK8.js` | `420190cb50c464e7fc901182e5425bff1422e2234c2906038278cd93c51a04cb` | `db2bafd2074f243ce64da8deb954700acf15d551041f8b64677548454c230767` | 2353 | 44 | `887c8c1ef270458f3c7f948e15134a86481391bce942b03d87c3904b66f71c00` |
| `0a116dc48f8aa8352356eb01c2271a863aa4b5cc` | `87a5fb509a07f2f5f29e5539bb3190821c16fe5dbf940b6b059e6ceed4cdb76c` | `js/index-DtpkXyIo.js` | `17bed351ca4bd3a9f6afc5bb6cae4759f5793dde3734be63482b7860a00ba08a` | `db2bafd2074f243ce64da8deb954700acf15d551041f8b64677548454c230767` | 2353 | 44 | `c864f52e14a35022557aaf6aafb3122a7fc47cab92ade469cb87c1b7156c628d` |
| `d7925c2686f6f61b5ad9aba776fc38a21ab40133` | `5a69d46e864aabe1e1c38562b2d75f749d31dee609d0e2e641463902092838b7` | `js/index-DnB3Wjbq.js` | `0955c4872e61332703b3648879bb2079bb39fcd46c03f09bac36f82364f5fe15` | `db2bafd2074f243ce64da8deb954700acf15d551041f8b64677548454c230767` | 2353 | 44 | `e3a022602237fa1e4deea4eccb6f71bd685611208226147e03bfba6fbde742f6` |
| `869dc93d70416cb814a87879892eb118458bb73f` | `936117f894e7ac6d2a65f18e42226ab2044107b5bd77387cc3eddd7a0e17ced6` | `js/index-CuPrKXxU.js` | `34b1357a6f3b2c6c41ac540e430980f0d4871de1d1e6b0ea5e21d281d44e045b` | `957ec87342375da9f8cd7754d78ee077f0e4ef9bdb7ae9d137ff619586ea3700` | 2353 | 44 | `184494b709c52e2727ed0dfde9a9680c465eca6bce7cc1fa972d08cae3be4fc4` |
| `82380f941acd8d1573bf43f9dddc31ae7696549f` | `93822be0f2f9bcb9cf7a1d6b7a7de70d994c3368e3c6b2a55eca9d9197a2df98` | `js/index-Dz84Y8yf.js` | `d309b4c43aa0bdfc18ca59a478b29e9089d20bb5a2aa14e1fcd919a806a3b1f0` | `61974477b92bb6028cf153b17f2574ce4aacdbbeb74bf8504380b66bf1c41c68` | 2353 | 44 | `3097de0066a5c97386f01a68077cea0fe938e5648c3e5bcaf4429a124f55778f` |
| `1446522ab410367271e2dd078f1ddae1598aa576` | `ab990537a2d6f2688c1cc0782ce59290220601b47cd818feba23d1f8e189be4e` | `js/index-DauwvrhM.js` | `3a4b48e57df87ea8976e9f96b4a2c2e7c31a1c24b715d8c1f4649e4343067588` | `bb49f3b4e00d08c69a78b9487860b098437b498b11d8e2526fb528f3642c2d1a` | 2352 | 44 | `be8f61faeb1e386b9b57344269aa34a7c03214c78f493ca8eb4f85fe80abfeaf` |
| `04c8ec8e655d26233126774c3cca20fd95769e1f` | `691c7a91f49570d6af41d7f027eba530ee52efa32a37dc9513139d8cefb4665f` | `js/index-CZ1qvbop.js` | `937e30c369bc8a9eecaf83e7993a8637ab372f2c9f19def04dbc24472a76d61d` | `ae6c9e9b7a046aabae8fb0054c3dad60d702deb13fc550010de654a88dc8e132` | 2351 | 44 | `66f90610627e634828e66bde3b773859c738fd86bc63b71b6942260fbb25480c` |
| `2ea3cbd5226805d7520c7c2a781fdc228006282a` | `0f6a162ce022dafa64921c49273cdd78f675812bcfd439c626ed0e9041b7cb35` | `js/index-B8Zvw5vj.js` | `6c5f28262281f806f7f8d35b6005cb6ed894f435b3b55269aa60472198edf8d1` | `d4c7d8524ddc7f5a420cf5aba154a00512cc8b8190a118e2f8fe651b582c024f` | 2351 | 44 | `9e4ea9999abea8b4842b8185c0b5fa6d7f2791f1515b75d2960499d182a4b958` |
| `3212b60ffc4301959aac4912ba87d1cc036e02d6` | `731696e906450a8cda9b36831647ddea45598229b66ca2e9d310344415c41770` | `js/index-CQtJlueV.js` | `7c36851fef054f7d7e7219337b7a218c4eabd930833573032444079d0d608ad5` | `a6600fb23126fd10945137560e3a582dffd43cd98c474f6795b54567e6f15d28` | 2350 | 44 | `f414e71507510c36e5f43de8fe85763324496901f8c2653b38743256052bfa46` |
| `84421d5803924464ed56eb78837bab83794416ad` | `9c4a433500e31b3ddac19400b32c7959d053e7e5f31e1c889ec02716aa7def4f` | `js/index-BagosZlu.js` | `da2b80eac901779cc3f373007f67074fb4b0a19076373bdb87afa177654a7ccf` | `d31288ca7e456d22bafd15377441e578234a219b75637d7ace8ddcbbeac4ed58` | 2351 | 44 | `cdba208a6787af8cf9205a0edb3e34e50b935d785e8ce5d02c213c9b74bf6121` |
| `458f0d042fdf794451c4ed5b142666f2ff7219f2` | `5714e037ee81be922e9b57f8798f1989356b077895cfd8610dde8a27e6d33769` | `js/index-Bha9nv8s.js` | `03313fdcf1ea5357fded388e5dfcbfbaf94ddbfcb2f55522f1bae7e20ef26d33` | `cfb73faeddcf1d7c2f677b832f02ffca8a5e0ce5a3e12d3729df2cb4626857eb` | 2350 | 44 | `a1cde5f793168dc88814c5b92756ef3e8b3c7e84688ac3aadbea70da77536d60` |
| `48cc73fd412c98da3732328a4ccaff9f14e1a789` | `568a165c56f6bdf9548b7809f410b72ebe6d436f930ed51707d25430057d1d23` | `js/index-D_Fgvp0O.js` | `4c8d17bc4ec097df90e395837d5fe370f0858471f39ba1592253d565388e24bc` | `f5f879c77c19d4502cea612d5a05c3c8e6b9f2620c6ba8816083d89c7ef99fab` | 2350 | 44 | `5e410f2c9f88706cf4258758ceba18c9f937e570537ccb6d4b8b39df14ca6539` |
| `e289c41d08b63b41f439df04e7dbb5f448f129be` | `e6b5c6705be35045064d7e02b1a7828995009c53b8f73099575c8221bb2b7106` | `js/index-CoGJy4Ui.js` | `257e1f34d66e3fb5577990ff9bf9869040fdfddaf064ab0b87bc885fd4c28d75` | `e56c0db2e7366ae823b9f732a31b2c841caa6624a401ab4195f091d6630eb54c` | 2350 | 44 | `2832878365dbcca64c6784482f07a3032d7e9cd01aabd7dbf4ee644231f64ae3` |
| `177d58f7a090c9f539b6365558264f069cee5969` | `1c46cccdded37ae80f39e3d872e21d79648311a12677a1750a142e074e7c9c35` | `js/index-BXryiUFv.js` | `99b6ba18e41236f7aaa2d14e49009322e1e9f50e34e8eaf3a6ba8e9bfac22dca` | `6501c5105ad86d5841bad9c4705218d4cd06a38120b249018cfc9fa010f373f7` | 2349 | 44 | `a6d9cd3571c3e6e06c2f37aff709d0a920ef806d822523841ca964e6bd4d586a` |
| `80a492e9a790ee4e007c9f507bb2153b340b0132` | `0d4d72721c1fe63a35008d569bd12e2c4f2c02701d3c14159053f607b839f66a` | `js/index-zWcYitrH.js` | `809558b85fea51adefb6883af0bcf913f0406810cc5221b87670c30d94df4b1e` | `97467c478992618752060757c39a8739408c56a009c8b24dcd7e1849390c28ad` | 2348 | 44 | `185319e09e66e8d770556b1e4f65e0c41bda86306005ca4bd83b71cb39341e7e` |
| `a39d580807ecd8510d6b925ed8ace683b93e4f12` | `de752b43bac66058ef5a79540b702faf7984b3fd898fe3bd1f7be6427ebb1af3` | `js/index-Bw9730es.js` | `117e6e0a9b9a600e5140d4cc259cd4a8dfc9a10dd3d4804da461ec2c6971e5a0` | `188a5c2f10516843fb85f1895dca73f728e93932cd0fc45d8bf47e25b0c03664` | 2348 | 44 | `e58bceefabe824d158db7c36eb4c85711df0ff90c7bb2bf9c2c8f456ce2cb2d0` |
| `db7accd838829d47f7fc5b5d982ffd3bbfa5113a` | `a6d7557a8ff61edb2d916641ba9263592828babe6874be90c697fd5d436b194c` | `js/index-CzMLTrOQ.js` | `628bae3f06af6e259c6a8af48a6cef13607a04351a8398303f4bf093d6adc989` | `188a5c2f10516843fb85f1895dca73f728e93932cd0fc45d8bf47e25b0c03664` | 2348 | 44 | `dcc3f9e5972036372ad4c2e3669d65989148d260e85be5ab4ee33ff19e47b9fb` |
| `a1747ec80ae8e1b1adcf1b65506358190dc77605` | `f32797eb0715318c14c861f6001f85d597600be5ea2bb030bcd99920fdcaae68` | `js/index-C20pXu8r.js` | `0209db216687b6c51e791414215824c057ff65a65a7e5d86895920685806fe77` | `5e96c89aa78b7388dfcfc244b4b48100075a111bf22b8605c842901a594d3a2e` | 2348 | 44 | `3c1683d34daa7bd46c00e63ad5df1a28c652d613acaf150f4714b3cc86cd78c6` |
| `59d631b2c9bb3106138cee59abf0a09468d7d0c5` | `3489e5bd95544fa9865531c3b246f68b6ed264de8333972eccadea1b1b14ede6` | `js/index-DkZT6fKW.js` | `7b591fed920669ba8a25b0d0ab4bfa633b88ed6c34d5b1a6634499ccff74ddbf` | `b0ec3736798990ee79e06ccd39b6211ddf9ed2087944d20c69153b7802b9a664` | 2348 | 44 | `26a3aa9bc379eb0a6391ac075230ea551e068a0594d544bed0179d5a7d6d601d` |
| `40e4777f4207f818eaceaa5a5cc6966b9d6ae41d` | `e3b0004b4688abaa11a219cf87e22c583a7106583a15ed5f81a5c69f6f3898ca` | `js/index-Bva6i0uT.js` | `6f7ce791bda7923c6e52504c55b178acf0609cb4ba7b706abae7d0fab0c9dd74` | `25a6fe2f9ab01776b84fafd2bbab74176554f38965c35e225fb9c3f5568c8003` | 2348 | 44 | `2434f6f71602fdc1f052663ed8462c7aa57b7a98d4a9ab63ce2ab180d80db52b` |
| `32246c64e8bdb7e2d5197900bb8888fba4125122` | `9a635038cfc395294f1155fd94f9976095ae5a042e05818adbca32101bde2ced` | `js/index-BBIC3qJd.js` | `b7be7f5f7a6669ab209d229248c3422823570436f20dea1218de48e5b978e1b2` | `57f87eab4a21764bd858b80a53921ff6d66ba459737a9a7384cea748b9dda76e` | 2346 | 44 | `85b4e66441fc4b86ced3ef412e192839ded83036755010cb0fc3fdb69c09a0ae` |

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
