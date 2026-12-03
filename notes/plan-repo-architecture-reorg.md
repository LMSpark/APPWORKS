状态：完成

# 全仓架构梳理与收敛（第二轮）

用户于 2026-12-03 批准 Cursor 方案《全仓架构梳理与收敛》并要求完成全部迭代；研读见 [research-repo-architecture-reorg.md](research-repo-architecture-reorg.md)。smart-bid 归并方向由用户授权“按最佳实践”，取方案推荐：迁入 `views/features/application/smart-bid/domain`。

## 目标

“代码归属地图 + 机器可检查的边界门禁”先行，再分迭代收敛；每批保持包 `exports`、蓝图 URL、导航 ID、页面登记、既有入口文件不变，基线只减不增。

## 方案修订（实施中核对出的偏差）

1. 依赖方向保持上一轮约定 `views -> services -> platform-adapters -> packages`。新门禁不禁止 `services -> platform-adapters`（现有 10 个文件符合约定），只禁止 `services -> views`；`smart-bid/domain` 迁移后单独禁止导入 `platform-adapters` 与页面文件。
2. `config/history/scenarios` 被 `tools/repository-scenario-store.ts` 引用，保留，从迭代 6 清单移除。
3. 迭代 0 对 16 个来源不明的 `implementing` plan 只列清单不改状态。

## 迭代

| 迭代 | 范围 | 触及产品代码 | 状态 |
|---|---|---|---|
| 0 | 笔记治理：本文件与研读；本人 6 个已完成 plan 改 `完成`；plan 盘点 | 否 | 进行中 |
| 1 | `docs/architecture/code-placement.md` 与 `tools/verify-placement.mjs`（带基线） | 否（门禁脚本） | 待办 |
| 2 | packages 内部分组与测试位置统一 | 是（只移动） | 待办 |
| 3 | `services/smart-bid` 迁入 `views/.../smart-bid/domain` | 是（只移动） | 待办 |
| 4 | views 不直连 `api`、目录深度、`lowcode-data-space-` 前缀、workflow owner 登记 | 是 | 待办 |
| 5 | `file-size` 上限降到 1000 并拆分 | 是 | 待办 |
| 6 | notes 归档、根 tests 边界、脚本别名、README 与度量、最终全量门禁 | 部分 | 待办 |

## 约定

- 不自动暂存、提交、推送；每个迭代结束给出提交方案。
- 归档或删除已跟踪文件属不可逆动作，只在用户确认清单后执行。
- 纯移动用 `scripts/move-source-files.mjs`（先 `--dry-run`）。语义改动用高阶模型，所有结果由本人用门禁核对。
- 基线：迭代 0 开始前 `pnpm run typecheck` 结果见“实施结果”。

## 验证命令

每迭代：`pnpm run typecheck`、`pnpm run verify`、受影响包 `typecheck` 与 `test:run`、定向 `pnpm exec vitest run <路径>`。迭代 3、4 追加 `pnpm run test:run`；公共声明位置变化后 `pnpm run generate:class-model-surface` 与 `pnpm run verify:class-model`；收尾 `pnpm run verify:dist`、`pnpm run test:all`、`pnpm run build`。

## 实施结果

基线（2026-12-03，工作区干净，`main` 与 `origin/main` 同步于 `9cda6a945`）：`pnpm run typecheck` 退出码 0。

