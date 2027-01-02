# 脚本目录索引

`scripts/` 存放面向仓库维护的命令行脚本，主要负责前端开发、构建、发布和验证，不承载运行时业务逻辑。

## 编译流水线（分层）

```text
开发 (pnpm run dev)
  Vite dev (alias → packages/*/src；/api 代理到 LOWCODE_GATEWAY_URL)

前端生产 (pnpm run build:fe)
  ensure:class-model-bundle → vite build (根应用；不预构建 packages dist)

完整发布 (pnpm run build)
  build-packages.mjs → build-frontend.mjs

npm 包 (pnpm run build:packages)
  build-packages.mjs → 按依赖拓扑串行构建 packages/* (vite JS + tsc/vue-tsc .d.ts)
  默认跳过未变更包（dist/.spark-build-stamp.json）；--force 全量重建

日常门禁 (pnpm run verify)
  typecheck → lint → verify:rules（alias 指向 packages/*/src，无需 dist）

发布/产物门禁 (pnpm run verify:dist)
  build:packages → typecheck → lint → verify:rules

ClassModel 编译 + 运行时 (generate:class-model-surface)
  L1：emit 前 mtime 规划 → manifest 全未变则跳过 emit+投影（~3s）；否则内存 emit → 仅 changed shard 投影
  诊断：node --import tsx scripts/generate-dts-class-model.mjs --plan-only
  → generated/dts-class-model/*.json
  → 浏览器 Worker (Comlink) 按需 fetch manifest/shard
  → refreshBundle 可触发 --model 增量编译 + loader.reload()
  详见 docs/build-pipeline-audit.md §五（官方 TS incremental / createIncrementalProgram）

组件变更前查源码配置页（在仓库根目录运行）
  pnpm run generate:class-model-surface
  pnpm run inspect:component-consumers r-table
  pnpm run inspect:component-consumers r-table --retire
  pnpm run inspect:component-consumers r-table --version 0.4.5
  pnpm run inspect:component-consumers r-table --retire-version 0.4.5
  --retire 逐处列出整个类型的停用候选。--version 按节点 props.requiredComponentVersion 精确比较给定的候选版本。
  --retire-version 只核对指定版本。review.retiringPages 列出显式命中版本的配置，otherVersionPages 列出锁定其他版本的配置。
  同一文件可在两组出现，逐处按 pointer 核对 retirement 或 other-version。其他版本仍须重开核实际采用。
  未锁版、无效声明、Vue 及动态来源仍需复核。先核宿主默认版和并存版、发布记录与在途引用，不能据此直接撤版。
  review.affectedPages 列出停用涉及、要求无效或版本冲突的配置文件，unpinnedPages 列出未锁版本的配置文件。
  同页多处引用可同时进入两组。version-match 仅表示该处版本一致，仍需复核属性、事件、动作及真实发布范围。
  指定变更时，上述两组、源码候选或动态选择任一非空返回 2，交页面责任方处理。目录缺项或执行失败返回 1。
  无变更参数仅盘点。退出 0 不代表可停用。
  按类型精确匹配 src/**/rule.json，包括自定义面板嵌套对象。用文件 SHA-256 和 JSON Pointer 回到原位置，
  排除同名业务对象，逐一复核 props、事件和变更前后的页面行为。命令只输出成员名，目录缺项仍列引用并退出 1。
  sourceReferences 列出 src 下 Vue 模板、脚本节点及 h/createVNode 的候选位置，conditional 需核实际分支。
  unresolved 只列未解析的动态选择，不能计入指定类型命中。目录缺项时无法据此还原原组件导出名。
  vueRegistration 按 vue-pages.json 逐入口列出直接或间接消费者 consumers 与动态待核项 pending，两者可重叠。保留隐藏入口及 identityHost，登记无效或源码缺失时中止。静态引用不能证明个人授权。
  indirectReferences 沿 Vue 标签、:is 及 h/createVNode 的本地组件引用反查上游，支持相对路径、@/、顶层常量别名和短横线标签。
  解析具名转发、先导入再导出和固定路径的 defineAsyncComponent 函数或 loader 选项，仅计实际使用。
  星号转发不含默认导出。各路径可证实为同一来源才合并，循环、缺失、歧义和运行时加载目标列入 unresolved，纯类型转发不作为组件。
  每个间接文件保留一条最短路径，按 file、line 找调用位置，沿 via 逐层查至 sourceReferences。直接命中不重复计算。
  packageVersion 取本地组件包。远端页面、不能静态解析的转发、复杂加载器和运行时拼接需另核，不能据此确认线上版本或批准停用。

ClassModel 全量门禁 (verify:class-model:full)
  generate:class-model-surface → verify-class-model-guide-json-schema.mjs → verify:class-model → typecheck
  （读 packages/*/src，无需先 build:packages）
```

