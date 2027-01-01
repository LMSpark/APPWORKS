# 03-05 应用交付与工单联验

[00 多企业在线应用开发与运维](00-appworks-plan.md) › [03 应用](03-application.md) · [策划 §5.2](../../docs/architecture/appworks-project-planning/appworks-platform-functional-requirements.md#52-功能清单)

## 目标与边界

完成从登记到接单的实际办理，并验证两个企业同键工单互不影响。定义发布、企业启用和实际采用分别判断。正向办理与权限隔离使用不同的资格条件。

## 责任与前置

**应用发布负责人** 牵头。收齐采纳记录、页面来源、版本依赖和使用范围。正向办理与双企业对照分别准备人员及工单。

上游依据取自[03-01 应用登记、配置与生命周期](03-01-identity.md)、[03-03 蓝图节点与导航](03-03-blueprint.md)、[04-01 页面设计、预览与发布](04-01-design.md)。交付时点见[应用建设](../../docs/architecture/appworks-project-planning/requirements-traceability.md#i-03)、[定义发布](../../docs/architecture/appworks-project-planning/requirements-traceability.md#i-04)、[企业启用](../../docs/architecture/appworks-project-planning/requirements-traceability.md#i-05)、[工单办理](../../docs/architecture/appworks-project-planning/requirements-traceability.md#i-06)、[运维移交](../../docs/architecture/appworks-project-planning/requirements-traceability.md#i-08)。

适用条件见[应用创建与每项数据宿主的正式绑定](../../docs/architecture/appworks-project-planning/project-governance-contracts.md#c-07)、[设计发布及跨使用范围启用](../../docs/architecture/appworks-project-planning/project-governance-contracts.md#c-08)、[真实查询、字段与动作、条件执行](../../docs/architecture/appworks-project-planning/project-governance-contracts.md#c-09)、[原次结果、独立回读与恢复](../../docs/architecture/appworks-project-planning/project-governance-contracts.md#c-10)。

## 工作内容

| 编号 | 功能 | 输入 | 办理 | 输出与接收方 | 失败判定 |
| --- | --- | --- | --- | --- | --- |
| [03-05-01](../../docs/architecture/appworks-project-planning/requirements-traceability.md#f-03-05-01) <a id="03-05-01"></a> | [页面组织与建设](03-05-01-page-production.md) | 节点任务、页面候选和正式来源 | 将登记、查询、分派分给节点，AI 生成配置页及组件候选，Vue 页独立建设 | 页面负责人按任务交实收输入、输出、依赖、候选采纳及来源清单 | 同名人工替换不能证明 AI 采用，生成缺项交回设计者补齐 |
| [03-05-02](../../docs/architecture/appworks-project-planning/requirements-traceability.md#f-03-05-02) <a id="03-05-02"></a> | 交付、使用与版本 | 发布清单、适用范围及版本组合 | 按定义、页面和数据语义核发布与迁移。逐企业启用，分别验合格人员办理与同键隔离 | 按原键交接接单人。A、B 对照各自实际来源及状态，已发业务沿原版本查证 | 回退定义不能回滚已发生的业务。缺绑定只停受影响任务，旧记录依据原语义读取 |
| [03-05-03](../../docs/architecture/appworks-project-planning/requirements-traceability.md#f-03-05-03) <a id="03-05-03"></a> | 应用运行与运维 | 问题反馈、实际版本、原对象及原操作 | 按反馈定位应用实际版本、企业、调用、原对象和操作，确认影响及责任 | 业务负责人接收处理记录，由有权人员复验原任务及相关下游 | 仅页面恢复不关闭未决业务，回退定义后也须核原提交和历史读取 |

| 直属节点 | 交付结果 |
| --- | --- |
| [03-05-04 工单应用项目](03-05-04-work-order.md) | A、B 按各自配置和数据宿主启用同一正式定义 |
| [03-05-05 SmartBid 标书应用项目](03-05-05-smartbid.md) | 获准接收人独立查到同一版本及对应渠道事实 |

## 交付与接收

<a id="w-16"></a>

发布方提供各对象的版本与生效依据。运行宿主核应用使用关系、本人入口、配置和绑定后，才发起该范围的独立调用。

交企业可启用的定义版本，交下游按正式引用接收工单，交运维实际版本与未结事项。

实现分工见[03-03-03 应用模型与调用包](03-03-03-application-model.md)、[04-01-03 页面交付包](04-01-03-page-delivery.md)、[03-02-04 应用设计工作台包](03-02-04-design-workbench.md)。

接收与协作节点为[02-02 应用使用与资源共享](02-02-app-use.md)、[04-03 页面动作、回传与退出](04-03-actions.md)、[01-04 运行保障与故障恢复](01-04-operations.md)。

第367代交接：运行宿主接收发布清单中的调用证明和入口身份校验结果，发布负责人接收正常装载与错节点拒绝证据；本地工程已验，企业启用、正式采用及版本回退仍按原条件待外部核验。

第370代运维交接：页面工具文件[显式补偿前复核](../../src/views/features/application/application-function-management/ui/page-design/useDevFileEditor.ts#L107)原选择、当前工作页及未决原行。切换文件、切回或关闭编辑器后停止派发，保留原未决记录，重新核验后再由本人决定。运行宿主和业务负责人接收本批版本目录、页面调用实例及保存原次日志的本地核验记录；版本目录按应用、工具、文件和版本回读，页面运行池按应用、节点、主场景和实例拒绝错目标，保存日志按原批次、视图、行键、回执状态和恢复动作留存。四个实际消费者测试文件共173项通过，详见[版本目录](../../src/platform-adapters/resources/repository/project-tool-version-resource.ts#L60-L115)、[运行池](../../packages/spark-app/src/router/page-runtime-pool.ts#L548-L719)、[保存日志](../../packages/spark-data/src/strategies/dataset/dataset-save-journal-delegate.ts#L241-L375)和[聚焦回归](../../tests/runtime/page/runtime/page-runtime-publication-generation.test.ts#L137-L556)；正式服务实际版本、企业范围、当前人、业务负责人接收及下游复验仍待外部提供。

### 需求与源码覆盖

| WBS 交付项 | 需求依据 | 源码判断 | 源码定位 | 已见行为 | 待交付与验收 | 原差距 |
| --- | --- | --- | --- | --- | --- | --- |
| [03-05-01-01](03-05-01-page-production.md#03-05-01-01) 页面组织与隔离预览 | [FR-20-01](../../docs/architecture/appworks-functional-requirements.md#fr-20-01) 页面构成与预览 <a id="fr-20-01"></a> | 可追 | [page-design-inline-delivery.ts 88](../../src/services/page-design/page-design-inline-delivery.ts#L88)、[page-design-gates.ts 212](../../src/services/page-design/page-design-gates.ts#L212-L218)、[SparkPageRenderer.vue 256](../../packages/spark-component/src/page/renderer/SparkPageRenderer.vue#L256-L263) | 设计交付、检验失败提示与页面加载可追踪 | 分别核配置规则、样式、事件、脚本、共享场景与隔离预览，原生 Vue 取独立正式来源 | — |
| [03-05-01-02](03-05-01-page-production.md#03-05-01-02) Agent 定义与页面生成 | [FR-20-04](../../docs/architecture/appworks-functional-requirements.md#fr-20-04) Agent 与页面设计 <a id="fr-20-04"></a> | 部分 | [WorkflowDesigns.vue 926](../../src/views/app/WorkflowDesigns.vue#L926-L935)、[publication.ts 110](../../src/platform-adapters/resources/repository/agent-workflow/publication.ts#L110-L112)、[page-design-agent-workflow-binding.ts 141](../../src/services/page-design/page-design-agent-workflow-binding.ts#L141) | 定义发布前重读设计与目标，页面设计另有工作流绑定 | 分别从新会话消费正式 Definition 和已采纳页面，退役、缺版本和迟回分验，Agent 证明不代验 AI 业务采用 | — |
| [03-05-02](#03-05-02) 交付、使用与版本 | [FR-20-02](../../docs/architecture/appworks-functional-requirements.md#fr-20-02) 工作快照与发布 <a id="fr-20-02"></a> | 部分 | [page-tool-file-operations.ts 274](../../src/platform-adapters/page-delivery/page-tool-file-operations.ts#L274-L288)、[page-tool-publication.ts 288](../../packages/spark-page-delivery/src/page-tool-publication.ts#L288)、[page-runtime-pool.ts 551](../../packages/spark-app/src/router/page-runtime-pool.ts#L551) | 工具文件与发布清单分开，运行装载可检查最新发布 | 交付人区分工作快照、正式版本和企业启用。缺一件、旧指针、错站点与回退均按企业重验 | — |
| [03-05-03](#03-05-03) 应用运行与运维 | [NFR-05](../../docs/architecture/appworks-functional-requirements.md#nfr-05) 证据追溯 <a id="nfr-05"></a> | 部分 | [project-tool-version-resource.ts 64](../../src/platform-adapters/resources/repository/project-tool-version-resource.ts#L64)、[page-runtime-pool.ts 615](../../packages/spark-app/src/router/page-runtime-pool.ts#L615-L628)、[dataset-save-journal-delegate.ts 373](../../packages/spark-data/src/strategies/dataset/dataset-save-journal-delegate.ts#L373) | 有版本读取、装载复核与保存日志，尚需关联实际执行范围 | 运维按当前人、企业、应用版本、节点、实例、原次、回读和接收人贯通取证，重开后仍能追到原绑定 | — |

2027-01-01 第367代（03-05-02，本地工程）。工具文件恢复已有版本时可能不触发新建回调，[补读前重核原目标](../../packages/spark-page-delivery/src/page-tool-publication.ts#L668)，[切换及正常对照](../../tests/app/services/project/page-tool-publication.test.ts#L266)分别验证零补读和按原版本确认。运行清单保留具名调用证明，装载前核对应用、节点和主场景；正确调用证明正常装载，错误节点调用证明在工具文件读取前拒绝。[运行池合同](../../packages/spark-app/src/router/page-runtime-pool.ts#L73-L91)和[入口校验](../../packages/spark-app/src/router/page-runtime-pool.ts#L580-L592)由[定向反例](../../tests/runtime/page/runtime/page-runtime-tabs.test.ts#L199-L235)覆盖。包级类型检查与 lint 通过，企业启用、实服采用和版本回退未验。

2026-12-19 第 1210 批（03-05-02，本地）。重开时[核对整组记录](../../packages/spark-page-delivery/src/page-tool-publication.ts#L483)。指针要求场景快照均已确认，三文件旧指针不能附带清单或场景证明。场景文件与 Dataset 绑定不能混用，调用证明标记与摘要须符合原类型。[六种冲突与正常对照](../../tests/app/services/project/page-tool-publication.test.ts#L323)均保留原记录。[设计器核验入口](../../src/views/features/application/application-function-management/ui/page-design/use-page-design.ts#L289)在恢复记录无效时仍可报告原因并暂停新发布。[重开对照](../../tests/app/dev/use-dev-state-page-data-history.publication.test.ts#L1433)模拟指针已确认而清单仍待核，未保存、未读新稿、未读取新决定、未按该指针回读。未验证实服采用、企业启用及版本回退。

2026-12-19 第 1211 批（03-05-03，本地）。[存档前保存](../../src/views/features/application/application-function-management/ui/page-design/useDevFileEditor.ts#L59)区分干净文件、未提交修改、原提交未决与后续处理失败。[存档](../../src/views/features/application/application-function-management/ui/page-design/DevFileEditor.vue#L366)核原运行实例、工作文件视图、节点及地址，派发前再次检查。按原文件名和版本号核对回执，仅本轮捕获新提交时报告新建。[面板对照](../../tests/app/dev/file-versions/dev-file-editor-versions.test.ts#L407)覆盖目标变化、错版、错文件及旧回执。[保存后续失败](../../tests/app/dev/dev-state-page-file-closed-loop.test.ts#L623)和[核验时另有新稿](../../tests/app/dev/dev-state-page-file-closed-loop.test.ts#L882)均不进入存档。[原工作区重开](../../tests/app/dev/dev-state-page-file-closed-loop.test.ts#L232)沿原文件核验。工作快照不证明正式发布、企业启用或业务结果。

## 验收标准

2026-12-17 第 841 批（03-05-03，本地）。[版本面板](../../src/views/features/application/application-function-management/ui/page-design/DevFileEditor.vue#L348)把点击时的原查询行及五个字段的复核函数交给[工作区](../../src/views/features/application/application-function-management/ui/blueprint-state/dev-state-workspace-runtime.ts#L370)。加载工作文件、列版本、读取快照和暂存返回后均复核，提交后仍沿原文件检查回执。[同键刷新与快照名变化](../../tests/app/dev/file-versions/dev-file-editor-versions.test.ts#L384)均阻止旧操作，[历史正文返回时目录失效](../../tests/app/dev/dev-state-page-file-closed-loop.test.ts#L1408)未暂存、未上传。[确认后切换页面](../../tests/app/dev/dev-state-page-file-closed-loop.test.ts#L380)保留原次回执。以上为本地夹具，企业实服处理及下游接收待证。

2026-12-17 第 840 批（03-05-02，本地）。场景快照[算完摘要](../../packages/spark-page-delivery/src/page-tool-publication.ts#L717)后若发布目标已变，不调用版本创建。[回读已有版本](../../packages/spark-page-delivery/src/page-tool-publication.ts#L746)期间若目标变化，即使正文一致，也不登记确认或消费原回执。[两个切换时点与同目标对照](../../tests/app/services/project/page-tool-publication.test.ts#L291)使用模拟文件历史，原目标不变时仅确认一次第 7 版。未验证实服快照、企业启用和版本回退。

2026-12-15 第 487 批（03-05-02，本地）。[页面批读](../../src/platform-adapters/page-delivery/runtime-read.ts#L14)在场景装配前固定本次应用、工具、文件名、版本和顺序。[装配期间复用命令数组](../../tests/runtime/page/runtime/page-model-view-binding.test.ts#L185)曾读到第 9 版脚本并遗漏规则。修正后即使调用方更换工具、版本、顺序或追加文件，仅按原次读取 2、3、4 版规则、脚本和样式，无工作文件请求。正式企业采用仍待证。

2026-12-15 第 466 批（本地合并验收，正式发布待证）。按同一应用、同一需求修订、同一节点和实际版本交接，以下三项分别留证。工程结果见[实施台账](../data-space-retirement-ledger.md#g2-本地工作令队列)。

| 交接 | 本地已核范围 | 正式签收还需要 |
| --- | --- | --- |
| 应用到版本 | [应用目录](../../tests/runtime/application/application-manager/application-manager-page.test.ts#L1444)换身份丢弃迟到结果，[发布指针](../../tests/app/dev/use-dev-state-page-data-history.publication.test.ts#L1387)按原回执恢复 | 发布方与使用企业逐一回读旧版、新版、适用决定和生效结果，核老记录、在办及共享引用去向。缺处置决定不迁移或退役 |
| 需求到发布 | [策划审批](../../tests/app/dev/dev-state-project-planning.test.ts#L370)核原对话与需求变更，[页面候选](../../tests/app/services/page-design-ai-runner.test.ts#L304)区分待审编辑和文件回执 | 设计和发布方用同一原需求修订串起候选、逐项接受或修改或拒绝、预览、正式清单及企业采用。人工同名文件、独立 Agent 定义均不能替代 |
| 发布到装载 | [原生入口](../../tests/runtime/auth-nav/navigation/dynamic-router-platform-pages.test.ts#L1100)核跳转原键和拒绝续办，配置页核整组证明，构建复算 62 个来源和 422 个资源 | 运行方以同节点在两企业分别从正式入口重开，逐次核登记、实际加载版本与数据宿主，按原引用查业务结果。版本不适用时仅准备绑定，不启用 |

2026-12-15 第 452 批（本地）。[版本解析](../../src/platform-adapters/application-access/lowcode-navigation.ts#L176)将非文本、重复段、越界及空段值归为身份冲突，拒绝读取清单和工具文件，不允许落地页跳过损坏节点。缺失和旧三文件指针仍按原合同处理。[五项反例](../../tests/runtime/page-delivery/publication/lowcode-page-publication.test.ts#L1152)改前失败、改后通过。

2026-12-15 第 451 批（本地）。[节点发布读取](../../src/platform-adapters/application-access/lowcode-navigation.ts#L64)在首次读取和装载复核时检查 VersionId 与 versionId。同时存在且值不同（含正式字段清空、别名仍有值）即 IDENTITY_CONFLICT，首次冲突零文件读取。单字段兼容保留。[冲突反例](../../tests/runtime/page-delivery/publication/lowcode-page-publication.test.ts#L601)改前误报清单缺失，修复后通过。正式发布及启用待实服验收。

建设人、登记人、查询人、分派人和接单人按同一工单交接。另一组用例分别证明 A 只读和 B 可分派，不能借用第一组资格。

### 两份工单记录分开签

| 检查时点 | 建设到接单 | 同键隔离 |
| --- | --- | --- |
| 准备 | 用同一需求及原候选确定配置登记、查询和独立 Vue 分派页。安排具备各环节资格的人员 | A、B 以不同会话打开 X 的同一节点、页面、组件定义和逻辑场景。各自正式资源已有键 K，分别记原状态与可读摘要 |
| 操作 | 正式登记后以原键独立查询，再用该引用打开分派页并交接单人 | A 只读且直触分派零派发。B 先持 A 的引用验证拒绝，随后用 B 的有效引用仅提交本次分派改项一次 |
| 结果 | 逐项核登记、分派的原次依据和原对象回读，再看接单人是否实际使用 | B 的 K 回读为已分派，刷新待处理列表不再命中。接单人从独立入口按原来源重查 B 的 K 并确认接收。A 独立重开，K 仍为待处理。列表变化不能单独证明成功 |

工单键仅在其正式来源和模型范围内定位。另选 C 的设备数据时，单独确认引用、权限及版本。[双企业验收卡](../../docs/architecture/appworks-project-planning/project-governance-regression.md#a-17)中的只读人员不承担登记与分派的正向用例。

首个接收方复验见[应用设计工作台包](../../docs/architecture/appworks-project-planning/platform-capability-projects.md#handoff-p11)、[业务编号包](../../docs/architecture/appworks-project-planning/platform-capability-projects.md#handoff-p13)、[平台组合宿主项目](../../docs/architecture/appworks-project-planning/platform-capability-projects.md#handoff-platform-host)。按实际采用范围逐项留证，未选用的能力不计通过。

验收依据见[应用生命周期](../../docs/architecture/appworks-project-planning/project-governance-regression.md#a-07)、[需求与 AI 设计](../../docs/architecture/appworks-project-planning/project-governance-regression.md#a-08)、[导航和两类页面](../../docs/architecture/appworks-project-planning/project-governance-regression.md#a-10)、[运维及恢复](../../docs/architecture/appworks-project-planning/project-governance-regression.md#a-15)、[工单建设至接单](../../docs/architecture/appworks-project-planning/project-governance-regression.md#a-16)、[双企业同键隔离](../../docs/architecture/appworks-project-planning/project-governance-regression.md#a-17)。

本批工程验收只覆盖本地正常查询和装载、错误节点与错版本拒绝、迟回与目标变化反例、原次保存回执及不重发恢复路径；未将夹具或测试通过等同正式服务结果。恢复首项是由发布与运行责任方提供同一版本的应用、企业、当前人、节点、实例、原对象和原操作回执，再由有权人员独立重开并核业务负责人接收记录。

## 异常与恢复

将一个使用范围的页面切至不兼容版本，单独阻断。核原范围、原单及已发动作的去向，恢复后重开再验。发布方核恢复版本和在途操作，业务方重开原对象并复查两家企业的独立结果。
