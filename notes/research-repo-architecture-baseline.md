状态：research（迭代 0 基线记录；只读核对，未改产品代码；不是已批准计划，计划见 [plan-repo-architecture-consolidation.md](plan-repo-architecture-consolidation.md)）

记录日期：2026-12-02。分支 `main...origin/main`，HEAD `fa1c47682`。Node v24.18.0，pnpm 11.8.0。

## 一、现场

工作树有 11 个未提交修改（66 增 48 删），均为“层号用语统一”：`AGENTS.md`、`architecture/01-05-*.md`、`architecture/README.md`、`docs/architecture/README.md`、`docs/architecture/technical-architecture-guide.md`、`notes/research-data-pipeline-layered-review.md`、`src/main.ts`（只改注释）。无未跟踪文件。本方案不暂存、不提交它们；迭代 1 在其内容之上修改。

## 二、改前验证基线

| 命令 | 结果 |
|---|---|
| `pnpm run typecheck` | 退出码 0（约 50 秒） |
| `pnpm run verify` | 退出码 0（约 149 秒；`page thin: ok`；输出含大量“JSON 行序列化用途待审”告警，是既有告警而非失败） |
| `pnpm run test:run` | 退出码 0，782 文件 / 13524 用例通过，约 945 秒 |

## 三、存量违规清单（后续棘轮基线）

### 3.1 platform-adapters 反向导入 services（共 10 个文件、14 条导入，均不含测试）

| 被导入模块 | 导入方 |
|---|---|
| `services/application-scope` | `lowcode-navigation.ts`、`system-navigation.ts`、`data-space/lowcode-data-space-runtime.ts`、`resources/semi-structured/pdf-inspect/resource.ts`、`resources/semi-structured/excel-import/resource.ts`、`resources/semi-structured/json-data/resource.ts`、`resources/system/workflow/manage/flow-runtime-client.ts` |
| `services/project/page-tool-file-dataview` | `data-space/lowcode-data-space-runtime.ts`、`data-space/view-design/lowcode-data-space-view-design.ts` |
| `services/project/page-tool-publication` | `lowcode-navigation.ts`、`lowcode-page-files.ts` |
| `services/project/page-tool-file-operations` | `lowcode-page-files.ts` |
| `services/project/blueprint-workspace-dataview` | `lowcode-navigation.ts` |
| `services/project/project-shell` | `data-space/lowcode-data-space-design.ts` |

结论：14 条里有 7 条指向叶子模块 `services/application-scope`（路径与应用 ID 解析），可整体下沉；其余 7 条指向 `services/project/*` 的页面工具文件链路和蓝图工作区。此前摸底说“12 个文件”不准确，以本表为准。

### 3.2 其他边界

- 任何 `services`、`platform-adapters`、`layout`、`components`、`composables`、`registries` 文件导入 `@/views`：0 处。
- `views` 中导入 `@/platform-adapters` 的文件 115 个；导入 `@/services` 的文件 130 个。
- views 对 adapter 的高频导入点：`data-space/view-design/lowcode-data-space-view-design`（15）、`resources/system/workflow/manage`（13）、`api`（12）、`lowcode-http`（12）、`data-space/lowcode-data-space-runtime`（10）、`resources/structured-config/dictionary/resource`（8）。
- 已存在的门禁 `tools/verify-architecture.mjs` 的宿主规则只有：`src/` 不得实现渲染器/模板编译/沙箱，`views` 不得直接导入 Element Plus，包的公共入口规则。**没有** services/adapters/views 的层向规则。

### 3.3 超过 1200 行的受跟踪源码（`src`、`packages`、`tools`、`scripts`，含测试）

