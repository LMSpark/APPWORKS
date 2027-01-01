# 01-01-04-02 适配正式执行与会话

[01-01-04 SPARK 平台接入与数据 SDK 包项目](01-01-04-platform-adapters.md) · [合同与依赖](01-01-04-platform-adapters.md#责任与前置) · [节点标准](../../docs/architecture/appworks-project-planning/README.md#节点格式)

[工作内容](#工作内容) · [现状与建设计划](#现状与建设计划) · [验收标准](#验收标准)

## 目标与边界

封装入口读取和执行结果映射，由宿主注入所需端口。数据空间获取带原范围及目标的执行结果。

## 责任与前置

**平台适配负责人** 牵头。服务合同、认证范围与获准资源。先按上级合同核对依赖和适用版本。

## 工作内容

| 编号 | 功能 | 输入 | 办理 | 输出与接收方 | 失败判定 |
| --- | --- | --- | --- | --- | --- |
| 01-01-04-02-01 <a id="01-01-04-02-01"></a> | 恢复认证范围 | 认证响应和当前企业 | 按会话代次建立人员和租户上下文 | 宿主取得可信范围 | 从 URL 或前端角色猜租户 |
| 01-01-04-02-02 <a id="01-01-04-02-02"></a> | 读取正式入口 | 范围、应用和本人请求 | 依据正式合同映射节点、拒绝及失败 | 应用壳取得本人可进入的节点 | 把读取错误映射为空目录 |
| 01-01-04-02-03 <a id="01-01-04-02-03"></a> | 装配执行端口 | 正式目标、模型策略与服务合同 | 由宿主向数据空间提供查询、保存、文件和命令能力 | 模型按原范围装配执行方 | 向页面开放并行请求 |
| 01-01-04-02-04 <a id="01-01-04-02-04"></a> | 保留原次结果 | 服务回执、分项及请求范围 | 映射真实结果、追踪条件和错误类别 | 数据空间能按原来源复核 | 切换范围后向新资源回读 |

## 交付与接收

实现分工见[当前实现与差距](../../docs/architecture/code-map/README.md#project-p10)。先由本项目验证宿主注入与原域执行，再由[03-04 数据空间与来源绑定](03-04-resources.md)接收。核对实际调用的版本、输入、结果及下游使用。

### 现状与建设计划

[独立接入包](00-appworks-plan.md#package-spark-data-sdk)以同一原生内核验证目录执行域和旧实例释放。

现有协作包为[spark-data](00-appworks-plan.md#package-spark-data)、[spark-utils](00-appworks-plan.md#package-spark-utils)。先按正式合同核会话和范围，再由组合宿主向应用壳与数据空间注入能力，核没有第二条业务提交路径。 [判断口径](00-appworks-plan.md#从现有包查建设计划)

| 交付项 | 已有功能与源码 | 优先动作 | 缺口或未证条件 | 建设与接收 |
| --- | --- | --- | --- | --- |
| [01-01-04-02-01](#01-01-04-02-01) 恢复认证范围 | 启动恢复会话并装配请求范围，守卫捕获认证状态。[main.ts 208](../../src/main.ts#L208)、[lowcode-http.ts 115](../../src/platform-adapters/lowcode-http.ts#L115)、[project-navigation-guard.ts 270](../../src/services/project/navigation/project-navigation-guard.ts#L270) | 验证复用 | 跨会话迟回及无应用目录请求仍需复核 | 切换登录人再返回原请求，核新范围不接旧状态 |
| [01-01-04-02-02](#01-01-04-02-02) 读取正式入口 | 业务节点授权经视图读取，系统入口另有登记投影。[blueprint-navigation-authorization.ts 167](../../src/platform-adapters/application-access/blueprint-navigation-authorization.ts#L167)、[system-navigation.ts 37](../../src/platform-adapters/application-access/system-navigation.ts#L37) | 核定合同 | 平台治理的本人授权仍缺正式入口证据 | 只注入服务给出的范围，不将菜单或租户成员映射为管理许可 |
| [01-01-04-02-03](#01-01-04-02-03) 装配执行端口 | 宿主有传输和视图执行装配，文件由适配器处理。[lowcode-http.ts 29](../../src/platform-adapters/lowcode-http.ts#L29)、[assembler.ts 376](../../src/platform-adapters/data-space/assembler.ts#L376)、[file-resource-adapter.ts 586](../../packages/spark-data/src/query/file-resource-adapter.ts#L586) | 验证复用 | 每种执行能力须验证确实由原视图消费 | 从页面逐一跟到查询、保存、文件和命令，只保留一条业务执行路径 |
| [01-01-04-02-04](#01-01-04-02-04) 保留原次结果 | 命令与文件有独立核验路径。[flow-run-command-resource.ts 171](../../src/platform-adapters/resources/system/workflow/manage/flow-run-page/command/flow-run-command-resource.ts#L171)、[flow-run-command-resource.ts 209](../../src/platform-adapters/resources/system/workflow/manage/flow-run-page/command/flow-run-command-resource.ts#L209)、[file-resource-adapter.ts 793](../../packages/spark-data/src/query/file-resource-adapter.ts#L793) | 核定合同 | 服务方还须给出未知结果的原次查证范围 | 核已发后换域及已确认未读回，保留原来源，分别补查 |

2026-12-20 [第 1248 批](../data-space-retirement-ledger.md#appworks-domain-packages-1248)（01-01-04-02-04）。会话和执行域适配保留在宿主，不能移入独立业务包。

2026-12-20 [第 1247 批](../data-space-retirement-ledger.md#appworks-capabilities-1247)（01-01-04-02-04）。文件适配在本次命令中注入上传、字节核验与执行域检查。适配层保留实际服务目录、回执格式和应用范围，文件包不直接访问服务。

## 验收标准

2026-12-16 第 738 批（01-01-04-02-04，本地反向审核）。[同键命令回执丢失](../../tests/runtime/data-space/command-resource-assembly.test.ts#L107)后，原范围不可用时不查证，恢复后首次查证仍未知，第二次确认。两次使用原行、同一请求键和摘要证明，全程一次提交，另一视图的同键草稿保留且未提交、未查证。[文件重绑](../../packages/spark-data/src/tests/query/file-resource-rebind-capture.test.ts#L169)另核新范围不能接管旧写入查证。上述确认使用模拟执行器。[审批命令](../../src/platform-adapters/resources/system/workflow/manage/flow-run-page/command/flow-run-command-resource.ts#L212)仍缺正式查证合同，保持未知且不重发。待流程服务方提供原请求标识、适用范围及权威结果样本后，按原办理对象分验已生效、明确未生效和仍未知。

2026-12-16 第 737 批（01-01-04-02-03，本地反向审核）。[执行端口装配](../../src/platform-adapters/data-space/assembler.ts#L289)按正式资源定位命令工厂，逐命名视图绑定。[同表同键](../../tests/runtime/data-space/command-resource-assembly.test.ts#L68)在 default 和 dispatch 各建一行，先保存 dispatch 再保存 default，每次只派发所选视图，回执归原行。[部分装配失败](../../tests/runtime/data-space/command-resource-assembly.test.ts#L92)时第二个视图将命令键或未声明字段用作输入，整组释放且零提交。同批复验[文件视图](../../tests/runtime/data-space/lowcode-runtime-scenario-loader.test.ts#L26)、[工单查询与保存](../../tests/runtime/data-space/lowcode-runtime-scenario-loader.test.ts#L184)和[流程命令查证](../../tests/runtime/page/structured-config/workflow/flow-run-page/command/flow-run-command-resource.test.ts#L7)。使用本地执行器与传输夹具，未验实服。

2026-12-16 第 736 批（01-01-04-02-02，本地反向审核）。[授权视图刷新结束](../../src/platform-adapters/resources/shared/navigation-authorization-resource.ts#L68)时统一复核原调用、执行范围、应用和导航根。读取失败也须先核范围，避免把原入口的拒绝交给当前应用处理。[换根反例](../../tests/runtime/auth-nav/navigation/navigation-authorization-resource.test.ts#L107)分别验证旧拒绝与旧传输失败均报范围失效，同一新范围内原始错误保留，随后明确空菜单可正常读取。此项只覆盖业务应用入口，平台治理本人入口仍待正式合同。

2026-12-16 第 735 批（01-01-04-02-01，本地反向审核）。[恢复标签页会话](../../src/services/tenant/enterprise-session-startup.ts#L22)后，[应用发现](../../src/platform-adapters/lowcode-http.ts#L52)可在已选应用时按认证范围查询，不带业务应用头；无应用系统页还须核应用选择代次。[续期与换人](../../tests/runtime/auth-nav/navigation/auth-state-guard.test.ts#L274)分别核原视图继续可用和失效，[目录全量查询](../../tests/app/lowcode/resources/application/lowcode-application-catalog.test.ts#L337)核换登录后迟到成功与失败均释放旧数据集。[缓存目录重返](../../tests/app/views/app/app-list-dataview.test.ts#L397)在企业甲查询未返回时离开，换企业乙重开同键应用目录，甲的迟到成功或失败均不释放乙的实例、不显示旧错误。点击时只捕获乙的原行并发起一次选择。页面使用模拟视图与切换回调，未验实服跨企进入。

2026-12-14 第 258 批（01-01-04-02-02，本地验证）。[应用目录投影](../../src/platform-adapters/application-access/lowcode-application-catalog.ts#L116)按可见企业键原值检查，纯空格、带边空白、数字及布尔值均拒绝。空字符串、null、隐藏与脱敏仍为未知。[目录与单项对照](../../tests/app/lowcode/resources/application/lowcode-application-catalog.test.ts#L191)同时复核有效企业键。未从目录推定数据归属或个人授权。

无应用目录、应用 X、受托管理目标分别查询，切换后旧返回不更新当前界面，原操作仍可追溯。

### 2026-12-30 · 工作令 01-01-04-02-01 工程交接

本令主责为平台适配负责人，接收方为应用壳及后继企业入口；覆盖 01-01-04-02-01 恢复认证范围与 01-01-04-02-02 读取正式入口。正常场景是同一登录人续期后继续读取原目录；拒绝场景是换人、换企业、退出或认证记录损坏时拒绝沿用旧范围；反例是迟到目录/导航响应、应用选择变更和两个续期消费者竞争，均不得污染新会话或在旧范围派发。

**工程证据与恢复**　改前主仓干净，pnpm run typecheck 退出 0。[本批证据与恢复条件](../data-space-retirement-ledger.md#appworks-01-01-04-02-01-20261230)记录复用范围和独立补验 7 文件 356 项。应用壳由正式蓝图及授权视图消费当前人的业务节点，核对维护状态和直链。明确空结果与授权失败分开，换应用或换导航根后的迟到成功、拒绝、传输失败均不得污染新范围。原请求结果未知时只核原次。

**正式服务与业务边界**　本批未触发真实登录、续期、切企、撤权或业务写入。无应用平台目录的个人入口和拒绝仍缺正式合同及样本。按会话身份和原次恢复合同，仍待服务及接收方提供真实认证原响应/终态、获准人员冷登录入口、跨企业切换和撤权后旧实例证据；这些缺口登记为外部，不把本地夹具和工程测试当作正式服务或业务签收。工程状态本批改为“已验”，其余正式服务和独立业务验收保持待验。

### 2026-12-31 · 装配执行端口与保留原次结果复核

平台适配负责人在[企业应用及模块授权](../../config/pages/application/enterprise-regist-manager/pagedata.json)和[脱敏规则](../../config/pages/governance/desensitization-rule/pagedata.json)三个写模型启用原次回执策略。按表策略装配的查询与保存仍由原视图发起。文件和命令按各自原来源核验。

- 原授权或删除回执中断，精确回读即便同值或缺行也保留原批次。重复核验不重发，不以他人的处理结果放行。
- 只有原执行方交回同一次的裁决才可结清。原保存已确认后目录读取失败只补读，跨批、错对象、缺回读不宣告业务成功。见[授权办理](../../tests/runtime/application/enterprise-regist-manager/enterprise-regist-manager-page.test.ts)与[规则删除](../../tests/runtime/application/desensitization-rule/desensitization-rule-page.test.ts)。
- 服务方须提供按请求定位、逐项目标及原次终态的正式证据。先核同一原键由他人写出同值时不误认，再核原回执、独立重开和获准下游。测试中延迟回执只证明本地消费能力。

## 异常与恢复

范围或合同失效时停止相应执行，由宿主更新认证和绑定，已发事项保留原执行域。