**关键约定**

- 根 `vite.config.ts` 通过 alias 指向 `packages/*/src`；日常 dev / `build:fe` **不需要**先 `build:packages`。
- `packages/*/dist` 仅服务 npm 发布与消费者；`publish:packages` 会先跑 `build-packages`。
- 编译期 `.d.ts` 仅在内存存在（虚拟前缀 `class-model-emit/`）；落盘 manifest 键与 shard 使用源码 repo 相对路径（`packages/.../foo.ts` → `files/packages/.../foo.ts.json`）；产物目录为 `generated/dts-class-model/**/*.json`。
- `generated/dts-class-model/` 存放由源码生成的 JSON 元数据，Git 忽略。浏览器通过清单 URL 读取。未配置 `VITE_CLASS_MODEL_MANIFEST_URL` 时，Vite 插件在开发和生产构建时准备同源静态数据。
- 清单版本 2 按文件登记 `sha256`。对分片 JSON 解析后按原属性顺序执行 `JSON.stringify`，取 UTF-8 的 SHA-256 小写十六进制。服务可调整空白，须保留属性顺序、分片相对路径与同版内容。浏览器需要支持 Web Crypto 的安全上下文，如 HTTPS 或 localhost。
- 升级时先运行 `pnpm run generate:class-model-surface`，将清单、分片与匹配的 Worker 同版交付。独立部署宜使用版本目录，原页面保留原目录。旧版清单、摘要缺失或内容冲突时停止加载，恢复同版后刷新目录。
- `ensure:class-model-bundle` 在 manifest 缺失时 generate，并 `assertClassModelBundleComplete` 核对分片内容。增量基线失配时全量重建，指定文件生成遇到失配则须先全量恢复。
- ClassModel 运行时知识在 Web Worker 内按需加载；编译 refresh 见 `scripts/lib/class-model-knowledge-refresh.mjs`。
- 本仓构建不依赖或启动低代码 Java 源码；`LOWCODE_JDK17_ROOT` 仅供合同生成脚本读取 Controller 来源，调用方必须按只读方式使用。

## 目录内容

- `build-shared.mjs`：`runCommand` 与构建路径常量。
- `build-frontend.mjs`：根 Vite 生产构建。
- `build-packages.mjs`：workspace 包拓扑构建（`--only pkg1,pkg2` / `--dry-run`）。
- `rewrite-declaration-suffixes.mjs`：包构建后为 dist 相对导入补上唯一 `.js` 后缀，供 NodeNext 消费。
- `publish-packages.mjs`：构建并发布 `@spark-appworks/*`。
- `verify-model-convergence-offline.mjs`：模型收敛离线验收。
- `generate-dts-class-model.mjs`：ClassModel 编译（内存 emit → JSON bundle；`--model` 增量）。
- `lib/class-model-knowledge-refresh.mjs`：Node 宿主 refreshBundle 回调（触发 targeted compile）。
- `lib/class-model-bundle-assert.mjs`：guide manifest + shard 完整性；`assertClassModelGuideExecutableSchemas` 供全量门禁。
- `verify-class-model-guide-json-schema.mjs`：`verify:class-model:full` 的 jsonSchema-only 校验。
- ClassModel 编译期 TS API：`packages/spark-ai/src/class-model/class-model/bundle/build-index.ts`（禁止浏览器 import）。

## 编译管线调试

