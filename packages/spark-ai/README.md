# @spark-appworks/spark-ai

Spark AI agent runtime：ClassModel 工具闭集、Host 编排、ToolLoop、传输契约与 native-runtime 脚本执行。

JSON Schema / 值类型 SSOT 在 `@spark-appworks/spark-json-document`，本包不转发。

## 公共入口

| 子路径 | 用途 |
|--------|------|
| `@spark-appworks/spark-ai` | 薄门面（Host / ClassModelRuntime 等） |
| `@spark-appworks/spark-ai/agent` | Host、会话、ToolLoop、传输、native-runtime |
| `@spark-appworks/spark-ai/class-model` | ClassModel 反射图、metadata 解析与 ClassModel 工具 |
| `@spark-appworks/spark-json-document` | Schema 校验与 JSON 规整（独立包） |

## 文档

| 文档 | 说明 |
|------|------|
| [`docs/spark-ai-platform.md`](docs/spark-ai-platform.md) | **全仓 AI 主文档**（.d.ts → 交付 + 接入 checklist） |
| [`ARCHITECTURE.md`](ARCHITECTURE.md) | 包架构薄版 SSOT |
| [`docs/README.md`](docs/README.md) | 文档索引与阅读顺序 |
| [`docs/transport-and-session-zh-cn.md`](docs/transport-and-session-zh-cn.md) | V4 传输、session-turn / app-sse |
| [`src/agent/native-runtime`](src/agent/native-runtime) | model_script 脚本上下文与执行 |

## APP 消费示例

[页面设计](../../src/services/page-design/page-design-ai-runner.ts)以 `createAiAgentTurnCallbacks()` 启动独立 Host。[项目策划](../../src/services/project-planning/project-planning-ai-runner.ts)另传 `receipt`，绑定目标项目、请求、工作区场景与有效性检查。已发出的工具不能借新会话重试。

### 策划工具回传失联

1. 派发前用 `prepareAiToolReceipt` 固定首条实际发出的用户消息和本组工具结果。`serialize()` 只输出会话、本人、Agent、场景、调用号、工具名和内容摘要，不含业务正文、令牌和授权。标签页保留原项目、执行域与轮次的定位信息。
2. 原登录在同一标签页刷新后，`restoreAiToolReceipt` 只重建核查入口。点击后重新取得原项目的蓝图租约，按当前权限读同一服务会话及连续完整的消息，前后核会话头。仅核首条用户消息下的原指令，不能跨需求配对。
3. 逐项区分 `recorded`、`conflict`、`unconfirmed`。所有分项核实且紧随后续答复或指令时清除该定位。正常完成、退出或切换应用也清理。禁用存储时仅保留工作区内存入口。工具消息的入库结果与生成终态、蓝图保存结果须分别核验。

## 开发

```bash
pnpm --filter @spark-appworks/spark-ai test:run
pnpm --filter @spark-appworks/spark-ai typecheck
```
