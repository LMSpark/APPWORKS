/**
 * @module app:resources/semi-structured/excel-import/import-command
 * 职责：按已保存方案交付原工作簿及两项运行输入，绑定原业务方确认。
 * 边界：按端点核受理或明确失败，不推算批次键或行结果。
 * AI用途：只在正式动作许可和同次输入复核通过后提交一次。
 */
import {isRecord} from '@spark-appworks/spark-utils'
import {excelImportFailure,type ExcelImportInput,type ExcelImportReply,type ExcelImportRuntime} from '@spark-appworks/spark-batch'
import {lowcodeHttp} from '../../../lowcode-http'
import {isSuccessfulBusinessResponse,submitBusinessOperation} from '../../shared/file-operation'

/** 上游原业务操作提供的单次授权，不能通过目录路由触发。 */
export type ExcelImportOrder = ExcelImportRuntime & Readonly<{
  /** 经原业务页选择的已保存方案。 */
  schemeId:string
  /** 重核原业务查询、目标和导入许可。 */
  assertCurrent():void
  /** 仅在传输将开始时登记原次派发。 */
  claim():void
}>

/** 原命令的执行场景与输入核验。 */
type ExcelImportSource = Readonly<{
  /** 方案所在场景。 */
  scenarioId:string
  /** 明确绑定目标行时采用经用户确认的标记名，其余入口保持原名。 */
  uploadName:string
  /** 当前页面持有的输入基准。 */
  check():void
}>

/** 只接收两种正式信封，矛盾字段和未知状态交由派发边界处理。 */
function importReply(body:unknown,mode:'scheme'|'snapshot'):ExcelImportReply {
  if(isRecord(body) && (body['Result']===undefined||body['Result']===null)){
    const message=body['Message']
    if(isSuccessfulBusinessResponse(body) && message==='导入成功'){
      return Object.freeze({receipt:'accepted',failure:null,message:'服务已返回导入成功'} as const)
    }
    if(body['Code']===500 && body['Type']==='error' && typeof message==='string' && message.trim() && message.trim()!=='导入成功'){
      return excelImportFailure(mode,message)
    }
  }
  throw Error('导入回包未确认')
}

/** 命令 owner 确认同次回执后才释放脱敏结果。 */
export async function submitExcelImport(order:ExcelImportOrder, prepared:Awaited<ReturnType<ExcelImportInput['prepareImport']>>, source:ExcelImportSource):Promise<ExcelImportReply> {
  const attempt:{reply?:ExcelImportReply}={}
  const receipt=await submitBusinessOperation({
    order,resourceId:'excel:import',scenarioId:source.scenarioId,target:prepared.encodingId,
    check:()=>{
      order.assertCurrent()
      source.check()
      if (order.kind !== prepared.kind || order.schemeId !== prepared.encodingId ||
          (prepared.kind!=='snapshot' && (order.params !== prepared.params || order.values !== prepared.values))) {
        throw Error('原方案或运行参数已变化')
      }
    },
    send:async(headers,onTransportAttempt)=>{
      const data = new FormData()
      data.append('upCtrl_Input',prepared.file,source.uploadName)
      const options={data,headers,retry:0,cache:false,meta:{rawEnvelope:true},onTransportAttempt} as const
      let body:unknown
      if (prepared.kind==='snapshot') {
        data.append('sheetConfigs',prepared.sheetConfigs)
        body=await lowcodeHttp.request<unknown>({...options,url:'/api/File/importExcelData',method:'POST'})
      } else {
        data.append('encodingId',prepared.encodingId)
        data.append('params',prepared.params)
        data.append('values',prepared.values)
        body=await lowcodeHttp.request<unknown>({...options,url:'/api/File/importExcel',method:'POST'})
      }
      attempt.reply=importReply(body,prepared.kind==='snapshot'?'snapshot':'scheme')
      return attempt.reply.receipt
    },
  })
  if(receipt!==attempt.reply?.receipt)throw Error('未核到原导入回执，禁止重发')
  return attempt.reply
}
