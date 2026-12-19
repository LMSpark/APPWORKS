/**
 * @module lowcode/data-space/model-source/source/model-source-edit-session
 * 职责：预览来源替换或当前来源字段同步，保留同名定义及派生字段配置（无独立命令类 FSM）。
 * 边界：正式记录归原DataView；删除须检查引用，来源合同变化须明确确认并校验最终模型。
 * AI用途：替换来源和同步当前字段前先预览，明确决定是否随目标变化清空旧过滤条件。
 */
import {queryContextIdentity, RequestState, type DataView} from '@spark-appworks/spark-data'
import {LowcodeDataSpaceSourceCatalog} from '../source-catalog'
import {DataSpaceDefinitionSave, definitionTargetDraftSignature, verifyDataSpaceDefinitionCapture,
  type DataSpaceDefinitionCaptureBatch} from '../data-space-definition-save'
export type {
  SourceInputTargetChange,
  SourceContractChange,
  SourceContractPlan,
  ModelSourceEditStatus,
  ModelSourceEditRecoveryOptions,
  ModelSourceEditLifecycle,
  ModelSourceEditFlow,
  ModelSourceEditHost,
  ModelSourceEditHostInput,
} from './model-source-edit-session-types'
export {
  validateDesignSourceConfiguration,
  validateDesignSourceTransition,
  validateDesignSourceRemovals,
} from './model-source-design-validation'
import {
  type ModelSourceEditHost,
  type ModelSourceEditHostInput,
  type ModelSourceEditPrepared,
  type ModelSourceEditPrepareContractInput,
  type ModelSourceEditPreview as Preview,
  type ModelSourceEditReader as Reader,
  type ModelSourceEditRecoveryOptions,
  type SourceContractChange,
  type SourceInputTargetChange,
  SOURCE_KEYS,
} from './model-source-edit-session-types'
import {
  createModelSourceEditFlow,
  modelSourceEditAssertOwner,
  modelSourceEditSelectViews,
  modelSourceEditAssertClean,
  modelSourceEditCurrent,
  modelSourceEditSnapshot,
  modelSourceEditFlowStatus,
  modelSourceEditAvailable,
  modelSourceEditSelected,
  modelSourceEditFieldRow,
  modelSourceEditRelationRow,
  modelSourceEditVerificationSnapshot,
  modelSourceEditFinish,
  modelSourceEditRestoreSaveStatus,
  modelSourceEditInvalidateChangedSiblings,
} from './model-source-edit-host-helpers'
import {
  modelSourceEditAssess,
  modelSourceEditAssessSynchronization,
  modelSourceEditInputTargetContract,
  modelSourceEditNeedsSourceContract,
  modelSourceEditSourceAdditions,
  modelSourceEditProjectSourceContract,
  modelSourceEditValidateInput,
} from './model-source-edit-assess'

export function createModelSourceEditHost(input: ModelSourceEditHostInput): ModelSourceEditHost {
  const {dataSet, targetId, modelId, sources, lifecycle} = input
  const selectors = [['Base_DataModel', input.views?.models], ['Base_DataModel_Field', input.views?.fields], ['Base_DataModel_Relation', input.views?.relations]] as const
  const views = selectors.map(([name, viewId]) => {
    const view = dataSet.getView(name, viewId ?? 'default')
    if (!view) throw new Error(`缺少正式元数据视图：${name}`)
    return view
  })
  const [models, fields, relations] = views
  const fieldTemplate = dataSet.getView('Base_DataModel_Field', input.views?.fieldTemplate ?? 'modelInputFields')
  if (!models || !fields || !relations || !fieldTemplate) throw new Error('正式元数据视图或所属字段模板不完整')
  if (fieldTemplate.dataTable !== fields.dataTable) throw new Error('所属字段模板必须属于同一正式字段表')
  const host: ModelSourceEditHost = {
    dataSet, targetId, modelId, sources, lifecycle, views, models, fields, relations, fieldTemplate,
    syncFields: undefined, replacementFields: undefined, replacementRelations: undefined,
    contexts: views.map(view => JSON.stringify(view.queryContext)), flow: createModelSourceEditFlow(),
  }
  modelSourceEditAssertOwner(host)
  return host
}

async function modelSourceEditPrepareSource(host:ModelSourceEditHost,source:Parameters<Reader['prepare']>[0]):Promise<ModelSourceEditPrepared>{
  if(host.lifecycle.inputTarget&&source.type!=='table')throw Error('操作目标只承接已核定的数据库表')
  const prepared=host.lifecycle.inputTarget?await host.sources.prepare(source,host.dataSet,{purpose:'operation-target'}):await host.sources.prepare(source,host.dataSet)
  if(!host.lifecycle.inputTarget)return prepared
  if(prepared.model.Type!=='数据库表'||prepared.fields.some(field=>field.type!=='dataModel'))throw Error('操作目标来源字段合同不符')
  return {...prepared,fields:prepared.fields.map(field=>({...field,type:'inputParams' as const,IsOutput:0,ValueFun:''}))}
}

export function modelSourceEditCurrentContract(host: ModelSourceEditHost): SourceContractChange {
  modelSourceEditAssertOwner(host)
  if(host.lifecycle.inputTarget)throw Error('操作输入目标不能投影为查询输出合同')
  if (!host.flow.preview) throw new Error('来源尚无当前预览合同')
  return modelSourceEditProjectSourceContract(host, host.flow.preview)
}
/** 仅在暂存前重新核对同一操作候选；暂存后的写入与回读继续由原捕获核验。 */
export function modelSourceEditCurrentInputTargetContract(host:ModelSourceEditHost):SourceInputTargetChange{
  modelSourceEditAssertOwner(host)
  if(!host.flow.preview)throw Error('操作目标尚无当前预览合同')
  return modelSourceEditInputTargetContract(host,host.flow.preview)
}

/** 确认已有字段的来源合同差异；取消或重新预览会清除确认，不改正式行。 */
export function modelSourceEditConfirmFieldContract(host: ModelSourceEditHost, input: Readonly<{fieldId: string; accepted: boolean}>) {
  const preview = modelSourceEditSelected(host)
  if (!preview.contractChanges.some(change => change.id === input.fieldId)) throw new Error('字段不是当前来源的合同差异')
  if (input.accepted) host.flow.acceptedContracts.add(input.fieldId)
  else host.flow.acceptedContracts.delete(input.fieldId)
  host.flow.preview = modelSourceEditReassess(host, preview)
}

