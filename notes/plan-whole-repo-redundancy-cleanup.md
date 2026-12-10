状态：done（RC-01～RC-07 已交付；RC-08 核对后本轮不删除，2027-01-06 存活回填后复核）

# 全仓结构与数据链路冗余清理方案

基线：`main@fb5df346c`，三个远端一致，工作树干净。研读只读进行：5 个分区扫描（包层、数据链、功能页、导航、测试/工具/文档）、HEAD 全仓冗余扫描，并对高价值候选逐项回源核实。判定按 [AGENTS.md](../AGENTS.md) §12 的四层标准：业务功能 → 硬性合同 → 可后置加固 → 实现形态。下文只列**已回源核实**的冗余；未核实项单列为“不做/待研读”。

## 一、全仓现状（度量基线）

| 维度 | 数值 | 说明 |
|---|---:|---|
| 受控代码 | 2,868 文件 / 49.5 万行 | 不含 `generated/`、`notes/`；其中测试约 20 万行 |
| 最大生产区 | `src/views/features` 6.6 万行，`spark-component/components` 3.3 万行，`platform-adapters/resources` 2.5 万行，`platform-adapters/data-space` 1.7 万行 | |
| 完全无人使用的导出 | 73 个（含 5 个整文件孤立） | 定义文件内也无引用 |
| 只在本文件内部使用却导出 | 213 个 | 导出过度，非死代码 |
| 只被测试使用的导出 | 194 个 | 多为测试缝，不作清理对象 |
| 宿主自写“完整结果”判定 | `countReported` 129 处 / 99 文件；`createQueryView` 72 处、`destroyView` 82 处 | spark-data 无对应原语 |
| 手写调用过期判定 | 18 文件 | `runtime.generation !== generation` 等组合 |
| 本地 `isRecord` 类守卫 | 生产代码 27 份 | spark-utils 已有对象守卫 |
| 源码文本测试 | 32 个测试文件读取生产源码断言字符串 | 实现形态测试 |
| notes | 7.8 MB；26 份 plan 均非完成态；5 份超 100 KB | |

## 二、数据链路核对结论

正式链路 `PageRuntime → DataSet → DataTable → DataView → owner/receipt/readback` 的**写入侧已收敛**：保存与回执归 `DataSet.saveChanges/verifySaveJournalAndRead`，单记录恢复归 `useDataViewRecordEditing.verifyOriginalReceipt`。页面与服务未发现直接 HTTP 业务 CRUD 绕过（`lowcodeApi.*` 命中为会话、认证与应用状态）。

**读取侧缺少一个原语，导致最大面积的重复。**“按条件独立读取并证明结果完整（无、唯一或全部）”在 spark-data 中没有对应 API。宿主约 99 个文件各自完成以下步骤：创建临时查询视图 → `loadFromServer`/`requestRefresh` → 检查 `countReported === true && total === rows.length && nextPageAvailable !== true` → `destroyView`。例子包括 [formal-record-absence.ts](../src/platform-adapters/data-space/formal-record-absence.ts)、[application-owner-relation.ts](../src/views/features/application/application-manager/model/application-owner-relation.ts)、[source-readback.ts](../src/platform-adapters/resources/structured-config/dimension-source/source-readback.ts)，以及 smart-bid 的 26 个 reader。判定条件不一致时，会出现“未读全当空结果”的风险，违反 AGENTS §5。这属于**硬性合同层**，不只是实现形态。

## 三、工作令（建议顺序；每令独立批准）

