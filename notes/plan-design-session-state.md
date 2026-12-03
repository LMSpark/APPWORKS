状态：完成

# 设计会话状态收拢（design-session.ts 压到 1000 行以内）

批准来源：用户在 Plan 模式选择“把标量 #field 收进共享会话状态对象”，并在 Agent 模式确认执行《提交、收缩会话与清理》计划。

## 目标

`src/platform-adapters/data-space/view-design/design-session.ts` 当前 1160 行，是 `file-size-baseline.json` 里除 `data-view.ts` 外唯一的存量。把它压到 1000 行以内（目标 ≤ 990），并从基线中移除。公开方法、ClassModel JSDoc、保存回执分支与失败文案不变。

## 事实（已读源码）

- 约 22 个标量 `#field`（`#file`、`#definition`、`#definitionError`、`#generation`、`#disposed`、`#runtimePlan*`、`#metadataSave` 等）加 11 个集合字段，被 6 个 `*Host()` 构造器、`dispose`/`attach`/`assembleDefinition`/`removeModelBinding`/`adoptDefinitionViews`/`readApiInfo`/`readReferenceLayout` 里的闭包以 getter/setter 形式反复读写，外部文件够不到 `#field`，所以此前搬不动。
- `#commandGateBindingHost()` 约 50 行，全是 getter/setter 包装。
- 12 个 `validate*`/`assert*` 私有方法多数只是“assertOwner + assertMetadataClean + 转调 model-source 里的函数”。

## 方案

1. 新增 `view-design/session/design-session-state.ts`：具名 class `DesignSessionState`，持有上述标量与集合（公开可变属性，`readonly` 集合保持 `readonly`），不含行为，不进任何包入口。
2. 会话把 `#x` 改为 `this.state.x`；各 `session/design-session-*` 的 Host 类型由 getter/setter 对改为直接接收 `state`（只改它们实际被调用的位置，不改行为）。
3. `#commandGateBindingHost` 改为 `session/design-session-command-gate-bindings.ts` 里的函数，接收 `state` 与引用集合。
4. 私有 `validate*` 包装方法移入 `session/design-session-validation.ts` 的工厂函数，会话持有其结果；Host 构造器指向它。
5. 不用继承；不放宽 `private` 可见性；不新增公共 API。

## 停止条件

需要新增包入口导出、改变保存回执语义、或数据空间设计相关测试出现行为差异时停止并报告。

## 验证

`pnpm run typecheck`、`pnpm run lint`；`pnpm exec vitest run tests/runtime/auth-nav/data-space tests/runtime/page/design`；`pnpm run generate:class-model-surface` 后 `verify:class-model`；`generate:lowcode-contracts` 后 `verify:lowcode-contracts`；`verify:file-size`、`verify:placement`、`verify:arch`、`verify:page-thin`、`verify:ai-codegen`；根 `test:run`。

## 实施结果

`design-session.ts` 1160 → 929 行，`file-size-baseline.json` 只剩 `data-view.ts`。新增 `session/design-session-state.ts`（`DesignSessionState`，62 行）与 `session/design-session-validation.ts`（13 个薄包装，71 行）；`design-session-command-gate-bindings.ts` 改为接收 `state`，`design-session-command-gate-state.ts` 因无用删除；lifecycle、field-workspace、model-workspace、view-field-cache、definition-assembly、binding、adopt、api-info、reference-layout 的 getter/setter 成员改为 `state`。

需复核的小点（均已看过）：`designSessionInvalidate` 原为死代码，现由会话 `invalidate()` 调用，步骤顺序与原内联实现逐行一致；`designSessionGetModelCreate` 里不可达的“模型创建流程未初始化”判断被去掉（lint 判定恒假）；model-workspace host 去掉未使用的 `assertOwner`、`assertMetadataClean`、`commandGate`。

验证：`typecheck`、`lint`、`verify:file-size`、`placement`、`arch`、`ai-codegen`、`page-thin`、`lowcode-contracts`、`root-layout`、`docs`、`class-model`、`ai-model`、`workflow-designs`、`pages-config` 均退出 0（已重新生成 ClassModel 与 lowcode 合同）；子代理跑 `tests/runtime/auth-nav/data-space`、`tests/runtime/page/design`、`tests/runtime/page/database` 共 118 文件 4279 项通过；根 `test:run` 796 文件 13699 项通过。
