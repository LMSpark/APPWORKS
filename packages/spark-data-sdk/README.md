# SPARK Data SDK

`@spark-appworks/spark-data-sdk` 0.1.0 是上层装配包，peer 依赖 `@spark-appworks/spark-data` `^0.5.4`。它复用同一套 `DataSet` / `DataTable` / `DataView` 内核，业务读写仍走原视图，不另开保存入口。

## 安装

四包尚未发布到 npm。独立工程须同时安装同一批产物：

- `@spark-appworks/spark-utils` 0.4.4
- `@spark-appworks/spark-json-document` 0.2.0
- `@spark-appworks/spark-data` 0.5.4
- `@spark-appworks/spark-data-sdk` 0.1.0

当前 SDK 包为 `private: true`，只能用本地 tgz 或工作区安装。pnpm 11 把 overrides 写在 `pnpm-workspace.yaml`，把传递依赖中的精确版本指到同一批 tgz。未做 overrides 时，安装会去公共注册表查找尚未发布的 `@spark-appworks/*` 并失败。

## 公开入口

- `createDataSdk`：宿主提供 `currentContext`。目录执行域的 `projectId` 为 `null`。换人、换租户、换应用或刷新会话时递增 `generation`。缺 `currentContext` 在编译期报错。
- `resolveRuntimeModel`：从正式元数据场景读取指定模型、来源、主键策略和完整字段。缺当前会话或发布版本即失败。
- `openRuntimeSpace`：只装配数据库表。原生 owner 持有查询、保存和未知结果。可选 `queryGuard` 与装配后 `attach`。失败释放本实例。
- `readByKey`：借用调用方独占的两行判重视图，按字符串主键读取。完整空集返回 `null`。拒绝换域、不可读、重复和错键。

实例只接受已解析模型。调用方在派发和接收前调用 `assertCurrent`，在 `finally` 中 `release`。检查失败会释放原实例。执行域检查不授予数据权限。

## 编译

独立消费工程分别用 NodeNext 与 Bundler 严格编译公开入口。`@spark-appworks/spark-json-document/schema` 子路径一并纳入。

## 验收边界

仓内测试、本地 tgz 安装和编译不能代替正式模型供应、普通成员权限、实服写入、宿主装配切换或独立业务签收。