### RC-01 删除已证实的死代码（S，低风险）
- 范围：73 个完全无人使用的导出。整文件删除：[useProjectRouter.ts](../src/composables/useProjectRouter.ts)、[useApplicationRouter.ts](../src/composables/useApplicationRouter.ts)（同步 [README](../src/composables/README.md)）、[spark-project-model io/http.ts](../packages/spark-project-model/src/io/http.ts)、[spark-app env.ts](../packages/spark-app/src/env.ts)、[design-json-ui.ts](../src/views/features/data-platform/shared/model/design-json-ui.ts)。其余为零散函数，主要分布在 `src/services/page-design`（6）、`sse-events`（3）、`ai-delivery-port`/`ai-turn-bridge`（4）、`spark-project-model/blueprint`（3）、`platform-adapters`（7）。还包括各包入口中无消费者的导出，例如 spark-app 的 `setupAutoRegister/isFeatureEnabled/DefaultConfig/getErrorMessage/setupLoadingGuard/registerAllPresetPlugins`、spark-json-document 的 5 个 tree/schema helper、spark-utils 的 4 个 navigation-surface 守卫。
- 前置检查：逐名再查 `config/**/*.json`、`rule.json`、`script.js` 与动态字符串，确认不是声明式引用。
- 退出条件：死导出降为 0；公共入口变更已同步 `exports`、TS paths、alias 与 import smoke test。若包公共成员变化，必须正式生成 ClassModel 并检查 diff。`pnpm run verify` 通过，受影响包的 typecheck 与测试通过。
- 预算：1 批。

### RC-02 日志器合成一条链（S–M，低至中风险）
- 现状：spark-utils `Logger()` 有 28 个使用者，并维护一份 transport 注册表；spark-app `createLogger()` 有 11 个使用者，且全部在 spark-app 内部，另有一份 `_globalTransports`。`compactLogCallerStack/normalizeLogRecord/withLogCaller` 三个函数逐字复制。[main.ts](../src/main.ts) 将远程 transport“双注册”。
- 动作：spark-app logger 改为复用 spark-utils 的格式化 helper 和 transport 注册表，删除第二注册表及 3 个复制函数；`createBatchHttpTransport` 保留在 spark-app；`main.ts` 只注册一次。
- 退出条件：全仓只有一个 transport 注册点；远程日志不重复上报（定向测试）；spark-app 与 spark-utils 测试通过。预算 1 批。

### RC-03 SPARK Data“完整读取”原语与迁移（L，中高风险，价值最高）
- 原语（spark-data，DataView 公共面新增，需批准）：
  1. `DataView.isCompleteResult(expectedCount?)`：唯一一份完整性判定，要求来源已报告总数、无下一页且总数等于行数，给出 `expectedCount` 时还须恰为该行数。实现位于读取结果委托，与 `countReported`、`nextPageAvailable` 同处。
  2. `withQueryView(source, name, use)`（spark-data 包入口导出的独立函数，避免继续扩大已超限的 DataView 类）：创建一次性命名查询视图，`use` 结束后无论成败都释放。
- 迁移分批：(a) `platform-adapters` 约 41 文件；(b) 应用管理、应用授权、企业注册约 15 文件；(c) smart-bid 26 文件；(d) 组织、集成及其余功能页。每批是一个完整业务阶段。
- 约束：只读语义；不改变各调用方的业务谓词、身份校验和错误文案；不替代多表业务预检和编辑视图。
- 退出条件：手写 `countReported` 判定只剩原语内部；临时视图都由原语释放。每批完成定向测试，并对原语与消费者运行 `pnpm run verify:cross-layer`；ClassModel 正式生成。预算：原语加试点批（a 中 8 个已核实文件）1 批，其余每批 1 令。

### RC-04 PageRuntime 调用过期守卫（M，中风险）
- 现状：18 个文件复制同一判定：`signal.aborted || runtime.destroyed || !runtime.isLoaded || runtime.generation !== generation`。[runtime-page.ts](../packages/spark-project-model/src/page/runtime-page.ts) 只暴露 `generation`。
- 动作：spark-project-model 新增 `runtime.captureCall(signal)`，返回 `{assertCurrent()}`；18 处改为调用它，业务错误码由调用方传入。
- 退出条件：spark-project-model 之外不再有手写 generation 比较；`verify:cross-layer`（包测试 + 页面消费者）通过；ClassModel 正式生成。预算 1 批。

