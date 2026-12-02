状态：research（研读记录；不是已批准计划，是否现行以当前源码为准）

# spark-data 冗余与过时逻辑研读

## 状态与范围

- 任务目标：深度审计 `packages/spark-data`，删除经反向调用与兼容合同证明可安全移除的冗余或过时逻辑，验收目标为零回归。
- 研读性质：只读；未修改生产代码、测试或配置，未运行测试。
- 审计范围：`packages/spark-data/src` 的 155 个 TypeScript 文件、63 个包内测试文件，及仓内直接调用者、公开导出、包文档和数据链路合同。
- 当前工作树：`main` 相对 `origin/main` 同时 ahead/behind；工作树已有大量无关修改。`packages/spark-data/src/runtime-data-set-plan/builder.ts` 与对应测试已有未提交修改，本任务不得覆盖或回退。

## 已确认事实

### 职责边界

- `DataTable` 持有正式模型绑定、资源身份、列、多个命名视图、CRUD 配置、模型级 query/save owner 装配及静态来源行。
- `DataView` 持有本次查询结果、选择、权限、编辑覆盖、pending/unknown 保存状态和来源回执；不能将其运行状态下沉或复制到 `DataTable`。
- `DataTable.rows` 不是 `DataView.rows` 的公开代理。它是内联静态输入的来源真值，仍被静态命令输入、数据预置和级联路径使用；删除会破坏已有正式调用。
- 一次 `DataTable` 装配后，query/save owner 不允许改绑。新增命名视图继承模型级适配器，但保留独立查询结果、权限与编辑态。

### 公开面与消费者

- `SparkData`、`DataTable`、`DataView`、类型、过滤器、权限与 owner 合同均属于公开包面。
- `spark-component`、`spark-project-model`、平台装配器、业务资源和根测试存在实际消费者；不能仅凭某个导出在包内无调用就判定为死代码。
- `DataSetCrudTool`、历史快照、文件 owner、命令视图、字段/查询级联、runtime data set plan 均有源码或测试证明其职责仍在使用。

### 必须保留的兼容边界

- 旧 `resourceRelations` 的 `parentField` / `childField` / `fieldMappings` 读取会归一为正式 `filterExpression`，相关行为已有测试和文档。
- `#` 前缀 DataViewKey、旧聚合配置诊断和单视图 owner 兼容入口仍是既有兼容合同；不应仅因名称带“旧”或“legacy”就删除。
- `DataView.configure` 等薄包装虽近似转发，但已有调用和潜在包外兼容；只有迁移公共面时才可评估退役。
- 查询结果身份、keyless 只读结果、字段权限、unknown 保存捕获、文件回执、命令派发状态之间的重复检查承担安全边界，不能以“合并重复代码”为目的移除。

## 可安全推进的候选方向

1. [`metadata.ts`](../packages/spark-data/src/metadata.ts)：`parseViewMetadataInput` 对对象输入的 `isRecord` 分支与后备分支返回完全相同结果，可删除该无意义条件并增加保持宽输入错误语义的定向断言。
2. [`data-table.ts`](../packages/spark-data/src/data-table.ts)：构造时 validator 初始化与 `_refreshColumnRuntime` 的过滤逻辑重复，可抽取单一初始化路径，但必须证明 `_pk` 注入、computed 列过滤、默认视图绑定和派生状态事件不变。
3. [`data-view.ts`](../packages/spark-data/src/data-view.ts)：`applyViewConfig` 存在重复文档说明；这是文档冗余，不涉及运行逻辑。是否删除应与本任务的“逻辑”边界一起确认。
4. 其他纯内部重复仅在验证“行为、类型、序列化输出完全不变”后逐项处理；不能顺手扩大为公共 API、兼容面或架构重写。

## 反向调用证据

- `DataTable` 的结构变更方法由 `DataSetCrudTool`、AI 数据入口、页面测试和平台装配器直接调用。
- `addRows` 由业务页面、命令工作区、数据库目录和结构化配置初始化路径使用。
- `captureExecutionConfig`、`querySaveRule` 和 owner 装配由保存预检、正式运行 API 和平台资源规则使用。
- `forEachView`、`addView`、`destroyView` 贯穿动态视图创建、订阅、owner 继承、文件重开及运行实例释放。
- `DataView` 的绑定预检、配置应用、行替换、保存约束和 source lifecycle 均有专门回归测试。