- **迭代 0**：研读笔记与本文件写成；本人 6 个已完成 plan 改为 `状态：完成`；`pnpm run verify:docs` 通过（210 个文件）。16 个来源不明的 `implementing` plan 只列在研读笔记，未改动。- **迭代 1**：新增 `docs/architecture/code-placement.md`、`tools/verify-placement.mjs`、`tools/placement-baseline.json`、`tests/scripts/verify-placement.test.ts`（8 项），接入 `verify:rules`；`src/README.md`、`src/views/README.md`、`src/services/README.md`、`tools/README.md`、`docs/README.md`、`docs/architecture/README.md` 同步（顺带修正 `views/README` 里已不存在的 `tenant/` 与 `src/README` 里不存在的 `config/`）。
  - 基线（初始）：`directoryDepth` 2（data-set design `node-panel/fields/{create,removal}`，深 9）；`directoryFiles` 4（`spark-data/src` 24、`formal-owner` 23、`data-space/view-design` 25、`table-and-view/ui` 22）；`viewsApiImports` 15；`packageTestLocation` 29（`spark-ai` 16、`spark-project-model` 8、`spark-app` 4、`spark-component` 1）。零容忍规则当前 0 违规。
  - 偏差：研读阶段“`spark-data/src` 与 `formal-owner` 超过 30”不成立（24、23），单目录上限改为 20；`table-and-view/ui` 的 22 个文件是上一轮页面拆分引入的，纳入迭代 4 分组。
  - 验证：`verify:placement`、`verify:docs`（211 个文件）、`verify:root-layout`、`verify:arch`、`verify:page-thin`、`verify:ai-codegen`（2576 个文件）通过；新测试 8 项通过；eslint 对测试文件通过（`tools/` 在 eslint 忽略范围内）。
- **迭代 2**：用 `scripts/move-source-files.mjs` 完成两批纯移动（无语义改动）。
  - 测试位置：`spark-project-model/tests` 8 个 → `src/tests`；`spark-ai` 的 `class-model/tests` 10 个 → `src/tests/class-model`，`src/agent/**` 6 个 → `src/tests/agent/**`；`spark-app` 4 个 `__tests__` → `src/tests/{logger,shell/**}`；`spark-component` 1 个 → `src/tests/runtime`。基线 `packageTestLocation` 29 → 0。随改：`spark-project-model` 的 `vitest.config.ts`、`vite.config.ts`、`tsconfig.json`、`tsconfig.build.json`，根 `vitest.config.ts` 去掉 `packages/**/tests` 与 `spark-ai/src/agent` 两条 include，`verify:class-model` 与 `scripts/verify-model-convergence-offline.mjs` 里的测试路径，`spark-ai` 三份文档里的路径；`runtime-barrel-guard.test.ts` 的 `import.meta.dirname` 相对路径随目录深度改写。
  - `spark-data/src`：根下 `data-view*.ts` 10 个 → `data-view/`，`dataset*.ts` 8 个 → `dataset/`，根只剩 6 个；`query/formal-owner` 23 个 → `model/`（4）、`request/`（5）、`query/`（11）、`save/`（3）。`tools/file-size-baseline.json` 的 `data-view.ts` 键改为新路径（行数 2993 不变）。docs 中 6 个文件的源码链接同步（不改 `CHANGELOG.md` 与 `notes/**` 历史记录）。
  - 重新生成：`generate:class-model-surface`、`generate:lowcode-contracts`（ledger 的 `sourceFile` 随之更新）。
  - 基线：`directoryFiles` 4 → 2，`packageTestLocation` 29 → 0，已用 `--update` 收紧。
  - 验证：根 `typecheck` 与 `typecheck:packages` 无 TS 错误；`verify:file-size`、`verify:arch`、`verify:ai-codegen`、`verify:page-thin`、`verify:lowcode-contracts`、`verify:root-layout`、`verify:pages-config`、`verify:workflow-designs`、`verify:ai-model`、`verify:class-model`、`verify:docs`（211 个文件）、`verify:placement` 均退出 0；五个包 `test:run` 全部通过（spark-data 1648、spark-ai 310、spark-project-model 335、spark-app 83、spark-component 227）；五个包 `lint` 退出 0。
  - 根 `test:run`：796 文件中 4 个文件出现 5 项超时（`api-pages`、`data-space-design-page`、`excel-import-formal-editor`、`data-space-chain`，均为 `Test timed out in 15000ms` 或 `Timed out in waitFor`），4 个文件单独重跑全部通过（3 个文件 512 项，`api-pages.test.ts` 72 项）。同一时间 IDE 的 tsserver 占用大量 CPU（单独重跑 3 个文件耗时 715 秒），判断为负载超时，不是行为回归。
  - 已知问题：根脚本 `lint:packages`（`pnpm --filter 'packages/*'`）在 Windows 下匹配不到任何项目，是空操作；本轮改为逐包 `run lint`。未改该脚本。