### RC-05 小型同体重复合并（S，低风险）
- 范围（逐字或等价同体，均已扫描定位）：
  - `sameWireValue`：[blueprint-node-form.ts](../src/platform-adapters/project/blueprint-workspace/blueprint-node-form.ts)、blueprint-workspace-shared.ts。
  - `hasExplicitModelValue`：RendererDialog、RendererDrawer。
  - `normalizeNavRuntimePath`/`normalizePath`：spark-app navigation 两处。
  - `normalizeScopeKey`：3 处。
  - 上传资源中的 `mayHaveApplied/fingerprint`：2 至 4 处。
  - database catalog 的 `scalar`：4 处。
  - spark-ai ClassModel 的 `linked/comparable/semanticGap*`：7 组同体。
  - `summarizeJsDoc/containsTypeReference/modelDeclarationHeader/isJsonSchemaObject`：各 2 处。
  - `isJsonLiteralValue`：3 处。
  - blueprint-navigation 的 `describe`：12 处同体。
  - 只接受对象、语义与 spark-utils 一致的 `isRecord`：最多 27 处。允许数组的守卫保留并改名，以明确语义。
- 退出条件：同体扫描相应簇清零；行为不变（定向测试）；`pnpm run verify` 通过。预算 1 至 2 批。

### RC-06 导航授权判定单点化（M，高风险；放在 RC-01 至 RC-05 之后）
- 现状：WO-03 已统一 grant 和维护态读取，但“已发布 ∧ 已授权 ∧ 非维护”的组合判定仍在 [lowcode-navigation.ts](../src/platform-adapters/application-access/lowcode-navigation.ts) 菜单装配与 [blueprint-navigation-authorization.ts](../src/platform-adapters/application-access/blueprint-navigation-authorization.ts) Plan 入口中各写一遍。
- 动作：先核对 WO-05 的加固结果，再提取单一判定函数，区分“菜单禁用展示”和“入口拒绝”两种用途。
- 退出条件：同一判定只出现一次；导航测试与直链和迟到响应用例通过。预算 1 批。

### RC-07 测试实现形态与夹具收敛（M，中风险；需单独批准）
- 32 个源码文本测试：能改成行为断言的改；规则已由门禁覆盖的（`verify:page-thin`、`verify:arch` 等）删除。
- 3 个以上显式 fake transport（`reads/saves/failAfterWrite/hiddenFieldsById`）收敛到 `tests/support`。
- 退出条件：不降低行为覆盖，删除的每项都说明替代覆盖来源；全量测试通过。

### RC-08 notes 收敛（S，文档；需单独批准）
- 26 份 plan 首行均非完成态。逐份对照 [唯一实施台账](data-space-retirement-ledger.md) 标注 completed/superseded，并按 §8.5 删除。[plan-responsibility-based-directory-layout.md](plan-responsibility-based-directory-layout.md)（494 KB）与 research 同名文件（364 KB）主要是 Codex 循环批次流水，应提炼结论后删除流水。[ai-code-metrics.md](ai-code-metrics.md)（944 KB）把旧条目归档。`notes/archive` 共 5.3 MB，需确认是否保留。

## 四、经核实后明确不做或暂缓

| 候选 | 结论 | 理由 |
|---|---|---|
| 44 个页面宿主 `invoke` 骨架抽通用工厂 | 不做 | 命令表是业务差异；真正重复的只有过期判定，由 RC-04 解决 |
| 路由守卫、导航装配、页面宿主三层校验合并 | 不做 | 三者是不同信任边界的合法分层 |
| 蓝图读取 4 条路径合并 | 暂缓 | 运行读取、编辑覆层、注入 owner 三者范围不同；只补读取合同说明 |
| 213 个只在内部使用的导出 | 不单立 | 只在其他工作令触及文件时顺手去掉 `export` |
| 194 个只被测试使用的导出 | 不做 | 测试缝 |
| `AppList.vue` 与应用管理、组织三目录、workflow-designs 与 flow-model | 不做 | AGENTS §6 禁止搬迁，或者产品边界不同 |
| Plan v1 解析与 `readLegacyLayout` 兼容 | 暂缓 | 属于格式兼容，下线需要服务侧证据 |
| 约 50 个页面自建对话框和选择器下沉标准组件 | 待研读 | 涉及交互，需要按能力单独研读后另立工作令 |
| `generated/`（27 MB） | 不做 | 工具产物，禁止手改 |

## 五、验证与交付

