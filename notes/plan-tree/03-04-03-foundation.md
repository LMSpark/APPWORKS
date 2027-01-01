# 03-04-03 基础类型与结果约定包

[03-04 数据空间与来源绑定](03-04-resources.md) · 包项目 · [项目合同 · foundation](../../docs/architecture/appworks-project-planning/platform-capability-projects.md#p01)

[逐项查看已有功能、缺口和建设计划](03-04-03-02-identity-results.md#现状与建设计划) · [从现有包反查](00-appworks-plan.md#从现有包查建设计划)

## 目标与边界

定义对象引用、缺值与办理状态。同名资源或相同键不得折叠为同一来源。

## 责任与前置

**平台基础能力负责人** 牵头。准备需求、调用与资源的正式身份类型。交付本包的公开合同、兼容版本和消费者验证记录。

直接依赖按包合同核对。无平台业务包依赖。

## 工作内容

| 编号 | 功能 | 输入 | 办理 | 输出与接收方 | 失败判定 |
| --- | --- | --- | --- | --- | --- |
| 03-04-03-01 <a id="03-04-03-01"></a> | 明确基础类型与结果约定合同 | 需求、调用与资源的正式身份类型 | 定义对象引用、缺值与办理状态 | 数据空间可区分未提交、失败、待核和已确认 | 同名资源或相同键不得折叠为同一来源 |
| 03-04-03-02 <a id="03-04-03-02"></a> | [统一身份和结果表达](03-04-03-02-identity-results.md) | 原范围、对象键、分项终态 | 实现可区分原来源和原操作的身份及结果类型 | 数据与服务项目按同一语义解析结果 | 空值或未知不得自动解释为成功 |
| 03-04-03-03 <a id="03-04-03-03"></a> | 验证实际使用 | 本次交付版本及适用范围 | 把失败和部分完成分别交给页面 | 页面可定位每个目标的结果及原操作 | 两套资源同键被并成一个对象 |

## 交付与接收

实现分工见[项目合同 · foundation](../../docs/architecture/appworks-project-planning/platform-capability-projects.md#p01)。本包负责公开合同和版本，宿主仅装配已选能力。

数据空间可区分未提交、失败、待核和已确认。由[04-03 页面动作、回传与退出](04-03-actions.md)复验。

受影响的项目为[03-04-04 结构化数据包](03-04-04-structured-data.md)、[03-04-05 数据空间包](03-04-05-data-space.md)、[03-03-03 应用模型与调用包](03-03-03-application-model.md)、[05-01-03 标准组件包](05-01-03-standard-components.md)、[04-01-03 页面交付包](04-01-03-page-delivery.md)、[01-01-03 应用壳与导航包](01-01-03-application-shell.md)、[03-02-03 AI 建设内核包](03-02-03-ai-kernel.md)、[03-04-06 正式服务合同包](03-04-06-service-contracts.md)、[01-01-04 SPARK 平台接入与数据 SDK 包项目](01-01-04-platform-adapters.md)、[03-02-04 应用设计工作台包](03-02-04-design-workbench.md)、[03-06-07 来源与参考数据包](03-06-07-capability-reference-data.md)、[03-06-08 业务编号包](03-06-08-capability-identifiers.md)、[03-06-09 文件与引用包](03-06-09-capability-files.md)、[03-07-05 导入与批量处理包](03-07-05-capability-batch.md)、[03-07-06 业务流程包](03-07-06-capability-process.md)、[03-07-07 审批办理包](03-07-07-capability-approval.md)、[03-07-08 报表与导出包](03-07-08-capability-reporting.md)、[03-07-09 外部服务接入包](03-07-09-capability-integration.md)、[01-01-05 平台组合宿主项目](01-01-05-platform-host.md)。变更时按实际采用版本逐个复查。

参与的业务任务为[01-03 公共开发能力与复用](01-03-shared-services.md)。按任务核对本项目交付的版本及使用范围。

直接协作的平台功能为[01-03-02 公共能力平台化](01-03-02-capability-adoption.md)。按[当前实现与差距](../../docs/architecture/code-map/README.md#project-p01)核对负责的实现、缺口和受影响消费者。

参与的数据交接见[页面调用及场景装配](../../docs/architecture/appworks-project-planning/requirements-traceability.md#t-19)、[数据、文件与命令的原次结果](../../docs/architecture/appworks-project-planning/requirements-traceability.md#t-23)。

## 验收标准

2026-12-19 第 1221 批（03-04-03-03，本地）。[公共响应分类](03-04-03-02-identity-results.md#验收标准)分别交[注册命令](01-01-02-identity-session.md#验收标准)和逻辑视图设计。同一批提交遇数字溢出，两处均保持待核，重复操作只产生一次写入。真实拒绝及原次确认仍需服务回执。

2026-12-19 第 1189 批（03-04-03-03，本地）。[工作流选择模型对话框](../../src/views/features/data-platform/structured-config/workflow-definition/design/ui/workflow-query-source-edit.vue#L28)开始隔离后撤下初始创建说明，[恢复提示](../../src/views/features/data-platform/structured-config/workflow-definition/design/ui/workflow-query-source-edit.vue#L62)分别说明原批核验、已保存待补读与未派发。[挂载工作流设计页](../../tests/runtime/page/structured-config/workflow/workflow-design.nodes.test.ts#L504)以两个节点共享同一模型，输入隔离名并点击创建。丢回执和关系读失败按表和生成键逐项展示，原批核验后才开放来源选择，模型、字段及关系各写一次，两个节点均未提前改绑。无新增关系权限时，核验后可取消且零写入。使用 Vue 测试环境、图控件替身与模拟服务，未验实服与浏览器。

2026-12-19 第 1185 批（03-04-03-01，本地）。[目录读取](../../src/platform-adapters/data-space/metadata.ts#L89)复用 DataView 原查询证明，覆盖缓存、共享在途及空结果。[整批交付](../../src/platform-adapters/data-space/metadata.ts#L36)保留实际读取错误，全部成功后复核每份目录的原视图和查询，拒绝等待期间被替换的结果。[字段和关系目录](../../tests/runtime/data-space/metadata/metadata.load.test.ts#L720)核同键重查、空结果重查、缺失变显式 undefined、正常合并与失效后重新读取。未证明服务端多表一致性。

2026-12-17 第 819 批（03-04-03-03，本地）。[工作流节点绑定](../../src/platform-adapters/resources/structured-config/workflow-definition/source/query-node-create.ts#L158)在读取字段和生成输出后分别复核模型目录与字段的原查询，字段目录须完整，节点独立回读须完整且唯一。[四组中断恢复](../../tests/runtime/page/structured-config/workflow/source/workflow-query-model-create.test.ts#L1006)覆盖模型创建补读、节点字段目录、模型目录同条件重查和节点独立回读。已确认的模型不重建，已写节点只补读，按原节点键重查绑定仍为原模型。使用工作流宿主及模拟服务，未验浏览器交互和实服。

2026-12-17 第 815 批（03-04-03-01，本地）。[设计元数据目录](../../src/platform-adapters/data-space/metadata.ts#L82)按数据包的原生查询标识比较读取前后输入，复用缓存与接受整目录均要求原视图确认结果完整。分页浏览仍可用。[字段目录对照](../../tests/runtime/data-space/metadata/metadata.load.test.ts#L686)覆盖属性重排、补入显式 undefined、首次和缓存结果不完整。缓存失去完整证明后重读一次，仍不完整则拒绝。完整性反例模拟视图判定，不代表实服行为。

2026-12-16 第 620 批（03-04-03-03，本地）。[保存动作](../../packages/spark-component/src/page/actions/action-data.ts#L847)在调用前读取 DataSet 日志，返回后按批次与原表、视图[比对新增确认数](../../packages/spark-component/src/page/actions/action-save-receipt.ts#L10)。[同键双视图](../../tests/runtime/page/save-dataset-recovery.test.ts#L701)验证明细和汇总一起归零、改报其他视图、同时虚增分项和汇总、多报旁支视图均不触发成功动作，原写入仅一次。空保存、派发前撤销、选择范围外的编辑及正常成功分开验证。另核[部分完成](../../tests/runtime/page/save-dataset-recovery.test.ts#L188)及[两企业同键工单](../../tests/runtime/data-space/formal-owner/data-space-source-identity.test.ts#L196)。

[未结批次占用公开日志](../../packages/spark-data/src/strategies/dataset/dataset-save-journal-delegate.ts#L142)时，独立提交可能没有可比的日志增量。核验原提交只认可原待核视图，未投影的确认数无法独立核对。独立提交无日志增量或仅提供 DataSetContract 时仍核原目标、分项和汇总，无法仅据此证明实际写入。正式结果仍需按原次和原键回读。

2026-12-16 第 616 批（03-04-03-01，本地）。[数据包现有查询标识](../../packages/spark-data/src/index.ts#L124)供[定义批次](../../src/platform-adapters/data-space/model-source/data-space-definition-save.ts#L138)和[输入参数会话](../../src/platform-adapters/data-space/input-parameters/input-parameter-session.ts#L61)在内存中比较原查询范围，不写入请求或持久化记录，不替代资源身份。查询属性仅换顺序允许核验。缺失与显式 undefined、null、零、false 均区分。[包内对照](../../packages/spark-data/src/tests/crud/query-result-replacement.test.ts#L77)覆盖同键不同范围及数组空位。[设计客户端](../../tests/runtime/page/structured-config/design-clients.test.ts#L379)核未确认写入在范围变化时不进入再次核验，原范围重排后可确认未生效，均只派发一次。未证明实服分项结果。

供给核对见[运行输入与视图接收](04-02-bindings.md#04-02-01)（[应用建设](../../docs/architecture/appworks-project-planning/requirements-traceability.md#i-03) · [页面与数据](../../docs/architecture/appworks-project-planning/project-governance-regression.md#a-09)），接收复验见[事件与动作配置](04-03-actions.md#04-03-01)（[工单办理](../../docs/architecture/appworks-project-planning/requirements-traceability.md#i-06) · [原次操作及恢复](../../docs/architecture/appworks-project-planning/project-governance-regression.md#a-12)）。按[供给与首验依据](../../docs/architecture/appworks-project-planning/platform-capability-projects.md#handoff-p01)分别留证。

页面可定位每个目标的结果及原操作。保留本次输入、实际版本、作用范围和接收人核验记录。包内定向检查和跨包消费分别取证，涉及服务时另核正式结果。

2027-01-01 [目录交付](../../src/platform-adapters/data-space/metadata.ts#L92)在关系查询结束后复核字段行的空间归属和读取权限。[字段归属对照](../../tests/runtime/data-space/metadata/metadata.load.test.ts#L720)覆盖字段换属和脱敏，拒绝旧批后可以重新读取。

2027-01-01 本批按明确基础类型与结果约定合同，将公开 `CrudResult` 收窄为 `CrudSuccess` 与 `CrudFailure` 的可穷举联合，成功分支固定为 `success: true`，失败分支固定为 `success: false`，数据空间保存与查询调用仅在失败分支读取错误。正确成功和失败调用、将 false 传入成功分支的编译反例见[合同测试](../../packages/spark-data/src/tests/crud/crud-delegates.test.ts#L555)，包级类型检查退出码为 0。验证实际使用由[保存动作](../../packages/spark-component/src/page/actions/action-data.ts#L847)及[保存回执核验](../../packages/spark-component/src/page/actions/action-save-receipt.ts#L10)沿原批次、原表和视图接收结果，[页面恢复测试](../../tests/runtime/page/save-dataset-recovery.test.ts#L188)覆盖未提交、失败、部分完成、待核和已确认路径，六个定向文件共 153 项通过。正式服务权限、真实拒绝回执和接收方独立回读未在本批工程验收内，仍按正式服务合同另行核验。

## 异常与恢复

遇到不识别的结果保持待核，补齐来源合同再重读。平台基础能力负责人记录受影响对象和原版本，补齐依据后从原消费入口复验。
