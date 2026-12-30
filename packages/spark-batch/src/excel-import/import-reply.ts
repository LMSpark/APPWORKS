/**
 * @module @spark-appworks/spark-batch:excel-import/import-reply
 * 职责：保留正式导入的业务结论，在唯一且未过滤的明细流上复核转换输入位置。
 * 边界：错误文字仅用于定位线索，不交付异常原文、业务键、写入结论或重试许可。
 * AI用途：先核对服务信封，再按原方案与同一份工作簿定位，不能把明细序号当作工作表行号。
 */
import type {DataRow} from '@spark-appworks/spark-data'
import {isRecord} from '@spark-appworks/spark-utils'
import type {ExcelImportRuntime} from './input'
import {assertExcelPreviewSheet} from './layout/definition'
import {readSourceGrid,type ExcelSourceGridReader} from './preview'
import {worksheetRows,type ExcelSourcePosition} from './source-position'
import {EXCEL_TRANSFORM_ROW_SHAPES,EXCEL_TRANSFORM_RULE_TYPES,excelTransformEnumValue,readExcelTransformConfig} from './transform/definition'

/** 服务明确回包只说明命令状态。失联和矛盾信封由派发方单独保留为未知。 */
export type ExcelImportReply = Readonly<{
  /** 对调用者可展示的脱敏提示。 */
  message:string
}> & Readonly<{
  /** 已收到正式成功消息，仍须查证原批。 */
  receipt:'accepted'
  /** 受理不携带失败线索。 */
  failure:null
}|{
  /** 服务明确报错，不能推断所有写入均已回滚。 */
  receipt:'failed'
  /** 仅严格转换报告提供一基输入序号，规则展示名不是身份。 */
  failure:Readonly<{
    /** 未取得明确明细。 */
    kind:'service'
  }|{
    /** 严格转换失败线索。 */
    kind:'rule'
    /** 过滤后进入转换器的明细序号。 */
    inputRow:number
  }>
}>

/** 两个端点的异常包装不同。只取固定格式的序号，不向消费方泄露规则名和根因。 */
export function excelImportFailure(mode:'scheme'|'snapshot',message:string):Extract<ExcelImportReply,{receipt:'failed'}> {
  const prefix='导入失败；根因：'
  const text=mode==='snapshot'?message:message.startsWith(prefix)?message.slice(prefix.length):''
  const inputRow=Number(/^Excel 第 ([1-9]\d{0,6}) 行规则“[^“”\r\n]+”执行失败：\S/u.exec(text)?.[1])
  const failure=inputRow<=1048576?Object.freeze({kind:'rule',inputRow} as const):Object.freeze({kind:'service'} as const)
  const position=failure.kind==='rule'?`，转换输入第 ${inputRow} 条`:''
  return Object.freeze({receipt:'failed',failure,message:`服务报告导入失败${position}`} as const)
}

/** 同次命令的执行域、保存配置及服务报告，不接受用户临时选中的节点。 */
type FailureLookup = Readonly<{
  /** 原命令的应用。 */
  projectId:string
  /** 已保存的原方案。 */
  scheme:Readonly<DataRow>
  /** 经两次复核的完整配置节点。 */
  nodes:ReadonlyArray<Readonly<DataRow>>
  /** 原方案完整规则，不能只给当前可见页。 */
  rules:ReadonlyArray<Readonly<DataRow>>
  /** 原命令的运行输入，表级条件可能覆盖已保存过滤器。 */
  runtime:ExcelImportRuntime
  /** 服务报告的一基转换输入序号。 */
  inputRow:number
}>

/** 只在转换输入顺序与 v3 唯一明细区一致时允许重解析。与按目标键复核共用原格和空行判定。 */
export function prepareExcelFailureLookup({scheme,nodes,rules,runtime,projectId,inputRow}:FailureLookup) {
  const node=nodes[0], schemeId=scheme['rowid']
  if(!node||nodes.length!==1||typeof schemeId!=='string'||!schemeId.trim()||!projectId.trim()||
    node['pid']!==schemeId||node['schemeid']!==schemeId||node['relatedappid']!==projectId||
    scheme['transform_enabled']!==1||!Number.isSafeInteger(inputRow)||inputRow<1||inputRow>1048576)throw Error('无法确认唯一转换输入')
  const nodeId=node['rowid'],layout=node['sheet_layout_json'],sheet=node['sheet'],table=node['table']
  if(typeof nodeId!=='string'||!nodeId.trim()||nodeId.trim()!==nodeId||nodeId===schemeId||
    typeof sheet!=='number'||typeof layout!=='string'||typeof table!=='string'||!table.trim())throw Error('原方案明细身份不完整')
  const part=assertExcelPreviewSheet(layout,sheet), master=part.rootTable['table']
  const params:unknown=runtime.kind==='snapshot'?{}:JSON.parse(runtime.params)
  if(part.detailTable['table']!==table||typeof master!=='string'||master.trim().toLowerCase()===table.trim().toLowerCase()||
    !(node['filters']===null||node['filters']==='')||!isRecord(params)||Object.hasOwn(params,table))throw Error('明细路由或过滤条件不支持原行定位')
  let active=false
  for(const rule of rules){
    if(rule['scheme_id']!==schemeId||rule['config_id']!==nodeId)throw Error('规则不属于原明细')
    if(rule['enabled']===0||rule['enabled']===null)continue
    if(rule['enabled']!==1)throw Error('转换启用状态不明')
    if(readExcelTransformConfig(rule['config_json']).scope==='EXPORT')continue
    const kind=excelTransformEnumValue(rule['rule_type'])
    if(!EXCEL_TRANSFORM_RULE_TYPES.some(type=>type===kind)||EXCEL_TRANSFORM_ROW_SHAPES.some(type=>type===kind))throw Error('规则可能改变明细顺序或数量')
    active=true
  }
  if(!active)throw Error('未核到原明细导入规则')
  return {nodeId,layout,sheet,async locate(parsed:unknown,readGrid:ExcelSourceGridReader):Promise<ExcelSourcePosition>{
    const supplement=await readSourceGrid(parsed,sheet,readGrid)
    const row=worksheetRows(part,parsed,{sheet,supplement})?.[inputRow-1]
    if(!row)throw Error('原格与转换输入序号无法对应')
    return Object.freeze({sheetNumber:sheet+1,worksheetRow:row,sourceRow:inputRow})
  }}
}
