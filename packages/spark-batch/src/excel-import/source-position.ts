/**
 * @module @spark-appworks/spark-batch:excel-import/source-position
 * 职责：对照 v3 单明细区、原格标记和解析结果，把明细序号定位到原工作表。
 * 边界：空行按原格判断。直接文本主键只证明本次重解析的键与原批目标相符，不推定逐行写入结果。
 * AI用途：试算报告与业务重开共用坐标，存在合并、漏格或键替换时不能按顺序猜行。
 */
import type {DataRow} from '@spark-appworks/spark-data'
import {isRecord} from '@spark-appworks/spark-utils'
import {cell as layoutCell,column,assertExcelPreviewSheet,type ExcelSingleExportLayout} from './layout/definition'
import type {ExcelTargetReceipt} from './import-ledger'
import type {ExcelImportRuntime} from './input'
import {readSourceGrid,type ExcelSourceGridReader} from './preview'
import {EXCEL_TRANSFORM_ROW_SHAPES,EXCEL_TRANSFORM_RULE_TYPES,excelTransformEnumValue,
  excelTransformPolicy,readExcelTransformConfig} from './transform/definition'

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
type SavedSource = Readonly<{
  /** 与原工作簿同时核对的运行输入。表级参数可在转换前覆盖保存的筛选条件。 */
  runtime:ExcelImportRuntime
  /** 已保存方案。 */
  scheme:Readonly<DataRow>
  /** 必须能唯一确定本次目标的来源。 */
  nodes:ReadonlyArray<Readonly<DataRow>>
  /** 本次完整字段映射，用来排除只读及引用替换。 */
  fields:ReadonlyArray<Readonly<DataRow>>
  /** 原方案全部规则。仅按指定根节点核对实际导入的写入列和行数变化。 */
  rules:ReadonlyArray<Readonly<DataRow>>
}>

/** 精确复核同时要求目标行及它所属的已保存配置。 */
type SourceLookup = ExcelSourceTarget & SavedSource

/** 版式引擎用 Java String.isBlank 判断空行，填充值不参与。 */
function blank(raw:string):boolean {
  return Array.from(raw).every(c=>{
    const code=c.charCodeAt(0)
    return code>=9 && code<=13 || code>=28 && code<=31 ||
      /\p{Z}/u.test(c) && code!==160 && code!==8199 && code!==8239
  })
}

/** 试算只读本次预演。原件定位在默认网格截断时另核同请求范围的完整工作表。 */
type WorksheetScope = Readonly<{
  /** 方案节点的零基工作表序号。 */
  sheet: number
  /** 仅经两次读取及目录核对的补充网格可用，原解析标志保留原值。 */
  supplement: Awaited<ReturnType<typeof readSourceGrid>>
}>

/** 与 v3 停止锚点使用的 Java String.trim 范围一致，原始主键值不做修剪。 */
function probeText(value:string):string {
  let start=0, end=value.length
  while(start<end && value.charCodeAt(start)<=32)start++
  while(end>start && value.charCodeAt(end-1)<=32)end--
  return value.slice(start,end)
}