function modelSourceEditReassess(host: ModelSourceEditHost, preview: Preview) {
  const result = preview.operation === 'synchronize' ? modelSourceEditAssessSynchronization(host, preview.prepared) : modelSourceEditAssess(host, preview.prepared)
  if (modelSourceEditNeedsSourceContract(host, result) && !host.flow.contractPlan) result.problems.push('命名视图合同尚未通过检查，请重新预览并处理诊断')
  return result
}

async function modelSourceEditPrepareContract(input: ModelSourceEditPrepareContractInput) {
  const {host, preview, generation, baseline} = input
  host.flow.contractPlan = null; preview.viewChanges = []
  if (modelSourceEditNeedsSourceContract(host, preview)) {
    try {
      if (!host.lifecycle.inputTarget && !host.lifecycle.prepareContract) throw new Error('缺少来源字段合同的命名视图迁移检查')
      const plan = host.lifecycle.inputTarget?await host.lifecycle.inputTarget.prepareContract(modelSourceEditInputTargetContract(host,preview))
        :await host.lifecycle.prepareContract?.(modelSourceEditProjectSourceContract(host, preview))
      if(!plan)throw Error('缺少来源变更合同')
      if (generation !== host.flow.generation) return false
      modelSourceEditAssertClean(host)
      if (modelSourceEditSnapshot(host) !== baseline) throw new Error('读取视图合同期间定义已变化，请重新预览')
      host.flow.contractPlan = plan; preview.viewChanges = plan.viewChanges
    } catch (error) {preview.problems.push(error instanceof Error ? error.message : String(error))}
  }
  if (generation !== host.flow.generation) return false
  modelSourceEditAssertClean(host)
  if (modelSourceEditSnapshot(host) !== baseline) throw new Error('读取视图合同期间定义已变化，请重新预览')
  return true
}

async function modelSourceEditRefreshMapping(host: ModelSourceEditHost, preview: Preview) {
  const generation = ++host.flow.generation
  host.flow.status = 'previewing'; host.flow.contractPlan = null
  try {
    const result = modelSourceEditAssess(host, preview.prepared)
    if (await modelSourceEditPrepareContract({host, preview: result, generation, baseline: host.flow.baseline})) {host.flow.preview = result; host.flow.status = 'ready'}
  } catch (error) {if (generation === host.flow.generation) host.flow.status = 'idle'; throw error}
}

/**
 * 精确定位当前绑定来源，以独立所属字段视图预览增删；不修改正式记录或已有草稿。
 * @throws 来源身份缺失、重名、权限不足或读取期间定义变化时拒绝，不按名称回退其他数据库/提供方。
 */
export async function modelSourceEditPreviewBoundSource(host: ModelSourceEditHost) {
  if(host.lifecycle.inputTarget)throw Error('操作目标请显式选择来源，不使用查询字段同步')
  modelSourceEditAvailable(host); modelSourceEditSelectViews(host, true)
  const generation = ++host.flow.generation
  host.flow.status = 'previewing'; host.flow.preview = null; host.flow.mappings.clear(); host.flow.included.clear(); host.flow.removals.clear(); host.flow.inputs.clear(); host.flow.acceptedContracts.clear(); host.flow.contractPlan = null
  try {
    await host.fields.refresh()
    modelSourceEditAssertClean(host)
    if (generation !== host.flow.generation) return
    const model = modelSourceEditCurrent(host), baseline = modelSourceEditSnapshot(host)
    const type = LowcodeDataSpaceSourceCatalog.types.find(item => item.label === model['Type'])?.value
    if (!type || typeof model['MetaName'] !== 'string' || !model['MetaName'] || typeof model['DbId'] !== 'string' || !model['DbId']) throw new Error('已绑定来源类型、名称或身份不完整')
    const matches: Array<Parameters<Reader['prepare']>[0]> = [], seen = new Set<string>()
    let read = 0, total = 0
    for (let page = 1; page <= 500; page++) {
      const result = await host.sources.query({type, keyword: model['MetaName'], page, pageSize: 100}, host.dataSet)
      modelSourceEditAssertClean(host)
      if (generation !== host.flow.generation) return
      if (modelSourceEditSnapshot(host) !== baseline) throw new Error('读取来源期间定义已变化，请重新预览')
      if (!Number.isSafeInteger(result.total) || result.total < 0 || page > 1 && result.total !== total) throw new Error('来源目录分页范围已变化')
      total = result.total
      for (const row of result.rows) {
        if (seen.has(row.id)) throw new Error('来源目录身份重复')
        seen.add(row.id)
        const id = type === 'table' || type === 'databaseView' ? row.dbid : type === 'interface' ? row.providerId : row.id
        if (row.type === type && row.name === model['MetaName'] && id === model['DbId']) matches.push(row)
      }
      read += result.rows.length
      if (read >= total) break
      if (!result.rows.length) throw new Error('来源目录未完整读取')
    }
    if (read !== total || matches.length !== 1 || !matches[0]) throw new Error('已绑定来源不存在、不唯一或未完整读取')
    const prepared = await host.sources.prepare(matches[0], host.dataSet)
    modelSourceEditAssertClean(host)
    if (generation !== host.flow.generation) return
    if (modelSourceEditSnapshot(host) !== baseline) throw new Error('读取来源期间定义已变化，请重新预览')
    const preview = modelSourceEditAssessSynchronization(host, prepared)
    if (!await modelSourceEditPrepareContract({host, preview, generation, baseline})) return
    host.flow.baseline = baseline; host.flow.preview = preview; host.flow.status = 'ready'
  } catch (error) {if (generation === host.flow.generation) host.flow.status = 'idle'; throw error}
}

/** 显式映射同用途来源，保留记录和输出名；等待视图合同预览，类型/主键差异另行确认。 */
export async function modelSourceEditMapField(host: ModelSourceEditHost, input: Readonly<{fieldId: string; sourceName: string}>) {
  const preview = modelSourceEditSelected(host), choice = preview.fieldChoices.find(item => item.id === input.fieldId)
  if (preview.operation !== 'replace') throw new Error('同步当前来源不修改字段映射')
  if (!choice?.candidates.includes(input.sourceName)) throw new Error('来源字段须与原字段用途一致，入参还须保持类型及主键合同')
  host.flow.acceptedContracts.delete(input.fieldId)
  host.flow.mappings.set(input.fieldId, input.sourceName); host.flow.included.delete(input.sourceName)
  await modelSourceEditRefreshMapping(host, preview)
}

