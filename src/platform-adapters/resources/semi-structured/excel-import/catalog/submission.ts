/**
 * @module app:resources/semi-structured/excel-import/catalog/submission
 * 职责：只对发布页明确绑定的目标行复核提交前后的正式日志外键。
 * 边界：不得按最新文件或名称检索，不代替逐源行的执行结果或重新授权。
 * AI用途：原行未变或被其他导入覆盖时保留待核，不重复派发。
 */
import {withQueryView} from '@spark-appworks/spark-data'
import {prepareExcelTarget} from '@spark-appworks/spark-batch'
import {captureRegisteredSource,readRegisteredRecords} from '../../../../data-space/registered-table'
import {lowcodeApi,lowcodeHttp} from '../../../../lowcode-http'
import {LowcodeExcelImport} from '../resource'
import {captureExcelImportHistory, importLogFields,type ExcelImportOrigin} from './import-ledger'

/** 文件与目标键均来自已获准的原业务调用。 */
type Selection = ExcelImportOrigin & Readonly<{
  /** 明确选中且持有读取权限的主键。 */
  key:string
  /** 完整工作簿和原方案的合并摘要。 */
  inputDigest:string
  /** 提交确认时显示的原工作簿名。 */
  workbook:string
}>

function logKey(value:unknown) {
  if (value === null || value === '') return null
  if (typeof value !== 'string' || !value.trim() || value.trim()!==value) throw Error('未读到原行的正式日志字段')
  return value
}

/** 保留同一读取范围。目标行另开临时视图，避免刷新主页面后丢失原次输入。 */
export function captureImportSubmission({view,logField,key,workbook,inputDigest,assertCurrent}:Selection) {
  const row=view.currentRow, pk=view.effectivePkFields[0], model=view.dataTable?.modelBinding?.modelName
  if (!row || !pk || !model || view.effectivePkFields.length!==1 || view.getPkKey(row)!==key || row[pk]!==key ||
    pk===logField || !logField.trim() || logField.toLowerCase().startsWith('lingma_sys_')) throw Error('未绑定导入目标的正式日志引用')
  const checkRow=view.captureReadRow(row,[pk,logField])
  checkRow()
  const previousLogId=logKey(row[logField])
  const target=prepareExcelTarget({model,key,previousLogId,workbook,inputDigest})
  const check=()=>{
    assertCurrent()
    checkRow()
    if (view.currentRow!==row || row[pk]!==key || logKey(row[logField])!==previousLogId) throw Error('原业务行已变化')
  }
  const currentLog=()=>withQueryView(view,'importSubmission',async probe=>{
    check()
    probe.queryContext={...view.queryContext}
    probe.queryConfig={...probe.queryConfig,fields:[pk,logField],allPages:false,pagination:'paged',cacheType:'none'}
    probe.pageSize=2
    probe.filterExpression={field:pk,operator:'eq',value:key}
    const result=await probe.requestRefresh({defer:false})
    check()
    const current=probe.rows[0]
    if (result.refreshStatus!=='read' || !current || probe.rows.length!==1 || !probe.isCompleteResult(1)) {
      throw probe.loadingError ?? Error('无法精确复读原目标行')
    }
    probe.captureReadRow(current,[pk,logField])()
    if (current[pk]!==key || probe.getPkKey(current)!==key) throw Error('原目标键不同')
    return logKey(current[logField])
  })
  return {
    uploadName:target.uploadName,
    pendingEvidence:target.pendingEvidence,
    check,
    async before() {
      if (await currentLog()!==previousLogId) throw Error('原目标已被其他导入更新，请刷新后重新确认')
      check()
    },
    async read(mode:Parameters<typeof target.read>[2]) {
      const logId=await currentLog()
      if (!logId || (mode==='submitted' ? logId===previousLogId : logId!==previousLogId)) throw Error('原行未取得新的正式日志键')
      const scenarioId=LowcodeExcelImport.navigationScenarioId
      const history=captureExcelImportHistory(scenarioId,check)
      const {design,runtime}=lowcodeApi.dataSpace
      const lookup={design,runtime,scenarioId,http:lowcodeHttp,assertCurrent:history.assertCurrent}
      const source={sourceName:'Base_ImportData_log',fields:importLogFields,single:true,
        equals:{rowid:logId,batch_id:logId,type:'excel'},checkRegistration:captureRegisteredSource()}
      const exact=()=>readRegisteredRecords(lookup,source,rows=>{
        const file=rows[0]
        if (!file) throw Error('未取得目标行的文件日志')
        return {file,match:target.read({key,logId},file,mode)}
      })
      const {file,match}=await exact()
      const result=await history.inspect(file,check)
      const latest=await exact()
      if (latest.file.uploadFileName!==file.uploadFileName || latest.match.status!==match.status || await currentLog()!==logId) throw Error('目标或文件状态在复查中变化')
      history.assertCurrent()
      return Object.freeze({target:match,records:result.records,visibility:result.visibility,
        proofs:Object.freeze([Object.freeze({receipt:match.evidence})]),
        message:`目标 ${model} / ${key} 已核。\n${result.text}。逐行结果待核，禁止重发。`} as const)
    },
  }
}