- 每令：定向测试 + 受影响消费者 + `pnpm run verify`；公共包变更补包级 typecheck 与测试。RC-03、RC-04 运行 `verify:cross-layer`；公共成员变更后运行 `generate:class-model-surface`，再执行 `verify:class-model` 并检查 diff。
- 出口：对定版候选运行一次 `pnpm run test:run`；重跑扫描脚本，对照第一节基线给出前后数值；结果写入 [AI 度量台账](ai-code-metrics.md)。
- 交付：用户要求提交时，将同一 HEAD 以快进方式推送到 origin `main`、gitlab `1031`、github `master`。
- 并发：实施前确认 Codex 未在同仓写入（当前 Codex 应用进程仍在运行）。

## 六、实施日志

### RC-01 死代码删除（2026-12-09）
- 按清单删除 69 个无消费者导出，另级联删除 9 项：`getBuiltinActionLabelByName`、`readStringProperty`、`inferSkillType`、`buildImplicitSkillDescription`、`createSkippedAiDeliveryResult`、重复的 `PAGE_DESIGN_EDITOR_SOURCE`、`collectModuleApiKinds`、`onServerEnvelopeEvent` 及其从未写入的订阅表，以及 `ai-turn-bridge` 中只写不读的诊断缓冲（7 处写入）。整文件删除 7 个。
- 4 个日志器死导出（`appLogger`、`clearGlobalTransports`、`getGlobalTransportCount`、`clearLogTransports`）移入 RC-02。
- 复扫结果：除上述 4 个外，完全无人使用的导出为 0。
- 验证：`pnpm run verify` 0；spark-ai 310、spark-component 239、spark-utils 48 项包测试通过（代理改动阶段另覆盖 spark-data 1696、spark-project-model 342、spark-app 83、spark-json-document 25 项）；宿主定向测试 11 个文件、208 项通过；`generate:class-model-surface` 后 `verify:class-model` 52 项通过，已还原 3 个只含顺序或时间戳变化的 shard。
- 交付：提交 `b225bb406`，三个远端回读一致。全量 848 个文件、14,578 项通过。

### RC-02 日志器合成一条链（2026-12-09）
- spark-utils 拥有唯一的全局传输器列表和诊断工具（`captureLogCaller`、`withLogCaller`、`normalizeLogMeta`、`readLogStack`、`dispatchLogTransports`，经 `/internal` 子路径供兄弟包使用）。spark-app `AppLogger` 复用这些工具，删除第二份 `_globalTransports` 及 10 个复制的诊断函数。`configureRemoteLogger` 注册到唯一列表，`main.ts` 不再双注册。删除无人使用的 `appLogger`、`addGlobalTransport`、`clearGlobalTransports`、`getGlobalTransportCount`、`clearLogTransports`。
- 行为变化：spark-utils `Logger` 的传输器同步抛错或异步拒绝，现在与 AppLogger 一致，写 `console.error`；此前同步错误被静默吞掉，异步拒绝不处理。
- 新增测试：一个全局传输器同时收到 AppLogger 与 spark-utils Logger 的输出，各一次。改前 AppLogger 不发往 spark-utils 列表，该测试会失败。
- 验证：`pnpm run verify` 0（随测试行号变化重新生成 `appworks-consumer-ledger.json`）；spark-app 84、spark-utils 48 项通过；`verify:class-model` 52 项通过。全量 848 个文件中 846 个通过，2 个 data-space 设计集成用例超时（预算 10 s 和 15 s）；单独重跑 2 个文件、83 项全部通过，与本令改动无关。
- 交付：提交 `82c8ae4e4`，三个远端回读一致。

### RC-03 SPARK Data 完整读取原语与迁移（2026-12-09）
- 原语：`DataView.isCompleteResult(expectedCount?)`（实现于 `QueryReadResultDelegate`）和独立函数 `withQueryView(source, name, use)`（`data-view/data-view-query-scope.ts`，经 spark-data 包入口导出）。`data-view.ts` 受 `verify:file-size` 约束只能缩小：方法写成单行委托，合并来自同一模块的重复导入，删除两处连续空行，净减 1 行，基线收紧为 2891。
- 迁移：分 5 批共改 78 个文件。生产代码中的 `countReported` 从 129 处降到 44 处，`isCompleteResult` 用到 87 处，`withQueryView` 用到 16 处，`createQueryView` 从 72 处降到 56 处。
  - 只改写语义等价或更严格的判定：原条件缺少“无下一页”一项的，改写后补上了这项检查，因而更严格。
  - 以下情形未改，留在原处：宽松写法（`countReported === false`，或允许总数未报告）、wire 查询结果、`validateQueryResult` 的回调参数、只读快照、视图长期持有、随机后缀格式不同。
