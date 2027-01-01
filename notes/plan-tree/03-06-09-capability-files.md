# 03-06-09 文件与引用包

[03-06 数据、查询与文件选配](03-06-data-options.md) · 包项目 · [项目合同 · capability-files](../../docs/architecture/appworks-project-planning/platform-capability-projects.md#p14)

[逐项查看已有功能、缺口和建设计划](03-06-09-02-file-reference.md#现状与建设计划) · [从现有包反查](00-appworks-plan.md#从现有包查建设计划)

## 目标与边界

区分新上传、已有文件新增引用和只读原引用。只读路径不得新增引用或上传。

## 责任与前置

**文件服务负责人** 牵头。准备原文件身份、用途、版本及业务对象。仅在应用选用时纳入。发布前确认固定依赖，调用前核正式执行能力。

直接依赖按包合同核对。[03-04-03 基础类型与结果约定包](03-04-03-foundation.md)、[03-04-05 数据空间包](03-04-05-data-space.md)。

## 工作内容

| 编号 | 功能 | 输入 | 办理 | 输出与接收方 | 失败判定 |
| --- | --- | --- | --- | --- | --- |
| 03-06-09-01 <a id="03-06-09-01"></a> | 明确文件与引用合同 | 原文件身份、用途、版本及业务对象 | 区分新上传、已有文件新增引用和只读原引用 | 获准接收人能从原对象打开对应版本 | 只读路径不得新增引用或上传 |
| 03-06-09-02 <a id="03-06-09-02"></a> | [办理文件及引用](03-06-09-02-file-reference.md) | 文件来源、版本和适用对象 | 实现上传登记、引用维护和按权限打开，逐项记录状态 | 业务对象接收正式文件引用和读取结果 | 只读路径不新建引用 |
| 03-06-09-03 <a id="03-06-09-03"></a> | 验证实际使用 | 本次交付版本及适用范围 | 分别复验三条路径和损坏文件 | 上传、关联及独立打开逐项可查 | 把上传完成当作业务关联已成立 |

## 交付与接收

实现分工见[项目合同 · capability-files](../../docs/architecture/appworks-project-planning/platform-capability-projects.md#p14)。本包负责公开合同和版本，宿主仅装配已选能力。

获准接收人能从原对象打开对应版本。由[04-03 页面动作、回传与退出](04-03-actions.md)复验。

受影响的项目为[03-07-05 导入与批量处理包](03-07-05-capability-batch.md)、[03-07-08 报表与导出包](03-07-08-capability-reporting.md)、[01-01-05 平台组合宿主项目](01-01-05-platform-host.md)、[03-05-05 SmartBid 标书应用项目](03-05-05-smartbid.md)。变更时按实际采用版本逐个复查。

参与的业务任务为[03-06 数据、查询与文件选配](03-06-data-options.md)。按任务核对本项目交付的版本及使用范围。

本包由应用任务按需采用，复用与版本治理见[01-03-02 公共能力平台化](01-03-02-capability-adoption.md)。按[当前实现与差距](../../docs/architecture/code-map/README.md#project-p14)核对负责的实现、缺口和受影响消费者。

参与的数据交接见[标准组件及公共能力平台化](../../docs/architecture/appworks-project-planning/requirements-traceability.md#t-18)、[文件和附件](../../docs/architecture/appworks-project-planning/requirements-traceability.md#t-24)、[导入与批量处理](../../docs/architecture/appworks-project-planning/requirements-traceability.md#t-27)、[报表、文档和导出](../../docs/architecture/appworks-project-planning/requirements-traceability.md#t-29)。

## 验收标准

第 925 批（03-06-09-03，损坏文件与实际接收）。[新件回读](../../src/platform-adapters/resources/semi-structured/json-data/document-resource.ts#L90)按导入和保存使用的文档合同核对象或数组。空白、缺件、格式错误、有效但已变化的内容分别处理。[原上传未知](../../tests/runtime/page/semi-structured/json-document-file.test.ts#L218)时恢复原文才核验，保留待建目录。[已确认上传](../../tests/runtime/page/semi-structured/json-data-page.test.ts#L743)遇到登记拒绝及文件损坏，恢复后只补登记。[独立页面](../../tests/runtime/page/semi-structured/json-data-page.test.ts#L705)按目录键重开已登记文件，保留损坏原文供获准人员显式修复，应用修复只改草稿，保存后独立重读。只读下载见[原目录核验](03-06-09-02-file-reference.md#03-06-09-02-04)。已有文件新建业务引用及解除尚缺正式合同，不能据目录登记签收。

第 920 批（03-06-09-01，策划附件只读引用）。[正式树同步](../../src/services/project-planning/project-planning-agent-workflow-binding.ts#L339)与[本地策划](../../src/services/project-planning/project-planning-ai-runner.ts#L212)先核根及子节点的引用类型。对象或数值不能当成空引用再选用项目附件。[新增节点命令不写来源字段](../../packages/spark-project-model/src/io/blueprint-replacement.ts#L216)，[原次回读](../../src/services/project-planning/project-planning-ai-runner.ts#L539)发现新增节点带入非空附件引用时，保留已保存事实，拒绝装入当前工作区。[派发前及回读冲突](../../tests/app/services/project-planning-ai-runner.test.ts#L500)和[本地回落反例](../../tests/app/services/project-planning-ai-runner.test.ts#L1386)均按原会话核验。字符串只代表已有引用，正文、正式版本、访问授权及新上传绑定仍须分别取证。

### 2027-01-01 · 文件与引用合同定向修复

- 明确文件与引用合同：在[附件引用判定](../../src/services/project-planning/project-planning-agent-workflow-binding.ts#L858)收窄已有节点合同，已有引用仅接受非空字符串或空值，新节点仍拒绝承接非空附件；[项目策划合同测试](../../tests/app/services/project-planning/grouped-planning-contract.test.ts#L866)覆盖有效引用、空白、数字、对象及新节点反例。接收方为文件服务负责人和项目策划工作台接收人；正式文件版本、访问授权与原对象关联仍待外部核实。
- 验证实际使用：[正文上传前复核](../../src/platform-adapters/resources/semi-structured/json-data/document-resource.ts#L110)覆盖新建与覆盖，首次及回退请求遇原目录失效均在发送前停止。沿[JSON 文件资源](../../src/platform-adapters/resources/semi-structured/json-data/document-resource.ts#L64)和[JSON 页面消费者](../../tests/runtime/page/semi-structured/json-data-page.test.ts#L330)复验上传、目录关联及独立打开，另覆盖[损坏文件显式修复](../../tests/runtime/page/semi-structured/json-data-page.test.ts#L705)和未知回执恢复；本批三文件组合 166 项通过。接收方为原业务对象接收人和文件资源负责人；正式服务回执、当前人权限及真实业务消费仍待外部提供。
工程状态：外部。

供给核对见[文件与附件](03-06-data-options.md#03-06-06)（[能力选配与复用](../../docs/architecture/appworks-project-planning/requirements-traceability.md#i-07) · [数据能力](../../docs/architecture/appworks-project-planning/project-governance-regression.md#a-13)），接收复验见[事件与动作配置](04-03-actions.md#04-03-01)（[工单办理](../../docs/architecture/appworks-project-planning/requirements-traceability.md#i-06) · [原次操作及恢复](../../docs/architecture/appworks-project-planning/project-governance-regression.md#a-12)）。按[供给与首验依据](../../docs/architecture/appworks-project-planning/platform-capability-projects.md#handoff-p14)分别留证。

上传、关联及独立打开逐项可查。保留本次输入、实际版本、作用范围和接收人核验记录。包内定向检查和跨包消费分别取证，涉及服务时另核正式结果。

## 异常与恢复

上传已确认时只补允许重办的失败关联，未知先核原次。文件服务负责人记录受影响对象和原版本，补齐依据后从原消费入口复验。
