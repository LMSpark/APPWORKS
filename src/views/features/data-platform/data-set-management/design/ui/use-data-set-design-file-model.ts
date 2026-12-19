/**
 * @module app:views/features/data-platform/data-set-management/design/ui/use-data-set-design-file-model
 * 职责：文件资源模型的新增绑定、当前文件上下文、模型配置保存/核验/放弃与字段/数据视图分区选择。
 * 边界：新增与保存只经元数据 DataSet/DataView 的 saveChanges 与精确回读；回执缺失或仅部分确认按失败呈现，不跨来源回滚。
 * AI用途：文件模型新增、保存未确认或回读失败提示异常时从这里入手。
 */
import {computed, watch} from 'vue'
import {buildDataViewKey, RequestState, type DataRow, type DataView, type SparkNode} from '@spark-appworks/spark-data'
import {isRecord} from '@spark-appworks/spark-utils'
import {LOWCODE_FILE_RESOURCE_REGISTRY, type LowcodeFileResourceDefinition} from '@/platform-adapters/resources/repository/file-resource-registry'
import type {DataSetDesignHierarchy} from './use-data-set-design-hierarchy'
import type {DataSetDesignPending} from './use-data-set-design-pending'
import type {DataSetDesignSelection} from './use-data-set-design-selection'
import type {DataSetDesignState} from './use-data-set-design-state'

/** 文件模型簇输入：共享页面状态与前序簇。 */
export type DataSetDesignFileModelOptions = Readonly<{
  /** 本次设计会话持有的选择与编辑状态。 */
  state: DataSetDesignState
  /** 按父子层级组织的模型结构。 */
  hierarchy: DataSetDesignHierarchy
  /** 当前尚未完成的编辑或写入。 */
  pending: DataSetDesignPending
  /** 当前作业所定位的模型或连线。 */
  selection: DataSetDesignSelection
}>

