# 04-01-03 页面交付包

[04-01 页面设计、预览与发布](04-01-design.md) · 包项目 · [项目合同 · page-delivery](../../docs/architecture/appworks-project-planning/platform-capability-projects.md#p06)

[逐项查看已有功能、缺口和建设计划](04-01-03-02-page-runtime.md#现状与建设计划) · [从现有包反查](00-appworks-plan.md#从现有包查建设计划)

## 目标与边界

分别解析 Vue 来源和配置内容，按节点装载正式版本。预览、混版文件、同名页面不充当正式内容。

## 责任与前置

**页面发布负责人** 牵头。准备页面身份、发布依据、布局、视图和动作声明。交付本包的公开合同、兼容版本和消费者验证记录。

直接依赖按包合同核对。[03-04-03 基础类型与结果约定包](03-04-03-foundation.md)、[03-04-05 数据空间包](03-04-05-data-space.md)、[03-03-03 应用模型与调用包](03-03-03-application-model.md)、[05-01-03 标准组件包](05-01-03-standard-components.md)。

## 工作内容

| 编号 | 功能 | 输入 | 办理 | 输出与接收方 | 失败判定 |
| --- | --- | --- | --- | --- | --- |
| 04-01-03-01 <a id="04-01-03-01"></a> | 明确页面装载合同 | 页面身份、发布依据、布局、视图和动作声明 | 分别解析 Vue 来源和配置内容，按节点装载正式版本 | 调用方得到页面实例、输出规则和释放结果 | 预览、混版文件、同名页面不充当正式内容 |
| 04-01-03-02 <a id="04-01-03-02"></a> | [装载两类页面](04-01-03-02-page-runtime.md) | 已核页面版本和调用范围 | 实现两类页面的来源解析、实例装载、组件编排与输出处理 | 发起页能接收声明允许的结果和引用 | 来源缺件或版本冲突不装载 |
| 04-01-03-03 <a id="04-01-03-03"></a> | 验证实际使用 | 本次交付版本及适用范围 | 配置查询页打开 Vue 分派页并接收结果 | 两个页面各自记录正式版本，后页按原引用重新查询 | 后页继承前页数据权限或编辑状态 |

## 交付与接收

实现分工见[项目合同 · page-delivery](../../docs/architecture/appworks-project-planning/platform-capability-projects.md#p06)。本包负责公开合同和版本，宿主仅装配已选能力。

调用方得到页面实例、输出规则和释放结果。由[04-03 页面动作、回传与退出](04-03-actions.md)复验。

受影响的项目为[01-01-03 应用壳与导航包](01-01-03-application-shell.md)、[03-02-04 应用设计工作台包](03-02-04-design-workbench.md)、[01-01-05 平台组合宿主项目](01-01-05-platform-host.md)、[01-02-03 平台管理应用项目](01-02-03-management.md)、[03-05-04 工单应用项目](03-05-04-work-order.md)、[03-05-05 SmartBid 标书应用项目](03-05-05-smartbid.md)。变更时按实际采用版本逐个复查。

参与的业务任务为[01-03 公共开发能力与复用](01-03-shared-services.md)、[03-05 应用交付与工单联验](03-05-release.md)、[04-01 页面设计、预览与发布](04-01-design.md)、[04-02 页面输入与视图绑定](04-02-bindings.md)、[04-03 页面动作、回传与退出](04-03-actions.md)、[05-01 组件能力与实例隔离](05-01-catalog.md)。按任务核对本项目交付的版本及使用范围。

直接协作的平台功能为[01-03-01 公共开发能力](01-03-01-development-access.md)、[01-03-02 公共能力平台化](01-03-02-capability-adoption.md)。按[当前实现与差距](../../docs/architecture/code-map/README.md#project-p06)核对负责的实现、缺口和受影响消费者。

参与的数据交接见[AI 生成配置页面](../../docs/architecture/appworks-project-planning/requirements-traceability.md#t-12)、[应用蓝图节点配置及调用](../../docs/architecture/appworks-project-planning/requirements-traceability.md#t-14)、[Vue 页面交付](../../docs/architecture/appworks-project-planning/requirements-traceability.md#t-16)、[配置页面交付](../../docs/architecture/appworks-project-planning/requirements-traceability.md#t-17)、[标准组件及公共能力平台化](../../docs/architecture/appworks-project-planning/requirements-traceability.md#t-18)、[页面调用及场景装配](../../docs/architecture/appworks-project-planning/requirements-traceability.md#t-19)、[查询、字段与动作能力](../../docs/architecture/appworks-project-planning/requirements-traceability.md#t-20)、[关联、级联与多视图](../../docs/architecture/appworks-project-planning/requirements-traceability.md#t-21)、[编辑、筛选和批量操作](../../docs/architecture/appworks-project-planning/requirements-traceability.md#t-22)、[同一非投标应用的端到端交付](../../docs/architecture/appworks-project-planning/requirements-traceability.md#t-32)、[应用创建宿主与数据宿主分离](../../docs/architecture/appworks-project-planning/requirements-traceability.md#t-33)。

## 验收标准

2026-12-18 第 1030 批（04-01-03，本地接收）。[五项交接记录](04-01-03-02-page-runtime.md#验收标准)覆盖版本、实例、行事件、返回和释放。尚未证明配置查询页与正式 Vue 分派页之间的往返。由[页面入口与交接](04-03-actions.md#04-03-02)核调用关联与输出消费，由[工单联验](03-05-04-work-order.md#业务样本的实施边界)核企业使用范围和实际办理。恢复第 411 批时，同一个原调用接收允许的引用和状态，重复结果不重复办理，原列表已关闭或切企时禁止刷新新列表。将提交结果、独立回读和接单人接收分别记录。

2026-12-18 第 1024 批（04-01-03-01，本地跨层验证）。[原生页面会话](../../packages/spark-app/src/router/native-page-runtime-session.ts#L142)在宿主提供实例失败后撤销本次绑定并清除复用键。同页重试重新提供实例。切目标时宿主撤销失败，仍销毁旧实例和数据集，停止提供新实例。未保存编辑仍在切换前拦截。[包内失败与重试](../../packages/spark-app/src/tests/native-page-runtime-session.test.ts#L99)核双重错误和释放，[应用目录](../../tests/app/views/app/app-list-dataview.test.ts#L331)核切域、失败与重开。正式部署及企业采用仍需独立证明。

2026-12-16 第 695 批（04-01-03-01，本地跨层验证）。[会话复用](../../packages/spark-app/src/router/native-page-runtime-session.ts#L133)仅给无需动态解析来源的原生页保留复用键。即使页面、目标、场景和输入完全相同，[配置工具切原生页](../../packages/spark-app/src/tests/native-page-runtime-session.test.ts#L163)仍须释放原实例，原生页不可取得旧工具，后续同身份原生调用可复用。[标书编制宿主](../../tests/app/features/application/smart-bid/domain/content-authoring-host.test.ts#L709)核原数据集销毁，另用新数据集查询项目和个人草稿，重复打开不重复装配，两侧零保存。服务端发布、企业采用及真实办理仍按各自来源验收。

2026-12-15 第 411 批（04-01-03-03，正式联验 blocked）。现行 src、config 与服务合同未定位工单 X 的正式查询、Vue 分派登记和双企业绑定。已核[原生输入交接](04-02-01-runtime-inputs.md#验收标准)，仅有参数与本地首读证据。由[工单业务负责人](03-05-04-work-order.md#业务样本的实施边界)提供 X、两页适用版本与两家企业启用依据，服务方提供原资源、模型、范围、绑定版本、正式键与原次回执合同。恢复时核配置页触发行与分派页独立查询，B 持 A 引用查询前拒绝，A 只读零派发，B 一次办理按原键回读，核返回原调用和接单人独立接收。

供给核对见[页面设计与形式选择](04-01-design.md#04-01-01)（[定义发布](../../docs/architecture/appworks-project-planning/requirements-traceability.md#i-04) · [导航和两类页面](../../docs/architecture/appworks-project-planning/project-governance-regression.md#a-10)），接收复验见[页面入口与交接](04-03-actions.md#04-03-02)（[工单办理](../../docs/architecture/appworks-project-planning/requirements-traceability.md#i-06) · [导航和两类页面](../../docs/architecture/appworks-project-planning/project-governance-regression.md#a-10)）。按[供给与首验依据](../../docs/architecture/appworks-project-planning/platform-capability-projects.md#handoff-p06)分别留证。

两个页面各自记录正式版本，后页按原引用重新查询。保留本次输入、实际版本、作用范围和接收人核验记录。包内定向检查和跨包消费分别取证，涉及服务时另核正式结果。

本批（2027-01-02 第443代，04-01-03-01、04-01-03-03）由页面发布负责人完成本地定向复核，接收方为页面运行负责人和发布责任方。登记入口、配置页到Vue页的实际导航调用、拒绝分支与实例释放均有工程证据；工单X正式查询、Vue分派登记、双企业启用及接单人独立接收仍由责任方补充。

## 异常与恢复

2027-01-02 第443代（04-01-03-01、04-01-03-03，本地定向复验）。

- 04-01-03-01 [原生会话](../../packages/spark-app/src/router/native-page-runtime-session.ts#L200)仅在持有实例时撤销绑定。[共享绑定回归](../../packages/spark-app/src/tests/native-page-runtime-session.test.ts#L41)复现首次装配多撤销一次及旧会话重复释放撤下后继实例。修复后后继仍可用，保留提供失败时的清理。Vue登记按正式路径解析并保持来源独立，配置页打开运行页前核当前节点、应用、场景和页面类型；正常、重复或隐藏节点、目标类型冲突及页面实例释放反例均通过，接收方为页面运行负责人和页面发布负责人。[登记合同](../../config/navigation/vue-pages.json#L289) [装载调用](../../src/views/features/application/application-function-management/ui/page-design/use-page-design.ts#L184) [释放验证](../../packages/spark-app/src/tests/native-page-runtime-session.test.ts#L19)
- 04-01-03-03 配置页实际调用Vue页导航并保持原调用范围，五个聚焦测试文件共480项通过；未验工单X正式查询与Vue分派正式版本、双企业启用及分派回执后的接单人独立接收，接收方为工单业务负责人、页面运行负责人和接单人。[实际调用](../../tests/app/dev/page-publication-component-contracts.ts#L209) [消费者回归](../../tests/app/features/application/application-function-management/application-function-page-entry.dimension-and-delivery.test.ts#L750)

恢复合法版本组合后独立开页，已发业务保留原次。页面发布负责人记录受影响对象和原版本，补齐依据后从原消费入口复验。
