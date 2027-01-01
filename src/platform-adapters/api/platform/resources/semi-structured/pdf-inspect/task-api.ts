/**
 * @module @/platform-adapters/api:platform/resources/semi-structured/pdf-inspect/task-api
 * 职责：PDF核验v2正式任务请求及回执身份校验。
 * 边界：存储适配使用；不上传、不自动重试、不生成requestId、不把恢复未命中解释为未提交。
 * AI用途：核验 PDF 检查任务的请求身份和回执是否对应同一次任务。
 */
import {isRecord,type HttpClientBase} from '@spark-appworks/spark-utils'
import {LowcodeClient} from '../../../../core/lowcode-client'
import type {DataSpaceRequestScope} from '@spark-appworks/spark-data'

/** 路径须来自已核验上传ACK，不由文件展示名称拼接。 */
export type PdfInspectionFileInput=Readonly<{
  /** 定位已上传的检查文件。 */
  fileId:string;
  /** 文件所在的应用资源类别。 */
  appType:string;
  /** 检查输入在所属资源内的文件路径。 */
  filePath:string
}>
/** 同一请求编号的输入固定，不在异常后换号重发。 */
export type PdfInspectionInitInput=Readonly<{
  /** 关联初始化请求与后续核验的标识。 */
  requestId:string;
  /** 指向本次检查使用的规则配置。 */
  configId:string;
  /** 本次文档检查涉及的文件集合。 */
  files:readonly PdfInspectionFileInput[]
}>
/** 初始化接口当前已核对的状态值；ACCEPTED、QUEUED来自既有实际消费者样例。 */
export type PdfInspectionInitStatus='ACCEPTED'|'PENDING'|'EXISTING'|'QUEUED'|'REJECTED'
/** 任务查询和历史接口的正式处理状态。 */
export type PdfInspectionTaskStatus='PENDING'|'RUNNING'|'COMPLETED'|'CANCELLED'|'FAILED'
/** 初始化回执和恢复回执在命令视图中的统一展示状态。 */
export type PdfInspectionRunStatus=PdfInspectionInitStatus|PdfInspectionTaskStatus
/** 规则执行状态，不把状态直接等同于文件结论。 */
export type PdfInspectionRuleStatus='PASS'|'FAIL'|'REVIEW'|'ERROR'
/** 文件执行状态。 */
export type PdfInspectionFileExecutionStatus='COMPLETED'|'FAILED'
/** 文件结论状态。 */
export type PdfInspectionFileConclusion='PASS'|'FAIL'|'REVIEW'|'ERROR'
/** 规则证据中的已登记位置字段；未知扩展字段不进入消费类型。 */
export type PdfInspectionRuleEvidence=Readonly<{
  page?:number;
  region?:Readonly<{origin?:string;unit?:string;offsetX?:number;offsetY?:number;x?:number;y?:number;width?:number;height?:number}>
}>
/** 单条规则结果，保留历史样例中的matched兼容字段并收窄正式状态。 */
export type PdfInspectionRuleResult=Readonly<{
  ruleId:string;
  type?:'TEXT_COMPARE'|'SEAL_PRESENT'|'DB_EXISTS';
  status?:PdfInspectionRuleStatus;
  matched?:boolean;
  reasonCode?:string;
  actualRaw?:string;
  actual?:string;
  expected?:string;
  sealCount?:number;
  evidence?:PdfInspectionRuleEvidence
}>
/** 文件结果的正式身份和执行信息，rules始终由适配器归一为数组。 */
export type PdfInspectionFileResult=Readonly<{
  fileId:string;
  executionStatus?:PdfInspectionFileExecutionStatus;
  conclusion?:PdfInspectionFileConclusion;
  rules:readonly PdfInspectionRuleResult[];
  fileName?:string;
  sourceFileId?:string;
  sourceFileName?:string;
  entryName?:string;
  reasonCode?:string
}>
/** 历史记录中的原始来源文件，不把展示名称当作任务身份。 */
export type PdfInspectionSourceFile=Readonly<{fileId:string;format:'PDF'|'ZIP';fileName?:string}>
/** 历史记录项；服务未返回可选快照字段时不由本地补造。 */
export type PdfInspectionHistoryItem=Readonly<{
  inspectJobId:string;
  requestId:string;
  configId:string;
  status:PdfInspectionTaskStatus;
  fileCount?:number;
  sourceFiles?:readonly PdfInspectionSourceFile[];
  createdAt?:string
}>
/** init无须回显请求与规则键，显式回显时须与原命令相符。 */
export type PdfInspectionInitReceipt=Readonly<{
  /** 用于重新读取检查结果的任务标识。 */
  inspectJobId:string;
  /** 保留服务报告的对象或任务状态。 */
  status:PdfInspectionInitStatus;
  /** 服务接受的文件数量。 */
  fileCount:number;
  /** 决定本次检查采用的输入及结果结构。 */
  protocolVersion:'2.0'
}>
/** 读取服务当前限制，不固化默认大小。 */
export type PdfInspectionLimits=Readonly<{
  /** 决定本次检查采用的输入及结果结构。 */
  protocolVersion:'2.0';
  /** 一次允许检查的文件数上限。 */
  maxFiles:number;
  /** 单个输入文件允许的最大字节数。 */
  maxFileBytes:number;
  /** 本批输入文件的合计字节上限。 */
  maxTotalFileBytes:number;
  /** 所有原始来源合计的字节限制。 */
  maxTotalSourceBytes:number;
  /** 限制压缩文件的字节大小。 */
  maxZipBytes:number;
  /** 限定压缩包内允许的条目数。 */
  maxZipEntries:number;
  /** 限制检查所能处理的页数。 */
  maxPages:number;
  /** 每页允许提取的字符数上限。 */
  maxTextCharsPerPage:number;
  /** 限定渲染页面的像素数量。 */
  maxRenderedPixels:number
}>
/** 服务已分页的历史；不能再在当前页上执行一次本地分页。 */
export type PdfInspectionHistory=Readonly<{
  /** 本次请求的历史记录页码。 */
  page:number;
  /** 每页最多返回的历史条数。 */
  pageSize:number;
  /** 服务报告的历史记录总数。 */
  total:number;
  /** 当前页实际返回的检查记录。 */
  items:readonly PdfInspectionHistoryItem[]
}>
/** 完整文件/规则证据保留服务原JSON字段，不把状态等同结论。 */
export type PdfInspectionJob=Readonly<{
  /** 用于重新读取检查结果的任务标识。 */
  inspectJobId:string;
  /** 关联初始化请求与后续核验的标识。 */
  requestId:string;
  /** 指向本次检查使用的规则配置。 */
  configId?:string;
  /** 保留服务报告的对象或任务状态。 */
  status:PdfInspectionTaskStatus;
  /** 决定本次检查采用的输入及结果结构。 */
  protocolVersion:'2.0';
  /** 服务报告的处理进度。 */
  progress:Readonly<{total:number;finished:number;unit:'FILE'}>;
  /** 本次文档检查涉及的文件集合。 */
  files:readonly PdfInspectionFileResult[]
}>
function id(value:unknown):string{if(typeof value!=='string'||!/^[-A-Za-z0-9_]{1,128}$/u.test(value))throw Error('PDF_INSPECTION_ID: 缺少有效任务身份');return value}
function count(value:unknown):number{if(typeof value!=='number'||!Number.isSafeInteger(value)||value<0)throw Error('PDF_INSPECTION_RECEIPT: 数量无效');return value}
function text(value:unknown):string{if(typeof value!=='string'||!value.trim())throw Error('PDF_INSPECTION_RECEIPT: 文本缺失');return value}
function initStatus(value:unknown):PdfInspectionInitStatus{
 if(value==='ACCEPTED'||value==='PENDING'||value==='EXISTING'||value==='QUEUED'||value==='REJECTED')return value
 throw Error('PDF_INSPECTION_RECEIPT: 初始化状态不在正式值域')
}
function taskStatus(value:unknown):PdfInspectionTaskStatus{
 if(value==='PENDING'||value==='RUNNING'||value==='COMPLETED'||value==='CANCELLED'||value==='FAILED')return value
 throw Error('PDF_INSPECTION_RECEIPT: 任务状态不在正式值域')
}
function ruleStatus(value:unknown):PdfInspectionRuleStatus{
 if(value==='PASS'||value==='FAIL'||value==='REVIEW'||value==='ERROR')return value
 throw Error('PDF_INSPECTION_RECEIPT: 规则状态不在正式值域')
}
function fileExecutionStatus(value:unknown):PdfInspectionFileExecutionStatus{
 if(value==='COMPLETED'||value==='FAILED')return value
 throw Error('PDF_INSPECTION_RECEIPT: 文件执行状态不在正式值域')
}
function fileConclusion(value:unknown):PdfInspectionFileConclusion{
 if(value==='PASS'||value==='FAIL'||value==='REVIEW'||value==='ERROR')return value
 throw Error('PDF_INSPECTION_RECEIPT: 文件结论不在正式值域')
}
function ruleType(value:unknown):PdfInspectionRuleResult['type']{
 if(value==='TEXT_COMPARE'||value==='SEAL_PRESENT'||value==='DB_EXISTS')return value
 throw Error('PDF_INSPECTION_RECEIPT: 规则类型不在正式值域')
}
function optionalText(record:Readonly<Record<string,unknown>>,key:string):string|undefined{
 const value=record[key]
 return value===undefined||value===null?undefined:text(value)
}
function optionalCount(record:Readonly<Record<string,unknown>>,key:string):number|undefined{
 const value=record[key]
 return value===undefined||value===null?undefined:count(value)
}
function optionalBoolean(record:Readonly<Record<string,unknown>>,key:string):boolean|undefined{
 const value=record[key]
 if(value===undefined||value===null)return undefined
 if(typeof value!=='boolean')throw Error('PDF_INSPECTION_RECEIPT: 布尔字段无效')
 return value
}
function evidence(value:unknown):PdfInspectionRuleEvidence{
 if(!isRecord(value))throw Error('PDF_INSPECTION_RECEIPT: 规则证据结构无效')
 const region=value['region']
 const parsedRegion=isRecord(region)?{
  ...(region['origin']===undefined?{}:{origin:text(region['origin'])}),
  ...(region['unit']===undefined?{}:{unit:text(region['unit'])}),
  ...(region['offsetX']===undefined?{}:{offsetX:count(region['offsetX'])}),
  ...(region['offsetY']===undefined?{}:{offsetY:count(region['offsetY'])}),
  ...(region['x']===undefined?{}:{x:count(region['x'])}),
  ...(region['y']===undefined?{}:{y:count(region['y'])}),
  ...(region['width']===undefined?{}:{width:count(region['width'])}),
  ...(region['height']===undefined?{}:{height:count(region['height'])}),
 }:undefined
 if(region!==undefined&&region!==null&&!isRecord(region))throw Error('PDF_INSPECTION_RECEIPT: 规则区域结构无效')
 return{...(value['page']===undefined?{}:{page:count(value['page'])}),...(parsedRegion===undefined?{}:{region:parsedRegion})}
}
function rule(value:unknown):PdfInspectionRuleResult{
 if(!isRecord(value))throw Error('PDF_INSPECTION_RECEIPT: 规则结果结构无效')
 const status=value['status']===undefined||value['status']===null?undefined:ruleStatus(value['status'])
 const matched=optionalBoolean(value,'matched')
 if(status===undefined&&matched===undefined)throw Error('PDF_INSPECTION_RECEIPT: 规则结果缺少状态')
 const type=value['type']===undefined||value['type']===null?undefined:ruleType(value['type'])
 const evidenceValue=value['evidence']===undefined||value['evidence']===null?undefined:evidence(value['evidence'])
 const reasonCode=optionalText(value,'reasonCode'),actualRaw=optionalText(value,'actualRaw'),actual=optionalText(value,'actual'),expected=optionalText(value,'expected'),sealCount=optionalCount(value,'sealCount')
 return{ruleId:id(value['ruleId']),...(type===undefined?{}:{type}),...(status===undefined?{}:{status}),...(matched===undefined?{}:{matched}),
  ...(reasonCode===undefined?{}:{reasonCode}),...(actualRaw===undefined?{}:{actualRaw}),...(actual===undefined?{}:{actual}),
  ...(expected===undefined?{}:{expected}),...(sealCount===undefined?{}:{sealCount}),
  ...(evidenceValue===undefined?{}:{evidence:evidenceValue})}
}
function file(value:unknown):PdfInspectionFileResult{
 if(!isRecord(value))throw Error('PDF_INSPECTION_RECEIPT: 文件结果结构无效')
 const executionStatus=value['executionStatus']===undefined||value['executionStatus']===null?undefined:fileExecutionStatus(value['executionStatus'])
 const conclusion=value['conclusion']===undefined||value['conclusion']===null?undefined:fileConclusion(value['conclusion'])
 const rawRules=value['rules']
 if(rawRules!==undefined&&rawRules!==null&&!Array.isArray(rawRules))throw Error('PDF_INSPECTION_RECEIPT: 文件规则明细无效')
 const rules=rawRules===undefined||rawRules===null?[]:rawRules.map(rule)
 const fileName=optionalText(value,'fileName'),sourceFileId=optionalText(value,'sourceFileId'),sourceFileName=optionalText(value,'sourceFileName'),entryName=optionalText(value,'entryName'),reasonCode=optionalText(value,'reasonCode')
 return{fileId:id(value['fileId']),rules,...(executionStatus===undefined?{}:{executionStatus}),...(conclusion===undefined?{}:{conclusion}),
  ...(fileName===undefined?{}:{fileName}),...(sourceFileId===undefined?{}:{sourceFileId}),...(sourceFileName===undefined?{}:{sourceFileName}),
  ...(entryName===undefined?{}:{entryName}),...(reasonCode===undefined?{}:{reasonCode})}
}
function sourceFormat(value:unknown):'PDF'|'ZIP'{
 if(value==='PDF'||value==='ZIP')return value
 throw Error('PDF_INSPECTION_RECEIPT: 来源格式不在正式值域')
}
function sourceFile(value:unknown):PdfInspectionSourceFile{
 if(!isRecord(value))throw Error('PDF_INSPECTION_PAGE: 来源文件结构无效')
 const fileName=optionalText(value,'fileName')
 return{fileId:id(value['fileId']),format:sourceFormat(value['format']),...(fileName===undefined?{}:{fileName})}
}
function historyItem(value:unknown):PdfInspectionHistoryItem{
 if(!isRecord(value))throw Error('PDF_INSPECTION_PAGE: 历史记录结构无效')
 const fileCount=optionalCount(value,'fileCount'),createdAt=optionalText(value,'createdAt'),rawSources=value['sourceFiles']
 if(rawSources!==undefined&&rawSources!==null&&!Array.isArray(rawSources))throw Error('PDF_INSPECTION_PAGE: 来源文件列表无效')
 const sourceFiles=rawSources===undefined||rawSources===null?undefined:rawSources.map(sourceFile)
 return{inspectJobId:id(value['inspectJobId']),requestId:id(value['requestId']),configId:id(value['configId']),status:taskStatus(value['status']),
  ...(fileCount===undefined?{}:{fileCount}),...(sourceFiles===undefined?{}:{sourceFiles}),...(createdAt===undefined?{}:{createdAt})}
}
function version(value:unknown):Record<string,unknown>{if(!isRecord(value)||value['protocolVersion']!=='2.0')throw Error('PDF_INSPECTION_PROTOCOL: 回执版本不匹配');return value}
function job(value:unknown,expected:Readonly<{requestId?:string;inspectJobId?:string}>):PdfInspectionJob{
 const result=version(value),requestId=id(result['requestId']),inspectJobId=id(result['inspectJobId'])
 if(expected.requestId!==undefined&&expected.requestId!==requestId||expected.inspectJobId!==undefined&&expected.inspectJobId!==inspectJobId)throw Error('PDF_INSPECTION_ID: 原任务回执不匹配')
 const progress=result['progress'],files=result['files']
 if(!isRecord(progress)||!Array.isArray(files))throw Error('PDF_INSPECTION_RECEIPT: 结果结构无效')
 if(progress['unit']!==undefined&&progress['unit']!=='FILE')throw Error('PDF_INSPECTION_RECEIPT: 进度单位不匹配')
 const total=count(progress['total']),finished=count(progress['finished']),status=taskStatus(result['status'])
 let parsedFiles:PdfInspectionFileResult[]
 try{parsedFiles=files.map(file)}catch{throw Error('PDF_INSPECTION_RECEIPT: 文件明细结构无效')}
 if(finished>total||parsedFiles.length!==finished||status==='COMPLETED'&&(!total||finished!==total))throw Error('PDF_INSPECTION_RECEIPT: 文件明细与任务进度不一致')
 if(new Set(parsedFiles.map(item=>item.fileId)).size!==parsedFiles.length)throw Error('PDF_INSPECTION_RECEIPT: 文件明细身份重复')
 return{protocolVersion:'2.0',requestId,inspectJobId,...(Object.hasOwn(result,'configId')?{configId:id(result['configId'])}:{}),status,progress:{total,finished,unit:'FILE'},files:structuredClone(parsedFiles)}
}

