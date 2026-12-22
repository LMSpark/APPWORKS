# 包目录索引

`packages/` 是 SPARK 的 monorepo 工作区。这里按“运行时包、AI 相关包、构建期包、插件包”分层组织，而不是把所有能力都堆在根应用里。

## 运行时主包

- [spark-app/README.md](spark-app/README.md)：应用壳启动、路由、插件、日志与页面宿主（壳导航消费形状）。
- [spark-component/README.md](spark-component/README.md)：组件系统、能力链、渲染容器。
- [spark-data/README.md](spark-data/README.md)：DataSet、DataView、关系、树、聚合与渲染侧权限快照形状。
- [spark-files/README.md](spark-files/README.md) 负责单文件派发与原字节核验、历史快照命名和列举。
- [spark-process/README.md](spark-process/README.md) 负责技术工作流连线与输入路径校验，以及技术工作流和审批流程的图布局与编辑。
- [spark-reference-data/README.md](spark-reference-data/README.md) 负责物理来源选择及复核、维度定义引用与有效期核验、字典定义与条目的查询、候选校验和分项保存。
- [spark-numbering/README.md](spark-numbering/README.md) 负责业务编号的规则分段、初始化日期和顺序区间。
- [spark-batch/README.md](spark-batch/README.md) 负责 Excel 批量导入的版式、转换规则和 PDF 校验的原次恢复。
- [spark-approval/README.md](spark-approval/README.md) 负责审批办理的分支、候选人、人数及后继条件。
- [spark-report/README.md](spark-report/README.md) 负责报表目录、版本和模型绑定的保存与回读。
- [spark-page-delivery/README.md](spark-page-delivery/README.md) 负责页面工具发布清单、快照核对与原次恢复。
- [spark-project-model/README.md](spark-project-model/README.md)：ProjectBlueprint、PageTool 三文件、ScenarioViewFile 和 PageRuntime 调用生命周期。
- [spark-json-document/API.md](spark-json-document/API.md)：JSON Schema / 文档树编辑（JSON 类型与校验 SSOT）。
- [spark-utils/README.md](spark-utils/README.md)：公共底层工具、HTTP、Logger transport、capability 原语。

## AI 与构建期

- [spark-ai/README.md](spark-ai/README.md)：Agent、Workflow、ClassModel 工具与知识运行时。
- [vite-plugin-spark-catalog/README.md](vite-plugin-spark-catalog/README.md)：组件扫描配置与命名工具。
- `scripts/generate-dts-class-model.mjs`：`.d.ts` → `generated/dts-class-model`。

## SSOT 分层（防双真源）

- JSON Schema / 值类型：仅 `@spark-appworks/spark-json-document`。
- `ProjectBlueprintNodeKind`：仅 `@spark-appworks/spark-utils`（中间包禁止 re-export）；由 `pnpm run verify:project-blueprint-ssot` 守门。
- 蓝图四组记录、字段映射与发布引用由 `spark-project-model` 提供；运行授权和文档提交留在 `src/platform-adapters`。
- 运行菜单：壳唯一合同 `RuntimeNavigation*`（`spark-app`）；根装配 `src/platform-adapters/lowcode-runtime.ts#assembleLowcodeRuntimeNavigation`（记录 ∩ 授权证据 → 壳导航）。
- 权限展示三态：`PermissionMode` 仅 `@spark-appworks/spark-utils`。
- 运行导航表面：`RuntimeNavigationItemKind` / `NavigationPlacement` / `NavigationRootPlacement` / `NavigationLinkTarget` / `NavigationContextConfig` 仅 `@spark-appworks/spark-utils`（蓝图交付投影与壳导航共用，禁止包内同形别名；根布局是完整 placement 的子集，不可混用）。
- 验证码：`SendCodeType` / `SendCodeScene` 以 `backend-api-contracts` 为唯一 wire 真源；`verify:send-code-parity` 守门正式字面量。
- 查询 wire 字面量：`OrderType` / `WireFilterOperator` / `GroupFunType` 以合同台账为真源；前端 `DataViewFilterOperator`/`SortDirection`/`AggregateType` 仅 spark-data。过滤公开树、存储文本与 wire 转换统一由 spark-data 的 `DataViewFilterCodec` 承接，宿主不另建过滤 mapper。
- 实现闸门：`ProjectBlueprintImplGate` 仅 `spark-project-model`；禁止宿主 `PageDesignImplGate` 与薄包再导出。
- DataSpace 资源类型：CN wire 映射仅 `data-space-resource-type-wire.ts`；目录为 `Extract<table|view>`；→ TableResourceType 仅宿主 frontend-model-adapter。
- 权限消费：SPARK Data 的[行权限](spark-data/src/query/formal-owner/model/row-permission.ts)解释正式查询结果。组件的[动作权限解析器](spark-component/src/permission/PermissionResolver.ts)调用绑定 DataView 的权限入口。
- 平台数据定义 / 运行装配：SPARK Data 的 DataTable owner adapter + 宿主 `src/platform-adapters/data-space/*`；宿主不再提供并行数据 API。
- 页面工具：`spark-project-model` 的 `PageTool` 仅有 rule.json / script.js / style.css；`ScenarioViewFile` 独立持有场景视图配置。`PageRuntime` 按每次调用装配数据，工具 ID、蓝图节点 ID 与场景 ID 分离。

## 底座测试顺序

Monorepo 中 `spark-json-document` 依赖 `spark-utils`。包内 vitest 与根 `vitest.config.ts` 均按 **utils → json-document** 解析源码 alias；快速门禁：

```bash
pnpm run test:foundation:run
```

等价于依次执行 `@spark-appworks/spark-utils` 与 `@spark-appworks/spark-json-document` 的 `test:run`。

## 维护约束

- 新增工作区包时，必须同步更新这里和根 [../README.md](../README.md)。
- 运行时逻辑优先放进现有包，避免在根 `src/` 再长出平行基础设施。
- 构建期工具与运行时包分开维护，不把构建脚本塞进运行时源码目录。
- `backend-api-contracts/` 在仓库根目录：lowcode wire 与端点合同台账，不是可运行客户端。
- 独立适配包的语义退役事实统一见 `../notes/data-space-retirement-ledger.md`。
