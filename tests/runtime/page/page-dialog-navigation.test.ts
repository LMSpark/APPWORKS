import { flushPromises, mount } from '@vue/test-utils'
import { defineComponent, h, KeepAlive, markRaw, ref } from 'vue'
import { createMemoryHistory, createRouter } from 'vue-router'
import { describe, expect, it, onTestFinished, vi } from 'vitest'
import { DataSet, bindDataSetReadonlyCommandQuery, ensureDataSetResourceView } from '@spark-appworks/spark-data'
import { PAGE_RUNTIME_SERVICES, useSparkComponent, Spark, SparkPageRenderer, closeDisplaySelector, displaySelectorState } from '@spark-appworks/spark-component'
import {createTestPageService} from '../../support/helpers/page-service-host'
import { PageRuntime, PageTool } from '@spark-appworks/spark-project-model'
import { isRecord } from '@spark-appworks/spark-utils'

const routeSnapshot = {path:'/pages/test',fullPath:'/pages/test',name:'test',params:{},query:{},hash:''}

describe('page initialization dialogs', () => {
  it.each(['away', 'returned', 'closed', 'host-away', 'host-returned', 'host-closed'])('requires fresh initialization after an interrupted interaction (%s)', async mode => {
    const router = createRouter({history:createMemoryHistory(),routes:[{path:'/',component:defineComponent({render:()=>h('div')})}]})
    await router.push('/')
    const command = mode.startsWith('host-')
    const lifecycle = mode.replace('host-', '')
    const inputs: string[] = []
    const createPage = (id: string) => {
      const dataSet = DataSet.fromJson({scenarioId:'init',tables:{}})
      const resource = {resourceType:'service-query',resourceId:'init-fixture'}
      const view = ensureDataSetResourceView({dataSet,tableName:'Items',resource,columns:[{name:'id',primary:true}]})
      view.configure({autoLoad:true})
      bindDataSetReadonlyCommandQuery(view,{resource,guard:()=>{},loadRows:async()=>{
        inputs.push(id)
        return [{id}]
      }})
      const tool = new PageTool({pageId:'interrupted'})
      tool.hydrateFileText('rule.json','[]')
      tool.hydrateFileText('script.js',`async function __init__() {
        if (!await $page.${command ? 'invokeHostCommand' : 'showConfirm'}('initialize')) throw new Error('DECLINED')
      }`)
      tool.markLoaded()
      const runtime = markRaw(new PageRuntime({tool,scenarioIds:['init'],loadScenario:async()=>dataSet}))
      onTestFinished(()=>runtime.dispose())
      return runtime
    }
    const visible = ref(true), onRuntimeError = vi.fn()
    const pending: Array<(answer:boolean)=>void> = []
    const confirmService = {confirm:()=>new Promise<boolean>(resolve=>pending.push(resolve)),alert:async()=>undefined}
    const open = (id:string) => {
      const pageRuntime = createPage(id)
      const host = {runtime: pageRuntime, assertCurrent() {}, invoke: confirmService.confirm}
      const tabs = defineComponent({setup:()=>()=>h(KeepAlive,null,{
        default:()=>visible.value ? h(SparkPageRenderer,{pageRuntime,routeSnapshot,confirmService,onRuntimeError,...(command ? {host} : {})}) : null,
      })})
      return mount(tabs,{global:{plugins:[Spark.createPlugin(),router]}})
    }
    const first = open('old')
    try {
      await flushPromises()
      expect(pending).toHaveLength(1)
      visible.value = false
      await flushPromises()
      if (lifecycle === 'closed') first.unmount()
      if (lifecycle === 'returned') {
        visible.value = true
        await flushPromises()
      }
      pending[0]?.(true)
      await flushPromises()
      visible.value = true
      await flushPromises()
      expect(inputs).toEqual([])
      expect(pending).toHaveLength(1)
      expect(onRuntimeError).not.toHaveBeenCalled()
      if (lifecycle !== 'closed') expect(first.get('[role="status"]').text()).toContain('初始化已中断')
    } finally {if (lifecycle !== 'closed') first.unmount()}
    const second = open('new')
    try {
      await flushPromises()
      expect(pending).toHaveLength(2)
      expect(inputs).toEqual([])
      pending[1]?.(true)
      await flushPromises()
      expect(inputs).toEqual(['new'])
      expect(second.find('[role="status"]').exists()).toBe(false)
    } finally {second.unmount()}
  })
})