/** 显式引入尚未绑定的来源字段，等待候选模型/视图合同预览；不自动新增入参。 */
export async function modelSourceEditIncludeField(host: ModelSourceEditHost, input: Readonly<{sourceName: string; included: boolean}>) {
  if(host.lifecycle.inputTarget)throw Error('操作目标承接完整来源输入字段，不设置查询输出列')
  const preview = modelSourceEditSelected(host)
  if (preview.operation !== 'replace') throw new Error('同步按完整来源字段生成差异')
  if (!preview.additions.some(item => item.sourceName === input.sourceName)) throw new Error('字段不是当前可引入来源')
  if (input.included) host.flow.included.add(input.sourceName); else host.flow.included.delete(input.sourceName)
  await modelSourceEditRefreshMapping(host, preview)
}

/** 显式移除来源已不存在的普通定义，等待候选合同预览；删除仍经原引用检查与DataSet提交。 */
export async function modelSourceEditRemoveField(host: ModelSourceEditHost, input: Readonly<{fieldId: string; removed: boolean}>) {
  const preview = modelSourceEditSelected(host)
  if (preview.operation !== 'replace' || !preview.removalChoices.some(item => item.id === input.fieldId)) throw new Error('只能显式移除来源已消失的普通字段')
  host.flow.acceptedContracts.delete(input.fieldId)
  if (input.removed) {host.flow.removals.add(input.fieldId); host.flow.mappings.delete(input.fieldId)}
  else host.flow.removals.delete(input.fieldId)
  await modelSourceEditRefreshMapping(host, preview)
}

/** 新来源参数必须明确配置，使用已有来源入参合同，不自动迁移旧值。 */
export function modelSourceEditConfigureInput(host: ModelSourceEditHost, input: Readonly<{sourceName: string; value: string}>) {
  const preview = modelSourceEditSelected(host)
  if (!preview.inputChoices.some(item => item.sourceName === input.sourceName)) throw new Error('参数不是当前新增来源入参')
  modelSourceEditValidateInput(host, input.sourceName, input.value)
  host.flow.inputs.set(input.sourceName, input.value)
  host.flow.preview = modelSourceEditReassess(host, preview)
}

/** 返回不含正式记录/授权的候选及流程状态，供预览与关闭保护。 */
export function modelSourceEditGetState(host: ModelSourceEditHost) {
  const status = modelSourceEditFlowStatus(host)
  const capture = host.flow.capture
  const discardRecovered = !!capture && capture.resolution === 'confirmed'
    && capture.targets.some(target => target.ids.some(id => target.view.hasEditingChanges(id) || target.view.dirtyTracking.hasPendingChanges(id)))
  const abandonNotApplied = !!capture && capture.resolution === 'not-applied'
  const canAcceptCurrent = !!capture && capture.resolution === 'confirmed' && !host.flow.contractPlan
    && !capture.targets.some(target => target.view.hasUnconfirmedSave)
  return {status, inputTarget:Boolean(host.lifecycle.inputTarget),pending: status !== 'idle', preview: structuredClone(host.flow.preview), verification: structuredClone(host.flow.verification),
    discardRecovered, abandonNotApplied, canAcceptCurrent}
}

/** 比较完整原元数据与候选来源，尚不改变记录。 */
export async function modelSourceEditPreview(host: ModelSourceEditHost, source: Parameters<Reader['prepare']>[0]) {
  modelSourceEditAvailable(host); modelSourceEditSelectViews(host, false)
  const generation = ++host.flow.generation
  host.flow.clearFilter=false
  host.flow.status = 'previewing'; host.flow.preview = null; host.flow.mappings.clear(); host.flow.included.clear(); host.flow.removals.clear(); host.flow.inputs.clear(); host.flow.acceptedContracts.clear(); host.flow.contractPlan = null
  try {
    for (const view of [host.fields, host.relations]) {
      const result = await view.loadFromServer()
      modelSourceEditAssertClean(host, false, true)
      if (generation !== host.flow.generation) return
      if (!result.success) throw new Error('来源替换依赖读取失败')
    }
    modelSourceEditAssertClean(host)
    const baseline = modelSourceEditSnapshot(host)
    const prepared = await modelSourceEditPrepareSource(host,source)
    modelSourceEditAssertClean(host)
    if (generation !== host.flow.generation) return
    if (modelSourceEditSnapshot(host) !== baseline) throw new Error('读取来源期间定义已变化，请重新预览')
    const preview = modelSourceEditAssess(host, prepared)
    if (!await modelSourceEditPrepareContract({host, preview, generation, baseline})) return
    host.flow.baseline = baseline; host.flow.preview = preview; host.flow.status = 'ready'
  } catch (error) {if (generation === host.flow.generation) host.flow.status = 'idle'; throw error}
}

/** 放弃尚未派发的来源选择。 */
export function modelSourceEditDiscard(host: ModelSourceEditHost) {modelSourceEditAvailable(host); host.flow.generation++; modelSourceEditFinish(host)}

async function modelSourceEditReload(host: ModelSourceEditHost) {
  modelSourceEditAssertClean(host, false, true)
  for (const view of host.views) {
    const loaded = await view.loadFromServer({allPages: true, maxRows: 50000})
    modelSourceEditAssertClean(host, false, true)
    if (!loaded.success || view.loadingError) throw new Error('来源替换元数据回读失败')
  }
  modelSourceEditAssertClean(host)
}

async function modelSourceEditStageAddition(host: ModelSourceEditHost, values: Record<string, unknown>) {
  const before = new Set(host.fields.dirtyTracking.pendingCreateIds)
  try {await host.fields.addRow(values)} finally {
    const rows = host.fields.dirtyTracking.pendingCreateRows.filter(row => !before.has(host.fields.getPkKey(row) ?? ''))
    const row = rows[0], id = row && host.fields.getPkKey(row)
    if (rows.length === 1 && row && typeof id === 'string' && row['rowid'] === id && Object.entries(values).every(([key, value]) => Object.is(row[key], value))) {
      host.flow.added.push({id, values, snapshot: JSON.stringify(row)})
    }
  }
  if (host.flow.added.at(-1)?.values !== values) throw new Error('新增字段未获得唯一正式身份，请处理原视图草稿')
}

