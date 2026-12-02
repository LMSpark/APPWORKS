状态：research（研读记录；不是已批准计划，是否现行以当前源码为准）

# SmartBid 前端 Agent 连通性研读

## 任务边界

- 用户确认目标是 SmartBid 前端 Agent / SSE 链路，不是 AI 录入 V1、pageDesign/projectPlanning 或 `/api/sap/agent-loop`。
- 当前只读研读；未修改生产代码、测试或服务配置，未执行真实 Agent turn 或业务写入。
- 当前工作树已有大量他人修改，本轮不得覆盖。主仓 `main` 同时落后、领先远端，已有未提交改动和 PR 交付分支独立存在。
- 历史 `notes/plan-smart-bid-agent-command-capture.md` 和平台会话计划处于 `implementing`，但历史计划不替代本次用户批准；实施前需重新确认目标、范围和验收。

## 已证事实

### 运行链

1. SmartBid Page12/13/15/18/19 使用当前 `PageRuntime` 的正式页面 host。
2. Page18 通过 `createContentOperationScriptHost` 暴露 `content.operation.dispatch`。
3. `createSmartBidAgentDispatcher` 使用 `ClassModelAgentAdapter + AiAgentHost + createAiAgentTurnCallbacks`。
4. `ai-turn-bridge` 把本地注册 alias 直接作为 `/api/ai/turns` 的 `agentId`。
5. `LowcodeRealtimeApi` 连接 `/api/sse/connect`，等待真实 `sessionId + turnId` 的 SparkEnvelope v4 事件。
6. 后端 `tool_call` 由本地 `model_script` 执行，`model_script` 再调用 `SmartBidOperationModule`。
7. 实际业务写入仍只走当前 PageRuntime 中唯一、已查询且可新增的 command DataView owner。
8. 正式业务回执与 SSE 工具回传独立结算；不能把 turn 成功或 transport 完成当作业务成功。

### 既有安全边界

- 缺失、未绑定、未查询、多候选 command owner 时不得开轮。
- 原 owner、场景、项目、当前运行实例和完整 command input 必须在异步摘要前后稳定。
- 真实工具结果必须匹配 `toolCallId` 与 `toolName` 才能 append。
- SSE 事件必须同时匹配真实 session/turn；非本轮事件不得执行工具。
- 结果未知时不自动重发；只保留原捕获并依正式 owner/合同核验。
- Page18 独立重开目前不能从服务端精确恢复原参数、原命令回执和 SSE 轮次关系，现有交接只保留待核线索。

### 当前已知缺陷

- 共享 SSE 流关闭/重连后，旧 collector 可能接纳新连接上的同 session/turn 工具事件。
- 新连接未握手时，旧工具结果续办可能提前 append。
- SmartBid 派发资格在 owner 真正接管前即被占用；命令在摘要或证明阶段取消、首轮未提交的情况下，同请求键无法重试。
- `appendMessages` 中已确认业务回执和 transport 回传错误需要分别表达，不能互相覆盖。
- 当前仅有隔离夹具证明完整链；仍未证明线上 Agent ID、正式服务轮次、工具事件、业务 owner 原键回读和独立重开。

## 服务合同事实

- 当前仓存在三套不能互换的 Agent 合同：
  - SmartBid SSE：`POST /api/ai/turns`、`GET /api/sse/connect`、`POST /api/ai/sessions/{sessionId}/turn/append`。
  - AI 录入 V1：`GET/POST /api/ai/v1/agents|turns` 与 cancel/readback DataView。
  - SAP：`POST /api/sap/agent-loop`，仓内只有端点台账，没有正式前端请求/响应字段合同。
- endpoint ledger 证明旧 SSE 路由仍被服务源码登记，当前本地 `.env.local` 已配置 gateway 和一项 V1 租户映射；均不证明 SmartBid 后端 Agent `SmartBidOperationModule` 已配置。
- `ai-turn-bridge` 目前不读取独立后端 Agent mapping，也不从 V1 Agent 目录选择 ID。

## 影响面

### 计划可能涉及

- `src/services/sse-events.ts`
- `src/services/ai/ai-turn-bridge.ts`
- `src/services/smart-bid/operation/agent-module/smart-bid-agent-dispatch.ts`
- `src/services/smart-bid/operation/agent-module/smart-bid-runtime-action-owner.ts`
- `packages/spark-data` 的命令提交生命周期通知或相关 owner 合同（仅在用户批准后）
- 直接对应的 bridge、runtime owner、SmartBid page call 与 transport 测试
- 必要时 `notes/` 实施台账和度量

### 不自动纳入

- `/api/sap/agent-loop` 新协议迁移
- `AiTurnResource` / AI 录入 V1
- pageDesign/projectPlanning Agent
- Java 后端修改、部署、真实业务数据补写
- 公共 UI 组件大改或新增第二套 Agent/保存通道

## 待确认关键决策

- “搞通”的最终成功定义是工程夹具、预生产验证还是真实业务动作精确回读。
- 是否继续限定旧 SSE 合同，还是允许接入新的 Agent ID 映射。
- 本轮修复 SSE 原连接归属、未接管命令释放，或两者同时。
- 实服验证如何取得登录会话、测试应用、可撤销命令和独立重开证据。
- 是否允许修改 `spark-data` 命令提交合同。
