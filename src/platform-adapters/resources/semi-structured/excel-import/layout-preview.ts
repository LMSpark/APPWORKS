/**
 * @module app:resources/semi-structured/excel-import/layout-preview
 * 职责：通过设计场景的只读视图上传本次选定的工作簿，核对原节点版式。
 * 边界：文件不进入查询上下文和业务行。离开原实例或选中行立即失效，禁止调用导入写入。
 * AI用途：为设计器提供本次解析的脱敏摘要。
 */
import {assertExcelPreviewSheet, type prepareExcelRuleTrial, readExcelLayoutPreview} from '@spark-appworks/spark-batch'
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
  /** 仅限本人选择试算时固定的原节点规则。 */
  trial: ReturnType<typeof prepareExcelRuleTrial> | undefined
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
    function capture() {
      guard()
      const request = active.get(view), scope = input.readScope(), identity = fingerprint(scope)
      if (!request || !scope.token || !scope.headers['X-AppId'] || !scope.headers['tenant-id']) throw Error('请在当前应用重新选择工作簿')
      const check = () => {
        guard()
        if (request !== active.get(view) || view.queryContext['nodeId'] !== request.node || fingerprint(input.readScope()) !== identity) throw Error('预检执行域或原节点已变化')
        request.check()
      }
      check()
      return {request, scope, check}
    }
    return {
      resource: {resourceType:'logical-view', resourceId:'excel:layout-preview'}, derivedQueries:'bound-view-only', guard,
      captureQueryInputs: () => capture().check,
      loadRows: async () => {
        const {request, scope, check} = capture()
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
        if (!request.trial) return [{id:request.node, ...result}]
        if (result.warning) throw Error('请先核对版式预检中的截断、明细或解析提示，未发送明细试算')
        const trial = request.trial(response['Result'])
        check()
        const transformed = await input.http.request<unknown>({
          url:'/api/File/excel-transform/preview', method:'POST', headers:{...scope.headers,'X-FormKey':scenario},
          data:trial.data, retry:0, cache:false, meta:{rawEnvelope:true}, onTransportAttempt: started => {if (started) check()},
        })
        check()
        if (!isRecord(transformed) || transformed['Code'] !== 200) throw Error('规则试算未取得有效响应，未执行导入')
        const checked = trial.summarize(transformed['Result'])
        return [{id:request.node, warning:checked.warning, summary:`${result.summary}。${checked.summary}`}]
      },
    }
  }}
}

/** 独立读取的配置必须与原视图中本人选择且可读的节点一致。 */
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
    const rows = view.readSnapshot().rows, row = rows[0]
    if (rows.length !== 1 || row?.['id'] !== request.node || typeof row['summary'] !== 'string' || typeof row['warning'] !== 'boolean') throw Error('版式预检结果与原节点不符')
    return {summary:row['summary'],warning:row['warning']}
  } finally {
    active.delete(view)
  }
}
