# 05-01-03 标准组件包

[05-01 组件能力与实例隔离](05-01-catalog.md) · 包项目 · [项目合同 · standard-components](../../docs/architecture/appworks-project-planning/platform-capability-projects.md#p05)

[逐项查看已有功能、缺口和建设计划](05-01-03-02-component-interactions.md#现状与建设计划) · [从现有包反查](00-appworks-plan.md#从现有包查建设计划)

## 目标与边界

按本次调用创建实例并回送真实交互目标。组件不另建接口、保存通道或业务授权。

## 责任与前置

**标准组件维护人** 牵头。准备能力定义、属性、事件、字段许可和视图绑定。交付本包的公开合同、兼容版本和消费者验证记录。

直接依赖按包合同核对。[03-04-03 基础类型与结果约定包](03-04-03-foundation.md)、[03-04-04 结构化数据包](03-04-04-structured-data.md)、[03-04-05 数据空间包](03-04-05-data-space.md)。组件运行时不加载 AI 内核。

## 工作内容

| 编号 | 功能 | 输入 | 办理 | 输出与接收方 | 失败判定 |
| --- | --- | --- | --- | --- | --- |
| 05-01-03-01 <a id="05-01-03-01"></a> | 明确标准组件合同 | 能力定义、属性、事件、字段许可和视图绑定 | 按本次调用创建实例并回送真实交互目标 | 配置页和 Vue 页可使用一致的属性、状态和事件语义 | 组件不另建接口、保存通道或业务授权 |
| 05-01-03-02 <a id="05-01-03-02"></a> | [实现标准组件绑定](05-01-03-02-component-interactions.md) | 正式字段声明、事件目标及权限状态 | 交付组件定义、实例隔离、属性绑定、选择与事件反馈 | 配置页和 Vue 页各自消费获准字段和事件 | 调用结束后仍复用原视图权限 |
| 05-01-03-03 <a id="05-01-03-03"></a> | 验证实际使用 | 本次交付版本及适用范围 | 两种页面分别验证触发行、输入错误与许可变化 | 同次同绑定同步，独立实例互不影响 | 页面能通过组件绕开原动作许可 |

## 交付与接收

实现分工见[项目合同 · standard-components](../../docs/architecture/appworks-project-planning/platform-capability-projects.md#p05)。本包负责公开合同和版本，宿主仅装配已选能力。

配置页和 Vue 页可使用一致的属性、状态和事件语义。由[05-02 展示、输入、选择与反馈](05-02-interaction.md)复验。

受影响的项目为[04-01-03 页面交付包](04-01-03-page-delivery.md)、[03-02-04 应用设计工作台包](03-02-04-design-workbench.md)、[01-01-05 平台组合宿主项目](01-01-05-platform-host.md)、[03-05-04 工单应用项目](03-05-04-work-order.md)、[03-05-05 SmartBid 标书应用项目](03-05-05-smartbid.md)。变更时按实际采用版本逐个复查。

参与的业务任务为[01-03 公共开发能力与复用](01-03-shared-services.md)、[05-01 组件能力与实例隔离](05-01-catalog.md)、[05-02 展示、输入、选择与反馈](05-02-interaction.md)。按任务核对本项目交付的版本及使用范围。

直接协作的平台功能为[01-03-01 公共开发能力](01-03-01-development-access.md)、[01-03-02 公共能力平台化](01-03-02-capability-adoption.md)。按[当前实现与差距](../../docs/architecture/code-map/README.md#project-p05)核对负责的实现、缺口和受影响消费者。

参与的数据交接见[AI 生成配置页面](../../docs/architecture/appworks-project-planning/requirements-traceability.md#t-12)、[Vue 页面交付](../../docs/architecture/appworks-project-planning/requirements-traceability.md#t-16)、[配置页面交付](../../docs/architecture/appworks-project-planning/requirements-traceability.md#t-17)、[标准组件及公共能力平台化](../../docs/architecture/appworks-project-planning/requirements-traceability.md#t-18)、[查询、字段与动作能力](../../docs/architecture/appworks-project-planning/requirements-traceability.md#t-20)、[关联、级联与多视图](../../docs/architecture/appworks-project-planning/requirements-traceability.md#t-21)、[编辑、筛选和批量操作](../../docs/architecture/appworks-project-planning/requirements-traceability.md#t-22)、[同一非投标应用的端到端交付](../../docs/architecture/appworks-project-planning/requirements-traceability.md#t-32)。

## 验收标准

2026-12-18 第 1049 批（05-01-03-03，本地验证）。[表单容器](../../packages/spark-component/src/components/containers/data-views/RendererForm/RendererForm.vue#L91)管理本次行镜像、原生表单引用及重建时机。透传的 model、key 和引用控制项不能改写这些绑定。原生标签宽度和监听器仍可使用。

配置页与 Vue 页分别传入[同键非空副本](../../tests/runtime/page/standard-component-consumers.test.ts#L244)，清空 K 标题时表单仍校验真实空草稿并拒绝，切至 R 按新行只读状态校验，副本未改，宿主命令零次。[固定键与默认键](../../tests/runtime/page/standard-component-consumers.test.ts#L224)两种情况下，K 校验等待时切至 R 均隔离迟到错误，保留 K 草稿。查询与宿主回调使用本地夹具。

2026-12-18 第 1044 批（05-01-03-01，本地验证）。标准字段若声明 JSON 成员，原交互目标还包括成员路径与存储格式。异步返回前改绑应废止原操作，同一路径等价重绘仍可编辑。见[成员绑定与选择框复核](05-01-03-02-component-interactions.md#验收标准)。两类页面的[工单消费者](../../tests/runtime/page/standard-component-consumers.test.ts)另验字段许可、切行和反馈。

2026-12-16 第 717 批（05-01-03-03，本地验证）。[表单](../../packages/spark-component/src/components/containers/data-views/RendererForm/RendererForm.vue#L127)按镜像的原行身份清除上次校验提示，只有原生校验仍在等待时重建表单，隔离迟到反馈。两类页面分别验证[无效草稿切行](../../tests/runtime/page/standard-component-consumers.test.ts#L169)、[同键重查转只读](../../tests/runtime/page/standard-component-consumers.test.ts#L196)及[等待期间切行](../../tests/runtime/page/standard-component-consumers.test.ts#L224)。K 的必填错误不显示到 R，切回仍保留空草稿并可重新校验。同一行输入控件保持原实例。使用查询夹具和 DOM 模拟，未验证正式采用及实服。

2026-12-16 第 712 批（05-01-03-01，本地验证）。同一实例替换事件配置后，标签页、步骤条、对话框和抽屉在事件触发时读取当前回调。[配置渲染](../../tests/ui/renderer/layout/renderer-tabs-collapse.test.ts#L122)保留标签实例，值 0 只通知新接收方，移除回调后不再通知。[Vue 挂载](../../tests/ui/renderer/layout/renderer-dialog-drawer-steps.test.ts#L141)逐个核对两个浮层的打开、打开完成、关闭、关闭完成，[步骤切换](../../tests/ui/renderer/layout/renderer-dialog-drawer-steps.test.ts#L423)核对步骤名、原节点及索引 0。正式应用版本采用另验。

2026-12-15 第 433 批（05-01-03-03，本地验证）。[两类页面](../../tests/runtime/page/standard-component-consumers.test.ts#L25)分别通过 PageTool 与 SparkPageRenderer、Vue 直接组合表单和详情，加载独立 PageRuntime 与查询夹具。[交错操作](../../tests/runtime/page/standard-component-consumers.test.ts#L118)在同一视图键和行 K 上清空标题，字段与表单均拒绝，修正后校验通过，详情同步本页草稿，原值与另页不变。切到只读 R 后直发输入不改行，点击 K 仅回送一次 K；关闭 Vue 页仍保留配置页的编辑。使用 Element Plus 官方 Web 发行包和 DOM 模拟环境。未验正式发布、实服或双企业工单。

2026-12-15 第 428 批（05-01-03-01，本地验证）。[包根入口](../../packages/spark-component/src/index.ts#L211)补齐 RendererEditor、RendererHeader、RendererFooter、RendererTail。沿既有包入口供 Vue 使用，不增子路径。[逐项对账](../../tests/ui/component/sparknode-runtime-contract.test.ts#L130)检查 113 个登记的身份、重名与版本，112 个对外组件与 Vue 导出同对象，内部 r-field-scope 保留登记。四项在构建 JS 和声明入口均可定位，ClassModel 清单和分片同名。[编辑区双路径](../../tests/ui/component/sparknode-runtime-contract.test.ts#L168)各显示工单并按点击回传一次，区域及筛选消费者改用包入口。本地测试未替代正式应用验收。

供给核对见[组件能力管理](05-01-catalog.md#05-01-01)（[能力选配与复用](../../docs/architecture/appworks-project-planning/requirements-traceability.md#i-07) · [跨应用复用](../../docs/architecture/appworks-project-planning/project-governance-regression.md#a-11)），接收复验见[输入与校验](05-02-interaction.md#05-02-02)（[应用建设](../../docs/architecture/appworks-project-planning/requirements-traceability.md#i-03) · [页面与数据](../../docs/architecture/appworks-project-planning/project-governance-regression.md#a-09)）。按[供给与首验依据](../../docs/architecture/appworks-project-planning/platform-capability-projects.md#handoff-p05)分别留证。

同次同绑定同步，独立实例互不影响。保留本次输入、实际版本、作用范围和接收人核验记录。包内定向检查和跨包消费分别取证，涉及服务时另核正式结果。

2027-01-02 第 447 批（本地工程验证）。[列表和虚拟卡片](../../packages/spark-component/src/components/containers/data-views/zero-code-shared.ts#L59)在本组件内按点击顺序核对回送资格。较早回调即使迟到也不夺回当前行，仍核原视图、存活状态和业务取消。表单容器以本次行镜像和原生表单引用为唯一模型，配置页与 Vue 页分别加载独立 PageRuntime，正常输入、拒绝输入、迟到校验、切行只读和同键重查均通过。[表单合同](../../packages/spark-component/src/components/containers/data-views/RendererForm/RendererForm.vue#L92) [实际消费者](../../tests/runtime/page/standard-component-consumers.test.ts#L118) 标签页、折叠、对话框、抽屉和步骤组件以具名回调与稳定联合类型传递事件，重绑后旧接收方不再调用、关闭保护和步骤索引零回送均通过。[布局合同](../../packages/spark-component/src/components/containers/layout/navigation/RendererTabs/RendererTabs.props.ts#L17) [布局消费者](../../tests/ui/renderer/layout/renderer-dialog-drawer-steps.test.ts#L141) `@spark-appworks/spark-component` typecheck 通过，三份实际消费者测试共 37 项通过。接收方为标准组件维护人、页面交付维护人和展示输入选择反馈维护人；未验正式应用采用、实服权限、双企业工单和正式发布，恢复时从原消费入口逐应用重开并核真实回执。

## 异常与恢复

停用不兼容版本前核消费者，修复后逐应用重开。标准组件维护人记录受影响对象和原版本，补齐依据后从原消费入口复验。
