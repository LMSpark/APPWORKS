# 03-06-08 业务编号包

[03-06 数据、查询与文件选配](03-06-data-options.md) · 包项目 · [项目合同 · capability-identifiers](../../docs/architecture/appworks-project-planning/platform-capability-projects.md#p13)

[逐项查看已有功能、缺口和建设计划](03-06-08-02-number-allocation.md#现状与建设计划) · [从现有包反查](00-appworks-plan.md#从现有包查建设计划)

## 目标与边界

分别处理预览、分配与对象引用。预览不得领号，分配成功不代表工单保存成功。

## 责任与前置

**编号规则负责人** 牵头。准备正式编号规则、适用对象与原分配请求。仅在应用选用时纳入。发布前确认固定依赖，调用前核正式执行能力。

直接依赖按包合同核对。[03-04-03 基础类型与结果约定包](03-04-03-foundation.md)、[03-04-05 数据空间包](03-04-05-data-space.md)。

## 工作内容

| 编号 | 功能 | 输入 | 办理 | 输出与接收方 | 失败判定 |
| --- | --- | --- | --- | --- | --- |
| 03-06-08-01 <a id="03-06-08-01"></a> | 明确业务编号合同 | 正式编号规则、适用对象与原分配请求 | 分别处理预览、分配与对象引用 | 登记页可核对实际编号和业务对象 | 预览不得领号，分配成功不代表工单保存成功 |
| 03-06-08-02 <a id="03-06-08-02"></a> | [办理编号分配](03-06-08-02-number-allocation.md) | 预览要求、正式分配请求及目的对象 | 区分模拟预览、权威分配和对象保存结果 | 登记页取得可独立查询的原分配事项 | 分配未知时不得再次领号 |
| 03-06-08-03 <a id="03-06-08-03"></a> | 验证实际使用 | 本次交付版本及适用范围 | 模拟分配响应中断或领号后对象写入失败 | 按原分配事项核编号及去向，未再次领号 | 同一原请求重复分配或把保存失败记成未领号 |

## 交付与接收

实现分工见[项目合同 · capability-identifiers](../../docs/architecture/appworks-project-planning/platform-capability-projects.md#p13)。本包负责公开合同和版本，宿主仅装配已选能力。

登记页可核对实际编号和业务对象。由[03-05 应用交付与工单联验](03-05-release.md)复验。

受影响的项目为[01-01-05 平台组合宿主项目](01-01-05-platform-host.md)。变更时按实际采用版本逐个复查。

参与的业务任务为[03-06 数据、查询与文件选配](03-06-data-options.md)。按任务核对本项目交付的版本及使用范围。

本包由应用任务按需采用，复用与版本治理见[01-03-02 公共能力平台化](01-03-02-capability-adoption.md)。按[当前实现与差距](../../docs/architecture/code-map/README.md#project-p13)核对负责的实现、缺口和受影响消费者。

参与的数据交接见[标准组件及公共能力平台化](../../docs/architecture/appworks-project-planning/requirements-traceability.md#t-18)、[字典、维度与编号](../../docs/architecture/appworks-project-planning/requirements-traceability.md#t-25)。

本轮复核由编号规则负责人交给应用交付与工单联验负责人及 Excel 方案登记人。**明确业务编号合同。** [接口合同](../../backend-api-contracts/endpoints.ts#L105)分别登记试算与领号。Excel 新增沿原方案行确认新增后才派发分配，按同一业务行写回。页面测试核取消零派发、正常领号、明确冲突及原目录回读。正式验收还缺同一执行域的规则版本、原分配终态及业务对象对账，由编号服务负责人提供后交登记人独立核对。

**验证实际使用。** [重开及拒绝恢复](../../tests/runtime/page/structured-config/catalog/excel-creation.test.ts#L297)和[页面消费](../../tests/runtime/page/structured-config/catalog/formal-topic-pages.test.ts#L644)共定向通过十八项。含已领号后回写拒绝、登记变化时拒绝覆盖、读取失败后复查原目录和后续草稿保留。重开只查原分配并在许可下补原行编码。[同窗口续办](../../tests/runtime/page/structured-config/catalog/excel-creation.test.ts#L374)也要复查原分配键、号码和原人员，换键、改号、记录消失、撤权或换人均不得回写。正式服务与业务接收未验。恢复先由服务责任方提供原分配键及账本终态，登记人使用原目录独立核同一业务对象与写回结果并留接收凭据。有未知结果时只查原次。

## 验收标准

第 919 批（03-06-08-03，实际使用）。Excel 新增正常完成和[领码后保留方案](../../src/views/features/data-platform/semi-structured/excel-import/ui/excel-import-list-page.vue#L182)均从[原目录重新查询](../../src/views/features/data-platform/semi-structured/excel-import/ui/excel-import-list-page.vue#L112)。未派发时仍可离线结束。冲突时目录显示[业务行当前编码](../../tests/runtime/page/structured-config/catalog/formal-topic-pages.test.ts#L536)，回写已确认时按[原行打开设计](../../tests/runtime/page/structured-config/catalog/formal-topic-pages.test.ts#L527)。回读失败保留本次处理结果，原目录刷新成功后清除回读错误，[后来草稿](../../tests/runtime/page/structured-config/catalog/formal-topic-pages.test.ts#L572)不被覆盖。页面夹具验证设计入口收到原键，正式编号去向仍须用原分配键、实际规则版本和服务账本独立复验。

第 915 批（03-06-08-01，编号分配与业务写回）。Excel 新增按[原建行及写回](../../src/platform-adapters/resources/semi-structured/excel-import/catalog/creation.ts#L94)分别要求[原请求终态](../../packages/spark-data/src/dataset/settle-view-save.ts#L33)。[领码后的写入](../../src/platform-adapters/resources/semi-structured/excel-import/catalog/creation.ts#L304)与[确认后回读](../../src/platform-adapters/resources/semi-structured/excel-import/catalog/creation.ts#L86)均对照本次方案内容。[同值、换方案及恢复](../../tests/runtime/page/structured-config/catalog/excel-creation.test.ts#L183)验证现态已有同码时不能冒认原写回，明确结束仅保留，已确认的写入重试只读取。服务仍需按分配关联键核原规则版本、业务对象、账本和原写入结果。

供给核对见[业务编号](03-06-data-options.md#03-06-04)（[能力选配与复用](../../docs/architecture/appworks-project-planning/requirements-traceability.md#i-07) · [数据能力](../../docs/architecture/appworks-project-planning/project-governance-regression.md#a-13)），接收复验见[交付、使用与版本](03-05-release.md#03-05-02)（[工单办理](../../docs/architecture/appworks-project-planning/requirements-traceability.md#i-06) · [工单建设至接单](../../docs/architecture/appworks-project-planning/project-governance-regression.md#a-16)）。按[供给与首验依据](../../docs/architecture/appworks-project-planning/platform-capability-projects.md#handoff-p13)分别留证。

按原分配事项核编号及去向，未再次领号。保留本次输入、实际版本、作用范围和接收人核验记录。包内定向检查和跨包消费分别取证，涉及服务时另核正式结果。

## 异常与恢复

先查原次，再按已确认规则处理未完成对象。编号规则负责人记录受影响对象和原版本，补齐依据后从原消费入口复验。
