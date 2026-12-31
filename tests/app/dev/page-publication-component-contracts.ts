import type { DataViewKey } from '@spark-appworks/spark-data'
import { expect, it, vi } from 'vitest'
import { defineComponent, h, watch } from 'vue'
import { mount } from '@vue/test-utils'
import { usePageDesign } from '@/views/features/application/application-function-management/ui/page-design/use-page-design'
import { createDevStateWithConfigPages, ensureDevStateActivePageLoaded } from './dev-state-test-fixture'
import { Spark, type ComponentRegistry, type REntityPickerProps } from '@spark-appworks/spark-component'
import {
  fixtureText, savedVersions, httpGet, httpPut, selectPreviewNode, scenarioCreateCalls, configurePublicationSources, designVersions, scenarioVersions, designWorking, beforePublicationVersionRead,
} from './use-dev-state-page-data-history.fixtures'

/** Reuse the designer suite's mounted page and publication owners. */
type OpenPublication = (rule: string, script?: string, registry?: ComponentRegistry | null) => Promise<{
  page: Pick<ReturnType<typeof usePageDesign>, 'actions' | 'delivering'>
  state: ReturnType<typeof createDevStateWithConfigPages>
  wrapper: { unmount(): void }
  save: { mock: { calls: readonly unknown[] } }
}>

