# 03-04-05-02 装配模型和命名视图

[03-04-05 数据空间包](03-04-05-data-space.md) · [合同与依赖](03-04-05-data-space.md#责任与前置) · [节点标准](../../docs/architecture/appworks-project-planning/README.md#节点格式)

[工作内容](#工作内容) · [现状与建设计划](#现状与建设计划) · [验收标准](#验收标准)

## 目标与边界

按本次调用装配数据集、模型执行合同、视图及其查询和编辑状态。页面取得带本次许可的视图和可核原次的分项结果。无场景的静态任务不触发数据请求。

## 责任与前置

**数据空间负责人** 牵头。已确认的绑定、资源及操作策略。先按上级合同核对依赖和适用版本。

## 工作内容

| 编号 | 功能 | 输入 | 办理 | 输出与接收方 | 失败判定 |
| --- | --- | --- | --- | --- | --- |
| 03-04-05-02-01 <a id="03-04-05-02-01"></a> | 解析生效绑定 | 当前企业、应用、逻辑场景和正式引用 | 逐资源核数据宿主、范围及适用版本 | 本次 DataSet 取得确定的正式资源 | 把创建宿主当默认数据宿主 |
| 03-04-05-02-02 <a id="03-04-05-02-02"></a> | 装配模型合同 | 模型、字段、资源、接口和 CRUD 约束 | 在 DataTable 解析模型级规则，按视图装配执行能力 | 同表多个 DataView 共享模型约束 | 视图或页面另设接口与保存 |
| 03-04-05-02-03 <a id="03-04-05-02-03"></a> | 查询和级联 | 命名视图、原生筛选值和查询代次 | 分别管理选择、查询、级联及获准汇总 | 本次组件取得有效结果与字段动作能力 | 旧响应冲掉新输入或分页冒充总量 |
| 03-04-05-02-04 <a id="03-04-05-02-04"></a> | 编辑与条件提交 | 原行键、变化字段及本人许可 | 逐目标重核范围，只发已捕获变化 | 正式执行方获得原目标和实际改项 | 未加载记录被推定删除 |
| 03-04-05-02-05 <a id="03-04-05-02-05"></a> | 分项核验和释放 | 原请求及各目标回执 | 逐来源核结果，独立按键回读并释放显示 | 接收人能核原业务对象和已生效改项 | 释放后重发未知请求 |

## 交付与接收

实现分工见[当前实现与差距](../../docs/architecture/code-map/README.md#project-p03)。先由本项目验证多模型执行和双企业同键，再由[04-02 页面输入与视图绑定](04-02-bindings.md)接收。核对实际调用的版本、输入、结果及下游使用。

### 现状与建设计划

[独立接入包](00-appworks-plan.md#package-spark-data-sdk)以同一原生内核验证目录执行域和旧实例释放。

共同交付还涉及[spark-report](00-appworks-plan.md#package-spark-report)。直接参与的包有[spark-data](00-appworks-plan.md#package-spark-data)。先核资源绑定和缺权限载荷的正式含义。以同一应用双企业、同键不同源为放行条件，再让各专题接入。 [判断口径](00-appworks-plan.md#从现有包查建设计划)

| 交付项 | 已有功能与源码 | 优先动作 | 缺口或未证条件 | 建设与接收 |
| --- | --- | --- | --- | --- |
| [03-04-05-02-01](#03-04-05-02-01) 解析生效绑定 | 装配器核逻辑场景、来源空间、正式模型及字段。发布版本核来源库、对象和绑定摘要。主项目固定完整执行域，同应用切租户、访问租户或文件目录时拒绝迟回和旧实例。[assembler.ts 344](../../src/platform-adapters/data-space/assembler.ts#L344)、[runtime.ts 168](../../src/platform-adapters/data-space/runtime.ts#L168)、[runtime.ts 435](../../src/platform-adapters/data-space/runtime.ts#L435) | 验证复用 | 本地已验同页同键分域重开、换库换模型、字段许可及旧版拒绝。生产数据方另核两家获准企业的实际归属、版本和可读范围。请求头本身不授予数据权。 | 取得逐企业、应用及资源的生效查询，核同键异源和来源切换<br>验证用例　[lowcode-runtime-scenario-loader.test.ts 275](../../tests/runtime/data-space/lowcode-runtime-scenario-loader.test.ts#L275)、[lowcode-runtime-scenario-loader.test.ts 994](../../tests/runtime/data-space/lowcode-runtime-scenario-loader.test.ts#L994)、[lowcode-page-publication.test.ts 1357](../../tests/runtime/page-delivery/publication/lowcode-page-publication.test.ts#L1357) |
| [03-04-05-02-02](#03-04-05-02-02) 装配模型合同 | 表接收 CRUD 配置，宿主为场景装配执行方。选中指定目录的原表后，按消费清单投影字段，显式确认前复核来源、字段身份与已登记模型。[data-table.ts 663](../../packages/spark-data/src/data-table.ts#L663)、[assembler.ts 376](../../src/platform-adapters/data-space/assembler.ts#L376)、[formal-model.ts 70](../../packages/spark-data/src/query/formal-owner/model/formal-model.ts#L70)、[read-model-projection.ts 27](../../src/platform-adapters/data-space/model-source/model/read-model-projection.ts#L27)、[design-session-model-workspace.ts 145](../../src/platform-adapters/data-space/view-design/session/design-session-model-workspace.ts#L145)、[model-create-session.ts 301](../../src/platform-adapters/data-space/model-source/model/model-create-session.ts#L301)、[DataSpaceModelSource.vue 266](../../src/views/features/data-platform/data-set-management/design/model/source/DataSpaceModelSource.vue#L266) | 验证复用 | 须核同表多视图是否共用模型合同又隔离编辑 | 禁用可选来源目录，用已有正式绑定分别打开两个命名视图<br>验证用例　[data-space-model-create.test.ts 58](../../tests/runtime/page/design/native/model/data-space-model-create.test.ts#L58) |
| [03-04-05-02-03](#03-04-05-02-03) 查询和级联 | 有级联监听，刷新后可自动建立当前行。自动指针与显式选择分开，current/selected 动作只接受显式选择。[cascade-delegate.ts 98](../../packages/spark-data/src/strategies/cascade/cascade-delegate.ts#L98)、[data-view.ts 600](../../packages/spark-data/src/data-view/data-view.ts#L600)、[selection-delegate.ts 126](../../packages/spark-data/src/strategies/selection/selection-delegate.ts#L126)、[data-view.ts 602](../../packages/spark-data/src/data-view/data-view.ts#L602) | 验证复用 | 实服聚合范围及分派写入仍待独立核验 | 分开验证显式选择、迟到查询和跨页汇总，无选择时禁止误派发 |
| [03-04-05-02-04](#03-04-05-02-04) 编辑与条件提交 | 有视图保存、查询权限上下文及保存校验。[data-view.ts 2280](../../packages/spark-data/src/data-view/data-view.ts#L2280)、[query-context.ts 162](../../packages/spark-data/src/query/formal-owner/query/query-context.ts#L162)、[query-save-validation-delegate.ts 154](../../packages/spark-data/src/strategies/query-save/query-save-validation-delegate.ts#L154) | 核定合同 | 普通实体缺权限载荷时的正式含义仍需服务方确认 | 按实际改动核行键与字段，分别模拟撤权、只改一列和缺载荷 |
| [03-04-05-02-05](#03-04-05-02-05) 分项核验和释放 | 有分项失败记录和实例释放路径。[dataset-save-journal-delegate.ts 281](../../packages/spark-data/src/strategies/dataset/dataset-save-journal-delegate.ts#L281)、[runtime-page.ts 478](../../packages/spark-project-model/src/page/runtime-page.ts#L478) | 验证复用 | 释放后的已发结果须保留原来源和原次 | 确认后切换企业，原方按原请求查终态，新界面不接受旧响应 |

2026-12-28 [第 1325 批](../data-space-retirement-ledger.md#appworks-model-1325)（03-04-05-02-02，本地合并验收通过）。工作包 04、10、12 在指定目录共用回读字段。按本人原查询确认新增，五类表在本地改名保存后由独立实例重开。字段换键、同源重名和撤权不提交。实服未写。

2026-12-23 [第 1301 批](../data-space-retirement-ledger.md#appworks-formal-source-1301)（03-04-05-02-01，本地已验）。核正式模型、物理登记和主键的可读性、同源性与复查消费。

2026-12-25 公共包连续落地（本地已验）。[点击已自动首选的首行](../../packages/spark-data/src/tests/data-view/data-view-selection-origin.test.ts#L41)后发出 `currentRowChanged`/`selectedRowsChanged`。[父级联字段不可读](../../packages/spark-data/src/tests/cascade-event-filter.test.ts#L305)时子视图 `addRow` 拒绝 `DATA_VIEW_VALUE_READ`，不建行。[queryOwnershipDefaults](../../packages/spark-data/src/strategies/query-save/query-save-validation-delegate.ts#L218) 不再吞掉级联读取失败。根测试 `pnpm run test:run` 954 文件 21,054 项通过。未提交。

2026-12-25 公共包连续落地（本地已验）。[无主键摄取回滚](../../packages/spark-data/src/tests/query/data-view-result-ingestion-characterization.test.ts#L179)后仍恢复原显式选择。反例先写后跑，现状已恢复，未改生产路径。spark-data 80 文件 1,991 项通过。根测试 `--maxWorkers=3` 953 文件 21,031 项通过。未提交。

2026-12-25 公共包连续落地（本地已验）。[摄取失败回滚](../../packages/spark-data/src/tests/query/data-view-result-ingestion-characterization.test.ts#L141)后恢复显式选择与 `value`。[无主键行替换](../../packages/spark-data/src/tests/query/data-view-result-ingestion-characterization.test.ts#L161)后裁剪失效的无主键选择引用。spark-data 80 文件 1,990 项通过。根测试 `--maxWorkers=3` 953 文件 21,021 项通过。未提交。

2026-12-25 公共包连续落地（本地已验）。[updateFromServer 丢掉已选行](../../packages/spark-data/src/tests/data-view/data-view-selection-origin.test.ts#L105)后，[updateFromServer](../../packages/spark-data/src/strategies/crud/local-mutation-delegate.ts#L91) 裁剪失效选择，`value` 与 `selectedRows` 一致；剩余显式键保留。查询完成路径仍走 `applyAutoFirst()`。反例先失败后修正。spark-data 80 文件 1,988 项通过。根测试 `--maxWorkers=3` 953 文件 21,005 项通过。未提交。

2026-12-24 公共包连续落地（本地已验）。[重名模型诊断](../../packages/spark-data/src/tests/data-view/data-view-key.test.ts#L385)在两个表共用 `modelName: Orders` 时，[diagnoseDataViewKey](../../packages/spark-data/src/core/data-view-key.ts#L446) 与成员诊断返回 `ambiguous-table`，不再抛错；[resolveDataViewKey](../../packages/spark-data/src/core/data-view-key.ts#L293) 仍拒绝该键。反例先失败后修正。ClassModel 分片已含 `ambiguous-table`。根测试 `--maxWorkers=3` 953 文件 20,991 项通过。未提交。

2026-12-24 公共包连续落地（本地已验）。[重名模型绑定](../../packages/spark-data/src/tests/data-view/data-view-key.test.ts#L365)在两个表共用 `modelName: Orders` 时，[resolveDataViewKey](../../packages/spark-data/src/core/data-view-key.ts#L293) 拒绝 `SCENE@Orders@default`，本地表键 `OrdersA@default` 仍可解析。反例先写后跑，现状已拒绝。根测试 `--maxWorkers=3` 953 文件 20,966 项通过。未提交。

2026-12-24 公共包连续落地（本地已验）。[visitSparkNodeDataViewBindings](../../packages/spark-data/src/node-tree/spark-node-tree-visit-bindings.ts#L35) 与 [collectDataViewKeys](../../packages/spark-data/src/node-tree/spark-node-tree.ts#L494) 收成 `DataViewKey`。裸名在遍历边界失败，不进入收集结果。[applyAutoFirst](../../packages/spark-data/src/strategies/selection/selection-delegate.ts#L126) 剔除离开结果集的显式选中键，剩余原键仍为显式选择。过滤或翻页丢掉选中行后 selected 动作零派发；显式当前行撤权后 delete/patch 零派发。根测试 `--maxWorkers=3` 953 文件 20,945 项通过。未提交。

2026-12-24 公共包连续落地（本地已验）。[resolveDataViewKey](../../packages/spark-data/src/core/data-view-key.ts#L288) 只接收 `DataViewKey`。[applyAutoFirst](../../packages/spark-data/src/strategies/selection/selection-delegate.ts#L126) 在原行仍在本次结果中时保留显式当前行和选择集；查询替换后仍通知订阅方。过滤或翻页丢掉原行后回到自动指针，后续动作零派发。根测试 `--maxWorkers=3` 953 文件 20,938 项通过。未提交。

2026-12-23 公共包连续落地（本地已验）。[DataViewMemberInput.dataViewKey](../../packages/spark-data/src/core/data-view-key.ts#L95) 与 [NodeInputRule.viewKey](../../packages/spark-project-model/src/page/node-inputs.ts#L23) 收成 `DataViewKey`。自动首选仍供展示和级联；[导航](../../packages/spark-component/src/page/actions/action-executor.ts#L204)、[disabledWhenRow](../../packages/spark-component/src/page/actions/executor-helpers.ts#L691) 和工具栏按钮只认显式当前行。[data-view.ts](../../packages/spark-data/src/data-view/data-view.ts#L600) 收回文件大小基线。根测试 `--maxWorkers=3` 953 文件 20,930 项通过。未提交。

2026-12-23 公共设计契约（DataViewKey，本地已验）。[DataViewKey](../../packages/spark-data/src/core/data-view-key.ts#L67) 用模板字面量拒绝裸名称和空串。[PageRuntime.resolveView](../../packages/spark-project-model/src/page/runtime-page.ts#L433) 只接收该类型。运行时 JSON 仍经 `readDataViewKey` 收窄。根测试 951 文件 20,892 项、15 包测试通过。未提交。

2026-12-23 03-04-05-02-03（本地已验）。[applyAutoFirst](../../packages/spark-data/src/strategies/selection/selection-delegate.ts#L124) 仍可建立展示和级联指针，但 [currentRowExplicit / selectionExplicit](../../packages/spark-data/src/data-view/data-view.ts#L604) 区分自动首选与显式选择。[动作目标解析](../../packages/spark-component/src/page/actions/executor-helpers.ts#L214) 在无显式选择时拒绝 current/selected 变更。[包内来源](../../packages/spark-data/src/tests/data-view/data-view-selection-origin.test.ts#L30) 与 [动作反例](../../tests/runtime/data-view/explicit-selection-actions.test.ts#L102) 覆盖加载后零派发、点击或勾选后只改原行、再次查询回到自动指针。第 629 批迟到查询与跨页汇总用例保持通过。根测试 953 文件 20,895 项、15 包 3,690 项通过。未提交，未核实服。

2026-12-19 第 1198 批（03-04-05-02-03，本地）。[级联输入](../../packages/spark-data/src/strategies/cascade/query-cascade-inputs.ts#L164)在改写活动配置前与 GetInputParam 共用 [JSON 值校验](../../packages/spark-data/src/query/filter/data-view-filter.ts#L337)。[包内反例](../../packages/spark-data/src/tests/query-input-cascade.test.ts#L328)验证嵌套数值溢出或原生单键无穷大时，保留原参数且不发请求，修正后保留 0、false、null。[订单查询](../../tests/runtime/data-space/formal-owner/data-space-view-input.test.ts#L87)核对恢复后的筛选常量和调用参数均为数值 0。HTTP 为夹具，未核实服。

2026-12-19 第 1199 批（03-04-05-02-04，本地）。[实体预检与捕获](../../packages/spark-data/src/strategies/query-save/query-save-capture-delegate.ts#L298)和[原查询封包](../../packages/spark-data/src/query/formal-owner/query/query-context.ts#L798)在比较差异或派发前[检查非有限数](../../packages/spark-data/src/query/query-save-value.ts#L26)，避免误清空或漏报变化。[两个执行方](../../packages/spark-data/src/tests/crud/validation/query-save-validation.test.ts#L1019)遇订单嵌套 NaN 均未写，保留草稿，修正后分别提交。[工单分派](../../tests/runtime/data-space/formal-owner/data-space-source-identity.test.ts#L861)拒绝正负无穷大，新增和修改保留合法 0、false 和显式 null，修正后按原键只发一次。数组原值 `[null]` 换成 `[NaN]` 时不漏报差异，阻止同行其他列单独派发。普通实体缺权限载荷的语义仍待服务方确认。

2026-12-19 第 1200 批（03-04-05-02-05，本地）。[原查询](../../packages/spark-data/src/query/formal-owner/query/query-context.ts#L531)与[视图接纳](../../packages/spark-data/src/strategies/query-save/query-save-receipt-delegate.ts#L42)核[原生行键](../../packages/spark-data/src/query/query-save-value.ts#L40)。仅[整批同模型](../../packages/spark-data/src/query/formal-owner/request/request.ts#L167)恰有一笔更新且回执省略键字段时，沿用已有单行补丁合同。显式空键或数组键、[同视图多行缺键](../../tests/runtime/data-space/formal-owner/data-space-source-identity.test.ts#L894)与[两个视图分别缺键](../../tests/runtime/data-space/formal-owner/data-space-save-parity.test.ts#L226)均不能按位置确认。[包内更新与删除](../../packages/spark-data/src/tests/crud/validation/query-save-receipt-identity.test.ts#L719)拒绝数组键，完整乱序回执仍可按键配对。[工单释放](../../tests/runtime/data-space/formal-owner/data-space-source-identity.test.ts#L604)后，异常回执保留原批未知、零确认且只派发一次。另一企业同键未变。独立回读已见分派结果，仍需服务方按原请求证明终态。

2026-12-22 [第 1278 批](../data-space-retirement-ledger.md#appworks-dictionary-consumers-1278)（03-04-05-02-04，本地已验）。新增引用或替换旧空引用时可仅核待写的引用值。更新仍复核原查询唯一行和可读写字段，原值默认校验与删除不变。

2026-12-22 [第 1283 批](../data-space-retirement-ledger.md#appworks-delivery-1283)（本地复核）。01 保留部分接通。已固定原装配源和投影工厂。外部资源须按企业和应用返回数据宿主、范围及版本，不能沿用创建人的宿主。

2026-12-22 [第 1285 批](../data-space-retirement-ledger.md#appworks-integration-1285)（01，本地复核）。沿当前执行域按正式登记查表。通用 GetData 可用于精确回读，不从设计所有者推运行范围。
2026-12-22 [第 1284 批](../data-space-retirement-ledger.md#appworks-connections-1284)（01，本地复核，合并回归通过）。复核表级执行及装配，跨企业的生效宿主、范围与版本仍须按资源查询。

## 验收标准

2026-12-27 [第 1304 批](../data-space-retirement-ledger.md#appworks-scope-1304)（主仓 main，本地合并验收通过）。按计划文件名核原 23 项，限一个合并批。01 本地接通。逐项列明实际接收路径和未核条件。

2026-12-25 只读实服回读（03-04-05-02）。现有网关登录后，无应用目录对 `Base_AppSystemList` 做 `GetData`：不带 `X-AppId` 时总数 73、本页 5 条；同一查询带 `X-AppId` 时总数收成 1。行上均有 `lingma_sys_params`（`d/e/h/m`）和 `lingma_sys_key`。按不存在主键过滤得到总数 0。未带登录的 `GetData` 返回 Code 500。未写业务数据。

2026-12-22 [第 1282 批](../data-space-retirement-ledger.md#appworks-contracts-1282)（本地已验）。01。注入装配器的投影、命令和文件登记按次固定。数据包统一捕获待保存键和分动作回执核对，字典、编码与流程已调用。多企业同一应用逐资源生效仍须服务证明。

2026-12-21 [第 1264 批](../data-space-retirement-ledger.md#appworks-catalog-recovery-1264)（03-04-05-02-05，本地已验）。[按键核对](../../packages/spark-data/src/data-view/data-view-query-scope.ts#L37)沿原执行方与常驻范围建一次查询，读取前核原生键，结果须读全。查空只表示当前范围未见，不确认写入。[目录登记](../../src/platform-adapters/resources/database/catalog/catalog-save.ts#L70)在原筛选外独立核键，[删除](../../src/platform-adapters/resources/database/catalog/object-view-ops.ts#L68)先收原提交回执再验原键。核验时不再走普通保存。

2026-12-21 [第 1263 批](../data-space-retirement-ledger.md#appworks-package-review-1263)（03-04-05-02-03、04）。[DataView](../../packages/spark-data/src/data-view/data-view.ts#L491)在[原查询](../../packages/spark-data/src/strategies/query/read-result-delegate.ts#L203)核本次请求、父查询、刷新以及未结编辑和保存，供服务器、库和表三个入口共用。[反例](../../packages/spark-data/src/tests/query/read-scope/read-row-proof.test.ts#L12)区分可用、读全与动作获准。分页不妨碍单行操作，字段仍须可读，保存仍按原查询权限检查。

2026-12-21 [第 1250 批](../data-space-retirement-ledger.md#appworks-edit-scope-1250)（03-04-05-02-03、04，本地已验）。[DataView](../../packages/spark-data/src/data-view/data-view.ts#L495) 在整组编辑时先核[原查询](../../packages/spark-data/src/strategies/query/read-result-delegate.ts#L233)，再计入当前视图暂存的增删。[部分结果补一行草稿](../../packages/spark-data/src/tests/query/pagination/complete-result.test.ts#L400)及增删数量相抵均不能冒充正式回读。模型、视图、编号、工作流、审批和 Excel 已接入。[场景文件](../../packages/spark-project-model/src/scenario/scenario-definition-resource.ts#L315)按分页前的查询范围确认总数。缺文件、缺页或保存结果与当前页的键范围不符均不能当作完整读取。仅一个新视图草稿时[可预览且不写文件](../../tests/runtime/page/design/native/data-space-view-parameter-input.test.ts#L153)。只在工作流图投影中显式接纳纯静态数据。原键局部提交不附加整组要求，连线变化仍允许核原次回执。

2026-12-20 [第 1246 批](../data-space-retirement-ledger.md#appworks-shared-host-1246)（03-04-05-02-05，本地已验）。将报表与定义保存的原表、命名视图、动作数量比对收进数据包。逐目标比对和失败分类不依赖提交后的可变选择。按名称和动作计数核对多视图回执，单条待核还要核本实例、原视图及原生行键。跨层核对覆盖报表和数据库目录。

2026-12-20 第 1243 批（03-04-05-02-04，本地已验）。[项目工作区](../../packages/spark-project-model/src/project/project-workspace.ts#L278)在首个异步操作前，按已装配定义空间一次取得原目标与草稿检查。逐项复核工作区、作用域和原 DataSet。换稿或同值重填不派发后项，已确认项保留。[完成回调失败](../../packages/spark-project-model/src/project/project-workspace.ts#L305)时单独说明写入已确认，回执丢失只核原次。[工作台验证](../../tests/app/dev/use-dev-state-page-data-history.scene-history-and-preview.test.ts#L322)与[包内用例](../../packages/spark-project-model/src/tests/scenario/scenario-definition-save.test.ts#L47)见[本批证据](../data-space-retirement-ledger.md#appworks-scenario-save-scope-1243)。

2026-12-20 第 1244 批（03-04-05-02-04、05，本地已验）。[工作区](../../packages/spark-project-model/src/project/project-workspace.ts#L278)按目标空间及原命名视图捕获五类定义中的实际修改。数据库草稿仍受切换保护。[统一结算](../../packages/spark-project-model/src/scenario/scenario-definition-save.ts#L76)核资源、命名视图、指定行键和原批次。[混合空间用例](../../tests/runtime/data-space/metadata/chain/data-space-chain.main.test.ts#L930)核数据库零派发、丢回执零重发及新实例消费。见[本批证据](../data-space-retirement-ledger.md#appworks-definition-scope-1244)。

2026-12-20 第 1242 批（03-04-05-02-05，本地已验）。[批次](../../packages/spark-data/src/dataset/dataset-save-journal-support.ts#L105)按唯一视图分项核汇总、失败明细和非负整数。[单视图](../../packages/spark-data/src/dataset/dataset-save-journal-support.ts#L166)须回到原表及视图。保留合法空提交和部分失败。[通知前](../../packages/spark-data/src/strategies/dataset/dataset-save-execution-delegate.ts#L265)若分项矛盾，保留原派发证明，不续办或重发。记录编辑保留原操作，蓝图核预期新增与更新。见[本批证据](../data-space-retirement-ledger.md#appworks-view-receipt-1242)。

2026-12-20 第 1241 批（03-04-05-02-05，工作包 03 接收，本地已验）。[公共解析](../../packages/spark-data/src/query/formal-owner/save/save-result.ts#L70)逐动作核原提交和全部回执。保留未提交动作的空列表，拒绝额外记录、重复结果和无效分项，业务行内的同名字段不作状态。企业[申请、取消和审核](../../tests/runtime/application/enterprise-app-auth/enterprise-app-auth-receipt.test.ts#L188)对异常只核原批，未重复写入。此项限正式封包进入 DataSet 前的核验。见[合验记录](../data-space-retirement-ledger.md#appworks-save-actions-1241)。

2026-12-19 第 1225 批（03-04-05-02-04、05）。[字段成员](../../packages/spark-data/src/tests/data-view/data-view-field-member.test.ts#L88)沿用公共文档入口。其他成员在嵌套对象中重名时，读取和合并均拒绝，原文及编辑状态不变，回读不会与仅保留后一项的文本相等。 [验收记录](../data-space-retirement-ledger.md#appworks-keys-1225)

2026-12-19 第 1224 批（03-04-05-02-04、05，工作包 01、03 接收，本地通过）。第 1139 批整字段核验和第 1222 批文档校验之间，字段成员仍可在写入前把溢出数改成 null，又把两者判为相等。[合并](../../packages/spark-data/src/core/data-field-member.ts#L94)与[回读比较](../../packages/spark-data/src/core/data-field-member.ts#L84)现在直接复用结构化数据包，非法源或成员不改原草稿。按路径只读原生值，保留树原有排序判断。[包内反例](../../packages/spark-data/src/tests/data-view/data-view-field-member.test.ts#L49)与[默认应用接收](02-01-organization.md#验收标准)核编辑和原键回读，外部条件沿用原节点。[合验](../data-space-retirement-ledger.md#appworks-member-1224)

2026-12-19 第 1197 批（03-04-05-02-02，本地）。[正式数组绑定](../../packages/spark-data/src/query/formal-owner/request/runtime-api.ts#L269)先核数组内容是否提供，再登记模型。[数组查询工厂](../../packages/spark-data/src/query/formal-owner/request/runtime-api.ts#L908)按绑定时的原行和字段投影创建各命名视图的只读查询。已有显式投影继续生效。[包内对照](../../packages/spark-data/src/tests/data-view/query/data-view-array-query.test.ts#L95)绑定后修改行数、值和字段输出标记，后加视图仍只读原行和原字段，默认视图不接收其结果。[订单详情](../../tests/runtime/data-space/formal-owner/data-space-model-alias.test.ts#L741)验证缺少内容后可纠正、同键原值、别名、禁止新增及切域失效。未据此认定企业正式资源权限。

2026-12-19 第 1196 批（03-04-05-02-01，本地装配）。[正式模型解析](../../src/platform-adapters/data-space/assembler.ts#L51)为两条装配路径保留各自引用的模型快照。普通场景在[只读投影工厂运行前](../../src/platform-adapters/data-space/assembler.ts#L258)选定每个正式模型的适配器。[混合场景](../../tests/runtime/data-space/lowcode-scenario-assembly.test.ts#L709)让投影工厂修改数组内容、字段别名或增删命令登记。列表和详情均读原值 A，独立重装读 B。命令和普通查询按原登记绑定，下次才使用新登记。此处 A、B 是本地样本值，未证明正式租户资源解析。

2026-12-17 第 830 批（03-04-05-02-05，本地）。[分项核验](../../packages/spark-data/src/tests/crud/validation/query-save-receipt-identity.test.ts#L242)分别保留已生效与未生效结果。[分派发出后释放](../../tests/runtime/data-space/formal-owner/data-space-source-identity.test.ts#L604)时，原数据集不能借新企业视图核验。原键确认后可释放已结算日志。回执丢失或错键时，即使办理人重开读到变更，原批仍为未知，不能清除或在已销毁数据集再次核验。甲同键及日志未变，三种情况各只写一次。实服仍需原请求的正式结算证据。

2026-12-17 第 829 批（03-04-05-02-04，本地）。[保存前捕获](../../packages/spark-data/src/tests/crud/validation/query-save-validation.test.ts#L199)与[分派后再次编辑](../../tests/runtime/data-space/formal-owner/data-space-source-identity.test.ts#L705)配对。乙提交工单 K 的办理人 worker，等待回执时改为 other 或改回空串，两者均保留为新草稿。独立重开只见 worker，撤销后原页回到 worker，全程一次写入。[字段与分页](../../tests/runtime/data-space/formal-owner/data-space-source-identity.test.ts#L559)核原行键与实际改列，撤权拒写，未加载行不删除。普通实体缺权限载荷的正式含义仍待服务方确认。

2026-12-17 第 828 批（03-04-05-02-03，本地）。[多父输入](../../packages/spark-data/src/tests/query-input-cascade.test.ts#L93)按最新输入查询。[标准表格](../../tests/runtime/data-view/remote-aggregate-consumers.test.ts#L57)先挂起旧查询，切换条件后拒读撤下行、分页和操作。重试取得 NEXT 和总数 12，旧响应随后返回 STALE 和总数 888，不能替换新行、总数和选择。自动选中开关两种情况下均只在点击新行操作时发出一次 NEXT。[远程汇总缺失](../../tests/runtime/data-view/remote-aggregate-consumers.test.ts#L209)显示诊断，不能把当前页金额当跨页合计。实服汇总值仍待独立核验。

2026-12-17 第 827 批（03-04-05-02-02，本地）。[同表双视图](../../tests/runtime/data-space/formal-owner/data-space-source-identity.test.ts#L393)在禁用来源目录后，甲的空间拒绝乙的详情视图。乙详情分派尚未返回时列表不能提交同键草稿，丢失回执时列表也不能接管原批次。按原批回读确认后，乙只发生一次分派，列表草稿保留，办理人独立重开读到变更，甲同键未变。夹具未验证实服隔离。

2026-12-17 第 826 批（03-04-05-02-01，本地）。[发布场景加载](../../src/platform-adapters/data-space/runtime.ts#L576)和[独立装配](../../src/platform-adapters/data-space/runtime.ts#L598)在读取正式定义前验证绑定证明版本。只有未声明版本沿用旧摘要，显式版本限数字 2。[旧摘要对照](../../tests/runtime/data-space/runtime-binding-version.test.ts#L9)使用同一空模型计划的有效旧摘要，显式 1、3、字符串 2、null 均拒绝，不读取文件、空间或模型。不能据此证明企业数据宿主与服务端绑定有效性。

第 631 批（03-04-05-02-05，本地）。[已释放视图](../../packages/spark-data/src/strategies/query-save/query-save-delegate.ts#L96)不再接纳界面结果，[原派发](../../packages/spark-data/src/strategies/query-save/query-save-dispatch-delegate.ts#L338)仍按捕获的身份、行键及分项核回执，跳过已销毁视图的草稿清理。[工单分派三例](../../tests/runtime/data-space/formal-owner/data-space-source-identity.test.ts#L604)在 B 发出后销毁页面并打开 A 同键。完整回执在原批次确认一项，旧调用报结果失效。丢回执或错键维持未知，均只派发一次。A 无旧日志且数据未变，B 接单人独立回读。夹具保留原数据集引用以观察日志，未证明刷新浏览器后的持久恢复，原次终态仍待服务合同。

第 630 批（03-04-05-02-04，本地）。[工单条件提交](../../tests/runtime/data-space/formal-owner/data-space-source-identity.test.ts#L559)在总数 4、仅加载 K 时只提交原键、分派列和原查询凭据，状态列未发，新增及删除为空。重新查询同键，缺少行权限载荷和系统键时，[普通实体默认策略](../../packages/spark-data/src/query/formal-owner/model/row-permission.ts#L58)返回可写，本例不在此状态发起写入。再次查询明确撤权后，第二次保存被拒绝，实际仅发一次。服务方仍须明确有无系统键时缺载荷的读写含义，提供当前人获准、撤权及缺载荷样本，按同一正式键复验条件提交及独立回读。

第 629 批（03-04-05-02-03，本地）。[工单行命令](../../tests/runtime/data-space/formal-owner/data-space-source-identity.test.ts#L504)开启自动定位、关闭自动勾选。初次查询及取消选择后，无触发行均零调用。旧查询在途时按 K 筛选，选择新结果，迟到响应未替换新行和选择。旧行被拒绝，新行触发一次模拟分派。[输入级联](../../packages/spark-data/src/tests/query-input-cascade.test.ts#L269)另验旧响应和未存编辑。[统计视图](../../tests/runtime/data-space/metadata/chain/data-space-chain.main.test.ts#L866)当前页金额 12，单独请求 SUM 得 15，清空本页后重新请求仍得 15。未验证实服聚合范围及分派写入。

第 628 批（03-04-05-02-02，本地）。[装配器](../../src/platform-adapters/data-space/assembler.ts#L226)从已给定的模型绑定解析数据表。[工单双视图](../../tests/runtime/data-space/formal-owner/data-space-source-identity.test.ts#L393)禁用来源目录的配置、取源和选取入口，pending、detail 各查询一次，共用同一张指向 physical_orders 的正式表。两视图分别编辑 K，只有 detail 提交一次并回读 worker，pending 保留 draft。目录调用为零。模型及服务响应来自夹具，未验证生产绑定来源或跨视图并发写入。

第 627 批（03-04-05-02-01，本地）。[双会话同键工单](../../tests/runtime/data-space/formal-owner/data-space-source-identity.test.ts#L364)同时保留 A、B 同应用同场景同键 K 的查询。B 显式指定外部资源时拒绝查询和保存，传入 A 的查询时，无论单独提交还是放在混合批次首尾，[逐项核对原查询](../../packages/spark-data/src/query/formal-owner/request/runtime-api.ts#L658)均在发出前拒绝整批。随后 B 可凭原查询独立分派一次，两端分别重查，只有 B 更新。夹具按租户请求头分流，外部引用为模拟值。尚需服务方提供企业、应用、场景对应的正式引用、数据宿主、范围及版本，实服验证 B 持 A 正式引用时拒绝且不回落，再换版本复核已开和新开实例。

2026-12-15 第 526 批（03-04-05-02-05，本地）。[保存反馈](../../packages/spark-component/src/page/actions/action-data.ts#L853)复核[宿主调用](../../packages/spark-app/src/router/page-runtime-pool.ts#L777)。[五项模拟对照](../../tests/runtime/page/save-dataset-recovery.test.ts#L633)覆盖请求发出后切企业、丢回执、切回、仅调用失效及持续有效。每次仅向原企业发一次保存，失效页面不提示、不续办，原数据集保留批次。仅调用失效仍接纳有效回执。要求原请求终态时，[同值回读](../../tests/runtime/page/save-dataset-recovery.test.ts#L512)只能诊断，[通用接口](../../packages/spark-data/src/query/formal-owner/request/runtime-api.ts#L717)仍待核验。服务方须提供按原企业、原请求查终态与去重合同，复验原方独立重开、原键实际改项、真实接收方消费与另一企业同键未变后方可签收。

2026-12-15 第 525 批（03-04-05-02，本地）。[核验结果](../../packages/spark-component/src/page/actions/action-data.ts#L919)分别说明原提交已核验、其他修改待保存或后续处理失败。[双视图](../../tests/runtime/page/save-dataset-recovery.test.ts#L596)核验不写另一视图的编辑或暂存，不续办，下一次明确保存才写入。[后续失败](../../tests/runtime/page/save-dataset-recovery.test.ts#L621)保留原确认，无重复写入。

2026-12-15 第 524 批（03-04-05-02，本地）。[页面保存](../../packages/spark-component/src/page/actions/action-data.ts#L926)在派发前记录核验状态。原提交经核验成功时默认说明未重复提交，保留自定义文案。[异键回执后的两种回读](../../tests/runtime/page/save-dataset-recovery.test.ts#L566)只在原键确认后续办，其他键仍待核验并保留草稿。两种模拟服务场景各仅一次保存。

2026-12-15 第 523 批（03-04-05-02，本地）。[新增提示](../../packages/spark-component/src/page/actions/action-data.ts#L241)按待新增状态区分暂存和保存，保留显式文案。[显式主键贯通](../../tests/runtime/data-view/append-action-cases.ts#L138)从页面动作进入查询视图，暂存零保存请求，模拟回执异键时保留原草稿，按原键恢复后累计仅一次保存。

2026-12-15 第 522 批（03-04-05-02，本地）。[新增后定位](../../packages/spark-component/src/page/actions/action-data.ts#L242)按原视图主键检查返回行、定位结果和当前行。已新增但未定位时提示核对，不重发，不在旧行续办。换视图停止旧提示。[九项对照](../../tests/runtime/data-view/append-action-cases.ts#L69)含缺键、空白、非有限数、零键、切域与可选定位。

2026-12-15 第 521 批（03-04-05-02，本地）。[新增继承](../../packages/spark-component/src/page/actions/action-data.ts#L119)用标准渲染镜像定位原查询行，继承正式可读字段，拒绝同键副本。确认期间换绑不派发，派发后换绑保留原操作，停止定位和提示。[同视图及跨视图对照](../../tests/runtime/data-view/append-action-cases.ts#L15)模拟新增返回。

2026-12-15 第 520 批（03-04-05-02，本地）。[静默赋值](../../packages/spark-component/src/page/actions/action-data.ts#L713)复用单行编辑回调，仅允许原视图中原行或本次回调确认的替换行续办。[十二项对照](../../tests/runtime/data-view/assignment-action-cases.ts#L260)验证继承和显式绑定下切行、同键替换、换视图、迟到失败和稳定结果。保留已发生的编辑，停止过期提示及后续赋值。

2026-12-15 第 519 批（03-04-05-02，本地）。[批量删除](../../packages/spark-component/src/page/actions/action-data.ts#L327)每次成功移除本项，失败保留本项，按其余原对象与顺序复核当前选择，异常同样核对。[九项对照](../../tests/runtime/data-view/assignment-action-cases.ts#L222)覆盖正常缩减、部分成功、首末换选、同键替换和失败。已完成的删除保留，选择失效后停止提交及旧提示，稳定选区仍报告失败。仅本地视图及模拟失败。

2026-12-15 第 518 批（03-04-05-02，本地）。[批量修改](../../packages/spark-component/src/page/actions/patch-dispatch.ts#L57)每行返回后核原视图与全部选中行对象、主键和顺序，仅允许本次编辑回调确认的替换。[十一项对照](../../tests/runtime/data-view/assignment-action-cases.ts#L173)覆盖首行及末行换选区、换视图、同键替换、重排、等价选择、部分成功和失败。原编辑保留，过期时停止后续写入、提示及续办。仅模拟本地暂存及失败。

2026-12-15 第 517 批（03-04-05-02，本地）。[单行更新](../../packages/spark-component/src/page/actions/patch-dispatch.ts)在编辑返回后核原视图、当前行或触发行及本次实际应用行。[静态与弹窗输入](../../tests/runtime/data-view/assignment-action-cases.ts#L135)在当前行清空、触发行或视图换为同键其他实例时，原编辑留在原视图，新目标不显示旧成功或失败且不续办；原目标有效则正常提示。仅验证本地暂存及模拟失败。

2026-12-15 第 516 批（03-04-05-02，本地）。[移动结果处理](../../packages/spark-component/src/page/actions/move-dispatch.ts)复核原视图、触发来源与当前节点，允许本次移动返回的重建行。[七项树验证](../../tests/runtime/data-view/assignment-action-cases.ts#L91)以当前 K、触发父 P、替换目标 Q 验证确认期换节点或父行零派发；发出后换目标仍保留 K 到 P 的原移动结果，不显示旧提示或继续。稳定目标保留成功续办和失败原因。实际调用本地树管理器，未验远端持久化。

2026-12-15 第 515 批（03-04-05-02，本地）。[删除](../../packages/spark-component/src/page/actions/action-data.ts#L289)以镜像所指原对象判定回执归属，[移动](../../packages/spark-component/src/page/actions/action-data.ts#L617)从本视图原行取节点键与父键字段。[确认期间换源](../../tests/runtime/data-view/assignment-action-cases.ts#L56)覆盖修改、删除、移至根、按字段移动。确认时换为外部同键行均不调用变更及后续动作，稳定时展示键和展示父值不参与执行。移动仅核调用参数，未验实服树变更。

2026-12-15 第 514 批（03-04-05-02，本地）。[标准动作](04-03-actions.md#验收标准)的[触发行解析](../../packages/spark-component/src/page/actions/executor-helpers.ts#L206)在预检及执行时按本视图原对象解析标准镜像。[分派反例](../../tests/runtime/data-view/assignment-action-cases.ts#L26)覆盖可改标题但不可改分派人、同键异源原行及镜像、普通副本，均在确认前取消，无编辑、脏状态及后续动作。本视图获准原行和镜像均可暂存。底层编辑及服务合同不变。

2026-12-15 第 513 批（03-04-05-02，本地）。[双企业工单](../../tests/runtime/page-delivery/publication/lowcode-page-publication.test.ts#L1237)修正上一批两企业共用简称的夹具，逐次核企业请求头、应用、空间、模型和 K 等值条件。只读 A 的底层编辑可暂存，直接保存被字段许可检查拒绝，零写入。B 按自身凭据只提交一次分派字段，模拟回执后分别重开 B、A，查询 B 已分派、A 原值。未验证独立 Vue 入口、正式资源引用或实服持久化。

2026-12-15 第 512 批（03-04-05-02，本地）。[同应用双企业切换](../../tests/runtime/page-delivery/publication/lowcode-page-publication.test.ts#L1237)同一用户、计划、空间、模型与行 K。A 可编辑时先暂存，进入 B 或返回 A 后旧查询失效，旧提交零请求。B 仅以自身行凭据提交一次分派字段，再回 A 新查询读到 A 的模拟值。只证明运行装配与请求边界，未验企业 A 只读时直接分派、正式两端回读或实服。

2026-12-15 第 511 批（03-04-05-02，本地）。[同域同键对照](../../tests/runtime/data-space/metadata/submit.test.ts#L588)共享运行执行器、更新地址与行键，分别验证异空间同注册名、同空间异注册名。原记录待核后，另一资源用自身凭据提交，两边独立重开核空间头、模型名和返回值，原资源仍禁重发。模拟查询及回执，不证明跨企业实服隔离。

2026-12-15 第 510 批（03-04-05-02，本地）。[快照重开](../../tests/runtime/page-delivery/publication/lowcode-page-publication.test.ts#L242)原 DataSet 销毁后重查 A，新实例不能认领原待核或提交另一修改。[同执行器换址](../../tests/runtime/data-space/metadata/submit.test.ts#L559)新实例可用本次凭据保存 B，A 仍被拦截。仅覆盖同进程同执行域及共享 owner，跨进程须服务方提供原请求终态及去重合同，以原键与原次独立核验。

2026-12-15 第 509 批（03-04-05-02，本地）。[快照提交](../../tests/runtime/page-delivery/publication/lowcode-page-publication.test.ts#L249)在工作文件删除后通过原更新地址、应用头和超时仅提交 A 的键、原行凭据及变更字段。模拟 HTTP 成功但缺分项回执，再保存仅按原键查询，值相同仍待核，全程一次更新。只证明本实例保留待核，未证明跨实例恢复或服务终态。

2026-12-15 第 508 批（03-04-05-02，本地）。[冷启动](../../tests/runtime/page-delivery/publication/lowcode-page-publication.test.ts#L190)经发布清单、场景加载、模型装配和 DataView 查询。仅改接口或分页时旧文件引用拒绝加载。工作计划改址或删除后内嵌快照仍按原地址、超时、固定参数及当前应用头查询，核原回执策略装配及结果行。当前用户失去空间访问权时无额外业务查询。元数据与传输为模拟，未验证实服写入。

2026-12-15 第 507 批（03-04-05-02，本地）。[页面设计器交付预检](../../tests/app/dev/page-publication-component-contracts.ts#L177)在修改更新地址、单改超时、删除新增接口、旧计划缺原回执策略时均拒绝保存，无工作文件、快照及发布指针写入。超时一致时保存一次并读回指针。使用模拟文件及计划装配，未验证线上发布。

2026-12-15 第 506 批（03-04-05-02，本地）。[正式模型绑定](../../packages/spark-data/src/runtime-data-set-plan/builder.ts#L640)按模型 ID 与注册名收集表级接口和策略，拒绝同模型别名冲突。[计划解析](../../packages/spark-data/src/runtime-data-set-plan/parser.ts#L82)复用正式表校验，[装配](../../packages/spark-data/src/runtime-data-set-plan/compiler.ts#L327)逐实例复制接口。保留查询、新增、修改、删除端点，超时、零重试、提交校验和原请求核验。[发布预检](../../packages/spark-data/src/tests/runtime-data-set-plan.test.ts#L867)拒绝不一致或非法配置。[模拟传输对照](../../tests/runtime/data-space/metadata/submit.test.ts#L523)核直接装配和计划装配的查询及更新请求地址、方法、请求头、固定参数、超时和更新内容。旧计划无这些字段时沿用默认值，需升级运行端后重新生成发布，未操作实服。

2026-12-15 第 502 批（03-04-05-02，本地）。[模型通用运行策略](../../src/views/features/data-platform/data-set-management/design/ui/node-panel/configuration/DataSpaceTableConfiguration.vue#L144)通过标准 FieldJson 维护 crudConfig.requireOriginalReceipt，显式选择仅写 true，未配置的模型沿用原行为。[设计器挂载](../../tests/runtime/page/design/native/design-page/data-space-design-page.data-processing.test.ts#L166)验证保存、独立重开、超时及视图配置保留。[模型运行装配](../../tests/runtime/data-space/metadata/submit.test.ts#L63)验证重新加载场景后回执异常只按原键核验，同值不能结算，写入一次。未验实服终态。

2026-12-14 第 233 批（03-04-05-02，本地验证）。[候选查询](../../packages/spark-data/src/strategies/query/option-query-delegate.ts#L80)按本次绑定检查读取与返回。[父视图等待结束](../../packages/spark-data/src/strategies/request/query-run-delegate.ts#L89)后重核再采用输入。[共用完成通知](../../packages/spark-data/src/strategies/request/query-scope-delegate.ts#L77)在定位、状态变化后复核有效性。[静态选项](../../packages/spark-data/src/tests/data-view/query/data-view-query-config.test.ts#L136)、[级联输入](../../packages/spark-data/src/tests/query-input-cascade.test.ts#L37)和[发布路由](../../tests/runtime/page/runtime/page-runtime-publication-generation.test.ts#L51)验证失效后不交付候选、不覆盖条件、旧行保留且不再发起查找。

2026-12-14 第 232 批（03-04-05-02、04-01-03-02，本地验证）。[列表](../../packages/spark-data/src/strategies/request/query-load-delegate.ts#L97)与[独立树](../../packages/spark-data/src/strategies/request/query-load-delegate.ts#L222)按原调用检查派发与写回。[完成前失效](../../packages/spark-data/src/tests/data-view/data-view-events.test.ts#L54)时停止后续完成通知。[发布路由反例](../../tests/runtime/page/runtime/page-runtime-publication-generation.test.ts#L83)在读取中移除节点，原行保留、迟回拒收、再次查询零派发。已提交业务的回执归属另验。

第 39、41 批原查询与派发回归已归入保存归属测试 `tests/runtime/data-space/formal-owner/runtime-save-ownership.test.ts`，原有夹具与断言保留。拆分后正式查询 24 个文件 903 例通过。

2026-12-13 第四十一批（数据执行，1 批）按权限合同复核原行删除。已有权限载荷只认布尔 true，保留缺载荷策略。直触保存不能用调用者补造的许可派发。正式查询夹具 903 例通过，拒绝时零派发且不进入待核验状态，未验实服。

2026-12-13 第三十九批（数据执行，1 批）验证结果未知后的原批核验。保持原上下文、目标顺序和实际提交值，允许同一记录字段换序。变更值不得触发回读或第二次派发。新增 4 例验证同值换序、空值替换、上下文交换和同一查询两组不同键。首次回读不足时保留待核验，随后按两个原键分别回读，回执顺序与原批一致，夹具写入仅一次。

2026-12-13 第三十五批（数据执行，1 批）核对查询条件在刷新、编辑恢复、跨视图提交和候选回读之间的一致性。字段换序应保留草稿恢复能力，新增显式空输入须阻止旧检查点覆盖后续编辑。以数据包和字段消费者回归为本地出口。

不选来源目录包，A、B 按各自正式绑定打开 X。A 只读，B 仅提交 K 的分派字段一次。A 引用交 B 被拒，A 重开未变。

## 异常与恢复

切换来源仅影响后续调用。已发请求按原来源和原请求核结果，已确认未读回只补读。
