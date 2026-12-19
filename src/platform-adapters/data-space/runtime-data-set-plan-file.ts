/**
 * @module app:lowcode/data-space/runtime-data-set-plan-file
 * 职责：通过 SPARK data FileResource DataView 发布数据空间独立 Runtime Dataset Plan。设计会话的 Plan 状态、续办和落盘也在这里。
 * 边界：只保存正式读取后的结构文件；不创建版本、不维护页面草稿、不承接业务 rows。
 * AI用途：设计器 metadata 保存确认后，将同一空间 Plan 精确写入 DataSet 目录并回读。
 */
import {
  buildRuntimeDataSetPlanText,
  getOrCreateFileResourceView,
  parseRuntimeDataSetPlanFile,
  stableRuntimeDataSetPlanText,
  RequestState,
  type DataView,
  type DataSet,
  type FileResourceTransport,
} from '@spark-appworks/spark-data'
import * as SparkData from '@spark-appworks/spark-data'
import {LowcodeDataSpaceMetadata} from './metadata'
import { LowcodeApiError } from '@/platform-adapters/api'
import {lowcodeApi, lowcodeDesignFileUpload} from '@/platform-adapters/lowcode-http'
import {isFileMutationUnconfirmed, markFileMutationMayHaveApplied} from '@/platform-adapters/api/design/file-mutation-state'
import {resolveSystemScenarioResource} from '@/registries/system-scenario-registry'
import {WORKFLOW_LAYOUT_TABLE} from '../resources/structured-config/workflow-definition/layout/layout-resource'
import type {DesignSessionCommandGate} from './model-source/data-space-definition-save'
import type {ScenarioViewFile} from '@spark-appworks/spark-project-model'

export const RUNTIME_DATA_SET_PLAN_FILE_TABLE = 'RuntimeDataSetPlanFile'
const RESOURCE_ID = 'spark.runtimeDataSetPlan.file'
const CUSTOM_PATH = 'DataSet'
const writeViewId = (scenarioId: string): string => `dataset-${scenarioId}`

/** 已承接独立重开的正式资源表，按系统场景登记定址。 */
export function runtimePlanResourceTableNames(scenarioId: string): readonly string[] {
  return resolveSystemScenarioResource(scenarioId)?.name === 'workflowEditor'
    ? [WORKFLOW_LAYOUT_TABLE, 'WorkflowExecution'] : []
}

/** 以目标场景的元数据集与场景配置发布结构文件，写入前复核来源。 */
export type PublishRuntimeDataSetPlanInput = Readonly<{
  /** 定位本次装配或读取的场景，区别于页面工具标识。 */
  scenarioId: string
  /** 承载设计元数据的空间，独立于被设计的目标空间。 */
  metadataDataSet: DataSet
  /** 供装配器读取的共享场景配置。 */
  scenarioConfig: Readonly<Record<string, unknown>>
  /** 在采用结果或发起下一步前核对原调用仍有效，失效即中止。 */
  assertCurrent: () => void
  /** 仅阻止失效来源的新写入，原文件回读和已派发回执仍由执行域校验。 */
  assertSourceCurrent: () => void
}>
/** 将运行计划文件操作限定到指定场景、数据集和当前执行域。 */
type RuntimeDataSetPlanFileInput=Readonly<{
  /** 定位本次装配或读取的场景，区别于页面工具标识。 */
  scenarioId:string
  /** 当前调用装配的空间实例，按表和视图定位数据。 */
  dataSet:DataSet
  /** 在采用结果或发起下一步前核对原调用仍有效，失效即中止。 */
  assertCurrent:()=>void
}>

// 与 Plan 生成器使用的正式投影对应。新格式的关系从场景文件读取。
const planMetadataFields = {
  Base_DataSet: ['rowid', 'Name', 'description', 'Type', 'inputParams'],
  Base_DataModel: [
    'rowid', 'Name', 'description', 'Type', 'IsBusinessMain', 'IsBusiness', 'OutputType', 'Filter',
    'parentField', 'hasChildField', 'selfType', 'topValue', 'cacheType', 'JoinType', 'ForeignKeyFields',
    'JoinFilter', 'PId', 'addApi', 'updateApi', 'deleteApi',
  ],
  Base_DataModel_Field: ['rowid', 'dataModelId', 'Name', 'description', 'FieldType', 'IsOutput', 'AsName',
    'OrderType', 'Order', 'Group', 'IsPKey'],
  Base_DataModel_Relation: ['rowid', 'parentModId', 'childModId', 'depType', 'filter', 'cascadeDel', 'childTable', 'parentTable'],
} as const
type PlanMetadataTable = keyof typeof planMetadataFields

