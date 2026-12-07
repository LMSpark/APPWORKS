import {vi} from 'vitest'
import {DataSet, DataViewFilterCodec} from '@spark-appworks/spark-data'
import {DataViewFilterLocal} from '../../../../packages/spark-data/src/query/filter/data-view-filter-local'
import type {DataSpaceDesignApi} from '@/platform-adapters/api'
import {HttpClientBase, type HttpResponse, type RequestConfig} from '@spark-appworks/spark-utils'
import {config, flushPromises, mount, type VueWrapper} from '@vue/test-utils'
import {createMemoryHistory, createRouter} from 'vue-router'
import ElementPlus from 'element-plus'
import {Spark, registerAllRenderers} from '@spark-appworks/spark-component'
import DictionaryCatalog from '@/views/features/data-platform/structured-config/data-dictionary/ui/data-dictionary-list-page.vue'
import {DictionaryHttp} from '../../../../src/platform-adapters/api/platform/resources/structured-config/dictionary/tests/workspace.fixture'
import {createDynamicRouter} from '../../../../packages/spark-app/src/router/dynamic'
import {parseApplicationPathScope} from '@/platform-adapters/application-access/application-scope'
import {defineComponent, h} from 'vue'
import {withTestPageService} from '../../../support/helpers/page-service-host'
import {RouterView} from 'vue-router'

export const models = Object.entries({
  _Base_DictType: ['rowid', 'AppId', 'TypeName', 'functiondesc', 'StructureTypeID', 'createuser', 'crttime'],
  Base_StructureType: ['rowid', 'Mrowid', 'Name'],
  Base_UserInfo: ['ID', 'rowid', 'UserName'],
  Base_AppSystemList: ['rowid', 'AppDesc', 'AppName'],
}).map(([name, fields]) => ({
  id: `${name}-model`, name, metaName: name, sourceType: 'table', sourceId: 'DB', sourceName: name,
  primaryKey: name === 'Base_UserInfo' ? 'ID' : 'rowid', businessMain: false, raw: {},
  fields: fields.map((field, order) => ({id: field, modelId: `${name}-model`, name: field, canonicalName: field,
    primaryKey: field === (name === 'Base_UserInfo' ? 'ID' : 'rowid'), description: field, type: 'string',
    output: true, computed: false, order, orderType: '', raw: {}})),
})) satisfies Array<Awaited<ReturnType<DataSpaceDesignApi['readModel']>>>

export class CatalogHttp extends HttpClientBase {
  requests: RequestConfig[] = []
  aiRequests: RequestConfig[] = []
  failAiCreate = false
  allowAdd = true
  failUsers = false
  hideUserName = false
  maskUserName = false
  hideUserValue = false
  hideStructureName = false
  unresolvedCreator = false
  userRows = [{ID: 'U-PK', rowid: 'U-ROW', UserName: '张三'}]
  appRows = [{rowid: 'APP', AppDesc: '应用说明', AppName: '应用名称'}]
  dictionaryRows: Array<Record<string, unknown>> = [
    {rowid: 'D1', AppId: 'APP', TypeName: '配色', createuser: 'U-ROW', StructureTypeID: 'S1'},
  ]
  pauseNextUsers?: () => Promise<void>
  protected override async executeRequest(config: RequestConfig): Promise<HttpResponse<unknown>> {
    this.requests.push(config)
    if (config.url?.startsWith('/api/ai/v1/')) {
      this.aiRequests.push(config)
      if (config.method === 'POST' && config.url === '/api/ai/v1/turns' && this.failAiCreate) {
        throw new Error('AI创建请求断开，回执未知')
      }
      const result = config.url === '/api/ai/v1/agents'
        ? [{id: 'AGENT-DICTIONARY', agentName: '字典录入', description: null}]
        : config.url.endsWith('/turns')
          ? {conversationId: 'CONVERSATION-D1', turnId: 'TURN-D1', status: 'QUEUED', acceptedAt: null}
          : true
      return {data: {Code: 200, Result: result}, status: 200, statusText: 'OK', headers: {}}
    }
    const body = config.data as {Table: Array<{Name: string; Filter?: unknown}>}
    const name = body.Table[0]!.Name
    if (name === 'Base_UserInfo' && this.pauseNextUsers) {
      const pause = this.pauseNextUsers; delete this.pauseNextUsers; await pause()
    }
    if (name === 'Base_UserInfo' && this.failUsers) throw new Error('用户目录读取失败')
    let rows: Record<string, unknown>[] = name === '_Base_DictType'
      ? this.dictionaryRows.map(row => ({...row, createuser: this.unresolvedCreator ? 'OLD-ID' : row['createuser']}))
      : name === 'Base_UserInfo' ? this.userRows
      : name === 'Base_AppSystemList' ? this.appRows
      : [{rowid: 'S1', Mrowid: '000000', Name: '基础'}]
    if (body.Table[0]?.Filter) {
      const filter = new DataViewFilterLocal(DataViewFilterCodec.decode(body.Table[0].Filter))
      rows = rows.filter(row => filter.matches(row))
    }
    const count = rows.length
    const page = (config.data as {PageParam?: {index: number; size: number}}).PageParam
    if (page) rows = rows.slice((page.index - 1) * page.size, page.index * page.size)
    return {data: {Code: 200, Result: {primaryKeyField: name === 'Base_UserInfo' ? 'ID' : 'rowid', allowAdd: this.allowAdd,
      lingma_sys_key: 'table-key', data: {Items: rows.map(row => ({...row, lingma_sys_key: 'row-key',
        lingma_sys_params: {r: [], e: [], h: name === 'Base_UserInfo'
          ? [...(this.hideUserName ? ['UserName'] : []), ...(this.hideUserValue ? ['rowid'] : [])]
          : name === 'Base_StructureType' && this.hideStructureName ? ['Name'] : [],
          m: name === 'Base_UserInfo' && this.maskUserName ? ['UserName'] : [], d: false}})), Count: count}}},
      status: 200, statusText: 'OK', headers: {}}
  }
}

