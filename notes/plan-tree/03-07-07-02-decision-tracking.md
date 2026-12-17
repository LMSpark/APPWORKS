# 03-07-07-02 提交本人决定并追踪

[03-07-07 审批办理包](03-07-07-capability-approval.md) · [合同与依赖](03-07-07-capability-approval.md#责任与前置) · [节点标准](../../docs/architecture/appworks-project-planning/README.md#节点格式)

[工作内容](#工作内容) · [现状与建设计划](#现状与建设计划) · [验收标准](#验收标准)

## 目标与边界

按条件提交决定并核对原操作、任务终态及后继环节。下一办理人取得本次决定及原对象引用。

## 责任与前置

**审批业务负责人** 牵头。任务键、预期状态和本人许可。先按上级合同核对依赖和适用版本。只交付应用明确选用的部分。

## 工作内容

| 编号 | 功能 | 输入 | 办理 | 输出与接收方 | 失败判定 |
| --- | --- | --- | --- | --- | --- |
| 03-07-07-02-01 <a id="03-07-07-02-01"></a> | 领取和打开 | 原人工步骤、本人资格、业务对象 | 核任务范围、有效步骤和表单绑定 | 办理人打开当前任务及原表单 | 按待办标题找目标 |
| 03-07-07-02-02 <a id="03-07-07-02-02"></a> | 核表单前置 | 实际变化、必需保存和原版本 | 按视图核保存回执、当前对象及必要回读 | 决定动作获得有效办理条件 | 缺必需保存能力仍派发 |
| 03-07-07-02-03 <a id="03-07-07-02-03"></a> | 提交本人决定 | 原任务键、本人、预期状态 | 按条件办理通过或拒绝并核并发裁决 | 流程执行方取得原决定和分项状态 | 待办消失即推定本人成功 |
| 03-07-07-02-04 <a id="03-07-07-02-04"></a> | 双方查证 | 原申请、办理凭据与后继环节 | 申请人和下一办理人按各自权限独立读回 | 原业务按已生效决定继续 | 审批包维护第二套流程进度 |

## 交付与接收

实现分工见[当前实现与差距](../../docs/architecture/code-map/README.md#project-p17)。先由本项目验证同一任务并发决定与撤权，再由[02-02 应用使用与资源共享](02-02-app-use.md)接收。核对实际调用的版本、输入、结果及下游使用。

### 现状与建设计划

专题页面与宿主适配承担领域规则，[spark-data](00-appworks-plan.md#package-spark-data)提供数据执行基础。先核表单必需保存和当前人办理条件，再验并发决定和后继接收。流程实例状态由正式流程方维护。 [判断口径](00-appworks-plan.md#从现有包查建设计划)

| 交付项 | 已有功能与源码 | 优先动作 | 缺口或未证条件 | 建设与接收 |
| --- | --- | --- | --- | --- |
| [03-07-07-02-01](#03-07-07-02-01) 领取和打开 | 办理页核单行载荷，设计页保存流程模型。[use-flow-run-page.ts 73](../../src/views/features/workflow/flow-runtime/run-page/ui/use-flow-run-page.ts#L73)、[flow-design-page.vue 334](../../src/views/features/workflow/flow-model/design/ui/flow-design-page.vue#L334) | 核定合同 | 待办、步骤与表单的正式键映射须由服务方核准 | 同一办理人打开两笔同名任务，核原表单、原对象和当前步骤 |
| [03-07-07-02-02](#03-07-07-02-02) 核表单前置 | 业务页可选调用提交回调并处理取消。[flow-run-business-submit.ts 9](../../src/views/features/workflow/flow-runtime/run-page/model/flow-run-business-submit.ts#L9)、[use-flow-run-page.ts 369](../../src/views/features/workflow/flow-runtime/run-page/ui/use-flow-run-page.ts#L369) | 解除限制 | 需要先保存时，缺少回调未必阻断后续派发 | 按正式表单声明区分必需与可选，缺必需保存结果时桌面和移动均零派发 |
| [03-07-07-02-03](#03-07-07-02-03) 提交本人决定 | 已发命令阻止重发。原次核验分支明确返回待核，未取得审批终态。[flow-run-command-resource.ts 185](../../src/platform-adapters/resources/system/workflow/manage/flow-run-page/command/flow-run-command-resource.ts#L185)、[flow-run-command-resource.ts 199](../../src/platform-adapters/resources/system/workflow/manage/flow-run-page/command/flow-run-command-resource.ts#L199)、[flow-run-command-resource.ts 170](../../src/platform-adapters/resources/system/workflow/manage/flow-run-page/command/flow-run-command-resource.ts#L170)、[flow-run-command-resource.ts 202](../../src/platform-adapters/resources/system/workflow/manage/flow-run-page/command/flow-run-command-resource.ts#L202) | 核定合同 | 本人提交和其他会话先完成仍需原次裁决 | 以预期步骤并发提交，分别查本人结果、真实决定和有效次数 |
| [03-07-07-02-04](#03-07-07-02-04) 双方查证 | 办理端提交命令，合同列出步骤历史。[use-flow-run-page.ts 374](../../src/views/features/workflow/flow-runtime/run-page/ui/use-flow-run-page.ts#L374)、[endpoints.ts 565](../../backend-api-contracts/endpoints.ts#L565) | 验证复用 | 历史和待办变化不足以证明下一人实际收到 | 申请人和后继人各自重开，按原业务键、决定和步骤核对 |

第 1009 批（03-07-07-02-01，办理页表单挂载）。办理人与任务按原待办核对。两个步骤可以使用同一表单键，[表单登记](../../src/views/features/workflow/flow-runtime/run-page/model/flow-run-business-tab.ts#L119)从每次装载开始区分接收实例。[嵌入页](../../src/views/features/workflow/flow-runtime/run-page/ui/flow-run-route-renderer.vue#L62)使用原始路由对象加载懒组件，装载结束与挂载时只接受当前登记。换注册表先释放原登记，旧页卸载不能清除后来的回调。宿主清空后迟到的表单不能重新占用页签。[真实 Vue 子页测试](../../tests/runtime/page/structured-config/workflow/flow-run-page/flow-run-route-renderer.test.ts#L195)以同实例、同业务行、同表单和同缓存键切换 S1/S2，另验正常懒加载、清空及更换注册表。[办理入口](../../src/views/features/workflow/flow-runtime/run-page/ui/use-flow-run-page.ts#L349)仍须核当前表单回调。实际服务的待办、步骤与表单正式键映射须另验。

## 验收标准

桌面与移动同时办理原申请。只有一次决定可生效。申请人和后继人独立回查，另一人不得把该决定记为自己提交成功。

先核必需表单缺回调、取消、保存未确认三种情况，均不得派发审批。审批已确认但页面回调失败时只恢复页面。审批服务方提供原命令与步骤的对应依据后，再复核本人命令、竞争者决定和后继办理。流程结束不能代签企业开通。

## 异常与恢复

前置保存未确认时不提交决定。竞争失败查正式结果，超时只核原次，保持流程真实状态。
