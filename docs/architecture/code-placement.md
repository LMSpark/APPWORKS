# 代码归属地图

回答“新文件放哪、谁能依赖谁”。它是目录归属的唯一说明；五个代码层的业务语义见 [技术指南](technical-architecture-guide.md)，类和调用点见[源码落点](code-map/README.md)。与源码或门禁冲突时，以源码和 `pnpm run verify:placement`、`verify:arch`、`verify:root-layout`、`verify:file-size` 的结果为准。

## 顶层目录

| 目录 | 放什么 | 不放什么 |
|---|---|---|
| `src/` | 宿主应用：入口、壳、平台适配、业务页、跨域应用服务 | 通用运行时能力（沉到 `packages/`） |
| `packages/` | 10 个 workspace 包，按包合同对外只经 `exports` | 宿主业务、平台会话 |
| `backend-api-contracts/` | 后端端点、消费与行为的 wire 合同 | 前端实现 |
| `config/` | 导航登记、系统场景、页面配置、Schema、Agent 工作流、场景历史快照 | 代码 |
| `generated/` | 生成脚本产出的 ClassModel 运行时真源，不手改 | 手写内容 |
| `tests/` | 宿主与跨包集成测试（`app/`、`runtime/`、`ui/`、`scripts/`、`support/`） | 只依赖单个包公共入口的包行为测试（放进该包） |
| `tools/` | 被构建或验证流程复用的验证器、Vite 插件与基线 | 驱动维护流程的脚本 |
| `scripts/` | 构建、生成、发布、离线验证流程 | 可复用的校验器 |
| `docs/` | 跨包产品合同与操作指南 | 过程记录 |
| `knowledge/` | 排查指引与可复用工程规则 | 产品合同 |
| `notes/` | 研读、计划、台账、度量；过程证据，不是产品真源 | 合同 |

新增顶层条目必须先登记到 `tools/verify-root-layout.mjs`。`dist/`、`artifacts/`、`cache/` 是本地可重建产物，不入库。

## packages

依赖向下：`spark-utils`、`spark-json-document` → `spark-data`、`spark-project-model` → `spark-component`、`spark-app`；`spark-ai` 单独公开 `.`、`./agent`、`./class-model`。公共面变化时同步包 `exports`、TS paths、Vite 与 Vitest alias。

| 包 | 拥有 |
|---|---|
| `spark-utils` | 公共原语、HTTP、能力键 |
| `spark-json-document` | JSON 值与 Schema |
| `spark-data` | 数据空间、DataTable/DataView、owner adapter、编辑状态 |
| `spark-project-model` | 蓝图、页面工具、场景配置、调用生命周期 |
| `spark-component` | 标准组件、能力树、渲染与绑定 |
| `spark-app` | 应用壳、`RuntimeNavigation`、动态路由 |
| `spark-ai` | Agent、Workflow、ClassModel 内核 |
| `vite-plugin-spark-catalog` | 构建期组件扫描 |

包内规则：

- 测试放 `packages/<包>/src/tests/**`，不放包根 `tests/`、不与生产代码同目录。
- 单个目录的源文件超过 20 个就按职责分组；目录深度不超过 8（相对该包的 `src`）。
- 公共入口只经 `index.ts`，内部分组不改变包的公共面。

## 宿主 `src`

依赖方向，向右是被依赖方：

```text
views  ->  services  ->  platform-adapters/resources  ->  platform-adapters/api  ->  packages
```

`layout`、`components`、`composables`、`registries` 是壳层，只依赖下游，不被 `platform-adapters` 依赖。允许跳级向下，禁止反向。

| 层 | 放什么 | 禁止 |
|---|---|---|
| `views/` | 页面入口、业务域页面、页面专属 composable 与领域模型；`features/<域>/<子域>` 保持参考仓相对目录与入口文件名 | 直接导入 `platform-adapters/api`；新增 PascalCase 顶层目录 |
| `services/` | 跨域应用服务：项目切换、页面缓存、SSE、AI 轮次桥接、工作流设计、策划绑定 | 导入 `views`；承载单一业务域的逻辑（放进该域目录，如 `smart-bid/domain`） |
| `platform-adapters/resources/`、`data-space/`、`project/` | 资源、DataTable、owner 与设计会话适配，把正式服务合同装配进 SPARK Data | 导入 `views`、`services` |
| `platform-adapters/application-access/` | 应用路由范围、正式目录、应用选择和运行导航；系统菜单从页面登记投影 | 持有业务行或从页面登记授予权限 |
| `platform-adapters/tenant/`、`services/tenant/` | 企业目录模型装配，以及本企业默认项目和登录落点协调 | 以已选应用身份代替本企业目录范围 |
| `platform-adapters/page-delivery/` | 工具文件传输、文件 DataView、操作、发布和运行读取 | 从基础文件传输反向依赖页面运行装配 |
| `platform-adapters/api/` | wire 客户端：请求构造、响应解码、端点调用 | 导入 `resources` |
| `platform-adapters/` 根文件 | 供多个适配领域共享的认证、会话和请求客户端 | 业务页逻辑 |
| `layout/`、`components/`、`composables/` | 应用骨架、壳层组件、壳层组合式逻辑 | 业务页组件 |
| `registries/` | 由 `config/navigation`、`config/pages` 投影出的页面与场景登记 | 授权判断 |

