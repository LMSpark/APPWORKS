状态：implementing

# 企业应用授权核对原记录保存回执

本阶段核正第 2–3 层共用提交入口的本地反馈。申请、取消、重新申请和审核已通过各自场景进入同一记录提交函数。函数在 DataSet 仅返回失败或无实际变更时仍正常结束，调用者会进入成功分支。 [原对照](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-02.md#governance-directory-application-auth-20261125)

按本轮持续实施与隔离验证授权处理。两项红例均已复现，修订候选通过现有页面套件 14 项。实服状态机继续按下文核证。

## 实施与验收

- `src/views/features/application/enterprise-app-auth-application/model/enterprise-app-auth-application-model.ts` 保留当前 DataSet 的原视图和原行保存选择，核对总结果、唯一实际视图、记录新增或更新计数、失败分项以及当前原行未决状态。明确失败沿已有取消本地编辑路径。结果未知保留原提交和原范围。
- `tests/runtime/application/enterprise-app-auth/enterprise-app-auth-pages.test.ts` 使用挂载后的正式原 DataView、DataSet 和页面。空变更时验证共用入口明确无回执。原编辑被拒后核实际页面错误和零业务请求。回归正式新增、重申、取消、审核和未知保存等现有入口。主仓接入前核文件状态及类型基线，并运行目标测试、ESLint、依赖消费者、根 `verify` 及固定版全量。
- 2026-11-26 主仓接入完成，应用授权、正式导航授权、目录会话守卫及企业落地页 4 文件、57 项通过，目标 ESLint、差异检查、联合根门禁和 12,547 项全量通过，提交 `be46a60e4`。

审批语义、跨角色的正式请求键、原关系复用及独立回读仍沿已有服务前置。提交回执仅支持对该次 DataSet 的结算，实际应用能否使用由正式关系终态、个人导航和数据查询核证。 [服务合同与消费](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-02.md#governance-app-auth-operation-contract-20261125)

公共 `DataSet.saveRecord` 已入库，原申请、取消、重新申请和审核复用其单行结算。此入口只受理新增或修改，发现原键关联待删捕获时须在调用公共保存之前拒绝，保留本地捕获。用正式挂载视图加待删捕获验证零保存、零传输，以及现有各项正常提交和未知回执。

### 明确未应用时清理原批次草稿

独立申请、内嵌申请、撤回、重申与审核共用 `commitAppAuthRecord`。由 `DataSet.saveRecord` 按调用方明确选择，在释放本次单记录日志前，使用已有原批次草稿匹配和清理动作。明确未应用且原草稿仍相同时撤回原草稿；同键有后来编辑时，只结束可结算的旧批次并保留后来草稿。DataSet 未取得原批次、发生冲突、原提交仍未知时均不按行键清理。申请表单有同键后来草稿时保持打开，撤回与重申不给该草稿附带派发。其他 `saveRecord` 调用方默认行为保持原合同。测试覆盖上述各实际挂载入口、普通拒绝、无回执、既有批次冲突和未知结果零重发。服务端授权生效的条件与原请求仍待正式回读。

### 2026-12-05 第 03 包仅清理原授权草稿

- **复现依据** 在原场景、原 DataView 和实际挂载页面，六条动作分别等候已发原请求，随后编辑同键草稿，原请求返回明确未应用。修复前六条均丢失后来内容。另一用例在未取得新批次时丢失了同一视图中第二条草稿。参考前端 `1147b00ee` 的 `EnterpriseAppAuthApplication.ts` 原记录新增和 `EnterpriseRegistManager.ts` 按键办理支持原记录语义，`INITIALIZING` 也与可使用状态独立。参考流程和本地夹具均无法证明实服原请求键或审核终态。
- **实施** `DataSet.saveRecord` 增加可选 `discardNotApplied`。授权调用在释放原批次前沿 `matchesPendingDraft` 和 `discardSaveJournalNotApplied` 核原草稿，拦截同步重入，只释放本次已结算日志。同键后来编辑、其他行草稿和未知回执保留。独立与内嵌申请保持有草稿的表单。撤回和重申重试前核同行待提交内容，避免连同其他编辑派发。公共入口原有调用方仍按原默认行为结算。
- **工程验证** `pnpm run typecheck` 基线通过，改后根类型、SPARK Data 类型、定向 ESLint 和 `verify:arch`、`verify:placement`、`verify:file-size`、`verify:page-thin` 通过。定版合并烟测 6 套 282 项，80.43 秒。`pnpm --filter @spark-appworks/spark-data run test:run` 68 套 1667 项，63.69 秒。`generate:class-model-surface` 重新生成后直接核 `DataSet` 与 `DataSetSaveRecordOptions` 分片，`verify:class-model` 5 套 52 项通过。[合并烟测](../artifacts/.responsibility-layout-implementation/app-auth-draft-smoke-final.log) · [源码和生成分片指纹](../artifacts/.responsibility-layout-implementation/app-auth-draft-fingerprints.txt)
- **服务边界** 本批使用本地替代传输，实服读取、写入和部署均为零。正式验收仍需给出申请方与审核方共用的请求键、服务端原状态条件更新、审核方独立回读，以及申请方再次进入时可读的决定和意见。

### 申请方确认与工具交付

取消和重新申请共用原 DataView 的行读取证明。打开确认时保留原运行实例、原操作人和当次可读行，确认后复核证明和状态及写权限，再按原键提交。换人和同键重读的隔离反例必须在本地编辑前拒绝，保留旁支草稿。 [确认反例](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-01.md#aw01-app-auth-original-confirmation)

沿原生入口保留 47DA 主场景和 0221、C06D 伙伴场景。工具三文件承接列表、筛选、字典选项和动作，已登记的共享 `pagedata.json` 继续装配正式视图。申请弹窗沿原独立工作实例提交。验状态查询、标签和时间呈现、当前人范围、实例 CSS、失效确认、原记录修改以及新增申请后列表重开。 [工具交付](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-01.md#aw05-my-app-auth-page-tool)

### C06D 同键详情重开的待审范围

进入审核前沿现行待审列表取得本次原行证明，再由独立 `audit` 视图精确重开。重开结果须能证明同键、`PENDING`、现行发布企业范围和 `REQUEST`，各角色仍由当次正式查询许可裁决。范围证明缺失或失效时，意见草稿和决定都不得暂存或提交。审核期间同键后继读取替换原证明时，沿现有入口拒绝旧决定。核定 `app-auth-review.ts`、审核场景 `pagedata.json` 和实际 C06D 挂载用例。已用现行入口复现状态、发布企业和申请类型变化三组仍进入意见编辑，三组零业务写入。补齐对照后回归现行通过、拒绝、取消、未知回执和后续列表读取。服务正式条件提交、跨企业请求键以及审核终态沿原前置核证。 [现行隔离证据](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-02.md#governance-directory-application-auth-20261125)

### 2026-12-06 申请方新增回执丢失后的原提交核验

状态 `delivered`（独立和内嵌新增申请）。远端基线 `0be713a22983822275110198e49f4c6fb673475e`，已推送并回读 `590b0a105695f9a4fc04ea5dd4639a28c4d1827d`。独立与内嵌申请沿同一 0221 正式提交。原传输结果未知时保留原 DataSet、提交行键、批次与认证证明。详情弹窗内以及保留实例重新打开后，标准组件提供同一「核验原申请」动作，经 `verifySaveJournalAndRead` 只读原捕获。原来源终态不可用时仍保持待核验，读到目标行不能提升为已确认。拿到正式新增回执才交给现有结果页按正式键读取。明确未应用时仅按原批次清理本地未变草稿，后到草稿由数据层保护。换登录人、换原批次或释放实例时不核验。

首次接通反例确认，远端原恢复链经正式数据库 owner 的保存入口核验，读到匹配行后仍可能按原回执结算。第 4 层在同一 `verifySaveJournalAndRead` 入口新增 `requireOriginalReceipt`，由 DataView 使用正式 owner 的只读核验能力。通用接口目前可按键读现态，缺少原请求终态时保留待核验。申请方两个入口明确使用该合同，审核只读对照也核期望结果。其它消费者的行为、正式服务前置和迁移面归 SPARK Data 台账继续逐项核定。回归包含正常正式回执、本地丢回执原键核验及认证变化。实服仅使用已获准登录和正式导航。

- **改前证据** 实际挂载的两个申请入口均缺核验动作。试接原入口后，定向输出显示按原键查到匹配行即继续刷新表单、读取关系并显示新增回执。一次全入口切换对照还发现 22 项既有用例按相同推断结算，涉及正式数据库、报表、库表目录、工作流和审核。按消费者的正式回执合同逐批迁移。 [两条改前反例](../artifacts/.responsibility-layout-implementation/e-original-receipt-verification-release/baseline-receipt-red.log) [公共入口对照](../artifacts/.responsibility-layout-implementation/e-original-receipt-verification-release/candidate-receipt-combined.log)
- **烟测证据** 申请、审核和既有消费者的定向合并为 8 套 568 项，SPARK Data 为 67 套 1670 项。领码科技 `wangtao` 以定版前端进入两路正式申请页。隔离样本模拟原发一次后丢回执，两路各按原键只读一次，同键匹配仍待核验，写入均未重发。申请业务行与写入没有向实服转发。 [合并回归](../artifacts/.responsibility-layout-implementation/e-original-receipt-verification-release/candidate-original-receipt-combined-final.log) [浏览器证据](../artifacts/.responsibility-layout-implementation/e-original-receipt-verification-release/original-receipt-browser-20261206085924857-proof.json)
- **阶段出口** 根 `verify`、ClassModel 52 项、文档门禁和生产构建通过。生成并核对正式只读核验能力及调用选项。定版树 `ebf95071e56779a326f07ae9103c117108accfa1` 含 10 个源码与测试路径、19 个生成路径。独立部署、真实丢回执和服务端按原请求回终态继续待验证。 [根门禁](../artifacts/.responsibility-layout-implementation/e-original-receipt-verification-release/candidate-original-receipt-verify.log) [远端回读](../artifacts/.responsibility-layout-implementation/e-original-receipt-verification-release/remote-delivery.json)

### 2026-12-06 撤回、重申与审核的原提交核验

状态 `delivered`。基线 `590b0a105695f9a4fc04ea5dd4639a28c4d1827d`，已推送并回读 `e0e4cbad79f70d7369719e50164d633220d249ea`。申请方取消及重新申请沿 47DA 列表的原 DataView 和原关系。审核方通过及不通过沿 C06D 的 `audit` 视图。改前两个宿主保留未知捕获，只提供结果提示，审核关窗后失去办理面板。本批将新增申请已使用的严格回执核验归到授权模型，由新增、申请方更新与审核共享。核验前后复核各自捕获的会话、原 DataView、单记录批次和键。应用关系现态由原结果页独立回读，审核和申请方各自的原权限检查继续执行。

- 我的申请工具提供核验原申请入口。审核工具在办理窗和关闭后的列表均提供核验原审核入口。同一批次待核时不发起其它办理。未知期间关闭审核窗仍保留原批次与当前提示，明确未应用由 DataSet 按原捕获清理，保留随后编辑。
- 回归两种申请方决定、两种审核决定、审核关窗后待审列表变化、会话变更零读取、同键现态不被用于确认原提交及零写入重发。沿用新增申请的两个入口及原结果视图回归。正式浏览器入口使用领码科技授权登录，本地替代业务请求和丢回执。跨企业真实终态及条件提交依正式服务契约继续验收。
- 工程烟测以实际挂载工具复现四条原入口都缺核验动作，改后六项定向通过，覆盖原新增申请两个入口与本批四项更新，八套合并共 571 项通过。核对重新登录不发新读取，原结果未证实时保留原批次，无结果卡及额外写入。[改前复现](../artifacts/.responsibility-layout-implementation/e-app-auth-update-receipt-release/baseline-update-receipt-red.log) [合并回归](../artifacts/.responsibility-layout-implementation/e-app-auth-update-receipt-release/candidate-update-receipt-combined.log)
- 实际浏览器使用领码科技 `wangtao` 进入「我的申请」和「申请列表」。本地样本分别模拟取消、重申、通过及不通过写入后丢回执，每次各读一次原提交键，四次均待核且零重发。拒绝对照关闭办理窗，原记录离开待审列表后仍从列表的核验入口读同笔。实服申请行读取及写入为零。[浏览器证据](../artifacts/.responsibility-layout-implementation/e-app-auth-update-receipt-release/update-receipt-browser-20261206091854486-proof.json)
- 根 `verify`、ClassModel 52 项、文档门禁和生产构建通过。定版树 `1e746844d9ddfb1d5c0a3a152c5ce0a23bc61235` 含 9 个源码与测试路径及 4 个生成路径。实际跨企业原请求终态、服务端条件提交及独立部署验收仍依正式服务契约。[根门禁](../artifacts/.responsibility-layout-implementation/e-app-auth-update-receipt-release/candidate-update-receipt-verify.log) [远端回读](../artifacts/.responsibility-layout-implementation/e-app-auth-update-receipt-release/remote-delivery.json)
