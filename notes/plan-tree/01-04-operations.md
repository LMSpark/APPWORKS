# 01-04 运行保障与故障恢复

[00 多企业在线应用开发与运维](00-appworks-plan.md) › [01 平台](01-platform.md) · [策划 §3.2](../../docs/architecture/appworks-project-planning/appworks-platform-functional-requirements.md#32-功能清单)

## 目标与边界

按原事项查明影响，恢复后由原业务范围内的人员复验。平台支持定位和交接。业务结论以原执行方的权威结果为准。

## 责任与前置

**平台运维负责人** 牵头。取得反馈、实际版本、调用范围和原操作依据，限定平台、企业、应用和外部服务方各自可查的范围。

上游依据取自[03-05 应用交付与工单联验](03-05-release.md)。交付时点见[工单办理](../../docs/architecture/appworks-project-planning/requirements-traceability.md#i-06)、[运维移交](../../docs/architecture/appworks-project-planning/requirements-traceability.md#i-08)。

适用条件见[真实查询、字段与动作、条件执行](../../docs/architecture/appworks-project-planning/project-governance-contracts.md#c-09)、[原次结果、独立回读与恢复](../../docs/architecture/appworks-project-planning/project-governance-contracts.md#c-10)、[按需正式能力的接口与范围](../../docs/architecture/appworks-project-planning/project-governance-contracts.md#c-11)。

## 工作内容

| 编号 | 功能 | 输入 | 办理 | 输出与接收方 | 失败判定 |
| --- | --- | --- | --- | --- | --- |
| [01-04-01](../../docs/architecture/appworks-project-planning/requirements-traceability.md#f-01-04-01) <a id="01-04-01"></a> | [公共运行与运维](01-04-01-operations.md) | 原企业、人员、应用、调用、业务对象和原请求 | 按企业、应用、页面版本、人员与事项受理反馈，分派至相应责任方 | 问题发起人查处置进度，独立使用者以原任务核恢复 | 监控恢复后原操作仍未知时保留待核，其他企业另查影响 |

## 交付与接收

<a id="w-19"></a>

应用壳提供出错范围，正式执行方提供原操作及终态，业务人员确认下游恢复。

交责任方处置，再由有权用户独立重现原任务、检查其他范围并决定能否关闭。

实现分工见[03-04-05 数据空间包](03-04-05-data-space.md)、[01-01-03 应用壳与导航包](01-01-03-application-shell.md)、[01-01-04 SPARK 平台接入与数据 SDK 包项目](01-01-04-platform-adapters.md)、[01-01-05 平台组合宿主项目](01-01-05-platform-host.md)。

接收与协作节点为[03-05 应用交付与工单联验](03-05-release.md)、[04-03 页面动作、回传与退出](04-03-actions.md)。

### 需求与源码覆盖

| WBS 交付项 | 需求依据 | 源码判断 | 源码定位 | 已见行为 | 待交付与验收 | 原差距 |
| --- | --- | --- | --- | --- | --- | --- |
| [01-04-01-01](01-04-01-operations.md#01-04-01-01) 问题、缓存与业务恢复 | [FR-18-01](../../docs/architecture/appworks-functional-requirements.md#fr-18-01) BUG、缓存与业务恢复 <a id="fr-18-01"></a> | 可追 | [bug-detail-dialog.vue 107](../../src/views/features/system/bug-manage/ui/bug-detail-dialog.vue#L107-L113)、[bug-handler-assignment.ts 63](../../src/views/features/system/bug-manage/model/bug-handler-assignment.ts#L63-L105)、[bug-save-readback.ts 20](../../src/views/features/system/bug-manage/model/bug-save-readback.ts#L20-L54)、[cache-delete-command-resource.ts 80](../../src/platform-adapters/resources/system/cache-management/cache-delete-command-resource.ts#L80)、[data-recovery-page.vue 139](../../src/views/features/system/data-recovery/ui/data-recovery-page.vue#L139-L149)、[recovery-business-readback.ts 37](../../src/views/features/system/data-recovery/ui/recovery-business-readback.ts#L37-L78)、[cache-delete-command-resource.ts 94](../../src/platform-adapters/resources/system/cache-management/cache-delete-command-resource.ts#L94) | 缺陷、缓存命令和恢复各有入口。缓存删除结果未知时不能用键缺席推定成功。恢复登记确认后按原业务键独立回读全部数据，主键不可读时不得判定原行已消失 | 运维人按原对象核删除范围、失败恢复和独立重开。恢复命令与原业务写入分开取证 | — |
| [01-04-01-02](01-04-01-operations.md#01-04-01-02) 流程监控与日志查询 | [FR-18-02](../../docs/architecture/appworks-functional-requirements.md#fr-18-02) 流程监控和日志 <a id="fr-18-02"></a> | 部分 | [flow-monitor-page.vue 45](../../src/views/features/system/flow-monitor/ui/flow-monitor-page.vue#L45-L70)、[use-flow-run-detail-page.ts 114](../../src/views/features/workflow/flow-runtime/detail/ui/use-flow-run-detail-page.ts#L114-L125) | 运行图和办理入口共用原摘要的实例及模型证明，步骤和待办独立核完整性。未从现行原生登记核实独立日志查看入口 | 按正式导航补核日志入口，验证本人过滤、空结果、失败和跨应用隔离 | [G-12](../../docs/architecture/appworks-functional-requirements.md#附录-a-现状与已知差距登记) |
| [01-04-01-03](01-04-01-operations.md#01-04-01-03) 中断接续和反馈 | [NFR-04](../../docs/architecture/appworks-functional-requirements.md#nfr-04) 可操作性与故障恢复 <a id="nfr-04"></a> | 可追 | [application-history-recovery.ts 24](../../src/services/application-entry/application-history-recovery.ts#L24-L27)、[app-auth-review.ts 282](../../src/views/features/application/enterprise-app-auth-application/ui/app-auth-review.ts#L282-L306) | 有历史导航恢复和原审核回执核验，作用域失效时中止 | 冷重开模拟丢回执、部分成功、权限撤销，接续人仅核原次并明确可恢复操作 | — |

## 验收标准

发起人能查责任方和处理进度。独立用户按原任务复验恢复，并检查未受影响的另一企业。

首个接收方复验见[外部服务接入包](../../docs/architecture/appworks-project-planning/platform-capability-projects.md#handoff-p19)。按实际采用范围逐项留证，未选用的能力不计通过。

验收依据见[运维及恢复](../../docs/architecture/appworks-project-planning/project-governance-regression.md#a-15)。

## 异常与恢复

设置已确认但回读失败、外部受理后超时两例。前者只恢复读取，后者须先查原请求，缺权威依据保持待核。外部责任方交回原请求终态，获准用户核受影响对象和后续业务后再关闭。
