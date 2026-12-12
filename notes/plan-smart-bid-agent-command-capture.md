状态：implementing

# SmartBid 固定本次 Agent 命令、实参与原回执

Page18 的回读及其他 SmartBid 操作共用同一派发器。当前模型能把业务实参或提示换成另一值，同时保留原请求键。摘要等待期间的并发调用也可同时进入派发。此阶段承接前端本次实例的命令归属。 [台账对照](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-03.md#smartbid-page18-input-owner-evidence-20261125)

按本轮持续实施与隔离验证授权推进。派发套件四项改前失败，候选共六项通过。使用正式生成 ClassModel 的三项对照中，改前原样与键序变化通过，换内容错误到达一次 owner。候选三项均通过。

## 实施与验证

- `src/services/smart-bid/operation/agent-module/smart-bid-agent-dispatch.ts` 在首次异步前固定原命令及规范文本，登记当前派发槽，摘要完成后复核原实例和取消信号。使用现有规范编码比较工具传入的同次完整命令，字段排列不改变等价性。请求键、输入或提示与原尝试不一致时，在正式 DataView 前中止。现有原业务 owner 仍接收实际工具调用值。
- `tests/app/services/smart-bid/operation/agent-module/smart-bid-agent-dispatch.test.ts` 验实际 PageRuntime 和命令 DataView 的零派发、一次接纳、调用方在等待摘要期间改对象及第二调用抢占。使用正式生成 ClassModel 工具面的隔离对照覆盖原样、键序不同及换内容。保持页面回读和已注册动作消费者。主仓类型和目标 ESLint、Agent、Page18、现有命令和标准动作回归后，运行根门禁与固定全量。
- 由单一派发槽处理等待摘要、工具轮和失败释放。轮次回传出错前，若原 owner 已取得同笔正式回执且当前范围有效，结果保留该回执，单独保留回传错误。收到 SSE ACK 但原命令没有回执时，继续表达原未知。以实际 `model_script` 派发并让工具回传回调失败，通过 Page18 原回执读取核相同请求键和只派发一次。三项已知正对照以及回传失败共四项候选通过。
- 同一轮工具重复提交同一份已核命令时，共用该轮原 owner 的执行 Promise。首次返回或失败均结束本轮该命令的派发，后续同笔调用沿原结果。模型调用同一方法两次的实际 ClassModel 对照中，改前有两个命令键，候选只派发一次。新轮次及独立实例的同请求终态按服务和消费者阶段处理。
- 与第 12、13、15 页的标准动作反馈联合隔离回归。派发套件改用实际 Agent 与生成产物，只替换轮次输入输出及命令 owner 的传输。省去旧的 Agent 注册与运行替身。候选覆盖实际发出提示、无回执轮次、原回执、换参、深层输入、并发和同轮重复。联合 22 文件、158 项和四文件类型检查通过。
- 主仓已经接入四文件。专项 22 文件、158 项通过。定向 ESLint 指出七处测试脚本字符串拼接，统一修订后目标 ESLint、文档门禁、SmartBid 和通用动作联合 140 文件、935 项通过，耗时 118.39 秒。根门禁及固定版全量已启动。
- 根门禁与固定版全量退出 0，772 文件、12,563 项通过，103 份工程输入指纹一致。四个文件随标准动作一并提交为 `998df33a2`。

部署验收沿同一项目、试次和正式请求，核实际方法输入、原结果、回传和业务记录，由独立实例消费。当前隔离用例使用本地轮次及命令传输，核输入归属和派发次数。

同一个 `PageRuntime` 共用原请求派发资格。进入命令 owner 后保留原资格，继续从原 DataView 回查；首次未进入 owner 可释放。本地保护随运行实例结束，独立重开的结果核验沿正式服务合同。 [隔离记录](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-03.md#smartbid-page18-original-request-continuity-20261125)
