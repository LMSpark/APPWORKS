状态：完成

# 计划：拆分负载下耗时最长的 14 个测试文件，并加测试文件行数棘轮

## 1. 业务与目标

- 业务输入：用户在"按总方案持续迭代"中选择处理超大测试文件，范围限定为"历史上负载下会超时的那几个，用实测耗时选"，名单取实测耗时 ≥17 秒的 14 个文件，拆法逐文件定，并加 1500 行棘轮。
- 业务输出：这 14 个文件拆成按主题划分的多个较小文件，用例总数与断言不变；新增测试文件行数门禁。
- 不做：不改任何生产代码；不改用例语义、断言、mock 行为；不加 `vi.setConfig` 之类放宽超时的写法；不提高 `testTimeout`；不改 `vitest.config.ts`。

## 2. 实测依据（只读测量，未改文件）

对 32 个超过 1000 行的测试文件执行 `pnpm exec vitest run <文件> --reporter=json`，退出码 0，全部通过。耗时是 vitest 并行执行时的单文件起止墙钟，包含 CPU 争用，只用于比较相对大小。`testTimeout` 为 15 秒，`hookTimeout` 为 60 秒。

| 文件（路径相对仓库根） | 行数 | 耗时 | 用例 | 单例最慢 |
|---|---|---|---|---|
| tests/runtime/page/design/native/data-space-design-page.test.ts | 8426 | 600 秒 | 393 | 10.4 秒 |
| tests/runtime/page/database/catalog/table-and-view-page.test.ts | 2553 | 115 秒 | 85 | 3.8 秒 |
| tests/runtime/page/api-provider/api-pages.test.ts | 1164 | 107 秒 | 72 | 4.6 秒 |
| tests/runtime/page/structured-config/workflow/workflow-design.test.ts | 1054 | 102 秒 | 94 | 11.5 秒 |
| tests/runtime/auth-nav/data-space/metadata/chain/data-space-chain.test.ts | 1153 | 62 秒 | 58 | 13.7 秒 |
| tests/runtime/page/design/native/query-preview/data-space-query-preview.test.ts | 1025 | 52 秒 | 74 | 7.9 秒 |
| tests/runtime/page/design/native/fields/data-space-field-edit.test.ts | 1340 | 47 秒 | 193 | 6.3 秒 |
| tests/runtime/page/dictionary/dictionary-catalog.test.ts | 1003 | 32 秒 | 51 | 6.3 秒 |
| tests/runtime/application/report/report-management-page.test.ts | 1032 | 30 秒 | 40 | 2.1 秒 |
| tests/app/features/application/application-function-management/application-function-page-entry.test.ts | 1471 | 29 秒 | 66 | 1.7 秒 |
| tests/runtime/page/design/native/model/data-space-model-source-edit.test.ts | 2118 | 24 秒 | 193 | 0.4 秒 |
| tests/app/dev/use-dev-state-page-data-history.test.ts | 1981 | 23 秒 | 183 | 0.6 秒 |
| tests/runtime/auth-nav/data-space/metadata/metadata.test.ts | 1350 | 18 秒 | 81 | 8.3 秒 |
| packages/spark-ai/src/tests/class-model/read-dts-class-model-bundle-json.test.ts | 1524 | 17 秒 | 26 | 2.2 秒 |

已知限制，必须如实对待：

- 单例本身慢的用例（`data-space-chain` 单例 13.7 秒、`workflow-design` 11.5 秒、`data-space-design-page` 10.4 秒）不会因拆文件变快。拆分只让 vitest 把同一文件的用例分到不同 worker，降低整文件占用一个 worker 的时间和负载下撞超时的概率。单例慢的根因另议，不在本计划。
- `excel-import-formal-editor` 不足 1000 行，未进测量，不在本计划名单。
- 耗时是一次性测量，不是稳定基准。验收不以"耗时必降"为条件，以行数、用例数和绿灯为准，耗时只做前后对照记录。

## 3. 拆法（逐文件，切点在实施时按实际 describe 与共享 helper 核实）

通则：

- 拆出的文件放在原文件同一目录，文件名 `<原名>.<主题>.test.ts`；公共 mock、夹具和辅助函数放同目录 `<原名>.fixtures.ts`（或沿用已有 helpers 文件），不导出到别的目录。
- 用 `vi.mock` 的文件，提升到 `vi.mock` 工厂的变量必须随各文件各自声明；`vi.mock` 路径相同的工厂不跨文件共享，避免提升顺序问题。
- 每个拆出文件的 `describe` 标题保持原文，保证用例名不变，便于前后对账。
- 前后对账：拆前先用 `--reporter=json` 导出全部用例全名，拆后合并比对，用例名集合必须完全一致。

