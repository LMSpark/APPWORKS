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

1. 原蓝图命令开始时用 `prepareAiToolReceipt` 固定首条用户消息、原组调用号、工具名与原始参数 `arguments`。没有回传正文时整组 `result` 显式为 `null`。生成结果后，在等待回传连接前一次替换同组定位。标签页只持有原项目、执行域、会话与轮次、节点键、字段名和摘要，不保存正文、令牌或授权。
2. 原登录在同一标签页刷新后，`restoreAiToolReceipt` 只重建核查入口。手动核查时重新取得原项目租约，按当前权限读本人会话头、完整消息，再读会话头。按调用号核原指令、参数与结果，逐项报告 `recorded`、`conflict` 或 `unconfirmed`。另用蓝图独立视图按原项目、父键、节点和字段核现值。
3. `origin` 区分首组、连续接续、前序中断和原指令未见。即使原组正文相符，前一组尚有其他调用未回传或已出现独立答复时，保留逐项记录，不能领走后到答复。`next` 只描述紧随的一步。`replyObserved` 要求沿同一发起消息下连续且完整的工具组读到非空答复。下一组指令、回传 ACK 或本地循环结束均不足以清除待核项。重开后，原组全部记录、连续答复已见才能清除纯消息定位。涉及采纳时还须原批保存已确认且所涉节点现值相符。会话暂不可读时，宿主先用 `includesCall` 核原场景和调用号，通过当前授权视图独立读取原候选节点，保留未决项。未决不重发，退出或切域清空，禁用存储时仅在本页复核。

## 开发

```bash
pnpm --filter @spark-appworks/spark-ai test:run
pnpm --filter @spark-appworks/spark-ai typecheck
```
