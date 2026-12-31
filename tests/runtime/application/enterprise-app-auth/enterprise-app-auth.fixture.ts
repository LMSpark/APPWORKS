import {expect, vi} from 'vitest'
import {flushPromises} from '@vue/test-utils'
import type {DataSpaceDesignApi} from '@/platform-adapters/api'
import { DataSpaceRuntimeApi, isDataRow, type DataRow } from '@spark-appworks/spark-data'
import type {HttpResponse, RequestConfig} from '@spark-appworks/spark-utils'
import myRequests from '../../../../config/pages/application/enterprise-app-auth/my-requests/pagedata.json'
import apply from '../../../../config/pages/application/enterprise-app-auth/apply/pagedata.json'
import review from '../../../../config/pages/application/enterprise-app-auth/review/pagedata.json'
import {ApiBackend, createApiService} from '../../page/api-provider/api-provider.fixture'

export const MY = '47DA54EA853C8780976D43CF2369B096', APPLY = '02215DFBCA2079FBC076CEF7D91FBF6E', REVIEW = 'C06D41607B6258106F35A0A319B71804'
export const BASE = '/features/application/enterprise-app-auth-application/ui'
type PagedataFilter = Readonly<{field?: string; filters?: readonly PagedataFilter[]}>
type PagedataTables = Readonly<{tables: Record<string, {
  modelBinding: {modelId: string; modelName: string}
  columns?: readonly {name: string}[]
  views: Record<string, {scopeFilter?: PagedataFilter; queryConfig: {fields: readonly string[]}}>
}>}>
const configs: Readonly<Record<string, PagedataTables>> = {[MY]: myRequests, [APPLY]: apply, [REVIEW]: review}
export const pagedataText: Record<string, string> = Object.fromEntries(Object.entries(configs).map(([id, value]) => [id, JSON.stringify(value)]))
type FormalModel = Awaited<ReturnType<DataSpaceDesignApi['readModel']>>

/** 与线上正式模型一致：授权表主键 id；两份字典无正式主键。 */
const dictionaries = new Set(['app_auth_status', 'app_request_type'])

function filterFields(filter: PagedataFilter | undefined): string[] {
  if (!filter) return []
  return filter.filters ? filter.filters.flatMap(filterFields) : filter.field ? [filter.field] : []
}

/** 正式模型字段取各视图投影与常驻范围字段，排除场景计算列。 */
export function formalModels(scenarioId: string): FormalModel[] {
  const config = configs[scenarioId]
  if (!config) return []
  return Object.entries(config.tables).map(([name, table]) => {
    const computed = new Set((table.columns ?? []).map(column => column.name))
    const dictionary = dictionaries.has(name)
    const pk = dictionary ? '' : name === 'enterprise_app_auth' ? 'id' : 'rowid', modelId = table.modelBinding.modelId
    const names = new Set([...(pk ? [pk] : []),
      ...Object.values(table.views).flatMap(view => [...view.queryConfig.fields, ...filterFields(view.scopeFilter)])])
    return {id: modelId, name, metaName: table.modelBinding.modelName, sourceType: dictionary ? '字典' : 'table', sourceId: 'DB', sourceName: name, primaryKey: pk,
      businessMain: false, raw: {}, fields: [...names].filter(field => !computed.has(field)).map((field, order) => ({id: `${modelId}-${field}`, modelId,
        name: field, canonicalName: field, primaryKey: field === pk, description: field, type: field === 'ordIdx' ? 'number' : 'string',
        output: true, computed: false, order, orderType: '', raw: {}}))}
  })
}

const auth = (id: string, values: Record<string, unknown>) => ({id, enterprise_id: 'E-ME', ent_shortname: 'ME', source_ent: 'OTHER',
  request_type: 'REQUEST', requested_at: '2026-11-01 10:00:00.0', review_comment: '', init_error: null, operator: 'U0', ...values})
