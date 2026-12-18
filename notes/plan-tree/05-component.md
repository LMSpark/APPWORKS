# 05 标准组件

[00 多企业在线应用开发与运维](00-appworks-plan.md) · [策划 §7.2](../../docs/architecture/appworks-project-planning/appworks-platform-functional-requirements.md#72-功能清单)

## 目标与边界

平台维护可复用的组件定义及版本。页面每次调用创建的实例分别承担展示、输入、选择与交互反馈。建设人员和 AI 使用同一能力说明。页面控制编排，组件只消费分配的属性、命名视图、字段状态和动作结果。

## 责任与前置

**组件能力负责人** 牵头。核平台维护的定义、适用版本、页面实例、字段、动作与本次许可。

## 工作内容

| 直属节点 | 交付结果 |
| --- | --- |
| [05-01 组件能力与实例隔离](05-01-catalog.md) | 同一组件定义可跨页复用，每次打开各自维护实例和状态。 |
| [05-02 展示、输入、选择与反馈](05-02-interaction.md) | 组件按本次授权展示和校验，准确传递操作意图并反馈办理结果。 |

## 交付与接收

向页面交触发意图和真实目标，向建设人员与 AI 交同一能力说明，业务结果由页面回送。

共同复核 [04-03 页面动作、回传与退出](04-03-actions.md)、[01-03 公共开发能力与复用](01-03-shared-services.md)。

实现分工见[05-01-03 标准组件包](05-01-03-standard-components.md)、[04-01-03 页面交付包](04-01-03-page-delivery.md)。

## 验收标准

2026-12-18 第 1055 批（05 本地合并复验，正式验收待证）。第 1042～1054 批逐项覆盖 13 个叶节点。[组件能力与实例隔离](05-01-catalog.md#验收标准)核对发布登记、实例释放、成员绑定、选项、表单及异步回写。[展示、输入、选择与反馈](05-02-interaction.md#验收标准)核对本行可见内容、纠错后提交、选择定位和原行反馈。定版根测试 19,087 例通过。首轮失败及恢复见[实施台账](../data-space-retirement-ledger.md#g2-本地工作令队列)。

[公共开发能力](01-03-01-development-access.md#验收标准)的专项语义检查仍有组件包 4 项阻断。正式发布版本与受影响页面确认、两个不同应用实际采用同一能力、同一工单应用双企业隔离，分别待正式证据。

2026-12-16 第 722 批（05 阶段本地合并，正式验收待证）。第 710～722 批合验[组件能力与实例隔离](05-01-catalog.md#验收标准)、[展示、输入、选择与反馈](05-02-interaction.md#验收标准)。根 17235 项、工作区包 3085 项、工程与发布产物门禁通过，详见[实施台账](../data-space-retirement-ledger.md#g2-本地工作令队列)。尚缺正式发布版本和受影响页面确认、两个应用各自采用同一公共能力及同一工单应用双企业隔离的实服证据，三项分别核验。

2026-12-15 第 438 批（05 本地合并回归通过，正式验收待证）。第 421～437 批按策划 §7.2 合验。首轮 6 文件 73 项失败，工作流 28、应用管理 25、数据库选择 11、设置 1、设计页两组预览 2 和 6，均为意外回归。[按钮](../../packages/spark-component/src/components/containers/layout/action/RendererButton/RendererButton.vue#L230-L247)允许首次点击接入迟到的页面实例，[动作执行](../../packages/spark-component/src/components/containers/layout/action/RendererButton/RendererButton.vue#L131-L148)只向原调用反馈。[预览关闭按钮](../../src/views/features/data-platform/data-set-management/design/views/preview/DataSpaceQueryPreview.vue#L78)随设计与预览实例切换重新挂载。[回归](../../tests/ui/renderer/layout/button-row-callback.test.ts#L114-L166)覆盖延迟提供、实例替换、旧监听和迟到反馈。定版根 16288 项、包 2953 项及构建通过。正式版本及发布消费者清单、责任方确认、两个应用独立采用、同一工单应用双企业隔离仍需正式证据。

2026-12-14 第 348 批（05 本地合并回归通过，正式验收待证）。[来源切换](../../tests/runtime/page/design/native/design-page/data-space-design-page.entry-source-binding.test.ts#L42)在同一设计会话完成替换和查询，再独立打开同一空间，按 M1 核对新数据库和视图，验证独立业务视图读取预期行，累计一次元数据写入、零文件写入。沿用原 10 秒时限，先全量再静态，两项均通过。第 347 批超时本轮未复现，原因未确定。此处为夹具验证，正式发布、责任方确认及跨应用和双企业实服证据仍待补。

2026-12-14 第 347 批（05 阶段出口，未签收）。策划 §7.2 的组件能力管理与实例隔离由 [05-01](05-01-catalog.md#验收标准)承接，展示、输入、选择、动作由 [05-02](05-02-interaction.md#验收标准)承接。首轮全量发现展示失败提示吞掉远程汇总诊断，属意外丢失。[展示来源](../../packages/spark-component/src/components/display/useDisplayDataSource.ts#L141)只对两类已知聚合错误显示固定迁移说明，普通查询或未知异常仍显示读取失败。[展示反例](../../tests/runtime/data-view/remote-aggregate-consumers.test.ts#L140)核不泄露原文、不补零、改回普通公式恢复。修复后跨层 92＋16 通过。根全量仍有[来源切换](../../tests/runtime/page/design/native/design-page/data-space-design-page.entry-source-binding.test.ts#L42)超时，见[本地记录](../data-space-retirement-ledger.md#g2-本地工作令队列)。仍需正式发布消费者清单、受影响页面确认、两个应用独立采用及双企业运行证据。

同一绑定在本次调用内一致，多次调用相互独立。两个应用实际采用同一能力时另核版本变化。

## 异常与恢复

改变当前行后触发另一行操作，交付实际触发行。关闭其中一页，另一页的选择、编辑及提示仍保持。维护方确认兼容版本，页面方逐实例重验绑定与反馈。已发操作由原范围核验。
