# 03-02-04-02 实现人工审查和版本采纳

[03-02-04 应用设计工作台包](03-02-04-design-workbench.md) · [节点标准](../../docs/architecture/appworks-project-planning/README.md#节点格式)

[工作内容](#工作内容) · [现状与建设计划](#现状与建设计划) · [验收标准](#验收标准)

## 目标与边界

建设人和 AI 消费同版能力说明。ClassModel 是生成的 JSON 数据，浏览器通过 URL 引用，生成产物不提交到 Git。

## 责任与前置

**设计工作台负责人** 牵头。以公开源码声明及 JSDoc 为依据，按真实消费者确认兼容范围。先核签名、投影和运行读取，未定的生成策略只在有独立依据和工作令时实施。

办理时先确定建设范围和数据引用。能力目录可并行准备。蓝图和页面经人工审查后才能进入正式交付。编号表示工作归属。

## 工作内容

| 编号 | 功能 | 输入 | 办理 | 输出与接收方 | 失败判定 |
| --- | --- | --- | --- | --- | --- |
| 03-02-04-02-01 <a id="03-02-04-02-01"></a> | 核对结构化签名 | 正式类型声明及 JSDoc | 核参数、联合、元组、回调子模型及可选字段 | 工具与指南共用同一签名结构 | 文本展示与可执行定义各有语义 |
| 03-02-04-02-02 <a id="03-02-04-02-02"></a> | 核组合类型投影 | 交集、联合及递归引用样本 | 校验组合约束与成员能同时读取 | 调用方可解析组合及跨文件引用 | 展开后丢约束或递归失效 |
| 03-02-04-02-03 <a id="03-02-04-02-03"></a> | 核同文件成员解析 | 已登记的同次声明及引用 | 分开核同文件字段、方法和跨文件关系 | 设计器获得正确成员和来源 | 按同名合并外部类型 |
| 03-02-04-02-04 <a id="03-02-04-02-04"></a> | 装载正式目录 | 获准 URL、清单、分片、版本 | 浏览器按版本装载 ClassModel JSON 并解析引用 | 人工与 AI 获取同一能力目录 | 分片缺失回退旧目录或提交生成数据 |
| 03-02-04-02-05 <a id="03-02-04-02-05"></a> | 确认采用与使用 | 候选、人工差异及原需求 | 分项接受、修改或拒绝，核独立打开的生效版本 | 应用发布人员取得交付范围和未采纳记录 | 同名内容冒充原候选或未发布即启用 |
| 03-02-04-02-06 <a id="03-02-04-02-06"></a> | 明确建设范围 | 获准的需求版本、应用和建设身份 | 区分创建、维护和查看范围，固定输入输出与人工待决项 | 设计人取得本次建设依据 | 按旧需求自动覆盖当前草案 |
| 03-02-04-02-07 <a id="03-02-04-02-07"></a> | 策划数据与引用 | 业务对象、字段、关系和视图 | 先设计逻辑场景，按适用企业另核正式来源绑定 | 数据空间收到设计输入，页面只取得逻辑引用 | 创建宿主默认取得生产数据 |
| 03-02-04-02-08 <a id="03-02-04-02-08"></a> | 编制蓝图与页面 | 节点任务、参数映射、页面声明与目录 | 维护导航和隐藏任务，编排组件、动作与返回，单独登记 Vue 来源 | 应用模型和页面交付分别取得待审定义 | 菜单代替完整蓝图 |
| 03-02-04-02-09 <a id="03-02-04-02-09"></a> | 移交生效版本 | 采纳差异、预览范围和逐对象保存结果 | 核发布依赖和实际版本，交企业分别启用并新开验证 | 应用交付人取得正式对象、未决项和消费记录 | 预览成功替代正式生效 |

## 交付与接收

实现分工见[类型与签名合同](../../packages/spark-ai/docs/class-model/typedoc-signature-alignment.md)。生成器对外只暴露正式公共成员。工作台核版本、清单和分片，组件指南与候选选择消费同一次目录结果。生成端后移属于后续服务交接，不在浏览器内重新生成。

### 需独立决策的范围

如成员仍有缺口，先评估只在读取时沿声明关系取得有效属性，验证循环、重名及既有格式。若考虑只为 Vue 发出声明并直接读取 TS 源码，须单独评审清单键、兼容版本、增量失效和全部消费者，不能据此直接切换现行生成链。

对应的[当前实现与差距](../../docs/architecture/code-map/README.md#project-p11)由[03-05 应用交付与工单联验](03-05-release.md)复验。核原版本、实际消费和不可复用的旧结果。

### 现状与建设计划

共同交付还涉及[spark-reference-data](00-appworks-plan.md#package-spark-reference-data)、[spark-numbering](00-appworks-plan.md#package-spark-numbering)、[spark-batch](00-appworks-plan.md#package-spark-batch)、[spark-page-delivery](00-appworks-plan.md#package-spark-page-delivery)。现有协作包为[spark-ai](00-appworks-plan.md#package-spark-ai)、[spark-app](00-appworks-plan.md#package-spark-app)、[spark-component](00-appworks-plan.md#package-spark-component)、[spark-data](00-appworks-plan.md#package-spark-data)、[spark-project-model](00-appworks-plan.md#package-spark-project-model)。先固定需求与建设范围，设计数据、节点及页面，人工选定差异后交发布人。签名投影由生成侧供给，工作台只验证消费。校验入口的 JSON 参数为类型引用，不据此要求工作台引入额外运行包。 [判断口径](00-appworks-plan.md#从现有包查建设计划)

| 交付项 | 已有功能与源码 | 优先动作 | 缺口或未证条件 | 建设与接收 |
| --- | --- | --- | --- | --- |
| [03-02-04-02-01](#03-02-04-02-01) 核对结构化签名 | 生成器可同时取得签名文本和结构化参数。[declaration-member-projectors.ts 132](../../packages/spark-ai/src/class-model/class-model/declaration/declaration-member-projectors.ts#L132)、[declaration-member-projectors.ts 134](../../packages/spark-ai/src/class-model/class-model/declaration/declaration-member-projectors.ts#L134) | 验证复用 | 需核指南、工具参数和回调类型是否同源 | 生成方交一份正式描述，工作台用可选参数和回调样本对照选型 |
| [03-02-04-02-02](#03-02-04-02-02) 核组合类型投影 | 已有交集和联合的公共属性投影。[class-model-schema-projection.ts 203](../../packages/spark-ai/src/class-model/class-model/schema/class-model-schema-projection.ts#L203)、[class-model-schema-projection.ts 196](../../packages/spark-ai/src/class-model/class-model/schema/class-model-schema-projection.ts#L196) | 验证复用 | 公共属性不足以证明分支约束与递归引用完整 | 同一输入核互斥分支、必需成员和递归引用，拒绝丢约束的候选 |
| [03-02-04-02-03](#03-02-04-02-03) 核同文件成员解析 | 可提取类型节点成员并标示声明来源。[type-alias-member-projection.ts 74](../../packages/spark-ai/src/class-model/class-model/declaration/type-alias-member-projection.ts#L74)、[declaration-member-projectors.ts 55](../../packages/spark-ai/src/class-model/class-model/declaration/declaration-member-projectors.ts#L55) | 验证复用 | 同文件同名、外部引用及有效成员需定向验证 | 由生成方交带来源的成员样本，工作台按正式引用定位，冲突停止选用 |
| [03-02-04-02-04](#03-02-04-02-04) 装载正式目录 | 浏览器取得清单 URL，加载器分开读取清单与文件。[workflow-design-class-model.ts 128](../../src/views/app/workflow-designs/workflow-design-class-model.ts#L128)、[dts-class-model-bundle-loader.ts 249](../../packages/spark-ai/src/class-model/class-model/bundle/dts-class-model-bundle-loader.ts#L249)、[dts-class-model-bundle-loader.ts 130](../../packages/spark-ai/src/class-model/class-model/bundle/dts-class-model-bundle-loader.ts#L130) | 验证复用 | 异版分片、缓存失效和生成端后移需分开验证 | 按同版 URL 核人工与 AI 实际消费，缺片停相应能力，不提交生成 JSON |
| [03-02-04-02-05](#03-02-04-02-05) 确认采用与使用 | 蓝图先算差异。独立节点可分别采纳、修订送审文字或拒绝，移动与两侧排序共同决定。多项或修订后重算清单，再确认一次。拒绝项保留原稿，页面来源限原批回读的节点。[ProjectPlanningDocumentImportDialog.vue 72](../../src/views/features/application/application-function-management/ui/blueprint-planning/ProjectPlanningDocumentImportDialog.vue#L72)、[dev-state-ai-workflows.ts 789](../../src/views/features/application/application-function-management/ui/blueprint-state/dev-state-ai-workflows.ts#L789)、[project-planning-ai-runner.ts 109](../../src/services/project-planning/project-planning-ai-runner.ts#L109)、[project-planning-agent-workflow-binding.ts 452](../../src/services/project-planning/project-planning-agent-workflow-binding.ts#L452)、[grouped-planning-contract.test.ts 179](../../tests/app/services/project-planning/grouped-planning-contract.test.ts#L179)。差异计算移入项目模型包。[blueprint-replacement.ts 62](../../packages/spark-project-model/src/io/blueprint-replacement.ts#L62)、[blueprint-node-save.ts 202](../../src/views/features/application/application-function-management/ui/blueprint-navigation/blueprint-node-save.ts#L202)、[获准树](../../packages/spark-project-model/src/io/blueprint-adoption.ts#L167)、[移动联动](../../packages/spark-project-model/src/tests/io/blueprint-adoption.test.ts#L85)、[工作台决定](../../src/views/features/application/application-function-management/ui/blueprint-state/dev-state-ai-tool-display.ts#L84)、[修订与取消](../../tests/app/dev/dev-state-project-planning.test.ts#L683)、[独立回读](../../tests/app/services/project-planning/grouped-planning-contract.test.ts#L17)、[页面来源](../../tests/app/services/project-planning-ai-runner.test.ts#L953) | 补齐功能 | 当前工作台保留节点决定摘要，尚未核实跨会话的正式决定记录。缺原需求到原候选、人工决定和生效对象的完整对账。 | 两个独立叶节点甲、乙只采纳甲时，审批、派发、回执和重开均只含甲的变化，乙保留未采纳记录。修改后复核差异，必要联动缺项不得提交，另验生效版。 |
| [03-02-04-02-06](#03-02-04-02-06) 明确建设范围 | 个人 DOCX 可在原蓝图会话登记、核对原件。个人文件 ID 不写入需求修订。[project-planning-attachments.ts 25](../../src/services/project-planning/project-planning-attachments.ts#L25)、[项目管理入口](../../src/views/features/application/application-manager/ui/application-manager-page.vue#L400) | 解除限制 | 尚缺项目正式附件与需求修订的版本绑定 | 核项目切换、同名换件、读取权撤销与工具按原引用独立读取 |
| [03-02-04-02-07](#03-02-04-02-07) 策划数据与引用 | 有字段建设、定义保存和运行装配入口。[field-create-session.ts 103](../../src/platform-adapters/data-space/model-source/field/field-create-session.ts#L103)、[data-space-definition-save.ts 269](../../src/platform-adapters/data-space/model-source/data-space-definition-save.ts#L269)、[assembler.ts 376](../../src/platform-adapters/data-space/assembler.ts#L376) | 核定合同 | 逻辑设计与各企业正式来源的权威关系待核 | 同一设计在两个企业映到不同资源，缺映射时只停依赖项 |
| [03-02-04-02-08](#03-02-04-02-08) 编制蓝图与页面 | 工作区有节点保存、组件化编辑与页面交付端口。[blueprint-node-save.ts 202](../../src/views/features/application/application-function-management/ui/blueprint-navigation/blueprint-node-save.ts#L202)、[DevFileEditor.vue 107](../../src/views/features/application/application-function-management/ui/page-design/DevFileEditor.vue#L107)、[page-design-inline-delivery.ts 88](../../src/services/page-design/page-design-inline-delivery.ts#L88) | 补齐功能 | 导航、隐藏节点、页面声明与视图变更需联合校验 | 分别交蓝图和页面责任方核输入、事件及返回，Vue 入口独立登记 |
| [03-02-04-02-09](#03-02-04-02-09) 移交生效版本 | 页面有发布证明，企业配置可回读。[page-tool-publication.ts 288](../../packages/spark-page-delivery/src/page-tool-publication.ts#L288)、[page-runtime-pool.ts 540](../../packages/spark-app/src/router/page-runtime-pool.ts#L540)、[enterprise-config-readback.ts 114](../../src/platform-adapters/resources/system/enterprise-registration/enterprise-config-readback.ts#L114) | 验证复用 | 单页发布不能证明企业已采用整套应用 | 逐企业核模块、配置、依赖和调用来源，按发布版本独立打开 |

2026-12-20 [第 1248 批](../data-space-retirement-ledger.md#appworks-domain-packages-1248)（03-02-04-02-08）。蓝图候选采用继续由工作台编排。仅正式页面快照与恢复约束交给页面交付包。

2026-12-20 [第 1247 批](../data-space-retirement-ledger.md#appworks-capabilities-1247)（03-02-04-02-08）。规划输入、蓝图差异及候选命令共用自有属性冻结。工作台仍决定是否采纳，包内不保存业务候选或审批意见。

2026-12-21 [第 1265 批](../data-space-retirement-ledger.md#appworks-tool-origin-1265)（03-02-04-02-05，协作验收）。工作台按原次工具核蓝图差异和逐文件人工决定。手改、拒绝、实际采纳和已确认后失败分别验证。正式采用仍按发布与独立重开证明。

2026-12-21 [第 1268 批](../data-space-retirement-ledger.md#appworks-planning-revision-1268)（03-02-04-02-05，本地已验）。工作台发布前重核原项目、祖先和目标。两次读取之间换回原材料或调用目标，旧发布依据失效。新读取不带旧决定，草稿保留且不上传。同版重载和无关节点编辑保留原决定。

## 验收标准

2026-12-30 [第 1358 批](../data-space-retirement-ledger.md#appworks-ai-1358)（03-02-04-02-05，本地）。以工作台的本次审查为界，修改仅限送审的名称和说明。被拒绝的节点不能冒领本次候选来源。独立发布与跨会话决定记录仍要按原需求、候选与生效版核对。

2026-12-21 [第 1274 批](../data-space-retirement-ledger.md#appworks-component-guides-1274)（03-02-04-02-03、04，本地已验）。[知识服务](../../packages/spark-ai/src/class-model/knowledge/dts-bundle-class-model-knowledge-service.ts#L176)保留命名组合的唯一原声明。[显式选取](../../packages/spark-ai/src/class-model/class-model/declaration/type-alias-member-projection.ts#L94)要求同一属性来源。两版知识 Worker 各核 240 个组件声明，确认按名与工作流根查询一致。另对照 46 份规则查属性和方法，恢复 28 组、271 处配置使用。

2026-12-20 第 1235 批（03-02-04-02-03～04，工作包 20，本地已验）。按 05-01-01 的公开成员合同，[知识服务](../../packages/spark-ai/src/class-model/knowledge/dts-bundle-class-model-knowledge-service.ts#L114)先固定根模型可达范围，再合并组件公开成员。[工作流设计器](../../src/views/app/workflow-designs/workflow-design-class-model.ts#L137)与按名称查组件的结果在 240 个声明上逐项一致，关键词可命中继承成员。见[本批记录](../data-space-retirement-ledger.md#appworks-component-members-1235)。

2026-12-20 第 1234 批（03-02-04-02-02～04，工作包 20，本地已验）。[限定引用解析](../../packages/spark-ai/src/class-model/class-model/bundle/dts-class-model-bundle-loader.ts#L176)按文件及定义键保留跨文件引用的内部约束。原生页面、数据空间及蓝图五个模型的装配失败已修复。按参数引用反查 53 个公开模型，逐个独立装配，核缺片、刷新、同名冲突、递归约束与脚本交接。见[本批记录](../data-space-retirement-ledger.md#appworks-shard-reference-1234)。

2026-12-20 第 1233 批（03-02-04-02-03、04，工作包 20，本地已验）。[加载器](../../packages/spark-ai/src/class-model/class-model/bundle/dts-class-model-bundle-loader.ts#L138)只发布清单指定分片的公开符号。[本地引用](../../packages/spark-ai/src/class-model/class-model/declaration/dts-model-links.ts)按声明对象解析，内部参数不借用其他文件的类型或操作。反序装载全部 1,893 份分片，2,568 个公开名称逐一匹配，840 个内部名称均拒绝直接查询。独立重读、递归参数、同名异源、显式导入和脚本消费通过。见[本批记录](../data-space-retirement-ledger.md#appworks-shard-scope-1233)。

2026-12-20 第 1232 批（03-02-04-02-01～04，工作包 20，本地已验）。文件头曾遮住首个模型缺失的说明，名称模板和过时来源也能进入指南。分离模块与声明读取，修正七包及宿主的 600 条成员、273 条模型和 54 条模块说明。按原文件、公开索引、签名与消费端核对，保留内部声明边界。首轮全量中页面设计超时，改为每次遍历只枚举一次清单，并先排除不含原名的文本。公开指南、运行时装配及原配置全量复验通过。见[生成、回归与交付记录](../data-space-retirement-ledger.md#appworks-member-meaning-1232)。

2026-12-20 第 1229 批（03-02-04-02-01、05，工作包 20，本地验收）。两个模型的 editNodeTree 均从正式分片读取结构化回调，按公开名称查到 SparkNodeTree.replaceRoot。模拟工具轮次经正式工作流定义生成规则和脚本两份待审候选，原文件未提交。回调期间同值刷新、撤稿后重写及重新绑定均保留新稿。见[工作令和跨层验收](../data-space-retirement-ledger.md#appworks-callback-1229)。

2026-12-20 第 1228 批（03-02-04-02-01～04，工作包 20，本地验收）。从 100 份声明补齐 202 处只重述类型名称的说明，生成报告区分 `weak-model-jsdoc` 与缺少注释。按原文件和模型名复查 200/200，另核 2 处内部类型。浏览器知识 Worker 实读公开模型 178/178，原成员与公开范围保留。见[按键比对与构建验收](../data-space-retirement-ledger.md#appworks-models-1228)。

2026-12-20 第 1226 批（03-02-04-02-01～04，工作包 20，本地验收）。按文件名编号与公共依赖顺序，七个包的 2,691 项、服务合同和宿主的 6,087 项成员说明均已逐键回查。直接成员在原声明给出取值、约束或动作条件。派生成员从唯一来源读取，必要时由具名类型明确说明。交叉类型同名、多重签名、外部库和重复说明无唯一依据时保持缺口。原 7,016 个属性和 1,762 个方法在生成分片中均有说明。后续验收仍比对实际成员及来源，不以模块门禁通过代替。详见[本批证据](../data-space-retirement-ledger.md#appworks-members-1226)。

2026-12-19 第 1171 批（03-02-04-02-09，本地）。[同版移交](../../src/views/features/application/application-function-management/ui/page-design/use-page-design.ts#L883)回读节点后与新版本共用运行校验、正式模型绑定复核、工作来源比对和视图默认值检查。稳定时不写指针。[工单反例](../../tests/app/dev/page-publication-ai-review.ts#L601)在同版回读时分别换附加场景模型、Dataset Plan 或脚本来源，均不报同版成功、不展示发布对照。原回执恢复仍独立。运行入口的同版及异版双企业夹具另验，未证明真实企业启用。

2026-12-19 第 1170 批（03-02-04-02-08，本地）。[决定依据](../../src/views/features/application/application-function-management/ui/blueprint-state/dev-state-ai-workflows.ts#L949)随实际校验的规则固定场景文件与修订，保留宿主组件检查。发布准备中的原决定遇到依赖变化即失效，新读取不再附旧校验。[工单规则](../../tests/app/dev/dev-state-page-file-closed-loop.batch.test.ts#L748)覆盖换模型、撤销回原文、声明但未用的场景。[组件](../../tests/app/dev/dev-state-page-file-closed-loop.batch.test.ts#L723)分别撤下默认登记和锁定版本。未修改工作稿与已发快照核验路径，真实发布及企业采用待验。

2026-12-19 第 1169 批（03-02-04-02-07，本地）。[场景装配](../../src/platform-adapters/data-space/assembler.ts#L405)按正式模型 ID 检查本次适配器登记，继承值、访问器或显式空值在绑定前拒绝。未登记专用适配器的普通模型仍使用正式来源。[同一工单设计](../../tests/runtime/data-space/lowcode-scenario-assembly.test.ts#L674)按 A 命令、B 普通查询、A 命令独立装配，核各自资源和模式。夹具不证明真实租户映射与业务权限。

2026-12-19 第 1168 批（03-02-04-02-06，本地验证）。工作包 20。[蓝图策划](../../src/services/project-planning/project-planning-ai-runner.ts#L221)和[页面设计](../../src/services/page-design/page-design-agent-workflow-binding.ts#L74)共用[节点调用检查](../../packages/spark-project-model/src/blueprint/project-blueprint-node.ts#L183)。正式树整体回读时，逐一核对已有节点及本轮批准新增的身份。仅批准修改说明不能替换发布指针、桌面或移动目标、打开方式、菜单发布、场景和模型。[派发前](../../tests/app/services/project-planning-ai-runner.test.ts#L443)变化拦截旧输入。[已确认保存](../../tests/app/services/project-planning-ai-runner.test.ts#L514)后错配保留原请求、候选和已保存状态，拒绝覆盖当前树及交给页面使用。发布指针不代表附件版本。正式身份授权和附件写入仍待服务合同。

2026-12-19 第 1167 批（03-02-04-02-05，本地验证）。工作包 20。[审查交接](../../src/views/features/application/application-function-management/ui/blueprint-state/dev-state-ai-workflows.ts#L459)按原次草稿归属区分独立替换和审查时复制。[拒绝按钮](../../src/views/features/application/application-function-management/ui/page-design/page-design-pane.vue#L46)分别提示保留人工稿或恢复原稿。人工重建稿即使与候选同文也保持拒绝，[发布对照](../../src/views/features/application/application-function-management/ui/blueprint-state/page-ai-publication-comparison.ts#L122)明确说明相同正文及保留来源。[工单登记](../../tests/app/dev/page-publication-ai-review.ts#L271)覆盖首次和连续拒绝、单次保存、清单读回与[独立重开](../../tests/app/dev/page-publication-ai-review.ts#L376)。[挂载测试](../../tests/app/features/application/application-function-management/application-function-page-entry.ai-and-prototype.test.ts#L1438)核按钮文案和点击时的稿件。未验跨会话正式采用及企业启用。

2026-12-19 第 1166 批（03-02-04-02-04，本地验证）。工作包 20。[清单读取](../../packages/spark-ai/src/class-model/class-model/bundle/dts-class-model-bundle-loader.ts#L279)核版本目录、声明来源与五类倒排索引，按需取得分片并核摘要后，再对照[组件描述](../../packages/spark-ai/src/class-model/class-model/bundle/dts-class-model-bundle-loader.ts#L312)。[错配和刷新](../../packages/spark-ai/src/tests/class-model/read-dts-class-model-bundle-json.projection-and-shards.test.ts#L887)核旧文件、漏项、重复、异名及失败无缓存。[工作台与 AI](../../tests/scripts/class-model/component-manifest.test.ts#L37)使用同一带版本的清单 URL，拒绝索引和分片描述不一致的组件，刷新后重新取得方法。Edge 本机 HTTP 实测见实施台账第 1166 批。部署地址及正式服务分发待核。

2026-12-19 第 1165 批（03-02-04-02-03，本地验证）。工作包 20。[重载键](../../packages/spark-ai/src/class-model/class-model/schema/class-model-json-schema-def-keys.ts#L13)按同名声明顺序分别保存参数与返回值。单签名仍使用原键。[类与交叉类型](../../tests/scripts/class-model/type-reference-identity.test.ts#L345)的两次派发分别指向本地 Worker 和外部 Worker。旧分片若只有共享签名则[拒绝装载](../../packages/spark-ai/src/tests/class-model/class-model-schema-projection.test.ts#L209)，需一并更新生成数据与消费端。[方法指南](../../packages/spark-ai/src/tests/class-model/dts-surface-to-runtime-api.test.ts#L432)列出两个签名，脚本按名称调用有歧义时不派发，单签名仍可调用。

2026-12-19 第 1164 批（03-02-04-02-02，本地验证）。工作包 20。[声明投影器](../../packages/spark-ai/src/class-model/class-model/schema/class-model-declaration-schema.ts#L59)复用本轮编译程序，先合并交叉对象再按联合分支封闭字段。通过[节点投影](../../packages/spark-ai/src/class-model/class-model/declaration/dts-type-schema.ts#L43)传递至嵌套对象。[工单脚本](../../tests/scripts/class-model/type-reference-identity.test.ts#L100)实际生成、装载后验证公共 ID、分派人与关闭原因，拒绝缺项、串支与未知字段。[同名字段](../../packages/spark-ai/src/tests/class-model/parameter-schema.test.ts#L35)取共同约束，保留必填、零和假。实服采用另核。

2026-12-19 第 1163 批（03-02-04-02-01，本地验证）。工作包 20、02。[声明投影](../../packages/spark-ai/src/class-model/class-model/declaration/dts-type-schema.ts#L64)保留普通必填参数和内联解构对象的必填字段。this 不作为调用参数，选填、初始化与普通剩余参数可省略。[参数校验](../../packages/spark-ai/src/tests/class-model/parameter-schema.test.ts)区分漏项和零、假。[工作台](../../tests/app/services/project-planning/grouped-planning-contract.test.ts#L225)读正式生成分片，替换子树和读节点分别要求 input、nodeId，完成策划可省略输入。本地生成与验证，不证明线上已采用。

2026-12-16 第 801 批（03-02-04-02-09，本地）。[交付提示](../../src/views/features/application/application-function-management/ui/page-design/use-page-design.ts#L441)在发布指针核对后列出版本、主场景、调用场景和节点调用摘要，缺调用证明时明确提示。[新发布](../../tests/app/dev/page-publication-ai-review.ts#L363)对照按版本重读的清单，[恢复原回执](../../tests/app/dev/use-dev-state-page-data-history.publication.test.ts#L1449)只确认原指针，不把新工作稿的调用范围带入原发布。两种结果均保留企业启用与运行消费待核验。未单验同版本分支和实服启用。

第八百批（03-02-04-02-08）。[节点调用审查](../../src/views/features/application/application-function-management/ui/blueprint-state/dev-state-ai-workflows.ts#L885)显示菜单候选或隐藏任务、打开方式、场景与输入概况，按原目标地址计算 SHA-256 并进入需求及来源摘要。未声明与显式空对象分开，[隐藏工单弹窗](../../tests/app/dev/dev-state-page-file-closed-loop.batch.test.ts#L553)核零、假、空字符串与 null，非空文本不展示正文。按原版本读取[发布清单](../../tests/app/dev/page-publication-ai-review.ts#L362)，核审查摘要与清单调用证明一致。摘要只覆盖目标地址，节点、主场景和发布权限另核。未验实服授权、原生 Vue 入口与跨页动作返回。

第七百九十九批（03-02-04-02-07）。[正式视图投影](../../src/platform-adapters/data-space/view-design/view-fields.ts#L94)按 resourceFieldId 核对模型输出字段，fieldId 保留为视图字段身份。派生字段不能冒充正式来源。[数组迁移](../../src/platform-adapters/data-space/model-source/array/array-configuration.ts#L95)、[字段类型](../../src/platform-adapters/data-space/model-source/field/field-output.ts#L221)、[主键检查](../../src/platform-adapters/data-space/model-source/model/model-edit-session.ts#L576)和[来源迁移](../../src/platform-adapters/data-space/model-source/rename/model-rename-session.ts#L495)同步使用资源字段身份。[工单样本](../../tests/runtime/data-space/lowcode-scenario-assembly.test.ts#L482)固定视图字段，依次装配 A、B、B 错引 A、A。错引在绑定业务执行器前拒绝，[设计保存](../../tests/runtime/data-space/lowcode-scenario-assembly.test.ts#L551)无写入并保留草稿，纠正后独立重开查询。[迁移重开](../../tests/runtime/page/design/native/model/data-space-model-source-edit.contract-sync.test.ts#L448)核两种 ID 相同与不同。样本只替换模型字段，企业与资源的正式映射、实际租户切换仍需服务侧验证。

第七百九十八批（03-02-04-02-06）。[策划窗口](../../src/views/features/application/application-function-management/ui/blueprint-planning/ProjectPlanningDocumentImportDialog.vue#L20)发现需求、附件或蓝图与原确认不一致时，[撤销该次确认](../../src/views/features/application/application-function-management/ui/blueprint-state/dev-state-ai-workflows.ts#L572)，保留原反馈，停用开始按钮。准备期间和[运行失败后](../../src/views/features/application/application-function-management/ui/blueprint-state/dev-state-ai-workflows.ts#L813)同样校验。[原窗口再次调用](../../tests/app/dev/dev-state-project-planning.test.ts#L759)即使恢复附件引用也不再发起策划，关闭后重新打开按当前材料确认。临时忙碌单独处理。本地检查只收窄策划操作。创建、维护和查看的实服个人授权仍需分别核验，附件上传仍缺服务侧写前镜像、日志、回读和补偿合同，未开放写入。

第七百九十七批（03-02-04-02-05）。[发布对照](../../src/views/features/application/application-function-management/ui/blueprint-state/page-ai-publication-comparison.ts#L122)区分拒绝候选后保留原稿与保留人工稿。当时按正文差异识别人工稿，同文重建的处理见第 1167 批。再次拒绝并保留原稿时，[沿用原决定](../../src/views/features/application/application-function-management/ui/blueprint-state/page-ai-publication-comparison.ts#L109)只限同文件同摘要，独立替换后不沿用。[工单脚本](../../tests/app/dev/page-publication-ai-review.ts#L271)覆盖拒绝时保留人工稿、换定义后连续拒绝两次、独立替换三种路径。逐项核请求及来源摘要、单次写入、版本和[独立重开](../../tests/app/dev/page-publication-ai-review.ts#L375)正文。本地夹具证明工作区对照及指针消费，未证明跨会话正式采用或企业启用。

第七百九十六批（03-02-04-02-04）。[加载器](../../packages/spark-ai/src/class-model/class-model/bundle/dts-class-model-bundle-loader.ts#L58)在创建时固定清单地址，刷新不跟随后续参数对象变动。[分片 URL](../../packages/spark-ai/src/class-model/class-model/bundle/dts-bundle-url.ts#L16)按清单目录解析，越出版本目录时停止该次装载。[同名旧分片反例](../../packages/spark-ai/src/tests/class-model/read-dts-class-model-bundle-json.bundle-loader-and-reflection.test.ts#L420)核不请求旧片、无缓存结果、刷新恢复。Edge 使用本机 HTTP、生产构建 Worker 与正式生成数据，读取带查询参数的 v2 清单。RGraphProps 查询及 hiddenNodeKeys 指南正常，换入指向 v1 的清单只请求清单，缺片返回 404，恢复后同一 Worker 刷新再次取得查询和指南。未证明同一 URL 返回内容的版本一致性或实服分发。

第七百九十五批（03-02-04-02-03）。[别名方法](../../packages/spark-ai/src/class-model/class-model/declaration/type-alias-member-projection.ts#L149)和[函数属性](../../packages/spark-ai/src/class-model/class-model/declaration/declaration-member-projectors.ts#L221)穿透类型分组。函数与字符串的联合仍作字段。[接口](../../packages/spark-ai/src/class-model/class-model/declaration/top-level-declaration-projectors.ts#L150)和别名按成员实际所属声明记录来源，压缩前核文件、类型、成员和声明种类。压缩后[工单派发](../../tests/scripts/class-model/type-reference-identity.test.ts#L195)分别核本地与外部同名 Worker 的参数和返回引用。正式生成后按本地文件 URL 扫描 1870 份分片，38 处同名异源逐项用新加载器先读非登记来源，再按名称取模型，全部与登记来源相同且与前者不同。未核实服分发。

第七百九十四批（03-02-04-02-02）。[指南类型展示](../../packages/spark-ai/src/class-model/class-model/schema/json-schema-to-type.ts#L22)保留引用及同级组合约束，数组元素按整个组合分组。引用按名称展示，分支互斥仍由原 JSON Schema 校验。[枚举数组](../../tests/scripts/class-model/declaration-host.test.ts#L106)经生成分片同时核属性和模型指南。[递归工单](../../tests/scripts/class-model/type-reference-identity.test.ts#L120)复验子项、分支和必需成员。正式清单本地 URL 双指南核 RGraphProps.hiddenNodeKeys、跨文件 SparkNodeInput.children 和递归 FlowWorkbenchFilterExpression.filters。RendererTreeInputProps 只见分片定义，未在清单按类名登记，直接查询被拒绝。属性类型文本不证明容器可写性。

第七百九十三批（03-02-04-02-01）。[声明投影](../../packages/spark-ai/src/class-model/class-model/declaration/dts-type-meta-from-ast.ts#L113)将 readonly 数组、元组与 ReadonlyArray 的只读约束保留在各自结构层。[分片读取](../../packages/spark-ai/src/class-model/class-model/bundle/dts-bundle-type-meta-reader.ts#L83)兼容未标记旧数据，[指南](../../packages/spark-ai/src/class-model/class-model/signature-renderer.ts#L121)区分可变与只读容器。标记仅描述声明，不改变运行权限或冻结数据。[本地 URL 用例](../../tests/scripts/class-model/declaration-host.test.ts#L127)核可选联合数组及含回调的只读元组。正式清单 1870 份分片中有 287 处只读数组标记，未发现只读元组标记。按清单 URL 回读 [listRegistrations](../../packages/spark-ai/src/agent/business/host/ai-host.ts#L246) 的指南得到 ReadonlyArray<AiAgentHostRegistrationSummary>。远端分发另验。

2026-12-16 第 602 批（03-02-04-02-09，本地）。[按回读版本移交](../../src/views/features/application/application-function-management/ui/page-design/use-page-design.ts#L440)时明确应用、节点、页面和完整版本串。[提示](../../src/views/features/application/application-function-management/ui/page-design/use-page-design.ts#L971)区分新发布、重开核验原发布和版本未变。[重开反例](../../tests/app/dev/use-dev-state-page-data-history.publication.test.ts#L1387)在工作稿已变化时仅核原指针，不取新稿或再次保存，缺权威回执时不显示确认版本。未单独触发同版本分支。运行入口另测，未证明企业实服启用和同次交付的独立消费。

2026-12-16 第 601 批（03-02-04-02-08，本地）。[固定原任务调用配置](../../packages/spark-project-model/src/blueprint/project-blueprint-node.ts#L183)，生成和审查均核对桌面与移动端目标、菜单发布、打开方式、主场景与依赖模型名称。[同页隐藏派工](../../tests/app/services/page-design-ai-runner.test.ts#L564)改为菜单任务、改弹窗方式、换移动端目标或替换同场景依赖时，禁止原候选自动保存、直接接受或修改后采纳。模型重排、同页其他节点变化仍可继续。未覆盖实服入口授权、Vue 登记及动作返回的跨页面验收。

2026-12-16 第 600 批（03-02-04-02-07，本地）。[工单页面设计验证](../../tests/app/services/page-design-ai-runner.test.ts#L520)在独立工作区依次装入 A、B、B 撤下字段、A 四套配置。模型 ID、表键和来源字段可不同，页面只绑定 EXTRA@Orders@list 与 orderTitle。组件读取与赋值动作均逐次核输出，允许时保存同一正文，撤下输出后零保存且原文件不变。[正式装配](../../src/platform-adapters/data-space/assembler.ts#L226)另核模型和投影。夹具未切换真实租户，仍需服务方提供企业与来源的权威映射及缺映射样本，按企业独立核验。

2026-12-16 第 599 批（03-02-04-02-06，本地）。[打开策划窗口](../../src/views/features/application/application-function-management/ui/blueprint-state/dev-state-ai-workflows.ts#L599)时固定工作区、项目对象、蓝图修订、执行域和 owner 会话代次。[启动前](../../src/views/features/application/application-function-management/ui/blueprint-state/dev-state-ai-workflows.ts#L697)如有变化须重新打开确认，需求正文和附件引用继续单独核对。[工单反例](../../tests/app/dev/dev-state-project-planning.test.ts#L818)在确认前手工新增模块，原窗口零调用，保留模块，重开后仅发起一次策划。此检查不授予创建、维护或查看权，未证明实服个人授权或附件正文版本。

2026-12-16 第 598 批（03-02-04-02-05，本地）。[发布指针精确读回](../../src/views/features/application/application-function-management/ui/page-design/use-page-design.ts#L427)后，蓝图树刷新异常只提示刷新失败，保留已确认结果和各文件的人工决定，继续尝试刷新菜单。[拒绝后人工发布相同正文](../../tests/app/dev/page-publication-ai-review.ts#L230)仍标拒绝，核对一次提交、清单版本和正文摘要。运行入口另测，未证明同一次发布由实服新实例独立消费。

2026-12-16 第 597 批（03-02-04-02-04，本地）。[工作台与 AI 共用的 Worker 客户端](../../packages/spark-ai/src/class-model/knowledge/worker-knowledge-client.ts#L129)在首次清单失败后允许显式刷新重试。刷新排队即[撤下旧查询](../../packages/spark-ai/src/class-model/knowledge/worker-knowledge-client.ts#L148)，新请求等待本次目录可用。刷新失败不回落旧目录。[消息通道验证](../../packages/spark-ai/src/tests/class-model/worker-knowledge-refresh.test.ts#L33)覆盖初始化失败、查询和三类指南迟到、失败后连续刷新。正式生成后通过本地 Comlink 和 Worker 处理器模拟首次离线，显式刷新读取清单和 LoggerApi 分片，取得 debug 方法指南。未验浏览器实服或同 URL 下服务端混版。

2026-12-16 第 596 批（03-02-04-02-02、03，本地）。[递归工单](../../tests/scripts/class-model/type-reference-identity.test.ts#L120)直接使用生成分片的定义池，按分支核必填、互斥字段、子项及本地办理人类型。[同名声明](../../tests/scripts/class-model/type-reference-identity.test.ts#L142)分别核字段、入参与返回引用。[加载器](../../packages/spark-ai/src/class-model/class-model/bundle/dts-class-model-bundle-loader.ts#L138)按清单的源码和分片路径选取已登记模型，保留运行时所需的私有声明。[正序、反序及并行加载](../../tests/scripts/class-model/type-reference-identity.test.ts#L167)核原分片可读且不冒用其他来源。正式生成后扫描 1867 份分片，38 处名称与其他来源的登记模型相同，逐次清缓存先读非登记来源，再按名称读取，38 处均与登记来源的对象一致。使用本地文件 URL，未验实服版本切换。

2026-12-16 第 595 批（03-02-04-02-01，本地）。[签名渲染](../../packages/spark-ai/src/class-model/class-model/signature-renderer.ts#L138)保留联合和交集中的回调分组，剩余参数写作 ...args: T[]。[组合类型](../../packages/spark-ai/src/tests/class-model/dts-type-meta.test.ts#L225)覆盖可选回调、回调数组、联合交集和元组剩余参数。[声明到方法指南](../../tests/scripts/class-model/declaration-host.test.ts#L105)经清单 URL 及分片验证参数含义。正式生成后以本地文件 URL 读取 LoggerApi.debug，指南与源码签名一致。未核实服分发。

2026-12-15 第 537 批（03-02-04-02-09，本地）。已选应用的[数据空间请求](../../src/platform-adapters/api/lowcode-api.ts#L175)复用企业配置的当前企业主键检查，人员企业键允许缺省，存在时须逐字一致。应用所属企业不替代运行企业。[异常键](../../tests/runtime/page-delivery/publication/lowcode-page-publication.test.ts#L765)不读蓝图、授权及发布文件。[同应用切换企业](../../tests/runtime/page-delivery/publication/lowcode-page-publication.test.ts#L940)释放 A 在途场景，B 独立重开，分别核同版与不同版的清单、指针和两个场景。版本由夹具提供，未证企业正式启用或业务数据宿主映射。

2026-12-15 第 536 批（03-02-04-02-09，本地）。[原发布日志](../../packages/spark-page-delivery/src/page-tool-publication.ts#L787)区分待核快照与指针。[核验入口](../../src/views/features/application/application-function-management/ui/page-design/use-page-design.ts#L294)允许新审查期间单独核验旧指针，按原调用、原保存回执与实际版本核对。缺回执仍待核，不以同值追认。[原工作区](../../tests/app/dev/page-publication-ai-review.ts#L18)保留原决定对照，[重开](../../tests/app/dev/use-dev-state-page-data-history.publication.test.ts#L1387)不读取新决定或工作稿，不重传、不代签跨会话采用。

2026-12-15 第 535 批（03-02-04-02-05 → 09，本地）。[发起发布](../../src/views/features/application/application-function-management/ui/page-design/use-page-design.ts#L323)时按原节点和页面[固定各文件的决定](../../src/views/features/application/application-function-management/ui/blueprint-state/dev-state-ai-workflows.ts#L142)，含无决定的初态。摘要计算、快照和提交前复核，正文相同也不能用后一次决定替换。[未发出指针](../../src/platform-adapters/project/blueprint-workspace/blueprint-workspace-save.ts#L460)独占该行改动时撤销暂存，另有编辑时仅回退指针。[四个时点](../../tests/app/dev/page-publication-ai-review.ts#L65)分别核启动、清单回读、指针暂存和已提交。提交前变更须重新发起，提交后按原决定对照，未验跨会话采用。

2026-12-15 第 534 批（03-02-04-02-05 → 09，本地）。[最近一次决定](../../src/views/features/application/application-function-management/ui/blueprint-state/dev-state-ai-workflows.ts#L142)按工作区、执行域、租约代次、节点、页面、文件分开，只留请求及来源、候选和决定稿摘要。[对照](../../src/views/features/application/application-function-management/ui/blueprint-state/page-ai-publication-comparison.ts#L57)按带调用身份的清单取实际文件版和摘要，[指针精确回读后](../../src/views/features/application/application-function-management/ui/page-design/use-page-design.ts#L441)提示差异。[拒绝后同名复制、人工修改与替换](../../tests/app/dev/page-publication-ai-review.ts#L146)分开验证。摘要一致只证正文一致，无法证明跨会话原次采用。旧指针单独核验无本次清单时不追认。

2026-12-15 第 533 批（03-02-04-02-05 → 09，本地）。[原页面待审与未撤回状态](../../src/views/features/application/application-function-management/ui/blueprint-state/dev-state-ai-workflows.ts#L193)交给[发布入口](../../src/views/features/application/application-function-management/ui/page-design/use-page-design.ts#L341)及[提交前检查](../../src/views/features/application/application-function-management/ui/page-design/use-page-design.ts#L579)，不可见时仍阻止新发布。[恢复矩阵](../../tests/app/dev/page-publication-ai-review.ts#L146)核原快照、指针、正文与摘要，变更后取新版，未变不重传。审查与发布分段使用夹具，未证明原决定与正式发布版本的持久关联或企业独立采用。

2026-12-15 第 532 批（03-02-04-02-05，本地）。[待审状态](../../src/views/features/application/application-function-management/ui/blueprint-state/dev-state-ai-workflows.ts#L534)按工作区、执行域和原文件判断。正文隐藏或脱敏时不展示、不接受旧决定，权限恢复至界面刷新之间仍拦截[保存](../../src/views/features/application/application-function-management/ui/blueprint-state/useDevState.ts#L697)及再生成。[三条路径](../../tests/app/dev/dev-state-page-file-closed-loop.batch.test.ts#L338)均验证恢复后可拒绝原候选并保存原稿，未验实服。

2026-12-15 第 531 批（03-02-04-02-05，本地）。[撤回失败](../../src/views/features/application/application-function-management/ui/blueprint-state/dev-state-ai-workflows.ts#L171)按原工作区与文件视图保留恢复操作。[保存前](../../src/views/features/application/application-function-management/ui/blueprint-state/useDevState.ts#L699)重核原行和正文，恢复原稿后停止本次提交并提示复核，人工改写则保留。[单文件、全部保存与人工改写](../../tests/app/dev/dev-state-page-file-closed-loop.batch.test.ts#L368)均已本地验证，未验实服。

2026-12-15 第 530 批（03-02-04-02-05，本地）。[审查失效](../../src/views/features/application/application-function-management/ui/blueprint-state/dev-state-ai-workflows.ts#L531)时仅按仍有效的原工作区、租约、页面和文件行撤回待审候选原文。正常审查仍要求原活动页与选择版本。[切换节点和替换蓝图](../../tests/app/dev/dev-state-page-file-closed-loop.batch.test.ts#L402)后普通保存保留原稿或独立人工修改，旧决定无效。[多文件](../../tests/app/dev/dev-state-page-file-closed-loop.batch.test.ts#L269)已采纳脚本保留，未采纳样式恢复。验证范围为原文件仍可编辑时的本地保存。

2026-12-15 第 529 批（03-02-04-02-05，本地）。[审查面板](../../src/views/features/application/application-function-management/ui/page-design/page-design-pane.vue#L44)对原稿以外与候选完全相同的正文提供采纳或拒绝并恢复原稿。[决定时](../../src/views/features/application/application-function-management/ui/blueprint-state/dev-state-ai-workflows.ts#L477)复核用户看到的正文，禁止按人工修改确认候选原文。[保存对照](../../tests/app/dev/dev-state-page-file-closed-loop.batch.test.ts#L414)覆盖复制、迟到拒绝、待审禁存、明确采纳与恢复原工作稿。只证本次工作区及模拟文件保存，不证明正式发布或企业启用。

2026-12-13 第 193 批（03-02-04-02-09，第 183 至 192 批合并复验）。[流程页测试实例](../../tests/runtime/page/structured-config/workflow/flow-run-page/flow-run-page-mount.test.ts#L155)补齐原生调用的工作稿来源，对照[预览命令限制](../../packages/spark-component/src/page/context/buildPageContext.ts#L177)。静态消费者清单仅更新富文本用例引用行。根测试 856 文件 15,284 项通过，未据此签收实服、正式采用和企业启用。

2026-12-13 第 192 批（03-02-04-02-09，[脚本入口](../../packages/spark-component/src/page/context/buildPageContext.ts#L177)、[切换至预览](../../tests/runtime/page/spark-page-renderer-binding.test.ts#L433)及[富文本上传](../../src/platform-adapters/api/platform/resources/rich-text/rich-text-image-upload-resource.test.ts#L33)本地已核）。预览不启用宿主命令，即使提供同一实例的回调也不得派发。普通调用仍依原宿主条件执行。原型预览展示清洗后的正文，另测图片命令绑定预览空间时无上传或回读请求，不留下待核验行。

2026-12-13 第 191 批（03-02-04-02-09，[上传入口](../../packages/spark-component/src/page/renderer/SparkPageRenderer.vue#L115)及[静态页面反例](../../tests/runtime/page/runtime/file/page-preview-upload.test.ts#L10)本地已核）。上传先于字段引用保存。渲染器提供给脚本与标准字段的页面服务在派发前核对本次运行来源。无场景预览同样拒绝宿主及默认上传，普通设计调用仍可使用宿主服务。未核实服文件。

2026-12-13 第 189 批（03-02-04-02-09，[预览装配](../../src/views/features/application/application-function-management/ui/page-design/DevPreviewTab.vue#L364)、[实例限制](../../packages/spark-data/src/dataset/preview.ts#L12)、[来源回归](../../packages/spark-data/src/tests/crud/query-source.test.ts#L485)和[命令回归](../../packages/spark-data/src/tests/dataset/command/data-set-command-submit.test.ts#L55)本地已核）。预览标签装配的每个数据空间可查询和本地试填，禁止空间、记录、视图及批量提交，禁止来源补偿、快照创建与采用。命令夹具预览零派发，同名正式实例派发一次。限制随原实例释放，未证明实服或其他预览入口。

2026-12-13 第 188 批（03-02-04-02-09，[预览刷新](../../src/views/features/application/application-function-management/ui/page-design/DevPreviewTab.vue#L427)、[原实例保留](../../tests/app/dev/use-dev-state-page-data-history.scene-history-and-preview.test.ts#L833)和[迟到装载](../../tests/app/dev/use-dev-state-page-data-history.scene-history-and-preview.test.ts#L867)本地已核）。页面 AI 生成期间及文件待审时暂停手动、切页与实时刷新，取消未显示的装载。已打开预览保留业务编辑。审查结束按原实时开关刷新，未决写入仍按原实例核验。

2026-12-13 第 187 批（03-02-04-02-05，[审查正文](../../src/views/features/application/application-function-management/ui/page-design/page-design-pane.vue#L42)、[确认条件](../../src/views/features/application/application-function-management/ui/blueprint-state/dev-state-ai-workflows.ts#L478)及[迟到操作](../../tests/app/dev/dev-state-page-file-closed-loop.batch.test.ts#L464)本地已核）。工作台同时展示需求、原稿、AI 候选和当前工作稿。保留人工修改时逐文件比较面板展示的正文与当前正文，发生变化则继续待审，重新确认后才可保存。此处只证明本地决定，正式采用关联仍见[需求记录](03-02-requirements.md#验收标准)。

2026-12-13 第 182 批（03-02-04-02-05，[按字段恢复](../../src/views/features/application/application-function-management/ui/use-application-function-ai.ts#L549)及[中断反例](../../tests/app/features/application/application-function-management/application-function-page-entry.ai-and-prototype.test.ts#L474)本地已核）。AI 表单回填期间复核原查询、原节点和选用字段。中途失败只撤本次仍在的编辑，保留原草稿和后来修改，不跨查询恢复。

2026-12-13 第 181 批（03-02-04-02-05，[字段审查](../../src/views/features/application/application-function-management/ui/application-function-page.vue#L297)、[回填范围](../../src/views/features/application/application-function-management/ui/use-application-function-ai.ts#L629)及[保留原值反例](../../tests/app/features/application/application-function-management/application-function-page-entry.ai-and-prototype.test.ts#L441)本地已核）。表单回填可逐字段保留生成前内容，恢复选用时保留人工修订。仅对选用字段核写权限并回填，全部保留时不产生编辑，原查询变化仍拒绝。

2026-12-13 第 180 批（03-02-04-02-05，[审查入口](../../src/views/features/application/application-function-management/ui/application-function-page.vue#L262)、[逐项决定](../../src/views/features/application/application-function-management/ui/use-application-function-ai.ts#L126)及[四项反例](../../tests/app/features/application/application-function-management/application-function-page-entry.ai-and-prototype.test.ts#L252)本地已核）。确认前允许逐项拒绝和恢复。按原键排除拒绝项，已确认不再派发，未知只核原次。全部拒绝不写，部分失败重试仍沿原候选。

2026-12-13 第 179 批（03-02-04-02-05，[逐项对照](../../src/views/features/application/application-function-management/ui/application-function-page.vue#L263)、[原次取值](../../src/views/features/application/application-function-management/ui/use-application-function-ai.ts#L138)和[部分写入反例](../../tests/app/features/application/application-function-management/application-function-page-entry.ai-and-prototype.test.ts#L333)本地已核）。蓝图候选审查按父节点、候选键显示 AI 建议与人工修改的字段差异。恢复原值移除该差异，切换当前行不串项，待核验和已确认项保留原提交依据。

组合别名有成员时仍保留适用的 allOf、anyOf 或 oneOf。用 TreeNode 与 TreeEdge 的跨文件递归引用反查。以消息追加输入核对模块、角色与内容字段。构造参数属性单验，不能据普通属性推断。声明变更按仓规正式生成并对照清单、分片、指南及实际工作台读取。再验人工接受、修改、拒绝及换版。

## 异常与恢复

缺件或版本冲突只中止依赖该能力的选择。保留原候选和上次确定的版本，修复发布后重新取同版目录并从两个消费者复验。
