# spark-numbering

业务编号的规则分段、初始化日期和顺序区间。只解释已核定的分段和原视图。预览不领号，初始化和正式分配由原命令提交。

只从 `@spark-appworks/spark-numbering` 导入。

## 分段规则

同一设计的新增、保存、示例及初始化共用 [段号与类型解析](src/node-type.ts)。段号按有效数字查重，字典按场景的 `nodeTypeValue` 数值投影匹配。字典未读全或同值多行时不可据此编译规则。设计可使用本次已读全范围内的草稿，初始化只读已保存的完整规则。当前初始化命令没有选择目标分段的输入，遇到多个顺序号串时停止，不代选第一项。

[初始化组合](src/initialization-combinations.ts)按已保存的循环列顺序拼接前缀。首次查询和保存后回读都要核对整批组合，区间、待用值、循环列或正式键缺项时整批停止。[正式记录核对](src/initialization-records.ts)按原键及同规则、同节点或旧版空节点的前缀查询。显式空键仅表示待新增，必须先读全并排除已占用前缀，再核原查询新增许可。不按前缀改挂旧记录。保存已执行而组合不完整时，只复核原提交。

## 使用和验证

[code-sequence-range](src/code-sequence-range.ts) 与[宿主调用](../../src/platform-adapters/resources/structured-config/data-code/initialization-resource.ts)对应。预览不占号，正式领号委托原命令，超时不能重领。

在根目录运行 `pnpm --filter @spark-appworks/spark-numbering run test:run` 验证包内合同。
