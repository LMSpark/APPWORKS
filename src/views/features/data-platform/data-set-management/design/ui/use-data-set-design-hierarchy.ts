/**
 * @module app:views/features/data-platform/data-set-management/design/ui/use-data-set-design-hierarchy
 * 职责：把已授权的元数据视图投影为设计层次树、未归类记录、导航视图行与定义状态提示。
 * 边界：只读投影；定义、编辑与保存仍在原元数据视图；记录序号只定位本次读取，不是正式身份。
 * AI用途：目录树缺项、未归类提示或定义状态文案异常时从这里入手。
 */
import {computed, watch} from 'vue'
import {RequestState, type DataRow, type DataView} from '@spark-appworks/spark-data'
import {isRecord} from '@spark-appworks/spark-utils'
import type {DataSetDesignState} from './use-data-set-design-state'

/** 一个设计记录字段的读取位置；source 省略时使用 table 的默认视图。 */
export type DataSetDesignCell = Readonly<{
  /** 当前操作所对应的数据表。 */
  table: string;
  /** 从原视图取得的目标行。 */
  row: DataRow;
  /** 在所属模型中定位所选字段。 */
  field: string;
  /** 当前模型读取数据的来源。 */
  source?: DataView | undefined
}>
/** 设计层次树的一个节点；rowKey 与 recordIndex 只定位本次读取。 */
export type DataSetDesignNode = {
  /** 按原始身份定位设计对象。 */
  id: string;
  /** 向使用者展示的对象名称。 */
  label: string;
  /** 当前操作所对应的数据表。 */
  table?: string;
  /** 在目标表内精确定位命名视图。 */
  viewId?: string;
    /** 在元数据视图中定位目标的行键。 */
    rowKey?: string | number;
    /** 承载模型与视图编辑的工作区。 */
    workspace?: 'views' | 'fields';
    /** 展示所选设计对象的用途。 */
    description?: string;
    /** 当前节点下的直接子项。 */
    children?: DataSetDesignNode[];
    /** 用于定位记录所在位置的索引。 */
    recordIndex?: number;
    /** 说明当前声明无法放入关系树的原因。 */
    unplacedReason?: string;
    /** 本次准备移除的模型标识。 */
    removalModelId?: string
  }

/** 层次簇输入：共享页面状态。 */
export type DataSetDesignHierarchyOptions = Readonly<{
  /** 本次设计会话持有的选择与编辑状态。 */
  state: DataSetDesignState
}>

