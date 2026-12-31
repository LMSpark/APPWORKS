/**
 * @module app:resources/semi-structured/excel-import/layout-preview
 * 职责：通过设计场景的只读视图上传本次选定的工作簿，核对原节点版式。
 * 边界：文件不进入查询上下文和业务行。离开原实例或选中行立即失效，禁止调用导入写入。
 * AI用途：为设计器提供本次解析的脱敏摘要。
 */
import {assertExcelPreviewSheet, type ExcelSourceGridReader, type ExcelSourcePosition, type ExcelSourcePage, type prepareExcelSourcePage,
  type prepareExcelSourceLookup, type prepareExcelRuleTrial, readExcelLayoutPreview} from '@spark-appworks/spark-batch'
import type {BindReadonlyCommandQueryOptions, DataSet, DataSpaceRequestScope, DataView} from '@spark-appworks/spark-data'
import {isRecord, type HttpClientBase} from '@spark-appworks/spark-utils'
import {fingerprint} from '../../../api/request-input-shared'

const scenario = '0F93B82141CF40852021D704B0E30BF4'
const table = 'ExcelLayoutPreview'
/** 设计场景装配时注入的只读执行能力。 */
type PreviewBinding = Readonly<{
  /** 工作簿只交版式解析，规则试算只交原明细和规则。 */
  http: HttpClientBase
  /** 每次发送前后核对同一租户、应用和会话。 */
  readScope(): DataSpaceRequestScope
  /** 已释放的页面实例不得接收预检结果。 */
  assertCurrent(): void
}>
/** 只读请求只允许一种用途，查原键时禁止派发试算。 */
type PreviewOperation = Readonly<{
  /** 只展示工作表版式摘要。 */
  kind:'layout'
}|{
  /** 原方案明细试算，不执行保存。 */
  kind:'trial'
  /** 选择原节点规则和解析后明细。 */
  select:ReturnType<typeof prepareExcelRuleTrial>
}|{
  /** 复核指定目标在原工作簿中的位置。 */
  kind:'source'
  /** 首次上传与每次补读前，重新核对业务入口、原行和本人权限。 */
  verifyGrid(): Promise<void>
  /** 仅返回经原格与目标键双重核对的坐标。 */
  locate:ReturnType<typeof prepareExcelSourceLookup>['locate']
}|{
  /** 仅在原参数行复核的临时 DataSet 中解析一页。 */
  kind:'source-page'
  /** 首次上传与每次补读前，重新核对业务入口、原行和本人权限。 */
  verifyGrid(): Promise<void>
  /** 本次明确选定的原件明细页码。 */
  page:number
  /** 按完整原件查重，不向业务页面透出原件内容。 */
  locate:ReturnType<typeof prepareExcelSourcePage>['locate']
}>

/** 单次显式预检输入，结束后解除与视图的关联。 */
type PreviewRequest = Readonly<{
  /** 本次与固定输入字节一致的原工作簿。 */
  file: File
  /** 当前选定的配置节点正式行键。 */
  node: string
  /** 独立读取且与当前节点一致的已保存版式。 */
  layout: string
  /** 解析默认工作表的零基序号，必须与版式区域一致。 */
  sheet: number
  /** 本人明确选择的版式、规则试算或原始行定位。 */
  operation: PreviewOperation
  /** 复核原行权限、节点选择和待处理的修改。 */
  check(): void
}>
const active = new WeakMap<DataView, PreviewRequest>()

