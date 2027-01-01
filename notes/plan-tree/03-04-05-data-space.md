# 03-04-05 数据空间包

[03-04 数据空间与来源绑定](03-04-resources.md) · 包项目 · [项目合同 · data-space](../../docs/architecture/appworks-project-planning/platform-capability-projects.md#p03)

[逐项查看已有功能、缺口和建设计划](03-04-05-02-data-execution.md#现状与建设计划) · [从现有包反查](00-appworks-plan.md#从现有包查建设计划)

## 目标与边界

按场景、模型和命名视图分别装配查询与编辑能力。不得要求启用来源目录才能使用已有正式绑定。

## 责任与前置

**数据空间负责人** 牵头。准备使用范围、正式模型、资源绑定和读写策略。交付本包的公开合同、兼容版本和消费者验证记录。

直接依赖按包合同核对。[03-04-03 基础类型与结果约定包](03-04-03-foundation.md)、[03-04-04 结构化数据包](03-04-04-structured-data.md)。基础装配不依赖来源目录。服务执行能力在运行时由组合宿主注入。

## 工作内容

| 编号 | 功能 | 输入 | 办理 | 输出与接收方 | 失败判定 |
| --- | --- | --- | --- | --- | --- |
| 03-04-05-01 <a id="03-04-05-01"></a> | 明确数据空间合同 | 使用范围、正式模型、资源绑定和读写策略 | 按场景、模型和命名视图分别装配查询与编辑能力 | 页面和组件共用本次视图，原次结果可回到原资源 | 不得要求启用来源目录才能使用已有正式绑定 |
| 03-04-05-02 <a id="03-04-05-02"></a> | [装配模型和命名视图](03-04-05-02-data-execution.md) | 已确认的绑定、资源及操作策略 | 按本次调用装配数据集、模型执行合同、视图及其查询和编辑状态 | 页面取得带本次许可的视图和可核原次的分项结果 | 同一模型的不同视图不得串用状态 |
| 03-04-05-03 <a id="03-04-05-03"></a> | 验证实际使用 | 本次交付版本及适用范围 | 两家企业分别加载同一工单视图并重开 | 两套正式资源同键可辨，视图选择与草稿隔离 | 跨企业、跨视图或跨调用沿用了旧结果 |

## 交付与接收

实现分工见[项目合同 · data-space](../../docs/architecture/appworks-project-planning/platform-capability-projects.md#p03)。本包负责公开合同和版本，宿主仅装配已选能力。

页面和组件共用本次视图，原次结果可回到原资源。由[04-02 页面输入与视图绑定](04-02-bindings.md)复验。

受影响的项目为[03-03-03 应用模型与调用包](03-03-03-application-model.md)、[05-01-03 标准组件包](05-01-03-standard-components.md)、[04-01-03 页面交付包](04-01-03-page-delivery.md)、[01-01-04 SPARK 平台接入与数据 SDK 包项目](01-01-04-platform-adapters.md)、[03-02-04 应用设计工作台包](03-02-04-design-workbench.md)、[03-06-07 来源与参考数据包](03-06-07-capability-reference-data.md)、[03-06-08 业务编号包](03-06-08-capability-identifiers.md)、[03-06-09 文件与引用包](03-06-09-capability-files.md)、[03-07-05 导入与批量处理包](03-07-05-capability-batch.md)、[03-07-06 业务流程包](03-07-06-capability-process.md)、[03-07-07 审批办理包](03-07-07-capability-approval.md)、[03-07-08 报表与导出包](03-07-08-capability-reporting.md)、[03-07-09 外部服务接入包](03-07-09-capability-integration.md)、[01-01-05 平台组合宿主项目](01-01-05-platform-host.md)、[01-02-03 平台管理应用项目](01-02-03-management.md)、[03-05-04 工单应用项目](03-05-04-work-order.md)、[03-05-05 SmartBid 标书应用项目](03-05-05-smartbid.md)。变更时按实际采用版本逐个复查。

参与的业务任务为[01-01 企业开通与登录](01-01-access.md)、[01-02 平台管理与应用授权](01-02-governance.md)、[01-03 公共开发能力与复用](01-03-shared-services.md)、[01-04 运行保障与故障恢复](01-04-operations.md)、[02-01 企业配置与组织人员](02-01-organization.md)、[02-02 应用使用与资源共享](02-02-app-use.md)、[02-03 内部事务与受托管理](02-03-administration.md)、[03-04 数据空间与来源绑定](03-04-resources.md)、[04-02 页面输入与视图绑定](04-02-bindings.md)、[04-03 页面动作、回传与退出](04-03-actions.md)、[05-02 展示、输入、选择与反馈](05-02-interaction.md)。按任务核对本项目交付的版本及使用范围。

直接协作的平台功能为[01-01-01 企业接入与生命周期](01-01-01-tenant-lifecycle.md)、[01-02-01 平台管理应用与租户绑定](01-02-01-management-binding.md)、[01-02-02 应用使用授权](01-02-02-application-entitlement.md)、[01-03-01 公共开发能力](01-03-01-development-access.md)、[01-04-01 公共运行与运维](01-04-01-operations.md)。按[当前实现与差距](../../docs/architecture/code-map/README.md#project-p03)核对负责的实现、缺口和受影响消费者。

参与的数据交接见[企业接入、审核与开通](../../docs/architecture/appworks-project-planning/requirements-traceability.md#t-01)、[平台管理应用绑定租户](../../docs/architecture/appworks-project-planning/requirements-traceability.md#t-03)、[企业资料和配置](../../docs/architecture/appworks-project-planning/requirements-traceability.md#t-04)、[企业组织、岗位、人员和任职](../../docs/architecture/appworks-project-planning/requirements-traceability.md#t-05)、[企业发现及使用应用](../../docs/architecture/appworks-project-planning/requirements-traceability.md#t-06)、[企业资源引用和使用](../../docs/architecture/appworks-project-planning/requirements-traceability.md#t-07)、[创建、维护及退役应用](../../docs/architecture/appworks-project-planning/requirements-traceability.md#t-08)、[应用配置](../../docs/architecture/appworks-project-planning/requirements-traceability.md#t-09)、[AI 生成配置页面](../../docs/architecture/appworks-project-planning/requirements-traceability.md#t-12)、[数据先于页面策划](../../docs/architecture/appworks-project-planning/requirements-traceability.md#t-13)、[应用蓝图节点配置及调用](../../docs/architecture/appworks-project-planning/requirements-traceability.md#t-14)、[应用版本与业务数据演进](../../docs/architecture/appworks-project-planning/requirements-traceability.md#t-15)、[Vue 页面交付](../../docs/architecture/appworks-project-planning/requirements-traceability.md#t-16)、[配置页面交付](../../docs/architecture/appworks-project-planning/requirements-traceability.md#t-17)、[页面调用及场景装配](../../docs/architecture/appworks-project-planning/requirements-traceability.md#t-19)、[查询、字段与动作能力](../../docs/architecture/appworks-project-planning/requirements-traceability.md#t-20)、[关联、级联与多视图](../../docs/architecture/appworks-project-planning/requirements-traceability.md#t-21)、[编辑、筛选和批量操作](../../docs/architecture/appworks-project-planning/requirements-traceability.md#t-22)、[数据、文件与命令的原次结果](../../docs/architecture/appworks-project-planning/requirements-traceability.md#t-23)、[文件和附件](../../docs/architecture/appworks-project-planning/requirements-traceability.md#t-24)、[字典、维度与编号](../../docs/architecture/appworks-project-planning/requirements-traceability.md#t-25)、[查询与统计](../../docs/architecture/appworks-project-planning/requirements-traceability.md#t-26)、[导入与批量处理](../../docs/architecture/appworks-project-planning/requirements-traceability.md#t-27)、[流程和审批](../../docs/architecture/appworks-project-planning/requirements-traceability.md#t-28)、[报表、文档和导出](../../docs/architecture/appworks-project-planning/requirements-traceability.md#t-29)、[外部业务能力](../../docs/architecture/appworks-project-planning/requirements-traceability.md#t-30)、[运行、问题定位和恢复](../../docs/architecture/appworks-project-planning/requirements-traceability.md#t-31)、[同一非投标应用的端到端交付](../../docs/architecture/appworks-project-planning/requirements-traceability.md#t-32)、[应用创建宿主与数据宿主分离](../../docs/architecture/appworks-project-planning/requirements-traceability.md#t-33)。

2026-12-19 第 1201 批（03-04-05-03，本地）。[正式模型行选择](../../packages/spark-data/src/strategies/selection/selection-delegate.ts#L186)在切换当前行、覆盖、追加和移除前核对本视图原行。混入其他来源时保留原选择。[显式按键定位](../../packages/spark-data/src/data-view/data-view.ts#L641)仍在本视图执行。[双企业同键工单](../../tests/runtime/data-space/formal-owner/data-space-source-identity.test.ts#L908)中，甲的行和副本、乙上次调用和重查前的行、乙同表另一视图的行都不能改变乙详情选择，乙草稿仍在，甲和另一视图没有草稿。[选择集合](../../packages/spark-data/src/strategies/selection/selection-delegate.ts#L162)先去重再比较，[原生数值键测试](../../packages/spark-data/src/tests/data-view/data-view-primary-key.test.ts#L328)验证从 0、2 改选两次 0 后只留下 0，追加和序列化也不重复。模拟 HTTP，未证明线上资源绑定。

## 验收标准

2026-12-19 第 1195 批（03-04-05-01，本地）。[运行计划](../../src/platform-adapters/data-space/assembler.ts#L332)一次读取模型列表，仅保留计划引用的正式定义快照，按同一份来源和嵌套字段编译。[命名视图配置后](../../src/platform-adapters/data-space/assembler.ts#L377)逐个绑定这些模型，不重读外部列表，缺表拒绝装配。[订单来源对照](../../tests/runtime/data-space/lowcode-scenario-assembly.test.ts#L114)覆盖稳定值、列表替换和清空、原地修改数组内容和字段别名、重复读取返回其他定义。原视图实际读取 A，重新装配才读取 B。使用本地数组，无来源目录请求，未验证实服企业资源归属。

2026-12-17 第 825 批（03-04-05-01，本地）。[运行计划的视图配置](../../src/platform-adapters/data-space/assembler.ts#L393)在回调前记录表集合、实例、资源类型和资源 ID，绑定正式执行方前复核。[订单表对照](../../tests/runtime/data-space/lowcode-scenario-assembly.test.ts#L81)在配置视图期间替换资源 ID 或改成接口类型均拒绝并销毁候选数据集。小程序入口仍可配置命名视图。未证明服务端企业资源归属和版本有效性。

03-04-05-03 本地联测。[双企业工单](../../tests/runtime/data-space/formal-owner/data-space-source-identity.test.ts#L393)复用同一页面、场景配置和模型引用，分别注入 A、B 的模型来源。禁用来源目录后，两个实例各自装配列表与详情，查询同键 K。A 选中详情，B 选中列表并保留草稿，B 详情只分派一次。两页销毁后，接单人及 A 分别重开，两视图均无旧选择及草稿，只有接单人看到分派。四次调用在正常确认时共九次查询，回执丢失时在释放前多一次原批核验，共十次查询。两种情况都只写一次。第 831 批按[视图原来源](../../packages/spark-data/src/tests/identity/scenario-model-identity.test.ts#L250)补验[重开后替换资源](../../tests/runtime/data-space/formal-owner/data-space-source-identity.test.ts#L487)。乙在详情再次编辑后，若共享表的资源标识被改成甲的来源，详情保存和列表读取均在发请求前拒绝。乙的后续草稿仍在，甲同键未变。夹具提供模型来源，按租户请求头分流，未证明正式版本生效、服务端绑定解析或服务端跨源拒绝。正式验收仍依赖[逐资源绑定](03-04-05-02-data-execution.md#03-04-05-02-01)。

03-04-05-01 本地验证。[运行计划装配](../../src/platform-adapters/data-space/assembler.ts#L340)在配置视图前核对计划与正式模型来源类型。[同键同名反例](../../tests/runtime/data-space/lowcode-scenario-assembly.test.ts#L74)覆盖数据库表换接口、两种接口互换、数据库视图换逻辑视图。表、table 与数据库表按登记别名解析，保留正式来源名。此检查只证明类型一致，具体企业资源归属和本次权限仍需按正式绑定验证。

2027-01-01 第359代次工作令（明确数据空间合同与验证实际使用，本地工程复核）。本轮未改源码；宿主定向测试两文件104项通过。装配器按正式模型快照、来源类型、字段投影和命名视图装配共享 DataTable，并拒绝配置期间替换计划表或来源身份；双企业实际调用复用了同一场景和模型声明，分别核同键行、视图选择、草稿、原键回读、来源目录不可用、跨企业原行、迟到查询和丢回执反例。[装配入口](../../src/platform-adapters/data-space/assembler.ts#L213)、[独立计划装配](../../src/platform-adapters/data-space/assembler.ts#L337)、[装配反例](../../tests/runtime/data-space/lowcode-scenario-assembly.test.ts#L36)、[双企业页面消费](../../tests/runtime/data-space/formal-owner/data-space-source-identity.test.ts#L196)、[双视图隔离](../../tests/runtime/data-space/formal-owner/data-space-source-identity.test.ts#L393)。正式服务仍未验：请求层仅发送场景和模型表及执行域头，正式登记未证明两家企业逐模型数据宿主、绑定版本、引用归属、服务端跨源拒绝和原次回执；接收人为应用数据设计负责人、来源绑定责任方和正式服务适配负责人，恢复首项为取得上述正式材料后按原来源独立查询、保存和精确回读。

2026-12-13 第 190 批（03-04-05-01，[查询预览实例](../../src/platform-adapters/data-space/view-design/preview/query-preview.ts#L43)、[同表视图](../../tests/runtime/data-space/view-design/view-design.test.ts#L363)与[模型试填](../../tests/runtime/page/design/native/query-preview/data-space-model-preview-scope.test.ts#L161)本地已核）。命名视图及模型默认预览在交付标准组件前限制整个预览空间的来源写入。已查询行试填后保存被拒，未新增请求，保留编辑且无待核验提交。设计元数据由独立实例按原流程保存。

2026-12-13 第五十四批（视图设计，1 批）核对设计会话、命令校验、字段目录与预览生命周期的声明和生成分片。24 文件 71 项已补齐。字段缓存随文件挂接、定义内容变化和释放失效。三进程回归视图设计、元数据链、来源切换与预览级联 13 文件 533 项通过。

2026-12-13 第五十三批（模型结构变更，1 批）逐项核对模型及字段创建、改绑、复制、改名、移除和原批恢复的声明与分片。27 个目标文件的 112 项缺口已消除，首轮数据库视图切换用例失败，保持原超时和断言以三进程复跑 22 文件 992 项通过，首轮原因未定。

2026-12-13 第五十二批（正式读取完整性，1 批）核对共享查询总数解码和来源详情、字段、参数及字典回读，保留正常分页和明确零行。正式总数仅接受非负安全整数或对应十进制整数字符串。来源详情和字典使用 isCompleteResult，缺总数或查询上下文仍提示有后页时拒绝采用。公共包 1,738 项与消费者 664 项本地通过，未验证实服分页协议。

2026-12-13 第五十一批（平台接口来源，1 批）通过调用者的正式元数据视图读设计空间及唯一模型，动态绑定独立查询视图，移除来源直接查询，核对回读、字段许可与释放。设计与工作流宿主均以原元数据实例解析 base_platform_api_resource，独立 sourceCandidates 分页查询、sourceDetails 原键回读，要求明确总数、单条且无后页。9 文件 533 项本地通过。待实服在两个宿主分别验证当前人可读的正式模型、字段、按键结果与撤权拒绝。

2026-12-13 第五十批（正式模型来源，1 批）核对平台接口的元数据实例、页码、输出路径权限和原键唯一性。切域或释放后停止交付结果。 11 个反例及关联消费者本地通过。发现的平台接口直接查询已由第五十一批迁入正式模型视图，实服证据待补。

2026-12-13 第四十九批（数据空间装配，1 批）核对场景、目录、正式模型、参数编辑基线、删除回读与发布摘要的声明及生成分片。 本地覆盖原文与显式 undefined、null、空串、false 或 0 不匹配时拒绝写入、保留草稿，随后省略比较值按原基线只提交一次。11 个生成分片核验通过。

供给核对见[业务数据与资源规划](03-04-resources.md#03-04-01)（[需求与数据](../../docs/architecture/appworks-project-planning/requirements-traceability.md#i-02) · [页面与数据](../../docs/architecture/appworks-project-planning/project-governance-regression.md#a-09)），接收复验见[运行输入与视图接收](04-02-bindings.md#04-02-01)（[工单办理](../../docs/architecture/appworks-project-planning/requirements-traceability.md#i-06) · [双企业同键隔离](../../docs/architecture/appworks-project-planning/project-governance-regression.md#a-17)）。按[供给与首验依据](../../docs/architecture/appworks-project-planning/platform-capability-projects.md#handoff-p03)分别留证。

两套正式资源同键可辨，视图选择与草稿隔离。保留本次输入、实际版本、作用范围和接收人核验记录。包内定向检查和跨包消费分别取证，涉及服务时另核正式结果。

## 异常与恢复

绑定冲突只阻断相关模型，修复后新开，旧操作按原源核验。数据空间负责人记录受影响对象和原版本，补齐依据后从原消费入口复验。
