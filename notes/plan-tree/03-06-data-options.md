# 03-06 数据、查询与文件选配

[00 多企业在线应用开发与运维](00-appworks-plan.md) › [03 应用](03-application.md) · [策划 §5.3](../../docs/architecture/appworks-project-planning/appworks-platform-functional-requirements.md#53-应用可组合的数据与业务能力)

## 目标与边界

每项选用的数据能力都有可核对的业务结果及接收人。按任务选用。来源目录可协助发现资源，已有正式绑定的场景可独立运行。

## 责任与前置

**应用数据能力负责人** 牵头。确认使用的对象、字典、层级、编号、统计口径及文件用途，逐项列来源与适用版本。

上游依据取自[03-02 需求澄清与 AI 设计](03-02-requirements.md)。交付时点见[需求与数据](../../docs/architecture/appworks-project-planning/requirements-traceability.md#i-02)、[企业启用](../../docs/architecture/appworks-project-planning/requirements-traceability.md#i-05)、[能力选配与复用](../../docs/architecture/appworks-project-planning/requirements-traceability.md#i-07)。

适用条件见[企业资源共享与撤销](../../docs/architecture/appworks-project-planning/project-governance-contracts.md#c-05)、[维度、字典及历史引用](../../docs/architecture/appworks-project-planning/project-governance-contracts.md#c-06)、[应用创建与每项数据宿主的正式绑定](../../docs/architecture/appworks-project-planning/project-governance-contracts.md#c-07)、[真实查询、字段与动作、条件执行](../../docs/architecture/appworks-project-planning/project-governance-contracts.md#c-09)、[原次结果、独立回读与恢复](../../docs/architecture/appworks-project-planning/project-governance-contracts.md#c-10)、[按需正式能力的接口与范围](../../docs/architecture/appworks-project-planning/project-governance-contracts.md#c-11)。

## 工作内容

| 编号 | 功能 | 输入 | 办理 | 输出与接收方 | 失败判定 |
| --- | --- | --- | --- | --- | --- |
| [03-06-01](../../docs/architecture/appworks-project-planning/requirements-traceability.md#f-03-06-01) <a id="03-06-01"></a> | [数据来源与业务对象](03-06-01-resource-sources.md) | 模型及资源要求 | 按用途选择正式模型及来源，核业务键、字段含义、版本和资源范围 | 工单与可选设备分别取得可用于查询或办理的正式对象引用 | 缺设备来源只停设备分项。工单必需来源缺失不能借同名来源顶替 |
| [03-06-02](../../docs/architecture/appworks-project-planning/requirements-traceability.md#f-03-06-02) <a id="03-06-02"></a> | [字典与业务选项](03-06-02-dictionary.md) | 字典和选项版本 | 按应用适用的字典版本查询业务值、显示名、顺序与有效状态 | 登记页保存业务值，查询页按规则显示历史含义 | 停用选项不可新选，不能按相同显示名改写历史值 |
| [03-06-03](../../docs/architecture/appworks-project-planning/requirements-traceability.md#f-03-06-03) <a id="03-06-03"></a> | [分类、层次与维度](03-06-03-dimension.md) | 维度归属、层级及版本 | 区分企业公共和应用私有维度，引用原归属、层级、规则与版本 | 查询与统计按原维度和适用范围分组，保留原绑定及历史 | 调层或撤销后核新查询及历史，禁止把同名维度合并 |
| [03-06-04](../../docs/architecture/appworks-project-planning/requirements-traceability.md#f-03-06-04) <a id="03-06-04"></a> | [业务编号](03-06-04-identifiers.md) | 编号规则和原分配请求 | 区分预览、正式分配和对象保存，按原分配事项对应工单 | 登记人核实际编号、正式对象和分配结果，后继页按正式引用查询 | 领号后保存失败单独处理，分配未知先查原次，不自动二次领号 |
| [03-06-05](../../docs/architecture/appworks-project-planning/requirements-traceability.md#f-03-06-05) <a id="03-06-05"></a> | [查询、关联与统计](03-06-05-query-analysis.md) | 过滤、查询范围和统计口径 | 按业务范围确定过滤、排序、分页、关联和统计口径 | 列表和汇总分别取得授权范围的分页行与正式统计值 | 改变筛选后旧结果废止，跨页总数不能用当前页或浏览器拉全量代算 |
| [03-06-06](../../docs/architecture/appworks-project-planning/requirements-traceability.md#f-03-06-06) <a id="03-06-06"></a> | 文件与附件 | 文件、用途与原引用 | 分别验上传新件并登记关联、为已有文件新增引用、只读已关联文件 | 接收人按原对象独立打开正式版本。只读路径零上传、零新增引用 | 上传已确认而引用失败，只按规则补办引用。引用结果未知先查原次，无权、丢失、损坏分开报告 |

| 直属节点 | 交付结果 |
| --- | --- |
| [03-06-07 来源与参考数据包](03-06-07-capability-reference-data.md) | 应用按正式引用使用适用资源和业务值 |
| [03-06-08 业务编号包](03-06-08-capability-identifiers.md) | 登记页可核对实际编号和业务对象 |
| [03-06-09 文件与引用包](03-06-09-capability-files.md) | 获准接收人能从原对象打开对应版本 |

## 交付与接收

<a id="w-17"></a>

数据空间经命名视图读写。文件、编号与业务对象分别取证，不承诺跨来源事务。

交页面可用选项、正式编号、统计结果或文件引用。每个被选分项由实际消费者单独确认。

### 本批交接 2027-01-01 · 工作令 03-06-06

[文件目录删除](../../src/platform-adapters/resources/semi-structured/file-data/file-data-resource.ts#L104)在[传输前](../../src/platform-adapters/api/design/lowcode-design-api.ts#L271)复核原查询和写入条件，失效时保留草稿且不回列。本批主责为文件与附件，接收方为原业务对象接收人和文件资源负责人。实装沿正式文件资源 DataView：正常路径核目录行下载、文件上传 ACK 与原字节回读、JSON 正文保存和删除后目录回列；拒绝路径核无效目标、缺失目录、明确拒绝和执行域失效；反例核删除仍在目录、ACK 缺失、回读不一致、同名换版和未知后不重发。实际聚焦六个测试文件 257 项通过，且低代码文件接口登记核验通过。正式服务版本、当前人权限、原对象关联登记、正式回执、独立接收人重开和真实业务消费仍待外部提供。

实现分工见[03-06-07 来源与参考数据包](03-06-07-capability-reference-data.md)、[03-06-08 业务编号包](03-06-08-capability-identifiers.md)、[03-06-09 文件与引用包](03-06-09-capability-files.md)。

接收与协作节点为[03-04 数据空间与来源绑定](03-04-resources.md)、[04-02 页面输入与视图绑定](04-02-bindings.md)。

### 需求与源码覆盖

| WBS 交付项 | 需求依据 | 源码判断 | 源码定位 | 已见行为 | 待交付与验收 | 原差距 |
| --- | --- | --- | --- | --- | --- | --- |
| [03-06-01-01](03-06-01-resource-sources.md#03-06-01-01) 资源发现与预览 | [FR-05-01](../../docs/architecture/appworks-functional-requirements.md#fr-05-01) 资源发现及预览 <a id="fr-05-01"></a> | 部分 | [preview-view-ops.ts 208](../../src/platform-adapters/resources/database/catalog/table/preview-view-ops.ts#L208)、[preview-view-ops.ts 393](../../src/platform-adapters/resources/database/catalog/table/preview-view-ops.ts#L393) | 物理数据及视图预览有独立分页入口 | 用同键不同源、隐藏目录和仅单页可见反查真实对象。预览不能证明全量或生产授权 | [G-08](../../docs/architecture/appworks-functional-requirements.md#附录-a-现状与已知差距登记) |
| [03-06-01-02](03-06-01-resource-sources.md#03-06-01-02) 设计、复制和同步 | [FR-05-02](../../docs/architecture/appworks-functional-requirements.md#fr-05-02) 设计、复制与同步 <a id="fr-05-02"></a> | 部分 | [copy-view-ops.ts 453](../../src/platform-adapters/resources/database/catalog/table/copy-view-ops.ts#L453)、[sync-view-ops.ts 105](../../src/platform-adapters/resources/database/catalog/table/sync-view-ops.ts#L105) | 复制经数据集保存，同步后触发字段刷新 | 按原源和目标分别核复制、同步、部分失败、版本变化和精确回读，旧字段不能被误删 | [G-08](../../docs/architecture/appworks-functional-requirements.md#附录-a-现状与已知差距登记) |
| [03-06-01-03](03-06-01-resource-sources.md#03-06-01-03) 登记与关系设计 | [FR-05-03](../../docs/architecture/appworks-functional-requirements.md#fr-05-03) 登记、表关系与视图设计 <a id="fr-05-03"></a> | 部分 | [register-view-ops.ts 53](../../src/platform-adapters/resources/database/catalog/table/register-view-ops.ts#L53)、[use-table-and-view-register.ts 54](../../src/views/features/data-platform/database-management/table-and-view/ui/use-table-and-view-register.ts#L54)、[use-table-and-view-design.ts 68](../../src/views/features/data-platform/database-management/table-and-view/ui/use-table-and-view-design.ts#L68) | 登记命令、表与视图设计的保存入口可定位 | 维护人按同一物理库、表、关系及视图核各项终态与新实例引用，失败不得算空依赖 | [G-08](../../docs/architecture/appworks-functional-requirements.md#附录-a-现状与已知差距登记) |
| [03-06-01-04](03-06-01-resource-sources.md#03-06-01-04) JSON 定义和业务值 | [FR-11-01](../../docs/architecture/appworks-functional-requirements.md#fr-11-01) JSON 定义与数据 <a id="fr-11-01"></a> | 可追 | [json-data-page.vue 29](../../src/views/features/data-platform/semi-structured/json-data/ui/json-data-page.vue#L29)、[document-resource.ts 81](../../src/platform-adapters/resources/semi-structured/json-data/document-resource.ts#L81-L112) | JSON 页有独立运行实例，文档资源按目标读取和写入 | 核定义、正文、结构和版本一致性。损坏、空值和不可读要分别反馈 | — |
| [03-06-02-01](03-06-02-dictionary.md#03-06-02-01) 定义及条目维护 | [FR-06-01](../../docs/architecture/appworks-functional-requirements.md#fr-06-01) 字典定义与条目 <a id="fr-06-01"></a> | 部分 | [dictionary-setting.vue 45](../../src/views/features/data-platform/structured-config/data-dictionary/ui/dictionary-setting.vue#L45)、[dictionary-data-page.vue 66](../../src/views/features/data-platform/structured-config/data-dictionary/ui/dictionary-data-page.vue#L66)、[entries-tool/script.js 54](../../src/views/features/data-platform/structured-config/data-dictionary/ui/entries-tool/script.js#L54) | 定义和条目分开提交，普通保存与候选追加共用编码查重 | 普通编辑和候选追加统一验同键重复，按使用应用重查值、显示名及停用状态 | [G-09](../../docs/architecture/appworks-functional-requirements.md#附录-a-现状与已知差距登记) |
| [03-06-02-02](03-06-02-dictionary.md#03-06-02-02) 整体移除与依赖检查 | [FR-06-02](../../docs/architecture/appworks-functional-requirements.md#fr-06-02) 整体删除 <a id="fr-06-02"></a> | 部分 | [workspace.ts 248](../../packages/spark-reference-data/src/dictionary/workspace.ts#L248)、[workspace.ts 60](../../packages/spark-reference-data/src/dictionary/workspace.ts#L60) | 单条移除核原定义与条目查询，整组删除仍缺持久引用和并发裁决 | 核未加载条目、并发引用与逐项原次回执，独立重开目录和实际消费者 | [G-09](../../docs/architecture/appworks-functional-requirements.md#附录-a-现状与已知差距登记) |
| [03-06-03-01](03-06-03-dimension.md#03-06-03-01) 维度与层级设计 | [FR-07-01](../../docs/architecture/appworks-functional-requirements.md#fr-07-01) 维度设计 <a id="fr-07-01"></a> | 部分 | [dimension-design-page.vue 420](../../src/views/features/data-platform/structured-config/dimension-definition/ui/dimension-design-page.vue#L420)、[dimension-design-page.vue 495](../../src/views/features/data-platform/structured-config/dimension-definition/ui/dimension-design-page.vue#L495) | 规则保存日志和删除后回读分开处理 | 区分企业公共和应用私有归属。相同名称、删除引用、改版和历史规则按原正式键验 | [G-09](../../docs/architecture/appworks-functional-requirements.md#附录-a-现状与已知差距登记) |
| [03-06-03-02](03-06-03-dimension.md#03-06-03-02) 启用和实际消费 | [FR-07-02](../../docs/architecture/appworks-functional-requirements.md#fr-07-02) 启用及消费 <a id="fr-07-02"></a> | 部分 | [use-application-function-dimension-source.ts 393](../../src/views/features/application/application-function-management/ui/use-application-function-dimension-source.ts#L393)、[use-application-function-dimension-source.ts 538](../../src/views/features/application/application-function-management/ui/use-application-function-dimension-source.ts#L538) | 选择编辑和保存草案有入口，尚需单证正式启用 | 发布方和使用方分别核规则版本、绑定、生效、撤销及旧实例下次访问 | [G-09](../../docs/architecture/appworks-functional-requirements.md#附录-a-现状与已知差距登记) |
| [03-06-04-01](03-06-04-identifiers.md#03-06-04-01) 定义与正式领号 | [FR-08-01](../../docs/architecture/appworks-functional-requirements.md#fr-08-01) 编码定义与领码 <a id="fr-08-01"></a> | 可追 | [design-ops.ts 206](../../src/platform-adapters/resources/structured-config/data-code/design-ops.ts#L206)、[assignment-resource.ts 67](../../src/platform-adapters/api/platform/resources/structured-config/data-code/assignment-resource.ts#L67-L71)、[assignment-resource.ts 96](../../src/platform-adapters/api/platform/resources/structured-config/data-code/assignment-resource.ts#L96) | 规则可保存，领号在传输前复核原对象与执行域，明确未发时保留原输入。当前核验分支明确缺原次领号查询合同 | 登记人区分预览、分配与对象保存，原分配未知不重领，保存失败核已用编号 | — |
| [03-06-04-02](03-06-04-identifiers.md#03-06-04-02) 删除及历史依赖 | [FR-08-02](../../docs/architecture/appworks-functional-requirements.md#fr-08-02) 删除与依赖 <a id="fr-08-02"></a> | 部分 | [reference-ops.ts 147](../../src/platform-adapters/resources/structured-config/data-code/reference-ops.ts#L147)、[design-ops.ts 210](../../src/platform-adapters/resources/structured-config/data-code/design-ops.ts#L210-L211) | 可查存储引用及未完成日志，仍需整组删除证据 | 按原编码核段、初始化值与引用完整性，竞争引用或未决分配时不得清空 | [G-09](../../docs/architecture/appworks-functional-requirements.md#附录-a-现状与已知差距登记) |
| [03-06-05-01](03-06-05-query-analysis.md#03-06-05-01) 查询、级联与汇总 | [FR-C04](../../docs/architecture/appworks-functional-requirements.md#fr-c04) 查询与关系 <a id="fr-c04"></a> | 部分 | [data-view.ts 750](../../packages/spark-data/src/data-view/data-view.ts#L750-L752)、[query-scope-delegate.ts 82](../../packages/spark-data/src/strategies/request/query-scope-delegate.ts#L82)、[selection-delegate.ts 126](../../packages/spark-data/src/strategies/selection/selection-delegate.ts#L126-L135) | 视图初始化默认自动当前与选择，刷新后会尝试首项 | 核明确声明与用户主动选择。未选不应凭首项派发业务，级联迟回不得覆盖新条件。跨页统计须按服务过滤范围 | [G-02](../../docs/architecture/appworks-functional-requirements.md#附录-a-现状与已知差距登记) |
| [03-06-05-02](03-06-05-query-analysis.md#03-06-05-02) 逻辑视图定义与发布 | [FR-09-01](../../docs/architecture/appworks-functional-requirements.md#fr-09-01) 定义与发布 <a id="fr-09-01"></a> | 部分 | [logic-view-design-page.vue 195](../../src/views/features/data-platform/structured-config/logic-view/ui/logic-view-design-page.vue#L195)、[publication.ts 175](../../src/platform-adapters/resources/structured-config/logic-view/output/publication.ts#L175) | 参数编辑与定义发布分开，存在分项提交 | 按正式视图版本复验发布、查询与聚合，提示或现值相同不能代替本次发布 | [G-10](../../docs/architecture/appworks-functional-requirements.md#附录-a-现状与已知差距登记) |
| [03-06-05-03](03-06-05-query-analysis.md#03-06-05-03) 原提交确认和删除 | [FR-09-02](../../docs/architecture/appworks-functional-requirements.md#fr-09-02) 保存确认及删除边界 <a id="fr-09-02"></a> | 部分 | [logic-view-list-page.vue 141](../../src/views/features/data-platform/structured-config/logic-view/ui/logic-view-list-page.vue#L141)、[publication.ts 213](../../src/platform-adapters/resources/structured-config/logic-view/output/publication.ts#L213) | 目录、设计、参数与输出的待核操作分别核原批次，明确退出不结算原请求 | 整体验证参数、节点、输出和文件的原提交结果，未读全不得删除，未知项保留恢复入口 | [G-10](../../docs/architecture/appworks-functional-requirements.md#附录-a-现状与已知差距登记) |
| [03-06-06](#03-06-06) 文件与附件 | [FR-11-02](../../docs/architecture/appworks-functional-requirements.md#fr-11-02) 文件读写与恢复 <a id="fr-11-02"></a> | 可追 | [document-resource.ts 81](../../src/platform-adapters/resources/semi-structured/json-data/document-resource.ts#L81-L112)、[file-resource-adapter.ts 586](../../packages/spark-data/src/query/file-resource-adapter.ts#L586)、[file-resource-adapter.ts 793](../../packages/spark-data/src/query/file-resource-adapter.ts#L793) | 文件写入带原基线，视图有原写入核验路径 | 文档使用者分别验冲突、文件已写而引用失败、同名异版、未知后只核原次 | — |

## 验收标准

第 907 批（03-06-06，文件请求切域）。[请求身份](../../src/platform-adapters/api/design/file-mutation-state.ts#L43)固定令牌和请求头，拦截后及回读时比对。[删除](../../src/platform-adapters/api/design/lowcode-design-api.ts#L269)派发前切域零发送，派发后切域保留原次，禁止在新域回列确认。[读取和删除反例](../../src/platform-adapters/api/design/lowcode-design-api.test.ts#L321)覆盖同令牌切企业、切应用和迟到的缺失响应。[文本写入](../../src/platform-adapters/api/design/lowcode-design-file-upload.ts#L186)覆盖上传与回退，主接口明确不可用后[未发送的回退](../../src/platform-adapters/api/design/lowcode-design-file-upload.test.ts#L389)不登记为可能写入。服务侧条件删除和正式登记仍待合同。

第 906 批（03-06-06，二进制上传与目录裁决）。[上传派发](../../src/platform-adapters/api/design/lowcode-design-file-upload.ts#L134)在异步请求拦截后核原执行域与[原次写入条件](../../src/platform-adapters/resources/semi-structured/file-data/file-data-resource.ts#L121)。[切应用或权限变化](../../src/platform-adapters/api/design/lowcode-binary-file-upload.test.ts#L81)时零发送。上传或删除[明确拒绝](../../tests/runtime/page/semi-structured/file-data-resource.test.ts#L339)后只重读目录现态，不得据后来出现或消失的同名文件认领成功。超时、服务异常、回执不完整或删除后回列被拒时保留原次。上传已有定位只核原字节，需求附件登记仍待正式合同。

第 905 批（03-06-06，文档上传异常）。[JSON 正文](../../src/platform-adapters/resources/semi-structured/json-data/document-resource.ts#L101)、[流程图](../../src/platform-adapters/resources/system/workflow/manage/flow-design/flow-design-document-resource.ts#L69)与[工作流布局](../../src/platform-adapters/resources/structured-config/workflow-definition/layout/layout-resource.ts#L54)共用[异常判定](../../src/platform-adapters/api/design/file-mutation-state.ts#L35)。本地校验未通过、已证实未派发可修正后再提交。上传后解析失败或带可能生效标记的回读拒绝保留原次，只核验原件。[新建明确被拒后](../../tests/runtime/page/semi-structured/json-document-file.test.ts#L104)，即使同名同文也不得接纳后来出现的文件或代办目录登记。原服务无版本时仍须单验原对象归属。

第 904 批（03-06-06，文件版本恢复）。[保存回读](../../packages/spark-data/src/query/file-resource-adapter.ts#L573)、未知后首次核验及显式补偿均保留首次确认的版本。页面接收中断后，[再次核验](../../packages/spark-data/src/query/file-resource-adapter.ts#L495)与[恢复保存](../../packages/spark-data/src/query/file-resource-adapter.ts#L609)同时比对内容和版本。[同文换版、版本缺失或空串](../../packages/spark-data/src/tests/query/file-resource-adapter.test.ts#L667)保持冲突，原版恢复后只补交结果。来源始终不给版本时仍仅有内容证据，关联登记及独立下载另验。

逐项核业务值、层级、实际分配、完整统计和正式文件。接收人须能从业务对象打开正确版本，不能以当前页推算总量。

本批已验范围仅为本地源码、实际页面消费者和聚焦反例；只读下载路径未调用上传或删除，未知写入只保留原次核验入口。未以本地夹具替代正式文件服务、权限核验或接收签收，恢复首项为服务责任方提供同一原对象、原文件定位和原请求键的正式版本及回执，再由接收人独立冷开原对象核对文件内容和版本。

首个接收方复验见[报表与导出包](../../docs/architecture/appworks-project-planning/platform-capability-projects.md#handoff-p18)。按实际采用范围逐项留证，未选用的能力不计通过。

验收依据见[共享及撤销](../../docs/architecture/appworks-project-planning/project-governance-regression.md#a-06)、[页面与数据](../../docs/architecture/appworks-project-planning/project-governance-regression.md#a-09)、[数据能力](../../docs/architecture/appworks-project-planning/project-governance-regression.md#a-13)、[双企业同键隔离](../../docs/architecture/appworks-project-planning/project-governance-regression.md#a-17)。

## 异常与恢复

把同名维度换源、编号响应中断、缺页统计及损坏附件分别重演。不得让一个分项的成功掩盖其他项。来源方分别补证，消费页只复验受影响的绑定、统计或关联，保留其余结果。
