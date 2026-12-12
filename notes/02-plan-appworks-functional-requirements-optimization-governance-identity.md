状态：draft

# 既有取证 02 · 治理与正式身份

既有专项执行和取证资料。现行承接工作包为 [W-10](../docs/architecture/appworks-project-planning/plan-tree/05-use-scope/05-01-enterprise-entry.md#w-10)、[W-11](../docs/architecture/appworks-project-planning/plan-tree/05-use-scope/05-02-management-app.md#w-11)、[W-12](../docs/architecture/appworks-project-planning/plan-tree/05-use-scope/05-03-use-bindings.md#w-12)、[W-13](../docs/architecture/appworks-project-planning/plan-tree/05-use-scope/05-04-enterprise-configuration.md#w-13)、[W-08](../docs/architecture/appworks-project-planning/plan-tree/04-definition-delivery/04-01-application-release.md#w-08)。

2026-12-11。覆盖 v0.7.0 的 01、02、03、17、19 包。以 [需求说明书](../docs/architecture/appworks-functional-requirements.md)、[既有任务及取证索引](../docs/architecture/appworks-project-planning/legacy-acceptance-crosswalk.md)、[根规约](../AGENTS.md) 和 [唯一实施台账](data-space-retirement-ledger.md#appworks-formal-acceptance-resume) 为依据。说明书核对基线为 `194c282f`，本子计划在主仓 `main` 的 `73a02ffe` 对照当前登记与源码。本文供评审文档改句、验收步骤和恢复输入，实施排期、服务签收和正式证据仍由台账管理。

## 顺序、范围与文档出口

| 顺序 | 本轮待评审事项 | 拟改说明书位置与验收出口 |
| --- | --- | --- |
| 1 | 会话、目录及双入口企业配置 | 01、03 的 FR、DX-01、AT-01/03、G-03/22。审核目标企业和会话企业逐入口列明，注册、受理、开通、登录落点各有通过条件。 |
| 2 | 平台委派、内部管理、直授与跨企业申请 | 03、19 的 FR、DX-02/03、AT-02/03/04/07、G-04/05/13。沿申请、我的申请和审核各自的正式模型，独立列候选接续和单次申请的证据缺口。 |
| 3 | 应用、蓝图、需求与文档 | 02 的 FR、DX-04/18、AT-05、G-06/17。应用主记录、从属关系、节点、项目附件和文档任务各有原键、权责和失败恢复。 |
| 4 | 人员主数据、引用与跨应用消费 | 17 的 FR、DX-05 及 DX-02/03/08 接续、AT-05/07/08/09/13/14/15/16/19、G-07。写入引用和只读反查各有业务终点，报表与流程监控明确对应的查询来源。 |
| 5 | 合并对账 | 与系列其他子计划复核 FR/DX/AT/G、§7.2 外部前置及 Mermaid/矩阵。链接和锚点均可解析，业务验收项和外部责任能从原键反查。 |

预算为一次文档修订批和一次合并校阅批。等候正式输入的条目可以形成正文要求、附录差距和可执行验收步骤。产品写入、部署、测试和实服验收须走各自获准工作令。发现新的范围、身份、服务路径或归属决定时，登记证据和阻塞的验收子项，结束依赖该决定的写入，独立条目按本批预算推进。依赖已登记且无新输入时沿用台账恢复条件。

## 5. 合并核验与交付

- [ ] 将 FR、DX、AT、G 分别回写到建议变更的位置。FR-03-02 两入口写入能力、G-04 候选与单次请求缺口、FR-17-02 只读消费三项逐句核登记与源码；G-17 同时核 DOCX 和原任务两个断点。
- [ ] 总计划统一核对 DX-01/02/03/04/05/18 的图边及 AT 矩阵，保留 DX-06/08 与报表、审批和监控的接续。AT-15 沿 DX-03 核消费应用自身域的实际查询及撤销后的已开实例和新实例，沿 DX-05 核正式人员键和原业务引用，并由总计划按矩阵同步相关引用。AT-19 沿 SmartBid 专项 DX-BID-04 与 DX-03 验收，保留独立分母。
- [ ] 文档对照实际登记、引用路径和 Markdown 锚点，后续获准合稿时按总计划完成文档门禁并登记实际结果。源码、历史 E1、获准实服只读 E2、获准写入 E3、端到端消费 E4 按说明书 §7.3 逐项记录。在此轮静态研读范围内仅引用台账已有记录，实服证据仍待相应责任方及样本。
- [ ] 业务验收记录以脱敏组合标识保存人、租户/应用执行域、正式查询、原对象、原请求或批次、派发数、分项回执、精确回读和独立消费者。退出时列已满足的文档条目、外部缺口的责任方及首个恢复动作，待验业务留在唯一实施台账。
