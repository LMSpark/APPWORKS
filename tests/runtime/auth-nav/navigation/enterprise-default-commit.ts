import {expect, it, vi} from 'vitest'
import {mount} from '@vue/test-utils'
import {RouterView, type Router} from 'vue-router'
import type {RuntimePageNavigationReceipt} from '@spark-appworks/spark-app'
import {DataSet, DataSpaceRuntimeApi} from '@spark-appworks/spark-data'
import type {LowcodeApi} from '@/platform-adapters/api'
import * as enterprise from '@/platform-adapters/tenant/enterprise-catalog'
import * as applications from '@/platform-adapters/application-access/lowcode-application-catalog'
import {enterEnterpriseLanding} from '@/services/tenant/enterprise-landing'
import {ApiBackend} from '../../page/api-provider/api-provider.fixture'
import registration from '../../../../config/pages/application/enterprise-regist-manager/pagedata.json'
import {PAGE_TOOL_FILE_NAMES, type PageRuntime} from '@spark-appworks/spark-project-model'
import {replaceEnterpriseDefaultApplication} from '@/services/project/navigation/project-navigation-guard'

export async function readyReceipt(pageId: string, ruleJson = '[]'): Promise<RuntimePageNavigationReceipt> {
  async function digest(value: string) {
    const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value))
    return Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, '0')).join('')
  }
  const files = PAGE_TOOL_FILE_NAMES.map(fileName => ({fileName, version:1, text:fileName === 'rule.json' ? ruleJson : ''}))
  const text = '{"scenarioId":"SCENE","tables":{}}'
  const assertCurrent = () => {}
  return {state:'READY', files, assertCurrent, publication:{publicationRef:'published', assertCurrent, manifest:{
    schemaVersion:1, pageId, scenarioIds:['SCENE'], sourceRevision:'proof',
    files:await Promise.all(files.map(async file => ({fileName:file.fileName, version:file.version, sha256:await digest(file.text)}))),
    pagedata:[{scenarioId:'SCENE', version:1, fileName:'1__pagedata.json', sourceRevision:'proof', text, sha256:await digest(text)}],
  }}}
}

type OpenLogin = (assembled: (data: DataSet) => void) => Promise<{
  router: Router
  dynamic: {getPageRuntimeNames(): readonly string[]; disposePageRuntimes(): void}
  mountedRuntime: (runtime: PageRuntime) => void
  reportRecovery: (cause: unknown) => void
}>

