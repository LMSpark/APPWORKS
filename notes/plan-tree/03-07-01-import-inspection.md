# 03-07-01 导入与批量处理

[03-07 批量、流程与外部能力选配](03-07-business-options.md#需求与源码覆盖) · [功能依据](../../docs/architecture/appworks-project-planning/requirements-traceability.md#f-03-07-01)

## 目标与边界

确认导入来源、映射、规则、对象和批次，逐项核执行资格。接收系统按原批次查每项结果，核已落地对象及拒绝原因。

## 责任与前置

**批量数据负责人** 牵头。区分 Excel 导入与 PDF 校验。两条路径分别核来源、规则、批次、目标和下游。

## 工作内容

| 编号 | 功能 | 输入 | 办理 | 输出与接收方 | 失败判定 |
| --- | --- | --- | --- | --- | --- |
| 03-07-01-01 <a id="03-07-01-01"></a> | Excel 版式与规则 | 模板字节、字段版本和映射规则 | 核原始模板、转换及目标，冻结本版方案 | 导入人取得可验证的输入口径 | 模板被替换仍认原版 |
| 03-07-01-02 <a id="03-07-01-02"></a> | Excel 正式导入 | 批准方案、来源行及目标许可 | 逐目标记录执行和未处理结果 | 接收人按输出键核落库数据 | 只保存方案或处理成功提示即签收 |
| 03-07-01-03 <a id="03-07-01-03"></a> | PDF 文件和校验规则 | 原文件、限制和规则版本 | 按原字节及规则确定可核范围 | 校验人取得固定任务输入 | 历史文件和当前文件串用 |
| 03-07-01-04 <a id="03-07-01-04"></a> | PDF 校验和结果接收 | 任务键、原请求和文件清单 | 核进度、历史、明细和独立打开 | 复核人取得原批次结果 | 数量对不上或结果被后续刷新替代 |

## 交付与接收

实现分工见[03-07-05 导入与批量处理包](03-07-05-capability-batch.md)、[03-06-09 文件与引用包](03-06-09-capability-files.md)。各项的正式要求、源码位置和待验条件按本表编号回查[上级的需求与源码覆盖](03-07-business-options.md#需求与源码覆盖)。

2026-12-21 [第 1272 批](../data-space-retirement-ledger.md#appworks-pdf-task-1272)（03-07-01-04）接入[批量包的任务核验](03-07-05-02-batch-results.md#03-07-05-02-03)。[冷开后重查](../../tests/runtime/page/semi-structured/pdf-inspect/pdf-execution-resources.test.ts#L143)返回不同任务时，原恢复定位保留，读回原任务才清理。

2026-12-22 [第 1277 批](../data-space-retirement-ledger.md#appworks-excel-input-1277)（03-07-01-01，本地已验）。[设计器](../../src/views/features/data-platform/semi-structured/excel-import/ui/excel-import-editor-page.vue#L190)允许固定、重选复核及解除。用两张工作表验证未选中节点的变更，原查询和草稿不变。仅比较已保存声明和待导入文件，未核模板当前字节，未执行 03-07-01-02。

2026-12-22 [第 1279 批](../data-space-retirement-ledger.md#appworks-physical-sources-1279)（03-07-01-01，本地已验）。[配置命令](../../src/platform-adapters/resources/semi-structured/excel-import/configuration-edit.ts#L191)在联合应用前重读目标及完整字段。类型、原键和库关系改变都不写入，保留原配置及草稿。表和视图的引用复核对象路径与两个字段。原回执未决时不重新选用或重发。逐行导入另验。

2026-12-22 [第 1278 批](../data-space-retirement-ledger.md#appworks-dictionary-consumers-1278)（03-07-01-01，本地已验）。确认引用后、字段保存前复核字典原键与输出。换键或改名未写入，草稿可恢复。已发而回执未知只核原保存，不重选、不重发。正式导入与逐行结果仍待验。

2026-12-22 [第 1286 批](../data-space-retirement-ledger.md#appworks-import-log-1286)（本地已验）。02。原目录可在应用内查已存 Excel 批次，正式写入和源行到目标键仍分开验收。批量包 12 项、原主项目 81 项通过。

2027-01-01 本批工程交接。[初始化派发前](../../src/platform-adapters/resources/semi-structured/pdf-inspect/init-resource.ts#L76)复核原请求定位和规则，限制、历史、原次恢复与结果均在传输前核原执行域。PDF 文件和校验规则：任务 API 将原文件输入、限制版本、初始化状态和文件身份收窄为具名类型，规则输入仍由原上传 ACK 和规则复核固定；校验人可取得固定任务输入，改后应用类型检查退出 0，聚焦回归覆盖正常、拒绝、反例和恢复。PDF 校验和结果接收：任务双键、处理进度、历史记录、文件结果及规则证据由具名模型接收，页面把正式 PENDING 与既有 ACCEPTED 均显示为已接纳，复核人可在本地受控回归中按原请求独立读取；正式服务版本、状态值、限制数量口径、规则版本、ZIP 成员映射及复核人从正式入口独立打开仍未取得，矩阵继续保留待办，恢复首项是提供同一原请求的正式回执后由复核人冷开核对原批次结果。

## 验收标准

### Excel 原件复查的四个反例（2026-12-31，已复现，待修复）

按 Excel 版式与规则、正式导入两项成组接收。见[本地复现记录](../data-space-retirement-ledger.md#appworks-review-paths-20261231)和[业务页复查夹具](../../tests/runtime/page/semi-structured/excel-import/excel-import-formal-editor.input.test.ts#L335)。以下均为受控响应，未验实际逐行写入。

1. **首次发送前撤权。** 单行和分页确认后，在第二次读取模板摘要时撤销个人菜单许可，字节和会话不变。[输入复查](../../src/platform-adapters/resources/semi-structured/excel-import/input-review.ts#L148)后两路都拒绝了结果，但[首次预览](../../src/platform-adapters/resources/semi-structured/excel-import/layout-preview.ts#L105)各已交出一次文件。退出时在统一发送边界复核本人入口和原行，首次预览与补读请求均为零。失败定位保留同一保护，首次已发后才撤权时只阻断后续补读。
2. **未选来源节点。** 在[原目标复查](../../src/platform-adapters/resources/semi-structured/excel-import/business-import.ts#L130)读完原登记后，第二次读模板期间依次单独模拟目标从 L3 换至 L4、分表行数从 2 变为 3、目标拒读。三次仍交出旧的精确结果。退出时按原凭据独立重读原批、各分表和可见目标，拒绝过时结果。开始前已换批仍只核文件，期间换批不得降级交付。分页固定原选页，复核可见总数和有序键，只询问一次。禁止重发。
3. **运行条件覆盖。** 保存节点无过滤，提交和复查使用相同的 `db@orders` 条件，限定 `order_id` 等于另一键。单行和分页仍返回已复查。[来源定位](../../packages/spark-batch/src/excel-import/source-position.ts#L169)须取得原次运行输入，核实际过滤能否改变明细。不能证明同源时上传前拒绝定位。复验即时配置、无关表参数和[失败定位的既有保护](../../packages/spark-batch/src/excel-import/import-reply.ts#L75)。
4. **扫描提前结束。** 普通网格第 7、8 行同键，明细区至第 8 行，高亮仅到第 7 行，无空行停止或锚点。单行认定第 7 行，分页交出唯一键。[扫描逻辑](../../packages/spark-batch/src/excel-import/source-position.ts#L103)对普通和补读网格均须证明已读至边界或合法停止。空行按完整原格判断，填充值不计，锚点在该行高亮前判定。复验[单行与分页](../../packages/spark-batch/src/tests/source-position.test.ts#L6)均拒绝不完整来源，完整重复键不进入目标查询，合法空行和停止锚点仍可定位。

批量数据负责人须将上述反例固化为回归，联验公共包、原业务动作和接收视图。仅凭同键和同批可见性不能确认逐行写入。部分成功、失败及未知项按[批量结果合同](03-07-05-02-batch-results.md#验收标准)分别取证。

### 2026-12-31 本批候选结果

- **Excel 版式与规则**　批量数据负责人已形成本地工程候选：单行和分页在首次预检发送前撤权均拒绝，原目标换批、分表数量变化和目标拒读均停止并保留原凭据，明细同表运行过滤在上传前拒绝，普通网格尾行同键但高亮不完整时拒绝；合法空行停止和首列停止锚点仍可定位。公共包和业务页定向回归通过，导入人可据此取得输入口径。[源定位回归](../../packages/spark-batch/src/tests/source-position.test.ts)　[业务页回归](../../tests/runtime/page/semi-structured/excel-import/excel-import-formal-editor.input.test.ts)
- **Excel 正式导入**　批量数据负责人已形成本地工程候选：复查沿原批次和目标键读取，换批、拒读、分表计数变化和分页键变化均停止，导入写入保持单次且结果未知不重发；接收人可按原凭据继续核对。实际服务逐行写入、输出键和终态尚未取证，需服务方按原批补逐源行、逐目标结果及未知查询回执后恢复正式接收。[业务页回归](../../tests/runtime/page/semi-structured/excel-import/excel-import-formal-editor.input.test.ts)　[批量结果合同](03-07-05-02-batch-results.md#验收标准)

第 934 批（03-07-01-04）。[点击历史记录](../../src/views/features/data-platform/semi-structured/pdf-inspect/ui/script.js#L39)时把触发行交给[本实例宿主](../../src/views/features/data-platform/semi-structured/pdf-inspect/ui/pdf-inspect-list-page.vue#L335)，只在原视图中核同一行对象，再按原查询核任务、请求和规则。即使所有字段相同，[已刷新旧行及复制行](../../tests/runtime/page/semi-structured/pdf-inspect/pdf-inspect-formal-editor.test.ts#L460)均不查询结果。在挂载页面点击标准表格行，核[只读明细](../../tests/runtime/page/semi-structured/pdf-inspect/pdf-inspect-formal-editor.test.ts#L483)实际收到原文件与规则结果，未命中保留 false。

第 933 批（03-07-01-04）。[历史明细](../../src/views/features/data-platform/semi-structured/pdf-inspect/ui/pdf-inspect-list-page.vue#L228)核原历史行、请求、任务及服务显式返回的规则键。选中后再核本次读取，刷新历史或结果即[撤下失效明细](../../src/views/features/data-platform/semi-structured/pdf-inspect/ui/pdf-inspect-list-page.vue#L209)。[冷恢复](../../src/platform-adapters/resources/semi-structured/pdf-inspect/init-command.ts#L386)只用本次读取，选中后和清理定位前复核，原查询失效保留定位，单独清理失败保留有效展示。覆盖[历史错规则和刷新](../../tests/runtime/page/semi-structured/pdf-inspect/pdf-inspect-formal-editor.test.ts#L414)、[同键抢先返回与选中后替换](../../tests/runtime/page/semi-structured/pdf-inspect/pdf-execution-resources.test.ts#L156)、[原请求错规则](../../tests/runtime/page/semi-structured/pdf-inspect/pdf-execution-resources.test.ts#L77)。未回显规则时只核任务双键，不据此确认实际版本。

第 932 批（03-07-01-04）。[两上传键落同址](../../tests/runtime/page/semi-structured/pdf-inspect/pdf-execution-resources.test.ts#L90)时保留上传结果，阻止创建任务和恢复定位，允许重新准备。[初始化回显](../../src/platform-adapters/api/platform/resources/semi-structured/pdf-inspect/task-api.ts#L127)若提供请求或规则键，须与原命令一致。[页面](../../src/views/features/data-platform/semi-structured/pdf-inspect/ui/pdf-inspect-list-page.vue#L153)仅对精确 ACCEPTED 显示已接纳，[拒绝](../../tests/runtime/page/semi-structured/pdf-inspect/pdf-inspect-formal-editor.test.ts#L331)等其他状态按原文显示。原始数取所选清单，接纳数只取初始化 fileCount，[恢复缺失时保留空值](../../src/platform-adapters/resources/semi-structured/pdf-inspect/init-resource.ts#L100)，处理总数与完成数独立。[状态首尾空白、完成态零明细](../../src/platform-adapters/api/platform/resources/semi-structured/pdf-inspect/task-api.test.ts#L85)不能结算，[冷开](../../tests/runtime/page/semi-structured/pdf-inspect/pdf-inspect-formal-editor.test.ts#L378)按原请求从 404、空完成结果恢复到有效明细。仍待正式状态值域、实际版本、数量口径和 ZIP 成员映射。

第 931 批（03-07-01-03）。[准备页](../../src/views/features/data-platform/semi-structured/pdf-inspect/ui/pdf-inspect-list-page.vue#L182)同时核限制查询和原行，展示 ZIP 字节上限。[暂存前固定清单](../../src/platform-adapters/resources/semi-structured/pdf-inspect/init-command.ts#L83)，拒绝空批，核文件数、单件及合计大小，ZIP 另核原包大小。[上传命令](../../src/platform-adapters/resources/semi-structured/pdf-inspect/upload-resource.ts#L56)在存储派发前再次检查整批是否已暂存，部分失败只允许取消后重选。[文件被替换、上限及中途失败](../../tests/runtime/page/semi-structured/pdf-inspect/pdf-execution-resources.test.ts#L253)、[直接保存残留行](../../tests/runtime/page/semi-structured/pdf-inspect/pdf-execution-resources.test.ts#L275)和[页面超限](../../tests/runtime/page/semi-structured/pdf-inspect/pdf-inspect-formal-editor.test.ts#L370)均有反例。解压后成员和实际处理数另按服务回执验收。

第 930 批（03-07-01-03）。首次初始化任务前，由[上传资源](../../src/platform-adapters/resources/semi-structured/pdf-inspect/upload-resource.ts#L78)拿同一 File 和原回执再次核对持久字节。[逐份核验](../../src/platform-adapters/resources/semi-structured/pdf-inspect/init-command.ts#L303)后[重核规则、回执和原请求定位](../../src/platform-adapters/resources/semi-structured/pdf-inspect/init-resource.ts#L73)。[文件被替换或末次读取时规则失效](../../tests/runtime/page/semi-structured/pdf-inspect/pdf-execution-resources.test.ts#L329)均不派发初始化，保留原请求，修复后只重读。已派发结果未知仅查原请求。[页面接纳、重试和冷重开](../../tests/runtime/page/semi-structured/pdf-inspect/pdf-inspect-formal-editor.test.ts#L335)均为一次上传、两次核字节、一次初始化。仍需服务方证明从最后读取到实际执行期间文件及规则版本不变。

第 929 批（03-07-01-01）。[调整执行顺序](../../src/platform-adapters/resources/semi-structured/excel-import/transform/references.ts#L56)时，按新顺序核对本条启用规则的输入和受影响下游。[字段改名、撤列或转只读](../../tests/runtime/page/semi-structured/excel-import/transform/references.test.ts#L102)均不派发，保留调序草稿。映射恢复后仅提交原键和顺序。允许把消费者移回生产者之后，无关历史断链不妨碍修复。

03-07-01-02 仍受正式合同阻塞。[按工作表导入](../../backend-api-contracts/endpoints.ts#L1184)和[按编码导入](../../backend-api-contracts/endpoints.ts#L1209)已登记文件和参数，两者响应内容类型均为 unknown。需导入服务方明确批准版本、原批次与来源行、逐目标许可、未处理与拒绝原因、实际输出键、结果未知时原批次查询合同。恢复后用混合结果批次验证，接收人按输出键独立重开，未知不重发。

第 928 批（03-07-01-01，版式引用和位置）。版式声明 configId 时，[主表](../../src/platform-adapters/resources/semi-structured/excel-import/layout/references.ts#L65)和[直接明细](../../src/platform-adapters/resources/semi-structured/excel-import/layout/references.ts#L85)分别核对原配置键，未声明仍按唯一物理来源及父子关系核验。[固定格](../../packages/spark-batch/src/excel-import/layout/definition.ts#L106)不能占用可能的明细行或随明细移动的表尾。核验[同来源换键和扩展保留](../../tests/runtime/page/semi-structured/excel-import/layout/references.test.ts#L79)、[第二行导致冲突时保留草稿](../../tests/runtime/page/semi-structured/excel-import/layout/references.test.ts#L112)、[相邻位置和动态同列](../../tests/runtime/page/semi-structured/excel-import/layout/definition.test.ts#L39)。实际工作簿一行、两行的输出仍待正式验证。

第 927 批（03-07-01-01，模板原件核验）。[场景声明](../../config/pages/semi-structured/excel-import-catalog/pagedata.json#L22)经[应用装配](../../src/platform-adapters/data-space/runtime.ts#L237)绑定[只读核验](../../src/platform-adapters/resources/semi-structured/excel-import/catalog/template.ts#L188)，按原上传命令键、回执定位和所选文件逐字节核对。[同路径同长度换件](../../tests/runtime/page/structured-config/catalog/excel-template.test.ts#L175)覆盖写回前后、重试与保留。[核验失败](../../tests/runtime/page/structured-config/catalog/excel-template.test.ts#L200)保留已写路径，重读不重写，操作结束后旧快照失效。[缺少核验视图](../../tests/runtime/page/structured-config/catalog/excel-template.test.ts#L225)不上传。正式发布与执行间的换版仍需服务端不可变版本及条件提交。

第 926 批（03-07-01-01，模板与方案绑定）。[选择模板](../../src/platform-adapters/resources/semi-structured/excel-import/catalog/template.ts#L94)记录目标空间和既有方案编码。新增方案的正式编码、目录未查询的转换开关从[上传前独立查询](../../src/platform-adapters/resources/semi-structured/excel-import/catalog/template.ts#L141)固定。按[完整且可读的原方案](../../src/platform-adapters/resources/semi-structured/excel-import/catalog/template.ts#L33)复核上传、路径写回和独立重读。[目标或转换改变](../../tests/runtime/page/structured-config/catalog/excel-template.test.ts#L103)时不沿用旧确认，已写路径保留原结果，恢复后不重写。另核[草稿选定目标后保存](../../tests/runtime/page/structured-config/catalog/excel-template.test.ts#L148)及[读取字节期间换规则](../../tests/runtime/page/structured-config/catalog/excel-template.test.ts#L161)。同路径模板字节复核见第 927 批，映射、源字段版本与正式批次另验。

更换模板或文件后尝试复用旧规则，核不可执行项。用一笔部分成功和一笔未知验证逐项接续。

## 异常与恢复

原批次保留已执行结果。更换输入须新核依据，不能按导入或校验的整体提示重放。
