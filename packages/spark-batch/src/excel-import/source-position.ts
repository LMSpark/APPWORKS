/**
 * @module @spark-appworks/spark-batch:excel-import/source-position
 * 职责：对照 v3 单明细区、原格标记和解析结果，把明细序号定位到原工作表。
 * 边界：空行按原格判断。直接文本主键只证明本次重解析的键与原批目标相符，不推定逐行写入结果。
 * AI用途：试算报告与业务重开共用坐标，存在合并、漏格或键替换时不能按顺序猜行。
 */
import type {DataRow} from '@spark-appworks/spark-data'
import {isRecord} from '@spark-appworks/spark-utils'
import {column,readSingleExportLayout,type ExcelSingleExportLayout} from './layout/definition'
import type {ExcelTargetReceipt} from './import-ledger'
import {assertExcelPreviewSheet,readExcelLayoutPreview} from './preview'
import {readExcelTransformConfig} from './transform/definition'

/** 面向工作簿接收人的三个一基序号。 */
export type ExcelSourcePosition = Readonly<{
  /** 用户看到的工作表序号。 */
  sheetNumber:number
  /** 工作簿实际行号，含标题与中间跳过的空行。 */
  worksheetRow:number
  /** 解析后进入试算的明细序号。 */
  sourceRow:number
}>

/** 原查询已经确认的导入目标及其物理主键列，不能用展示名或模型别名代替。 */
export type ExcelSourceTarget = Readonly<{
  /** 选用方案所在的当前应用。 */
  projectId:string
  /** 已发布命令明确指定的方案节点。 */
  nodeId:string
  /** 经正式模型登记核对的物理主键字段名。 */
  primaryField:string
  /** 已核到文件和分表明细的原业务行。 */
  target:ExcelTargetReceipt
}>

/** 只读取与固定输入相符的正式配置，不消费页面草稿。 */
type SourceLookup = ExcelSourceTarget & Readonly<{
  /** 已保存方案。 */
  scheme:Readonly<DataRow>
  /** 必须能唯一确定本次目标的来源。 */
  nodes:ReadonlyArray<Readonly<DataRow>>
  /** 本次完整字段映射，用来排除只读及引用替换。 */
  fields:ReadonlyArray<Readonly<DataRow>>
  /** 原方案的规则，启用导入转换时禁止直接按原键认领。 */
  rules:ReadonlyArray<Readonly<DataRow>>
}>

/** 版式引擎用 Java String.isBlank 判断空行，填充值不参与。 */
function blank(raw:string):boolean {
  return Array.from(raw).every(c=>{
    const code=c.charCodeAt(0)
    return code>=9 && code<=13 || code>=28 && code<=31 ||
      /\p{Z}/u.test(c) && code!==160 && code!==8199 && code!==8239
  })
}

/** 原版式仅一个明细区，要求按列逐格覆盖并与原表投影逐项相等。缺原格时试算仅保留明细序号。 */
export function worksheetRows(part:ExcelSingleExportLayout, parsed:unknown, sheet:number):readonly number[] | null {
  const {list,detailTable,document}=part
  const fields=list['fields'], scan=list['scan'], merges=document['mergePolicies'], id=detailTable['id']
  if (!isRecord(parsed) || parsed['sheetIndex']!==sheet || parsed['truncated']!==false || typeof id!=='string' ||
    !Array.isArray(fields) || !fields.length || !isRecord(scan) || !isRecord(list['bounds']) || list['bounds']['sheet']!==sheet ||
    (merges!==undefined && merges!==null && (!Array.isArray(merges)||merges.length)) || !Array.isArray(parsed['highlights']) ||
    !Array.isArray(parsed['sections']) || parsed['sections'].length!==1 || !isRecord(parsed['sections'][0]) ||
    !isRecord(parsed['tableLists']) || Object.keys(parsed['tableLists']).length!==1) return null
  const rows=parsed['tableLists'][id], section=parsed['sections'][0], header=scan['headerRow'], offset=scan['dataStartOffset']
  if (!Array.isArray(rows)||!rows.length||typeof header!=='number'||typeof offset!=='number') return null
  const expected=new Map<string,number>()
  for (const field of fields) {
    if (!isRecord(field)||typeof field['name']!=='string'||expected.has(field['name'])||!isRecord(field['locate'])) return null
    expected.set(field['name'],column(field['locate']['column'])-1)
  }
  const positions:number[]=[]
  const cells=new Map<string,unknown>()
  let index=header+offset-1, empty=true
  for (const cell of parsed['highlights']) {
    if (!isRecord(cell)) return null
    if (cell['role']!=='list') continue
    const name=cell['field'], raw=cell['raw']
    if (!Number.isSafeInteger(index)||index<0||index>=1048576||cell['row']!==index||typeof name!=='string'||
      !expected.has(name)||expected.get(name)!==cell['col']||cells.has(name)||!(raw===null||typeof raw==='string')) return null
    if (raw!==null && !blank(raw)) empty=false
    cells.set(name,cell['value'])
    if (cells.size!==expected.size) continue
    if (!empty) {
      const row:unknown=rows[positions.length]
      if (!isRecord(row) || Object.keys(row).length!==expected.size) return null
      for (const [field,value] of cells) {
        if (value===undefined || !Object.hasOwn(row,field) || value!==row[field]) return null
      }
      positions.push(index+1)
    }
    cells.clear()
    index++
    empty=true
  }
  const first=positions[0],last=positions.at(-1)
  if (cells.size||positions.length!==rows.length||!first||!last||
    section['listStartRow']!==first-1||section['listEndRow']!==last-1) return null
  return Object.freeze(positions)
}

