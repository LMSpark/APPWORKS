# 03-07-08 报表与导出包

[03-07 批量、流程与外部能力选配](03-07-business-options.md) · 包项目 · [项目合同 · capability-reporting](../../docs/architecture/appworks-project-planning/platform-capability-projects.md#p18)

[逐项查看已有功能、缺口和建设计划](03-07-08-02-report-output.md#现状与建设计划) · [从现有包反查](00-appworks-plan.md#从现有包查建设计划)

## 目标与边界

分别处理可选预览、正式生成和结果引用。不得以浏览器当前分页替代全部获准数据。

## 责任与前置

**报表交付负责人** 牵头。准备模板版本、获准查询范围和输出要求。仅在应用选用时纳入。发布前确认固定依赖，调用前核正式执行能力。

直接依赖按包合同核对。[03-04-03 基础类型与结果约定包](03-04-03-foundation.md)、[03-04-05 数据空间包](03-04-05-data-space.md)。按需引用 [03-06-09 文件与引用包](03-06-09-capability-files.md) 的文件能力。

## 工作内容

| 编号 | 功能 | 输入 | 办理 | 输出与接收方 | 失败判定 |
| --- | --- | --- | --- | --- | --- |
| 03-07-08-01 <a id="03-07-08-01"></a> | 明确报表与导出合同 | 模板版本、获准查询范围和输出要求 | 分别处理可选预览、正式生成和结果引用 | 接收人可独立打开与原请求对应的产物 | 不得以浏览器当前分页替代全部获准数据 |
| 03-07-08-02 <a id="03-07-08-02"></a> | [生成并交付产物](03-07-08-02-report-output.md) | 适用模板和获准的完整过滤范围 | 按原请求执行生成，独立登记任务终态及原产物版本 | 接收人取得正式产物及适用口径 | 预览或源记录缺页不得当作完整导出 |
| 03-07-08-03 <a id="03-07-08-03"></a> | 验证实际使用 | 本次交付版本及适用范围 | 按相同过滤复核报表内容、源总量及原产物 | 区分零值与未知总数，样本与授权范围相符 | 只有任务完成提示，未核内容和独立打开 |

## 交付与接收

实现分工见[项目合同 · capability-reporting](../../docs/architecture/appworks-project-planning/platform-capability-projects.md#p18)。本包负责公开合同和版本，宿主仅装配已选能力。

接收人可独立打开与原请求对应的产物。由[03-06 数据、查询与文件选配](03-06-data-options.md)复验。

受影响的项目为[01-01-05 平台组合宿主项目](01-01-05-platform-host.md)、[03-05-05 SmartBid 标书应用项目](03-05-05-smartbid.md)。变更时按实际采用版本逐个复查。

参与的业务任务为[03-07 批量、流程与外部能力选配](03-07-business-options.md)。按任务核对本项目交付的版本及使用范围。

本包由应用任务按需采用，复用与版本治理见[01-03-02 公共能力平台化](01-03-02-capability-adoption.md)。按[当前实现与差距](../../docs/architecture/code-map/README.md#project-p18)核对负责的实现、缺口和受影响消费者。

参与的数据交接见[标准组件及公共能力平台化](../../docs/architecture/appworks-project-planning/requirements-traceability.md#t-18)、[查询与统计](../../docs/architecture/appworks-project-planning/requirements-traceability.md#t-26)、[报表、文档和导出](../../docs/architecture/appworks-project-planning/requirements-traceability.md#t-29)。

## 验收标准

供给核对见[报表、文档与导出](03-07-business-options.md#03-07-03)（[能力选配与复用](../../docs/architecture/appworks-project-planning/requirements-traceability.md#i-07) · [办理能力](../../docs/architecture/appworks-project-planning/project-governance-regression.md#a-14)），接收复验见[查询、关联与统计](03-06-data-options.md#03-06-05)（[能力选配与复用](../../docs/architecture/appworks-project-planning/requirements-traceability.md#i-07) · [数据能力](../../docs/architecture/appworks-project-planning/project-governance-regression.md#a-13)）。按[供给与首验依据](../../docs/architecture/appworks-project-planning/platform-capability-projects.md#handoff-p18)分别留证。

区分零值与未知总数，样本与授权范围相符。保留本次输入、实际版本、作用范围和接收人核验记录。包内定向检查和跨包消费分别取证，涉及服务时另核正式结果。

第 1013 批（03-07-08-01，目录版本与正式输出边界）。[历史版本](../../src/views/features/integration/report/ui/report-version-dialog.vue#L8)只维护目录。打开、编辑前核[原报表版本列表](../../src/views/features/integration/report/ui/report-version-dialog.vue#L83)，要求报表头仍有效、原 RptID 可读、版本键唯一且查询覆盖完整。目录允许尚未启用的记录。目录启动不授予预览权，也不交付模板、文件或任务。[启动](../../src/views/features/integration/report/ui/report-version-dialog.vue#L267)与[单版本删除](../../src/views/features/integration/report/ui/report-version-dialog.vue#L243)在收到原批次回执后重查报表头及版本。按[原目标](../../src/views/features/integration/report/ui/report-version-dialog.vue#L97)比对启用版本、关联模型和原兄弟版本，删除另核原键已不在本次范围。并发新增停用版本不能抵销原兄弟版本缺失。已确认但读回不符时隐藏操作，仅可重读，未知提交仍由目录核验原保存。

[列表异常](../../tests/runtime/application/report/report-management-page.multi-record-failure.test.ts#L1043)、[删除后原键仍在](../../tests/runtime/application/report/report-management-page.multi-record-failure.test.ts#L1074)及[漏读与恢复](../../tests/runtime/application/report/report-management-page.multi-record-failure.test.ts#L1099)为本地验证。正式预览、模板适用性、获准过滤、服务执行及产物引用沿用[报表服务缺口](03-07-03-reports.md#验收标准)。服务方交付合同后，同一模板版本、数据空间和权限范围下分别核预览限制、原请求任务、全量授权统计和产物版本，独立重开后再验撤权。通用 Excel 端点不能证明 ReportHost 已接入。

2027-01-01 第 411 批（明确报表与导出合同、验证实际使用，目录版本、授权范围与接收边界）。[重开核验](../../packages/spark-report/src/output.ts#L66)固定原出件证据。复核不得漏核原摘要，登记只交付原目录键、归属、执行范围和摘要。[报表来源读取](../../packages/spark-report/src/output-source.ts#L39)按原报表键独立核报表头、唯一启用版本、所属应用和模型，版本范围要求完整结果、已报告总数、原生键唯一及唯一启用状态；[业务出件入口](../../src/platform-adapters/resources/integration/report/business-output.ts#L51)只接收当前业务行和原应用的唯一完整读取。[出件证据](../../packages/spark-report/src/output.ts#L55)固定业务行、报表键、版本、模型关系摘要、格式和独立目录，正式回执与摘要不符时拒收，旧成果只读不重发。

包内合同、页面实际调用和数据分页反例分别通过，覆盖正常出件、明确拒绝、结果未知、撤权、原行变化、版本变化、零值与未知总数的完整性区分；本批未访问正式服务，未写入业务数据，接收人仍不能独立打开正式原产物。正式恢复需由报表服务方提供已发布模板版本、预览授权、导出任务终态、产物版本及独立打开凭据，再由业务使用方按同一授权范围重开并核样本、总数和撤权结果。

## 异常与恢复

生成已确认时只恢复读取，缺产物另查原任务。报表交付负责人记录受影响对象和原版本，补齐依据后从原消费入口复验。
