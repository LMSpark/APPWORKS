# spark-reference-data

字典定义与条目的查询、候选校验和分项保存。使用原数据空间，候选允许字段由宿主从原视图动态提供。维度归属和共享仍由原服务确定。

只从 `@spark-appworks/spark-reference-data` 导入。

## 使用和验证

[workspace](src/dictionary/workspace.ts) 与[宿主调用](../../src/views/features/data-platform/structured-config/data-dictionary/model/use-dictionary-workspace.ts)对应。页面只注入本次允许的候选字段。目录发现不授予数据权限。

[DictionaryConsumer](src/dictionary/consumer.ts) 为[导航配置](../../src/views/features/application/application-function-management/ui/blueprint-state/dev-state-workspace-runtime.ts)刷新本次命名选项，为 [Excel 字段映射](../../src/platform-adapters/resources/semi-structured/excel-import/dictionary-references.ts)按定义键复核采用的输出。重新查询不改变字典维护页的选择。正式写入的并发检查仍由服务端负责。

在根目录运行 `pnpm --filter @spark-appworks/spark-reference-data run test:run` 验证包内合同。
