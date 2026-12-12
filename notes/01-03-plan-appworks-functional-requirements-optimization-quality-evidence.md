状态：draft

# 既有取证 01-03 · 质量要求与证据

既有专项执行和取证资料。现行承接工作包为 [W-19](../docs/architecture/appworks-project-planning/plan-tree/07-capabilities/07-03-operations-recovery.md#w-19)、[W-21](../docs/architecture/appworks-project-planning/plan-tree/08-regression/08-01-plan-verification.md#w-21)。

依据原工作包职责、当前源码与正式证据推进，对应工作包、用例和前置以父计划为索引。 [专题取证说明](01-plan-appworks-functional-requirements-optimization-runtime-contract.md) · [既有任务及取证索引](../docs/architecture/appworks-project-planning/legacy-acceptance-crosswalk.md) · [需求说明书](../docs/architecture/appworks-functional-requirements.md)

## 三、质量要求与证据输出

- NFR-01、NFR-04、NFR-05 按 AT-01 至 AT-19 的适用入口与下游验收。证据串起操作者、执行域、正式入口、当前查询、原对象键、派发数、回执、按键回读、独立重开和实际下游。只读链记录原查询、完整范围及实际消费，写入链另核实际派发与回执。所有例证脱敏。
- NFR-02 由业务负责人交代表性数据量、并发范围和可接受的响应及恢复目标，发布方确认测量环境与在服构建。验收负责人在该版本开测前确认测量起止、通过门槛并登记。材料缺失时保留性能验收待定，已验证的完整性或隔离行为按实际范围记录。
- E1 记录源码、工程门禁与夹具覆盖的范围，E2 记录同一在服版本下的授权只读结果，E3 记录正式写入与原键回读，E4 记录已验业务端到端消费。从 [AT 分项所需证据](../docs/architecture/appworks-functional-requirements.md#71-关键用例) 取验收目标，在台账按分项记录实际取得的证明。纯读取、零派发、未知、部分结果及写入后的下游消费按适用目标分别登记。跨专题结论与服务恢复接回台账。 [A–F 恢复条件](data-space-retirement-ledger.md#appworks-formal-acceptance-resume)

## NFR-01 同源代理与传输隔离

用实际 Vite 配置在 `command: 'serve'` 与 `mode: 'development'` 下复验开发代理。按该模式的有效环境值构造缺值、空白及合法目标三组，核环境文件与进程变量的实际取值，避免已有值覆盖反例。前两组须拒绝加载，合法组核 `/api` 代理目标与声明值一致。仅加载配置，无需启动服务。生产构建按自身用途另记。 [开发代理检查](../vite.config.ts#L73) · [开发 `/api` 配置](../vite.config.ts#L110)

正式验收由部署方给实际构建、同源代理映射及适用环境，从获准原入口核同一在服部署的实际 `/api` 请求、原 DataView 和正式 owner。对照应用和无应用目录的执行域、请求及返回归属。证据只记录脱敏身份、作用域、原请求键与必要字段，验日志没有登录凭据、原查询凭据或服务端密钥。 [AT-01](../docs/architecture/appworks-functional-requirements.md#71-关键用例)

## NFR-03 正式 wire 与兼容复验

E1 先用 `pnpm run verify:ajax-result-parity` 与 `pnpm run verify:wire-query-parity` 核正式外壳大小写及排序、过滤、聚合字面量。二者分别证明声明和枚举合同。 [AjaxResult 声明门禁](../tools/verify-ajax-result-parity.mjs) · [查询 wire 门禁](../tools/verify-wire-query-parity.mjs)

按在服部署和资源确定原调用、正式 owner、执行域及权威合同。对 `AjaxResult<unknown>` 取得实际 `Result` 的字段大小写、错误字段和原键回读凭据；文件、流与认证各按自己的 wire 合同。用获准现行与留存版本对照正常输入、字段变化和损坏内容，核实际消费者、公开入口及适用 ClassModel。适用分组视图对照 `Group` 与 `group` 时，把实际服务请求、结果和消费权限与摘要核对分别登记。 [服务合同](../backend-api-contracts/README.md) · [留存调用对照](05-02-plan-appworks-functional-requirements-optimization-runtime-and-publication.md#留存发布与原生伴随页的来源证据)

## NFR-02 性能与恢复的取证口径

以实际在服版本、正式会话和可用业务样本确定测量对象。先记录项目／场景／命名视图、正式读写范围、样本行数、分页深度、适用并发及部署环境。冷开、重开和同一实例内的显式刷新分别记录。按同一操作分别计业务动作、DataView 调用、结果缓存命中或在途合并、实际传输派发，并核该次结果确由当前人和该视图接纳。区分同页缓存、跨实例缓存与在途复用，首次新实例的装配不能证明实际首次派发。用例中的延时、构建时间和 Vitest 总耗时用于本地工程复验。

| 测量对象 | 起止与同次证据 | 正确性前提 |
| --- | --- | --- |
| 冷开与首笔读取 | 从进入正式入口记导航，再分别量发布证明、目标装配、首个适用业务分区接纳及全部适用分区结算。等待用户触发的查询另以实际触发为起点。 | 原节点、实际版本、主附场景和当前人范围一致。纯导航按同页零业务查询取证，获准下游按自己的入口测量。某分区就绪、拒绝或迟到只计该分区。 [独立分区夹具](../tests/runtime/application/mp-open/independent-feature-reads.test.ts#L124) · [入口和首笔读取](02-01-plan-appworks-functional-requirements-optimization-enterprise-entry.md#3-a-的菜单首页直链对账) |
| 多页、统计及级联刷新 | 从原筛选、显式父选择或翻页动作到对应结果可用。记录同次正式筛选、分组、可见字段、已读页、总数依据和子结果是否随最新输入。 | 数据和分页完整性成立，迟到结果继续按原有效上下文判定。缺总数、快照不连续或权限变化按相应事实单列。 |
| 保存确认与恢复 | 从用户操作到准入及实际派发，分别记前置检查与等待。再量原派发到正式回执，以及确认到按原键有效回读并恢复适用操作。 | 按原次记实际派发和读取次数。未发、明确失败、原次未知、回读延期或失效、已恢复分别结束于各自观察阶段。延期只登记，已确认但未恢复的分项继续保护。 [刷新状态](../packages/spark-data/src/strategies/request/query-refresh-delegate.ts#L120) · [回执和回读夹具](../packages/spark-data/src/tests/crud/validation/query-save-receipt-identity.test.ts#L246) |

评审在同一批样本的测量前确认可接受响应和恢复目标、统计口径及通过条件。样本范围或在服版本不同，按各自记录解读。记录总试次、有效完成、失败、超时、失效和未知及各自的观察窗口。若另统计已完成样本耗时，同时提供其原始分母，避免漏掉未完成试次。用同一客户端时钟计业务历时，服务阶段可按同一请求关联单列。各项不完整样本及未达门槛项按实际阶段登记。 [NFR-02 和性能待决项](../docs/architecture/appworks-functional-requirements.md#8-需评审确认的事项)

## NFR-04 实例保留、释放与独立重开

以原应用和身份、完整原调用地址、页签及 `PageRuntime.instanceId` 定位本次验证。页面标签离开前台、页池移除、Vue 卸载和运行数据释放分别观察。关闭因导航拒绝时保留原实例和草稿。同域多标签切换仍按各自的原身份消费。已确认写入的原回执继续有效，页面释放和正式结果恢复各按自己的证据签收。 [原生与壳层验证](01-01-plan-appworks-functional-requirements-optimization-invocation-and-permissions.md#五原运行实例的离开切回与独立重开) · [同工具的独立装配](05-02-plan-appworks-functional-requirements-optimization-runtime-and-publication.md#二从工作内容到正式运行)

| 关页情形 | 隔离实测 | 验收及接续 |
| --- | --- | --- |
| 导航拒绝、允许及批量关页途中变脏 | 真实 App 打开三个独立调用，通过原页签菜单触发「关闭其他」。导航被拒时三个实例均保留，零卸载。目标导航成功且两个待关闭标签持续干净时，两者各卸载一次，保留目标。后一个标签在导航等待中变脏时，目标导航已成功，前一个已卸载，后一个原实例和标签仍在。回到后一个仍是原实例，重开前一个得到新实例。当前关闭先检查候选，导航等待结束后才逐个释放。 [页签关闭](../packages/spark-app/src/navigation/useTabPages.ts#L137) | 逐原实例记录最终路由、已释放与尚在处理的对象，并反馈实际关闭范围。覆盖导航等待中产生草稿或原操作转待核，以及重试只处理仍存在的目标。按实际结果记录保留的实例。已释放的实例不得被迟到反馈恢复。 |
| 流程目录写入已确认但读回待办 | 挂载真实流程目录，原 `FM-1` 只写一次，精确读回失败后出现「重读原流程模型」。清除独立对照草稿后的页池仍允许关闭，原 DataView 无待派发草稿或未知提交。实际卸载后 DataView 已销毁。独立装配读到原键的新值，重读入口消失，零新增写入。对照留在原页按键重读，按钮消失且原写入数仍为一。流程目录的读回待办进入页面保留条件，壳层脏状态读取当前运行实例的 DataView 状态。 [流程目录保留条件](../src/views/features/workflow/flow-model/ui/flow-model-list-page.vue#L78) · [壳层脏态来源](../src/views/features/shared/runtime/use-feature-page-runtime.ts#L108) | 原保存确认、原记录读回、目录刷新分别登记。主动关闭及切换保护须覆盖原页尚未完成的领域读回。按原回执从原入口只读接续。强制撤权或换人后另核当前人的原目标访问范围。新开只能签该次读取，原查询、原回执及是否能跨会话恢复按各自正式依据对账。 |
| 正式释放与迟到结果 | 现有原生及系统壳夹具分别证明原实例销毁或卸载和独立重开。保留态及正式撤权各有独立对照。 | 在实际入口按原实例检查释放后的订阅和回调。用一个旧结果迟到与同地址新实例同时存在的样本，核旧结果不覆盖新实例及其 DataView，已获准的新实例从当前人的正式视图读取。回执待核时只追原次，禁止因旧页卸载或同键同值而重发。 |

[真实壳层对照](../tests/runtime/page/runtime/system-page-identity-tabs.test.ts#L416) · [流程目录挂载](../tests/runtime/page/structured-config/workflow/flow-design/flow-design-directory-mount.test.ts#L138) · [流程目录接续](03-04-plan-appworks-functional-requirements-optimization-approval.md#5-设计分项回执回读与实际办理采用)

## NFR-05 原请求与日志证据

先记录获准原调用的主体、执行域、正式入口、实例及本次查询或操作键。按时间分别记录捕获原目标、实际派发、原响应或回执和独立读取。把能够定位的首个失败检查点交给对应责任方。缺正式关联时保留实际观察及待核范围。 [运维原身份及读取](03-05-plan-appworks-functional-requirements-optimization-operations.md#恢复原登记和日志独立读取复验)

| 分项 | 当前隔离证据 | 正式验收 |
| --- | --- | --- |
| 原调用与观察页面 | 两个同路由请求先后进入隔离传输。拦截器实际派发的路径和方法与原配置不同。A 页的旧请求在切到 B 后才返回失败，两条出站日志都标为 B，且记录的 URL 和方法均为原配置。各自服务夹具的请求键出现在响应预览文本中，日志没有结构化 `requestId` 或 `traceId`。 | 分开核发起时的执行域、原实例、实际派发目标与观察页面。对照同相对路径的不同应用、并发同路请求和旧响应迟到。只凭页面标签、时间、同名或同内容无法认定原请求。用服务提供的关联从正式 `requestId` 追相应 `traceId` 及获准链路范围。同一链路包含多笔请求时按原请求键逐项对账。 |
| 派发、错误来源及脱敏 | 传输前拒绝和实际传输失败都可形成通用失败日志。实际传输次数各为 0 和 1，实际执行次数和原传输回调区分这两种路径，通用日志未单列派发状态。低代码宿主在隔离传输失败后重抛，未进入同一通用失败日志。通用失败的响应预览只做序列化及限长，探针确认合成字段标记仍在发送预览里。 | 从实际传输边界取派发证据，按业务 owner 分开观察通用 HTTP、宿主及 DataView 的错误输出。验证控制台、上报和取证记录不含凭据及未经许可的原始字段，路径、错误消息和响应预览各按允许范围投影。将线上日志是否启用、具体服务环境和实际用户授权分别记录。 |
| 上报与获准读取 | 实际批量传输在隔离发送失败后已清队列，后续刷新没有再次发送失败批次。仅捕获了客户端的发送尝试。现行远程采集按部署配置启用，未验证收集端。 | 由发布与日志服务方确认获准原入口、正式收录和按键读取。区分没有派发、派发尝试、接收未证、已收录但无权与获准直接查证。日志可辅助检查失败位置，原业务写入和终态仍以原回执或权威裁决为据。 |

[HTTP 诊断记录](../packages/spark-utils/src/http/HttpClientBase.ts#L199) · [低代码宿主错误处理](../src/platform-adapters/lowcode-http.ts#L67) · [日志出站](../packages/spark-app/src/logger/index.ts#L151) · [报送边界](../packages/spark-utils/src/http/beacon.ts#L13) · [正式日志分项](../docs/architecture/appworks-functional-requirements.md#at-16-恢复与日志分项)