function capturePlanMetadata(dataSet: DataSet, table: PlanMetadataTable) {
  const view = dataSet.getView(table, 'default')
  if (view?.requestState !== RequestState.Loaded || view.countReported === false || view.rows.length !== view.total) {
    throw new Error(`RUNTIME_DATA_SET_PLAN_METADATA: ${table} 未由正式查询完整读取`)
  }
  const assertResult = view.captureReadResult()
  const fields = planMetadataFields[table]
  const rowProofs = view.rows.map(row => {
    if (table !== 'Base_DataModel_Field') return view.captureReadRow(row, fields)
    const assertType = view.captureReadRow(row, ['type'])
    const type = row['type']
    if (typeof type === 'string' && type && type !== 'dataModel') return assertType
    return view.captureReadRow(row, ['type', ...fields])
  })
  return {rows: view.rows, assertCurrent: () => {
    assertResult()
    rowProofs.forEach(assertRow => assertRow())
  }}
}

function transport(input: RuntimeDataSetPlanFileInput, assertSourceCurrent?: () => void): FileResourceTransport {
  const fileName = `${input.scenarioId}.dataset.json`
  const locator = {appType: 'designfile', customPath: CUSTOM_PATH, fileName} as const
  const assertWriteCurrent = () => {
    input.assertCurrent()
    assertSourceCurrent?.()
  }
  return {
    read: async () => {
      input.assertCurrent()
      try {
        const text = await lowcodeApi.design.readTextFile(locator)
        input.assertCurrent()
        return {text, revision: '0'}
      } catch (error) {
        if (error instanceof LowcodeApiError && error.code === 404) return null
        throw error
      }
    },
    write: async ({text}) => {
      assertWriteCurrent()
      await lowcodeDesignFileUpload.uploadWorkingText({...locator, text, assertReady: assertWriteCurrent})
      try {input.assertCurrent()} catch (error) {
        throw markFileMutationMayHaveApplied(error)
      }
    },
    isUnknown: isFileMutationUnconfirmed,
  }
}

function ensurePlanFileTable(dataSet: DataSet): DataSet {
  const existing = dataSet.getTable(RUNTIME_DATA_SET_PLAN_FILE_TABLE)
  if (existing) {
    if (existing.resourceType !== 'file' || existing.resourceId !== RESOURCE_ID) {
      throw new Error('RUNTIME_DATA_SET_PLAN_SCOPE: 会话内 Plan 文件表身份冲突')
    }
    return dataSet
  }
  dataSet.addTableFromJson({
    tableName: RUNTIME_DATA_SET_PLAN_FILE_TABLE,
    resourceType: 'file',
    resourceId: RESOURCE_ID,
    columns: [
      {name: 'fileKey', type: 'string', isPrimaryKey: true},
      {name: 'scenarioId', type: 'string'},
      {name: 'fileName', type: 'string'},
      {name: 'text', type: 'string'},
    ],
    views: {default: {autoLoad: false, commitMode: 'staged'}},
  })
  return dataSet
}

function preparePlanText(input: PublishRuntimeDataSetPlanInput) {
  const metadata = input.metadataDataSet
  const space = capturePlanMetadata(metadata, 'Base_DataSet')
  if (space.rows.length !== 1 || space.rows[0]?.['rowid'] !== input.scenarioId) {
    throw new Error('RUNTIME_DATA_SET_PLAN_METADATA: Base_DataSet 未唯一确认目标空间')
  }
  const models = capturePlanMetadata(metadata, 'Base_DataModel')
  const fields = capturePlanMetadata(metadata, 'Base_DataModel_Field')
  const relations = Array.isArray(input.scenarioConfig['resourceRelations'])
    ? undefined
    : capturePlanMetadata(metadata, 'Base_DataModel_Relation')
  const text = buildRuntimeDataSetPlanText({
    scenarioId: input.scenarioId,
    space: space.rows[0],
    models: models.rows,
    fields: fields.rows,
    relations: relations?.rows ?? [],
    scenarioConfig: input.scenarioConfig,
    resourceTableNames: runtimePlanResourceTableNames(input.scenarioId),
  })
  parseRuntimeDataSetPlanFile(text, input.scenarioId)
  return {text, assertMetadataCurrent: () => {
    space.assertCurrent()
    models.assertCurrent()
    fields.assertCurrent()
    relations?.assertCurrent()
  }}
}

