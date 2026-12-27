/**
 * @module app:resources/semi-structured/excel-import/catalog/import-ledger
 * 职责：在原应用和目录空间内装配分页导入记录，按选中文件日志精确读取分表写入数。
 * 边界：不使用方案行键关联批次，不发导入、作废或目标库直查。
 * AI用途：分别核原批次和本人可见的历史明细，原选择失效必须重开。
 */
import {withQueryView,type DataRow,type DataView} from '@spark-appworks/spark-data'
import {describeExcelImport} from '@spark-appworks/spark-batch'
import {captureRegisteredSource,hasRegisteredFields,loadRegisteredCatalog,readRegisteredRecords} from '../../../../data-space/registered-table'
import {readLowcodeExecutionProject} from '../../../../data-space/runtime'
import {lowcodeApi,lowcodeHttp} from '../../../../lowcode-http'
import {LowcodeExcelImport} from '../resource'

/** 列表与两次按键回读使用同一组字段，避免文件或状态漂移。 */
export const importLogFields = ['rowid','batch_id','type','import_status','uploadFileName'] as const

/** 原业务场景正式声明的日志外键，禁止直接暴露或读取保留的系统列。 */
export type ExcelImportOrigin = Readonly<{
  /** 本人当前正式业务查询。 */
  view:DataView
  /** 已登记为导入日志引用且允许读取的业务输出名。 */
  logField:string
  /** 复核外键映射及业务执行域。 */
  assertCurrent():void
}>

/** 只在本人进入应用内的 Excel 目录后使用。每次打开都重新取得表登记和当次读取许可。 */
export function captureExcelImportHistory(scenarioId: string, current: () => void, origin?: ExcelImportOrigin) {
  origin?.assertCurrent()
  const business = origin?.view, field = origin?.logField
  const row = business?.currentRow
  if (business && (!row || !field?.trim() || field.toLowerCase().startsWith('lingma_sys_') || business.dataTable?.resourceType !== 'database-table' || !business.dataTable.modelBinding)) {
    throw Error('请先选择已查询的正式业务行')
  }
  const proof = business && row && field ? business.captureReadRow(row,[...business.effectivePkFields,field]) : undefined
  proof?.()
  const logId = field ? row?.[field] : undefined
  const rowKey = row && business.getPkKey(row)
  if (business && (rowKey === undefined || typeof logId !== 'string' || !logId.trim() || logId.trim() !== logId)) {
    throw Error('原业务行没有可核对的导入日志键')
  }
  const execution = readLowcodeExecutionProject()
  const assertCurrent = () => {
    current()
    execution.assertCurrent()
    origin?.assertCurrent()
    proof?.()
    if (business && (!row || !field || origin.view !== business || origin.logField !== field || business.currentRow !== row || business.getPkKey(row) !== rowKey ||
      row[field] !== logId || business.hasEditingChanges() || business.dirtyTracking.hasPendingChanges() ||
      business.hasUnconfirmedSave)) throw Error('原业务行或导入来源已变化')
    if (scenarioId !== LowcodeExcelImport.navigationScenarioId) throw Error('导入日志与原方案目录不在同一空间')
  }
  assertCurrent()
  const {design,runtime} = lowcodeApi.dataSpace
  const lookup = {design,runtime,http:lowcodeHttp,scenarioId,assertCurrent}
  return {
    assertCurrent,
    load: () => loadRegisteredCatalog(lookup,{
      sourceName:'Base_ImportData_log', fields:[...importLogFields], equals:{type:'excel',...(typeof logId === 'string' ? {rowid:logId,batch_id:logId} : {})},
    }),
    async inspect(file: Readonly<DataRow>, check: () => void) {
      const guard = () => {assertCurrent(); check()}
      guard()
      const id = file['rowid']
      if (!hasRegisteredFields(file,importLogFields) || typeof id !== 'string' || (business && id !== logId) || file['batch_id'] !== id || file['type'] !== 'excel') throw Error('无法确认原 Excel 单文件日志')
      const query = {sourceName:'Base_ImportData_log_table',checkRegistration:captureRegisteredSource(),fields:['rowid','log_id','db_name','table_name','row_count'] as const,
        equals:{log_id:id},single:false}
      const reader = {...lookup,assertCurrent:guard}
      const result = await readRegisteredRecords(reader,query,rows=>describeExcelImport(file,rows))
      guard()
      await readRegisteredRecords(reader,query,result.verifyDetails)
      guard()
      return result
    },
  }
}