/** 原版式仅一个明细区，要求按列逐格覆盖并与原表投影逐项相等。缺原格时试算仅保留明细序号。 */
export function worksheetRows(part:ExcelSingleExportLayout, parsed:unknown, {sheet,supplement}:WorksheetScope):readonly number[] | null {
  const {list,detailTable,document}=part
  const fields=list['fields'], scan=list['scan'], merges=document['mergePolicies'], id=detailTable['id']
  if (!isRecord(parsed) || parsed['truncated']!==(supplement!==null) || typeof id!=='string' ||
    !Array.isArray(fields) || !fields.length || !isRecord(scan) || !isRecord(list['bounds']) || list['bounds']['sheet']!==sheet ||
    (merges!==undefined && merges!==null && (!Array.isArray(merges)||merges.length)) || !Array.isArray(parsed['highlights']) ||
    !Array.isArray(parsed['sections']) || parsed['sections'].length!==1 || !isRecord(parsed['sections'][0]) ||
    !isRecord(parsed['tableLists']) || Object.keys(parsed['tableLists']).length!==1) return null
  // v3 的 fillSheet 会附原格网格但不一定回显页号。请求及三区已锁定同一工作表，缺回显时再逐格核对。
  const implicitSheet=parsed['sheetIndex']===undefined || parsed['sheetIndex']===null
  const grid:unknown=supplement??parsed['grid']
  const checkCells=implicitSheet || supplement!==null || grid!==undefined
  if(!implicitSheet && parsed['sheetIndex']!==sheet) return null
  if(checkCells && (!Array.isArray(grid)||grid.length!==parsed['sourceRowCount']||
    (!supplement && grid.length!==parsed['gridRowCount']))) return null
  const rows=parsed['tableLists'][id], section=parsed['sections'][0], header=scan['headerRow'], offset=scan['dataStartOffset']
  if (!Array.isArray(rows)||!rows.length||typeof header!=='number'||typeof offset!=='number') return null
  const expected=new Map<string,number>()
  for (const field of fields) {
    if (!isRecord(field)||typeof field['name']!=='string'||expected.has(field['name'])||!isRecord(field['locate'])) return null
    expected.set(field['name'],column(field['locate']['column'])-1)
  }
  const positions:number[]=[]
  const cells=new Map<string,unknown>()
  const end=layoutCell(list['bounds']['to']).row
  const anchors:unknown=scan['stopAnchors']
  if(anchors!==null && anchors!==undefined && (!Array.isArray(anchors)||anchors.some((item:unknown)=>typeof item!=='string')))return null
  // 引擎先读 A 列再决定是否生成本行高亮。有锚点配置却缺该原格时，连本行可否扫描也无法确认。
  const atAnchor=(r:number)=>{
    if(!Array.isArray(anchors)||!anchors.length)return false
    const line:unknown=Array.isArray(grid)?grid[r]:undefined
    const first:unknown=Array.isArray(line)?line[0]:undefined
    if(typeof first!=='string')return null
    return anchors.some((anchor:string)=>probeText(first).startsWith(probeText(anchor)))
  }
  const stopOnBlank=typeof scan['emptyRow']==='string' && scan['emptyRow'].toLowerCase()==='stop'
  let index=header+offset-1, empty=true, stopped=false
  for (const cell of parsed['highlights']) {
    if (!isRecord(cell)) return null
    if (cell['role']!=='list') continue
    const name=cell['field'], raw=cell['raw']
    if (!Number.isSafeInteger(index)||index<0||index>=1048576||cell['row']!==index||typeof name!=='string'||
      !expected.has(name)||expected.get(name)!==cell['col']||cells.has(name)||!(raw===null||typeof raw==='string')) return null
    if(!cells.size && (stopped || index>=end || atAnchor(index)!==false))return null
    if (checkCells) {
      const line:unknown=Array.isArray(grid)?grid[index]:undefined
      const col=expected.get(name)
      if (!Array.isArray(line)||col===undefined||line[col]!==raw) return null
    }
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
    } else if(stopOnBlank) stopped=true
    cells.clear()
    index++
    empty=true
  }
  // 普通网格和补读网格都须扫到明细区末行。空行停止包含该行，锚点停止不包含锚点行。
  if(index<end && !stopped && !atAnchor(index))return null
  const first=positions[0],last=positions.at(-1)
  if (cells.size||positions.length!==rows.length||!first||!last||
    section['listStartRow']!==first-1||section['listEndRow']!==last-1) return null
  return Object.freeze(positions)
}

/** 正式导入按严格模式逐行执行，出错即停止。改行数或可能覆盖主键的规则不再按原格配对。 */
function preservesSourceKey(input: SourceLookup | PageLookup): boolean {
  const {scheme,rules,primaryField}=input
  if (scheme['transform_enabled']===0) return true
  if (scheme['transform_enabled']!==1) return false
  return rules.every(rule=>{
    // 已保存方案只加载 enabled=1；即时配置已在生成前要求明确的 0 或 1。
    if (rule['enabled']===0 || rule['enabled']===null) return true
    if (rule['enabled']!==1) return false
    if (readExcelTransformConfig(rule['config_json']).scope==='EXPORT') return true
    const kind=excelTransformEnumValue(rule['rule_type'])
    if (!EXCEL_TRANSFORM_RULE_TYPES.some(type=>type===kind) || EXCEL_TRANSFORM_ROW_SHAPES.some(type=>type===kind)) return false
    if (!excelTransformPolicy(kind).target) return kind==='VALIDATE'
    const target=rule['target_field']
    if (target!==null && typeof target!=='string') return false
    // 执行器遇到空白目标会写回来源字段，即使条件不一定命中也要核实实际写入列。
    const field=target?.trim() ? target : rule['source_field']
    return typeof field==='string' && !!field.trim() && field.trim().toLowerCase()!==primaryField.toLowerCase()
  })
}

