状态：draft

# 既有取证 04-03 · PDF 原件与历史结果

既有专项执行和取证资料。现行承接工作包为 [W-18](../docs/architecture/appworks-project-planning/plan-tree/07-capabilities/07-02-extended-capabilities.md#w-18)、[W-17](../docs/architecture/appworks-project-planning/plan-tree/07-capabilities/07-01-foundation-capabilities.md#w-17)、[W-15](../docs/architecture/appworks-project-planning/plan-tree/06-runtime/06-02-original-operation.md#w-15)。

依据原工作包职责、当前源码与正式证据推进，对应工作包、用例和前置以父计划为索引。 [专题取证说明](04-plan-appworks-functional-requirements-optimization-files-integrations.md) · [既有任务及取证索引](../docs/architecture/appworks-project-planning/legacy-acceptance-crosswalk.md) · [需求说明书](../docs/architecture/appworks-functional-requirements.md)

## 4. 第 13 包 · PDF 原件、执行与历史

**源码事实。** 规则设计、`Base_FileInspectConfig@executionRule` 以及上传、初始化、限制、历史、结果、恢复分别由场景声明。规则查询捕获正式 `id`、`enabled` 和 `rule_config`；上传保留每个原 `File` 的 ACK，按 ACK 定位核字节后才入原文件清单。初始化 wire 输入为 `requestId + configId + files[fileId, appType, filePath]`。`configId` 表示规则身份，协议版本 `2.0` 表示任务接口合同，实际执行的规则版本需服务确认。`init` 已派发但接纳不明时，原 `requestId` 保持待核。 [PDF 场景](../config/pages/semi-structured/pdf-inspect-catalog/pagedata.json) · [原规则](../src/platform-adapters/resources/semi-structured/pdf-inspect/execution-rule.ts) · [上传 owner](../src/platform-adapters/resources/semi-structured/pdf-inspect/upload-resource.ts) · [初始化编排](../src/platform-adapters/resources/semi-structured/pdf-inspect/init-command.ts)

| 验收分支 | 原入口、owner、回执、按键读回及下游 | 失败与恢复 |
| --- | --- | --- |
| FR-13-01 规则与原件 | 从设计 DataView 按原键保存和重开规则。执行准备核本次原规则及限制查询，在当前人和执行域内捕获可读字段、原文件、上传 ACK 和同定位字节。 | 选档空、超限、规则或限制原读被替换、缺 ACK 或字节失败时不开放该分支或不派发该批初始化。损坏和不可读若在服务执行后才判定，沿原文件及原任务记录裁决。 |
| FR-13-02 接纳、恢复与独立结果 | 原请求及输入 → `PdfInspectionInit` 回执 → 历史行原 `requestId + inspectJobId` → 本次结果查询或按原请求冷恢复 → 按正式成员键追溯原输入 ZIP、实际规则版本及逐项字段、页码／位置、错误。 | 模拟丢回执，初次 `init` 一次，恢复零次。错任务、当前人或执行域不符、本次读取被替换和未命中各停在原分支。原件映射缺失时保留已有任务状态和可核明细，完整来源继续待核。整规则删除另验持久引用和条件依据。 |

**查询归属。** 规则、服务限制、历史打开结果和冷恢复均在 `refresh()` 后读取视图当前行。旧挂载对照让首笔挂起、同键后继先成功、首笔迟到返回 404，说明双键和当前行不能证明该次读取。历史夹具中规则和限制提前开放准备，历史结果和冷恢复显示后继明细。本轮用实际场景装配、DataView、冷恢复入口和内存传输重现原读 404 后误清原定位。用 DataView 的本次查询回执对照，原读标记为失效，显式同键重读后才结算。获准实施时复用 DataView 的本次查询结果，要求 `requestRefresh({defer:false})` 返回本次成功读取（`success === true` 且 `refreshStatus === "read"`），再捕获原查询及正式行证明，并在接纳明细或结算定位前复核。用错键、同键后继先返回以及进入时已有原查询在途分别验收。原读取失效时，执行准备不开放，历史及恢复不显示替代明细，冷恢复的原定位保留；显式按同键重读，自动追加查询和重发初始化均为零。 [历史隔离复现及候选](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-03.md#aw08-pdf-original-read-generation-20261130) · [共享查询合同的实际消费者](../src/views/features/shared/runtime/use-feature-page-runtime.ts) · [历史和准备入口](../src/views/features/data-platform/semi-structured/pdf-inspect/ui/pdf-inspect-list-page.vue)

**数量、规则与来源。** 结果适配验证原键、`finished <= total`、`files.length === finished`、完成态 `finished === total` 和 `fileId` 唯一。初始化的 `fileCount` 只验非负整数，原批次恢复以 `progress.total` 填该字段，两个统计口径仍待合同。历史列包含 `configId`，结果适配尚未验证实际规则身份和版本；明细字段按服务 JSON 透传，`sourceFileId` 只保留服务返回值。结果适配校验任务双键、进度计数及 `fileId` 唯一性，原件成员归属须另有正式映射。验收用直接 PDF 和两个含同名成员的 ZIP，使原件数与展开数不同。双键、计数及 `fileId` 仍匹配时分别对调、缺省 `sourceFileId`，以及替换同键规则版本，逐项按原件和成员映射对账。双键及计数仍成立时按正式原件／成员键裁决来源，分别记录未展开、损坏、未处理及已完成的分项。非空原输入与完成态零明细须根据协议查明原因。 [任务协议适配](../src/platform-adapters/api/platform/resources/semi-structured/pdf-inspect/task-api.ts) · [协议夹具](../src/platform-adapters/api/platform/resources/semi-structured/pdf-inspect/task-api.test.ts) · [恢复数量转换](../src/platform-adapters/resources/semi-structured/pdf-inspect/init-resource.ts#L54)

**历史证据与实服恢复。** D99 留存实服记录证明既有规则按键重开、限制读取及空历史。此前原请求的一次独立恢复为 HTTP 200／业务 404，无任务键；这不能区分未接纳与当事人不可读。优先由服务责任方对原提交人、租户、应用与原请求核权威接纳和任务映射，取得获准历史原 PDF／ZIP、实际规则版本及正式成员关联后再独立读取。对应历史的 404 情况仍只核原请求。当前在服写入和消费另以获准样本验 E3／E4。 [原 D99 只读及 404](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-03.md#d99-pdf-inspection-20261125) · [同人原定位](../src/platform-adapters/resources/semi-structured/pdf-inspect/recovery-journal.ts)

## 上传证明、实际派发与历史裁决

| 本地已复现 | 候选与退出条件 | 正式服务仍须提供 |
| --- | --- | --- |
| 首次字节核验之后，同址内容已更换，真实初始化仍发送一次。两个不同上传键获同址 ACK 时，两项均进入同一初始化。 | 沿原上传 owner 复用各自确认的 ACK 和原文件查字节，并识别同批相同定位。内存对照两种情况均零初始化、原上传次数未增加。前端末次读取与服务取件之间仍有竞态。 | 文件及任务责任方确认执行域内规范地址、原字节版本或内容承诺，以及实际取件如何锁定该版本或给出明确拒绝。验首次核验后替换，以及派发后、服务读取前替换。 |
| 规则在异步请求拦截阶段失效，初始化仍进入传输。拦截器在传输前明确抛错时，请求为零却成为原次未知。 | 内存对照复用 `onTransportAttempt`，在进入实际传输前复核原定位、规则、上传视图及实例。两例均零发送且无待核保存；丢回执正控仍保留原次，继续按原键回读。恢复动作不要求规则当前仍启用。 | 任务责任方明确服务接纳或执行时采用的规则版本及校验时点。确认已派发后各类原次拒绝、接纳及尚待核的正式证据。 |
| 冷恢复查询后，选中该行时将视图切到另一查询。现行适配把读证失效作为定位清理失败返回，页面对该分类仍进入结果就绪。 | 在定位清理的异常处理范围外校验读证。内存对照拒绝失效读证并保留原定位，恢复查询一次、初始化零次。仅存储清理失败的原正控仍返回有效结果和清理失败。挂载验收以结果区是否展示及显式同键重读为准。 | 用原请求和任务键独立冷开。正常接纳后当前本地定位已结算，需验证获准用户从普通目录发现同一原任务。历史暂不可读时，先核正式映射或独立恢复入口可达性。 |
| 历史与结果使用相同双键，结果明确给另一 `configId` 及版本，页面仍展示文件与规则明细。正式适配丢弃这两个输入字段。 `COMPLETED` 进度未满会拒绝，带尾空格的对照被接纳。 | 明示规则冲突须使规则归属待核。规则字段缺失、正式状态非法或不完整、合法进行中或失败的部分明细分别签收。对照两个 ZIP 的同名成员，保留原来源证据，校验调换来源、缺来源和逐项裁决类型。 | 正式规则快照、协议状态值、原 ZIP 和展开成员稳定键、按规则裁决字段及文件范围。当前聚合计数和透传 JSON 只能各证自身。 |
| 一项上传 ZIP 丢失初始化回执。原请求恢复为 `COMPLETED`、`total=finished=0`、空明细时，当前核定接纳、把 `fileCount` 记作 0 并清理原本地定位。全程一次上传、一次初始化及一次原次恢复。 | 分开核定任务接纳和实际文件裁决。用原关系追查该 ZIP 为零的正式解释以及原件结果入口，验证合法空归档与损坏、未展开或明细遗漏。 | 服务给接纳数与展开及处理数口径、零明细因果及原任务获取方式。获准读取样本先取证；任何新增在服操作另按原工作包执行。 |
| 首件已确认、次件明确未派发。多件隔离夹具首次初始化零派发且无任务键。显式继续只完成未发次件，再初始化一次。 | 分别保留原 ACK、各上传状态及初始化次数。未生成任务时先查原上传。 | 当前权限和选档快照仍有效才继续明确未发项；已发未知只查原上传。原件留存及清理由原文件 owner 按正式合同裁决。 |
| 初始化回包有合法协议、原键、文件数及非空状态。隔离返回合成 `UNCLASSIFIED` 时，现行适配仍落接纳行并结束本次恢复。 | 可解析与正式接纳分开。 | 任务责任方给正式状态及原请求查询合同。明确接纳、拒绝、处理中和不明分别取证，保留原请求及零重复初始化。 |

**定位逐项隔离。** 当前精确恢复结算先解析同一所有者的全部定位。一条损坏记录使另一笔已凭原键读到有效结果的请求也无法结算。本地对照只按当前人、域和原请求读取目标定位，健康原键结算后仍保留损坏记录和另一人的同键记录；目标自身损坏时保持清理失败，原请求仍只读。目录发现另验健康定位可达、损坏可见，禁止从损坏记录推导或重建任务。 [定位存储](../src/platform-adapters/resources/semi-structured/pdf-inspect/recovery-journal.ts)

页面从限制查询中使用文件数、单个字节及总字节限制选档。其余限制读取后是否约束选档、上传、展开或服务处理，以任务合同及分阶段反例核对；服务执行前的准备限制与执行后的逐项裁决保留各自证据。现有内存候选只覆盖上述本地边界，正式样本继续按 AT-11 分项验收。 [原生页面](../src/views/features/data-platform/semi-structured/pdf-inspect/ui/pdf-inspect-list-page.vue) · [传输调用边界](../packages/spark-utils/src/http/HttpClientBase.ts) · [原任务回执适配](../src/platform-adapters/resources/semi-structured/pdf-inspect/init-resource.ts) · [AT-11 PDF 分项](../docs/architecture/appworks-functional-requirements.md#at-11-pdf-原件接纳与结果分项)

**结果与适用下载。** 现有正式页把 `files` 作为只读结果明细展示。若业务范围包含物理产物下载，向责任方补原任务、原 ZIP 成员、文件正式定位及个人许可，再独立核实际字节。 [结果界面](../src/views/features/data-platform/semi-structured/pdf-inspect/ui/rule.json#L87) · [PDF 接口登记](../backend-api-contracts/lowcode-endpoint-ledger.json#L3204)

**文档出口。** FR-13、DX-12、AT-11 与 G-14 对齐准备、接纳、原读及独立结果。建议一次文档审阅。后续沿原工作包审批，至多两批，第一批核本次查询归属和原件，第二批用服务方的在服合同及获准样本核接纳、实际执行规则、原输入及下游。 [执行和历史回归](../tests/runtime/page/semi-structured/pdf-inspect/pdf-execution-resources.test.ts) · [初始化回归](../tests/runtime/page/semi-structured/pdf-inspect/init-resource.test.ts) · [上传回归](../tests/runtime/page/semi-structured/pdf-inspect/upload-resource.test.ts)
