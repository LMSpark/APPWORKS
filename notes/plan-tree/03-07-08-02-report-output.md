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

[spark-report](00-appworks-plan.md#package-spark-report)负责报表目录、版本和模型绑定的保存与回读，核对业务单据、限定目录及产物证据。专题页面与宿主适配负责执行域和业务输入，[spark-data](00-appworks-plan.md#package-spark-data)提供数据执行基础。先核正式模板及渲染入口，再交任务和实际产物。文件能力仅在输出引用文件时接入。 [判断口径](00-appworks-plan.md#从现有包查建设计划)

| 交付项 | 已有功能与源码 | 优先动作 | 缺口或未证条件 | 建设与接收 |
| --- | --- | --- | --- | --- |
| [03-07-08-02-01](#03-07-08-02-01) 选择模板 | 主项目在已核发布内容的业务页装配命令，按登录人、应用、节点和主场景核有效标签，按原行业务模型、模板、启用版本及明细范围提示确认。确认后复核，切行、换版或撤权即拒绝。[main.ts 340](../../src/main.ts#L340)、[business-file-permission.ts 27](../../src/platform-adapters/resources/shared/business-file-permission.ts#L27)、[business-output.ts 25](../../src/platform-adapters/resources/integration/report/business-output.ts#L25)、[output.ts 56](../../packages/spark-report/src/output.ts#L56) | 验证复用 | 本地范围为当前应用已声明的单据与模板。实服用正式发布动作和本人授权核对允许及拒绝各一例，普通目录与预览不授予出件权。 | 使用人从单据选模板，按同版主键和可达明细确认范围<br>验证用例　[business-file-host.test.ts 154](../../tests/runtime/application/report/business-file-host.test.ts#L154) |
| [03-07-08-02-02](#03-07-08-02-02) 生成正式成果 | 按获准主从范围及单据出件。每次生成独立 outputId 并在原获准目录下分开存放。回执固定原范围摘要、版本、出件号和文件摘要。同一单据多次出件可各按原回执独立取件。[output.ts 55](../../packages/spark-report/src/output.ts#L55)、[business-output.ts 35](../../src/platform-adapters/resources/integration/report/business-output.ts#L35)、[output-command.ts 65](../../src/platform-adapters/resources/integration/report/output-command.ts#L65) | 验证复用 | 本地证明接收人能复核原次文件。ExportController 在执行时选启用模板，未回显执行瞬间的模板版本。实服另核目录权限、换版竞争、原件留存及撤权。 | 核获准单据及各层明细。接收人按原次取得可复核版本，不从本页列表造输入<br>验证用例　[business-file-host.test.ts 187](../../tests/runtime/application/report/business-file-host.test.ts#L187) |
| [03-07-08-02-03](#03-07-08-02-03) 交付与再访问 | 结果视图可接收原行、模板版本、文件名、摘要与回执。新实例从有权读取的原业务行取回执，重新核接收资格、企业与原件，下载前比对实际字节并再次核许可。换件或撤权拒绝，不重新出件。[business-output.ts 77](../../src/platform-adapters/resources/integration/report/business-output.ts#L77)、[output-command.ts 58](../../src/platform-adapters/resources/integration/report/output-command.ts#L58)、[lowcode-design-api.ts 152](../../src/platform-adapters/api/design/lowcode-design-api.ts#L152) | 验证复用 | 本地范围为原回执已按业务规则留存且原件可取。实服需由业务方按原模型保存并重开回执，核独立接收、撤权与原件保留。摘要不能恢复被覆盖的版本。 | 按原生成任务记录产物版本，接收方独立打开，撤权后再次核验<br>验证用例　[business-file-host.test.ts 108](../../tests/runtime/application/report/business-file-host.test.ts#L108) |

2026-12-21 [第 1271 批](../data-space-retirement-ledger.md#appworks-report-delete-1271)（03-07-08-02-01）复用[报表和版本管理](03-07-03-reports.md#03-07-03-01)的原键核对。删除回执与目录一致性分开验收。生成报告和交付产物仍待正式引擎合同。

2026-12-20 [第 1248 批](../data-space-retirement-ledger.md#appworks-domain-packages-1248)（03-07-08-02-01）。独立报表包，统一目录、版本和绑定的同批提交、回执与后置回读。报表生成仍缺正式引擎合同。

2026-12-20 [第 1247 批](../data-space-retirement-ledger.md#appworks-capabilities-1247)（03-07-08-02-01）。报表目录交由公共入口捕获查询参数。模板选择和版本回执保留业务核对。尚无可替换的正式报表引擎或第二种生成合同。

第 1014 批（03-07-08-02-01，模板选择的目录前提）。[模型选择](../../src/views/features/integration/report/ui/report-model-dialog.vue#L71)从报表头固定可读应用归属、原启用版本、同一报表版本键集合，保留两侧独立修正模型的能力。确认前复核原版本和当前查询中选定的空间。提交范围仅含报表头及启用版本实际变更的空间字段。目录归属不授予应用使用权，也不证明空间可供模板运行。

[确认后的回读](../../src/views/features/integration/report/ui/report-model-dialog.vue#L155)按原应用、报表、版本和两侧空间键核对，原兄弟版本须仍属该报表，允许新增未启用版本。回读失败、延期或目标偏离时清除候选选择，隐藏提交并保留本次确认提示。[重读原绑定](../../src/views/features/integration/report/ui/report-model-dialog.vue#L169)复用两表读取，不调用保存，不覆盖其他草稿。关闭后不保留跨实例重试能力。[目录接收](../../src/views/features/integration/report/ui/report-management-page.vue#L178)仅由原窗口更新提示。

[选择后变化](../../tests/runtime/application/report/report-management-page.multi-record-failure.test.ts#L935)和[回读恢复](../../tests/runtime/application/report/report-management-page.multi-record-failure.test.ts#L949)使用本地挂载验证。正式模板选择、生成和独立打开仍依赖[报表服务合同](03-07-03-reports.md#验收标准)。恢复后以同一报表键切换所属应用和模板修订，分别核原授权范围、模板适用性、实际预览、生成结果和接收人再访问。

2026-12-21 [第 1256 批](../data-space-retirement-ledger.md#appworks-package-function-review)（03-07-08-02-01）。[原场景](../../config/pages/integration/report-management/pagedata.json)固定按报表键限定版本。删除、历史版本和模型绑定共用[范围校验](../../packages/spark-report/src/version-scope.ts)，分别核单份报表与无过滤目录。第 1246、1248 批只核了查询总数与分项回执。新增[两个反例](../../tests/runtime/application/report/report-management-page.multi-record-failure.test.ts#L731)在筛选只余一个版本或报表头误填数组时，原先均派发两次保存。修正后均为零，保留两个版本。跨层包内 3 项、页面 77 项通过，未验引擎出件。

2026-12-22 [第 1283 批](../data-space-retirement-ledger.md#appworks-delivery-1283)（本地复核）。01 补独立核对报表头、唯一启用版本和模型的正式查询。02、03 仍缺交付。已定位按业务行生成文件的接口，原业务输入、存储位置、任务结果、不可变版本和撤权验证未闭合，目录不派发生成。

2026-12-22 [第 1285 批](../data-space-retirement-ledger.md#appworks-integration-1285)（01、02、03，本地复核）。出件来源从启用版本追到主模型、业务主键和关联明细。包 12 项、主项目 20 项通过。未以报表目录键派发单据出件。
2026-12-22 [第 1284 批](../data-space-retirement-ledger.md#appworks-connections-1284)（01、02、03，本地复核，合并回归通过）。核对出件来源增加按原键独立读应用及版本键复核。未接业务行正式写入、产物版本和授权再访问。

## 验收标准

2026-12-27 [第 1309 批](../data-space-retirement-ledger.md#appworks-handoff-1309)（主仓 main，四包 54 项、五组跨层、全仓门禁及根测试 21,272 项通过）。02 原单据各次输出独立目录，回执绑定出件号、范围及文件摘要。接收人独立取回原次文件，本地接通。执行瞬间模板版本及正式留存另验。

2026-12-27 [第 1308 批](../data-space-retirement-ledger.md#appworks-handoff-1308)（主仓 main，七组跨层通过，根全量一项超时后原文件 48 项复验通过）。按计划文件名核原 20 项，限一个合并批。02 出件范围已绑定。逐项列明实际接收路径和未核条件。

2026-12-27 [第 1307 批](../data-space-retirement-ledger.md#appworks-handoff-1307)（主仓 main，本地合并验收通过，实服另验）。按计划文件名核原 22 项，限一个合并批。02 出件范围已绑定。逐项列明实际接收路径和未核条件。

2026-12-27 [第 1306 批](../data-space-retirement-ledger.md#appworks-handoff-1306)（主仓 main，原编号合并验收通过）。按计划文件名核余下 22 项，限一个合并批。02 出件范围已绑定。逐项列明实际接收路径和未核条件。

2026-12-27 [第 1304 批](../data-space-retirement-ledger.md#appworks-scope-1304)（主仓 main，本地合并验收通过）。按计划文件名核原 23 项，限一个合并批。02 出件复查已接。逐项列明实际接收路径和未核条件。

2026-12-27 [第 1303 批](../data-space-retirement-ledger.md#appworks-business-file-1303)（01、02、03）。模板确认和有原件的独立接收已在本地接通。业务行出件可执行，服务并发换版与原任务版本对应待实证。验件与下载均不触发生成。已按主仓单批执行，测试及剩余条件见同批记录。

2026-12-27 [第 1302 批](../data-space-retirement-ledger.md#appworks-local-integration-1302)（01、02、03，本地子步骤已验）。从原业务视图核模板，验证出件、只读复查及拒绝重发。见上表各项的实现、接收方与未证条件。

2026-12-22 [第 1281 批](../data-space-retirement-ledger.md#appworks-joins-1281)（本地联验）。01。[报表包](../../packages/spark-report/src/version-scope.ts#L30)统一当前报表与总目录的版本归属、原键和启用状态。历史版本在重复启用或状态无效时拒绝展示，可只读恢复。模型绑定仍核原报表及版本集合，确认后不重写。模板适用范围、参数与正式出件仍待引擎合同。

2026-12-20 [第 1246 批](../data-space-retirement-ledger.md#appworks-shared-host-1246)（03-07-08-02-01，本地已验）。报表头、版本、模型绑定保留变更范围、原批次及回读。联合保存的视图回执交给数据包核对。变更目标在派发前固定，等待中改选、额外及重复回执的反例通过。报表新增仍逐视图保留已确认记录和待补权限。

在多页结果上生成报表，核完整过滤口径、模板和产物版本。更改源数据后重开原产物，再查撤权后的访问。

## 异常与恢复

缺正式模板运行合同则停出件，保留可核目录。任务已完成但产物读取失败时只补读。
