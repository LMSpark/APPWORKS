/**
 * @module app:lowcode/resources/system/workflow/manage/flow-design/flow-design-record-readback
 * 职责：按原设计批次和新增回执映射核对数据库分项。
 * 边界：独立查询只读原键和本次字段，不采纳当前分页或后来编辑。
 * AI用途：核对数据库保存时按原批次与正式新增键逐字段复读。
 */
import {DataViewFilter, withQueryView, type DataSet, type DataSetSaveChangesViewResult, type DataView} from '@spark-appworks/spark-data'

type Key = string | number
type Expected = Readonly<{key: Key; action: 'create' | 'update' | 'delete'; values: Record<string,unknown>}>
type Group = {view: DataView; context: DataView['queryContext']; rows: Expected[]; receipt?: DataSetSaveChangesViewResult}
type Batch = {id: string; groups: Group[]}

// 文件派发后丢失回执时，原数据库分项必须跨核验保留。
const pending = new WeakMap<DataSet,Batch>()

function captureRow(view: DataView, key: Key): Expected {
  if (view.dirtyTracking.isPendingDelete(key)) return {key,action:'delete',values:{}}
  const row = view.getEditingRow(key)
  if (!row) throw Error('流程设计缺少提交行')
  const creating = view.dirtyTracking.isPendingCreate(key)
  const fields = creating ? Object.keys(row) :
    [...Object.keys(view.getDirtyChanges(key)), ...Object.keys(view.getEditingPatch(key) ?? {})]
  const owner = view.tableName === 'WFM_WORKFORM' ? 'FlowID' : view.tableName === 'FunctionNodeAuth' ? 'pageID' : 'FLOWID'
  if (view.tableName !== 'WFM_FLOW_MODLE') fields.push(owner)
  if (view.tableName === 'FunctionNodeAuth') fields.push('FunCodeID')
  const values = Object.fromEntries(fields.filter(field => field !== '_pk' && field !== view.primaryKey && view.getColumn(field)
    && !field.startsWith('lingma_sys_') && row[field] !== undefined).map(field => [field,row[field]]))
  return {key,action:creating ? 'create' : 'update',values:structuredClone(values)}
}

export function captureDesignRecords(dataSet:DataSet, id:string):void {
  const groups = dataSet.saveJournal.views.filter(item => item.owner === 'database').map(item => {
    const view = dataSet.getView(item.tableName,item.viewId)
    if (view?.primaryKey !== 'rowid' || view.effectivePkFields.length !== 1) throw Error('流程设计记录缺少正式行键')
    return {view,context:{...view.queryContext},rows:item.ids.map(key => captureRow(view,key))}
  })
  pending.set(dataSet,{id,groups})
}

export function acceptDesignReceipts(dataSet:DataSet, id:string, receipts:readonly DataSetSaveChangesViewResult[]):void {
  const batch = pending.get(dataSet)
  if (batch?.id !== id) return
  for (const group of batch.groups) {
    const result = receipts.find(item => item.tableName === group.view.tableName && item.viewId === group.view.viewId)
    if (result && !result.failedCount) group.receipt = structuredClone(result)
  }
}

async function verifyGroup(group:Group, assertCurrent:()=>void):Promise<void> {
  const {view,rows,receipt} = group
  const mismatch = `流程设计记录回读不一致 ${view.tableName}`
  if (receipt?.createdCount !== rows.filter(row => row.action === 'create').length ||
    receipt.deletedCount !== rows.filter(row => row.action === 'delete').length ||
    receipt.savedCount !== rows.filter(row => row.action === 'update').length) throw Error('流程设计分项回执不完整')
  const assertScope = () => {
    assertCurrent()
    if (Object.entries(group.context).some(([field,value]) => !Object.is(view.queryContext[field],value))) {
      throw Error('原设计记录查询目标已变化')
    }
  }
  assertScope()
  const targets = new Map<Key,Expected>()
  for (const row of rows) {
    const matches = receipt.createdIdentities?.filter(item => item.submittedId === row.key)
    const key = row.action === 'create' ? (matches?.length === 1 ? matches[0]?.savedId : undefined) : row.key
    if (key === undefined || targets.has(key)) throw Error('流程设计新增回执缺少唯一键映射')
    targets.set(key,row)
  }
  await withQueryView(view,'designRecordReadback',async probe => {
    probe.queryContext = {...group.context}
    probe.filterExpression = DataViewFilter.condition({field:'rowid',operator:'in',value:[...targets.keys()]}).toJSON()
    probe.page = 1
    probe.pageSize = targets.size
    probe.queryConfig = {...probe.queryConfig,cacheType:'none',fields:['rowid',...new Set(rows.flatMap(row => Object.keys(row.values)))]}
    const result = await probe.requestRefresh({defer:false})
    assertScope()
    if (!result.success || result.refreshStatus !== 'read') throw result.error ?? Error(mismatch)
    if (!probe.isCompleteResult(targets.size - receipt.deletedCount)) throw Error(mismatch)
    for (const row of probe.rows) {
      const key = probe.getPkKey(row)
      const expected = key === undefined ? undefined : targets.get(key)
      if (key === undefined || row['rowid'] !== key || !expected || expected.action === 'delete') throw Error(mismatch)
      probe.captureReadRow(row,['rowid',...Object.keys(expected.values)])()
      if (Object.entries(expected.values).some(([field,value]) => !Object.hasOwn(row,field) || !Object.is(row[field],value))) throw Error(mismatch)
      targets.delete(key)
    }
  })
}

export function takeDesignReadback(dataSet:DataSet, id:string) {
  const batch = pending.get(dataSet)
  if (batch?.id === id) pending.delete(dataSet)
  return async (assertCurrent:()=>void):Promise<void> => {
    if (batch?.id !== id) throw Error('流程设计缺少原次回读依据')
    for (const group of batch.groups) {
      assertCurrent()
      if (dataSet.getView(group.view.tableName,group.view.viewId) !== group.view) throw Error('原设计视图已变化')
      await verifyGroup(group,assertCurrent)
    }
  }
}
