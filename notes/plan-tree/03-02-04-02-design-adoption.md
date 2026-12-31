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
| [03-02-04-02-05](#03-02-04-02-05) 确认采用与使用 | 只接收实际获准且回读一致的节点。只交接实际生效的节点，不扩至未改子页。蓝图先算差异。独立节点可分别采纳、修订送审文字或拒绝，移动与两侧排序共同决定。多项或修订后重算清单，再确认一次。拒绝项保留原稿，页面来源限原批回读的节点。[ProjectPlanningDocumentImportDialog.vue 78](../../src/views/features/application/application-function-management/ui/blueprint-planning/ProjectPlanningDocumentImportDialog.vue#L78)、[dev-state-ai-workflows.ts 805](../../src/views/features/application/application-function-management/ui/blueprint-state/dev-state-ai-workflows.ts#L805)、[project-planning-ai-runner.ts 109](../../src/services/project-planning/project-planning-ai-runner.ts#L109)、[project-planning-agent-workflow-binding.ts 446](../../src/services/project-planning/project-planning-agent-workflow-binding.ts#L446)。差异计算移入项目模型包。[blueprint-replacement.ts 73](../../packages/spark-project-model/src/io/blueprint-replacement.ts#L73)、[blueprint-node-save.ts 202](../../src/views/features/application/application-function-management/ui/blueprint-navigation/blueprint-node-save.ts#L202)、[获准树 · blueprint-adoption.ts 345](../../packages/spark-project-model/src/io/blueprint-adoption.ts#L345)、[工作台决定 · dev-state-ai-tool-display.ts 84](../../src/views/features/application/application-function-management/ui/blueprint-state/dev-state-ai-tool-display.ts#L84) | 补齐功能 | 当前工作台保留节点决定摘要，尚未核实跨会话的正式决定记录。缺原需求到原候选、人工决定和生效对象的完整对账。 | 两个独立叶节点甲、乙只采纳甲时，审批、派发、回执和重开均只含甲的变化，乙保留未采纳记录。修改后复核差异，必要联动缺项不得提交，另验生效版。<br>验证用例　[按指定选区重新生成](../../tests/app/services/project-planning-ai-runner.test.ts#L1007)、[已有模块的修订和插入](../../tests/app/services/project-planning-ai-runner.test.ts#L1078)、[grouped-planning-contract.test.ts 253](../../tests/app/services/project-planning/grouped-planning-contract.test.ts#L253)、[移动联动](../../packages/spark-project-model/src/tests/io/blueprint-adoption.test.ts#L118)、[修订与取消](../../tests/app/dev/dev-state-project-planning.test.ts#L732)、[独立回读](../../tests/app/services/project-planning/grouped-planning-contract.test.ts#L17)、[页面来源](../../tests/app/services/project-planning-ai-runner.test.ts#L1123) |
| [03-02-04-02-06](#03-02-04-02-06) 明确建设范围 | 个人 DOCX 可在原蓝图会话登记、核对原件。个人文件 ID 不写入需求修订。[project-planning-attachments.ts 25](../../src/services/project-planning/project-planning-attachments.ts#L25)、[项目管理入口 · application-manager-page.vue 400](../../src/views/features/application/application-manager/ui/application-manager-page.vue#L400) | 解除限制 | 尚缺项目正式附件与需求修订的版本绑定 | 核项目切换、同名换件、读取权撤销与工具按原引用独立读取 |
| [03-02-04-02-07](#03-02-04-02-07) 策划数据与引用 | 有字段建设、定义保存和运行装配入口。[field-create-session.ts 103](../../src/platform-adapters/data-space/model-source/field/field-create-session.ts#L103)、[data-space-definition-save.ts 269](../../src/platform-adapters/data-space/model-source/data-space-definition-save.ts#L269)、[assembler.ts 376](../../src/platform-adapters/data-space/assembler.ts#L376) | 核定合同 | 逻辑设计与各企业正式来源的权威关系待核 | 同一设计在两个企业映到不同资源，缺映射时只停依赖项 |
| [03-02-04-02-08](#03-02-04-02-08) 编制蓝图与页面 | 工作区有节点保存、组件化编辑与页面交付端口。[blueprint-node-save.ts 202](../../src/views/features/application/application-function-management/ui/blueprint-navigation/blueprint-node-save.ts#L202)、[DevFileEditor.vue 107](../../src/views/features/application/application-function-management/ui/page-design/DevFileEditor.vue#L107)、[page-design-inline-delivery.ts 88](../../src/services/page-design/page-design-inline-delivery.ts#L88) | 补齐功能 | 导航、隐藏节点、页面声明与视图变更需联合校验 | 分别交蓝图和页面责任方核输入、事件及返回，Vue 入口独立登记 |
| [03-02-04-02-09](#03-02-04-02-09) 移交生效版本 | 页面有发布证明，企业配置可回读。[page-tool-publication.ts 288](../../packages/spark-page-delivery/src/page-tool-publication.ts#L288)、[page-runtime-pool.ts 540](../../packages/spark-app/src/router/page-runtime-pool.ts#L540)、[enterprise-config-readback.ts 114](../../src/platform-adapters/resources/system/enterprise-registration/enterprise-config-readback.ts#L114) | 验证复用 | 单页发布不能证明企业已采用整套应用 | 逐企业核模块、配置、依赖和调用来源，按发布版本独立打开 |

## 验收标准

**03-02-04-02-05 · 确认采用**　以工作台的本次审查为界，修订限送审名称和说明。修改模块说明时允许拒绝子页的修改，子页保留人工内容，不接收本次候选来源。单独调序只标记实际变动的节点。

**接收条件**　[本地验收](../data-space-retirement-ledger.md#appworks-planning-1360)核独立重开与来源。独立发布与跨会话决定记录仍要按正式需求、候选与生效版本核对。

**声明与装载**　核[声明投影](../../packages/spark-ai/src/class-model/class-model/declaration/dts-type-meta-from-ast.ts#L113)、[分片读取](../../packages/spark-ai/src/class-model/class-model/bundle/dts-bundle-type-meta-reader.ts#L83)与[指南](../../packages/spark-ai/src/class-model/class-model/signature-renderer.ts#L121)的参数、重载和成员来源。[别名方法](../../packages/spark-ai/src/class-model/class-model/declaration/type-alias-member-projection.ts#L149)和[函数属性](../../packages/spark-ai/src/class-model/class-model/declaration/declaration-member-projectors.ts#L221)分别核可调用签名。[知识服务](../../packages/spark-ai/src/class-model/knowledge/dts-bundle-class-model-knowledge-service.ts#L176)核显式选取及同名成员。用[同名旧分片反例](../../packages/spark-ai/src/tests/class-model/read-dts-class-model-bundle-json.bundle-loader-and-reflection.test.ts#L420)验证[加载器](../../packages/spark-ai/src/class-model/class-model/bundle/dts-class-model-bundle-loader.ts#L58)按清单解析[分片 URL](../../packages/spark-ai/src/class-model/class-model/bundle/dts-bundle-url.ts#L16)。

**来源与范围**　[策划窗口](../../src/views/features/application/application-function-management/ui/blueprint-planning/ProjectPlanningDocumentImportDialog.vue#L20)核本人、企业、应用、原需求和材料版本。撤销、换稿或重开不得自动沿用确认。[审查交接](../../src/views/features/application/application-function-management/ui/blueprint-state/dev-state-ai-workflows.ts#L461)区分原稿、独立人工稿和候选，拒绝后新建的同文稿仍不属于获准候选。用[工单登记](../../tests/app/dev/page-publication-ai-review.ts#L271)及[独立重开](../../tests/app/dev/page-publication-ai-review.ts#L376)核实际消费。

**配置与发布**　[正式视图投影](../../src/platform-adapters/data-space/view-design/view-fields.ts#L94)按字段身份、输出和主键核绑定。用[工单页面设计验证](../../tests/app/services/page-design-ai-runner.test.ts#L520)依次切换模型、撤下输出再恢复，失效时零写入。[决定依据](../../src/views/features/application/application-function-management/ui/blueprint-state/dev-state-ai-workflows.ts#L966)变化时重验规则和锁定组件。预览禁止宿主命令和[富文本上传](../../src/platform-adapters/api/platform/resources/rich-text/rich-text-image-upload-resource.test.ts#L33)。[交付提示](../../src/views/features/application/application-function-management/ui/page-design/use-page-design.ts#L441)分别核[新发布](../../tests/app/dev/page-publication-ai-review.ts#L363)和[恢复原回执](../../tests/app/dev/use-dev-state-page-data-history.publication.test.ts#L1449)，按原指针核版本、场景及调用摘要，企业启用和运行消费另验。

组合别名有成员时仍保留适用的 allOf、anyOf 或 oneOf。用 TreeNode 与 TreeEdge 的跨文件递归引用反查。以消息追加输入核对模块、角色与内容字段。构造参数属性单验，不能据普通属性推断。声明变更按仓规正式生成并对照清单、分片、指南及实际工作台读取。再验人工接受、修改、拒绝及换版。

## 异常与恢复

缺件或版本冲突只中止依赖该能力的选择。保留原候选和上次确定的版本，修复发布后重新取同版目录并从两个消费者复验。