/** 转换失败、单行和分页复查须看到同一条未过滤的明细流。即时配置没有表级运行参数。 */
export function isUnfilteredExcelDetail(runtime:ExcelImportRuntime,table:string,filters:unknown):boolean {
  if(!isRecord(runtime) || (filters!==null && filters!==''))return false
  if(runtime.kind==='snapshot')return !('params' in runtime || 'values' in runtime)
  const params:unknown=JSON.parse(runtime.params)
  return isRecord(params) && !Object.hasOwn(params,table)
}

/** v3 每个根节点既可能写明细，也可能另写主表。分表日志只有物理路由，须排除其他写入者。 */
function sourceLayout(input: SourceLookup | PageLookup) {
  const {nodes,scheme,nodeId,target,projectId}=input
  const route=`${target.db}@${target.table}`
  const ids=new Set<string>()
  let selected:Readonly<{part:ExcelSingleExportLayout;layout:string;sheet:number}> | undefined
  for(const node of nodes){
    const id=node['rowid'], sheet=node['sheet'], layout=node['sheet_layout_json']
    if(typeof id!=='string'||id.length===0||id.trim()!==id||ids.has(id)||id===scheme['rowid']||
      node['schemeid']!==scheme['rowid']||node['pid']!==scheme['rowid']||node['relatedappid']!==projectId||
      typeof sheet!=='number'||typeof layout!=='string') throw Error('无法确认同一应用下的独立根节点')
    ids.add(id)
    const part=assertExcelPreviewSheet(layout,sheet)
    const master=part.rootTable['table'], detail=part.detailTable['table']
    if(typeof master!=='string'||typeof detail!=='string'||detail!==node['table']||
      master.trim().toLowerCase()===route.toLowerCase()||(id!==nodeId && detail.trim().toLowerCase()===route.toLowerCase())){
      throw Error('主表或明细路由冲突，无法唯一定位原目标')
    }
    if(id!==nodeId)continue
    if(detail!==route||!isUnfilteredExcelDetail(input.runtime,detail,node['filters']))throw Error('需唯一且无过滤的原方案明细节点')
    selected={part,layout,sheet}
  }
  if(!selected)throw Error('未找到指定的原方案明细节点')
  const rules=input.rules.filter(rule=>{
    const id=rule['config_id']
    if(rule['scheme_id']!==scheme['rowid']||typeof id!=='string'||!ids.has(id))throw Error('转换规则不属于原方案节点')
    return id===nodeId
  })
  if (!preservesSourceKey({...input,rules})) throw Error('导入转换可能更换目标键或行数，不能按原值定位')
  return selected
}

/** 只用已核实的目标节点，物理列及注入列须排除同名歧义。 */
function directLayout(input:SourceLookup | PageLookup) {
  const {nodeId,primaryField,fields}=input
  const {part,layout,sheet}=sourceLayout(input)
  const listFields=part.list['fields'], link=part.list['link'], scan=part.list['scan']
  const sameKey=(name:unknown)=>typeof name==='string' && name.toLowerCase()===primaryField.toLowerCase()
  const mappings=fields.filter(field=>field['configid']===nodeId && sameKey(field['name']))
  const key=mappings[0]
  if (!Array.isArray(listFields) ||
    primaryField==='category'||listFields.filter(field=>isRecord(field)&&sameKey(field['name'])).length!==1 ||
    !listFields.some(field=>isRecord(field)&&field['name']===primaryField) ||
    !isRecord(link) || sameKey(link['foreignKeyField']) || !isRecord(scan) ||
    (scan['fillDown']!==undefined && scan['fillDown']!==null && (!Array.isArray(scan['fillDown'])||scan['fillDown'].some(sameKey))) ||
    mappings.length!==1 || key?.['name']!==primaryField || key['isReadOnly']!==0 || key['isDict']!==0 || !(key['refTable']===null||key['refTable']==='')) {
    throw Error('需原目标的直接主键列，禁止引用替换、父键注入或向下填充')
  }
  return {part,layout,sheet}
}

/** 已核实注册的目标表和显式复查页，不要求业务方预先知道每条目标键。 */
export type ExcelSourcePageInput = Omit<ExcelSourceTarget, 'target'> & Readonly<{
  /** 从原业务 DataView 的模型登记取得。 */
  target: Pick<ExcelTargetReceipt, 'model' | 'db' | 'table'>
  /** 从 1 开始的明细页码，空白行不计入明细。 */
  page: number
}>

