# 04 页面

[00 多企业在线应用开发与运维](00-appworks-plan.md) · [策划 §6.2](../../docs/architecture/appworks-project-planning/appworks-platform-functional-requirements.md#62-功能清单)

## 目标与边界

一个页面定义可被多次打开，每次调用组织多个标准组件实例。页面拥有布局、绑定、事件、动作与返回约定。蓝图节点或获准发起页交参数和正式引用。调用方核入口与版本，数据空间按本次范围供给命名视图，页面按声明接收。

## 责任与前置

**页面交付负责人** 牵头。取得节点或发起页的正式引用、输入输出、适用版本及各场景的视图声明。

## 工作内容

| 直属节点 | 交付结果 |
| --- | --- |
| [04-01 页面设计、预览与发布](04-01-design.md) | 配置登记页、查询页和 Vue 分派页都有正式来源及独立交付证明。 |
| [04-02 页面输入与视图绑定](04-02-bindings.md) | 每次打开只消费该入口的参数、本次命名视图和字段权限。 |
| [04-03 页面动作、回传与退出](04-03-actions.md) | 动作作用于正确对象，页面退出后原提交仍可核验。 |

## 交付与接收

向标准组件交当前实例的属性、视图和动作状态，向发起方交允许返回的结果与正式引用。

共同复核 [05-02 展示、输入、选择与反馈](05-02-interaction.md)、[03-05 应用交付与工单联验](03-05-release.md)、[01-04 运行保障与故障恢复](01-04-operations.md)。

实现分工见[03-04-05 数据空间包](03-04-05-data-space.md)、[03-03-03 应用模型与调用包](03-03-03-application-model.md)、[04-01-03 页面交付包](04-01-03-page-delivery.md)。

## 验收标准

2026-12-14 第 392 批（本地合并验证）。[页面创建接续](../../src/views/features/application/application-function-management/ui/blueprint-state/dev-state-blueprint-load-save.ts#L173)先核验原创建操作，不混入普通编辑。[Excel 排序规则](../../src/views/features/data-platform/semi-structured/excel-import/ui/design-tool/rule.json#L121)声明数组项模式，运行时仍可按原文切换。[流程详情夹具](../../tests/runtime/page/structured-config/workflow/flow-run-detail/bus-flow-detail-page-mount.test.ts#L66)从正式场景取查询列和计算列，保留稀疏行。根 16143 项、包 2939 项及工程门禁、构建均通过。双企业实服交付待验。

同页双节点、同节点双企业、列表到分派三条路径分别核参数、显示、原目标和独立查询。

## 异常与恢复

工单列表尚在等查询时切换节点，旧响应不得填入新列表。已提交的分派仍须在原来源核验。由入口、页面或数据责任方修复相应条件。重新发起调用，不沿用旧实例的权限。
