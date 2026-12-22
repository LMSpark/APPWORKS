# spark-report

报表目录、版本和模型绑定的保存与回读。只处理调用方提交的视图和原批次。缺少正式生成合同，不能用当前页代算或生成报告。

只从 `@spark-appworks/spark-report` 导入。

## 使用和验证

[report-save](src/report-save.ts) 与[宿主调用](../../src/views/features/integration/report/ui/report-version-dialog.vue)对应。已确认与回读失败分开处理。仍需正式生成和产物合同。

[版本范围](src/version-scope.ts)供删除、历史维护和模型绑定共用。单份报表依赖按报表键限定的常驻过滤，总目录不允许额外筛选。两者都须读全。

[整份删除回读](src/report-deletion.ts)在删除前固定报表头和版本目录的查询来源及正式键。原提交确认且两表刷新后以 `refreshed` 核完整版本目录和原报表键。刷新失败或仍可见时保留原次，`retry` 只读，不再次删除。当前授权下不可见不能证明物理清除。

[出件来源](src/output-source.ts)由[报表目录](../../src/views/features/integration/report/ui/report-management-page.vue)调用。原报表键依次核对目录、唯一启用版本和绑定模型，不能推导出件许可。现有单笔出件接口需要业务行键、报表键及获准的存储位置，返回路径和文件名不足以定位某次交付的不可变版本。

在根目录运行 `pnpm --filter @spark-appworks/spark-report run test:run` 验证包内合同。
