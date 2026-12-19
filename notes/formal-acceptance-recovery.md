状态：draft

# A–F 正式验收取证与独立接续

既有专项执行和取证资料。现行承接工作包为 [W-04](plan-tree/03-04-resources.md#w-04)、[W-22](plan-tree/00-appworks-plan.md#w-22)。

用于 [07-01 跨专题交接](https://github.com/LMSpark/spark-view-vue/blob/8a21ca4c7540e838ef8d77d273131dfc6eb304cb/notes/07-01-plan-appworks-functional-requirements-optimization-handoffs-and-recovery.md) 遇到部署信息、合同或获准样本缺失时的接续。工作包范围、当前状态及正式结果仍由唯一实施台账维护。 [既有验收取证入口](../docs/architecture/appworks-project-planning/project-governance-integration.md#3-既有-af-验收及受阻接续) · [既有任务及取证索引](../docs/architecture/appworks-project-planning/legacy-acceptance-crosswalk.md) · [A–F 前置和证据等级](../docs/architecture/appworks-functional-requirements.md#72-外部前置及验收责任)

## 一、有材料的分项先验

每次先识别缺失的执行域、在服版本、原入口、授权、正式键、终态或下游，再按用例分项选择已经具备材料的一条链。各阶段共用候选时按同一在服版本对账。独立验证某个已确认场景，可采用该场景的正式版本及授权，整组 A 仍按自身出口签收。

| 阶段 | 优先取得的最小正式材料 | 材料齐备后的第一步 | 证据边界与原计划 |
| --- | --- | --- | --- |
| A 部署与入口 | 发布方提供正式部署记录，或确认正式站点、在服构建、获准测试人和原应用直链，由获准人员采集同次入口 HTML、其实际引用的 JS 及同部署 ClassModel manifest。 | 先比对三个入口指纹。获准取得完整包时复算整包；只验在服页面时，对照该入口实际加载的预加载和动态资源。菜单、本人业务首页和直链对账同一原应用正式键、原节点及主场景，留存入口与原生项目键不同时取发布方正式映射。纯导航首页记录零业务读取，沿获准下游取首笔正式查询。原生页核完整 Vue 目标，配置页核原 `nodeId`、`pageId` 和声明场景，生效指针与冷装配沿 F-1 的 AT-17 继续对账。空 URL 节点按同版清单和获准实际宿主逐项复验。 [原生与配置入口](https://github.com/LMSpark/spark-view-vue/blob/8a21ca4c7540e838ef8d77d273131dfc6eb304cb/notes/02-01-plan-appworks-functional-requirements-optimization-enterprise-entry.md#3-a-的菜单首页直链对账) · [空 URL 与原宿主](https://github.com/LMSpark/spark-view-vue/blob/8a21ca4c7540e838ef8d77d273131dfc6eb304cb/notes/02-01-plan-appworks-functional-requirements-optimization-enterprise-entry.md#空-url-节点与实际宿主) | 相对 `/apps/appworks` 只给路由。入口重定向到别的站点、HTML 或资源混版、缺字节或失配时先回发布方定位真实构建。若在服为另一版本，取得该版的可信产物和验收依据。 [原构建及三项指纹](data-space-retirement-ledger.md#appworks-formal-acceptance-resume) |
| B 委派与入口 | 部署方给同一环境、正式部署身份、生效清单版本、完整的应用和正式所有者键、领码稳定租户键及逐应用原操作和当前关系。平台服务方另给无应用域本人入口、治理失效合同及对照身份。 | 先在同一正式部署内按原应用键与稳定租户键逐项对账有效委派。同一项目键在不同部署分别核验。随后在指定执行域内用同企业有权、无权人员对照同一原节点。可先对照该部署已有的同版清单和原部署记录，独立结算原操作及当前关系。正式启用时另验同一部署、现行完整集合及逐应用归属和关系条件。发布前通过的证据仅在仍满足条件时采用。现有 D99 原入驻节点可按原应用和场景另作个人入口只读对照。 | 历史个人目录只覆盖可读应用。整体换版时旧任务须停，升级后按原键继续核解除和回执。撤销后分别核已开治理请求、新治理入口和同项目仍获准的普通业务。AT-05 另核当前人对目标应用的独立新增许可；仅受托管理既有应用且无新增许可时，在正式新增入口核零业务派发。说明书将此分项列入 B，实施台账第 02 包阶段列仍待对账。 [应用新增许可](https://github.com/LMSpark/spark-view-vue/blob/8a21ca4c7540e838ef8d77d273131dfc6eb304cb/notes/02-03-plan-appworks-functional-requirements-optimization-blueprint-and-documents.md#3-应用主记录蓝图与文档) · [治理任务](https://github.com/LMSpark/spark-view-vue/blob/8a21ca4c7540e838ef8d77d273131dfc6eb304cb/notes/02-02-plan-appworks-functional-requirements-optimization-delegation-and-sharing.md) |
| C 企业主数据 | 企业确认一个已认领的正式 HR 项目及一个已获准的组织或任职样本；人员服务方提供正式查询键和持久业务引用的映射及历史约束。 | 先对照企业组织入口与该 HR 项目，在各自获准场景核原键、项目归属和字段投影。HR 部门详情可先按可读上级编号独立取 E2，企业父边另验。人员主档及原部门任职入口分别核许可，缺部门入口或撤回后，保留获准主档并核任职零派发。 [部门上级编号](https://github.com/LMSpark/spark-view-vue/blob/8a21ca4c7540e838ef8d77d273131dfc6eb304cb/notes/02-04-plan-appworks-functional-requirements-optimization-personnel-identity.md#hr-部门详情的上级编号核对) · [人员及原任职入口](https://github.com/LMSpark/spark-view-vue/blob/8a21ca4c7540e838ef8d77d273131dfc6eb304cb/notes/02-04-plan-appworks-functional-requirements-optimization-personnel-identity.md#5-企业任职范围与-hr-原关系)企业目录可独立核实际父子范围和查询时点。先核逐层读取与任职首读的同一层级修订或权威同次范围。识别层间改挂或无法对版时，只保留各次可证结果。已有任职从获准的部门、岗位、人员入口按原关系及归属读回。优先对照同一原任职的空标记和有效状态，并取同编号换档案时可核的正式人员关系映射及有效时点。新增及主兼职另取防重、并发条件及原回执。已有获准报表、历史版本或监控页可独立验当前姓名，按原业务记录对照 wire 与实际字段显示。负责人、审批、报表头与版本、监控分别核实际消费场景与正式模型。跨模型及历史原身份须按服务认可的人员映射及发生时点对账，消费与撤销各按本次许可继续。 [层级与跨模型证据](https://github.com/LMSpark/spark-view-vue/blob/8a21ca4c7540e838ef8d77d273131dfc6eb304cb/notes/02-04-plan-appworks-functional-requirements-optimization-personnel-identity.md#首读层级与跨模型身份) | 历史 `UserIdField → Base_UserInfo.rowid → 任职 UserID` 只覆盖原样本，人员正式查询键 `ID` 继续单列。两次查询各得唯一行仍可能是不同 `ID`。现态只读单列；人员停用或改指后须有原业务记录及原发生时点的权威映射。错项目、同名替代、重复或不可见时停在身份核对。 [负责人原键证据](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-02.md#d99-application-owner-person-key-readback) · [人员及任职接续](https://github.com/LMSpark/spark-view-vue/blob/8a21ca4c7540e838ef8d77d273131dfc6eb304cb/notes/02-04-plan-appworks-functional-requirements-optimization-personnel-identity.md#7-任职状态归属与下游身份复验) |
| D 开通、默认应用与登录 | 已有有效默认应用的获准普通成员可先验冷登录。已有获准企业可先读入驻现态。原次及并发写另需服务方提供跨会话请求关联、初始化终态、配置项条件提交或原子更新及冲突回执。 | 优先复用现成配置。从该成员新会话按认证企业键查询 `tenantEnterprise`，核 `ent_config.defaultApplicationId`、本人正式项目、实际首页和首笔查询。另按原企业键读取入驻状态。两项只读均可复用已有获准记录。开通终态按原任务另验。双入口先核 `loginPolicy` 和 `ent_config.defaultApplicationId` 的字段边界，再获准按两种交错次序写同一企业 `ent_config` 的不同配置项，按原企业键独立回读确认两项最终同存，再以获准普通成员冷登录核最终默认项目和实际落点。 | 历史空配置只证明其目录落点。已有正式登录进入应用列表的烟测只签当次登录与可见目录。原初始化受理及企业已入驻状态分别记录，二者之外仍须按服务正式关联查原任务终态。先后各自回读成功仍可能丢失另一项，须按原企业键核最终同存；受理及 `CheckState=1` 各自登记，当前状态和成员登录各自证明这次读取及此人的实际落点。拒绝回读按正式完整性合同核验。原次开通效力以同一任务终态及实际消费取证。停用前按原企业键复核实际默认引用，仍引用、失权或结果不完整时停用零派发。从普通编辑和原新增弹窗续办分别验。 [停用前复核](https://github.com/LMSpark/spark-view-vue/blob/8a21ca4c7540e838ef8d77d273131dfc6eb304cb/notes/02-03-plan-appworks-functional-requirements-optimization-blueprint-and-documents.md#5-原创建裁决从属续办与当前开通) · [企业入口任务](https://github.com/LMSpark/spark-view-vue/blob/8a21ca4c7540e838ef8d77d273131dfc6eb304cb/notes/02-01-plan-appworks-functional-requirements-optimization-enterprise-entry.md) · [双入口隔离对照](https://github.com/LMSpark/spark-view-vue/blob/eee6bd5de4faf17bbc122b2790de3fa8b65a520b/notes/plan-bounded-delivery-course-correction.md#2026-12-09-受阻链路的推进方案) · [历史设置与冷登对照](https://github.com/LMSpark/spark-view-vue/blob/8a21ca4c7540e838ef8d77d273131dfc6eb304cb/notes/02-01-plan-appworks-functional-requirements-optimization-enterprise-entry.md#2-d-的原键原次和实际落点) |
| E 申请和跨应用共享 | 服务方优先给一笔既有且可披露的原请求、原回执、单次键与三模型映射，以及两侧各自获准的正式按键读取入口。共享另给消费应用正式引用、版本及获准范围，撤销另给原操作合同。 | 可先从「我的申请」独立重开复验获准关系和当前状态。该笔已结案决定由两方各用获准的正式入口按同一单次键与原回执对账，记录各自可读原因。已有共享引用可独立核消费应用的正式查询。正式出口分别验证获准范围、越界、换版及撤销，按已开实例下次访问与新实例各取实际派发和接纳结果。来源侧原回执单列。 [消费端复验](https://github.com/LMSpark/spark-view-vue/blob/8a21ca4c7540e838ef8d77d273131dfc6eb304cb/notes/02-02-plan-appworks-functional-requirements-optimization-delegation-and-sharing.md#7-同域授权变化的请求与实例复验)随后在允许重申后再验下一轮，逐轮核单次申请和原操作关联。同轮竞争及实际撤销独立验收。 | 现有 `bySubmittedId`、`byDecisionId` 只读当前关系，后者在审核页面绑定原办理会话。服务方可用正式原次记录对账；两侧独立回读、原因归源及写入终态分别留证。回执丢失只核原请求，未知零重发。 [申请及共享任务](https://github.com/LMSpark/spark-view-vue/blob/8a21ca4c7540e838ef8d77d273131dfc6eb304cb/notes/02-02-plan-appworks-functional-requirements-optimization-delegation-and-sharing.md) · [两次申请隔离对照](https://github.com/LMSpark/spark-view-vue/blob/eee6bd5de4faf17bbc122b2790de3fa8b65a520b/notes/plan-bounded-delivery-course-correction.md#2026-12-09-受阻链路的推进方案) |
| F-1 页面及专题 | 任一获准非标书正式节点，提供本样本的部署版本、执行域、个人入口及 `rule/script/style/manifest` 四段原指针。Plan v2 的读取端升级与写入条件另给。各资源专题各补原查询、原目标及其正式 owner、回执和消费证据。 | 可先只读冷开一条四段齐全的合格原直链，按原指针核字节、摘要、主场景和实际 DataView。已有旧、新样本可各按获准入口及当时有效指针独立首验，核实际装配和零写入。AW-05 放行写端前，另对同一获准原入口核读取端升级及两版冷开，分别记录当时有效指针、装配和零写入。切换后将旧文件留存单列。仍生效的 v2 工作引用先处理再变更原工作 Plan。获准新发布单列首次的同版来源与条件写入。发布、文件和数据责任方各给原节点条件、快照与 manifest 回执、正式场景原文和模型绑定。首次来源不合格时归档、manifest 和指针均零写入。归档后失配则保留原编号，零指针切换。各专题沿原用例分项恢复。 [新发布停止点](https://github.com/LMSpark/spark-view-vue/blob/8a21ca4c7540e838ef8d77d273131dfc6eb304cb/notes/05-02-plan-appworks-functional-requirements-optimization-runtime-and-publication.md#新候选的来源证明和发布停止点) | 历史 v1 首页冷开只覆盖那个版本和节点。缺个人入口或缺清单指针时零清单及工具读取；指针在而清单文件缺失时只验该次清单读取失败，工具及场景零装配。旧样本按原权限和指针使用。Plan 格式版本与发布清单版本分开。 [发布任务](https://github.com/LMSpark/spark-view-vue/blob/8a21ca4c7540e838ef8d77d273131dfc6eb304cb/notes/05-02-plan-appworks-functional-requirements-optimization-runtime-and-publication.md) · [留存双代验证条件](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-02.md#aw05-plan-view-control-roundtrip-20261128) |
| F-2 审批与监控 | 目录给获准模型原键。原 R16 的六个模型键及四项页面检查按各自当前入口复核。 [R16 逐项复核](https://github.com/LMSpark/spark-view-vue/blob/8a21ca4c7540e838ef8d77d273131dfc6eb304cb/notes/03-04-plan-appworks-functional-requirements-optimization-approval.md#r16-历史异常的逐项复核)监控给本次可读对象 `rowid` 和 `WFMID`。工作台及来源服务方给 `WFOBJ_FLOW_FORM` 逐行正式键、物理唯一性、待办投影和原步骤关系。发布方给本人获准的移动待办与办理节点及场景。审批及历史服务方给动作资格、逐目标裁决、动作适用表单和多表单样本。目录、设计和办理分别提供正式关联、原终态读取和获准写入样本。 | 可先各自复用目录原模型与监控单对象的只读查询。后者在独立 DataSet 按 `rowid` 取唯一行并核 `WFMID`。工作台四模型装配通过后，分别核 PC／移动的登记入口、原待办至正式步骤及当前人的适用动作。已有参与人键为空时，先用正式原关系核权威未分配、不可识别及待核状态，核同一人实际追加或排除。移动待办与办理从已发布且本人获准的独立导航节点取证，核落点导航标记、主／伙伴场景及原待办现时人员关系。移动直达或注入场景的夹具只签各自范围。再核实际表单输入、宿主回调和原服务结果，按原回执核这次保存的模型和规则被办理消费。历史步骤可独立只读。只按端点查询时记录原步骤及实际范围。运行图另取当时执行的设计修订、节点及服务认可的原连线关联。同端点发生换边时，当前边与历史实际执行边分别取证。设计可先按获准原键读现态。数据库原回执、EJ2 原文件终态、工作区实际值及 87F0 当前目录分别对账。文件同目标同字节由另一次写入形成时仍查原次。办理规则采用以旧实例、新实例和办理时换版分别签收。 [设计恢复](https://github.com/LMSpark/spark-view-vue/blob/8a21ca4c7540e838ef8d77d273131dfc6eb304cb/notes/03-04-plan-appworks-functional-requirements-optimization-approval.md#5-设计分项回执回读与实际办理采用) · [移动、表单和参与人恢复](https://github.com/LMSpark/spark-view-vue/blob/8a21ca4c7540e838ef8d77d273131dfc6eb304cb/notes/03-04-plan-appworks-functional-requirements-optimization-approval.md#6-移动交接表单目标与参与人结果) | `WFOBJID` 限定实例，`FORMID` 关联本次表单，逐行正式主键由服务确认。完整详情依赖工作台伙伴，单对象监控读取单列。目录和办理分别核原请求。目录删除另按原行、当前许可、完整引用及原回执复验。仅能读到空目录时保留当次读取，原删除未知只核原次。 [目录删除复验](https://github.com/LMSpark/spark-view-vue/blob/8a21ca4c7540e838ef8d77d273131dfc6eb304cb/notes/03-04-plan-appworks-functional-requirements-optimization-approval.md#流程目录删除的原次和独立读取)审批服务方明确出站场景、原请求关联与原终态，宿主用原实例或获准独立会话对账。前置业务已有独立回执但审批未派发时，先核前置原结果及继续资格，已确认业务零重发。回调收到的参数按实际记录，原命令以实际派发及原回执作准。核验明确确认后只结算原参数，按同一正式对象、原步骤及适用后继独立回读本人待办、已办、详情及监控。加签和撤回按原命令分别核目标新增步骤和原目标结果。待办消失只登记当次观察。确认后读取失败仅重读，未知零重发。AT-14 新发起单列正式创实例入口、原回执及新对象键。 [工作台原次对账](https://github.com/LMSpark/spark-view-vue/blob/8a21ca4c7540e838ef8d77d273131dfc6eb304cb/notes/03-04-plan-appworks-functional-requirements-optimization-approval.md#2-f-2-可独立取证的顺序)实例表单完整非空可先按原行核实际挂载，设计回退另用完整空集及同模型的正式读取取证。 [审批任务](https://github.com/LMSpark/spark-view-vue/blob/8a21ca4c7540e838ef8d77d273131dfc6eb304cb/notes/03-04-plan-appworks-functional-requirements-optimization-approval.md) · [工作台原边界](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-01.md#d99-approval-workbench-source-key-20261125) · [目录原请求恢复](data-space-retirement-ledger.md#flow-model-directory-save-recovery) · [前置业务与命令载荷](https://github.com/LMSpark/spark-view-vue/blob/8a21ca4c7540e838ef8d77d273131dfc6eb304cb/notes/03-04-plan-appworks-functional-requirements-optimization-approval.md#前置业务回执与命令载荷) · [历史连线](https://github.com/LMSpark/spark-view-vue/blob/8a21ca4c7540e838ef8d77d273131dfc6eb304cb/notes/03-04-plan-appworks-functional-requirements-optimization-approval.md#同端点换边的历史步骤取证) |

### AT-01 原注册回执与认证接续

认证服务方分别提供用户注册、企业注册的原请求键、正式回执和服务终态，以及获准的按原键读取入口。先用已有获准样本比对验证码收件身份与用途、原注册裁决、人员与企业正式身份。同账号冷登录只记录 E2 账号可用。原注册裁决按 E3 对账。获准登录时，后续独立登录核该次注册账号和实际范围。企业待审按原状态确认已注册但未建立登录会话。对照否定回执、新登录后才到达的旧注册响应，原认证意图失效时零自动登录派发，原注册未知时零重发。A 的部署入口及 D 的入驻和默认应用按原分项接续。 [02-01 原入口接续](https://github.com/LMSpark/spark-view-vue/blob/8a21ca4c7540e838ef8d77d273131dfc6eb304cb/notes/02-01-plan-appworks-functional-requirements-optimization-enterprise-entry.md#4-隔离复验与原入口接续)

B 的先行只读复验按两个独立入口推进。部署责任方提供一份获准同版清单和两笔已办的原操作，优先选同一当前受托企业但关系版本不同的对照，按原操作及同部署项目分别取得历史及当前状态。平台服务方提供一笔实际在服的无应用域本人入口与原节点，再补同项目有普通业务权限但无治理许可的对照。读取失败、权威空、撤销及迟到结果各留原证据。核无应用域本人入口的正式范围、分段语义和完整性证明。成功包省略分段、字段为 null 或仅有部分投影时，按服务合同判定是否可证为空，未证结果不能据以签收治理撤销。加同登录、同应用且仅治理裁决发生变化的样本，分别核治理旧入口和在途结果、企业内部范围及普通业务导航仍可更新。另取委派版本或等价失效证明，验同节点在两次刷新之间解除并重新受托。只有路由或原入驻场景时先签那次读取，正式治理名单和撤销须按现行服务合同及两类实例独立验证。 [实际启用与投影完整性](https://github.com/LMSpark/spark-view-vue/blob/8a21ca4c7540e838ef8d77d273131dfc6eb304cb/notes/02-02-plan-appworks-functional-requirements-optimization-delegation-and-sharing.md#实际启用与本人入口的证据对照) · [AT-02 分项](../docs/architecture/appworks-functional-requirements.md#at-02-委派清单与管理入口分项)

B 的目录与特殊管理应用分别取证。拟议管理应用先由服务方确认正式应用键、绑定条件及当前人入口，缺条件时保持待核。用同企业无有效管理应用绑定但本人目录入口获准的样本，独立会话从 `/platform` 按本人许可读取，核 `homepage` 无应用执行域及请求不携带 `X-AppId`。特殊管理应用仍按自身绑定和本人许可准入，缺适用绑定时不进入该应用。反向对照已有绑定但当前人无待验目录治理节点许可，该节点仍拒绝，原获准普通目录照常读取。分开记录目录请求、管理应用绑定及个人准入，任一单项证明不能签整个前置 B。 [原 FR-01-02 与目录隔离](../docs/architecture/appworks-functional-requirements.md#41-宿主应用企业与数据空间) · [目录路由身份](../src/platform-adapters/application-access/application-scope.ts#L20)

E 的 AT-04 可先只读核已有直授、原模块和跨企业决定。D99 既有直授以原企业和关系键在独立实例的唯一读取可作历史 E2 对照。模块原查询报告总数 0，不作为撤销或生效状态证明。直授模型的正式元数据缺状态、申请类型和来源企业三字段，正式投影须由服务补齐。服务方给每笔原请求终态及可关联原键，当前关系按各自查询核验。对照原提交未落地而同值或同键缺行由另一笔形成，结论仍待原次。审核另取末次读后同一单次键的条件裁决，加入原取消与审核竞争和同状态不同轮次。每笔操作各核权威结果，重申关联自身新单次键。获准的拒绝原因按该轮原决定读回，区分可读正文、正式确认未填写、受限和原次未证，关系备注及旧初始化错误零代填。只有可见且完整的原次裁决可证明未填写。 [原因对照](https://github.com/LMSpark/spark-view-vue/blob/8a21ca4c7540e838ef8d77d273131dfc6eb304cb/notes/02-02-plan-appworks-functional-requirements-optimization-delegation-and-sharing.md#原决定原因的分项对照)应用撤销分别核原授权回执、同范围替代关系和受影响本人下游。企业入驻、目标应用初始化、租户使用关系、个人导航和正式业务 DataView 分别取证。 [原申请与撤销](https://github.com/LMSpark/spark-view-vue/blob/8a21ca4c7540e838ef8d77d273131dfc6eb304cb/notes/02-02-plan-appworks-functional-requirements-optimization-delegation-and-sharing.md#6-直授模块撤销和审核的原次证据) [AT-04 分项](../docs/architecture/appworks-functional-requirements.md#at-04-办理回执及实际消费分项)

E 的 AT-19 可先读取一笔既有获准业务样本。发布方给 Page05、Page06 的应用、入口和命名视图；Page06 来源企业有权人按原键核决定和权威链，接收方以自身会话查本项目获准投影。来源方的完整原决定和接收方的投影按服务正式关联对账。按同一正式键及各自可读范围对账原回执和独立读取后，可先签原决定。 Page05 先区分版本号定位和原不可变版本键。Page06 的权威链须能对账原请求键及摘要，Page07 另取本次调整与待替换占用的正式关联及修订。 [原对象接续](https://github.com/LMSpark/spark-view-vue/blob/8a21ca4c7540e838ef8d77d273131dfc6eb304cb/notes/06-02-plan-appworks-functional-requirements-optimization-page-and-command-handoffs.md#原版本原决定与原占用)共享服务另给权威现行版本、完整链、补准用或重授、撤销可观测条件及实际裁决，分别验在途、已开页下次访问与独立首读，记录实际派发及消费。点查询、适用期间证明和权威执行时点分别取证；适用限额或排他时由 Page07 企业主管交原调配或释放回执，按正式边界分别查实际取用在结束前、恰好结束及结束后。Page16 知识维护人交业务目录、条目版本、原文和获准范围，消费方可独立验人工取材。Page02 平台发布人交目标企业分发许可、原发布及撤下，目标企业管理员核范围内外；Page19 配置发布人另交配置指针、不可变版本、启停及实际采用证据。历史成果依原采用键及自身当前读取许可回查。 [AT-19 接续步骤](https://github.com/LMSpark/spark-view-vue/blob/8a21ca4c7540e838ef8d77d273131dfc6eb304cb/notes/06-02-plan-appworks-functional-requirements-optimization-page-and-command-handoffs.md#四共享决定现行使用与历史取证) · [同域授权复验](https://github.com/LMSpark/spark-view-vue/blob/8a21ca4c7540e838ef8d77d273131dfc6eb304cb/notes/02-02-plan-appworks-functional-requirements-optimization-delegation-and-sharing.md#7-同域授权变化的请求与实例复验)

F-1 的 Plan 写端现按场景资源选择格式。正式放行前由发布方核对读取端覆盖和写端启用顺序；若同一环境混版，先用各自可核的原版本验证现有读取，再由有权人员确定推广工作令。 [写端按场景取资源](../src/platform-adapters/data-space/runtime-data-set-plan-file.ts) · [生成器按资源选择格式](../packages/spark-data/src/runtime-data-set-plan/builder.ts)

F-1 的 AT-05 先按三个可独立恢复的入口取证。应用服务方提供一笔获准既有应用的主记录、原创建请求及各从属终态，先按正式键核当前关系，再按原操作查历史并核普通编辑与正式续办。原创建和各从属裁决分别按服务关联键取得。当前可读样本优先核同一应用的主记录、三项关系及根类型；用之前读过的关系后来改指、主记录缺失或换域，以及同键现态由另一次操作形成作分项对照。需要续派发时先取得原分项明确未应用或尚未派发的证据及当前条件。 [创建与从属证据范围](https://github.com/LMSpark/spark-view-vue/blob/8a21ca4c7540e838ef8d77d273131dfc6eb304cb/notes/02-03-plan-appworks-functional-requirements-optimization-blueprint-and-documents.md#5-原创建裁决从属续办与当前开通)

应用创建续办另用同一原实例、同 owner 的新页面和独立服务会话三份证据。独立会话需以服务原请求关联取主记录及各原分项裁决，验证当前人查证和继续许可，普通重开可先独立签本次现态。 [原创建实例及重开](https://github.com/LMSpark/spark-view-vue/blob/8a21ca4c7540e838ef8d77d273131dfc6eb304cb/notes/02-03-plan-appworks-functional-requirements-optimization-blueprint-and-documents.md#6-创建原实例及正式重开)

发布方给同一原节点的获准在服入口与原指针，独立冷开核场景和首笔查询。文档及 Agent 服务方可先按获准原项目读取一笔绑定、正式附件键及同一 turn 的实际接纳，另对账运行输入、工具实际读取和产物采用的同一附件版本。已有导出样本另给原请求、任务终态、任务实际采用的源版本、文件键及当前读取许可。同项目同类两笔各自取原键；HTTP 与业务回包冲突只核原次权威结果。独立会话模拟断线后零新派发恢复原结果，普通通知或目录缺行按实际读取记录。需要新派发时按正式合同、当前许可和原证据恢复。 [DX-18 专项复验](https://github.com/LMSpark/spark-view-vue/blob/8a21ca4c7540e838ef8d77d273131dfc6eb304cb/notes/02-03-plan-appworks-functional-requirements-optimization-blueprint-and-documents.md#本次附件与导出实际采用的版本) · [AT-05 分项验收](../docs/architecture/appworks-functional-requirements.md#at-05-应用创建蓝图运行与文档分项)

F-1 的 AT-11 Excel 可先分别核原方案采用的模板及一笔获准历史导入。文件和数据空间责任方给原方案、正式文件与修订、版式和规则来源。导入责任方给权威原请求、已执行规则或即时快照、逐表行结果、业务主键及原件归档定位。先冷开原行和归档字节。模板发布与方案编码分别核原回执及当前采用关系。适用普通或版式出件另取获准入口、实际模板及版式、原运行和生成工作簿，独立核原数据与单元格。导入方明确客户端拒绝、服务准备副作用、业务行、账本与归档的正式状态。适用业务编码和作废各沿自己的合同，先前成功的分项保留原证据。 [AT-11 Excel 接续步骤](https://github.com/LMSpark/spark-view-vue/blob/8a21ca4c7540e838ef8d77d273131dfc6eb304cb/notes/04-02-plan-appworks-functional-requirements-optimization-excel-import.md#模板实际导入与归档复验)

F-1 的 AT-11 JSON 和通用文件可分别首验。JSON 先用已获准原登记和非空正式消费模型核原正文、绑定与完整业务查询。文件与登记责任方补各自原次终态、规范化目标及正式版本条件，已有原回执可按原键只读对账。整定义移除另取覆盖同址别名和持久消费者的正式引用及服务端条件。通用文件用企业域及应用域的获准对照，核正式原登记、版本和实际打开的原字节。按 ACK、首次验字节、回列和实际打开分别核时点，回列同名时另核实际版本。原拒绝与后来同名缺失分别记录。 [JSON 与通用文件接续](https://github.com/LMSpark/spark-view-vue/blob/8a21ca4c7540e838ef8d77d273131dfc6eb304cb/notes/04-01-plan-appworks-functional-requirements-optimization-json-files.md#3-正文到登记消费与删除的接续)

F-1 的 AT-11 PDF 先向文件与任务责任方取一笔获准历史。按原人、租户、应用、原请求与任务双键读取接纳及结果。能取到原 ACK、正式文件版本、实际规则与原 ZIP 成员时逐项核对。上传、任务接纳与实际结果分别签收。首件确认后仍有未派发原件时，先按原 ACK、待发项和许可核原上传。未初始化时无任务键，正式接纳另核状态值。历史暂不可读时，可先向任务方查原键及获准恢复入口；业务 404 保留实际读取结果。文件与任务责任方再明确派发后取件条件、各阶段限制、正式状态及接纳数和处理数。需要新写入时按原工作包和授权安排。 [PDF 执行与历史接续](https://github.com/LMSpark/spark-view-vue/blob/8a21ca4c7540e838ef8d77d273131dfc6eb304cb/notes/04-03-plan-appworks-functional-requirements-optimization-pdf-inspection.md#上传证明实际派发与历史裁决)

F-1 的 AT-12 可先验两类既有只读样本。接口责任方给一笔有权读取的原服务请求、终态与结果键，从新实例核实际结果。渠道责任方可分别给两条接续。其一给原申请、属主账号和精确部署引用，按各自正式模型冷开。其二独立给原账号、生效绑定及获准目标应用。目标未获正式映射或读取被拒时，只登记实际读取到的原账号、绑定键、用途和状态，运行绑定与业务应用分项保持待验。后续按服务确认的目标应用键和当前人权限，冷开验证本人导航及首笔查询。绑定、变更和撤销各按原操作取正式回执。另由接口责任方提供适用的旧名迁移、实际寻址及同名字段协议。渠道方按当次过滤和授权分别证明候选及关系回包的原身份。视频号先用已获准的专用和运营号样本核独立读取；完整性、排序及适用挂载分别由资源方提供合同。概览另按原空间补模型、Plan、微信和抖音各自阶段材料。G-12 的四宿主、概览与 AT-16 日志分别按本人节点和实际装配签收。已知路由或单页只证明该范围。 [日志分支](https://github.com/LMSpark/spark-view-vue/blob/8a21ca4c7540e838ef8d77d273131dfc6eb304cb/notes/03-05-plan-appworks-functional-requirements-optimization-operations.md#恢复原登记和日志独立读取复验)新增采样、安装、审批、部署、绑定或撤销仍需各自适用的合同和授权。 [AT-12 接续步骤](https://github.com/LMSpark/spark-view-vue/blob/8a21ca4c7540e838ef8d77d273131dfc6eb304cb/notes/04-04-plan-appworks-functional-requirements-optimization-service-channels.md#原调用原关系和实际消费复验) · [接口与返回范围复验](https://github.com/LMSpark/spark-view-vue/blob/8a21ca4c7540e838ef8d77d273131dfc6eb304cb/notes/04-04-plan-appworks-functional-requirements-optimization-service-channels.md#接口寻址改名与渠道返回范围) · [D99 原关系读回与目标 403](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-03.md#d99-miniapp-runtime-binding-target)

F-1 的 AT-13 可先复验一个已获准报表的原头、启用版本和空间引用，并按原头及各自版本键核目录标签、归属及启用状态。先从已有样本读取 `useStatus` 和版本 `State` 的各自现态，待报表服务方提供正式状态值域与运行准入合同，再核头状态变化对新开、已开及在途的实际效果。历史产物沿原请求独立验权。 [目录与使用状态](https://github.com/LMSpark/spark-view-vue/blob/8a21ca4c7540e838ef8d77d273131dfc6eb304cb/notes/04-05-plan-appworks-functional-requirements-optimization-report-runtime.md#目录版本标签与报表使用状态)留存三条样本中空间选择视图未读到原空间，应由数据空间责任方按同键查实际归属和当前人许可。可单独复验已有改归属样本的原头、旧／新应用和仍保存的版本、空间引用，实际消费按目标应用的当前人正式权限另验。已有单版本或整报表删除样本可按原回执和正式键核原次结果；再次实写另取完整引用或版本范围、服务条件及授权。设计、查看和模板 owner 合同明确后，先取同版本已有模板及独立获准消费域，按正式空间定位业务命名 DataView，对账设计快照、原参数和本次授权查询。若有获准既有产物，沿原运行关联实际 Blob，或沿原请求查正式结果键及不可变文件修订，再独立打开。已有同名同摘要的产物各核其原操作。引擎实际装配、预览和导出另验。正式运行按引擎实际接纳的 DataView、原行及字段核等量异键。 [引擎实际输入](https://github.com/LMSpark/spark-view-vue/blob/8a21ca4c7540e838ef8d77d273131dfc6eb304cb/notes/04-05-plan-appworks-functional-requirements-optimization-report-runtime.md#实际渲染输入与出件) DOCX 合并由报表服务方另给正式部署、原业务键、明确执行域和原请求状态，独立验证生成文件的定位。 [AT-13 接续步骤](https://github.com/LMSpark/spark-view-vue/blob/8a21ca4c7540e838ef8d77d273131dfc6eb304cb/notes/04-05-plan-appworks-functional-requirements-optimization-report-runtime.md#报表模板查询与产物复验) · [版本与派发复验](https://github.com/LMSpark/spark-view-vue/blob/8a21ca4c7540e838ef8d77d273131dfc6eb304cb/notes/04-05-plan-appworks-functional-requirements-optimization-report-runtime.md#版本条件模板写入与原产物)

F-1 的 AT-16 可先分别核获准 BUG、缓存原行、恢复记录及日志读取。BUG 先核原问题键和当次处理人候选；已有原修改回执时，能独立对账实际字段与当前行。监控先核获准原对象，摘要、步骤与待办按正式节点关系取证，办理步骤沿 F-2 独立核许可。缓存责任方区分传输前明确未发与已发未知。恢复责任方给实际来源与登记目标的映射、原登记键、`data_id`、允许撤销的状态及独立原业务读取。已恢复列表只验当前筛选。日志发布方给原授权节点、正式场景和队列同源映射，数据责任方分别给搜索、原 TraceId 和队列采样的正式身份、字段及完整性合同。适用导出另核原动作许可、选择范围和本次产物；缺正式入口时只签已证的只读范围，待验导出。 [日志导出复验](https://github.com/LMSpark/spark-view-vue/blob/8a21ca4c7540e838ef8d77d273131dfc6eb304cb/notes/03-05-plan-appworks-functional-requirements-optimization-operations.md#日志导出的实际范围与产物) 若从客户端诊断反查，按发布方和日志服务方确认的同次正式收录、可读权限及 `requestId` 到 `traceId` 关联接续。缺关联时保留诊断待核。 [原请求证据](https://github.com/LMSpark/spark-view-vue/blob/8a21ca4c7540e838ef8d77d273131dfc6eb304cb/notes/01-03-plan-appworks-functional-requirements-optimization-quality-evidence.md#nfr-05-原请求与日志证据)具备哪条只读证据先独立核哪条。 [AT-16 接续步骤](https://github.com/LMSpark/spark-view-vue/blob/8a21ca4c7540e838ef8d77d273131dfc6eb304cb/notes/03-05-plan-appworks-functional-requirements-optimization-operations.md#恢复原登记和日志独立读取复验) · [运维复验](https://github.com/LMSpark/spark-view-vue/blob/8a21ca4c7540e838ef8d77d273131dfc6eb304cb/notes/03-05-plan-appworks-functional-requirements-optimization-operations.md#恢复来源缓存派发与监控节点)

F-1 可用一笔已获准、含多个原目标的数据库批次先核公共保存合同。数据服务方给原请求关联、派发边界、正式模型及动作到回执分项的映射、各原目标的权威终态，以及适用新增的正式键映射或删除裁决。同键异模型、范围外动作与状态冲突先对账原回包及权威解释。独立读取者按自己获准的原键和字段读取现况。只有现态样本时可单独签其读取范围。定义采用另取可读原对象和适用版本，覆盖查询换过滤、无匹配、读取失败及另一次操作形成相同现值。原删除及适用布局首发依权威原目标结果，采用当前图单列。文件和命令按各自 owner 确认内容身份或原任务，不把数据库对照外推。 [原批次与定义采用接续](https://github.com/LMSpark/spark-view-vue/blob/8a21ca4c7540e838ef8d77d273131dfc6eb304cb/notes/01-02-plan-appworks-functional-requirements-optimization-save-and-recovery.md#回执归属与采用后的写入边界) · [AT-07 分项](../docs/architecture/appworks-functional-requirements.md#at-07-原批次与当前结果采用分项)

F-1 的 AT-17 先恢复内置 Agent Definition 的只读链。2026-11-25 留存两域四次在目录 `1003` 停止，未发 Definition 正文读取。平台文件和发布责任方给出在服构建、获准应用、两条内置引用与正式可读目录的映射。先分别核同键 Definition 正文、原字节摘要和宿主实际注册，再按授权补首发、更新条件与原请求回执。应提供正式目录与内容 ID、来源设计的对应关系，并核实际 ClassModel。可独立用留存旧页面清单先证实当前获准调用，缺历史 `call` 时另向发布方取原蓝图目标及入参。页面设计工具文件、场景定义以及适用正式业务命令各收自己的证据。页面归档责任方补原请求与不可变归档版本，文件责任方补 Definition 条件更新和按原请求的终态读取。匹配候选、提交或原基线的字节只记录当前读取，待核候选保持原指针。可先用已有已确认指针验证独立冷开初始化和实际结果消费。 [AT-17 接续步骤](https://github.com/LMSpark/spark-view-vue/blob/8a21ca4c7540e838ef8d77d273131dfc6eb304cb/notes/05-02-plan-appworks-functional-requirements-optimization-runtime-and-publication.md#五agent-定义交付与消费) · [05-02 专项复验](https://github.com/LMSpark/spark-view-vue/blob/8a21ca4c7540e838ef8d77d273131dfc6eb304cb/notes/05-02-plan-appworks-functional-requirements-optimization-runtime-and-publication.md#六归档原回执初始化与-definition-更新)

F-1 的 Agent 首稿与整目录删除分别补原命令与只读接续。先取获准同版本的原应用、目录键、已存设计或 Definition 及可授权引用，保留两域四次业务 1003 与精确文件 404 的区别。首稿按服务条件核双文件、原创建及独立重开，Definition 首发仍走下一次正式动作。退役按服务认可的原文件版本及引用条件核分项删除、原请求终态和完整父目录，分别验仅文件缺失、空目录仍列出、同名换版和其他操作形成相同缺失。文件责任方提供原回执及新宿主可读结果，已开宿主和历史按合同另验。缺服务条件或写入授权时继续核已有读取，已发未知只查原请求。 [第 20 包 Agent 生命周期](https://github.com/LMSpark/spark-view-vue/blob/8a21ca4c7540e838ef8d77d273131dfc6eb304cb/notes/05-02-plan-appworks-functional-requirements-optimization-runtime-and-publication.md#五agent-定义交付与消费)

F-1 的 AT-17 也可先核留存旧发布的物理来源。发布方和数据空间责任方给同一原指针的快照、正式模型及发布时物理来源证据。旧清单无模型摘要时，当前装配可先按当前获准模型签收，历史来源与经批准迁移另订证据。固定 Plan 用实际分组派发和适用查询图核模型摘要的解释口径。原生伴随页按自己的登记与场景独立验收。 [读端来源对照](https://github.com/LMSpark/spark-view-vue/blob/8a21ca4c7540e838ef8d77d273131dfc6eb304cb/notes/05-02-plan-appworks-functional-requirements-optimization-runtime-and-publication.md#留存发布与原生伴随页的来源证据)

F-1 的 AT-17 若原指针确认而首次回读或菜单刷新失败，发布方先交原请求、原节点、原四段指针及回执。读到不同指针时，核同一节点的正式改指记录。原回执保留在原发布，当前冷开按已证生效的后继指针另验，分别核实际指针、场景和首笔正式 DataView。归档和指针写入零新增派发。已开页与独立新开各取相应时点的当前可访问结论。 [指针及入口接续](https://github.com/LMSpark/spark-view-vue/blob/8a21ca4c7540e838ef8d77d273131dfc6eb304cb/notes/05-02-plan-appworks-functional-requirements-optimization-runtime-and-publication.md#指针已确认但正式入口尚未接续)

F-1 的 AT-18 先分别复核既有获准移交、制件、原递交与截止样本。发布方和任务责任方补原 Page08、原编制任务版本及签收、冻结基线与指定 Page11 草稿的正式映射。发布方另给 Page09 已获准入口，分析负责人给现行通知、期限与答复范围，项目负责人给通知所涉阶段的实际选版与应交义务，并交前后清单继承、未决原键及接收签收。内容责任方补原草稿版本、固定基线、冻结批次及 `inputSnapshotHash`，分别取当前分册、首次候选及原采用回执和新头。制作人给原任务、实际采用的修订与模板、应制范围及分项结果。文件登记人与命令服务方给选择引用的实际类型、同一次原制作或签署、正式登记版本及可独立重开的原实件。计价经办人补导入版到复算输入与批准的关系，纸件责任人补见证和应交份数。交付负责人给原冻结、装封与分包另封对应及跨渠道应交全集，验签人与放行人对证签署要求名单、每个目标及最终包。命令服务方按原键给实际锁定的待发记录，核批准修订、包 ID、包摘要、选件摘要及适用栏位版本。渠道与对账方给原动作、适用撤回目标、原上传、正式提交所选版本及实发对象，独立标识补同次转换或加密的正式映射。接收方给各原凭据及出具方、实际对象和同次操作。对账人按原轮次、阶段、截止键及渠道全集取原应交义务，逐项对证同批覆盖与正式裁决。更正时取原时点及补证后可追溯裁决，保留早期判定和更正出处。原包和栏位按同批证据核验。开启组织方核同次解密输入、输出和实际开启对象，评审方给包级准入、评分实用版及分项依据，结果跟踪人补本主体、整轮终止和更正的完整原件。对账人与业务复核人交原义务差异、已核检查、原问题版及改后证据，命令服务方核原请求与实际追加处置。由原消费者独立重开确认受影响范围及仍存阻断。受控 AI 先由发布方与宿主方给同一部署和原实例的正式发布 Definition（文件修订或摘要）、实际 ClassModel 版本、原宿主调用及 binding。服务与数据空间方再补同次调用的唯一命令 owner、原请求终态以及业务采用证据。可先独立核 E2 发布和宿主对账。G-19 的 Page18 原样本仅证明该次缺命令 owner。Page12／13／15 中依赖同一派发适配的具体平台写入另核各自获准实例、正式 owner 和适用 Agent 注册；获准历史只读、人工办理、渠道和阶段裁决分项可先取证。 [正式命令接续](https://github.com/LMSpark/spark-view-vue/blob/8a21ca4c7540e838ef8d77d273131dfc6eb304cb/notes/06-02-plan-appworks-functional-requirements-optimization-page-and-command-handoffs.md#六正式-agent-definition-与命令交接) · Page19 二期启停沿同一原操作核配置指针及不可变版本，分别核新选择、锁定未执行与已执行的实际采用；与 E 共用原证据，各自结算适用分项。 [Page19 配置启停](https://github.com/LMSpark/spark-view-vue/blob/8a21ca4c7540e838ef8d77d273131dfc6eb304cb/notes/06-02-plan-appworks-functional-requirements-optimization-page-and-command-handoffs.md#四共享决定现行使用与历史取证) · [首稿与当前分册](https://github.com/LMSpark/spark-view-vue/blob/8a21ca4c7540e838ef8d77d273131dfc6eb304cb/notes/06-02-plan-appworks-functional-requirements-optimization-page-and-command-handoffs.md#固定首稿当前分册及后续采用) · [原制件取证](https://github.com/LMSpark/spark-view-vue/blob/8a21ca4c7540e838ef8d77d273131dfc6eb304cb/notes/06-02-plan-appworks-functional-requirements-optimization-page-and-command-handoffs.md#原制作任务文件登记与实件核验) · [原冻结与验签取证](https://github.com/LMSpark/spark-view-vue/blob/8a21ca4c7540e838ef8d77d273131dfc6eb304cb/notes/06-02-plan-appworks-functional-requirements-optimization-page-and-command-handoffs.md#原冻结装封范围与最终验签) · [原材料取证](https://github.com/LMSpark/spark-view-vue/blob/8a21ca4c7540e838ef8d77d273131dfc6eb304cb/notes/06-02-plan-appworks-functional-requirements-optimization-page-and-command-handoffs.md#原递交材料与实发版本) · [回执及裁决取证](https://github.com/LMSpark/spark-view-vue/blob/8a21ca4c7540e838ef8d77d273131dfc6eb304cb/notes/06-02-plan-appworks-functional-requirements-optimization-page-and-command-handoffs.md#原回执配对义务范围与历史裁决) · [开启及阶段取证](https://github.com/LMSpark/spark-view-vue/blob/8a21ca4c7540e838ef8d77d273131dfc6eb304cb/notes/06-02-plan-appworks-functional-requirements-optimization-page-and-command-handoffs.md#实际开启包级准入与阶段结果) · [问题及处置取证](https://github.com/LMSpark/spark-view-vue/blob/8a21ca4c7540e838ef8d77d273131dfc6eb304cb/notes/06-02-plan-appworks-functional-requirements-optimization-page-and-command-handoffs.md#原问题复验处置与下游采用) · [后续来件和移交取证](https://github.com/LMSpark/spark-view-vue/blob/8a21ca4c7540e838ef8d77d273131dfc6eb304cb/notes/06-02-plan-appworks-functional-requirements-optimization-page-and-command-handoffs.md#后续来件阶段选版与本轮移交) · [原调用和命令接续](https://github.com/LMSpark/spark-view-vue/blob/8a21ca4c7540e838ef8d77d273131dfc6eb304cb/notes/06-02-plan-appworks-functional-requirements-optimization-page-and-command-handoffs.md#六正式-agent-definition-与命令交接) [AT-18 分项](../docs/architecture/appworks-functional-requirements.md#at-18-原交接递交与截止分项) · [06-02 专项复验](https://github.com/LMSpark/spark-view-vue/blob/8a21ca4c7540e838ef8d77d273131dfc6eb304cb/notes/06-02-plan-appworks-functional-requirements-optimization-page-and-command-handoffs.md#五原任务签收原操作与截止效力)

F-1 的 AT-06 关联查询可先取一个已获准的命名父视图和其直属子模型。数据服务方分别给原路径、当前执行域、已知匹配与不匹配对照、子集合缺失／显式空的口径及各层正式权限。另核子行中声明成员缺失或为显式 null、每层已读范围及整棵响应预算。获准操作者以原父入口复验真实失败恢复，子表另对账未知总数及新结果显示。当前只读预览与历史原生定义的证据各记实际覆盖。工作 Plan 或发布候选要另给实际来源和指针，独立重开验证根请求及子结果绑定。发布方与数据空间责任方按原正式定义确认显式字段、来源入参、可省略标量及实际筛选派发。当前配置页新发布逐场景取正式工作定义。先对账获准正式原文、工作 Plan 与生效发布的来源修订。数据方补模型、字段及适用关系的同版来源证明，复核原投影字段 ID、别名和有效主键。另验实际去重请求、双父过滤、稳定关系及子视图显式手动查询时换父零自动派发。更名先查同一正式模型在场景、工具和生效清单的引用，原资料只读可先签，写入及原指针条件由发布和文件责任方确认。仅有工作 Plan、本地缓存或原生入口登记时，分别核定可证明的来源范围。 [Plan 保真分项](../docs/architecture/appworks-functional-requirements.md#at-06-plan-保真与发布分项) · [来源修订及实际派发](https://github.com/LMSpark/spark-view-vue/blob/8a21ca4c7540e838ef8d77d273131dfc6eb304cb/notes/05-01-plan-appworks-functional-requirements-optimization-data-space-design.md#同版元数据正式字段与手动查询) · [关联查询复验](https://github.com/LMSpark/spark-view-vue/blob/8a21ca4c7540e838ef8d77d273131dfc6eb304cb/notes/01-01-plan-appworks-functional-requirements-optimization-invocation-and-permissions.md#四关联查询与派生子结果复验) · [字段和重试对照](https://github.com/LMSpark/spark-view-vue/blob/8a21ca4c7540e838ef8d77d273131dfc6eb304cb/notes/01-01-plan-appworks-functional-requirements-optimization-invocation-and-permissions.md#子字段整树上限与标准表恢复)

F-1 的 AT-07 可先复用一条既有获准规则和它实际绑定的字段，按维护人及消费人各自身份取原规则、引用和实际查询证据。规则改删另由平台服务方给完整引用、正式条件、原回执读取及获准样本。适用导出另由该出口责任方给已部署入口、模板或定义版本与可按原范围复核的产物。已有局部引用和样例结果可先签各自只读范围。G-13 另取同原规则的明确缺件、拒绝或查询失败与合法内置规则的正式解释。只验已获准原字段、组件和适用产物，缺正式运行合同的分项保留待验。 [AT-07 脱敏复验](https://github.com/LMSpark/spark-view-vue/blob/8a21ca4c7540e838ef8d77d273131dfc6eb304cb/notes/02-02-plan-appworks-functional-requirements-optimization-delegation-and-sharing.md#5-at-07-脱敏规则和实际生效复验)

AT-07 的聚合分页可先验同一获准模型上的一个统计命名视图。数据服务方给当次执行人、正式模型键、原筛选及预期可对账结果，说明 `Count` 口径、分组键和跨页快照条件。用同一结果另核现有预览。实际发布消费仍需要 F-1 的已发布节点、Plan 来源和同版实际运行请求，设计预览可以先独立签收。 [聚合和分页复验](https://github.com/LMSpark/spark-view-vue/blob/8a21ca4c7540e838ef8d77d273131dfc6eb304cb/notes/01-01-plan-appworks-functional-requirements-optimization-invocation-and-permissions.md#三正式聚合分页及发布复验)

F-1 的 AT-08 可先并行验既有物理对象和字典消费。数据库责任方给获准库、适用 schema 或限定名、原目录键、正式模型键和可区分的业务样本，优先分别核同库异 schema 同名与异库同名。目录样本先签当次目录读取。随后取得原目录与实际查询目标的对应、字段完整性及物理回包授权投影口径。登记归因另取原操作、正式目录对象及适用物理效果。已确认复制优先按正式新表键只读核验，另取建模派发时的原源版本裁决或获准冻结合同。字典责任方给原定义、原条目、已保存映射或模型和有权独立重开的消费入口，覆盖同名来源和同值条目。新写入、DDL、整删另取正式条件合同、原回执和授权样本，跨应用换版及撤销由 E 取证。 [AT-08 分项](../docs/architecture/appworks-functional-requirements.md#at-08-物理来源与字典消费分项) · [物理来源对照](https://github.com/LMSpark/spark-view-vue/blob/8a21ca4c7540e838ef8d77d273131dfc6eb304cb/notes/03-01-plan-appworks-functional-requirements-optimization-database-objects.md#at-08-物理来源交接复验)

F-1 的 AT-09 分别取既有获准维度结果和既已领码的原业务对象。维度服务方给正式来源提交、当前指针、对应结果版本及明细／事实／身份关联。优先将一笔当前和一笔历史提交在各自权限下由实际命名 DataView 独立读回。适用时用同次版本证明或查询前后指针对照。受保护绑定修改和策略递增另取写入时并发裁决。编码服务方给实际原请求、正式账本关联、采用规则及原字段回读。仅给流水时先签初始化可读范围。正式条件启用、实际新领码、定义撤下仍按各自正式操作及授权恢复。规则启用可先只读核现行事件合同、锚点和实际规则账套。实写另取正式条件，分别验明确零派发后锚点有效期变化、已发未知和存量子项账套的实际采用。维度跨应用消费及撤销沿 E 的同域样本验证。 [AT-09 分项](../docs/architecture/appworks-functional-requirements.md#at-09-维度结果与编码凭据分项) · [维度读取与版本对照](https://github.com/LMSpark/spark-view-vue/blob/8a21ca4c7540e838ef8d77d273131dfc6eb304cb/notes/03-02-plan-appworks-functional-requirements-optimization-reference-data.md#台账范围策略版本与业务结果)

F-1 的 AT-10 可从一个已获准的逻辑视图及其消费端，或一个已有工作流定义及相关历史，各自独立开始只读首验。逻辑视图先按同一原 `viewId` 核目录、正文、参数和输出登记，获准消费者用原映射核实际调用。服务方明确未设计与读取拒绝的判别、原请求终态以及输出派发时的正式设计版本条件，另核源接口入参和本视图名称引用。已有获准工作流可先对原参数键、开始输出名和实际持久后继引用逐项读回。实写另取定义条件、引用裁决及独立执行合同。可先向工作流责任方取一笔已受理原事件或原执行记录，核事件键、原执行键、实际定义修订、选边和后继已用结果。只给配置或目录样本时，先签对应读取。原次未知从正式关联恢复，零新增 POST。普通节点已删而布局冲突时，先核保留节点、关系和新布局，只有条件明确的未派发布局阶段可以继续。拿到同域原键、部署版本和各自的正式原回执后，复用既有样本核原操作。需要新验证整项删除时，另取得完整引用、条件裁决及获准隔离样本。单行、子节点或旧夹具清理只计自身分项。 [逻辑视图专项复验](https://github.com/LMSpark/spark-view-vue/blob/8a21ca4c7540e838ef8d77d273131dfc6eb304cb/notes/03-03-plan-appworks-functional-requirements-optimization-logical-view-workflow.md#设计回读原次结算与入参交接) · [触发执行与后继结果](https://github.com/LMSpark/spark-view-vue/blob/8a21ca4c7540e838ef8d77d273131dfc6eb304cb/notes/03-03-plan-appworks-functional-requirements-optimization-logical-view-workflow.md#触发执行与后继结果) · [两类整项删除的取证与恢复](https://github.com/LMSpark/spark-view-vue/blob/8a21ca4c7540e838ef8d77d273131dfc6eb304cb/notes/03-03-plan-appworks-functional-requirements-optimization-logical-view-workflow.md#两类整项删除的取证与恢复)

F-2 的 AT-14 若原审批已确认但成功回调失败，保留原回执，获准人员按原对象和步骤恢复读取。 流程模型目录若原保存已确认但原键读回待办，先按原模型键和原回执核可用的只读接续。主动关页的保护及撤权后的独立重开分别验证，目录重开可见的同值只签当次读取。 [实例释放复验](https://github.com/LMSpark/spark-view-vue/blob/8a21ca4c7540e838ef8d77d273131dfc6eb304cb/notes/01-03-plan-appworks-functional-requirements-optimization-quality-evidence.md#nfr-04-实例保留释放与独立重开)回调内若含独立业务写入，按其 owner、原请求及正式回执核验；原命令和前置业务保存均零重发。原办理资格失效后，原次核验还须具备当前只读许可。设计侧原数据库已确认而文件尚未派发时，先签数据库原回执和文件零派发；按原文件目标、基线、当前草稿及许可另行确认显式继续。 [办理接续](https://github.com/LMSpark/spark-view-vue/blob/8a21ca4c7540e838ef8d77d273131dfc6eb304cb/notes/03-04-plan-appworks-functional-requirements-optimization-approval.md#4-原表单读取动作资格和核验后交接) · [设计接续](https://github.com/LMSpark/spark-view-vue/blob/8a21ca4c7540e838ef8d77d273131dfc6eb304cb/notes/03-04-plan-appworks-functional-requirements-optimization-approval.md#5-设计分项回执回读与实际办理采用)

## 二、先运行本地产物对照

### A 的留存对照与正式部署关联

| 留存证据 | 可确认的范围 |
| --- | --- |
| 三远端原引用及候选文件 | 按[实施台账的构建指纹](data-space-retirement-ledger.md#appworks-build-digests)选完整产品提交。Git 交付、构建字节相符、在服版本和本人可进入分别取证。 |
| 原目录及个人入口 | 2026-12-10 从正式 `Base_AppSystemList@form` 按原应用键读到 `WebUrl=/apps/appworks`，只签该次正式登记读取。`607523774` 的首页、直链、授权撤下及错误主场景路径来自隔离浏览器，实服业务请求为零。留存 `WebUrl` 的 `appworks` 与同次获准登记的应用正式键不同，前端原生路由会按路径段精确查项目。发布方给正式入口到原项目的映射和获准原直链。个人菜单、实际主场景及首笔业务查询依同部署另取证。 [目录证据](data-space-retirement-ledger.md#appworks-formal-acceptance-resume) · [同一人入口对账](https://github.com/LMSpark/spark-view-vue/blob/8a21ca4c7540e838ef8d77d273131dfc6eb304cb/notes/02-01-plan-appworks-functional-requirements-optimization-enterprise-entry.md#3-a-的菜单首页直链对账) |
| 较早的 HR 原入口复验 | `9da1d5841` 本机静态构建转发正式认证、目录、个人导航及模型元数据，并核原测试项目、节点和场景。业务行请求在转发前拦截，业务行读取及写入为零。此证据限该候选和获准范围。 [HR 原入口留存](https://github.com/LMSpark/spark-view-vue/blob/eee6bd5de4faf17bbc122b2790de3fa8b65a520b/notes/plan-responsibility-based-directory-layout.md#2026-12-06-c-人力资源原入口实服复验) |
| 历史同路径的 HTTP 200 | 留存两次可读取的响应中，入口 HTML 与实际引用的 JS 字节均不匹配；清单地址返回与入口同摘要的 `text/html`，构建身份缺失。源记录只支持既有站点行为，当前正式站点及生效部署仍待发布方确认。 |

正式接续需要发布方在同一部署记录中给出生效站点、部署标识、对应产物身份及获准原应用入口。在同一在服基线上逐项核原字节和该入口实际加载资源。若两个项目共用同一构建且资源指纹一致，仍须按发布方映射核最终应用地址及实际项目键。只在同一原项目使用获准菜单、业务首页和原直链取实际主场景与首笔正式查询。

在主仓运行。发布方确认生效站点、构建标识和对应产品提交后，将同一次部署取得的原字节按实际相对路径放在独立目录。脚本只读台账。未登记、同提交存在多份构建或指纹不全时，先由发布方补齐可追溯的版本映射。绝不能按待验目录反填预期值，也不能拿本地文件补足在服样本。

把 `$packageRoot` 设为获准取得的产物目录，`$revision` 设为表中 40 位产品提交。仅取得入口 HTML、主模块和 ClassModel 清单时将 `$mode` 设为空字符串，只验这三项。有完整包时用 `--full`，核文件总数、入口引用及整包原字节。留存构建用 `--self-test`，在整包核验后模拟入口缺失、清单变动、清单返回入口 HTML、替换非入口脚本。命令只读本地材料，不生成临时文件。

历史回查时，`607523774` 留存目录只保留 418 个独有文件。按清理提交 `9ebd807acf21d1b12e6e196d94bd0fcf4702367e` 的 `AppWorks-ClassModel-Projection-V1` 和 `AppWorks-Mapped-Copies-V1` 映射恢复 1,824 份模型文件和 9 份其他文件，逐组核原路径、换行和摘要。残包不能通过整包核验。第 1216 批构建的压缩原件见[第 1219 批](data-space-retirement-ledger.md#appworks-runtime-1219)。

正式响应采样的证据范围限于实际记录的资源。记录文档的最终应用地址和实际应用键，逐资源记请求 URL、重定向后的最终地址、发布方批准的资源来源、状态、响应类型及浏览器实际接纳。指纹用解压后的字节，不做字符集或换行替换。按可信同版产物对账预加载和动态文件。另取相同字节但资源类型错误或浏览器拒收的反例。路由未实际请求 ClassModel 清单时单列指纹探测，实际模型采用沿具体下游证明。SPA 回退到 HTML 的资源响应、跨构建缓存或实际未加载的脚本均须定位后再验。三项和整包分别登记，菜单与数据权限仍在获准入口独立取证。

```powershell
$leaf = 'notes/formal-acceptance-recovery.md'
$packageRoot = '<获准的同版产物目录>'
$revision = '<台账内的完整产品提交>'
$mode = '--full'
$artifactArgs = @((Resolve-Path -LiteralPath $packageRoot -ErrorAction Stop).Path, $revision)
if ($mode) { $artifactArgs += $mode }
$document = Get-Content -LiteralPath $leaf -Raw -Encoding UTF8 -ErrorAction Stop
$check = [regex]::Match($document, '(?ms)^\x60\x60\x60js\r?\n(?<source>.*?)\r?\n^\x60\x60\x60[ \t]*\r?$')
if (-not $check.Success) { throw '未找到产物核验代码' }
$OutputEncoding = [System.Text.UTF8Encoding]::new($false)
$check.Groups['source'].Value | node --input-type=module - @artifactArgs
exit $LASTEXITCODE
```

```js
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {lstatSync, readFileSync, readdirSync} from 'node:fs';
import {join} from 'node:path';

const [packageRoot, revision, mode, ...extra] = process.argv.slice(2);
assert(packageRoot && /^[0-9a-f]{40}$/u.test(revision) && extra.length === 0 &&
  [undefined, '--full', '--self-test'].includes(mode), '用法：产物目录 完整产品提交 [--full | --self-test]');
const ledger = readFileSync('notes/data-space-retirement-ledger.md', 'utf8').replace(/\r\n/g, '\n');
const sections = ledger.split('<a id="appworks-build-digests"></a>\n\n');
assert.equal(sections.length, 2, '台账应有且仅有一张构建指纹表');
const table = sections[1].split('\n\n', 1)[0].split('\n');
assert.equal(table[0], '| 产品提交 | 入口 HTML | 主模块路径 | 主模块 | ClassModel 清单 | 文件数 | 引用数 | 整包 |', '构建指纹列发生变化');
const rows = table.slice(2).map(line =>
  line.split('|').slice(1, -1).map(field => field.trim().replace(/^\x60([^\x60]+)\x60$/u, '$1')));
const matches = rows.filter(row => row[0] === revision);
assert.equal(matches.length, 1, '指定产品提交未登记或存在多个构建，须先核对发布映射');
const [record] = matches;
const [, htmlHash, mainFile, jsHash, manifestHash, fileCount, referenceCount, referenceDigest] = record;
assert(record.length === 8 && /^js\/index-[\w-]+\.js$/u.test(mainFile) &&
  [htmlHash, jsHash, manifestHash, referenceDigest].every(x => /^[0-9a-f]{64}$/u.test(x)) &&
  [fileCount, referenceCount].every(x => /^[1-9]\d*$/u.test(x)), '该版本的台账指纹不完整');
const expected = [['index.html', htmlHash], [mainFile, jsHash], ['dts-class-model/manifest.json', manifestHash]];
const paths = expected.map(([name]) => name);
assert(lstatSync(packageRoot).isDirectory(), '产物根目录必须是普通目录');
const originals = new Map(paths.map(name => {
  const parts = name.split('/');
  if (parts.length > 1) {
    const dir = lstatSync(join(packageRoot, parts[0]), {throwIfNoEntry: false});
    if (!dir) return [name, undefined];
    assert(dir.isDirectory(), '非普通目录 ' + parts[0]);
  }
  const file = join(packageRoot, name);
  const info = lstatSync(file, {throwIfNoEntry: false});
  if (info) assert(info.isFile(), '非普通产物文件 ' + name);
  return [name, info ? readFileSync(file) : undefined];
}));
console.log('对照产品提交 ' + revision);

function digest(bytes) {
  return createHash('sha256').update(bytes).digest();
}

function compare(read) {
  return expected.map(([name, sha]) => {
    const bytes = read(name);
    if (bytes === undefined) return {name, status: 'missing'};
    return {name, status: digest(bytes).toString('hex') === sha ? 'match' : 'mismatch'};
  });
}

function listFiles(directory = '') {
  const items = readdirSync(join(packageRoot, directory), {withFileTypes: true});
  return items.flatMap(item => {
    const name = directory ? directory + '/' + item.name : item.name;
    if (item.isDirectory()) return listFiles(name);
    assert(item.isFile(), '非普通产物文件 ' + name);
    return [name];
  });
}

// 留存指纹按 Windows Path 的大小写无关、分段顺序排列，摘要仍使用原 POSIX 路径字节。
function comparePaths(left, right) {
  const a = left.toLowerCase().split('/');
  const b = right.toLowerCase().split('/');
  for (let i = 0; i < Math.min(a.length, b.length); i++) {
    if (a[i] !== b[i]) return a[i] < b[i] ? -1 : 1;
  }
  return a.length - b.length;
}

function bundleDigest(assets) {
  const hash = createHash('sha256');
  for (const name of [...assets.keys()].sort(comparePaths)) {
    hash.update(name, 'utf8').update('\0').update(assets.get(name));
  }
  return hash.digest('hex');
}

const results = compare(name => originals.get(name));
for (const {name, status} of results) console.log(name + ' ' + status);
assert(results.every(result => result.status === 'match'), '缺文件或指纹不一致，待核对应部署版本');
const html = originals.get('index.html').toString('utf8');
const modules = [...html.matchAll(/<script\b[^>]*\bsrc="\/([^"]+)"/gu)].map(([, name]) => name);
assert(modules.includes(mainFile), 'HTML 未引用登记的主模块');
if (mode === undefined) console.log('入口三项匹配');

if (mode !== undefined) {
  const names = listFiles();
  assert.equal(new Set(names.map(name => name.toLowerCase())).size, names.length, '大小写不唯一');
  assert.equal(names.length, Number(fileCount), '完整包文件数不一致');
  const assets = new Map(names.map(name => [name, digest(readFileSync(join(packageRoot, name)))]));
  const references = [...html.matchAll(/(?:src|href)="\/([^"]+)"/gu)].map(([, name]) => name);
  assert.equal(references.length, Number(referenceCount), 'HTML 入口引用数不一致');
  assert(references.every(name => assets.has(name)), 'HTML 引用缺失');
  assert.equal(bundleDigest(assets), referenceDigest, '完整包指纹不一致');
  console.log('整包匹配 ' + names.length + ' 文件，' + references.length + ' 个 HTML 引用');

  if (mode === '--self-test') {
    const absent = compare(name => name === 'index.html' ? undefined : originals.get(name));
    const mixed = compare(name => name === 'dts-class-model/manifest.json'
      ? Buffer.concat([originals.get(name), Buffer.from('\n')]) : originals.get(name));
    assert.equal(absent.find(result => result.name === 'index.html')?.status, 'missing');
    assert.equal(mixed.find(result => result.name === 'dts-class-model/manifest.json')?.status, 'mismatch');
    const fallback = compare(name => name === 'dts-class-model/manifest.json' ? originals.get('index.html') : originals.get(name));
    assert.equal(fallback.find(result => result.name === 'dts-class-model/manifest.json')?.status, 'mismatch');
    const lazy = names.find(name => name.startsWith('js/') && name.endsWith('.js') && !references.includes(name) && !paths.includes(name));
    assert(lazy && !references.includes(lazy) && !paths.includes(lazy), '缺少待测动态文件');
    const replacement = Buffer.concat([readFileSync(join(packageRoot, lazy)), Buffer.from('\n')]);
    const changed = new Map(assets).set(lazy, digest(replacement));
    assert(compare(name => name === lazy ? replacement : originals.get(name))
      .every(result => result.status === 'match'));
    assert.notEqual(bundleDigest(changed), referenceDigest);
    console.log('四项反例通过。清单返回入口 HTML 会被拒绝，替换非入口脚本也无法通过整包核对');
  }
}
```

## 三、遇阻后的下一批

### 待决事项的独立取证与确认

| 事项 | 可独立首验 | 决定及后续验证 |
| --- | --- | --- |
| G-01、AT-07 | 同一在服端点、模型及当前人选一条已有获准原行，核实际载荷是否缺失、有效或形状异常，以及字段与动作的有效投影。只读首验记录原查询。 [G-01 取证](https://github.com/LMSpark/spark-view-vue/blob/8a21ca4c7540e838ef8d77d273131dfc6eb304cb/notes/01-01-plan-appworks-functional-requirements-optimization-invocation-and-permissions.md#g-01-正式权限载荷与恢复分项) | 权限及数据服务方按端点明确解释和实际动作裁决。已授权写入样本再分别核原回执、精确回读及解除保护条件，未知只核原次。 |
| G-02、AT-06 | 先核已有获准蓝图模型的三路候选及 Excel 同方案父字段，再对照零或重复模型、切关系、另方案父键。普通开关组合同正式首项策略分别登记。 [正式父键对照](https://github.com/LMSpark/spark-view-vue/blob/8a21ca4c7540e838ef8d77d273131dfc6eb304cb/notes/01-01-plan-appworks-functional-requirements-optimization-invocation-and-permissions.md#蓝图与-excel-的正式父键对照) | 产品和架构确认根规约适用范围后，按实际决定核目标视图及下游字段是否接收原输入。蓝图先核完整性和唯一正式模型，Excel 先区分原父读取失败或完整空及后继零派发。首项未决只保留该验收分项，实际查询与字段候选的已证部分可单列。 |
| NFR-02 | 在同一获准版本先核纯导航、适用业务分区、显式查询和回读阶段的取证路径。实际派发、复用与延期分别计。 [测量口径](https://github.com/LMSpark/spark-view-vue/blob/8a21ca4c7540e838ef8d77d273131dfc6eb304cb/notes/01-03-plan-appworks-functional-requirements-optimization-quality-evidence.md#nfr-02-性能与恢复的取证口径) | 业务负责人确认代表性数据量、并发、通过门槛和试次统计口径，发布方确认测量环境及在服构建。验收负责人在该版本性能验收启动前确认并登记测量门槛、试次统计口径和观察窗口。由各责任方共同登记实际负责人及计划日期，当前待填。失败、超时及未知留在原试次分母。 |
| A 入口类型 · AT-01、AT-05、AT-17 适用分项 | [说明书 A](../docs/architecture/appworks-functional-requirements.md#72-外部前置及验收责任)和[台账 A](data-space-retirement-ledger.md#appworks-formal-acceptance-resume)统一写完整 Vue 目标。可先核同版入口产物与获准原节点；配置入口核同工具的两个节点。 [按入口类型复验](https://github.com/LMSpark/spark-view-vue/blob/8a21ca4c7540e838ef8d77d273131dfc6eb304cb/notes/02-01-plan-appworks-functional-requirements-optimization-enterprise-entry.md#3-a-的菜单首页直链对账) | 发布方提供实际目标类型、部署和原应用映射。产品、架构及验收责任方确认适用入口，原生核 Vue 目标，配置核原节点、工具和声明场景，并在同一候选交给 F-1 核生效指针、实际冷装配及消费。 |
| B 独立新增许可 · 第 02 包 FR-02-01、AT-05 | [说明书 B](../docs/architecture/appworks-functional-requirements.md#72-外部前置及验收责任)列独立新增许可，[实施矩阵第 02 包](data-space-retirement-ledger.md#工作包矩阵g2-本地范围已确认)的阶段列只有 A、C、D、F。可先核同版委派及本人正式入口；按 B 和第 02 包登记新增许可分项待对账。 [新增许可用例](https://github.com/LMSpark/spark-view-vue/blob/8a21ca4c7540e838ef8d77d273131dfc6eb304cb/notes/02-03-plan-appworks-functional-requirements-optimization-blueprint-and-documents.md#3-应用主记录蓝图与文档) | 产品、架构及验收责任方确认 B 的适用分项，应用服务方交本人独立新增许可及正式入口裁决。按获准同一在服候选复验仅受托无新增许可时零业务派发，委派及个人入口仅按各自分项结算。 |
| D 停用前引用 · 第 02 包 FR-02-01、AT-05 | [说明书 D](../docs/architecture/appworks-functional-requirements.md#72-外部前置及验收责任)要求停用复核实际默认引用，[台账 D](data-space-retirement-ledger.md#appworks-formal-acceptance-resume)首验只落到冷登录和配置同存。可按获准原企业独立核默认配置及实际落点。 [停用接续](https://github.com/LMSpark/spark-view-vue/blob/8a21ca4c7540e838ef8d77d273131dfc6eb304cb/notes/02-03-plan-appworks-functional-requirements-optimization-blueprint-and-documents.md#5-原创建裁决从属续办与当前开通) | 企业配置责任方给原企业实际默认应用引用的完整读证，应用维护服务方确认停用条件；在同一在服候选分别复验普通编辑和原新增弹窗，仍引用、失权或未读全时验证零停用派发。 |
| AT-01 注册原次 · 第 01 包 FR-01-01、G-22 | [FR-01-01](../docs/architecture/appworks-functional-requirements.md#41-宿主应用企业与数据空间)的数据链括注现行丢回执后的同账号重登。已有获准账号可先单独验证登录和可用入口，按 E2 计。 [原注册接续](#at-01-原注册回执与认证接续) | 产品、架构和认证服务方将现行回登归 G-22，规范链按原注册回执、正式请求键和服务终态确认原次。用原次未证但同账号能登录的对照，保留注册未知及零重发。另有授权时按该次注册账号核独立登录和实际权限。在同一候选按 [AT-01](../docs/architecture/appworks-functional-requirements.md#71-关键用例)核注册与登录两条证据链。 |
| 正式签审 | 需求评审按说明书版本和适用分项记录决定、责任和签审时点。可先确认已证文档范围。 | 在唯一实施台账按实际在服候选核正式业务证据。改版后先识别受影响的用例和下游，核原签审的适用范围，再按新候选补验。 |

开验清单遇到上述差异时，按原阶段、工作包及 FR/AT 分项记录待确认的范围、源句和责任方，避免台账未列具体分项就将其漏出。批准后在正式说明书、唯一实施台账和本候选开验清单上同步同一决定，记录决定人、时点和适用范围。签收前按原清单逐项对账同一在服候选的适用证据与回归复验；未作决定或未能取证的分项继续留在原分母并单列状态。 [分项记录](#分项证据记录模板)

### 分项证据记录模板

开验前由对应责任方按[已定工作包](data-space-retirement-ledger.md#工作包矩阵g2-本地范围已确认)及同一在服候选逐项登记范围。待服务、待授权和待验均留在原分母，尚未开始取证也登记状态，证据字段标记待取证。范围外的分项须由对应责任方确认不适用并记录范围依据、决定人和时点。只读分项的写入字段填不适用，分项仍按规定核正式查询和原键。相同请求覆盖多个适用分项时，各记验证范围并引用同一个脱敏请求键。

适用分项达到预定证据等级和通过条件后登记签收人及时间。首验只取得 E2、适用分项仍需要 E3 或 E4 时，已取得的证据单列，待验分项留在原分母。F-1、F-2 剩余适用项留在台账原 F 阶段，同一在服候选下逐项达标后才签收 F，升级对照另记每次真实验证的版本和对象。 [说明书验收等级](../docs/architecture/appworks-functional-requirements.md#73-验收记录与零回归判定)

| 阶段、工作包、说明书版本及 FR/AT 分项 | 适用性及当前状态 | 验证时点、代码或部署版本 | 脱敏参与人、执行域、原入口 | 正式查询及目标键 | 应达等级及预期 | 实得等级及实际结果 | 原请求、实际派发、目标前后值及正式回执 | 独立回读及实际下游 | 缺项、责任方及恢复条件 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 待填阶段、工作包、适用说明书版本、需求、用例及分项 | 适用项填待服务、待授权、待验或已签收，可同时记录缺项。不适用时填范围依据、决定人和时点 | 待填候选和执行时间 | 待填实际执行身份、应用或目录及节点 | 待填查询和台账对象键 | 待填适用证据等级及通过条件 | 待填实际验证和签收范围，达标时填签收人及时间 | 待填原次定位及实际回执 | 待填按键冷开及下游取证结果 | 待填当前缺项、责任和首验入口 |

#### 逐环节身份与证据归属

每个分项按实际查询、操作、回读与消费填写适用环节。派发或回执缺失按实际状态登记。多个环节可引用同一正式证据，按各自入口、执行人及权限判定。只登记脱敏标识和可追溯证明，服务环境可用责任方认可的稳定代号。

| 环节 | 实际时点和脱敏主体／执行域 | 部署实例及前端构建 | 适用 owner 服务环境及合同或配置修订 | 正式入口、对象原键及版本 | 与上一环节的权威关联 |
| --- | --- | --- | --- | --- | --- |
| 正式查询 | 当次读取人、查询域及有效时点 | 当次入口实际部署及构建 | 查询实际执行的服务环境和修订 | 正式入口、请求和读取目标 | 按分项证实起点及当前权限 |
| 派发及回执 | 实际操作者、执行域及派发和回执时点 | 实际派发入口及适用部署 | 接受并裁决原提交的服务环境和修订 | 原命令、正式请求或事件、原对象及回执 | 正式回执与原请求、目标和授权的一致性 |
| 独立回读 | 获准独立读取人、执行域和观察时点 | 本次重开实际部署及构建 | 正式读端的服务环境和修订 | 原请求或原对象的正式读取入口 | 原次或目标键映射、正式结果和读取范围 |
| 下游消费 | 实际消费者、获准执行域和采用时点 | 下游实际部署及构建 | 下游执行服务环境和修订 | 实际消费入口、输入、结果键及版本 | 实际消费与上游提交、对象或发布版本的权威关联 |

| 对照 | 可确认事实 | 组合签收条件 |
| --- | --- | --- |
| 同构建切换服务 | AT-11 原件接纳来自环境 A，当前查询同名结果来自环境 B，分别保留已有证据。 | 缺两个环境之间的正式映射时停在首次失配交接，同名前端构建、原件及键值不能补足 E4。 |
| 正式跨域交接 | AT-04 申请与审核分别来自不同企业和获准主体。 | 有三模型正式键映射、同一原申请键及决定回执时，按实际权限承接两个环节。 |
| 历史回执与当前采用 | AT-05 的历史发布回执及当前节点冷开按各自实际版本取证。 | 原发布键和当前生效指针、获准节点与实际装配一致时承接历史证据，无需重发原写入。 |

- 首验暴露差异时，沿原 owner 查首个失效交接，明确返修范围和定向反例。
- 正式材料尚缺时，先准备同一原入口的对照、脱敏的最小索取清单和可重跑的本地反例。本批交付为 A 指纹核验以及 B–F 的独立首验路径，完成一次本地正反复验后按实际新线索进入下一轮。需要新增产品变更时按根规约和工作令实施。
- `missing`、`mismatch`、原请求未知、当前人无权等分别回到对应责任方。缺材料的分项在台账保留原证据与下一项所需凭据。已证结果可供有相同正式来源和授权的本次分项对照。