export function registerPublicationComponentCases(openPublication: OpenPublication) {
  it.each(['pagedata','Dataset Plan'].flatMap(kind=>['scene','extra'].flatMap(id=>
    ['initial','pointer'].map(phase=>({kind,id,phase})))))('stops $kind on a file draft for $id at $phase',async({kind,id,phase})=>{
    configurePublicationSources(kind)
    const {page,state,save,wrapper}=await openPublication('[]')
    try{
      const file=await state.editor.loadScenarioViews({scenarioId:id})
      const baseline=file.savedText
      const draft=fixtureText(66).replaceAll('"scene"',JSON.stringify(id))
      if(phase==='pointer'){
        const view=state.blueprintWorkspaceDataView.value!.view
        const apply=view.applyEditingRows.bind(view)
        vi.spyOn(view,'applyEditingRows').mockImplementationOnce(async ids=>{
          const result=await apply(ids)
          file.setText(draft)
          return result
        })
      }else file.setText(draft)
      await publishAndWait(page)
      const status=()=>state.statusMessages.value.map(message=>message.text).join(' ')
      expect(status()).toMatch(/交付保存失败|发布指针已一次切换并读回/)
      expect(status()).toContain(`场景 ${id} 有未保存或未确认的 pagedata 修改`)
      expect(file.getText()).toBe(draft)
      expect(file.savedText).toBe(baseline)
      expect(savedVersions.has('orders-page-node')).toBe(false)
      if(phase==='initial'){
        expect(designVersions.size).toBe(0)
        expect(save).not.toHaveBeenCalled()
      }else expect(save).toHaveBeenCalledOnce()
    }finally{wrapper.unmount()}
  })

  it('rejects static scenario input before archiving any tool file or switching the pointer',async()=>{
   const state=createDevStateWithConfigPages([],'')
   httpGet.mockImplementation(async(url:string)=>({content:url.endsWith('/rule.json')?'[]':''}))
   await selectPreviewNode(state,'cfg:orders-page?scenarioInputs=%7B%7D',true)
   await ensureDevStateActivePageLoaded(state)
   const save=vi.spyOn(state.blueprintWorkspaceDataView.value!,'saveSelectedNode')
   let page!: ReturnType<typeof usePageDesign>
   const wrapper=mount(defineComponent({setup(){page=usePageDesign(state);return ()=>h('div')}}))
   try{
    page.actions.value.saveDelivery()
    await vi.waitFor(()=>expect(state.statusMessages.value.map(message=>message.text).join(' ')).toContain('静态页面'))
    expect(designVersions.size).toBe(0)
    expect(scenarioCreateCalls).toHaveLength(0)
    expect(save).not.toHaveBeenCalled()
   }finally{wrapper.unmount()}
  })

  it.each(['pagedata', 'Dataset Plan'].flatMap(kind => ['Orders@default', '', null].map(key => ({kind,key}))))
   ('checks the published JSON option requires a complete key $key with $kind', async ({kind,key}) => {
   configurePublicationSources(kind)
   const rule = JSON.stringify([{type:'r-json',props:{field:'id',mode:'form',schema:{
    properties:{choice:{type:'string','x-optionDataViewKey':key}},
   }}}])
   const {page,state,save,wrapper} = await openPublication(rule)
   try {
    await publishAndWait(page)
    const status = () => state.statusMessages.value.map(message => message.text).join(' ')
    expect(status()).toMatch(/交付保存失败|发布指针已一次切换并读回/)
    expect(status()).toContain('JSON_OPTION_VIEW: 选项必须使用完整数据视图键')
    expect([designVersions.size,scenarioVersions.size,designWorking.size,save.mock.calls.length]).toEqual([0,0,0,0])
   } finally {wrapper.unmount()}
  })

  it.each(['compatible', 'incompatible', 'absent', 'changed'])('checks the host registry when %s', async mode => {
    configurePublicationSources('Dataset Plan')
    const type = 'host-publication-fixture'
    const global = Spark.getRegistry()
    const local = Spark.createRegistry()
    const rule = JSON.stringify([{type, props: {requiredComponentVersion: '1'}}])
    const {page, state, save, wrapper} = await openPublication(rule, '', mode === 'absent' ? null : local)
    try {
      global.register(type, {}, {componentVersion: mode === 'compatible' ? '2' : '1'})
      local.register(type, {}, {componentVersion: mode === 'incompatible' ? '2' : '1'})
      if (mode === 'changed') beforePublicationVersionRead.mockImplementation(async name => {
        if (name === 'rule.json') local.unregister(type)
      })
      await publishAndWait(page)
      const status = () => state.statusMessages.value.map(message => message.text).join(' ')
      expect(status()).toMatch(/交付保存失败|发布指针已一次切换并读回/)
      if (mode === 'compatible') {
        expect(status()).toContain('发布指针已一次切换并读回')
        expect(save).toHaveBeenCalledTimes(1)
      } else {
        expect(status()).toContain('组件版本不匹配')
        expect(save).not.toHaveBeenCalled()
        if (mode === 'changed') expect(designVersions.size).toBeGreaterThan(0)
        else expect([designVersions.size, scenarioVersions.size, designWorking.size]).toEqual([0, 0, 0])
      }
    } finally {
      beforePublicationVersionRead.mockReset()
      global.unregister(type)
      wrapper.unmount()
    }
  })

  it('keeps confirmed snapshots but stops the pointer after a registered version changes', async () => {
    configurePublicationSources('Dataset Plan')
    const type = 'publication-version-fixture'
    const rule = JSON.stringify([{ type, props: { requiredComponentVersion: '1' } }])
    const {page, state, save, wrapper} = await openPublication(rule)
    const registry = Spark.getRegistry()
    registry.register(type, {}, {componentVersion:'1'})
    beforePublicationVersionRead.mockImplementation(async name => {
      if (name === 'rule.json') registry.register({type, component:{}, meta:{componentVersion:'2'}, options:{silent:true}})
    })
    try {
      page.actions.value.saveDelivery()
      await vi.waitFor(() => expect(state.statusMessages.value.map(message => message.text).join(' ')).toContain('组件版本不匹配'))
      expect(designVersions.size).toBeGreaterThan(0)
      expect(save).not.toHaveBeenCalled()
    } finally {
      beforePublicationVersionRead.mockReset()
      registry.unregister(type)
      wrapper.unmount()
    }
  })

  it.each(['toolbar', 'actions', 'JSON row toolbar'])('rejects a projected toolbar in %s before writing snapshots', async slot => {
    configurePublicationSources('Dataset Plan')
    const area = {requiredComponentVersion: 'unavailable', children: [{type: 'r-button'}]}
    const rule = JSON.stringify([slot === 'JSON row toolbar'
      ? {type: 'r-json', props: {field: 'items', mode: 'rows', toolbar: area}}
      : {type: 'r-table', props: {[slot]: area}}])
    const {page, state, save, wrapper} = await openPublication(rule)
    try {
      await publishAndWait(page)
      const status = () => state.statusMessages.value.map(message => message.text).join(' ')
      expect(status()).toMatch(/交付保存失败|发布指针已一次切换并读回/)
      expect(status()).toContain('组件版本不匹配，无法发布 r-toolbar')
      expect([designVersions.size, scenarioVersions.size, designWorking.size, save.mock.calls.length]).toEqual([0, 0, 0, 0])
    } finally {wrapper.unmount()}
  })

  it.each(['pagedata', 'Dataset Plan'].flatMap(kind=>['header','fields','filterFields'].map(slot=>({kind,slot}))))(
    'rejects a pinned nested component in $slot before writing any $kind snapshot', async ({kind,slot}) => {
    configurePublicationSources(kind)
    const node = {type:slot==='header'?'r-button':'r-number',props:{requiredComponentVersion:'unavailable'}}
    const rule = JSON.stringify([slot==='header'?{type:'r-section',props:{header:{children:[node]}}}
      :{type:'r-user-picker',props:{serverCandidate:{dataViewKey:'scene@Users@options' as DataViewKey,fields:[],[slot]:[node]}}}])
    const {page,state,save,wrapper} = await openPublication(rule)
    try {
      await publishAndWait(page)
      const status = () => state.statusMessages.value.map(message => message.text).join(' ')
      expect(status()).toMatch(/交付保存失败|发布指针已一次切换并读回/)
      expect(status()).toContain('组件版本不匹配')
      expect(status()).toContain(node.type)
      expect([designVersions.size,scenarioVersions.size,designWorking.size,save.mock.calls.length]).toEqual([0,0,0,0])
    } finally {wrapper.unmount()}
  })

  it.each([
   {change:'matching', stored:{crudConfig:{timeout:2100}}, current:{crudConfig:{timeout:2100}}},
   {change:'endpoint', stored:{api:{update:{url:'/api/old'}}}, current:{api:{update:{url:'/api/current'}}}},
   {change:'timeout', stored:{crudConfig:{timeout:2100}}, current:{crudConfig:{timeout:3100}}},
   {change:'removed', stored:{api:{create:{url:'/api/create'}}}, current:{}},
   {change:'legacy', stored:{}, current:{crudConfig:{requireOriginalReceipt:true}}},
  ])('checks table execution before snapshots ($change)', async ({change,stored,current}) => {
   const {sources} = configurePublicationSources('Dataset Plan')
   const plan = JSON.parse(sources.get('scene')!)
   Object.assign(plan.models[0], stored)
   sources.set('scene', JSON.stringify(plan))
   const working = JSON.parse(fixtureText(20))
   Object.assign(working.tables.Orders, current)
   const {page,state,save,wrapper} = await openPublication('[]')
   try {
    httpGet.mockImplementation(async (url:string) => ({content:url === 'scenario:scene'
     ? JSON.stringify(working) : url.startsWith('scenario:') ? null : url.endsWith('/rule.json') ? '[]' : ''}))
    await state.loadSelectedScenarioViews()
    page.actions.value.saveDelivery()
    if (change === 'matching') {
     await vi.waitFor(() => expect(state.statusMessages.value.map(message => message.text).join(' '))
      .toContain('发布指针已一次切换并读回'))
     expect(save).toHaveBeenCalledOnce()
     expect(savedVersions.has('orders-page-node')).toBe(true)
     return
    }
    await vi.waitFor(() => expect(state.statusMessages.value.map(message => message.text).join(' '))
     .toContain('orders-model 请求配置或原回执策略不一致'))
    expect(save).not.toHaveBeenCalled()
    expect(savedVersions.has('orders-page-node')).toBe(false)
    expect(designVersions.size).toBe(0)
    expect(designWorking.size).toBe(0)
    expect(scenarioVersions.size).toBe(0)
    expect(httpPut).not.toHaveBeenCalled()
   } finally {wrapper.unmount()}
  })
  it.each(['valid','hidden-parent','wrong-path','duplicate','other-project','wrong-space','retargeted','unreadable','direct-unreadable','disposed','switched'] as const)(
    '原生页面只打开当前可用的原节点，不启动配置预览 (%s)',async mode=>{
      const app=await import('@spark-appworks/spark-app')
      const state=createDevStateWithConfigPages([],'')
      const path='/features/application/application-function-management/ui/application-function-page'
      await selectPreviewNode(state,`vue:${path}`)
      const owner=state.blueprintWorkspaceDataView.value!
      const item={id:owner.nodeId,title:'应用功能',itemKind:'system-page' as const,path:mode==='wrong-path'?'/other':path,
        ...(mode==='wrong-space'?{blueprintScenarioId:'OTHER'}:{})}
      const tree=vi.spyOn(app,'getNavTree').mockReturnValue({
        projectId:mode==='other-project'?'OTHER':state.projectId,title:'应用',childPlacement:'header',
        items:mode==='hidden-parent'?[{id:'parent',title:'上级',hidden:true,children:[item]}]:mode==='duplicate'?[item,{...item}]:[item],
      })
      const navigateTo=vi.fn()
      const files=vi.spyOn(state,'loadPageToolFileDataView')
      let page!:ReturnType<typeof usePageDesign>
      const wrapper=mount(defineComponent({setup(){page=usePageDesign(state);return ()=>h('div')}}),
        {global:{provide:{[app.NAV_KEY]:{navigateTo}}}})
      try{
        const actions=page.actions.value
        expect(page.previewActionLabel.value).toBe('打开运行页面')
                if(mode==='retargeted'){
          const value=owner.value.bind(owner)
          vi.spyOn(owner,'value').mockImplementation(field=>field==='NavigationUrl'?'vue:/other':value(field))
        }
        if(mode==='unreadable'||mode==='direct-unreadable'){
          const read=owner.canRead.bind(owner)
          vi.spyOn(owner,'canRead').mockImplementation(field=>field!=='NavigationUrl'&&read(field))
        }
        if(mode==='disposed')state.blueprintPageRuntime.value!.dispose()
        if(mode==='switched')state.blueprintWorkspaceDataView.value=undefined
        if(mode==='direct-unreadable')actions.openRuntimePage()
        else actions.preview()
        expect(navigateTo).toHaveBeenCalledTimes(mode==='valid'?1:0)
        if(mode==='valid')expect(navigateTo).toHaveBeenCalledWith(item)
        expect(page.previewRequest.value).toBeUndefined()
        expect(files).not.toHaveBeenCalled()
      }finally{wrapper.unmount();tree.mockRestore();files.mockRestore()}
    },
  )

  it.each(['1', '2'])('checks a fieldless filter against required version %s before publication', async version => {
    configurePublicationSources('Dataset Plan')
    const registry = Spark.createRegistry()
    registry.register('r-table', {})
    registry.register('r-filter', {}, {componentVersion: '1'})
    const filter = {requiredComponentVersion: version, autoQuery: false}
    const rule = JSON.stringify([{type: 'r-table', props: {filter}}])
    const {page, state, save, wrapper} = await openPublication(rule, '', registry)
    try {
      await publishAndWait(page)
      const status = () => state.statusMessages.value.map(message => message.text).join(' ')
      expect(status()).toMatch(/交付保存失败|发布指针已一次切换并读回/)
      if (version === '1') {
        expect(status()).toContain('发布指针已一次切换并读回')
        expect(save).toHaveBeenCalledTimes(1)
      } else {
        expect(status()).toContain('组件版本不匹配，无法发布 r-filter')
        expect([designVersions.size, scenarioVersions.size, designWorking.size, save.mock.calls.length]).toEqual([0, 0, 0, 0])
      }
    } finally {wrapper.unmount()}
  })
  it.each(['missing','removed','registered','disabled'])('requires the projected picker filter at publication when %s',async mode=>{
    configurePublicationSources('pagedata')
    const registry=Spark.createRegistry()
    for(const name of ['r-entity-picker','r-toolbar','r-button','r-text','r-table'])registry.register(name,{})
    if(mode==='registered'||mode==='removed')registry.register('r-filter',{})
    const props = {
      multiple: false, optionValueField: 'id', searchable: mode !== 'disabled',
      serverCandidate: {
        dataViewKey: 'scene@Orders@default', fields: [],
        filterFields: [{type:'r-text',props:{field:'id'}}],
      },
    } satisfies REntityPickerProps
    const rule = JSON.stringify([{type: 'r-entity-picker', props}])
    const {page,state,save,wrapper}=await openPublication(rule,'',registry)
    if(mode==='removed')beforePublicationVersionRead.mockImplementation(async name=>{
      if(name==='rule.json')registry.unregister('r-filter')
    })
    try{
      await publishAndWait(page)
      const status=state.statusMessages.value.map(message=>message.text).join(' ')
      if(mode==='disabled'||mode==='registered'){
        expect(status).toContain('发布指针已一次切换并读回')
        expect(save).toHaveBeenCalledOnce()
      }else{
        expect(status).toContain('未登记的标准组件 r-filter')
        expect(save).not.toHaveBeenCalled()
        if(mode==='missing')expect([designVersions.size,scenarioVersions.size,designWorking.size]).toEqual([0,0,0])
      }
    }finally{beforePublicationVersionRead.mockReset();wrapper.unmount()}
  })
  registerStandardPublicationCases(openPublication)
}

