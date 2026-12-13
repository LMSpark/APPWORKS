import {expect, it, vi} from 'vitest'
import {ref} from 'vue'
import {createMemoryHistory, createRouter} from 'vue-router'
import {PageRuntime} from '@spark-appworks/spark-project-model'
import {buildPageContext} from '../../page/context/buildPageContext'
import {buildPageService} from '../../page/services/buildPageService'

it('exposes only declared page inputs and expires the script context on abort', async () => {
  const loadScenario=vi.fn()
  const runtime=new PageRuntime({pageId:'orders',scenarioIds:['S'],deferredScenarioIds:['S'],loadScenario,
    scenarioInputs:{S:{shared:'shared'}},viewInputs:{'S@Order@list':{status:'open'}},
    nodeInputs:{declarations:{expanded:{type:'boolean',defaultValue:false}},args:{}}})
  await runtime.load()
  const controller=new AbortController()
  const router=createRouter({history:createMemoryHistory(),routes:[]})
  const context=buildPageContext({pageRuntime:runtime,signal:controller.signal,pageContainer:ref(null),
    pageRoute:{path:'/',fullPath:'/',name:null,params:{},query:{expanded:'true'},hash:''},pageService:buildPageService(router)})
  expect(context.$page.inputs).toEqual({expanded:false})
  expect(Object.isFrozen(context.$page.inputs)).toBe(true)
  expect(loadScenario).not.toHaveBeenCalled()
  controller.abort()
  expect(()=>context.$page.inputs).toThrow('PAGE_RUNTIME_STALE')
  runtime.dispose()
})
