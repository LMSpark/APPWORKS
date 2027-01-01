# 01-02-02 应用使用授权

[01-02 平台管理与应用授权](01-02-governance.md) · [功能依据](../../docs/architecture/appworks-project-planning/requirements-traceability.md#f-01-02-02)

## 目标与边界

企业获得可核对、可启用、可撤销的应用使用关系。核企业和应用，按直授或申请决定分别办理模块、初始化和撤销。

## 责任与前置

**应用授权负责人** 牵头。先确认应用版本、企业、模块范围与授权方。受托管理、应用使用和数据共享分别办理。

**按动作核前置。** 对独立直授或已有正式使用关系，分别核企业、应用、版本、模块、配置、资源绑定和初始化，再由使用人从目录进入个人导航，执行获准查询。若经办人从受托入口办理，仍须核委派与个人许可。申请来源的开通须待申请和审核服务提供同一请求键、三场景正式映射、条件决定、并发唯一结果及双方原次回读。不得通过开通代办申请或审批。

已有关系可独立验证收窄、撤销和模块取消。区分替代有效关系与原次提交，结果未知只查原次。模块新增和再授权另需正式合同。授权服务补齐生效范围、条件与原回执后，先验证旧页下一次访问和新会话直达均拒绝已撤范围，保留范围仍可用。

## 工作内容

| 编号 | 功能 | 输入 | 办理 | 输出与接收方 | 失败判定 |
| --- | --- | --- | --- | --- | --- |
| 01-02-02-01 <a id="01-02-02-01"></a> | 发现与发起 | 可见应用、企业、模块 | 区分直授和申请，固定目标和申请键 | 申请人与授权人得到各自正式事项 | 可发现即视为可用 |
| 01-02-02-02 <a id="01-02-02-02"></a> | 核准与拒绝 | 原请求类型、办理资格和预期状态 | 按条件提交并核双方可见决定 | 申请方可查本笔结果 | 并发产生两次有效决定 |
| 01-02-02-03 <a id="01-02-02-03"></a> | 按范围开通 | 获准关系、版本与初始化条件 | 逐项核模块、配置、资源绑定及个人入口 | 使用企业从目录进入并完成获准查询 | 授权成功但未初始化也放行 |
| 01-02-02-04 <a id="01-02-02-04"></a> | 变更与撤销 | 原关系及生效范围 | 区分收窄、解除和未结事项，核下一次访问 | 原企业与新会话按变更后范围使用 | 旧直达仍可执行 |

## 交付与接收

实现分工见[01-02-03 平台管理应用项目](01-02-03-management.md)、[03-04-06 正式服务合同包](03-04-06-service-contracts.md)、[01-01-04 SPARK 平台接入与数据 SDK 包项目](01-01-04-platform-adapters.md)、[01-01-03 应用壳与导航包](01-01-03-application-shell.md)、[03-04-05 数据空间包](03-04-05-data-space.md)。[02-02 应用使用与资源共享](02-02-app-use.md)按实际范围独立复验。对应依据和缺口见[上级需求与源码覆盖](01-02-governance.md#需求与源码覆盖)。

### 2026-12-31 · 按范围开通与变更候选交接

本批沿用主仓 `main`、改前类型基线 `e4f386958861ea3ee4f97f5a0cd9cd0b119d8811` 及既有直授候选指纹 `8067d0d92d3d4f766fada3c7114cc7b8b17528895c122d4b5752abaa91c49431`，只接续独立直授路径，未重复应用候选，未运行根工程门禁、未访问实服或写入业务数据。

- 按范围开通。授权对话框在确认前核目录原键唯一性、企业与应用关系唯一性和暂存状态，测试覆盖收回许可、目录重键、关系重键、目标重键、后来草稿及未知回执按原批核验；定向文件退出码为零。接收方为控制器和应用授权负责人。正式版本、模块、配置、资源绑定、初始化、个人导航和获准查询仍未验。
- 变更与撤销。应用撤销及模块取消复用原应用、原导航和原关系回读，测试覆盖撤权、替代关系、保留后来说明和新查询期间未知结果不换批；定向文件退出码为零。接收方为控制器和应用授权负责人。旧页面下一次访问、新会话直达和保留范围的真实服务效果仍未验。

工程状态：外部。两成员本地工程定向验证通过，但[企业使用申请、直授、开通与撤销合同](../../docs/architecture/appworks-project-planning/project-governance-contracts.md#c-04)要求的正式关系键、状态条件、初始化结果、个人入口和撤销生效回执尚缺。申请来源继续等待申请审批链，受托入口继续等待逐应用委派和个人许可。恢复条件是服务责任方提供可按原关系独立回读的正式样本，再由控制器按原目标复验并由应用授权负责人接收。

## 验收标准

### 2026-12-30 · 01-02-02-01 与 01-02-02-02 · 申请和拒绝回读

应用授权负责人负责申请、审核、申请人独立重开和结果失效。下列情况已在受控模型及传输响应下通过页面与 DataView 验证，见[定向测试及恢复依据](../data-space-retirement-ledger.md#appworks-01-02-02-01-20261230)。

- [申请表单](../../src/views/features/application/enterprise-app-auth-application/ui/apply-app-auth-content.vue)在用户确认时固定应用、办理人、说明，首次派发核对原行和实际变更。独立页替换原说明、内嵌页追加说明均未发出保存请求，保留新草稿，再次确认只提交一次。
- [审核](../../src/views/features/application/enterprise-app-auth-application/ui/app-auth-review.ts)用关系键原值查询并核对原行和模型解析的键。[我的申请](../../src/views/features/application/enterprise-app-auth-application/ui/my-app-auth-request-page.vue)向[共用详情](../../src/views/features/shared/runtime/use-scoped-record-detail.ts)显式传入关系键判定，其他场景默认仍要求文本键。整数模型用数字零办理拒绝、复核并独立重开。同值文本不能签收。文本模型收到数字也不能借转换值打开审核。
- [结果重查](../../src/views/features/application/enterprise-app-auth-application/ui/app-auth-submission-result.vue)在派发前、返回时和设置当前行后核对命名视图。换绑保留原回执，撤下决定核对结论，恢复后只读一次，未重发。

工程验证由申请方、审核方和当前详情消费者共同覆盖。跨场景单次申请键映射、并发决定、原次终态、获准原因及独立双企业回读按[原服务合同](../../docs/architecture/appworks-project-planning/project-governance-contracts.md#c-04)取证。没有新材料时只处理上述本地差距，工程证据不能替代正式签收。

### 2026-12-31 · 首申目录复查与审核命令

- 发现与发起。提交前由[原目录派生查询](../../src/views/features/application/enterprise-app-auth-application/ui/apply-app-auth-content.vue#L177)复查原应用、发布范围和键读权。两入口拒绝失效目标并保留草稿，复查期间修改的说明不得随旧决定发出。申请人按[原申请提交对照](../../tests/runtime/application/enterprise-app-auth/enterprise-app-auth-handoff.test.ts#L373)接收。目录存在性无法替代字段可读，服务端的条件提交、原申请次序和独立回读待验。
- 核准与拒绝。审批入口只发 `APPROVED` 和 `REJECTED`。编译器拒绝把初始化状态传给审批命令。补首申复查前五个定向文件 203 项通过，新增用例与最终编译按定稿回执复核。申请方和授权人按原键接收。正式并发唯一决定、原次终态、拒绝理由和独立企业会话仍待服务方回读。[稳定合同](../../tests/runtime/application/enterprise-app-auth/enterprise-app-auth-contract.test.ts#L1) [消费回归](../../tests/runtime/application/enterprise-app-auth/enterprise-app-auth-pages.test.ts#L1154)
- 本地夹具只模拟服务接受批准命令后的后续 `INITIALIZING`，不作为正式服务接收或权限签收。按[企业使用申请、直授、开通与撤销合同](../../docs/architecture/appworks-project-planning/project-governance-contracts.md#c-04)补齐原始申请键、双方关系回读和终态理由后，恢复入口为控制器定稿编译与服务方原次复核。

2026-12-16 第 751 批（01-02-02-04）。[应用授权与撤销](../../src/views/features/application/enterprise-regist-manager/ui/enterprise-app-auth-dialog.vue#L270)提交前重新解析原应用目录，[取消模块授权](../../src/views/features/application/enterprise-regist-manager/ui/enterprise-app-auth-dialog.vue#L589)还要核父应用授权与模块导航。[五项换绑反例](../../tests/runtime/application/enterprise-regist-manager/enterprise-management-scope.test.ts#L175)在确认后首次派发前替换来源，均未写入，也未转入结果未知。已发送的操作仍由原关系核验。服务方另须按撤销范围证明已开实例下次访问、新会话直达均受约束，未撤销范围仍可用。

2026-12-16 第 750 批（01-02-02-03）。[申请入口](../../src/views/features/application/enterprise-app-auth-application/ui/app-auth-application-entry.vue#L38)从原页面实例按场景、模型和具名视图核对绑定。申请详情和提交回执分别在[点击前或目录加载期间换绑](../../tests/runtime/application/enterprise-app-auth/enterprise-app-auth-entry.test.ts#L323)，旧入口立即撤下，换绑后不再查询或提交导航。夹具只验证到导航交接。实服仍须按正式开通版本、模块、初始化结果、个人入口与资源绑定完成实际业务查询。

2026-12-16 第 749 批（01-02-02-02）。[审核入口](../../src/views/features/application/enterprise-app-auth-application/ui/enterprise-app-auth-application-page.vue#L58)分别核列表和办理视图，[决定提交](../../src/views/features/application/enterprise-app-auth-application/ui/app-auth-review.ts#L107)要求本页原请求键仍唯一命中原行。[通过与拒绝](../../tests/runtime/application/enterprise-app-auth/enterprise-app-auth-dispatch.test.ts#L169)在复核后、首次派发前分别加入同键异企行、替换列表或替换办理视图，六种情况均未写入，未进入结果未知。已发决定仍沿原批次核验。服务方须以双方原请求键和预期状态验证并发仅一个决定生效，并由申请人重开核决定及可见原因。

2026-12-16 第 748 批（01-02-02-01）。[发起申请](../../src/views/features/application/enterprise-app-auth-application/ui/apply-app-auth-content.vue#L124)在新增草稿及首次派发前核对目录与表单仍为原实例的原视图，目录本页的应用键只命中原行。[四项反例](../../tests/runtime/application/enterprise-app-auth/enterprise-app-auth-pages.test.ts#L626)覆盖打开前和提交前同键异发布方、目录换绑、表单换绑。打开前冲突不新增，打开后冲突保留待处理申请，均无写入。分页结果不能证明全目录唯一性，服务方仍须按正式应用与申请企业核受理，双方以同一请求键独立回读。

2026-12-15 第 503 批（01-02-02-01、02、04，本地）。[申请](../../config/pages/application/enterprise-app-auth/apply/pagedata.json#L7)、[我的申请](../../config/pages/application/enterprise-app-auth/my-requests/pagedata.json#L7)、[审核](../../config/pages/application/enterprise-app-auth/review/pagedata.json#L7)分别对本场景 enterprise_app_auth 要求原请求终态。模拟写入后丢回执，[取消](../../tests/runtime/application/enterprise-app-auth/enterprise-app-auth-pages.test.ts#L394)、[新增](../../tests/runtime/application/enterprise-app-auth/enterprise-app-auth-pages.test.ts#L942)、[审核](../../tests/runtime/application/enterprise-app-auth/enterprise-app-auth-pages.test.ts#L1306)即使读到同值或已离开待审列表也保留待核，不显示成功卡片或重发。不同场景模型身份保持独立。跨企业原键映射、并发条件和原请求终态查询仍待服务方提供并实证。

2026-12-15 第 482 批（本地）。[首次直授新增被拒](../../tests/runtime/application/enterprise-regist-manager/enterprise-grant-recovery.test.ts#L4)清除本次草稿，不重发。仍无关系时人工再新增，已存在停用关系时按其正式键更新，已开通或收回新增权限时不再提供新增。两种成功分支均在保存后按企业、应用和正式键共同回读，另企业同应用关系不变。

2026-12-15 第 481 批（本地）。[未生效处理](../../src/views/features/application/enterprise-regist-manager/ui/enterprise-app-auth-dialog.vue#L369)明确拒绝或原次返回未生效后只刷新原企业无待处理变更的视图，收起已丢弃的撤销草稿。[直接拒绝反例](../../tests/runtime/application/enterprise-regist-manager/enterprise-regist-manager-page.test.ts#L632)验证他人办理后的状态与按钮，重读失败保留失败提示并收起旧列表，不重发。

2026-12-15 第 480 批（本地）。[应用授权弹窗](../../src/views/features/application/enterprise-regist-manager/ui/enterprise-app-auth-dialog.vue#L80)将未知回执与待回读的目标显示为待确认，暂停授权办理。应用撤销未知时收起模块操作。[原次核验](../../tests/runtime/application/enterprise-regist-manager/enterprise-regist-manager-page.test.ts#L632)首次失败仍保留批次，再核按原键确认，回读后显示未授权，全程只写一次。

2026-12-15 第 479 批（本地）。[标准表格](../../tests/runtime/data-view/remote-aggregate-consumers.test.ts#L57)拒读后不显示旧行、选择计数、分页及操作。点击重试只读一次，按自动选择设置选中新行或保持空选，动作只传新键。[服务端汇总夹具](../../tests/runtime/data-space/formal-owner/results/data-space-view-aggregation.test.ts#L254)单独拒绝统计读取，旧快照不可用，明细仍可读，恢复后正确读取零。

2026-12-15 第 478 批（本地）。[标准容器](../../packages/spark-component/src/components/containers/data-views/view-runtime-state.ts#L218)消费 DataView 的拒读状态，停止展示旧行、选中项与列表操作。[配置及 Vue 页挂载](../../tests/runtime/page/standard-component-consumers.test.ts#L85)核拒读和重试失败后表单旧值、详情旧值、列表按钮均消失，成功重读后显示新标题，按原键 K 触发一次宿主命令。

2026-12-15 第 477 批（本地）。[读取状态](../../packages/spark-data/src/strategies/query/read-result-delegate.ts#L113)明确收到 403 后，保留内部基线，字段和行动作停用旧查询结果，失败重试不恢复。[双企业工单](../../tests/runtime/data-space/lowcode-runtime-scenario-loader.test.ts#L245)核 B 同键拒读后旧证明失效、详情编辑禁用、字段不可见，成功重读后只分派一次，A 独立重开未变。未验界面实际重绘及实服撤销传播。

2026-12-15 第 476 批（本地）。[引用页装配](../../packages/spark-app/src/router/cross-project-ref-page.ts#L32)只认当前来源应用的唯一有效引用，旧路由信息不能补回失效节点。跨应用路径与登记共用显式项目优先规则，本应用路径保留调用参数。[装配回归](../../tests/runtime/auth-nav/navigation/cross-project-ref-page.test.ts#L32)覆盖撤销、重复、父级禁用、损坏、切域、改类及目标变更。

2026-12-15 第 475 批（本地）。[跨应用引用点击](../../packages/spark-app/src/navigation/useNavigation.ts#L470)在导航刷新后核原应用、路由和唯一可用的引用目标。[九种反例](../../tests/runtime/auth-nav/navigation/navigation-platform-paths.test.ts#L397)覆盖读取失败、空树、移除、父级禁用、失效、重复、切域及目标替换。正常引用可改标题；切页后迟到的有效结果不得跳转。仍须独立核目标业务视图。

2026-12-15 第 474 批（本地）。[导航拒绝与重开](../../tests/runtime/auth-nav/navigation/project-navigation-guard.test.ts#L234)模拟已开应用刷新收到正式拒绝，释放原实例，目录重试和路由重新装配后打开旧地址均重读原应用再回目录。恢复允许后用新实例进入。仅证明收到导航结果后的消费，未证实服撤销传播、普通页内切换触发刷新或独立登录。

2026-12-15 第 473 批（本地）。[应用授权](../../src/views/features/application/enterprise-regist-manager/ui/enterprise-app-auth-dialog.vue#L434)直授复核失败后重查原企业列表，撤销复核失败保留说明，主动取消草稿后再重查。与模块共用刷新逻辑，不覆盖未处理编辑及回执。[确认期间变化](../../tests/runtime/application/enterprise-regist-manager/enterprise-regist-manager-page.test.ts#L1299)核状态、说明及可用动作。

2026-12-15 第 472 批（本地）。[模块撤销](../../src/views/features/application/enterprise-regist-manager/ui/enterprise-app-auth-dialog.vue#L561)在父应用或模块原键复核失败后，只刷新对应且无待处理变更的列表。刷新失败收起授权列表，提示重开。[六种情形](../../tests/runtime/application/enterprise-regist-manager/enterprise-regist-manager-page.test.ts#L1256)核对原关系、显示及其他企业记录。

2026-12-15 第 471 批（本地）。[新增直授](../../src/views/features/application/enterprise-regist-manager/ui/enterprise-app-auth-dialog.vue#L468)随原企业键保留本次提交的企业简称，[按回执关系键重查](../../src/views/features/application/enterprise-regist-manager/model/enterprise-app-authorization-readback.ts#L83)还要核应用键、授权状态和原简称。简称不可读或不一致时只核原结果，[恢复可读后不重复写入](../../tests/runtime/application/enterprise-regist-manager/enterprise-regist-manager-page.test.ts#L1340)。恢复旧关系与撤销不要求未提交的简称。模块撤销另核原模块和同节点生效关系，初始化另取办理证据。

2026-12-14 第 263 批（01-02-02-04，本地验证）。[撤销确认](../../src/views/features/application/enterprise-regist-manager/ui/enterprise-app-auth-dialog.vue#L507)只携带本次修改的说明供[原关系回读](../../src/views/features/application/enterprise-regist-manager/model/enterprise-app-authorization-readback.ts#L50)核对。授权值仅接受对应数字或字符串。回读旧说明或数组状态时保留已保存事实，不报撤销成功；[恢复用例](../../tests/runtime/application/enterprise-regist-manager/enterprise-regist-manager-page.test.ts#L1144)核实重查后仅一次保存。

2026-12-14 第 262 批（01-02-02-03，本地验证）。[申请结果入口](../../src/views/features/application/enterprise-app-auth-application/ui/app-auth-application-entry.vue#L46)在缓存页停用时废止原点击，关系复核返回和导航实际提交均核对激活期。[两项反例](../../tests/runtime/application/enterprise-app-auth/enterprise-app-auth-entry.test.ts#L156)验证往返后旧选择零提交、旧错误不显示，新点击发现初始化中时停止进入，业务零写入。

2026-12-14 第 261 批（01-02-02-02，本地验证）。[双笔交接](../../tests/runtime/application/enterprise-app-auth/enterprise-app-auth-handoff.test.ts#L8)从同企业同应用两笔既有待审申请开始。审核人按 R1 通过、R4 拒绝，分别核决定原键。切换模拟登录后申请人逆序独立打开 R4、R1，分别读到拒绝备注和初始化中，合计两次保存。共享夹具不证明跨场景服务键映射、创建或并发裁决。

2026-12-14 第 260 批（01-02-02-01，本地验证）。[企业列表](../../src/views/features/application/enterprise-regist-manager/ui/enterprise-regist-manager-page.vue#L102)核对可读企业原键，直授另核[原英文简称](../../src/views/features/application/enterprise-regist-manager/ui/enterprise-regist-manager-page.vue#L129)，禁止裁剪后写入 ent_shortname。[两项反例](../../tests/runtime/application/enterprise-regist-manager/enterprise-regist-manager-page.test.ts#L1237)验证异常键在入口报错，授权关系零查询、零保存。未签委派或个人入口。

2026-12-13 第 173 批（01-02-02-04，[删除检查](../../src/views/features/application/enterprise-regist-manager/ui/enterprise-app-auth-dialog.vue#L566)和[恢复反例](../../tests/runtime/application/enterprise-regist-manager/enterprise-regist-manager-page.test.ts#L1170)本地已核）。模块取消必须派发确认时的删除操作。按原关系、企业、节点、父节点及生效状态复核待删除记录。删除已撤回、变更为编辑或待删对象变化时，不派发、不签收。后续结果仍由原批次处理。

2026-12-13 第 172 批（[授权字段校验](../../src/platform-adapters/resources/system/application-authorization/authorization-relation-save.ts#L31)、[派发前改写](../../tests/runtime/application/enterprise-regist-manager/enterprise-regist-manager-page.test.ts#L1117)及[原说明提交](../../tests/runtime/application/enterprise-regist-manager/enterprise-regist-manager-page.test.ts#L1144)本地已核）。直授新增核原企业、简称、应用及授权值；已有关系重新授权只改授权值，撤销只额外允许本次确认的说明。首次派发前若出现替代目标、不同操作或额外编辑，不得发送。原回执未知时仍只核原次。

2026-12-13 第 171 批（[共用标识校验](../../src/platform-adapters/resources/system/application-authorization/authorization-identity.ts#L7)、[原键反例](../../tests/runtime/application/enterprise-regist-manager/enterprise-regist-manager-page.test.ts#L1056)本地已核）。直授、撤销和模块取消保留正式关系键的值及类型，整数模型的数字零仍是有效键。带首尾空白的应用、模块或关系键不参与匹配。回执与原关系类型不一致时不签收，不重发。

2026-12-13 第 169 批（[派发检查](../../src/views/features/application/enterprise-app-auth-application/model/enterprise-app-auth-application-model.ts#L196)和[中止后重开](../../tests/runtime/application/enterprise-app-auth/enterprise-app-auth-dispatch.test.ts#L6)本地已核）。审核与申请状态变更在首次派发前复核原关系、本次决定、办理人及实际变更字段。拒绝意见发生变化不得提交替代内容，留空不将申请说明改称拒绝原因。已发结果仍沿原批次核验。

2026-12-13 第 168 批（[撤销与重开](../../tests/runtime/application/enterprise-app-auth/enterprise-app-auth-pages.test.ts#L38)、[回执与申请](../../tests/runtime/application/enterprise-app-auth/enterprise-app-auth-pages.test.ts#L613)、[审核](../../tests/runtime/application/enterprise-app-auth/enterprise-app-auth-pages.test.ts#L964)本地已核）。申请目标取已发布行的正式字符串主键，显示名只作展示。申请、撤销、重开和审核共用原值判定，关系键保留原生数字或字符串。异常目标不建草稿、不写关系、不进入应用。回执键不可核对时保留保存事实，不查询替代申请。

2026-12-13 第 167 批（[确认期间身份变化](../../tests/runtime/application/enterprise-app-auth/enterprise-app-auth-pages.test.ts#L150)本地已核）。[原登录企业](01-01-02-identity-session.md#验收标准)的主键、申请简称和本人标识直接参与范围选择。进入时拒绝带首尾空白的原值，确认期间变化时不得沿用原申请。

2026-12-13 第五十八批（直授与撤销，1 批）原企业、原应用同时存在另一生效关系时保持待确认。冲突解除后仅核验原次结果，其他企业或应用不干扰。

2026-12-13 第四批核应用授权回读与页面。撤销后按企业和应用同时核原关系与其他生效关系。遇到替代授权保持待核，恢复时只读原目标，保存次数不得增加。个人实际入口和后端并发裁决另验。

A 提交两笔申请，B 分别通过和拒绝。双方用各自会话按同一原键核决议。另走直授后撤销，查已开页面和新直达。

## 异常与恢复

状态竞争以服务裁决为准。未知项保留请求凭据只查原次。撤销结果不明时不得继续放行。
