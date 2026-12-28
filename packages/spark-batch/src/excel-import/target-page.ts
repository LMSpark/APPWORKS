/**
 * @module @spark-appworks/spark-batch:excel-import/target-page
 * 职责：按文件日志和当前人的可见数量核对正式目标页，允许从新增或拆并后的结果找回未知业务键。
 * 边界：原工作表行序与目标顺序无关。只交付本次复读相符的一页，不合并不同时间的查询。
 * AI用途：直接复用导入登记及目标 DataView，切勿按原写入量推算可见页数或自动续写。
 */
import type {ExcelImportLedger,ExcelTargetScope,ExcelTargetReceipt} from './import-ledger'

const pageSize = 20

/** 可选页范围只由首次目标查询的可见总量和每页上限确定。 */
type TargetPageRange = Readonly<{
  /** 本次目标查询报告的可见总量。 */
  visibleTotal:number
  /** 目标与原件均按每页二十条阅读，但顺序不同。 */
  pageSize:typeof pageSize
  /** 可选择的最后一页，首页从一开始。 */
  pageCount:number
}>

/** 只有本人可见的目标超过一页时询问。取消须中止，不能交付默认页。 */
export type ExcelTargetPageChoice = (range:TargetPageRange)=>Promise<number>

/** 目标查询只能使用原日志和明确的分页范围。 */
type TargetPageQuery = Readonly<{
  /** 原单文件日志键，按日志引用精确过滤。 */
  logId:string
  /** 按原生主键排序，从第一页开始。 */
  page:number
  /** 固定向目标视图下推的每页条数。 */
  pageSize:typeof pageSize
}>

/** 独立 DataView 完成本次查询后报告的原生分页信息和可读投影。 */
type TargetPageRead = Readonly<{
  /** 服务返回后视图的实际页码。 */
  page:number
  /** 服务返回后视图的实际每页条数。 */
  pageSize:number
  /** 当前人可见的目标总数，不得用返回行数填补。 */
  total:number
  /** 明确由本次查询报告总量。 */
  countReported:boolean|undefined
  /** 查询若声明后页，必须与本页及总量一致。 */
  nextPageAvailable:boolean|undefined
  /** 仅包含原查询准许读取的业务键和日志键。 */
  rows:Parameters<ExcelImportLedger['locate']>[1]
}>

/** 页码、可见总量与目标键属于同一次查证，不能沿用之前的选页结果。 */
export type ExcelTargetPageResult = Readonly<{
  /** 只描述当前人按原日志可查的目标，不替代原件页码或原写入量。 */
  targetPage:Readonly<{
    /** 实际复核的页码，从一开始。 */
    page:number
    /** 固定的每页上限。 */
    pageSize:typeof pageSize
    /** 此时服务允许读取的总量。 */
    visibleTotal:number
    /** 后页存在仅限本次查询范围。 */
    hasNextPage:boolean
  }>
  /** 只含两次复读一致且与原日志、分表对应的目标。 */
  targets:readonly ExcelTargetReceipt[]
}>

/** 调用方提供本次文件登记、正式目标和受当前人权限约束的查询。 */
type TargetPageInput = Readonly<{
  /** 从上传凭据或原目标行查得的文件登记。 */
  ledger:ExcelImportLedger
  /** 经正式模型和应用关系核对的目标。 */
  scope:Omit<ExcelTargetScope,'key'>
  /** 正式提交只读首页。独立核验可以选择其他页。 */
  choose:ExcelTargetPageChoice|null
  /** 每次在原范围独立查询，不复用首屏或缓存。 */
  read:(request:TargetPageQuery)=>Promise<TargetPageRead>
}>

/** 按同一分表核实际目标。原写入量只作上界，不能证明每条原件均已执行。 */
export async function readExcelTargetPage({ledger,scope,choose,read}:TargetPageInput):Promise<ExcelTargetPageResult> {
  const {model,db,table}=scope
  const detail=ledger.details.find(row=>row.db===db && row.table===table)
  if (!detail) throw Error('未取得原目标库表对应的导入分表记录')
  const written=detail.written
  const load=async (page:number):Promise<ExcelTargetPageResult>=>{
    const result=await read({logId:ledger.id,page,pageSize})
    const {total,rows,nextPageAvailable}=result
    const offset=(page-1)*pageSize
    const hasNextPage=offset+pageSize<total
    if (result.page!==page || result.pageSize!==pageSize || result.countReported!==true ||
      !Number.isSafeInteger(total) || total<0 || total>written || (page>1 && offset>=total) ||
      rows.length!==Math.min(total-offset,pageSize) || (nextPageAvailable!==undefined && nextPageAvailable!==hasNextPage)) {
      throw Error('同批目标页不完整或与原写入量矛盾')
    }
    const targets=ledger.locate({model,db,table,key:null},rows)
    return Object.freeze({targetPage:Object.freeze({page,pageSize,visibleTotal:total,hasNextPage}),targets})
  }
  const first=await load(1)
  const {visibleTotal}=first.targetPage
  const pageCount=Math.ceil(visibleTotal/pageSize)
  const page=choose && pageCount>1 ? await choose({visibleTotal,pageSize,pageCount}) : 1
  if (!Number.isSafeInteger(page) || page<1 || page>Math.max(1,pageCount)) throw Error('目标页码超出可见范围')
  const selected=page===1 ? first : await load(page)
  if (page!==1 && selected.targets.some(row=>first.targets.some(item=>item.key===row.key))) {
    throw Error('目标页与首页出现重复主键，请重新核对')
  }
  const checked=await load(page)
  if (selected.targetPage.visibleTotal!==visibleTotal || checked.targetPage.visibleTotal!==visibleTotal ||
    selected.targets.some((row,i)=>checked.targets[i]?.key!==row.key)) throw Error('同批目标可见范围或顺序已变化，请重新核对')
  return checked
}
