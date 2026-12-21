# spark-files

供 Excel 模板、PDF 或压缩包、富文本图片的原命令和设计文件目录使用。仅从 `@spark-appworks/spark-files` 导入，包内没有请求、凭据和持久化状态。

## 单文件上传

在 DataView 命令准备阶段捕获一次 `FileUploadAttempt`，传入原生 File、业务说明、执行域检查、派发和原字节核对回调。派发回调还须在实际发送前核本次写入条件。明确未生效可抛普通错误，可能已写入须标记 `fileResourceMutationMayHaveApplied: true` 或抛 `FileUploadUnconfirmed`。

首次保存调用 `submit()`。回读中断时 `verify()` 只使用原对象和原回执。回执完全丢失时不能推断路径。执行域失效时不能把旧结果写入新实例。核验后消费 `confirmed` 仍须核对原视图和业务关联。取消未派发意图或完成交接后，由命令释放该实例。

## 只读版本

`formatFileSnapshotName` 组合原名与版本。对一个目录的已解码结果用 `fileSnapshotVersions` 精确匹配，保留版本零和时间，拒绝损失精度或重复的版本。工具预览用 `parseFileSnapshotVersion` 接收非负安全整数或它的原样十进制文本。空白、补零或指数写法返回 null。

已限定单个原文件的版本列表用 `fileSnapshotHistory` 核对每一项。错名或重复即报错，`has` 只认原编号，`nextVersion()` 从 1 起按最大编号递增，编号耗尽仍可读旧版。分配结果不预留编号。正式发布证明、传输及原文回读仍由调用方处理。

在仓库根运行 `pnpm --filter @spark-appworks/spark-files run test:run` 可独立验证。
