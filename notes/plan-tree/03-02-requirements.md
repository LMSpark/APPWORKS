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
| [03-02-01](#03-02-01) 需求收集与澄清 | [FR-02-03](../../docs/architecture/appworks-functional-requirements.md#fr-02-03) 需求文档与工具关联 <a id="fr-02-03"></a> | 阻断 | [project-planning-attachments.ts 25](../../src/services/project-planning/project-planning-attachments.ts#L25)、[ProjectPlanningDocumentImportDialog.vue 178](../../src/views/features/application/application-function-management/ui/blueprint-planning/ProjectPlanningDocumentImportDialog.vue#L178)、[application-manager-page.vue 444](../../src/views/features/application/application-manager/ui/application-manager-page.vue#L444-L450) | 工作台可登记本人 DOCX 并独立核对。尚不能把个人文件当作正式项目附件。生成请求仅接受 submitted 和旧菜单覆盖范围，界面明示生成状态未知 | 交正式附件版本、绑定、原任务结果及产物回读合同。切项目不得带入旧引用，生成与独立下载分别验 | [G-17](../../docs/architecture/appworks-functional-requirements.md#附录-a-现状与已知差距登记) |
| [03-02-02](#03-02-02) AI 辅助蓝图生成 | 策划补充 | 部分 | [project-planning-ai-runner.ts 144](../../src/services/project-planning/project-planning-ai-runner.ts#L144)、[project-planning-blueprint-diff.ts 60](../../src/services/project-planning/project-planning-blueprint-diff.ts#L60)、[project-planning-agent-workflow-binding.ts 441](../../src/services/project-planning/project-planning-agent-workflow-binding.ts#L441-L451) | 规划运行、蓝图差异和叶节点移动批次已有实现 | 按需求版本关联原候选、人工改动及单独采纳项，拒绝迟回和同名替换后冒签。新启用企业重开验证 | — |

2026-12-22 [第 1287 批](../data-space-retirement-ledger.md#appworks-planning-files-1287)（03-02-01，本地已验）。复用文件包和原工作台租约，单独核对资料登记与原件。正式引用另取项目修订回执。 没有项目绑定时仍按原需求判断可否开始，未自动采纳个人文件。

## 验收标准

2026-12-20 第 1245 批（03-02-01，本地已验）。[工作台采用原型](../../src/views/features/application/application-function-management/ui/use-application-function-prototype.ts#L513)在替换正文前与派发前复核工作区，受阻时保留人工正文、已选版本和独立预览。保存为历史版本需要先保存正文时，在[清洗前](../../src/views/features/application/application-function-management/ui/use-application-function-prototype.ts#L227)复核。[弹窗打开后新改场景](../../tests/app/features/application/application-function-management/application-function-page-entry.entry-and-data-space.test.ts#L420)时两处零写入，处理后原节点及版本各写一次。见[蓝图保存工作令](../data-space-retirement-ledger.md#appworks-blueprint-drafts-1245)。正式追溯与附件合同仍待验。

2026-12-19 第 1160 批（03-02-02，本地验证）。工作包 02。[命令回读](../../src/services/project-planning/project-planning-agent-workflow-binding.ts#L33)核命令目标、树投影和原始记录的应用、节点、目标父项，核记录类型与投影一致，再对提交字段。[四类反例](../../tests/app/services/project-planning/grouped-planning-contract.test.ts#L13)混合新增跨应用、移动父项不符、批量更新第二行错键、独立新增错键，均拒绝交付。已发命令仍按原次核验。实服版本和独立采用另验。

2026-12-19 第 1159 批（03-02-01，本地验证）。工作包 02。[项目蓝图](../../packages/spark-project-model/src/project/project-blueprint.ts#L160)已装载时按实际生效的短需求和附件引用发出修订。[项目资料](../../packages/spark-project-model/src/tests/project-model.test.ts#L17)改回原值仍保留两次修订，未采用的备用值不影响审批，不新增节点编辑。[审批窗口](../../tests/app/services/project-planning-ai-runner.test.ts#L406)更换附件再撤回，旧候选不进入加载或保存。接续 03-02-02。本地修订不能证明附件正文版本、正式需求历史或实服采纳。

第七百七十七批（03-02-02）。[本轮输入](../../src/services/project-planning/project-planning-ai-runner.ts#L223)分别记录能力名和显式菜单标题。[能力改名回读](../../src/services/project-planning/project-planning-ai-runner.ts#L530)允许未设置菜单标题时的展示名联动。独立菜单标题须保持原值。[审批后对照](../../tests/app/services/project-planning-ai-runner.test.ts#L328)核同一改名命令只保存一次，标题未变可交付，标题并发改变则保留原命令已保存的事实，拒绝覆盖当前编辑器。正式采纳版本及审批记录仍需持久化证据。

第七百七十六批（03-02-01）。[入选节点](../../src/services/project-planning/project-planning-ai-runner.ts#L223)在本次运行中分别保留能力名称与展示标题。[答复复核](../../src/services/project-planning/project-planning-ai-runner.ts#L530)遇到原能力改名且不属于本次已核更新时，即使菜单标题未变也拒绝旧输入。[同标题对照](../../tests/app/services/project-planning-ai-runner.test.ts#L1016)验证仅排序变化仍可返回。此项限本地材料一致性，正式需求修订、提出方及建设会话的持久关联仍须另验。

2026-12-15 第 579 批（03-02-02，本地）。[审批交接](../../src/services/project-planning/project-planning-ai-runner.ts#L264)保留只读的需求及节点快照、本轮指令、工作流来源、请求键和各次候选键。返回结果沿用原材料快照。[先拒绝再采纳](../../tests/app/services/project-planning-ai-runner.test.ts#L403)时[尝试改写](../../tests/app/services/project-planning-ai-runner.test.ts#L1045)需求、节点、来源摘要和候选键均无效，第二次仍按原材料审批，候选键独立，仅保存采纳项一次。正式需求版本和持久审批记录仍待服务方提供。

2026-12-15 第 578 批（03-02-01，本地）。[策划输入](../../src/services/project-planning/project-planning-ai-runner.ts#L218)记录显式选择、全节点或按材料自动收集。[核对当前树](../../src/services/project-planning/project-planning-ai-runner.ts#L512)时自动范围还检查原未入选节点，本轮已核验新增与需求更新按输出处理。[五项用例](../../tests/app/services/project-planning-ai-runner.test.ts#L1016)覆盖补需求、补附件、全范围新增空节点时拒绝旧答复，显式范围外变化和无材料空白不误拦。[审批复核](../../src/services/project-planning/project-planning-agent-workflow-binding.ts#L413)保留蓝图变化的具体提示。仅核附件引用，正文版本、正式任务及产物回读仍待服务合同。

2026-12-14 第 371 批（本地验证）。[本轮生成输入](../../src/services/project-planning/project-planning-ai-runner.ts#L203)在运行前复制项目与节点材料，连同实际指令和原候选差异交给[人工审批](../../src/views/features/application/application-function-management/ui/blueprint-state/dev-state-ai-workflows.ts#L753)。项目或节点有附件时提示正文版本未核验。范围分析与完整策划均不假定引用已解析。见[采纳和拒绝](../../tests/app/dev/dev-state-project-planning.test.ts#L317)。本次窗口证据不能替代正式留存与独立回读。

2026-12-14 第 370 批（本地验证）。[项目需求](../../src/services/project-planning/project-planning-ai-runner.ts#L456)始终核对原根身份。空根未入选时仍核短需求、附件引用，防止项目资料被新材料替代后沿用旧策划。派发前零写入，确认后保留原回执及当前编辑，见[四项反例](../../tests/app/services/project-planning-ai-runner.test.ts#L512)。

2026-12-14 第 369 批（本地验证）。[策划输入](../../src/services/project-planning/project-planning-ai-runner.ts#L524)保留入选节点原父级。派发前已换父级则拒绝，回读仅对本次已核验移动采用目标父级。其余换父冲突保留保存证据与当前编辑，见[四项反例](../../tests/app/services/project-planning-ai-runner.test.ts#L512)。

2026-12-14 第 368 批（本地验证）。[策划输入](../../src/services/project-planning/project-planning-ai-runner.ts#L505)在派发前、确认回读后逐节点核对原应用。首次装载复用模型校验。应用不符时派发前零写入，已确认保存则保留回执、拒绝覆盖编辑器且不重发。见[四项反例](../../tests/app/services/project-planning-ai-runner.test.ts#L512)。

2026-12-14 第 270 批（03-02-02，本地验证）。多行更新在[暂存前](../../src/platform-adapters/project/blueprint-workspace/blueprint-workspace-dataview.ts#L508)核对原查询和所有目标的后续编辑，预检结果仅限原工作区使用一次。[七项用例](../../tests/app/services/project/blueprint-workspace-dataview.test.ts#L252)覆盖重新查询、后续人工编辑、复制、跨工作区、重复暂存及正常更新和混合保存。

2026-12-14 第 269 批（03-02-02，本地验证）。单叶、多叶、混合新增均由[原树更新命令](../../src/services/project-planning/project-planning-agent-workflow-binding.ts#L49)传入原名称、需求及目标字段。[重载预检](../../src/platform-adapters/project/blueprint-workspace/blueprint-node-form.ts#L135)在编辑前拒绝原值变化、字段增减或目标值不符。[DataView 五例](../../tests/app/services/project/blueprint-workspace-dataview.test.ts#L290)覆盖合法差异和四项拒绝，拒绝时无暂存及保存请求。

2026-12-14 第 268 批（03-02-02，本地验证）。[工作区投影](../../src/services/project-planning/project-planning-ai-runner.ts#L527)按本次命令核对改名和需求，未改字段仍以原输入为准。正式记录已保存但投影过期时保留原回执，拒绝覆盖工作区。[单叶六例](../../tests/app/services/project-planning-ai-runner.test.ts#L328)覆盖两项合法变更、两项过期投影和两项并发改动。

2026-12-14 第 267 批（03-02-02，本地验证）。新增、混合、更新、移动均传递[同次回读](../../src/services/project-planning/project-planning-agent-workflow-binding.ts#L87)，[原输入核对](../../src/services/project-planning/project-planning-ai-runner.ts#L451)只放行该节点已核验的更新字段。其他需求、标题、类型或附件变化时保留原保存结果，停止覆盖工作区。[并发用例](../../tests/app/services/project-planning-ai-runner.test.ts#L512)核对一次派发和原结果。

2026-12-14 第 266 批（03-02-02，本地验证）。[派发前比对](../../src/services/project-planning/project-planning-ai-runner.ts#L451)原入选节点与当前完整树，需求、标题、附件或类型变化即拒绝旧候选，要求重新生成。已发命令允许本次合法改名和需求更新，仍核原场景。[运行用例](../../tests/app/services/project-planning-ai-runner.test.ts#L512)验证四种变化均零派发。未验实服。

2026-12-14 第 265 批（03-02-01、02，本地验证）。[文档策划返回](../../src/views/features/application/application-function-management/ui/blueprint-state/dev-state-ai-workflows.ts#L780)重核原需求，变化后停止旧工具进度提示，保留新需求与窗口。已保存时提示核差异，未确认时先查原提交。[两种迟到回执](../../tests/app/dev/dev-state-project-planning.test.ts#L304)均不计当前需求完成。未证明跨会话原修订存证。

2026-12-13 第 183 批（03-02-01，[派发前核对](../../src/views/features/application/application-function-management/ui/use-application-function-prototype.ts#L521)及[中断反例](../../tests/app/features/application/application-function-management/application-function-page-entry.ai-and-prototype.test.ts#L853)本地已核）。原型版本应用前重核原版本正文、目标查询、图片和提交字段，只允许原次正文。正式 AI 采纳追溯 blocked。原型版本、蓝图节点和页面版本各有独立用途，[项目场景](../../config/pages/application/project-blueprint/pagedata.json#L112)及[候选命令](../../src/platform-adapters/project/blueprint-workspace/blueprint-module-candidate.ts#L9)未证实需求修订、原候选、人工决定与生效目标的正式关联。待服务责任方提供关联键、读写权限、版本并发条件及原次决定回读合同，再用同名手工替换、拒绝和跨企业独立重开复核。

2026-12-13 第 178 批（03-02-02，[原场景核对](../../src/services/project-planning/project-planning-ai-runner.ts#L238)及[改绑反例](../../tests/app/services/project-planning-ai-runner.test.ts#L512)本地已核）。按本轮入选节点的原场景核对蓝图命令。派发前改绑须拒绝，已保存回读时发现改绑则报告原次结果，保留工作区并提示勿重发。

2026-12-13 第 177 批（03-02-02，[节点引用](../../src/services/project-planning/project-planning-agent-workflow-binding.ts#L303)、[局部范围](../../tests/app/services/project-planning-ai-runner.test.ts#L149)和[工作流提示](../../tests/app/services/project-planning/grouped-planning-contract.test.ts#L534)本地已核）。选定蓝图节点交给策划工作流时附带原逻辑场景引用，提示词明确引用用途。不得传递物理模型、业务行或由此授予权限。核对局部范围、工作流设计与定义、运行提示。

2026-12-13 第 176 批（03-02-02，[范围核对](../../src/services/project-planning/project-planning-agent-workflow-binding.ts#L251)和[启动反例](../../tests/app/services/project-planning-ai-runner.test.ts#L137)本地已核）。局部策划启动前按原选节点逐一核对当次蓝图。缺项、重复或无效选择不得缩为部分材料继续生成。显式空选保持仅项目材料，未指定范围仍按需求和附件筛选。

2026-12-13 第 175 批（03-02-01，[准备与审批](../../src/views/features/application/application-function-management/ui/blueprint-state/dev-state-ai-workflows.ts#L766)及[需求变化反例](../../tests/app/dev/dev-state-project-planning.test.ts#L304)本地已核）。项目策划在点击时确定需求和蓝图修订，准备期间变化则停止原次生成，保留新需求供人工确认。

2026-12-13 第九十二批核[删除派发前的执行域变化](../../src/views/features/application/application-function-management/ui/use-application-function-prototype.ts#L363)。原查询仍有效时撤销本次未发出的删除，恢复原版本行。若已重新查询，则旧操作不能清除新查询下同键行的待删除标记。[两项页面反例](../../tests/app/features/application/application-function-management/application-function-page-entry.ai-and-prototype.test.ts#L980)均要求零派发。

2026-12-13 第九十一批核新增历史版本。[正文保存后和版本派发前](../../src/views/features/application/application-function-management/ui/use-application-function-prototype.ts#L424)核对原节点、清洗后正文、上传状态和创建意图。取消、出现新编辑或图片待处理时停止派发，撤回本次未提交的版本行，保留已保存正文及后续编辑。[五项反例](../../tests/app/features/application/application-function-management/application-function-page-entry.ai-and-prototype.test.ts#L925)含处理图片后重新确认，正文只保存一次。

2026-12-13 第九十批核需求原型正文。图片上传中或结果待确认时，[设为当前版本](../../src/views/features/application/application-function-management/ui/use-application-function-prototype.ts#L498)须在修改正文前停止。按钮禁用，直接调用也不产生草稿或提交。处理原图片后可重新应用原选版本。[页面回归](../../tests/app/features/application/application-function-management/application-function-page-entry.ai-and-prototype.test.ts#L907)覆盖两种状态及恢复，仅证本地原型编辑。

登记和查询配置均能回到原需求、候选、采纳差异和生效版本。用同名手工替换页复核，不能计为 AI 采用。

### 从未绑定意图到实际采用

B 的经办人提交工单需求，A 的建设人以获准材料生成未绑定候选。保留建设会话、原需求修订和生成范围，先审候选。登记 X 后，按正式创建宿主核目标身份，再把拟采用节点、页面及字段映射到 X。核采纳、保存、隔离预览、发布、企业启用及实际采用各自的对象和版本。

登记前的请求在登记后才返回，仍归原意图。不得仅凭同名自动挂到 X。若需求已变，先对照新修订重新确认受影响项。手写页能证明其实际业务功能，AI 交付还需从生效内容追溯到原候选和人工决定。

验收依据见[需求与 AI 设计](../../docs/architecture/appworks-project-planning/project-governance-regression.md#a-08)。

## 异常与恢复

先改查询页再局部重生登记页，随后返回早期候选。核范围外改动保留，旧候选不覆盖，拒绝项不可发布。需求方重新确认修订和范围，建设人只重审受影响项，按登记后的正式目标采纳。
