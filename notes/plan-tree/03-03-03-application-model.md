# 03-03-03 应用模型与调用包

[03-03 蓝图节点与导航](03-03-blueprint.md) · 包项目 · [项目合同 · application-model](../../docs/architecture/appworks-project-planning/platform-capability-projects.md#p04)

[逐项查看已有功能、缺口和建设计划](03-03-03-02-node-invocation.md#现状与建设计划) · [从现有包反查](00-appworks-plan.md#从现有包查建设计划)

## 目标与边界

按节点解析层级、任务和依赖，创建与释放独立调用。分组无页不能补造业务调用。

## 责任与前置

**应用模型负责人** 牵头。准备正式蓝图、页面描述、场景引用和入口参数。交付本包的公开合同、兼容版本和消费者验证记录。

直接依赖按包合同核对。[03-04-03 基础类型与结果约定包](03-04-03-foundation.md)、[03-04-04 结构化数据包](03-04-04-structured-data.md)、[03-04-05 数据空间包](03-04-05-data-space.md)。

## 工作内容

| 编号 | 功能 | 输入 | 办理 | 输出与接收方 | 失败判定 |
| --- | --- | --- | --- | --- | --- |
| 03-03-03-01 <a id="03-03-03-01"></a> | 明确应用模型与调用合同 | 正式蓝图、页面描述、场景引用和入口参数 | 按节点解析层级、任务和依赖，创建与释放独立调用 | 应用壳取导航候选，页面接收已核输入与视图需求 | 分组无页不能补造业务调用 |
| 03-03-03-02 <a id="03-03-03-02"></a> | [形成独立调用](03-03-03-02-node-invocation.md) | 已采纳的节点、场景、页面与输入声明 | 实现节点解析、参数映射、引用核验及实例释放 | 应用壳与页面取得同一任务的独立调用 | 缺必需视图不得误用另一个场景 |
| 03-03-03-03 <a id="03-03-03-03"></a> | 验证实际使用 | 本次交付版本及适用范围 | 对比同页双节点的固定模式、可选视图与输出 | 按原节点核调用身份和释放记录，迟到响应不改变新调用 | 固定参数被覆盖或旧实例响应进入新调用 |

## 交付与接收

实现分工见[项目合同 · application-model](../../docs/architecture/appworks-project-planning/platform-capability-projects.md#p04)。本包负责公开合同和版本，宿主仅装配已选能力。

应用壳取导航候选，页面接收已核输入与视图需求。由[04-02 页面输入与视图绑定](04-02-bindings.md)复验。

[外链投影](../../src/platform-adapters/application-access/lowcode-navigation.ts#L486)同时要求正式节点交付类型为链接。目标地址未变也不能沿用旧节点类型。

本轮复核（明确应用模型与调用合同、验证实际使用）沿正式节点、页面引用、场景、入口参数和输出去向核对正常、拒绝及迟到响应。正常调用固定节点和场景并创建独立实例；分组无页、固定参数覆盖、缺必需视图、错误场景或错误发布证明在查询前拒绝并释放。 [节点输入与生命周期](../../packages/spark-project-model/src/tests/page-runtime.test.ts#L593) 同页双节点分别保留调用身份、固定模式、可选视图与输出去向，关闭、重载、切换和迟到响应不进入新调用。 [同页双节点](../../tests/runtime/page/runtime/page-runtime-publication-generation.test.ts#L865) [宿主迟到回传](../../tests/ui/component/host-command-result.test.ts#L224) 接收方为应用壳导航负责人、页面运行负责人、页面交付负责人及实际页面调用方。正式服务版本、租户启用、服务端权限和独立业务签收未在本轮验证；恢复首项是责任方提供同一应用、节点、场景和本人入口的正式回读，再由接收方按原调用链独立重开。

受影响的项目为[04-01-03 页面交付包](04-01-03-page-delivery.md)、[01-01-03 应用壳与导航包](01-01-03-application-shell.md)、[03-02-04 应用设计工作台包](03-02-04-design-workbench.md)、[01-01-05 平台组合宿主项目](01-01-05-platform-host.md)、[03-05-04 工单应用项目](03-05-04-work-order.md)、[03-05-05 SmartBid 标书应用项目](03-05-05-smartbid.md)。变更时按实际采用版本逐个复查。

参与的业务任务为[01-03 公共开发能力与复用](01-03-shared-services.md)、[03-01 应用登记、配置与生命周期](03-01-identity.md)、[03-02 需求澄清与 AI 设计](03-02-requirements.md)、[03-03 蓝图节点与导航](03-03-blueprint.md)、[03-05 应用交付与工单联验](03-05-release.md)、[04-01 页面设计、预览与发布](04-01-design.md)、[04-02 页面输入与视图绑定](04-02-bindings.md)。按任务核对本项目交付的版本及使用范围。

直接协作的平台功能为[01-03-01 公共开发能力](01-03-01-development-access.md)。按[当前实现与差距](../../docs/architecture/code-map/README.md#project-p04)核对负责的实现、缺口和受影响消费者。

参与的数据交接见[创建、维护及退役应用](../../docs/architecture/appworks-project-planning/requirements-traceability.md#t-08)、[需求收集与澄清](../../docs/architecture/appworks-project-planning/requirements-traceability.md#t-10)、[AI 辅助生成蓝图](../../docs/architecture/appworks-project-planning/requirements-traceability.md#t-11)、[AI 生成配置页面](../../docs/architecture/appworks-project-planning/requirements-traceability.md#t-12)、[数据先于页面策划](../../docs/architecture/appworks-project-planning/requirements-traceability.md#t-13)、[应用蓝图节点配置及调用](../../docs/architecture/appworks-project-planning/requirements-traceability.md#t-14)、[应用版本与业务数据演进](../../docs/architecture/appworks-project-planning/requirements-traceability.md#t-15)、[Vue 页面交付](../../docs/architecture/appworks-project-planning/requirements-traceability.md#t-16)、[配置页面交付](../../docs/architecture/appworks-project-planning/requirements-traceability.md#t-17)、[页面调用及场景装配](../../docs/architecture/appworks-project-planning/requirements-traceability.md#t-19)、[同一非投标应用的端到端交付](../../docs/architecture/appworks-project-planning/requirements-traceability.md#t-32)、[应用创建宿主与数据宿主分离](../../docs/architecture/appworks-project-planning/requirements-traceability.md#t-33)。

## 验收标准

2026-12-19 第 1180 批（03-03-03-03，本地）。[运行池](../../packages/spark-app/src/router/page-runtime-pool.ts#L416)在准备宿主调用前固定原节点、工具、场景与路由参数。装配期间按完整调用键复核，后台查询继续核原节点。[同页双节点](../../tests/runtime/page/runtime/page-runtime-publication-generation.test.ts#L865)复用同一路由对象，原查询节点撤下后零查询，仍获准时后台可查。回执期间换节点不装配原场景。分派入口按自己的固定模式和独立实例打开，关闭原页不影响新页。正式发布回执、导航和数据源由夹具提供，未验双企业实服。

2026-12-19 第 1175 批（03-03-03-01，本地）。[工作台目标](../../src/views/features/application/application-function-management/ui/page-design/node-target-resources.ts#L228)按当前蓝图 DataView 可读字段和应用模型正式分类核页面种类。预览、打开运行页和 AI 编辑不能沿用非页面地址。[发布](../../src/views/features/application/application-function-management/ui/page-design/use-page-design.ts#L392)在异步交接时复核，原回执恢复独立。[工单反例](../../tests/app/dev/page-publication-ai-review.ts#L715)保留原工具地址和页面选择，改为分组、服务、嵌入、未知或撤下种类读取许可时不产生新快照。清单快照读取期间改成服务，保留已写快照，不切指针。未验证实服并发条件或已开页面主动撤下。

2026-12-17 第 810 批（03-03-03-03，本地）。[工单查询与分派](../../tests/ui/component/host-command-result.test.ts#L224)共享同一工具，使用独立页面实例、同名结果视图及相同行键。分派实例单独装配设备详情并先完成，查询实例后返回。逐次核对固定模式只传宿主命令，未进入视图查询。原调用有效时结果各自写回，关闭或重载后原结果不触发后续动作，重载行和分派结果不受影响。测试直接提供节点模式和模拟宿主回执，未证明正式蓝图装载、企业数据隔离或实服分派。

2026-12-16 第 805 批（03-03-03-01，本地）。[本地路由候选](../../src/platform-adapters/application-access/lowcode-navigation.ts#L484)同时核对当前人授权目标、主场景和[正式交付种类](../../src/platform-adapters/application-access/lowcode-navigation.ts#L638)。[工单分派路由](../../tests/runtime/auth-nav/navigation/blueprint-maintenance-routes.test.ts#L231)保留原目标、场景及授权，节点从页面改为分组、服务、嵌入或未知时刷新撤下旧地址，独立工单入口保留并接任首页。恢复为页面后重新注册。仅核应用菜单和路由表，未验证已开实例卸载、实服授权或地址对应的业务内容。

2026-12-16 第 611 批（03-03-03-03，本地）。[两个节点调用同一 orders 工具](../../tests/runtime/data-space/formal-owner/data-space-detached-native-lifecycle.test.ts#L185)，各自取得固定模式和不同实例，页面模式不进入查询。切换节点时若需保留原实例，[撤下原可选视图](../../src/views/features/shared/runtime/use-feature-page-runtime.ts#L153)，解除保留后重新装配。原设备空间迟到时释放且不发起查询，新节点保留自己的来源错误。仅验证原生页面夹具，未取双企业实服证据。

2026-12-16 第 606 批（03-03-03-01，本地）。[配置页面运行入口](../../src/platform-adapters/application-access/lowcode-navigation.ts#L632)按正式节点种类和项目模型的交付分类核对个人授权，未知种类不能创建配置调用。[工单节点变更](../../tests/runtime/page-delivery/publication/lowcode-page-publication.test.ts#L1424)保留目标、场景、指针和授权，分别改为分组、服务、外链和未知种类。菜单撤下配置入口，原调用复核失效，再次直达无文件且不重复读取清单或快照。未验证实服、已运行组件主动卸载或 Vue 入口。

供给核对见[应用蓝图管理](03-03-blueprint.md#03-03-01)（[应用建设](../../docs/architecture/appworks-project-planning/requirements-traceability.md#i-03) · [导航和两类页面](../../docs/architecture/appworks-project-planning/project-governance-regression.md#a-10)），接收复验见[运行输入与视图接收](04-02-bindings.md#04-02-01)（[应用建设](../../docs/architecture/appworks-project-planning/requirements-traceability.md#i-03) · [导航和两类页面](../../docs/architecture/appworks-project-planning/project-governance-regression.md#a-10)）。按[供给与首验依据](../../docs/architecture/appworks-project-planning/platform-capability-projects.md#handoff-p04)分别留证。

按原节点核调用身份和释放记录，迟到响应不改变新调用。保留本次输入、实际版本、作用范围和接收人核验记录。包内定向检查和跨包消费分别取证，涉及服务时另核正式结果。

## 异常与恢复

引用或版本冲突时停受影响节点，修正后重开。应用模型负责人记录受影响对象和原版本，补齐依据后从原消费入口复验。