- **迭代 3**：`src/services/smart-bid`（136 个文件）→ `src/views/features/application/smart-bid/domain`，测试 → `tests/app/features/application/smart-bid/domain`；`@module` 标签随路径重写；深 9 的 `models/configuration` 压平。`verify-placement` 增加“domain 层不得导入 platform-adapters 或 domain 外 views”与“旧目录不得存在”两条零容忍规则（测试 10 项）。相关文档 4 份同步。重新生成 ClassModel 与 lowcode 合同。
  - 验证：`typecheck`、`lint` 退出 0；`verify:file-size`、`placement`、`arch`、`ai-codegen`、`page-thin`、`lowcode-contracts`、`root-layout`、`docs`、`class-model`、`ai-model`、`workflow-designs`、`project-blueprint-ssot` 均退出 0；根 `test:run` 796 文件 13699 项全部通过（无超时）。
- **迭代 4**：
  - views 不再直连 api：新增 5 个合同入口（`resources/application/catalog-scenario-identity`、`resources/repository/file-snapshot-name`、`resources/data-space/design/data-space-design-contract`、`resources/structured-config/dictionary/workspace-contract`、`resources/shared/rich-text-image-upload`），15 个 views 文件改从这些入口导入；`viewsApiImports` 基线 15 → 0。
  - 深度：`node-panel/fields/{create,removal}` 的 4 个文件并入 `fields/`；`directoryDepth` 2 → 0。
  - 单目录文件：`table-and-view/ui` 的 8 个对话框 → `ui/dialogs/`；`data-space/view-design` 的 15 个设计会话文件 → `view-design/session/`；`directoryFiles` 2 → 0。
  - 去前缀：`platform-adapters/data-space` 下 52 个 src 文件与 16 个测试文件去掉 `lowcode-data-space-`（文件名与目录重复），`@module` 标签、`page-thin-baseline.json` 的键、`data-space-parent-result-preview.test.ts` 里的读文件路径、7 份文档同步。迁移共 96 个文件，258 个文件的导入由 `move-source-files.mjs` 改写。
  - 偏差：研读阶段估计 68 个 src 文件带前缀（实际 68 个 src+tests 之外另有 16 个测试，合计 84 个文件带前缀，其中 12 个是对话框/深度移动）；`services/workflow-designs.ts`（1018 行）归入迭代 5 与其他超 1000 行的文件一并处理；`WorkflowDesigns.vue`（998 行）低于 1000 行上限，不拆。归属已在 `code-placement.md` 登记。（早先记的 951、936 是只数非空行的错误度量。）
  - 基线：`placement-baseline.json` 四条规则全部为空。
  - 验证：`typecheck`、`lint` 退出 0；`verify:file-size`、`placement`、`arch`、`ai-codegen`、`page-thin`、`lowcode-contracts`、`root-layout`、`docs`、`class-model`、`ai-model`、`workflow-designs`、`pages-config` 均退出 0（重新生成了 ClassModel 与 lowcode 合同）；根 `test:run` 796 文件 13699 项全部通过。