function registerStandardPublicationCases(openPublication: OpenPublication) {
  it.each(['pagedata','Dataset Plan'].flatMap(kind=>
    ['missing','removed','available','absent-host','unknown'].map(mode=>({kind,mode}))))(
    'checks unpinned standard components against the publishing host ($kind, $mode)',async ({kind,mode})=>{
      configurePublicationSources(kind)
      const registry=Spark.createRegistry()
      registry.register('r-table',{})
      if(mode!=='missing')registry.register('r-filter',{})
      const rule=JSON.stringify(mode==='unknown'?[{type:'r-input'}]:[{type:'r-table',props:{filter:{autoQuery:false}}}])
      const {page,state,save,wrapper}=await openPublication(rule,'',mode==='absent-host'?null:registry)
      if(mode==='removed')beforePublicationVersionRead.mockImplementation(async name=>{
        if(name==='rule.json')registry.unregister('r-filter')
      })
      try {
        await publishAndWait(page)
        const status=()=>state.statusMessages.value.map(message=>message.text).join(' ')
        expect(status()).toMatch(/交付保存失败|发布指针已一次切换并读回/)
        if(mode==='available'){
          expect(status()).toContain('发布指针已一次切换并读回')
          expect(save).toHaveBeenCalledOnce()
          return
        }
        const missing=mode==='unknown'?'r-input':mode==='absent-host'?'r-table':'r-filter'
        expect(status()).toContain(`未登记的标准组件 ${missing}`)
        expect(savedVersions.has('orders-page-node')).toBe(false)
        expect(save).not.toHaveBeenCalled()
        if(mode==='removed')expect(designVersions.size).toBeGreaterThan(0)
        else expect([designVersions.size,scenarioVersions.size,designWorking.size]).toEqual([0,0,0])
      } finally {beforePublicationVersionRead.mockReset();wrapper.unmount()}
    })

  it.each(['installed', 'retired'])('checks the pinned version before switching the publication pointer when %s', async mode => {
    configurePublicationSources('Dataset Plan')
    const registry = Spark.createRegistry()
    const type = 'r-table'
    registry.register(type, {}, {componentVersion: '1'})
    registry.register(type, {}, {componentVersion: '2'}, {pinnedOnly: true})
    const rule = JSON.stringify([{type, props: {requiredComponentVersion: '2'}}])
    const {page, state, save, wrapper} = await openPublication(rule, '', registry)
    try {
      if (mode === 'retired') beforePublicationVersionRead.mockImplementation(async name => {
        if (name === 'rule.json') registry.unregister(type, '2')
      })
      await publishAndWait(page)
      const status = () => state.statusMessages.value.map(message => message.text).join(' ')
      expect(status()).toMatch(/交付保存失败|发布指针已一次切换并读回/)
      expect(designVersions.size).toBeGreaterThan(0)
      expect(registry.get(type)?.meta?.['componentVersion']).toBe('1')
      if (mode === 'retired') {
        expect(status()).toContain('组件版本不匹配')
        expect(save).not.toHaveBeenCalled()
      } else {
        expect(status()).toContain('发布指针已一次切换并读回')
        expect(save).toHaveBeenCalledOnce()
      }
    } finally {
      beforePublicationVersionRead.mockReset()
      wrapper.unmount()
    }
  })
}

/** 只在本次发布已启动并结束后核回执，避免按提示出现的快慢提前卸载页面。 */
async function publishAndWait(page: Pick<ReturnType<typeof usePageDesign>, 'actions' | 'delivering'>) {
  expect(page.delivering.value).toBe(false)
  page.actions.value.saveDelivery()
  expect(page.delivering.value).toBe(true)
  await new Promise<void>(resolve => {
    watch(page.delivering, () => resolve(), { once: true, flush: 'sync' })
  })
  expect(page.delivering.value).toBe(false)
}
