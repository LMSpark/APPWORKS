# 03-07 批量、流程与外部能力选配

[00 多企业在线应用开发与运维](00-appworks-plan.md) › [03 应用](03-application.md) · [策划 §5.3](../../docs/architecture/appworks-project-planning/appworks-platform-functional-requirements.md#53-应用可组合的数据与业务能力)

## 目标与边界

逐批次、环节、产物和请求核对结果及后续消费。按应用选用办理能力。受理、执行完成和下游接收是不同事实。

## 责任与前置

**领域业务负责人** 牵头。说明实际选用的业务能力、版本、允许的副作用、结果查询条件和接收方。

上游依据取自[03-02 需求澄清与 AI 设计](03-02-requirements.md)。交付时点见[应用建设](../../docs/architecture/appworks-project-planning/requirements-traceability.md#i-03)、[能力选配与复用](../../docs/architecture/appworks-project-planning/requirements-traceability.md#i-07)。

适用条件见[真实查询、字段与动作、条件执行](../../docs/architecture/appworks-project-planning/project-governance-contracts.md#c-09)、[原次结果、独立回读与恢复](../../docs/architecture/appworks-project-planning/project-governance-contracts.md#c-10)、[按需正式能力的接口与范围](../../docs/architecture/appworks-project-planning/project-governance-contracts.md#c-11)。

## 工作内容

| 编号 | 功能 | 输入 | 办理 | 输出与接收方 | 失败判定 |
| --- | --- | --- | --- | --- | --- |
| [03-07-01](../../docs/architecture/appworks-project-planning/requirements-traceability.md#f-03-07-01) <a id="03-07-01"></a> | [导入与批量处理](03-07-01-import-inspection.md) | 输入、映射和原批次 | 确认导入来源、映射、规则、对象和批次，逐项核执行资格 | 接收系统按原批次查每项结果，核已落地对象及拒绝原因 | 部分完成保留成功项，未知只核原项，修复后仅按规则处理可续办项 |
| [03-07-02](../../docs/architecture/appworks-project-planning/requirements-traceability.md#f-03-07-02) <a id="03-07-02"></a> | [流程与审批](03-07-02-workflow-approval.md) | 流程版本、实例与当前环节 | 选定流程版本、实例、当前环节和有权办理人，提交针对原事项的决定 | 下一环节核实际接收、对象状态与历史决定 | 竞争办理后按原次查终态，待办消失不能证明自己的决定成功 |
| [03-07-03](../../docs/architecture/appworks-project-planning/requirements-traceability.md#f-03-07-03) <a id="03-07-03"></a> | [报表、文档与导出](03-07-03-reports.md) | 授权范围、模板与版本 | 确认模板、版本、授权过滤范围和正式生成请求 | 接收人独立打开成品，按原查询范围对照内容和版本 | 预览不得替代正式生成。任务已完成但文件不可读时保留两项结论 |
| [03-07-04](../../docs/architecture/appworks-project-planning/requirements-traceability.md#f-03-07-04) <a id="03-07-04"></a> | [外部能力接入](03-07-04-external-services.md) | 服务目标、输入和原请求 | 约定获准输入、目标、原请求关联及完成查询条件 | 调用方核受理与完成，下游以相应正式结果继续办理 | 超时不重发，缺外部核验条件时交服务负责人，不宣称已完成 |

| 直属节点 | 交付结果 |
| --- | --- |
| [03-07-05 导入与批量处理包](03-07-05-capability-batch.md) | 业务接收方可按原批次定位每项对象与结果 |
| [03-07-06 业务流程包](03-07-06-capability-process.md) | 下一环节能按原对象接收获准输入 |
| [03-07-07 审批办理包](03-07-07-capability-approval.md) | 申请方和后续办理人取得对应的正式决定 |
| [03-07-08 报表与导出包](03-07-08-capability-reporting.md) | 接收人可独立打开与原请求对应的产物 |
| [03-07-09 外部服务接入包](03-07-09-capability-integration.md) | 页面或下一流程取得可使用的原请求结果 |

## 交付与接收

<a id="w-18"></a>

按选用能力注入正式执行。批次、流程、人工决定、产物和外部请求分别关联原业务对象。

交每个结果的正式引用、分项状态、原请求核验途径和实际接收记录。

实现分工见[03-07-05 导入与批量处理包](03-07-05-capability-batch.md)、[03-07-06 业务流程包](03-07-06-capability-process.md)、[03-07-07 审批办理包](03-07-07-capability-approval.md)、[03-07-08 报表与导出包](03-07-08-capability-reporting.md)、[03-07-09 外部服务接入包](03-07-09-capability-integration.md)。

接收与协作节点为[04-03 页面动作、回传与退出](04-03-actions.md)、[01-04 运行保障与故障恢复](01-04-operations.md)。

### 需求与源码覆盖

| WBS 交付项 | 需求依据 | 源码判断 | 源码定位 | 已见行为 | 待交付与验收 | 原差距 |
| --- | --- | --- | --- | --- | --- | --- |
| [03-07-01-01](03-07-01-import-inspection.md#03-07-01-01) Excel 版式与规则 | [FR-12-01](../../docs/architecture/appworks-functional-requirements.md#fr-12-01) 版式与规则设计 <a id="fr-12-01"></a> | 部分 | [excel-import-editor-page.vue 188](../../src/views/features/data-platform/semi-structured/excel-import/ui/excel-import-editor-page.vue#L188)、[template-upload-resource.ts 77](../../src/platform-adapters/api/platform/resources/semi-structured/excel-import/template-upload-resource.ts#L77-L85) | 上传后、方案写回前和回读后核原模板字节。设计器可复核工作簿及已保存的节点、映射与规则，模板限引用 | 核模板换版、源字段变化、版式清空和规则删除，发布时重新验证实际引用版本 | [G-21](../../docs/architecture/appworks-functional-requirements.md#附录-a-现状与已知差距登记) |
| [03-07-01-02](03-07-01-import-inspection.md#03-07-01-02) Excel 正式导入 | [FR-12-02](../../docs/architecture/appworks-functional-requirements.md#fr-12-02) 正式导入及下游 <a id="fr-12-02"></a> | 待接 | [excel-import-list-page.vue 166](../../src/views/features/data-platform/semi-structured/excel-import/ui/excel-import-list-page.vue#L166)、[excel-import-list-page.vue 221](../../src/views/features/data-platform/semi-structured/excel-import/ui/excel-import-list-page.vue#L221-L232) | 目录能保留模板并办理方案，未由此确认正式导入与逐条落库 | 按原批次交成功、失败、未知和未处理明细，接收人按真实目标键查询，禁止补传已成功项 | [G-21](../../docs/architecture/appworks-functional-requirements.md#附录-a-现状与已知差距登记) |
| [03-07-01-03](03-07-01-import-inspection.md#03-07-01-03) PDF 文件和校验规则 | [FR-13-01](../../docs/architecture/appworks-functional-requirements.md#fr-13-01) 文件与规则 <a id="fr-13-01"></a> | 部分 | [pdf-inspect-editor-page.vue 98](../../src/views/features/data-platform/semi-structured/pdf-inspect/ui/pdf-inspect-editor-page.vue#L98)、[pdf-inspect-list-page.vue 89](../../src/views/features/data-platform/semi-structured/pdf-inspect/ui/pdf-inspect-list-page.vue#L89) | 规则保存和文件上传视图有路径 | 核文件原字节、限制及规则版本，原批次不能由后续同键刷新结果替换 | [G-14](../../docs/architecture/appworks-functional-requirements.md#附录-a-现状与已知差距登记) |
| [03-07-01-04](03-07-01-import-inspection.md#03-07-01-04) PDF 校验和结果接收 | [FR-13-02](../../docs/architecture/appworks-functional-requirements.md#fr-13-02) 执行、历史与输出 <a id="fr-13-02"></a> | 部分 | [task-api.ts 121](../../src/platform-adapters/api/platform/resources/semi-structured/pdf-inspect/task-api.ts#L121-L152)、[pdf-inspect-list-page.vue 269](../../src/views/features/data-platform/semi-structured/pdf-inspect/ui/pdf-inspect-list-page.vue#L269) | 任务接口有初始化、结果与历史查询，目录处理恢复状态 | 执行方核请求与任务双键、文件数、失败明细和冷恢复，接收人打开原输出 | [G-14](../../docs/architecture/appworks-functional-requirements.md#附录-a-现状与已知差距登记) |
| [03-07-02-01](03-07-02-workflow-approval.md#03-07-02-01) 技术工作流定义 | [FR-10-01](../../docs/architecture/appworks-functional-requirements.md#fr-10-01) 技术工作流定义 <a id="fr-10-01"></a> | 可追 | [workflow-design-page.vue 216](../../src/views/features/data-platform/structured-config/workflow-definition/design/ui/workflow-design-page.vue#L216)、[workflow-definition-page.vue 208](../../src/views/features/data-platform/structured-config/workflow-definition/ui/workflow-definition-page.vue#L208-L228)、[workflow-definition-page.vue 123](../../src/views/features/data-platform/structured-config/workflow-definition/ui/workflow-definition-page.vue#L123) | 已有定义可保存和重查，新建受建行与编号回写次序限制 | 核节点、参数、出口、触发绑定和保存版本。技术定义不能代替审批实例 | — |
| [03-07-02-02](03-07-02-workflow-approval.md#03-07-02-02) 工作流触发与退役 | [FR-10-02](../../docs/architecture/appworks-functional-requirements.md#fr-10-02) 触发、执行及整流删除 <a id="fr-10-02"></a> | 部分 | [workflow-execution-resource.ts 121](../../src/platform-adapters/resources/structured-config/workflow-definition/execution/workflow-execution-resource.ts#L121-L131)、[workflow-definition-page.vue 79](../../src/views/features/data-platform/structured-config/workflow-definition/ui/workflow-definition-page.vue#L79)、[workflow-execution-resource.ts 99](../../src/platform-adapters/resources/structured-config/workflow-definition/execution/workflow-execution-resource.ts#L99) | 有测试执行和触发维护。按原请求核执行结果的分支明确拒绝，未知不得重跑 | 按原实例核触发、执行、异常及结果，整流删除另验外部引用、并发与独立重开 | — |
| [03-07-02-03](03-07-02-workflow-approval.md#03-07-02-03) 业务审批模型 | [FR-16-01](../../docs/architecture/appworks-functional-requirements.md#fr-16-01) 模型目录及设计 <a id="fr-16-01"></a> | 部分 | [flow-model-list-page.vue 104](../../src/views/features/workflow/flow-model/ui/flow-model-list-page.vue#L104-L105)、[flow-design-page.vue 332](../../src/views/features/workflow/flow-model/design/ui/flow-design-page.vue#L332-L350) | 目录设计、模型保存和保存后刷新可追踪 | 按正式表单、流程和业务对象键验证生效版本，分阶段保存不得宣称跨源原子 | [G-15](../../docs/architecture/appworks-functional-requirements.md#附录-a-现状与已知差距登记) |
| [03-07-02-04](03-07-02-workflow-approval.md#03-07-02-04) 发起、办理与监控 | [FR-16-02](../../docs/architecture/appworks-functional-requirements.md#fr-16-02) 发起、办理与监控 <a id="fr-16-02"></a> | 部分 | [use-flow-run-page.ts 352](../../src/views/features/workflow/flow-runtime/run-page/ui/use-flow-run-page.ts#L352-L376)、[flow-run-business-submit.ts 11](../../src/views/features/workflow/flow-runtime/run-page/model/flow-run-business-submit.ts#L11-L27)、[flow-run-command-resource.ts 185](../../src/platform-adapters/resources/system/workflow/manage/flow-run-page/command/flow-run-command-resource.ts#L185-L195) | 第 1010 批已核必存表单。缺保存回调、核验函数未返回 true 或原对象变化时，审批不派发。可选回调返回未约定的结果也会阻断 | 业务方提供声明必存的生产表单，桌面和移动端分别核原对象保存、部分成功、未知和回读失败。审批方核原命令及后继人独立接收 | [G-15](../../docs/architecture/appworks-functional-requirements.md#附录-a-现状与已知差距登记) |
| [03-07-02-05](03-07-02-workflow-approval.md#03-07-02-05) 原办理恢复 | [FR-16-03](../../docs/architecture/appworks-functional-requirements.md#fr-16-03) 原提交恢复 <a id="fr-16-03"></a> | 部分 | [flow-run-command-resource.ts 171](../../src/platform-adapters/resources/system/workflow/manage/flow-run-page/command/flow-run-command-resource.ts#L171-L212)、[use-flow-run-page.ts 376](../../src/views/features/workflow/flow-runtime/run-page/ui/use-flow-run-page.ts#L376-L383) | 办理命令有派发与核验路径，页面再读取状态 | 丢回执、竞争决定与部分成功分验，当前终态相同不能证明本人的原提交成功 | [G-15](../../docs/architecture/appworks-functional-requirements.md#附录-a-现状与已知差距登记) |
| [03-07-03-01](03-07-03-reports.md#03-07-03-01) 报表和版本管理 | [FR-15-01](../../docs/architecture/appworks-functional-requirements.md#fr-15-01) 报表与版本 <a id="fr-15-01"></a> | 部分 | [report-management-page.vue 309](../../src/views/features/integration/report/ui/report-management-page.vue#L309-L348)、[report-version-dialog.vue 283](../../src/views/features/integration/report/ui/report-version-dialog.vue#L283) | 报表、版本和删除回读有各自路径 | 用未加载版本、并发新增、重复名称和不可读字段核保存及删除范围 | [G-16](../../docs/architecture/appworks-functional-requirements.md#附录-a-现状与已知差距登记) |
| [03-07-03-02](03-07-03-reports.md#03-07-03-02) 模板、预览与正式导出 | [FR-15-02](../../docs/architecture/appworks-functional-requirements.md#fr-15-02) 模板、预览和导出 <a id="fr-15-02"></a> | 待接 | [report-save.ts 142](../../packages/spark-report/src/report-save.ts#L142-L155)、[report-version-dialog.vue 283](../../src/views/features/integration/report/ui/report-version-dialog.vue#L283) | 版本保存与读回可定位，未以目录保存证明模板渲染与实际导出 | 取得正式模板、完整过滤条件、生成任务及产物版本，独立打开核对内容与权限 | [G-11](../../docs/architecture/appworks-functional-requirements.md#附录-a-现状与已知差距登记) |
| [03-07-04-01](03-07-04-external-services.md#03-07-04-01) 接口定义和执行 | [FR-14-01](../../docs/architecture/appworks-functional-requirements.md#fr-14-01) 接口定义和调用 <a id="fr-14-01"></a> | 部分 | [api-interface-list-page.vue 350](../../src/views/features/integration/api-management/ui/api-interface-list-page.vue#L350)、[registered-interface-call-resource.ts 108](../../src/platform-adapters/resources/integration/api-management/registered-interface-call-resource.ts#L108) | 登记接口有执行适配与调用记录刷新 | 核可读参数过滤、原输入代次、失败残项和外部终态，受理后不得按超时重复调用 | [G-12](../../docs/architecture/appworks-functional-requirements.md#附录-a-现状与已知差距登记) |
| [03-07-04-02](03-07-04-external-services.md#03-07-04-02) 渠道和小程序 | [FR-14-02](../../docs/architecture/appworks-functional-requirements.md#fr-14-02) 渠道与小程序 <a id="fr-14-02"></a> | 部分 | [channels-accounts-resource.ts 70](../../src/platform-adapters/resources/integration/mp-open/channels-accounts-resource.ts#L70-L82)、[my-miniapp-relations.vue 60](../../src/views/features/integration/mp-open/ui/my-miniapp-relations.vue#L60) | 有渠道账号请求及小程序关系视图。未证全部入口与账号对应 | 核申请、模板、视频号、我的小程序和概览的正式入口、独立分页及安装版本 | [G-12](../../docs/architecture/appworks-functional-requirements.md#附录-a-现状与已知差距登记) |

## 验收标准

按批次核各对象，按流程查决定和下一环节，按生成请求打开原产物，按外部请求核最终结果及消费方采用。

首个接收方复验见[业务流程包](../../docs/architecture/appworks-project-planning/platform-capability-projects.md#handoff-p16)。按实际采用范围逐项留证，未选用的能力不计通过。

验收依据见[办理能力](../../docs/architecture/appworks-project-planning/project-governance-regression.md#a-14)。

## 异常与恢复

混入一个已完成项、一个明确失败项、一个结果未知项。仅按已确认条件续办，不能整批重送。领域方取得原请求的分项裁决，再由有权人员仅办理允许续办的部分。
