状态：draft

# 既有取证 03 · 结构化资源、审批与运维

既有专项执行和取证资料。现行承接工作包为 [W-03](../docs/architecture/appworks-project-planning/plan-tree/02-functional-data/02-02-data-definition.md#w-03)、[W-17](../docs/architecture/appworks-project-planning/plan-tree/07-capabilities/07-01-foundation-capabilities.md#w-17)、[W-18](../docs/architecture/appworks-project-planning/plan-tree/07-capabilities/07-02-extended-capabilities.md#w-18)、[W-19](../docs/architecture/appworks-project-planning/plan-tree/07-capabilities/07-03-operations-recovery.md#w-19)。

范围为现有工作包 05、06、07、08、09、10、16、18。以[说明书](../docs/architecture/appworks-functional-requirements.md)、[既有任务及取证索引](../docs/architecture/appworks-project-planning/legacy-acceptance-crosswalk.md)和[实施矩阵](data-space-retirement-ledger.md#工作包矩阵g2-本地范围已确认)为准。源码核对基线为主仓 `main` 的 `73a02ffe3`。本稿供说明书修订评审，产品实施、实服核验及写入分别沿台账工作令和原授权恢复。

## 修订与验收口径

- 说明书正文的 FR 写业务规则，DX 写正式身份、上游交付及独立消费者，AT 写正反样本和通过证据。[附录 A](../docs/architecture/appworks-functional-requirements.md#附录-a-现状与已知差距登记)保留源码、wire 登记、夹具、实服观察、尚缺合同及其责任方。既有实服证据只适用于原版本、原授权身份、执行域、对象和实际执行的动作。
- 保存链按实际 DataView owner、原动作与目标、分项回执、精确回读、独立消费者记录。明确拒绝、部分成功、已确认但回读失败和未知分别结算。已确认后回读失败只重读对应目标；未知只按原请求核验，当前值相同或列表缺行无法认定原提交终态。
- 本组最多两轮文档工作。第一轮只修订说明书列明的 FR、DX、AT、外部前置和附录行，第二轮合并检查编号、相对链接及边界措辞。两轮完成或发现需要评审决定即可停在文档出口，其他已核文案可独立交付。任何业务恢复须先取得原台账前置和专项授权，沿既有 AT 分支记录，分母保持原有 20 包与 AT 编号。

| 包 | FR | 交接与验收 | 差距与前置 |
| --- | --- | --- | --- |
| 05 | FR-05-01、FR-05-02、FR-05-03 | DX-07，AT-08，连 AT-06 资源交接 | G-08，F-1，按动作确认范围 |
| 06 | FR-06-01、FR-06-02 | DX-08，AT-08 | G-09 的字典分支，F-1，跨应用适用 E |
| 07 | FR-07-01、FR-07-02 | DX-08，AT-09 | G-09 的维度分支，F-1，跨应用适用 E |
| 08 | FR-08-01、FR-08-02 | DX-08，AT-09，正式建行连 10 的 AT-10 | G-09 的编码分支，F-1 |
| 09 | FR-09-01、FR-09-02 | DX-09，AT-10 | G-10，F-1 |
| 10 | FR-10-01、FR-10-02 | DX-09，AT-10，正式建行取 08 的领码先决 | F-1，沿台账第 10 行标记定义建行、持久引用与执行待证 |
| 16 | FR-16-01、FR-16-02、FR-16-03 | DX-15、DX-05，AT-14，监控读证据交 AT-16 | G-15、关联 G-07，F-2、C |
| 18 | FR-18-01、FR-18-02 | DX-16、DX-15、DX-05，AT-16，监控同对象承接 AT-14 | G-12 日志分支、关联 G-07，F-1、适用 C/F-2 |

## 文档出口与业务恢复

- [ ] 第一轮对 FR 表、DX 表、AT 表、外部责任和附录逐项落稿。编辑范围限上表。DX-07 在图、DX 行及矩阵同时指向 AT-06、AT-08，AT-08 保留 DX-07/DX-08，AT-09 保留 DX-08，AT-10 保留 DX-09，AT-14 保留 DX-05/DX-15，AT-16 保留 DX-05/DX-15/DX-16。
- [ ] 第二轮对照现行登记、源码与原证据，核 FR/DX/AT/G 双向引用及相对链接，评审通过标准逐条能定位同一人的正式执行域、原对象、回执、只读复核和下游。获准落稿后从主仓运行一次 `pnpm run verify:docs`，记录实际结果。评审交付附待决清单，逐项注明责任方及受影响分支。
- [ ] 业务恢复先核材料、适用发布版、当事人及授权。每个已排工作令首批只跑原合同覆盖的一个完整业务阶段，达到退出条件或发现缺正式键、条件回执或原终态即停，余项回到[台账独立验收](data-space-retirement-ledger.md#独立验收与外部依赖)。单次资料复核与一个已授权定向批次是恢复建议上限，后续沿台账另行排定。E4 以正式目标、独立重开和实际消费者齐全为准；较低等级保留实际得到的证据及未完成分支。
