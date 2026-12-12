# 02-02 · W-03 逻辑模型及数据空间 <a id="w-03"></a>

所属阶段见[I-02 功能与数据策划](02-functional-data.md)。本项的需求、验收与能力包归口见[总索引](../00-appworks-plan.md#owner-w-03)。

## 主责

数据负责人。

## 前置

[W-02](02-01-requirements.md#w-02)。已有正式定义的读取依 C-07、C-09，获准保存和核验原次另取 C-10。

## 交付物和接收方

逻辑模型、字段、视图、关系与绑定要求先交 [W-04](02-03-service-contracts.md#w-04)、[W-05](../03-application-design/03-01-blueprint-nodes.md#w-05)、[W-06](../03-application-design/03-02-page-design.md#w-06)。正式定义身份、版本和已核保存／回读依据交 [W-08](../04-definition-delivery/04-01-application-release.md#w-08)、[W-09](../04-definition-delivery/04-02-page-release.md#w-09)、[W-12](../05-use-scope/05-03-use-bindings.md#w-12)、[W-14](../06-runtime/06-01-page-runtime.md#w-14)。旧新数据的兼容依据交 [W-08](../04-definition-delivery/04-01-application-release.md#w-08)，迁移适用时交 [W-15](../06-runtime/06-02-original-operation.md#w-15)。

## 退出与受阻处理

核正式来源和新调用采用的模型及命名视图。候选来源缺正式身份时继续设计，依赖它的正式验证待验。
