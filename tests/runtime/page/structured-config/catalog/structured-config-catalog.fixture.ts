import {DataViewFilterLocal} from '../../../../../packages/spark-data/src/query/filter/data-view-filter-local'
import {DataViewFilterCodec} from '@spark-appworks/spark-data'
import {HttpClientBase, type HttpResponse, type RequestConfig} from '@spark-appworks/spark-utils'
import type {DataSpaceDesignApi} from '@/platform-adapters/api'

// 正式字段、模型和本次查询回执须使用同一登记键。
function catalogKey(name: string): string {
  return name === 'Base_UserInfo' ? 'ID' : name === '_Base_ParamList' ? 'parid' : 'rowid'
}

export function buildFormalModels(entries: Record<string, readonly string[]>, resolveId = (name: string) => `${name}-model`) {
  return Object.entries(entries).map(([name, fields]) => ({
    id: resolveId(name), name, metaName: name, sourceType: 'table', sourceId: 'DB', sourceName: name,
    primaryKey: catalogKey(name), businessMain: false, raw: {},
    fields: fields.map((field, order) => ({id: field, modelId: resolveId(name), name: field, canonicalName: field,
      primaryKey: field === catalogKey(name), description: field, type: 'string',
      output: true, computed: false, order, orderType: '', raw: {}})),
  })) satisfies Array<Awaited<ReturnType<DataSpaceDesignApi['readModel']>>>
}

export class StructuredCatalogHttp extends HttpClientBase {
  requests: RequestConfig[] = []
  posts: Array<{url: string; data: unknown}> = []
  rowsByTable: Record<string, Record<string, unknown>[]> = {}
  logicDesigns: Record<string, unknown[]> = {}
  constructor(tables: Record<string, Record<string, unknown>[]>) {super(); this.rowsByTable = tables}
  protected override async executeRequest(config: RequestConfig): Promise<HttpResponse<unknown>> {
    const url = config.url ?? ''
    if (url.includes('ViewData/')) {
      this.posts.push({url, data: config.data})
      if (url.includes('ViewData/GetView')) {
        const viewId = String(config.params?.['viewId'] ?? '')
        return {data: {Code: 200, Result: structuredClone(this.logicDesigns[viewId] ?? [])}, status: 200, statusText: 'OK', headers: {}}
      }
      if (url.includes('ViewData/SaveView')) {
        const payload = config.data as {viewId: string; data: unknown[]}
        this.logicDesigns[payload.viewId] = structuredClone(payload.data)
        return {data: {Code: 200, Result: '保存成功'}, status: 200, statusText: 'OK', headers: {}}
      }
      return {data: {Code: 200, Result: {}}, status: 200, statusText: 'OK', headers: {}}
    }
    this.requests.push(config)
    const body = config.data as {Table: Array<{Name: string; Filter?: unknown}>}
    const name = body.Table[0]!.Name
    let rows = this.rowsByTable[name] ?? []
    if (body.Table[0]?.Filter) {
      const filter = new DataViewFilterLocal(DataViewFilterCodec.decode(body.Table[0].Filter))
      rows = rows.filter(row => filter.matches(row))
    }
    return {data: {Code: 200, Result: {primaryKeyField: catalogKey(name), allowAdd: true,
      lingma_sys_key: 'table-key', data: {Items: rows.map(row => ({...row, lingma_sys_key: 'row-key',
        lingma_sys_params: {r: [], e: [], h: [], m: [], d: false}})), Count: rows.length}}},
      status: 200, statusText: 'OK', headers: {}}
  }
}
