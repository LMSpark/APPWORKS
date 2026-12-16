import {expect, it, vi} from 'vitest'
import {executeActionDescriptor} from '../../../packages/spark-component/src/page/actions/action-executor'
import {navigationFixture} from './zero-code-events.fixture'
import {createMemoryHistory,createRouter} from 'vue-router'
import {buildActionRouter} from '../../../packages/spark-component/src/page/services/providePageRuntimeServices'

it.each(['original', 'query', 'router', 'field', 'cursor'])('reports a navigation rejection only to its original target (%s)', async mode => {
  const {ds, view, router, ctx, service} = await navigationFixture('Bob')
  try {
    const row = view.rows[1]!
    router.push.mockImplementation(async () => {
      if (mode === 'query') await view.loadFromServer()
      if (mode === 'router') ctx.getRouter = () => ({push: vi.fn()})
      if (mode === 'field') row['name'] = 'changed'
      if (mode === 'cursor') view.setCurrentRowById(42)
      throw Error('无法打开原详情')
    })
    await executeActionDescriptor({action: 'navigate', path: '/ticket/{id}/{name}',
      then: {action: 'show-message', message: 'done'}}, ctx, {eventArgs: [row]})
    expect(router.push).toHaveBeenCalledExactlyOnceWith('/ticket/42/Bob')
    if (mode === 'original' || mode === 'cursor') {
      expect(service.showMessage).toHaveBeenCalledExactlyOnceWith(expect.stringContaining('无法打开原详情'), 'error')
    } else expect(service.showMessage).not.toHaveBeenCalled()
  } finally {ds.destroy()}
})

it.each(['replaced','stable'])('only continues the selected order on its original page registration (%s)',async mode=>{
  const {ds,view,ctx,service}=await navigationFixture('Bob')
  const router=createRouter({history:createMemoryHistory(),routes:[]})
  const route={name:'detail',path:'/ticket/:key',component:{render:()=>null}}
  router.addRoute(route)
  const original=router.resolve('/ticket/42').matched[0]
  router.beforeResolve(()=>{if(mode==='replaced')router.addRoute({...route})})
  const adapter=buildActionRouter(router)
  ctx.getRouter=()=>adapter
  try {
    await executeActionDescriptor({action:'navigate',path:'/ticket/{id}',
      then:{action:'show-message',message:'详情已打开'}},ctx,{eventArgs:[view.rows[1]]})
    expect(router.currentRoute.value.fullPath).toBe('/ticket/42')
    expect(router.currentRoute.value.matched[0]).toBe(original)
    expect(router.resolve('/ticket/42').matched[0]===original).toBe(mode==='stable')
    if(mode==='stable')expect(service.showMessage).toHaveBeenCalledExactlyOnceWith('详情已打开','info')
    else expect(service.showMessage).not.toHaveBeenCalled()
  } finally {ds.destroy()}
})