| 行数 | 路径 |
|---:|---|
| 5353 | `packages/spark-data/src/data-view.ts` |
| 3014 | `packages/spark-data/src/dataset.ts` |
| 2253 | `src/views/features/application/application-function-management/ui/blueprint-state/useDevState.ts` |
| 2084 | `packages/spark-data/src/node-tree/spark-node-tree.ts` |
| 1965 | `src/platform-adapters/data-space/view-design/lowcode-data-space-view-design.ts` |
| 1841 | `packages/spark-data/src/types.ts` |
| 1827 | `packages/spark-project-model/tests/scenario/scenario-view-file.test.ts`（测试） |
| 1791 | `packages/spark-ai/src/class-model/class-model/declaration/project-from-declarations.ts` |
| 1788 | `src/views/features/data-platform/database-management/table-and-view/ui/table-and-view-page.vue` |
| 1764 | `packages/spark-data/src/dataset-crud-tool.ts` |
| 1732 | `src/views/features/data-platform/data-set-management/design/ui/data-set-design-page.vue` |
| 1689 | `packages/spark-data/src/tests/crud/validation/query-save-validation.test.ts`（测试） |
| 1645 | `src/services/project/blueprint-workspace-dataview.ts` |
| 1523 | `packages/spark-ai/src/class-model/tests/read-dts-class-model-bundle-json.test.ts`（测试） |
| 1431 | `src/platform-adapters/api/platform/lowcode-platform-api.test.ts`（测试） |
| 1424 | `src/platform-adapters/data-space/model-source/source/lowcode-data-space-model-source-edit-session.ts` |
| 1350 | `scripts/generate-dts-class-model.mjs` |
| 1334 | `src/platform-adapters/api/platform/resources/structured-config/dictionary/workspace.test.ts`（测试） |
| 1286 | `packages/spark-ai/src/agent/workflow/agent-workflow-validation.ts` |
| 1273 | `packages/spark-data/src/tests/dataset/dataset-json-prompt-validation.test.ts`（测试） |

说明：此前子任务给出的行数（如 `useDevState.ts` 2118）与本表不一致，以本表（`git ls-files` 加逐文件读取行数）为准。

### 3.4 体量

`src` 约 1022 文件（views 482、platform-adapters 340、services 174）；`packages` 8 包 `src` 约 866 文件；`notes/` 46 个文件约 6.5MB，其中 `data-space-retirement-ledger.md` 5.4MB。

## 四、与文档自述的冲突

`docs/README.md` 写明 “`notes/` 只保留该活动台账与 AI 编码度量；一次性研究、计划和现场证据完成迁移后不得长期入库”，而 `notes/` 实际有 26 份 plan 和 17 份 research。迭代 2 需让文档与现状一致：要么清理，要么修正这句话。

## 五、已证事实与未验证项

- 已证：上表命令输出、`rg`/`git ls-files` 计数。
- 未验证：`test:run` 全量结果见下；构建、`verify:dist`、实服行为均未运行，本方案前期各迭代也不依赖它们。

## 测试基线

`pnpm run test:run` 退出码 0：782 个测试文件、13524 个用例全部通过，耗时约 945 秒。全量测试成本高，后续文档与仓根迭代只跑 `verify:docs`、`verify` 与定向用例；全量 `test:run` 只在涉及产品代码的迭代出口跑一次。

## 六、迭代 2 记录

**台账切分**：`data-space-retirement-ledger.md` 由 5.4MB（16163 行）缩为 36KB（看板与归档索引），原“历史依据与详细证据”及其后章节按原顺序原文切成 12 块放入 `notes/archive/ledger/`（每块约 450–650KB，末块 80KB）。行数核对：看板 101 行加归档正文 16062 行等于原 16163 行。重写了 24 个文件里指向被迁出锚点的链接（共约 450 条），无锚点重名。全仓 Markdown 链接核对前后断链均为 26，且是同一批旧断链（`lowcode-runtime.ts` 已拆除、`#L<行号>` 行锚点），无新增。

**16 份 implementing 计划的只读核对**（只看源码与测试文件是否存在，未跑测试，未核实服）。没有任何一份能判定“完成”，全部保持 `implementing`：

| 计划 | 源码落地 | 未闭合项 |
|---|---|---|
| plan-application-manager-url-edit | 部分 | AW03 依附原批次、URL 唯一性与并发、实服终态 |
| plan-application-navigation-scope-recovery | 部分 | 第一阶段验收未勾选、部署导航与直链实服 |
| plan-data-space-save-follow-up-receipt | 是 | 设计链去重靠消费侧测试间接覆盖 |
| plan-enterprise-app-auth-save-receipt | 部分 | C06D 范围对照、跨企业请求键与终态 |
| plan-flow-monitor-creator-query | 是 | 实服回读未核 |
| plan-page-publication-scenario-proof | 部分 | 2B 存储合同、2C 指针并发、2D 实服、第 3 阶段 |
| plan-platform-session-generation | 部分 | 上传/file-mutation 补充不明、实服登录刷新 |
| plan-project-tool-file-owner | 部分 | 工作台实写、生命周期条件删除、删除历史跳过 |
| plan-smart-bid-agent-command-capture | 是 | 部署验收、独立实例消费原结果 |
| plan-smart-bid-authoring-host-selection | 部分 | Page08 移交、保存并发与版本合同、部署验收 |
| plan-smart-bid-candidate-production-input | 是 | Page12 授权制件、正式入口原对象核证 |
| plan-smart-bid-standard-action-receipt | 部分 | 部署验收、动作 41/48/启停终态合同 |
| plan-spark-data-save-batch-recovery | 部分 | `savePreparedChanges`/`requireCompletePhase` 未见、第 2/3 阶段 |
| plan-system-page-scenario-identity | 部分 | 计划点名的 `system-page-scenario-binding.test.ts` 不存在 |
| plan-workflow-design-row-identity | 部分 | GraphSelection 补充未见、实服第 16 包 |
| plan-workflow-editor-plan-resources | 是 | 发布负责人与部署顺序未决 |