/** 重新核对来源、映射及权限，提交原元数据视图的明确delta；各表分别核验结果。 */
export async function modelSourceEditSave(host: ModelSourceEditHost) {
  modelSourceEditAvailable(host); modelSourceEditAssertClean(host)
  const candidate = host.flow.preview
  if (modelSourceEditFlowStatus(host) !== 'ready' || !candidate) throw new Error('请先预览来源')
  if (candidate.problems.length) throw new Error(candidate.problems.join('；'))
  if (modelSourceEditSnapshot(host) !== host.flow.baseline) throw new Error('元数据已变化，请重新预览')
  host.flow.status = 'saving'; host.flow.fieldEdits = []; host.flow.relationEdits = []; host.flow.modelEdits = []; host.flow.added = []; host.flow.removed = []; host.flow.pendingSnapshot = ''; host.flow.patch = {}
  try {
    const prepared = await modelSourceEditPrepareSource(host,candidate.prepared.source)
    await modelSourceEditReload(host)
    if (JSON.stringify(prepared) !== JSON.stringify(candidate.prepared) || modelSourceEditSnapshot(host) !== host.flow.baseline) throw new Error('来源或元数据已变化，请重新预览')
    const row = modelSourceEditCurrent(host)
    const patch = candidate.operation === 'synchronize' ? {} : Object.fromEntries(SOURCE_KEYS.filter(key => row[key] !== prepared.model[key]).map(key => [key, prepared.model[key]]))
    for (const change of candidate.modelChanges) patch[change.property] = change.after
    for (const change of candidate.expressionChanges) {
      if (change.id === host.modelId) {patch[change.property] = change.after; continue}
      let item = host.flow.modelEdits.find(edit => edit.id === change.id)
      if (!item) {item = {id: change.id, patch: {}, snapshot: ''}; host.flow.modelEdits.push(item)}
      item.patch[change.property] = change.after
    }
    for (const choice of candidate.fieldChoices) {
      if (choice.sourceName === choice.name) continue
      const field = modelSourceEditFieldRow(host, choice.id)
      host.flow.fieldEdits.push({id: choice.id, patch: {Name: choice.sourceName,
        ...(field['type'] === 'dataModel' && !(typeof field['AsName'] === 'string' && field['AsName'].trim()) ? {AsName: choice.outputName} : {})}, snapshot: ''})
    }
    for (const change of candidate.contractChanges) {
      const edit = host.flow.fieldEdits.find(item => item.id === change.id)
      if (edit) Object.assign(edit.patch, change.patch)
      else host.flow.fieldEdits.push({id: change.id, patch: {...change.patch}, snapshot: ''})
    }
    for (const change of candidate.fieldExpressionChanges) {
      let edit = host.flow.fieldEdits.find(item => item.id === change.id)
      if (!edit) {edit = {id: change.id, patch: {}, snapshot: ''}; host.flow.fieldEdits.push(edit)}
      edit.patch['ValueFun'] = change.after
    }
    const additions = modelSourceEditSourceAdditions(host, candidate)
    host.flow.removed = candidate.removals.map(item => ({id: item.id, row: {...modelSourceEditFieldRow(host, item.id)}}))
    host.flow.relationEdits = candidate.relationChanges.map(item => ({id: item.id, patch: {filter: item.after}, snapshot: ''}))
    if (!Object.keys(patch).length && !host.flow.modelEdits.length && !host.flow.fieldEdits.length && !additions.length && !host.flow.removed.length) {modelSourceEditFinish(host); return host.modelId}
    const assertConfiguration = !host.flow.contractPlan && (host.flow.fieldEdits.length || additions.length)
      ? await host.lifecycle.validateConfiguration() : () => {}
    let assertTransition = () => {}
    let assertContract = () => {}
    if (modelSourceEditNeedsSourceContract(host, candidate)) {
      if (!host.flow.contractPlan) throw new Error('缺少已核验的命名视图迁移计划')
      await host.flow.contractPlan.assertCurrent(); assertContract = host.flow.contractPlan.check
    }
    if (row['Type'] !== prepared.model.Type) {
      if (!host.lifecycle.validateTransition) throw new Error('缺少来源类型变化的视图合同检查')
      assertTransition = await host.lifecycle.validateTransition(prepared.model)
    }
    let assertRemovals = () => {}
    if (host.flow.removed.length) {
      const ids=host.flow.removed.map(item=>item.id)
      if(host.lifecycle.inputTarget)assertRemovals=await host.lifecycle.inputTarget.validateRemovals(ids,modelSourceEditInputTargetContract(host,candidate))
      else{
        if (!host.lifecycle.validateRemovals) throw new Error('缺少字段删除引用检查，不能同步')
        assertRemovals = await host.lifecycle.validateRemovals(ids,
          modelSourceEditNeedsSourceContract(host, candidate) ? modelSourceEditProjectSourceContract(host, candidate) : undefined)
      }
    }
    modelSourceEditAssertClean(host)
    if (modelSourceEditSnapshot(host) !== host.flow.baseline) throw new Error('元数据已变化，请重新预览')
    const assertWritable = () => {
      modelSourceEditAssertOwner(host); assertConfiguration(); assertTransition(); assertContract(); assertRemovals()
      for (const input of candidate.inputChoices) modelSourceEditValidateInput(host, input.sourceName, input.value)
      if (Object.keys(patch).length && (host.models.editActionState(modelSourceEditCurrent(host)) !== 'enabled' || Object.keys(patch).some(key => host.models.fieldAccess(modelSourceEditCurrent(host), key).write !== 'allowed'))) throw new Error('当前查询不允许修改来源字段')
      for (const item of host.flow.modelEdits) if (host.models.editActionState(modelSourceEditCurrent(host, item.id)) !== 'enabled'
        || Object.keys(item.patch).some(key => host.models.fieldAccess(modelSourceEditCurrent(host, item.id), key).write !== 'allowed')) throw new Error(`当前查询不允许修改依赖模型${item.id}的表达式`)
      if (additions.length && host.fields.addActionState() !== 'enabled') throw new Error('当前查询不允许新增字段')
      for (const item of host.flow.removed) if (host.fields.deleteActionState(item.row) !== 'enabled') throw new Error(`当前查询不允许删除字段：${String(item.row['Name'])}`)
      for (const item of host.flow.fieldEdits) if (host.fields.editActionState(modelSourceEditFieldRow(host, item.id)) !== 'enabled'
        || Object.keys(item.patch).some(key => host.fields.fieldAccess(modelSourceEditFieldRow(host, item.id), key).write !== 'allowed')) throw new Error('当前查询不允许修改映射字段')
      for (const item of host.flow.relationEdits) if (host.relations.editActionState(modelSourceEditRelationRow(host, item.id)) !== 'enabled'
        || host.relations.fieldAccess(modelSourceEditRelationRow(host, item.id), 'filter').write !== 'allowed') throw new Error('当前查询不允许修改关系表达式')
    }
    assertWritable(); host.flow.expected = modelSourceEditSnapshot(host, patch, true); host.flow.patch = patch
    if (Object.keys(patch).length) {
      for (const [key, value] of Object.entries(patch)) host.models.updateEditingValue(host.modelId, key, value)
      const applied = await host.models.applyEditingRows([host.modelId]).finally(() => {
        if (Object.entries(patch).every(([key, value]) => Object.is(modelSourceEditCurrent(host)[key], value))) host.flow.pendingSnapshot = JSON.stringify(modelSourceEditCurrent(host))
      })
      if (!applied.success || applied.data?.appliedCount !== 1 || applied.data.failedCount !== 0) throw new Error('来源修改尚未应用')
    }
    for (const item of host.flow.modelEdits) {
      modelSourceEditAssertClean(host, true); assertWritable()
      if (host.models.hasEditingChanges(item.id) || host.models.dirtyTracking.hasPendingChanges(item.id)) throw new Error('依赖模型存在其他草稿，不能覆盖')
      for (const [key, value] of Object.entries(item.patch)) host.models.updateEditingValue(item.id, key, value)
      const applied = await host.models.applyEditingRows([item.id]).finally(() => {
        if (Object.entries(item.patch).every(([key, value]) => Object.is(modelSourceEditCurrent(host, item.id)[key], value))) item.snapshot = JSON.stringify(modelSourceEditCurrent(host, item.id))
      })
      if (!applied.success || applied.data?.appliedCount !== 1 || applied.data.failedCount !== 0) throw new Error('依赖模型表达式尚未应用')
    }
    for (const item of host.flow.fieldEdits) {
      modelSourceEditAssertClean(host, true); assertWritable()
      if (host.fields.hasEditingChanges(item.id) || host.fields.dirtyTracking.hasPendingChanges(item.id)) throw new Error('字段存在其他草稿，不能覆盖')
      for (const [key, value] of Object.entries(item.patch)) host.fields.updateEditingValue(item.id, key, value)
      const applied = await host.fields.applyEditingRows([item.id]).finally(() => {
        if (Object.entries(item.patch).every(([key, value]) => Object.is(modelSourceEditFieldRow(host, item.id)[key], value))) item.snapshot = JSON.stringify(modelSourceEditFieldRow(host, item.id))
      })
      if (!applied.success || applied.data?.appliedCount !== 1 || applied.data.failedCount !== 0) throw new Error('字段映射尚未应用')
    }
    for (const field of additions) {
      modelSourceEditAssertClean(host, true); assertWritable()
      const input = field.type === 'inputParams' ? candidate.inputChoices.find(item => item.sourceName === field.Name) : undefined
      await modelSourceEditStageAddition(host, {...field, ...input ? {ValueFun: input.value} : {},
        IsOutput: field.type === 'inputParams' ? 0 : field.IsPKey === 1 ? 1 : candidate.operation === 'synchronize' ? field.IsOutput : 1, dataSetId: host.targetId, dataModelId: host.modelId})
    }
    for (const item of host.flow.relationEdits) {
      modelSourceEditAssertClean(host, true); assertWritable()
      if (host.relations.hasEditingChanges(item.id) || host.relations.dirtyTracking.hasPendingChanges(item.id)) throw new Error('关系存在其他草稿，不能覆盖')
      host.relations.updateEditingValue(item.id, 'filter', item.patch['filter'])
      const applied = await host.relations.applyEditingRows([item.id]).finally(() => {
        if (modelSourceEditRelationRow(host, item.id)['filter'] === item.patch['filter']) item.snapshot = JSON.stringify(modelSourceEditRelationRow(host, item.id))
      })
      if (!applied.success || applied.data?.appliedCount !== 1 || applied.data.failedCount !== 0) throw new Error('关系迁移尚未应用')
    }
    for (const item of host.flow.removed) {
      modelSourceEditAssertClean(host, true); assertWritable()
      if (JSON.stringify(modelSourceEditFieldRow(host, item.id)) !== JSON.stringify(item.row) || await host.fields.removeRow(item.id) !== true) throw new Error('待删除字段已变化或删除未暂存')
    }
    modelSourceEditAssertClean(host, true); assertWritable()
    if (host.views.some(view => view.hasEditingChanges())) throw new Error('提交前出现新的元数据编辑，请保留并处理草稿')
    if (modelSourceEditSnapshot(host) !== host.flow.expected || host.flow.added.some(item => JSON.stringify(modelSourceEditFieldRow(host, item.id)) !== item.snapshot)) throw new Error('提交前元数据已变化')
    const selections = [{view: host.models, changed: [...Object.keys(patch).length ? [host.modelId] : [], ...host.flow.modelEdits.map(item => item.id)], added: new Array<string>(), removed: new Array<string>()},
      {view: host.fields, changed: host.flow.fieldEdits.map(item => item.id), added: host.flow.added.map(item => item.id), removed: host.flow.removed.map(item => item.id)},
      {view: host.relations, changed: host.flow.relationEdits.map(item => item.id), added: new Array<string>(), removed: new Array<string>()}].filter(item => item.changed.length || item.added.length || item.removed.length)
    await host.flow.contractPlan?.assertCurrent()
    modelSourceEditAssertClean(host, true); assertWritable()
    if (host.views.some(view => view.hasEditingChanges()) || modelSourceEditSnapshot(host) !== host.flow.expected
      || host.flow.added.some(item => JSON.stringify(modelSourceEditFieldRow(host, item.id)) !== item.snapshot)) throw new Error('核对配置期间元数据草稿已变化，不能派发')
    const targets = selections.map(item => ({tableName: item.view.tableName, viewId: item.view.viewId,
      ids: [...item.changed, ...item.added, ...item.removed]}))
    await DataSpaceDefinitionSave.run([{
      dataSet: host.dataSet, targetId: host.targetId, modelId: host.modelId,
      prepare: async () => {}, apply: async () => {}, check: () => {
        modelSourceEditAssertOwner(host); assertWritable()
        if (host.views.some(view => view.hasEditingChanges()) || modelSourceEditSnapshot(host) !== host.flow.expected
          || host.flow.added.some(item => JSON.stringify(modelSourceEditFieldRow(host, item.id)) !== item.snapshot)) throw new Error('提交前元数据已变化')
      },
      targets: () => targets,
      dispatched: capture => {
        host.flow.capture = capture
        host.flow.captureBaseline = capture.targets.map(target => ({target, signature: definitionTargetDraftSignature(target.view, target.ids)}))
        host.lifecycle.onDispatch()
      },
      confirm: async () => {
        modelSourceEditAssertOwner(host)
        if (!await modelSourceEditReadback(host)) throw new Error('来源替换回读与预览不一致')
        if (host.flow.contractPlan) {host.flow.status = 'configuration'; await host.flow.contractPlan.complete(false)}
        modelSourceEditFinish(host, true)
      },
      failed: stage => {
        if (host.flow.status !== 'configuration') host.flow.status = stage === 'confirmed' ? 'readback' : stage === 'dispatched' ? 'unknown' : 'unsubmitted'
      },
    }])
    return host.modelId
  } catch (error) {
    modelSourceEditRestoreSaveStatus(host)
    throw error
  }
}


