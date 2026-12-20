# spark-numbering

业务编号的规则分段、初始化日期和顺序区间。只解释已核定的分段和原视图。预览不领号，初始化和正式分配由原命令提交。

只从 `@spark-appworks/spark-numbering` 导入。

## 使用和验证

[code-sequence-range](src/code-sequence-range.ts) 与[宿主调用](../../src/platform-adapters/resources/structured-config/data-code/initialization-resource.ts)对应。预览不占号，正式领号委托原命令，超时不能重领。

在根目录运行 `pnpm --filter @spark-appworks/spark-numbering run test:run` 验证包内合同。
