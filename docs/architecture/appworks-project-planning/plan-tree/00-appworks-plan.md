# AppWorks 新方案计划树

**00 总索引。** 这是现行计划的唯一根入口。文件名前缀 `01` 至 `08` 对应阶段，`01-01` 这类前缀表示所属阶段下的工作包。I／W 是稳定的业务追踪编号，先后依赖以工作包实际交接为准。

目标、范围与变更见[项目治理总案](../project-governance-plan.md)，验收按[阶段及验收卡](../delivery-plan.md)办理。包项目的现行源码入口见[实施落点](../../code-map/README.md#策划包项目的实施落点)。既有工作令和证据按[承接索引](../legacy-acceptance-crosswalk.md)进入对应工作包。

## 1. 阶段索引

| 阶段 | 阶段文件 | 工作包 |
| --- | --- | --- |
| I-01 | [01 目标与对象](01-scope/01-scope.md) | [W-01](01-scope/01-01-scope-baseline.md#w-01) |
| I-02 | [02 功能与数据策划](02-functional-data/02-functional-data.md) | [W-02](02-functional-data/02-01-requirements.md#w-02)、[W-03](02-functional-data/02-02-data-definition.md#w-03)、[W-04](02-functional-data/02-03-service-contracts.md#w-04) |
| I-03 | [03 应用及页面建设](03-application-design/03-application-design.md) | [W-05](03-application-design/03-01-blueprint-nodes.md#w-05)、[W-06](03-application-design/03-02-page-design.md#w-06)、[W-07](03-application-design/03-03-ai-adoption.md#w-07) |
| I-04 | [04 应用定义交付](04-definition-delivery/04-definition-delivery.md) | [W-08](04-definition-delivery/04-01-application-release.md#w-08)、[W-09](04-definition-delivery/04-02-page-release.md#w-09) |
| I-05 | [05 使用范围启用](05-use-scope/05-use-scope.md) | [W-10](05-use-scope/05-01-enterprise-entry.md#w-10)、[W-11](05-use-scope/05-02-management-app.md#w-11)、[W-12](05-use-scope/05-03-use-bindings.md#w-12)、[W-13](05-use-scope/05-04-enterprise-configuration.md#w-13) |
| I-06 | [06 本次调用与业务闭环](06-runtime/06-runtime.md) | [W-14](06-runtime/06-01-page-runtime.md#w-14)、[W-15](06-runtime/06-02-original-operation.md#w-15)、[W-16](06-runtime/06-03-work-order-acceptance.md#w-16) |
| I-07 | [07 可组合能力与运维](07-capabilities/07-capabilities.md) | [W-17](07-capabilities/07-01-foundation-capabilities.md#w-17)、[W-18](07-capabilities/07-02-extended-capabilities.md#w-18)、[W-19](07-capabilities/07-03-operations-recovery.md#w-19)、[W-20](07-capabilities/07-04-shared-capability.md#w-20) |
| I-08 | [08 方案回归与交接](08-regression/08-regression.md) | [W-21](08-regression/08-01-plan-verification.md#w-21)、[W-22](08-regression/08-02-delivery-evidence.md#w-22) |

## 2. 分步交接

同一工作包可以先交身份、候选或准备件，再接收下游结果。前置按产物检查，完整验收证据在分项完成后回交。

| 业务门槛 | 先交产物 | 何时取得下一步的结果 |
| --- | --- | --- |
| 数据定义 | W-03 的逻辑模型和正式需求交 W-04 确认合同。已有正式定义时按原来源和适用版本读取。 | W-03 吸收已适用 C-07／C-09／C-10 后，获准保存的定义还须核原次与回读。W-14 独立新开核实际采用，回交 A-09。 |
| 身份、采纳及正式定义 | W-08 先基于已确认的目标和 C-07 取得应用身份。W-07 可与之并行准备并审查候选。 | W-07 在正式采纳时核已确认目标，交 W-08／W-09 发布。固定引用所选能力时，发布先核 W-17／W-18 的可消费合同和版本。实际使用及异常再回交验收归口。 |
| 会话、关系及实际入口 | W-10 的正式会话、目录先交 W-12／W-13。W-12 可按正式应用身份及允许范围处理发现、申请和审核。 | W-12 正式启用核 W-08／W-09 发布版本及资源兼容。W-10 再用正式蓝图、适用页面和启用范围核本人应用入口，应用入口的配置按 W-13 的来源和生效条件读取。 |
| 数据迁移及启用 | W-03 核旧新数据语义，W-08 定影响和处置范围。必需迁移由 W-15 从原已获准范围或正式维护入口办理。 | W-12 先取受影响范围的迁移原次和独立回读，再启用新范围。W-14 独立核实际采用及历史对象，证据回 W-08 核 A-07。 |
| 运行、原次与实际采用 | W-17／W-18 将所需能力的正式条件交 W-14／W-15。W-14 提供实际调用与获准目标，适用操作由 W-15 核原次。 | W-14／W-15 将实际运行结果回交业务卡归口和运维。只有取得适用的原次、独立回读及消费才可结算相应分项。 |

## 3. 唯一归口与协作引用

需求主责跟踪原业务目标，验收归口组织按分项取证，项目包主责负责对外交付合同。三者可以由不同工作包承担。表中空白含义用“—”标明。详细参与项目及验收卡映射继续以[需求追踪矩阵](../requirements-traceability.md)、[验收卡](../delivery-plan.md#5-端到端验收矩阵)和[包项目职责](../platform-capability-projects.md#3-各包项目的职责输入输出和依赖)为准。引用方可以使用同一证据，按实际行为及分项核其适用性。

| 工作包 | 需求唯一主责 | 验收取证唯一归口 | 建设包唯一交付归口 |
| --- | --- | --- | --- |
| [W-01](01-scope/01-01-scope-baseline.md#w-01) <a id="owner-w-01"></a> | — | — | — |
| [W-02](02-functional-data/02-01-requirements.md#w-02) <a id="owner-w-02"></a> | T-10 | — | — |
| [W-03](02-functional-data/02-02-data-definition.md#w-03) <a id="owner-w-03"></a> | T-13 | — | P01、P02、P03 |
| [W-04](02-functional-data/02-03-service-contracts.md#w-04) <a id="owner-w-04"></a> | — | — | P09 |
| [W-05](03-application-design/03-01-blueprint-nodes.md#w-05) <a id="owner-w-05"></a> | T-14 | — | P04 |
| [W-06](03-application-design/03-02-page-design.md#w-06) <a id="owner-w-06"></a> | T-18 | — | P05、P06 |
| [W-07](03-application-design/03-03-ai-adoption.md#w-07) <a id="owner-w-07"></a> | T-11、T-12 | A-08 | P08、P11 |
| [W-08](04-definition-delivery/04-01-application-release.md#w-08) <a id="owner-w-08"></a> | T-08、T-09、T-15 | A-07 | — |
| [W-09](04-definition-delivery/04-02-page-release.md#w-09) <a id="owner-w-09"></a> | T-16、T-17 | — | — |
| [W-10](05-use-scope/05-01-enterprise-entry.md#w-10) <a id="owner-w-10"></a> | T-01、T-02 | A-01 | P07、P10、platform-host |
| [W-11](05-use-scope/05-02-management-app.md#w-11) <a id="owner-w-11"></a> | T-03 | A-02 | — |
| [W-12](05-use-scope/05-03-use-bindings.md#w-12) <a id="owner-w-12"></a> | T-06、T-07 | A-05、A-06 | — |
| [W-13](05-use-scope/05-04-enterprise-configuration.md#w-13) <a id="owner-w-13"></a> | T-04、T-05 | A-03、A-04 | — |
| [W-14](06-runtime/06-01-page-runtime.md#w-14) <a id="owner-w-14"></a> | T-19、T-20、T-21、T-22 | A-09、A-10 | — |
| [W-15](06-runtime/06-02-original-operation.md#w-15) <a id="owner-w-15"></a> | T-23 | A-12 | — |
| [W-16](06-runtime/06-03-work-order-acceptance.md#w-16) <a id="owner-w-16"></a> | T-32、T-33 | A-16、A-17 | — |
| [W-17](07-capabilities/07-01-foundation-capabilities.md#w-17) <a id="owner-w-17"></a> | T-24、T-25、T-26 | A-13 | P12、P13、P14 |
| [W-18](07-capabilities/07-02-extended-capabilities.md#w-18) <a id="owner-w-18"></a> | T-27、T-28、T-29、T-30 | A-14 | P15、P16、P17、P18、P19 |
| [W-19](07-capabilities/07-03-operations-recovery.md#w-19) <a id="owner-w-19"></a> | T-31 | A-15 | — |
| [W-20](07-capabilities/07-04-shared-capability.md#w-20) <a id="owner-w-20"></a> | — | A-11 | — |
| [W-21](08-regression/08-01-plan-verification.md#w-21) <a id="owner-w-21"></a> | — | — | — |
| [W-22](08-regression/08-02-delivery-evidence.md#w-22) <a id="owner-w-22"></a> | — | — | — |

交付归口说明工作包之间的组织关系，直接包依赖仍按包项目策划。P03 的基础绑定可使用已核正式引用，P12 提供按需的来源目录。P08 形成候选，人员决定采纳，P04、P06、P03 按原对象分项办理。宿主组合项目装配适用能力，P10 注入正式执行，P03 承接业务读写，页面和组件按调用消费本次状态。

W-16 使用同一工单应用定义分别核 A-16 和 A-17。A-16 由具备各环节资格的人员完成 AI 候选、人工采纳、两种页面交付、正式工单登记及分派，并按原键回读及验证下游。A-17 单设企业 A 只读、企业 B 可分派的对照。两企业进入同一节点读取各自工单资源。A 直接触发分派时不发业务请求，B 只提交实际分派字段并核原次结果和独立回读，A 独立重开核其同键工单状态。W-20 的 A-11 另核两个不同应用对同一公共能力的实际消费。

## 4. 工作令与状态交接

| 阶段 | 记录和判断 |
| --- | --- |
| 策划可复核 | 工作包与计划基线、对应需求和验收卡、主责角色、交付物、前置信息及消费者均明确。记录计划版本和已发现问题。 |
| 准备执行 | 正式来源、样本／环境、人员、服务合同和授权条件确认后，按现行仓规对应实施台账工作包及工作令。计划编号用于追踪，不在本树创建正式实施台账条目。 |
| 分项验收 | 按原次操作、原对象和实际运行范围记录正式证据。技术验证、接口回执、独立回读及下游使用分别保留。整卡结果按实际覆盖的分项判断。 |
| 受阻与接续 | 记录具体阻塞操作、缺少的正式依据、责任方、可继续的独立工作及退出条件。重新取得前置后按同一子项和证据规则复验。 |
| 完成复核 | 回到 W-21 或 W-22 核对基线、受影响依赖、反例和已获证范围。当前树项属于计划；将来执行状态和实际结果按正式工作令及实施台账记载。 |