export const seed = {
  enterprise_app_auth: [
    auth('A1', {app_id: 'APP-X', auth_status: 'PENDING', review_comment: '申请甲'}),
    auth('A2', {app_id: 'APP-Y', auth_status: 'REJECTED', review_comment: '不合适'}),
    auth('A3', {app_id: 'APP-Z', auth_status: 'FAILED', review_comment: '说明', init_error: '初始化超时'}),
    auth('A4', {app_id: 'APP-Y', auth_status: 'ACTIVE', request_type: 'GRANT'}),
    auth('R1', {enterprise_id: 'E-OTHER', ent_shortname: 'OTHER', source_ent: 'ME', app_id: 'APP-M', auth_status: 'PENDING', review_comment: '请批准'}),
    auth('R2', {enterprise_id: 'E-OTHER', ent_shortname: 'OTHER', source_ent: 'ME', app_id: 'APP-M', auth_status: 'ACTIVE'}),
    auth('R3', {enterprise_id: 'E-OTHER', ent_shortname: 'OTHER', source_ent: 'ME', app_id: 'APP-M', auth_status: 'PENDING', request_type: 'GRANT'}),
  ],
  Base_AppSystemList: [
    {rowid: 'APP-X', AppName: 'crm', AppDesc: '客户管理', publisher_ent: 'OTHER', app_status: 'PUBLISHED', Memo: '备注甲'},
    {rowid: 'APP-Y', AppName: 'erp', AppDesc: '资源计划', publisher_ent: 'OTHER', app_status: 'PUBLISHED', Memo: ''},
    {rowid: 'APP-Z', AppName: 'oa', AppDesc: '办公', publisher_ent: 'THIRD', app_status: 'PUBLISHED', Memo: ''},
    {rowid: 'APP-M', AppName: 'mine', AppDesc: '我的应用', publisher_ent: 'ME', app_status: 'PUBLISHED', Memo: ''},
    {rowid: 'APP-D', AppName: 'draft', AppDesc: '草稿应用', publisher_ent: 'OTHER', app_status: 'DRAFT', Memo: ''},
  ],
  Base_Enterprise_Info: [{rowid: 'E-ME', ShortName: 'ME', CName: '本企业'}, {rowid: 'E-OTHER', ShortName: 'OTHER', CName: '他企业'}],
  app_auth_status: ['PENDING:待审批', 'INITIALIZING:初始化中', 'ACTIVE:已生效', 'FAILED:初始化失败', 'REJECTED:已拒绝', 'CANCELLED:已取消', 'REVOKED:已撤销']
    .map((item, index) => {const [val, txt] = item.split(':'); return {rowid: `S${index}`, val, txt, ordIdx: index}}),
  app_request_type: [{rowid: 'T1', val: 'REQUEST', txt: '申请', ordIdx: 1}, {rowid: 'T2', val: 'GRANT', txt: '授权', ordIdx: 2}],
}

export const api = createApiService()
export const session = {enterprise: {id: 'E-ME', shortName: 'ME'}, identity: {enterpriseId: 'E-ME', userId: 'U1'}}

class AppAuthBackend extends ApiBackend {
  beforeDeclinedWrite?: () => Promise<void>
  /** 由本测试指定服务认定的关系，保留原传输新增内容用于断言。 */
  confirmRequest?: (row: DataRow) => DataRow

  protected override async executeRequest(request: RequestConfig): Promise<HttpResponse<unknown>> {
    const postpone = this.beforeDeclinedWrite
    if (request.url === '/api/DataOperation/BatchTableOperateRequestByCRUD' && postpone) {
      delete this.beforeDeclinedWrite
      await postpone()
      this.rejectNextSave = true
    }
    const previousSaveCount = this.saves.length
    const response = await super.executeRequest(request)
    if (!this.confirmRequest || request.url !== '/api/DataOperation/BatchTableOperateRequestByCRUD'
      || this.saves.length === previousSaveCount || !isDataRow(response.data)) return response
    const save = this.saves.at(-1), result = response.data['Result']
    const added = save?.table === 'enterprise_app_auth' ? save.added[0] : undefined
    const changed = save?.table === 'enterprise_app_auth' ? save.changed[0] : undefined
    const submitted = added ?? (changed?.['auth_status'] === 'APPROVED' ? changed : undefined)
    if (!submitted) return response
    const current = this.records['enterprise_app_auth']!.find(row => row['id'] === submitted['id'])
    const confirmed = this.confirmRequest(current ? {...current, ...submitted} : submitted)
    const records = this.records['enterprise_app_auth']!.filter(row => row['id'] !== submitted['id'] && row['id'] !== confirmed['id'])
    this.records['enterprise_app_auth'] = [...records, confirmed]
    if (!added || !isDataRow(result)) return response
    return {...response, data: {...response.data, Result: {...result, maplistadd: [{enterprise_app_auth: [confirmed]}]}}}
  }
}

/** 每个用例重建内存后端；三场景共用同一物理授权表。 */
export function resetEnterpriseAppAuthFixture(): AppAuthBackend {
  api.reset(structuredClone(seed))
  api.service.readModelBatch.mockImplementation(({dataSpaceId, metaNames}: {dataSpaceId: string; metaNames: string[]}) =>
    Promise.resolve(formalModels(dataSpaceId).filter(model => metaNames.includes(model.metaName))))
  const http = new AppAuthBackend()
  http.primaryKeys['enterprise_app_auth'] = 'id'
  http.records = structuredClone(seed)
  http.confirmRequest = row => row['auth_status'] === 'APPROVED' ? {...row, auth_status: 'INITIALIZING'} : row
  api.state.http = http
  api.state.runtime = new DataSpaceRuntimeApi({http, readScope: api.service.readRequestScope})
  return http
}

export async function settle(): Promise<void> {
  await vi.waitFor(async () => {
    await flushPromises()
    expect(document.body.textContent).not.toMatch(/正在(读取|装配)/)
  }, {timeout: 10000})
  await flushPromises()
}
export function buttons(label: string) {
  return [...document.body.querySelectorAll('button')].filter(button => button.textContent?.trim() === label)
}
export async function click(label: string, index = 0): Promise<void> {
  const button = buttons(label)[index]
  if (!button) throw new Error(`按钮不存在: ${label}`)
  button.click()
  await settle()
}
export async function typeInput(placeholder: string, value: string): Promise<void> {
  const input = document.body.querySelector<HTMLInputElement | HTMLTextAreaElement>(`[placeholder="${placeholder}"]`)
  if (!input) throw new Error(`输入框不存在: ${placeholder}`)
  input.value = value
  input.dispatchEvent(new Event('input'))
  await flushPromises()
}