/** 一个适配实例绑定原执行域；刷新认证或切应用后须由宿主重新装配。 */
export class PdfInspectionApi{
 private readonly client:LowcodeClient
 private readonly scope:DataSpaceRequestScope
 /** 装配任务传输和当前请求的检查能力。 */
 constructor(private readonly input:Readonly<{http:HttpClientBase;readScope:()=>DataSpaceRequestScope}>){
  this.client=new LowcodeClient(input.http);this.scope=structuredClone(input.readScope())
  if(!this.scope.token.trim()||!Object.entries(this.scope.headers).some(([k,v])=>k.toLowerCase()==='x-appid'&&typeof v==='string'&&v.trim().length>0))throw Error('PDF_INSPECTION_SCOPE: 缺少执行应用')
 }
 /** 原配置与ACK前置证明由命令资源完成；本层只执行一次固定请求。 */
 async init(input:PdfInspectionInitInput,onAttempt?:(started:boolean)=>void):Promise<PdfInspectionInitReceipt>{
  id(input.requestId);id(input.configId)
  if(!input.files.length||new Set(input.files.map(f=>id(f.fileId))).size!==input.files.length)throw Error('PDF_INSPECTION_INPUT: 文件为空或身份重复')
  for(const source of input.files){text(source.appType);text(source.filePath)}
  const original=structuredClone(input)
  const result=version(await this.request('init',original,onAttempt))
  if((Object.hasOwn(result,'requestId')&&result['requestId']!==original.requestId)||
    (Object.hasOwn(result,'configId')&&result['configId']!==original.configId))throw Error('PDF_INSPECTION_ID: 初始化回执与原请求或规则不符')
  return{protocolVersion:'2.0',inspectJobId:id(result['inspectJobId']),status:initStatus(result['status']),fileCount:count(result['fileCount'])}
 }
 /** 恢复只查原请求；任何错误仍交原命令核验，绝不调用init。 */
 async recover(requestId:string):Promise<PdfInspectionJob>{return job(await this.request('recover',{requestId:id(requestId)}),{requestId})}
 /** 按已接纳任务刷新，不能替换成同页面其他任务。 */
 async result(inspectJobId:string):Promise<PdfInspectionJob>{return job(await this.request('result',{inspectJobId:id(inspectJobId)}),{inspectJobId})}
 /** 只读获取协议及限制；不会创建任务或读取文件。 */
 async limits():Promise<PdfInspectionLimits>{
  this.assertCurrent();const raw=version(await this.client.requestResult({path:'/api/File/inspect/limits',method:'GET',headers:this.scope.headers,onTransportAttempt:started=>{if(started)this.assertCurrent()}}));this.assertCurrent()
  const positive=(name:string)=>{const value=count(raw[name]);if(!value)throw Error('PDF_INSPECTION_LIMITS: 限制必须为正数');return value}
  return{protocolVersion:'2.0',maxFiles:positive('maxFiles'),maxFileBytes:positive('maxFileBytes'),maxTotalFileBytes:positive('maxTotalFileBytes'),maxTotalSourceBytes:positive('maxTotalSourceBytes'),maxZipBytes:positive('maxZipBytes'),maxZipEntries:positive('maxZipEntries'),maxPages:positive('maxPages'),maxTextCharsPerPage:positive('maxTextCharsPerPage'),maxRenderedPixels:positive('maxRenderedPixels')}
 }
 /** 请求原服务页，保留正式total及来源信息，不伪造协议版本。 */
 async history(input:Readonly<{page:number;pageSize:number}>):Promise<PdfInspectionHistory>{
  if(!Number.isSafeInteger(input.page)||input.page<1||input.page>100000||!Number.isSafeInteger(input.pageSize)||input.pageSize<1||input.pageSize>50)throw Error('PDF_INSPECTION_PAGE: 页码或大小无效')
  const raw=await this.request('history',{page:input.page,pageSize:input.pageSize})
  if(!isRecord(raw)||raw['page']!==input.page||raw['pageSize']!==input.pageSize||!Array.isArray(raw['items']))throw Error('PDF_INSPECTION_PAGE: 回执页不匹配')
  const total=count(raw['total']),items=raw['items'].map(historyItem)
  const expectedCount=Math.min(input.pageSize,Math.max(0,total-(input.page-1)*input.pageSize))
  if(items.length!==expectedCount)throw Error('PDF_INSPECTION_PAGE: 历史总数与本页记录不一致，请重新核验')
  const jobIds=new Set(items.map(item=>item.inspectJobId)),requestIds=new Set(items.map(item=>item.requestId))
  if(jobIds.size!==items.length||requestIds.size!==items.length)throw Error('PDF_INSPECTION_PAGE: 历史任务或请求身份重复')
  return{page:input.page,pageSize:input.pageSize,total,items:structuredClone(items)}
 }
 private assertCurrent():void{
  const current=this.input.readScope()
  if(current.token!==this.scope.token||JSON.stringify(Object.entries(current.headers).sort())!==JSON.stringify(Object.entries(this.scope.headers).sort()))throw Error('PDF_INSPECTION_SCOPE: 原执行域已变化')
 }
 private async request(action:'init'|'recover'|'result'|'history',data:unknown,onAttempt?:(started:boolean)=>void):Promise<unknown>{
  this.assertCurrent();const result=await this.client.requestResult({path:`/api/File/inspect/${action}`,method:'POST',headers:this.scope.headers,data,retry:0,
   onTransportAttempt:started=>{
    if(started)this.assertCurrent()
    onAttempt?.(started)
   },
  })
  this.assertCurrent()
  return result
 }
}
