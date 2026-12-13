# SPARK AppWorks 构建管线

> 构建入口见根 `package.json`、`scripts/README.md` 和各包 `package.json`。ClassModel 的生成依据是源码声明与 JSDoc。

## 管线总览

AppWorks 是 pnpm 前端 monorepo，不编译、启动或部署服务端。

| 流水线 | 入口 | 作用 |
|---|---|---|
| 开发 | `pnpm run dev` | 启动 Vite；`/api` 代理到显式 `LOWCODE_GATEWAY_URL` |
| 前端生产 | `pnpm run build:fe` | 按清单 URL 配置选择独立发布或同源静态发布 |
| 包构建 | `pnpm run build:packages` | 按 workspace 依赖拓扑构建可发布包 |
| 完整构建 | `pnpm run build` | 依次执行包构建与前端构建 |
| 日常验证 | `pnpm run verify` | typecheck、Lint 与全部规则门禁 |
| 发布验证 | `pnpm run verify:dist` | 构建包后执行日常验证 |
| ClassModel | `pnpm run generate:class-model-surface` | 从源码投影 `generated/dts-class-model/` |

```text
Dev / build:fe / verify
  -> Vite 与 TypeScript alias 直接读取 packages/*/src

build:packages / publish:dry
  -> packages/*/dist

generate:class-model-surface
  -> generated/dts-class-model（本地 JSON 元数据，Git 忽略）
```

## 开发入口

开发态必须配置 gateway：

```powershell
$env:LOWCODE_GATEWAY_URL='http://127.0.0.1:8080'
pnpm run dev
```

变量缺失时 Vite fail-fast，防止 `/api` 被误发到未知宿主。浏览器产品代码继续只使用同源 `/api`。

## 包构建

`scripts/build-packages.mjs` 从 `packages/*/package.json` 推导依赖顺序，按需复用 `dist/.spark-build-stamp.json`。当前可发布主线为：

```text
spark-utils
  -> spark-json-document
  -> spark-ai
  -> spark-data
  -> spark-project-model
  -> spark-component
  -> spark-app
```

`vite-plugin-spark-catalog` 没有 build script，只作为工作区源码工具被消费。

## ClassModel 生成与发布

- `generated/dts-class-model/manifest.json` 与 `files/**/*.json` 是生成的模型元数据。清单索引类型和组件，分片提供对应的模型、属性、动作与 Schema。
- `.dts-manifest.json` 是增量生成索引。
- `semantic-gaps.json` 是语义覆盖审计。
- 静态发布和根测试命令通过 `scripts/ensure-class-model-bundle.mjs` 在缺清单时生成数据，并核对清单与分片完整性。源码声明变动后运行 `pnpm run generate:class-model-surface` 和 `pnpm run verify:class-model`。

浏览器执行时，宿主把清单的绝对 URL 交给 Worker。分片相对清单地址解析。未配置独立地址时，浏览器读取同源 `/dts-class-model/manifest.json`，Vite 插件负责开发映射及生产构建复制。只发布 `manifest.json` 和 `files/` 分片。增量缓存与语义诊断留在生成端。

独立发布时，在启动或构建前把 `VITE_CLASS_MODEL_MANIFEST_URL` 设为同源根路径或完整 HTTP(S) URL，例如 `/models/releases/v1/manifest.json`。此时 Vite 不挂载或复制本地 JSON。部署方应保证清单和分片属于同一发布版本，跨站读取需允许浏览器访问。版本应体现在路径中，清单查询参数不会自动传给分片。禁止在公开配置中写凭据。读取失败时保留错误，不能改读另一版本。

后续由后端托管 ClassModel 元数据的版本、发布与读取，浏览器继续通过清单 URL 加载并执行模型查询。迁移前需确认源码与元数据版本的对应关系、访问范围和撤回规则，分别验证已开实例与新实例。独立静态发布只能验证 URL 加载方式，后端托管仍待服务合同和实际回读确认。

## 发布

`scripts/publish-packages.mjs` 先执行包构建，再按依赖顺序运行 `pnpm publish`，确保 `workspace:*` 被正确替换。

```bash
pnpm run publish:dry
pnpm run publish:packages
```

发布前至少运行：

```bash
pnpm run typecheck
pnpm run lint
pnpm run test:all
pnpm run verify:rules
pnpm run build
pnpm run publish:dry
```

## 可清理与不可清理

根目录和各包的 `dist/` 构建产物、ESLint 缓存及 pnpm 安装的依赖通常可以重建。清理前按[工作区与 Git 安全](../AGENTS.md#3-工作区与-git-安全)核对使用方、恢复点和取证用途。

历史验证可能把原始回执、失败记录和独有草稿保存在 `node_modules/.cache/`、`node_modules/.vite/` 或构建目录中。重装依赖无法恢复这些文件。混合目录只移除已核实的副本，遇到指向主仓的目录联接时不得沿联接删除目标。

清理构建产物时须保留以下项目文件。

- `backend-api-contracts/`
- `config/agent-workflows/`
- 源码、测试和公共包 manifest

主仓依赖缺失时，先核实本地取证原件已保全，再执行 `pnpm install --frozen-lockfile` 恢复依赖。

### 回放历史验证

历史导出按需恢复。回放前先查原始回执，确定当时的候选版本、修改过的文件和执行目录。不要在保留原件的目录里直接解包或重装。

1. 用 `git log --format=%B --fixed-strings --grep=AppWorks-Selective-Recovery-V2` 查找分批清理的恢复清单。按提交说明解码，按原导出路径汇集各批记录。同一目录可以包含来自多次提交的文件。
2. 在主仓内的临时验证目录按清单从对应提交提取文件，按记录处理换行，复核文件数、字节数和 SHA-256。保留的候选差异、补丁和原始回执单独核对。恢复用的提交只证明所列文件的来源，候选身份仍以当次取证为准。
3. 用该候选的根清单、各包清单、工作区配置、锁文件和补丁，按指定的 pnpm 版本执行 `pnpm install --frozen-lockfile`。若需复现安装脚本生成的启动文件，可在全新目录执行 `pnpm --config.side-effects-cache=false install --frozen-lockfile`。曾借用主仓依赖的验证目录应先核对当时的依赖版本和联接目标。
4. 核实实际加载路径和版本后再回放。回放结果与历史证据分别记录。结束后按本节清理临时目录和借用的联接，保留独有原件。
