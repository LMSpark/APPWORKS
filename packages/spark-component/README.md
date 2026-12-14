# @spark-appworks/spark-component

> SPARK 组件系统核心 - 提供组件管理、能力系统和生命周期控制

## 特性

- **组件注册** - 统一的组件注册和管理机制
- **能力系统** - Provider/Consumer 模式的依赖注入
- **懒加载** - 支持动态导入和按需加载
- **生命周期** - 完整的组件生命周期管理
- **命名空间 API** - 统一的 `Spark` 命名空间

## 安装

```bash
pnpm add @spark-appworks/spark-component
```

## 快速开始

### 1. 注册组件

```typescript
import { defineAsyncComponent } from 'vue'
import { Spark } from '@spark-appworks/spark-component'
import MyGridComponent from './MyGridComponent.vue'
import MyFormComponent from './MyFormComponent.vue'

// 静态注册
Spark.register('my-grid', MyGridComponent)

// 懒加载注册
Spark.register('my-chart', defineAsyncComponent(() => import('./MyChartComponent.vue')))

// 批量注册
Spark.registerAll({
  'my-grid': MyGridComponent,
  'my-form': MyFormComponent,
})
```

### 2. 安装插件

```typescript
import { createApp } from 'vue'

const app = createApp(App)
// 使用全局单例（推荐）
app.use(Spark.createPlugin())
```

### 3. 使用组件

```vue
<script setup lang="ts">
import { defineCapability } from '@spark-appworks/spark-utils'
import { useSparkComponent } from '@spark-appworks/spark-component'

const DATA_SOURCE = defineCapability<{ getData(): Promise<unknown[]> }>('demo:data-source')
const LOGGER = defineCapability<{ info(message: string): void }>('demo:logger')
const { sparkProvide, sparkConsume } = useSparkComponent({
  type: 'my-grid'
})

// 提供能力（必须在 setup 同步阶段调用）
sparkProvide(DATA_SOURCE, {
  getData: () => fetchData()
})

// 消费能力（必须在 setup 同步阶段调用）
const logger = sparkConsume(LOGGER)
</script>
```

只读祖先能力时，不再使用单独的 helper，统一使用同一个入口的轻量模式：

```ts
import { DATA_SOURCE, useSparkConsume } from '@spark-appworks/spark-component'

const { sparkConsume, provider } = useSparkConsume()

const dataSource = sparkConsume(DATA_SOURCE)
const dataProvider = provider.nearestCapabilityProvider(DATA_SOURCE)
```

## 核心概念

### 能力系统

组件间通过能力系统通信，避免紧耦合：

```typescript
import { defineCapability } from '@spark-appworks/spark-utils'

const COLUMN_MANAGER = defineCapability<{
  addColumn(col: unknown): void
  removeColumn(id: string): void
}>('demo:column-manager')

// Provider 提供能力（setup 同步阶段）
sparkProvide(COLUMN_MANAGER, {
  addColumn: (col) => columns.value.push(col),
  removeColumn: (id) => columns.value = columns.value.filter(c => c.id !== id)
})

// Consumer 消费能力（setup 同步阶段）
const columnManager = sparkConsume(COLUMN_MANAGER)
// ⚠️ sparkProvide/sparkConsume 必须在 setup() 同步阶段调用，不要在 onMounted/watch/async 中使用
```

### 命名空间 API

所有 API 通过 `Spark` 命名空间统一访问：

```typescript
import { Spark } from '@spark-appworks/spark-component'

// 注册组件
Spark.register('my-component', MyComponent)

// 安装 Vue 插件（使用全局单例）
app.use(Spark.createPlugin())

// 类型定义（能力上下文直连 utils）
import type { CapabilityContext } from '@spark-appworks/spark-utils'
```

### 配置节点的组件版本

通过 `SparkComponentRenderer` 渲染时，可在 `rule.json` 的节点 `props.requiredComponentVersion` 中写入非空、无首尾空格的版本字符串。省略时沿用当前注册。内置组件由 `registerAllRenderers()` 登记本包构建版本。业务扩展可按以下方式声明版本。

```typescript
Spark.register('my-component', MyComponent, { componentVersion: '2.1.0' })
```

```json
{ "type": "my-component", "props": { "requiredComponentVersion": "2.1.0" } }
```

版本按原文精确匹配，不解析范围、占位符或自动升级。指定版本但缺少对应登记时，该节点显示提示，停止执行其渲染钩子和子树，其他节点继续。重新打开时按当时的登记重新校验。变更前用 `pnpm run inspect:component-consumers my-component` 排查本地候选引用，另核动态调用和已发布页面。直接使用 Vue 组件时由调用方和构建依赖确定版本。页面发布凭据与业务数据授权仍须独立核验。

配置页发布时，设计器通过 `captureComponentVersionCheck` 记录本次规则中静态组件的版本要求。每次新增快照和提交发布指针前，按原组件类型重新查询登记。中途版本变化导致不匹配时，保留已经确认的快照，停止后续写入。原提交结果未知时仍按原次核验回执。检查覆盖子节点和结构化工具栏、操作区、筛选区、页头、页脚及尾部区域。实体、用户、部门和产品选择器还会检查 `serverCandidate.fields` 与 `serverCandidate.filterFields` 的标准组件节点。业务选项和 JSON Schema 示例不参与版本校验。

## API 文档

完整 API 文档请查看 [API.md](./API.md)

## 组件分类入口

组件导出已按领域重组，推荐优先使用以下命名空间：

```typescript
import {
  containers,
  displays,
  fields,
  containerComposables,
  fieldComposables,
  displayComposables,
} from '@spark-appworks/spark-component'
```

- `containers`：容器 renderer（数据容器 / 结构容器 / 区域组件）
- `displays`：展示 renderer（数据展示 / 静态展示）
- `fields`：字段 renderer（数据字段 / 非数据字段）

不再推荐继续依赖深路径碎片导出（例如 `containerDataComponents` / `fieldDataComponentSupport`）。

## 依赖

```json
{
  "@spark-appworks/spark-utils": "workspace:*",
  "vue": "^3.4.0"
}
```

## 开发命令

```bash
pnpm run typecheck   # 类型检查
pnpm run test:run    # 运行一次性测试
pnpm run build       # 构建包
```

## License

MIT
