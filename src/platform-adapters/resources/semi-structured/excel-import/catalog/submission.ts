/**
 * @module app:resources/semi-structured/excel-import/catalog/submission
 * 职责：以原目标行外键或完整上传标记找到正式登记，再复读日志与分表明细。
 * 边界：不按最新文件或原始文件名猜测，不代替逐源行结果或重新授权。
 * AI用途：原行未变或被其他导入覆盖时保留待核，不重复派发。
 */
import {captureImportTargetReader,importLogKey,type ExcelImportOrigin} from './import-target'
import {prepareExcelBatch,prepareExcelTarget,type ExcelImportInput,type ExcelTargetPageChoice} from '@spark-appworks/spark-batch'
import {captureRegisteredSource,readRegisteredRecords} from '../../../../data-space/registered-table'
import {lowcodeApi,lowcodeHttp} from '../../../../lowcode-http'
import {LowcodeExcelImport} from '../resource'
import {importFileSource} from '../../../shared/record-sources'
import {captureExcelImportHistory,describeImportTargets} from './import-ledger'

/** 文件与目标键均来自已获准的原业务调用。 */
type Selection = Omit<ExcelImportOrigin,'logField'> & ExcelTargetBinding & Readonly<{
  /** 工作簿及已保存的方案范围，由本次核对取得。 */
  baseline:ExcelImportInput
  /** 明确选中且持有读取权限的主键。 */
  key:string
  /** 完整工作簿和原方案的合并摘要。 */
  inputDigest:string
  /** 提交确认时显示的原工作簿名。 */
  workbook:string
}>

/** 只有独立复核能指定原参数行存放的目标主键，禁止由路由或手填传入。 */
type ExcelTargetView=ExcelImportOrigin & Readonly<{
  /** 明确指定时按主键读单行，否则按批核对目标页。 */
  targetKey:string|null
  /** 只读复核允许选页，正式导入固定首屏。 */
  choosePage:ExcelTargetPageChoice|null
}>

/** 选中原行、另行指定目标和仅核文件三种来源不得相互替代。 */
export type ExcelTargetBinding=Readonly<{
  /** 当前行业务视图直接提供导入日志外键。 */
  logField:string
  /** 原行模式禁止同时绑定第二个视图。 */
  targetView:null
}|{
  /** 参数行不持有目标日志。 */
  logField:null
  /** 未明确指定目标时只按原件核文件批次。 */
  targetView:ExcelTargetView|null
}>

/** 按原件查证时必须显式限定待核键。空集只核日志和分表登记。 */
type SourceReview = Readonly<{
  /** 原次上传和方案摘要，由原业务查询提供。 */
  evidence: string
  /** 已剔除缺失或重复键的本页直接主键。 */
  sourceKeys: readonly string[]
}>

/** 保留同一读取范围。目标行另开临时视图，避免刷新主页面后丢失原次输入。 */
export function captureImportSubmission({view,logField,targetView,baseline,key,workbook,inputDigest,assertCurrent}:Selection) {
  const row=view.currentRow, pk=view.effectivePkFields[0], model=view.dataTable?.modelBinding?.modelName
  if (!row || !pk || !model || view.effectivePkFields.length!==1 || view.getPkKey(row)!==key || row[pk]!==key) throw Error('缺少原业务行')
  if (logField===null) {
    const reader=targetView?captureImportTargetReader(targetView,baseline):null
    const batch=prepareExcelBatch({model,key,workbook,inputDigest})
    const check=()=>{
      assertCurrent()
      targetView?.assertCurrent()
      if (view.currentRow!==row || row[pk]!==key) throw Error('原参数行已变化')
    }
    return {
      sourceTable:reader?.sourceTable,
      uploadName:batch.uploadName,pendingEvidence:batch.pendingEvidence,check,
      async before(){check();await reader?.verify();check()},
      async read(mode:Parameters<typeof batch.locate>[0] | SourceReview) {
        check()
        const keys=mode!=='submitted' && 'sourceKeys' in mode ? mode.sourceKeys : null
        if (keys && (!reader || targetView?.targetKey!==null)) throw Error('原件分页必须指定独立目标视图')
        const marker=batch.locate(mode)
        const scenarioId=LowcodeExcelImport.navigationScenarioId
        const history=captureExcelImportHistory(scenarioId,check)
        const {design,runtime}=lowcodeApi.dataSpace
        const lookup={design,runtime,scenarioId,http:lowcodeHttp,assertCurrent:history.assertCurrent}
        const source={...importFileSource,single:true,checkRegistration:captureRegisteredSource()}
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
        if (targetView?.targetKey && await reader?.currentLog(targetView.targetKey)!==logId) throw Error('原目标行已换批')
        const selection=keys??targetView?.targetKey
        const result=await history.inspect(file,check,reader && targetView && selection===null ?
          log=>reader.page(log,targetView.choosePage) : undefined)
        const targetScope=keys?'source-page':!targetView?'none':targetView.targetKey===null?'page':'exact'
        const targets=result.page?.targets??(reader && selection!==null && selection!==undefined ? await reader.locate(result,selection) : Object.freeze([]))
        const current=await find()
        if (current.logId!==logId || current.status!==match.status) throw Error('原批次已变化')
        history.assertCurrent()
        return Object.freeze({target:null,batch:match,targets,targetScope,targetPage:result.page?.targetPage??null,rowOutcome:result.rowOutcome,records:result.records,visibility:result.visibility,
          proofs:Object.freeze([Object.freeze({receipt:match.evidence})]),
          message:`已核原上传标记和文件登记。\n${result.text}。${targetScope==='exact'?'已复查指定目标行。':result.page?`${describeImportTargets(result.page)}。`:''}逐行结果待核，禁止重发。`} as const)
      },
    }
  }
  const reader=captureImportTargetReader({view,logField,assertCurrent},baseline)
  const checkRow=view.captureReadRow(row,[pk,logField])
  checkRow()
  const previousLogId=importLogKey(row[logField])
  const target=prepareExcelTarget({model,key,previousLogId,workbook,inputDigest})
  const check=()=>{
    assertCurrent()
    checkRow()
    if (view.currentRow!==row || row[pk]!==key || importLogKey(row[logField])!==previousLogId) throw Error('原业务行已变化')
  }
  const currentLog=()=>reader.currentLog(key)
  return {
    sourceTable:reader.sourceTable,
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
      const source={...importFileSource,single:true,
        equals:{rowid:logId,batch_id:logId,type:'excel'},checkRegistration:captureRegisteredSource()}
      const exact=()=>readRegisteredRecords(lookup,source,rows=>{
        const file=rows[0]
        if (!file) throw Error('未取得目标行的文件日志')
        return {file,match:target.read({key,logId},file,mode)}
      })
      const {file,match}=await exact()
      const result=await history.inspect(file,check)
      const latest=await exact()
      if (latest.file.uploadFileName!==file.uploadFileName || latest.match.status!==match.status) throw Error('目标或文件状态在复查中变化')
      history.assertCurrent()
      const targets=await reader.locate(result,key)
      history.assertCurrent()
      return Object.freeze({target:match,batch:null,targets,targetScope:'exact',rowOutcome:result.rowOutcome,records:result.records,visibility:result.visibility,
        proofs:Object.freeze([Object.freeze({receipt:match.evidence})]),
        message:`目标 ${model} / ${key} 已核。\n${result.text}。逐行结果待核，禁止重发。`} as const)
    },
  }
}