/** 原件唯一文本键仅用于本次受权查询。缺键或全表重复时不交给查询。 */
type SourceCandidate = ExcelSourcePosition & Readonly<{
  /** 整份原件只出现一次的直接文本键。 */
  state: 'unique'
  /** 仅供正式查询筛选，不能授予目标行读取权。 */
  sourceKey: string
} | {
  /** 重复或缺键均不向目标查询交出值。 */
  state: 'duplicate' | 'unkeyed'
  /** 不得以空串、猜测值或重复值查询。 */
  sourceKey: null
}>

/** 查询期间的原件页，禁止直接送给业务结果视图。 */
export type ExcelSourcePage = Readonly<{
  /** 原件明细页码，不是目标查询页码。 */
  page: number
  /** 原工作簿的完整明细数量，不是已写入行数。 */
  sourceCount: number
  /** 用户选定的原件当前页，仅包含行号和查证所需的直接键。 */
  rows: readonly SourceCandidate[]
}>

/** 一条分表登记所属的模型、库表与日志身份。 */
type ReceiptOrigin = Pick<ExcelTargetReceipt, 'model' | 'db' | 'table' | 'logId' | 'detailKey'>
/** 已核实的分表、本次原件页与目标查询结果，缺一不可。 */
type SourceComparison = Readonly<{
  /** 从当前原件独立解析的明细页。 */
  page: ExcelSourcePage
  /** 从同次文件和分表登记取得的核验范围。 */
  origin: ReceiptOrigin
  /** 仅限当前人可读、原批次和本页唯一键共同命中的业务行。 */
  targets: readonly ExcelTargetReceipt[]
}>

/** 按原明细顺序交付。只有同批可见键才回显，任何状态均不授权重发。 */
type SourceFinding = ExcelSourcePosition & ReceiptOrigin &
  Pick<ExcelTargetReceipt, 'rowOutcome' | 'replayAllowed'> & Readonly<
    {
      /** 当前人能复读同批同键的目标。 */
      state: 'matched'
      /** 正式查询返回的可见主键。 */
      key: string
    } | {
      /** 原件重复、无键或未能复读，不能推断失败。 */
      state: 'duplicate' | 'unkeyed' | 'unconfirmed'
      /** 未核到可读目标，不能回显原件值。 */
      key: null
    }
  >

const pageSize = 20

/** 同一份已保存配置可按原件页码定位。 */
type PageLookup = ExcelSourcePageInput & SavedSource

/** 两种查证共用同一份原格证明。不能用表格输出或预检行数替代。 */
function sourceReader(input: SourceLookup | PageLookup) {
  const {part, layout, sheet} = directLayout(input)
  const {primaryField} = input
  const detail = part.detailTable['id']
  const read = async (parsed: unknown, readGrid: ExcelSourceGridReader) => {
    const supplement=await readSourceGrid(parsed,sheet,readGrid)
    const positions=worksheetRows(part,parsed,{sheet,supplement})
    const rows=typeof detail==='string' && isRecord(parsed) && isRecord(parsed['tableLists']) ? parsed['tableLists'][detail] : undefined
    if (!positions||!Array.isArray(rows)) throw Error('工作表原格和明细不一致，未确认来源行')
    if (!isRecord(parsed)||!Array.isArray(parsed['highlights'])||parsed['highlights'].some((cell:unknown)=>
      isRecord(cell)&&cell['role']==='list'&&cell['field']===primaryField&&cell['raw']!==cell['value'])) {
      throw Error('工作表主键与原格不一致')
    }
    const keys = rows.map((row: unknown) => {
      const value = isRecord(row) ? row[primaryField] : undefined
      return typeof value === 'string' && value.trim() && value === value.trim() ? value : null
    })
    return {positions, keys}
  }
  return {layout, sheet, read}
}

/** 精确目标必须唯一命中，不能从重复键中任选一个位置。 */
export function prepareExcelSourceLookup(input: SourceLookup) {
  const {layout, sheet, read} = sourceReader(input)
  const {key} = input.target
  return {layout, sheet, async locate(parsed: unknown, readGrid: ExcelSourceGridReader): Promise<ExcelSourcePosition> {
    const {positions, keys} = await read(parsed,readGrid)
    if (keys.includes(null)) throw Error('原表主键缺失或非直接文本值')
    const index = keys.indexOf(key), worksheetRow = positions[index]
    if (!worksheetRow || keys.lastIndexOf(key) !== index) throw Error('原表中未定位唯一目标键')
    return Object.freeze({sheetNumber: sheet + 1, worksheetRow, sourceRow: index + 1})
  }}
}