**research 状态行**：16 份缺状态行的 `research-*.md` 已补首行 `状态：research`。

**未做**：`ai-code-metrics.md`（744KB）条目不按时间顺序排列（2026-10、2026-11、2026-12 条目交错），按季度归档会误切；需先由负责人整理顺序，本迭代保持原样并在 `notes/README.md` 注明。

## 七、迭代 3 记录（根目录）

- 新增 `tools/verify-root-layout.mjs`（白名单门禁）并接入 `verify:rules`；`tests/runtime/page/verify-root-layout.test.ts` 3 例通过。
- `.gitignore` 增 `/*-test-results.json`；删除误入根目录的 `smartbid-test-results.json`（未暂存）与空 `.cache/`。
- `scripts/README.md` 补 package.json 脚本分组表；根 `README.md` 包数量改为 8。

## 八、迭代 4 记录（宿主依赖边界）

- `tools/verify-architecture.mjs` 新增宿主分层检查：非 `views` 不得导入 `views`（`src/main.ts`、`src/App.vue` 组合根豁免）；`platform-adapters` 导入 `services` 的存量边走 `tools/host-layering-baseline.json` 棘轮（只减不增，已消除未删也失败）。`tests/scripts/verify-architecture-host-layering.test.ts` 覆盖。
- 反向导入 14 行 / 10 文件，用户选择“整簇下沉”：`application-scope`、`page-tool-file-operations`、`page-tool-publication`（3 个叶子）与 `blueprint-*`、`page-tool-file-dataview`、`project-shell`（9 个）全部迁入 `src/platform-adapters/`（后 9 个在 `project/`）。`adapterToServices` 现为空数组。迁移由脚本重写 51+ 个文件的导入。
- 副作用：这些文件进入 `verify:page-thin` 的扫描范围（`src/platform-adapters`）。`blueprint-workspace-dataview.ts` 有 2 处回执状态联合类型命中 `command-status`，已作为存量写入 `tools/page-thin-baseline.json`（2，不是新增逻辑；后续应随该文件拆分处理）。
- ClassModel 已正式重新生成（含与本任务无关的既有漂移），`verify:class-model` 52 例通过。
- 验证：`pnpm run typecheck` 通过；`pnpm run verify` 退出 0；`pnpm run test:run` 783/784 文件、13533/13534 例通过，唯一失败为 `data-space-chain.test.ts` 的一例 15s 超时（全量并发负载下），单独重跑 58/58 通过。
- **未做（延后）**：views→platform-adapters 的 115 个文件无域入口（`index.ts`）门面——收益是收敛导入面，但要改 115 个文件且无行为变化，先不做；`navigation`、`structured-config`、`workflow` 重复职责合并需逐一读业务语义，后续单独立项。

## 九、迭代 5 记录（宿主超长文件与行数棘轮）

- 新增 `tools/verify-file-size.mjs`（`verify:file-size`，已接入 `verify:rules`）：生产源文件上限 1200 行，超限存量登记在 `tools/file-size-baseline.json`，只减不增；新增超限、增长、缩小/消除未收紧均失败。`tests/scripts/verify-file-size.test.ts` 4 例通过。
- 拆分（只搬移，原路径与命名导出不变，子智能体用 composer-2.5 执行，随后人工核对）：
  - `useDevState.ts` 2253 → 1060，抽出 `dev-state-*.ts` 共 12 个同目录模块。
  - `lowcode-data-space-view-design.ts` 1965 → 3 行入口（具名转发），实现分到 `…-design-session`（约 1100）、`…-view-design-facade`、`…-types`、`…-helpers` 及十余个 `design-session-*` 同目录模块。
  - `lowcode-data-space-model-source-edit-session.ts` 1424 → 约 700，另有 types/host-helpers/assess/design-validation 4 个模块。
