状态：blocked

## 任务目标

把 SmartBid 前端 Agent 的 `/api/ai/turns + SSE + model_script + PageRuntime command owner` 全链路修通；同时修复原 SSE 流终止误收替代流事件、工具 append 抢在新连接握手前，以及命令 owner 未真正接管时原请求资格无法释放的问题，并以真实浏览器中 5 个登记入口的可回读烟测验证。

## 已确认范围与边界

- 目标链：Page12/13/15/18/19 SmartBid 前端 Agent。
- 服务 Agent 身份：继续使用正式 `SmartBidOperationModule`，不猜 ID、不读取 V1 目录代替。
- 最终验收：真实登录、真实 SSE、每个入口一笔可撤销/可补偿动作、原请求键精确回读、独立实例重开。
- 未知/ACK 丢失：保留原捕获并标 unknown；零自动重发，仅按原 owner/turn 精确核验。
- 允许最小修改 `spark-data` 命令提交生命周期，并同步正式生成面。
- 当前 `smart-bid-page-call.test.ts` 有用户未提交改动，修改前重读并只整合本任务新增断言。
- 不迁移 `/api/sap/agent-loop`，不改变 AI 录入 V1，不扩展 pageDesign/projectPlanning，不修改 Java。

## 实服阻断

- 已登录生产预览可进入正式 Page18 节点 `103B5B906078444E33120DEBB4938F3C`，ClassModel 只读目录返回 `count=2, reachable=2`。
- 实际派发 `operationId=01`、请求键 `smoke-agent-guide-20261130-001` 在开轮前返回 `SMART_BID_ACTION_COMMAND_REQUIRED: 0`；本次 D3 `DataSet` 无可用 command DataView，未建立 `/api/ai/turns`、SSE connection 或 append 请求。
- 实服数据空间 D3 只读设计目录仅有 9 个数据库模型：`WorkingDraft`、`Baseline`、`Requirement`、`RevisionSnapshot`、`ContentRevision`、`FactVersion`、`ContentNodeVersion`、`TenderRecord`、`ContentProject`；无 `SmartBidAction/Operation/Command/Receipt` 模型或命令资源。
- 当前仓库、已发布场景和宿主命令绑定均未登记对应 SmartBid command `DataTable/resourceId/submit/readback`；不得用应用 ID 猜作业务项目、不得新增第二写入口、不得自动重试。
- 恢复实施需要服务/数据空间责任方提供：正式 command DataTable 与命名视图、resourceId/submit DTO、当前人权限、原请求唯一受理及按 requestKey 回读合同；同时确认 `SmartBidOperationModule` 的真实 Agent 注册。
- 取得并独立回读上述合同后，重新批准实施范围，再发布场景并按 Page12/13/15/18/19 的原请求键做真实 smoke。

## 影响范围

### 生产源码

- `src/services/sse-events.ts`
  - 为每条共享 SSE 连接分配内部 generation/lease。
  - `connected`、事件派发、`closed` 结算只消费仍为当前的连接。
  - 旧流自然结束只拒绝/结算原连接等待者，不 teardown 新连接。
  - `waitForAppSseConnection` 返回内部连接 lease；现有只等待 ready 的调用保持兼容。
- `src/services/ai/ai-turn-bridge.ts`
  - collector 只接订阅时捕获的连接 generation。
  - 新 `turn` 在当前连接握手后才 POST；`appendMessages` 先等待当前连接握手，再建立 continuation collector 和 append。
  - 原连接终止后 collector 显式失败为 `SSE_UNKNOWN`，不得接受替代流同 session/turn 事件。
  - 已持有 owner 回执时保留回执并单独记录 transport error。
- `packages/spark-data/src/data-set-command/data-set-command-view.ts`
  - 在 `DataSetCommandExecution` 增加可选同步 `onOwnerAdmitted` 生命周期通知。
  - 命令证明/guard 完成后、调用实际 `options.submit` 前严格通知一次。
  - 取消、guard 失败、proof 失败、owner 替换时不触发；已进入 submit 后保留原捕获。