export class CatalogDictionaryHttp extends DictionaryHttp {
  protected override async executeRequest(config: RequestConfig): Promise<HttpResponse<unknown>> {
    const response = await super.executeRequest(config)
    if (config.url !== '/api/DataOperation/GetData') return response
    const body = config.data as {Table?: Array<{Filter?: string}>}
    const encodedFilter = body.Table?.[0]?.Filter
    if (!encodedFilter) return response
    const payload = response.data as {Result?: {data?: {Items?: Record<string, unknown>[]; Count?: number}}}
    const resultData = payload.Result?.data
    if (!resultData?.Items) return response
    const filter = new DataViewFilterLocal(DataViewFilterCodec.decode(encodedFilter))
    resultData.Items = resultData.Items.filter(row => filter.matches(row))
    resultData.Count = resultData.Items.length
    return response
  }
}

export const sets: DataSet[] = []

export const wrappers: VueWrapper[] = []

export const originalStubs = {...config.global.stubs}

export async function openCatalog(routePath = '/catalog') {
  registerAllRenderers()
  const stubs = {...originalStubs}
  for (const key of ['el-button', 'el-table', 'el-table-column', 'SparkComponentRenderer', 'spark-component-renderer']) delete stubs[key]
  config.global.stubs = stubs
  vi.stubGlobal('ResizeObserver', class {observe() {} unobserve() {} disconnect() {}})
  const router = createRouter({history: createMemoryHistory(), routes: []})
  const tenantScope = parseApplicationPathScope(routePath)
  const dynamic = createDynamicRouter({
    router, pageComponent: DictionaryCatalog, componentMap: {'/catalog': DictionaryCatalog},
    ...(tenantScope ? {applicationPathPrefix: '/apps/:projectId'} : {}),
    loadNavigation: async () => ({
      id: 'root', title: 'Root', childPlacement: 'header',
      ...(tenantScope ? {projectId: tenantScope.projectId} : {}),
      items: [{id: 'catalog', title: '字典目录', path: '/catalog', itemKind: 'system-page', blueprintScenarioId: 'CATALOG'}],
    }),
  })
  await dynamic.registerRoutes()
  await router.push(routePath); await router.isReady()
  const wrapper = mount(defineComponent({setup: () => () => h(withTestPageService(RouterView, router))}), {attachTo: document.body, global: {plugins: [router, ElementPlus, Spark.createPlugin()]}})
  wrappers.push(wrapper)
  await flushPromises()
  return {wrapper, router, dynamic}
}