工作流设计的归属：页面入口 `views/app/WorkflowDesigns.vue` 与其同名目录 `views/app/workflow-designs/` 承载页面与图编辑；`services/workflow-designs.ts` 解析 design.json 并只读 definition，`services/workflow-design-definition.ts` 由设计稿派生 `AgentWorkflowDefinition`；文件的编辑与保存走 `AgentWorkflowFiles` 投影 DataView，不由服务写文件。设计稿的解析与派生只放这两处，不在其他目录新增并行入口。

`platform-adapters/api` 与 `platform-adapters/resources` 是两层，不是重复：`resources` 导入 `api`，反向为零。

## 新文件放哪

按顺序问，命中即停：

1. 只依赖单个包的公共入口，且不含宿主概念？放该包，不放宿主。
2. 是 wire 请求或响应编解码？放 `platform-adapters/api/`。
3. 是把正式服务合同装配成 DataTable、DataView owner 或设计会话？放 `platform-adapters/resources/`、`data-space/` 或 `project/`。
4. 只属于一个业务域？放该域 `views/features/<域>/…` 下，页面专属逻辑与页面同域。
5. 跨多个业务域的应用级服务？放 `services/`。
6. 导航、壳、主题、布局？放 `layout/`、`components/`、`composables/`。
7. 测试？包行为测试进该包 `src/tests/`；宿主与跨包集成测试进 `tests/`。`tests/ui` 下的标准组件渲染与数据绑定测试虽然只导入包公共入口，但依赖 `tests/support` 的共享挂载夹具与根 `vitest-setup`，并跨 `spark-component`、`spark-data` 验证绑定，因此留在根 `tests/`；不依赖这些夹具的单包行为测试才放进该包。
8. 验证器、基线、Vite 插件？放 `tools/`；构建或发布流程？放 `scripts/`。

## 门禁与豁免

`pnpm run verify:placement`（已接入 `verify:rules`）检查：

| 规则 | 类型 | 说明 |
|---|---|---|
| `src/views` 顶层目录 kebab-case | 零容忍 | 参考仓遗留目录 `DataBaseManage`、`FileDataManager` 登记在 `tools/verify-placement.mjs` 的 `VIEWS_ROOT_EXEMPTIONS`；它们属于“参考仓相对目录原样落在 `src/views`”的约定，不搬迁 |
| `src/services` 不导入 `src/views` | 零容忍 | |
| `views/features/application/smart-bid/domain` 不导入 `platform-adapters` 与本域以外的 views | 零容忍 | 业务域领域层只依赖 `services` 与包；新业务域要建同类领域层，先在 `tools/verify-placement.mjs` 的 `DOMAIN_LAYER_DIRECTORIES` 登记 |
| `src/services/smart-bid` 不得重建 | 零容忍 | 该域领域逻辑已迁入 `smart-bid/domain` |
| 目录深度不超过 8 | 棘轮 | 存量见 `tools/placement-baseline.json` |
| 单目录源文件不超过 20 | 棘轮 | 不含测试与 `.d.ts` |
| `src/views` 不直接导入 `src/platform-adapters/api` | 棘轮 | 存量按文件登记 |
| 包内测试位于 `packages/<包>/src/tests/**` | 棘轮 | 存量按文件登记 |

棘轮基线只能缩小：新增违规会失败；整理后基线未收紧也会失败，用 `node tools/verify-placement.mjs --update` 收紧，它拒绝任何增长。不得放宽基线掩盖新增违规。

其余已有门禁：`verify:arch`（包依赖、跨包导入、宿主层向）、`verify:root-layout`、`verify:file-size`、`verify:page-thin`。

## 已登记差距

当前基线四条棘轮规则均为空：目录深度、单目录文件数、views 直连 api、包内测试位置没有存量。新增违规直接失败。views 需要 api 层的场景身份或编解码类时，经 `platform-adapters/resources` 下的合同入口读取（例如 `resources/application/catalog-scenario-identity`、`resources/data-space/design/data-space-design-contract`），不直连 api。

文件大小基线只剩一项：`packages/spark-data/src/data-view/data-view.ts`（2993 行）。它是 DataView 公开 API 的门面类，约 170 个公开成员，公开方法的 JSDoc 是 ClassModel 真源，必须留在类上；各职责的委托已拆到 `packages/spark-data/src/strategies/**`。再减行数只能改公开 API，而 1148 个文件提到 DataView，收益远小于成本，所以不再按行数拆分，作为已登记例外保留在基线里。若以后要动，按规约先写研读与方案并获批准。

测试文件另有一条行数棘轮：单个 `*.test.*` 不超过 1500 行（基线 `tools/file-size-baseline.json` 的 `testFiles`，只减不增，扫描 `tests/` 与各 `src`）。拆测试按主题放在同目录，文件名 `<原名>.<主题>.test.ts`，共享夹具放 `<原名>.fixtures.ts`；`vi.mock` 与 `vi.hoisted` 在每个测试文件里各写一份。基线内尚有的存量见该文件。

当前批次及验收证据见 [全仓架构与目录重规划](https://github.com/LMSpark/spark-view-vue/blob/eee6bd5de4faf17bbc122b2790de3fa8b65a520b/notes/plan-responsibility-based-directory-layout.md)。
