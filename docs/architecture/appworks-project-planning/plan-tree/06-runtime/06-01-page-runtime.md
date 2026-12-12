# 06-01 · W-14 页面调用、视图和动作 <a id="w-14"></a>

所属阶段见[I-06 本次调用与业务闭环](06-runtime.md)。本项的需求、验收与能力包归口见[总索引](../00-appworks-plan.md#owner-w-14)。

## 主责

页面运行负责人。

## 前置

[W-10](../05-use-scope/05-01-enterprise-entry.md#w-10) 的适用入口及各自的正式页面来源和版本。适用配置取 [W-13](../05-use-scope/05-04-enterprise-configuration.md#w-13)，管理应用另取 [W-11](../05-use-scope/05-02-management-app.md#w-11)。应用执行域核 [W-08](../04-definition-delivery/04-01-application-release.md#w-08)／[W-09](../04-definition-delivery/04-02-page-release.md#w-09) 正式定义及 [W-12](../05-use-scope/05-03-use-bindings.md#w-12) 生效范围，无独立节点时核原入口与正式页引用。涉及数据时才核 [W-03](../02-functional-data/02-02-data-definition.md#w-03) 及 C-07～C-09 的适用条件。

## 交付物和接收方

核实际调用、配置采用、正式视图、动作目标和结果输出，交 [W-15](06-02-original-operation.md#w-15)、[W-16](06-03-work-order-acceptance.md#w-16)。配置及人员消费回 [W-13](../05-use-scope/05-04-enterprise-configuration.md#w-13)，管理证据回 [W-11](../05-use-scope/05-02-management-app.md#w-11)，实际版本回 [W-08](../04-definition-delivery/04-01-application-release.md#w-08)。可复用消费交 [W-20](../07-capabilities/07-04-shared-capability.md#w-20)，异常及释放记录交 [W-19](../07-capabilities/07-03-operations-recovery.md#w-19)。

## 退出与受阻处理

A-09／A-10 核 P07 入口、P04 调用及释放、P03 装配、P06／P05 消费及 P06 按原通道输出。无返回通道时，需查业务结果的调用方独立读取。
