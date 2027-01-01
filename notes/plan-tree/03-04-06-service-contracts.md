# 03-04-06 正式服务合同包

[03-04 数据空间与来源绑定](03-04-resources.md) · 包项目 · [项目合同 · service-contracts](../../docs/architecture/appworks-project-planning/platform-capability-projects.md#p09)

[逐项查看已有功能、缺口和建设计划](03-04-06-02-service-evidence.md#现状与建设计划) · [从现有包反查](00-appworks-plan.md#从现有包查建设计划)

## 目标与边界

逐操作定义读写条件、并发、分项裁决和回读要求。不得从名称、请求成功或当前同值猜测终态。

## 责任与前置

**服务合同负责人** 牵头。准备服务方确认的范围、节点、资源、原次键及终态语义。交付本包的公开合同、兼容版本和消费者验证记录。

直接依赖按包合同核对。[03-04-03 基础类型与结果约定包](03-04-03-foundation.md)、[03-04-04 结构化数据包](03-04-04-structured-data.md)。

## 工作内容

| 编号 | 功能 | 输入 | 办理 | 输出与接收方 | 失败判定 |
| --- | --- | --- | --- | --- | --- |
| 03-04-06-01 <a id="03-04-06-01"></a> | 明确正式服务合同 | 服务方确认的范围、节点、资源、原次键及终态语义 | 逐操作定义读写条件、并发、分项裁决和回读要求 | 平台适配方能区分拒绝、失败、受理和完成 | 不得从名称、请求成功或当前同值猜测终态 |
| 03-04-06-02 <a id="03-04-06-02"></a> | [交付可验证的服务约定](03-04-06-02-service-evidence.md) | 服务方批准的范围、请求与结果样本 | 形成请求、权限、错误、条件提交和原次查询的版本化约定 | 平台适配可核对正式字段、状态与错误分类 | 缺正式原次查询能力时列缺口，不猜接口 |
| 03-04-06-03 <a id="03-04-06-03"></a> | 验证实际使用 | 本次交付版本及适用范围 | 按同一原申请键让申请方和审核方独立核决定 | 竞争决定只生效一次，拒绝理由按本人范围可查 | 同值回读或通用成功提示被当作原次证据 |

## 交付与接收

实现分工见[项目合同 · service-contracts](../../docs/architecture/appworks-project-planning/platform-capability-projects.md#p09)。本包负责公开合同和版本，宿主仅装配已选能力。

平台适配方能区分拒绝、失败、受理和完成。由[02-02 应用使用与资源共享](02-02-app-use.md)复验。

受影响的项目为[01-01-04 SPARK 平台接入与数据 SDK 包项目](01-01-04-platform-adapters.md)、[03-07-09 外部服务接入包](03-07-09-capability-integration.md)、[01-01-05 平台组合宿主项目](01-01-05-platform-host.md)。变更时按实际采用版本逐个复查。

参与的业务任务为[01-01 企业开通与登录](01-01-access.md)、[01-02 平台管理与应用授权](01-02-governance.md)、[03-04 数据空间与来源绑定](03-04-resources.md)。按任务核对本项目交付的版本及使用范围。

直接协作的平台功能为[01-01-01 企业接入与生命周期](01-01-01-tenant-lifecycle.md)、[01-02-02 应用使用授权](01-02-02-application-entitlement.md)。按[当前实现与差距](../../docs/architecture/code-map/README.md#project-p09)核对负责的实现、缺口和受影响消费者。

参与的数据交接见[认证前入口与人员会话](../../docs/architecture/appworks-project-planning/requirements-traceability.md#t-02)、[平台管理应用绑定租户](../../docs/architecture/appworks-project-planning/requirements-traceability.md#t-03)、[企业发现及使用应用](../../docs/architecture/appworks-project-planning/requirements-traceability.md#t-06)、[数据、文件与命令的原次结果](../../docs/architecture/appworks-project-planning/requirements-traceability.md#t-23)。

2026-12-23 [第 1298 批](../data-space-retirement-ledger.md#appworks-consumer-paths-1298)（03-04-06-01，本地已验）。核 20 个控制器的 34 条路径。登记改按源码语法和实际常量分派定位，区分产品、测试与工具，保留同形多候选。审批提交与退回各有状态和本人条件，通用回执仍需按原次决定查证。

2026-12-19 第 1207 批（03-04-06-03，本地）。[办理后刷新](../../src/views/features/application/enterprise-app-auth-application/model/enterprise-app-auth-application-model.ts#L324)须同时核实成功、实际读取及原查询结果仍可消费。取消、通过和拒绝均保留已确认回执，失败后等待原列表有效重读。[申请表单](../../src/views/features/application/enterprise-app-auth-application/ui/apply-app-auth-content.vue#L254)保留原视图的重读入口，失败时暂停新增并停止后续目录刷新。[列表对照](../../tests/runtime/application/enterprise-app-auth/enterprise-app-auth-receipt.test.ts#L295)核失败结论与读取标记相互冲突。[申请对照](../../tests/runtime/application/enterprise-app-auth/enterprise-app-auth-receipt.test.ts#L313)覆盖独立和内嵌页面的冲突、抛错、延期及读取失效，内嵌重开只重读原视图。均只写一次。正式双方仍须按原键核对服务决定与拒绝理由可见范围。

## 验收标准

2026-12-17 第 837 批（03-04-06-03，本地）。[申请方详情](../../src/views/features/application/enterprise-app-auth-application/ui/my-app-auth-request-page.vue#L302)仅在已核对的本次读取期间展示决定及入口。重新查询或当前行变化时撤下原详情和进入按钮，提示关闭后重新查询。[同键重开](../../tests/runtime/application/enterprise-app-auth/enterprise-app-auth-handoff.test.ts#L160)分别从已生效改为已撤销和待审批，刷新后不保留旧入口，重新打开显示新状态，全程零写入。[双方交接](../../tests/runtime/application/enterprise-app-auth/enterprise-app-auth-handoff.test.ts#L8)另验同企同应用两笔决定按原键逆序重开。夹具未证明实服撤销强制、并发裁决和跨模型键映射。

第 638 批（03-04-06-03，本地）。[竞争办理与申请人重开](../../tests/runtime/application/enterprise-app-auth/enterprise-app-auth-dispatch.test.ts#L90)在两个审核实例先后提交相反决定后，关闭两页，切换至申请企业的申请人，按 R1 查询并打开当前结果。拒绝胜出时分别验证意见可读与隐藏，通过胜出时仅见初始化中，落败意见不得显示。全过程只有一笔被夹具接纳的写入，R2 未变。两页使用同一办理人，夹具指定竞争结果并共用记录。正式验收仍需独立会话及服务方的条件裁决、原次回执、跨场景键映射和字段范围证据。

### 03-04-06-01 申请和审核的结果判定

2026-12-19 第 1202 批（03-04-06-01，本地）。[正式响应外壳](../../backend-api-contracts/common.ts#L40)以 Code 表示业务状态。现有适配兼容的大小写及状态别名由[保存结果检查](../../packages/spark-data/src/query/formal-owner/save/save-result.ts#L154)逐层核对。同层成功与拒绝冲突，或数组、布尔值冒充状态码时，已派发结果保留未知，不以返回行确认。单一明确拒绝仍保留原错误码，字段失败优先提供具体原因。[包内反例](../../packages/spark-data/src/tests/query/save-result.test.ts#L34)与[申请、取消、审核页面](../../tests/runtime/application/enterprise-app-auth/enterprise-app-auth-receipt.test.ts#L188)复核同笔回执同时含 Code 200 和 code 403 时保留原批次，只核验、不重发、不展示成功卡。夹具不证明线上冲突裁决或原请求终态，也不扩展正式服务字段。

2026-12-17 第 832 批（本地）。[原次核验](../../src/views/features/application/enterprise-app-auth-application/model/enterprise-app-auth-application-model.ts#L271)同时核对单条申请的结论和分项。即使失败计数为零，只要有失败行或错误明细，就不能报告已确认。更新回执带有新增键映射也须拒绝。未生效或未知与已确认分项同时出现时，保留原核验入口，不提示重新办理。[审核反例](../../tests/runtime/application/enterprise-app-auth/enterprise-app-auth-receipt.test.ts#L108)在核验返回处注入矛盾分项，不展示成功卡，不额外查询或重发。服务方仍需提供实际逐项裁决及原请求终态合同。

| 操作 | 本地已有依据及显示范围 | 服务方须补证的条件 |
| --- | --- | --- |
| 查询待审关系 | [通用查询](../../backend-api-contracts/endpoints.ts#L432)按当前人及执行域请求。[审核前复查](../../src/views/features/application/enterprise-app-auth-application/ui/app-auth-review.ts#L203)核原键、发布企业、申请企业、应用、类型、待审状态和字段许可。查询失败保留错误，空结果不推断撤销或拒绝 | 分别提供无权、未开通、空结果及临时失败的判定与脱敏样本，给出申请方和审核方跨模型的原键映射 |
| 取消、重新申请、审核决定 | [批量提交](../../backend-api-contracts/endpoints.ts#L418)返回 AjaxResult<unknown>。[审核](../../src/views/features/application/enterprise-app-auth-application/ui/app-auth-review.ts#L232)与[申请变更](../../src/views/features/application/enterprise-app-auth-application/ui/my-app-auth-request-page.vue#L245)只在原行确认后报告保存。仅受理时仍待裁决，传输失败不能推断未写入 | 提供服务版本、原请求键、预期状态或版本、原子竞争条件及逐项裁决。让同笔通过与拒绝竞争，核对仅一次生效，再核重复提交和另一笔同企业同应用申请不受影响 |
| 丢回执与独立回读 | [本次核验](../../src/views/features/application/enterprise-app-auth-application/model/enterprise-app-auth-application-model.ts#L250)固定原视图、批次及行键。未知只查原提交。[结果卡](../../src/views/features/application/enterprise-app-auth-application/ui/app-auth-submission-result.vue#L69)分别显示保存回执和当前关系。初始化中、初始化失败和可用须区分 | 按原请求查终态，再由双方独立按原关系键重开，核决定、本人可读理由、撤销及应用实际可用范围。当前同值、步骤历史或本地批次号均不能代替服务端原次裁决 |

[刷新失败反例](../../tests/runtime/application/enterprise-app-auth/enterprise-app-auth-receipt.test.ts#L82)覆盖取消、拒绝和通过。保存确认后列表刷新失败时暂停行操作，重新读取不再提交。通过后的关系仍可处于初始化中。以上为夹具证据，未确认实服条件提交或跨企业终态。

供给核对见[应用使用授权](01-02-governance.md#01-02-02)（[企业启用](../../docs/architecture/appworks-project-planning/requirements-traceability.md#i-05) · [使用授权](../../docs/architecture/appworks-project-planning/project-governance-regression.md#a-05)），接收复验见[申请、开通与撤销](02-02-app-use.md#02-02-02)（[工单办理](../../docs/architecture/appworks-project-planning/requirements-traceability.md#i-06) · [使用授权](../../docs/architecture/appworks-project-planning/project-governance-regression.md#a-05)）。按[供给与首验依据](../../docs/architecture/appworks-project-planning/platform-capability-projects.md#handoff-p09)分别留证。

竞争决定只生效一次，拒绝理由按本人范围可查。保留本次输入、实际版本、作用范围和接收人核验记录。包内定向检查和跨包消费分别取证，涉及服务时另核正式结果。

2027-01-01 第360代次工作令（明确正式服务合同、验证实际使用，本地工程已验，正式服务外部待验）。[正式响应外壳](../../backend-api-contracts/common.ts#L40)与[后端全景核对口径](../../backend-api-contracts/README.md#怎样核对一条调用)确认查询、批量保存及 Code 外壳的正式登记；[保存结果检查](../../packages/spark-data/src/query/formal-owner/save/save-result.ts#L154)和应用授权实际消费者定向测试覆盖正常、拒绝、未知、竞争及原键重开。服务方仍未提供应用授权的原申请键终态查询、条件竞争裁决回执和按本人范围可读的拒绝理由。
- 明确正式服务合同：本地合同与调用链已核，正式服务适配负责人接收；正式服务版本、原申请键、原子竞争条件、逐项裁决和终态语义待服务方补证。
- 验证实际使用：应用授权申请、取消、重新申请、通过和拒绝均按原键核验，拒绝原因仅按本人可读字段消费；应用数据设计负责人、来源绑定责任方和正式服务适配负责人接收，真实企业和正式服务回执待验。

## 异常与恢复

缺申请键或状态条件就停对应审核，待服务方补证。服务合同负责人记录受影响对象和原版本，补齐依据后从原消费入口复验。
