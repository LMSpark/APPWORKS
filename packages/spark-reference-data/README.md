# spark-reference-data

字典定义与条目的查询、候选校验和分项保存。使用原数据空间，候选允许字段由宿主从原视图动态提供。维度归属和共享仍由原服务确定。

只从 `@spark-appworks/spark-reference-data` 导入。

## 使用和验证

[workspace](src/dictionary/workspace.ts) 与[宿主调用](../../src/views/features/data-platform/structured-config/data-dictionary/model/use-dictionary-workspace.ts)对应。页面只注入本次允许的候选字段。目录发现不授予数据权限。

在根目录运行 `pnpm --filter @spark-appworks/spark-reference-data run test:run` 验证包内合同。