- `src/services/smart-bid/operation/agent-module/smart-bid-runtime-action-owner.ts`
  - 将可选 owner admitted 通知传入 `submitDataSetCommand`。
- `src/services/smart-bid/operation/agent-module/smart-bid-agent-dispatch.ts`
  - 请求键占用槽只在 owner 真正接管后变为持久；摘要、proof、校验、取消或 owner 失效时释放未接管请求。
  - 已接管、unknown 或已确认回执继续按原键阻止重复派发。
  - 同轮重复工具调用仍复用原执行 Promise。

### 测试

- `tests/app/services/sse-events.test.ts`
  - 旧连接 `closed` 不清新连接。
  - 同人续期/重连仍只向当前 connection 分发。
  - 替代连接相同业务事件不能进入旧 lease。
  - 最后订阅者离开时只关闭当前连接。
- `tests/app/services/ai-host.test.ts`
  - 初始 turn 等待 SSE handshake。
  - append 在连接握手前零派发，握手后一次派发。
  - 旧 collector 不接新连接同 session/turn。
  - 连接结束与 HTTP ACK 前后竞态分别返回明确错误，不自动重发。
- `packages/spark-data/src/tests/dataset/command/data-set-command-submit.test.ts`
  - `onOwnerAdmitted` 仅在实际 submit 前触发一次。
  - 初始 refresh、staging、proof、guard/cancel 失败均不触发。
  - submit 已进入后即使丢回执仍保留 admitted 事实。
- `tests/app/services/smart-bid/operation/agent-module/smart-bid-agent-dispatch.test.ts`
  - 暂存后取消、proof 期间取消、owner 唯一性失效、直接模块方法失败后可按同键重试且只派发一次。
  - 已确认、unknown、submit 中取消仍永久占用原请求，不重发。
  - 当前连接结束后替代流同键 tool_call 不触发 business command 或 append。
- `tests/app/services/smart-bid/operation/agent-module/smart-bid-page-call.test.ts`
  - 保留现有用户修改。
  - 增补 Page12/13/15/18/19 实际发布宿主在 transport unknown / connection replacement 时不显示假成功。
- `tests/app/services/smart-bid/operation/readers/content-operation-sse-dispatch.test.ts`
  - 原试次 owner 回执与 SSE 中断继续独立读取。

### 公共生成面与记录

- 正式运行 `generate:class-model-surface` 或针对性生成机制，刷新 `DataSetCommandExecution` 对应 shard/manifest。
- 只保留本次 type 变化导致的生成差异；若 generated 既有改动冲突，立即停止并报告，不覆盖。
- 更新 `notes/data-space-retirement-ledger.md` 的 SmartBid/Agent 现状与烟测证据。
- 更新 `notes/ai-code-metrics.md`。
- 完成后删除本计划。

## 技术方案

1. **实施前**
   - 再读每个目标文件当前版本并记录 `git status`。
   - 运行根 `pnpm run typecheck` 作为基线。
   - 若 `smart-bid-page-call.test.ts` 或 generated 已被继续修改，先停止确认归属。
2. **SSE generation**
   - 在 `sse-events` 内建立独立 current connection receipt。
   - 保证 dispatch callback、ready promise、closed handler 都关闭在创建时捕获的 connection token 上。
   - 旧事件、旧 close 和旧 wait 只能影响旧 token。
   - bridge 的 collector/append continuation 只订阅固定 token；新 token 必须重新 wait。
3. **owner admitted**
   - `submitDataSetCommand` 建立可选同步通知。
   - `bindDataSetCommandSubmit.save` 在最后一次 guard/proof 后、submit 调用前触发。
   - 通知失败按“未派发”清理；触发完成后的 transport/receipt error 保持 admitted。
4. **SmartBid request slot**
   - 每笔 reservation 保存 `isOwnerAdmitted`。
   - finally 仅在 false 时删除请求键；true 保留原 request key。
   - active/parallel/direct module 调用使用同一 reservation 结算。
