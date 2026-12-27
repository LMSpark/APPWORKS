/**
 * @module @spark-appworks/spark-batch:excel-import/snapshot
 * 职责：按已核对的方案父链，把本次可读配置投影成即时导入使用的工作表树。
 * 边界：不接收页面传入的 sheetConfigs，不发送数据库运行信息、凭据、业务行或未启用的转换。
 * AI用途：仅限发布者显式选择即时配置且无需外部参数的业务导入。
 */
import type {DataRow} from '@spark-appworks/spark-data'
import {isRecord} from '@spark-appworks/spark-utils'

/** 所有主键、父键和节点归属在固定输入时统一核过。 */
type SheetSource=Readonly<{
  /** 本次已选的正式方案主键。 */
  schemeId:string
  /** 原方案启停转换的依据。 */
  scheme:DataRow
  /** 本次读全的工作表配置及父键。 */
  nodes:readonly DataRow[]
  /** 按节点原键关联的全部字段映射。 */
  fields:readonly DataRow[]
  /** 归属同一方案和节点的转换规则。 */
  rules:readonly DataRow[]
}>

function text(row:DataRow,name:string):string {
  const value=row[name]
  if (typeof value!=='string'||!value.trim()) throw Error(`工作表缺少 ${name}`)
  return value
}
function optional(row:DataRow,name:string) {
  const value=row[name]
  if (value===null || typeof value==='string') return value
  throw Error(`工作表未完整读取 ${name}`)
}
function integer(row:DataRow,name:string) {
  const value=row[name]
  if (typeof value!=='number'||!Number.isInteger(value)||value<0||value>2147483647) throw Error(`工作表 ${name} 不是有效整数`)
  return value
}
function enabled(row:DataRow,name:string) {
  const value=integer(row,name)
  if (value>1) throw Error(`工作表 ${name} 未明确启停`)
  return value===1
}
function field(row:DataRow) {
  const index=text(row,'index').toUpperCase()
  if (!/^[A-Z]{1,3}$/.test(index)||(index.length===3 && index>'XFD')) throw Error('工作表映射须使用有效的 Excel 列标')
  return {rowid:text(row,'rowid'),configid:text(row,'configid'),index,name:text(row,'name'),
    title:optional(row,'title'),type:integer(row,'type'),isDict:integer(row,'isDict'),isReadOnly:integer(row,'isReadOnly'),
    refTable:optional(row,'refTable'),valueField:optional(row,'valueField'),textField:optional(row,'textField'),
    filterField:optional(row,'filterField'),filterValue:optional(row,'filterValue'),DesenID:optional(row,'DesenID')}
}
function rule(row:DataRow) {
  return {id:text(row,'id'),scheme_id:text(row,'scheme_id'),config_id:text(row,'config_id'),enabled:1,
    rule_name:text(row,'rule_name'),phase:text(row,'phase'),rule_type:text(row,'rule_type'),sort_order:integer(row,'sort_order'),
    source_field:optional(row,'source_field'),target_field:optional(row,'target_field'),on_error:text(row,'on_error'),
    condition_json:optional(row,'condition_json'),config_json:optional(row,'config_json')}
}

function node(row:DataRow) {
  const condition=optional(row,'filters'), order=optional(row,'sorted')
  const filters:unknown=condition?JSON.parse(condition):null
  const sorted:unknown=order?JSON.parse(order):null
  if ((filters!==null&&!isRecord(filters))||(sorted!==null&&(!Array.isArray(sorted)||!sorted.every(isRecord)))) {
    throw Error('工作表过滤或排序结构不符')
  }
  return {rowid:text(row,'rowid'),pid:text(row,'pid'),schemeid:text(row,'schemeid'),table:text(row,'table'),
    sheet:integer(row,'sheet'),sheetName:optional(row,'sheetName'),titleIndex:integer(row,'titleIndex'),dataIndex:integer(row,'dataIndex'),
    parentField:optional(row,'parentField'),foreignKeyField:optional(row,'foreignKeyField'),sheet_layout_json:optional(row,'sheet_layout_json'),
    filters,sorted,exportType:optional(row,'exportType')}
}

/** 每个节点仅消费自己的列、启用规则及直接子表。 */
type Sheet=ReturnType<typeof node>&{
  fields:Array<ReturnType<typeof field>>
  transformEnabled:boolean
  transformRules:Array<ReturnType<typeof rule>>
  childTables:Sheet[]
}

/** 只序列化已按原方案主键确认的投影，异步计算摘要前固定发送文本。 */
export function freezeExcelSheets(input:SheetSource):string {
  const transformEnabled=enabled(input.scheme,'transform_enabled')
  const nodes=new Map<string,Sheet>()
  for (const row of input.nodes) {
    const current=node(row)
    nodes.set(current.rowid,{...current,fields:[],transformEnabled,transformRules:[],childTables:[]})
  }
  const owner=(id:string)=>{
    const item=nodes.get(id)
    if (!item) throw Error('导入工作表归属缺失')
    return item
  }
  for (const row of input.fields) {
    if (optional(row,'index')) owner(text(row,'configid')).fields.push(field(row))
  }
  if (transformEnabled) for (const row of input.rules) {
    if (enabled(row,'enabled')) owner(text(row,'config_id')).transformRules.push(rule(row))
  }
  const roots:Sheet[]=[]
  for (const current of nodes.values()) {
    if (!current.fields.length) throw Error('工作表缺少有效映射列')
    const siblings=current.pid===input.schemeId?roots:owner(current.pid).childTables
    siblings.push(current)
  }
  return JSON.stringify(roots)
}