type PlanFileViewOptions = Readonly<{readOnly?: boolean; viewId?: string; assertSourceCurrent?: () => void}>
function getPlanFileView(input:RuntimeDataSetPlanFileInput,options:PlanFileViewOptions={}):DataView{
  const dataSet=ensurePlanFileTable(input.dataSet),fileName=`${input.scenarioId}.dataset.json`
  return getOrCreateFileResourceView({
    dataSet,
    tableName:RUNTIME_DATA_SET_PLAN_FILE_TABLE,
    viewId:options.viewId??writeViewId(input.scenarioId),
    resourceId:RESOURCE_ID,
    contentField:'text',
    columns:dataSet.getTable(RUNTIME_DATA_SET_PLAN_FILE_TABLE)?.columns??[],
    queryContext:{scenarioId:input.scenarioId,fileName},
    target:current=>{
      const scenarioId=current.queryContext['scenarioId'],currentFileName=current.queryContext['fileName']
      if(scenarioId!==input.scenarioId||currentFileName!==fileName)throw new Error('RUNTIME_DATA_SET_PLAN_SCOPE: Plan 文件目标已变化')
      return {key:JSON.stringify([scenarioId,fileName]),fields:{scenarioId,fileName}}
    },
    transport:transport(input,options.assertSourceCurrent),
    ...(options.readOnly?{canWrite:()=>false,canCreate:()=>false,canDelete:()=>false}:{}),
    assertCurrent:input.assertCurrent,
  })
}

/** 只通过同一 FileResource DataView 读取独立 Plan；缺失由视图 null 状态表示，不自行拼请求。 */
export async function readRuntimeDataSetPlan(input:RuntimeDataSetPlanFileInput):Promise<string|null>{
  input.assertCurrent()
  const view=getPlanFileView(input,{readOnly:true,viewId:`dataset-read-${input.scenarioId}-${crypto.randomUUID()}`})
  try{
    if(view.hasUnconfirmedSave)throw new Error('RUNTIME_DATA_SET_PLAN_READ: 原 Plan 提交仍待核验')
    const result=await view.requestRefresh()
    input.assertCurrent()
    if(!result.success)throw result.error??new Error(result.message??'Runtime Dataset Plan 读取失败')
    const row=view.currentRow
    if(!row)return null
    if(row['scenarioId']!==input.scenarioId||row['fileName']!==`${input.scenarioId}.dataset.json`||typeof row['text']!=='string'){
      throw new Error('RUNTIME_DATA_SET_PLAN_READ: Plan 文件 DataView 行身份或正文无效')
    }
    view.captureReadRow(row,['scenarioId','fileName','text'])()
    return row['text']
  }finally{
    const table=view.dataTable
    if(!view.destroyed&&table?.getView(view.viewId)===view)table.destroyView(view.viewId)
  }
}

/** 从原 Plan 文件视图投影其在本 DataSet 中的未决提交。 */
export function runtimeDataSetPlanUnconfirmed(input: Pick<RuntimeDataSetPlanFileInput, 'scenarioId' | 'dataSet'>): boolean {
  return input.dataSet.getView(RUNTIME_DATA_SET_PLAN_FILE_TABLE, writeViewId(input.scenarioId))?.hasUnconfirmedSave === true
}

/** 仅经原 DataSet 和文件视图核验已有提交。运行 Plan 的后续版本需要另一笔明确意图。 */
export async function verifyRuntimeDataSetPlan(input: RuntimeDataSetPlanFileInput): Promise<void> {
  input.assertCurrent()
  const view = input.dataSet.getView(RUNTIME_DATA_SET_PLAN_FILE_TABLE, writeViewId(input.scenarioId))
  if (!view?.hasUnconfirmedSave) throw new Error('RUNTIME_DATA_SET_PLAN_WRITE: 原 Plan 提交捕获已不可用')
  const result = await input.dataSet.resolveUnconfirmedSaves([view])
  input.assertCurrent()
  if (result.state !== 'confirmed' || result.views.length !== 1) {
    throw result.views[0]?.error ?? new Error('RUNTIME_DATA_SET_PLAN_WRITE: 原 Plan 提交尚未确认')
  }
}