async function modelSourceEditReadback(host: ModelSourceEditHost) {
  await modelSourceEditReload(host)
  host.flow.verifiedSnapshot = modelSourceEditVerificationSnapshot(host)
  const matched = modelSourceEditSnapshot(host) === host.flow.expected
  const additions = host.flow.added.map(item => {
    const rows = host.fields.rows.filter(row => host.fields.getPkKey(row) === item.id), row = rows[0]
    const result = !row ? '未读取到新增字段' : rows.length !== 1 ? '字段身份不唯一' : Object.entries(item.values).every(([key, value]) =>
      host.fields.fieldAccess(row, key).read === 'visible' && Object.is(row[key], value)) ? '新增字段已一致' : '新增字段不可读或与预览不同'
    return {table: host.fields.tableName, id: item.id, result}
  })
  host.flow.verification = [{table: host.models.tableName, id: host.modelId, result: matched ? '模型、字段、关系及未变记录已一致' : '正式记录与预览不同，请处理差异'}, ...additions,
    ...host.flow.removed.map(item => ({table: host.fields.tableName, id: item.id,
      result: host.fields.rows.some(row => host.fields.getPkKey(row) === item.id) ? '字段仍存在，删除未确认' : '字段定义删除已确认'})),
    ...host.flow.preview?.modelChanges.map(item => ({table: host.models.tableName, id: `${host.modelId}.${item.property}`,
      result: modelSourceEditCurrent(host)[item.property] === item.after ? `${item.property}引用已一致` : `${item.property}引用与预览不同，请处理差异`})) ?? [],
    ...host.flow.preview?.expressionChanges.map(item => ({table: host.models.tableName, id: `${item.id}.${item.property}`,
      result: host.models.rows.find(row => host.models.getPkKey(row) === item.id)?.[item.property] === item.after ? `${item.name}.${item.property}已一致` : `${item.name}.${item.property}与预览不同，请处理差异`})) ?? [],
    ...host.flow.preview?.fieldExpressionChanges.map(item => ({table: host.fields.tableName, id: `${item.id}.ValueFun`,
      result: host.fields.rows.find(row => host.fields.getPkKey(row) === item.id)?.['ValueFun'] === item.after ? `${item.name}.ValueFun已一致` : `${item.name}.ValueFun与预览不同，请处理差异`})) ?? [],
    ...host.flow.relationEdits.map(item => ({table: host.relations.tableName, id: item.id,
      result: host.relations.rows.find(row => host.relations.getPkKey(row) === item.id)?.['filter'] === item.patch['filter'] ? '关系表达式已一致' : '关系表达式与预览不同，请处理差异'}))]
  const confirmed = matched && additions.every(item => item.result === '新增字段已一致')
  if (confirmed) modelSourceEditInvalidateChangedSiblings(host)
  return confirmed
}




