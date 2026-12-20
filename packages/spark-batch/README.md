# spark-batch

Excel 批量导入的版式、转换规则和 PDF 校验的原次恢复。保留原文件和原规则，恢复定位不能证明执行成功。上传和任务派发归原命令。

只从 `@spark-appworks/spark-batch` 导入。

## 使用和验证

[recovery-journal](src/pdf-inspect/recovery-journal.ts) 与[宿主调用](../../src/platform-adapters/resources/semi-structured/pdf-inspect/init-command.ts)对应。读取原请求定位，核验只接纳原任务结果。

在根目录运行 `pnpm --filter @spark-appworks/spark-batch run test:run` 验证包内合同。
