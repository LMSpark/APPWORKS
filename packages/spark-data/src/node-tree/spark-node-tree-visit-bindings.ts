/**
 * @module @spark-appworks/spark-data:node-tree/spark-node-tree-visit-bindings
 * 职责：递归访问组件树中声明的数据视图绑定键。
 * 边界：只收集引用，不创建视图或推导用户权限。
 * AI用途：检查页面所需视图是否在调用场景中逐项装配。
 */
import { parseDataViewKey, readDataViewKey, type DataViewKey } from '../core/data-view-key.js'
import { isSparkNode, type SparkNode } from './spark-node.js'
import { isRecord } from '@spark-appworks/spark-utils'

const INVALID_VIEW_KEY = '视图绑定必须是 scenarioId@modelName@viewId 或 modelName@viewId'

// 使用 useLayoutDataContext 的布局节点可以切换子树的视图及成员。
const layoutProviders = new Set(['r-card', 'r-section', 'r-page-header', 'r-toolbar', 'r-dialog', 'r-drawer',
  'r-collapse', 'r-collapse-item', 'r-tabs', 'r-tab-pane', 'r-steps', 'r-step-item'])

type RowScope = Readonly<{key: DataViewKey | undefined; member: unknown}>

/** 空串表示未绑定；非空非法键立即失败，不进入收集结果。 */
function readBindingKey(value: unknown): DataViewKey | undefined {
  if (value === undefined || value === '') return undefined
  const key = readDataViewKey(value)
  if (!key) throw new Error(INVALID_VIEW_KEY)
  return key
}

/** 结构化区域与布局容器都按最近的视图和成员建立子树上下文。 */
function rowScope(props: Record<string, unknown>, inherited?: RowScope, form = false): RowScope {
  const source = props['dataSource'] === undefined ? props['dataViewKey'] ?? inherited?.key : undefined
  return {key: typeof source === 'string' || source === undefined ? readBindingKey(source) : undefined,
    member: form ? props['contextDataMember'] ?? 'currentRow' : props['dataMember'] ?? inherited?.member}
}