/** 复用正式路由守卫与首页准备流程，检查自动落点提交前的最后一次企业配置读取。 */
export function registerDefaultCommitCases(open: OpenLogin, currentApplication: () => string | null | undefined, startSession: () => LowcodeApi) {
  it('keeps the retired catalog neutral until the default application has passed its final configuration check', async () => {
    const {router, dynamic, mountedRuntime} = await open(() => {})
    await router.push('/apps/homepage/app-list')
    const wrapper = mount(RouterView, {global:{plugins:[router]}})
    let release = () => {}
    const hold = new Promise<void>(resolve => {release = resolve})
    const verify = vi.fn().mockResolvedValueOnce(undefined).mockImplementationOnce(() => hold)
    const opening = replaceEnterpriseDefaultApplication(router,'APP-B',verify)
    try {
      await vi.waitFor(() => expect(verify).toHaveBeenCalledTimes(2))
      expect(router.currentRoute.value.path).toBe('/apps/homepage/app-list')
      expect(router.currentRoute.value.meta['nodeId']).toBeUndefined()
      expect(mountedRuntime).not.toHaveBeenCalled()
      expect(wrapper.find('[role="alert"]').exists()).toBe(false)
      expect(wrapper.get('[role="status"]').text()).toContain('正在切换应用')
      release()
      await opening
      expect(router.currentRoute.value.path).toBe('/apps/APP-B/__page/FIRST')
      expect(mountedRuntime).toHaveBeenCalledOnce()
      expect(wrapper.find('.system-page-identity-switching').exists()).toBe(false)
    } finally {
      release()
      await opening
      wrapper.unmount()
      dynamic.disposePageRuntimes()
    }
  })

  it.each(['stable','rebound','cleared','hidden','removed'])('reads the original enterprise catalog through page commit: %s', async mode => {
    const backend = new ApiBackend()
    const model = registration.tables.Base_Enterprise_Info
    const {modelName,modelId} = model.modelBinding
    const active = {rowid:'TENANT-1', ShortName:'acme', ent_config:'{"defaultApplicationId":"APP-B"}'}
    const other = {...active,rowid:'TENANT-2',ent_config:'{"defaultApplicationId":"APP-A"}'}
    backend.records[modelName] = [other, active]
    const assembled: DataSet[] = []
    const {router,dynamic,mountedRuntime,reportRecovery} = await open(data => {
      assembled.push(data)
      if (mode === 'rebound') active.ent_config = '{"defaultApplicationId":"APP-A"}'
      if (mode === 'cleared') active.ent_config = '{}'
      if (mode === 'hidden') backend.hiddenFields[modelName] = ['ent_config']
      if (mode === 'removed') backend.records[modelName] = [other]
    })
    const api = startSession()
    const columns = model.views.tenantEnterprise.queryConfig.fields.map(name => ({name,type:'string' as const,isPrimaryKey:name === 'rowid'}))
    const ds = DataSet.fromJson({scenarioId:registration.scenarioId,tables:{[modelName]:{
      modelBinding:model.modelBinding,columns,views:{default:{autoLoad:false},tenantEnterprise:JSON.parse(JSON.stringify(model.views.tenantEnterprise))},
    }}})
    const view = ds.getView(modelName,'tenantEnterprise')!
    const runtime = new DataSpaceRuntimeApi({http:backend,readScope:() => api.readAuthenticatedRequestScope()})
    runtime.bindModelView(view,{id:modelId,name:modelName,metaName:modelName,sourceName:modelName,
      sourceId:'DATABASE',sourceType:'table',primaryKey:'rowid',businessMain:false,raw:{},
      fields:columns.map(({name})=>({id:name,modelId,name,canonicalName:name,
        type:'varchar',description:name,primaryKey:name==='rowid',output:true,computed:false,order:0,orderType:'',raw:{}})),
    })
    const reads: unknown[] = []
    backend.interceptors.request.use({onRequest(request) {
      reads.push([view.queryContext['enterpriseId'], currentApplication(),request.headers?.['X-AppId']])
      return request
    }})
    const catalog = vi.spyOn(enterprise,'loadLowcodeEnterpriseCatalog').mockResolvedValue(ds)
    const lookup = vi.spyOn(applications,'findLowcodeApplicationById').mockResolvedValue({
      id:'APP-B', name:'工单', code:'B', description:'', appType:'4', enterpriseId:'OWNER-1', enterpriseShortName:'owner', isDefault:false,
    })
    const wrapper = mount(RouterView,{global:{plugins:[router]}})
    const showMessage = vi.fn()
    try {
      await enterEnterpriseLanding({router,ui:{showMessage}})
      expect(reads,JSON.stringify(showMessage.mock.calls)).toEqual([
        ['TENANT-1',null,undefined], ['TENANT-1',null,undefined], ['TENANT-1','APP-B',undefined],
      ])
      expect(catalog).toHaveBeenCalledOnce()
      expect(lookup).toHaveBeenCalledExactlyOnceWith('APP-B',expect.any(Function))
      expect(backend.saves).toHaveLength(0)
      expect(other.ent_config).toBe('{"defaultApplicationId":"APP-A"}')
      expect(ds.destroyed).toBe(true)
      expect(assembled).toHaveLength(1)
      if (mode === 'stable') {
        expect(router.currentRoute.value.fullPath).toBe('/apps/APP-B/__page/FIRST?scenarioId=SCENE')
        expect(mountedRuntime).toHaveBeenCalledOnce()
        expect(assembled[0]?.destroyed).toBe(false)
        expect(reportRecovery).not.toHaveBeenCalled()
      } else {
        expect(router.currentRoute.value.path).toBe('/apps/homepage/app-list')
        expect(currentApplication()).toBeNull()
        expect(mountedRuntime).not.toHaveBeenCalled()
        expect(assembled[0]?.destroyed).toBe(true)
        expect(reportRecovery).toHaveBeenCalledOnce()
      }
    } finally {
      wrapper.unmount()
      dynamic.disposePageRuntimes()
      catalog.mockRestore()
      lookup.mockRestore()
      if (!ds.destroyed) ds.destroy()
    }
  })

  it.each(['APP-A', '', 'unreadable'])('rechecks the configured application after page assembly when changed to %s', async next => {
    let configured = 'APP-B'
    const verify = vi.fn(async () => {
      if (configured === 'unreadable') throw Error('无权读取企业配置')
      if (configured !== 'APP-B') throw Error('企业默认项目已变更')
    })
    const assembled: DataSet[] = []
    const {router, dynamic, mountedRuntime, reportRecovery} = await open(data => {
      assembled.push(data)
      configured = next
    })
    const wrapper = mount(RouterView, {global:{plugins:[router]}})
    try {
      await replaceEnterpriseDefaultApplication(router,'APP-B',verify)
      expect(router.currentRoute.value.path).toBe('/apps/homepage/app-list')
      expect(currentApplication()).toBeNull()
      expect(mountedRuntime).not.toHaveBeenCalled()
      expect(assembled).toHaveLength(1)
      expect(assembled[0]?.destroyed).toBe(true)
      expect(dynamic.getPageRuntimeNames()).toEqual([])
      expect(verify).toHaveBeenCalledTimes(2)
      expect(reportRecovery).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
        message:next === 'unreadable' ? '无权读取企业配置' : '企业默认项目已变更',
      }))
    } finally {wrapper.unmount(); dynamic.disposePageRuntimes()}
  })

  it.each(['changed','unchanged'])('does not override manual navigation during final configuration read: %s', async mode => {
    const {router, dynamic, reportRecovery} = await open(() => {})
    let release = () => {}
    const held = new Promise<void>(resolve => {release = resolve})
    const verify = vi.fn().mockResolvedValueOnce(undefined).mockImplementationOnce(async () => {
      await held
      if (mode === 'changed') throw Error('企业默认项目已变更')
    })
    const automatic = replaceEnterpriseDefaultApplication(router,'APP-B',verify)
    try {
      await vi.waitFor(() => expect(verify).toHaveBeenCalledTimes(2))
      await router.push('/apps/APP-B/__page/SECOND?scenarioId=SCENE&manual=1')
    } finally {release()}
    await automatic
    expect(router.currentRoute.value.fullPath).toBe('/apps/APP-B/__page/SECOND?scenarioId=SCENE&manual=1')
    expect(currentApplication()).toBe('APP-B')
    expect(reportRecovery).not.toHaveBeenCalled()
    dynamic.disposePageRuntimes()
  })
}
