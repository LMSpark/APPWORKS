# 03-05-04 工单应用项目

[03-05 应用交付与工单联验](03-05-release.md) · 应用项目 · [工单双企业推演](../../docs/architecture/appworks-project-planning/host-contract-and-data-transfer.md#53-同一工单应用的双企业页面复核)

## 目标与边界

AI 按 B 提交的需求为 A 创建的应用 X 生成蓝图、登记页和查询页配置。人工审查、修改并采纳后发布，分派页按独立 Vue 来源交付。同名人工页面、预览结果和无权登记均不能通过。

## 责任与前置

**工单业务负责人** 牵头。准备 A 创建的 X、B 的需求修订、获准材料及人员。按获准应用范围交付，建设、发布、启用和实际使用分别取证。

运行与建设时使用[01-01-05 平台组合宿主项目](01-01-05-platform-host.md)、[03-02-04 应用设计工作台包](03-02-04-design-workbench.md)、[03-02-03 AI 建设内核包](03-02-03-ai-kernel.md)、[03-03-03 应用模型与调用包](03-03-03-application-model.md)、[04-01-03 页面交付包](04-01-03-page-delivery.md)、[05-01-03 标准组件包](05-01-03-standard-components.md)、[03-04-05 数据空间包](03-04-05-data-space.md)。

## 工作内容

| 编号 | 功能 | 输入 | 办理 | 输出与接收方 | 失败判定 |
| --- | --- | --- | --- | --- | --- |
| 03-05-04-01 <a id="03-05-04-01"></a> | 明确工单建设与交付合同 | A 创建的 X、B 的需求修订、获准材料及人员 | 明确 B 的需求版本、AI 蓝图与配置登记及查询页、人工审查与采纳规则、独立 Vue 分派页的交付边界 | 建设与发布人员取得同一应用的正式内容清单、来源版本和启用条件 | 同名人工页面、预览结果和无权登记均不能通过 |
| 03-05-04-02 <a id="03-05-04-02"></a> | 发布工单应用并分别启用 | 同一版本的蓝图、配置登记及查询页、Vue 分派页 | 人工审查、修改并采纳 AI 候选，发布适用版本。A、B 分别核使用授权、企业和应用配置、组件版本及数据绑定 | 两家企业分别打开同一查询节点，取得各自正式资源中的 K | B 缺必需工单来源时仅停 B 对应任务，A 可继续 |
| 03-05-04-03 <a id="03-05-04-03"></a> | 验证实际使用 | 本次交付版本及适用范围 | 从正式登记、查询、分派到接单，再用双企业同键复验 | B 仅分派一次，按原键回读并由接单人实际接收。A 只读且同键状态不变 | 跨源查询、A 直触分派发出请求、B 重复提交或未见独立接收 |

## 交付与接收

实现分工见[工单双企业推演](../../docs/architecture/appworks-project-planning/host-contract-and-data-transfer.md#53-同一工单应用的双企业页面复核)。共用正式节点、页面与组件定义，逐资源核绑定版本。B 持 A 的引用必须拒绝，不能换用 B 的同键。查询页按[01-03 公共开发能力与复用](01-03-shared-services.md)另验表格变更与独立消费。

A、B 按各自配置和数据宿主启用同一正式定义。由[04-03 页面动作、回传与退出](04-03-actions.md)复验。

### 业务样本的实施边界

现有规划执行器、标准表格和页面运行池可以分别定位。检索现行应用登记、页面配置与业务源码，尚未定位正式工单 X 的独立登记、查询、分派与接单全链。不得用内部工作流待办、SmartBid 交接或静态配置代签。按以下范围补证。

- 建设人交 A 创建的 X、B 的原始修订、AI 候选与人工采用差异，以及配置登记页、查询页和独立 Vue 分派页的适用发布版本。
- 两家企业各自交启用依据、有效配置和各模型的正式绑定。按获准场景分别取同键 K，B 持 A 的引用须在目标查询前被拒绝。
- 具备资格的登记人独立完成正向登记。隔离用例中 A 只读且零派发。B 只提交已变字段一次，接单人独立回读 B 的原键，A 重开仍未变化。按原绑定验换版、撤销、迟回和恢复。

2027-01-01 第373代次本轮复核（本地工程已验，正式服务与业务接收外部待验）。本批只核直接调用、既有模拟夹具和正式接口登记，未执行真实写入、审批或授权。联合定向运行两个实际测试文件共150项通过。

- 明确工单建设与交付合同：本地复核了 AI 审查稿连续性和发布清单类型，未取得 A 创建的应用 X、B 的需求修订、人工采纳差异或独立 Vue 分派页的正式来源版本。接收方为建设人员和发布人员；恢复首项是提供同一应用的需求修订、采纳差异、页面来源版本及启用条件。[审查稿连续性](../../src/views/features/application/application-function-management/ui/blueprint-state/dev-state-ai-workflows.ts#L392) [工单脚本对照](../../tests/app/dev/page-publication-ai-review.ts#L271)
- 发布工单应用并分别启用：本地夹具按 A、B 运行企业装配同一发布清单，覆盖 B 缺工单模型时零业务查询、正常时按 B 读取 K、切回 A 后按 A 读取 K；未取得正式企业启用记录、两方应用配置、资源归属和授权回执。接收方为发布责任方和两家企业启用方；恢复首项是提供两方正式启用与逐模型绑定后按同一节点独立重开。[发布清单装配](../../packages/spark-page-delivery/src/page-tool-publication.ts#L95) [双企业联验](../../tests/runtime/page-delivery/publication/lowcode-page-publication.test.ts#L1290)
- 验证实际使用：本地夹具观察到 B 仅提交一次、按 K 回读且 A 同键未变，并覆盖 B 持 A 引用和只读 A 的拒绝路径；未取得正式分派回执、接单人独立实际接收记录或生产服务终态。接收方为业务办理负责人和接单人；恢复首项是用 B 正式引用完成一次分派，再由接单人独立按 K 回读并确认接收。[双企业同键测试](../../tests/runtime/data-space/formal-owner/data-space-source-identity.test.ts#L196) [分派联验](../../tests/runtime/page-delivery/publication/lowcode-page-publication.test.ts#L1320)

2026-12-19 第 1212 批（03-05-04-01，本地）。[再次生成前](../../src/views/features/application/application-function-management/ui/blueprint-state/dev-state-ai-workflows.ts#L392)核前次决定所在节点、原文件绑定与原稿。[拒绝候选时](../../src/views/features/application/application-function-management/ui/blueprint-state/dev-state-ai-workflows.ts#L516)复核本轮审查稿，只有延续同一稿件才向发布对照交接前次来源。换稿或丢失原稿连续性时仅记录当轮决定。[工单脚本对照](../../tests/app/dev/page-publication-ai-review.ts#L271)在重新生成前、交还审查后分别人工重建同文稿，连续拒绝两轮后不借用旧采纳来源。原稿未换时保留来源。均核正式指针格式及独立重开后的查询动作，服务、模型与发布存储由夹具模拟。A 创建的 X、B 的正式需求修订及独立 Vue 分派版本待建设方提供，未签收实际采用。

2026-12-19 第 1213 批（03-05-04-02，本地）。[运行租户请求头](../../src/platform-adapters/api/lowcode-api.ts#L176)按原会话企业取值，拒绝首尾空白和控制字符。[工单联验](../../tests/runtime/page-delivery/publication/lowcode-page-publication.test.ts#L1500)固定应用归属 A，登记、查询与[同键分派](../../tests/runtime/page-delivery/publication/lowcode-page-publication.test.ts#L1290)按运行企业取数。[同一发布清单重开](../../tests/runtime/page-delivery/publication/work-order-registration.ts#L339)核 B 的异常标识在读取空间和模型前失败，缺少工单模型时零业务查询，正常时按 B 的三个租户头查询 K。四组均在切回 A 后独立装配并查询 A 的 K。使用模拟会话、正式格式清单及模拟模型服务，未证实正式启用记录、实际资源归属与授权。

## 验收标准

2026-12-19 第 1225 批（03-05-04-02）。[双企业材料](../../tools/appworks-observations.test.mjs#L132)不接受同一行的冲突分派许可或同一份输入内重复的工单组。保留单方独立送验，真实应用 X、两方授权与同键行仍按原条件分别核实。 [验收记录](../data-space-retirement-ledger.md#appworks-keys-1225)

2026-12-19 第 1223 批（03-05-04-02，只读核对就绪）。[分别启用与查询](../formal-acceptance-recovery.md#工单负责人和两家企业)沿创建企业、原需求、人工采纳与发布记录核两方使用授权、企业启用、实际绑定及个人查询。B 尚未提供时保留 A 单方结果。37 个缺项或错配输入均未通过。X、两企业正式授权和同键行仍待核，分派及独立接收未执行。[本批记录](../data-space-retirement-ledger.md#appworks-observations-1223)

2026-12-19 第 1218 批（03-05-04-01、03-05-04-02，正式身份与启用待验）。[实服目录](../data-space-retirement-ledger.md#appworks-smoke-1218)中找到一个名称含工单且可点击进入的候选。5 个蓝图节点中有 3 个带目标地址，当前人的菜单仅命中另一个无地址节点。进入及刷新均见项目蓝图，未取得办理入口。先由工单负责人将候选与 A 创建的 X、B 的需求修订及正式版本对账。两企业分别提供启用关系、获准人员及原节点，按原查询与分派入口核同键样本。未将候选认定为 X，未派发登记、分派或办理。

2026-12-19 第 1214 批（03-05-04-03，本地）。[工单分派交接](../../tests/runtime/page-delivery/publication/lowcode-page-publication.test.ts#L1320)沿用 A 创建、B 使用的同一应用。B 分派一次后，分派人单独装配视图按 K 回读。换为接单人后，旧视图重查在请求发出前被拒绝，新视图按 K 读到本人且不能改派。A 重开 K 未变。每组共五次按键查询、一次写入。模拟服务按提交字段生成回读样本，独立 Vue 入口、真实回执和实际接单仍待工单业务负责人提供正式版本与办理记录。

2026-12-17 第 842 批（03-05-04-03，本地集成）。[分派回执丢失后换人与独立登录对照](../../tests/runtime/data-space/formal-owner/data-space-source-identity.test.ts#L732)中，B 接单人新开同键 K 读到分派结果，自己的保存日志为空。原分派会话有效时，原批次可查询核验并确认一笔。同会话换人再切回时，两次核验均无新增查询，原批次保持未知，重新打开 K 能读到分派结果仍不结清旧批次。两组均只提交一次，A 重开 K 未变。模拟会话和服务仅验证客户端行为。跨会话核销待服务方提供按原提交定位的正式合同，恢复后需以原次回执和接单人的独立办理记录分别核验。

第 656 批（03-05-04-03，本地集成）。[查询页按钮](../../tests/runtime/page-delivery/publication/work-order-registration.ts#L90)从原查询读取行键和夹具业务引用。[宿主接收检查](../../tests/runtime/page-delivery/publication/work-order-registration.ts#L36)核对可读时只交出 K 与引用一次，未传整行、标题或行凭据。字段隐藏或脱敏时仍能查看标题，点击不调用宿主。ticket.open 和 ticketRef 仅用于演练。正式交接仍受阻，建设方需交独立 Vue 入口登记和版本，服务方需交两企业绑定、正式引用及条件分派合同。恢复后先核跨源引用零目标查询，再验本源 K 单次分派和接单。

第 655 批（03-05-04-03，本地集成）。[登记回执丢失](../../tests/runtime/page-delivery/publication/work-order-registration.ts#L203)时再次点击仅按原提交键查询，首次返回空仍阻止退出，再查到同键原记录才清除未确认状态。此分支模拟服务保留提交键。另一分支已收到正式键 K，但权限回读失败，再点只补读 K，原 DataSet 保存仅调用一次，随后独立查询。两分支各一次新增。服务另配正式键且未返回映射时的原次定位仍需正式合同，不能按标题匹配或重发。

第 654 批（03-05-04-03，本地集成）。[新增请求发出后继续输入](../../tests/runtime/page-delivery/publication/work-order-registration.ts#L193)，原请求只含首次标题。回读的当前行是正式键 K 和服务标题，输入框仍显示后续修改，未保存时禁止退出。再次提交只更新 K 的标题，使用回读所得行凭据，不再新增。[回读时撤销写权限](../../tests/runtime/page-delivery/publication/work-order-registration.ts#L254)则再次提交零派发，明确放弃后仍为 K 的回读值。两种情况均以独立查询实例核对预期标题。请求时序、授权与业务回包由夹具控制，未验证真实服务持久化。

第 653 批（03-05-04-03，本地集成）。[工单标题](../../tests/runtime/page-delivery/publication/work-order-registration.ts#L84)通过标准表单的 FieldText 绑定 title，获准新增后显式选中草稿。由[输入框录入](../../tests/runtime/page-delivery/publication/work-order-registration.ts#L170)替代配置预填。核编辑行及提交行同键、录入期间无写入、提交合并编辑且只新增一次。正式键 K 回读后当前行与输入框均显示服务回读值，待保存状态清除。销毁登记实例后查询页独立取值。测试由组件环境模拟输入，未做真实浏览器与服务验收。

第 652 批（03-05-04-03，本地集成）。[发布规则](../../tests/runtime/page-delivery/publication/work-order-registration.ts#L89)声明新增与提交两个标准按钮。提交按钮显式绑定登记视图，保存范围仅含 Tickets.registration。[点击联验](../../tests/runtime/page-delivery/publication/work-order-registration.ts#L155)无权时点新增和直接调用均零草稿、零写入。获准后先暂存，同轮两次点击提交只调用一次 DataSet 保存，核新增一条、更新删除失败均零、原键自动回读和独立查询渲染。按钮在组件测试环境中执行，新增标题来自配置，未验证真实录入、浏览器或实服。

第 651 批（03-05-04-02、03，本地集成）。[工单发布入口](../../tests/runtime/page-delivery/publication/work-order-registration.ts#L82)从蓝图记录与授权组装导航，经动态路由核节点版本指针、清单调用身份、工具文件摘要和模型绑定，用清单内的计划快照装配运行实例。登记页同名同版本但清单指向查询节点时，读取工具文件前拒绝，零业务请求。正确节点沿原登记、回读、独立查询及组件显示路径复验。蓝图、授权、文件和服务均为夹具，未证明真实企业启用、AI 候选来源或正式工单办理。

第 650 批（03-05-04-03，本地集成）。[页面装配](../../tests/runtime/page-delivery/publication/work-order-registration.ts#L82)以独立 PageTool 和 PageRuntime 打开登记与查询配置。缺少命名视图时规则物化报错，零业务请求。登记动作使用表单规则展开后的绑定，经本次实例解析。释放后查询实例按正式键读取，显式定位该行，[标准文本组件](../../tests/runtime/page-delivery/publication/work-order-registration.ts#L36)通过 SparkPageRenderer 显示查询所得标题，未重复请求。配置和服务使用测试夹具，登记动作由测试触发，未验正式版本、浏览器操作及企业启用。

第 649 批（03-05-04-03，本地集成）。[登记与查询视图](../../tests/runtime/page-delivery/publication/work-order-registration.ts#L56)用 B 的 WORK 应用和同一份 TICKETS 计划分别装配 registration 与 lookup。首次查询不允许新增时，直接执行 append-row 取消，零草稿、零写入。获准时仅提交一条新增，回执给出正式键 K，登记视图按 K 自动回读。销毁后新实例按 K 等值查询，取得独立正文和只读字段状态。四次请求含一次写入。模型与 HTTP 响应均为夹具，未加载正式配置页，未证明真实登记、发布启用或与分派共用服务记录。

2026-12-15 第 528 批（03-05-04-03，本地集成）。[目标查询前隔离](../../tests/runtime/page-delivery/publication/lowcode-page-publication.test.ts#L1336)在 A 装配未查询的工单视图。切 B 或切回 A 后旧视图均零业务请求，新实例按当前企业、WORK、TICKETS 和 K 查询一次。B 同名模型换数据库或换正式模型 ID 时，A 的预期绑定不能通过装配。模型元数据使用夹具。[模型摘要](../../src/platform-adapters/data-space/runtime.ts#L418)只核模型及执行配置，同摘要可以在新企业重新装配。服务方仍须给出两企业正式引用、归属与授权核验合同。需用同摘要不同归属复验 B 持 A 引用零目标查询、B 自有引用查 K、撤销后已开与新开均拒绝。

2026-12-15 第 527 批（03-05-04-03，本地集成）。[宿主装配](../../tests/runtime/page-delivery/publication/lowcode-page-publication.test.ts#L1237)沿用 WORK、TICKETS、Tickets 和 K。只读 A 直触 patch 不产生草稿，绕过动作直接暂存也无法保存。[B 持 A 的渲染行](../../tests/runtime/page-delivery/publication/lowcode-page-publication.test.ts#L1299)不触发编辑或额外请求，改用 B 原行后仅提交一次 assignee。模拟服务从实际请求取分派值，[接单人重开](../../tests/runtime/page-delivery/publication/lowcode-page-publication.test.ts#L1322)按 K 读到该值且不可改派，A 重开未变。此处只验证查询后的行引用，未证明查询前拒绝跨企业资源引用，未验证正式 Vue 入口、服务持久化或接单确认。

2026-12-15 第 499 批（03-05-04-03，本地集成）。[双企业原待办动作链](../../tests/runtime/data-space/formal-owner/data-space-source-identity.test.ts#L245)以触发行键调用测试宿主，模拟 B 分派并核原键回读，改由声明式 refresh 刷新 B。丢回执时原次待核，回读失败时不刷新，刷新失败不显示待办更新，四种情况各只提交一次，A 重查仍有 K。此处由测试宿主抛错中止动作，尚未证明正式 Vue 宿主或接单人实际接收。

2026-12-15 第 496 批（03-05-04-03，本地集成）。[两企业原待办列表](../../tests/runtime/data-space/formal-owner/data-space-source-identity.test.ts#L245)分别打开并命中 K。B 从原列表取键，分派一次、核回执及独立按键回读，原列表在刷新前未被详情覆盖。调用原视图 requestRefresh 后按未分派条件重查，B 清空，A 仍有 K。模拟服务以 assignee 为空表示待办，当批显式触发刷新，后由第 499 批扩展。页面间回送、正式待办条件及接单人确认仍待验证。

2026-12-15 第 493 批（03-05-04-03，本地集成）。[四个页面实例](../../tests/runtime/data-space/formal-owner/data-space-source-identity.test.ts#L196)在相同应用、页面和逻辑场景下把节点参数 K 只交给详情视图，五次查询均核原键等值过滤。A 只读直提零派发，B 按记录保存一笔且变更行只有原键、分派字段与原查询凭据，原页和独立接单人重查已分派，A 重开未变。测试直接注入节点参数并模拟请求响应，未证明正式蓝图、跨源引用拒绝、Vue 分派入口或实际接单。

2026-12-15 第 457 批（请求层夹具）。[分派后切换企业](../../tests/runtime/data-space/formal-owner/data-space-source-identity.test.ts#L125)分别模拟 B 的写入生效后回执迟到、丢失。原请求保留待核状态，切到 A 后不能核验 B 的提交，A 的同键工单仍未分派。B 独立接单会话以原键等值查询读到分派结果。每例只有一次写入。此回读仅证明模拟业务状态，正式请求终态与接单动作需分别取证。

2026-12-15 第 456 批（请求层夹具）。[正式保存](../../packages/spark-data/src/query/formal-owner/request/request.ts#L184)保留完整差异，发送前按原查询逐行检查实际修改字段，任一未授权则整批拒绝。[同模型同键测试](../../tests/runtime/data-space/formal-owner/data-space-source-identity.test.ts#L79)固定应用、用户、场景、模型和 K，A 只读直提、B 借 A 原查询提交及 B 混入禁写字段均零发送。B 合法分派一次，A 的迟回被拒绝，B 重查已变，A 重开仍未变。仅验证请求范围和本地模拟回执，未验证正式引用跨页、独立接单人与服务端强校验。

2026-12-15 第 455 批（本地）。[正式模型入口](../../packages/spark-data/src/query/formal-owner/query/query-table.ts#L239)在规范化前拒绝显式资源，[查询结果](../../packages/spark-data/src/query/formal-owner/query/query-context.ts#L415)按同一规则拒绝异类来源。[运行时反例](../../tests/runtime/data-space/formal-owner/data-space-source-identity.test.ts#L14)覆盖零目标查询、不接收同名结果、零保存。此检查不能区分两家企业各自绑定的同类模型。

尚未在宿主源码、页面配置与服务合同目录定位工单登记、查询、独立分派的正式登记及原资源引用合同。建设方需核原需求、已采用候选和发布清单，服务方需提供两域正式绑定、引用与条件分派合同。恢复时先核对同一应用两域的有效版本，B 持 A 引用须零目标查询，再用 B 自有引用查 K 并验证原键分派和接收。

2026-12-15 第 454 批（本地）。[宿主动作](../../packages/spark-component/src/page/actions/action-executor.ts#L785)对正式查询的行键及整行参数，通过原 DataView 核验主键字段可读且与原查询一致。[同键反例](../../tests/ui/component/host-command-result.test.ts#L90)覆盖两个独立视图，异源同键行及点击前换键均零派发，本视图原行派发一次。此处验证的是派发前的来源，跨页正式引用和目标资源的服务核验仍待取证。

2026-12-15 第 453 批（本地夹具）。[同一应用跨企业重开](../../tests/runtime/page-delivery/publication/lowcode-page-publication.test.ts#L936)固定应用、节点、页面、主场景、伴随场景和发布版本。A 装配伴随场景时切到 B，旧实例不可取，原装配拒绝并释放两个数据集。按应用选择流程刷新后，B 重读清单与工具文件，主场景和伴随场景均在 B 请求范围内重新装配。夹具只验证装载隔离，未证明企业启用记录、正式资源绑定及同键办理。

B 仅分派一次，按原键回读并由接单人实际接收。A 只读且同键状态不变。保留本次输入、实际版本、作用范围和接收人核验记录。对照隔离时 A 可看详情，直接触发分派零派发。正向登记另用具备资格的人员，不能借 A 的只读身份。

## 异常与恢复

撤销、升级或切企时保留原事项，用尚有效的身份核原次、已开与新开。工单业务负责人记录受影响对象和原版本，补齐依据后从原消费入口复验。