- 测试替身：3 个测试里的 DataView 替身（`application-switch`、`app-list-dataview`、`enterprise-landing`）补上与 DataView 同义的 `isCompleteResult`。`application-manager-model.ts` 已有 8 个 spark-data 命名导入，达到 `verify:ai-codegen` 的上限，因此该处地址回读保留原生命周期写法，只改写完整性判定。
- 新增测试：`complete-result.test.ts` 共 11 项，覆盖完整性判定的 7 种结果状态、查询视图在成功和失败后都被释放，以及无效名称被拒绝。
- 验证：`pnpm run verify` 0；spark-data 1707、spark-project-model 343 项包测试通过；`verify:class-model` 52 项通过（已还原 4 个源码未变、只有时间戳或顺序变化的 shard）。全量 849 个文件中 848 个通过，失败的 1 项是一个用例用 spy 改写 `countReported` getter 来模拟“未读全”，而原语从读取委托取值，spy 不起作用。该用例改为 stub 页面实际调用的 `isCompleteResult` 后，所在文件 32 项通过。
- 交付：提交 `129a32aba`，三个远端回读一致。

#### RC-03 接管复验：完整性须属于当次查询（2026-12-09）

- 来源及范围：由 Windows 主仓接替已停止的 VS Code 会话，接续 RC-03 已转交的三个反例，预算一批。基线 `6553ea0ff`，暂存 0，已有 `AGENTS.md` 与唯一实施台账的未暂存改动。改前 `pnpm run typecheck` 退出 0。
- 入口及方案：默认项目、应用目录、正式记录回读等消费者使用 `DataView.isCompleteResult`。分页元信息可保留供展示，完整性应与 `captureReadResult` 按同一已加载视图和刷新身份判断。改动限读取委托、公共声明说明、现有查询回归及正式生成物。方法签名和数量规则保持原合同。
- 退出：改前分别复现查询输入切换、同输入刷新中、刷新失败复用旧空结果。改后新读取恢复正常，包级回归、跨层及消费者验证、正式生成物、工程门禁及一次定版全量留下退出码与日志。
- 本地证据：改前 `complete-result.test.ts` 11 项通过、3 项反例失败，三次均将旧空结果误判为完整。改后包级 70 套、1,710 项和包类型检查退出 0。跨层 `verify:cross-layer` 两端分别 14/14、32/32。默认项目、应用切换、应用列表、应用管理和维度原入口 5 套、191 项通过。工程门禁首轮发现一处可选链规则，修正后完整性与原查询证明的回归共 29/29。正式 ClassModel 已重新生成，核对 manifest 和两份声明分片，生成范围收敛到本批。
- 定版工程门禁：`pnpm run verify` 退出 0。根类型检查、ESLint、全部规则均完成，含文件长度门禁、正式 ClassModel 52 项，以及保存日志跨层 2＋15 项。页面薄层门禁有现存待审诊断，退出 0。[工程门禁](../artifacts/appworks-implementation-takeover/rc-03-followup-verify.log)
- 定版全量：`pnpm run test:run` 运行一次，退出 0，849 套、14,583 项全部通过，耗时 703.52 秒。本批达到本地出口。[改前反例](../artifacts/appworks-implementation-takeover/rc-03-followup-red.log) · [跨层](../artifacts/appworks-implementation-takeover/rc-03-followup-cross-layer.log) · [相邻入口](../artifacts/appworks-implementation-takeover/rc-03-followup-consumers.log) · [定版全量](../artifacts/appworks-implementation-takeover/rc-03-followup-full.log)
- 候选与交付状态：三处 `git ls-remote` 分别核 `origin/main`、`gitlab/1031`、`github/master`，均返回 `6553ea0ffc5b836375c05f96347f6c96952a22e2`。此处为接手基线。本批走本地验收，实服请求、暂存、提交与推送为零。