/** 由一份 FileResource DataView 承接 Plan 替换；保存器内置写后精确文本回读。 */
export async function publishRuntimeDataSetPlan(input: PublishRuntimeDataSetPlanInput): Promise<void> {
  input.assertCurrent()
  input.assertSourceCurrent()
  const prepared = preparePlanText(input)
  let text = prepared.text
  const assertSourceCurrent = () => {
    input.assertSourceCurrent()
    prepared.assertMetadataCurrent()
  }
  const dataSet=input.metadataDataSet
  const view = getPlanFileView({scenarioId: input.scenarioId, dataSet, assertCurrent: input.assertCurrent},
    {assertSourceCurrent})
  try {
    if (view.hasUnconfirmedSave) throw new Error('RUNTIME_DATA_SET_PLAN_WRITE: 原提交仍未确认，须先核验')
    const queried = await view.requestRefresh()
    input.assertCurrent()
    if (!queried.success || view.refreshPending) throw queried.error ?? new Error('Runtime Dataset Plan 基线读取未完成')
    assertSourceCurrent()
    const row = view.currentRow
    if (!row) {
      await view.addRow({text})
    } else {
      const key = view.getPkKey(row)
      if (key === undefined) throw new Error('RUNTIME_DATA_SET_PLAN_SCOPE: 文件 DataView 缺少正式行身份')
      if (typeof row['text'] === 'string') {
        text = stableRuntimeDataSetPlanText(row['text'], text, input.scenarioId)
      }
      if (view.getEditingRow(key)?.['text'] !== text && row['text'] !== text) await view.editRowById(key, {text})
    }
    if (!view.dirtyTracking.hasPendingChanges() && !view.hasEditingChanges()) {
      if (view.currentRow?.['text'] !== text) throw new Error('RUNTIME_DATA_SET_PLAN_WRITE: 原文件视图未接纳待发布正文')
      return
    }
    const saved = await dataSet.saveChanges({views: [{tableName: RUNTIME_DATA_SET_PLAN_FILE_TABLE, viewId: view.viewId}]})
    input.assertCurrent()
    const receipt = saved.data?.viewResults[0]
    if (!saved.success || saved.data?.viewCount !== 1 || receipt?.tableName !== RUNTIME_DATA_SET_PLAN_FILE_TABLE
      || receipt.viewId !== view.viewId || receipt.createdCount + receipt.savedCount !== 1
      || view.currentRow?.['text'] !== text) {
      throw saved.error ?? new Error('RUNTIME_DATA_SET_PLAN_WRITE: 文件回执未确认原提交正文')
    }
  } catch (error) {
    input.assertCurrent()
    const records = dataSet.saveJournal.views
    if (dataSet.getView(RUNTIME_DATA_SET_PLAN_FILE_TABLE, view.viewId) === view && records.length === 1
      && records[0]?.tableName === view.tableName && records[0].viewId === view.viewId && records[0].state === 'not-applied') {
      dataSet.discardSaveJournalNotApplied()
    }
    throw new Error(`RUNTIME_DATA_SET_PLAN_WRITE: ${error instanceof Error ? error.message : String(error)}`, {cause: error})
  }
}

function scenarioFileState(file: ScenarioViewFile) {
  return {dirty: file.isDirty, saveStatus: file.saveStatus, persisted: file.isPersisted}
}

export function designRuntimePlanStatus(gate: DesignSessionCommandGate): Readonly<{status: SparkData.RuntimeDataSetPlanPersistStatus; message?: string}> {
    if (gate.disposed || gate.metadataDataSet.destroyed) return {status: 'idle'}
    if (gate.runtimePlanPending) return {status: 'pending'}
    if (runtimeDataSetPlanUnconfirmed({dataSet: gate.metadataDataSet, scenarioId: gate.targetId})) {
      return {status: 'unknown', ...(gate.runtimePlanError === undefined ? {} : {message: gate.runtimePlanError})}
    }
    if (gate.runtimePlanRequested === gate.runtimePlanConfirmed) return {status: 'idle'}
    return gate.runtimePlanError === undefined ? {status: 'deferred'} : {status: 'retry', message: gate.runtimePlanError}
}

export async function resumeDesignRuntimePlan(gate: DesignSessionCommandGate) {
    gate.assertOwner()
    if (gate.runtimePlanPending) throw new Error('RUNTIME_DATA_SET_PLAN_PENDING: 当前 Plan 操作正在执行')
    await gate.advanceRuntimeDataSetPlan()
}

