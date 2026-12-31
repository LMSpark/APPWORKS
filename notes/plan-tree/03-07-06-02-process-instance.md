# 03-07-06-02 推进流程实例

[03-07-06 业务流程包](03-07-06-capability-process.md) · [合同与依赖](03-07-06-capability-process.md#责任与前置) · [节点标准](../../docs/architecture/appworks-project-planning/README.md#节点格式)

[工作内容](#工作内容) · [现状与建设计划](#现状与建设计划) · [验收标准](#验收标准)

## 目标与边界

实现步骤命中、原实例状态读取及后继交接。下一步接收原对象和获准办理范围。

## 责任与前置

**流程设计负责人** 牵头。流程版本、原事项与条件。先按上级合同核对依赖和适用版本。只交付应用明确选用的部分。

## 工作内容

| 编号 | 功能 | 输入 | 办理 | 输出与接收方 | 失败判定 |
| --- | --- | --- | --- | --- | --- |
| 03-07-06-02-01 <a id="03-07-06-02-01"></a> | 定义流程 | 版本、步骤、连线和变量 | 核条件、映射、合并输入和后继约束 | 执行方取得可用定义与版本 | 测试版本被默认上线 |
| 03-07-06-02-02 <a id="03-07-06-02-02"></a> | 核触发并启动 | 原事件、输入与适用定义 | 区分测试与正式触发，保留原实例和步骤键 | 监控人按原次查询 | 受理等同全部执行完毕 |
| 03-07-06-02-03 <a id="03-07-06-02-03"></a> | 步骤与人员交接 | 步骤输出、分支条件和人员办理要求 | 核实际命中、输出及人工步骤的业务引用 | 审批包或后继节点收到原对象及范围 | 以审批页面状态代替流程裁决 |
| 03-07-06-02-04 <a id="03-07-06-02-04"></a> | 结束和退役 | 原定义、运行实例及依赖 | 区分完成、异常、未决及历史，核停用范围 | 应用核后继影响和保留记录 | 删除定义抹掉在途任务 |

## 交付与接收

实现分工见[当前实现与差距](../../docs/architecture/code-map/README.md#project-p16)。先由本项目验证同一流程的试运行和正式执行，再由[03-07 批量、流程与外部能力选配](03-07-business-options.md)接收。核对实际调用的版本、输入、结果及下游使用。

### 现状与建设计划

共同交付还涉及[spark-approval](00-appworks-plan.md#package-spark-approval)。[spark-process](00-appworks-plan.md#package-spark-process)负责技术工作流连线及输入路径校验，统一技术工作流和审批图的布局校验。专题页面与宿主适配承担领域规则，[spark-data](00-appworks-plan.md#package-spark-data)提供数据执行基础。首建先核正式规则，按新增确认领码，回写后交设计。流程定义、正式触发和人工步骤分开验。 [判断口径](00-appworks-plan.md#从现有包查建设计划)

| 交付项 | 已有功能与源码 | 优先动作 | 缺口或未证条件 | 建设与接收 |
| --- | --- | --- | --- | --- |
| [03-07-06-02-01](#03-07-06-02-01) 定义流程 | 已按原目录创建停用的第 1 版。先核应用、规则、物理表和主键，再按新增回执领码，只写回本人分配的 workflow_key。按原键复读后独立打开设计。丢回执只查原次，重开只能补写已有原号，未赋码不得启用或正式运行。[allocation.ts 101](../../packages/spark-numbering/src/allocation.ts#L101)、[definition.ts 24](../../packages/spark-process/src/definition.ts#L24)、[creation.ts 332](../../src/platform-adapters/resources/structured-config/workflow-definition/creation.ts#L332)、[workflow-definition-page.vue 142](../../src/views/features/data-platform/structured-config/workflow-definition/ui/workflow-definition-page.vue#L142) | 验证复用 | 本地已接通。实服另验执行域内规则与登记、本人写权限、原分配和重开。实际触发和实例关联分别按 02 至 04 验收。 | 按停用初版和本人唯一分配回写，重开交设计。实际触发另核版本和实例。<br>验证用例　[formal-topic-pages.test.ts 1288](../../tests/runtime/page/structured-config/catalog/formal-topic-pages.test.ts#L1288)、[formal-topic-pages.test.ts 1348](../../tests/runtime/page/structured-config/catalog/formal-topic-pages.test.ts#L1348) |
| [03-07-06-02-02](#03-07-06-02-02) 核触发并启动 | 正式运行按业务主键发起。按事件文本查证只接受完整候选，最多 20 条。按原起始执行号可直接核对当前事件，lookup=history 从起始输入读当时事件。原行已保存实例号时，lookup=event-instance 按实例键和定义的唯一起点核对当前事件及业务主键，不受同文候选干扰。成功起点还核同序输出，原引用改变或错次即停。lookup=instance 查当时事件，不代替当前核对。同步回包无实例号，迟到只查原事件，失联不重发。前次原实例及已见步骤均成功后才可单独确认新事件。[instance.ts 245](../../packages/spark-process/src/instance.ts#L245)、[instance.ts 101](../../src/platform-adapters/resources/structured-config/workflow-definition/instance.ts#L101)、[instance.ts 169](../../src/platform-adapters/resources/structured-config/workflow-definition/instance.ts#L169)、[instance.ts 227](../../src/platform-adapters/resources/structured-config/workflow-definition/instance.ts#L227)、[business-run.ts 163](../../src/platform-adapters/resources/structured-config/workflow-definition/business-run.ts#L163)、[business-run.ts 307](../../src/platform-adapters/resources/structured-config/workflow-definition/business-run.ts#L307)、[business-file-host.ts 146](../../src/platform-adapters/resources/shared/business-file-host.ts#L146) | 补齐功能 | 手动与表触发仍须查原请求受理和实际版本。参考定时任务调用试跑，须另查部署调度路径及持久记录，不能将试跑作为正式实例。 | 监控人用原事件定位实例，重开核节点和运行状态，断线后不得再次触发<br>验证用例　[formal-topic-pages.test.ts 149](../../tests/runtime/page/structured-config/catalog/formal-topic-pages.test.ts#L149)、[formal-topic-pages.test.ts 319](../../tests/runtime/page/structured-config/catalog/formal-topic-pages.test.ts#L319)、[workflow-event-review.fixture.ts 65](../../tests/runtime/page/structured-config/catalog/workflow-event-review.fixture.ts#L65)、[workflow-graph.test.ts 165](../../packages/spark-process/src/tests/workflow-graph.test.ts#L165)、[workflow-graph.test.ts 185](../../packages/spark-process/src/tests/workflow-graph.test.ts#L185)、[public-definition-imports.test.ts 242](../../tests/scripts/public-definition-imports.test.ts#L242) |
| [03-07-06-02-03](#03-07-06-02-03) 步骤与人员交接 | 原行保存后继执行号时，lookup=event-step 同时核当前事件，lookup=step 只核历史。将指定后继的首尾两次单条查询与中间两次实例明细对照。身份、状态、输入或输出在任一次不一致，即使末次恢复也拒收。业务步骤视图只接收指定执行的摘要。按实例复核则保留全部可见执行及迟到记录，不交付事件值、业务正文和失败原文。[instance.ts 338](../../packages/spark-process/src/instance.ts#L338)、[instance.ts 370](../../packages/spark-process/src/instance.ts#L370)、[instance.ts 101](../../src/platform-adapters/resources/structured-config/workflow-definition/instance.ts#L101)、[instance.ts 208](../../src/platform-adapters/resources/structured-config/workflow-definition/instance.ts#L208)、[business-run.ts 308](../../src/platform-adapters/resources/structured-config/workflow-definition/business-run.ts#L308)、[business-file-host.ts 164](../../src/platform-adapters/resources/shared/business-file-host.ts#L164) | 核定合同 | 参考引擎的共享输入不能证明实际分支，技术节点不记录人工签收。须按实际连线裁决和任务原键，由后继接收人独立核收件、办理和业务消费。 | 按正式合同关联人工步骤、业务对象与输出，下一人按原键接收<br>验证用例　[workflow-graph.test.ts 164](../../packages/spark-process/src/tests/workflow-graph.test.ts#L164)、[formal-topic-pages.test.ts 319](../../tests/runtime/page/structured-config/catalog/formal-topic-pages.test.ts#L319)、[workflow-event-review.fixture.ts 36](../../tests/runtime/page/structured-config/catalog/workflow-event-review.fixture.ts#L36)、[workflow-event-review.fixture.ts 72](../../tests/runtime/page/structured-config/catalog/workflow-event-review.fixture.ts#L72)、[public-definition-imports.test.ts 209](../../tests/scripts/public-definition-imports.test.ts#L209) |
| [03-07-06-02-04](#03-07-06-02-04) 结束和退役 | 每次核验都保留新增步骤，取消或并行复核不放行失配的新事件。保存前后按原定义查 READY 和 RUNNING，复核可见总数及首页键。查到变化时只读重核。重开历史从当前原行绑定查原实例，不能按当前定义版本推定历史版本、停止新触发或删除记录。定时同步另核启用状态和表达式。[instance.ts 101](../../src/platform-adapters/resources/structured-config/workflow-definition/instance.ts#L101)、[instance.ts 302](../../src/platform-adapters/resources/structured-config/workflow-definition/instance.ts#L302)、[instance.ts 332](../../src/platform-adapters/resources/structured-config/workflow-definition/instance.ts#L332)、[resource.ts 83](../../src/platform-adapters/resources/structured-config/workflow-definition/resource.ts#L83)、[workflow-definition-page.vue 377](../../src/views/features/data-platform/structured-config/workflow-definition/ui/workflow-definition-page.vue#L377)、[instance.ts 400](../../packages/spark-process/src/instance.ts#L400)、[instance.ts 330](../../src/platform-adapters/resources/structured-config/workflow-definition/instance.ts#L330)、[run-sequence.ts 116](../../packages/spark-process/src/run-sequence.ts#L116)、[run-sequence.ts 120](../../packages/spark-process/src/run-sequence.ts#L120) | 核定合同 | 按原版本取得停止新触发与并发启动的正式裁决，核定时任务和历史保留。两次查无在途记录不能证明期间无启动，不据此删除。 | 有未结步骤时拒绝破坏性变更，退役后由后继方核历史<br>验证用例　[workflow-graph.test.ts 154](../../packages/spark-process/src/tests/workflow-graph.test.ts#L154)、[formal-topic-pages.test.ts 319](../../tests/runtime/page/structured-config/catalog/formal-topic-pages.test.ts#L319)、[formal-topic-pages.test.ts 1149](../../tests/runtime/page/structured-config/catalog/formal-topic-pages.test.ts#L1149)、[formal-topic-pages.test.ts 1134](../../tests/runtime/page/structured-config/catalog/formal-topic-pages.test.ts#L1134)、[workflow-graph.test.ts 236](../../packages/spark-process/src/tests/workflow-graph.test.ts#L236)、[formal-topic-pages.test.ts 236](../../tests/runtime/page/structured-config/catalog/formal-topic-pages.test.ts#L236)、[workflow-graph.test.ts 264](../../packages/spark-process/src/tests/workflow-graph.test.ts#L264)、[formal-topic-pages.test.ts 243](../../tests/runtime/page/structured-config/catalog/formal-topic-pages.test.ts#L243) |

## 验收标准

**节点删除与停发。** [节点删除前的在途反例](03-07-02-workflow-approval.md#验收标准)已在本地复现。用运行历史的正式定义键复验可读范围、迟到实例与另一流程不受影响。运行方仍须提供原版本停发生效时间、并发启动裁决和历史保留记录。客户端查询无法证明服务已阻断新启动。

[本地验收与服务边界](../data-space-retirement-ledger.md#appworks-process-1362)按同一条业务行的多次事件复核。设计器试跑、正式触发和人员办理分别取证。

- **定义与版本**　起点和连线来自同一已保存定义。按原节点核合并输入、过滤条件、引用及上游顺序。切换应用或定义后旧订阅和迟回失效。单节点测试与整流试跑不登记为正式运行。
- **触发与实例**　按[当前事件核验说明](../../packages/spark-process/README.md#重开同一行的不同事件)中的引用约束，用原业务键、事件字段和实例或起始执行引用复查。确认前后复核应用、执行域、原行和本人许可。不用最近一条、同名节点或其他事件补缺。未绑定正式引用时，原候选查证的完整性要求保持不变。
- **后继交付**　用同一节点多次执行、同一行业务事件变更和后继内容暂时替换验证。独立打开已发布按钮，在步骤视图核对实例号、起点、后继和事件来源。共享输入只证明该步骤记录了原事件。实际连线、人工任务、签收和业务结果各查原键。
- **结束与退役**　定义保存前后查 READY、RUNNING 和可见历史总数、首页键。状态不一致、晚到或缺记录时保留待核，独立刷新目录。按实际版本另验停发、并发启动和历史保留。

## 异常与恢复

执行结果未知时只查原实例。退役先核受影响引用与在途执行，不因当前页无记录而放行删除。已确认保存但目录刷新失败时只重读目录，不再次提交。
