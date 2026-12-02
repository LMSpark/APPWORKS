状态：blocked

# 恢复接口来源参数类型

全量隔离验证证实，仅补投影会因 `parzdtype` 未列入设计场景正式输出而阻断元数据场景装配。该候选已撤回。由设计场景服务责任方确认 `_Base_ParamList` 中此字段的正式输出定义及当前登录人读取权限，按原模型身份回读后恢复本计划。区分字段未发布和某次查询不可读，再按同一接口及原参数键重开来源，核对实际发布与下游消费。

按已批准的完整阶段和本轮隔离范围实施。读取已登记的同一接口和参数，逻辑视图编辑和输出发布准备应取得正式入参类型。

- `config/pages/data-platform/data-space-design/pagedata.json` 只补 `_Base_ParamList@sourceDetails` 的正式类型字段。原绑定、查询范围、权限与写入入口保持现有合同。
- `tests/runtime/auth-nav/data-space/model-source/lowcode-data-space-model-source-reader.test.ts` 使用实际场景声明、真实来源恢复与 DataView。隔离响应按查询字段投影，验证提供方和接口条件、参数归属、真实类型以及未发布、脱敏两种结果。
- 改前根类型、回归先红后绿、消费者专题、根 `verify` 和全量 `test:run`。隔离构建核配置进入生产产物。更新唯一实施台账和 AI 度量，分开记录正式部署缺证。