/** 保留原视图范围，在服务端按外键分页找目标。可见目标和历史写入量是两类独立事实。 */
export async function readImportTargets(origin:ExcelImportOrigin, log:ReturnType<typeof describeExcelImport>, check:()=>void) {
  const {view,logField}=origin
  origin.assertCurrent()
  const pk = view.effectivePkFields[0], model = view.dataTable?.modelBinding?.modelName
  if (!pk || pk===logField || view.effectivePkFields.length!==1 || !model) throw Error('导入目标缺少独立的正式主键或日志引用')
  return withQueryView(view,'importTargets',async probe=>{
    check()
    probe.queryContext={...view.queryContext}
    probe.queryConfig={...probe.queryConfig,fields:[pk,logField],allPages:false,pagination:'paged',cacheType:'none'}
    probe.pageSize=20
    probe.filterExpression={field:logField,operator:'eq',value:log.id}
    probe.sortExpression=[{field:pk,direction:'asc'}]
    const read=await probe.requestRefresh({defer:false})
    check()
    origin.assertCurrent()
    if (read.refreshStatus!=='read' || probe.loadingError || probe.rows.length>20) throw probe.loadingError ?? Error('未取得当前批次的业务目标页')
    probe.captureReadResult()()
    const rows=probe.rows.map(row=>{
      probe.captureReadRow(row,[pk,logField])()
      const key=probe.getPkKey(row), logId=row[logField]
      if(typeof key!=='string'||key!==row[pk]||typeof logId!=='string') throw Error('业务目标键或批次不可核')
      return {key,logId}
    })
    return log.locate(model,rows)
  })
}

/** 业务入口以本次明确选中的原行外键查单个文件，核分表后再读原文件防止跨状态拼接。 */
export async function inspectBusinessImport(origin: ExcelImportOrigin) {
  const history = captureExcelImportHistory(LowcodeExcelImport.navigationScenarioId,origin.assertCurrent,origin)
  const ds = await history.load()
  try {
    const view = ds.getView('original')
    if (!view) throw Error('未装配原文件日志视图')
    const exact = async () => {
      history.assertCurrent()
      const result = await view.requestRefresh({defer:false})
      history.assertCurrent()
      const row = view.rows[0]
      if (result.refreshStatus !== 'read' || !row || view.rows.length !== 1 || !view.isCompleteResult(1)) {
        throw view.loadingError ?? Error('未取得唯一原文件日志')
      }
      const check = view.captureReadRow(row,[...importLogFields])
      check()
      return {row,check}
    }
    const first = await exact()
    const values = importLogFields.map(name=>first.row[name])
    const result = await history.inspect(first.row,first.check)
    const targets = await readImportTargets(origin,result,history.assertCurrent)
    const last = await exact()
    if (importLogFields.some((name,i)=>last.row[name] !== values[i])) throw Error('原文件日志已变化，须重新核验')
    const {id,status,records,visibility,rowOutcome,replayAllowed,text,details}=result
    return Object.freeze({id,status,records,visibility,rowOutcome,replayAllowed,text,details,targets,message:`${text}\n${describeImportTargets(targets)}。逐行结果待核。`})
  } finally {ds.destroy()}
}

/** 只显示经正式过滤的首屏记录，不用可见数量推断实际写入或删除。 */
export function describeImportTargets(targets:Awaited<ReturnType<typeof readImportTargets>>) {
  return targets.length ? `本人可见的同批目标（首屏最多 20 条）${targets.map(item=>`${item.model} / ${item.key}`).join('、')}`
    : '本次未取得可见业务目标，不能推断已删除'
}