export async function advanceDesignRuntimePlan(gate: DesignSessionCommandGate) {
    gate.assertOwner()
    const requested = gate.runtimePlanRequested
    if (requested === gate.runtimePlanConfirmed || !gate.options.publishRuntimeDataSetPlan) return
    const file = {scenarioId: gate.targetId, dataSet: gate.metadataDataSet, assertCurrent: () => gate.assertOwner()}
    gate.runtimePlanPending = true
    try {
      if (runtimeDataSetPlanUnconfirmed(file)) {
        const original = gate.runtimePlanFileRevision
        if (original === undefined) throw new Error('RUNTIME_DATA_SET_PLAN_WRITE: 原文件提交与元数据代次无法关联')
        await verifyRuntimeDataSetPlan(file)
        gate.runtimePlanConfirmed = original
      } else {
        if (!(await gate.persistRuntimeDataSetPlan(requested))) return
        gate.runtimePlanConfirmed = requested
      }
      gate.runtimePlanError = undefined
    } catch (error) {
      gate.runtimePlanError = error instanceof Error ? error.message : String(error)
      throw error
    } finally {
      gate.runtimePlanPending = false
    }
}

export function designRuntimePlanMetadataPending(gate: DesignSessionCommandGate) {
    return LowcodeDataSpaceMetadata.tables.some(name => {
      const table = gate.metadataDataSet.getTable(name)
      return table !== undefined && Object.values(table.views).some(view =>
        view.dirtyTracking.hasPendingChanges() || view.hasEditingChanges() || view.hasUnconfirmedSave)
    })
}

export async function persistDesignRuntimePlan(gate: DesignSessionCommandGate, revision: number) {
    gate.assertLive()
    const publish = gate.options.publishRuntimeDataSetPlan
    if (!publish) return false
    gate.assertOwner()
    if (gate.hasPendingRuntimePlanMetadata()) return false
    const file = gate.file
    if (!file || !file.isPersisted || file.isDirty || file.saveStatus !== 'idle') {
      throw new Error('RUNTIME_DATA_SET_PLAN_SOURCE: 场景定义文件尚未确认保存')
    }
    const deferred = LowcodeDataSpaceMetadata.tables.flatMap(name => {
      const view = gate.metadataDataSet.getView(name, 'default')
      return view?.requestState === SparkData.RequestState.Idle ? [view] : []
    })
    try {
      await gate.metadata.load([...LowcodeDataSpaceMetadata.tables])
      for (const name of LowcodeDataSpaceMetadata.tables) {
        const view = gate.metadataDataSet.getView(name, 'default')
        if (!view) throw new Error(`RUNTIME_DATA_SET_PLAN_SOURCE: 缺少正式 ${name} 视图`)
        const refreshed = await view.requestRefresh()
        if (!refreshed.success) throw refreshed.error ?? new Error(`RUNTIME_DATA_SET_PLAN_SOURCE: ${name} 回读失败`)
        if (view.refreshPending || gate.hasPendingRuntimePlanMetadata()) return false
      }
      gate.assertOwner()
      if (file !== gate.file || scenarioFileState(file).dirty || scenarioFileState(file).saveStatus !== 'idle') {
        throw new Error('RUNTIME_DATA_SET_PLAN_SOURCE_STALE: 定义文件保存期间已变化')
      }
      const sourceRevision = file.revision
      gate.runtimePlanFileRevision = revision
      await publish({
        scenarioId: gate.targetId,
        metadataDataSet: gate.metadataDataSet,
        scenarioConfig: file.value.toJSON(),
        assertCurrent: () => gate.assertOwner(),
        assertSourceCurrent: () => {
          if (file !== gate.file || file.revision !== sourceRevision || file.isDirty || file.saveStatus !== 'idle'
            || revision !== gate.runtimePlanRequested || gate.hasPendingRuntimePlanMetadata()) {
            throw new Error('RUNTIME_DATA_SET_PLAN_SOURCE_STALE: 派发前场景定义或正式元数据已变化')
          }
        },
      })
      return true
    } finally {
      for (const view of deferred) {
        if (!view.hasEditingChanges() && !view.dirtyTracking.hasPendingChanges() && !view.hasUnconfirmedSave) view.resetState()
      }
    }
}
