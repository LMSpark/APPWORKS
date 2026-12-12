状态：draft

# 既有取证 05 · 数据空间与页面交付

既有专项执行和取证资料。现行承接工作包为 [W-03](../docs/architecture/appworks-project-planning/plan-tree/02-functional-data/02-02-data-definition.md#w-03)、[W-09](../docs/architecture/appworks-project-planning/plan-tree/04-definition-delivery/04-02-page-release.md#w-09)、[W-14](../docs/architecture/appworks-project-planning/plan-tree/06-runtime/06-01-page-runtime.md#w-14)、[W-15](../docs/architecture/appworks-project-planning/plan-tree/06-runtime/06-02-original-operation.md#w-15)。

本计划细化第 04、20 包。依次核一次设计调用、工作定义和 Plan、发布候选、当前节点指针和新实例消费。公共权限及恢复规则由系列计划一提供，物理资源按第 05 包交接，蓝图文档作为第 02 包交给工作台和 Agent 的独立数据链。 [既有任务及取证索引](../docs/architecture/appworks-project-planning/legacy-acceptance-crosswalk.md) · [页面配置合同](../docs/architecture/SPARK_PAGE_CONFIG_ARCHITECTURE.md) · [数据链合同](../docs/architecture/DATAFLOW_ARCHITECTURE.md)

## 四、任务顺序、预算与退出

1. 先按 FR-04-01、FR-04-02、FR-04-03 修订第 04 包与 DX-06 的设计部分，再按原生页和三种发布清单来源核 FR-20-01、FR-20-02、FR-20-03。图和 AT-06、AT-17 均使用同一候选、指针及新实例出口。
2. 按 FR-20-04 核 Definition 与工作文件两类链。DX-17 向 SmartBid 只交宿主约束和证据格式，具体命令及放行回归归投标专题。同步核 NFR-03 及阶段 A/F 的适用用例。由 02-01 交接 G-20 已核的部署、原应用和入口，本分支复核配置页的生效指针及冷装配。 [原应用和入口](02-01-plan-appworks-functional-requirements-optimization-enterprise-entry.md#3-a-的菜单首页直链对账)
3. 文档出口运行 `pnpm run verify:docs` 并核跨文件引用。批准后有必要补充工程证据时使用下面的实际用例，每一项都标注隔离夹具或正式样本。正式发布、归档及业务写入须依已批准的外部授权和工作令。

建议预算为一批空间设计与一批发布/Agent 文档核验，各自独立复核。出口须能按一个正式项目和节点定位原设计、工作 Plan、固定候选、当前指针、获准新实例和实际消费者。缺版本、服务端条件或真实样本的记录停在对应行。

### 待排定的本地修订范围

| 原工作包与条件 | 可改范围及可检验出口 | 预算 |
| --- | --- | --- |
| 第 04、20 包，DX-06、AT-06、AT-17，待排工作令 | 共用 Plan 生成预检和页面新发布的正式工作来源对账。阻断丢值函数、查询图、父结果、来源入参及具名字段的候选。主附原文任一缺失时在首写前停止。合法原生定义、兼容 Plan、已确认原回执及旧发布仍按各自入口验证。回归记录原元数据回执、工作文件、编号快照、manifest 和正式指针各自产生的次数及结果。 | 建议一批，跨空间生成和正式发布成组验收。 |
| 第 04、20 包，空值级联的等价表达，待排工作令 | 使用现有 Plan v1、v2 的空值表达核可省略等值标量，严格确认正式字段及操作符。新候选同时核已有 Plan 的同源等价，保留另一个父条件、常驻范围和选中键。需要改格式的查询触发或其他行为另按实际读端、使用者和获准范围确认。 | 建议在公共保真检查稳定后排一批。 |

这里登记拟排范围，实施状态及任何服务授权沿唯一实施台账。说明书要求的正式部署、写入条件、当前权限和原指针消费仍按 F-1 取证。

- [本次运行实例](../packages/spark-project-model/src/tests/page-runtime.test.ts) · [发布读取与冷开装配夹具](../tests/runtime/page-delivery/publication/lowcode-page-publication.test.ts)
- [快照派发与故障](../tests/runtime/page-delivery/publication/publication-snapshot-dispatch.test.ts) · [清单与发布指针原调用恢复](../tests/app/services/project/page-tool-publication.test.ts)
- [AI 页面交付消费者](../tests/app/services/page-design-inline-delivery.test.ts) · [Definition 首发命令与原字节回读](../tests/runtime/agent-workflow/agent-workflow-publication.test.ts) · [Definition 文件 DataView 更新](../tests/runtime/agent-workflow/agent-workflow-file-resource.test.ts)
