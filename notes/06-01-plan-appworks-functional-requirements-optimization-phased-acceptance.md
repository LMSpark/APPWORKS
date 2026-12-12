状态：draft

# 既有取证 06-01 · 四阶段放行与证据

既有专项执行和取证资料。现行承接工作包为 [W-14](../docs/architecture/appworks-project-planning/plan-tree/06-runtime/06-01-page-runtime.md#w-14)、[W-15](../docs/architecture/appworks-project-planning/plan-tree/06-runtime/06-02-original-operation.md#w-15)、[W-18](../docs/architecture/appworks-project-planning/plan-tree/07-capabilities/07-02-extended-capabilities.md#w-18)。

依据原工作包职责、当前源码与正式证据推进，对应工作包、用例和前置以父计划为索引。 [专题取证说明](06-plan-appworks-functional-requirements-optimization-smartbid.md) · [既有任务及取证索引](../docs/architecture/appworks-project-planning/legacy-acceptance-crosswalk.md) · [需求说明书](../docs/architecture/appworks-functional-requirements.md)

## 一、阶段、用例及证据

| 阶段 | 说明书追踪 | 应签收的输出与独立验收 | 相应停止点 |
| --- | --- | --- | --- |
| 首期人工业务闭环 | FR-BID-01、DX-BID-01、DX-BID-02、AT-18 | 同一标段及轮次，按首期人工六步及适用任务验证用途、冻结基线、个人草稿、批准修订、模板、两册实件和审定后的递交。接收人按原交接、原编制任务及签收、冻结基线、原草稿键与原制件登记重开。首次候选与当前分册分别核实际依据，正式采用须有原次回执和新头回读。 [首稿与采用](06-02-plan-appworks-functional-requirements-optimization-page-and-command-handoffs.md#固定首稿当前分册及后续采用)从正式登记版本打开实际制件，正反向核批准报价、实际采用事实及来源原文。 [AT-18 分项](../docs/architecture/appworks-functional-requirements.md#at-18-原交接递交与截止分项) | 缺正式依据、可读原稿、批准、制件字节或接收凭据时，仅暂停所依赖环节。人工闭环按自身证据签收。 |
| 二期企业资源、知识与配置 | FR-BID-02、DX-BID-04、DX-03、AT-19 | 取用已放行的首期相关范围、可回查项目及资源版本和用途授权。[AT-19 共享分项](../docs/architecture/appworks-functional-requirements.md#at-19-共享换版与撤销分项)核两企业资源的用途、版本、有效期、权威授权版本、共享范围、切版、撤销和已办事实。AT-19 核样本实际依赖的调配、编审指南、公共分发、配置启停及其下游。二期总体按正式规格补验并发占用和释放、全范围分发和配置等其余用例。适用材料按正式执行时点和证明期间各取证。 | 缺共享范围、撤销合同或实际查询输入时停 AT-19；具体占用、公共发布、配置启停保留各自等待项。二期指南可先供人工取材，模型定义及绑定按三期合同验证。 |
| 三期受控 AI | FR-BID-03、DX-17、DX-BID-03、AT-18 | 接首期凭据、已验目录与指南及当前取材范围。实际取用公共能力或调配时另核相关记录。在本次获准发布实例中，按正式发布 Definition、实际 ClassModel 版本、原宿主调用及 binding 对账原业务输入。确认后核唯一可写命令 DataView、实际派发、正式回执、独立回读及下游采用。 [原调用与命令交接](06-02-plan-appworks-functional-requirements-optimization-page-and-command-handoffs.md#六正式-agent-definition-与命令交接)由实际引用的字段或句段反查原请求和原数据来源。 | 缺命令资源或权限在开轮前停止对应动作。传输、工具调用和服务落地分别登记。结果未知时零重发。该缺口影响依赖它的 AI 接入子项。 |
| 四期外部办理与服务保障 | FR-BID-04、DX-BID-02、AT-18 | 接首期授权、审定件或拟填值及原办理依据，实际取用二期能力时核对应记录。由冻结版本及实际批准件反查签署、封装、纸件或电子递交、外部接收、截止、撤回及后续履责。制作终态、已登记版本和独立打开原件分别取证。封装以应交全集及本包实际成员核对，验签覆盖最终版。记录接收批次、实际文件或填送字段、业务申请和来源责任方。 | 核当前渠道和凭据范围，各渠道独立结算。截止放行逐项核同批覆盖、各必需渠道和所问时点的正式裁决，部分获证时按已证范围签收。开启、准入、阶段公告及评分取材按各自正式范围签收。适用销项仅核有依据的实际解除范围，仍核其他阻断和原业务效果。人工路径凭对应渠道证据独立放行，AI 外办同时核第三、四期依赖。AT-18 只签适用渠道及原操作分项。正式第四阶段另由运营负责人核故障恢复和原次未知零重发，运维按约定负载核容量与租户隔离，项目负责人和企业接收人核退出停发、在途事项、可读凭据及迟回接收。后续来件核期限、阶段义务及该次可办范围，退出或新轮后保留旧轮未决。 [原冻结与最终验签](06-02-plan-appworks-functional-requirements-optimization-page-and-command-handoffs.md#原冻结装封范围与最终验签) · [制件与实件证据](06-02-plan-appworks-functional-requirements-optimization-page-and-command-handoffs.md#原制作任务文件登记与实件核验) · [来件、义务与接手](06-02-plan-appworks-functional-requirements-optimization-page-and-command-handoffs.md#后续来件阶段选版与本轮移交) · [开启、准入及结果证据](06-02-plan-appworks-functional-requirements-optimization-page-and-command-handoffs.md#实际开启包级准入与阶段结果) · [问题及处置证据](06-02-plan-appworks-functional-requirements-optimization-page-and-command-handoffs.md#原问题复验处置与下游采用) · [原回执及截止证据](06-02-plan-appworks-functional-requirements-optimization-page-and-command-handoffs.md#原回执配对义务范围与历史裁决) · [四期正式服务保障验收](../docs/smart-bid/delivery/delivery-acceptance.md#55-第四阶段--外部办理与服务保障) |

### 递交以一笔获准历史样本先行对账

取原标段、轮次、主体、渠道及业务项目，串起批准版本、实际制件和原办理。人工渠道可用原经办登记和正式送达凭据只读复验。纸件核同批原文件、份数、清点及签收；电子件核实际包摘要、成员或正式平台栏，按原操作及实际对象配接收凭据。历史凭据记录当时的事实。当前获准入口的独立读取和新调用消费另取证，复验不新增递交或撤回。

按原截止与当次获知时点核有效组合。未办理、已有原请求结果未知、渠道拒收、撤回生效及另有有效件分别核事实。拒收时先查是否仍有另一合格原件，撤回生效后仍需独立核新件。迟获回执可以支持新的获知时点，历史待核结论保留。某一义务有效且其内容比对相符时，仍独立核整包成员和可能的夹带文件；原包有效递交后的开启或准入也各有独立证据。 [截止原合同](../docs/smart-bid/contracts/actions/delivery-lifecycle.md#bid-action-54) · [包内容与开启反例](../tests/app/features/application/smart-bid/domain/content/review/package/content-package-review.test.ts)

修订说明书第 7.1、7.2、7.3 节时保留 AT-18、AT-19 编号。AT-18 内注明人工、受控 AI、渠道各自签收和整例的全部适用条件。AT-19 只记录共享/撤销及其下游，不替代第二阶段的其他正式门槛。A–F 是 AppWorks 的外部前置索引。从实际已覆盖子项标 E1–E4 证据，未覆盖的子项留责任和续查输入。 [证据口径](01-plan-appworks-functional-requirements-optimization-runtime-contract.md) · [四阶段正式放行](../docs/smart-bid/delivery/delivery-acceptance.md)
