import { flushPromises, mount } from '@vue/test-utils'
import { defineComponent, h, KeepAlive, markRaw, ref } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'
import { describe, expect, it, vi } from 'vitest'
import { Spark, SparkPageRenderer } from '@spark-appworks/spark-component'
import { PageRuntime, PageTool } from '@spark-appworks/spark-project-model'
import { isRecord } from '@spark-appworks/spark-utils'

const routeSnapshot = {path:'/pages/test',fullPath:'/pages/test',name:'test',params:{},query:{},hash:''}

describe('static page dialog navigation', () => {
  it.each(['confirm','cancel','close','reload','replace','unmount','background','return','return-cancel','sequence'])('routes a dialog result only to its original page across %s', async mode => {
    const router = createRouter({history:createMemoryHistory(), routes:['/pages/test','/accepted','/cancelled'].map(path=>({
      path, component:defineComponent({render:()=>h('div')}),
    }))})
    await router.push('/pages/test')
    const runtimes: PageRuntime[] = []
    const loadScenario = vi.fn()
    let finish!: (choice: boolean | string) => void
    const confirm = vi.fn(() => new Promise<boolean | string>(resolve => {finish = resolve}))
    const cached = ['background','return','return-cancel','sequence'].includes(mode)
    const visible = ref(true)
    const makePage = () => {
      const tool = markRaw(new PageTool({pageId:'dialog'}))
      const dialog = {action:'confirm',message:'继续？',
        onConfirm:{action:'navigate',path:'/accepted'},onCancel:{action:'navigate',path:'/cancelled'}}
      const onClick = mode === 'sequence' ? [{action:'confirm',message:'继续？'},dialog] : dialog
      tool.hydrateFileText('rule.json', JSON.stringify([
        {type:'button',props:{class:'open-confirm',onClick},children:['继续']},
      ]))
      tool.hydrateFileText('script.js','')
      tool.hydrateFileText('style.css','')
      tool.markLoaded()
      const runtime = markRaw(new PageRuntime({tool,scenarioIds:[],loadScenario}))
      runtimes.push(runtime)
      return runtime
    }
    const props = {pageRuntime:makePage(),routeSnapshot,confirmService:{confirm,alert:async()=>undefined}}
    const tabs = defineComponent({inheritAttrs:false,setup:()=>()=>h(KeepAlive,null,{
      default:()=>visible.value ? h(SparkPageRenderer,props) : null,
    })})
    const wrapper = mount(cached ? tabs : SparkPageRenderer,{props,global:{stubs:{SparkComponentRenderer:false,'spark-component-renderer':false},plugins:[Spark.createPlugin(),router]}})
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
      if (cached) {
        visible.value = false
        await flushPromises()
        if (mode !== 'background') {
          visible.value = true
          await flushPromises()
        }
      }
      const push = vi.spyOn(router,'push')
      finish(mode === 'close' ? 'close' : !['cancel','return-cancel'].includes(mode))
      await flushPromises()
      if (['confirm','cancel','close'].includes(mode)) {
        const expected = mode === 'confirm' ? '/accepted' : '/cancelled'
        expect(push).toHaveBeenCalledExactlyOnceWith(expected)
        expect(router.currentRoute.value.path).toBe(expected)
      } else expect(push).not.toHaveBeenCalled()
      if (cached) {
        expect(confirm).toHaveBeenCalledOnce()
        visible.value = true
        await flushPromises()
        expect(props.pageRuntime.destroyed).toBe(false)
        await wrapper.get('.open-confirm').trigger('click')
        expect(confirm).toHaveBeenCalledTimes(2)
        finish(true)
        await flushPromises()
        if (mode === 'sequence') {
          expect(confirm).toHaveBeenCalledTimes(3)
          finish(true)
          await flushPromises()
        }
        expect(push).toHaveBeenCalledExactlyOnceWith('/accepted')
      }
      expect(loadScenario).not.toHaveBeenCalled()
    } finally {
      if (mode !== 'unmount') wrapper.unmount()
      for (const runtime of runtimes) if (!runtime.destroyed) runtime.dispose()
    }
  })
})