/** 限定单明细原键路径。服务可按忽略大小写匹配配置，物理列及注入列也须排除同名歧义。 */
function directLayout(input:SourceLookup) {
  const {nodes,scheme,nodeId,primaryField,target,fields,rules}=input
  const node=nodes[0], sheet=node?.['sheet'], layout=node?.['sheet_layout_json']
  const route=`${target.db}@${target.table}`
  if (nodes.length!==1 || node?.['rowid']!==nodeId || node['schemeid']!==scheme['rowid'] || node['pid']!==scheme['rowid'] ||
    node['relatedappid']!==input.projectId || node['table']!==route || typeof layout!=='string' || typeof sheet!=='number' ||
    !(node['filters']===null||node['filters']==='')) throw Error('需唯一且无过滤的原方案明细节点')
  if (scheme['transform_enabled']!==0 && (scheme['transform_enabled']!==1 || rules.some(rule=>rule['config_id']===nodeId &&
    rule['enabled']!==0 && readExcelTransformConfig(rule['config_json']).scope!=='EXPORT'))) throw Error('导入转换可能更换目标键，不能按原值定位')
  assertExcelPreviewSheet(layout,sheet)
  const part=readSingleExportLayout(layout)
  const listFields=part?.list['fields'], link=part?.list['link'], scan=part?.list['scan']
  const sameKey=(name:unknown)=>typeof name==='string' && name.toLowerCase()===primaryField.toLowerCase()
  const mappings=fields.filter(field=>field['configid']===nodeId && sameKey(field['name']))
  const key=mappings[0]
  if (part?.detailTable['table']!==route || !Array.isArray(listFields) ||
    primaryField==='category'||listFields.filter(field=>isRecord(field)&&sameKey(field['name'])).length!==1 ||
    !listFields.some(field=>isRecord(field)&&field['name']===primaryField) ||
    !isRecord(link) || sameKey(link['foreignKeyField']) || !isRecord(scan) ||
    (scan['fillDown']!==undefined && scan['fillDown']!==null && (!Array.isArray(scan['fillDown'])||scan['fillDown'].some(sameKey))) ||
    mappings.length!==1 || key?.['name']!==primaryField || key['isReadOnly']!==0 || key['isDict']!==0 || !(key['refTable']===null||key['refTable']==='')) {
    throw Error('需原目标的直接主键列，禁止引用替换、父键注入或向下填充')
  }
  return {part,layout,sheet}
}

/** 独立复查取本次原工作簿和已确认目标的唯一同键行，只向下游提供坐标。 */
export function prepareExcelSourceLookup(input:SourceLookup) {
  const {part,layout,sheet}=directLayout(input)
  const {primaryField,target:{key}}=input
  const detail=part.detailTable['id']
  return {layout,sheet,locate(parsed:unknown):ExcelSourcePosition {
    const preview=readExcelLayoutPreview(parsed,sheet)
    const positions=worksheetRows(part,parsed,sheet)
    const rows=typeof detail==='string' && isRecord(parsed) && isRecord(parsed['tableLists']) ? parsed['tableLists'][detail] : undefined
    if (preview.warning||!positions||!Array.isArray(rows)) throw Error('工作表原格和明细不一致，未确认来源行')
    if (!isRecord(parsed)||!Array.isArray(parsed['highlights'])||parsed['highlights'].some((cell:unknown)=>
      isRecord(cell)&&cell['role']==='list'&&cell['field']===primaryField&&cell['raw']!==cell['value'])) {
      throw Error('工作表主键与原格不一致')
    }
    const matches:number[]=[]
    for (const [index,row] of rows.entries()) {
      const value:unknown=isRecord(row)?row[primaryField]:undefined
      if (typeof value!=='string'||!value.trim()||value!==value.trim()) throw Error('原表主键缺失或非直接文本值')
      if (value===key) matches.push(index)
    }
    const index=matches[0], worksheetRow=index===undefined?undefined:positions[index]
    if (matches.length!==1||index===undefined||!worksheetRow) throw Error('原表中未定位唯一目标键')
    return Object.freeze({sheetNumber:sheet+1,worksheetRow,sourceRow:index+1})
  }}
}
