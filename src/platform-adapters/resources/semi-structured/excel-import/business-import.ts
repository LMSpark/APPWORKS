/**
 * @module app:resources/semi-structured/excel-import/business-import
 * 职责：从业务页的一次明确选行进入已保存方案，选择工作簿后核对和提交。
 * 边界：使用原目录和配置场景，不载入设计器 UI，不猜日志键。
 * AI用途：两次读取用同一工作簿、原业务参数和外部值，确认后重查本人许可。
 */
import {NativePageRuntimeSession} from '@spark-appworks/spark-app'
import {type ExcelImportReply,type ExcelSourcePosition,excelSourceQueryKeys,reconcileExcelSourcePage,verifyExcelImportRecords} from '@spark-appworks/spark-batch'
import type {PageRuntime} from '@spark-appworks/spark-project-model'
import type {BusinessFileCall} from '../../shared/business-file-host'
import {LowcodeExcelImport} from './resource'
import {reviewExcelInput} from './input-review'
import {submitExcelImport} from './import-command'
import {captureImportSubmission,type ExcelTargetBinding} from './catalog/submission'

/** 原业务行可以是参数来源，也可以是明确配置日志引用的导入目标。 */
type BusinessImportSource = Readonly<{
  /** 只由已发布动作选择，复核必须重现同一模式。 */
  mode:'scheme'|'snapshot'
  /** 目标模式已由本次静态发布声明唯一确定。 */
  binding:ExcelTargetBinding
}> & Readonly<{
  /** 正式提交只发起一次。 */
  kind:'import'
}|{
  /** 复核只读，不能重新提交。 */
  kind:'verify'
  /** 仅对明确指定的已保存节点重解析原文件。 */
  sourceNodeId:string|null
}|{
  /** 按本人输入的原件页码，限独立目标复查。 */
  kind:'source-page'
  /** 发布动作固定的明细节点。 */
  sourceNodeId:string
  /** 本次交互输入的一基页码。 */
  page:number
  /** 分页不能把原参数行当作目标行。 */
  binding:{logField:null;targetView:NonNullable<ExcelTargetBinding['targetView']>}
}>

