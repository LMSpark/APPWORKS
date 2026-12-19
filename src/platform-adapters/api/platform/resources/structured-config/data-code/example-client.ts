/**
 * @module @/platform-adapters/api:platform/resources/structured-config/data-code/example-client
 * 职责：读取实服TestGetCodeString生成的示例；不分配正式编码，不保存设计。
 * 边界：仅供语义DataView资源适配调用，保留服务拒绝并拒绝失效执行域。
 * AI用途：核对编码样例的来源与节点参数，避免用样例充当已分配的正式编码。
 */
import type {HttpClientBase} from '@spark-appworks/spark-utils'
import type {DataSpaceRequestScope} from '@spark-appworks/spark-data'
import {requestDesignResult} from '../../shared/http-record-guards.js'

/** 编码示例中按序号和节点类型声明的规则片段。 */
export type CodeExampleNode=Readonly<{
  /** 编码节点的排列序号。 */
  NodeNo:number;
  /** 决定编码片段生成方式的节点类别。 */
  NodeType:number;
  /** 按节点类型解释的编码设计内容。 */
  CodeNodeDesignJson:string
}>
/** 目标业务表与参与生成示例的有序编码节点。 */
export type CodeExampleInput=Readonly<{
  /** 编码规则所关联的业务表标识。 */
  busTableId:string;
  /** 组成编码规则的节点定义集合。 */
  nodes:readonly CodeExampleNode[]
}>
/** 只读取规则产生的示例文本，不占用正式流水号。 */
export class CodeExampleClient {
  /** 接入示例生成所需的传输和当前执行域检查。 */
  constructor(private readonly http:HttpClientBase,
    private readonly options:Readonly<{scenarioId:string;readScope:()=>DataSpaceRequestScope}>){}
  /** @param input 当前可读编辑节点；调用方核业务身份及字段权限。 @returns 服务生成的示例字符串，不代表已保存。 */
  async read(input:CodeExampleInput):Promise<string>{
    const id=input.busTableId.trim(),scope=this.options.readScope(),token=scope.token,originalHeaders={...scope.headers}
    const scenario=this.options.scenarioId.trim()
    if(!id||!input.nodes.length||!scenario||!token.trim()||!originalHeaders['X-AppId']?.trim())throw new Error('编码示例缺少输入或执行身份')
    const value=await requestDesignResult(this.http,{url:`/api/Codeing/TestGetCodeString/${encodeURIComponent(id)}`,method:'POST',
      data:{codeNodesList:input.nodes},headers:{...originalHeaders,'X-FormKey':scenario}})
    const current=this.options.readScope()
    if(current.token!==token||JSON.stringify(current.headers)!==JSON.stringify(originalHeaders))throw new Error('SPARK_EXECUTION_SCOPE_STALE: 编码示例执行域已改变')
    if(typeof value!=='string'||!value.trim())throw new Error('编码示例结果必须是非空字符串')
    return value.trim()
  }
}