- **迭代 5**：`verify-file-size` 上限 1200 → 1000（常量、基线 `limit`、测试用例的“恰好在上限”样本、`tools/README.md`）。按职责拆出 11 个新文件（行为不变，代码原样搬出；子代理完成，主线逐项复核）：
  - `spark-utils`：`FileLoader.ts` 1107 → 815，新增 `FileLoaderStorageBudget.ts`（缓存存储预算与驱逐，356 行）。
  - `spark-ai`：`build-dts-class-model-bundle.ts` 1103 → 667（`dts-bundle-shard-compaction.ts`）、`read-dts-class-model-bundle-json.ts` 1083 → 727（`dts-bundle-json-primitives.ts`、`dts-bundle-type-meta-reader.ts`）、`class-model-agent-adapter.ts` 1087 → 730（`class-model-agent-complete-result.ts`）。
  - `spark-data`：`dataset.ts` 1025 → 927（`dataset-page-data-tables.ts`、`dataset-snapshot-commit.ts`、`dataset-table-removal.ts`）；`DataSetSnapshotCommitOptions` 与 `dataset-history.ts` 重名被 `verify:class-model` 拦下，已改名 `DataSetVersionedSnapshotCommand`。
  - `spark-component`：`JsonTreeEditor.vue` 1027 → 916（`JsonTreeEditor.rows.ts`；`enrichRow` 由读 `props.schema` 改为经 `EnrichRowContext.schema` 传入，仍在 computed 内读取）。
  - 宿主：`workflow-designs.ts` 1017 → 608（`workflow-design-definition.ts`）、`useDevState.ts` 1022 → 922（`dev-state-node-form.ts`、`dev-state-ai-run-state.ts`）、`use-application-function-page.ts` 1000 → 928（`use-application-function-node-data.ts`）。
  - 未拆：`platform-adapters/data-space/view-design/design-session.ts`（1160）。约 730 行是必须留在类上的公开委派方法，另约 200 行是对 `#field` 与 `private` 方法的闭包；不改设计（把标量 `#field` 收进共享状态对象，或放宽约 35 个 `private` 可见性）就压不到 1000。先登记进 `file-size-baseline.json`，随后经 `plan-design-session-state.md` 把状态收进 `DesignSessionState` 压到 929 行并移出基线，现在基线只剩 `data-view.ts`。
  - 验证：`typecheck`、`lint` 退出 0；`verify:file-size`、`placement`、`arch`、`ai-codegen`、`page-thin`、`lowcode-contracts`、`root-layout`、`docs`、`class-model`、`ai-model`、`workflow-designs`、`pages-config` 均退出 0；根 `test:run` 796 文件 13699 项通过；`spark-data`、`spark-ai`、`spark-utils`、`spark-component` 的 `test:run` 退出 0。
- **迭代 6**：
  - 脚本别名：删除无消费者的 `verify:send-code-type-parity`（只剩历史度量文字引用），保留 `verify:send-code-parity`。
  - 根 `tests` 边界：核对了 64 个只导入包公共入口的根测试（`tests/ui` 41 个为主），它们依赖 `tests/support` 的挂载夹具与根 `vitest-setup`，并跨 `spark-component`、`spark-data` 验证绑定，搬进单包会丢夹具或要复制，不是无损移动，全部留在根 `tests/`；判断写入 `code-placement.md` 第 7 条。
  - 文档与度量：根 `README.md` 增加代码归属入口；`notes/ai-code-metrics.md` 补两条（本任务与“剩余大文件与度量”，后者此前缺条目）。`notes/README.md` 规则无需改。
  - 已执行（用户确认删除）：`状态：完成` 的 12 份 plan 已删除（`plan-blueprint-owner-lease`、`plan-blueprint-page-file-binding`、`plan-blueprint-workspace-split`、`plan-dataview-delegate-split`、`plan-design-session-split`、`plan-host-large-file-split`、`plan-lowcode-runtime-split`、`plan-package-large-file-split`、`plan-remaining-large-files`、`plan-repo-architecture-consolidation`、`plan-smartbid-ai-comparison`、`plan-spark-data-types-and-pure-split`）；其余 notes 里对它们的提及只是历史文字，`verify:docs` 通过。16 份来源不明的 `implementing` plan 未动。
  - 最终门禁：`pnpm run verify:dist`（含 `build:packages`、`typecheck`、`lint`、`verify:rules`）退出 0；`pnpm run test:all` 退出 0（根 796 文件 13699 项，spark-ai 310、spark-project-model 335、spark-component 227、spark-app 83，spark-data 与 spark-utils 同样通过）；`pnpm run build` 退出 0。
- **data-view.ts 门面例外**：设计会话收拢后文件大小基线只剩 `data-view.ts`（2993 行：代码 1877、注释 773、空行 343）。调研结论是不再按行数拆分：类有约 170 个公开成员，JSDoc 是 ClassModel 真源；第 1219 到 1745 行的 528 行委托装配块里只有约 90 到 100 行碰私有状态，状态收拢最多省 150 到 250 行；压到 1000 行要迁走约 2000 行公开方法，1148 个文件提到 DataView，按职责粗数调用点：编辑方法约 6100、主键与计算列约 2200、查询绑定约 630、读结果约 640、动作状态约 410，只有来源生命周期（186 处）、树（173 处）、查询保存静态方法（104 处）较小，三组合起来只能减约 100 到 150 行。用户确认作为已登记差距保留在基线，登记在 `code-placement.md`。