describe('static page dialog navigation', () => {
  it.each(['invalid','confirm','cancel','close','reload','replace','unmount','background','return','return-cancel','sequence','script-background','script-return-cancel','script-reload','script-unmount'])('routes a dialog result only to its original page across %s', async mode => {
    const router = createRouter({history:createMemoryHistory(), routes:['/pages/test','/accepted','/cancelled'].map(path=>({
      path, component:defineComponent({render:()=>h('div')}),
    }))})
    await router.push('/pages/test')
    const runtimes: PageRuntime[] = []
    const loadScenario = vi.fn()
    let finish!: (choice: boolean | string) => void
    const confirm = vi.fn(() => new Promise<boolean | string>(resolve => {finish = resolve}))
    const script = mode.startsWith('script-')
    const lifecycle = mode.replace('script-', '')
    const alert = vi.fn(async()=>undefined)
    const cached = ['background','return','return-cancel','sequence'].includes(lifecycle)
    const visible = ref(true)
    const makePage = () => {
      const tool = markRaw(new PageTool({pageId:'dialog'}))
      const dialog = {action:'confirm',message:'继续？',
        onConfirm:{action:'navigate',path:'/accepted'},onCancel:{action:'navigate',path:'/cancelled'}}
      const onClick = script ? 'askUser' : mode === 'sequence' ? [{action:'confirm',message:'继续？'},dialog] : dialog
      tool.hydrateFileText('rule.json', JSON.stringify([
        {type:'button',props:{class:'open-confirm',onClick},children:['继续']},
      ]))
      tool.hydrateFileText('script.js',script ? `
        async function askUser() {
          const ok = await $page.showConfirm('继续？')
          await $page.showAlert('决定已返回')
          $page.navigate(ok ? '/accepted' : '/cancelled')
        }
      ` : '')
      tool.hydrateFileText('style.css','')
      tool.markLoaded()
      const runtime = markRaw(new PageRuntime({tool,scenarioIds:[],loadScenario}))
      runtimes.push(runtime)
      return runtime
    }
    const props = {pageRuntime:makePage(),routeSnapshot,confirmService:{confirm,alert}}
    const tabs = defineComponent({inheritAttrs:false,setup:()=>()=>h(KeepAlive,null,{
      default:()=>visible.value ? h(SparkPageRenderer,props) : null,
    })})
    const wrapper = mount(cached ? tabs : SparkPageRenderer,{props,global:{stubs:{SparkComponentRenderer:false,'spark-component-renderer':false},plugins:[Spark.createPlugin(),router]}})
    try {
      await flushPromises()
      await wrapper.get('.open-confirm').trigger('click')
      expect(confirm).toHaveBeenCalledOnce()
      if (lifecycle === 'unmount') wrapper.unmount()
      if (mode === 'replace') await wrapper.setProps({pageRuntime:makePage()})
      if (lifecycle === 'reload') {
        const exposed = wrapper.vm.$.exposed
        if (!isRecord(exposed)) throw Error('missing page methods')
        if (typeof exposed['reload'] !== 'function') throw Error('missing reload')
        await exposed['reload']()
      }
      if (cached) {
        visible.value = false
        await flushPromises()
        if (lifecycle !== 'background') {
          visible.value = true
          await flushPromises()
        }
      }
      const push = vi.spyOn(router,'push')
      finish(mode === 'invalid' ? 'pending' : mode === 'close' ? 'close' : !['cancel','return-cancel'].includes(lifecycle))
      await flushPromises()
      expect(alert).not.toHaveBeenCalled()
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
        if (script) expect(alert).toHaveBeenCalledOnce()
        expect(push).toHaveBeenCalledExactlyOnceWith('/accepted')
      }
      expect(loadScenario).not.toHaveBeenCalled()
    } finally {
      if (lifecycle !== 'unmount') wrapper.unmount()
      for (const runtime of runtimes) if (!runtime.destroyed) runtime.dispose()
    }
  })
})

