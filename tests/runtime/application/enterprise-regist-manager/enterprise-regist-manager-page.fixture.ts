import {afterEach, expect, vi} from 'vitest'
import {config, flushPromises, mount, type VueWrapper} from '@vue/test-utils'
import {createMemoryHistory, createRouter, RouterView} from 'vue-router'
import ElementPlus from 'element-plus'
import {DataSpaceRuntimeApi} from '@spark-appworks/spark-data'
import {PageRuntime} from '@spark-appworks/spark-project-model'
import {Spark, registerAllRenderers} from '@spark-appworks/spark-component'
import {isRecord, type HttpResponse, type RequestConfig} from '@spark-appworks/spark-utils'
import scenario from '../../../../config/pages/application/enterprise-regist-manager/pagedata.json'
import {withTestPageService} from '../../../support/helpers/page-service-host'
import {ApiBackend, createApiService, models, pagedata} from '../../page/api-provider/api-provider.fixture'

const api = createApiService()
const catalogScope = () => ({token: 'catalog', headers: {}})
const scenarioId = scenario.scenarioId
const authentication = vi.hoisted(() => ({revision: 0}))

vi.mock('@/platform-adapters/lowcode-http', () => ({
  get lowcodeHttp() {return api.state.http},
  get lowcodeCatalogDataSpace() {return {design: api.service, runtime: api.state.runtime}},
  get lowcodeCatalogRuntimeDataSpace() {return {design: api.service, runtime: api.state.runtime}},
  readLowcodeCatalogRuntimeRequestScope: catalogScope,
  lowcodeApi: {registerCatalogReaders: vi.fn(), readAuthenticatedRequestScope: catalogScope,
    session: {get: () => ({enterprise: {id: 'E-FIRST', shortName: 'FIRST'}, identity: {enterpriseId: 'E-FIRST'}})},
    design: {}, dataSpace: {}, platform: {captureAuthenticationScope: () => {
    const original = authentication.revision
    return () => authentication.revision === original
  }}},
  lowcodeDesignFileUpload: {},
}))
vi.mock('@/platform-adapters/resources/repository/scenarios/resource', async importOriginal => ({
  ...await importOriginal<typeof import('@/platform-adapters/resources/repository/scenarios/resource')>(),
  readRepositoryScenarioText: async () => pagedata[scenarioId],
}))

