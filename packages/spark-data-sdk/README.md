# SPARK Data SDK

`@spark-appworks/spark-data-sdk` 0.1.0 是上层装配包。它复用同一套 `DataSet` / `DataTable` / `DataView` 内核，业务读写仍走原视图，不另开保存入口。

独立前端不能只引入本包。常规数据空间使用须同时安装内核及其传递依赖，并由接入方提供登录会话、HTTP 传输、正式场景配置和当前人执行域。本包不读取 AppWorks 宿主源码，也不保存凭据。

## 安装

四包尚未发布到 npm。独立工程须同时安装同一批产物：

- `@spark-appworks/spark-utils` 0.4.4
- `@spark-appworks/spark-json-document` 0.2.0
- `@spark-appworks/spark-data` 0.5.4
- `@spark-appworks/spark-data-sdk` 0.1.0

当前 SDK 包为 `private: true`，只能用本地 tgz 或工作区安装。只安装 SDK 时，包管理器会向公共注册表查找尚未发布的 `@spark-appworks/spark-data` 并失败。

`spark-data` 的源码清单仍写 `workspace:*`。用 `pnpm pack` 或 `pnpm publish` 得到的 tgz 会把它们改成精确版本。独立工程还要把这些传递依赖指到同一批 tgz。pnpm 11 把 overrides 写在 `pnpm-workspace.yaml`：

```yaml
overrides:
  "@spark-appworks/spark-utils": "file:../packs/spark-appworks-spark-utils-0.4.4.tgz"
  "@spark-appworks/spark-json-document": "file:../packs/spark-appworks-spark-json-document-0.2.0.tgz"
  "@spark-appworks/spark-data": "file:../packs/spark-appworks-spark-data-0.5.4.tgz"
```

未做 overrides 时，即使四个直接依赖都指向本地 tgz，安装仍会去注册表查找 `@spark-appworks/spark-json-document` 并失败。四包以同一精确版本发布到可访问的注册表后，可以去掉这些 overrides。

支持环境与主仓一致：Node `^22.22.2 || ^24.15.0 || >=26.0.0`，pnpm `>=10`。独立工程用 NodeNext 或 Bundler 严格编译公开入口。

## 公开入口

- `createDataSdk`：宿主提供 `currentContext`。目录执行域的 `projectId` 为 `null`。换人、换租户、换应用或刷新会话时递增 `generation`。缺 `currentContext` 在编译期报错。
- `resolveRuntimeModel`：从正式元数据场景读取指定模型、来源、主键策略和完整字段。调用方提供 `DataSpaceRuntimeApi.query`、设计场景、空间、模型身份和按次复核。缺当前会话或发布版本即失败。
- `openRuntimeSpace`：只装配数据库表。原生 owner 持有查询、保存和未知结果。可选 `queryGuard` 与装配后 `attach`。失败释放本实例。场景配置必须包含 `views.default`。
- `readByKey`：借用调用方独占的两行判重视图，按字符串主键读取。完整空集返回 `null`。拒绝换域、不可读、重复和错键。

查询、编辑、保存和未知结果核验都走返回句柄上的原生 `DataView`。`requestRefresh` 失败时看 `success` 与 `refreshStatus`，不要只看是否抛错。撤权、换代或释放后，刷新结果为失效，实例已销毁，行结果为空。

## 最小接入

1. 安装同一批四包，并写上节 overrides。
2. 用 `@spark-appworks/spark-utils` 的 `createRequest` 建立 HTTP 客户端，在请求拦截器写入当前会话的 `Authorization`。
3. 用 `createDataSdk` 提供当前人、租户、应用和代次。
4. 用 `new DataSpaceRuntimeApi({http, readScope})` 建立正式查询入口。目录域不附加应用头。内核会按场景写入 `x-FormKey`。
5. 用 `resolveRuntimeModel` 读取正式模型，再按模型来源和输出字段装配 `openRuntimeSpace`。
6. 在 `finally` 中 `release`。保存若返回 `SPARK_SAVE_UNCONFIRMED`，再次保存只核原次，不重发写入。

正式 `scenarioId`、`dataSpaceId`、`modelId` 和命名视图必须来自部署方配置或发布清单，不能从菜单、标题或首行猜测。文件、命令和非数据库资源仍由组合宿主装配，本包不提供第二套通道。

仓内公开只读示例见 [example](example/README.md)。该示例只使用上述公开入口，凭据和正式身份只从环境变量读取。

## 编译反例

缺 `currentContext` 时，NodeNext 严格编译报 TS2345。`@spark-appworks/spark-json-document/schema` 子路径可单独编译。

## 升级与回退

四包必须同批升级。升级前核对本 README 的版本清单、公开入口和编译反例。回退时先 `release` 当前实例，再安装上一批同一组 tgz 或同一组已发布版本，不要只回退 SDK 而保留另一版内核。

## 验收边界

仓内测试、本地 tgz 安装、编译和获准会话的只读目录查询，不能代替普通成员权限、实服写入、宿主装配切换、npm 公开发布或独立业务签收。
