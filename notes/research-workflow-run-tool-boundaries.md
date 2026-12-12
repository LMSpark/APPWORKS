状态：research（研读记录；不是已批准计划，是否现行以当前源码为准）

# 办理和待办的剩余页面工具边界

检索当前业务功能页的 `#content` 接管，仍命中流程办理和流程工作台待办两个入口。移动办理和移动待办分别复用这两个宿主。普通业务详情已使用默认渲染器。

流程办理 Vue 宿主按规则 ID 重组操作栏、办理表单、候选节点、图弹窗和加签区，业务页签借用同一批规则的属性。`useFlowRunPage` 持有原保存、原回执、业务回调和未决导航保护。下一批可先把动作可见性、锁定条件和图输入绑定移到规则，宿主继续承接原命令及绑定本次正式结果。加签窗口的模板 ref 同时接收命令和表单，应确认工具渲染的挂载／释放如何关联同一次原加签组件。移动端的布局覆盖依赖原 class，随桌面入口复验。 [办理宿主](../src/views/features/workflow/flow-runtime/run-page/ui/flow-run-page.vue) [现行办理挂载](../tests/runtime/page/structured-config/workflow/flow-run-page/flow-run-page-mount.test.ts)

参考仓只读 Git 对照 `1147b00ee` 的 `apps/appworks/src/ui/features/workflow/flow-runtime/run-page/ui/flow-run-page-mobile.vue`。它含移动底栏的返回、流程图、历史和办理，独立全屏办理，以及由原动作进入的方向、节点与选人配置。本仓移动入口当前只是共享办理页加布局样式，保留正式入口身份，但没有这些移动交互。四文件渲染迁移与移动交互缺口分别记证；后者仍复用原办理选项、人员选择、回执和离页保护，不从参考 UI 继承服务权限推导。

加签窗口还有一处应先验证的读取筛选。办理宿主从原步骤行调用 `buildAppendUserContext`，窗口会直接显示其中的 `TITLE`。原 `captureFlowAppendStep` 在列表、候选和命令处核步骤关系字段，但该显示没有核 `description` 或备用 `ReceiveNodeModelId` 的可读性。现有正式场景已投影这些字段，并不因此授予当前人读取。用原 DataView 的字段权限夹具覆盖标题隐藏、脱敏、关系字段不可读及正常读取，再裁决是否把证明提前到打开窗口；继续复用原 `captureFlowAppendStep`，保留后续命令的复核。 [标题消费](../src/views/features/workflow/flow-append-user/ui/use-flow-append-user.ts) [原步骤证明](../src/platform-adapters/resources/system/workflow/manage/flow-append-user/flow-append-user-list.ts)

待办的四个表格已声明独立命名视图，Vue 仍持标签标题、顺序和主动标签过滤。现行选签会释放旧运行实例并按当前用户装配新视图，已有真实动态路由夹具核释放、伴随场景和跳转。迁移时先核运行层保留方式，明确加载期间可选签、迟到响应和原行失效。该既有测试文件包含正在进行的导航差异，保留现场，按明确归属纳入回归。 [待办宿主](../src/views/features/workflow/flow-workbench/ui/flow-workbench-todo-panel.vue) [实际入口验收](../tests/runtime/page/structured-config/workflow/flow-workbench-page.test.ts)

两入口仍受 `WFOBJ_FLOW_FORM` 正式来源键影响。隔离推进期间保留该服务问题和实际办理／待办端到端验收。 [既有服务证据](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-01.md#d99-approval-workbench-source-key-20261125)