/** 在业务调用拥有的临时配置实例中核对当前保存的方案。 */
export async function importBusinessWorkbook(call:BusinessFileCall, source:BusinessImportSource) {
  const {projectId, options, read, ui, check, verify, claim} = call
  const schemeId = options('schemeId')
  const original=source.kind!=='import'?{evidence:read('evidenceField')}:undefined
  const runtime=source.mode==='snapshot'?{kind:'snapshot'} as const:{params:read('paramsField'), values:read('valuesField')}
  const order = {schemeId,...runtime,assertCurrent:check,claim}
  await verify()
  const selected = await ui.browseFiles({title:source.kind!=='import'?'选择原工作簿核对批次，仅读取':'选择本次业务导入工作簿',accept:'.xls,.xlsx',multiple:false})
  check()
  if (!selected.length) throw Error('已取消选件，未导入')
  const file = selected[0]?.file
  if (!file || selected.length !== 1) throw Error('请只选择一个工作簿')
  const catalogId = LowcodeExcelImport.navigationScenarioId, designId = LowcodeExcelImport.designScenarioId
  const session = new NativePageRuntimeSession()
  const page: PageRuntime = session.acquire({
    targetId:schemeId,
    pageId:'excel-import-editor-page', scenarioIds:[catalogId,designId],
    scenarioInputs:{[catalogId]:{importConfigId:schemeId},[designId]:{importConfigId:schemeId}},
    loadScenario:async id=>{
      check()
      LowcodeExcelImport.designProject(projectId)
      if (id === catalogId) return LowcodeExcelImport.loadCatalog(id,projectId)
      if (id === designId) return LowcodeExcelImport.loadEditor(id,()=>page)
      throw Error('非本次业务导入配置场景')
    },
  })
  try {
    await page.load()
    check()
    const catalog = page.getDataSet(catalogId), design = page.getDataSet(designId)
    if (!catalog || !design) throw Error('未装配原导入方案')
    const input = {catalog,design,schemeId,file,check,runtime}
    const first = await reviewExcelInput({...input,original:undefined})
    check()
    const submission=captureImportSubmission({
      baseline:first.baseline,...source.binding,view:call.business,key:call.rowId,workbook:file.name,assertCurrent:check,inputDigest:await first.baseline.digest(),
    })
    check()
    const verifyGrid=async()=>{
      await verify()
      submission.check()
    }
    if (source.kind==='source-page') {
      if (!original || !submission.sourceTable) throw Error('缺少原批次凭据或目标视图')
      const {sourceNodeId:nodeId,page:ordinal}=source
      const table=await submission.sourceTable()
      const {model,db,table:physical,primaryField}=table
      const proof={...original,sourceKeys:[]}
      const start=await submission.read(proof)
      const detail=start.records.find(item=>item.db===db && item.table===physical)
      if (start.targetScope!=='source-page' || start.batch.status!=='success' ||
        detail?.logId!==start.batch.logId) throw Error('未核到原批次与分表登记')
      const origin={model,db,table:physical,logId:detail.logId,detailKey:detail.key}
      if (!await ui.showConfirm(`将上传原工作簿，只读解析第 ${ordinal} 页明细，每页最多 20 条。如网格截断将用同一文件再读取一次完整工作表。仅核本人可见的同批目标，不执行导入。是否继续？`,'核对原件明细')) {
        throw Error('已取消原表定位，未上传')
      }
      await verify()
      submission.check()
      const parsed=await reviewExcelInput({...input,original:first.baseline,preview:{
        kind:'source-page',verifyGrid,origin:{projectId,nodeId,primaryField,target:table,page:ordinal},
      }})
      const sourcePage=parsed.preview?.sourcePage
      if (parsed.changes.length || sourcePage?.page!==ordinal) throw Error('原方案或工作簿已变化，未确认原件明细')
      const selection={...original,sourceKeys:excelSourceQueryKeys(sourcePage)}
      const reread=async()=>{
        await verify()
        const result=await submission.read(selection)
        verifyExcelImportRecords(start.records,result.records)
        if (result.targetScope!=='source-page' || result.batch.status!=='success' || result.batch.logId!==origin.logId ||
          result.targets.length>detail.written) throw Error('原批次或分表在查证中发生变化')
        const report=reconcileExcelSourcePage({page:sourcePage,origin,targets:result.targets})
        return {result,report}
      }
      const before=await reread()
      const review=await reviewExcelInput({...input,original:first.baseline})
      if (review.changes.length) throw Error('复核中导入输入已变化')
      const {result,report}=await reread()
      const checked=await submission.sourceTable()
      await verify()
      submission.check()
      if (checked.primaryField!==primaryField || report.sources.some((item,index)=>item.key!==before.report.sources[index]?.key)) {
        throw Error('本次可见的原件对应关系已变化，请按原批重新复查')
      }
      const sources=Object.freeze(report.sources.map(item=>Object.freeze({...item,nodeId})))
      const location=`原件第 ${ordinal} 页共 ${sources.length} 条，${result.targets.length} 条与同批可见目标同键。其余待核，不能据此重发。`
      return Object.freeze({...result,...report,sources,receipt:'reviewed',replayAllowed:false,
        message:`${location}${result.message}`} as const)
    }
    if (source.kind==='verify') {
      if (!original) throw Error('复核缺少目标行或原提交凭据')
      const result=await submission.read(original)
      const nodeId=source.sourceNodeId
      const locate=async()=>{
        // 原行和另行指定的目标换批时都只核原文件。批量包已排除仍关联作废批次的目标。
        if (nodeId===null || result.targetScope==='file-only') return null
        const target=result.targets[0]
        if (result.targetScope!=='exact'||result.targets.length!==1||!target||!submission.sourceTable)
          throw Error('未核到原批唯一目标行')
        if (!await ui.showConfirm('将上传所选原工作簿，只读解析并按原目标键定位工作表行。网格截断时将用同一文件再读取一次完整工作表，不执行导入。是否继续？','定位原工作表行')) {
          throw Error('已取消原表定位，未上传')
        }
        await verify()
        submission.check()
        const {primaryField}=await submission.sourceTable()
        const origin={projectId,nodeId,primaryField,target}
        const located=await reviewExcelInput({...input,original:first.baseline,preview:{kind:'source',origin,verifyGrid}})
        const position=located.preview?.source
        if (located.changes.length||!position) throw Error('原方案或工作簿已变化，未确认来源行')
        return Object.freeze({...target,nodeId,...position})
      }
      const row=await locate()
      const review=await reviewExcelInput({...input,original:first.baseline})
      if (review.changes.length) throw Error('复核中导入输入已变化')
      await verify()
      // 有无原件定位都要复核同一批次。沿用选定页，禁止再次询问或把精确目标降为仅核文件。
      const initialPage='targetPage' in result ? result.targetPage : null
      const latest=await submission.read(original,initialPage?.page)
      const currentPage='targetPage' in latest ? latest.targetPage : null
      const firstLog=result.batch??result.target, lastLog=latest.batch??latest.target
      verifyExcelImportRecords(result.records,latest.records)
      if (latest.targetScope!==result.targetScope || firstLog.logId!==lastLog.logId || firstLog.status!==lastLog.status ||
        (result.targetScope==='file-only' && latest.targetScope==='file-only' && result.reason!==latest.reason) ||
        initialPage?.page!==currentPage?.page || initialPage?.visibleTotal!==currentPage?.visibleTotal ||
        result.targets.length!==latest.targets.length || result.targets.some((item,index)=>{
          const current=latest.targets[index]
          return current?.key!==item.key || current.logId!==item.logId || current.detailKey!==item.detailKey ||
            current.model!==item.model || current.db!==item.db || current.table!==item.table
        })) throw Error('原目标或批次在复核中变化')
      await verify()
      submission.check()
      const location=row?`原件同键位于工作表 ${row.sheetNumber} 第 ${row.worksheetRow} 行（明细 ${row.sourceRow}），不推断逐行写入。`:''
      return Object.freeze({...latest,receipt:'reviewed',replayAllowed:false,sources:Object.freeze(row?[row]:[]),
        message:`原批输入与本次复核一致，未执行导入。${location}${latest.message}`} as const)
    }
    const execution=source.mode==='snapshot'?'按本次核定的工作表配置执行，不传外部参数。':'按已保存方案和业务参数执行。'
    const notice=`${execution}为复核本次导入，上传名将使用 ${submission.uploadName}。本地文件不变。`
    if (!await ui.showConfirm(`业务行 ${call.rowId}，方案 ${schemeId}，工作簿 ${file.name}，共 ${first.nodes} 个节点。${notice}确认正式导入？`,'正式导入')) {
      throw Error('已取消，未导入')
    }
    check()
    const second = await reviewExcelInput({...input,original:first.baseline,submit:true})
    if (!second.prepared) throw Error('未能复核原方案和工作簿')
    await submission.before()
    await verify()
    const uploadName=submission.uploadName
    const attempt={dispatched:false}
    const submitOrder={...order,claim(){order.claim();attempt.dispatched=true}}
    let reply:ExcelImportReply|undefined
    try {
      reply=await submitExcelImport(submitOrder,second.prepared,{scenarioId:designId,uploadName,check:submission.check})
    } catch (error) {
      if (!attempt.dispatched) throw error
    }
    check()
    const message=reply?.message??'原提交回包待核'
    const status=reply??{receipt:'unknown',failure:null} as const
    const proofs=Object.freeze([Object.freeze({receipt:submission.pendingEvidence})])
    const pending=Object.freeze({...status,target:null,batch:null,proofs,replayAllowed:false,reportedSource:null,
      targets:Object.freeze([]),records:Object.freeze([]),visibility:'unverified',targetScope:'pending',rowOutcome:'unknown',
      message:`${message}，批次未定位，逐行结果待核，禁止重发`} as const)
    if(reply?.receipt==='failed'){
      await verifyGrid()
      const registered=await submission.registered()
      await verifyGrid()
      if(registered)return Object.freeze({...pending,message:`${message}，与原批登记冲突，请独立复核，禁止重发`})
      if(reply.failure.kind!=='rule')return pending
      const {inputRow}=reply.failure
      let reportedSource:ExcelSourcePosition|null=null
      try {
        const confirmed=await ui.showConfirm(`${message}。是否上传同一工作簿，只读复核原表行？网格截断时会补读同一工作表，不再导入。`,'复核转换输入')
        await verifyGrid()
        if(!confirmed)return pending
        const baseline=first.baseline
        const parsed=await reviewExcelInput({...input,original:baseline,preview:{kind:'failure',projectId,inputRow,verifyGrid}})
        const position=parsed.preview?.source
        if(!parsed.changes.length && position?.sourceRow===inputRow){
          const latest=await reviewExcelInput({...input,original:baseline})
          if(!latest.changes.length)reportedSource=position
        }
      } catch {
        // 原件不可读或定位不唯一不改变服务结论。切域与撤权在交付前独立复核。
        reportedSource=null
      }
      await verifyGrid()
      const hint=reportedSource?`原件复核对应工作表 ${reportedSource.sheetNumber} 第 ${reportedSource.worksheetRow} 行，仅供排查`:'未确认原表位置'
      return Object.freeze({...pending,reportedSource,message:`${message}。${hint}，逐行结果待核，禁止重发`})
    }
    try {
      await verify()
      const result=await submission.read('submitted')
      await verify()
      submission.check()
      return Object.freeze({...result,...status,reportedSource:null,replayAllowed:false,message:`${message}。${result.message}`} as const)
    } catch {
      check()
      return pending
    }
  } finally {session.dispose()}
}
