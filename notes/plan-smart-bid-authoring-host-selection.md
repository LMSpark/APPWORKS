状态：implementing

# SmartBid 正文编写宿主按正式工具身份选择

正文编写宿主由正式授权的 Page11 工具入口选择。项目和草稿参数用于确认本次业务输入。修订前，入口从同一路由推导“当前工具”和“预期工具”，D849 其他工具携带草稿参数时也会命中编写宿主。现行实现核对 D849 应用、D3 正式场景和 Page11 工具。当前实服及只读控制路径见[实施台账](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-02.md#d849-page11-authoring-host-20261125)。

## 实施范围

按本轮隔离授权落实正文入口选择。生产入口读取正式导航声明的主场景，URL 场景参数仅用于匹配同一次调用。`DynamicRouter` 已把当前节点的 `blueprintScenarioId` 写入配置页路由，真实 Page11 对照早已通过该装配链。先验工具身份再读项目与草稿，普通菜单行为另验。 [动态路由](../packages/spark-app/src/router/dynamic.ts#L881)

- `src/views/features/application/smart-bid/authoring/ui/entry/content-authoring-target.ts` 按已经实服核实的 D849、`smart-bid-authoring-page11` 和正式场景约束选择生产正文宿主。当前导航节点仍取经过发布路由解析的实际节点，并由现有正式发布回执复核。先判断实际工具是否承接编写能力，再读取项目和草稿输入。其他工具交给既有调用分派，标题或草稿参数不授予编写能力。
- 保留 Page11 普通菜单没有草稿参数时的现有行为。携带明确项目和草稿的正式调用仍使用当前会话作者，现有项目及作者常驻范围、运行实例绑定和离页守卫继续生效。显式注入入口的测试夹具仍按注入合同独立核对节点与工具。
- `tests/app/services/smart-bid/content/workspace/content-authoring-target.test.ts` 先补 Page19 与另一个同场景的已发布工具携带草稿参数的反例。覆盖 Page11 正式成功、普通菜单、缺项目或草稿、工具和节点冲突、其他应用、伪造作者与切会话。 `tests/app/services/smart-bid/content-authoring-host.test.ts` 用正式宿主分派优先级验证 Page19 保留配置宿主，并确认正文宿主仅查询本次合法项目和当前作者。

隔离的 4 项红例包括两个其他工具误选、URL 代替正式场景、Page19 的启动分派进入正文宿主。修订后两文件 73 项及根类型通过。用 Page19 自己的命令入口判定宿主，校验错误发生在任何场景读取前。主仓写入前核三处原文件指纹。当前实现范围到宿主归属，原草稿精确读取、原版本与回执仍按下列合同验收。

<a id="page11-original-draft-scope"></a>

## 原草稿精确查询与工作组件归属（工程已入远端，待部署验收）

- `content-authoring-target.ts` 将正式授权入口的项目、当前会话作者与目标草稿一并交给本次实例。沿 `content-authoring-host.ts` 与正式共享场景核字段名、主键、当前认证作者和同次范围。候选实现复用 `WorkingDraft@personalDraft` 的原查询 owner，在服务端按已核正式草稿行键取唯一、完整且可读的目标。现行发布版已核项目、当前作者及 `draftId` 联合等值查询合同。正文宿主在本次实例首次查询前为既有视图叠加已核原键，独立实例保持隔离，已有正式场景范围继续生效。
- Page11 工作规则的正文组件与取消动作应在目标确认后消费同一草稿行。已装配视图的当前行若与原键不符，重新核原证明或关闭操作。保留未保存编辑的离开保护。精确缺失、拒绝、部分读取和目标替换分别反馈。恢复原保存继续使用独立回执 owner。
- 用两个同项目、同作者的草稿做正反对照，变换顺序及分页，核真实标准表单、正文、取消与原保存回查。附会话、应用、项目和草稿切换、目标撤权、旧查询迟到及独立重开。普通菜单没有草稿时，当前阶段保持入口行为，同时核 Page08 正式项目与当前作者个人草稿选择的交接来源。工作规则变更经正式发布后重新验收。 [隔离对照](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-02.md#d849-page11-original-draft-row-20261125)

<a id="page08-to-page11-handoff"></a>

## 上游依赖 Page08 项目范围与个人草稿选择（待正式移交来源）

1. 在启动分派用正式 Page08 工具及授权节点接入原范围读取和移交宿主。核当前人的 `ContentProject@originalProjectScope`、阶段及独立头和基线读取。服务责任方先明确项目记录的空指针语义及正式命名视图。已有空字符串回包保留为待核数据，按合法 `null` 的对照验无历史项目。范围回查还须覆盖正文头所用基线与激活基线不同的项目，分别读取 `originalHeadBaseline` 与 `originalProjectBaseline`。冻结依据用 `originalFrozenBaseline` 与 `previousFrozenBaseline`。两版移交用 `originalHandoff` 与 `previousHandoff`，按同一项目、标段、轮次和阶段分别核正式任务签收。依赖及隔离断言见 [Page08 命名视图验收](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-02.md#d849-page08-working-published-handoff)。
2. 由现有数据空间和标准组件读取该项目下当前认证作者获准访问的个人草稿，并由用户选中正式行键。合同先核查多草稿排序、分页、无草稿和拒权，保留已有可访问入口。需要创建首份草稿时另核正式创建及回执。
3. 用正式授权的 Page11 导航入口传入项目和草稿原键，在新的页面实例重验项目、作者、目标和本次许可；既有草稿编辑失效时不自动转到其他行。依次验仅项目可读、自己两份草稿、同项目其他作者、路由直达、切域及迟到结果。Page08 范围回执单独验收。 [交接隔离证据](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-02.md#d849-page08-page11-authoring-handoff-20261125)

<a id="page11-save-receipt-concurrency"></a>

## 原保存回查的请求隔离（待正式回执合同）

- 先确认正式回执 owner 及查询权限。回查以项目、草稿、当前作者、原请求键和请求摘要定位；另核内容摘要及原期望版本。保留已保存、明确未办、未知及读取失效。回查命令保持只读。
- 单笔查看时明确后发查询替代旧结果的行为，同键连续操作应共享同一在途读取或明确提示等待。需并行对照时，优先验证原命名视图可派生独立 DataView，复用同一正式 owner 并随各自证明的消费结束释放。轮换、取消、授权变化后始终重新核原查询身份。不能把替代查询、被拒或部分结果显示为原保存未办。 [隔离对照](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-02.md#d849-page11-original-save-concurrency-20261125)

<a id="page11-save-version-readback"></a>

## 原回执与独立重开草稿的版本核验（待正式版本查询合同）

- 服务责任方先确认原请求回执、草稿正式行的可见版本字段，以及同一版本的内容是否可独立查询。原回执用于确认原笔提交。用本次 DataView 的精确行读证明核当前已保存版和内容，版本缺失、不可读、查询被替换或实例失效时，保留已核原回执及当前读取待确认状态。
- `content-authoring-script-host.ts` 固定当前查询证明、原行键、作者、版本和已保存草稿正文。通过既有 `decodeContentDraftPayload` 取得领域值，再沿 `content-draft-save-recovery.ts` 的规范化和摘要比较。相同版本与相同摘要共同支持一致结论。同版异内容应显示证据不一致，不同版只按已证版本呈现，同内容不足以确认该版。暂存编辑单独比较并保留，结果读取不提交任何写入。
- `content-draft-save-request.test.ts` 与 `content-authoring-host.test.ts` 覆盖同版对象与等价 JSON 文本、旧版及其他版同内容、缺版本、同版异内容、后续本地编辑、回执确认但当前草稿读取失败。另验独立重开、权限变化、旧结果迟到和下游按原保存版消费，核原请求零重发。规则呈现核三文件和已发布版本是否一致。 [隔离证据](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-02.md#d849-page11-draft-version-readback-20261125)
- 2026-11-26 复用现行个人草稿保存和生成候选已经读取的 `draftVersion` 字段来验证本地比较。实际发布宿主配原回执 DataView，覆盖同版对象、同版等价 JSON 文本、旧版同内容、另一版同内容、缺版本、版本不可读、同版异内容、未提交编辑八组。旧实现按当前编辑值比较且未核版本。候选从本次原查询固定正式行、版本与已保存内容，原版一致、版本差异、同版内容差异分别返回。本地编辑状态独立保留，缺当前版本只保留原回执。候选工作台 35 项通过，业务写入为零。接入范围限原比较函数、现有宿主和纯回归，已有工作台测试差异继续走受控实际宿主复验。正式历史版本的独立授权读取和服务原结果仍待落实。
- 主仓已接入，35 项实际宿主与 11 文件、148 项相关消费者通过。ClassModel 正式生成和实际构建分片核对通过，根 `verify` 与全量 772 文件、12,579 项退出 0，114 份固定输入指纹一致。提交 `c2a751164`。发布部署与原请求结果的独立读取继续按本节条件验收。

## 验收与后续合同

先在主仓记录 `git status` 和类型基线。定向用例取得红绿，运行正文渲染和工具配置相关用例，再跑 `pnpm run verify` 和 `pnpm run test:run`。以当前授权目录独立复核 Page11 原项目／草稿，核同键、当前作者和实例释放。Page19 仅复核正确宿主归属。实服烟测保持只读。

## Page11 候选预演的可选输入

正式工作规则仍通过标准按钮和当前宿主。原表身份三项全部缺省时按无指定原表预演，三项齐全才沿已登记原表 DataView 回读，部分缺失在查询前拒绝。单个已声明新增节点按一个条目传给同一候选比较与准备入口，数组继续走原身份约束。生产范围限正文宿主，实际工作工具回归使用原候选夹具。验证普通预演、单项新增、齐全与部分原表、失效会话和零保存。原保存回执及业务独立重开仍随 Page11 交付验收。

## Page11 与 Page09 按本次查询读取项目和依据

主仓当前的正文装配、当前头与分册策划、首候选准备、候选与已采用修订读取、固定基线递交事项分别转用 DataView 本次立即刷新结果。并行装配在各视图完成时取得结果证明，交给下游前复核整组。递交事项改变基线输入前使用既有的在途查询守卫。保留正式场景、模型、视图名、项目范围与读权限。用实际 Page11 按钮和 Page09 命令复现同键后继查询，验证失效后零下游查询、显式重试成功、全程零业务保存。正式发布与样本验收仍沿原合同。[现行链路和既有隔离证据](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-02.md#aw08-smartbid-project-obligation-read-20261130)

### 2026-12-05 原项目、修订和递交依据读取

- **实现依据与入口** Page11 的 `ContentProject@selectedProject`、`WorkingDraft@personalDraft` 和修订索引各自保留当次正式读取的身份与字段证明。首候选派发后续读取前先核本次项目头，分册策划先核本次生效基线。Page09 与 Page11 共用 `SubmissionObligation@originalBaselineObligations`，沿原项目和基线查询。参考仓 `f22cf9e83` 的 `BidProjectWorkbenchPage.vue` 保留项目与可选文档身份，同名 DataView 合同仍以 AppWorks 场景与源读取器为准。部署时沿原工具和授权节点验证。[原交付证据](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-02.md#d849-publication-scenario-proof-20261125)
- **回归结果** 改前 5 套中 7 个用例按预期失败。定版增验一条并行草稿未完成时项目首读被替换的情形。Page11 实际标准按钮在失效时不弹出结果、零递交事项读取，重新点击正常。Page09 正式命令在基线读取途中拒绝改变查询输入，原同键响应失效后不返回后继结果，明确重试可读。定版 28 套 408 项合并烟测，36.50 秒。根类型前后退出 0，定向 ESLint、架构、文件归位、文件规模、页面职责、AI 业务边界和 ClassModel 52 项通过。[改前复现](../artifacts/.responsibility-layout-implementation/smartbid-original-read-red.log) · [合并烟测](../artifacts/.responsibility-layout-implementation/smartbid-original-read-smoke.log) · [规则门禁](../artifacts/.responsibility-layout-implementation/smartbid-original-read-rules.log) · [定版文件指纹](../artifacts/.responsibility-layout-implementation/smartbid-original-read-fingerprints.txt)
- **仍待发布验收** 本批未操作实服。目标部署用当前个人授权节点独立重开 Page09 与 Page11，分别核个人草稿、当前头、所选基线和授权事项。读源缺失、撤权或同键后继查询时复查无下游读取；随后由同一用户显式重试，核该次结果。Page08 正式移交及候选采用条件提交仍依各自合同。

## 共享正式工具宿主分派

Page12–19 按正式发布工具 ID 进入已存在的标准动作、截止、知识、模型、作业或配置宿主。导航标题可变，同一工具在多个正式节点仍保持独立 PageRuntime。消除标题抢占后按原服务边界验 Page13 原请求、Page14 原截止和 Page15 两个普通菜单。普通菜单无项目时可开原入口，标准业务派发继续要求明确的业务项目及查询场景。场景、权限与已有业务命令来源由原责任层提供。 [验证记录](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-01.md#aw05-smartbid-formal-tool-identity)

## Page15 按原提交记录回查

两个 Page15 正式节点共用工具和已有项目会话。原问题登记与原复验两个标准按钮各自委托已有领域读取器，在相应 CheckFinding 命名视图按原项目、原请求键及适用版本正式查询，核原摘要与可见字段。仍缺项目或正式模型时保持本次入口原边界。验证原命令、正确及错误结果、完整零行未知、原键精确读取和零派发。正式场景及样本随逐页交付验收。 [唯一台账](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-01.md#aw05-page15-original-results)

## Page14 按原截止键回读

沿现有正式按钮、当前发布节点与本次 `PageRuntime`，以项目和 `deadlineRef` 读取 `SubmissionReconciliation@originalDeadline`。读取器拒绝缓存视图，并复用对账时间校验。宿主取得原时点和义务索引后，有正式渠道来源才按现有规则计算组合，缺来源时呈现已回读范围及待核原因。真实按钮回归覆盖同项目、错项目、本地时间及缓存来源，确认零写入。正式节点、视图登记和渠道证据仍按实服验收链核实。 [唯一台账](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-03.md#smartbid-page14-deadline-read-20261127)

同次读到的空字符串头指针和基准指针由项目数据及服务责任方明确发布合同。原保存回执须提供当前场景可授权的正式资源，以及按原请求身份和摘要回查的合同。工作三文件与已发布第三版差异走正式发布预检与审批，源稿差异和实服写入另按原目标验收。