- 过程中发现并修复：子智能体自报行数不准（以 `verify-file-size` 实测为准）；拆分引入的类型错误、lint 与 `verify:ai-codegen` 违规（`as` 断言、`Impl` 命名、4 个位置参数）均已改掉；`FormalModel` 导出与另一模块重名，导致 ClassModel 符号索引重复，改名为 `DesignSessionFormalModel`。
- `tools/page-thin-baseline.json`：命令状态联合类型随文件移动，key 改为新的 `…-types.ts`（计数不变，为搬移而非新增）。
- 延后：两个 1700+ 行 `.vue` 页面（脚本与模板耦合，需先定子组件边界）。

## 十、迭代 6 记录（packages）

- 拆分 `spark-ai`：`agent-workflow-validation.ts` 1286 → 219（6 个兄弟模块）、`project-from-declarations.ts` 1791 → 234（10 个兄弟模块）；公共面不变。
- 延后（保留在基线）：`spark-data` 的 `data-view.ts`（5353）、`dataset.ts`（3014）、`node-tree/spark-node-tree.ts`（2084）、`types.ts`（1841）、`dataset-crud-tool.ts`（1764）。均为单类或单类型清单巨型文件，需先设计状态/查询/编辑/保存的子职责边界，应单独立项批准。
- 基线现为 8 个超限文件。

## 十一、终验证据

- `pnpm run typecheck` 无错误；`pnpm run verify:dist`（含 build:packages、typecheck、lint、verify:rules）退出 0；`pnpm run build` 退出 0。
- `pnpm run test:all`：根 785 文件 / 13538 例、各包测试全部通过（该次运行在 `FormalModel` 改名前；改名后重跑 `tests/runtime/auth-nav/data-space` 与 `tests/runtime/page/design/native` 93 文件 / 3670 例通过，未再重跑全量）。
- ClassModel 已重新生成，`verify:class-model` 在 `verify:dist` 内通过。
- **已知问题**：默认 Node 堆（约 4.3GB）下 `eslint .` 冷启动 OOM（分目录单独跑可过，8GB 可过）。未能证明是否改前就临界，已把根 `lint` 脚本改为 `node --max-old-space-size=8192 node_modules/eslint/bin/eslint.js --cache .`。
- **未验证**：实服行为（本任务无业务逻辑变化）；`FormalModel` 改名后的全量 `test:run`；`ai-code-metrics.md` 尚未记录（按 AGENTS.md 待用户确认收尾后再记）。

## 十二、spark-data 类型与纯函数外移记录（`plan-spark-data-types-and-pure-split.md`）

- `types.ts` 1841 → 42 行具名转发入口，主题文件在 `packages/spark-data/src/types/`（10 个）；导出名 89 个，与 HEAD 逐一核对一致，81 个导入方未改。
- `spark-node-tree.ts` 2084 → 704，7 个兄弟模块；类成员未动。两者都已移出行数基线。
- `data-view.ts` 5353 → 4980、`dataset.ts` 3014 → 2650、`dataset-crud-tool.ts` 1764 → 1555：只搬类型/常量/纯函数，类成员未动；基线收紧到新数字。
- ClassModel 全局名唯一约束触发的改名：`dataRowFromRecord`→`dataViewRowFromRecord`、`asRecord`→`dataSetAsRecord`、`pickFirstString`→`dataSetPickFirstString`、`isCrudResult`→`DataSetCrudToolIsCrudResult`（调用处以原名导入，类体未改）、node-tree 的 4 个符号加前缀。`DataViewEventMap` 的 `any[]` 改成 `unknown[]`（仅类型层，去掉了一处 eslint-disable，测试与 typecheck 通过）。
- `appworks-consumer-ledger.json` 因 `types.ts` 的 sourceFile/sourceLine 变化而过期，按正式流程运行 `pnpm run generate:lowcode-contracts` 重新生成（只改 1 条引用位置）。
- 验证：`verify:dist` 退出 0（重新生成台账后）；`test:all` 根 785 文件 / 13538 例与各包测试通过、`build` 退出 0（二者在台账重新生成前运行，台账只是 JSON 引用位置，不影响代码）。
- 仍超限的基线文件 6 个：`data-view.ts`、`dataset.ts`、`dataset-crud-tool.ts`、`blueprint-workspace-dataview.ts`、两个 `.vue` 页面；要继续降需动类成员，须另立方案。