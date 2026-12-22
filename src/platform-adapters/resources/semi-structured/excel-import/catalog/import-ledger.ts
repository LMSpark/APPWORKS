/**
 * @module app:resources/semi-structured/excel-import/catalog/import-ledger
 * 职责：在原应用和目录空间内装配分页导入记录，按选中文件日志精确读取分表写入数。
 * 边界：不使用方案行键关联批次，不发导入、作废或目标库直查。
 * AI用途：分别核原批次和本人可见的历史明细，原选择失效必须重开。
 */
import type {DataRow} from '@spark-appworks/spark-data'
import {describeExcelImport} from '@spark-appworks/spark-batch'
import {loadRegisteredCatalog,readRegisteredRecords} from '../../../../data-space/registered-table'
import {readLowcodeExecutionProject} from '../../../../data-space/runtime'
import {lowcodeApi,lowcodeHttp} from '../../../../lowcode-http'
import {LowcodeExcelImport} from '../resource'

/** 列表与两次按键回读使用同一组字段，避免文件或状态漂移。 */
export const importLogFields = ['rowid','batch_id','type','import_status','uploadFileName'] as const

/** 只在本人进入应用内的 Excel 目录后使用。每次打开都重新取得表登记和当次读取许可。 */
export function captureExcelImportHistory(scenarioId: string, current: () => void) {
  const execution = readLowcodeExecutionProject()
  const assertCurrent = () => {
    current()
    execution.assertCurrent()
    if (scenarioId !== LowcodeExcelImport.navigationScenarioId) throw Error('导入日志与原方案目录不在同一空间')
  }
  assertCurrent()
  const {design,runtime} = lowcodeApi.dataSpace
  const lookup = {design,runtime,http:lowcodeHttp,scenarioId,assertCurrent}
  return {
    assertCurrent,
    load: () => loadRegisteredCatalog(lookup,{
      sourceName:'Base_ImportData_log', fields:[...importLogFields], equals:{type:'excel'},
    }),
    async inspect(file: Readonly<DataRow>, check: () => void) {
      const guard = () => {assertCurrent(); check()}
      guard()
      const id = file['rowid']
      if (typeof id !== 'string' || file['batch_id'] !== id || file['type'] !== 'excel') throw Error('无法确认原 Excel 单文件日志')
      return readRegisteredRecords({...lookup,assertCurrent:guard},{
        sourceName:'Base_ImportData_log_table',fields:['rowid','log_id','db_name','table_name','row_count'],
        equals:{log_id:id},single:false,
      },rows=>describeExcelImport(file,rows))
    },
  }
}
