/**
 * @module lowcode/data-space/model-source/source/model-source-edit-host-helpers
 * 职责：检查来源编辑宿主、选择工作视图并管理核验快照。
 * 边界：不为同名来源创建额外编辑副本。
 * AI用途：保存前核对宿主与原快照，接纳变更后使受影响的兄弟视图失效。
 */
import {RequestState, type DataRow, type DataView} from '@spark-appworks/spark-data'
import type {ModelSourceEditFlow, ModelSourceEditHost} from './model-source-edit-session-types'

export function createModelSourceEditFlow(): ModelSourceEditFlow {
  return {
    clearFilter:false,
    status: 'idle', generation: 0, preview: null, baseline: '', expected: '', pendingSnapshot: '', patch: {},
    verifiedSnapshot: '', verification: [], mappings: new Map(), included: new Set(), removals: new Set(),
    inputs: new Map(), acceptedContracts: new Set(), contractPlan: null, capture: null, captureBaseline: null, fieldEdits: [], relationEdits: [],
    modelEdits: [], added: [], removed: [],
  }
}

export function modelSourceEditAssertOwner(host: ModelSourceEditHost): void {
  host.lifecycle.assertCurrent()
  if (host.dataSet.destroyed || host.fieldTemplate.destroyed || host.dataSet.getView('Base_DataModel_Field', host.fieldTemplate.viewId) !== host.fieldTemplate
    || host.views.some((view, i) => view.destroyed || host.dataSet.getView(view.tableName, view.viewId) !== view
    || view.dataTable?.modelBinding?.modelName !== view.tableName || view.queryContext['dataSpaceId'] !== host.targetId
    || JSON.stringify(view.queryContext) !== host.contexts[i])) throw new Error('来源替换查询或目标已变化')
}

export function modelSourceEditSelectViews(host: ModelSourceEditHost, synchronizing: boolean) {
  modelSourceEditAssertClean(host, false, true)
  const template = host.fieldTemplate
  if (template.dataTable?.modelBinding?.modelName !== 'Base_DataModel_Field') throw new Error('缺少正式所属字段查询配置modelInputFields')
  if (synchronizing) host.syncFields ??= template.createQueryView(`sourceSync:${host.modelId}`)
  else {
    host.replacementFields ??= template.createQueryView(`sourceReplace:${host.modelId}`)
    host.replacementRelations ??= host.relations.createQueryView(`sourceReplace:${host.modelId}`)
    host.relations = host.replacementRelations
  }
  const fields = synchronizing ? host.syncFields : host.replacementFields
  if (!fields) throw new Error('来源操作字段视图不存在')
  // 显式操作目标换源须检查无模型过滤的字段值函数引用；普通保存不扩展读取范围。
  const modelIds = new Set([host.modelId])
  if (!synchronizing) for (const model of host.models.rows) {
    const configured = (value: unknown) => value !== undefined && value !== null && value !== ''
    if (['Filter', 'JoinFilter', 'ForeignKeyFields', 'PId'].some(key => host.models.fieldAccess(model, key).read !== 'visible')) throw new Error('模型过滤配置不可读，不能核验来源引用')
    if(host.lifecycle.inputTarget){
      if(typeof model['rowid']!=='string'||!model['rowid'])throw Error('依赖模型身份不可确认')
      modelIds.add(model['rowid'])
    }
    if (['Filter', 'JoinFilter', 'ForeignKeyFields'].some(key => configured(model[key]))) {
      if (typeof model['rowid'] !== 'string' || !model['rowid']) throw new Error('依赖模型身份不可确认')
      modelIds.add(model['rowid'])
    }
    if (configured(model['JoinFilter']) && configured(model['PId'])) {
      const parents = host.models.rows.filter(row => row['Name'] === model['PId'])
      const parent = parents[0]
      if (parents.length !== 1 || !parent || typeof parent['rowid'] !== 'string' || !parent['rowid']) throw new Error('PId父模型注册名依赖未唯一解析')
      modelIds.add(parent['rowid'])
    }
  }
  fields.queryContext = {...template.queryContext, dataSpaceId: host.targetId, modelId: host.modelId, modelIds: [...modelIds].sort()}
  host.fields = fields
  host.views.splice(0, host.views.length, host.models, host.fields, ...synchronizing ? [] : [host.relations])
  host.contexts.splice(0, host.contexts.length, ...host.views.map(view => JSON.stringify(view.queryContext)))
  modelSourceEditAssertOwner(host)
}