/** 显式键允许原位规范化。继承字段只读父视图，不能在子组件补写绑定。 */
export function visitSparkNodeDataViewBindings(
  nodes: readonly SparkNode[],
  visit: (key: DataViewKey, replace: (next: DataViewKey) => void, rowField?: string) => void,
  visitInherited?: (key: DataViewKey, field: string) => void,
): void {
  const bindingProperties = ['dataViewKey', 'optionDataViewKey', 'edgeDataViewKey', 'additionalEdgeDataViewKey'] as const
  const structuredProperties = ['toolbar', 'actions', 'filter', 'header', 'footer', 'tail'] as const
  const visitedNodes = new WeakSet<object>()
  const visitedConfigs = new WeakSet<object>()
  const visitedSchemas = new WeakSet<object>()
  const visitedActions = new WeakSet<object>()
  const dataViewActions = new Set(['set-field', 'append-row', 'delete', 'patch', 'move', 'message-row',
    'refresh', 'clear-rows', 'submit-current-form', 'discard-changes'])

  const visitProperty = (record: Record<string, unknown>, property: string, rowField?: string): void => {
    const key = readBindingKey(record[property])
    if (key) visit(key, next => { record[property] = next }, rowField)
  }

  const visitActionChildren = (action: Record<string, unknown>, buttonKey?: DataViewKey): void => {
    visitAction(action['then'], buttonKey)
    if (action['action'] === 'confirm') {
      visitAction(action['onConfirm'], buttonKey)
      visitAction(action['onCancel'], buttonKey)
    }
  }

  const visitAction = (action: unknown, buttonKey?: DataViewKey): void => {
    if (!isRecord(action) || typeof action['action'] !== 'string' || visitedActions.has(action)) return
    visitedActions.add(action)
    const field = action['action'] === 'set-field' && typeof action['field'] === 'string' ? action['field'] : undefined
    if (dataViewActions.has(action['action'])) visitProperty(action, 'dataViewKey', field)
    // 子动作沿用按钮上下文，显式改绑只影响当前动作。
    if (field && action['dataViewKey'] === undefined && buttonKey) visitInherited?.(buttonKey, field)
    if (action['action'] === 'host-command') visitProperty(action, 'resultDataViewKey')
    visitActionChildren(action, buttonKey)
  }

  const visitHandler = (value: unknown): void => {
    if (Array.isArray(value)) {
      for (const action of value) visitAction(action)
      return
    }
    visitAction(value)
  }

  // A form renders properties of object members; defaults, examples and items are JSON data or metadata.
  const visitJsonFormOptions = (schema: unknown): void => {
    if (!isRecord(schema) || !isRecord(schema['properties']) || visitedSchemas.has(schema)) return
    visitedSchemas.add(schema)
    for (const member of Object.values(schema['properties'])) {
      if (!isRecord(member)) continue
      if (member['type'] === 'object') {
        visitJsonFormOptions(member)
      } else if (Object.hasOwn(member, 'x-optionDataViewKey')) {
        const key = member['x-optionDataViewKey']
        if (typeof key !== 'string' || !parseDataViewKey(key)?.scope) {
          throw new Error('JSON_OPTION_VIEW: 选项必须使用完整数据视图键')
        }
        visitProperty(member, 'x-optionDataViewKey')
      }
    }
  }

  const visitNode = (node: SparkNode, inherited?: RowScope): void => {
    if (visitedNodes.has(node)) return
    visitedNodes.add(node)
    // 筛选表单和显式传入的局部模型有自己的字段，不能拿父视图的输出列判断。
    const local = node.type === 'r-filter' || (node.type === 'r-field-scope' && node.props?.['model'] !== undefined)
    let scope = local ? undefined : inherited
    if (node.props) {
      const props = node.props
      // Drawer, dialog and section pass a flat zone to RendererHeader. A field header is a SparkNode.
      const flatHeader = node.type === 'r-drawer' || node.type === 'r-dialog' || node.type === 'r-section'
      if (!flatHeader && isSparkNode(props['header'])) visitNode(props['header'])
      if (node.type === 'r-popover' && Array.isArray(props['contentChildren'])) {
        for (const child of props['contentChildren']) if (isSparkNode(child)) visitNode(child)
      }
      if (node.type === 'r-json' && props['mode'] === 'form' && props['dataMember'] !== 'rows') {
        visitJsonFormOptions(props['schema'])
      }
      if (node.type === 'r-mention' && Array.isArray(props['mentionTriggers'])) {
        for (const trigger of props['mentionTriggers']) {
          if (isRecord(trigger) && isRecord(trigger['options'])) visitProperty(trigger['options'], 'dataViewKey')
        }
      }
      if (node.type === 'r-filter-expression') visitProperty(props, 'columnDataViewKey')
      if (node.type === 'r-value-function') visitProperty(props, 'publicParameterDataViewKey')
      if (node.type === 'r-filter-expression' || node.type === 'r-value-function') visitProperty(props, 'inputParameterDataViewKey')
      if (node.type === 'r-button') {
        if (props['action'] === 'host-command') visitProperty(props, 'resultDataViewKey')
        if (typeof props['action'] === 'string') visitActionChildren(props, rowScope(props, inherited).key)
      }
      for (const [event, handler] of Object.entries(props)) {
        if (event === 'on') {
          if (isRecord(handler)) for (const declared of Object.values(handler)) visitHandler(declared)
        } else if (event.startsWith('on')) {
          visitHandler(handler)
        }
      }
      const key = props['dataViewKey']
      const member = props['dataMember'] ?? inherited?.member
      const field = props['dataField'] ?? props['field']
      const form = node.type === 'r-form' || node.type === 'r-detail'
      if (form || node.type === 'r-table' || node.type === 'r-list' || layoutProviders.has(node.type)) {
        scope = rowScope(props, inherited, form)
      }
      const row = member === undefined || member === 'currentRow' || member === 'value'
      const path = row && typeof field === 'string' ? field.trim() : undefined
      if (path && key === undefined && inherited?.key) visitInherited?.(inherited.key, path)
      // JSON 表格和大纲的子字段读取数组项，显式视图绑定仍独立解析。
      if (node.type === 'r-json' && props['dataMember'] !== 'rows'
        && (props['mode'] === 'outline' || props['mode'] === 'rows')) scope = undefined
      visitConfig(props, scope, {rowField:path, type:node.type})
    }
    if (Array.isArray(node.children)) {
      for (const child of node.children) if (isSparkNode(child)) visitNode(child, scope)
    }
  }

  type BindingOwner = Readonly<{rowField: string | undefined; type: string}>
  const visitConfig = (config: Record<string, unknown>, scope?: RowScope, owner?: BindingOwner): void => {
    if (visitedConfigs.has(config)) return
    visitedConfigs.add(config)
    for (const property of bindingProperties) visitProperty(config, property, property === 'dataViewKey' ? owner?.rowField : undefined)
    const additionalNodeSources = config['additionalNodeSources']
    if (Array.isArray(additionalNodeSources)) {
      for (const source of additionalNodeSources) {
        if (isRecord(source)) visitProperty(source, 'dataViewKey')
      }
    }
    const children = config['children']
    if (Array.isArray(children)) {
      for (const child of children) if (isSparkNode(child)) visitNode(child, scope)
    }
    for (const property of structuredProperties) {
      const nested = config[property]
      if (!isRecord(nested)) continue
      // RendererTable 给工具栏单独指定当前行，行操作区仍沿用自身配置。
      const tableToolbar = owner?.type === 'r-table' && property === 'toolbar'
      const parent = tableToolbar ? {key: scope?.key, member: 'currentRow'} : scope
      visitConfig(nested, property === 'filter' ? undefined : rowScope(nested, parent))
    }
  }

  for (const node of nodes) visitNode(node)
}
