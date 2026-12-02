状态：implementing

# 配置页发布前场景校验与发布版本独立重开

配置页切换发布指针前，要用本次捕获的工具规则和正式场景证明完成绑定校验。指针切换后，原版本在发生后续场景编辑时仍应独立重开。D849 的现行证据、失败样本和对照见[唯一实施台账](archive/ledger/ledger-history-part-02.md#d849-publication-scenario-proof-20261125)。

已批准按现行合同持续实施和隔离验证。阶段一和阶段二可实施子项的实际状态见下列各节。实服发布和重开按正式测试对象及服务合同验收，尚缺合同的子项保留对应门槛。

实施基线为主仓 `main`，两处实施文件无既有修改。改前 `pnpm run typecheck` 退出码为 0。

## 阶段一 先把绑定错误挡在首个快照之前（原用例隔离通过）

- `src/views/features/application/application-function-management/ui/page-design/use-page-design.ts` 在捕获三文件与全部场景来源之后、尝试首个新快照之前，打开独立 PageRuntime 并调用 `materialize()`。按捕获来源分别复用 `assembleLowcodeRuntimeScenario` 和 `assembleLowcodeRuntimeDataSetPlan`，使用同一规则、主场景与附加场景、应用执行域。成功、失败及目标失效都释放验证实例，发布继续使用原捕获文本。
- 既有已确认指针回读及原快照的待核验记录先按原 journal 和捕获摘要处理。原尝试的只读核验独立于新发布校验。只有准备新增快照或提交新发布指针时才要求本次捕获通过校验。校验失败报告具体场景、模型和视图，保留已有原回执及正式发布指针。规则或执行域变化时停止新增派发。
- 在实际触发 `usePageDesign().actions.saveDelivery()` 的 `tests/app/dev/use-dev-state-page-data-history.test.ts` 增加前置回归。用第一版 pagedata 和第二版 Dataset Plan 各复现缺命名视图，断言零新快照和零指针写入。覆盖有效主、附加场景、局部键、模型注册名与内部表键不同、验证期间规则变更及原快照回执核验。`tests/app/services/page-design-inline-delivery.test.ts` 继续作为工作文件交付回归。视图结构校验通过后，正式宿主及业务动作另按实际入口验收。
- 改前在正式发布动作的隔离用例中，两种来源均在视图缺失时写入快照并切换指针。改后两个反例均在首次写入前停止。有效绑定、规则变更、原快照核验及旧发布恢复一并纳入回归。定向验证共 6 文件 159 项通过。
- `pnpm run verify` 退出码为 0，`pnpm run verify:page-design` 共 11 文件 267 项通过，`pnpm run test:run --maxWorkers=4 --silent --reporter=dot` 共 772 文件 12,366 项通过。真实发布与独立重开待后续验收。 [实施证据](archive/ledger/ledger-history-part-02.md#d849-publication-scenario-proof-20261125)
- 本阶段现有目标失效保护已补齐 Web Lock 入场。实际发布宿主的浏览器锁回调延后时，离开守卫仍认为没有交付。面板卸载而父蓝图实例保留时，获锁回调仍尝试原指针写入。`use-page-design.ts` 从申请时持有交付状态，沿用原锁、文件 owner 与回执入口。两条改前反例失败，改后覆盖强制卸载零文件及零指针、拒锁释放及正常重试。工程入库 `95631b630`，实服继续按本案原验收范围。 [隔离与入库证据](archive/ledger/ledger-history-part-01.md#aw01-publication-lock-ownership-20261128)
- 后续隔离复核发现，场景快照已派发且响应丢失时，若捕获摘要改变，现有发布日志允许打开替换意图并覆盖原场景快照待核记录。阶段一已有用例覆盖的是工具快照和指针恢复。场景快照的这一分支加入下述独立修订，涉及日志服务和恢复入口，待批准。 [新增对照](archive/ledger/ledger-history-part-02.md#dataset-publication-file-contract-20261125)

<a id="phase-one-standard-bindings"></a>

### 阶段一补充 标准绑定覆盖与命令派发顺序（主仓隔离验收通过）

- 用同一标准绑定遍历覆盖已证实的配置位置。`packages/spark-data/src/node-tree/spark-node-tree.ts` 明确遍历 `r-button` 宿主命令的 `resultDataViewKey`、`r-filter-expression` 的 `columnDataViewKey` 和 `inputParameterDataViewKey`、`r-value-function` 的 `inputParameterDataViewKey` 和 `publicParameterDataViewKey`。普通数据动作只在 `props.on` 事件值、`onXxx` 回调、受支持的一层处理器数组、动作 `then` 和 `confirm` 的 `onConfirm` / `onCancel` 分支遍历其声明视图。标准按钮的宿主命令续接动作也核各自结果视图。任意业务 JSON、命令输入和普通静态选项保持原语义。保留已要求完整键的字段合同。`collectDataViewKeys()` 与 `PageRuntime.materialize()` 继续共享遍历，使未声明场景和已声明场景内的缺视图分别在原入口失败。发布代码沿用原有物化入口。
- `packages/spark-component/src/page/actions/action-executor.ts` 对声明了结果视图的宿主命令，在派发前确认本次运行实例中的有效视图。异步返回后确认仍是同一视图才投影。已发布配置和动态入口同样走这条命令边界。已调用后发生目标失效的结果保留原命令回执语义，不重发命令。不带结果视图的宿主命令沿用原合同。
- `packages/spark-project-model/tests/page-runtime.test.ts` 验证实际属性位置、完整与局部键约束、隐藏在普通数据内的同名字段及有效绑定。`tests/app/dev/use-dev-state-page-data-history.test.ts` 通过实际发布入口覆盖两种场景来源，在缺有效绑定时断言零快照、零清单与零指针写入。`tests/ui/component/zero-code-events.test.ts` 恢复原两项宿主命令用例的正常收集，再覆盖缺结果目标时零调用、有效视图正常投影、迟到结果不进入替换后的视图。先用 Vitest 列表确认用例均被收集，再按阶段验收。 [隔离对照及消费者](archive/ledger/ledger-history-part-02.md#page-publication-standard-bindings-20261125)
- 发布动作的改前隔离矩阵已经定位全部五个漏检位置，两个来源各五项，均到达工作清单、快照和指针提交。改后每项须拦住首个写入。正常对照保留原完整流程，并回归第 14 包的实际提供方和接口页面，确认配置同伴场景和接口主场景的三个正式参数视图仍可用。 `tests/runtime/page/api-provider/api-pages.test.ts` 覆盖实际消费者的宿主装配及操作。
- 实际渲染器对照验证普通事件的 `refresh` 和按钮 `then` 结果视图。将有效分支、缺视图分支与宿主能力对照加入 `tests/runtime/page/runtime/page-model-view-binding.test.ts`，发布入口验证至少一条事件绑定及一条按钮续接绑定在首个快照之前失败。当前普通事件上下文提供数据与导航，`r-button` 内置命令和脚本按已注入宿主能力执行。普通事件若需要取得命令能力，由现有宿主合同另审。SmartBid 16 份仓内规则的 84 处宿主命令均为内置按钮，使用其现有输入及结果展示方式回归。 [事件与续接证据](archive/ledger/ledger-history-part-02.md#page-publication-standard-bindings-20261125)

<a id="phase-one-script-preflight"></a>

### 阶段一补充 工作脚本可编译性与正式初始化（纯编译主仓隔离验收通过）

实际发布入口的两种场景来源都能切换到语法无效的脚本，独立重开确认快照字节后由渲染器报错。语法可编译而初始化失败时，渲染器会发出独立诊断，仍可显示内容。 [六组隔离对照](archive/ledger/ledger-history-part-02.md#publication-script-preflight-20261125)

- 在 `packages/spark-component/src/page/createSandbox.ts` 复用唯一的函数名提取、脚本包装与编译逻辑。将编译和绑定实际 PageContext、执行脚本分开。发布前只编译捕获的原始 `script.js`，编译产物在该次诊断后释放。不求值顶层语句，不调用 `__init__`，不接业务数据或宿主命令。页面模型包保持现有下层依赖方向。
- `use-page-design.ts` 在现行 `validateNewPublication()` 内使用组件包正式入口。失败归属具体工具和 `script.js`，在新增快照、工作清单或指针提交前阻断。原尝试的只读核验沿原捕获处理，原结果由原回执确认。公共入口如需调整，连同导出、消费和规则门禁一并评审。
- 两种场景来源分别核零无效写入、空脚本与正常脚本发布、捕获摘要变化及原核验。用带可观察初始化的正常脚本证明发布前零执行，并由独立渲染确认只运行一次。针对需要初始化才能工作的正式页面，按业务合同核 `init` 诊断、数据已就绪、动作可用和失败呈现。已有发布证明和正常渲染入口分别复验。

<a id="phase-one-runtime-initialization"></a>

#### 运行态补充 启动查询已接入，动作继续按业务合同验证

`afterLoad` 继续表示定义已装载。渲染器在初始化失败时呈现诊断并停止本次自动查询和自动选择。PDF 目录的原查询由已有宿主在定义装载后独立启动。页面发布预检、运行初始化和业务动作按各自阶段验收。 [输入和 PDF 消费者证据](archive/ledger/ledger-history-part-02.md#page-runtime-initialization-readiness-20261125)

按需场景可以先装配，查询仍由原调用方触发。启动自动读取和选择只处理非按需场景。Excel 预装配对照与接口元数据的正常读取均纳入回归。

- 审查 `SparkPageRenderer.vue` 及实际消费者。依赖初始化输入或宿主连接的查询与操作，在本次调用成功前保持待就绪，失败时显式呈现。正式作用域输入优先由 PageRuntime 传给数据空间，DataView 保留参数与原权限检查。页面功能合同决定哪些读取独立有效，保留无脚本及已明确可独立加载的原入口。
- 核同一实例初始化挂起、明确失败、成功、迟到结果、换执行域、手动刷新、重复进入与独立重开。验证依赖查询及宿主命令派发次数，保留只读恢复与原保存回执。PDF 先核目录可读与宿主操作前置各自合同。与发布端的纯编译检查分开验收。

#### 本次调用的标准宿主命令准入

在 `SparkPageRenderer.vue` 使用同一渲染调用持有脚本初始化状态。向标准按钮提供的命令能力在初始化挂起或失败时拒绝，结束后仍核该调用未失效。脚本自身的连接能力和独立宿主查询沿当前入口。

`capability-keys.ts` 提供包内准入读取，`RendererButton.vue` 据此禁用依赖宿主的内置命令。使用真实 Page11 规则回归初始化挂起、失败、成功及旧实例退出。验证点击等待期间和失败后零业务调用，成功后手动一次，脚本原连接仍完成，未注入宿主及其他独立动作保持各自合同。联验运行绑定、标准事件、PDF 及 SmartBid 原消费者。涉及 ClassModel 的声明以正式生成结算，继续执行根门禁和阶段回归。

## 阶段二 让独立 Dataset Plan 随发布指针固定

<a id="phase-two-pending-scenario-attempt"></a>

### 2A 已有场景快照的原尝试恢复（主仓隔离验收通过）

- `src/platform-adapters/page-tool-publication.ts` 的 `open()` 在调用、摘要或基线变化时，同时核已有工具和场景快照的待定状态。新意图不得覆盖待核记录。明确未写后按原目标处理，未知只核验原版本及摘要。已有成功指针和同摘要续办保持原行为。
- `src/views/features/application/application-function-management/ui/page-design/use-page-design.ts` 沿当前人、应用、节点和场景 FileResource，支持原尝试查询与新工作稿独立。工作稿改变后用日志原定位取得同编号快照并校验摘要，不自动续写旧稿或切换新指针。原目标不可读时保留未决。原指针回执和场景快照回执分别展示。
- `tests/app/services/project/page-tool-publication.test.ts` 和 `tests/app/dev/use-dev-state-page-data-history.test.ts` 覆盖工具已确认、场景落盘但响应丢失、工作稿变化后重开、原编号零重复上传。再验正常续办、换人换域、文件不存在或字节不符。服务责任方确认前不把精确读取失败解释为明确未写。

<a id="phase-two-publication-fields"></a>

### 2B 确定发布版 Plan 的存储合同（待正式存储合同）

- 保留设计器在 `DataSet/{scenarioId}.dataset.json` 写独立工作文件的现行合同。候选方案利用现有文件版本的正式写入、目录和精确下载能力，在受控的应用及场景目录保存发布版 Plan。既有 `<applicationId>/SysForm/<scenarioId>` 路径已有 pagedata 版本依据，Plan basename 的目录归属、权限、保留期限及删除保护仍待部署证明。候选路径只在服务确认后落地。不能把工作目录 `DataSet` 直接传给要求应用路径前缀的快照入口。
- 当前发布恢复锁按企业、用户、应用和节点隔离。不同发布节点可以共享场景，不能依赖该锁分配共享场景版本。由文件服务证明同目标并发创建的阻止覆盖、原名称、冲突及原结果回查。优先核对用内容 SHA 确定不同文本的独立目标是否受现行文件合同支持。若仍用编号版本，须证明并发分配可拒绝或可精确归属。摘要只能验证内容，还需按文件 owner 确认读取权限和发布引用保留。
- 新增文件责任层前置。参考 V1 multipart 存在性检查与写入分离，参考 V2 可按冲突另名保存且返回相对路径，当前前端使用旧绝对路径回执校验。阶段 2B 实施前须确认部署端点代际、目录 `pathCode` 或权威路径、预期名冲突的实际响应、ACK 的命名空间以及 stat/下载是否读取同一对象。已上传后的回读拒绝保留原定位及待核验状态，只有具备明示未写证据才清除原未决。`src/platform-adapters/api/design/lowcode-design-file-upload.ts`、`src/services/project/page-tool-file-dataview.ts` 及工作 Plan FileResource 的回执分类另行补充审批，沿已有传输和历史状态验证。内容摘要目标须同时证明同字节并发可精确识别、原发布引用在删除或目录调整后仍可读。 [存储和回执对照](archive/ledger/ledger-history-part-02.md#publication-file-storage-and-receipt-20261125)
- D849 可见的 14 份清单均为第一版，原文 12,893–12,899 字节。Page11 有效重建 Plan 为 437,978 字节，旧内嵌候选约 503 KB，可用于与独立快照方案比较。文件上传源码合同未声明部署网关的容量及保留期限。实服需记录单场景、多个场景的大小和路径、无覆盖或重命名结果、独立冷读及不可删除约束。若正式文件合同不能支持独立快照，再复审原文进入 manifest 的容量及方案；这项变更须明确批准。 [既有容量样本](archive/ledger/ledger-history-part-02.md#d849-publication-scenario-proof-20261125) [文件与路径复核](archive/ledger/ledger-history-part-02.md#dataset-publication-file-contract-20261125)
- `src/platform-adapters/data-space/runtime-data-set-plan-file.ts` 承接正式 Plan 文件的工作与快照职责，复用 `src/platform-adapters/lowcode-runtime.ts` 现有文件存储和作用域检查，使用 FileResource 对原目标取回执。`src/platform-adapters/page-tool-publication.ts` 定义已确认的快照定位、场景 ID、原字节 SHA 和 `contentHash`，不在浏览器恢复日志另存 Plan 原文。已有第一版 pagedata 仍按原证明解析。盘点现存第二版记录对应原字节来源，取不到原内容时显式报告恢复缺口。
- 当前发布入口已通过原 FileResource DataView 读取独立 Plan。每次读取重新取得文件正文，复核应用作用域、原字节 SHA-256 与 `contentHash` 后才进入正式模型装配。本地共用读取路径已收敛，独立不可变快照、保留周期和正式重开仍依赖服务存储合同。
- `packages/spark-app/src/router/page-runtime-pool.ts` 将该版本证明传给原装配入口。`src/platform-adapters/data-space/lowcode-data-space-runtime.ts` 核原文件字节、场景及发布摘要后装配，模型身份及当次权限仍经正式服务。`use-page-design.ts` 在所有快照获确认后再保存 manifest 和蓝图指针。多节点评估同一场景、相同与不同 Plan 字节、确认回执丢失、无权读文件及明确已损坏。
- 验收至少要有一次当前人、当前正式发布指针下的冷读，核实际下载或权威内容摘要。仅新建 PageRuntime 仍可能命中浏览器中的原版本缓存。保留温缓存对照，证明文件消失、被替换或读取许可撤销可在冷读中观察，避免用已缓存且 SHA 正确的文本推断存储仍存在。
- 独立重开时，同时验证发布绑定的字段身份以及本次查询许可。隔离对照固定同一发布指针与全部 proof 字节。没有显式字段投影的第一版 `pagedata` 会把同名替换当成旧字段，删字段、改别名也可能显示正常空态。显式投影会拒绝旧字段替换、改名、改类型和删除，且可继续读取旧字段。第二版 Plan 对未使用的新输出字段也会拒绝整个场景。 [独立重开对照](archive/ledger/ledger-history-part-02.md#publication-field-projection-evolution-20261125)
- 以发布时的正式模型和字段 ID 证明原查询所需字段，覆盖组件绑定、命名视图查询、关系、入参及正式模型约束。第一版旧记录缺显式投影时，由原版本正式元数据证明绑定，或经批准重新发布。第二版缩小校验范围前，须确认服务接受原字段投影，新增未使用输出不影响重开，原字段身份、别名、类型变更或删除在业务查询前明确失败。旧引用仍有效时，空查询和不可读字段分别按当前 DataView 合同呈现。模型责任层提供影响原引用的变更与处置合同。
- 模型结构写入继续由原元数据 DataView 核权、提交和回读。字段别名、类型、计算名称和计算字段删除保留现行工作配置检查，并由平台确认正式发布依赖的权威判定及完整性。浏览器可见工具的预检查仍有并发窗口。校验需覆盖共享场景和保留的正式发布版本，依赖不可核验时停止结构变更，拒绝结果遵守当事人的依赖明细权限。 [结构写入对照](archive/ledger/ledger-history-part-02.md#publication-model-field-write-20261125)
- 来源替换、列映射和来源同步删除也纳入正式发布依赖核对。先明确旧发布是否可以跟随同模型的来源替换，以及底层列变化但字段 ID、别名和类型保持时的兼容条件。由正式服务证明实际查询落到的来源及当次权限。验首开、保留实例刷新与按旧指针冷开，覆盖只换来源、底层列重映射、仅旧发布引用的字段删除三类。 [模型来源隔离证据](archive/ledger/ledger-history-part-02.md#publication-model-source-evolution-20261125)
- `tests/app/services/project/page-tool-publication.test.ts`、`tests/runtime/auth-nav/data-space/lowcode-data-space-runtime.test.ts`、`tests/runtime/auth-nav/data-space/cache/runtime-file-cache.test.ts` 与 `tests/runtime/page/runtime/page-model-view-binding.test.ts` 覆盖工作 Plan 变更后旧发布独立冷开、两旧版解析、校验失败时停止、会话切换、原结果恢复和正式规则绑定。相同正式节点分别打开两次，核真实访问和新实例消费的发布证明。

<a id="phase-two-publication-plan-behavior"></a>

#### 2B 补充 保留工作场景的查询合同（待发布版 Plan 存储合同）

- 2026-11-27 推进窗口。v1 新生成时阻止非空的视图默认查询上下文和独立排序，报出场景、命名视图及原成员。空对象和空排序可生成，原存 Plan 按原格式读入。实际设计路径确认派生错误会打断已成功的工作场景保存回执。本批在 Plan builder 声明这两类已识别的类型化格式错误，经 `spark-data` 原入口导出，设计会话保存结束回调只将该类错误留在现有 Plan 续办状态。其它写文件异常仍经原失败合同。验收覆盖包级反例、零派生写入、成功元数据不重放和工作文件重开。正式新格式仍须分别表达工作配置和当次输入。
- 定向反例改前三项失败，修订后 Plan 包与设计链 57 项通过。设计会话目前依赖尚未单独入库的 Plan 续办实现，不能只提交生成器，否则已有工作场景的成功保存会在当前 Git 基线被导出失败误报。源、消费者与原续办实现待一起按已确认的归属结算。

第二版可通过绑定预检及指针回读，独立重开后仍可能丢失已声明的查询上下文、初始过滤、自动加载和字段范围。常驻范围、可替换过滤和本次调用输入有独立责任。 [五项隔离证据](archive/ledger/ledger-history-part-02.md#publication-plan-query-parity-20261125)

- 核 `packages/spark-data/src/runtime-data-set-plan/builder.ts`、`compiler.ts` 及其文件类型、解析器。在一个明确的 Plan 版本中保留可持久化的场景查询配置、视图常驻范围、初始过滤、已声明输入、投影、选择和编辑设置。运行期查询结果、在途状态及权限凭据仍由本次 DataView 持有。对现行格式无法表达的配置，生成和新发布阶段明确报场景、表、视图及成员，先停在持久写入之前。
- 由 `src/platform-adapters/data-space/lowcode-data-space-assembler.ts` 及两条实际装配入口核正式模型和 owner 相等性。补查原表级 `api / crudConfig`、局部文件、命令及只读投影的可表达范围。正式字段或 owner 由各自真源装配，配置不授予权限。已有第二版继续按原指针回读并核当前合同。缺原定义或不能安全恢复时单列证据，修订及重新发布按具体范围批准。
- 工程验收沿实际 Plan 生成、发布动作和独立重开，断言首个查询、重新筛选和清空筛选、调用输入覆盖、请求字段、自动加载及失败原因。用生产查询适配核请求，补第 14 包提供方和数据空间设计实际消费者。涉及保存的视图另核提交策略、原分项回执及按键回读。校验使用隔离装配，正式发布验收依测试目标和授权单独执行。
- 已存 Plan 用于新发布时，按原场景 owner 的当前 `savedText` 复用 SPARK Data 的显式请求列校验。原定义在首次读取、异步装配或指针派发前才取得时，都在下一次新写前核验。已确认的快照和原结果沿各自回执读取。Plan 哈希和布局文件名无法证明工作定义的来源，跨会话关联继续按正式合同核验。 [实施证据](archive/ledger/ledger-history-part-02.md#runtime-plan-publish-working-fields-20261127)
- 隔离修订把显式请求列、非空查询上下文、独立排序和可替换初始过滤纳入同一 Plan v1 保真检查，由现行生成器与新发布共用。现行格式的 `filter` 会还原为常驻范围，只保存 `scopeFilter`。保存元数据成功后遇此类错误则保留原回执和 Plan 续办。验原有请求列对照、常驻过滤生成、发布三个时点的零后续写入及已发原回执回查。真实服务格式扩展和版本关联按本节原合同继续。 [隔离证据](archive/ledger/ledger-history-part-01.md#aw05-plan-view-default-parity)
- 可先修当期格式可表达的选中行级联。仅调整 `builder.ts` 中未声明来源字段及操作符的值，按本地 DataView 同一合同生成 `In`，保留已有正式版本的读取规则。通过 `runtime-data-set-plan.test.ts` 的生产生成、独立装配和子查询消费验证两条正对照和一条失败例。隔离联合 28 项通过。接入主仓时回归包级、Plan 宿主及根门禁，其他可表达性工作按本节继续。
- 2026-11-26 已按上述范围接入主仓。改前根类型、两个目标文件指纹及工作树状态已核对。SPARK Data 包类型、62 文件 1,466 项包测试，正式装配、保存、发布和 API 提供方 5 文件 185 项，及两个变更文件 ESLint 通过。固定联合版根门禁与 12,547 项全量通过，提交 `250b92466`。
- 命名来源字段的运行时类型仍待 Plan 语义承接。以同一个 JSON 字段作对照，数组值加显式 `in` 会正常派发，省略时会停在子查询之前。等同表达需要同时保留正式显式操作符及原 `DataSet` 对实际输入形状的默认规则。 [扩展对照](archive/ledger/ledger-history-part-02.md#publication-plan-query-parity-20261125)
- 现行正式 Plan 文件只接受 schemaVersion 1。生成器将命名来源缺省写成 `Equal`，编译器处理 `GetDependValue` 时要求显式 `Equal` 或 `In`；现行独立文件合同未登记可读取的运行时选择表达。先核服务生成、接受及重开该语义的正式格式，旧版显式操作符继续按原合同解析。 [Plan 文件类型](../packages/spark-data/src/runtime-data-set-plan/types.ts) [级联运行规则](../packages/spark-data/src/dataset.ts)
- 现行工作视图明确声明 `contains` 时，旧生成器仍写成 `Equal`，取得了错误 Plan 的保存回执。阶段候选在原 builder 保留格式支持的 `eq`、`in` 和缺省行为，对显式不支持的操作符在申请文件视图前报出场景、目标视图和字段。数据空间实际设计会话的后续 Plan 生成对照证明原入参保存回执仍可消费，重试不重发元数据且不写错误文件。包及实际宿主两项改前失败、候选共 46 项通过。使用旧版显式已支持的操作符及既有 Plan 消费对照。
- 2026-11-26 已接入主仓。联合 7 文件、190 项隔离通过。首次根门禁定位到试验夹具直接赋值只读场景对象，改为显式派生当前测试配置后，包及设计宿主 46 项和根 `verify` 均通过。重新生成并核对 ClassModel，生产构建已收录 Plan 变更分片。正式调用入参、可替换过滤、自动加载和静态投影继续根据各消费合同验证。
- 固定版全量 772 文件、12,571 项通过，107 份输入指纹一致。生成器及包回归随 `1cfe16c14` 入库。该提交的宿主测试块同时含先前待入库用例，后续 `eb4353d5e` 将该宿主文件恢复至已提交基线。完整宿主回归和既有续办用例保留在工作区，其文件指纹一致。
- **查询输入级联补充。** 读取当前企业模块授权的正式工作场景，原应用视图按当次选择向 `Base_NavigationInfo@default` 提供 `queryContext.applicationId`。Plan v1 成功生成并解析后仍持有 `SysId = GetInputParam(applicationId)`，但依赖为空。尝试在 v1 目标视图直接补 `inputBindings` 被正式解析器拒绝。设计宿主的隔离对照证明已有代码可以保存这类不完整 Plan。
- 下一切片在原 Plan builder 拒绝 v1 无法表达的显式查询输入级联，提示场景与目标视图。普通过滤和明确的空输入绑定继续走既有生成逻辑。设计宿主保留已确认的原元数据提交，后续生成待处理，原文件保持。只改生成边界和包回归，设计宿主继续沿原保存阶段测试。实际注册对照和设计宿主联合候选 48 项通过。现行工作场景照原合同读取，正式新格式仍需支持选中值、输入目标和运行上下文。
- 2026-11-26 查询输入级联防错已接入原 builder 及同组包回归。目标 ESLint、包类型、差异检查退出 0，ClassModel 通过正式生成。SPARK Data 62 文件、1,468 项和实际设计、装配、发布及系统消费者 8 文件、165 项通过。根 `verify`、全量 772 文件 12,573 项退出 0，107 份固定输入指纹一致。提交 `9dd2351d0`。
- **手动级联的下一项防错。** Excel 导入版式的 `Base_ImportData_Config@layoutChildren` 由真实面板按原根对象主动查询。原登记级联明确禁止自动刷新。实际登记经 v1 生成再重开，父结果变化时立即向子 owner 派发条件；保留原级联的对照直到面板式手动刷新才派发，两个请求的过滤都为同一原父键。共享物理表选择器的数据库→视图也声明手动，恢复专题另外两条手动级联已受查询输入防错保护。后续仅对新 v1 生成拒绝明确的 `autoLoad: false`，已有 v1 解析和正常自动级联沿原合同。生产生成器的候选和整份包测试 15 项隔离通过。接入门禁包括 Excel 布局、业务对象选择器、DataSpace 设计及发布消费者。
- **接入验收。** 主仓生成器已拒绝显式手动级联的未保真 Plan。包类型、目标 ESLint、差异检查及正式 ClassModel 生成通过。包 62 文件、1,469 项和实际消费者 8 文件、132 项通过。实际登记与设计宿主的 50 项隔离验证证明两次生成均未写派生文件，原确认元数据保存只派发一次，仍在原待办上续办。根 `verify` 及 772 文件、12,574 项全量均退出 0，107 份输入指纹一致。提交 `961bfbe32`。
- **新发布须尊重当前工作区已知的场景草稿。** 在实际发布动作的定义 DataView 上验证主场景草稿、附加场景草稿、装配期间新增草稿及指针应用字段时新增草稿四种情况。旧路径只装配 Plan，四例均切换到夹具指针。候选在新写前检查已经装配的目标定义 DataSet，并在指针派发前复核。前三例零新快照，第四例保留已确认快照，四例均零指针派发且保留草稿。已有 Plan 的无定义场景没有新增读取，原快照与已提交指针仍按原日志核验。工作台完整候选 80 项通过。两份目标代码已有其它发布修订，接入只叠加本段差异。正式保存的两个工作来源之间仍需服务提供来源版本绑定和条件发布。
- **已知工作来源在同次发布里保存变更。** 在真实指针字段应用期间，将已打开场景的分页配置从 20 保存到 66。正式定义 DataView 已确认一次保存且草稿清零，当前草稿检查允许旧 Plan 指针继续。候选在捕获 Plan 前记下工作区已打开场景的原保存内容，派发前依原 owner 精确比较。候选保留原场景回执、已确认快照与当前作用域，零指针派发。81 项工作台隔离通过。接入只使用已有本地正式来源，发布开始前已陈旧或独立工作区的版本变化继续由正式来源关联和条件提交覆盖。
- **主仓复验。** 已接入已知工作来源变更检查。定向 ESLint、差异检查及正式 ClassModel 生成通过，实际工作台、交付、冷加载、发布文件与数据空间元数据链 5 文件、144 项通过。隔离 Vite 生产构建找到新检查的实际工作台分片，ClassModel 清单与源文件 SHA256 一致。根 `verify` 和全量 772 文件、12,579 项均通过，109 份输入指纹一致。构建证明已保留，临时输出已清理。

<a id="phase-two-publication-pointer"></a>

### 2C 发布指针条件提交与原请求终态（待正式服务合同）

- 当前 SPARK Data 已有 `DataSpaceApiError` 的明确拒绝合同。蓝图 owner 和工作台已在主仓按该类型结算并完成定向隔离验证。对应同工作区、独立重开及未决／已确认原回执回归与实服合同缺口见[指针并发与回读](archive/ledger/ledger-history-part-02.md#publication-pointer-concurrency-20261125)。
- 发布原回执未知时，蓝图 owner 保留待核状态。不能从工作台通用保存或发布续办入口用当前字段值确认原提交。已有正式回执时可继续精确读回。正式原请求终态查询仍需服务方承接。
- 恢复日志只有在本次保存回执被接纳后才登记来源。旧确认无该来源时保留原意图并提示按原请求补证，已确认的新日志仍可独立重开和精确回读。

- 承接第 4–5 层应用设计与页面交付。服务责任方确认单一正式提交如何在同一写入边界核当前登录人的许可、租户、应用、节点、工具与场景归属、预期旧指针及待提交证明。若允许旧值再次生效，继续确认基线是否具备可区分再次启用的正式代次。授权、范围或基线冲突应有可识别的明确未写结果。前端本地锁和写后读只用于其各自边界。
- 发布指针保存需有权威原尝试键及按原键查询的终态。完整合同区分明确未写、已应用、未知、已应用但当前已被后续发布替代。按原键恢复时重核当前许可，分别记录原请求结果及当前指针。相同字段值继续作为内容回读证据。
- `src/services/project/blueprint-workspace-dataview.ts` 按 SPARK Data 的正式拒绝、未知及已确认结果更新发布进度与 owner 状态。`src/platform-adapters/page-tool-publication.ts` 保存同一原尝试身份，`use-page-design.ts` 展示原请求和当前指针的差异并沿原 owner 续办。接入以服务正式已登记合同为前置。涉及公共保存返回类型时一并复核现有消费者，保持唯一 DataView 写入口。
- 定向回归双独立会话同基线提交、明确冲突不遗留失效门禁、回执丢失后另一方写入相同值、已确认后被替代、原请求许可撤销及独立重开。分别断言尝试和实际写入次数，服务含真实请求结果与同节点精确回读。 [已复现的四组隔离对照](archive/ledger/ledger-history-part-02.md#publication-pointer-concurrency-20261125)

- 交叉验证发布与模型结构提交，覆盖字段校验后另一会话发布引用，以及页面校验后另一会话改变字段身份、别名或类型。部署服务按正式模型版本与引用基线决定提交，按原请求键回读结果，再用原发布指针独立冷开。 [模型写入对照](archive/ledger/ledger-history-part-02.md#publication-model-field-write-20261125)

<a id="phase-two-publication-reading"></a>

### 2D 发布读取与保留实例的授权核验（待实服验收）

- 部署侧明确节点授权何时失效，以及新进入、保留页签再次进入和已开实例下次业务访问怎样取得正式授权。核服务是否提供可重验的授权结果与版本标记，以及发布指针和授权读取能否关联。同一调用内页工具、场景和版本作为整组证明读取。当前资料仅证实前端先读蓝图再读授权，之后依赖原执行域。
- `src/platform-adapters/lowcode-runtime.ts` 的导航收据按获准的服务合同核同次发布指针与授权。`packages/spark-app/src/router/page-runtime-pool.ts`、`packages/spark-app/src/navigation/useTabPages.ts` 收口已有实例回到前台的准入。`src/App.vue` 现有配置刷新入口继续处理允许访问但有新版的实例。保存与未决回执仍由原 DataView 区分，保留当前草稿及其归属。具体文件范围随服务合同确认后复审。
- 在 `tests/runtime/auth-nav/publication/lowcode-page-publication.test.ts` 与 `tests/runtime/page/runtime/page-runtime-tabs.test.ts` 复核保存期间新版出现、首开授权后撤销、同 URL 保留实例、直接地址和独立重开。为保留实例分别断言现行授权可消费本次调用、未获授权阻断后续页面动作、已有脏态和未决请求按原 owner 处置。分开记录菜单投影、文件和正式业务查询。 [隔离对照](archive/ledger/ledger-history-part-02.md#publication-reopen-authorization-lifecycle-20261125)
- 发布文件的新调用先经现有 FileResource 取得当前执行域的权威读证。可用正式原版本字节冷读，或经服务确认对同一文件的、有权限的权威摘要再复用已核字节。`src/platform-adapters/runtime-file-cache.ts`、`src/platform-adapters/lowcode-runtime.ts` 需一起核缓存键、同人重新认证与精确删除后的内存及持久缓存失效。采用哪种权威读证在服务合同确认后批准。至少回归热缓存读拒绝、同人换会话读拒绝、换人隔离、精确文件缺失与删除失效，既有其他版本和草稿按原范围处理。 [正式重开缓存对照](archive/ledger/ledger-history-part-02.md#publication-reopen-file-cache-20261125)
- 当前已有的文件字节协议可用于新的正式工具快照调用。候选只改宿主文件适配的版本读取，在原作用域内按原 basename 直接取证并二次校验；工作文件延续服务版本检查和原正文缓存。收据走默认 ProjectToolFile DataView，不替换文件 owner。回归暖缓存后的同会话拒绝、同人换会话、精确文件缺失及成功重开，4 文件、48 项隔离通过。发布指针与授权的服务关联、保留实例再次访问及独立 Plan 状态继续按各自责任验收。 [原字节回归](archive/ledger/ledger-history-part-02.md#publication-reopen-file-cache-20261125)
- 2026-11-28 的工作文件反例证明修改时间不能作为发布前正文读证。同修改时间时，旧脚本会成为新快照。工作工具和动态场景的正式 owner 复用现有正文读取，移除宿主工作文件时间缓存；编号快照继续读取原字节。与当前文件查询、写前冲突、动态场景的原回读及既有快照消费联合验证。多文件并发修改和条件切换仍按服务合同验收。 [原文件缓存证据](archive/ledger/ledger-history-part-02.md#publication-reopen-file-cache-20261125)
- 2026-11-26 已接入主仓，四组正式收据用例和档案、清理共同通过 302 项隔离回归，SPARK App 包 83 项通过。根门禁与固定版全量 12,531 项通过。当前正式版本原件直接读取，已开实例前台及服务权限续验仍按第 2D 阶段执行。 [主仓证据](archive/ledger/ledger-history-part-02.md#publication-reopen-file-cache-20261125)

#### 2D 补充 已知导航失效的查询派发与接纳

同应用导航投影已经撤掉原节点时，实例池拒绝再次取用，但原实例的正式查询 owner 仍可派发并接纳。该缺口的前置是宿主已经收到新的正式导航投影。待服务确认的主动撤权时点、跨请求授权代次及原提交终态继续沿本阶段及 2C。 [原反例与候选对照](archive/ledger/ledger-history-part-02.md#publication-retained-query-owner-guard-20261128)

由已发布调用固定原应用、节点、工具和场景，确认当前正式投影时复核这一组归属。同应用正常切页不构成撤权。把明确失效沿现有场景装配传给共享正式查询 owner，以具体 DataSet 和正式表绑定区分实例。跨异步或等待同模型写入后、每页实际派发前、复用缓存及接纳回包前均须保有同一检查。普通表、源分页、父结果、数组及两种已发布场景格式共用相同归属。异步失效不得为原调用建立新的可读结果。

继续使用现有应用执行域、查询缓存和同模型提交协调。原草稿保留。未决保存留在原 owner 及原批次，由原合同决定允许的核验及其可读范围，不将失效前的已派发写入转成普通重试。当前已验证 owner 入口的前后检查。接入生产前还需覆盖等候在途写入、分页、缓存命中及写回执在途，核对新查询与原结果核验的路径是否可区分。改动范围及服务前置沿既有阶段复核。

隔离对照确认，等待保存回执及逐页判断之后还有 HTTP 异步准备窗口。常规读取把本次检查沿现有查询执行传入实际传输终检及结果接纳。不要将此检查作为已接纳查询结果的应用执行域，也不要为同一正式模型拆出另一提交协调。缓存命中、加入在途读取及原提交的独立结算仍须随候选回归。

工程范围为发布实例池、DataSet／DataView、正式查询 owner、缓存、分页资源与原查询请求封包。发布实例在场景装配后固定本次查询检查，普通读取沿此检查，已接纳的原结果与保存核验沿原执行域。工程验收复用现行发布实例和正式 owner，正式撤销时点与写入终态继续按 2D、2C 取证。

#### 视图回调、字段输入范围及辅助筛选保真

`packages/spark-data/src/runtime-data-set-plan/builder.ts` 的既有视图检查同时服务生成与已有 Plan 的新发布。拒绝非空 `onRequestComplete`、任何明确声明的 `newRowFields`（包括表示不接收普通新增输入的空数组）及非空 `queryConfig.filterLookups`。空完成函数和空辅助筛选不产生动作，仍可生成。报错包含场景、模型视图和原成员。保留 v1 解析器与已发布版本的原读取合同。现有格式扩展仍依正式合同。

包级采用原 builder 与发布共用检查，工作台回归分别在首读、场景装配和指针准备才取得工作定义，核由守卫停止下一步新写并保留原确认回执。通过定向验证、正式 ClassModel 生成、根门禁及阶段全量验收。

#### 禁止删除、编辑锁与初始选择保真

沿已批准的 Plan v1 保真阶段，生成和新发布复用 `builder.ts` 现有检查。成组拦截隔离重开已证实失真的 `allowDelete:false`、`lockCurrentWhilePending:true`、`autoLoad:true`、`autoCurrentFirst:false`、`autoSelectFirst:false`，以及改变选择模式或序列化的非默认 `selectionDelimiter`。显式等价默认值照常通过。旧 Plan 解析、旧发布冷读和正式 owner 权限维持原合同。正式持久表达以及其他配置的等价性继续由 AW-05 追踪。

沿原三套测试回归。包级逐项断言场景、视图及成员诊断并验等价默认值。设计保存保留一次原回执、零错误派生文件，发布工作台覆盖首次预检、装配和指针准备三个时点。最后按阶段验证要求跑对应工程门禁。 [隔离重开证据](archive/ledger/ledger-history-part-02.md#aw05-plan-view-control-roundtrip-20261128)

#### 树、选择值与列候选保真

授权阶段继续在同一个 Plan v1 校验点处理真实重开差异。树的显式根、根集合、标签、结构化父字段、排序及其他无法保留的行为，在生成和新发布前诊断具体原成员。现行转换能保留的普通父字段和确认为等价的默认为通过对照。显式选择值、非空标签字段和列候选覆盖带来的原值或回填行为也在这里检查。空标签和空覆盖允许保留现有默认行为。现有发布按原格式读取，树节点 ID 的正式来源推导及新版持久表达沿 AW-05 继续核对。

包级反例沿 `runtime-data-set-plan.test.ts`，实际设计保存及新发布沿原两套测试。后者覆盖首读、装配和指针准备，禁止失真写入并保留原已确认回执。 [实际重开差异](archive/ledger/ledger-history-part-02.md#aw05-plan-view-control-roundtrip-20261128)

## 阶段三 既有坏 Plan 的精确恢复

- 只针对正式作用域中的已确认坏文件。 `src/platform-adapters/data-space/runtime-data-set-plan-file.ts` 使用原 FileResource DataView 保存，捕获现存原文、作用域和摘要，经已保存 pagedata 与完整正式元数据重建候选。先校验字段身份唯一、可装配及代表性视图解析。已保存的坏文件保留取证与可恢复快照。正式比较或文件快照合同缺失时保留现场。
- D99 领码账本所在空间证明两种独立失败。现存 Plan 使用一个模型的物理来源名，按该名无法读取正式模型；按当前正式元数据重建又遇到另一模型的原字段 `Name` 有首尾空白。将这两类问题在候选上传前分别报到原模型或字段身份，并在正式元数据层确认字段名及引用。生成器按 `Name` 取注册名，运行装配继续按正式身份核对。领码账本命名视图、原键回查和授权属于业务接入，须独立确认。 [D99 Plan 对账记录](archive/ledger/ledger-history-part-02.md#d99-code-receipt-plan-metadata-reconciliation-20261125)
- `src/platform-adapters/data-space/view-design/lowcode-data-space-view-design.ts` 和 `src/views/features/data-platform/data-set-management/design/ui/data-set-design-page.vue` 承接显式恢复操作。用户确认精确目标后提交一次，待确认结果只核原尝试。把已保存的模型或场景定义与尚未确认的派生 Plan 分开回执，避免重复保存元数据来触发生成。D849 的首个真实测试目标及恢复权限须明确授权。
- `tests/runtime/auth-nav/data-space/metadata/lowcode-data-space-persistence.test.ts` 覆盖旧文件不可解析、候选无效、原字节变更、无权、成功写后精确重开、未知结果核验及原元数据不重提。通过后确认原已发布第一版仍能重开。

## 阶段验证

先记录主仓状态及 `pnpm run typecheck` 基线。每阶段先取得可复现的反例，再做定向测试。按实际公共面运行所涉包的类型检查与测试，最后运行根 `pnpm run verify`、`pnpm run test:run`、文档和差异检查。发布、迁移或工作 Plan 替换的实服证据需使用具体获准对象与原权限，并记录原输入、回执、同键回读、独立重开和下游消费。
