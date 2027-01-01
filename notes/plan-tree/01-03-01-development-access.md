# 01-03-01 公共开发能力

[01-03 公共开发能力与复用](01-03-shared-services.md) · [功能依据](../../docs/architecture/appworks-project-planning/requirements-traceability.md#f-01-03-01)

## 目标与边界

建设人员和 AI 能按同一版本发现并选用获准能力。建设人员提出任务，核需求、AI、数据设计和组件能力的可用范围。

## 责任与前置

**平台建设工具负责人** 牵头。确认当前建设人、创建宿主、需求版本和设计范围。建设许可与生产数据访问分别核验。

## 工作内容

| 编号 | 功能 | 输入 | 办理 | 输出与接收方 | 失败判定 |
| --- | --- | --- | --- | --- | --- |
| 01-03-01-01 <a id="01-03-01-01"></a> | 取得建设入口 | 本人、目标应用或获准创建范围 | 核可维护对象、隔离预览与发布资格 | 工作台显示本人可做的设计任务 | 设计人自动获得生产业务权 |
| 01-03-01-02 <a id="01-03-01-02"></a> | 提供建设目录 | 组件、动作、数据说明和版本 | 浏览器按 URL 读取 ClassModel JSON 清单和所需分片 | 人工选型和 AI 读取相同正式说明 | 旧缓存掩盖版本冲突 |
| 01-03-01-03 <a id="01-03-01-03"></a> | 组织业务设计 | 需求、输入输出和逻辑空间 | 先定义对象与视图，再设计节点、配置页面并登记原生页来源 | 设计人取得可比较的配置与缺口 | 按菜单推断数据宿主 |
| 01-03-01-04 <a id="01-03-01-04"></a> | 移交发布审查 | 原候选、人工选择和预览记录 | 分开核已接受、修改与拒绝项，保存后独立回读 | 发布人取得正式对象与版本范围 | 以预览或同名文件冒充生效 |

## 交付与接收

实现分工见[03-02-04 应用设计工作台包](03-02-04-design-workbench.md)、[03-02-03 AI 建设内核包](03-02-03-ai-kernel.md)、[03-03-03 应用模型与调用包](03-03-03-application-model.md)、[03-04-05 数据空间包](03-04-05-data-space.md)、[05-01-03 标准组件包](05-01-03-standard-components.md)、[04-01-03 页面交付包](04-01-03-page-delivery.md)。[03-02 需求澄清与 AI 设计](03-02-requirements.md)按实际范围独立复验。对应依据和缺口见[上级需求与源码覆盖](01-03-shared-services.md#需求与源码覆盖)。

本轮工程交接由平台建设工具负责人接收。工作台候选消费绑定同一正式 PageRuntime，成员字段不可读或成员查询被替换时不沿用旧负责人候选；人工建设页与 AI 读取同一正式说明的发布版本、建设人入口、隔离预览、发布资格和正式服务回读仍待责任方独立核实。

2027-01-01 本批独立工程复核：组织业务设计已按实际入口核对页面调用目标、显式场景、命名视图和字段输出；正常绑定、未声明场景、缺失视图、缺失输出字段及失效组件登记均有定向反例，接收方为平台建设工具负责人。移交发布审查已按原文件 DataView、工作稿来源、AI 审查决定、快照清单和发布指针核对接受、修改及拒绝路径；拒绝或来源失效时不写快照、不切指针，接收方为平台建设工具负责人。上述仅证明本地工程预检和发布审查边界，未证明建设入口、正式来源版本、发布生效、目标企业启用或正式服务回读；恢复首项为取得前置正式入口与版本绑定后，按原页面和节点重新执行同一组正常及拒绝反例。

逐文件审查只接受采纳、人工修改或拒绝。[决定与发布对照](../../src/views/features/application/application-function-management/ui/blueprint-state/page-ai-publication-comparison.ts#L17)共用同一组决定，确认人工修改必须交回本次已核全文，空文件是合法正文。[当次审查](../../src/views/features/application/application-function-management/ui/blueprint-state/dev-state-ai-workflows.ts#L474)遇到无效决定保留待审项，不允许据此保存或形成发布结论。[工作区验证](../../tests/app/dev/dev-state-page-file-closed-loop.batch.test.ts#L433)分别核对无效决定、缺失正文与人工清空后的实际保存。

## 验收标准

2026-12-31 本轮工程复验（取得建设入口、提供建设目录）。[成员字段读权](../../src/views/features/application/application-function-management/ui/use-application-function-node-data.ts#L93)在 invisible、masked 和成员查询替换反例中阻止不可信负责人目录消费，[正式页面入口](../../tests/app/features/application/application-function-management/application-function-page-entry.entry-and-data-space.test.ts#L159)覆盖原三项反例。另核成员拒读与空成员文案、目录恢复和[类型约束](../../tests/app/features/application/application-function-management/application-function-page-entry.entry-and-data-space.test.ts#L798)。人工与 AI 共用[清单入口](../../src/services/class-model-artifacts/artifact-urls.ts#L17)，页面与目录四个文件合计 158 项通过。仅完成本地 DataView 和页面消费者验证，正式本人入口、目录版本回读、AI 同版读取及业务接收未验。

2026-12-21 [第 1264 批](../data-space-retirement-ledger.md#appworks-catalog-recovery-1264)（工作包 05）。[服务器注册](../../src/platform-adapters/resources/database/server/view-ops.ts#L145)首次提交复核新增权限。待核只查本次，确认后关闭提交及测连。[删除确认](../../src/views/features/data-platform/database-management/ui/service-management-page.vue#L174)固定原键和查询，列表换选不改目标。[页面反例](../../tests/runtime/page/database/server/service-management-page.test.ts#L327)覆盖换选、丢回执、确认后仍可见。表、视图、[关系](../../src/platform-adapters/resources/database/catalog/relation/view-ops.ts#L41)和库目录共用原次恢复。

2026-12-21 [第 1263 批](../data-space-retirement-ledger.md#appworks-package-review-1263)（工作包 05）。[新增来源](../../src/platform-adapters/resources/database/catalog/catalog-parent.ts#L20)核原单选、原生键及可读原字段。[新增数据库](../../src/platform-adapters/resources/database/catalog/db-view-ops.ts#L218)固定服务器、名称和类型，[新增表](../../src/platform-adapters/resources/database/catalog/table/view-ops.ts#L179)固定父库。要求填架构名时不再猜 dbo。[原键恢复](../../tests/runtime/page/database/catalog/table-view-ops.test.ts#L352)在父视图换版后只回读原次，不把其他范围的记录插回目录。

2026-12-18 第 1111 批（01-03-01-02～04，阶段合并复验）。第 1099～1110 批覆盖工作流知识来源及线程释放、页面需求和原稿、人工审查、发布清单与指针、退出后待核提交。主仓 a30bc38ce 的根测试 899 文件 19282 项，7 包测试 179 文件 3227 项通过。生成后重新构建，发布目录逐份核 1886 个分片、2564 项类索引。[实施台账](../data-space-retirement-ledger.md#工作包矩阵g2-本地范围已确认)记录命令与范围。当前仅本地工程验证，实际发布、企业独立采用和服务回读仍按原条件验收。

2026-12-18 第 1110 批（01-03-01-04，本地验证）。[工作文件解绑](../../packages/spark-project-model/src/page/page-tool.ts#L155)只处理无修改、无待核保存的活视图。无法证明原查询、宿主、工作行或五字段可读时清除正文投影，继续释放工作区。[模型包](../../packages/spark-project-model/src/tests/page-runtime.test.ts#L869)及[工作台退出](../../tests/app/dev/dev-state-page-file-closed-loop.batch.test.ts#L703)覆盖错误版本和读取许可变化。[结果未知](../../tests/app/dev/dev-state-page-file-closed-loop.test.ts#L316)保留原绑定，按原批核验。未做实服验收。

2026-12-18 第 1109 批（01-03-01-04，本地验证）。[页面 AI 输入](../../src/views/features/application/application-function-management/ui/blueprint-state/dev-state-ai-workflows.ts#L256)按原应用、页面、文件名及工作版本核正式键。[生成](../../src/views/features/application/application-function-management/ui/blueprint-state/dev-state-ai-workflows.ts#L410)、[审查](../../src/views/features/application/application-function-management/ui/blueprint-state/dev-state-ai-workflows.ts#L459)与[撤回](../../src/views/features/application/application-function-management/ui/blueprint-state/dev-state-ai-workflows.ts#L359)复核原查询、绑定、工作行及五字段读取许可。[输入错误](../../tests/app/dev/dev-state-page-file-closed-loop.batch.test.ts#L662)不启动模型，[运行中撤权](../../tests/app/dev/dev-state-page-file-closed-loop.batch.test.ts#L153)不改稿，撤回受阻待原次恢复。仅本地验证。

2026-12-18 第 1108 批（01-03-01-04，本地验证）。[工作文件](../../src/views/features/application/application-function-management/ui/page-design/use-page-design.ts#L489)共用正式文件键、工作版本、页面、文件名及字段许可检查。[清单编辑](../../src/views/features/application/application-function-management/ui/page-design/use-page-design.ts#L823)核原查询，保存后[重读清单](../../src/views/features/application/application-function-management/ui/page-design/use-page-design.ts#L855)并比对本次正文，来源失效不创建清单快照、不切指针。原快照恢复仍按原编号核验。[字段遮蔽](../../tests/app/dev/page-publication-ai-review.ts#L467)及[并发替换](../../tests/app/dev/page-publication-ai-review.ts#L488)已本地复核，正式服务另验。

2026-12-18 第 1107 批（01-03-01-04，本地验证）。[同版本发布](../../src/views/features/application/application-function-management/ui/page-design/use-page-design.ts#L883)在快照版本与本地基线相同时重读原节点，读前读后复核目标、字段许可、文件和场景工作稿。指针已变、查询失败或新出现待审稿时不报版本未变，不写发布指针。[并发变更与重试](../../tests/app/dev/page-publication-ai-review.ts#L425)已本地复核，实服与企业采用另验。

2026-12-18 第 1106 批（01-03-01-04，本地验证）。[页面交付](../../src/views/features/application/application-function-management/ui/page-design/use-page-design.ts#L493)逐文件绑定原视图、查询、工作行和正式文件键。[发布前复核](../../src/views/features/application/application-function-management/ui/page-design/use-page-design.ts#L577)工作版本、页面、文件名、已保存正文和当次字段许可。初始不可读时不写快照，快照回读后失效时不更新发布指针。[字段遮蔽](../../tests/app/dev/page-publication-ai-review.ts#L379)及[键和版本变化](../../tests/app/dev/page-publication-ai-review.ts#L407)已本地复核，正式发布和企业采用另验。

2026-12-18 第 1105 批（01-03-01-04，本地验证）。[页面工具](../../packages/spark-project-model/src/page/page-tool.ts#L220)区分同源重读与解绑重挂。[加载工作稿](../../src/views/features/application/application-function-management/ui/blueprint-state/dev-state-ai-workflows.ts#L253)时逐文件记录原视图、查询和行，[审查](../../src/views/features/application/application-function-management/ui/blueprint-state/dev-state-ai-workflows.ts#L453)时复核。原文件重载或解绑后，旧候选不能读写新稿、阻塞新文件或在切换时撤回新稿。暂时不可读的原稿仍待审查。[同源重读与解绑重挂](../../tests/app/dev/dev-state-page-file-closed-loop.batch.test.ts#L314)已本地复核，正式发布与企业采用另验。

2026-12-18 第 1104 批（01-03-01-03，本地验证）。[页面工具](../../packages/spark-project-model/src/page/page-tool.ts#L228)在[需求发起时](../../src/services/page-design/page-design-ai-runner.ts#L188)逐文件固定查询、绑定及草稿。[首次写入](../../src/services/page-design/page-design-ai-runner.ts#L255)核原来源，后续写入核本轮最后一次实际修改。[工单用例](../../tests/app/services/page-design-ai-runner.test.ts#L924)覆盖人工同文重写、同文重查、重新绑定和运行后才取得正式文件，均拒绝旧任务写入。未替换的原稿可继续办理。正式发布与企业采用仍待独立取证。

2026-12-18 第 1103 批（01-03-01-03、01-03-01-04，本地验证）。[受限写入](../../src/services/page-design/page-design-ai-runner.ts#L275)记录本次文件查询与草稿，后续写入、自动交付和中断撤回分别复核。人工撤回再写同文时仍保留原候选供审查，不把人工稿归给脚本。[退出审查](../../src/views/features/application/application-function-management/ui/blueprint-state/dev-state-ai-workflows.ts#L548)及[权限恢复](../../src/views/features/application/application-function-management/ui/blueprint-state/dev-state-ai-workflows.ts#L373)均保护重写稿。[运行器](../../tests/app/services/page-design-ai-runner.test.ts#L892)和[工作台](../../tests/app/dev/dev-state-page-file-closed-loop.batch.test.ts#L394)复验。正式落库和发布采用仍按原对象、版本及独立回读验收。

2026-12-18 第 1102 批（01-03-01-02，本地验证）。[页面设计](../../src/services/page-design/page-design-ai-runner.ts#L152)和[项目策划](../../src/services/project-planning/project-planning-ai-runner.ts#L147)各自控制本轮知识会话。任务结束、取消或激活异常时[宿主](../../src/services/ai/agent-workflow-bindings.ts#L332)只释放本轮自建线程。[已释放会话](../../packages/spark-ai/src/class-model/knowledge/worker-knowledge-client.ts#L78)拒绝待处理查询和刷新，外部注入仍由原方管理。[页面任务](../../tests/app/services/page-design-ai-runner.test.ts#L872)、[并行策划](../../tests/app/services/project-planning-ai-runner.test.ts#L1327)和[注入隔离](../../tests/app/services/workflow-designs.test.ts#L625)以本地模拟复核。取消不改变已发命令的原次交付。

2026-12-18 第 1101 批（01-03-01-02，本地验证）。[工作流解释器](../../packages/spark-ai/src/agent/workflow/agent-workflow-runtime.ts#L136)先解析清单，再创建知识提供器。[应用宿主](../../src/services/ai/agent-workflow-bindings.ts#L316)按 ProjectWorkspace 和 ProjectBlueprint 分别选择页面设计与项目策划知识。未注入时仅加载本任务根类。[清单解析失败](../../packages/spark-ai/src/tests/workflow-host/agent-workflow-definition.test.ts#L249)不分配知识提供器，[同宿主双任务](../../tests/app/services/workflow-designs.test.ts#L611)不串用注入。待正式任务与发布方核实际版本。

2026-12-18 第 1100 批（01-03-01-02，本地验证）。[知识线程](../../packages/spark-ai/src/class-model/knowledge/worker-knowledge-client.ts#L87)装载或消息解码失败时，结束全部等待中的查询，工厂释放故障线程。调用方自带的线程仍由调用方释放。[显式刷新](../../packages/spark-ai/src/class-model/knowledge/worker-knowledge-client.ts#L129)按原清单和根类重建托管线程，不重发旧查询。[并发查询](../../packages/spark-ai/src/tests/class-model/worker-knowledge-refresh.test.ts#L112)和[页面设计任务启动失败](../../tests/app/services/workflow-designs.test.ts#L587)通过本地模拟，未验实服。

2026-12-18 第 1099 批（01-03-01-02，本地验证）。[工作流设计根类](../../src/views/app/WorkflowDesigns.vue#L73)通过标准表单输入，只查询参考知识。[切换设计或根类](../../src/views/app/workflow-designs/workflow-design-class-model.ts#L91)及重查时撤下旧选项和详情，结束时释放独占 Worker。[加载失败恢复](../../tests/ui/views/workflow-designs.test.ts#L191)、[同名重查失败](../../tests/ui/views/workflow-designs.test.ts#L207)和[同根交接、根类往返、卸载](../../tests/ui/views/workflow-designs.test.ts#L225)不回填旧结果。切换查询不写工作稿。正式环境仍需核人工与 AI 的实际选型及发布版本。

2026-12-18 第 1098 批（01-03-01-02，同路径混版本地修复）。[清单 v2](../../packages/spark-ai/src/class-model/class-model/bundle/build-dts-class-model-bundle.ts#L254)按紧凑 JSON 登记分片 SHA-256。[加载器](../../packages/spark-ai/src/class-model/class-model/bundle/dts-class-model-bundle-loader.ts#L133)在写入模型缓存前核对内容与原次。缺摘要、错版及[恢复后重读](../../packages/spark-ai/src/tests/class-model/read-dts-class-model-bundle-json.bundle-loader-and-reflection.test.ts#L404)均有验证。内置浏览器复测第 1097 批旧分片，生产 Worker 拒绝混版，正确版本返回 9 个属性及指南。按照[发布说明](../../scripts/README.md)同版部署，旧清单需重新生成。摘要只校验与所读清单的一致性，不能证明该清单获准发布或已被企业采用。

2026-12-18 第 1097 批（01-03-01-02，合并工程检查通过，版本一致性未通过）。[实施台账](../data-space-retirement-ledger.md#g2-本地工作令队列)核第 1056 至 1096 批及 1,886 份分片。内置浏览器以生产 Worker 加载 FlowRunBusinessTab，同版返回 9 个属性和说明。保留新清单，换回同路径旧分片仍可取得指南，说明为空。接续在生成、读取和缓存前核对清单指定的分片内容，覆盖同路径混版、恢复后重读和增量生成。

2026-12-18 第 1096 批（01-03-01-02，本地专项通过）。[流程设计、办理、监控及待办](03-07-02-workflow-approval.md#验收标准)补齐 24 份模块说明和 7 个类型，逐份核清单指向的 25 份分片。第 1055 批发现的模块、模型与构造器 1,316 项阻断已降至 0，独立语义门禁通过。仍有属性 7,021、方法 1,756 项说明缺口。生成证据不证明人工与 AI 在正式发布环境选用了同一版本。

2026-12-18 第 1095 批（系统与登录）。核对缺陷、[缓存](01-04-01-operations.md#验收标准)、登录、企业和个人注册、验证码共 7 份分片，区分原命令核验、明确失败后重建及验证码重发。

2026-12-18 第 1094 批（组织与任职）。核对[机构、岗位、人员及任职](02-01-02-organization.md#验收标准)的 17 份分片及 4 个类型，区分目录可见范围、档案身份与原任职关系。

2026-12-18 第 1093 批（集成模块）。复核[接口、小程序](03-07-04-external-services.md#验收标准)及[报表](03-07-03-reports.md#验收标准)的 16 份分片与 8 个类型，区分配置保存、实际调用及回读。

2026-12-18 第 1092 批（企业治理）。核对[脱敏规则](02-03-administration.md#验收标准)目录、删除、样例三份分片，区分维护资格、当前查询可读结果和实际业务脱敏。

2026-12-18 第 1091 批（共享设计宿主）。[逻辑视图设计](03-06-05-query-analysis.md#验收标准)复核模块说明和宿主配置类型，设计文件和伴随参数限定于原目标。

2026-12-18 第 1090 批（结构化配置）。核对数据编码、维度、逻辑视图、工作流共 22 份分片与 8 个类型。[维度规则删除](03-06-03-dimension.md#验收标准)区分原查询、已确认子项和待提交规则。

2026-12-18 第 1089 批（半结构化资源）。核 Excel、JSON、PDF 的 11 份模块分片，复核映射引用类别和 JSON 宿主选项。[JSON 登记](03-06-09-02-file-reference.md#验收标准)保留原次正文，私有快照类型仅在宿主内部使用。

2026-12-18 第 1088 批（数据库目录）。[表关系及应用引用](03-06-01-resource-sources.md#验收标准)沿原查询复验。核对 12 份分片、6 个类型，保留原快照校验入口与类型声明。

2026-12-18 第 1087 批（数据空间设计）。[预览归属](03-04-01-resource-design.md#验收标准)按会话及修订核对远端内容，复核 9 份分片与新增读取来源的修订说明。

2026-12-18 第 1086 批（共享记录和表格）。核对 8 份共享分片、9 个类型及[关系分页](02-01-02-organization.md#验收标准)、[关联回读](03-07-04-external-services.md#验收标准)的实例范围。

2026-12-18 第 1085 批（知识目录和响应页）。[目录和响应宿主](03-05-05-02-01-bid-project.md#验收标准)复核模型根、担保选择及人员证明。核对 9 份分片，SmartBid 目录内模块、模型及构造器三类缺口归零。

2026-12-18 第 1084 批（路线回查）。[原试次核对](03-05-05-02-bid-delivery.md#验收标准)补齐指南目录、输入来源、实发、返回和工位适配的说明，核对 5 份分片。

2026-12-18 第 1083 批（SmartBid Agent）。[办理入口](03-05-05-02-01-bid-project.md#验收标准)共用原命令构造，按清单核对 17 份分片，复验 47 个业务模型及 61 个动作。

2026-12-18 第 1082 批（SmartBid 授权、递交与交接）。[委托签署及渠道结果](03-05-05-02-01-13-bid-authoring.md#验收标准)分别复核原委托版本、签署依据和原事件范围，核对 8 个模块及 28 个类型的生成说明。

2026-12-18 第 1081 批（SmartBid 制件与成果登记）。[制件请求和回查](03-05-05-02-01-13-bid-authoring.md#验收标准)区分导出、披露、原生计价、纸件与签后件，核对 8 个模块及 19 个类型的生成说明。

2026-12-18 第 1080 批（SmartBid 审查与覆盖）。[问题登记至审定比较](03-05-05-02-01-13-bid-authoring.md#验收标准)区分问题观察、整改复验、已完成检查和原批准范围。已核 4 个模块及 17 个类型的生成说明。

2026-12-18 第 1079 批（SmartBid 交付与递交）。[冻结、封装和递交](03-05-05-02-01-13-bid-authoring.md#验收标准)按原请求、登记版本、实际成员与渠道事件逐段核验，核对 7 个模块和 16 个类型的生成说明。

2026-12-18 第 1078 批（SmartBid 后续通知）。[页09](03-05-05-02-01-bid-project.md#验收标准)按原查询、文件版本与获知时点复核应答范围。已核通知、修改文件、递交事项、章节及调用追查的 9 个模块、10 个类型分片说明。

2026-12-18 第 1077 批（SmartBid 资料使用与响应引用）。[响应分工](03-05-05-02-01-bid-project.md#验收标准)区分同一落点的各项职责。原件、使用决定、分册、分工、拟答及复核共 13 个模块、46 个类型已核生成分片。

2026-12-18 第 1076 批（SmartBid 商务与引用）。[商务承诺](03-05-05-02-01-bid-project.md#验收标准)从报价、担保和拟任材料到字段批准及事实版本分别取证。15 份分片已核对，保留原要求挂接、独立答复和使用时点。

2026-12-18 第 1075 批（SmartBid 正文领域）。[保存与采用](03-05-05-02-01-13-bid-authoring.md#验收标准)串联个人草稿、候选、原预演及采用凭据。39 份生成分片覆盖内容树、计算表、事实落点、审核摘要及交叉引用，区分固定快照与本次使用许可。

2026-12-18 第 1074 批（SmartBid 配置版本）。[配置启停](03-05-05-02-bid-delivery.md#验收标准)核对 6 份生成分片，分别说明配置作用域、当前指针、启停决定、历史结果与既有使用记录的影响。

2026-12-18 第 1073 批（SmartBid 协作）。[移交和问题办理](03-05-05-02-01-bid-project.md#验收标准)分别核对原事项版本、签收、检查目标和复验来源。7 份生成分片已核对，正文头所用基线与当前激活基线分开追踪。

2026-12-18 第 1072 批（SmartBid 委托与资料）。[页04 至 07](03-05-05-02-01-bid-project.md#验收标准)分别限定企业、项目和资料范围，[原次参数核对](../../src/views/features/application/smart-bid/authority/original-registration-view.ts#L32)覆盖调用前后标量参数的增删与替换。8 份生成分片区分委托登记、版本出处、用途决定及占用释放依据。

2026-12-18 第 1071 批（SmartBid 页面宿主）。[动作场景绑定](03-05-05-02-01-13-bid-authoring.md#验收标准)沿发布入口交给原运行实例，动作不按场景排序选择数据源。复核 9 份生成分片，覆盖正文编辑、制作审定、递交及页面调用，区分场景定位与办理资格。

2026-12-18 第 1070 批（SmartBid 审定与交付）。[原次证明](03-05-05-02-01-13-bid-authoring.md#验收标准)串联审定目标、冻结选件、实包成员、放行要求、待发登记与渠道接收。23 个模块和 59 个模型已按清单核对生成分片，分别说明批准范围、包内位置和实填观察的取证条件。

2026-12-18 第 1069 批（SmartBid 编制）。[原企业和作者](03-05-05-02-01-13-bid-authoring.md#验收标准)限定正文工作区。[三版预演](../../src/views/features/application/smart-bid/authoring/model/content-candidate-reader.ts#L233)区分候选文本来源和当前头目标，[正式制件输入](../../src/views/features/application/smart-bid/authoring/model/adoption/adopted-production-reader.ts#L19)核实原采用、合并修订与提交凭据。14 份分片已核对，不以预演替代正式采用。

2026-12-18 第 1068 批（CRM、导航宿主与企业办理）。[客户设置](../../src/views/features/application/crm/ui/customer-setting-list.vue#L2)区分权限与移交入口。[导航宿主](03-06-05-query-analysis.md#验收标准)核对唯一资源。[应用直授](../../src/views/features/application/enterprise-regist-manager/model/enterprise-app-authorization-readback.ts#L33)、[模块撤销](../../src/views/features/application/enterprise-regist-manager/model/enterprise-module-authorization-readback.ts#L19)与[默认应用资格](../../src/views/features/application/enterprise-regist-manager/model/enterprise-default-candidate.ts#L11)分开核对原企业和目标。核对 16 份分片，四个目录三类阻断从 16 降至 0。

2026-12-18 第 1067 批（应用管理）。[创建回读](03-01-identity.md#验收标准)核对原企业、本人及登记正文。[负责人选择](../../src/views/features/application/application-manager/model/application-owner-candidates.ts#L46)区分人员表主键与关系引用。[删除核验](../../src/views/features/application/application-manager/model/application-delete-settlement.ts#L68)沿原批次核对已派发项和未应用草稿。核对 10 份分片，应用管理三类阻断从 26 降至 0。

2026-12-18 第 1066 批（应用功能管理）。[节点调用](03-03-03-02-node-invocation.md#验收标准)核对原企业、本人和应用。[工具输入](../../src/views/features/application/application-function-management/ui/page-design/node-target-resources.ts#L67)与正式节点分开。[发布对照](../../src/views/features/application/application-function-management/ui/blueprint-state/page-ai-publication-comparison.ts#L68)按文件区分原稿、候选、决定与发布正文，摘要一致不能证明正式采用。核对 21 份分片，应用功能管理三类阻断从 42 降至 0。

2026-12-18 第 1065 批（服务层）。[交付方式](../../src/services/ai/ai-delivery-port.ts#L12)与保存结果分别核对。[候选检查](../../src/services/page-design/page-design-ai-runner.ts#L521)保留原规则版本、待核场景和冲突。[页面调用](../../src/services/page-design/page-tool-call.ts#L17)按节点主场景和工作区已有配置检查，[冲突清单](../../src/services/page-design/page-tool-call.ts#L119)复制后冻结。[业务首页](../../src/services/project/navigation/project-navigation-guard.ts#L79)在应用选择提交前复核关系和来源。4 份分片已核对，服务层三类阻断从 6 降至 0。

2026-12-18 第 1064 批（系统资源）。[应用授权](../../src/platform-adapters/resources/system/application-authorization/authorization-identity.ts#L8)区分文本标识和原生关系键。[流程设计](../../src/platform-adapters/resources/system/workflow/manage/flow-design/flow-design-save.ts#L145)分别核对数据库和文件。[工作台跳转](03-07-02-workflow-approval.md#验收标准)、[原待办复查](../../src/platform-adapters/resources/system/workflow/manage/flow-run-page/command/handling-waiting.ts#L62)、[办理回读](../../src/platform-adapters/resources/system/workflow/manage/flow-run-page/query/handling-readback.ts#L67)各自核对当前人和原对象，办理人可见结果无法证明后继已接收。47 份分片已核对，平台适配层三类阻断从 110 降至 0。

2026-12-18 第 1063 批（技术工作流）。[执行合同](../../src/platform-adapters/resources/structured-config/workflow-definition/execution/execution-contract.ts#L49)按首轮记录核对定义和来源，[执行图](../../src/platform-adapters/resources/structured-config/workflow-definition/execution/execution-context.ts#L48)区分可达和必经节点，[执行资源](../../src/platform-adapters/resources/structured-config/workflow-definition/execution/workflow-execution-resource.ts#L64)核对派发前后范围、节点结果和缺项。正式定义不完整时的[回归用例](03-07-02-workflow-approval.md#验收标准)覆盖打开及提交。27 份分片已核对，本范围三类阻断从 60 降至 0。

2026-12-18 第 1062 批（逻辑视图）。按[节点确认](03-06-05-query-analysis.md#验收标准)的实际消费核验原查询证明。[来源恢复](../../src/platform-adapters/resources/structured-config/logic-view/source-views.ts#L15)按类型、资源身份及名称核对唯一对象。[输出暂存](../../src/platform-adapters/resources/structured-config/logic-view/output/publication-edit.ts#L35)限定在原视图，[发布](../../src/platform-adapters/resources/structured-config/logic-view/output/publication.ts#L41)分别核验设计文件和输出登记。12 份分片已核对，确认函数签名已进入命令模型，本范围三类阻断从 24 降至 0。

2026-12-18 第 1061 批（结构化配置目录、编码、字典与维度来源）。[编码示例](../../src/platform-adapters/resources/structured-config/data-code/example-workspace.ts#L30)核对原设计与编辑值后更新草稿。[初始化](../../src/platform-adapters/resources/structured-config/data-code/initialization-workspace.ts#L29)按已保存规则办理，结果未知时只核验原批次。[字典查询](../../src/platform-adapters/resources/structured-config/dictionary/application-resource.ts#L12)区分应用与登录范围。[维度来源](../../src/platform-adapters/resources/structured-config/dimension-source/binding-readback.ts#L13)逐项回读绑定、映射与集合，[协议草稿](../../src/platform-adapters/resources/structured-config/dimension-source/commit-policy-editor.ts#L25)区分本次保存版本与后续版本。20 份分片已核对，本范围三类阻断从 42 降至 0。

2026-12-18 第 1060 批（半结构化资源）。[Excel 方案](../../src/platform-adapters/resources/semi-structured/excel-import/catalog/creation.ts#L22)区分新增、领码、回写和保留结果，[设计场景](../../src/platform-adapters/resources/semi-structured/excel-import/resource.ts#L20)由原模型校验转换、排序和版式引用。[JSON 文档](../../src/platform-adapters/resources/semi-structured/json-data/resource.ts#L13)按目录身份打开，[文件保存](../../src/platform-adapters/resources/semi-structured/file-data/file-data-resource.ts#L42)逐项确认。[PDF 上传](../../src/platform-adapters/resources/semi-structured/pdf-inspect/upload-resource.ts#L33)核验原字节，[任务恢复](../../src/platform-adapters/resources/semi-structured/pdf-inspect/init-command.ts#L215)单列恢复记录清理结果。27 份分片逐项核对，本范围三类阻断从 55 降至 0。

2026-12-18 第 1059 批（仓库资源）。[工作流文件](../../src/platform-adapters/resources/repository/agent-workflow/agent-workflow-file-owner.ts#L28)消费前复核原行身份和读取条件，明确的文件缺失、无权和查询失效分别处理。[首次发布](../../src/platform-adapters/resources/repository/agent-workflow/publication.ts#L19)与[删除](../../src/platform-adapters/resources/repository/agent-workflow/deletion.ts#L18)分别追踪原命令。[工具版本](../../src/platform-adapters/resources/repository/project-tool-version-resource.ts#L38)按应用限定查询，[设计文件](../../src/platform-adapters/resources/repository/staged-design-file-view.ts#L58)在原视图核验目标与内容。10 份分片逐项复核，仓库资源三类阻断从 18 降至 0。

2026-12-18 第 1058 批（数据库资源）。[目录装配](../../src/platform-adapters/resources/database/catalog/scenario.ts#L71)只核验宿主传入的空间和必需模型。[关系编辑](../../src/platform-adapters/resources/database/catalog/relation/form-ops.ts#L25)保留原表、主从角色与查询身份。[设计保存](../../src/platform-adapters/resources/database/catalog/table/field-view-ops.ts#L67)只接收本次指定的视图，[复制核验](../../src/platform-adapters/resources/database/catalog/table/copy-view-ops.ts#L349)沿原批次办理。[元数据同步](../../src/platform-adapters/resources/database/catalog/table/sync-view-ops.ts#L51)区分命令确认与字段回读。24 份分片的模块、模型及构造器说明均已核对，数据库资源三类阻断从 50 降至 0。

2026-12-18 第 1057 批（平台适配）。[子节点采纳](../../src/platform-adapters/project/blueprint-workspace/blueprint-workspace-child-nodes.ts#L30)固定目标并复核原会话。[蓝图导出](../../src/platform-adapters/resources/application/project-blueprint-document.ts#L23)只确认提交。[设计模型](../../src/platform-adapters/resources/data-space/design/read-formal-models.ts#L10)按设计范围读取，应用目录和企业身份各有来源。[接口命令](../../src/platform-adapters/resources/integration/api-management/runtime-bindings.ts#L15)使用同一数据集的接口和参数视图。[模板安装候选](../../src/platform-adapters/resources/integration/mp-open/miniapp-template-scope.ts#L12)比普通目录多核上架与启用条件。13 份分片补齐 17 项，平台适配仍有 359 项阻断。

2026-12-18 第 1056 批（包项目专项）。[按钮路由](../../packages/spark-component/src/components/containers/layout/action/RendererButton/button-route-visibility.ts#L15)仅筛选展示入口，[保存回执](../../packages/spark-component/src/page/actions/action-save-receipt.ts#L10)按原视图和本次新增确认数判断是否续办。[执行配置](../../packages/spark-data/src/runtime-data-set-plan/parser.ts#L72)保留表级接口与 CRUD 策略的缺省状态。[清单加载器](../../packages/spark-ai/src/class-model/class-model/bundle/dts-class-model-bundle-loader.ts#L57)按清单 URL 定位分片，[Worker 客户端](../../packages/spark-ai/src/class-model/knowledge/worker-knowledge-client.ts#L67)构造时即发起初始化，首次失败后显式刷新才重试。重新生成后包项目三类阻断合计从 7 降到 0，全仓仍有 1,309 项，见[实施台账](../data-space-retirement-ledger.md#g2-本地工作令队列)。

2026-12-18 第 1055 批（05 合并复验发现，专项未通过）。重新生成后，指南 JSON Schema 检查通过，模块、模型与构造器说明仍有 1,316 项阻断。按[实施台账](../data-space-retirement-ledger.md#g2-本地工作令队列)核对源码和消费者。组件包先核按钮路由条件及保存回执，数据包核执行计划，AI 包核清单加载和工作线程构造条件。随后核平台适配、服务与页面。各批比较重新生成的实际分片、成员及调用方，按本节点既定命令复测。生成文件不手改、不提交。

2026-12-16 第 756 批（01-03-01-04）。[表单回填审查](../../src/views/features/application/application-function-management/ui/use-application-function-ai.ts#L540)按生成时的视图、字段键、顺序标识、标签、原值和原建议核对完整候选集，允许单改拟采用值。[同键改标签、额外行和对照值变化](../../tests/app/features/application/application-function-management/application-function-page-entry.ai-and-prototype.test.ts#L1402)均停止回填。仅改拟采用值的同键替换与人工更新在此视图中无法区分。回填只进入编辑态，正式保存、版本回读与独立采用另验。

2026-12-16 第 755 批（01-03-01-03）。[节点选择数据空间](../../src/views/features/application/application-function-management/ui/blueprint-data-space/NodeDataSpaceBinding.vue#L131)只接受当前目录中唯一命中的原行及未转换的正式文本键。[目录换绑、同键替换、重复键、边界空白与数字键](../../tests/app/dev/blueprint/blueprint-scene-picker.test.ts#L186)均保留原绑定，不发选择事件。[单独保存](../../src/views/features/application/application-function-management/ui/use-application-function-data-space.ts#L134)前核对当前节点和 conid 编辑值。[旧事件指定甲、当前草稿选乙](../../tests/app/features/application/application-function-management/application-function-page-entry.entry-and-data-space.test.ts#L551)时不保存并保留乙，正常选择仍按正式回读开放内容设计。此处只验证设计绑定，运行数据来源和当前人的访问许可另验。

2026-12-16 第 754 批（01-03-01-02）。[Worker](../../packages/spark-ai/src/class-model/knowledge/worker-knowledge-handler.ts#L32)和直接查询共用[清单及分片读取](../../packages/spark-ai/src/class-model/class-model/bundle/dts-class-model-bundle-loader.ts#L367)，保留按需加载和本次内存复用，重新请求时先验证浏览器缓存。[同址更新](../../packages/spark-ai/src/tests/class-model/read-dts-class-model-bundle-json.bundle-loader-and-reflection.test.ts#L420)模拟旧缓存，刷新后指南和直接查询都读到新声明。用本地构建在 Edge 设置一天缓存，初始化并读取 PageTool 指南，再刷新重读。清单共三次请求含两次条件请求，PageTool 分片两次含一次条件请求，指南一致。该检查不证明部署端跨文件原子发布，正式交付仍需核同一发布版本。

2026-12-16 第 753 批（01-03-01-01）。[蓝图工作台](../../src/views/features/application/application-function-management/ui/use-application-function-page.ts#L728)按正式应用键和原行确认设计对象，在切换工作区、装配蓝图及定位节点后核对本次目录读取。[同键重查](../../tests/app/features/application/application-function-management/application-function-page-entry.entry-and-data-space.test.ts#L309)使原入口失效，不再按旧结果装配蓝图。[AI 生成](../../tests/app/features/application/application-function-management/application-function-page-entry.ai-and-prototype.test.ts#L204)仅在本次目录允许读取时采用应用名称。此处核对设计对象和字段消费，创建范围、隔离预览、正式发布资格与生产数据许可仍须分别按本人实际入口取证。

2026-12-13 第四十六批（公共开发能力，1 批）核对平台会话、目录、应用激活、导航、权限与服务命令的声明，区分入口、发布及运行时授权。延伸核对工具文件和场景发布恢复，明确原浏览器记录含场景原文。47 个文件的 113 项说明已补齐，全仓三类缺口剩 1580 项。

2026-12-13 第四十五批（公共开发能力，1 批）核对宿主服务、场景登记、页面装载、请求及工作流设计声明。策划附件保留未接通状态，文件识别不作为上传证明。21 个分片对应的 69 项缺口清零。全仓三类缺口剩页面 927 项和平台适配 766 项。

2026-12-13 第四十四批（公共开发能力，1 批）核对 AI 工作流定义、校验、试运行与宿主绑定，以及声明模型的提取与读取，核对 15 个分片，AI 包的 6 项模块、107 项模型和 1 项构造说明全部补齐。包内 312 例与应用消费者 60 例通过，未签收实服。

2026-12-13 第四十三批（公共开发能力，1 批）核对节点树、关系表达式、文件和正式查询协议、运行计划及保存规则声明，核验 18 个分片，数据包模块、模型和构造三类缺口清零。另有成员说明不在这三类统计内。全仓三类仍有 1876 项。

2026-12-13 第四十二批（公共开发能力，1 批）核对数据表、视图、数据集与公共类型的生成说明，复核原次提交、字段权限和延期刷新边界。33 个分片对应的 75 项说明已补齐。刷新冲突保持原消息并显式报告 DataViewUnsavedChangesError，草稿保留。

2026-12-13 第四十批（公共开发能力，1 批）核对正式查询、行权限和保存回执的模型说明与数据包模块归属，23 个模块目录与分片归属一致，补齐 40 项说明，全仓语义门禁剩 2006 项。

2026-12-13 第三十八批（公共开发能力，1 批）复核数据包剩余策略模块的查询输入、父结果证明、树节点与草稿恢复合同，复核 29 个分片和 87 个消费者用例。模块 29、构造 23、模型 11 项全部消除，数据包其他目录仍有 170 项。

2026-12-13 第三十六批（公共开发能力，1 批）核对查询、编辑与数据集保存的 29 个模块及相关构造、草稿类型，重新生成后逐个验证 29 个分片，补齐 29 项模块、3 项模型、12 项构造说明。全仓语义门禁剩 2109 项，其中数据包 233 项。

2026-12-13 第三十四批（公共开发能力，1 批）按字段、菜单、行上下文、动作和宿主调用核标准组件包声明，复核生成分片与实际绑定。 标准组件包 34 项与数据包 3 项说明已补齐，原生值比较由数据包公共入口提供。

2026-12-13 第三十二批（公共开发能力，1 批）核应用壳导航、系统页身份、发布清单及运行池说明。生成后核声明、应用壳测试和工作台消费者。 应用壳 26 项阻断缺口归零，84 项包测试、5 项原生会话和 49 项平台路由测试通过。

2026-12-13 第三十批（公共开发能力，1 批）核项目模型包的蓝图、页面和场景说明。按实际声明补齐模块、模型和构造器语义，生成后按包复查，保持原成员和计划树引用。 项目模型包 26 项阻断缺口归零，343 项包测试通过。

建设目录生成后，同时核对 JSON Schema 与成员清单，保留显式属性说明和只读约束。函数返回类型与显式属性交叉时，不能丢失推断属性，也不能恢复已排除字段。按源码所属包和实际消费者补齐模块、模型、构造器说明，再生成并执行 `node scripts/verify-class-model-semantic-gaps.mjs`。验收要求这三类缺口为零。当前缺口与分布见[实施台账](../data-space-retirement-ledger.md#g2-本地工作令队列)。

从同一需求分别人工配置和 AI 辅助生成，核两者实际选用的视图和组件版本。移除必需组件后，依赖该组件的方案须明确报缺项。

## 异常与恢复

版本或分片不全时保留原草案，补齐同版目录后重新评审受影响配置。