逐文件：

1. `data-space-design-page.test.ts`：开头 59 行是共享前言；顶层 9 个块：数据处理（60~361）、缓存重开（362~390）、文件模型工作区（391~740）、布局重建入口（741~1846）、图布局持久化（1847~2715）、设计入口（2716~7970，约 5250 行，是最大块）、图迁移（7971~8171）、元数据失效归属（8172~8392）、末尾 1 个独立 it。先按顶层块拆成 8~9 个文件；"设计入口"块内部再按其嵌套 describe 拆成若干文件，每个目标不超过 1500 行。前言抽成 fixtures。
2. `table-and-view-page.test.ts`：前言 220 行，其后单一 `describe`（221~2553）。按嵌套 describe 或用例主题拆成 2 个文件。
3. `api-pages.test.ts`：前言 124 行，主 describe（125~1047），末尾 5 个独立 it（1048~1164，写入 unknown 与回执主题）。拆成"主流程"与"回执与删除"两个文件。
4. `workflow-design.test.ts`：前言 71 行，主 describe（72~987），末尾 2 个独立 it（988~1054，命令视图复用）。拆成 2 个文件。
5. `data-space-chain.test.ts`：前言 256 行，先有 1 个 it（257~290），主 describe（291~935），Plan 后续 describe（936~1153）。拆成"主链"与"Plan 后续"两个文件，开头那条 it 随主链。
6. `data-space-query-preview.test.ts`：前言 28 行，单一 describe（29~1025）。按用例主题拆成 2 个文件。
7. `data-space-field-edit.test.ts`：两个顶层 describe（47~145、146~1340），拆成 2 个文件。
8. `dictionary-catalog.test.ts`：前言 191 行，单一 describe（192~1003）。按用例主题拆成 2 个文件。
9. `report-management-page.test.ts`：三个顶层 describe（122、293、837）加末尾 2 个 it，拆成 2~3 个文件。
10. `application-function-page-entry.test.ts`：前言 398 行，五个顶层 describe（399、660、1051、1161、1300）。拆成 3 个文件。
11. `data-space-model-source-edit.test.ts`：六个顶层 describe（80、128、215、347、909、1013）。拆成 3 个文件，"347~908"块（约 560 行）单独成文件。
12. `use-dev-state-page-data-history.test.ts`：前言 269 行，单一 describe（270~1981）。按嵌套 describe 拆成 2 个文件。
13. `metadata.test.ts`：前言 184 行，单一 describe（185~1350）。按嵌套 describe 拆成 2 个文件。
14. `read-dts-class-model-bundle-json.test.ts`：前言 48 行，单一 describe（49~1524），共 26 例。拆成 2 个文件。

下限：每个拆出文件不低于约 300 行，避免碎片化；上限：1500 行。若某文件的共享状态使拆分必须复制超过 80 行前言，则该文件只抽夹具、不拆用例，并在结果里记录。

## 4. 门禁

- 在 `tools/verify-file-size.mjs` 中增加测试文件分支：对 `tests/`、`src/**` 与 `packages/*/src/**` 下的 `*.test.ts` 用 1500 行上限，基线登记在 `tools/file-size-baseline.json` 的 `testFiles` 段，只缩小不增长。
- 现有生产文件 1000 行规则与 `data-view.ts` 登记不变，`--update` 仍只收紧。
- 拆完后仍超过 1500 行的测试文件（预计包括 `dev-state-page-file-closed-loop`、`table-and-view-page` 若不拆、`runtime-api`、`data-space-model-source-edit` 若不拆等，以实际测量为准）登记入基线。
- 更新 `docs/architecture/code-placement.md` 的"已登记差距"一节，说明测试文件新增 1500 行棘轮及其基线。

## 5. 验证计划

1. 改前基线：`pnpm run typecheck`，记录结果；导出 14 个文件全部用例全名。
2. 每拆一个文件：对该文件的拆出集合运行 `pnpm exec vitest run <各文件>`，合并用例名与拆前比对一致。
3. 全部拆完：`pnpm run typecheck`、`pnpm run verify`（含 lint 与 `verify:rules`）、`pnpm run verify:file-size`、根 `pnpm run test:run`、含包的 `pnpm run test:all`。
4. 对照记录：用同一份 JSON 报告重测这 14 个文件拆后的总耗时与最大单文件耗时，写入结果段，如实报告升降。
5. 若整体 `test:run` 因负载超时，只对失败文件单独重跑并如实记录，不把重跑绿灯当成全量通过。

