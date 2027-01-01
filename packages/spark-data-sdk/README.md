# SPARK Data SDK

独立前端以 ESM 导入 `createDataSdk`，同时安装兼容的 `@spark-appworks/spark-data`。宿主提供 currentContext，目录的 projectId 为 null。切换身份、撤权、切换应用或刷新会话时递增 generation。实例只接受已解析模型，调用方在派发和接收前调用 assertCurrent，在 finally 中 release。检查失败会释放原实例。

当前入口只负责本地实例生命周期。执行域检查不授予数据权限。正式模型供应、在线读写及宿主试点分别验收。