5. **部署烟测**
   - 使用已登录测试浏览器及 `LOWCODE_GATEWAY_URL`。
   - 对 Page12、13、15、18、19 各选一笔可撤销动作。
   - 记录服务 ACK、session/turn、connection generation、业务 requestKey、owner receipt。
   - 按同一 requestKey 精确回读并新建独立 PageRuntime/重开页面验证。
   - 不用页面提示、HTTP 200 或 todo 消失代替正式回读。

## 兼容性

- 既有无参数 `waitForAppSseConnection()` 调用者仍只需 `await`；返回 lease 不改变 ready 语义。
- `onAnyServerEnvelopeEvent`、通知、页面配置、data change 的公开行为不变。
- Agent tool result 仍只接受真实 `toolCallId/toolName`。
- `onOwnerAdmitted` 是可选同步 hook，未提供时所有现有 command owner 行为不变。
- 已确认业务回执、unknown capture、原请求键、权限和 save journal 语义不变。
- 不增加自动重试、第二写入口、公共角色判断或服务 ID 猜测。

## 验证计划

### 实施前基线

```powershell
pnpm run typecheck
```

### 定向与包级

```powershell
pnpm exec vitest run tests/app/services/sse-events.test.ts tests/app/services/ai-host.test.ts
pnpm --filter @spark-appworks/spark-data exec vitest run src/tests/dataset/command/data-set-command-submit.test.ts
pnpm exec vitest run tests/app/services/smart-bid/operation/agent-module/smart-bid-agent-dispatch.test.ts tests/app/services/smart-bid/operation/agent-module/smart-bid-page-call.test.ts tests/app/services/smart-bid/operation/readers/content-operation-sse-dispatch.test.ts
pnpm --filter @spark-appworks/spark-data run typecheck
pnpm --filter @spark-appworks/spark-data run lint
pnpm --filter @spark-appworks/spark-data run test:run
```

### 生成与全仓

```powershell
pnpm run generate:class-model-surface
pnpm run verify:class-model
pnpm run verify
pnpm run test:all
```

全仓并发若出现已知时序波动，必须整文件隔离重跑；不得用先前通过替代最终态。

### 实服烟测

- 5 个页面、每页 1 笔可撤销动作：服务 ACK、SSE tool_call、owner submit、业务 receipt、原键 readback、独立实例重开。
- 连接测试：同人续期和强制连接结束/重连各至少一次，验证旧流事件零派发。
- 未接管测试：在测试页面只走安全取消/失效路径，0 业务 submit，之后显式重试一次。
- 任何服务合同缺失、权限不足、agentId 不存在、无法按键回读时停在合同边界，不猜测、不自动换协议。

## 风险与停止条件

- generated 与现有用户修改冲突：停止、保留现场、报告具体 shard。
- `SmartBidOperationModule` 的线上 agentId 未注册：只完成前端修复，不宣称实服搞通。
- 真实业务 owner 无精确回读合同或动作不可撤销：不发写入，保留为阻断项。
- 旧 SSE 事件 envelope 与当前 SparkEnvelope v4 不一致：停止并获取服务方真实样本，不兼容猜测。
- `onOwnerAdmitted` 触发时点无法被测试精确锁定：回退候选，不合并。
- 测试要求改超时、放宽守卫或引入旁路时：停止实施并修订计划。

## 成功判定

- 旧连接结束后替代流同键事件不触发业务命令或 append。
- append 必须在当前连接 ready 后发出。
- 未真正进入 submit 的请求可按原键重试且只派发一次；已进入 submit 的请求保持原 unknown/receipt 保护。
- Page12/13/15/18/19 每入口的安全动作均取得正式 owner 回执并独立重读。
- 类型、lint、ClassModel、verify、SPARK Data、正式页面与全仓测试通过。
- 最终未包含 runtime plan、V1 AI、SAP 协议、Java 或无关用户改动。
