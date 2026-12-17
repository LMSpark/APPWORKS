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

专题页面与宿主适配承担领域规则，[spark-data](00-appworks-plan.md#package-spark-data)提供数据执行基础。先与编号责任方核新建顺序，再补原次结果查询。流程定义、正式触发和人工步骤分开验。 [判断口径](00-appworks-plan.md#从现有包查建设计划)

| 交付项 | 已有功能与源码 | 优先动作 | 缺口或未证条件 | 建设与接收 |
| --- | --- | --- | --- | --- |
| [03-07-06-02-01](#03-07-06-02-01) 定义流程 | 已有技术工作流定义可保存，新建入口明确提示暂不可创建。[workflow-design-page.vue 216](../../src/views/features/data-platform/structured-config/workflow-definition/design/ui/workflow-design-page.vue#L216)、[workflow-definition-page.vue 119](../../src/views/features/data-platform/structured-config/workflow-definition/ui/workflow-definition-page.vue#L119) | 解除限制 | 正式建行、领号与编码回写顺序未确认 | 先与编号项目核定顺序和失败接续，再从新定义核触发绑定及版本 |
| [03-07-06-02-02](#03-07-06-02-02) 核触发并启动 | 支持测试执行和触发配置，执行结果未知时核验分支拒绝。[workflow-execution-resource.ts 76](../../src/platform-adapters/resources/structured-config/workflow-definition/execution/workflow-execution-resource.ts#L76)、[workflow-definition-page.vue 76](../../src/views/features/data-platform/structured-config/workflow-definition/ui/workflow-definition-page.vue#L76)、[workflow-execution-resource.ts 60](../../src/platform-adapters/resources/structured-config/workflow-definition/execution/workflow-execution-resource.ts#L60) | 解除限制 | 缺原次执行结果查询，试跑不足以证明正式触发 | 取得原执行查询后，分开验单节点、整流试跑、正式触发及丢回执 |
| [03-07-06-02-03](#03-07-06-02-03) 步骤与人员交接 | 流程设计和人员办理有不同入口。[flow-design-page.vue 334](../../src/views/features/workflow/flow-model/design/ui/flow-design-page.vue#L334)、[use-flow-run-page.ts 268](../../src/views/features/workflow/flow-runtime/run-page/ui/use-flow-run-page.ts#L268) | 核定合同 | 技术工作流实例与人员审批实例不能按同名对应 | 按正式合同关联人工步骤、业务对象与输出，下一人按原键接收 |
| [03-07-06-02-04](#03-07-06-02-04) 结束和退役 | 能维护触发操作并查看流程监控。[workflow-definition-page.vue 76](../../src/views/features/data-platform/structured-config/workflow-definition/ui/workflow-definition-page.vue#L76)、[flow-monitor-page.vue 91](../../src/views/features/system/flow-monitor/ui/flow-monitor-page.vue#L91) | 核定合同 | 流程整体删除仍需权威引用、在途执行及历史保留条件 | 有未结步骤时拒绝破坏性变更，退役后由后继方核历史 |

## 验收标准

同一流程做单节点测试、全流程试跑和实际触发。核合并节点的输入输出、分支选择及人工步骤接收。

## 异常与恢复

步骤结果未知时冻结续转，按原实例查询。退役读取受影响引用和在途执行后再决定。