## 零回归验证要求

- 改前先运行根 `pnpm run typecheck` 作为类型基线。
- 按阶段运行受影响包的定向测试，再运行 `spark-data` 全包 `test:run`。
- 公共导出或 ClassModel 面一旦进入范围，需同步补跑对应 `verify:*`；若不改公共导出，则以 import/typecheck 与行为回归证明稳定。
- 每个候选删除前比较调用者、运行结果、序列化形状和错误语义；行为变化或预期外验证失败即停止并修订方案。
- 实施阶段已按上述要求执行；源码、测试、全包、消费者及全仓门禁结果见“最终实施结果”。

## 已确认边界

- 零回归严格包含公共类型/导出、运行行为、事件次数、JSON 形状、错误消息与兼容输入。
- 本轮只做全包内部等价清理；公开 API 与全部可观察兼容路径不变。
- 现有 `runtime-data-set-plan` 两个修改永久排除，实施全程未触碰。
- 验证采用根门禁、SPARK Data 整包、直接消费者与全仓测试，候选证据不足时保留。

## 最终实施结果

- 实施了两个经证的内部冗余删除：
  - `parseViewMetadataInput` 的同结果对象分支被移除，JSON 字符串与对象输入仍通过同一规范化入口。
  - `DataTable` 构造与列结构刷新共用非计算列过滤，但分别保留原有 validator 创建/删除判定。
- 新增两项既有测试文件内的特征断言：锁定对象/JSON 配置等价及错误消息、仅计算列构造与刷新生命周期。
- 未发现可安全删除的其他模块、公开 API、legacy 输入或 owner/receipt 状态机；全部保留。
- 最终定向 144/144、SPARK Data 62 套 1,537/1,537、直接消费者 21/21、完整 `pnpm run verify` 与依赖序构建均通过。
- 首轮 `test:all` 完整通过 782 套 13,406 项及全部包测试。最终态重复全仓并发运行出现非本域时序/超时失败；受影响的 5 个文件、607 项隔离整组重跑全部通过。

## 第二轮静态收口

- `tsc --noUnusedLocals --noUnusedParameters` 通过，未发现未使用局部。
- 生产源码可达性图为 92 个模块、91 个可达；唯一不可达模块 `strategies/index.ts` 仍被声明构建和 ClassModel manifest 覆盖，且现有 generated 文件已脏。严格可观察零回归下不删除。
- 单次使用别名扫描得到 7 个候选；其中 `DataSet.fromJson` 的 `canonicalCandidate` / `rawPageData` 与 `CrudDelegate` 的 `validationTarget` 是纯转发，可在下一轮删除。
- 用户第二轮只批准 guard 收敛，这三个纯别名本轮保留。
- 方法体哈希未发现跨文件完全重复块；同体候选已逐项审查：
  - 过滤与正式 owner 的 6 个 `isRecord` 与 `@spark-appworks/spark-utils` 的 `isRecord` 语义逐字一致，已替换为既有共享守卫。
  - `row-permission.ts` 与 `save-result.ts` 的同名函数实际允许数组，不能替换。
  - `supportsQuerySorting` / `supportsQueryFiltering` 是两个独立公开能力合同；不合并。
  - `DataView` / `DataSpaceQueryContext` 的保存值相等算法虽同体，但跨领域边界及类实例调用链不同；当前不新增共享 helper。
  - 诊断工厂、history 清除、dispose、过滤 condition/group 及 runtime plan 重复均有不同公开类型、状态或正式兼容职责。

## 第二轮最终验证

- 修改范围严格为 6 个 guard 文件；未改测试、公开类型、generated、runtime plan 或三个已发现纯别名。
- 过滤合同 222/222、正式 owner 818/818、SPARK Data 62 套 1,537/1,537、依赖序构建、根 `pnpm run verify` 均通过。
- `test:all` 根套件 13,408/13,409；唯一失败为既有 `data-space-chain` 15 秒并发超时。该 58 项整文件隔离重跑全部通过。
