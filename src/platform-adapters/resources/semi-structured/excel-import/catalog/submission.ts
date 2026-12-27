/**
 * @module app:resources/semi-structured/excel-import/catalog/submission
 * 职责：以原目标行外键或完整上传标记找到正式登记，再复读日志与分表明细。
 * 边界：不按最新文件或原始文件名猜测，不代替逐源行结果或重新授权。
 * AI用途：原行未变或被其他导入覆盖时保留待核，不重复派发。
 */
import {withQueryView} from '@spark-appworks/spark-data'
import {prepareExcelBatch,prepareExcelTarget} from '@spark-appworks/spark-batch'
import {captureRegisteredSource,readRegisteredRecords} from '../../../../data-space/registered-table'
import {lowcodeApi,lowcodeHttp} from '../../../../lowcode-http'
import {LowcodeExcelImport} from '../resource'
import {captureExcelImportHistory,readImportTargets,describeImportTargets, importLogFields,type ExcelImportOrigin} from './import-ledger'

/** 文件与目标键均来自已获准的原业务调用。 */
type Selection = Omit<ExcelImportOrigin,'logField'> & Readonly<{
  /** 参数来源显式传空。已声明目标的调用禁止退回文件级核对。 */
  logField:string|null
  /** 仅参数行入口可明确指定原次目标视图。 */
  targetView:ExcelImportOrigin|null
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
export function captureImportSubmission({view,logField,targetView,key,workbook,inputDigest,assertCurrent}:Selection) {
  const row=view.currentRow, pk=view.effectivePkFields[0], model=view.dataTable?.modelBinding?.modelName
  if (!row || !pk || !model || view.effectivePkFields.length!==1 || view.getPkKey(row)!==key || row[pk]!==key) throw Error('缺少原业务行')
  if (logField===null) {
    const batch=prepareExcelBatch({model,key,workbook,inputDigest})
    const check=()=>{
      assertCurrent()
      targetView?.assertCurrent()
      if (view.currentRow!==row || row[pk]!==key) throw Error('原参数行已变化')
    }
    return {
      uploadName:batch.uploadName,pendingEvidence:batch.pendingEvidence,check,before:check,
      async read(mode:Parameters<typeof batch.locate>[0]) {
        check()
        const marker=batch.locate(mode)
        const scenarioId=LowcodeExcelImport.navigationScenarioId
        const history=captureExcelImportHistory(scenarioId,check)
        const {design,runtime}=lowcodeApi.dataSpace
        const lookup={design,runtime,scenarioId,http:lowcodeHttp,assertCurrent:history.assertCurrent}
        const source={sourceName:'Base_ImportData_log',fields:importLogFields,single:true,checkRegistration:captureRegisteredSource()}
        const find=()=>readRegisteredRecords(lookup,{...source,equals:{type:'excel',uploadFileName:marker.uploadFileName}},rows=>{
          if (!rows[0]) throw Error('未取得原提交登记')
          return marker.read(rows[0])
        })
        const match=await find()
        const logId=match.logId
        const file=await readRegisteredRecords(lookup,{...source,equals:{type:'excel',rowid:logId,batch_id:logId}},rows=>{
          if (!rows[0] || marker.read(rows[0]).status!==match.status) throw Error('原提交登记状态已变化')
          return rows[0]
        })
        const result=await history.inspect(file,check)
        const targets=targetView?await readImportTargets(targetView,result,check):null
        const current=await find()
        if (current.logId!==logId || current.status!==match.status) throw Error('原批次已变化')
        history.assertCurrent()
        return Object.freeze({target:null,batch:match,targets,records:result.records,visibility:result.visibility,
          proofs:Object.freeze([Object.freeze({receipt:match.evidence})]),
          message:`已核原上传标记和文件登记。\n${result.text}。${targets?`${describeImportTargets(targets)}。`:''}逐行结果待核，禁止重发。`} as const)
      },
    }
  }
  if (pk===logField || !logField.trim() || logField.toLowerCase().startsWith('lingma_sys_')) throw Error('未绑定导入目标的正式日志引用')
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
