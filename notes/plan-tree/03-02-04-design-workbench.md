# 03-02-04 应用设计工作台包

[03-02 需求澄清与 AI 设计](03-02-requirements.md) · 包项目 · [项目合同 · design-workbench](../../docs/architecture/appworks-project-planning/platform-capability-projects.md#p11)

[逐项查看已有功能、缺口和建设计划](03-02-04-02-design-adoption.md#现状与建设计划) · [从现有包反查](00-appworks-plan.md#从现有包查建设计划)

## 目标与边界

人工审查节点、数据和页面，分别登记采纳差异。候选不能越过身份确认直接发布。

## 责任与前置

**建设工作台负责人** 牵头。准备需求版本、能力目录、设计目标及获准候选。交付本包的公开合同、兼容版本和消费者验证记录。

直接依赖按包合同核对。[03-04-03 基础类型与结果约定包](03-04-03-foundation.md)、[03-04-05 数据空间包](03-04-05-data-space.md)、[03-03-03 应用模型与调用包](03-03-03-application-model.md)、[05-01-03 标准组件包](05-01-03-standard-components.md)、[04-01-03 页面交付包](04-01-03-page-delivery.md)。AI 候选能力由宿主注入，不增加对 AI 内核的静态依赖。浏览器通过 URL 读取 ClassModel 的 JSON 清单和分片。生成产物不提交到 Git。

## 工作内容

| 编号 | 功能 | 输入 | 办理 | 输出与接收方 | 失败判定 |
| --- | --- | --- | --- | --- | --- |
| 03-02-04-01 <a id="03-02-04-01"></a> | 明确应用设计工作台合同 | 需求版本、能力目录、设计目标及获准候选 | 人工审查节点、数据和页面，分别登记采纳差异 | 应用设计人获得可交付版本和未决项 | 候选不能越过身份确认直接发布 |
| 03-02-04-02 <a id="03-02-04-02"></a> | [实现人工审查和版本采纳](03-02-04-02-design-adoption.md) | 原候选、能力目录与本次建设意图 | 浏览器按 URL 加载 ClassModel JSON，比较差异并分项办理确认、保存和交付 | 建设人按正式应用定位节点与页面的采用版本 | 目录版本冲突、分片缺失时只停依赖项 |
| 03-02-04-03 <a id="03-02-04-03"></a> | 验证实际使用 | 本次交付版本及适用范围 | 追溯人工接受、修改、拒绝到实际版本和页面 | 拒绝项未发布，新调用内容能对应正式采用记录 | 丢失人工修改或以同名内容冒签 |

## 交付与接收

实现分工见[项目合同 · design-workbench](../../docs/architecture/appworks-project-planning/platform-capability-projects.md#p11)。本包负责公开合同和版本，宿主仅装配已选能力。

应用设计人获得可交付版本和未决项。由[03-05 应用交付与工单联验](03-05-release.md)复验。

受影响的项目为[01-01-05 平台组合宿主项目](01-01-05-platform-host.md)、[03-05-04 工单应用项目](03-05-04-work-order.md)。变更时按实际采用版本逐个复查。

参与的业务任务为[01-03 公共开发能力与复用](01-03-shared-services.md)、[03-01 应用登记、配置与生命周期](03-01-identity.md)、[03-02 需求澄清与 AI 设计](03-02-requirements.md)、[03-05 应用交付与工单联验](03-05-release.md)。按任务核对本项目交付的版本及使用范围。

直接协作的平台功能为[01-03-01 公共开发能力](01-03-01-development-access.md)、[01-03-02 公共能力平台化](01-03-02-capability-adoption.md)。按[当前实现与差距](../../docs/architecture/code-map/README.md#project-p11)核对负责的实现、缺口和受影响消费者。

参与的数据交接见[创建、维护及退役应用](../../docs/architecture/appworks-project-planning/requirements-traceability.md#t-08)、[需求收集与澄清](../../docs/architecture/appworks-project-planning/requirements-traceability.md#t-10)、[AI 辅助生成蓝图](../../docs/architecture/appworks-project-planning/requirements-traceability.md#t-11)、[AI 生成配置页面](../../docs/architecture/appworks-project-planning/requirements-traceability.md#t-12)、[同一非投标应用的端到端交付](../../docs/architecture/appworks-project-planning/requirements-traceability.md#t-32)。

## 验收标准

2026-12-19 第 1172 批（03-02-04-03，本地）。补第 802 批的运行消费证据。[工单审查](../../tests/app/dev/page-publication-ai-review.ts#L271)在接受、修改、拒绝、连续拒绝、同文重建和人工替换等 11 种情况下独立重开。按发布摘要核对并[编译两个场景快照](../../tests/app/dev/page-publication-ai-review.ts#L574)，[已发布脚本](../../tests/app/dev/page-publication-ai-review.ts#L637)解析主、附场景各自的 Orders 默认视图。[标准按钮](../../tests/app/dev/page-publication-ai-review.ts#L656)点击前零调用，点击后按预期稿件只调用一次本地宿主。拒绝时保留原稿或独立人工稿，同文不代签接受。未执行实服业务请求，跨会话决定持久化及企业启用待验。

第八百零二批（03-02-04-03，本地）。工单工作台释放后，[新建路由与页面实例](../../tests/app/dev/page-publication-ai-review.ts#L549)按保存的蓝图节点、模拟个人入口与原版本文件加载。核主场景和附加场景的[快照摘要](../../tests/app/dev/page-publication-ai-review.ts#L573)，逐次比对[实例脚本](../../tests/app/dev/page-publication-ai-review.ts#L591)与接受、修改或拒绝后应保留的正文，释放后核销毁。同版本脚本被替换时[另开实例](../../tests/app/dev/page-publication-ai-review.ts#L539)须拒绝装载且不暴露两个场景。场景装配返回空表夹具，未执行组件脚本、实服查询和企业启用，未证明跨会话决定持久化。

第七百九十二批（03-02-04-01）。[生成时](../../src/views/features/application/application-function-management/ui/blueprint-state/dev-state-ai-workflows.ts#L326)用同一次解析结果记录应用、页面工具、主场景与附加场景，随节点路径、材料及需求进入[人工审查](../../src/views/features/application/application-function-management/ui/page-design/page-design-pane.vue#L38)和决定摘要。声明范围不授予数据权限。[只声明附加场景](../../tests/app/dev/dev-state-page-file-closed-loop.batch.test.ts#L513)时主场景明确未声明，[工单脚本](../../tests/app/dev/page-publication-ai-review.ts#L358)同时声明两类场景时分别核名。当前证据限本地工作台，正式交付另验。

2026-12-16 第 603 批（03-02-04-03，本地）。[发布工作台关闭后](../../tests/app/dev/page-publication-ai-review.ts#L245)，由[运行入口](../../src/platform-adapters/application-access/lowcode-navigation.ts#L88)重新解析同一节点保存的指针、清单及三文件，核实脚本版本和正文。[八组审查场景](../../tests/app/dev/page-publication-ai-review.ts#L146)保留接受、修改、拒绝的原判定。人工稿与已拒绝候选相同仍不得标为接受。原版本脚本被替换时不交付文件，节点切换指针后旧证明复核失效。本地模拟决定、会话、授权、服务和版本存储，未证明真实企业启用、组件执行或跨会话正式采纳记录。

2026-12-15 第 594 批（03-02-04-01，本地）。[工作台](../../src/views/features/application/application-function-management/ui/blueprint-state/dev-state-ai-workflows.ts#L128)按原工作区和节点对象保存逐文件人工决定，继续区分会话、页面及文件。[发布准备](../../src/views/features/application/application-function-management/ui/blueprint-state/dev-state-ai-workflows.ts#L141)捕获原决定，节点移除后即使按同 ID 重建也须重新核对，不能沿用原对照。[采纳、人工修改和拒绝](../../tests/app/dev/dev-state-page-file-closed-loop.batch.test.ts#L479)均验证相同节点刷新保留记录、重建后原发布检查失效且新节点无旧决定。仅验证本地对照，正式版本采用另验。

供给核对见[需求收集与澄清](03-02-requirements.md#03-02-01)（[需求与数据](../../docs/architecture/appworks-project-planning/requirements-traceability.md#i-02) · [需求与 AI 设计](../../docs/architecture/appworks-project-planning/project-governance-regression.md#a-08)），接收复验见[页面组织与建设](03-05-release.md#03-05-01)（[应用建设](../../docs/architecture/appworks-project-planning/requirements-traceability.md#i-03) · [需求与 AI 设计](../../docs/architecture/appworks-project-planning/project-governance-regression.md#a-08)）。按[供给与首验依据](../../docs/architecture/appworks-project-planning/platform-capability-projects.md#handoff-p11)分别留证。

拒绝项未发布，新调用内容能对应正式采用记录。保留本次输入、实际版本、作用范围和接收人核验记录。包内定向检查和跨包消费分别取证，涉及服务时另核正式结果。用同版清单和分片核对 AI 与人工选型。另验 URL 不可用、缺分片、版本冲突，禁止退回仓内生成副本。

## 异常与恢复

缺组件或来源时只退回相关设计项，保留其他决定。建设工作台负责人记录受影响对象和原版本，补齐依据后从原消费入口复验。
