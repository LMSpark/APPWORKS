# 03-06-09-02 办理文件及引用

[03-06-09 文件与引用包](03-06-09-capability-files.md) · [合同与依赖](03-06-09-capability-files.md#责任与前置) · [节点标准](../../docs/architecture/appworks-project-planning/README.md#节点格式)

[工作内容](#工作内容) · [现状与建设计划](#现状与建设计划) · [验收标准](#验收标准)

## 目标与边界

实现上传登记、引用维护和按权限打开，逐项记录状态。业务对象接收正式文件引用和读取结果。

## 责任与前置

**文件服务负责人** 牵头。文件来源、版本和适用对象。先按上级合同核对依赖和适用版本。只交付应用明确选用的部分。

## 工作内容

| 编号 | 功能 | 输入 | 办理 | 输出与接收方 | 失败判定 |
| --- | --- | --- | --- | --- | --- |
| 03-06-09-02-01 <a id="03-06-09-02-01"></a> | 识别文件版本 | 正式文件键、版本和目的对象 | 区分新上传、已有文件新引用与只读意图 | 页面知道所需许可及操作 | 按文件名选版本 |
| 03-06-09-02-02 <a id="03-06-09-02-02"></a> | 上传与登记 | 获准内容、原操作和来源 | 分别核传输、正式登记和凭据 | 对象编辑方取得可用文件引用 | 接收成功当引用已建 |
| 03-06-09-02-03 <a id="03-06-09-02-03"></a> | 关联与解除 | 业务键、文件版本、原引用 | 核关联、解除条件及其他引用，按对象回读 | 使用者核正式关联清单 | 解除一个引用即删除原件 |
| 03-06-09-02-04 <a id="03-06-09-02-04"></a> | 只读消费 | 原引用及访问许可 | 打开原版并区分缺件、损坏及拒绝 | 下游核实实际内容 | 浏览动作写入新文件 |

## 交付与接收

实现分工见[当前实现与差距](../../docs/architecture/code-map/README.md#project-p14)。先由本项目验证同名异版与引用失败，再由[04-03 页面动作、回传与退出](04-03-actions.md)接收。核对实际调用的版本、输入、结果及下游使用。

### 现状与建设计划

[spark-files](00-appworks-plan.md#package-spark-files)核原件、字节回执与快照名。专题页面与宿主适配承担领域规则，[spark-data](00-appworks-plan.md#package-spark-data)提供数据执行基础。先核文件版本和业务关联的独立凭据。需求工作台已接收独立的个人文件登记。项目正式绑定和 AI 接纳另核。 [判断口径](00-appworks-plan.md#从现有包查建设计划)

| 交付项 | 已有功能与源码 | 优先动作 | 缺口或未证条件 | 建设与接收 |
| --- | --- | --- | --- | --- |
| [03-06-09-02-01](#03-06-09-02-01) 识别文件版本 | 适配器区分目标和写前快照，文档按来源读取。[file-resource-adapter.ts 56](../../packages/spark-data/src/query/file-resource-adapter.ts#L56)、[file-resource-adapter.ts 114](../../packages/spark-data/src/query/file-resource-adapter.ts#L114)、[document-resource.ts 81](../../src/platform-adapters/resources/semi-structured/json-data/document-resource.ts#L81) | 验证复用 | 同名文件、内容版本与业务引用需独立核对 | 按来源及原版打开两份同名文件，失效引用不得替换 |
| [03-06-09-02-02](#03-06-09-02-02) 上传与登记 | 工作台按原文件主动登记，保留正式文件键并核对原件。持有键时可独立重查，先后读取登记并比对实际下载字节。缺回执时禁止重发。[lowcode-design-file-upload.ts 125](../../src/platform-adapters/api/design/lowcode-design-file-upload.ts#L125)、[file-data-resource.ts 132](../../src/platform-adapters/resources/semi-structured/file-data/file-data-resource.ts#L132)、[upload-attempt.ts 65](../../packages/spark-files/src/upload-attempt.ts#L65)、[registered-file.ts 44](../../packages/spark-files/src/registered-file.ts#L44)、[planning-file-resource.ts 126](../../src/platform-adapters/resources/shared/planning-file-resource.ts#L126)、[planning-file-resource.ts 82](../../src/platform-adapters/resources/shared/planning-file-resource.ts#L82)、[ProjectPlanningDocumentImportDialog.vue 242](../../src/views/features/application/application-function-management/ui/blueprint-planning/ProjectPlanningDocumentImportDialog.vue#L242) | 验证复用 | 本人登记及原件已在本地接通。待实服确认原键、许可、读取和未返回文件键时的原请求查证。 | 按正式文件键在新工作区核原件。项目引用和解除交 03，需求修订和 Agent 使用交 03-02-01。<br>验证用例　[dev-state-project-planning.test.ts 154](../../tests/app/dev/dev-state-project-planning.test.ts#L154) |
| [03-06-09-02-03](#03-06-09-02-03) 关联与解除 | Excel 目录按方案键、租户模板路径与内容摘要显示当前可见引用。确认后只清空该方案路径，回读原方案、原件和其余引用。两方案共用一份模板时，另一方案可独立重开。未知只核原提交。[file-references.ts 32](../../packages/spark-files/src/file-references.ts#L32)、[template-reference.ts 213](../../src/platform-adapters/resources/semi-structured/excel-import/catalog/template-reference.ts#L213)、[excel-import-list-page.vue 133](../../src/views/features/data-platform/semi-structured/excel-import/ui/excel-import-list-page.vue#L133) | 验证复用 | 本地范围是 Excel 模板。实服以两个授权方案共用同一模板验证原件、剩余引用和并发改挂。其他业务的附件仍须核各自的原始关联，不能据可见空集删除原件。 | 由文件方和业务方各查原键，已确认上传只补办明确未完成的关联<br>验证用例　[excel-template.test.ts 264](../../tests/runtime/page/structured-config/catalog/excel-template.test.ts#L264)、[formal-topic-pages.test.ts 522](../../tests/runtime/page/structured-config/catalog/formal-topic-pages.test.ts#L522) |
| [03-06-09-02-04](#03-06-09-02-04) 只读消费 | 正式目标有只读快照和文本读取入口。[file-resource-adapter.ts 375](../../packages/spark-data/src/query/file-resource-adapter.ts#L375)、[document-resource.ts 81](../../src/platform-adapters/resources/semi-structured/json-data/document-resource.ts#L81) | 验证复用 | 只读重开须证实没有新增引用、上传或隐式覆盖 | 核同一原版连续打开两次，再撤权重开，检查访问结果与写入次数 |

2026-12-26 公共包连续落地（03-06-09-02-04，本地已验）。[文件管理页下载](../../src/views/FileDataManager/FileManager/index.vue#L158)在核完原目录行与字节后走 `pageService.downloadFile`，浏览器保存不提交 DataSet。本轮不跑会 `listen` 的全量测试；定向与跨层、`pnpm run verify` 通过。未接实服回执。

2026-12-20 [第 1247 批](../data-space-retirement-ledger.md#appworks-capabilities-1247)（03-06-09-02-02）。独立建立 spark-files，统一单文件上传、原回执核验、快照名与版本清单。三个上传命令继续使用原 DataView，十个版本调用点直接消费包。

2026-12-21 [第 1270 批](../data-space-retirement-ledger.md#appworks-snapshot-identity-1270)（03-06-09-02-01、04，本地已验）。[文件包](../../packages/spark-files/src/snapshot.ts#L44)按原文件和唯一编号核历史。[工具预览](../../src/platform-adapters/page-delivery/page-tool-file-dataview.ts#L343)拒绝非规范输入。[场景快照](../../packages/spark-project-model/src/project/project-workspace.ts#L646)共用顺序扫描，版本零可读，新快照至少为 1。目录矛盾保留已发原次，纠正后只读核验，不重传。

2026-12-22 [第 1283 批](../data-space-retirement-ledger.md#appworks-delivery-1283)（本地复核）。02、03 保留部分接通。上传字节和写入引用各自复核。附件登记缺版本与原需求对应，解绑后须核其他引用和保留条件。

2026-12-22 [第 1285 批](../data-space-retirement-ledger.md#appworks-integration-1285)（02、03，本地复核）。复查上传、资产登记、业务绑定及移除四段。单项解除不能以删除原件实现。
2026-12-22 [第 1284 批](../data-space-retirement-ledger.md#appworks-connections-1284)（02、03，本地复核，合并回归通过）。复核通用传输和模板发布。原需求修订的附件登记与解除引用仍缺正式服务关系，不移除文件。

2026-12-22 [第 1287 批](../data-space-retirement-ledger.md#appworks-planning-files-1287)（02，本地已验）。复用文件包和原工作台租约，单独核对资料登记与原件。正式引用另取项目修订回执。 按原文件键两次确认登记并核原件，拒绝同名换件、撤权和版本倒退，未决不重传。

## 验收标准

2026-12-27 [第 1307 批](../data-space-retirement-ledger.md#appworks-handoff-1307)（主仓 main，本地合并验收通过，实服另验）。按计划文件名核原 22 项，限一个合并批。03 本地接通。逐项列明实际接收路径和未核条件。

2026-12-27 [第 1306 批](../data-space-retirement-ledger.md#appworks-handoff-1306)（主仓 main，原编号合并验收通过）。按计划文件名核余下 22 项，限一个合并批。03 原关联已复查。逐项列明实际接收路径和未核条件。

2026-12-27 [第 1304 批](../data-space-retirement-ledger.md#appworks-scope-1304)（主仓 main，本地合并验收通过）。按计划文件名核原 23 项，限一个合并批。03 解除条件待证。逐项列明实际接收路径和未核条件。

2026-12-22 [第 1282 批](../data-space-retirement-ledger.md#appworks-contracts-1282)（本地已验）。02、03。原次字节重读中或失败后撤回旧确认。PDF 复核仍可按原文件与路径只读重试，任务派发须重新取得确认。正式采用和明确未采用均复核原行、路径及同步证明后释放本地持有的文件。登记、共享引用和留存条件待核。

2026-12-21 [第 1263 批](../data-space-retirement-ledger.md#appworks-package-review-1263)（03-06-09-02-02、03）。[文件包](../../packages/spark-files/src/upload-attempt.ts#L58)只在原命令已按字节确认、原名和原生大小一致、调用仍有效时交出回执。[富文本](../../src/platform-adapters/api/platform/resources/rich-text/rich-text-image-upload-resource.ts#L121)再核图片路径可读。[模板发布](../../src/platform-adapters/api/platform/resources/semi-structured/excel-import/template-upload-resource.ts#L117)在独立证明前后复核，[PDF](../../src/platform-adapters/resources/semi-structured/pdf-inspect/upload-resource.ts#L72)在交接和重查时核原回执。文件名、大小不能证明内容相等。

第 1089 批（03-06-09-02-02，本地验证）。[原次登记核验](../../src/views/features/data-platform/semi-structured/json-data/ui/json-data-script-host.ts#L223)以文件派发前的正文核对原行和只读回查。[目录拒绝后原行及同名文件同时改变](../../tests/runtime/page/semi-structured/json-data-page.test.ts#L737)时禁止登记，恢复原文后按原键登记一次，文件只上传一次。服务并发条件仍待验证。

第 924 批（03-06-09-02-04，文件下载）。[下载视图](../../src/platform-adapters/resources/semi-structured/file-data/file-data-resource.ts#L168)从字节返回到[字段读取](../../src/platform-adapters/resources/semi-structured/file-data/file-data-resource.ts#L185)持续核原目录行和文件名。[目录移除、同名重列、拒绝](../../tests/runtime/page/semi-structured/file-data-resource.test.ts#L376)后不能从旧视图快照取得原字节，恢复后重新读取。[文件管理页](../../tests/runtime/page/semi-structured/file-data-resource.test.ts#L410)连续两次下载，第三次服务拒绝时提示错误，未再创建下载链接，零上传、零删除。无法撤回已交付字节，正式版本和实服撤权另验。

第 923 批（03-06-09-02-03，JSON 目录关联）。[原键回读](../../src/platform-adapters/resources/semi-structured/json-data/document-resource.ts#L124)要求路径与创建时提交的空字符串一致，其他路径即使末段同名仍保留待核状态。[首次回读](../../tests/runtime/page/semi-structured/json-data-page.test.ts#L587)拒绝装载替代文件，[创建及导入恢复](../../tests/runtime/page/semi-structured/json-data-page.test.ts#L553)在原定位恢复后才解除提示，全程各写一次。既有文件打开规则不变。解除及原件留存待服务方提供正式引用清单和条件解除合同。

第 922 批（03-06-09-02-02，JSON 正文上传及目录登记）。[首次登记和明确拒绝后再登记](../../src/views/features/data-platform/semi-structured/json-data/ui/json-data-script-host.ts#L167)均先通过原文件视图[只读核对](../../src/views/features/data-platform/semi-structured/json-data/ui/json-data-script-host.ts#L223)正文、原行可读性和待建目录路径。核[重试时替换、缺失、改向及导入](../../tests/runtime/page/semi-structured/json-data-page.test.ts#L621)、[首次登记前同名替换](../../tests/runtime/page/semi-structured/json-data-page.test.ts#L653)和[未知结果只核原请求](../../tests/runtime/page/semi-structured/json-data-page.test.ts#L669)。文件确认后不重传。正式版本条件及检查后并发替换仍待服务验证。

第 921 批（03-06-09-02-01，JSON 文件来源）。[打开](../../src/platform-adapters/resources/semi-structured/json-data/document-resource.ts#L60)固定目录键、原路径和创建意图，[首次查询](../../src/platform-adapters/resources/semi-structured/json-data/document-resource.ts#L73)及[传输前后](../../src/platform-adapters/resources/semi-structured/json-data/document-resource.ts#L67)复核原来源。完整路径参与文件目标身份，不投影到正文行，不改变服务定位。核[同名换源与同源重查](../../tests/runtime/page/semi-structured/json-document-file.test.ts#L121)、[原响应丢失后恢复](../../tests/runtime/page/semi-structured/json-document-file.test.ts#L154)和[延迟查询及独立重开](../../tests/runtime/page/semi-structured/json-document-file.test.ts#L174)。旧草稿不能发往同名新来源，未知只核原目标。路径相同仍须按正文基线校验，正式文件版本与企业归属待文件服务方取证。

2026-12-13 第三十七批（文件与引用，1 批）核验文件视图重装配和目录查询的固定输入。同值换序应复用，嵌套缺项与显式空输入应区分，冲突时不得调用文件传输或目录列举。同键目标字段也按原生值锁定，文件保留历史范围。两轮新增反例各 2 项先失败，修复后定向 46 例及页面工具消费者 245 例通过。实服待验。

上传成功但登记失败后仅恢复未完成部分。原文件只读打开两次，确认零上传、零新增引用。

## 异常与恢复

回执不明按原文件和请求查状态。引用失败保留已确认文件，解除引用不得推断原件可删。
