import { DataSpaceRuntimeApi } from '@spark-appworks/spark-data'
import {isRecord, type HttpResponse, type RequestConfig} from '@spark-appworks/spark-utils'
import organizationConfig from '../../../../config/pages/organization/organization-structure/pagedata.json?raw'
import userManagementNavConfig from '../../../../config/pages/organization/user-management-nav/pagedata.json?raw'
import personnelConfig from '../../../../config/pages/organization/hr-personnel-master/pagedata.json?raw'
import {ApiBackend, createApiService, models, pagedata} from '../../page/api-provider/api-provider.fixture'

export const USER_NAVIGATION = '1B7FD70E326717B8E4B611D0431FFCBA'
export const ORGANIZATION_SCENARIO = '4138A7C47ECB96EA85CA61A8A8B7191F'
export const PERSONNEL_SCENARIO = '4119F3A7046AA680AF67BBF02094EDE8'
export const NAV_ROLE_MODEL = 'view_topnav_user_role'
export const USER_PATH = '/features/organization/user-management/ui/user-management-page'
export const UNASSIGNED_MODEL = 'View_NoJobUsers'
export const api = createApiService()
pagedata[ORGANIZATION_SCENARIO] = organizationConfig
pagedata[USER_NAVIGATION] = userManagementNavConfig
pagedata[PERSONNEL_SCENARIO] = personnelConfig

class UserBackend extends ApiBackend {
  failNextTable = ''
  readonly unassignedScopes: RequestConfig['headers'][] = []

  protected override async executeRequest(request: RequestConfig): Promise<HttpResponse<unknown>> {
    if (typeof request.url === 'string' && request.url.startsWith('/api/FormDesign/menus/withPermissions/')) {
      const items = this.records['PermissionMenus'] ?? []
      const page = isRecord(request.data) ? request.data : {}
      const index = typeof page['index'] === 'number' ? page['index'] : 1
      const size = typeof page['size'] === 'number' ? page['size'] : items.length
      return {data: {Code: 200, Type: 'success', Result: {
        Count: items.length, Items: items.slice((index - 1) * size, index * size),
      }}, status: 200, statusText: 'OK', headers: {}}
    }
    const response = await super.executeRequest(request)
    if (request.url !== '/api/DataOperation/GetData') return response
    const own = this.reads.find(read => read.data === request.data)
    if (own?.table === UNASSIGNED_MODEL) this.unassignedScopes.push(request.headers)
    if (own?.table === this.failNextTable) {
      this.failNextTable = ''
      return {...response, data: {Code: 500, Message: '目录查询失败', Result: null}}
    }
    if (!isRecord(request.data) || !isRecord(request.data['PageParam'])
      || !isRecord(response.data) || !isRecord(response.data['Result'])
      || !isRecord(response.data['Result']['data']) || !Array.isArray(response.data['Result']['data']['Items'])) {
      throw new Error('人员夹具缺少正式分页请求或结果')
    }
    const page = request.data['PageParam']
    if (typeof page['index'] !== 'number' || typeof page['size'] !== 'number') throw new Error('人员夹具分页无效')
    const items = response.data['Result']['data']['Items']
    response.data['Result']['data']['Items'] = items.slice((page['index'] - 1) * page['size'], page['index'] * page['size'])
    return response
  }
}

export function resetUserFixture(): UserBackend {
  api.reset({})
  api.service.readModelBatch.mockImplementation(async ({dataSpaceId, metaNames}: {dataSpaceId: string; metaNames: string[]}) =>
    models(dataSpaceId).filter(model => metaNames.includes(model.metaName)).map(model => {
      if (model.metaName === UNASSIGNED_MODEL || model.metaName === NAV_ROLE_MODEL) {
        return {...model, sourceType: '数据库视图', primaryKey: '',
          fields: model.fields.filter(field => field.name !== 'rowid').map(field => ({...field, primaryKey: false}))}
      }
      if (model.metaName === 'defaultRole') {
        return {...model, sourceType: '字典', primaryKey: 'rowid'}
      }
      return model
    }))
  const http = new UserBackend()
  http.primaryKeys[UNASSIGNED_MODEL] = ''
  http.primaryKeys[NAV_ROLE_MODEL] = ''
  http.denyAdd.add(UNASSIGNED_MODEL)
  http.denyDelete.add(UNASSIGNED_MODEL)
  http.records[UNASSIGNED_MODEL] = Array.from({length: 13}, (_, index) => ({
    UserID: `FREE-${String(index + 1).padStart(2, '0')}`, UserName: index === 12 ? '伊宁' : `未分配人员${index + 1}`,
  }))
  http.records['View_UserDJAndDepCSR'] = Array.from({length: 14}, (_, index) => ({
    rowid: `dj-${index + 1}`,
    UserName: `人员${index + 1}`,
    UserID: `U${index + 1}`,
    DepName: index % 2 === 0 ? '机构甲' : '机构乙',
    DepID: index % 2 === 0 ? 'D1' : 'D2',
    JobID: `JOB-${index + 1}`,
    JobName: `岗位${index + 1}`,
  }))
  http.records['Base_DepartInfo'] = [
    {rowid: 'dep-1', DepID: 'D1', DepName: '机构甲'},
    {rowid: 'dep-2', DepID: 'D2', DepName: '机构乙'},
    {rowid: 'dep-empty', DepID: '', DepName: '空标识机构'},
  ]
  http.records[NAV_ROLE_MODEL] = [
    {userid: 'U1', FunName: '示例应用', UserName: '人员1', masterId: 'APP-AUTH-1'},
  ]
  http.records['defaultRole'] = [
    {rowid: 'DR-1', val: 'visible', txt: '可见（自动脱敏）', ordIdx: 1},
    {rowid: 'DR-2', val: 'edit', txt: '可见（页面默认功能）', ordIdx: 2},
    {rowid: 'DR-3', val: 'none', txt: '不可见（操作码）', ordIdx: 3},
  ]
  http.records['PermissionMenus'] = [
    {rowid: 'MENU-ROOT', prowid: '000000', FunName: '根功能', conid: 'SPACE-1', DefaultPermission: 'edit',
      permCodes: [{rowid: 'TAG-1', Nodetext: '查看', hasPermission: true, status: 1}]},
    {rowid: 'MENU-CHILD', prowid: 'MENU-ROOT', FunName: '子功能', conid: 'SPACE-1', DefaultPermission: 'none',
      permCodes: [{rowid: 'TAG-2', Nodetext: '编辑', hasPermission: false, status: 1}]},
  ]
  api.state.http = http
  api.state.runtime = new DataSpaceRuntimeApi({http, readScope: api.service.readRequestScope})
  return http
}
