/**
 * @module app:views/features/data-platform/data-set-management/design/ui/use-data-set-design-graph
 * 职责：关系画布的绑定投影、当前选择、连线新建/打开、删除入口与工具栏，以及 API 信息复制。
 * 边界：画布节点与关系来自元数据 DataView；连线新建只写原生关系定义视图草稿，失败时撤回本次草稿；不直连 HTTP。
 * AI用途：画布节点缺失、连线无法新建、删除按钮禁用或工具栏行为异常时从这里入手。
 */
import {computed, nextTick} from 'vue'
import {buildDataViewKey, RequestState} from '@spark-appworks/spark-data'
import type {RendererGraphApi, RGraphProps} from '@spark-appworks/spark-component'
import {isRecord} from '@spark-appworks/spark-utils'
import type {LowcodeDataSpaceDesignSession} from '@/platform-adapters/data-space/view-design/view-design'
import type {DataSetDesignFileModel} from './use-data-set-design-file-model'
import type {DataSetDesignHierarchy} from './use-data-set-design-hierarchy'
import type {DataSetDesignLayout} from './use-data-set-design-layout'
import type {DataSetDesignParameters} from './use-data-set-design-parameters'
import type {DataSetDesignPending} from './use-data-set-design-pending'
import type {DataSetDesignSelection} from './use-data-set-design-selection'
import type {DataSetDesignState} from './use-data-set-design-state'

/** 页面模板 ref 持有的、画布簇需要调用的子组件句柄。 */
export type DataSetDesignGraphEditors = Readonly<{
  /** 承载模型关系的设计图。 */
  graph: Readonly<{value: RendererGraphApi | undefined}>
  /** 编辑文件视图的查询与展示声明。 */
  fileViewEditor: Readonly<{value: Readonly<{previewBindingRemoval: () => Promise<void>}> | undefined}>
  /** 检查删除模型的目标与依赖。 */
  modelRemovalEditor: Readonly<{value: Readonly<{preview: () => Promise<void>}> | undefined}>
  /** 编辑资源间的关联条件。 */
  relationEditor: Readonly<{value: Readonly<{remove: () => Promise<void>}> | undefined}>
}>

/** 读取浏览器剪贴板；非安全上下文可能缺失，声明为可选以保留运行时判断。 */
function readClipboard(): Clipboard | undefined {return navigator.clipboard}

/** 读取全局 crypto；缺失时返回 undefined，由调用处给出明确失败。 */
function readCrypto(): Crypto | undefined {return globalThis.crypto}

/** await 之后重新读取设计会话的共享配置视图，不沿用 await 之前的类型收窄。 */
function readViewState(session: LowcodeDataSpaceDesignSession) {return session.viewState}

/** 画布簇输入：共享页面状态、前序簇、模板 ref 句柄与页面重新打开动作。 */
export type DataSetDesignGraphOptions = Readonly<{
  /** 本次设计会话持有的选择与编辑状态。 */
  state: DataSetDesignState
  /** 按父子层级组织的模型结构。 */
  hierarchy: DataSetDesignHierarchy
  /** 当前尚未完成的编辑或写入。 */
  pending: DataSetDesignPending
  /** 保存关系图节点与连线的布局。 */
  layout: DataSetDesignLayout
  /** 当前作业所定位的模型或连线。 */
  selection: DataSetDesignSelection
  /** 当前文件来源所对应的模型。 */
  fileModel: DataSetDesignFileModel
  /** 当前数据源涉及的输入参数。 */
  parameters: DataSetDesignParameters
  /** 按设计职责组织的编辑实例。 */
  editors: DataSetDesignGraphEditors
  /** 页面重新打开动作（工具栏“重新打开”）。 */
  load: () => Promise<void>
}>

