# SPARK AppWorks

> SPARK 融合平台的应用工场，面向 Vue 3 和 Element Plus，内置数据视图、权限策略和受约束的 AI 配置生成能力

**AppWorks 现行项目策划**从[新项目计划树](notes/plan-tree/00-appworks-plan.md)进入。[完整策划资料](docs/architecture/appworks-project-planning/README.md)覆盖多租户应用建设、发布、运行与运维。

[![TypeScript](https://img.shields.io/badge/TypeScript-6.0-blue.svg)](https://www.typescriptlang.org/)
[![Vue 3](https://img.shields.io/badge/Vue-3.5-brightgreen.svg)](https://vuejs.org/)
[![Vite](https://img.shields.io/badge/Vite-8.0-646CFF.svg)](https://vitejs.dev/)

## 适合什么场景

- 配置驱动的后台页面、运营平台、管理系统
- 表格、表单、树形编辑、主从联动等复杂页面编排
- 需要统一权限策略、数据模型和页面配置体系的团队

## 为什么不是另一个 JSON 表单生成器

- 页面绑定围绕 DataSet 和 DataView 组织，不只是把字段渲染出来
- 权限控制覆盖字段、动作和页面模式，而不是零散地写在组件里
- 内置树数据、聚合、计算列、跨表联动等企业后台常见能力
- 配置系统、脚本沙箱和 AI 配置生成可以接到同一条工作流里

## 为什么不主打生成代码

- AI 通过 PageTool 编辑 `rule.json`、`script.js`、`style.css`；数据视图配置由明确 scenarioId 的 ScenarioViewFile 编辑并保存到场景 `pagedata.json`
- 生成结果进入固定运行时解释执行，可靠性依赖平台内核，而不是依赖每次生成的偶然正确性
- 配置天然更适合做结构校验、依赖校验、权限校验、回滚和审计
- 对企业场景来说，可控、可验证、可维护，比“多生成一些代码”更有价值

## 5 分钟内先看到什么

```bash
# 1. 克隆仓库
git clone https://github.com/LMSpark/APPWORKS.git SPARK_AppWorks
cd SPARK_AppWorks

# 2. 安装依赖
pnpm install

# 3. 启动前端
pnpm run dev
```

开发代理必须读取 `LOWCODE_GATEWAY_URL`；Bash 可写为：

```bash
export LOWCODE_GATEWAY_URL='http://127.0.0.1:8080'
```

PowerShell 可写为：

```powershell
$env:LOWCODE_GATEWAY_URL='http://127.0.0.1:8080'
```

也可将同一变量写入 `.env.local`。

- `pnpm run dev` 只启动 Vite；开发态同源 `/api` 由 `LOWCODE_GATEWAY_URL` 代理到 lowcode-jdk17 gateway。
- AppWorks 不编译、启动或部署服务端，也不保存平台密钥。

## 核心特性

- **类型安全** - TypeScript 严格模式，能力键、页面配置和数据模型都有明确类型边界
- **配置驱动** - 基于页面结构配置和数据配置搭建复杂页面，而不是散落的命令式代码
- **稳定运行时** - AI 负责生成受约束配置，固定渲染链负责解释执行，降低生成不确定性
- **权限内建** - 页面模式、字段可见性、字段可编辑性和动作权限统一收口
- **数据视图模型** - DataSet、DataView、TreeManager、计算列和聚合面向真实业务页面
- **能力系统** - 基于 Symbol 和上下文契约的松耦合组件通信，支持延迟绑定
- **插件和扩展** - 可以接入 Element Plus、VxeTable 和自定义组件注册体系
- **工程纪律** - pnpm workspace、严格 lint/typecheck、Vitest 测试和约束化提交流程

## 📦 包结构

```
packages/
├── spark-ai/                    # 🤖 AI 运行时（Function Calling 会话、DTS ClassModel 知识、页面编辑工具）
├── spark-app/                   # 🏗️ 应用层基础设施（路由、认证、宿主配置、插件系统）
├── spark-approval/              # 审批办理的候选人、分支与后继条件
├── spark-batch/                 # Excel 版式与转换、PDF 规则与任务恢复
├── spark-component/             # ⚙️ 组件核心系统（注册表、能力管理、上下文、页面渲染器）
├── spark-data/                  # 📊 数据空间（DataSet、DataView、TreeManager、关系与聚合）
├── spark-files/                 # 单文件派发、原字节核验与快照
├── spark-json-document/         # 🧾 结构化 JSON 文档与树数据基础
├── spark-numbering/             # 业务编号分段、日期与序号区间
├── spark-page-delivery/         # 页面发布清单、快照核验与恢复
├── spark-process/               # 工作流与审批的流程图布局和编辑
├── spark-project-model/         # 📄 项目蓝图、PageTool、ScenarioViewFile 与 PageRuntime
├── spark-reference-data/        # 字典定义、候选字段与条目保存
├── spark-report/                # 报表版本、模型绑定与保存回读
├── spark-utils/                 # 🛠️ 共享工具（Logger、HTTP、能力键、基础类型）
└── vite-plugin-spark-catalog/   # 组件扫描配置与命名工具
```

- 运行时主线：`spark-app` + `spark-component` + `spark-data` + `spark-project-model`；平台/会话/wire 适配由 `src/platform-adapters` 与 `backend-api-contracts` 承接
- AI 主线由 `spark-ai` 在浏览器执行，通过清单 URL 获取 ClassModel 元数据，并通过治理后的平台 adapter 消费能力。
- 公共基础：`spark-utils`
- 目录索引： [packages/README.md](packages/README.md) 、 [scripts/README.md](scripts/README.md) 、 [tools/README.md](tools/README.md)

## 仓库方案树

```text
SPARK_AppWorks/
├── src/                              # 应用入口、平台适配、服务与业务页（归属见 docs/architecture/code-placement.md）
├── packages/                         # 15 个运行与建设包及 1 个目录构建插件
├── tests/                            # 应用、运行时、脚本、组件与治理回归
│   └── support/fixtures/             # 长期测试夹具
├── config/
│   ├── navigation/
│   ├── pages/
│   ├── schemas/
│   ├── agent-workflows/
│   └── history/                      # 正式场景历史能力，不是过程备份
├── backend-api-contracts/            # 后端端点、消费与行为合同
├── generated/dts-class-model/        # 本地生成的模型元数据，Git 忽略
├── tools/                            # Vite 插件和治理验证器
├── scripts/                          # 构建、生成、验证与发布流程
├── docs/
│   ├── architecture/
│   ├── guides/
│   └── smart-bid/
├── knowledge/                        # 可复用 AI 工程规则
├── notes/
│   ├── data-space-retirement-ledger.md
│   └── ai-code-metrics.md
├── public/ / patches/                # 正式静态资源与依赖补丁
└── .cursor/skills/ / .codex/         # 随项目保留的 AI/环境配置
```

ClassModel 的 JSON 由源码声明和 JSDoc 生成。默认使用同源 `/dts-class-model/manifest.json`。独立发布时，在开发或构建前配置 `VITE_CLASS_MODEL_MANIFEST_URL`，浏览器按该 URL 加载。生成与验证见[构建管线](docs/build-pipeline-audit.md#classmodel-生成与发布)。

`backend-api-contracts/` 是正式入库输入。清理 `dist/`、`artifacts/`、缓存及日志前，先区分可再生产物和独有取证原件。

## 快速开始

```bash
# 安装依赖
pnpm install

# 启动前端开发环境（需配置 lowcode-jdk17 网关）
pnpm run dev

# 构建生产版本
pnpm run build

# 类型检查（严格模式）
pnpm run typecheck

# 代码质量检查
pnpm run lint

# 运行一次性测试套件
pnpm run test:run
```

推荐先从 [docs/README.md](docs/README.md) 看文档入口，再进入 [docs/guides/QUICKSTART.md](docs/guides/QUICKSTART.md) 上手。

## 理解这个项目的最短路径

如果你是第一次接触 SPARK，建议按下面顺序理解，而不是先进入包结构和内部实现细节：

1. **页面结构配置**
   用 `rule.json` 描述页面布局、容器、字段、事件和工具栏。
2. **场景数据视图**
   `SysForm/<scenarioId>/pagedata.json` 声明单场景 tables、正式 modelBinding、命名 views 和 viewCascades。平台 readModel/readRelations 提供正式模型与关系；宿主按两者装配 DataSet。每次 PageRuntime 调用持有独立的多个场景数据集。
3. **页面数据绑定**
   通过 `scenarioId@table@view` 定位本次调用已声明的视图；局部 `table@view` 需要明确 mainScenarioId。展示读取使用 `dataViewKey + dataMember + dataField`；动作通过 PageRuntime.resolveView/getDataSet 解析，没有默认首空间。
4. **页面行为脚本**
   `script.js` 默认留空；结构与动作优先由 `rule.json`、标准组件和 SPARK data 表达。只有公共能力无法承接的窄业务差异才进入脚本，数据管理仍通过 DataSet/DataView 流转。
5. **组件能力系统**
   当页面复杂度上来时，再理解能力系统、组件注册和上下文契约。

## 一个最小页面长什么样

下面这段配置比大段架构说明更能帮助新用户理解 SPARK 的工作方式：

```json
{
  "type": "r-table",
  "props": {
      "dataViewKey": "SCENE@Users@default",
    "border": true,
    "stripe": true,
    "highlightCurrentRow": true
  },
  "children": [
    {
      "type": "r-text",
         "props": { "field": "name", "label": "姓名" }
    },
    {
      "type": "r-text",
         "props": { "field": "role", "label": "角色" }
    }
  ]
}
```

这段配置背后对应的是同一套运行时模型：

- 页面结构配置决定渲染什么
- 页面数据模型决定数据从哪里来
- DataViewKey 决定容器绑定到哪个 DataView，`dataMember` 和 `dataField` 决定读取 DataView 的哪个成员与业务字段
- 权限和页面模式决定字段最终是否可见、可编辑、可操作

## 对外理解的 4 个核心概念

### 1. 页面结构配置

SPARK 用页面结构配置描述页面，而不是让每个页面都从零开始写 Vue 模板。容器组件、字段组件、工具栏和动作都在同一套结构里组织。

### 2. 数据视图模型

SPARK 不直接把原始 JSON 丢给组件，而是通过 DataSet、DataTable、DataView 管理数据。这样主从联动、树形结构、计算列、聚合和选中态才能统一工作。

### 3. 页面权限策略

字段与动作权限来自 DataView 私有原查询上下文，组件消费 fieldAccess 和动作状态；页面模式可以进一步收窄权限。签名快照由 SPARK API 持有，业务行与页面脚本不能伪造权限。

### 4. 组件能力系统

能力系统负责在复杂容器里做松耦合通信。大部分新用户不需要一开始就理解它，但当你要扩展树、表格、动作栏、选择状态这些复杂交互时，它是关键基础设施。

## 对外讲法建议

如果你要对外介绍 SPARK，建议优先使用下面这套说法，而不是直接抛内部术语：

- 页面结构配置：比 `rule.json` 更容易被外部理解
- 页面数据模型：比 `pagedata.json` 更容易被外部理解
- 页面节点配置：比 `SparkNode` 更容易被外部理解
- 页面权限策略：比单讲 `permissionMode` 更容易被外部理解
- 页面行为脚本：比直接强调脚本沙箱更容易被外部理解
- 受约束配置生成：比“AI 生成代码”更准确地描述平台能力边界

## 📚 文档导航

文档入口统一从 [docs/README.md](docs/README.md) 开始。当前只保留中文主线和可执行指南：

- [快速开始](docs/guides/QUICKSTART.md)
- [项目整体认知](docs/SPARK_APPWORKS_PROJECT_DEEP_DIVE_ZH.md)
- [spark-project-model 架构](docs/architecture/SPARK_PAGE_CONFIG_ARCHITECTURE.md)
- [数据流架构](docs/architecture/DATAFLOW_ARCHITECTURE.md)
- [代码归属与目录规则](docs/architecture/code-placement.md)（新文件放哪、谁能依赖谁，pnpm run verify:placement）
- [全仓 Agent 入口](AGENTS.md)
- [通用 AI 编码规程](ai-coding-kit/AGENTS.md)

## 🤝 贡献

欢迎提交 Issue 和 Pull Request！请确保：

1. 遵循现有的代码规范和 TypeScript 严格模式
2. 添加相应的测试用例
3. 更新相关文档
4. 提交前运行 `pnpm run verify && pnpm run test:run`
5. 提交信息遵循 Conventional Commits，格式示例：`feat(spark-data): add X`。
   - 允许的 scope：`deps`, `docs`, `scripts`, `spark-data`, `spark-app`, `spark-ai`, `spark-component`, `spark-utils`, `spark-project-model`。
   - 详情与示例见 `CONTRIBUTING.md`（新增）。

## 📄 许可证

[MIT License](LICENSE)

---

**SPARK AppWorks** - SPARK 融合平台的应用工场，构建稳定、可控、可验证的配置驱动应用
