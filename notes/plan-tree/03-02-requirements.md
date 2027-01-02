# 03-02 需求澄清与 AI 设计

[00 多企业在线应用开发与运维](00-appworks-plan.md) › [03 应用](03-application.md) · [策划 §5.2](../../docs/architecture/appworks-project-planning/appworks-platform-functional-requirements.md#52-功能清单)

## 目标与边界

能从正式采用的节点和配置页追溯原需求、候选及人工决定。需求提出方不决定应用归属。AI 生成候选，正式采用由获准人员逐项决定。

## 责任与前置

**需求负责人** 牵头。B 提需求，A 建设。记录建设会话、材料范围、预期使用方及目标应用或未绑定意图。

上游依据取自[01-03 公共开发能力与复用](01-03-shared-services.md)。交付时点见[需求与数据](../../docs/architecture/appworks-project-planning/requirements-traceability.md#i-02)、[应用建设](../../docs/architecture/appworks-project-planning/requirements-traceability.md#i-03)。

适用条件见[应用创建与每项数据宿主的正式绑定](../../docs/architecture/appworks-project-planning/project-governance-contracts.md#c-07)、[设计发布及跨使用范围启用](../../docs/architecture/appworks-project-planning/project-governance-contracts.md#c-08)。

## 工作内容

| 编号 | 功能 | 输入 | 办理 | 输出与接收方 | 失败判定 |
| --- | --- | --- | --- | --- | --- |
| [03-02-01](../../docs/architecture/appworks-project-planning/requirements-traceability.md#f-03-02-01) <a id="03-02-01"></a> | 需求收集与澄清 | 需求修订、提出方、预期使用方和建设会话 | 区分提出者、建设会话、预期使用者、目标或拟建意图，描述登记至接单流程 | 设计者收到带修订的对象、输入输出、规则、材料范围和争议项 | 缺失项保留待定，只为已明确部分出候选，不按提出者推定创建宿主 |
| [03-02-02](../../docs/architecture/appworks-project-planning/requirements-traceability.md#f-03-02-02) <a id="03-02-02"></a> | AI 辅助蓝图生成 | 已核材料、可用能力和生成范围 | 指定需求修订及允许使用的能力，生成节点、页面任务和逻辑数据候选 | 建设者逐项接受、修改或拒绝，记录与原候选的差异及正式采纳目标 | 局部重生保护人工内容。撤销目标或版本已变时先重审，禁止迟到覆盖 |

| 直属节点 | 交付结果 |
| --- | --- |
| [03-02-03 AI 建设内核包](03-02-03-ai-kernel.md) | 工作台可审查蓝图、组件和配置页候选 |
| [03-02-04 应用设计工作台包](03-02-04-design-workbench.md) | 应用设计人获得可交付版本和未决项 |

## 交付与接收

<a id="w-07"></a>

<a id="w-02"></a>

建设工作台把原修订与获准资料交 AI，人工决定后交蓝图、页面和数据责任方各自采纳，生成本身不执行正式发布。

交蓝图设计人需求版本、候选原文引用、逐项处理决定、采用差异和未决清单。

实现分工见[03-03-03 应用模型与调用包](03-03-03-application-model.md)、[03-02-03 AI 建设内核包](03-02-03-ai-kernel.md)、[03-02-04 应用设计工作台包](03-02-04-design-workbench.md)。

接收与协作节点为[03-04 数据空间与来源绑定](03-04-resources.md)、[03-03 蓝图节点与导航](03-03-blueprint.md)、[04-01 页面设计、预览与发布](04-01-design.md)。

### 需求与源码覆盖

| WBS 交付项 | 需求依据 | 源码判断 | 源码定位 | 已见行为 | 待交付与验收 | 原差距 |
| --- | --- | --- | --- | --- | --- | --- |
| [03-02-01](#03-02-01) 需求收集与澄清 | [FR-02-03](../../docs/architecture/appworks-functional-requirements.md#fr-02-03) 需求文档与工具关联 <a id="fr-02-03"></a> | 阻断 | [project-planning-attachments.ts 25](../../src/services/project-planning/project-planning-attachments.ts#L25)、[ProjectPlanningDocumentImportDialog.vue 224](../../src/views/features/application/application-function-management/ui/blueprint-planning/ProjectPlanningDocumentImportDialog.vue#L224)、[application-manager-page.vue 444](../../src/views/features/application/application-manager/ui/application-manager-page.vue#L444-L450) | 工作台可登记本人 DOCX 并独立核对。尚不能把个人文件当作正式项目附件。生成请求仅接受 submitted 和旧菜单覆盖范围，界面明示生成状态未知 | 交正式附件版本、绑定、原任务结果及产物回读合同。切项目不得带入旧引用，生成与独立下载分别验 | [G-17](../../docs/architecture/appworks-functional-requirements.md#附录-a-现状与已知差距登记) |
| [03-02-02](#03-02-02) AI 辅助蓝图生成 | 策划补充 | 部分 | [固定选区 · project-planning-ai-runner.ts 511](../../src/services/project-planning/project-planning-ai-runner.ts#L511)、[生成差异 · blueprint-adoption.ts 160](../../packages/spark-project-model/src/io/blueprint-adoption.ts#L160)、[交给原视图 · project-planning-agent-workflow-binding.ts 576](../../src/services/project-planning/project-planning-agent-workflow-binding.ts#L576) | 蓝图局部重新生成、逐项采纳、按原键保存与独立重开已在本地接通，正式版本和采纳记录待核 | 按需求版本关联原候选、人工改动及单独采纳项，拒绝迟回和同名替换后冒签。新启用企业重开验证 | — |

**个人文件**　工作台按原会话核对登记和原件，正式引用须有项目修订回执。无项目绑定时按原需求判断能否启动，不自动采纳个人文件。

2027-01-02（外部复核）。[个人原件核对](../../src/services/project-planning/project-planning-attachments.ts#L25)仍不能代替正式项目附件。缺 G-17 正式附件版本、绑定和回读合同，未发明 `planningAttachmentRef`。状态保持待办，待服务方给出合同后再接。

## 验收标准

**策划材料**　用[项目蓝图](../../packages/spark-project-model/src/project/project-blueprint.ts#L161)当次生效的短需求和附件引用识别修订。改回原文也须重新确认，未被采用的备用值不触发修订。根身份、入选节点的应用、父级、场景、能力名、菜单标题、需求、附件与类型均按原窗口复核。审批使用[冻结的输入、实际指令、工作流来源与候选键](../../src/services/project-planning/project-planning-ai-runner.ts#L267)。个人原件的核对不能证明它属于某个正式需求版本。

**范围与人工决定**　默认策划取有需求或附件的材料，[核对当前树](../../src/services/project-planning/project-planning-ai-runner.ts#L546)时也要识别新出现的材料。只读分析允许显式空范围，此时只读项目需求。工作台[指定节点重新生成](03-02-03-02-ai-candidates.md#03-02-03-02-02)必须选择至少一个非根节点，空说明也能选。缺项、重复、越界、选区变化均不得缩小范围继续。按键修订、采纳或拒绝，不把父级选择扩展至子树。未选行在本次刷新前保存的人工修改须保留。[工作台验证](../../tests/app/dev/dev-state-project-planning.test.ts#L261)、[独立重开](../../tests/app/services/project-planning-ai-runner.test.ts#L1007)。

**派发与接收**　[重载预检](../../src/platform-adapters/project/blueprint-workspace/blueprint-node-form.ts#L135)按原查询和原键比对名称、需求、父级及本次修改字段。未派发即遇冲突时保留其他人工编辑。[命令回读](../../src/services/project-planning/project-planning-agent-workflow-binding.ts#L42)须逐项对齐应用、键、父级、类型、原始记录与树投影，再核获准字段。仅本次获准移动可换父级，未设菜单标题时显示名可以随能力改名变化，独立标题不能改变。已保存但投影不符时保留原回执和当前编辑，禁止重发。[错键与错位反例](../../tests/app/services/project-planning/grouped-planning-contract.test.ts#L152)。

**原型正文和版本**　[工作台采用原型](../../src/views/features/application/application-function-management/ui/use-application-function-prototype.ts#L513)和[新增版本](../../src/views/features/application/application-function-management/ui/use-application-function-prototype.ts#L424)前核原工作区、实际正文、上传状态和创建意图，清洗前再核。图片处理中、材料变化或取消时不得替换正文，保留原稿、选择和独立预览。[删除派发前切域](../../src/views/features/application/application-function-management/ui/use-application-function-prototype.ts#L363)仅撤回原查询未发出的暂存，不清除新查询同键编辑。[中断反例](../../tests/app/features/application/application-function-management/application-function-page-entry.ai-and-prototype.test.ts#L837)、[页面回归](../../tests/app/features/application/application-function-management/application-function-page-entry.ai-and-prototype.test.ts#L891)。

登记和查询配置均能回到原需求、候选、采纳差异和生效版本。用同名手工替换页复核，不能计为 AI 采用。

### 从未绑定意图到实际采用

B 的经办人提交工单需求，A 的建设人以获准材料生成未绑定候选。保留建设会话、原需求修订和生成范围，先审候选。登记 X 后，按正式创建宿主核目标身份，再把拟采用节点、页面及字段映射到 X。核采纳、保存、隔离预览、发布、企业启用及实际采用各自的对象和版本。

登记前的请求在登记后才返回，仍归原意图。不得仅凭同名自动挂到 X。若需求已变，先对照新修订重新确认受影响项。手写页能证明其实际业务功能，AI 交付还需从生效内容追溯到原候选和人工决定。

验收依据见[需求与 AI 设计](../../docs/architecture/appworks-project-planning/project-governance-regression.md#a-08)。

## 异常与恢复

先改查询页再局部重生登记页，随后返回早期候选。核范围外改动保留，旧候选不覆盖，拒绝项不可发布。需求方重新确认修订和范围，建设人只重审受影响项，按登记后的正式目标采纳。