const {default: EnterprisePage} = await import('@/views/features/application/enterprise-regist-manager/ui/enterprise-regist-manager-page.vue')
const originalStubs = {...config.global.stubs}
let wrapper: VueWrapper | undefined
afterEach(() => {
  wrapper?.unmount()
  document.body.innerHTML = ''
  delete pagedata[scenarioId]
  config.global.stubs = originalStubs
  authentication.revision = 0
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

function isAuditReadback(data: unknown): boolean {
  if (!isRecord(data) || !Array.isArray(data['Table']) || !isRecord(data['Table'][0])) return false
  const table = data['Table'][0]
  const fields = Array.isArray(table['Fields']) ? table['Fields'].filter(isRecord).map(field => field['Name']) : []
  return table['Name'] === 'Base_Enterprise_Info' && fields.length === 2 && fields.includes('rowid') && fields.includes('CheckState')
}

class EnterpriseBackend extends ApiBackend {
  readonly initializationRequests: unknown[] = []
  candidateOwnerFailure: 'foreign' | 'missing' | null = null

  omitAuditCount = false
  replaceAuditReadbackKey = false
  loseInitializationReceipt = false
  assignNewRelationId = ''
  configCount: 'absent' | 'multiple' | null = null
  configReadbackFailure: 'no-count' | 'multiple' | 'missing' | 'wrong-key' | 'different-value' | 'failed' | 'hidden-field' | null = null
  protected override async executeRequest(request: RequestConfig): Promise<HttpResponse<unknown>> {
    if (request.url !== '/api/Enterprise/initEnt') {
      if (request.url === '/api/DataOperation/BatchTableOperateRequestByCRUD' && this.assignNewRelationId && Array.isArray(request.data)) {
        const data: unknown[] = structuredClone(request.data)
        for (const group of data) {
          if (!isRecord(group) || group['TableName'] !== 'enterprise_app_auth' || !isRecord(group['CrudModel'])) continue
          const rows = group['CrudModel']['Added']
          if (Array.isArray(rows) && isRecord(rows[0])) rows[0]['id'] = this.assignNewRelationId
        }
        request = {...request, data}
      }
      const response = await super.executeRequest(request)
      if (this.candidateOwnerFailure && request.url === '/api/DataOperation/GetData'
        && isRecord(response.data) && isRecord(response.data['Result']) && isRecord(response.data['Result']['data'])) {
        const rows = response.data['Result']['data']['Items']
        if (Array.isArray(rows) && isRecord(rows[0]) && rows[0]['rowid'] === 'APP-SECOND') {
          if (this.candidateOwnerFailure === 'foreign') rows[0]['EntId'] = 'E-FIRST'
          else delete rows[0]['EntId']
        }
      }
      if ((this.replaceAuditReadbackKey || this.omitAuditCount) && request.url === '/api/DataOperation/GetData' && isAuditReadback(request.data)
        && isRecord(response.data) && isRecord(response.data['Result']) && isRecord(response.data['Result']['data'])) {
        const rows = response.data['Result']['data']['Items']
        if (this.omitAuditCount) delete response.data['Result']['data']['Count']
        if (this.replaceAuditReadbackKey && Array.isArray(rows) && isRecord(rows[0])) rows[0]['rowid'] = 'E-FIRST'
      }
      if (this.configCount && request.url === '/api/DataOperation/GetData' && isRecord(response.data)
        && isRecord(response.data['Result']) && isRecord(response.data['Result']['data'])) {
        const data = response.data['Result']['data']
        if (Array.isArray(data['Items']) && data['Items'][0]?.['rowid'] === 'E-SECOND') {
          if (this.configCount === 'absent') delete data['Count']
          else data['Count'] = 2
        }
      }
      if (this.configReadbackFailure && request.url === '/api/DataOperation/GetData'
        && this.reads.at(-1)?.table === 'Base_Enterprise_Info' && this.saves.some(item => item.table === 'Base_Enterprise_Info')
        && isRecord(response.data) && isRecord(response.data['Result']) && isRecord(response.data['Result']['data'])) {
        const result = response.data['Result']['data']
        const rows = result['Items']
        if (this.configReadbackFailure === 'failed') return {...response, data: {Code: 500, Message: '配置读取暂不可用', Result: null}}
        if (this.configReadbackFailure === 'no-count') delete result['Count']
        if (this.configReadbackFailure === 'multiple') result['Count'] = 2
        if (this.configReadbackFailure === 'missing') {result['Items'] = []; result['Count'] = 0}
        if (Array.isArray(rows) && isRecord(rows[0])) {
          if (this.configReadbackFailure === 'wrong-key') rows[0]['rowid'] = 'E-FIRST'
          if (this.configReadbackFailure === 'different-value') rows[0]['ent_config'] = '{"defaultApplicationId":"APP-FIRST"}'
          if (this.configReadbackFailure === 'hidden-field' && isRecord(rows[0]['lingma_sys_params'])) rows[0]['lingma_sys_params']['h'] = ['ent_config']
        }
      }
      return response
    }
    this.initializationRequests.push(request.params)
    if (this.loseInitializationReceipt) throw Error('原任务受理回执丢失')
    return Promise.resolve({status: 200, statusText: 'OK', headers: {}, data: {Code: 200, Type: 'success', Message: '初始化任务提交成功，请耐心等待'}})
  }
}

async function mountEnterpriseWorkspace(mode?: 'module', existingBackend?: EnterpriseBackend, relationKeyType?: 'int') {
  const {Base_Enterprise_Info: enterpriseRows, Base_AppSystemList: applicationRows, ...other} = scenario.tables
  pagedata[scenarioId] = JSON.stringify({
    ...scenario, tables: {enterpriseRows, applicationRows, ...other},
    viewCascades: scenario.viewCascades.map(cascade => ({...cascade, parentTable: 'applicationRows'})),
  })
  api.reset({
    Base_Enterprise_Info: [
      {rowid: 'E-FIRST', CName: '甲企业', ShortName: 'FIRST', loginPolicy: 'OPEN', ent_config: '{}'},
      {rowid: 'E-SECOND', CName: '乙企业', ShortName: 'SECOND', CheckState: '0', loginPolicy: 'OPEN', ent_config: '{}'},
    ],
    Base_AppSystemList: [
      {rowid: 'APP-FIRST', EntId: 'E-FIRST', EntShortName: 'FIRST', AppName: '甲企业应用', AppType: '4'},
      {rowid: 'APP-SECOND', EntId: 'E-SECOND', EntShortName: 'SECOND', AppName: '乙企业应用', AppType: '4'},
    ],
    enterprise_app_auth: [{id:'AUTH-SECOND', enterprise_id:'E-SECOND', app_id:'APP-FIRST', authorized:mode==='module'?1:0}],
    Base_NavigationInfo: [{rowid:'PARENT', SysId:'APP-FIRST', prowid:'000000', FunName:'夹具根模块'},
      {rowid:'CHILD', SysId:'APP-FIRST', prowid:'PARENT', FunName:'夹具子模块'}],
    enterprise_module_auth: [{id:'MODULE-SECOND',enterprise_id:'E-SECOND',nav_id:'CHILD',parent_nav_id:'PARENT',authorized:1},
      {id:'MODULE-OTHER',enterprise_id:'E-FIRST',nav_id:'CHILD',parent_nav_id:'PARENT',authorized:1}],
    entCheckState: [], login_policy: [{rowid: 'POLICY-1', val: 'OPEN', txt: '开放', ordIdx: 1}],
  })
  const backend = existingBackend ?? new EnterpriseBackend()
  if (!existingBackend) backend.records = api.state.http.records
  backend.primaryKeys['enterprise_app_auth'] = 'id'
  backend.primaryKeys['enterprise_module_auth'] = 'id'
  api.state.http = backend
  const computedColumns = new Map(Object.values(scenario.tables).flatMap(table => 'modelBinding' in table && 'columns' in table
    ? [[table.modelBinding.modelName, new Set(table.columns.map(column => column.name))] as const] : []))
  api.service.readModelBatch.mockImplementation(async ({dataSpaceId, metaNames}: {dataSpaceId: string; metaNames: string[]}) =>
    models(dataSpaceId).filter(model => metaNames.includes(model.metaName)).map(model => ({...model,
      primaryKey: backend.primaryKeys[model.metaName] ?? model.primaryKey, fields: model.fields.filter(field => !computedColumns.get(model.metaName)?.has(field.name)).map(field => ({...field,
        primaryKey:field.name===(backend.primaryKeys[model.metaName]??model.primaryKey),
        type:model.metaName==='enterprise_app_auth' && (field.name==='authorized' || (field.name==='id' && relationKeyType==='int')) ? 'int' : field.type}))})))
  api.state.runtime = new DataSpaceRuntimeApi({http: api.state.http, readScope: catalogScope})
  const path = '/platform/features/application/enterprise-regist-manager/ui/enterprise-regist-manager-page'
  const router = createRouter({history: createMemoryHistory(), routes: [
    {path, component: EnterprisePage, meta: {blueprintScenarioId: scenarioId, nodeId: scenarioId, systemPageIdentityState: 'resolved'}},
  ]})
  let runtime: PageRuntime | undefined
  const load = PageRuntime.prototype.load
  vi.spyOn(PageRuntime.prototype, 'load').mockImplementation(function(this: PageRuntime) {
    runtime = this
    return load.call(this)
  })
  registerAllRenderers()
  const stubs = {...originalStubs}
  for (const key of ['el-button', 'el-table', 'el-table-column', 'SparkComponentRenderer', 'spark-component-renderer']) delete stubs[key]
  config.global.stubs = stubs
  vi.stubGlobal('ResizeObserver', class {observe() {} unobserve() {} disconnect() {}})
  await router.push(path)
  wrapper = mount(withTestPageService(RouterView, router), {
    attachTo: document.body, global: {stubs: {transition: false}, plugins: [router, ElementPlus, Spark.createPlugin()]},
  })
  await vi.waitFor(async () => {
    await flushPromises()
    expect(wrapper?.text()).toContain('乙企业')
  }, {timeout: 10000})
  const row = wrapper.findAll('.el-table__body tr').find(item => item.text().includes('乙企业'))
  if (!runtime || !row) throw Error('未打开入驻工作区')
  return {row, runtime, backend}
}

async function clickDialogAction(label: string): Promise<void> {
  await vi.waitFor(() => {
    const button = [...document.body.querySelectorAll('button')].find(item => item.textContent?.trim() === label)
    if (!button || button.disabled) throw Error(`弹窗动作未就绪 ${label}`)
    button.click()
  })
  await flushPromises()
}

export {api, authentication, wrapper, scenarioId, isAuditReadback, mountEnterpriseWorkspace, clickDialogAction}

/** 授权页用例按展示文本定位待断言行，关系身份仍由业务行键核对。 */
export function authorizationTableRow(text: string): HTMLTableRowElement | undefined {
  return [...document.body.querySelectorAll<HTMLTableRowElement>('.el-table__body tr')].find(row => row.textContent?.includes(text))
}
