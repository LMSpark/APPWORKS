/**
 * @module @spark-appworks/spark-data:node-tree/spark-node-tree-visit-bindings
 * 职责：递归访问组件树中声明的数据视图绑定键。
 * 边界：只收集引用，不创建视图或推导用户权限。
 * AI用途：检查页面所需视图是否在调用场景中逐项装配。
 */
import { parseDataViewKey } from '../core/data-view-key.js'
import { isSparkNode, type SparkNode } from './spark-node.js'
import { isRecord } from '@spark-appworks/spark-utils'

/** 只为组件自身显式绑定的行视图传递字段路径。替换键不会改变字段和业务数据。 */
export function visitSparkNodeDataViewBindings(
  nodes: readonly SparkNode[],
  visit: (key: string, replace: (next: string) => void, rowField?: string) => void,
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
    const key = record[property]
    if (typeof key === 'string' && key.length > 0) visit(key, next => { record[property] = next }, rowField)
  }

  const visitActionChildren = (action: Record<string, unknown>): void => {
    visitAction(action['then'])
    if (action['action'] === 'confirm') {
      visitAction(action['onConfirm'])
      visitAction(action['onCancel'])
    }
  }

  const visitAction = (action: unknown): void => {
    if (!isRecord(action) || typeof action['action'] !== 'string' || visitedActions.has(action)) return
    visitedActions.add(action)
    if (dataViewActions.has(action['action'])) visitProperty(action, 'dataViewKey')
    if (action['action'] === 'host-command') visitProperty(action, 'resultDataViewKey')
    visitActionChildren(action)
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

  const visitNode = (node: SparkNode): void => {
    if (visitedNodes.has(node)) return
    visitedNodes.add(node)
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
        if (typeof props['action'] === 'string') visitActionChildren(props)
      }
      for (const [event, handler] of Object.entries(props)) {
        if (event === 'on') {
          if (isRecord(handler)) for (const declared of Object.values(handler)) visitHandler(declared)
        } else if (event.startsWith('on')) {
          visitHandler(handler)
        }
      }
      // 只有组件自身的行绑定消费字段。选项、动作和聚合结果有各自的字段语义。
      const member = props['dataMember']
      const field = props['dataField']
      const row = member === undefined || member === 'currentRow' || member === 'value'
      visitConfig(props, row && typeof field === 'string' ? field.trim() : undefined)
    }
    if (Array.isArray(node.children)) {
      for (const child of node.children) if (isSparkNode(child)) visitNode(child)
    }
  }

  const visitConfig = (config: Record<string, unknown>, rowField?: string): void => {
    if (visitedConfigs.has(config)) return
    visitedConfigs.add(config)
    for (const property of bindingProperties) visitProperty(config, property, property === 'dataViewKey' ? rowField : undefined)
    const additionalNodeSources = config['additionalNodeSources']
    if (Array.isArray(additionalNodeSources)) {
      for (const source of additionalNodeSources) {
        if (isRecord(source)) visitProperty(source, 'dataViewKey')
      }
    }
    const children = config['children']
    if (Array.isArray(children)) {
      for (const child of children) if (isSparkNode(child)) visitNode(child)
    }
    for (const property of structuredProperties) {
      const nested = config[property]
      if (isRecord(nested)) visitConfig(nested)
    }
  }

  for (const node of nodes) visitNode(node)
}