it('clears the original selector when the page is cached and keeps a reopened choice independent',async()=>{
  const router=createRouter({history:createMemoryHistory(),routes:[{path:'/',component:defineComponent({render:()=>h('div')})}]})
  await router.push('/')
  const visible=ref(true)
  const tool=new PageTool({pageId:'picker'})
  tool.hydrateFileText('rule.json',JSON.stringify([{type:'button',props:{class:'pick',onClick:'pick'},children:['选择']}]))
  tool.hydrateFileText('script.js',"async function pick(){await $page.selectEntities({options:[{label:'原候选',value:'K'}]});await $page.copyText('returned')}")
  tool.markLoaded()
  const runtime=markRaw(new PageRuntime({tool,scenarioIds:[],loadScenario:vi.fn()}))
  const copyText=vi.fn(async()=>{})
  const host=defineComponent({setup(){
    useSparkComponent({type:'picker-host'}).sparkProvide(PAGE_RUNTIME_SERVICES,{pageService:{...createTestPageService(router),copyText}})
    return ()=>h(KeepAlive,null,{default:()=>visible.value?h(SparkPageRenderer,{pageRuntime:runtime,routeSnapshot}):null})
  }})
  const wrapper=mount(host,{global:{stubs:{SparkComponentRenderer:false,'spark-component-renderer':false},plugins:[Spark.createPlugin(),router]}})
  try {
    await flushPromises()
    await wrapper.get('.pick').trigger('click')
    expect(displaySelectorState.visible).toBe(true)
    const first=displaySelectorState.requestId
    visible.value=false
    await flushPromises()
    expect(displaySelectorState.visible).toBe(false)
    expect(displaySelectorState.options).toEqual([])
    visible.value=true
    await flushPromises()
    await wrapper.get('.pick').trigger('click')
    expect(displaySelectorState.requestId).not.toBe(first)
    closeDisplaySelector(first)
    expect(displaySelectorState.visible).toBe(true)
    expect(copyText).not.toHaveBeenCalled()
    closeDisplaySelector()
    await flushPromises()
    expect(copyText).toHaveBeenCalledExactlyOnceWith('returned')
  } finally {wrapper.unmount();closeDisplaySelector();runtime.dispose()}
})

it.each(['copy','upload'])('prevents a late %s from navigating after a cached page reopens', async kind => {
  const router = createRouter({history:createMemoryHistory(),routes:['/','/ticket/K'].map(path=>({
    path,component:defineComponent({render:()=>h('div')}),
  }))})
  await router.push('/')
  const visible = ref(true)
  const tool = new PageTool({pageId:'ticket'})
  tool.hydrateFileText('rule.json',JSON.stringify([{type:'button',props:{class:'send',onClick:'send'},children:['继续']}]))
  const call = kind === 'copy' ? "copyText('K')" : "uploadFiles({action:'/upload',files:[]})"
  tool.hydrateFileText('script.js',`async function send(){await $page.${call}; $page.navigate('/ticket/K')}`)
  tool.markLoaded()
  const runtime = markRaw(new PageRuntime({tool,scenarioIds:[],loadScenario:vi.fn()}))
  let finish!: () => void
  const dispatch = vi.fn(()=>new Promise<void>(resolve=>{finish=resolve}))
  const host = defineComponent({setup(){
    useSparkComponent({type:'ticket-host'}).sparkProvide(PAGE_RUNTIME_SERVICES,{pageService:{
      copyText:dispatch,uploadFiles:async()=>{await dispatch();return []},
    }})
    return ()=>h(KeepAlive,null,{default:()=>visible.value?h(SparkPageRenderer,{pageRuntime:runtime,routeSnapshot}):null})
  }})
  const wrapper = mount(host,{global:{stubs:{SparkComponentRenderer:false,'spark-component-renderer':false},plugins:[Spark.createPlugin(),router]}})
  try {
    await flushPromises()
    await wrapper.get('.send').trigger('click')
    expect(dispatch).toHaveBeenCalledOnce()
    visible.value=false
    await flushPromises()
    visible.value=true
    await flushPromises()
    finish()
    await flushPromises()
    expect(router.currentRoute.value.path).toBe('/')
    await wrapper.get('.send').trigger('click')
    expect(dispatch).toHaveBeenCalledTimes(2)
    finish()
    await flushPromises()
    expect(router.currentRoute.value.path).toBe('/ticket/K')
  } finally {wrapper.unmount();runtime.dispose()}
})
