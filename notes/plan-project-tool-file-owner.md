状态：implementing

用户已批准本批范围。

# ProjectToolFile 首次装配与发布回读

本批承接完整迁移总计划的公共数据层与宿主入口。正式验收使用当前执行域、已授权节点、发布清单、原场景及对应版本文件。实服 Page11、Page19 已在工具文件读取阶段触发查询 owner 重绑保护，见[唯一实施台账](data-space-retirement-ledger.md)顶部平台复核。

## 方案与影响范围

1. `src/services/project/page-tool-file-dataview.ts` 统一文件表的首次装配。依据正式的命名视图及捕获的目标区分目录列举、工作文件、可发布清单和指定版本快照。校验应用、工具、文件及版本，保留已有工作文件的缺失语义、写权限、原提交捕获及快照只读性。已绑定的 DataView 只由原 owner 执行。
2. `src/platform-adapters/data-space/lowcode-data-space-runtime.ts` 和 `src/platform-adapters/data-space/lowcode-data-space-assembler.ts` 核对对应文件表装配，复用现有 DataTable executor factory。其他文件资源仍按各自注册合同装配。若现有接口无法表达所需的首次绑定，先报需要调整的公共合同，再按仓规复审。
3. `src/platform-adapters/page-tool-file-operations.ts` 核对创建、删除和补偿是否从同一首次绑定入口取得目录与记录。保留正式 basename、原租约、草稿与回执恢复。发布工作台通过原 manifest 视图执行，运行端通过原 PageRuntimePool 发布链取文件。
4. 现有 `tests/app/dev/file-versions/page-file-resource-dataview.test.ts` 与 `tests/runtime/page/runtime/page-model-view-binding.test.ts` 保留生产表级绑定后覆盖实际读取。相关工作台测试验证目录列举、缺失工作文件的创建、删除依赖及未决恢复。会话代际另列平台认证批次。

### 同一 executor 的其他消费者

- 数据空间设计器通过 `lowcode-data-space-view-design.ts` 装配可编辑及只读两类消费，后者带 `readOnly: true`。保持只读边界，验证相同工具在预览与编辑实例中分别服从各自权限。
- 模型改名经 `lowcode-data-space-model-rename-tools.ts` 读取工作文件和版本。保持查询参数合同和现有的命名视图消费方式，并验证工具文件更新后的精确回读。
- 目录当前由 SPARK Data 的 `bindFileDirectoryQueryAdapter` 同时装配和绑定，表 executor factory 需要在绑定前拿到可执行对象。实施时先验证能否复用现有入口。若确需新增目录 executor 工厂或包公共导出，按本方案第 2 项另核受影响消费者与公开合同。

### 首次绑定的落点

对正式 `project:tool-file` 资源，装配器为场景已声明的视图绑定已注入的 executor；从默认视图派生的模型改名、预览查询继续继承原 owner。运行及工作台按明确操作动态创建的视图由现有资源适配器一次绑定。其他文件表继续采用表级绑定。此落点复用现有绑定能力，无需增加目录 executor 工厂或包公共导出。

## 执行与验收