function modelSourceEditAssertCapture(host: ModelSourceEditHost, batch: DataSpaceDefinitionCaptureBatch): void {
  modelSourceEditAssertOwner(host)
  if (!host.flow.captureBaseline || host.flow.capture !== batch) throw new Error('缺少来源替换原始保存捕获，不能核验或清理本地修改')
  for (const target of batch.targets) {
    const view = target.view
    if (host.dataSet.getView(target.tableName, target.viewId) !== view || view.destroyed || queryContextIdentity(view.queryContext) !== target.queryContext) {
      throw new Error('原来源批次视图或查询上下文已变化，未知结果仍保留')
    }
    if (view.mutating || [RequestState.Preparing, RequestState.Loading].includes(view.requestState)) throw new Error('原来源批次仍在操作，不能核验或清理')
  }
}

function modelSourceEditCaptureChanged(host: ModelSourceEditHost): boolean {
  const baseline = host.flow.captureBaseline
  return !baseline || baseline.some(({target, signature}) => definitionTargetDraftSignature(target.view, target.ids) !== signature)
}

function modelSourceEditDiscardCapture(host: ModelSourceEditHost, batch: DataSpaceDefinitionCaptureBatch): void {
  modelSourceEditAssertCapture(host, batch)
  if (batch.targets.some(target => target.view.hasUnconfirmedSave)) throw new Error('原来源批次尚未取得权威结果，不能放弃本地修改')
  const grouped = new Map<DataView, Set<string>>()
  for (const target of batch.targets) {
    const ids = grouped.get(target.view) ?? new Set<string>()
    target.ids.forEach(id => ids.add(id)); grouped.set(target.view, ids)
  }
  for (const [view, ids] of grouped) {
    const outside = view.rows.some(row => {
      const id = view.getPkKey(row)
      return id !== undefined && !ids.has(String(id)) && (view.hasEditingChanges(id) || view.dirtyTracking.hasPendingChanges(id))
    }) || [...view.dirtyTracking.pendingDeleteIds].some(id => !ids.has(String(id)))
    if (outside) throw new Error('原来源视图存在范围外草稿，不能放弃本次目标')
  }
  for (const [view, ids] of grouped) view.discardPendingChanges([...ids])
}

