状态：draft

# 既有取证 01 · 公共运行合同

既有专项执行和取证资料。现行承接工作包为 [W-14](../docs/architecture/appworks-project-planning/plan-tree/06-runtime/06-01-page-runtime.md#w-14)、[W-15](../docs/architecture/appworks-project-planning/plan-tree/06-runtime/06-02-original-operation.md#w-15)、[W-19](../docs/architecture/appworks-project-planning/plan-tree/07-capabilities/07-03-operations-recovery.md#w-19)。

本计划把说明书第 2、3、6 节和第 7.3 节拆成跨专题共用的验收口径。输入为 v0.7.0、根规约、正式 API 和当前生产源码。交付物是下一版说明书的公共规则、保存状态表和证据记录要求。包级功能及实际验收状态由相应专题和唯一实施台账维护。 [既有任务及取证索引](../docs/architecture/appworks-project-planning/legacy-acceptance-crosswalk.md) · [说明书](../docs/architecture/appworks-functional-requirements.md) · [根规约](../AGENTS.md)

## 四、任务顺序、预算与退出

1. 核对 [通用需求](../docs/architecture/appworks-functional-requirements.md#3-跨域通用需求) 中六条公共规则、保存状态表与上述实现。产出可逐句落入第 3 节的修订清单，将已证事实与未决策略分别落入附录和第 8 节。
2. 核对 [运行质量](../docs/architecture/appworks-functional-requirements.md#6-接口与运行质量要求) 及第 7.3 节。每个专题可从用例返回所需证据与已取得证据，并能定位暂停的是哪个子项。将证据记录格式交总索引合并。
3. 文档出口跑 `pnpm run verify:docs` 和 `git diff --check`。行为证据需要复验时按既有验证顺序读取并执行下列测试，每种场景记录实际用例数、退出结果及覆盖边界。提交、正式操作和实现变更依根规约及对应工作令。

建议预算为一批公共文档修订与一次独立复核。出口须能从原视图状态推导每个恢复动作，G-01、G-02 仍待评审的部分明确记为未决。出现未经确认的服务语义或需改变正式权限/级联行为时，将影响和恢复条件交相应责任方，停止相关实施。

- [列规则与新增校验](../packages/spark-data/src/tests/crud/validation/query-save-validation.test.ts)
- [原回执和读回分离](../packages/spark-data/src/tests/crud/validation/query-save-receipt-identity.test.ts) · [宿主恢复](../tests/runtime/page/save-dataset-recovery.test.ts)。核两层合同需要跨层复验时，按上述包内与宿主两个完整路径依次传给 `pnpm run verify:cross-layer`，并记录各自实际执行数。
- AT-06 分开对照字段候选、无正式行键的普通查询首项开关四组合及查询级联的等待、首项触发和迟到响应。查询级联目标策略仍按 G-02 评审。 [字段值级联](../packages/spark-data/src/tests/dataset/field-cascade.test.ts) · [普通查询中的两个首项开关](../packages/spark-data/src/tests/data-view/data-view-primary-key.test.ts) · [查询级联与迟到结果](../packages/spark-data/src/tests/cascade-event-filter.test.ts)
