import {flushPromises, mount} from '@vue/test-utils'
import {defineComponent, h} from 'vue'
import {createMemoryHistory, createRouter} from 'vue-router'
import {Spark} from '@spark-appworks/spark-component'
import {SystemPageIdentityPool} from '../../../../packages/spark-app/src/router/system-page-identity/system-page-identity-pool'
import {useFeaturePageRuntime} from '@/views/features/shared/runtime/use-feature-page-runtime'
import {expect, it, vi} from 'vitest'
import {DataSpaceFixtureHttpClient, connectedView} from './runtime-api.fixture'

const nativeLoader = vi.hoisted(() => vi.fn())
vi.mock('@/platform-adapters/data-space/runtime', async importOriginal => ({
  ...await importOriginal<typeof import('@/platform-adapters/data-space/runtime')>(),
  loadLowcodeRuntimeScenario: nativeLoader,
}))

it.each([
  ['edit','discard'],['remove','discard'],['edit','revoked'],['remove','revoked'],
] as const)('preserves the original native runtime for retained %s intent before %s',async (operation, exit)=>{
  const http=new DataSpaceFixtureHttpClient()
  const {ds,view}=connectedView(http)
  nativeLoader.mockReset()
  nativeLoader.mockResolvedValue(ds)
  let awaitingReadback = false
  let feature!:ReturnType<typeof useFeaturePageRuntime>
  const page = defineComponent({setup(){
    feature=useFeaturePageRuntime({scenarioId:'FORM-1',modelName:'Payroll',viewId:'list',componentType:'native-receipt',title:'Payroll',
      preserveRuntime:()=>awaitingReadback})
    return()=>h('main')
  }})
  const path='/apps/APP-A/native-receipt'
  const router=createRouter({history:createMemoryHistory(),routes:[{path,component:page,meta:{
    nodeId:'formal-node',blueprintScenarioId:'FORM-1',systemPageIdentityState:'resolved',
  }}]})
  await router.push(path)
  const pool=new SystemPageIdentityPool()
  const native=pool.get(router.currentRoute.value,{scope:'application',projectId:'APP-A',nodeId:'formal-node',
    path,pageId:'formal-node',title:'Payroll',explicitQuery:{},component:page,blueprintScenarioId:'FORM-1'})
  const wrapper=mount(native.view,{global:{plugins:[router,Spark.createPlugin()]}})
  let originalUnmounted=false
  let release=()=>{}
  try {
    await vi.waitFor(()=>expect(feature.ready.value, feature.error.value).toBe(true))
    const runtime=feature.session.runtime
    if (!runtime) throw new Error('Original native runtime missing')
    awaitingReadback = true
    expect(runtime.isDirty).toBe(false)
    await feature.loadCurrentRoute()
    expect(feature.reloadBlocked.value).toBe(true)
    expect(native.isDirty).toBe(true)
    expect(()=>pool.close(native.instanceId)).toThrow('待核验')
    expect(()=>pool.assertClean()).toThrow('待核验')
    expect(pool.getById(native.instanceId)?.isDirty).toBe(true)
    awaitingReadback = false
    expect(native.isDirty).toBe(false)
    expect(()=>pool.assertClean()).not.toThrow()
    const original=view.queryContext
    const draft=await view.addRow({salary:200})
    if ('success' in draft) throw new Error('Fixture create failed')
    const id=view.getPkKey(draft)
    if(id===undefined)throw new Error('Missing temporary key')
    http.saveResult={maplistadd:[{physical:[{rowid:'ROW-2',salary:210}]}]}
    http.saveGate=new Promise<void>(resolve=>{release=resolve})
    const started=new Promise<void>(resolve=>{http.saveStarted=resolve})
    const save=Promise.allSettled([ds.saveChanges({views:[{tableName:view.tableName,viewId:view.viewId,ids:[id]}]})])
    try {
      await Promise.race([started, save.then(([result]) => {
        if (result?.status === 'rejected') throw result.reason
        throw Error('Expected the original write to reach its owner')
      })])
      expect(()=>pool.close(native.instanceId)).toThrow('正在提交')
      expect(()=>pool.assertClean()).toThrow('正在提交')
      if (operation==='edit') await view.editRowById(id,{salary:250})
      else await view.removeRow(id)
      view.queryContext={...original,successor:true}
      view.queryContext=original
    } finally {release(); await save}
    expect(ds.saveJournal.views).toMatchObject([{state: 'applied', confirmedCount: 1}])
    expect(runtime.isDirty).toBe(true)
    expect(native.isDirty).toBe(true)
    expect(()=>pool.close(native.instanceId)).toThrow('未保存')
    expect(()=>pool.assertClean()).toThrow('未保存')
    await feature.loadCurrentRoute()
    expect(feature.reloadBlocked.value).toBe(true)
    expect(feature.session.runtime).toBe(runtime)
    expect(runtime.destroyed).toBe(false)
    expect(http.saveRequests).toHaveLength(1)
    if (exit==='discard') {
      http.result = {primaryKeyField: 'rowid', data: {Count: 1, Items: [
        {rowid: 'ROW-2', salary: 210, lingma_sys_key: 'REOPENED-ROW', lingma_sys_params: {e: ['salary'], d: true}},
      ]}}
      expect((await view.requestRefresh({defer: false})).refreshStatus).toBe('read')
      expect(native.isDirty).toBe(true)
      expect(() => pool.close(native.instanceId)).toThrow('未保存')
      expect(view.discardPendingChanges()).toBe(1)
      expect(pool.close(native.instanceId)).toBe(true)
    } else {
      expect(pool.reset()).toBe(true)
      expect(pool.getById(native.instanceId)).toBeUndefined()
      wrapper.unmount()
      originalUnmounted=true
      expect(runtime.destroyed).toBe(true)
      const freshHttp=new DataSpaceFixtureHttpClient()
      freshHttp.result={primaryKeyField:'rowid',data:{Count:1,Items:[
        {rowid:'ROW-2',salary:210,lingma_sys_key:'FRESH-ROW',lingma_sys_params:{r:['salary','rowid'],e:['salary'],d:true}},
      ]}}
      const fresh=connectedView(freshHttp)
      nativeLoader.mockResolvedValue(fresh.ds)
      await router.push(path)
      const reopened=pool.get(router.currentRoute.value,{scope:'application',projectId:'APP-A',nodeId:'formal-node',
        path,pageId:'formal-node',title:'Payroll',explicitQuery:{},component:page,blueprintScenarioId:'FORM-1'})
      const reopenedWrapper=mount(reopened.view,{global:{plugins:[router,Spark.createPlugin()]}})
      try {
        await vi.waitFor(()=>expect(feature.ready.value, feature.error.value).toBe(true))
        expect(feature.session.runtime).not.toBe(runtime)
        expect(fresh.view.rows.find(row => fresh.view.getPkKey(row) === 'ROW-2')).toMatchObject({salary:210})
        expect(fresh.view.getEditingPatch('ROW-2')).toBeUndefined()
        expect(fresh.view.dirtyTracking.isPendingDelete('ROW-2')).toBe(false)
        expect(reopened.isDirty).toBe(false)
        expect(freshHttp.saveRequests).toHaveLength(0)
      } finally {reopenedWrapper.unmount()}
    }
  } finally {release();if (!originalUnmounted) wrapper.unmount();await flushPromises();pool.reset()}
})
