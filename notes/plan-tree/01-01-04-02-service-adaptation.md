# 01-01-04-02 适配正式执行与会话

[01-01-04 平台服务适配包](01-01-04-platform-adapters.md) · [合同与依赖](01-01-04-platform-adapters.md#责任与前置) · [节点标准](../../docs/architecture/appworks-project-planning/README.md#节点格式)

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

现有协作包为[spark-data](00-appworks-plan.md#package-spark-data)、[spark-utils](00-appworks-plan.md#package-spark-utils)。先按正式合同核会话和范围，再由组合宿主向应用壳与数据空间注入能力，核没有第二条业务提交路径。 [判断口径](00-appworks-plan.md#从现有包查建设计划)

| 交付项 | 已有功能与源码 | 优先动作 | 缺口或未证条件 | 建设与接收 |
| --- | --- | --- | --- | --- |
| [01-01-04-02-01](#01-01-04-02-01) 恢复认证范围 | 启动恢复会话并装配请求范围，守卫捕获认证状态。[main.ts 208](../../src/main.ts#L208)、[lowcode-http.ts 107](../../src/platform-adapters/lowcode-http.ts#L107)、[project-navigation-guard.ts 238](../../src/services/project/navigation/project-navigation-guard.ts#L238) | 验证复用 | 跨会话迟回及无应用目录请求仍需复核 | 切换登录人再返回原请求，核新范围不接旧状态 |
| [01-01-04-02-02](#01-01-04-02-02) 读取正式入口 | 业务节点授权经视图读取，系统入口另有登记投影。[blueprint-navigation-authorization.ts 85](../../src/platform-adapters/application-access/blueprint-navigation-authorization.ts#L85)、[system-navigation.ts 37](../../src/platform-adapters/application-access/system-navigation.ts#L37) | 核定合同 | 平台治理的本人授权仍缺正式入口证据 | 只注入服务给出的范围，不将菜单或租户成员映射为管理许可 |
| [01-01-04-02-03](#01-01-04-02-03) 装配执行端口 | 宿主有传输和视图执行装配，文件由适配器处理。[lowcode-http.ts 22](../../src/platform-adapters/lowcode-http.ts#L22)、[assembler.ts 362](../../src/platform-adapters/data-space/assembler.ts#L362)、[file-resource-adapter.ts 554](../../packages/spark-data/src/query/file-resource-adapter.ts#L554) | 验证复用 | 每种执行能力须验证确实由原视图消费 | 从页面逐一跟到查询、保存、文件和命令，只保留一条业务执行路径 |
| [01-01-04-02-04](#01-01-04-02-04) 保留原次结果 | 命令与文件有独立核验路径。[flow-run-command-resource.ts 130](../../src/platform-adapters/resources/system/workflow/manage/flow-run-page/command/flow-run-command-resource.ts#L130)、[flow-run-command-resource.ts 152](../../src/platform-adapters/resources/system/workflow/manage/flow-run-page/command/flow-run-command-resource.ts#L152)、[file-resource-adapter.ts 761](../../packages/spark-data/src/query/file-resource-adapter.ts#L761) | 核定合同 | 服务方还须给出未知结果的原次查证范围 | 核已发后换域及已确认未读回，保留原来源，分别补查 |

## 验收标准

2026-12-14 第 258 批（01-01-04-02-02，本地验证）。[应用目录投影](../../src/platform-adapters/application-access/lowcode-application-catalog.ts#L116)按可见企业键原值检查，纯空格、带边空白、数字及布尔值均拒绝。空字符串、null、隐藏与脱敏仍为未知。[目录与单项对照](../../tests/app/lowcode/resources/application/lowcode-application-catalog.test.ts#L186)同时复核有效企业键。未从目录推定数据归属或个人授权。

无应用目录、应用 X、受托管理目标分别查询，切换后旧返回不更新当前界面，原操作仍可追溯。

## 异常与恢复

范围或合同失效时停止相应执行，由宿主更新认证和绑定，已发事项保留原执行域。
