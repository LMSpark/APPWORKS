# 测试

### 验证节奏

- 改代码前执行 `pnpm run typecheck` 记录基线。改动后尽早跑定向烟测及受影响的包和消费者。每份工作令或阶段出口只对定版候选运行一次根全量。候选、输入及适用范围未变时复用有效结果。
- 公共行为重构用 `pnpm run verify:cross-layer <包内用例> <消费者用例>`，两侧须实际执行并验证同一个业务合同。无参数的历史配对不代表本次覆盖。

### verify:rules 可拆项运行

[根脚本](../package.json) 的 `scripts.verify:rules` 给出当前子项和顺序，按调用的工具追查真实规则。不能用手写清单或旧数量代替当前脚本。区分 `verify`、`verify:rules`、根全量测试和包级测试的覆盖范围。

### verify:rules 可能被既有 arch 问题提前阻断

- **场景**：任务改动没有触及架构违规文件，但 `pnpm run verify:rules` 在 `verify:arch` 阶段直接退出。
- **规则**：先记录 `verify:arch` 的既有阻断项，再对本次触及的规则域运行定向命令（例如改了 codegen 规则或公共出口时补跑 `pnpm run verify:ai-codegen`），确认本次新增文件没有继续增加违规。
- **违反后果**：只看 `verify:rules` 总失败会误判本次改动；不跑定向命令又可能漏掉新增违规。

### 测试归属与包级命令

- 按业务领域、生命周期和消费者组织用例，目录与文件约束以仓库现行门禁为准。
- 从所属包的 `package.json` 核实脚本。优先使用一次执行的 `pnpm --filter @spark-appworks/<包名> run test:run`，另跑包级类型检查和受影响消费者。缺少脚本时核实际收集路径，不将未收集视为通过。
- 根测试按 Vitest 的 include 收集，可能与包级用例重叠。全仓含独立包用 `pnpm run test:all`，已含根 `test:run` 和 `test:packages:run`。同一候选根全量已通过时只补必要的缺失覆盖。各层分别计数，不能简单相加。

### 定向路径仍受 Vitest include 约束

- **场景**：指定 `src/platform-adapters/api/platform/permission/permission-api.test.ts`，根 Vitest 报 `No test files found`。
- **规则**：命令行文件路径不会绕过配置中的 include。平台适配测试由根 Vitest 的 `src/platform-adapters/api/**/*.test.ts` 收集；定向运行可直接传测试文件，整组回归运行 `pnpm exec vitest run src/platform-adapters/api`。先核实际 Vitest 配置，再区分测试未收集与行为失败。
- **违反后果**：没有执行目标测试却把退出码 1 当作产品 RED，或者根测试通过就误认为包含该包全部用例。
- **发现来源**：2026-10-09 授权配置 SSOT 清理，用户确认沉淀。

### ClassModel 相关测试的生成步骤

- **场景**：修改了模型 class 后跑 `verify:class-model` 失败
- **规则**：`verify:class-model` 依赖 `generated/dts-class-model/` 下的生成物。如果修改了模型 class 的字段或 JSDoc，需要先 `pnpm run generate:class-model-surface` 重新生成，再跑验证。
- **违反后果**：不重新生成就跑验证 → 基于旧的生成物检查，报出已修复的旧错误或漏掉新引入的错误

### 定向检查与定版门禁

- 定向命令用于定位问题。代码定版时运行 `pnpm run verify` 及适用全量。前置子命令失败会阻断后续检查，报告首个失败和未执行项，不能用局部成功签收整体。
- 纯文档使用 `pnpm run verify:docs`。涉及计划归口、需求、源码链接或验收卡时，另按[计划树核验规程](../notes/verify-appworks-plan-tree.md#重跑命令)复核，不将静态核对记作业务测试。

### 全部用例通过仍可能因 unhandled rejection 以退出码 1 结束

- **场景**：`vitest run` 显示全部用例通过，但进程退出码为 1，输出末尾有 `Unhandled Errors`。
- **规则**：unhandled rejection 会让 vitest 判定失败。常见来源是父组件挂载时真实渲染了会发起网络请求的子组件（如挂载 `DevSystem` 时连带挂载 `BlueprintWorkspace`），请求失败后在 `catch` 里调用 mock 状态上不存在的方法。对测试不关心的子面板在 `stubs` 里写 `XxxPane: true`，不要只在 mock 里补一个空实现。
- **违反后果**：`pnpm run test:run` 退出码非 0，CI 红，但用例列表全绿，容易误判为"测试没问题"。
- **发现来源**：2026-10-05 的修复记录。原测试文件可按历史版本 `4200c7f17:tests/dev/dev-system-header-save.test.ts` 查阅。
