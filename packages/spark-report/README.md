# spark-report

报表目录、版本和模型绑定的保存与回读。只处理调用方提交的视图和原批次。缺少正式生成合同，不能用当前页代算或生成报告。

只从 `@spark-appworks/spark-report` 导入。

## 使用和验证

[report-save](src/report-save.ts) 与[宿主调用](../../src/views/features/integration/report/ui/report-version-dialog.vue)对应。已确认与回读失败分开处理。仍需正式生成和产物合同。

在根目录运行 `pnpm --filter @spark-appworks/spark-report run test:run` 验证包内合同。
