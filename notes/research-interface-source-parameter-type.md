状态：research（研读记录；不是已批准计划，是否现行以当前源码为准）

# 接口来源参数类型

第 14 包的逻辑视图设计通过 `LogicViewSourceViews.prepareStored` 按提供方键和接口名称恢复正式来源，再由 `LowcodeDataSpaceModelSourceReader` 从设计场景 `_Base_ParamList@sourceDetails` 按 `pid` 读取全部参数。维护场景用既有 `parzdtype`，设计场景详情视图的显式请求字段遗漏了它。同一正式样本的历史只读结果已记录在唯一台账。当前工作区复核仍存在该差异。

类型有值且可读时使用正式值，未返回类型时保留空值，脱敏值不能用于生成字段。设计入口、模型绑定、原键和 owner 均可复用。

全量实际装配测试证明第二道必要条件。现有来源夹具把 `parzdtype` 设为可查询字段，专题通过。正式装配链的元数据夹具未提供该输出，新增投影导致 `queryConfig.fields 不是当前正式输出字段: parzdtype`。这与已有设计场景的实服只读取证一致。仓内场景先维持既有投影，待服务侧成为正式输出后再连同实际装配测试复验。
