# spark-reference-data

物理来源选择及复核、维度定义引用与有效期核验、字典定义与条目的查询、候选校验和分项保存。使用原数据空间，候选允许字段由宿主从原视图动态提供。维度归属和共享仍由原服务确定。

只从 `@spark-appworks/spark-reference-data` 导入。

## 使用和验证

[workspace](src/dictionary/workspace.ts) 与[宿主调用](../../src/views/features/data-platform/structured-config/data-dictionary/model/use-dictionary-workspace.ts)对应。页面只注入本次允许的候选字段。目录发现不授予数据权限。

[DictionaryConsumer](src/dictionary/consumer.ts) 为[导航配置](../../src/views/features/application/application-function-management/ui/blueprint-state/dev-state-workspace-runtime.ts)刷新本次命名选项，为 [Excel 字段映射](../../src/platform-adapters/resources/semi-structured/excel-import/mapping-references.ts)按定义键复核采用的输出。重新查询不改变字典维护页的选择。正式写入的并发检查仍由服务端负责。

[PhysicalSource](src/physical-source.ts) 供 [Excel 换表](../../src/platform-adapters/resources/semi-structured/excel-import/target-selection.ts)和[字段引用](../../src/platform-adapters/resources/semi-structured/excel-import/mapping-references.ts)共用。换表按原应用、数据库关系和登记键核完整列及物理类型。引用只比较所选输出，原表与视图沿用表优先及别名规则。两者通过原 DataTable 的独立查询视图读取目录，不加载目标业务记录，不占用选择器。目录重查与正式写入之间的版本条件由服务端保证。

[verifyDimensionReferences](src/dimension-reference.ts) 由[来源绑定编辑器](../../src/platform-adapters/resources/structured-config/dimension-source/binding-editor.ts)调用。选用目标或启用绑定时，先固定原候选结果，等模型及台账检查完成，再以原正式键在同表的独立视图核对编码、状态、版本和有效期。期间变化时保留草稿，使用“刷新目标维度”重读候选，核对后显式保存。相同编码不能替换原键。原提交待核时只查原次。

[DimensionValidity](src/dimension-validity.ts) 也供[模型约束](../../src/platform-adapters/resources/structured-config/dimension-source/model-rules.ts)和[规则来源锚点](../../src/views/features/data-platform/structured-config/dimension-definition/ui/dimension-rule-editor.vue)共用。正式读取只将 null 和空串解释为未限定，缺字段、非法日历日期和倒置区间都拒绝。新增草稿可不填边界。沿用原日期口径，两端包含在内，纯日期按 UTC 零点，无时区日期时间按浏览器本地时间，带偏移按指定时区。此处检查选择时点，服务端仍负责归属、历史适用版本和写入时的最终判定。

在根目录运行 `pnpm --filter @spark-appworks/spark-reference-data run test:run` 验证包内合同。