/** 同一只读视图仅接受显式文件选择期间的请求，独立查询不能重传。 */
export function excelPreviewBindings(id: string, input: PreviewBinding) {
  if (id !== scenario) return {}
  return {[table]: (view: DataView): BindReadonlyCommandQueryOptions => {
    const guard = () => {
      input.assertCurrent()
      if (view.destroyed || view.dataSet?.scenarioId !== scenario || view.dataSet.getView(table) !== view) throw Error('版式预检实例已失效')
    }
    // 上传请求用完即释。结果守卫只持有原节点、会话和查询复核动作，供标准表格读取。
    function resultGuard(node:string,verify:PreviewRequest['check'],identity:ReturnType<typeof fingerprint>) {
      return () => {
        guard()
        if (view.queryContext['nodeId']!==node || fingerprint(input.readScope())!==identity) throw Error('预检执行域或原节点已变化')
        verify()
      }
    }
    function capture() {
      guard()
      const request = active.get(view), scope = input.readScope()
      if (!request || !scope.token || !scope.headers['X-AppId'] || !scope.headers['tenant-id']) throw Error('请在当前应用重新选择工作簿')
      const check=resultGuard(request.node,request.check,fingerprint(scope))
      check()
      return {request, scope, check}
    }
    return {
      resource: {resourceType:'logical-view', resourceId:'excel:layout-preview'}, derivedQueries:'bound-view-only', guard,
      captureQueryInputs: () => capture().check,
      loadRows: async () => {
        const {request, scope, check:verify} = capture()
        const check=()=>{
          if (active.get(view)!==request) throw Error('预检请求已失效')
          verify()
        }
        const {operation}=request
        if (operation.kind==='source' || operation.kind==='source-page') {
          await operation.verifyGrid()
          check()
        }
        const data = new FormData()
        data.append('file', request.file)
        data.append('sheetIndex', String(request.sheet))
        data.append('layoutJson', request.layout)
        const response = await input.http.request<unknown>({
          url:'/api/File/excel-transform/layout/preview', method:'POST', headers:{...scope.headers,'X-FormKey':scenario},
          data, retry:0, cache:false, meta:{rawEnvelope:true}, onTransportAttempt: started => {if (started) check()},
        })
        check()
        if (!isRecord(response) || response['Code'] !== 200) throw Error('版式预检未取得有效响应，未执行导入')
        const result = readExcelLayoutPreview(response['Result'], request.sheet)
        if (operation.kind==='layout') return [{id:request.node, ...result}]
        const readGrid: ExcelSourceGridReader = async ({sheetIndex,maxRows,maxCols}) => {
          if ((operation.kind!=='source' && operation.kind!=='source-page') || sheetIndex!==request.sheet) {
            throw Error('仅允许补读原件复查指定的工作表')
          }
          check()
          await operation.verifyGrid()
          check()
          const form = new FormData()
          form.append('file', request.file)
          form.append('sheetIndex', String(sheetIndex))
          form.append('maxRows', String(maxRows))
          form.append('maxCols', String(maxCols))
          const grid = await input.http.request<unknown>({
            url:'/api/File/excel-transform/layout/sheet-grid', method:'POST', headers:{...scope.headers,'X-FormKey':scenario},
            data:form, retry:0, cache:false, meta:{rawEnvelope:true}, onTransportAttempt: started => {if (started) check()},
          })
          check()
          if (!isRecord(grid) || grid['Code']!==200) throw Error('未取得原工作表完整网格，未确认来源行')
          return grid['Result']
        }
        if (operation.kind==='source') return [{id:request.node,...result,...await operation.locate(response['Result'],readGrid)}]
        if (operation.kind==='source-page') {
          const page=await operation.locate(response['Result'],readGrid)
          if (page.page!==operation.page) throw Error('原件明细页码不一致')
          return page.rows.map(({state,...row},i)=>({
            ...(i===0 ? {...result,id:request.node} : {id:`${request.node}:${i}`}),
            ...row, keyState:state, sourceCount:page.sourceCount,
          }))
        }
        if (result.warning) throw Error('请先核对版式预检中的截断、明细或解析提示，未发送明细试算')
        const trial = operation.select(response['Result'])
        check()
        const transformed = await input.http.request<unknown>({
          url:'/api/File/excel-transform/preview', method:'POST', headers:{...scope.headers,'X-FormKey':scenario},
          data:trial.data, retry:0, cache:false, meta:{rawEnvelope:true}, onTransportAttempt: started => {if (started) check()},
        })
        check()
        if (!isRecord(transformed) || transformed['Code'] !== 200) throw Error('规则试算未取得有效响应，未执行导入')
        const checked = trial.summarize(transformed['Result'])
        const first={id:request.node,warning:checked.warning,summary:`${result.summary}。${checked.summary}`}
        if (!checked.issues.length) return [first]
        return checked.issues.map((issue,index)=>({
          ...(index===0?first:{id:`${request.node}:${index}`}),...issue,
        }))
      },
    }
  }}
}

function position(value:unknown): number {
  if (typeof value!=='number'||!Number.isSafeInteger(value)||value<1) throw Error('未取得完整的原工作表位置')
  return value
}

/** 设计器与原批复查都只读已固定的节点及版式。只向业务调用返回定位坐标。 */
export async function previewExcelLayout(design: DataSet, request: PreviewRequest) {
  const view = design.getView(table)
  if (!view || view.dataTable?.resourceId !== 'excel:layout-preview' || active.has(view)) throw Error('当前预检不可用或正在进行')
  request.check()
  assertExcelPreviewSheet(request.layout, request.sheet)
  active.set(view, request)
  try {
    view.queryContext = {nodeId:request.node}
    const result = await view.requestRefresh({defer:false})
    request.check()
    if (result.refreshStatus !== 'read') throw view.loadingError ?? result.error ?? Error('未取得本次版式预检结果')
    // 本地只读投影未分页，total 是该次投影的行数，不充当服务端业务总数。
    const {rows,total} = view.readSnapshot(), row = rows[0]
    if (rows.length!==total || row?.['id'] !== request.node || typeof row['summary'] !== 'string' || typeof row['warning'] !== 'boolean') throw Error('版式预检结果与原节点不符')
    const issues=request.operation.kind==='trial' && typeof row['ruleId']==='string'
    if (!issues && request.operation.kind!=='source-page' && rows.length!==1) throw Error('版式读取范围异常')
    for (const [index,item] of rows.entries()) {
      if (item['id']!==(index===0?request.node:`${request.node}:${index}`) ||
        issues && (typeof item['ruleId']!=='string'||!item['ruleId'])) throw Error('试算明细与原节点不符')
    }
    const source:ExcelSourcePosition|null=request.operation.kind==='source'
      ? Object.freeze({sheetNumber:position(row['sheetNumber']),worksheetRow:position(row['worksheetRow']),sourceRow:position(row['sourceRow'])})
      : null
    const sourcePage:ExcelSourcePage|null=request.operation.kind==='source-page' ? Object.freeze({
      page:request.operation.page,
      sourceCount:position(row['sourceCount']),
      rows:Object.freeze(rows.map((item):ExcelSourcePage['rows'][number]=>{
        const state=item['keyState'], sourceKey=item['sourceKey']
        if (item['sourceCount']!==row['sourceCount']) throw Error('原件明细总数不符')
        const point={sheetNumber:position(item['sheetNumber']),worksheetRow:position(item['worksheetRow']),
          sourceRow:position(item['sourceRow'])}
        if (state==='unique' && typeof sourceKey==='string') return Object.freeze({...point,state,sourceKey} as const)
        if ((state==='duplicate' || state==='unkeyed') && sourceKey===null) return Object.freeze({...point,state,sourceKey} as const)
        throw Error('原件明细页投影无效')
      })),
    }) : null
    return {summary:row['summary'],warning:row['warning'],issues,source,sourcePage}
  } finally {
    active.delete(view)
  }
}
