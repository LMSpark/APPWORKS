import { flushPromises, mount } from '@vue/test-utils'
import { defineComponent, h, markRaw } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'
import { describe, expect, it, vi } from 'vitest'
import { Spark, SparkPageRenderer } from '@spark-appworks/spark-component'
import { PageRuntime, PageTool } from '@spark-appworks/spark-project-model'
import { isRecord } from '@spark-appworks/spark-utils'

const routeSnapshot = {path:'/pages/test',fullPath:'/pages/test',name:'test',params:{},query:{},hash:''}

describe('static page dialog navigation', () => {
  it.each(['confirm','cancel','close','reload','replace','unmount'])('routes a dialog result only to its original page across %s', async mode => {
    const router = createRouter({history:createMemoryHistory(), routes:['/pages/test','/accepted','/cancelled'].map(path=>({
      path, component:defineComponent({render:()=>h('div')}),
    }))})
    await router.push('/pages/test')
    const runtimes: PageRuntime[] = []
    const loadScenario = vi.fn()
    let finish!: (choice: boolean | string) => void
    const confirm = vi.fn(() => new Promise<boolean | string>(resolve => {finish = resolve}))
    const makePage = () => {
      const tool = markRaw(new PageTool({pageId:'dialog'}))
      tool.hydrateFileText('rule.json', JSON.stringify([
        {type:'button',props:{class:'open-confirm',onClick:{action:'confirm',message:'继续？',
          onConfirm:{action:'navigate',path:'/accepted'},onCancel:{action:'navigate',path:'/cancelled'}}},children:['继续']},
      ]))
      tool.hydrateFileText('script.js','')
      tool.hydrateFileText('style.css','')
      tool.markLoaded()
      const runtime = markRaw(new PageRuntime({tool,scenarioIds:[],loadScenario}))
      runtimes.push(runtime)
      return runtime
    }
    const wrapper = mount(SparkPageRenderer,{props:{pageRuntime:makePage(),routeSnapshot,
      confirmService:{confirm,alert:async()=>undefined}},global:{stubs:{SparkComponentRenderer:false,'spark-component-renderer':false},plugins:[Spark.createPlugin(),router]}})
    try {
      await flushPromises()
      await wrapper.get('.open-confirm').trigger('click')
      expect(confirm).toHaveBeenCalledOnce()
      if (mode === 'unmount') wrapper.unmount()
      if (mode === 'replace') await wrapper.setProps({pageRuntime:makePage()})
      if (mode === 'reload') {
        const exposed = wrapper.vm.$.exposed
        if (!isRecord(exposed)) throw Error('missing page methods')
        if (typeof exposed['reload'] !== 'function') throw Error('missing reload')
        await exposed['reload']()
      }
      const push = vi.spyOn(router,'push')
      finish(mode === 'close' ? 'close' : mode !== 'cancel')
      await flushPromises()
      if (['confirm','cancel','close'].includes(mode)) {
        const expected = mode === 'confirm' ? '/accepted' : '/cancelled'
        expect(push).toHaveBeenCalledExactlyOnceWith(expected)
        expect(router.currentRoute.value.path).toBe(expected)
      } else expect(push).not.toHaveBeenCalled()
      expect(loadScenario).not.toHaveBeenCalled()
    } finally {
      if (mode !== 'unmount') wrapper.unmount()
      for (const runtime of runtimes) if (!runtime.destroyed) runtime.dispose()
    }
  })
})
