# 03-07-08-02 生成并交付产物

[03-07-08 报表与导出包](03-07-08-capability-reporting.md) · [合同与依赖](03-07-08-capability-reporting.md#责任与前置) · [节点标准](../../docs/architecture/appworks-project-planning/README.md#节点格式)

[工作内容](#工作内容) · [现状与建设计划](#现状与建设计划) · [验收标准](#验收标准)

## 目标与边界

按原请求执行生成，独立登记任务终态及原产物版本。接收人取得正式产物及适用口径。

## 责任与前置

**报表交付负责人** 牵头。适用模板和获准的完整过滤范围。先按上级合同核对依赖和适用版本。只交付应用明确选用的部分。

## 工作内容

| 编号 | 功能 | 输入 | 办理 | 输出与接收方 | 失败判定 |
| --- | --- | --- | --- | --- | --- |
| 03-07-08-02-01 <a id="03-07-08-02-01"></a> | 选择模板 | 模板、数据范围和版本 | 核模板适用性与参数，不把预览认作出件 | 使用人确认输出口径 | 仅有目录配置就认定可导出 |
| 03-07-08-02-02 <a id="03-07-08-02-02"></a> | 生成正式成果 | 获准完整过滤和原请求 | 由正式执行方生成，记录任务结果和产物标识 | 接收人按本次任务取得目标版本 | 导出只含当前页 |
| 03-07-08-02-03 <a id="03-07-08-02-03"></a> | 交付与再访问 | 产物版本、访问范围和文件引用 | 按适用文件合同核原件与接收资格 | 下游独立打开确认内容 | 撤权后沿用历史入口 |

## 交付与接收

实现分工见[当前实现与差距](../../docs/architecture/code-map/README.md#project-p18)。先由本项目验证预览、正式导出与撤权，再由[03-06 数据、查询与文件选配](03-06-data-options.md)接收。核对实际调用的版本、输入、结果及下游使用。

### 现状与建设计划

[spark-report](00-appworks-plan.md#package-spark-report)负责报表目录、版本和模型绑定的保存与回读。专题页面与宿主适配负责执行域和业务输入，[spark-data](00-appworks-plan.md#package-spark-data)提供数据执行基础。先核正式模板及渲染入口，再交任务和实际产物。文件能力仅在输出引用文件时接入。 [判断口径](00-appworks-plan.md#从现有包查建设计划)

| 交付项 | 已有功能与源码 | 优先动作 | 缺口或未证条件 | 建设与接收 |
| --- | --- | --- | --- | --- |
| [03-07-08-02-01](#03-07-08-02-01) 选择模板 | 报表头、所属应用、启用版本和数据空间已独立核对。按 version_dataid 读模型与关系，列唯一主表、业务主键和可达明细，拒绝缺失、循环和重复路径。[output-source.ts 54](../../packages/spark-report/src/output-source.ts#L54)、[report-management-page.vue 218](../../src/views/features/integration/report/ui/report-management-page.vue#L218)、[output-source.ts 85](../../packages/spark-report/src/output-source.ts#L85)、[output-scope.ts 20](../../packages/spark-report/src/output-scope.ts#L20)、[output-scope.ts 13](../../src/platform-adapters/resources/integration/report/output-scope.ts#L13)、[report-management-page.vue 225](../../src/views/features/integration/report/ui/report-management-page.vue#L225)、[report-management-page.create-and-recovery.test.ts 466](../../tests/runtime/application/report/report-management-page.create-and-recovery.test.ts#L466) | 验证复用 | 模板选择方还需从实际业务页带入获准的单据键，核同版模板和参数适用性。设计元数据不能代替业务查询许可。 | 使用人从单据选模板，按同版主键和可达明细确认范围 |
| [03-07-08-02-02](#03-07-08-02-02) 生成正式成果 | File/report/export 可按 reportid 和一条业务 rowid 递归查明细，接受 saveType、savePath 与格式。当前报表目录没有获准单据、存储位置或实际派发。[endpoints.ts 1003](../../backend-api-contracts/endpoints.ts#L1003)、[output-source.ts 54](../../packages/spark-report/src/output-source.ts#L54)、[output-scope.ts 20](../../src/platform-adapters/resources/integration/report/output-scope.ts#L20) | 补齐功能 | 业务方给出首个可导出的原记录和存储策略。报表方核一次生成可追踪的请求与目标版本，按实际业务记录核完整明细。 | 核获准单据及各层明细。接收人按原次取得可复核版本，不从本页列表造输入 |
| [03-07-08-02-03](#03-07-08-02-03) 交付与再访问 | 出件返回 state、fileName、filePath。同一存储位置按业务键和格式命名，重复出件可能覆盖。现有读文件入口不能单独证明原成果。[endpoints.ts 1003](../../backend-api-contracts/endpoints.ts#L1003)、[file-resource-adapter.ts 793](../../packages/spark-data/src/query/file-resource-adapter.ts#L793) | 核定合同 | 报表和文件方核产物不可变引用或等价版本证明，再由接收人独立打开。二次出件后比对旧版，撤权后旧入口与新实例均须拒绝。 | 按原生成任务记录产物版本，接收方独立打开，撤权后再次核验 |

2026-12-21 [第 1271 批](../data-space-retirement-ledger.md#appworks-report-delete-1271)（03-07-08-02-01）复用[报表和版本管理](03-07-03-reports.md#03-07-03-01)的原键核对。删除回执与目录一致性分开验收。生成报告和交付产物仍待正式引擎合同。

2026-12-20 [第 1248 批](../data-space-retirement-ledger.md#appworks-domain-packages-1248)（03-07-08-02-01）。独立报表包，统一目录、版本和绑定的同批提交、回执与后置回读。报表生成仍缺正式引擎合同。

2026-12-20 [第 1247 批](../data-space-retirement-ledger.md#appworks-capabilities-1247)（03-07-08-02-01）。报表目录交由公共入口捕获查询参数。模板选择和版本回执保留业务核对。尚无可替换的正式报表引擎或第二种生成合同。

第 1014 批（03-07-08-02-01，模板选择的目录前提）。[模型选择](../../src/views/features/integration/report/ui/report-model-dialog.vue#L71)从报表头固定可读应用归属、原启用版本、同一报表版本键集合，保留两侧独立修正模型的能力。确认前复核原版本和当前查询中选定的空间。提交范围仅含报表头及启用版本实际变更的空间字段。目录归属不授予应用使用权，也不证明空间可供模板运行。

[确认后的回读](../../src/views/features/integration/report/ui/report-model-dialog.vue#L155)按原应用、报表、版本和两侧空间键核对，原兄弟版本须仍属该报表，允许新增未启用版本。回读失败、延期或目标偏离时清除候选选择，隐藏提交并保留本次确认提示。[重读原绑定](../../src/views/features/integration/report/ui/report-model-dialog.vue#L169)复用两表读取，不调用保存，不覆盖其他草稿。关闭后不保留跨实例重试能力。[目录接收](../../src/views/features/integration/report/ui/report-management-page.vue#L178)仅由原窗口更新提示。

[选择后变化](../../tests/runtime/application/report/report-management-page.multi-record-failure.test.ts#L914)和[回读恢复](../../tests/runtime/application/report/report-management-page.multi-record-failure.test.ts#L928)使用本地挂载验证。正式模板选择、生成和独立打开仍依赖[报表服务合同](03-07-03-reports.md#验收标准)。恢复后以同一报表键切换所属应用和模板修订，分别核原授权范围、模板适用性、实际预览、生成结果和接收人再访问。

2026-12-21 [第 1256 批](../data-space-retirement-ledger.md#appworks-package-function-review)（03-07-08-02-01）。[原场景](../../config/pages/integration/report-management/pagedata.json)固定按报表键限定版本。删除、历史版本和模型绑定共用[范围校验](../../packages/spark-report/src/version-scope.ts)，分别核单份报表与无过滤目录。第 1246、1248 批只核了查询总数与分项回执。新增[两个反例](../../tests/runtime/application/report/report-management-page.multi-record-failure.test.ts#L730)在筛选只余一个版本或报表头误填数组时，原先均派发两次保存。修正后均为零，保留两个版本。跨层包内 3 项、页面 77 项通过，未验引擎出件。

2026-12-22 [第 1283 批](../data-space-retirement-ledger.md#appworks-delivery-1283)（本地复核）。01 补独立核对报表头、唯一启用版本和模型的正式查询。02、03 仍缺交付。已定位按业务行生成文件的接口，原业务输入、存储位置、任务结果、不可变版本和撤权验证未闭合，目录不派发生成。

2026-12-22 [第 1285 批](../data-space-retirement-ledger.md#appworks-integration-1285)（01、02、03，本地复核）。出件来源从启用版本追到主模型、业务主键和关联明细。包 12 项、主项目 20 项通过。未以报表目录键派发单据出件。
2026-12-22 [第 1284 批](../data-space-retirement-ledger.md#appworks-connections-1284)（01、02、03，本地复核，合并回归通过）。核对出件来源增加按原键独立读应用及版本键复核。未接业务行正式写入、产物版本和授权再访问。

## 验收标准

2026-12-22 [第 1281 批](../data-space-retirement-ledger.md#appworks-joins-1281)（本地联验）。01。[报表包](../../packages/spark-report/src/version-scope.ts#L30)统一当前报表与总目录的版本归属、原键和启用状态。历史版本在重复启用或状态无效时拒绝展示，可只读恢复。模型绑定仍核原报表及版本集合，确认后不重写。模板适用范围、参数与正式出件仍待引擎合同。

2026-12-20 [第 1246 批](../data-space-retirement-ledger.md#appworks-shared-host-1246)（03-07-08-02-01，本地已验）。报表头、版本、模型绑定保留变更范围、原批次及回读。联合保存的视图回执交给数据包核对。变更目标在派发前固定，等待中改选、额外及重复回执的反例通过。报表新增仍逐视图保留已确认记录和待补权限。

在多页结果上生成报表，核完整过滤口径、模板和产物版本。更改源数据后重开原产物，再查撤权后的访问。

## 异常与恢复

缺正式模板运行合同则停出件，保留可核目录。任务已完成但产物读取失败时只补读。
