状态：draft

# 计划 06 · SmartBid 接入与分阶段验收

本计划细化 FR-BID-01、FR-BID-02、FR-BID-03、FR-BID-04 及 AT-18、AT-19。投标应用、共享数据场景、业务项目和签收记录各自拥有正式身份。当前说明书记录宿主和 SPARK Data 的接入规则，业务阶段、目标数量及放行定义以 SmartBid 正式规格为准。 [归档总计划](archive/plans/plan-appworks-functional-requirements-optimization.md) · [首期任务书](../docs/smart-bid/phase-one-taskbook.md) · [正式分阶段验收](../docs/smart-bid/delivery/delivery-acceptance.md)

## 任务计划

- [06-01 四阶段放行与证据](06-01-plan-appworks-functional-requirements-optimization-phased-acceptance.md)
- [06-02 页面与命令交接](06-02-plan-appworks-functional-requirements-optimization-page-and-command-handoffs.md)

## 三、验收责任与计划出口

1. 产品交付负责人按正式规格复核 AT-18、AT-19 的范围，逐项列对应 FR/DX、适用业务阶段、独立通过和整例通过条件。依赖项从现有阶段和任务引用，保留原分母。
2. 数据空间、渠道及服务责任方逐项补 F 和 E 的现行材料。Page08→11、Page11–13、Page14、Page15、Page19 保持各自样本、原视图、原键、预期和恢复点。AI 注册只在正式证据到位后变更事实判定。
3. 文档出口运行 `pnpm run verify:docs`，从 AT-18、AT-19 反查 DX、G 和正式阶段。定向复验按 06-02 选择分发、Page08→11 交接或受控命令夹具。证据按实际入口和动作分别登记。[正式发布分发夹具](../tests/app/features/application/smart-bid/domain/operation/agent-module/smart-bid-page-call.test.ts) 实服材料由对应责任方确认后，先复核源与授权，再以获准样本执行原请求核验。

建议预算为一批专题文档修订与一次独立复核。退出要求是人工、共享、AI、外部渠道各有独立输入、回执、原键回读和下游证据要求，缺项定位到具体子项和责任方。正式四期另核故障恢复零重发、容量与租户隔离、退出后在途和迟回凭据交接。现有阻断无新增输入时保持受阻，复用原台账和正式规格。 [四期正式服务保障验收](../docs/smart-bid/delivery/delivery-acceptance.md#55-第四阶段--外部办理与服务保障)
