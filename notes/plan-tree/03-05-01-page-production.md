# 03-05-01 页面组织与建设

[03-05 应用交付与工单联验](03-05-release.md#需求与源码覆盖) · [功能依据](../../docs/architecture/appworks-project-planning/requirements-traceability.md#f-03-05-01)

## 目标与边界

将登记、查询、分派分给节点，AI 生成配置页及组件候选，Vue 页独立建设。页面负责人按任务交实收输入、输出、依赖、候选采纳及来源清单。

## 责任与前置

**应用建设负责人** 牵头。配置页和原生页分别给出正式来源，Agent 设计和生成的业务候选分别跟踪。

## 工作内容

| 编号 | 功能 | 输入 | 办理 | 输出与接收方 | 失败判定 |
| --- | --- | --- | --- | --- | --- |
| 03-05-01-01 <a id="03-05-01-01"></a> | 页面组织与隔离预览 | 节点、页面工具、命名视图和组件声明 | 组织内容与绑定，区分 Vue 和配置页预览 | 设计人核对实际页面结构 | 预览借生产许可产生业务写入 |
| 03-05-01-02 <a id="03-05-01-02"></a> | Agent 定义与页面生成 | 已保存设计、原需求及工具许可 | 重读设计、编译、发布定义，再独立审查页面候选 | 建设人取得可追溯的定义版本与采用差异 | 只保存设计即认定新会话已采用 |

## 交付与接收

实现分工见[03-03-03 应用模型与调用包](03-03-03-application-model.md)、[04-01-03 页面交付包](04-01-03-page-delivery.md)、[03-02-04 应用设计工作台包](03-02-04-design-workbench.md)、[03-02-03 AI 建设内核包](03-02-03-ai-kernel.md)。各项的正式要求、源码位置和待验条件按本表编号回查[上级的需求与源码覆盖](03-05-release.md#需求与源码覆盖)。

2027-01-01 本批接收：应用建设负责人完成页面组织与隔离预览的本地工程核验。设计人接收配置页按当前节点、工具三文件和命名场景装配的页面结构证据，页面运行负责人接收原生 Vue 独立导航入口和预览实例释放边界。配置页正常刷新、切换身份或应用后拒绝旧查询、文件正文脱敏或隐藏时不挂载渲染器、主场景读取期间失去许可时停止附加场景，以及原生 Vue 只走独立导航均有实际消费者用例。正式服务权限下发、部署版本、企业启用和实际采用仍由发布与运行责任方按同一页面来源独立重开后核验；恢复首项为取得原次正式入口和权限回读，再按原页面引用冷开。

2027-01-01 本批接收：应用建设负责人接收页面设计工作流正式定义的字符串输入边界和候选审查交接，页面运行负责人接收实际发布消费者回归证据。实际 systemPromptInterpolator 调用对正常字符串输入继续生成，对数字 scenarioId 明确拒绝；正式服务权限、部署版本、企业启用和实际采用未验，恢复首项为取得同一页面来源的正式入口、权限和部署版本回读后独立冷开。

2026-12-19 第 1208 批（03-05-01-01，本地）。[刷新预览](../../src/views/features/application/application-function-management/ui/page-design/DevPreviewTab.vue#L294)先保护未保存试填及待核验结果，再终止在途装配并释放旧实例，最后读取节点。[撤权与恢复](../../tests/app/dev/dev-preview-tab-loop.test.ts#L757)分别模拟 NavigationUrl 和 conid 不可读。刷新后旧实例已销毁、渲染器退出、未发业务请求，许可恢复后独立重开。[同源草稿](../../tests/app/dev/use-dev-state-page-data-history.scene-history-and-preview.test.ts#L134)核只读关系图拒绝新增，独立命名编辑视图有草稿时禁止历史覆盖。[未保存试填](../../tests/app/dev/use-dev-state-page-data-history.scene-history-and-preview.test.ts#L799)保留原实例。未验证服务下发。

2026-12-19 第 1209 批（03-05-01-02，本地）。[预览入口](../../src/views/features/application/application-function-management/ui/page-design/DevPreviewTab.vue#L287)与发布共用[本页未决文件判定](../../src/views/features/application/application-function-management/ui/blueprint-state/dev-state-ai-workflows.ts#L195)。候选隐藏或撤回待核时，即使审查列表为空，也暂停刷新。[原文件审查](../../tests/app/dev/dev-state-page-file-closed-loop.batch.test.ts#L348)核同页受阻、其他页不受阻。[装配交接](../../tests/app/dev/use-dev-state-page-data-history.scene-history-and-preview.test.ts#L867)模拟未决状态，核自动与切页刷新均不装配，解除后使用最新稿，迟到场景释放。未验证真实模型、Agent 发布采用或实服许可。

## 验收标准

2026-12-17 第 839 批（03-05-01-02，本地）。[生成前逐件核对](../../src/views/features/application/application-function-management/ui/blueprint-state/dev-state-ai-workflows.ts#L256)原行、页面键、文件名与正文读取许可，全部装载后复核先前文件。[输入脱敏](../../tests/app/dev/dev-state-page-file-closed-loop.batch.test.ts#L662)含读取样式期间脚本页面键变为不可读，均未调用模型。[候选审查](../../src/views/features/application/application-function-management/ui/blueprint-state/dev-state-ai-workflows.ts#L453)沿用同一条件，[隐藏页面键或文件名](../../tests/app/dev/dev-state-page-file-closed-loop.batch.test.ts#L129)后不展示或接受候选，恢复许可后可拒绝并返回人工稿。未验证真实模型和服务下发。

2027-01-01 第 366 代（03-05-01-02，本地）。[页面设计输入收窄](../../src/services/ai/agent-workflow-bindings.ts#L264)按正式 Definition 输入合同拒绝非字符串可选字段，[实际入口反例](../../tests/app/services/agent-workflow-bindings.page-design-contract.test.ts#L5)确认数字 scenarioId 在提示词插值前失败；[页面生成与发布消费者](../../tests/app/services/page-design-ai-runner.test.ts#L707)和[发布回归](../../tests/app/dev/use-dev-state-page-data-history.publication.test.ts#L59)定向通过。未验证真实模型、正式服务权限、部署版本、企业启用和实际采用。

2026-12-17 第 838 批（03-05-01-01，本地）。[配置页预览](../../src/views/features/application/application-function-management/ui/page-design/DevPreviewTab.vue#L325)读取规则、脚本、样式前核对原文件行以及页面键、文件名与正文的可读状态。等待场景定义和装配后再次核对。[刷新对照](../../tests/app/dev/dev-preview-tab-loop.test.ts#L682)分别将三文件正文改为脱敏或隐藏，均不挂载渲染器。[装载途中撤权](../../tests/app/dev/dev-preview-tab-loop.test.ts#L734)在主场景返回后停止读取附加场景。测试使用模拟字段许可，未证明实服权限下发。原生 Vue 页仍走独立导航。

第 648 批（03-05-01-02，本地）。[审查到独立重开](../../tests/app/dev/page-publication-ai-review.ts#L271)用[工单策划节点](../../tests/app/dev/use-dev-state-page-data-history.publication.test.ts#L40)启动页面生成。经当次受限编辑器写 script.js 候选，由设计器产生审查项并执行采纳、人工改写或拒绝，未替换决定读取函数。决定当下零上传，采纳与修改各保存一次，拒绝保留原稿且零上传。核发布消息中的决定、来源与发布稿摘要，卸载后按节点指针读取原版本，替换同名正文或改变指针均识别冲突。工作流激活、模型轮次及外部存储由夹具提供，未验真实模型、浏览器点击、企业启用和正式办理。

第 647 批（03-05-01-02，本地）。[页面设计器](../../src/views/features/application/application-function-management/ui/page-design/use-page-design.ts#L441)把同次发布的逐文件对照放进一条消息，任一正文偏离决定稿时提示警告，发布确认独立保留。[三文件联验](../../tests/app/dev/page-publication-ai-review.ts#L247)用三次请求分别模拟规则人工修改、脚本拒绝和样式采纳后替换，核最近三条消息内有发布确认、各文件决定及对应工作流来源，再释放设计器按原指针独立读取。人工决定由夹具注入，未验浏览器排版与正式采用。

第 646 批（03-05-01-02，本地）。[逐文件决定](../../src/views/features/application/application-function-management/ui/blueprint-state/page-ai-publication-comparison.ts#L52)随请求保留当次工作流目录、工作流与设计标识、设计格式及定义原文 SHA-256。发布指针回读确认后，按文件显示该来源与正文对照，需求和文件仍只保留摘要。[人工决定](../../tests/app/dev/dev-state-page-file-closed-loop.batch.test.ts#L524)核原来源，[回读中断恢复](../../tests/app/dev/page-publication-ai-review.ts#L18)和提交后改判均核对原请求来源。结果未知时不显示已确认对照。限当前工作区，跨会话正式采用记录待验。

第 645 批（03-05-01-02，本地）。[目录加载器](../../packages/spark-ai/src/class-model/class-model/bundle/dts-class-model-bundle-loader.ts#L162)解析模型引用时沿本分片的私有声明继续查找外部分片。[独立用例](../../packages/spark-ai/src/tests/class-model/read-dts-class-model-bundle-json.bundle-loader-and-reflection.test.ts#L968)从构造参数经私有网关到外部日志类型，仅加载一次日志分片，不取无关文件。重新生成目录后，ProjectWorkspaceOptions → ScenarioViewGateway → ScenarioSubmissionJournal 已可装配运行接口。

[页面工具轮次](../../tests/app/services/page-design-ai-runner.test.ts#L631)以正式 Definition 和生成清单启动宿主，查询 getActivePageTool 与 setFileText 的方法指南，通过 model_script 写入原 script.js 视图，agent_complete 返回后按原请求交出原稿和候选，保存清单为空，存储原文未变。模型回复和文件服务由夹具提供，清单与分片 URL 由本地文件响应。未验证真实模型服务、浏览器 Worker、人工采纳或正式发布。

第 644 批（03-05-01-02，本地）。[页面工作流](../../config/agent-workflows/lmspark/homepage/agent.workflow.pageDesign/design.json)与[编译定义](../../config/agent-workflows/lmspark/homepage/agent.workflow.pageDesign/definition.json)共用五个节点。入口和 AI 调用均按[同一配置节点](../../packages/spark-project-model/src/project/project-blueprint.ts#L659)定位。[文件盘点](../../packages/spark-project-model/src/page/page-tool.ts#L346)逐个核对 rule.json、script.js、style.css 工作视图及可读正文。数据设计按[原场景](../../src/services/page-design/page-design-operation-guard.ts#L175)核对元数据，未指定时不加载。规则编辑和收尾检查当前文件能否组成页面定义。[完成方法](../../packages/spark-project-model/src/project/project-workspace.ts#L807)仅确认候选可解析，引用完整性、人工接受、保存和发布另验。缺少正式视图、实例释放、同页入口不唯一分别见[模型](../../packages/spark-project-model/src/tests/project-model.test.ts#L76)和[受限编辑器](../../tests/app/services/page-design-ai-runner.test.ts#L613)。

[设计器首发与新宿主](../../tests/ui/views/workflow-designs.test.ts#L954)对两类任务使用模拟文件服务。页面设计的发布结果除独立校验的时间戳外逐字段对照仓内编译定义。新宿主核对本次发布原文摘要，撤下后按原路径拒绝激活。[激活前](../../src/services/ai/agent-workflow-bindings.ts#L294)拒绝校验无效、缺失或错用另一任务完成方法的定义。现有部署须由发布方核对旧定义并发布适用版本。尚需独立验证真实工具轮次、人工采纳、发布后重开及企业实际消费。

第 643 批（03-05-01-02，本地）。[任务宿主](../../src/services/ai/agent-workflow-bindings.ts#L284)按构建配置 VITE_PAGE_DESIGN_WORKFLOW_DIRECTORY 和 VITE_PROJECT_PLANNING_WORKFLOW_DIRECTORY 分别定位当前应用 workflow-designs 下的单段目录。部署方提供各应用实际发布所用的目录键，应用之间仍按执行域隔离，同一构建按任务使用同名目录。禁止用含点的内部 ID 拼目录或回退到仓内文件。[缺少或无效键](../../tests/app/services/workflow-designs.test.ts#L541)在创建文件执行方前失败。定义中的内部工作流、来源设计、工具检查和原文摘要另核。

[策划首发](../../tests/ui/views/workflow-designs.test.ts#L954)在模拟文件服务中通过设计器发布项目策划定义，独立宿主经文件视图激活，来源摘要与发布原文一致。撤下后新宿主按原路径报告文件缺失且零注册。第 643 批发现页面设计样本因五个节点缺少完成方法而无法首发，第 644 批已修复并复验。部署方仍需在真实应用提供目录映射、正式发布回读与新会话证据。

第 642 批（03-05-01-01，本地）。[点击校验](../../src/views/features/application/application-function-management/ui/page-design/use-page-design.ts#L952)在预览与打开运行页时重读原节点导航地址，拒绝不可读或已改指的目标。[原生页用例](../../tests/app/dev/page-publication-component-contracts.ts#L208)使用应用功能管理登记路径，正常时只将原节点交给导航一次，不加载配置工具文件、不产生配置预览请求。上级隐藏、错路径、重复节点、错应用、错空间、地址改指、预览或直接打开时地址不可读、实例释放及工作区解除绑定均不跳转。使用模拟导航树及跳转接收方，正式版本、真实个人入口和浏览器落页仍待验证。

第 641 批（03-05-01-01，本地）。[配置页预览](../../src/views/features/application/application-function-management/ui/page-design/DevPreviewTab.vue#L318)先按原节点目标解析配置工具身份，与活动页面一致才读取三文件。装载后仍按原目标核对场景调用。[同名 Vue、其他配置页和未知参数](../../tests/app/dev/dev-preview-tab-loop.test.ts#L663)在首次打开与刷新时均显示目标不符，不读取旧工具、不挂载渲染器。[原生页](../../src/views/features/application/application-function-management/ui/page-design/use-page-design.ts#L242)另走运行导航，仍需按独立入口验证。

第 640 批（03-05-01-01，本地）。[节点切换](../../src/views/features/application/application-function-management/ui/blueprint-state/useDevState.ts#L800)通过待处理修改检查后递增响应式版本，[策划窗口](../../src/views/features/application/application-function-management/ui/blueprint-state/dev-state-ai-workflows.ts#L592)同步关闭并失效旧调用，清空临时需求、反馈和附件引用。[两个节点共用 orders](../../tests/app/dev/dev-state-blueprint-navigation.test.ts#L156)时切到第二个节点不能沿用旧窗口，重新打开从项目读回原需求和附件引用。此处仅验证编辑上下文，原生页面交付另验。

第 639 批（03-05-01-01，本地）。从[资源分支](03-04-resources.md#工作内容)接收场景定义、模型和命名视图，正式来源绑定与原次回执仍由原执行方核对。配置页预览对每个新装配的场景施加[实例限制](../../src/views/features/application/application-function-management/ui/page-design/DevPreviewTab.vue#L373)。[主场景及附加场景](../../tests/app/dev/dev-preview-tab-loop.test.ts#L650)分别查询，视图保存及整组保存均被拒绝，模拟传输只收到两次查询。[数据包](../../packages/spark-data/src/tests/crud/query-source.test.ts#L495)另核来源写入与分阶段提交。[设计器保存](../../src/views/features/application/application-function-management/ui/page-design/DevPreviewTab.vue#L271)提示取消本地试填，待核验写入按原提交查证。[切换验证](../../tests/app/dev/dev-preview-tab-loop.test.ts#L358)保留草稿及原实例，取消后解除限制。未证明原生 Vue 来源、正式发布或双企业资源隔离。

先从新运行实例读取已发布页面，再追到其候选与人工差异。另从新会话核已发布 Agent 定义。

## 异常与恢复

任一链缺证单独列出。草案保留为待审版本，禁止同名替换或借用另一链的通过结论。