export function modelSourceEditAssertClean(host: ModelSourceEditHost, allowOwned = false, forReadback = false) {
  modelSourceEditAssertOwner(host)
  for (const view of host.views) {
    if (Object.values(view.dataTable?.views ?? {}).some(other => other !== view
      && (other.mutating || other.hasEditingChanges() || other.dirtyTracking.hasPendingChanges()))) throw new Error('请先处理其他元数据草稿，不能覆盖')
    const owned = new Set(allowOwned ? view === host.models ? [host.modelId, ...host.flow.modelEdits.map(item => item.id)]
      : view === host.fields ? [...host.flow.fieldEdits, ...host.flow.added, ...host.flow.removed].map(item => item.id) : host.flow.relationEdits.map(item => item.id) : [])
    if ((!forReadback && view.requestState !== RequestState.Loaded) || view.requestState === RequestState.Loading || view.mutating
      || (!forReadback && !allowOwned && view.total !== view.rows.length)) throw new Error('元数据尚未完整读取或正在操作')
    const foreignEdits = view.hasEditingChanges() && (owned.size === 0
      || view.rows.some(row => !owned.has(String(view.getPkKey(row))) && view.hasEditingChanges(view.getPkKey(row))))
    if (foreignEdits || [...view.dirtyTracking.pendingDeleteIds].some(id => !owned.has(String(id)))
      || [...view.dirtyTracking.pendingCreateIds, ...view.dirtyTracking.dirtyRowIds].some(id => !owned.has(String(id)))) throw new Error('请先处理其他元数据草稿，不能覆盖')
    if (view.rows.some(row => row['dataSetId'] !== host.targetId || view.fieldAccess(row, 'dataSetId').read !== 'visible'
      && !(allowOwned && view === host.fields && host.flow.added.some(item => item.id === view.getPkKey(row))))) throw new Error('元数据归属不可读或不属于目标空间')
    if ((view === host.syncFields || view === host.replacementFields) && view.rows.some(row => !Array.isArray(view.queryContext['modelIds'])
      || !view.queryContext['modelIds'].includes(row['dataModelId'])
      || view.fieldAccess(row, 'dataModelId').read !== 'visible'
        && !(allowOwned && host.flow.added.some(item => item.id === view.getPkKey(row))))) throw new Error('来源字段归属不可读或不属于本次模型范围')
  }
}

export function modelSourceEditCurrent(host: ModelSourceEditHost, id = host.modelId) {
  const rows = host.models.rows.filter(row => host.models.getPkKey(row) === id)
  const row = rows[0]
  if (rows.length !== 1 || row?.['rowid'] !== id) throw new Error('模型身份不存在或不唯一')
  return row
}

function modelSourceEditValues(host: ModelSourceEditHost, view: DataView, row: DataRow) {
  // 正式CRUD会重写目标记录的更新时间/更新人；它们不属于须保持不变的设计合同。
  const targetModel = view === host.models || view === host.fields && row['dataModelId'] === host.modelId || view === host.relations
  return Object.fromEntries(view.columns.filter(column => column.name !== '_pk'
    && !(targetModel && ['updatetime', 'updateuser'].includes(column.name.toLowerCase()))).map(column => {
    if (view.fieldAccess(row, column.name).read !== 'visible') throw new Error(`无法完整核对${view.tableName}.${column.name}`)
    return [column.name, row[column.name]]
  }))
}

export function modelSourceEditSnapshot(host: ModelSourceEditHost, patch: Record<string, unknown> = {}, applyFields = false) {
  return JSON.stringify(host.views.map(view => view.rows.filter(row => view !== host.fields || !host.flow.added.some(item => item.id === view.getPkKey(row))
    && !(applyFields && host.flow.removed.some(item => item.id === view.getPkKey(row)))).map(row => ({id: view.getPkKey(row), values: {
    ...modelSourceEditValues(host, view, row), ...(view === host.models && row['rowid'] === host.modelId ? patch : {}),
    ...(applyFields && view === host.models ? host.flow.modelEdits.find(item => item.id === view.getPkKey(row))?.patch : {}),
    ...(applyFields && view === host.fields ? host.flow.fieldEdits.find(item => item.id === view.getPkKey(row))?.patch : {}),
    ...(applyFields && view === host.relations ? host.flow.relationEdits.find(item => item.id === view.getPkKey(row))?.patch : {}),
  }})).sort((a, b) => String(a.id).localeCompare(String(b.id)))))
}