- 实施前记录分支、工作树及 `pnpm run typecheck`。先在有表级 owner 的回归路径复现重绑失败，再验证同一场景能精确读出指定工具版本。断言正式版本读取及工作文件未被读取，发布快照始终只读。
- 验证目录读取、工作文件与 manifest 写入、取消、失败和未知结果恢复行为。旧租约响应不得进入新实例，快照与工作文件分别确认。测试以现有的适用源码、构建和运行证据作为基线。
- 执行定向回归和 `pnpm run verify`、`pnpm run test:run`。在 D849 经授权导航回读 Page11、Page19 的工具和场景发布证明，样本各独立重开一次。工作台写入验收只在明确的测试对象与授权内进行，分项记录回执和恢复。
- 发布只读复验已覆盖 Page11 与 Page19 同场景并存，以及 Page15 同工具两节点并存。两组均验证关闭隔离、按同一发布指针重开和三文件原字节一致。工作台实服写入仍待验。 [实例隔离记录](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-01.md#d849-workbench-agent-file-and-instance-20261125)
- 工作台的工作文件、目录条目和发布快照需要可独立装配。已在首次绑定范围内纠正运行视图 ID 碰撞，D849 Page11 已按三个原目标独立重开并核读发布证明。 [文件目标装配记录](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-01.md#d849-project-tool-file-view-targets-20261125)
- 模型改名文件阶段已通过正常回执及上传后丢回执对照。独立只读预览分别消费更新后的工作文件和原发布快照，两条路径无重复上传。设计器的真实数据库改名及文件写入仍待获准测试目标。 [改名与预览验收](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-01.md#project-tool-file-rename-preview-consumers-20261125)
- 保留原测试时限及范围的四并发根回归已通过，772 文件、12,361 项。实服写入和后来确认的公共保存日志错误仍分别待验收。 [根级复验](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-01.md#d849-project-tool-file-view-targets-20261125) [公共保存日志证据](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-02.md#project-tool-file-batch-journal-receipt-20261125)
- 保持现有导航节点、appId、pageId、scenarioId、文件定位和发布指针。其他资源按原方式装配。每条实服证据标记目标版本、权限及实际消费范围，完整迁移条件仍以唯一台账为准。

<a id="project-tool-file-workspace-lease"></a>

## 工具文件在途结果与工作区租约接管（实施中）

用户明确授权后续按既定范围直接推进。主仓 main 的改前类型基线退出 0。本批同时核文件目录操作的租约传递，涉及 page-tool-file-operations.ts，保持 spark-data 公开契约。

- `useDevState.ts` 对停放 owner 的接管在异步认证指纹核验后重核请求工作区仍有效、执行域未变、停放对象仍在且无人持有，再在同一同步步骤登记租约并安装运行实例。同一请求的并行调用共享接管结果，不同工作区只准一个成功。释放应取消本工作区尚在核验中的接管。
- `page-tool-file-dataview.ts` 区分可随授权重新接管的持久 FileResource 和单次操作捕获的租约。工作文件、快照及清单的读取在进入原 DataView 投影前须核当次租约。已派发的原写入按原文件键和原尝试记录实际证据；旧租约回执保留为当前工作区可独立核验的状态，不替新工作区消除待核验或覆盖后续本地编辑。复用原保存及回执入口；如需要修改公共 FileResource 接口，先按仓规核调用方并调整本方案范围。
- 创建工具绑定和子节点沿原工作区租约处理失败与成功。旧回执只能保留原请求证据。接手工作区按原文件阶段续办，旧调用不得翻转到补偿阶段。目录回读在跨异步段继续检查命令租约。文件视图只有查询就绪才复用已读状态。
- 用蓝图工作区、挂载工具和工作文件三组回归验证无人持有与重新接管后的迟到读写、同项目两请求竞争、待接管期间释放、重新打开原草稿及原保存键，保持获准重开的零重发。回归原工作区释放、横向切项目、工具快照及发布读取。隔离结果仍按原目标保留正式发布和实服写入验收。 [蓝图工作区](../tests/app/dev/dev-state-blueprint-workspace.test.ts) · [挂载工具](../tests/app/dev/dev-state-mounted-page-tool.test.ts) · [工作文件](../tests/app/dev/dev-state-page-file-closed-loop.test.ts) · [隔离证据](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-01.md#project-tool-file-workspace-lease-20261125)

- 改前四条读取、接管或旧回执反例失败，另两条对照通过。独立审查追加两条跨租约创建补偿反例，改前均误删，修订后各只确认一次蓝图记录。最终 6 文件 211 项通过，类型、全仓 Lint 和规则门禁退出 0。全量工程验收及实服写入仍开放。

<a id="file-lifecycle-ownership"></a>

## 文件归属验收补项

当前代码能精确定位文件目标。后续验收还需确定该文件是否可被本次操作清理。保留原节点删除和文件回执各自的责任，修订范围另行确认。 [离线反例和服务缺口](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-01.md#project-tool-file-lifecycle-ownership-20261125)

- 节点解绑后仍有同工具引用时，独立重开另一节点并核对原发布指针、三文件及发布快照。最后引用的真正工具退役需核对隐藏引用、并发新挂载和当前删除权限。当前人的可见树可证明已看见的引用存在，零结果的权威范围须由服务核定。
- 对原节点解绑回读树中的同工具引用，采用已有 `findPageNodeByPageId` 检查可见和隐藏节点。已脱钩后重试文件阶段，先由原 owner 重新读树。发现新引用时停掉后续删除。原已派发的文件删除仍按原 DataSet、批次、视图与行键核验，明确未应用且捕获一致才取消原草稿。已生效的原删除由回执记录，其他文件保留。单挂载回归沿原删除链，部署侧条件清理继续单列。 [共享目录对照](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-01.md#project-tool-file-lifecycle-ownership-20261125)
- 已知共享引用及原删除续办已接入主仓工作台。树读取、文件操作和结果接纳沿本次工作区租约。四条真实消费者回归改前均失败，改后同并发快照一起通过 7 文件、261 项。创建补偿与覆盖完整引用的条件退役仍各自待核。 [主仓回归](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-01.md#project-tool-file-lifecycle-ownership-20261125)
- 部分创建失败后，补偿以本次确认新增的文件记录为目标。预先存在的同字节文件及非默认正文保留。未知创建结果先核验原尝试，独立复验期间被替换的文件不会被旧补偿删除。条件清理和回读按正式文件合同验证。
- 2026-11-26 文件补偿阶段在 `page-tool-file-operations.ts` 记录本次命令的正式新增回执与原待核批次。工作台两个创建入口持有同一命令，遇到本次命令之外的已有文件时拒绝，补偿仅选本次确认的文件及原键。正式蓝图 owner 清理明确未应用且匹配本次选择的日志。增加已有默认文件、混合文件与中途出现同字节文件 3 条回归，保留正常补偿、子节点明确失败重试和同租约接替。候选 5 文件、245 项，五份 Vue 声明类型检查通过。主仓固定版结算后再接入。服务仍须证明同名替换身份和按修订条件删除。 [主仓差距与隔离测试](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-01.md#project-tool-file-lifecycle-ownership-20261125)
- 工具创建补偿已接入主仓。工作台、正式蓝图 owner、文件资源、历史和发布共 8 文件、301 项通过。根类型、目标 ESLint、1,524 份 ClassModel 声明生成通过。根 `verify` 和全量 772 文件、12,534 项均退出 0，99 份工程输入指纹一致。 [主仓证据](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-01.md#project-tool-file-lifecycle-ownership-20261125)

<a id="publication-manifest-view-binding"></a>

### 工作清单与目录条目绑定（主仓隔离已验）

同一 basename 的工作清单与目录条目当前会互相替换编辑和历史能力。按操作目的各自固定命名视图，复用文件资源的正式目标与在途回执。清理在转换编辑状态前检查同目标的本地改动、在途及原待核验，保留显式保存或取消入口。核两个绑定顺序、清理时零意外写入、原历史在途结果和正常保存重开。 [隔离基线](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-01.md#publication-manifest-view-binding-20261125)

- `page-tool-file-dataview.ts` 以操作目的分配稳定视图 ID。原工作清单的编辑及历史沿原视图，目录条目使用独立绑定。两者保留同一应用、工具、basename 和版本正式文件键，共用当前 DataSet 的 FileResource 保存协调。
- `page-tool-file-operations.ts` 预检工作清单草稿、保存及历史待核状态。目录清理在查询返回和每次删除派发前复核。挂载页删除由 `useDevState.ts` 在原蓝图提交前调用预检。原待核验状态由原 DataSet 恢复。服务端的跨工作区条件删除和工具共享引用在原合同下继续验证。
- 候选覆盖两种绑定顺序、在途历史读取、清理前草稿、目录读取时新增草稿、原工作清单保存未决与单次回读，以及已挂载蓝图入口。四个既有套件联合 145 项，五个候选源码与测试的类型检查通过。改前沿主仓 `main` 门禁及固定版 12,502 项作为基线。主仓合入后执行类型、定向 lint、实际消费者验证、根门禁和全量。 [追加证据](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-01.md#publication-manifest-view-binding-20261125)
- 主仓七条回归已完成改前失败到改后通过的对照。根类型、目标 ESLint、ClassModel 正式生成和 9 文件、250 项实际消费者通过。根门禁及固定版全量 772 文件、12,509 项退出 0，96 份指纹一致。 [主仓证据](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-01.md#publication-manifest-view-binding-20261125)

<a id="project-tool-history-attempt-ownership"></a>

### 历史快照的提交、核验与清理

- 当前主仓验证快照视图关闭后，文件适配器仍持有按原目标的未决记录。清理及关闭前置统一从同一 DataSet 的 FileResource 查询已占用目标，覆盖分配前占用、已派发待核和原视图解绑，保留同名其他工具隔离。工具层仅按正式目标键与工作版本筛选，移除 `DataView.supportsSourceHistory` 临时能力属性。改动位于 FileResource 公共入口、项目工具文件绑定和操作、已归属历史回归及对应 ClassModel。先复现原视图释放后的误清理，再核按原编号独立回读及零重传。仅使用隔离夹具。
- 实际 FileResource 和 DataView 夹具已证实双向交错。目录清理进入保存预检后，同工具的另一工作文件能在实际删除前启动快照，删除仍派发一次。反向在一条目录删除已派发且等待回执时，另一工作文件仍上传一个新快照。规则落在 FileResource 派发边界，工具适配器声明同应用同工具的冲突范围。按目标检查并持有实际删除的占用，直到确认或明确未应用，未知由原删除记录保持，原尝试只读核验仍可执行。验证被拒操作未写、原待核回执未被改写及其他工具可独立进行。跨 DataSet 和正式条件删除沿既有服务待核项。
- 主仓已覆盖删除未派发、删除派发中及丢回执三条隔离对照。资源层保留实际删除占用，原目标精确回读后才释放，其他工具可以独立操作。另一个对照已复现原删除视图和目录条目均消失时，目录重试跳过原键回读。该恢复须沿原 FileResource 目标和正式 DataSet 批次证明，仍待实施。 [派发与恢复证据](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-01.md#file-delete-history-dispatch-20261127)
- 原删除续办在 `file-resource-adapter.ts` 记录已派发的原 change 对象和冻结目标，精确确认后由内部弱引用证据供 `DataView` 原派发证明和 `DataSet.verifySaveJournal()` 消费。目录清理、共享保留均从 FileResource 枚举已解绑的原删除，再按应用、工具和文件键恢复。验证目录存在与缺失、共享保留、旧基线、错字段零读取、同键重建后重复丢回执。重开证据只适用于原 DataSet，正式服务合同仍按既有待核项执行。

手动存档与四文件发布共用同一文件历史能力。相同或不同候选编号均可重叠派发。迟到回执可改写后发状态，目录清理可删除未决版本，释放整个工作区会失去手动存档的原尝试定位。 [六项隔离证据](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-01.md#project-tool-history-attempt-ownership-20261125)

- 在 `packages/spark-data/src/query/file-resource-adapter.ts` 和 `data-view-source.ts` 核同一资源原目标的快照占用，从分配候选之前持续到原操作结算。提交、失败、核验和业务接收都须核同一原尝试。并发存档、发布、读历史及当前正文编辑分别按各自所有者处理。无权或未决时保留原定位，下一次操作只核原结果。
- 先落当前 DataSet 内的占用与原回查，在 FileResource 的正式文件键上从分配前到结算持有单次创建。同一文件第二条意图明确等待，不同文件沿各自状态。确认回执只接纳原捕获，旧空结果保留已确认的原版本。内存候选复用 `page-tool-file-operations.test.ts` 的正式装配夹具，联合 6 文件、155 项和类型检查通过。跨工作区与服务侧原尝试合同另行验收。
- 与已知共享工具引用的保留和原删除续办联合验证 7 文件、261 项。内存类型检查覆盖公共 FileResource、宿主文件操作、工作台和两个回归文件。待工作清单固定版完成后将两项作为同一文件归属阶段接入主仓，先跑受影响的 SPARK Data 包与工作台消费者，再跑根门禁及全量。
- 同 DataSet 快照前置占用、冻结的原提交身份和迟到回查结算已接入主仓。改前同视图、并行视图及迟到空回查三条失败，分配前失败可重试及不同文件并行两条通过。已修复版本的联合定向覆盖 261 项。根门禁与全量 772 文件、12,518 项退出 0，97 份输入指纹一致。 [主仓回归](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-01.md#project-tool-history-attempt-ownership-20261125)
- 在工具文件资源、`DevFileEditor.vue`、发布日志及工作台运行会话验证手动存档和发布的独立恢复。明确同一工作区、另开工作区、换人及应用切换的原尝试定位由谁保留。若跨实例只读回相同编号和字节，先以服务正式尝试合同确认归属，再展示提交终态。
- 在 `page-tool-file-operations.ts` 和工作台挂载删除入口核同一正式目标的正文、在途历史、待核验历史和已引用版本。首次解绑和文件清理均应受对应前置约束。隔离验待分配、已发未落盘、已落盘丢回执、明确未写、两种候选编号、已确认未接纳、关闭后独立重开和原来源失效。跨工作区与部署侧的原名冲突、引用保留、条件清理仍由正式服务合同证明。补齐前继续按本方案原待审范围处理。
- 清理续核涉及 `file-resource-adapter.ts` 前置占用状态、`data-view.ts` 已绑定来源的历史能力、`page-tool-file-operations.ts` 工作文件就绪校验和 `blueprint-workspace-dataview.ts` 的原删除入口。沿原 FileResource 与工作区租约，按应用、工具、basename 和工作版本筛选。蓝图 owner 在新查询回读后、本地暂存删除前同步复核。延续原未决蓝图删除时仍由原 DataView 结算。六条失败和跨工具对照共同通过 7 文件、268 项，Vue 感知的候选类型检查通过。固定版全量结算后接入主仓，先回归工作台、普通蓝图叶子删除、文件资源、归档、发布及其他来源消费者，再跑根门禁与全量。工作区关闭与服务条件删除仍继续核验。 [现有对照](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-01.md#project-tool-history-attempt-ownership-20261125)
- 2026-11-26 补实际工作台关闭和同认证域续办。待提交与结果未知共用当前文件历史 owner，工作区释放时保留相同原 DataSet，经既有认证指纹和应用范围核验续接。原文件上传发出一次，回执在关闭前或重开后丢失均只核原编号。将 2 条主仓改前红例加入同一文件归属阶段，候选联合 7 文件、270 项。物理写入安排在当前固定版全量结算后，与正式工具快照原字节读取共同回归。 [同工作区对照](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-01.md#project-tool-history-attempt-ownership-20261125) [发布原字节读取](plan-page-publication-scenario-proof.md#phase-two-publication-reading)
- 主仓已接入快照占用检查、原租约续办和发布原字节读取。联合定向 10 文件、302 项，SPARK Data 62 文件、1,463 项，SPARK App 13 文件、83 项通过。根和包类型、目标 ESLint 和 ClassModel 正式生成退出 0。根门禁和固定版 772 文件、12,531 项通过，99 份输入指纹一致。 [主仓证据](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-01.md#project-tool-history-attempt-ownership-20261125)

### 版本恢复的原工作文件与分项回执

- `useDevState.ts` 在异步读取原快照后复核原文件键、基线、草稿和未决保存，保留后来编辑。实际差异由原 DataSet 的 `saveRecord` 确认，零派发不进入已确认分支。相同正文返回未提交，`DevFileEditor.vue` 说明文件已与快照一致。
- 原工作台闭环回归覆盖零派发、读取期间新草稿、实际上传时后来编辑、相同文本和独立重开。继续使用当前文件 owner 和作用域。其他实例以及正式服务的原回执和独立消费另验。