function sourceOffset(page: number): number {
  if (!Number.isSafeInteger(page) || page < 1 || page > Math.ceil(1048576 / pageSize)) throw Error('原件页码无效')
  return (page - 1) * pageSize
}

/** 先在完整原件识别重复键，再取当前页。不得用当前页内唯一代替原件唯一。 */
export function prepareExcelSourcePage(input: PageLookup) {
  const {page} = input, start = sourceOffset(page)
  const {layout, sheet, read} = sourceReader(input)
  return {layout, sheet, async locate(parsed: unknown, readGrid: ExcelSourceGridReader): Promise<ExcelSourcePage> {
    const {positions, keys} = await read(parsed,readGrid)
    if (start >= keys.length) throw Error('原件页码超出明细范围')
    const seen = new Set<string>(), duplicate = new Set<string>()
    for (const key of keys) {
      if (key === null) continue
      if (seen.has(key)) duplicate.add(key)
      seen.add(key)
    }
    const rows = positions.slice(start, start + pageSize).map((worksheetRow, i): SourceCandidate => {
      const key = keys[start + i]
      const position = {sheetNumber: sheet + 1, worksheetRow, sourceRow: start + i + 1}
      if (key && !duplicate.has(key)) return Object.freeze({...position, state: 'unique', sourceKey: key} as const)
      return Object.freeze({...position, state: key ? 'duplicate' : 'unkeyed', sourceKey: null} as const)
    })
    return Object.freeze({page, sourceCount: keys.length, rows: Object.freeze(rows)})
  }}
}

/** 在目标查询前复核 DataView 投影范围。零个可用键时不得发起无条件查询。 */
export function excelSourceQueryKeys(page: ExcelSourcePage): readonly string[] {
  const start = sourceOffset(page.page)
  if (!Number.isSafeInteger(page.sourceCount) || page.sourceCount > 1048576 || start >= page.sourceCount ||
    page.rows.length !== Math.min(pageSize, page.sourceCount - start)) throw Error('原件明细页不完整')
  const keys = new Set<string>()
  let prior = 0
  for (const [i, row] of page.rows.entries()) {
    if (row.sourceRow !== start + i + 1 || !Number.isSafeInteger(row.sheetNumber) || row.sheetNumber < 1 ||
      row.sheetNumber !== page.rows[0]?.sheetNumber || !Number.isSafeInteger(row.worksheetRow) ||
      row.worksheetRow <= prior || row.worksheetRow > 1048576) throw Error('原件明细位置异常')
    prior = row.worksheetRow
    if (row.state === 'unique') {
      const key = row.sourceKey
      if (key.length === 0 || key.trim() !== key || keys.has(key)) throw Error('原件直接键缺失或重复')
      keys.add(key)
    }
  }
  return Object.freeze([...keys])
}

/** 核对原批目标，结果只回显本次可见的直接键。命中只说明当前可见行带原日志号。 */
export function reconcileExcelSourcePage({page, origin, targets}: SourceComparison) {
  const keys = new Set(excelSourceQueryKeys(page))
  const {model, db, table, logId, detailKey} = origin
  const matched = new Set<string>()
  for (const row of targets) {
    if (!keys.has(row.key) || matched.has(row.key) || row.model !== model || row.db !== db || row.table !== table ||
      row.logId !== logId || row.detailKey !== detailKey) throw Error('原件页目标越界、重复或来源不符')
    matched.add(row.key)
  }
  const sources = page.rows.map(({sheetNumber, worksheetRow, sourceRow, state, sourceKey}): SourceFinding => {
    const common = {sheetNumber, worksheetRow, sourceRow, model, db, table, logId, detailKey,
      rowOutcome: 'unknown', replayAllowed: false} as const
    if (state === 'unique' && matched.has(sourceKey)) return Object.freeze({...common, state: 'matched', key: sourceKey} as const)
    return Object.freeze({...common, state: state === 'unique' ? 'unconfirmed' : state, key: null} as const)
  })
  return Object.freeze({sourcePage: page.page, sourceCount: page.sourceCount, hasNextPage: page.page * pageSize < page.sourceCount,
    sources: Object.freeze(sources)})
}
