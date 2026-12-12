状态：implementing

# SmartBid 供审制件固定原输入

本阶段覆盖动作 40 的供审请求准备。输入包括当前项目、选定候选、预期项目头、册、基线、请求、工具版本及嵌套输出选项。输出是可交给后续制作 owner 的固定请求摘要及当前证据检查。Page12 正式宿主、原制作回执和文件核验继续按交付计划实施。 [业务验收](../docs/smart-bid/delivery/delivery-acceptance.md#production-request-and-registration-proof)

按本轮持续实施和隔离验证的授权处理。固定版工作台回归结算后接入主仓。实服合同按正式入口和原对象核证。

## 实施与验证

- 在 `src/views/features/application/smart-bid/authoring/model/review/production/candidate-production-reader.ts` 首次异步读取前固定选择和请求。复制已声明的输入，深拷贝嵌套输出选项。现有 DataView 继续读取原候选、项目头、快照、册节点及根摘要。供审请求与后续证据使用同一捕获输入，正式项目范围仍由宿主和原查询共同校验。
- 继续使用现有 `prepareProductionRequest()` 校验证据范围并计算原请求摘要。保留当前查询失效、证据不全、工具或文件未接的原状态。沿原输入完成准备的能力不产生文件、不提交登记。
- 在 `tests/app/services/smart-bid/content/readers/content-candidate-reader.test.ts` 挂起首个候选查询和制作证据读取，分别改写候选键、项目头、请求键、工具和嵌套输出。改前两例分别收到旧根与新编号，以及错误的输入范围拒绝。候选通过同套件 57 项。主仓接入前核对两文件状态及类型基线。接入后回归候选读取、制件准备、登记与正式内容宿主，再跑根门禁与全量测试。
- 2026-11-26 主仓实际候选读取、制件准备、标准正文渲染和发布宿主 6 文件、81 项通过，目标 ESLint、差异检查、联合根门禁与 12,547 项全量通过，提交 `6840b0ba9`。

正式完成需取得 Page12 当前授权和同版发布证明，经原文件和制作命令 DataView 提交，逐笔回读原回执并用独立实例消费。改前失败与隔离边界记录在[唯一实施台账](https://github.com/LMSpark/spark-view-vue/blob/492238393258a6ed01c0599d993687de73f97a89/notes/archive/ledger/ledger-history-part-03.md#smartbid-production-request-and-registration-20261125)。
