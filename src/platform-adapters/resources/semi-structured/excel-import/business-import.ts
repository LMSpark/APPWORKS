/**
 * @module app:resources/semi-structured/excel-import/business-import
 * 职责：从业务页的一次明确选行进入已保存方案，选择工作簿后核对和提交。
 * 边界：使用原目录和配置场景，不载入设计器 UI，不猜日志键。
 * AI用途：两次读取用同一工作簿、原业务参数和外部值，确认后重查本人许可。
 */
import {NativePageRuntimeSession} from '@spark-appworks/spark-app'
import type {PageRuntime} from '@spark-appworks/spark-project-model'
import type {BusinessFileCall} from '../../shared/business-file-host'
import {LowcodeExcelImport} from './resource'
import {reviewExcelInput} from './input-review'
import {submitExcelImport} from './import-command'
import {captureImportSubmission,type ExcelTargetBinding} from './catalog/submission'

/** 原业务行可以是参数来源，也可以是明确配置日志引用的导入目标。 */
type BusinessImportSource = Readonly<{
  /** 复核只读，不能重新提交。 */
  kind:'import'|'verify'
  /** 只由已发布动作选择，复核必须重现同一模式。 */
  mode:'scheme'|'snapshot'
  /** 目标模式已由本次静态发布声明唯一确定。 */
  binding:ExcelTargetBinding
}>

/** 在业务调用拥有的临时配置实例中核对当前保存的方案。 */
export async function importBusinessWorkbook(call:BusinessFileCall, source:BusinessImportSource) {
  const {projectId, options, read, ui, check, verify, claim} = call
  const schemeId = options('schemeId')
  const original=source.kind==='verify'?{evidence:read('evidenceField')}:undefined
  const runtime=source.mode==='snapshot'?{kind:'snapshot'} as const:{params:read('paramsField'), values:read('valuesField')}
  const order = {schemeId,...runtime,assertCurrent:check,claim}
  await verify()
  const selected = await ui.browseFiles({title:source.kind==='verify'?'选择原工作簿核对批次，仅读取':'选择本次业务导入工作簿',accept:'.xls,.xlsx',multiple:false})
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
    if (source.kind==='verify') {
      if (!original) throw Error('复核缺少目标行或原提交凭据')
      const result=await submission.read(original)
      const review=await reviewExcelInput({...input,original:first.baseline})
      if (review.changes.length) throw Error('复核中导入输入已变化')
      await verify()
      submission.check()
      return Object.freeze({...result,receipt:'reviewed',replayAllowed:false,
        message:`原批输入与本次复核一致，未执行导入。${result.message}`} as const)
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
    let receipt:'accepted'|'unknown'='accepted'
    try {
      await submitExcelImport(submitOrder,second.prepared,{scenarioId:designId,uploadName,check:submission.check})
    } catch (error) {
      if (!attempt.dispatched) throw error
      receipt='unknown'
    }
    check()
    const message=receipt==='accepted'?'服务已返回导入成功':'原提交回包待核'
    const proofs=Object.freeze([Object.freeze({receipt:submission.pendingEvidence})])
    const pending=Object.freeze({receipt,target:null,batch:null,proofs,replayAllowed:false,
      targets:Object.freeze([]),records:Object.freeze([]),visibility:'unverified',targetScope:'pending',rowOutcome:'unknown',
      message:`${message}，批次未定位，逐行结果待核，禁止重发`} as const)
    try {
      await verify()
      const result=await submission.read('submitted')
      await verify()
      submission.check()
      return Object.freeze({...result,receipt,replayAllowed:false,message:`${message}。${result.message}`} as const)
    } catch {
      check()
      return pending
    }
  } finally {session.dispose()}
}