/** 默认只核验原批次并保留后续编辑；显式放弃只处理捕获的原目标。 */
export async function modelSourceEditVerify(host: ModelSourceEditHost, options: ModelSourceEditRecoveryOptions = {}): Promise<Readonly<{confirmed: boolean; modelId: string | null}>> {
  modelSourceEditAssertOwner(host)
  const recovery = modelSourceEditFlowStatus(host)
  if (recovery === 'configuration' && host.flow.contractPlan) {
    const batch = host.flow.capture
    if (batch?.resolution !== 'confirmed') throw new Error('数据库批次没有有效确认，不能继续文件配置阶段')
    modelSourceEditAssertCapture(host, batch)
    host.flow.status = 'saving'
    try {
      if (!await modelSourceEditReadback(host)) throw new Error('数据库定义已变化，保留待确认的文件迁移；不会重复提交数据库')
      modelSourceEditAssertCapture(host, batch)
      await host.flow.contractPlan.complete(true)
      modelSourceEditAssertCapture(host, batch)
      modelSourceEditFinish(host, true)
      return {confirmed: true, modelId: host.modelId}
    } catch (error) {host.flow.status = 'configuration'; throw error}
  }
  if (!['unknown', 'readback', 'unsubmitted', 'different'].includes(recovery)) throw new Error('没有待核验来源替换或请求仍在进行')

  if (recovery !== 'unsubmitted') {
    const batch = host.flow.capture
    if (!batch) throw new Error('缺少来源替换原始保存捕获；不能核验、采用当前结果或放弃本地修改')
    modelSourceEditAssertCapture(host, batch)
    if (batch.resolution === 'not-applied') {
      if (!options.abandonNotApplied) {
        if (modelSourceEditCaptureChanged(host)) throw new Error('原来源批次确认未生效，但原目标草稿已变化；保留修改并重新核验')
        host.flow.status = 'different'
        return {confirmed: false, modelId: null}
      }
      if (modelSourceEditCaptureChanged(host)) throw new Error('原来源意图已改变；保留修改，不能放弃')
      modelSourceEditDiscardCapture(host, batch)
      modelSourceEditFinish(host, true)
      return {confirmed: false, modelId: null}
    }
    if (options.discardLocalChanges) {
      if (batch.resolution !== 'confirmed') throw new Error('只有原来源批次已确认后才能放弃后续本地修改')
      // The user action is synchronous across all original targets before readback can yield.
      modelSourceEditDiscardCapture(host, batch)
    }
    host.flow.status = 'saving'
    try {
      let outcome: Awaited<ReturnType<typeof verifyDataSpaceDefinitionCapture>>
      if (batch.resolution === 'confirmed') outcome = 'already-confirmed'
      else {
        const baseline = host.flow.captureBaseline
        if (!baseline || baseline.some(({target, signature}) => definitionTargetDraftSignature(target.view, target.ids) !== signature)) {
          throw new Error('原来源目标草稿在核验前已改变；保留修改，不能重新签发原批次')
        }
        outcome = await verifyDataSpaceDefinitionCapture(host.dataSet, batch, false)
      }
      modelSourceEditAssertCapture(host, batch)
      if (outcome === 'not-applied') {
        if (modelSourceEditCaptureChanged(host)) throw new Error('原来源批次确认未生效，但原目标草稿已变化；保留修改并重新核验')
        host.flow.status = 'different'
        host.flow.verification.unshift({table: host.models.tableName, id: host.modelId, result: '原来源批次已确认未生效；须明确放弃本次来源意图后才能结束'})
        return {confirmed: false, modelId: null}
      }
      if (outcome === 'accepted-current') throw new Error('来源替换不能采用未确认的当前结果')
      if (batch.targets.some(target => target.ids.some(id => target.view.hasEditingChanges(id) || target.view.dirtyTracking.hasPendingChanges(id)))) {
        host.flow.status = 'readback'
        if (!options.discardLocalChanges) throw new Error('原来源批次已确认，但目标仍有本地新修改草稿；保留修改，请明确选择放弃本地新修改并核验')
        return {confirmed: false, modelId: null}
      }
      const confirmed = await modelSourceEditReadback(host)
      if (confirmed && host.flow.contractPlan) {host.flow.status = 'configuration'; await host.flow.contractPlan.complete(false)}
      if (confirmed) modelSourceEditFinish(host, true); else host.flow.status = 'different'
      return {confirmed, modelId: confirmed ? host.modelId : null}
    } catch (error) {if (host.flow.status !== 'configuration') host.flow.status = batch.targets.some(target => target.view.hasUnconfirmedSave) ? 'unknown' : 'readback'; throw error}
  }

  if (host.flow.capture || host.flow.captureBaseline) throw new Error('派发状态与来源捕获不匹配，不能按未派发流程清理')
  modelSourceEditAssertClean(host, true, true)
  if (host.models.hasEditingChanges(host.modelId)) {
    const patch = host.models.getEditingPatch(host.modelId) ?? {}
    if (Object.keys(patch).length !== Object.keys(host.flow.patch).length
      || Object.entries(patch).some(([key, value]) => !Object.is(host.flow.patch[key], value))) throw new Error('本次来源编辑已改变，不能自动放弃')
  }
  if (host.models.dirtyTracking.hasPendingChanges(host.modelId)) {
    if (JSON.stringify(modelSourceEditCurrent(host)) !== host.flow.pendingSnapshot) throw new Error('本次来源草稿已改变，不能自动放弃')
  }
  for (const item of host.flow.modelEdits) {
    const patch = host.models.getEditingPatch(item.id)
    if (patch && (Object.keys(patch).length !== Object.keys(item.patch).length
      || Object.entries(patch).some(([key, value]) => !Object.is(item.patch[key], value)))) throw new Error('依赖模型编辑已改变，不能自动放弃')
    if (host.models.dirtyTracking.hasPendingChanges(item.id) && JSON.stringify(modelSourceEditCurrent(host, item.id)) !== item.snapshot) throw new Error('依赖模型草稿已改变，不能自动放弃')
  }
  for (const item of host.flow.fieldEdits) {
    const patch = host.fields.getEditingPatch(item.id)
    if (patch && (Object.keys(patch).length !== Object.keys(item.patch).length
      || Object.entries(patch).some(([key, value]) => !Object.is(item.patch[key], value)))) throw new Error('字段映射编辑已改变，不能自动放弃')
    if (host.fields.dirtyTracking.hasPendingChanges(item.id) && JSON.stringify(modelSourceEditFieldRow(host, item.id)) !== item.snapshot) throw new Error('字段映射草稿已改变，不能自动放弃')
  }
  for (const item of host.flow.added) if (host.fields.hasEditingChanges(item.id) || host.fields.dirtyTracking.hasPendingChanges(item.id)
    && (!host.fields.dirtyTracking.isPendingCreate(item.id) || JSON.stringify(modelSourceEditFieldRow(host, item.id)) !== item.snapshot)) throw new Error('新增字段草稿已改变，不能自动放弃')
  for (const item of host.flow.removed) if (host.fields.hasEditingChanges(item.id) || host.fields.dirtyTracking.hasPendingChanges(item.id)
    && JSON.stringify(host.fields.dirtyTracking.getPendingDeleteSnapshot(item.id)) !== JSON.stringify(item.row)) throw new Error('待删除字段草稿已改变，不能自动放弃')
  for (const item of host.flow.relationEdits) {
    const patch = host.relations.getEditingPatch(item.id)
    if (patch && (Object.keys(patch).length !== 1 || patch['filter'] !== item.patch['filter'])) throw new Error('关系迁移编辑已改变，不能自动放弃')
    if (host.relations.dirtyTracking.hasPendingChanges(item.id) && JSON.stringify(modelSourceEditRelationRow(host, item.id)) !== item.snapshot) throw new Error('关系迁移草稿已改变，不能自动放弃')
  }
  host.models.discardPendingChanges([host.modelId, ...host.flow.modelEdits.map(item => item.id)])
  host.fields.discardPendingChanges([...host.flow.fieldEdits, ...host.flow.added, ...host.flow.removed].map(item => item.id))
  host.relations.discardPendingChanges(host.flow.relationEdits.map(item => item.id))
  host.flow.status = 'saving'
  try {
    host.flow.fieldEdits = []; host.flow.relationEdits = []; host.flow.modelEdits = []; host.flow.added = []; host.flow.removed = []
    await modelSourceEditReload(host); host.flow.status = 'ready'; return {confirmed: false, modelId: null}
  } catch (error) {host.flow.status = 'readback'; throw error}
}

