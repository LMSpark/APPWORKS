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

## 验收标准

第七百九十一批（03-02-03-03）。同一文件重新生成后拒绝新候选，[原决定摘要](../../src/views/features/application/application-function-management/ui/blueprint-state/page-ai-publication-comparison.ts#L105)仅在保留原稿且文件、正文与前次有效决定一致时延续。连续拒绝只留一份原决定，发布正文仍匹配才展示[保留稿来源](../../src/views/features/application/application-function-management/ui/blueprint-state/page-ai-publication-comparison.ts#L114)。[工单脚本](../../tests/app/dev/page-publication-ai-review.ts#L271)从直接采纳或人工修改开始，更换工作流定义后连续拒绝两次，核原需求、新旧定义摘要及独立重开正文。独立替换脚本不沿用旧决定。只作本工作区正文对照，跨会话及正式采用待核。

第七百七十八批（03-02-03-01）。[策划运行器](../../src/services/project-planning/project-planning-ai-runner.ts#L202)把审批使用的冻结输入交给工作流和本轮调用。[生成提示词](../../src/services/ai/agent-workflow-bindings.ts#L422)前逐项核应用、需求、附件和有序节点材料。[八项反例](../../tests/app/services/project-planning/grouped-planning-contract.test.ts#L549)核同键换需求、附件、场景、标题或类型及遗漏节点，均在生成提示词前拒绝。[显式范围](../../tests/app/services/project-planning-ai-runner.test.ts#L167)核调用与返回材料一致。材料引用仍不能证明附件正文读取、持久审批或生产授权。

2026-12-15 第 593 批（03-02-03-03，本地）。[逐文件决定](../../src/views/features/application/application-function-management/ui/blueprint-state/dev-state-ai-workflows.ts#L473)增加生成前原稿摘要。[脚本人工修订后仅生成样式](../../tests/app/dev/dev-state-page-file-closed-loop.batch.test.ts#L454)，核两轮请求和摘要分别保留、旧决定回调无效、两个文件按各自决定保存。[发布对照](../../src/views/features/application/application-function-management/ui/blueprint-state/page-ai-publication-comparison.ts#L65)区分偏离决定稿后与原稿或已拒绝候选一致的情形，[回读检查](../../tests/app/dev/page-publication-ai-review.ts#L225)保留人工决定。仅为当前工作区的正文比对，正式采用及跨会话溯源待验。

2026-12-15 第 580 批（03-02-03-01，宿主装配）。[策划定义](../../config/agent-workflows/lmspark/homepage/agent.workflow.projectPlanning/definition.json#L109)按 projectScopeKey 定位实例。[生成提示词](../../src/services/ai/agent-workflow-bindings.ts#L200)前要求 projectId 与该键一致，显式范围还须匹配本轮建设应用与全部所选节点。[六项用例](../../tests/app/services/project-planning/grouped-planning-contract.test.ts#L495)拒绝异应用、带空格的身份、重复节点及未选节点，显式空范围仍可只用项目需求。未证明正式需求修订及跨会话采纳。

供给核对见[AI 辅助蓝图生成](03-02-requirements.md#03-02-02)（[应用建设](../../docs/architecture/appworks-project-planning/requirements-traceability.md#i-03) · [需求与 AI 设计](../../docs/architecture/appworks-project-planning/project-governance-regression.md#a-08)），接收复验见[预览与发布](04-01-design.md#04-01-02)（[定义发布](../../docs/architecture/appworks-project-planning/requirements-traceability.md#i-04) · [需求与 AI 设计](../../docs/architecture/appworks-project-planning/project-governance-regression.md#a-08)）。按[供给与首验依据](../../docs/architecture/appworks-project-planning/platform-capability-projects.md#handoff-p08)分别留证。

实际采用内容可回溯需求，范围外人工改动保留。保留本次输入、实际版本、作用范围和接收人核验记录。包内定向检查和跨包消费分别取证，涉及服务时另核正式结果。建设人可接受、修改或拒绝候选，原候选失效后不得自动覆盖人工内容。

## 异常与恢复

候选已过期则标明原意图，重新比对后由人决定。AI 能力负责人记录受影响对象和原版本，补齐依据后从原消费入口复验。