关键步骤已埋 `buildDebugBreak()`（`scripts/lib/build-debug.mjs`）。**仅**在 Cursor/VS Code 通过调试器启动（Node inspector 已附加）时才会在 `debugger` 处停住；日常 `pnpm run build:*` 不受影响。

**推荐用法**

1. 打开 **Run and Debug**（复制 `.vscode/launch.json.example` → `.vscode/launch.json`）。
2. 选择配置，例如 `Build: packages (dry-run)` 或 `Build: ClassModel generate (full)`。
3. F5 启动；在 `[build-trace]` 日志对应步骤自动断点，或在脚本里自行加 IDE 断点。

| Launch 配置 | 对应流水线 |
|-------------|-----------|
| `Build: packages (dry-run)` | 拓扑顺序，不实际编译 |
| `Build: packages (force, spark-utils)` | 单包强制重建 |
| `Build: frontend pipeline` | ensure bundle → vite build |
| `Build: ensure ClassModel bundle` | manifest 检查 / generate / assert |
| `Build: ClassModel generate (full)` | 内存 emit → JSON bundle |
| `Build: vite build (root FE only)` | 仅根 Vite 生产构建（含 closeBundle 拷贝） |
| `Attach: Node (port 9229)` | 终端 `node --inspect-brk=9229 scripts/...` 后附加 |

仅看步骤日志、不断点：`SPARK_BUILD_TRACE=1 pnpm run build:packages`

## 放置原则

- 需要被仓库维护者显式执行的脚本放这里。
- 脚本以“可重复执行”和“命名可识别”为优先，避免出现语义不清的临时文件名。
- 一次性试验脚本如果要长期保留，应转成可维护的验证脚本；否则应删除。
- 本地调试、个人环境切换、恢复包、缓存、一次性视频/演示生成脚本不要提交到仓库。

## 根 package.json 脚本分组

| 前缀 | 用途 | 说明 |
|---|---|---|
| 无前缀 | `dev`、`build`、`typecheck`、`lint`、`preview`、`test`、`verify` | 日常入口；`verify` 含 typecheck、lint、`verify:rules`，不含全量测试 |
| `build:*` | `build:fe`、`build:packages`、`build:check` | 前端生产构建、包构建、构建自检 |
| `generate:*` / `ensure:*` | ClassModel 生成面、lowcode 合同账本 | 生成物只通过这些命令刷新，不手改 `generated/` |
| `typecheck:*` / `lint:*` | 严格模式、各包范围、自动修复 | 阶段验收用根命令，包变更补 `:packages` |
| `test:*` | `test:run` 根用例、`test:all` 含各包、`test:packages*`、`test:foundation:run` | 全量根测试约 16 分钟；日常用 `pnpm exec vitest run <路径>` 定向 |
| `verify:*` | 架构、依赖、页面配置、AI 代码规则、文档、仓根结构、ClassModel、合同对齐等门禁 | `verify:rules` 串联全部结构门禁；`verify:dist` 在其前加包构建 |
| `publish:*` | 包发布与演练 | 仅发布流程使用 |
| `search:*` | 值噪声检索 | 排查辅助 |

新增脚本先按此分组命名；新增顶层目录或文件须同步 [tools/verify-root-layout.mjs](../tools/verify-root-layout.mjs) 的登记。

### 公共包重构的跨层验收

`pnpm run verify:cross-layer` 分别用包和消费者各自的 Vitest 配置执行原保存批次回归。包内验证 DataSet 返回的公开日志投影，根应用验证报表保存失败后保留后续编辑。此配对已接入 `verify:rules`。

对其他合同运行 `pnpm run verify:cross-layer <包内测试文件> <实际消费者测试文件>`，传入仓根相对路径。两端可位于不同包，消费者也可位于根应用。选择与变更相关、可完整执行的测试文件。日志逐层报告通过数和收集数，两层均有实际通过用例且无跳过、失败或未处理异常才通过。默认报表用例只证明其覆盖的合同。

例如，修改页面调用的场景输入时，同时验证 PageRuntime 实例和路由传入的参数能否到达正式查询 owner。

```sh
pnpm run verify:cross-layer packages/spark-project-model/src/tests/page-runtime.test.ts tests/runtime/page/runtime/page-scenario-inputs.test.ts
```