export function modelSourceEditFlowStatus(host: ModelSourceEditHost) {
  if (host.flow.capture && (host.flow.capture.receiptInvalid || host.flow.capture.targets.some(target => target.view.hasUnconfirmedSave))) return 'unknown'
  if (host.flow.status === 'saving' || host.flow.status === 'previewing') return host.flow.status
  if (host.flow.status === 'readback' || host.flow.status === 'different' || host.flow.status === 'configuration' || host.flow.status === 'unsubmitted') return host.flow.status
  if (host.flow.status !== 'idle' && host.flow.capture?.targets.some(target => target.view.hasUnconfirmedSave)) return 'unknown'
  if (host.flow.status === 'unknown') return 'unknown'
  return host.flow.status
}

export function modelSourceEditAvailable(host: ModelSourceEditHost) {
  modelSourceEditAssertOwner(host)
  if (!['idle', 'previewing', 'ready'].includes(modelSourceEditFlowStatus(host))) throw new Error('请先核验上次来源替换，不能重复提交')
}

export function modelSourceEditSelected(host: ModelSourceEditHost) {
  modelSourceEditAvailable(host); modelSourceEditAssertClean(host)
  if (modelSourceEditFlowStatus(host) !== 'ready' || !host.flow.preview || modelSourceEditSnapshot(host) !== host.flow.baseline) throw new Error('元数据已变化，请重新预览')
  return host.flow.preview
}

export function modelSourceEditFieldRow(host: ModelSourceEditHost, id: string) {
  const rows = host.fields.rows.filter(row => host.fields.getPkKey(row) === id && row['dataModelId'] === host.modelId)
  if (rows.length !== 1 || !rows[0]) throw new Error('字段身份不存在或不唯一')
  return rows[0]
}

export function modelSourceEditRelationRow(host: ModelSourceEditHost, id: string) {
  const rows = host.relations.rows.filter(row => host.relations.getPkKey(row) === id)
  if (rows.length !== 1 || !rows[0]) throw new Error('关系身份不存在或不唯一')
  return rows[0]
}

export function modelSourceEditVerificationSnapshot(host: ModelSourceEditHost) {return JSON.stringify([modelSourceEditSnapshot(host), host.flow.added.map(item => host.fields.rows.find(row => host.fields.getPkKey(row) === item.id))])}

export function modelSourceEditFinish(host: ModelSourceEditHost, updateConsumers = false) {
  host.flow.clearFilter=false
  host.flow.status = 'idle'; host.flow.preview = null; host.flow.expected = ''; host.flow.pendingSnapshot = ''; host.flow.patch = {}; host.flow.verifiedSnapshot = ''; host.flow.verification = []; host.flow.fieldEdits = []; host.flow.relationEdits = []; host.flow.modelEdits = []; host.flow.added = []; host.flow.removed = []; host.flow.mappings.clear(); host.flow.included.clear(); host.flow.removals.clear(); host.flow.inputs.clear(); host.flow.acceptedContracts.clear(); host.flow.contractPlan = null; host.flow.capture = null; host.flow.captureBaseline = null
  if (updateConsumers) host.lifecycle.completed()
}

export function modelSourceEditRestoreSaveStatus(host: ModelSourceEditHost): void {
  if (host.flow.status === 'configuration') return
  const capture = host.flow.capture
  if (capture) host.flow.status = capture.resolution === 'confirmed' ? 'readback' : 'unknown'
  else {
    host.flow.status = 'unsubmitted'
    if (host.views.every(view => !view.hasEditingChanges() && !view.dirtyTracking.hasPendingChanges())) host.flow.status = 'ready'
  }
}

export function modelSourceEditInvalidateChangedSiblings(host: ModelSourceEditHost, adopting = false) {
  const changed = [...adopting || host.flow.fieldEdits.length || host.flow.added.length || host.flow.removed.length ? [host.fields] : [],
    ...adopting || host.flow.relationEdits.length ? [host.relations] : []]
  const consumers: DataView[] = []
  for (const source of changed) source.dataTable?.forEachView(view => {
    if (view === source && host.views.includes(source) || view.requestState === RequestState.Idle) return
    if (source === host.fields) {
      const modelId = view.queryContext['modelId'], modelIds = view.queryContext['modelIds']
      const scoped = typeof modelId === 'string' && modelId ? [modelId] : Array.isArray(modelIds) ? modelIds : null
      if (scoped?.length && !scoped.includes(host.modelId)
        && !view.rows.some(row => row['dataModelId'] === host.modelId)) return
    }
    consumers.push(view)
  })
  // 先核完受影响消费者，避免后续视图存在草稿或在途查询时已清掉前面的视图。
  if (consumers.some(view => [RequestState.Preparing, RequestState.Loading].includes(view.requestState) || view.mutating
    || view.hasEditingChanges() || view.dirtyTracking.hasPendingChanges())) throw new Error('其他元数据草稿或查询尚未处理，不能废弃旧查询')
  for (const view of consumers) view.clearAll()
}