### RC-04 PageRuntime 调用过期守卫（2026-12-09）
- 原语：spark-project-model 新增 `capturePageRuntimeCall(runtime, signal?)`（`page/runtime-call.ts`，经包入口导出）。它在调用开始时捕获代次，返回的守卫在实例被释放、未加载、已重载或调用被中止时返回 false。新增测试覆盖中止、重载和释放。
- 迁移：smart-bid 共 18 个文件、20 处改用该守卫，`src` 中不再有手写的 `runtime.generation` 比较。
  - 有 2 个宿主还把 `generation` 用作缓存键，这个变量保留，过期判定仍改用守卫。
  - 有 2 个文件原本就有名为 `current` 的变量，守卫变量改名为 `currentCall`，避免同名冲突或遮蔽。
  - spark-app `page-runtime-pool.ts` 加载期间不检查 `isLoaded`，语义不同，保持不变。
- 验证：`pnpm run verify` 0；smart-bid 相关 141 个文件、1019 项通过；`verify:class-model` 52 项通过；全量 849 个文件、14,591 项全部通过。
- 交付：提交 `8ca2e8161`，三个远端回读一致。

### RC-05 同体重复合并（2026-12-09）
- 扫描到 80 个函数体逐字相同的簇（已去掉空白和注释），合并 49 个，约删除 141 份副本，涉及 116 个文件。
  - 可复用 spark-utils 现有原语的直接复用：只接受对象的 `isRecord`，以及 `toErrorMessage`（与 `cause instanceof Error ? cause.message : String(cause)` 等价，字符串原样返回）。
  - 同一包内的副本，归入最近公共目录已有的共享模块；没有合适模块的，新建 22 个 `*-shared.ts` 小模块。
  - 两组语义相同的跨簇函数一并合并：文本 trim 的两种写法；`throw Error()` 与 `throw new Error()`。
- 跳过 31 个簇：事件处理函数或依赖组件局部状态、签名类型不一致、各自是导出 API、只有跨包成员、受分层约束，或位于 `script.js`。被 Node 侧 vite 插件导入的模块保持零依赖。
- 结果：逐字相同簇从 80 个降到 36 个，其中多余副本从 157 处降到 50 处；生产代码中的本地 `isRecord` 类守卫从 27 份降到 10 份，剩下的允许数组或返回类型不同。
- 验证：`pnpm run verify` 0（随测试行号变化重新生成 `appworks-consumer-ledger.json`）；json-document 25、data 1707、app 84、component 239、ai 310 项包测试通过；宿主定向 123 个文件、3662 项通过；`verify:class-model` 52 项通过。全量 849 个文件中 848 个通过，`api-pages.providers-and-receipts` 在挂载阶段 `waitFor` 超时（该轮总耗时 992 s，高于平常约 825 s）；单独重跑该文件 18 项全部通过。
- 交付：提交 `e640f13ff`，三个远端回读一致。

### RC-06 导航入口可用性判定单点化（2026-12-09）
- `blueprint-navigation-authorization.ts` 新增两个判定：
  - `isBlueprintEntryPublished(record)`：已在菜单发布且不在维护中。
  - `findAvailableBlueprintEntryGrant(record, items, nodeId)`：在此基础上，再要求本次授权菜单含有该节点。
- 配置页入口回执与打开期间复核，原先各写一遍“已发布 ∧ 有授权 ∧ 非维护”，现在都改用后者；复核仍按调用中的 `nodeId` 查授权，判定顺序和原因码不变。原生 Plan 核验改用前者。
- 菜单装配把维护态节点显示为禁用、不剔除，语义不同，保持不变。
- 验证：typecheck、目标 ESLint 和 `pnpm run verify` 均为 0；导航与授权 9 个文件 375 项、回执与 Plan 8 个文件 357 项通过；`verify:class-model` 52 项通过。
- 全量 849 个文件中 848 个通过。`api-pages.providers-and-receipts` 连续两轮全量在挂载阶段 `waitFor` 超时（RC-05 与本令），两轮总耗时 962–992 s，高于此前约 825 s，期间本机另有一个外部交易程序持续占用 CPU。该目录 4 个文件单独连跑 3 次均为 120 项全部通过，判定为受负载影响，与改动无关。
- 交付：提交 `569f7dd95`，三个远端回读一致。

