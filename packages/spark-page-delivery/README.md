# spark-page-delivery

页面工具发布清单、快照核对与原次恢复。保留原浏览器发布范围与互斥。发布清单不能替代正式授权，适配器仍负责原视图装配。

只从 `@spark-appworks/spark-page-delivery` 导入。

## 使用和验证

[page-tool-publication](src/page-tool-publication.ts) 与[宿主调用](../../src/views/features/application/application-function-management/ui/page-design/use-page-design.ts)对应。保留工具来源和调用证明，整组一致才允许装载。

在根目录运行 `pnpm --filter @spark-appworks/spark-page-delivery run test:run` 验证包内合同。
