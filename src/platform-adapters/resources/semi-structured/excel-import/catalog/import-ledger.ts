/**
 * @module app:resources/semi-structured/excel-import/catalog/import-ledger
 * 职责：在原应用和目录空间内装配分页导入记录，按选中文件日志精确读取分表写入数。
 * 边界：不使用方案行键关联批次，不发导入、作废或目标库直查。
 * AI用途：分别核原批次和本人可见的历史明细，原选择失效必须重开。
 */
import type {DataRow} from '@spark-appworks/spark-data'
import {describeExcelImport,type ExcelTargetPageChoice,type ExcelImportLedger,type ExcelTargetPageResult} from '@spark-appworks/spark-batch'
import {captureRegisteredSource,hasRegisteredFields,loadRegisteredCatalog,readRegisteredRecords} from '../../../../data-space/registered-table'
import {readLowcodeExecutionProject} from '../../../../data-space/runtime'
import {lowcodeApi,lowcodeHttp} from '../../../../lowcode-http'
import {importFileSource,importDetailSource} from '../../../shared/record-sources'
import {LowcodeExcelImport} from '../resource'
import {captureImportTargetReader,type ExcelImportOrigin} from './import-target'

/** 列表与两次按键回读使用同一组字段，避免文件或状态漂移。 */
export const importLogFields = importFileSource.fields

/** 从当前业务行独立反查时，保留原行证明和本次选页入口。 */
type HistoryOrigin=ExcelImportOrigin & Readonly<{
  /** 原行反查允许用户从可见范围选页。 */
  choosePage:ExcelTargetPageChoice
}>

/** 原参数行已持有独立目标视图，在两次分表读取之间核验选页。 */
type ReadTargetPage=(log:ExcelImportLedger)=>Promise<ExcelTargetPageResult>

/** 只在本人进入应用内的 Excel 目录后使用。每次打开都重新取得表登记和当次读取许可。 */
export function captureExcelImportHistory(scenarioId: string, current: () => void, origin?: HistoryOrigin) {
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
  if (business && (typeof rowKey !== 'string' || typeof logId !== 'string' || !logId.trim() || logId.trim() !== logId)) {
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
  const targetReader=origin?captureImportTargetReader({...origin,assertCurrent},null):null
  return {
    assertCurrent,
    async load() {
      assertCurrent()
      if (targetReader && (typeof rowKey!=='string'||await targetReader.currentLog(rowKey)!==logId)) {
        throw Error('原目标行的日志引用已变化')
      }
      return loadRegisteredCatalog(lookup,{
        ...importFileSource,equals:{type:'excel',...(typeof logId==='string'?{rowid:logId,batch_id:logId}:{})},
      })
    },
    async inspect(file: Readonly<DataRow>, check: () => void, readPage?:ReadTargetPage) {
      const guard = () => {assertCurrent(); check()}
      guard()
      const id = file['rowid']
      if (!hasRegisteredFields(file,importLogFields) || typeof id !== 'string' || (business && id !== logId) || file['batch_id'] !== id || file['type'] !== 'excel') throw Error('无法确认原 Excel 单文件日志')
      const query = {...importDetailSource,checkRegistration:captureRegisteredSource(),
        equals:{log_id:id},single:false}
      const reader = {...lookup,assertCurrent:guard}
      const result = await readRegisteredRecords(reader,query,rows=>describeExcelImport(file,rows))
      guard()
      if (targetReader && readPage) throw Error('不能同时核对原行和独立目标页')
      const page=targetReader && origin ? await targetReader.page(result,origin.choosePage) : await readPage?.(result)
      guard()
      const selected=async()=>{
        if (!targetReader) return null
        if (typeof rowKey!=='string') throw Error('未取得原目标行键')
        const [target]=await targetReader.locate(result,rowKey)
        if (!target || !page?.targetPage.visibleTotal ||
            (page.targetPage.visibleTotal<=page.targetPage.pageSize && !page.targets.some(item=>item.key===rowKey))) {
          throw Error('原目标行和可见目标不一致')
        }
        return target
      }
      const target=await selected()
      guard()
      await readRegisteredRecords(reader,query,result.verifyDetails)
      guard()
      return {...result,target,page}
    },
  }
}

/** 业务入口以本次明确选中的原行外键查单个文件，核分表后再读原文件防止跨状态拼接。 */
export async function inspectBusinessImport(origin: HistoryOrigin) {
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
    const last = await exact()
    if (importLogFields.some((name,i)=>last.row[name] !== values[i])) throw Error('原文件日志已变化，须重新核验')
    history.assertCurrent()
    const {id,status,records,visibility,rowOutcome,replayAllowed,text,details,page,target}=result
    if (!target || !page) throw Error('原目标行不可见')
    return Object.freeze({id,status,records,visibility,rowOutcome,replayAllowed,text,details,target,...page,targetScope:'page' as const,message:`${text}\n已按主键复核 ${target.model} / ${target.key}，分表 ${target.detailKey}。${describeImportTargets(page)}。逐行结果待核。`})
  } finally {ds.destroy()}
}

/** 只显示经正式过滤的当页记录，不用可见数量推断实际写入或删除。 */
export function describeImportTargets({targets,targetPage}:ExcelTargetPageResult) {
  return targets.length ? `同批目标本人可见 ${targetPage.visibleTotal} 条，第 ${targetPage.page} 页 ${targets.map(item=>`${item.model} / ${item.key}`).join('、')}`
    : '本次未取得可见业务目标，不能推断已删除'
}
