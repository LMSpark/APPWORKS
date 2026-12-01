# 按源码划分的五层

本文按当前主仓源码里一次调用的方向编写。对照的是类、函数和调用点，不沿用 `docs/architecture/` 的章节。和源码冲突时以源码为准。行号会随改动失效，定位以符号名为准。

2026-11-30 用三路只读核对修订过入口守卫、设计保存、页面装载、场景保存分批和回执用语。2026-12-01 又核对了查询缓存清理、系统页登记、目录与设计文件客户端、工作区公开方法和回执边界。同日再按符号补核了设计会话的元数据保存与校验分支、蓝图 owner 的释放与停放、页面实例的标签与保存守卫、以及数据保存的 DataView 与回执路径。随后打开了选项级联、自动列、列合并和派发回执条数，收窄了写得比代码宽的三句。这些阅读都没有改产品代码。

这不是已批准的改造计划。`notes/` 里的研读记录不替代这里的结构说明。

```text
1 平台入口与执行域    谁登录、哪个租户、哪个应用、哪条导航、哪份请求
2 应用设计            蓝图、页面工具、场景配置、设计会话、领域 AI 绑定
3 页面交付            一次 PageRuntime、标准组件、声明式动作
4 数据空间            DataSet、DataTable、DataView、关系与级联
5 正式执行与回执      owner、传输、保存、未知结果、按键回读
```

上层只把正式身份交给下层。它不继承下层的权限，也不绕过下层去写业务行。

| 层 | 说明 |
|---|---|
| [01 平台入口](01-platform-entry.md) | 会话、执行域、导航投影、浏览器到外部 SPARK 的传输 |
| [02 应用设计](02-application-design.md) | 蓝图、工具、场景、设计会话、策划与页面设计绑定 |
| [03 页面交付](03-page-delivery.md) | 一次调用的装载、组件绑定、动作派发 |
| [04 数据空间](04-data-space.md) | 场景内的表、视图、查询、编辑和保存日志 |
| [05 正式执行](05-execution.md) | 查询与保存如何离开浏览器，回执如何留下 |

## 包的方向

依赖向下，宿主不重写包内的渲染器。

```text
spark-utils、spark-json-document
    → spark-data、spark-project-model
    → spark-component、spark-app
spark-ai 单独公开 . 、./agent 、./class-model
```

`spark-utils`、`spark-json-document`、`spark-data`、`spark-project-model` 不导入 Vue。`spark-project-model` 的公共入口导出蓝图、工作区、页面工具和场景资源，不导入 `spark-ai`。`generated/dts-class-model/` 由生成脚本产出，不手改。

`src/main.ts` 开头的注释把启动写成 L1 应用壳、L2 项目模型、L4–L6 组件。那是入口注释，不是这五层的调用顺序，也没有把数据空间算进去。

## 身份

这些名字不能互相代替：

| 身份 | 归属 |
|---|---|
| 登录人、租户 | 认证会话。租户不写进 URL |
| `projectId` / `applicationId` | 应用执行域。`/apps/{projectId}/` 由 `src/services/application-scope.ts` 解析 |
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