/** 创建层次投影簇；先注册工作台刷新观察，再注册导航行同步观察。 */
export function useDataSetDesignHierarchy(options: DataSetDesignHierarchyOptions) {
  const {session, revision, workbench, workbenchError, navigationView, selectedId, definitionLoading, readError, view} = options.state
  watch(revision, () => {
    try {workbench.value?.refresh(); workbenchError.value = ''}
    catch (cause) {workbenchError.value = cause instanceof Error ? cause.message : String(cause)}
  })
  function readable(cell: DataSetDesignCell): boolean {
    const {table, row, field} = cell, source = cell.source ?? view(table)
    try {return !table.startsWith('Base_') || source?.fieldAccess(row, field).read === 'visible'}
    catch {return false}
  }
  function text(cell: DataSetDesignCell): string {
    if (!readable(cell)) return '不可读'
    const value = cell.row[cell.field]
    return typeof value === 'string' ? value : value === undefined || value === null ? '—' : JSON.stringify(value)
  }
  function rowNode(table: string, row: DataRow, label: string): DataSetDesignNode | null {
    const rowKey = view(table)?.getPkKey(row)
    if (rowKey === undefined || !readable({table, row, field: table.startsWith('Base_') ? 'rowid' : 'dataSetId'})) return null
    return {id: JSON.stringify([table, rowKey]), table, rowKey, label}
  }
  function nodes(table: string, label: string, parentId?: string): DataSetDesignNode[] {
    const source = table === 'DataResourceRelationDefinition' ? relationDisplayView() : view(table)
    return (source?.rows ?? []).flatMap(row => {
      if (parentId !== undefined && (!readable({table, row, field: 'dataModelId'}) || row['dataModelId'] !== parentId)) return []
      const title = table === 'DataViewCascadeDefinition' && row['cascadeId'] === undefined
        ? `${text({table, row, field: 'parentTable'})}@${text({table, row, field: 'parentViewId'})} → ${text({table, row, field: 'childTable'})}@${text({table, row, field: 'childViewId'})}`
        : text({table, row, field: label})
      const node = rowNode(table, row, title)
      return node ? [node] : []
    })
  }
  const title = computed(() => {
    revision.value
    const row = view('Base_DataSet')?.rows[0]
    return row ? text({table: 'Base_DataSet', row, field: 'Name'}) : '通过 URL 传入一个目标空间'
  })
  function unplacedReason(table: string, row: DataRow, source = view(table)): string {
    const identity = table.startsWith('Base_') ? 'rowid' : 'dataSetId'
    if (!readable({table, row, field: identity, source})) return '记录身份不可读，无法确定层次位置。'
    if (source?.getPkKey(row) === undefined || table === 'Base_DataModel' && typeof row['rowid'] !== 'string') return '记录身份为空或无效，无法确定层次位置。'
    if (table === 'Base_DataModel_Field' || table === 'DataViewDefinition') {
      if (!readable({table, row, field: 'dataModelId', source})) return '所属模型身份不可读，无法确定归属。'
      if (typeof row['dataModelId'] !== 'string' || !row['dataModelId'].trim()) return '所属模型身份为空或无效。'
      return '所属模型未出现在当前可读模型列表；无法据此判断模型不存在或没有读取权限。'
    }
    return '记录无法归入当前层次，请核查定义身份。'
  }
  // 待删除对象的工作区只读取DataView原生删除快照，保留取消/核验入口，不复制编辑状态。
  const bindingRows = computed(() => {
    revision.value
    const bindings = view('DataTableBindingDefinition')
    return bindings ? [...bindings.rows, ...[...bindings.dirtyTracking.pendingDeleteIds].flatMap(id => {
      const snapshot = bindings.dirtyTracking.getPendingDeleteSnapshot(id)
      return snapshot ? [snapshot] : []
    })] : []
  })
  const hierarchy = computed(() => {
    revision.value
    const current = session.value
    if (!current) return {nodes: [], messages: []}
    const modelNodes = (view('Base_DataModel')?.rows ?? []).flatMap(row => {
      const node = rowNode('Base_DataModel', row, text({table: 'Base_DataModel', row, field: 'Name'}))
      if (!node || typeof row['rowid'] !== 'string') return []
      const fields = nodes('Base_DataModel_Field', 'Name', row['rowid'])
      // 暂存或未决删除只保留原命令的恢复入口，不把目标重新插入正式字段视图。
      for (const removal of current.getModelFieldRemovals(row['rowid'], 'default')) {
        const target = removal.getState().preview
        if (target && !fields.some(field => field.rowKey === target.id)) fields.push({
          id: JSON.stringify(['Base_DataModel_Field', target.id]), table: 'Base_DataModel_Field', rowKey: target.id,
          label: `${target.name}（待处理删除）`, removalModelId: target.modelId,
        })
      }
      const views = nodes('DataViewDefinition', 'viewId', row['rowid'])
      const fieldDirectory = view('Base_DataModel_Field')
      const fieldCount = fieldDirectory?.refreshPending ? '待更新'
        : fieldDirectory?.requestState === RequestState.Loaded ? fields.length
          : fieldDirectory?.requestState === RequestState.Failed ? '读取失败' : '未加载'
      node.children = [{id: `${node.id}:fields`, label: `字段（${fieldCount}）`, children: fields},
        {id: `${node.id}:views`, label: `数据视图（${views.length}）`, table: 'Base_DataModel', rowKey: row['rowid'], workspace: 'views', children: views}]
      return [node]
    })
    for (const row of bindingRows.value) {
      const configuration = row['configuration'], tableName = row['tableName']
      if (row['dataSetId'] !== current.targetId || typeof tableName !== 'string' || !isRecord(configuration)
        || configuration['resourceType'] !== 'file' || typeof configuration['resourceId'] !== 'string' || configuration['modelBinding'] !== undefined) continue
      const node = rowNode('DataTableBindingDefinition', row, tableName)
      if (!node) continue
      const views = (view('DataViewDefinition')?.rows ?? []).flatMap(item => {
        if (item['dataSetId'] !== current.targetId || item['tableName'] !== tableName || item['dataModelId'] !== undefined || item['dataModelName'] !== undefined) return []
        const child = rowNode('DataViewDefinition', item, text({table: 'DataViewDefinition', row: item, field: 'viewId'}))
        return child ? [child] : []
      })
      node.children = [{...node, id: `${node.id}:fields`, label: `字段（${Array.isArray(configuration['columns']) ? configuration['columns'].length : 0}）`, workspace: 'fields'},
        {...node, id: `${node.id}:views`, label: `数据视图（${views.length}）`, workspace: 'views', children: views}]
      modelNodes.push(node)
    }
    const root: DataSetDesignNode = {id: 'space', label: title.value, table: 'Base_DataSet', rowKey: current.targetId, children: [
      {id: 'parameters', label: '输入参数'}, {id: 'models', label: `模型（${modelNodes.length}）`, children: modelNodes},
      {id: 'relations', label: '模型关系', description: '模型之间的稳定关系，以完整过滤表达式定义；不会因选中或输入变化而改写。', children: [
        {id: 'native-relations', label: '原生关系定义', children: nodes('DataResourceRelationDefinition', 'relationId')},
        {id: 'source-relations', label: `数据库来源记录${view('Base_DataModel_Relation')?.requestState === RequestState.Loaded ? '' : '（未加载）'}`, children: nodes('Base_DataModel_Relation', 'rowid')},
      ]},
      {id: 'cascades', label: '数据级联', description: '输入值变化 → 子选项视图重新查询 → 按配置处理子值。与模型关系独立。',
        children: nodes('DataViewCascadeDefinition', 'cascadeId')},
    ]}
    const placed = new Map<string, Set<string | number>>()
    function collect(items: DataSetDesignNode[]): void {
      for (const node of items) {
        if (node.table && node.rowKey !== undefined) {
          const keys = placed.get(node.table) ?? new Set<string | number>()
          keys.add(node.rowKey); placed.set(node.table, keys)
        }
        if (node.children) collect(node.children)
      }
    }
    collect([root])
    const groups: DataSetDesignNode[] = [], messages: string[] = []
    let count = 0
    for (const [table, label, nameField] of [
      ['Base_DataModel', '模型', 'Name'], ['Base_DataModel_Field', '字段', 'Name'], ['DataViewDefinition', '数据视图', 'viewId'],
      ['Base_DataModel_Relation', '数据库关系', 'rowid'], ['DataResourceRelationDefinition', '原生关系', 'relationId'], ['DataViewCascadeDefinition', '数据级联', 'cascadeId'],
    ] as const) {
      const children = (view(table)?.rows ?? []).flatMap((row, recordIndex): DataSetDesignNode[] => {
        const key = view(table)?.getPkKey(row)
        if (key !== undefined && placed.get(table)?.has(key)) return []
        // The index only locates this read result; it is never a formal identity or a write target.
        return [{id: `unplaced:${table}:${recordIndex}`, table, recordIndex,
          label: `记录 ${recordIndex + 1} · ${text({table, row, field: nameField})} · ${text({table, row, field: table.startsWith('Base_') ? 'rowid' : 'dataSetId'})}`,
          unplacedReason: unplacedReason(table, row)}]
      })
      if (table === 'Base_DataModel_Field') for (const {view: source, recordIndex} of workbench.value?.unplacedNamedFields() ?? []) {
        const row = source.rows[recordIndex]
        if (row === undefined) continue
        children.push({id: `unplaced:${table}:${source.viewId}:${recordIndex}`, table, viewId: source.viewId, recordIndex,
          label: `记录 ${recordIndex + 1} · ${text({table, row, field: nameField, source})} · ${text({table, row, field: 'rowid', source})}`,
          unplacedReason: unplacedReason(table, row, source)})
      }
      if (!children.length) continue
      count += children.length
      groups.push({id: `unplaced:${table}`, label: `${label}（${children.length}）`, children})
      messages.push(`${label}有 ${children.length} 条记录无法定位到可读的模型或身份；未归入层次，请核查数据权限和定义归属。`)
    }
    if (count) root.children?.push({id: 'unplaced', label: `未归类定义（${count}）`, children: groups,
      description: '以下记录已由当前元数据查询读取，但身份或模型归属尚未确认。选择记录查看可读字段和具体原因；核实正式模型与数据权限后重新打开，不将其视为已删除。'})
    return {nodes: [root], messages}
  })
  const tree = computed(() => hierarchy.value.nodes)
  const treeMessages = computed(() => hierarchy.value.messages)
  // This local projection contains only already-authorized navigation labels and identities.
  // Definitions, edits and persistence remain in their original metadata views.
  watch(() => JSON.stringify(tree.value), () => {
    const current = navigationView.value
    if (!current || current.destroyed) return
    const rows: DataRow[] = []
    function collect(items: DataSetDesignNode[], parentId: string | null): void {
      for (const item of items) {
        rows.push({id: item.id, label: item.label, parentId})
        if (item.children) collect(item.children, item.id)
      }
    }
    collect(tree.value, null)
    current.replaceRows(rows)
    current.setCurrentRowById(rows.some(row => row['id'] === selectedId.value) ? selectedId.value : null)
  })
  function findNode(id: string, candidates = tree.value): DataSetDesignNode | undefined {
    for (const node of candidates) {
      if (node.id === id) return node
      const child = node.children && findNode(id, node.children)
      if (child) return child
    }
    return undefined
  }
  function relationDisplayView(): DataView | undefined {
    const current = session.value
    try {
      const definitions = current?.metadataDataSet.getView('DataResourceRelationDefinition', 'default')
      // 原生定义的查询与目标运行装配独立；保存不切换到另一个视图的查询行身份。
      return definitions?.requestState === RequestState.Loaded && current?.relationDefinitionsReady
        ? definitions : current?.metadataDataSet.getView('DataResourceRelationDefinition', 'graph')
    }
    catch {return undefined} // 失效owner由definitionMessages诊断，不能再投影旧关系。
  }
  const definitionMessages = computed(() => {
    if (definitionLoading.value) return []
    revision.value
    const current = session.value
    if (!current) return []
    try {
      const status = current.definitionStatus
      if (status === 'absent') return ['尚无视图配置；正式模型、字段和输入参数仍可维护。']
      if (status === 'unloaded') return ['模型定义待按需读取；已保存的配置和画布仍可查看。']
      if (status === 'loading') return ['正在读取模型定义…']
      if (status === 'failed') {
        const failure = current.definitionError
        if (!failure) throw new Error('定义读取失败但缺少错误对象')
        return [failure.message]
      }
      return [...current.definitionDiagnostics]
    } catch (cause) {return [readError(cause)]}
  })
  const definitionNotice = computed(() => {
    try {return ['absent', 'unloaded'].includes(session.value?.definitionStatus ?? '')}
    catch {return false}
  })
  return {
    /** 标记该项是否可由当前查询读取。 */
    readable,
      /** 当前选择的说明或文档正文。 */
      text,
      /** 当前设计区域展示的标题。 */
      title,
      /** 原查询中与当前资源绑定的行。 */
      bindingRows,
      /** 供目录定位的层级节点。 */
      tree,
      /** 构建目录树时保留的诊断信息。 */
      treeMessages,
      /** 按原标识定位树节点。 */
      findNode,
      /** 承载关系展示数据的视图。 */
      relationDisplayView,
      /** 装载或检查定义时产生的提示。 */
      definitionMessages,
      /** 向当前定义编辑者展示的结果。 */
      definitionNotice,
  }
}

/** 层次投影簇的返回形状。 */
export type DataSetDesignHierarchy = ReturnType<typeof useDataSetDesignHierarchy>
