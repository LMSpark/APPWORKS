/**
 * @module app:resources/semi-structured/excel-import/catalog/submission
 * 职责：以完整上传标记找到正式登记，按日志键、分表及当次目标视图分别核对。
 * 边界：不按最新文件或原始文件名猜测，不代替逐源行结果或重新授权。
 * AI用途：目标换批后独立核原文件，无法重建原次写入时不派发。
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

/** 两种原凭据均从完整标记唯一命中，再按单文件日志键独立重查。 */
type UploadMarker = ReturnType<ReturnType<typeof prepareExcelBatch>['locate']>

async function openRegistration(marker:UploadMarker,check:()=>void) {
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
  async function confirm() {
    const current=await find()
    if (current.logId!==logId || current.status!==match.status) throw Error('原批次已变化')
    history.assertCurrent()
  }
  return {history,match,file,confirm}
}

// 失败后仅核原上传标记与文件日志，不打开目标页。未核到登记不代表未写入。
async function registered(marker:UploadMarker,check:()=>void) {
  check()
  try {
    const {confirm}=await openRegistration(marker,check)
    await confirm()
    return true
  } catch {
    check()
    return false
  }
}

/** 两类精确复核各自捕获原凭据。两次查询均使用同一个目标视图和正式行键。 */
type SelectedTarget = Readonly<{
  /** 本次明确选定的业务主键，独立目标不沿用参数行身份。 */
  key:string
  /** 按本次绑定解析的正式业务查询。 */
  reader:ReturnType<typeof captureImportTargetReader>
  /** 原行可以核实本次提交，独立目标只接受重开凭据。 */
  marker:ReturnType<ReturnType<typeof prepareExcelTarget>['locate']> | ReturnType<ReturnType<typeof prepareExcelBatch>['reviewTarget']>
  /** 原页面实例、参数行与本次授权检查。 */
  check:()=>void
}>

/** 核对开始前已换批只交付原文件。期间换批则中止，不能把两个时点的结果拼在一起。 */
async function inspectTarget({key,reader,marker,check}:SelectedTarget) {
  const logId=await reader.currentLog(key)
  const {history,file,confirm}=await openRegistration(marker,check)
  const match=marker.reconcile({key,logId},file)
  const result=await history.inspect(file,check)
  const facts={rowOutcome:result.rowOutcome,records:result.records,visibility:result.visibility,
    proofs:Object.freeze([Object.freeze({receipt:(match.target??match.batch).evidence})])}
  const targets=match.targetScope==='exact' ? await reader.locate(result,key) : Object.freeze([])
  await confirm()
  if (await reader.currentLog(key)!==logId) throw Error('原目标行在核对中变化')
  history.assertCurrent()
  if (match.targetScope==='file-only') {
    const reason=match.reason==='no-log'?'指定行没有日志引用':'指定行已关联另一批次'
    return Object.freeze({...facts,...match,targets:Object.freeze([]),
      message:`${reason}，仅核到原文件登记，未确认原目标。\n${result.text}。逐行结果待核，禁止重发。`} as const)
  }
  const target=targets[0]
  if (targets.length!==1 || target?.key!==key) throw Error('未核到指定的原目标行')
  return Object.freeze({...facts,...match,targets,
    message:`目标 ${target.model} / ${key} 已核。\n${result.text}。逐行结果待核，禁止重发。`} as const)
}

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
      registered:()=>registered(batch.locate('submitted'),check),
      uploadName:batch.uploadName,pendingEvidence:batch.pendingEvidence,check,
      async before(){check();await reader?.verify();check()},
      async read(mode:Parameters<typeof batch.locate>[0] | SourceReview, fixedPage?:number) {
        check()
        const keys=mode!=='submitted' && 'sourceKeys' in mode ? mode.sourceKeys : null
        if (keys && (!reader || targetView?.targetKey!==null)) throw Error('原件分页必须指定独立目标视图')
        if (targetView && targetView.targetKey!==null) {
          if (!reader || mode==='submitted') throw Error('指定目标键只用于独立复核')
          const marker=batch.reviewTarget({evidence:mode.evidence,targetKey:targetView.targetKey})
          return inspectTarget({key:targetView.targetKey,reader,marker,check})
        }
        const marker=batch.locate(mode)
        const {history,match,file,confirm}=await openRegistration(marker,check)
        const result=await history.inspect(file,check,reader && targetView && !keys ?
          log=>reader.page(log,fixedPage===undefined?targetView.choosePage:()=>Promise.resolve(fixedPage)) : undefined)
        const targetScope=keys?'source-page':targetView?'page':'none'
        const targets=result.page?.targets??(reader && keys ? await reader.locate(result,keys) : Object.freeze([]))
        await confirm()
        return Object.freeze({target:null,batch:match,targets,targetScope,targetPage:result.page?.targetPage??null,rowOutcome:result.rowOutcome,records:result.records,visibility:result.visibility,
          proofs:Object.freeze([Object.freeze({receipt:match.evidence})]),
          message:`已核原上传标记和文件登记。\n${result.text}。${result.page?`${describeImportTargets(result.page)}。`:''}逐行结果待核，禁止重发。`} as const)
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
    registered:()=>registered(target.locate('submitted'),check),
    uploadName:target.uploadName,
    pendingEvidence:target.pendingEvidence,
    check,
    async before() {
      if (await currentLog()!==previousLogId) throw Error('原目标已被其他导入更新，请刷新后重新确认')
      check()
    },
    async read(mode:Parameters<typeof target.locate>[0]) {
      check()
      return inspectTarget({key,reader,marker:target.locate(mode),check})
    },
  }
}