### RC-08 notes 收敛（2026-12-09，只读核对后结论：本轮不删除）
- 逐份对照了 25 份计划（另有两份在执行中，不在核对范围）。
  - 1 份局部完成：`plan-flow-monitor-creator-query`，本地工作和实服只读验收都已完成。
  - 2 份疑似已被取代：`plan-appworks-implementation-takeover`、`plan-data-space-save-follow-up-receipt`。
  - 其余 15 份仍等外部合同或实服样本，4 份尚有本地工作，3 份证据不足以判定。
- 不删除的原因：
  - 上述 3 份都还被唯一台账、归档台账或 AI 度量台账按文件名或章节锚点引用。例如台账第 334 行引用 `plan-appworks-implementation-takeover.md#f-维度目录接续批次`。
  - 度量台账中链向 `plan-flow-monitor-creator-query` 的 30 天存活回填要到 2027-01-05 才到期。
  - 现在删除或移动会断开证据链。
- 不拆分的原因：`plan-responsibility-based-directory-layout.md`（494 KB）约 61% 是分批执行记录，但台账按章节锚点引用其中的批次。`notes/archive` 的 12 份历史台账也都有引用。
- 后续：2027-01-06 存活回填完成后，删除流程监控计划，并把台账和归档中的链接改指向台账条目；疑似已被取代的两份，待台账引用改指向后再删除。计划状态行由各计划的负责方更新，本轮不代改。
- 2026-12-10：上述两份的现行证据已迁入唯一台账。原文所列文件名及行号记录的是 12 月 9 日盘点。[维度目录](data-space-retirement-ledger.md#n7-dimension-directory-readback) · [保存回执](data-space-retirement-ledger.md#n7-plan-follow-up-receipt)

### RC-07 源码文本测试收敛（2026-12-09）
- 27 个测试文件读取生产源码并断言代码文本。其中约 20 个用例重复同一条规则：宿主页面经 `NativePageRuntimeSession` 创建运行实例，不直接 `new PageRuntime`。
- 新门禁：`verify:arch`（`tools/verify-architecture.mjs`）新增对 `src` 的规则：只能经 `NativePageRuntimeSession` 或登记的宿主 owner 创建页面运行实例。登记的 owner 有两个：`host-local-runtime.ts`，以及 `use-page-design.ts` 中的离线校验实例。`verify-architecture-feature-import-paths.test.ts` 新增 3 项夹具（违规 `.vue`、违规 `ProjectModel.PageRuntime`、允许的会话与 owner）。
- 删除：23 个文件中被新规则取代或只断言实现形态的 78 条语句，分三类：
  - 含 `new NativePageRuntimeSession`；
  - 不含 `new PageRuntime`；
  - 含 `*.isCurrent(*)`。
  
  其中 13 个用例因此不剩断言，一并删除，另清理不再使用的导入。各页面运行实例的行为仍由同文件挂载用例覆盖。
- 保留（门禁不覆盖、改写成本过高）：
  - 页面声明的场景输入与延后场景（`deferredScenarioIds`、`scenarioInputs`、`targetId`、`pageId`）；
  - 配置页复用父运行实例、不另开会话；
  - 前端无角色（`roles`、`SUPER_ADMIN`）；
  - 设计页不直接使用 `lowcodeApi`；
  - 字典资源不硬编码字段；
  - 设计页不重建已移除的页面快照；
  - 不迁移的 `AppList.vue` 的结构断言；
  - 流程模型的跨页契约。
- fake transport：3 份显式夹具各带领域语义（接口、字典、人员主数据），合并收益低，本令不合并。
- 验证：受影响 24 个测试文件分两批运行，共 837 项通过；typecheck、ESLint、`pnpm run verify`（含新规则）均为 0。
- 全量：849 个文件中 848 个通过。`data-space-design-page.entry-source-binding` 是 10 秒预算的集成用例，与 RC-02 那轮一样在负载下超时；本令未改动该用例及其覆盖的生产代码，单独重跑结果见提交说明。
  单独重跑该文件 43 项全部通过。
