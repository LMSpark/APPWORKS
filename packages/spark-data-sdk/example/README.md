# SPARK Data SDK 最小只读示例

本目录演示独立工程如何只使用公开包入口，不引用 AppWorks 宿主源码。

1. 按[SDK README](../README.md)安装同一批四包和 pnpm 11 overrides。独立工程不要使用仓内路径别名。
2. 由部署方提供正式 `scenarioId`、设计场景、空间、模型、主键字段和目标行键。不要从菜单或首行猜测。
3. 在当前进程设置下列环境变量后运行。凭据只放环境，不写入仓库。

```text
SPARK_GATEWAY_URL
SPARK_ACCESS_TOKEN
SPARK_PRINCIPAL_ID
SPARK_TENANT_ID
SPARK_DESIGN_SCENARIO_ID
SPARK_DATA_SPACE_ID
SPARK_MODEL_ID
SPARK_META_NAME
SPARK_KEY_FIELD
SPARK_ROW_KEY
SPARK_SCENARIO_ID
```

在已安装四包的独立工程中，把本目录作为工程根，并安装 TypeScript 与 `@types/node` 后执行：

```powershell
pnpm exec tsc -p tsconfig.json --noEmit
pnpm start
```

成功时标准输出含 `FOUND` 或 `EMPTY`。完整空集对应 `EMPTY`。内核释放视图时可能另打调试日志。无权、主键不可读、重复行、换域或释放后失败关闭，不重试写入。本示例只做只读按键查询。
