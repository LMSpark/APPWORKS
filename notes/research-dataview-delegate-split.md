状态：research（研读记录；不是已批准计划，是否现行以当前源码为准）

# DataView 委托拆分研读

已完成的[拆分计划](https://github.com/LMSpark/spark-view-vue/blob/362b9e850e25b2a6d81ae5d502801041096d758d/notes/plan-dataview-delegate-split.md)与[前置研读](https://github.com/LMSpark/spark-view-vue/blob/15f412a8448472ab978b1fb0a28357d980235e8e/notes/research-spark-data-large-file-split.md)可从固定 Git 提交查阅。

## 已证事实（2026-12-03 源码）

- `packages/spark-data/src/data-view.ts` 当前 4980 行，`DataView` 单类约 358 个成员。已有 8 个委托在 `packages/spark-data/src/strategies/`：Computed、PrimaryKey（立即构造）与 Crud、Cascade、Selection、LocalMutation、DirtyTracking、Aggregate（懒构造），构造形态是 `new XDelegate(this, 回调...)` 或 options 对象。
- 保存簇（`saveChanges` 到 `querySaveHasChanges`）使用的真私有状态，按使用点统计：
  - 仅保存簇与 `destroy` 使用：`#unconfirmedQuerySave`、`#unconfirmedQuerySaveFailure`、`#unconfirmedQuerySaveUnverifiable`、`#unconfirmedQuerySaveBatch`（`abandonUnconfirmedSave`、`hasUnconfirmedSave`、`hasUnconfirmedSaveFor`、`resolveQuerySaves`、`savePreparedQueryViews`、`destroy`）；`#domainSaveRevision`（仅 `prepareDomainReferenceBatch`）。这五个可以干净地收进保存状态对象。
  - 与读取/摄取/新增行共享：`#queryExecutor`（约 25 个使用点）、`#queryResult`、`#queryOriginalRows`、`#explicitNewRowIds`、`#childCreateParents`、`#refreshingSavedRowPermissions`、`#queryResultRefreshIdentity`。这些不能归保存委托独占。
- 静态方法 `saveQueryViews`、`resolveQuerySaves`、`prepareQuerySaveDomainReferences`、`prepareDomainReferenceBatch`、`savePreparedQueryViews`、`querySaveDispatchBatches` 会跨多个 `DataView` 实例读取彼此的私有状态（`view.#unconfirmedQuerySave` 等）。委托化后必须经由 `view.querySave` 这类实例入口访问，不能再直接读私有字段。
- `DataSet`（`packages/spark-data/src/dataset.ts`）通过 `DataView.saveQueryViews`、`DataView.resolveQuerySaves`、`DataView.prepareQuerySaveDomainReferences` 调用保存簇（3 处），这三个静态入口必须保持。

## 现有测试覆盖矩阵（保存簇）

包内 `packages/spark-data/src/tests/` 中直接断言保存语义的主要文件与用例数：`crud/validation/query-save-validation.test.ts`（52）、`crud/save-rules/query-save-domain-rule.test.ts`（58）、`dataset/command/data-set-command-submit.test.ts`（38）、`query/file-resource-adapter.test.ts`（49）、`query/file-resource-rebind-capture.test.ts`（16）、`crud/save-rules/save-rule-validation.test.ts`（17）、`identity/scenario-model-identity.test.ts`（15）；仓库内另有 119 个文件引用相关入口。

| 语义 | 覆盖 | 代表用例 |
|---|---|---|
| unknown 只核验原提交、不重发 | 有 | “verifies an unconfirmed submit on the next save without replaying it”、“reuses one immutable requestKey/requestDigest proof after an unknown command response” |
| 原捕获不被后来编辑吸收 | 有 | “projects the immutable original journal and ignores later edits…”、“does not absorb a later edit to a prepared row into the earlier save” |
| not-applied 证明与重新提交 | 有 | “allows a new attempt after an explicit source refusal…”、“does not use a stale not-applied proof for a new capture…” |
| 放弃未确认核验 | 有（2） | “preserves an unconfirmable original command when abandonment is disabled”、“retains explicit abandonment for resources that provide that recovery contract” |
| 独立批次、同模型冲突 | 有 | “recovers independent original batches of the same model row without cross-batch conflict”、“rejects same-scenario views from different running instances…” |
| 引用预检（domainSaveRevision、过期检测） | 有 | “rejects dependency edits made while model references are awaiting…”、“does not reuse a validated batch when its second target changes…” |
| `hasUnconfirmedSaveFor` 精确范围 | 有 | “matches only the complete original unknown scope and its actual failure object…” |
| 销毁后不恢复待核验捕获 | 有（1） | “does not restore a pending save capture on a destroyed view after an in-flight receipt” |
| 部分成功 | 弱（2） | 经 DataSet 日志用例间接覆盖 |
| 已确认但回读失败 | 间接 | “withholds post-save reads while the original result remains unknown” |

结论：保存簇有强回归网。阶段 2 前不另加大批测试，只在发现被移动代码缺口时补；缺口以拆分前后全包测试为对照。

## 其他簇的覆盖

- 树（`loadTreeChildren`、`loadTreePath`、`expandTreeToNode`、`searchTreeNested`、`moveTreeNode`）：`dataset/dataset-tree-4-plus-7.test.ts`，含 `TREE_RESULT_STALE`；`moveTreeNode` 有 4 处断言。
- `queryOptionRows` 19 个文件、源版本生命周期 12 个文件、过滤 16 个文件、编辑行相关 200+ 文件：覆盖充分。
- `appendQueryRows` 与 `refreshSavedRowPermissions`：仅 3 与 2 个宿主侧测试文件（`tests/runtime/auth-nav/data-space/formal-owner/runtime-api.test.ts` 等），包内无直接用例；若阶段 3 要移动这两个方法，须先补包内特征测试。

## 风险

- 静态保存入口读取其他 `DataView` 的私有状态，委托化时若遗漏某处，TypeScript 会因 `#` 字段不可访问而报错，因此编译器会指出遗漏，这是有利的。
- 共享状态（`#queryExecutor`、`#queryResult` 等）只通过只读 getter 暴露；任何需要写入的路径必须有唯一 owner 方法，不能让委托直接改写。
- 子智能体用于机械搬移，但阶段 2 的保存簇由我（或高强度模型）逐方法核对。
