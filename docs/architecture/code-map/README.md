# 按技术指南核对的源码说明

名称以 [五层架构、开发与验收指南](../technical-architecture-guide.md) 为准。本文按当前主仓源码写类、函数和调用点。和源码冲突时以源码为准。行号会随改动失效，定位以符号名为准。

2026-11-30 用三路只读核对修订过入口守卫、设计保存、页面装载、场景保存分批和回执用语。2026-12-01 又核对了查询缓存清理、系统页登记、目录与设计文件客户端、工作区公开方法和回执边界。同日再按符号补核了设计会话的元数据保存与校验分支、蓝图 owner 的释放与停放、页面实例的标签与保存守卫、以及数据保存的 DataView 与回执路径。随后打开了选项级联、自动列、列合并和派发回执条数，收窄了写得比代码宽的三句。这些阅读都没有改产品代码。

这不是已批准的改造计划。`notes/` 里的研读记录不替代这里的结构说明。

上层只把正式身份交给下层。它不继承下层的权限，也不绕过下层去写业务行。

| 源码说明 | 代码层 | 承接 |
|---|---|---|
| [01 平台入口](01-platform-entry.md) | 第 1 层 平台入口与执行域 | 治理关系：委派、使用授权、企业内部与受托管理。检查点 1–2 |
| [02 应用设计](02-application-design.md) | 第 2 层 应用设计 | 治理关系：应用设计 |
| [03 页面交付](03-page-delivery.md) | 第 3 层 页面交付 | 治理关系：页面交付。检查点 3 和 5 |
| [04 数据空间](04-data-space.md) | 第 4 层 数据空间 | 检查点 4 |
| [05 正式执行](05-execution.md) | 第 5 层 正式执行与回执 | 检查点 6 |

## 包的方向

依赖向下，宿主不重写包内的渲染器。

```text
spark-utils、spark-json-document
    → spark-data、spark-project-model
    → spark-component、spark-app
spark-ai 单独公开 . 、./agent 、./class-model
```

`spark-utils`、`spark-json-document`、`spark-data`、`spark-project-model` 不导入 Vue。`spark-project-model` 的公共入口导出蓝图、工作区、页面工具和场景资源，不导入 `spark-ai`。`generated/dts-class-model/` 由生成脚本产出，不手改。

## 身份

这些名字不能互相代替：

| 身份 | 归属 |
|---|---|
| 登录人、租户 | 认证会话。租户不写进 URL |
| `projectId` / `applicationId` | 应用执行域。`/apps/{projectId}/` 由 `src/platform-adapters/application-access/application-scope.ts` 解析 |
| `nodeId` | 蓝图节点。导航投影用它和授权记录对齐 |
| `pageId` | 页面工具 |
| `scenarioId` | 场景。绑定键里的一段 |
| `modelId` / `modelName` | 正式模型。取 `modelBinding.modelName` |
| 表键、`viewId` | 场景内部的表和命名视图 |
| `instanceId` | 一次 `PageRuntime` 调用；调用方未传入时为 `crypto.randomUUID()` |
| 行键 | 原查询上下文里的正式行，不从标题或 `_pk` 猜测 |

新绑定写成 `scenarioId@modelName@viewId`。只在显式声明 `mainScenarioId` 时可以写成 `modelName@viewId`。`#` 前缀只用于读旧键。

`/platform` 的目录执行域不是业务应用。`resolveExecutionProjectId` 对这条路径返回目录项目 `homepage`；没有选中应用时不补 `X-AppId`。

## 源码证明不了的三件事

本仓没有后端。下面三项要服务端合同或一次正式请求的回读：

- 服务端何时主动撤权。前端只在新的导航投影到达后，用 `formalQueryGuard` 拒绝旧查询。
- 发布版本和授权如何在服务端关联。发布 proof 决定能装载哪一版页面；当次查询决定数据能力。
- 传输失败时原请求在服务端的终态。前端把它留成未知，只按原捕获回读。