/** 显式采用刚回读的正式状态；不补写，也不宣称原替换已成功。 */
export function modelSourceEditAcceptCurrent(host: ModelSourceEditHost) {
  modelSourceEditAssertClean(host)
  if (host.flow.capture?.resolution !== 'confirmed' || host.flow.contractPlan
    || host.flow.capture.targets.some(target => target.view.hasUnconfirmedSave)) throw new Error('原来源批次未确认或文件配置待处理，不能采用当前结果')
  if (host.flow.status !== 'different' || host.flow.verifiedSnapshot !== modelSourceEditVerificationSnapshot(host)) throw new Error('请先核验当前正式结果')
  // 差异采用不证明原提交成功；正式结果可能含未计划的字段/关系变化，旧消费者须重查。
  modelSourceEditInvalidateChangedSiblings(host, true)
  modelSourceEditFinish(host, true)
}
/** 提供来源预览、同步与恢复入口，可显式选择是否清除旧过滤条件。 */
export type ModelSourceEditHandle = {
  /** 操作目标专用：明确随目标变更清空旧Filter，重新选择来源或取消会撤销此选择。 */
  setInputTargetFilterReset?(clear:boolean):Promise<void>
  /** 读取当前编辑尝试的进度和核验状态。 */
  getState(): ReturnType<typeof modelSourceEditGetState>
  /** 确认所选来源与新字段合同的对应关系。 */
  confirmFieldContract(input: Readonly<{fieldId: string; accepted: boolean}>): void
  /** 预览已绑定来源的输出内容。 */
  previewBoundSource(): Promise<void>
  /** 指定来源字段与目标字段的对应关系。 */
  mapField(input: Readonly<{fieldId: string; sourceName: string}>): Promise<void>
  /** 将选定来源字段纳入模型。 */
  includeField(input: Readonly<{sourceName: string; included: boolean}>): Promise<void>
  /** 从当前编辑范围移除指定字段。 */
  removeField(input: Readonly<{fieldId: string; removed: boolean}>): Promise<void>
  /** 按来源名称配置输入值。 */
  configureInput(input: Readonly<{sourceName: string; value: string}>): void
  /** 准备本次来源或字段变更的预览。 */
  preview(source: Parameters<Reader['prepare']>[0]): Promise<void>
  /** 放弃当前尚未提交的本地修改。 */
  discard(): void
  /** 仅提交本次编辑捕获的变更，结果不明时保留原尝试。 */
  save(): Promise<string>
  /** 核对原提交是否生效，避免重复写入。 */
  verify(options?: ModelSourceEditRecoveryOptions): Promise<Readonly<{confirmed: boolean; modelId: string | null}>>
  /** 采纳已核验的当前定义作为编辑基线。 */
  acceptCurrent(): void
}

export function createModelSourceEditHandle(host: ModelSourceEditHost): ModelSourceEditHandle {
  return {
    ...host.lifecycle.inputTarget?{setInputTargetFilterReset:async(clear:boolean)=>{const preview=modelSourceEditSelected(host);host.flow.clearFilter=clear;await modelSourceEditRefreshMapping(host,preview)}}:{},
    getState: () => modelSourceEditGetState(host),
    confirmFieldContract: input => modelSourceEditConfirmFieldContract(host, input),
    previewBoundSource: () => modelSourceEditPreviewBoundSource(host),
    mapField: input => modelSourceEditMapField(host, input),
    includeField: input => modelSourceEditIncludeField(host, input),
    removeField: input => modelSourceEditRemoveField(host, input),
    configureInput: input => modelSourceEditConfigureInput(host, input),
    preview: source => modelSourceEditPreview(host, source),
    discard: () => modelSourceEditDiscard(host),
    save: () => modelSourceEditSave(host),
    verify: options => modelSourceEditVerify(host, options),
    acceptCurrent: () => modelSourceEditAcceptCurrent(host),
  }
}