/** 创建画布簇。 */
export function useDataSetDesignGraph(options: DataSetDesignGraphOptions) {
  const {
    session, revision, busy, loading, error, apiMessage, selectedId, definitionLoading, parameterOpen, detailOpen, layoutEdit,
    activeFileSection, showDirectory, targetId, view, changed, readError, isActive,
  } = options.state
  const {relationDisplayView} = options.hierarchy
  const {isPending, hasPending, definitionPending} = options.pending
  const {
    layoutState, layoutPending, unboundViewKey, unboundEdgeViewKey, unboundEdgeSelectedId, unboundSelectedId, addModelNode,
    removeUnboundNode, removeUnboundEdge, layoutAction,
  } = options.layout
  const {selected, selectNode, openDefinition} = options.selection
  const {fileBindingKey} = options.fileModel
  const {parameterViewKey} = options.parameters
  const {graph, fileViewEditor, modelRemovalEditor, relationEditor} = options.editors
  const {load} = options
  // await 之后重新读取详情窗口状态，不沿用 await 之前的收窄结果。
  const detailVisible = (): boolean => detailOpen.value
  async function copyApi(): Promise<void> {
    const current = session.value
    if (!current || loading.value || isPending() || parameterOpen.value) return
    busy.value = true; apiMessage.value = ''; error.value = ''
    try {
      const content = await current.readApiInfo()
      if (!isActive() || current !== session.value || targetId.value !== current.targetId) return
      if (current.viewState?.dirty) throw new Error('配置已变化，请重新读取 API 信息')
      const clipboard = readClipboard()
      if (!clipboard?.writeText) throw new Error('当前环境不支持剪贴板写入')
      await clipboard.writeText(content)
      if (isActive() && current === session.value) apiMessage.value = 'API 信息已复制（空间、模型、正式主键及命名视图）'
    } catch (cause) {if (isActive() && current === session.value) error.value = readError(cause)}
    finally {if (isActive() && current === session.value) busy.value = false}
  }
  function selectEdgeModel(endpoint: 'source' | 'target'): void {
    const modelId = layoutEdit.value?.connection(unboundEdgeSelectedId.value)?.[endpoint]
    if (modelId) selectNode(layoutEdit.value?.nodes.rows.some(row => row['rowid'] === modelId)
      ? `unbound:${modelId}` : JSON.stringify(['Base_DataModel', modelId]))
  }
  async function openPendingEdge(id: string): Promise<void> {
    const current = session.value, edge = layoutEdit.value?.connection(id)
    if (!edge) return
    selectNode(`unbound-edge:${id}`, false)
    if (selectedId.value !== `unbound-edge:${id}`) return
    await openDefinition()
    if (!isActive() || session.value !== current || selectedId.value !== `unbound-edge:${id}` || !detailOpen.value) return
    try {
      graphTable(edge.source); graphTable(edge.target)
      if (layoutPending.value) throw new Error('请先保存当前布局，再配置模型关系')
      await connectGraph(edge, id)
    } catch (cause) {error.value = readError(cause)}
  }
  const graphBinding = computed(() => {
    revision.value
    if (definitionLoading.value) return null
    const current = session.value, scenarioId = current?.metadataDataSet.scenarioId
    if (!current || !scenarioId) return null
    const endpoints: Record<string, string> = {}
    if (current.metadataDataSet.destroyed) return null
    // 画布展示文件中的模型绑定；保存失效的运行投影不参与展示或编辑。
    let tables: unknown
    try {tables = current.viewState?.config['tables']} catch {return null} // 失效owner由definitionMessages显示；不投影旧图。
    const models = current.metadataDataSet.getView('Base_DataModel', 'default')
    for (const [tableName, table] of Object.entries(isRecord(tables) ? tables : {})) {
      const binding = isRecord(table) ? table['modelBinding'] : undefined
      if (!isRecord(binding) || typeof binding['modelId'] !== 'string') continue
      const modelId = binding['modelId'], matches = models?.rows.filter(row => row['rowid'] === modelId) ?? []
      const row = matches[0]
      if (!models || matches.length !== 1 || !row || row['Name'] !== binding['modelName'] || row['dataSetId'] !== current.targetId
        || !['rowid', 'Name', 'dataSetId'].every(field => models.fieldAccess(row, field).read === 'visible')) continue
      endpoints[tableName] = modelId
    }
    const files = current.metadataDataSet.getView('DataTableBindingDefinition', 'fileModels')
    if (files?.requestState === RequestState.Loaded) for (const row of files.rows) {
      const key = files.getPkKey(row)
      if (typeof key === 'string' && typeof row['tableName'] === 'string' && row['dataSetId'] === current.targetId
        && ['dataSetId', 'tableName', 'resourceType'].every(field => files.fieldAccess(row, field).read === 'visible')) endpoints[row['tableName']] = key
    }
    const tableEndpoints = {...endpoints}
    const conflictingEndpoints = new Set<string>()
    for (const row of layoutEdit.value?.edges.rows ?? []) for (const [field, endpoint] of [['parentTable', 'source'], ['childTable', 'target']] as const) {
      const key = String(row[field]), id = String(row[endpoint])
      if (Object.hasOwn(endpoints, key) && endpoints[key] !== id) conflictingEndpoints.add(key)
      else endpoints[key] = id
    }
    for (const key of conflictingEndpoints) Reflect.deleteProperty(endpoints, key)
    return {nodes: buildDataViewKey('Base_DataModel', 'default', scenarioId),
      sources: [{dataViewKey: buildDataViewKey('DataTableBindingDefinition', 'fileModels', scenarioId), labelField: 'tableName', descriptionField: '', nodeCaptionField: 'resourceType'},
        ...unboundViewKey.value ? [{dataViewKey: unboundViewKey.value}] : []],
      edges: buildDataViewKey('DataResourceRelationDefinition', relationDisplayView()?.viewId ?? 'graph', scenarioId), tableEndpoints, endpoints,
      positions: layoutState.value?.positions ?? {}}
  })
  const graphDeleteBlocked = computed(() => {
    revision.value
    if (busy.value || loading.value || parameterOpen.value || detailOpen.value || definitionPending.value) return true
    if (unboundSelectedId.value || unboundEdgeSelectedId.value) return !layoutState.value?.editable
    if (layoutPending.value || !graphCurrent.value) return true
    const node = selected.value, current = node?.table === 'DataResourceRelationDefinition'
      ? relationDisplayView() : node?.table ? view(node.table) : undefined
    const row = node?.rowKey === undefined ? undefined : current?.rows.find(item => current.getPkKey(item) === node.rowKey)
    if (!row) return true
    // 原生关系是文件配置编辑域；删除条件由原关系owner校验，不能套用数据库行删除权限。
    if (node?.table === 'DataResourceRelationDefinition') return session.value?.viewState?.saveStatus !== 'idle'
    if (node?.table === 'DataTableBindingDefinition') return session.value?.viewState?.saveStatus !== 'idle' || current?.deleteActionState(row) !== 'enabled'
    return current?.deleteActionState(row) !== 'enabled'
  })
  async function deleteGraphSelection(expectedSelection: string): Promise<void> {
    if (expectedSelection !== selectedId.value || graphDeleteBlocked.value) return
    if (unboundSelectedId.value) {removeUnboundNode(); return}
    if (unboundEdgeSelectedId.value) {removeUnboundEdge(); return}
    const current = session.value, kind = graphCurrent.value?.kind
    if (!current || !kind) return
    const fileModel = selected.value?.table === 'DataTableBindingDefinition'
    await openDefinition(kind === 'node' && !fileModel ? 'remove' : 'edit')
    if (!isActive() || current !== session.value || selectedId.value !== expectedSelection || !detailOpen.value) return
    error.value = ''
    await nextTick()
    if (!isActive() || current !== session.value || selectedId.value !== expectedSelection || !detailVisible()) return
    if (fileModel) {
      activeFileSection.value = 'views'; await nextTick()
      await fileViewEditor.value?.previewBindingRemoval()
    } else if (kind === 'node') await modelRemovalEditor.value?.preview()
    else await relationEditor.value?.remove()
  }
  const graphToolbar = computed(() => {
    const selection = selectedId.value
    const iconStyle = {plain: true, round: true, buttonSize: 'small'}
    const secondaryStyle = {plain: true, buttonSize: 'small'}
    return {wrap: true, class: 'data-space-design-graph-toolbar', children: [
    {type: 'r-button', props: {'data-action': 'select-graph-current', label: '选择', icon: 'Aim', ...iconStyle, disabled: busy.value, onClick: () => graph.value?.selectCurrent()}},
    {type: 'r-button', props: {'data-action': 'add-model-node', label: '新增模型', buttonType: 'primary', icon: 'Plus', ...iconStyle, disabled: definitionPending.value || parameterOpen.value || detailOpen.value || !layoutState.value?.editable, onClick: addModelNode}},
    {type: 'r-button', props: {'data-action': 'center-graph', label: '居中', icon: 'Aim', ...iconStyle, disabled: busy.value, onClick: () => graph.value?.center()}},
    {type: 'r-button', props: {'data-action': 'fit-graph', label: '全图', icon: 'FullScreen', ...iconStyle, disabled: busy.value, onClick: () => graph.value?.fitView()}},
    {type: 'r-button', props: {'data-action': 'arrange-graph', label: '对齐',
      icon: 'Grid', ...iconStyle, disabled: busy.value || definitionPending.value || parameterOpen.value || detailOpen.value || !layoutState.value?.editable, onClick: () => graph.value?.arrange()}},
    {type: 'r-button', props: {'data-action': 'zoom-in-graph', label: '放大', icon: 'ZoomIn', ...iconStyle, disabled: busy.value, onClick: () => graph.value?.zoomIn()}},
    {type: 'r-button', props: {'data-action': 'zoom-out-graph', label: '缩小', icon: 'ZoomOut', ...iconStyle, disabled: busy.value, onClick: () => graph.value?.zoomOut()}},
    {type: 'r-button', props: {label: '输入参数', ...iconStyle, onClick: () => selectNode('parameters')}},
    {type: 'r-button', props: {'data-action': 'copy-api', label: '复制API', icon: 'DocumentCopy', ...iconStyle, dataViewKey: parameterViewKey.value,
      visible: !!parameterViewKey.value, disabled: loading.value || hasPending.value || parameterOpen.value, onClick: copyApi}},
    {type: 'r-button', props: {'data-action': 'remove-graph-selection', label: '删除', buttonType: 'danger', icon: 'Delete', ...iconStyle,
      dataViewKey: unboundSelectedId.value ? unboundViewKey.value : unboundEdgeSelectedId.value ? unboundEdgeViewKey.value
        : selected.value?.table === 'DataTableBindingDefinition' ? fileBindingKey.value : graphCurrent.value?.kind === 'edge' ? graphBinding.value?.edges : graphBinding.value?.nodes,
      disabled: graphDeleteBlocked.value, onClick: () => deleteGraphSelection(selection)}},
    {type: 'r-button', props: {'data-action': 'save-layout', label: '保存布局', buttonType: 'primary', icon: 'DocumentChecked', ...iconStyle,
      disabled: busy.value || !layoutPending.value || !!layoutState.value?.error || layoutState.value?.status !== 'idle', onClick: () => layoutAction('save')}},
    ], tail: {children: [
    {type: 'r-button', props: {'data-action': 'toggle-directory', label: showDirectory.value ? '收起模型目录' : '模型目录', ...secondaryStyle,
      'aria-expanded': showDirectory.value, 'aria-controls': 'data-space-directory', onClick: () => {showDirectory.value = !showDirectory.value}}},
    {type: 'r-button', props: {label: '重新打开', ...secondaryStyle, disabled: loading.value || hasPending.value || parameterOpen.value, onClick: load}},
    {type: 'r-button', props: {label: '模型关系', ...secondaryStyle, dataViewKey: graphBinding.value?.edges, onClick: () => selectNode('native-relations')}},
    {type: 'r-button', props: {label: '数据级联', ...secondaryStyle, onClick: () => selectNode('cascades')}},
    {type: 'r-button', props: {'data-action': 'cancel-layout', label: '取消布局修改', ...secondaryStyle,
      disabled: busy.value || !layoutPending.value || layoutState.value?.staged, onClick: () => layoutAction('cancel')}},
    {type: 'r-button', props: {'data-action': 'verify-layout', label: '核验布局保存', ...secondaryStyle,
      visible: layoutState.value?.staged && layoutState.value.status === 'unknown', disabled: busy.value, onClick: () => layoutAction('verify')}},
    {type: 'r-button', props: {'data-action': 'preview-layout', label: '预览远端布局文件', ...secondaryStyle,
      visible: layoutPending.value, disabled: busy.value, onClick: () => layoutAction('preview')}},
  ]}}})
  const graphCurrent = computed(() => {
    if (unboundSelectedId.value) return {kind: 'node' as const, id: unboundSelectedId.value}
    if (unboundEdgeSelectedId.value) return {kind: 'edge' as const, id: unboundEdgeSelectedId.value}
    const node = selected.value
    if (node?.rowKey === undefined || node.unplacedReason) return null
    if (node.table === 'Base_DataModel' || node.table === 'DataTableBindingDefinition') return {kind: 'node' as const, id: node.rowKey}
    if (node.table === 'DataResourceRelationDefinition') return {kind: 'edge' as const, id: node.rowKey}
    return null
  })
  function graphTable(modelId: string | number): string {
    const files = session.value?.metadataDataSet.getView('DataTableBindingDefinition', 'fileModels')
    const models = files?.rows.some(row => files.getPkKey(row) === modelId) ? files : view('Base_DataModel')
    if (models?.requestState !== RequestState.Loaded || models.mutating || models.rows.length !== models.total
      || models.queryContext['dataSpaceId'] !== session.value?.targetId) throw new Error('当前模型查询尚未完整确认')
    const rows = models.rows.filter(row => models.getPkKey(row) === modelId && row['dataSetId'] === session.value?.targetId
      && (models === files ? ['tableName', 'dataSetId'] : ['rowid', 'dataSetId']).every(field => models.fieldAccess(row, field).read === 'visible'))
    const bindings = Object.entries(graphBinding.value?.tableEndpoints ?? {}).filter(([, id]) => id === modelId)
    const binding = bindings[0]
    if (rows.length !== 1 || bindings.length !== 1 || !binding) throw new Error('连线两端须唯一对应当前空间可读模型和表绑定')
    return binding[0]
  }
  const graphConnectKeys = computed(() => {
    revision.value
    if (definitionPending.value || parameterOpen.value || detailOpen.value || !graphBinding.value) return []
    try {
      return layoutState.value?.editable ? layoutState.value.draggableKeys : []
    } catch {return []}
  })
  async function connectGraph(event: Readonly<{source: string | number; target: string | number}>, pendingId?: string): Promise<void> {
    const current = session.value, relations = view('DataResourceRelationDefinition')
    if (!current || !relations || parameterOpen.value || isPending(false)) return
    if (!pendingId) {
      const prior = layoutEdit.value?.edges.rows.find(row => row['source'] === event.source && row['target'] === event.target)
      if (prior) {selectedId.value = `unbound-edge:${String(prior['rowid'])}`; changed(); return}
      let bound = true
      try {graphTable(event.source); graphTable(event.target)} catch {bound = false}
      if (!bound || layoutPending.value) {
        try {
          if (typeof event.source !== 'string' || typeof event.target !== 'string') throw new Error('模型节点身份无效')
          const id = layoutEdit.value?.connect(event.source, event.target)
          if (id) {selectedId.value = `unbound-edge:${id}`; error.value = ''; changed()}
        } catch (cause) {error.value = readError(cause)}
        return
      }
    }
    let addedId: string | undefined
    try {
      await current.loadRelationDefinitions()
      await relations.refresh()
      if (relations.loadingError) throw relations.loadingError
      if (!isActive() || session.value !== current) return
      const file = current.viewState
      if (!file || file.dirty || file.saveStatus !== 'idle') throw new Error('请先处理共享配置再建立关系')
      const parentTable = graphTable(event.source), childTable = graphTable(event.target)
      const existing = relations.rows.filter(row => row['parentTable'] === parentTable && row['childTable'] === childTable)
      if (!pendingId && existing.length > 1) throw new Error('两端已有多条关系，请从模型关系列表选择要编辑的定义')
      const original = existing[0]
      if (original && !pendingId) {
        const key = relations.getPkKey(original)
        if (key === undefined) throw new Error('现有关系身份不可确认')
        selectNode(JSON.stringify(['DataResourceRelationDefinition', key]))
      } else {
        busy.value = true
        const cryptoApi = readCrypto()
        if (typeof cryptoApi?.randomUUID !== 'function') throw new Error('当前环境无法安全生成关系标识')
        addedId = pendingId ?? cryptoApi.randomUUID().replaceAll('-', '').toUpperCase()
        await relations.addRow({dataSetId: current.targetId, relationId: addedId, parentTable, childTable})
        if (!isActive() || session.value !== current || readViewState(current)?.revision !== file.revision
          || readViewState(current)?.text !== file.text || graphTable(event.source) !== parentTable || graphTable(event.target) !== childTable) throw new Error('连线期间目标或配置已变化，本次新增取消')
        const row = relations.rows.find(item => item['relationId'] === addedId), key = row && relations.getPkKey(row)
        if (key === undefined) throw new Error('新增关系草稿身份不可确认')
        selectedId.value = JSON.stringify(['DataResourceRelationDefinition', key])
      }
      error.value = ''; changed()
      await openDefinition()
    } catch (cause) {
      if (addedId && !relations.destroyed) {
        const row = relations.rows.find(item => item['relationId'] === addedId), key = row && relations.getPkKey(row)
        if (key !== undefined) await relations.removeRow(key)
      }
      if (isActive() && session.value === current) error.value = readError(cause)
    } finally {if (isActive() && session.value === current) {busy.value = false; changed()}}
  }
  const selectGraph: NonNullable<RGraphProps['onSelect']> = event => {
    if (event.kind === 'edge' && layoutEdit.value?.connection(String(event.id))) {
      const id = `unbound-edge:${event.id}`
      if (event.open) {event.control.cancel = true; void openPendingEdge(String(event.id))}
      else {selectNode(id, false); event.control.cancel = selectedId.value !== id}
      return
    }
    const fileNodes = session.value?.metadataDataSet.getView('DataTableBindingDefinition', 'fileModels')
    const fileNode = fileNodes?.rows.some(row => fileNodes.getPkKey(row) === event.id)
    const id = event.kind === 'node' && layoutEdit.value?.nodes.rows.some(row => row['rowid'] === event.id) ? `unbound:${event.id}`
      : JSON.stringify([event.kind === 'node' ? (fileNode ? 'DataTableBindingDefinition' : 'Base_DataModel') : 'DataResourceRelationDefinition', event.id])
    selectNode(id, event.open)
    event.control.cancel = selectedId.value !== id
  }
  return {
    /** 将关系图选择关联到视图的绑定。 */
    graphBinding,
    /** 为当前图操作提供的动作入口。 */
    graphToolbar,
    /** 当前图中定位的对象。 */
    graphCurrent,
    /** 允许参与连接的图元素键集合。 */
    graphConnectKeys,
    /** 按当前选择建立模型间的连线。 */
    connectGraph,
    /** 更新当前关系图选择。 */
    selectGraph,
    /** 定位连线所关联的模型。 */
    selectEdgeModel,
    /** 打开尚未绑定关系的连线。 */
    openPendingEdge}
}

/** 画布簇的返回形状。 */
export type DataSetDesignGraph = ReturnType<typeof useDataSetDesignGraph>
