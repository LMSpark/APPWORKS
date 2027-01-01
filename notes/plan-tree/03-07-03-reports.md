# 03-07-03 报表、文档与导出

[03-07 批量、流程与外部能力选配](03-07-business-options.md#需求与源码覆盖) · [功能依据](../../docs/architecture/appworks-project-planning/requirements-traceability.md#f-03-07-03)

## 目标与边界

确认模板、版本、授权过滤范围和正式生成请求。接收人独立打开成品，按原查询范围对照内容和版本。

## 责任与前置

**报表交付负责人** 牵头。报表及版本维护、实际模板呈现和导出分开确认。

## 工作内容

| 编号 | 功能 | 输入 | 办理 | 输出与接收方 | 失败判定 |
| --- | --- | --- | --- | --- | --- |
| 03-07-03-01 <a id="03-07-03-01"></a> | 报表和版本管理 | 报表键、版本、可维护范围 | 分别核变更、删除及引用 | 维护人与使用方各自回查版本 | 删除只看已加载版本 |
| 03-07-03-02 <a id="03-07-03-02"></a> | 模板、预览与正式导出 | 模板及完整授权口径 | 核预览、正式生成、结果登记与读取 | 接收方独立打开原产物 | 把预览或当前页当作正式导出 |

## 交付与接收

实现分工见[03-07-08 报表与导出包](03-07-08-capability-reporting.md)、[03-06-09 文件与引用包](03-06-09-capability-files.md)。各项的正式要求、源码位置和待验条件按本表编号回查[上级的需求与源码覆盖](03-07-business-options.md#需求与源码覆盖)。

2027-01-01 第398批工程定向复核。[整表删除前](../../src/views/features/integration/report/ui/report-management-page.vue#L360)核对原报表所属应用、启用版本与删除许可，单版本删除在标记后重核其他版本的归属及启用关系。核验和下载均在读取原件前校验摘要格式。报表和版本管理的维护人与使用方路径已按原报表键、完整版本集、双表回执和原次回读核验，正常、明确拒绝、结果未知、回读偏离及不可重复提交均有本地测试证据；正式服务并发、当前人权限和使用方独立读取仍待报表服务方与使用方确认。模板、预览与正式导出仅核到真实业务输出调用方的模板来源复查、一次出件、文件摘要回读、原成果复核和撤权拒绝；现有正式合同没有 ReportHost、已发布模板版本、预览授权、导出任务终态或产物版本查询，接收方尚不能独立打开正式原产物，矩阵本行保持待办。

第 976 批（03-07-03-01，报表模型绑定）。[打开和提交](../../src/views/features/integration/report/ui/report-model-dialog.vue#L71)以原报表头、启用版本和模型字段为准，在完整版本查询中核唯一启用行。[正式引用和版本状态](../../packages/spark-report/src/report-format.ts#L49)与历史版本窗共用。[模型候选](../../src/views/features/integration/report/ui/report-model-dialog.vue#L135)须来自当前页原查询，核正式主键字段与唯一行。目标已有修改则保留草稿，重新选择一致模型时仅提交有差异的一侧。[已确认后双表回读](../../src/views/features/integration/report/ui/report-model-dialog.vue#L155)逐项核报表、启用版本及两侧模型，偏离时提示复核，不重发。

[绑定前反例](../../tests/runtime/application/report/report-management-page.multi-record-failure.test.ts#L1000)核重复键、双启用、不完整结果及已有草稿。[绑定后反例](../../tests/runtime/application/report/report-management-page.multi-record-failure.test.ts#L1018)分别核报表头、版本、两表改写和切换启用版本。正式模板消费、生成及交付仍归 03-07-03-02。

第 975 批（03-07-03-01，单版本操作）。[新增、删除、启动共用核对](../../src/views/features/integration/report/ui/report-version-dialog.vue#L181)要求同一报表头、完整版本查询、唯一版本键和可读状态。已启用时核版本及模型引用，未启用时允许首次启动。[新增](../../src/views/features/integration/report/ui/report-version-dialog.vue#L210)和[删除](../../src/views/features/integration/report/ui/report-version-dialog.vue#L243)在本地标记后重新核原查询，失效时不提交。[启动](../../src/views/features/integration/report/ui/report-version-dialog.vue#L267)只停用原启用行，同批提交新启用行与报表头。已结算后双表回读，明确拒绝后恢复查询，结果未知保留原批次。已确认但当前版本或模型已变化，提示核对原记录，禁止自动重发。

[头与版本冲突](../../tests/runtime/application/report/report-management-page.multi-record-failure.test.ts#L805)、[删除标记](../../tests/runtime/application/report/report-management-page.multi-record-failure.test.ts#L833)、[新增期间重查](../../tests/runtime/application/report/report-management-page.multi-record-failure.test.ts#L857)、[回读目标改变](../../tests/runtime/application/report/report-management-page.multi-record-failure.test.ts#L883)、[首次启用后独立重开](../../tests/runtime/application/report/report-management-page.multi-record-failure.test.ts#L903)已本地验证。服务端并发更新、权限及正式使用方读取仍待验。

第 974 批（03-07-03-01，删除整份报表）。[版本范围](../../src/views/features/integration/report/ui/report-management-page.vue#L280)按报表正式键查全部授权版本，核总数、是否截断、版本键、归属及启用版本引用。[确认框](../../src/views/features/integration/report/ui/report-management-page.vue#L310)显示可读名称、编号和版本数。确认后重读同一范围，新增、减少或同数换键须重新确认，排序变化不影响目标。[逐行标记](../../src/views/features/integration/report/ui/report-management-page.vue#L334)复核原行和执行域，报表头与各版本的删除快照全部保留才提交。派发前失效只撤销本次仍匹配的标记，已发结果沿原批次处理。

[范围变化](../../tests/runtime/application/report/report-management-page.multi-record-failure.test.ts#L680)、[标记失败与归属变更](../../tests/runtime/application/report/report-management-page.multi-record-failure.test.ts#L705)、[同名且无版本](../../tests/runtime/application/report/report-management-page.multi-record-failure.test.ts#L747)、[缺启用版本](../../tests/runtime/application/report/report-management-page.multi-record-failure.test.ts#L762)及[排序变化](../../tests/runtime/application/report/report-management-page.multi-record-failure.test.ts#L790)已做本地挂载验证。服务端仍须按正式引用、权限和并发条件核定删除，双会话验证最后读取后新增版本不能被误删或残留为孤立记录。

2026-12-21 [第 1271 批](../data-space-retirement-ledger.md#appworks-report-delete-1271)（03-07-03-01，本地已验）。[管理页](../../src/views/features/integration/report/ui/report-management-page.vue#L340)在标记整份删除前固定原查询来源、报表和版本键。收到删除回执后，由[报表包](../../packages/spark-report/src/report-deletion.ts#L25)核分页之外的原报表键与已刷新版本总目录。原键仍在、版本改挂、出现新关联版本或回读失败时，只能重读，原回执未知时仍须核原提交。当前授权范围之外的状态待服务方确认。

## 验收标准

2026-12-22 [第 1275 批](../data-space-retirement-ledger.md#appworks-config-consumers-1275)（03-07-03-01，本地已验）。[标准字段](../../src/views/features/integration/report/ui/tool/rule.json#L10)使用 valueAlign，核创建时间、启用版本名称、使用状态三列居中。名称仍靠左。未执行引擎。

第 1093 批（03-07-03-01，本地验证）。[应用名称回填](../../packages/spark-report/src/report-format.ts#L34)按原生应用键唯一匹配，使用正式目录的可读名称。[近似键](../../tests/runtime/application/report/report-create-dialog.test.ts#L407)和[隐藏、空白名称或目录范围收窄](../../tests/runtime/application/report/report-create-dialog.test.ts#L421)保留原报表头和初始版本草稿，修正后再提交两条记录。未验证正式导出。

第 977 批复核 03-07-03-02，正式接入受阻。[导出端点](../../backend-api-contracts/lowcode-endpoint-ledger.json#L3304)仅有源码记录，[管理入口](../../src/views/features/integration/report/ui/report-management-page.vue#L4)未提供报表引擎。待报表服务方交付 ReportHost、已发布模板及版本、预览授权、导出任务键与产物查询合同。恢复后按原过滤和完整授权范围分别核预览、任务受理、生成终态及产物登记。超时查原任务，接收人独立重开原产物，再验撤权。模型绑定和通用文件导出不能代签。

改变过滤条件、模板或权限后重开历史输出，确认内容对应原次范围，撤权后不能继续访问。

## 异常与恢复

生成失败或回读失败均保留原任务，缺版本时暂停出件。