/** 创建文件模型簇；先注册文件上下文消失观察，再注册同步的分区选择观察。 */
export function useDataSetDesignFileModel(options: DataSetDesignFileModelOptions) {
  const {
    session, revision, busy, error, selectedId, detailOpen, activeFileSection, fileFieldEditing, fileBindingDirty, targetId,
    view, changed, readError, isActive,
  } = options.state
  const {bindingRows} = options.hierarchy
  const {hasPending} = options.pending
  const {selected} = options.selection
  async function stageFileResourceRow(target: DataView, values: DataRow): Promise<string | number> {
    const row = await target.addRow(values)
    const id = target.getPkKey(row)
    if (id === undefined || !target.dirtyTracking.pendingCreateIds.has(id)) throw Error('文件资源新增缺少原草稿身份')
    return id
  }
  async function addFileResourceBinding(resource: LowcodeFileResourceDefinition): Promise<void> {
    const current = session.value
    const dataSet = current?.metadataDataSet
    const bindings = dataSet?.getView('DataTableBindingDefinition', 'default')
    const definitions = dataSet?.getView('DataViewDefinition', 'default')
    if (bindings?.hasUnconfirmedSave || definitions?.hasUnconfirmedSave) {
      error.value = '文件资源提交结果尚未确认；为避免重复提交，请重新打开设计页核验正式记录'
      return
    }
    if (!current || !dataSet || !bindings || !definitions || busy.value || hasPending.value
      || bindings.requestState !== RequestState.Loaded || definitions.requestState !== RequestState.Loaded
      || bindings.queryContext['dataSpaceId'] !== current.targetId || definitions.queryContext['dataSpaceId'] !== current.targetId) {
      error.value = '正式文件资源定义视图尚未完整读取或当前空间已有未处理修改'
      return
    }
    const registered = bindings.rows.filter(row => row['dataSetId'] === current.targetId && row['tableName'] === resource.tableName)
    if (registered.length) {
      const row = registered[0]
      if (registered.length !== 1 || row?.['resourceType'] !== 'file' || !isRecord(row['configuration'])
        || row['configuration']['resourceId'] !== resource.resourceId) {
        error.value = `${resource.label}绑定已存在但身份冲突，保留原记录并停止新增`
        return
      }
      const key = bindings.getPkKey(row)
      if (key !== undefined) {selectedId.value = JSON.stringify(['DataTableBindingDefinition', key]); changed()}
      return
    }
    if (bindings.addActionState() !== 'enabled' || definitions.addActionState() !== 'enabled') {
      error.value = '正式绑定或数据视图定义查询未授权新增'
      return
    }
    busy.value = true
    error.value = ''
    const isCurrent = () => isActive() && session.value === current
    const viewEntries = Object.entries(resource.views)
    const bindingIds: Array<string | number> = []
    const definitionIds: Array<string | number> = []
    let saveStarted = false
    let writeConfirmed = false
    try {
      bindingIds.push(await stageFileResourceRow(bindings, {dataSetId: current.targetId, tableName: resource.tableName, resourceType: 'file',
        configuration: {resourceType: 'file', resourceId: resource.resourceId, columns: structuredClone(resource.columns)}}))
      for (const [viewId, viewConfig] of viewEntries) {
        if (!isCurrent()) return
        definitionIds.push(await stageFileResourceRow(definitions, {...structuredClone(viewConfig), dataSetId: current.targetId, tableName: resource.tableName, viewId}))
      }
      if (!isCurrent()) return
      const targets = [{tableName: bindings.tableName, viewId: bindings.viewId, ids: bindingIds},
        {tableName: definitions.tableName, viewId: definitions.viewId, ids: definitionIds}].filter(target => target.ids.length > 0)
      saveStarted = true
      const saved = await dataSet.saveChanges({views: targets})
      if (!isCurrent()) return
      if (!saved.data) throw saved.error ?? Error(saved.message ?? '缺少文件资源绑定保存回执')
      const receipts = saved.data.viewResults
      const relatedReceipts = receipts.filter(item => targets.some(target => item.tableName === target.tableName && item.viewId === target.viewId))
      const complete = receipts.length === targets.length && targets.every(target => {
        const matches = relatedReceipts.filter(item => item.tableName === target.tableName && item.viewId === target.viewId)
        const receipt = matches[0]
        return matches.length === 1 && receipt?.createdCount === target.ids.length && receipt.savedCount === 0
          && receipt.deletedCount === 0 && receipt.failedCount === 0 && receipt.failedEditingRows === 0
          && (!receipt.createdIdentities || target.ids.every(id => receipt.createdIdentities?.some(identity => identity.submittedId === id)))
      })
      if (!complete && relatedReceipts.some(item => item.createdCount > 0)) throw Error('文件资源绑定仅部分确认，请核对原绑定与命名视图')
      if (!saved.success || !complete) throw saved.error ?? Error(saved.message ?? '缺少文件资源绑定保存回执')
      writeConfirmed = true
      if (saved.data.followUpError) throw saved.data.followUpError
      const bindingReadback = await bindings.requestRefresh({defer: false})
      if (!isCurrent()) return
      if (bindingReadback.refreshStatus !== 'read') throw bindingReadback.error ?? Error(bindingReadback.message ?? '文件资源绑定回读失败')
      const definitionReadback = await definitions.requestRefresh({defer: false})
      if (!isCurrent()) return
      if (definitionReadback.refreshStatus !== 'read') throw definitionReadback.error ?? Error(definitionReadback.message ?? '文件资源视图回读失败')
      const rows = bindings.rows.filter(row => row['dataSetId'] === current.targetId && row['tableName'] === resource.tableName)
      const bindingRow = rows[0]
      const bindingReadable = bindingRow && ['dataSetId', 'tableName', 'resourceType', 'configuration'].every(field =>
        bindings.fieldAccess(bindingRow, field).read === 'visible')
      if (rows.length !== 1 || !bindingReadable || bindingRow['resourceType'] !== 'file' || !isRecord(bindingRow['configuration'])
        || bindingRow['configuration']['resourceId'] !== resource.resourceId
        || JSON.stringify(bindingRow['configuration']['columns']) !== JSON.stringify(resource.columns)
        || viewEntries.some(([viewId]) => definitions.rows.filter(row => row['dataSetId'] === current.targetId
          && row['tableName'] === resource.tableName && row['viewId'] === viewId && definitions.getPkKey(row) !== undefined
          && ['dataSetId', 'tableName', 'viewId'].every(field => definitions.fieldAccess(row, field).read === 'visible')).length !== 1)) {
        throw new Error('DataView 未回读到完整资源声明、列与命名视图')
      }
      const key = bindings.getPkKey(bindingRow)
      if (key === undefined) throw new Error('文件资源绑定回读缺少正式 DataView 行身份')
      selectedId.value = JSON.stringify(['DataTableBindingDefinition', key])
      changed()
    } catch (cause) {
      if (!isCurrent()) return
      if (!saveStarted) {bindings.discardPendingChanges(bindingIds); definitions.discardPendingChanges(definitionIds)}
      error.value = writeConfirmed ? `文件资源绑定已确认，后续处理失败：${readError(cause)}` : readError(cause)
    }
    finally {if (isCurrent()) {busy.value = false; changed()}}
  }
  const fileContext = computed(() => {
    revision.value
    const node = selected.value
    if (node?.unplacedReason || !node?.table || node.rowKey === undefined || !['DataTableBindingDefinition', 'DataViewDefinition'].includes(node.table)) return null
    const source = view(node.table)
    const record = source?.getEditingRow(node.rowKey) ?? source?.dirtyTracking.getPendingDeleteSnapshot(node.rowKey), tableName = record?.['tableName']
    const bindings = view('DataTableBindingDefinition')
    const matches = bindingRows.value.filter(row => row['dataSetId'] === targetId.value && row['tableName'] === tableName)
    const binding = matches[0], configuration = binding?.['configuration'], key = binding && bindings?.getPkKey(binding)
    if (matches.length !== 1 || key === undefined || typeof tableName !== 'string' || !isRecord(configuration)
      || configuration['resourceType'] !== 'file' || typeof configuration['resourceId'] !== 'string' || configuration['modelBinding'] !== undefined
      || record?.['dataSetId'] !== targetId.value || record['dataModelId'] !== undefined || record['dataModelName'] !== undefined) return null
    return {tableName, resourceId: configuration['resourceId'], bindingKey: key, rowKey: node.table === 'DataViewDefinition' ? node.rowKey : undefined}
  })
  watch(fileContext, (current, previous) => {
    if (!current && previous && !fileBindingDirty.value) {detailOpen.value = false; selectedId.value = 'space'}
  })
  const fileBindingKey = computed(() => session.value ? buildDataViewKey('DataTableBindingDefinition', 'default', session.value.metadataDataSet.scenarioId) : undefined)
  const availableFileResources = computed(() => {
    const current = session.value
    const bindings = current?.metadataDataSet.getView('DataTableBindingDefinition', 'default')
    if (!current || bindings?.requestState !== RequestState.Loaded) return []
    return LOWCODE_FILE_RESOURCE_REGISTRY.filter(resource => !bindings.rows.some(row => row['dataSetId'] === current.targetId
      && row['tableName'] === resource.tableName))
  })
  const fileDefinitionStatus = computed(() => {revision.value; try {return session.value?.viewState?.saveStatus ?? 'idle'} catch {return 'pending'}})
  const fileModelSaveIntent = Symbol('file-model-configuration')
  const fileModelCanVerify = computed(() => {revision.value; return session.value?.hasMetadataSaveToVerify(fileModelSaveIntent) === true})
  const fileFieldChildren: SparkNode[] = [
    {type:'r-text',props:{field:'name',label:'名称'}},
    {type:'r-text',props:{field:'label',label:'标题'}},
    {type:'r-text',props:{field:'type',label:'类型'}},
    {type:'r-checkbox',props:{field:'isPrimaryKey',label:'主键'}},
    {type:'r-checkbox',props:{field:'required',label:'必填'}},
    {type:'r-checkbox',props:{field:'allowDBNull',label:'允许空值'}},
    {type:'r-text',props:{field:'computeExpression',label:'计算表达式'}},
  ]
  watch(() => [fileContext.value?.tableName, fileContext.value?.rowKey, selected.value?.workspace] as const, ([table, rowKey, workspace], [previous]) => {
    if (!table) return
    if (table !== previous) activeFileSection.value = 'source'
    if (workspace === 'fields') activeFileSection.value = 'fields'
    if (rowKey !== undefined || workspace === 'views') activeFileSection.value = 'views'
    const bindings = view('DataTableBindingDefinition'), key = fileContext.value?.bindingKey
    if (key !== undefined && bindings?.getPkKey(bindings.currentRow ?? {}) !== key) bindings?.setCurrentRowById(key)
  }, {flush: 'sync'})
  async function saveFileModel(): Promise<void> {
    const current = session.value
    if (!current || busy.value || fileFieldEditing.value || !fileContext.value
      || (!fileModelCanVerify.value && (!fileBindingDirty.value || fileDefinitionStatus.value !== 'idle'))) return
    busy.value = true; error.value = ''
    try {
      const bindings = current.metadataDataSet.getView('DataTableBindingDefinition', 'default')
      if (!bindings) throw new Error('缺少当前文件模型的原绑定视图')
      if (fileModelCanVerify.value) {
        await current.verifyMetadataSave(fileModelSaveIntent, [bindings])
      } else {
        const result = await current.saveMetadata(fileModelSaveIntent, [bindings])
        if (!result.success) throw new Error(result.message)
      }
      const refreshed = await current.metadataDataSet.getView('DataTableBindingDefinition', 'fileModels')?.requestRefresh()
      if (refreshed && !refreshed.success) throw new Error(`文件配置已保存，画布回读未完成：${refreshed.message ?? '查询失败'}`)
    } catch (cause) {error.value = readError(cause)}
    finally {busy.value = false; changed()}
  }
  function discardFileModel(): void {
    if (busy.value || fileFieldEditing.value || !fileContext.value || fileDefinitionStatus.value !== 'idle') return
    try {view('DataTableBindingDefinition')?.discardPendingChanges(); error.value = ''; changed()}
    catch (cause) {error.value = readError(cause)}
  }
  return {
    /** 当前文件模型的操作上下文。 */
    fileContext,
      /** 定位文件绑定记录所用的键。 */
      fileBindingKey,
      /** 提供本次可选的文件资源。 */
      availableFileResources,
      /** 文件资源定义的加载与保存进度。 */
      fileDefinitionStatus,
      /** 检查是否具备核验原文件提交的条件。 */
      fileModelCanVerify,
      /** 用于渲染文件字段的子组件声明。 */
      fileFieldChildren,
    /** 为当前模型增加文件资源绑定。 */
    addFileResourceBinding,
      /** 提交当前文件资源定义。 */
      saveFileModel,
      /** 撤销未提交的文件模型修改。 */
      discardFileModel,
  }
}

/** 文件模型簇的返回形状。 */
export type DataSetDesignFileModel = ReturnType<typeof useDataSetDesignFileModel>
