/**
 * @module @spark-appworks/spark-component:components/editors/JsonTreeEditor.rows
 * 职责：定义 JsonTreeEditor 的展示行（DisplayRow）、JSON 值守卫，并把树展示节点增强为带 Schema 信息与搜索文本的展示行。
 * 边界：纯函数，只读入参；不持有响应式状态、不读写文档模型、不触发事件，行交互与同步由 JsonTreeEditor.vue 负责。
 * AI用途：理解 JSON 树编辑器行的 Schema 标题/说明/枚举来源优先级与搜索文本构成时阅读本模块。
 */
import { isRecord } from '@spark-appworks/spark-utils'
import * as Sjd from '@spark-appworks/spark-json-document'

/** JSON 树编辑器的展示行：树展示节点加上预渲染的值、Schema 与搜索字段。 */
export type DisplayRow = Sjd.TreeDisplayNode & {
  /** 树中供用户辨识节点的显示键。 */
  displayKey: string
    /** 用于列表快速浏览的节点值摘要。 */
    valuePreview: string
    /** 字符串节点的编辑值。 */
    stringValue: string
    /** 数值节点供数字控件使用的原生值。 */
    numberValue: number | null
    /** 布尔节点供开关使用的原生值。 */
    booleanValue: boolean
    /** 用于节点搜索匹配的文本。 */
    _searchText: string
    /** 来自对应结构声明的节点标题。 */
    _schemaTitle: string
    /** 来自结构声明的字段说明。 */
    _schemaDescription: string
    /** 标识父对象是否要求该成员存在。 */
    _schemaRequired: boolean
    /** 结构声明允许写入的枚举值。 */
    _schemaEnumValues: string[]
    /** 与可选枚举值对应的显示名称。 */
    _schemaEnumLabels: Record<string, string>}

function isJsonValue(value: unknown): value is Sjd.JsonValue {
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean' || value === null) return true
  if (Array.isArray(value)) return value.every(isJsonValue)
  if (!isRecord(value)) return false
  return Object.values(value).every(isJsonValue)
}

/** 判断值是否为对象或数组形式的 JSON 文档。 */
export function isJsonDocument(value: unknown): value is Sjd.JsonDocument {
  if (Array.isArray(value)) return value.every(isJsonValue)
  return isRecord(value) && Object.values(value).every(isJsonValue)
}

/** 判断值是否为带 id 与 path 的展示行。 */
export function isDisplayRow(value: unknown): value is DisplayRow {
  return isRecord(value)
    && typeof value['id'] === 'string'
    && Array.isArray(value['path'])
}

/** 把节点路径序列化为稳定字符串，用于树状态按路径捕获与恢复。 */
export function serializePath(path: Sjd.JsonPath): string {
  return path.map(s => typeof s === 'number' ? `[${s}]` : s).join('/')
}

// ── 行增强（schema + 搜索文本）──────────────────────────────

/** 行增强上下文：schemaCache 跨行复用同一次计算；schema 为编辑器当前 JSON Schema。 */
export type EnrichRowContext = Readonly<{
  /** 复用节点路径对应的结构解析结果。 */
  schemaCache: Map<string, ReturnType<typeof Sjd.resolveSchemaInfoForPath>>,
  /** 根节点在树上的显示名称。 */
  rootLabel: string,
  /** 限制当前节点编辑行为的树策略。 */
  policy: Partial<Sjd.JsonTreePolicy>,
  /** 描述节点类型和可选值的结构约束。 */
  schema: { [key: string]: unknown } | null
}>

/** 将树展示节点增强为展示行；值选项优先级为 getValueLabels > Schema enum > getValueOptions。 */
export function enrichRow(
  row: Sjd.TreeDisplayNode,
  context: EnrichRowContext,
): DisplayRow {
  const { schemaCache, rootLabel, policy, schema } = context
  const isContainer = row.type === 'object' || row.type === 'array'
  const displayKey = row.depth === 0 ? rootLabel
    : (typeof row.segment === 'number' ? `[${row.segment}]` : row.segment)
  const valuePreview = Sjd.formatValuePreview(row.type, isContainer ? null : row.value, row.childCount)
  const stringValue = typeof row.value === 'string' ? row.value : ''
  const numberValue = typeof row.value === 'number' ? row.value : null
  const booleanValue = row.value === true

  const cacheKey = row.id
  const schemaInfo = schemaCache.get(cacheKey) ?? Sjd.resolveSchemaInfoForPath(schema, row.path)
  schemaCache.set(cacheKey, schemaInfo)

  // Policy 提供的值选项（仅当 Schema 无 enum 时使用）
  const policyOptions = schemaInfo.enumValues.length === 0
    ? policy.getValueOptions?.(row.path)
    : undefined

  const searchText = [
    displayKey,
    row.id,
    valuePreview,
    stringValue,
    schemaInfo.title,
    schemaInfo.description,
    schemaInfo.enumValues.join(' '),
  ].join(' ').toLowerCase()

  let schemaEnumValues: string[]
  let schemaEnumLabels: Record<string, string>
  // 优先级：getValueLabels > Schema enum > getValueOptions
  const labeledOptions = policy.getValueLabels?.(row.path)
  if (labeledOptions !== undefined && labeledOptions.length > 0) {
    const labels: Record<string, string> = {}
    for (const o of labeledOptions) labels[o.value] = o.label
    schemaEnumValues = labeledOptions.map(o => o.value)
    schemaEnumLabels = labels
  } else {
    schemaEnumValues = schemaInfo.enumValues.length > 0
      ? schemaInfo.enumValues
      : (policyOptions ?? [])
    schemaEnumLabels = {}
  }
  // 确保当前值始终在选项中（处理目录外的自定义类型如 div、el-card）
  if (row.type === 'string' && schemaEnumValues.length > 0 && typeof row.value === 'string') {
    if (row.value.length > 0 && !schemaEnumValues.includes(row.value)) {
      schemaEnumValues = [row.value, ...schemaEnumValues]
    }
  }
  return {
    ...row,
    displayKey,
    valuePreview,
    stringValue,
    numberValue,
    booleanValue,
    _searchText: searchText,
    _schemaTitle: schemaInfo.title,
    _schemaDescription: schemaInfo.description,
    _schemaRequired: schemaInfo.required,
    _schemaEnumValues: schemaEnumValues,
    _schemaEnumLabels: schemaEnumLabels,
  }
}
