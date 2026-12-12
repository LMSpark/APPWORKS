状态：draft

# 既有取证 04-01 · JSON 文件与数据

既有专项执行和取证资料。现行承接工作包为 [W-17](../docs/architecture/appworks-project-planning/plan-tree/07-capabilities/07-01-foundation-capabilities.md#w-17)、[W-14](../docs/architecture/appworks-project-planning/plan-tree/06-runtime/06-01-page-runtime.md#w-14)、[W-15](../docs/architecture/appworks-project-planning/plan-tree/06-runtime/06-02-original-operation.md#w-15)。

依据原工作包职责、当前源码与正式证据推进，对应工作包、用例和前置以父计划为索引。 [专题取证说明](04-plan-appworks-functional-requirements-optimization-files-integrations.md) · [既有任务及取证索引](../docs/architecture/appworks-project-planning/legacy-acceptance-crosswalk.md) · [需求说明书](../docs/architecture/appworks-functional-requirements.md)

## 2. 第 11 包 · JSON 定义、数据与通用文件

**正文与登记。** `Base_JsonData@default` 的 `rowid + path` 提供目录行的可读证明。`JsonDocumentFile` 将非空 `path` 的末段作为 `jsondatapath` 根目录文件名，空路径用 `rowid.json`。两个目录键若解析到同一文件名，当前文件视图分开持有目录键，实际定位相同，是否允许共享须由正式来源合同确认。新建／导入使用原生两侧草稿，先走禁止覆盖的正文上传并核原字节，再保存原目录 ID。普通新建在接纳登记回执后刷新当前目录页，同键可见时按新行重开。导入确认后直接收窗，独立重开另验。已确认后目录读失败时可重读当前列表。原提交、按原键读回和列表现态分别记。已存在正文经原值预读后覆盖上传，`revision:null`，暂缺服务端原版本条件。正文 owner 当前不提供删除。 [JSON 场景](../config/pages/semi-structured/json-data/pagedata.json) · [正文 owner](../src/platform-adapters/resources/semi-structured/json-data/document-resource.ts) · [原正文及目录编排](../src/views/features/data-platform/semi-structured/json-data/ui/json-data-script-host.ts) · [上传及字节回读](../src/platform-adapters/api/design/lowcode-design-file-upload.ts)

**消费模型。** 数据空间来源从 `Base_JsonData@sourceCandidates/sourceDetails` 按原登记键重读。正式模型保存 `Type=JSON`、`DbId=原登记键` 和 `MetaName` 来源名称。六个预置输出是设计字段，服务声明的行键或无键结果需独立验收。消费侧用正式 `modelId/modelName` 装配 DataTable 和命名 DataView，正式查询使用消费模型注册名及所属场景。端点台账中的 JSON 专用接口未接入此链。 [正式来源视图](../config/pages/data-platform/data-space-design/pagedata.json) · [来源读取与建模](../src/platform-adapters/data-space/model-source/model-source-reader.ts) · [正式查询模型与字段](../packages/spark-data/src/query/formal-owner/query/query-table.ts)

**文件资源。** `FileDataCatalog@default` 的 `fileName` 是同执行域 `filedata` 根目录资源键，`path` 由名字派生，目录时间仅供显示。`download` 依据原行和原定位下载。现有 owner 每次只接纳一个上传或删除，上传按不覆盖 ACK 确认实际定位及原字节，已有文件名可以由服务另行分配。当前无替换能力。删除按文件名调用，回列只确认目录同名是否仍存在，尚无原对象版本条件。 [通用文件 owner](../src/platform-adapters/resources/semi-structured/file-data/file-data-resource.ts) · [删除协议](../src/platform-adapters/api/design/lowcode-design-api.ts#L250)

**存量证据。** D99 两次独立打开同一 JSON 正文，另两次从应用域按正式名下载同一原文件并核摘要。已有自有测试文件与登记的受控写入和回读样本。历史授权会话可读 JSON 正文，但正式消费模型的 `SelfRefData` 请求由服务拒绝，DataView 保持失败、错误及零结果。该次只证明该人和该执行域的裁决。企业无应用域文件列表曾在派发前被挡。`Base_FileManager` 元数据登记存在，当时正式主键读取失败。应用内按文件名读取、企业读取与原数字登记分别取证。 [D99 正文与应用文件](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-02.md#d99-json-and-file-readback-20261125) · [正文可读与业务模型拒绝](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-06.md#2026-11-02-json-下游模型只读烟测与公共错误呈现修复) · [受控写入及原业务边界](../config/pages/semi-structured/json-data/README.md)

| 验收分支 | 原入口、owner、回执、按键读回及下游 | 失败与恢复 |
| --- | --- | --- |
| FR-11-01 定义与实际数据 | 原登记键 → 原正文定位，正文与登记分别确认 → 独立重开两侧 → 从正式消费模型对账 `DbId`、原登记键、模型 ID／注册名与发布场景 → 用消费 DataView 读已知非空叶值及实际父子关系，核正式有效字段和声明的行键或无键。 | 同名同路径不同原登记按正式归属对账。正文非法、缺失与无权分开。原正文已确认后的失败只继续原登记或独立回读。合法空需完整回执，服务拒绝或漏返保留错误。整定义删除验有引用、无引用、权限不可见和版本冲突，引用核验覆盖同址原登记、模型及其他消费者。 |
| FR-11-02 通用文件 | 从原入口以同人、同文件域和适用操作许可进入 FileDataCatalog，上传捕获原 `File` 及 ACK，核字节和目录。存在业务登记时另用正式数字键核关联。独立下载回核文件名内的原对象身份、版本及字节，再核消费者引用。 | 同名替换应按原版本有条件裁决。明确业务拒绝就按原拒绝结算。缺 ACK 或后续读取失败时只核原操作；仅见同名消失时记录目录现态。覆盖损坏、缺失、无权、丢回执和取消。数字登记与物理删除分别读回。 |

**并发与原操作验收。** 正文以两条登记指向同一根目录文件为对照，分别在预读前与预读后插入另一人修改。前者应报告冲突，后者依服务原版本条件裁决，验拒绝后对方内容仍在。原上传未生效、另一次操作形成相同正文时，读取一致只证明现态。通用文件分别以异字节和同字节的同名替换验下载与条件删除，再令原删除明确返回 403、另一已获准操作删除同名，验原裁决仍为失败、核验零次重发。回执缺失与明确拒绝走各自原分支。跨重开恢复需要原操作关联；按名称、时间或摘要匹配只记适用读取结论。 [原值及回读判定](../packages/spark-data/src/query/file-resource-adapter.ts) · [文件回列与待核](../src/platform-adapters/resources/semi-structured/file-data/file-data-resource.ts#L83)

## 3. 正文到登记、消费与删除的接续

按同一执行域固定原登记键、正式物理目标和适用版本。先判断原操作的回执，再用独立查询核关系和实际消费。 [AT-11 验收分项](../docs/architecture/appworks-functional-requirements.md#at-11-json-与通用文件分项)

| 交接 | 本地复验与源码事实 | 工作令内的验收出口 |
| --- | --- | --- |
| 正文确认至登记派发 | 挂载在正文确认后、登记首次派发前替换或移除原文件，原登记仍提交一次。自动重开分别显示替换字节或文件缺失。内存候选复用同 owner 的临时查询按原定位读正文。两种情况下均保留原目录草稿、登记零派发，恢复相同字节后仅继续一次原登记。 [原宿主](../src/views/features/data-platform/semi-structured/json-data/ui/json-data-script-host.ts#L129) · [JSON 原生挂载](../tests/runtime/page/semi-structured/json-data-page.test.ts) | 正文确认、登记派发和适用的服务端条件分别核验。登记只接续本次已确认的正文目标和适用版本，独立读取失败时仅核原文件。客户端先读能阻止已观察到的变化，读后至服务提交间仍须有正式绑定条件。 |
| 目录原回执与原键读取 | 原登记请求零写，另一笔产生同键和相同字段后，兼容核验可关闭创建并打开正文。仅在隔离配置中要求该正式 DataTable 的原回执后，原目录保持待核，正文上传及原登记都未重发。现有正常新建对照也通过。 [目录登记](../config/pages/semi-structured/json-data/pagedata.json) · [恢复入口](../src/platform-adapters/resources/semi-structured/save-receipt.ts#L30) | 两个 owner 各核原次关联和终态。另一笔产生相同目录行或正文时，分别签本次可读现态。原登记未知仅核原次，明确未应用的目录操作按原许可和正文条件明确接续。 |
| 原键权限读取至目录与重开 | 新增行先按原键读权限，普通创建再刷新当前列表。同键后来改指时自动重开另一个正文，原正文仍在。分页未包含已确认原行时静默收窗。只让后置列表读取失败时可显示重试，也可离开；重新进入后可查当前行和正文，原回读提示已丢。导入确认后直接收窗，与普通创建的自动重开分别验。 [按键权限补读](../packages/spark-data/src/query/formal-owner/request/runtime-api.ts#L707) · [后置列表和重开](../src/views/features/data-platform/semi-structured/json-data/ui/json-data-script-host.ts#L145) | 现态列表作为当前页单列。登记和正文使用各自正式原键或规范化定位进行独立回读。覆盖原行在后页、正文改指或不可读、目录读失败及获准跨会话恢复。只读恢复保持两类原写入计数不变。 |
| JSON 业务模型与完整结果 | 来源选择和确认仅投影目录 `rowid/name`，绑定以 `DbId` 保留登记键，运行仍按正式模型 ID 和注册名装配，请求按注册名。隔离的 `SelfRefData` 读取对返回总数高于实际行数报错；总数等于当前行数但声明还有下一页时接纳当前行；`data:null` 被解为空且无总数信号。 [来源选择](../src/platform-adapters/data-space/model-source/model-source-reader.ts) · [运行查询](../packages/spark-data/src/query/formal-owner/query/query-resource.ts#L77) · [包络对照夹具](../tests/runtime/data-space/formal-owner/data-space-query-parity.test.ts) | 分别验同名登记不同键、同登记改指和两模型的正式消费。实际读取核版本、业务叶值、父子关系、键或无键及完整范围。保留服务明示的完整数组合同。显式未读完、正式空、包络不足及权限拒绝分别取得正式裁决。 |
| 同址别名与整定义删除 | 两个登记键可解析到同一根目录对象。独立实例对照中，原文件响应丢失但字节已经写入，第二实例按另一登记键读同址并另存。原实例待核，此后再核报冲突，原写未重发。现行正文 owner 禁止删除，历史目录删除许可及按单个登记键查询无引用各只覆盖原查询。 [正文定位及能力](../src/platform-adapters/resources/semi-structured/json-data/document-resource.ts) · [正文对照夹具](../tests/runtime/page/semi-structured/json-document-file.test.ts) | 按执行域和正式物理对象核所有归一定位的目录键、模型及其他持久消费者，含空路径回退与不同前缀同末段。服务在实际条件提交时复核新引用及改指。正式删除后按同一原操作关联重开两个分项，未知仅核原次，缺行和 404 各记本次现态。 |
| 通用文件下载与删除 | 固定原目录行及路径时，下载可以读到同名替换后的字节。此入口未使用已有的 V2 stat/hash 适配。明确 403 拒绝后，owner 仍登记待核；另一笔使同名不再出现时，可据目录缺失结算原删除为确认。窄范围内存候选在明确 403 时保留失败及原草稿，独立读到空目录也不结算原删除。 [文件 owner](../src/platform-adapters/resources/semi-structured/file-data/file-data-resource.ts) · [V2 元数据适配](../src/platform-adapters/api/design/lowcode-design-api.ts#L163) · [文件资源夹具](../tests/runtime/page/semi-structured/file-data-resource.test.ts) | 下载以正式对象、适用原版本和字节对账，数字登记及版本关联另验。明确拒绝保留原拒绝，丢回执只查原操作。后到同名消失及同名重建分别记录，替换与删除的版本条件由服务给出。 |
| 通用文件 ACK、回列和打开 | 实际上传 SDK 与文件 owner 装到隔离 DataSet。ACK 后首次读到原字节。回列时以同名另一份字节替换原对象，保存仍接纳该目录名；独立刷新目录后的下载读到替换字节。无替换对照读到原字节，两组各上传一次。 [原字节核验](../src/platform-adapters/api/design/lowcode-design-file-upload.ts#L130) · [回列及下载](../src/platform-adapters/resources/semi-structured/file-data/file-data-resource.ts#L99) | 原 ACK 与字节按其时点保留。回列另核目录的正式对象及修订，独立打开再核实际字节及业务引用。已被替换时登记现态及原版本是否仍可读，已确认上传零重发。 |

## 二进制文件派发与报表模板交接

在现有 Excel 模板命令的隔离对照中，原 File 异步读取后失效的既有用例会拒绝且零传输。新增对照把失效移到请求拦截阶段，仍产生一次上传及一次字节回读，命令视图确认原方案路径。另让拦截器明确拒绝，实际零派发，命令却保留未知且只核原次。报表模板若采用这一基础适配，须按原 owner 和实际传输边界确认原 File、获准版本、执行域和权限。明确零派发维持未提交，已发丢回执沿原次核验，已确认之后只读原回执定位的文件。报表版本关联按自己的正式回执与独立读回验收。 [上传适配](../src/platform-adapters/api/design/lowcode-design-file-upload.ts#L105) · [文件命令夹具](../src/platform-adapters/api/platform/resources/semi-structured/excel-import/template-upload-resource.test.ts) · [报表实际采用](04-05-plan-appworks-functional-requirements-optimization-report-runtime.md#版本条件模板写入与原产物)

**文档出口与实服恢复。** FR-11、DX-10 与 AT-11 分别核正文、登记、实际消费和通用文件。优先用获准历史原登记、原文件及实际有权的非空消费模型零写入对照，保留 97DC 拒绝样本。另取企业域各操作许可、适用数字登记与物理映射、原操作或条件版本合同。获准后按原工作包组织一个专题验收批，实际写入用清楚隔离的自有样本。Excel 与 PDF 分别沿 DX-11、DX-12。 [文件场景](../config/pages/semi-structured/file-manager/pagedata.json) · [通用文件夹具](../tests/runtime/page/semi-structured/file-data-resource.test.ts) · [JSON 正文夹具](../tests/runtime/page/semi-structured/json-document-file.test.ts) · [JSON 挂载夹具](../tests/runtime/page/semi-structured/json-data-page.test.ts) · [模型来源夹具](../tests/runtime/data-space/model-source/model-source-reader.test.ts) · [同名来源夹具](../tests/runtime/page/structured-config/logic-view/logic-view-source-views.test.ts) · [输出设计回读夹具](../tests/runtime/page/structured-config/logic-view/output/publication.test.ts)