## 6. 风险

- `vi.mock` 提升与共享可变状态：拆后各文件独立模块图，原文件内跨用例共享的 `let` 状态要确认不依赖用例顺序。
- 用例顺序依赖：若发现用例依赖前一用例副作用，停下并报告，不改断言。
- 路径别名与 `?raw` 等相对导入：拆出文件在同目录，相对导入不变；移到 fixtures 的辅助函数引用相对路径要核对。
- `verify:placement` 每目录 20 文件上限：`tests/runtime/page/design/native/` 等目录拆后文件数可能逼近 20，实施前先数；超限则建子目录并用 `scripts/move-source-files.mjs` 迁移。
- 不是产品行为变更，不涉及 DataTable/DataView、权限或回读证据；不需要 ClassModel 再生成。

## 7. 范围外与未验证项

- 不处理单例本身慢的原因；不处理 `excel-import-formal-editor`；不处理 1000~1500 行之间的其余测试文件；不 push。
- 耗时改善是否实现，以拆后实测对照为准，目前未验证。

## 8. 实施结果（2026-12-04）

- 14 个文件拆成 38 个测试文件加 15 个夹具模块（data-space-design-page 放入子目录 design-page/，其余同目录）。用例全名与拆前基线逐一比对一致，14 个目标合计 1,609 项（含 ead-dts 26 项）。
- 偏差：pplication-function-page-entry 多一个 .mock-state.ts，避免 i.mock 工厂与夹具循环引用；use-dev-state-page-data-history 的 mock 工厂改为懒加载夹具；data-space-design-page 里 esolve(__dirname, ...) 路径多一层 ../。ead-dts 的拆分同步改了 package.json 的 erify:class-model 和两份 spark-ai 文档里的文件引用。
- 门禁：erify-file-size 新增测试文件 1500 行棘轮，基线 6 项（dev-state-page-file-closed-loop 3440、untime-api 2524、scenario-view-file 1827、query-save-validation 1689、spark-page-renderer-binding 1554、design-session 1538）。
- 验证：pnpm run verify 退出 0；根 	est:run 820 文件 13,701 项通过；spark-ai 包 35 文件 310 项通过。
- 未验证：拆后的负载耗时没有在同一条件下与拆前对照。全量并行下最大单文件为未拆的 excel-import-formal-editor（约 204 秒）和 design-page 各块（最大约 164 秒，拆前该文件 600 秒）。
- 未处理：dev-state-page-file-closed-loop 等仍超过 1500 行的测试文件已登记基线，未拆。

## 9. 追加：excel-import-formal-editor 拆分（2026-12-04）

- 原文件 922 行、61 例，单独运行约 48 秒，全量并行下约 204 秒。按主题拆成 4 个测试文件（layout-and-host 19 例、eference-selector 10 例、	argets-and-nodes 19 例、scheme-and-rules 13 例）加 .fixtures.ts 与 .state.ts。用例全名与拆前基线逐一一致（61/61，缺失、多出、失败均为 0）。
- 偏差：i.mock 工厂依赖的 state 与初始化探针放在不导入页面的 .state.ts，测试文件静态导入它，避免夹具与被 mock 模块互相等待；4 个 i.mock 工厂在每个文件各写一份。
- 验证：同目录 semi-structured 34 文件 429 项通过；pnpm run verify 退出 0；
oUnusedLocals 复查发现 eference-selector 多一个未用导入并已删除，新文件无其他未用项。
- 根 	est:run 823 文件 13701 项，3 项在满载下失败：pi-pages.providers-and-receipts 的 Timed out in waitFor!（1 项）和 data-space-design-page.entry-source-binding 的单例超时（2 项，约 10.3~11 秒）。这两个文件不是本轮改的，单独重跑 2 文件 61 项全部通过。结论：满载下这批重用例仍会因超时波动，拆分没有消除这一点。
- 耗时：本轮全量并行里最大文件是 design-page 各块（约 169~192 秒），excel-import 4 个新文件都不再进最大的四项；与拆前同条件对照没有做，拆分的并行收益未被证明。
