# 01-01-05 平台组合宿主项目

[01-01 企业开通与登录](01-01-access.md) · 组合宿主 · [项目合同 · platform-host](../../docs/architecture/appworks-project-planning/platform-capability-projects.md#platform-host)

[逐项查看已有功能、缺口和建设计划](01-01-05-02-platform-assembly.md#现状与建设计划) · [从现有包反查](00-appworks-plan.md#从现有包查建设计划)

## 目标与边界

装配会话、入口、应用、页面、数据与建设能力。组合宿主不接管企业数据或替代创建宿主。

## 责任与前置

**平台集成负责人** 牵头。准备基础包、正式配置、能力清单、企业与应用启用范围。先装配基础能力，再按实际使用范围装配所选能力。

基础组合包括[03-04-03 基础类型与结果约定包](03-04-03-foundation.md)、[03-04-04 结构化数据包](03-04-04-structured-data.md)、[03-04-05 数据空间包](03-04-05-data-space.md)、[03-04-06 正式服务合同包](03-04-06-service-contracts.md)、[03-03-03 应用模型与调用包](03-03-03-application-model.md)、[05-01-03 标准组件包](05-01-03-standard-components.md)、[04-01-03 页面交付包](04-01-03-page-delivery.md)、[01-01-03 应用壳与导航包](01-01-03-application-shell.md)、[03-02-03 AI 建设内核包](03-02-03-ai-kernel.md)、[03-02-04 应用设计工作台包](03-02-04-design-workbench.md)、[01-01-04 SPARK 平台接入与数据 SDK 包项目](01-01-04-platform-adapters.md)。按需选用[03-06-07 来源与参考数据包](03-06-07-capability-reference-data.md)、[03-06-08 业务编号包](03-06-08-capability-identifiers.md)、[03-06-09 文件与引用包](03-06-09-capability-files.md)、[03-07-05 导入与批量处理包](03-07-05-capability-batch.md)、[03-07-06 业务流程包](03-07-06-capability-process.md)、[03-07-07 审批办理包](03-07-07-capability-approval.md)、[03-07-08 报表与导出包](03-07-08-capability-reporting.md)、[03-07-09 外部服务接入包](03-07-09-capability-integration.md)。

## 工作内容

| 编号 | 功能 | 输入 | 办理 | 输出与接收方 | 失败判定 |
| --- | --- | --- | --- | --- | --- |
| 01-01-05-01 <a id="01-01-05-01"></a> | 明确平台组合宿主合同 | 基础包、正式配置、能力清单、企业与应用启用范围 | 装配会话、入口、应用、页面、数据与建设能力 | 每次运行取得正确配置、正式来源、执行能力与版本 | 组合宿主不接管企业数据或替代创建宿主 |
| 01-01-05-02 <a id="01-01-05-02"></a> | [组合运行环境](01-01-05-02-platform-assembly.md) | 正式发布清单、企业配置、应用公共配置与适用范围内的差异配置 | 装配认证、应用壳、页面、数据及 AI 能力，按使用范围核版本和绑定 | 企业获得可独立启动的同一应用版本与获准能力 | 缺必需绑定只停对应任务 |
| 01-01-05-03 <a id="01-01-05-03"></a> | 验证实际使用 | 本次交付版本及适用范围 | 同一宿主加载 A、B 的 X 和 A 的 Y，逐个核实生效组合 | 各次入口、绑定、实际页面及结果独立，无需为每个企业复制工程 | 未启用范围借另一企业的实际版本或业务数据运行 |

## 交付与接收

**一次运行需要核实的内容。** 组合宿主从[认证与入口适配](01-01-04-platform-adapters.md#交付与接收)取得当前人、运行企业和目标应用的入口结果。按[企业启用](03-05-release.md#03-05-02)确认本企业使用关系、适用发布版本、模块及所选能力。应用创建宿主只说明应用定义归属。受托管理还须分别核指定运行租户、管理目标及委派，换目标不改运行租户。

| 交接对象 | 宿主核对与交付 | 不能确认时 |
| --- | --- | --- |
| 企业与应用配置 | 按[宿主合同](../../docs/architecture/appworks-project-planning/host-contract-and-data-transfer.md)分别取得企业配置、应用公共配置和适用差异。逐项记录身份、来源、适用范围、版本、值状态及生效依据，向任务交付其所需结果。 | 缺失、显式空、无权、读取失败和冲突分别反馈。保留 false 与 0。无正式裁决规则时不自行决定覆盖顺序。 |
| 节点与页面 | 核入口、目标节点、页面引用和实际装载版本。配置页取整组发布证明，原生页核正式登记和交付版本。按本次调用交参数和场景引用。 | 必需页面或版本不适用时停止该任务，不能改用同名页。 |
| 数据空间与执行 | 将本次运行范围和正式资源引用交[数据空间](03-04-resources.md#03-04-02)，逐模型核数据宿主、资源、用途和绑定版本。业务查询和动作由本次视图执行。 | 必需绑定不明时不查目标，禁止借创建企业的来源。已派发事项保留原对象、原来源与原次结果。 |

**接收对照。** 分别记录甲用 X、乙用 X、甲用 Y 的实际启用依据、配置结果、页面版本和模型来源。前两次固定应用定义，改变运行企业，核同键隔离；第一和第三次固定企业，改变应用，核同一公共能力的两个消费者。单独停用乙的 X 后验证其已开和新开入口，甲的两个应用仍按自己的有效组合运行。

2026-12-31　[叶节点入口](../../src/platform-adapters/application-access/blueprint-navigation-authorization.ts#L124)以当前人的正式菜单与原次蓝图共同核验。菜单不带父键时，当前叶节点与逐级祖先都要能证明父链。缺失的字段不充当显式根。正常的空串根、约定根标记和完整父链保留。平台集成负责人接收本地结果，部署方仍须提供对应企业的正式应用版本与启用配置。

实现分工见[项目合同 · platform-host](../../docs/architecture/appworks-project-planning/platform-capability-projects.md#platform-host)。按各应用及当前企业装配会话、入口和执行能力。平台适配提供执行能力，数据空间承接业务读写。

每次运行取得正确配置、正式来源、执行能力与版本。由[03-05 应用交付与工单联验](03-05-release.md)复验。

受影响的项目为[01-02-03 平台管理应用项目](01-02-03-management.md)、[03-05-04 工单应用项目](03-05-04-work-order.md)、[03-05-05 SmartBid 标书应用项目](03-05-05-smartbid.md)。变更时按实际采用版本逐个复查。

参与的业务任务为[01-01 企业开通与登录](01-01-access.md)、[01-02 平台管理与应用授权](01-02-governance.md)、[01-03 公共开发能力与复用](01-03-shared-services.md)、[01-04 运行保障与故障恢复](01-04-operations.md)、[02-01 企业配置与组织人员](02-01-organization.md)。按任务核对本项目交付的版本及使用范围。

直接协作的平台功能为[01-01-02 人员认证与会话](01-01-02-identity-session.md)、[01-02-01 平台管理应用与租户绑定](01-02-01-management-binding.md)、[01-03-02 公共能力平台化](01-03-02-capability-adoption.md)、[01-04-01 公共运行与运维](01-04-01-operations.md)。按[当前实现与差距](../../docs/architecture/code-map/README.md#project-platform-host)核对负责的实现、缺口和受影响消费者。

参与的数据交接见[企业接入、审核与开通](../../docs/architecture/appworks-project-planning/requirements-traceability.md#t-01)、[认证前入口与人员会话](../../docs/architecture/appworks-project-planning/requirements-traceability.md#t-02)、[平台管理应用绑定租户](../../docs/architecture/appworks-project-planning/requirements-traceability.md#t-03)、[企业资料和配置](../../docs/architecture/appworks-project-planning/requirements-traceability.md#t-04)、[企业组织、岗位、人员和任职](../../docs/architecture/appworks-project-planning/requirements-traceability.md#t-05)、[企业发现及使用应用](../../docs/architecture/appworks-project-planning/requirements-traceability.md#t-06)、[企业资源引用和使用](../../docs/architecture/appworks-project-planning/requirements-traceability.md#t-07)、[应用配置](../../docs/architecture/appworks-project-planning/requirements-traceability.md#t-09)、[标准组件及公共能力平台化](../../docs/architecture/appworks-project-planning/requirements-traceability.md#t-18)、[数据、文件与命令的原次结果](../../docs/architecture/appworks-project-planning/requirements-traceability.md#t-23)、[外部业务能力](../../docs/architecture/appworks-project-planning/requirements-traceability.md#t-30)、[运行、问题定位和恢复](../../docs/architecture/appworks-project-planning/requirements-traceability.md#t-31)、[同一非投标应用的端到端交付](../../docs/architecture/appworks-project-planning/requirements-traceability.md#t-32)、[应用创建宿主与数据宿主分离](../../docs/architecture/appworks-project-planning/requirements-traceability.md#t-33)。

## 验收标准

2026-12-31　[验证实际使用](../../tests/runtime/auth-nav/navigation/navigation-entry-identity.test.ts#L369)。旧用例只覆盖中间节点缺证。配置页与原生入口新增反例均在修前失败。修复后四文件 257 例通过，含迟回、拒绝、同级入口和独立重开。[过程及恢复](../data-space-retirement-ledger.md#appworks-platform-host-20261231-219)。企业甲用 X、乙用 X、甲用 Y 的正式入口、服务配置、实际页面和独立签收未验，按同次运行身份取得正式配置和版本后重验。

2026-12-16 第 746 批（01-01-05-03）。[同页同键的三组调用](../../tests/runtime/data-space/lowcode-runtime-scenario-loader.test.ts#L275)共用页面标识、场景、模型与行键 K，按甲 X、乙 X、甲 Y、重开甲 X 逐次创建页面实例。核对模型实际资源、请求企业与应用、返回行。甲 X 的迟到响应未覆盖乙 X，甲 Y 下请求 X 在读取模型前失败。重开后旧实例刷新均未派发。此处使用夹具提供执行域和模型来源，未验证正式启用版本、导航入口、实际渲染与实服数据，仍须按同一组合逐项取证。

供给核对见[交付、使用与版本](03-05-release.md#03-05-02)（[企业启用](../../docs/architecture/appworks-project-planning/requirements-traceability.md#i-05) · [双企业同键隔离](../../docs/architecture/appworks-project-planning/project-governance-regression.md#a-17)），接收复验见[交付、使用与版本](03-05-release.md#03-05-02)（[工单办理](../../docs/architecture/appworks-project-planning/requirements-traceability.md#i-06) · [工单建设至接单](../../docs/architecture/appworks-project-planning/project-governance-regression.md#a-16)）。按[供给与首验依据](../../docs/architecture/appworks-project-planning/platform-capability-projects.md#handoff-platform-host)分别留证。

各次入口、绑定、实际页面及结果独立，无需为每个企业复制工程。保留本次输入、实际版本、作用范围和接收人核验记录。

## 异常与恢复

组合不兼容仅停受影响范围，修复后按版本独立复验。平台集成负责人记录受影响对象和原版本，补齐依据后从原消费入口复验。
