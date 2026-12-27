/**
 * @module app:resources/semi-structured/excel-import/import-command
 * 职责：按已保存方案交付原工作簿及两项运行输入，绑定原业务方确认。
 * 边界：服务只返回成功文字，不推算批次键或行结果。
 * AI用途：只在正式动作许可和同次输入复核通过后提交一次。
 */
import type {ExcelImportInput, ExcelImportRuntime} from '@spark-appworks/spark-batch'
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

/** 只认本端点明确的成功文案，不以 HTTP 成功代替正式批次。 */
export async function submitExcelImport(order:ExcelImportOrder, prepared:Awaited<ReturnType<ExcelImportInput['prepareImport']>>, source:ExcelImportSource) {
  return submitBusinessOperation({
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
      if (!isSuccessfulBusinessResponse(body) || body['Message'] !== '导入成功' || (body['Result'] !== undefined && body['Result'] !== null)) throw Error('未取得导入受理证明')
      return '服务已返回导入成功，批次未定位，逐行结果待核，请勿重复导入'
    },
  })
}
