# 03-02-03 AI 建设内核包

[03-02 需求澄清与 AI 设计](03-02-requirements.md) · 包项目 · [项目合同 · ai-kernel](../../docs/architecture/appworks-project-planning/platform-capability-projects.md#p08)

[逐项查看已有功能、缺口和建设计划](03-02-03-02-ai-candidates.md#现状与建设计划) · [从现有包反查](00-appworks-plan.md#从现有包查建设计划)

## 目标与边界

组织生成任务，保留原候选和本次调用关系。不向候选授予生产权限或自动代签采纳。

## 责任与前置

**AI 能力负责人** 牵头。准备已授权资料、原需求修订、生成范围和工具能力。交付本包的公开合同、兼容版本和消费者验证记录。

直接依赖按包合同核对。[03-04-03 基础类型与结果约定包](03-04-03-foundation.md)、[03-04-04 结构化数据包](03-04-04-structured-data.md)。

## 工作内容

| 编号 | 功能 | 输入 | 办理 | 输出与接收方 | 失败判定 |
| --- | --- | --- | --- | --- | --- |
| 03-02-03-01 <a id="03-02-03-01"></a> | 明确 AI 建设合同 | 已授权资料、原需求修订、生成范围和工具能力 | 组织生成任务，保留原候选和本次调用关系 | 工作台可审查蓝图、组件和配置页候选 | 不向候选授予生产权限或自动代签采纳 |
| 03-02-03-02 <a id="03-02-03-02"></a> | [生成可审查候选](03-02-03-02-ai-candidates.md) | 本次需求版本、建设会话和工具许可 | 按指定范围生成蓝图与配置页建议，隔离不同需求修订 | 工作台取得候选来源、原版本与待确认项 | 迟到结果不得覆盖人工内容 |
| 03-02-03-03 <a id="03-02-03-03"></a> | 验证实际使用 | 本次交付版本及适用范围 | 将迟到候选、局部再生成和人工修改并排复核 | 实际采用内容可回溯需求，范围外人工改动保留 | 无法还原某项候选采用的需求版本 |

## 交付与接收

实现分工见[项目合同 · ai-kernel](../../docs/architecture/appworks-project-planning/platform-capability-projects.md#p08)。本包负责公开合同和版本，宿主仅装配已选能力。

工作台可审查蓝图、组件和配置页候选。由[04-01 页面设计、预览与发布](04-01-design.md)复验。

受影响的项目为[01-01-05 平台组合宿主项目](01-01-05-platform-host.md)、[03-05-04 工单应用项目](03-05-04-work-order.md)。变更时按实际采用版本逐个复查。

参与的业务任务为[01-03 公共开发能力与复用](01-03-shared-services.md)、[03-02 需求澄清与 AI 设计](03-02-requirements.md)。按任务核对本项目交付的版本及使用范围。

直接协作的平台功能为[01-03-01 公共开发能力](01-03-01-development-access.md)。按[当前实现与差距](../../docs/architecture/code-map/README.md#project-p08)核对负责的实现、缺口和受影响消费者。

参与的数据交接见[AI 辅助生成蓝图](../../docs/architecture/appworks-project-planning/requirements-traceability.md#t-11)、[AI 生成配置页面](../../docs/architecture/appworks-project-planning/requirements-traceability.md#t-12)、[同一非投标应用的端到端交付](../../docs/architecture/appworks-project-planning/requirements-traceability.md#t-32)。

### 2026-12-31 本批候选交接

本批仅接收控制器已应用的本地候选，未重放补丁、未运行根工程门禁、未访问正式服务或写入业务数据。候选在隔离环境已有定向证据，当前主仓最终目标由控制器统一执行，正式附件、版本并发、通知重播和签收仍待取证。

- 明确 AI 建设合同：工作台通过独立蓝图回读核对原项目、节点、字段和写权，普通修改与新增修改混合流程在派发前拒绝失配并保留人工草稿。接收方为控制器和 AI 能力负责人，当前仅交候选实现与本地断言。[模型回读](../../packages/spark-project-model/src/io/blueprint-batch-readback.ts)　[工作台保存](../../src/platform-adapters/project/blueprint-workspace/blueprint-workspace-save.ts)
- 验证实际使用：策划窗口在蓝图修订后撤销已核原件结论，混损恢复指针保留同域有效项并禁止重复回传，人工修改不被候选覆盖。接收方为控制器和实际使用复核人，当前未证明正式服务回执和跨会话采纳记录。[策划状态](../../src/views/features/application/application-function-management/ui/blueprint-state/dev-state-ai-workflows.ts)　[恢复逻辑](../../src/platform-adapters/resources/shared/ai-tool-recovery.ts)

工程状态：外部。恢复条件是控制器完成本轮既定最终目标，并由服务方提供原请求、原版本、并发结果、通知重播和接收签收的正式证据，再按原消费入口独立复核。

## 验收标准

**有效输入**　[策划定义](../../config/agent-workflows/lmspark/homepage/agent.workflow.projectPlanning/definition.json#L109)按 projectScopeKey 定位本轮应用，projectId 必须一致。[生成提示词](../../src/services/ai/agent-workflow-bindings.ts#L427)前逐项复核需求、附件及有序节点的身份、场景、标题和类型。换件、遗漏、重复、异应用或混入范围外节点即停止。引用不能证明正文已读取。[材料反例](../../tests/app/services/project-planning/grouped-planning-contract.test.ts#L784)、[身份反例](../../tests/app/services/project-planning/grouped-planning-contract.test.ts#L730)。

**脚本执行**　[原生脚本](../../packages/spark-ai/src/agent/native-runtime/native-script-sandbox.ts#L84)仅在访问时读取模型属性，同一脚本复用局部投影，新脚本重新读取。只读选区不能提交。工作台明确选择非根节点后，[局部动作](../../src/services/project-planning/project-planning-agent-workflow-binding.ts#L574)只提供名称和说明的送审入口。脚本读取整树或提交范围外内容须失败。[执行验证](../../packages/spark-ai/src/tests/script-runtime/native-script-sandbox.test.ts#L6)、[宿主指令](../../tests/app/services/project-planning/grouped-planning-contract.test.ts#L856)。

**逐文件采纳**　[逐文件决定](../../src/views/features/application/application-function-management/ui/blueprint-state/dev-state-ai-workflows.ts#L521)保存原稿和实际采用稿的摘要、来源、请求及修订。只重生样式时保留已修订脚本，过期回调无效。拒绝新候选仅在文件、正文和有效决定均匹配时延续[原决定摘要](../../src/views/features/application/application-function-management/ui/blueprint-state/page-ai-publication-comparison.ts#L116)。连续拒绝不重复登记。人工替换、同文重建或切换工作区均不能冒签。[发布对照](../../src/views/features/application/application-function-management/ui/blueprint-state/page-ai-publication-comparison.ts#L76)仅证明当前工作区的比对，正式采用和跨会话记录待核。

供给核对见[AI 辅助蓝图生成](03-02-requirements.md#03-02-02)（[应用建设](../../docs/architecture/appworks-project-planning/requirements-traceability.md#i-03) · [需求与 AI 设计](../../docs/architecture/appworks-project-planning/project-governance-regression.md#a-08)），接收复验见[预览与发布](04-01-design.md#04-01-02)（[定义发布](../../docs/architecture/appworks-project-planning/requirements-traceability.md#i-04) · [需求与 AI 设计](../../docs/architecture/appworks-project-planning/project-governance-regression.md#a-08)）。按[供给与首验依据](../../docs/architecture/appworks-project-planning/platform-capability-projects.md#handoff-p08)分别留证。

实际采用内容可回溯需求，范围外人工改动保留。保留本次输入、实际版本、作用范围和接收人核验记录。包内定向检查和跨包消费分别取证，涉及服务时另核正式结果。建设人可接受、修改或拒绝候选，原候选失效后不得自动覆盖人工内容。

## 异常与恢复

候选已过期则标明原意图，重新比对后由人决定。AI 能力负责人记录受影响对象和原版本，补齐依据后从原消费入口复验。
