import {shallowMount, mount, flushPromises} from '@vue/test-utils'
import {computed, defineComponent, h, ref, toRaw, watch, type Component} from 'vue'
import ElementPlus from 'element-plus'
import DataPlanningPane from '@/views/features/application/application-function-management/ui/blueprint-data-space/DataPlanningPane.vue'
import DevDataSetDesigner from '@/views/features/application/application-function-management/ui/blueprint-data-space/DevDataSetDesigner.vue'
import DevPreviewTab from '@/views/features/application/application-function-management/ui/page-design/DevPreviewTab.vue'
import DevFileEditor from '@/views/features/application/application-function-management/ui/page-design/DevFileEditor.vue'
import {useDevFileEditor} from '@/views/features/application/application-function-management/ui/page-design/useDevFileEditor'
import ScenarioHistoryPanel from '@/views/features/data-platform/data-set-management/design/ui/ScenarioHistoryPanel.vue'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {DataSet, type DataRow, type DataView, type DataViewSourceHistoryStatus, type DataViewKey} from '@spark-appworks/spark-data'
import {DATA_ROW, DATA_SOURCE, PAGE_RUNTIME, Spark, useSparkComponent, useSparkConsume} from '@spark-appworks/spark-component'
import {LowcodeDictionary} from '@/platform-adapters/resources/structured-config/dictionary/resource'
import {PageRuntime} from '@spark-appworks/spark-project-model'
import appConfig from '../../../config/pages/application/project-blueprint/pagedata.json'

vi.mock('@/services/sse-events', async importOriginal => (await import('./use-dev-state-page-data-history.fixtures')).createSseEventsMock(importOriginal))
vi.mock('@/platform-adapters/data-space/runtime', async importOriginal => (await import('./use-dev-state-page-data-history.fixtures')).createRuntimeMock(importOriginal))
vi.mock('@/platform-adapters/lowcode-http', async () => (await import('./use-dev-state-page-data-history.fixtures')).createLowcodeHttpMock())
vi.mock('@/platform-adapters/project/project-gateways', async () => ({
  createLowcodeProjectGateways: (await import('./use-dev-state-page-data-history.fixtures')).createLowcodePageFilesMock().createLowcodeProjectGateways,
}))
vi.mock('@/platform-adapters/page-delivery/file-transport', async () => ({
  createPageToolFilesIo: (await import('./use-dev-state-page-data-history.fixtures')).createLowcodePageFilesMock().createPageToolFilesIo,
}))

import {createDevStateWithConfigPages, ensureDevStateActivePageLoaded, isolateAppProjectWorkspaceForTest} from './dev-state-test-fixture'
import {httpGet, httpPut, readModels, previewLoad, previewCalls, savedVersions, scenarioVersions, scenarioCreateCalls, loseScenarioReceipt, designVersions, designWorking, fixtureText, sceneNode, selectPreviewNode} from './use-dev-state-page-data-history.fixtures'
function mountDesigner(options:{state:ReturnType<typeof createDevStateWithConfigPages>;shallow?:boolean;stubs?:Record<string,Component|boolean>}){
 const {state}=options
 const Host=defineComponent({setup(){
  const {sparkProvide,sparkRemove}=useSparkComponent({type:'scenario-designer-test-host'})
  watch(()=>state.blueprintPageRuntime.value,runtime=>{
   if(runtime?.isLoaded)sparkProvide(PAGE_RUNTIME,runtime);else sparkRemove(PAGE_RUNTIME)
  },{immediate:true})
  return ()=>h(DevDataSetDesigner,{state})
 }})
 return (options.shallow?shallowMount:mount)(Host,{global:{stubs:{DevDataSetDesigner:false,RendererForm:false,RendererHostScope:false,...options.stubs}}})
}
describe('tool and shared scenario editing owners',()=>{
 beforeEach(()=>{isolateAppProjectWorkspaceForTest();localStorage.clear();sessionStorage.clear();httpGet.mockReset();httpPut.mockReset();httpGet.mockResolvedValue({content:''});readModels.mockReset();previewLoad.mockReset();vi.spyOn(LowcodeDictionary,'loadEditor').mockImplementation(async()=>({dataSet:DataSet.fromJson({scenarioId:LowcodeDictionary.editorScenarioId,tables:{_Base_DictType:{modelBinding:{modelId:`${LowcodeDictionary.editorScenarioId}dictionary`,modelName:'_Base_DictType'},columns:[{name:'rowid',type:'string',isPrimaryKey:true},{name:'Name',type:'string'}],views:{default:{}}}}})}))})
 afterEach(()=>{vi.useRealTimers();previewCalls.clear();savedVersions.clear();scenarioVersions.clear();scenarioCreateCalls.length=0;loseScenarioReceipt.clear();designVersions.clear();designWorking.clear()})
 it.each([true,false])('keeps definition commands on their own DataView and row inside a node workspace (preloaded=%s)', async preloaded=>{
  httpGet.mockImplementation(async(url:string)=>({content:url.startsWith('scenario:')?fixtureText(20):''}))
  const state=createDevStateWithConfigPages([], '')
  state.project.replaceBlueprintChildren([sceneNode()]);await state.selectNode(sceneNode())
  if(preloaded)await state.loadSelectedScenarioViews()
  const nodeView=state.blueprintWorkspaceDataView.value!.view
  const observed:Array<{label:unknown;view:DataView|null;row:DataRow|null}> = []
  const BoundButton=defineComponent({inheritAttrs:false,setup(_props,{attrs}){
    const {sparkConsume}=useSparkConsume()
    observed.push({label:attrs['label'],view:sparkConsume(DATA_SOURCE),row:sparkConsume(DATA_ROW)})
    return ()=>h('button',attrs,String(attrs['label']??''))
  }})
  const Host=defineComponent({setup(){
    const {sparkProvide}=useSparkComponent({type:'definition-context-test-host'})
    sparkProvide(PAGE_RUNTIME,state.blueprintPageRuntime.value!)
    sparkProvide(DATA_SOURCE,nodeView);sparkProvide(DATA_ROW,nodeView.currentRow!)
    return ()=>h(DevDataSetDesigner,{state})
  }})
  const wrapper=mount(Host,{global:{stubs:{RendererButton:BoundButton,SparkJsonEditor:true}}})
  try{
    await flushPromises()
    const definitionView=state.scenarioDefinitionDocument.value!.dataSet.getView('DataViewDefinition')!
    const save=observed.filter(item=>item.label==='保存场景视图').at(-1)
    expect(save).toBeDefined()
    expect(save!.view).toBe(definitionView)
    expect(save!.row?.['rowid']).not.toBe(sceneNode().nodeId)
    if(definitionView.currentRow) expect(save!.row).toMatchObject(definitionView.currentRow)
    const previousDocument=state.scenarioDefinitionDocument.value,previousBindings=observed.length
    await state.loadSelectedScenarioViews(true);await flushPromises()
    const replacement=state.scenarioDefinitionDocument.value!.dataSet.getView('DataViewDefinition')!
    expect(state.scenarioDefinitionDocument.value).not.toBe(previousDocument)
    expect(replacement).toBe(definitionView)
    expect(observed.length).toBeGreaterThan(previousBindings)
    const rebound=observed.filter(item=>item.label==='保存场景视图').at(-1)
    expect(rebound?.view).toBe(replacement)
    expect(rebound?.row?.['rowid']).not.toBe(sceneNode().nodeId)
  }finally{wrapper.unmount()}
 })
 it('loads definitions only when the selected data workspace is actually opened', async()=>{
  httpGet.mockImplementation(async(url:string)=>({content:url.startsWith('scenario:')?fixtureText(20):''}))
  const state=createDevStateWithConfigPages([], '')
  state.project.replaceBlueprintChildren([sceneNode()]);await state.selectNode(sceneNode())
  expect(state.scenarioDefinitionDocument.value).toBeNull()
  expect(readModels).not.toHaveBeenCalled()
  const wrapper=mountDesigner({state,shallow:true})
  try {await flushPromises();expect(state.scenarioDefinitionDocument.value?.scenarioId).toBe('scene')}
  finally {wrapper.unmount()}
 })
 it('rejects changed history, wrong targets and intervening manual edits before restore writes', async()=>{
  httpGet.mockImplementation(async(url:string)=>({content:url.startsWith('scenario:')?fixtureText(20):''}))
  const state=createDevStateWithConfigPages([], '')
  state.project.replaceBlueprintChildren([sceneNode()]);await state.selectNode(sceneNode());await state.loadSelectedScenarioViews()
  const preview=vi.spyOn(state.editor,'previewScenarioVersion').mockResolvedValue(fixtureText(50))
  await expect(state.restoreScenarioVersion(0,fixtureText(51))).rejects.toThrow('PREVIEW_CHANGED')
  const wrong=fixtureText(50).replace('scene','other')
  preview.mockResolvedValueOnce(wrong)
  await expect(state.restoreScenarioVersion(0,wrong)).rejects.toThrow('当前场景')
  expect(state.pageDataDirty.value).toBe(false)
  let release!: (text:string)=>void
  const waiting=new Promise<string>(resolve=>{release=resolve})
  preview.mockReturnValueOnce(waiting)
  const restoring=state.restoreScenarioVersion(0,fixtureText(50))
  const rejection=expect(restoring).rejects.toThrow('UNSAVED')
  await state.writeScenarioViewText(fixtureText(66))
  release(fixtureText(50));await rejection
  expect(JSON.parse(state.scenarioDefinitionDocument.value!.getText()).tables.Orders.views.default.pageSize).toBe(66)
  await expect(state.restoreScenarioVersion(0,fixtureText(50))).rejects.toThrow('UNSAVED')
  expect(httpPut).not.toHaveBeenCalled()
 })
 it('stages a restored snapshot in definition DataViews until the user explicitly saves', async()=>{
  let remote=fixtureText(20)
  httpGet.mockImplementation(async(url:string)=>({content:url.startsWith('scenario:')?remote:''}))
  httpPut.mockImplementation(async(_url:string,payload:{content:string})=>{remote=payload.content})
  const state=createDevStateWithConfigPages([], '')
  state.project.replaceBlueprintChildren([sceneNode()]);await state.selectNode(sceneNode());await state.loadSelectedScenarioViews()
  const document=state.scenarioDefinitionDocument.value
  expect(document?.scenarioId).toBe('scene')
  const definitionView=document!.dataSet.getView('DataViewDefinition')!
  vi.spyOn(state.editor,'previewScenarioVersion').mockResolvedValue(fixtureText(50))

  await state.restoreScenarioVersion(0,fixtureText(50))

  expect(httpPut).not.toHaveBeenCalled()
  expect(definitionView.hasEditingChanges()).toBe(true)
  expect(state.pageDataDirty.value).toBe(true)
  expect(JSON.parse(document!.getText()).tables.Orders.views.default.pageSize).toBe(50)
  await state.saveScenarioViewText()
  expect(httpPut).toHaveBeenCalledOnce()
  expect(JSON.parse(remote).tables.Orders.views.default.pageSize).toBe(50)
  expect(definitionView.hasEditingChanges()).toBe(false)
 })
 it('blocks history restore while any named same-source definition view has a pending draft', async()=>{
  httpGet.mockImplementation(async(url:string)=>({content:url.startsWith('scenario:')?fixtureText(20):''}))
  const state=createDevStateWithConfigPages([], '')
  state.project.replaceBlueprintChildren([sceneNode()]);await state.selectNode(sceneNode());await state.loadSelectedScenarioViews()
  const document=state.scenarioDefinitionDocument.value!, graph=document.dataSet.getView('DataResourceRelationDefinition','graph')!
  const graphRead=await graph.loadFromServer({allPages:true})
  expect(graphRead.success).toBe(true)
  await expect(graph.addRow({definitionKey:'graph-draft',dataSetId:'scene'})).rejects.toThrow('DATA_VIEW_ADD_DISABLED')
  expect(graph.dirtyTracking.pendingCreateIds).toHaveLength(0)
  const editor=document.dataSet.getView('DataResourceRelationDefinition','relationEditor')!
  expect((await editor.loadFromServer({allPages:true})).success).toBe(true)
  expect(editor.addActionState()).toBe('enabled')
  await editor.addRow({definitionKey:'relation-draft',dataSetId:'scene'})
  expect(editor.dirtyTracking.pendingCreateIds).toHaveLength(1)
  vi.spyOn(state.editor,'previewScenarioVersion').mockResolvedValue(fixtureText(50))

  await expect(state.restoreScenarioVersion(1,fixtureText(50))).rejects.toThrow('UNSAVED')

  expect(editor.dirtyTracking.pendingCreateIds).toHaveLength(1)
  expect(editor.rows.some(row=>row['definitionKey']==='relation-draft')).toBe(true)
  expect(state.pageDataDirty.value).toBe(true)
  expect(httpPut).not.toHaveBeenCalled()
 })
 it('exposes the same accessible space-level history region in the development designer', async()=>{
  httpGet.mockImplementation(async(url:string)=>({content:url.startsWith('scenario:')?fixtureText(20):''}))
  const state=createDevStateWithConfigPages([], '')
  state.project.replaceBlueprintChildren([sceneNode()]);await state.selectNode(sceneNode());await state.loadSelectedScenarioViews()
  const Button=defineComponent({props:['disabled','label'],emits:['click'],template:'<button :disabled="disabled" @click="$emit(\'click\')">{{label}}<slot /></button>'})
  const wrapper=mountDesigner({state,shallow:true,stubs:{RendererButton:Button,ScenarioHistoryPanel:false,ElAlert:true,ElInput:true,ElEmpty:true}})
  await wrapper.get('[data-test="scene-history"]').trigger('click')
  expect(wrapper.find('[aria-label="场景历史"]').exists()).toBe(true)
  wrapper.unmount()
 })
 it('retains an unknown attempt in the source owner when the shared panel closes and reopens', async()=>{
  const dataSet=DataSet.fromJson({scenarioId:'scene',tables:{History:{resourceType:'file',resourceId:'history',
   columns:[{name:'id',type:'string',isPrimaryKey:true}],views:{default:{commitMode:'staged'}}}}})
  const view=dataSet.getView('History')!
  let status:DataViewSourceHistoryStatus={state:'unknown',version:7,fileName:'7__pagedata.json',message:'receipt lost'}
  vi.spyOn(view,'getSourceHistoryStatus').mockImplementation(()=>status)
  vi.spyOn(view,'listSourceVersions').mockResolvedValue([{version:7,label:'7__pagedata.json',lastModified:null}])
  vi.spyOn(view,'previewSourceVersion').mockResolvedValue('{"scenarioId":"scene"}')
  vi.spyOn(view,'verifySourceHistoryAttempt').mockImplementation(async()=>{
   status={state:'confirmed',version:7,fileName:'7__pagedata.json',message:'verified'}
   return status
  })
  const Button=defineComponent({props:['disabled','label'],emits:['click'],template:'<button :disabled="disabled" @click="$emit(\'click\')">{{label}}<slot /></button>'})
  const props={open:true,view,canCreate:false,draftDirty:false,onRestore:async()=>{}}
  const first=mount(ScenarioHistoryPanel,{props,global:{stubs:{RendererButton:Button}}})
  await flushPromises()
  expect(first.text()).toContain('原快照结果未知')
  await first.get('[data-test="scene-history-close"]').trigger('click')
  first.unmount()
  const reopened=mount(ScenarioHistoryPanel,{props,global:{stubs:{RendererButton:Button}}})
  await flushPromises()
  expect(reopened.text()).toContain('原快照结果未知')
  await reopened.findAll('button').find(button=>button.text()==='核验原快照')!.trigger('click')
  expect(status.state).toBe('confirmed')
  expect(reopened.text()).toContain('verified')
  reopened.unmount();dataSet.destroy()
 })
 it('keeps an unresolved history attempt inside the development owner leave guard after panel close', async()=>{
  httpGet.mockImplementation(async(url:string)=>({content:url.startsWith('scenario:')?fixtureText(20):''}))
  const state=createDevStateWithConfigPages([], '')
  state.project.replaceBlueprintChildren([sceneNode()]);await state.selectNode(sceneNode());await state.loadSelectedScenarioViews()
  const source=state.scenarioDefinitionDocument.value!.dataSet.getView('DataViewDefinition')!
  let attempt:DataViewSourceHistoryStatus={state:'unknown',version:3,fileName:'3__pagedata.json',message:'receipt lost'}
  vi.spyOn(source,'getSourceHistoryStatus').mockImplementation(()=>attempt)
  expect(state.hasPendingBlueprintWrite()).toBe(true)
  attempt={state:'confirmed',version:3,fileName:'3__pagedata.json',message:'verified'}
  expect(state.hasPendingBlueprintWrite()).toBe(false)
 })
 it('previews and stages through the shared panel, then saves only on its explicit save action', async()=>{
  const dataSet=DataSet.fromJson({scenarioId:'scene',tables:{History:{resourceType:'file',resourceId:'history',
   columns:[{name:'id',type:'string',isPrimaryKey:true}],views:{default:{commitMode:'staged'}}}}})
  const view=dataSet.getView('History')!
  vi.spyOn(view,'getSourceHistoryStatus').mockReturnValue({state:'idle',version:null,fileName:null,message:null})
  vi.spyOn(view,'listSourceVersions').mockResolvedValue([{version:5,label:'5__pagedata.json',lastModified:null}])
  vi.spyOn(view,'previewSourceVersion').mockResolvedValue('{"scenarioId":"scene","tables":{}}')
  const onRestore=vi.fn(async()=>{}),onSave=vi.fn(async()=>{})
  const Button=defineComponent({props:['disabled','label'],emits:['click'],template:'<button :disabled="disabled" @click="$emit(\'click\')">{{label}}<slot /></button>'})
  const wrapper=mount(ScenarioHistoryPanel,{props:{open:true,view,canCreate:false,draftDirty:false,onRestore,onSave},global:{stubs:{RendererButton:Button}}})
  await flushPromises()
  await wrapper.findAll('button').find(button=>button.text()==='预览')!.trigger('click')
  expect(wrapper.text()).toContain('恢复仅写入当前定义草稿')
  await wrapper.get('[data-test="scene-restore"]').trigger('click')
  expect(onRestore).toHaveBeenCalledOnce()
  expect(onSave).not.toHaveBeenCalled()
  await wrapper.setProps({draftDirty:true})
  await wrapper.get('[data-test="scene-save"]').trigger('click')
  expect(onSave).toHaveBeenCalledOnce()
  wrapper.unmount();dataSet.destroy()
 })
 it('provides the original history DataView as shared RendererButton data-source context',async()=>{
  const dataSet=DataSet.fromJson({scenarioId:'scene',tables:{History:{resourceType:'file',resourceId:'history',
   columns:[{name:'id',type:'string',isPrimaryKey:true}],views:{default:{commitMode:'staged'}}}}})
  const view=dataSet.getView('History')!
  vi.spyOn(view,'getSourceHistoryStatus').mockReturnValue({state:'idle',version:null,fileName:null,message:null})
  vi.spyOn(view,'listSourceVersions').mockResolvedValue([])
  let provided:unknown
  const Button=defineComponent({props:['disabled','label'],emits:['click'],template:'<button :disabled="disabled" @click="$emit(\'click\')">{{label}}<slot /></button>',setup(){
   provided=useSparkConsume().sparkConsume(DATA_SOURCE)
  }})
  const wrapper=mount(ScenarioHistoryPanel,{props:{open:true,view,canCreate:false,draftDirty:false,onRestore:async()=>{}},global:{stubs:{RendererButton:Button}}})
  await flushPromises()
  expect(toRaw(provided as typeof view)).toBe(toRaw(view))
  wrapper.unmount();dataSet.destroy()
 })
 it('previews the shared DataView draft while the storage owner remains unchanged', async()=>{
  httpGet.mockImplementation(async(url:string)=>({content:url.startsWith('scenario:')?fixtureText(20):''}))
  const state=createDevStateWithConfigPages([], '')
  state.project.replaceBlueprintChildren([sceneNode()]);await state.selectNode(sceneNode());await state.loadSelectedScenarioViews()
  await state.writeScenarioViewText(fixtureText(92))
  const runtimeData=DataSet.fromJson({scenarioId:'scene',tables:{}})
  previewLoad.mockResolvedValue({dataSet:runtimeData})
  const wrapper=shallowMount(DevPreviewTab,{props:{state}})
  try {
    await flushPromises()
    expect(previewLoad).toHaveBeenCalledOnce()
    expect(previewLoad.mock.calls[0]?.[0].config.toJSON().tables.Orders.views.default.pageSize).toBe(92)
    expect(JSON.parse(state.editor.getScenarioViews('scene')!.getText()).tables.Orders.views.default.pageSize).toBe(20)
    expect(state.pageDataDirty.value).toBe(true);expect(httpPut).not.toHaveBeenCalled()
  } finally {wrapper.unmount()}
  expect(runtimeData.destroyed).toBe(true)
  expect(state.scenarioDefinitionDocument.value?.dataSet.destroyed).toBe(false)
 })
 it('binds text editing and standard undo/save controls to the same definition views', async()=>{
  let remote=fixtureText(20)
  httpGet.mockImplementation(async(url:string)=>({content:url.startsWith('scenario:')?remote:''}))
  httpPut.mockImplementation(async(_url:string,payload:{content:string})=>{remote=payload.content})
  const state=createDevStateWithConfigPages([], '')
  state.project.replaceBlueprintChildren([sceneNode()]);await state.selectNode(sceneNode());await state.loadSelectedScenarioViews()
  const JsonEditor=defineComponent({props:['modelValue','readOnly'],emits:['update:modelValue'],
    template:'<textarea :value="modelValue" :disabled="readOnly" @input="$emit(\'update:modelValue\', $event.target.value)" />'})
  const wrapper=mountDesigner({state,stubs:{SparkJsonEditor:JsonEditor}})
  const button=(label:string)=>wrapper.findAll('button').find(item=>item.text()===label)!
  try {
    await wrapper.get('textarea').setValue(fixtureText(77));await flushPromises()
    expect(state.pageDataDirty.value).toBe(true);expect(httpPut).not.toHaveBeenCalled()
    await button('撤销').trigger('click');await flushPromises()
    expect(state.pageDataDirty.value).toBe(false)
    expect(JSON.parse(wrapper.get('textarea').element.value).tables.Orders.views.default.pageSize).toBe(20)
    await wrapper.get('textarea').setValue('{');await flushPromises()
    expect(wrapper.get('[role="alert"]').text()).not.toBe('')
    expect(button('保存场景视图').attributes('disabled')).toBeDefined()
    await wrapper.get('textarea').setValue(fixtureText(88));await flushPromises()
    await button('保存场景视图').trigger('click');await flushPromises()
    expect(JSON.parse(remote).tables.Orders.views.default.pageSize).toBe(88)
    expect(state.pageDataDirty.value).toBe(false)
  } finally {wrapper.unmount()}
 })
 it('releases the reload lock when installing a document invalidates history work', async()=>{
  httpGet.mockImplementation(async(url:string)=>({content:url.startsWith('scenario:')?fixtureText(20):''}))
  const state=createDevStateWithConfigPages([], '')
  state.project.replaceBlueprintChildren([sceneNode()]);await state.selectNode(sceneNode());await state.loadSelectedScenarioViews()
  const previous=state.scenarioDefinitionDocument.value
  const Button=defineComponent({props:['disabled','label'],emits:['click'],template:'<button :disabled="disabled" @click="$emit(\'click\')">{{label}}<slot /></button>'})
  const wrapper=mountDesigner({state,stubs:{RendererButton:Button,ScenarioHistoryPanel:true,SparkJsonEditor:true}})
  try {
   await flushPromises()
   await wrapper.findAll('button').find(button=>button.text()==='重新加载')!.trigger('click')
   await flushPromises()
   expect(state.scenarioDefinitionDocument.value).not.toBe(previous)
   expect(wrapper.findAll('button').find(button=>button.text()==='重新加载')!.attributes('disabled')).toBeUndefined()
   expect(wrapper.get('[data-test="scene-history"]').attributes('disabled')).toBeUndefined()
  } finally {wrapper.unmount()}
 })
 it('keeps the standard save action available to verify a lost receipt without discarding the draft', async()=>{
  let remote=fixtureText(20)
  httpGet.mockImplementation(async(url:string)=>({content:url.startsWith('scenario:')?remote:''}))
  httpPut.mockImplementation(async(_url:string,payload:{content:string})=>{remote=payload.content;throw new Error('response lost')})
  const state=createDevStateWithConfigPages([], '')
  state.project.replaceBlueprintChildren([sceneNode()]);await state.selectNode(sceneNode());await state.loadSelectedScenarioViews()
  const wrapper=mountDesigner({state,stubs:{SparkJsonEditor:true}})
  const button=()=>wrapper.get('[data-test="scene-save"]')
  try {
   await state.writeScenarioViewText(fixtureText(77));await flushPromises()
   await button().trigger('click');await flushPromises()
   expect(wrapper.get('[role="alert"]').text()).toContain('response lost')
   expect(state.pageDataDirty.value).toBe(true)
   expect(button().text()).toBe('核验场景提交')
   expect(wrapper.get('[role="status"]').text()).toContain('新修改保留到下一次保存')
   expect(button().attributes('disabled')).toBeUndefined()
   await button().trigger('click');await flushPromises()
   expect(state.pageDataDirty.value).toBe(false)
   expect(httpPut).toHaveBeenCalledOnce()
   expect(wrapper.find('[role="alert"]').exists()).toBe(false)
  } finally {wrapper.unmount()}
 })
 it.each(['changed', 'added', 'stable', 'followUp'])('全部保存不接纳等待工具回执期间的场景编辑 %s',async mode=>{
  const remote=new Map([['scenario:scene',fixtureText(20)]])
  httpGet.mockImplementation(async(url:string)=>({content:remote.get(url)??''}))
  const state=createDevStateWithConfigPages([], '')
  state.project.replaceBlueprintChildren([sceneNode()]);await state.selectNode(sceneNode());await state.loadSelectedScenarioViews()
  state.project.markBlueprintClean('node')
  const pageId=state.project.getActivePage()!.pageId
  const file=await state.loadPageToolFileDataView({pageId,fileName:'script.js'})
  await file.editRowById(file.getPkKey(file.currentRow!)!,{text:'saved'})
  state.stagePageToolFileDataView({pageId,fileName:'script.js',text:'saved'})
  if(mode!=='added')await state.writeScenarioViewText(fixtureText(77))
  const view=state.scenarioDefinitionDocument.value!.dataSet.getView('DataViewDefinition')!
  const key=view.getPkKey(view.rows.find(row=>row['viewId']==='default')!)!
  const later=mode==='changed'||mode==='added'
  if(mode==='followUp')state.scenarioDefinitionDocument.value!.dataSet.setSaveCompletionHandler(()=>{throw Error('readback failed')})
  httpPut.mockImplementation(async(url:string,payload:{content:string})=>{
   remote.set(url,payload.content)
   if(url.endsWith('/script.js')&&later)view.updateEditingValue(key,'pageSize',88)
  })
  await state.saveAll()
  expect(state.isPageToolFileDirty('script.js')).toBe(false)
  expect(JSON.parse(remote.get('scenario:scene')!).tables.Orders.views.default.pageSize).toBe(later?20:77)
  if(mode==='followUp'){
   expect(state.statusMessages.value[0]?.text).toContain('写入已确认，后续处理失败')
   expect(state.pageDataDirty.value).toBe(false)
   expect(httpPut).toHaveBeenCalledTimes(2)
   return
  }
  if(later){
   expect(state.statusMessages.value[0]?.text).not.toBe('全部保存已确认')
   expect(state.hasAnyDirty.value).toBe(true)
   expect(view.getEditingRow(key)?.['pageSize']).toBe(88)
   await state.saveAll()
   expect(JSON.parse(remote.get('scenario:scene')!).tables.Orders.views.default.pageSize).toBe(88)
  }
  expect(httpPut).toHaveBeenCalledTimes(2)
  expect(state.statusMessages.value[0]?.text).toBe('全部保存已确认')
 })
 it('reports confirmed tool files and unknown definitions from the real shared workspace save, preserving later edits', async()=>{
  const remote=new Map([['scenario:scene',fixtureText(20)]])
  let release!:()=>void
  const gate=new Promise<void>(resolve=>{release=resolve})
  httpGet.mockImplementation(async(url:string)=>({content:remote.get(url)??''}))
  httpPut.mockImplementation(async(url:string,payload:{content:string})=>{
    remote.set(url,payload.content)
    if(url==='scenario:scene'){await gate;throw new Error('response lost')}
  })
  const state=createDevStateWithConfigPages([], '')
  state.project.replaceBlueprintChildren([sceneNode()]);await state.selectNode(sceneNode());await state.loadSelectedScenarioViews()
  const page=state.project.getActivePage()!
  state.project.markBlueprintClean('node')
  const fileView=await state.loadPageToolFileDataView({pageId:page.pageId,fileName:'script.js'}),fileRow=fileView.currentRow,fileId=fileRow&&fileView.getPkKey(fileRow)
  if(fileId===null||fileId===undefined)throw new Error('fixture file row has no DataView identity')
  await fileView.editRowById(fileId,{text:'console.log("first")'})
  state.stagePageToolFileDataView({pageId:page.pageId,fileName:'script.js',text:'console.log("first")'})
  expect(state.isPageToolFileDirty('script.js')).toBe(true)
  expect(state.isPageToolFileDirty('rule.json')).toBe(false)
  expect(state.hasAnyFileDirty.value).toBe(true)
  await state.writeScenarioViewText(fixtureText(77))
  const saving=state.saveAll()
  await vi.waitFor(()=>expect(httpPut.mock.calls.some(call=>call[0]==='scenario:scene')).toBe(true))
  expect(state.allSaving.value).toBe(true)
  await state.saveAll();expect(httpPut).toHaveBeenCalledTimes(2)
  const document=state.scenarioDefinitionDocument.value!, view=document.dataSet.getView('DataViewDefinition')!
  const row=view.rows.find(item=>item['viewId']==='default')!
  view.updateEditingValue(view.getPkKey(row)!,'pageSize',88)
  release();await saving
  expect(state.allSaving.value).toBe(false)
  expect(page.isDirty()).toBe(false)
  expect(state.statusMessages.value.some(item=>item.text==='工具工作文件本轮提交已确认')).toBe(true)
  expect(state.statusMessages.value[0]?.text).toContain('场景定义保存未完成')
  expect(state.pageDataDirty.value).toBe(true)
  await state.saveAll()
  expect(httpPut).toHaveBeenCalledTimes(2)
  expect(state.statusMessages.value[0]?.text).toBe('本轮提交已确认，仍有新修改待保存')
  expect(view.getEditingRow(view.getPkKey(row)!)?.['pageSize']).toBe(88)
  httpPut.mockImplementation(async(url:string,payload:{content:string})=>{remote.set(url,payload.content)})
  await state.saveAll()
  expect(httpPut).toHaveBeenCalledTimes(3)
  expect(httpPut.mock.calls.filter(call=>String(call[0]).endsWith('/script.js'))).toHaveLength(1)
  expect(httpPut.mock.calls.some(call=>String(call[0]).endsWith('/rule.json')||String(call[0]).endsWith('/style.css'))).toBe(false)
  expect(JSON.parse(remote.get('scenario:scene')!).tables.Orders.views.default.pageSize).toBe(88)
  expect(state.pageDataDirty.value).toBe(false)
  expect(state.statusMessages.value[0]?.text).toBe('全部保存已确认')
 })
 it.each(['save','cancel'] as const)('lets the undispatched scene draft %s while a tool receipt is unknown', async action=>{
  const remote=new Map([['scenario:scene',fixtureText(20)]])
  httpGet.mockImplementation(async(url:string)=>({content:remote.get(url)??''}))
  httpPut.mockImplementation(async(url:string,payload:{content:string})=>{
   remote.set(url,payload.content)
   if(url.endsWith('script.js'))throw new Error('tool receipt lost')
  })
  const state=createDevStateWithConfigPages([], '')
  state.project.replaceBlueprintChildren([sceneNode()]);await state.selectNode(sceneNode());await state.loadSelectedScenarioViews()
  const page=state.project.getActivePage()!
  state.project.markBlueprintClean('node')
  const fileView=await state.loadPageToolFileDataView({pageId:page.pageId,fileName:'script.js'}),fileRow=fileView.currentRow,fileId=fileRow&&fileView.getPkKey(fileRow)
  if(fileId===null||fileId===undefined)throw new Error('fixture file row has no DataView identity')
  await fileView.editRowById(fileId,{text:'submitted'})
  state.stagePageToolFileDataView({pageId:page.pageId,fileName:'script.js',text:'submitted'})
  await state.writeScenarioViewText(fixtureText(77))
  const wrapper=mountDesigner({state,stubs:{SparkJsonEditor:true}})
  try {
   await state.verifyUnconfirmedBlueprintWrites()
   expect(httpPut).not.toHaveBeenCalled()
   await state.saveAll();await flushPromises()
   expect(httpPut).toHaveBeenCalledOnce()
   expect(state.statusMessages.value[0]?.text).toContain('后续场景定义尚未提交')
   expect(state.statusMessages.value[0]?.text).toContain('再次保存先核验原工具提交')
   await state.verifyUnconfirmedBlueprintWrites()
   expect(httpPut).toHaveBeenCalledOnce()
   expect(state.statusMessages.value[0]?.text).toContain('原提交已确认')
   expect(state.pageDataDirty.value).toBe(true)
   const label=action==='save'?'保存场景视图':'撤销'
   const button=wrapper.findAll('button').find(item=>item.text()===label)!
   expect(button.attributes('disabled')).toBeUndefined()
   await button.trigger('click');await flushPromises()
   expect(state.pageDataDirty.value).toBe(false)
   expect(JSON.parse(remote.get('scenario:scene')!).tables.Orders.views.default.pageSize).toBe(action==='save'?77:20)
   await state.saveAll()
   expect(httpPut.mock.calls.filter(call=>String(call[0]).endsWith('script.js'))).toHaveLength(1)
   expect(state.hasAnyDirty.value).toBe(false)
   expect(state.statusMessages.value[0]?.text).toBe('全部保存已确认')
  } finally {wrapper.unmount()}
 })
 it.each(['partial', 'scope', 'dataSetId', 'rowid', 'Name', 'identity', 'foreign', 'spacing'])('rejects an unusable model catalog before drafting (%s)', async mode => {
  httpGet.mockResolvedValue({content: null})
  readModels.mockResolvedValue([{id: 'ONE', metaName: 'Orders'}, {id: 'TWO', metaName: 'Lines'}])
  const state = createDevStateWithConfigPages([], '')
  state.project.replaceBlueprintChildren([sceneNode()])
  await state.selectNode(sceneNode())
  await state.loadSelectedScenarioViews()
  const document = state.scenarioDefinitionDocument.value!
  const view = document.dataSet.getView('Base_DataModel')!
  const apply = vi.spyOn(document, 'setText')
  if (mode === 'partial') view.total++
  if (mode === 'scope') view.queryContext = {dataSpaceId: 'other'}
  if (mode === 'identity') view.rows[1]!['rowid'] = 'ONE'
  if (mode === 'foreign') view.rows[1]!['dataSetId'] = 'other'
  if (mode === 'spacing') view.rows[1]!['Name'] = ' Lines '
  const access = view.fieldAccess.bind(view)
  vi.spyOn(view, 'fieldAccess').mockImplementation((row, field) => field === mode
    ? {...access(row, field), read: 'invisible'} : access(row, field))
  await expect(state.createSelectedScenarioViews()).rejects.toThrow('正式模型')
  expect(apply).not.toHaveBeenCalled()
  expect(document.isDirty).toBe(false)
  expect(httpPut).not.toHaveBeenCalled()
 })

 it('opens vue scene planning without loading a tool and explicitly creates from formal models',async()=>{
  let remote:string|null=null
  httpGet.mockImplementation(async(url:string)=>({content:url.startsWith('scenario:')?remote:''}))
  httpPut.mockImplementation(async(_url:string,payload:{content:string})=>{remote=payload.content})
  readModels.mockResolvedValue([{id:'REAL-ID',metaName:'RealOrders'}])
  const state=createDevStateWithConfigPages([], '')
  const node=sceneNode();if(node.navigation)node.navigation.target='vue:/features/orders'
  state.project.replaceBlueprintChildren([node]);await state.selectNode(node);await state.loadSelectedScenarioViews()
  expect(httpGet.mock.calls.every(call=>String(call[0]) === 'scenario:scene')).toBe(true)
  expect(state.pageDataError.value).toBeNull()
  expect(state.scenarioDefinitionDocument.value?.isPersisted).toBe(false)
  await state.createSelectedScenarioViews()
  expect(JSON.parse(state.scenarioDefinitionDocument.value!.getText())).toEqual({scenarioId:'scene',tables:{RealOrders:{modelBinding:{modelId:'REAL-ID',modelName:'RealOrders'},views:{default:{}}}},viewCascades:[]})
  expect(state.hasAnyDirty.value).toBe(true);expect(httpPut).not.toHaveBeenCalled()
  await state.saveScenarioViewText();expect(state.pageDataDirty.value).toBe(false)
 })
 it('does not fabricate a draft when the backend has no formal models',async()=>{
  httpGet.mockResolvedValue({content:null});readModels.mockResolvedValue([])
  const state=createDevStateWithConfigPages([], '')
  state.project.replaceBlueprintChildren([sceneNode()]);await state.selectNode(sceneNode());await state.loadSelectedScenarioViews()
  await expect(state.createSelectedScenarioViews()).rejects.toThrow('没有正式模型')
  expect(state.scenarioDefinitionDocument.value?.isPersisted).toBe(false);expect(httpPut).not.toHaveBeenCalled()
 })

 it('discards a superseded scenario preview before adopting it', async () => {
  httpGet.mockImplementation(async (url: string) => ({content: url.startsWith('scenario:') ? fixtureText(20) : ''}))
  const state = createDevStateWithConfigPages([], '')
  state.project.replaceBlueprintChildren([sceneNode()])
  await state.selectNode(sceneNode())
  await state.loadSelectedScenarioViews()
  const source = state.scenarioDefinitionDocument.value!.dataSet.getView('DataViewDefinition')!
  const snapshot = await source.previewSource()
  expect(snapshot.version).not.toBeNull()
  let release = () => {}
  const wait = new Promise<void>(resolve => { release = resolve })
  const preview = vi.spyOn(source, 'previewSource').mockImplementationOnce(async () => { await wait; return snapshot })
  const adopt = vi.spyOn(source, 'adoptSource')
  const first = state.loadSelectedScenarioViews(true)
  await flushPromises()
  expect(preview).toHaveBeenCalledOnce()
  await state.loadSelectedScenarioViews(true)
  const current = state.scenarioDefinitionDocument.value
  expect(current).toBeTruthy()
  expect(adopt).toHaveBeenCalledOnce()
  release()
  await first
  expect(adopt).toHaveBeenCalledOnce()
  expect(state.scenarioDefinitionDocument.value).toBe(current)
  expect(httpPut).not.toHaveBeenCalled()
 })

 it('mounts the shared designer for the persisted scene and blocks it while conid is pending',async()=>{
  httpGet.mockImplementation(async(url:string)=>({content:url.startsWith('scenario:')?fixtureText(20):''}))
  const state=createDevStateWithConfigPages([], '')
  state.project.replaceBlueprintChildren([sceneNode()]);await state.selectNode(sceneNode());await state.loadSelectedScenarioViews()
  const Slot=defineComponent({template:'<div><slot /></div>'})
  const Button=defineComponent({props:['disabled'],template:'<button :disabled="disabled"><slot /></button>'})
  const Input=defineComponent({props:['disabled'],template:'<input :disabled="disabled" />'})
  const pending=ref(false),persistedDataSpaceId=computed(()=>'scene'),sceneBindingPending=computed(()=>pending.value)
  const paneState={...state,persistedDataSpaceId,sceneBindingPending}
  const wrapper=shallowMount(DataPlanningPane,{props:{state:paneState,fieldAccess:{read:true,write:true}},global:{stubs:{ElForm:Slot,ElFormItem:Slot,ElButton:Button,ElInput:Input}}})
  expect(wrapper.findComponent(DevDataSetDesigner).exists()).toBe(true)
  expect(wrapper.findComponent(DevDataSetDesigner).props('state')).toBe(paneState)
  pending.value=true
  await wrapper.vm.$nextTick()
  expect(wrapper.findComponent(DevDataSetDesigner).exists()).toBe(false)
  wrapper.unmount()
 })
 it.each(['history', 'history with warning', 'toolbar with warning', 'partial receipt lost'])('reports the actual workbench history save (%s)',async(stage)=>{
  let remote = fixtureText(20)
  httpGet.mockImplementation(async(url:string)=>({content:url.startsWith('scenario:')?remote:''}))
  httpPut.mockImplementation(async(_url:string,payload:{content:string})=>{remote=payload.content})
  const state=createDevStateWithConfigPages([], '')
  state.project.replaceBlueprintChildren([sceneNode()]);await state.selectNode(sceneNode());await state.loadSelectedScenarioViews()
  const list=vi.spyOn(state.editor,'listScenarioVersions').mockResolvedValue([{version:0,fileName:'0__pagedata.json',lastModified:null}])
  const historical=stage==='partial receipt lost'
   ? fixtureText(50).replace('"detail":{}', '"detail":{"pageSize":44}') : fixtureText(50)
  const preview=vi.spyOn(state.editor,'previewScenarioVersion').mockResolvedValue(historical)
  const Button=defineComponent({props:['disabled'],emits:['click'],template:'<button :disabled="disabled" @click="$emit(\'click\')"><slot /></button>'})
  const wrapper=mountDesigner({state,shallow:true,stubs:{RendererButton:Button,ScenarioHistoryPanel:false,ElAlert:true,ElInput:true,ElEmpty:true}})
  await wrapper.get('[data-test="scene-history"]').trigger('click');await vi.waitFor(()=>expect(wrapper.find('[data-test="scene-preview"]').exists()).toBe(true))
  expect(list).toHaveBeenCalled()
  await wrapper.get('[data-test="scene-preview"]').trigger('click');await vi.waitFor(()=>expect(wrapper.find('[data-test="scene-restore"]').exists()).toBe(true))
  expect(httpPut).not.toHaveBeenCalled()
  await wrapper.get('[data-test="scene-restore"]').trigger('click');await flushPromises()
  expect(JSON.parse(state.scenarioDefinitionDocument.value!.getText()).tables.Orders.views.default.pageSize).toBe(50)
  expect(state.pageDataDirty.value).toBe(true);expect(httpPut).not.toHaveBeenCalled()
  const dataSet=state.scenarioDefinitionDocument.value!.dataSet
  const originalSave=dataSet.saveChanges.bind(dataSet)
  if(stage==='partial receipt lost'){
   const source=dataSet.getView('DataViewDefinition')!
   const detail=source.rows.find(row=>row['tableName']==='Orders'&&row['viewId']==='detail')!
   const key=source.getPkKey(detail)!
   expect(source.getEditingRow(key)?.['pageSize']).toBe(44)
   httpPut.mockImplementationOnce(async(_url:string,payload:{content:string})=>{remote=payload.content;throw Error('original receipt lost')})
   const dispatch=vi.spyOn(dataSet,'saveChanges').mockImplementationOnce(options=>{
    source.discardPendingChanges([key]);return originalSave(options)
   })
   try{
    const panel=wrapper.get('[aria-label="场景历史"]')
    await panel.get('[data-test="scene-save"]').trigger('click');await flushPromises()
    expect(source.hasUnconfirmedSave).toBe(true)
    await panel.get('[data-test="scene-save"]').trigger('click');await flushPromises()
    expect(httpPut).toHaveBeenCalledOnce()
    expect(JSON.parse(remote).tables.Orders.views.detail.pageSize).toBeUndefined()
    expect(panel.get('[role="alert"]').text()).toContain('场景定义保存仅部分确认')
    expect(panel.text()).not.toContain('定义已显式保存')
   }finally{dispatch.mockRestore();wrapper.unmount()}
   return
  }
  const receipt=stage!=='history'?vi.spyOn(dataSet,'saveChanges').mockImplementationOnce(async options=>{
   const result=await originalSave(options)
   if(!result.success||!result.data)throw Error('Expected the original confirmed definition receipt')
   return {...result,data:{...result.data,followUpError:Error('工作 Plan 隔离续办失败')}}
  }):undefined
  try {
   const target=stage==='toolbar with warning'?wrapper:wrapper.get('[aria-label="场景历史"]')
   await target.get('[data-test="scene-save"]').trigger('click');await flushPromises()
   expect(JSON.parse(remote).tables.Orders.views.default.pageSize).toBe(50)
   expect(httpPut).toHaveBeenCalledOnce()
   expect(target.text()).toContain(stage==='toolbar with warning'?'场景视图已保存并确认':'定义已显式保存')
   if(receipt)expect(target.text()).toContain('工作 Plan 隔离续办失败')
  }finally{receipt?.mockRestore()}
  expect(preview).toHaveBeenCalledTimes(2)
  await state.writeScenarioViewText(fixtureText(70));await wrapper.vm.$nextTick()
  expect(wrapper.get('[data-test="scene-snapshot"]').attributes()).toHaveProperty('disabled')
  wrapper.unmount()
 })
 it('discards a late scene history after the panel is closed',async()=>{
  httpGet.mockImplementation(async(url:string)=>({content:url.startsWith('scenario:')?fixtureText(20):''}))
  const state=createDevStateWithConfigPages([], '')
  state.project.replaceBlueprintChildren([sceneNode()]);await state.selectNode(sceneNode());await state.loadSelectedScenarioViews()
  let release:((value: {version:number;fileName:string;lastModified:null}[])=>void)|undefined
  const pending=new Promise<{version:number;fileName:string;lastModified:null}[]>(resolve=>{release=resolve})
  vi.spyOn(state.editor,'listScenarioVersions').mockReturnValue(pending)
  const Button=defineComponent({props:['disabled'],emits:['click'],template:'<button :disabled="disabled" @click="$emit(\'click\')"><slot /></button>'})
  const wrapper=mountDesigner({state,shallow:true,stubs:{RendererButton:Button,ScenarioHistoryPanel:false,ElAlert:true,ElInput:true,ElEmpty:true}})
  await wrapper.get('[data-test="scene-history"]').trigger('click')
  await wrapper.get('[data-test="scene-history-close"]').trigger('click')
  release?.([{version:4,fileName:'4__pagedata.json',lastModified:null}]);await pending;await wrapper.vm.$nextTick()
  expect(wrapper.find('[data-test="scene-preview"]').exists()).toBe(false)
  wrapper.unmount()
 })
 it('rejects a late scene version list after changing the selected node',async()=>{
  httpGet.mockImplementation(async(url:string)=>({content:url.startsWith('scenario:')?fixtureText(20):''}))
  const state=createDevStateWithConfigPages([], '')
  state.project.replaceBlueprintChildren([sceneNode()]);await state.selectNode(sceneNode());await state.loadSelectedScenarioViews()
  let release:((value:[])=>void)|undefined
  const pending=new Promise<[]>(resolve=>{release=resolve})
  vi.spyOn(state.editor,'listScenarioVersions').mockReturnValue(pending)
  const listing=state.listScenarioVersions()
  const rejected=expect(listing).rejects.toThrow('目标已切换')
  state.project.selectNode(null)
  release?.([]);await rejected
 })
 it('loads a scene without eagerly loading cfg tool files',async()=>{
  httpGet.mockImplementation(async(url:string)=>{if(!url.startsWith('scenario:'))throw new Error('tool file missing');return {content:fixtureText(20)}})
  const state=createDevStateWithConfigPages([], '')
  state.project.replaceBlueprintChildren([sceneNode()]);await state.selectNode(sceneNode());await state.loadSelectedScenarioViews()
  expect(state.scenarioDefinitionDocument.value?.scenarioId).toBe('scene')
  expect(state.activePageId.value).toBe('orders-page')
  expect(state.statusMessages.value.some(item=>item.text.includes('工具 orders-page 文件加载失败'))).toBe(false)
 })
 it('opens the active file through its DataView without loading PageTool owner text',async()=>{
  httpGet.mockImplementation(async(url:string)=>({content:url.endsWith('/rule.json')?'[]':url.endsWith('/script.js')?'owner duplicate':''}))
  const state=createDevStateWithConfigPages()
  const fileViewLoad=vi.spyOn(state,'loadPageToolFileDataView')
  const wrapper=shallowMount(DevFileEditor,{props:{state},global:{stubs:{RendererForm:true,FieldJson:true,FieldCodeEditor:true,RendererButton:true,RendererTabs:true,RendererTabPane:true,DisplayEmpty:true,DisplayAlert:true,DisplayIcon:true}}})
  try{
   await flushPromises()
   expect(Reflect.has(state.editor,'ensureActivePageFilesLoaded')).toBe(false)
   await vi.waitFor(()=>expect(fileViewLoad.mock.calls.map(([input])=>input.fileName)).toEqual(['rule.json']))
   const fileView=await fileViewLoad.mock.results[0]?.value as unknown as {currentRow:Record<string,unknown>|null;tableName:string;viewId:string}
   expect(fileView.currentRow).toMatchObject({pageId:'orders-page',fileName:'rule.json'})
   expect(fileView.tableName).toBe('ProjectToolFile')
   expect(fileView.viewId).toBe('page-orders-page-rule.json')
  }finally{wrapper.unmount()}
 })
 it('reads the active editor text from the file DataView draft without requiring a PageTool mirror',async()=>{
  httpGet.mockImplementation(async(url:string)=>({content:url.endsWith('/script.js')?'saved baseline':''}))
  const state=createDevStateWithConfigPages()
  await ensureDevStateActivePageLoaded(state)
  const view=await state.loadPageToolFileDataView({pageId:state.activePageId.value,fileName:'script.js'})
  const row=view.currentRow,id=row&&view.getPkKey(row)
  if(id===null||id===undefined)throw new Error('file row missing')
  await view.editRowById(id,{text:'DataView draft'})
  const editor=useDevFileEditor(state,ref('script.js'))
  expect(editor.text.value).toBe('DataView draft')
 })
 it('builds preview content from the file DataView draft without requiring a PageTool mirror',async()=>{
  httpGet.mockImplementation(async(url:string)=>({content:url.endsWith('/script.js')?'saved baseline':''}))
  const state=createDevStateWithConfigPages()
  await selectPreviewNode(state)
  await ensureDevStateActivePageLoaded(state)
  const view=await state.loadPageToolFileDataView({pageId:state.activePageId.value,fileName:'script.js'})
  const row=view.currentRow,id=row&&view.getPkKey(row)
  if(id===null||id===undefined)throw new Error('file row missing')
  await view.editRowById(id,{text:'DataView draft'})
  const Renderer=defineComponent({name:'SparkPageRenderer',props:['pageRuntime','routeSnapshot'],template:'<div />'})
  const wrapper=mount(DevPreviewTab,{props:{state},global:{stubs:{DisplayAlert:true,DisplayEmpty:true,FieldSwitch:true,RendererButton:true,SparkPageRenderer:Renderer}}})
  try {
   await flushPromises()
   const runtime=wrapper.findComponent(Renderer).props('pageRuntime') as PageRuntime
   expect(runtime.tool.getFileText('script.js')).toBe('DataView draft')
   expect(runtime.source).toMatchObject({mode:'preview',publicationRef:null,scenarioIds:[]})
   expect(runtime.source.sourceRevision).toMatch(/^preview:/u)
  } finally {wrapper.unmount()}
 })
 const missingChildren=[{id:'name',type:'r-input',props:{dataField:'missing'}}]
 it.each([
   {type:'r-form',props:{dataViewKey:'extra@Orders@default' as DataViewKey},children:missingChildren},
   {type:'r-table',props:{dataViewKey:'extra@Orders@default' as DataViewKey,toolbar:{tail:{children:missingChildren}}}},
   {type:'r-dialog',props:{footer:{dataViewKey:'extra@Orders@default' as DataViewKey,children:missingChildren}}},
 ])('stops preview before rendering a missing field from the assembled $type view',async node=>{
   const rule=JSON.stringify([{id:'container',...node}])
   httpGet.mockImplementation(async(url:string)=>({content:url.startsWith('scenario:')?fixtureText(20).replaceAll('"scene"','"extra"'):url.endsWith('/rule.json')?rule:''}))
   previewLoad.mockImplementation(async({scenarioId}:{scenarioId:string})=>({dataSet:DataSet.fromJson({scenarioId,tables:{Internal:{modelBinding:{modelId:'orders-model',modelName:'Orders'},columns:[{name:'id',type:'string',isPrimaryKey:true}],views:{default:{}}}}})}))
   const state=createDevStateWithConfigPages()
   await selectPreviewNode(state,'cfg:orders-page?additionalScenarioIds=extra')
   await ensureDevStateActivePageLoaded(state)
   const Renderer=defineComponent({name:'SparkPageRenderer',props:['pageRuntime','routeSnapshot'],template:'<div />'})
   const wrapper=mount(DevPreviewTab,{props:{state},global:{stubs:{DisplayAlert:true,DisplayEmpty:true,FieldSwitch:true,RendererButton:true,SparkPageRenderer:Renderer}}})
   try {
    await flushPromises()
    expect(previewLoad.mock.calls.map(([input])=>input.scenarioId)).toEqual(['extra'])
    expect(wrapper.findComponent(Renderer).exists()).toBe(false)
    expect(wrapper.findAllComponents({name:'DisplayAlert'}).some(alert=>String(alert.props('description')).includes('找不到视图输出字段 missing'))).toBe(true)
    expect(httpPut).not.toHaveBeenCalled()
   } finally {wrapper.unmount()}
 })
 it.each(['dataViewKey','optionDataViewKey','edgeDataViewKey','additionalEdgeDataViewKey'])(
  'loads an additional scenario referenced by a structured zone %s',async property=>{
   const rule=JSON.stringify([{id:'dialog',type:'r-dialog',props:{footer:{children:[{id:'field',type:'r-select',props:{[property]:'extra@Orders@default'}}]}}}])
   httpGet.mockImplementation(async(url:string)=>({content:url.startsWith('scenario:')?fixtureText(20).replaceAll('"scene"','"extra"'):url.endsWith('/rule.json')?rule:''}))
   previewLoad.mockImplementation(async({scenarioId}:{scenarioId:string})=>({dataSet:DataSet.fromJson({scenarioId,tables:{Internal:{modelBinding:{modelId:'orders-model',modelName:'Orders'},columns:[{name:'id',type:'string',isPrimaryKey:true}],views:{default:{}}}}})}))
   const state=createDevStateWithConfigPages()
   await selectPreviewNode(state,'cfg:orders-page?additionalScenarioIds=extra')
   await ensureDevStateActivePageLoaded(state)
   const Renderer=defineComponent({name:'SparkPageRenderer',props:['pageRuntime','routeSnapshot'],template:'<div />'})
   const wrapper=mount(DevPreviewTab,{props:{state},global:{stubs:{DisplayAlert:true,DisplayEmpty:true,FieldSwitch:true,RendererButton:true,SparkPageRenderer:Renderer}}})
   try {
    await flushPromises()
    expect(previewLoad.mock.calls.map(([input])=>input.scenarioId)).toEqual(['extra'])
    const runtime=wrapper.findComponent(Renderer).props('pageRuntime') as PageRuntime
    expect(runtime.resolveView('extra@Orders@default')).toBe(runtime.getDataSet('extra')!.getView('Internal'))
    expect(wrapper.findComponent(Renderer).props('routeSnapshot')).toMatchObject({
      fullPath:'/apps/homepage/__page/orders-page-node?additionalScenarioIds=extra',
      query:{additionalScenarioIds:'extra'},
    })
    expect(httpPut).not.toHaveBeenCalled()
   } finally {wrapper.unmount()}
  },
 )
 it('keeps the preview route snapshot aligned with the main and additional runtime spaces',async()=>{
  const rule=JSON.stringify([{id:'field',type:'r-select',props:{
   dataViewKey:'Orders@default' as DataViewKey,optionDataViewKey:'extra & space@Orders@default',edgeDataViewKey:'third@Orders@default',
  }}])
  httpGet.mockImplementation(async(url:string)=>({content:url.startsWith('scenario:')
   ?fixtureText(20).replaceAll('"scene"',JSON.stringify(url.slice('scenario:'.length))):url.endsWith('/rule.json')?rule:''}))
  previewLoad.mockImplementation(async({scenarioId}:{scenarioId:string})=>({dataSet:DataSet.fromJson({scenarioId,tables:{Internal:{
   modelBinding:{modelId:'orders-model',modelName:'Orders'},columns:[{name:'id',type:'string',isPrimaryKey:true}],views:{default:{}},
  }}})}))
  const state=createDevStateWithConfigPages([], '')
  const node=sceneNode()
  node.navigation!.target='cfg:orders-page?additionalScenarioIds=extra+%26+space&additionalScenarioIds=third'
  previewCalls.set(node.nodeId, {target:node.navigation!.target,main:'scene'})
  state.project.replaceBlueprintChildren([node]);await state.selectNode(node)
  await ensureDevStateActivePageLoaded(state)
  const Renderer=defineComponent({name:'SparkPageRenderer',props:['pageRuntime','routeSnapshot'],template:'<div />'})
  const wrapper=mount(DevPreviewTab,{props:{state},global:{stubs:{DisplayAlert:true,DisplayEmpty:true,FieldSwitch:true,RendererButton:true,SparkPageRenderer:Renderer}}})
  try {
   await flushPromises()
   const renderer=wrapper.findComponent(Renderer)
   const runtime=renderer.props('pageRuntime')
   if (!(runtime instanceof PageRuntime)) throw new Error('preview runtime missing')
   expect(runtime.call.scenarioIds).toEqual(['scene','extra & space','third'])
   const snapshot=renderer.props('routeSnapshot')
   expect(snapshot).toMatchObject({
    path:'/apps/homepage/__page/orders-page-node',
    fullPath:'/apps/homepage/__page/orders-page-node?scenarioId=scene&additionalScenarioIds=extra+%26+space&additionalScenarioIds=third',
    query:{scenarioId:'scene',additionalScenarioIds:['extra & space','third']},
   })
   expect(Object.isFrozen(snapshot.query.additionalScenarioIds)).toBe(true)
   expect(httpPut).not.toHaveBeenCalled()
  } finally {wrapper.unmount()}
 })
 it('invalidates an in-flight file preview immediately across same-page node ABA',async()=>{
  vi.useFakeTimers()
  httpGet.mockImplementation(async(url:string)=>({content:url.endsWith('/rule.json')?'[]':''}))
  const state=createDevStateWithConfigPages()
  await selectPreviewNode(state)
  await ensureDevStateActivePageLoaded(state)
  const read=state.loadPageToolFileDataView
  let release:()=>void=()=>{}
  const pending=new Promise<void>(resolve=>{release=resolve})
  vi.spyOn(state,'loadPageToolFileDataView').mockImplementationOnce(async input=>{await pending;return read(input)})
  const Renderer=defineComponent({name:'SparkPageRenderer',props:['pageRuntime','routeSnapshot'],template:'<div />'})
  const wrapper=mount(DevPreviewTab,{props:{state},global:{stubs:{DisplayAlert:true,DisplayEmpty:true,FieldSwitch:true,RendererButton:true,SparkPageRenderer:Renderer}}})
  try {
   await flushPromises()
   const nodeId=state.selectedNode.value!.nodeId,pageId=state.activePageId.value
   state.project.selectNode(null);state.project.selectNode(nodeId)
   expect(state.activePageId.value).toBe(pageId)
   release();await flushPromises()
   expect(wrapper.findComponent(Renderer).exists()).toBe(false)
   await vi.advanceTimersByTimeAsync(600);await flushPromises()
   expect(wrapper.findComponent(Renderer).exists()).toBe(true)
  } finally {release();wrapper.unmount()}
 })
 it('destroys late scenario data when a preview target changes before the live debounce',async()=>{
  vi.useFakeTimers()
  httpGet.mockImplementation(async(url:string)=>({content:url.startsWith('scenario:')?fixtureText(20):url.endsWith('/rule.json')?'[]':''}))
  const state=createDevStateWithConfigPages([], '')
  state.project.replaceBlueprintChildren([sceneNode()]);await state.selectNode(sceneNode())
  await ensureDevStateActivePageLoaded(state)
  let release:(value:{dataSet:DataSet})=>void=()=>{}
  previewLoad.mockImplementationOnce(()=>new Promise<{dataSet:DataSet}>(resolve=>{release=resolve}))
  const Renderer=defineComponent({name:'SparkPageRenderer',props:['pageRuntime','routeSnapshot'],template:'<div />'})
  const wrapper=mount(DevPreviewTab,{props:{state},global:{stubs:{DisplayAlert:true,DisplayEmpty:true,FieldSwitch:true,RendererButton:true,SparkPageRenderer:Renderer}}})
  const late=DataSet.fromJson({scenarioId:'scene',tables:{}})
  try {
   await flushPromises();expect(previewLoad).toHaveBeenCalledTimes(1)
   state.project.selectNode(null);state.project.selectNode(sceneNode().nodeId)
   release({dataSet:late});await flushPromises()
   expect(wrapper.findComponent(Renderer).exists()).toBe(false)
   expect(late.destroyed).toBe(true)
  } finally {release({dataSet:late});wrapper.unmount()}
 })
 it('keeps the dirty business preview accessible when a refresh is blocked',async()=>{
  vi.useFakeTimers()
  httpGet.mockImplementation(async(url:string)=>({content:url.startsWith('scenario:')?fixtureText(20):url.endsWith('/rule.json')?'[]':''}))
  const state=createDevStateWithConfigPages([], '')
  state.project.replaceBlueprintChildren([sceneNode()]);await state.selectNode(sceneNode())
  await ensureDevStateActivePageLoaded(state)
  const business=DataSet.fromJson({scenarioId:'scene',tables:{Orders:{resourceType:'static-data',
   columns:[{name:'id',type:'string',isPrimaryKey:true},{name:'title',type:'string'}],
   views:{default:{commitMode:'staged',rows:[{id:'order',title:'saved'}]}}}}})
  previewLoad.mockResolvedValueOnce({dataSet:business}).mockImplementation(async()=>({dataSet:DataSet.fromJson({scenarioId:'scene',tables:{}})}))
  const Renderer=defineComponent({name:'SparkPageRenderer',props:['pageRuntime','routeSnapshot'],template:'<div />'})
  let previewPending=()=>false
  const registerPreviewGuard=(guard:()=>boolean)=>{previewPending=guard;return ()=>{previewPending=()=>false}}
  const wrapper=mount(DevPreviewTab,{props:{state,refreshToken:0,registerPreviewGuard},global:{stubs:{DisplayAlert:true,DisplayEmpty:true,FieldSwitch:true,RendererButton:true,SparkPageRenderer:Renderer}}})
  try {
   await flushPromises()
   const runtime=wrapper.findComponent(Renderer).props('pageRuntime') as PageRuntime
   expect(wrapper.findComponent(Renderer).props('routeSnapshot')).toMatchObject({
    path:'/apps/homepage/__page/orders-page-node',
    fullPath:'/apps/homepage/__page/orders-page-node?scenarioId=scene',
    query:{scenarioId:'scene'},
   })
   const view=business.getView('Orders')!
   view.updateEditingValue('order','title','unsaved')
   expect(runtime.isDirty).toBe(true)
   await expect(business.saveChanges()).rejects.toThrow('DATASET_PREVIEW')
   await expect(view.saveChanges()).rejects.toThrow('DATASET_PREVIEW')
   expect(view.getEditingPatch('order')).toEqual({title:'unsaved'})
   expect(state.hasAnyDirty.value).toBe(true)
   await vi.advanceTimersByTimeAsync(600);await flushPromises()
   expect(runtime.configPending).toBe(false)
   expect(previewLoad).toHaveBeenCalledTimes(1)
   state.pageDesignAiRunning.value=true
   await wrapper.setProps({refreshToken:99});await flushPromises()
   expect(wrapper.findComponent(Renderer).props('pageRuntime')).toBe(runtime)
   expect(view.getEditingPatch('order')).toEqual({title:'unsaved'})
   state.pageDesignAiRunning.value=false
   await wrapper.setProps({refreshToken:1});await flushPromises()
   expect(runtime.destroyed).toBe(false)
   expect(view.getEditingPatch('order')).toEqual({title:'unsaved'})
   expect(wrapper.findComponent(Renderer).exists()).toBe(true)
   expect(wrapper.findComponent(Renderer).props('pageRuntime')).toBe(runtime)
   expect(wrapper.findAllComponents({name:'DisplayAlert'}).some(alert=>String(alert.props('description')).includes('未保存'))).toBe(true)
   view.discardEditingRows()
   expect(runtime.isDirty).toBe(false)
   expect(previewPending()).toBe(false)
   view.mutating=true
   view.events.emit('mutatingChanged',true)
   expect(previewPending()).toBe(true)
   expect(state.hasAnyDirty.value).toBe(true)
   await wrapper.setProps({refreshToken:2});await flushPromises()
   expect(runtime.destroyed).toBe(false)
   view.mutating=false
   const unconfirmed=vi.spyOn(view,'hasUnconfirmedSave','get').mockReturnValue(true)
   view.events.emit('mutatingChanged',false)
   expect(runtime.isDirty).toBe(true)
   expect(previewPending()).toBe(true)
   expect(state.hasAnyDirty.value).toBe(true)
   await wrapper.setProps({refreshToken:3});await flushPromises()
   expect(runtime.destroyed).toBe(false)
   unconfirmed.mockRestore()
   view.events.emit('mutatingChanged',false)
   expect(runtime.isDirty).toBe(false)
   expect(previewPending()).toBe(false)
   await wrapper.setProps({refreshToken:4});await flushPromises()
   expect(runtime.destroyed).toBe(true)
  } finally {wrapper.unmount()}
 })
 it.each(['draft','generating','review','unresolved'])('previews the latest file draft when it changes during scenario loading %s',async mode=>{
  vi.useFakeTimers()
  httpGet.mockImplementation(async(url:string)=>({content:url.startsWith('scenario:')?fixtureText(20):url.endsWith('/rule.json')?'[]':url.endsWith('/script.js')?'console.log("old")':''}))
  const state=createDevStateWithConfigPages([], '')
  state.project.replaceBlueprintChildren([sceneNode()]);await state.selectNode(sceneNode())
  await ensureDevStateActivePageLoaded(state)
  let release:(value:{dataSet:DataSet})=>void=()=>{}
  previewLoad.mockImplementationOnce(()=>new Promise<{dataSet:DataSet}>(resolve=>{release=resolve}))
    .mockImplementation(async()=>({dataSet:DataSet.fromJson({scenarioId:'scene',tables:{}})}))
  const Renderer=defineComponent({name:'SparkPageRenderer',props:['pageRuntime','routeSnapshot'],template:'<div />'})
  const wrapper=mount(DevPreviewTab,{props:{state},global:{stubs:{DisplayAlert:true,DisplayEmpty:true,FieldSwitch:true,RendererButton:true,SparkPageRenderer:Renderer}}})
  const late=DataSet.fromJson({scenarioId:'scene',tables:{}})
  try {
   await flushPromises();expect(previewLoad).toHaveBeenCalledTimes(1)
   const view=await state.loadPageToolFileDataView({pageId:'orders-page',fileName:'script.js'})
   if(mode!=='draft'){
    state.pageDesignAiRunning.value=true
    const reviewing=ref(true)
    const pending=vi.spyOn(state.pageAiReview,'value','get')
    let unresolved=false
    const files=vi.spyOn(state,'hasUnresolvedPageAiFiles').mockImplementation(pageId=>pageId==='orders-page'&&unresolved)
    try{
     view.updateEditingValue(view.getPkKey(view.currentRow!)!,'text','console.log("unreviewed")')
     state.notifyExternalDataViewChanged()
     unresolved=mode==='review'||mode==='unresolved'
     if(mode==='unresolved'){
      state.pageDesignAiRunning.value=false
      expect(state.pageAiReview.value).toHaveLength(0)
     }
     if(mode==='review'){
      pending.mockImplementation(()=>reviewing.value?[{sourceText:'测试定义',planningText:'工单策划',description:'工单',name:'script.js',nodeId:'orders-page-node',requestId:'review',
       before:'',proposed:'return 1',validation:'未执行',available:()=>true,readDraft:()=>'',decide:vi.fn()}]:[])
      state.pageDesignAiRunning.value=false
     }
     await wrapper.setProps({refreshToken:1})
     await vi.advanceTimersByTimeAsync(600);await flushPromises()
     expect(previewLoad).toHaveBeenCalledTimes(1)
     expect(wrapper.findComponent(Renderer).exists()).toBe(false)
    } finally {unresolved=false;reviewing.value=false;pending.mockRestore();files.mockRestore();state.pageDesignAiRunning.value=false}
   }
   view.updateEditingValue(view.getPkKey(view.currentRow!)!,'text','console.log("latest")')
   state.notifyExternalDataViewChanged()
   await vi.advanceTimersByTimeAsync(600);await flushPromises()
   release({dataSet:late});await flushPromises()
   const runtime=wrapper.findComponent(Renderer).props('pageRuntime') as PageRuntime
   expect(runtime.tool.getFileText('script.js')).toBe('console.log("latest")')
   expect(late.destroyed).toBe(true)
  } finally {release({dataSet:late});wrapper.unmount()}
 })
 it('binds real preview switches to the editor DataView and releases only its own input table',async()=>{
  vi.useFakeTimers()
  httpGet.mockImplementation(async(url:string)=>({content:url.endsWith('/rule.json')?'[]':''}))
  const state=createDevStateWithConfigPages()
  await selectPreviewNode(state)
  await ensureDevStateActivePageLoaded(state)
  const owner=state.blueprintWorkspaceDataView.value!,runtime=state.blueprintPageRuntime.value!
  const tablesBefore=Object.keys(owner.dataSet.tables).sort()
  const Renderer=defineComponent({name:'SparkPageRenderer',props:['pageRuntime','routeSnapshot'],template:'<div />'})
  const wrapper=mount(DevPreviewTab,{props:{state,refreshToken:0},global:{plugins:[ElementPlus,Spark.createPlugin({registry:Spark.createRegistry()})],stubs:{SparkPageRenderer:Renderer}}})
  try {
   await flushPromises()
   const form=wrapper.findComponent({name:'RendererForm'})
   expect(form.exists()).toBe(true)
   const view=runtime.resolveView(form.props('dataViewKey') as DataViewKey)!
   expect(view.dataTable).toBe(owner.dataSet.getTable(view.tableName))
   const fields=wrapper.findAllComponents({name:'FieldSwitch'})
   expect(fields).toHaveLength(2)
   for(const field of fields){
    const name=String(field.props('dataField')),row=view.currentRow!,id=view.getPkKey(row)!
    expect((view.getEditingRow(id)??row)[name]).toBe(true)
    const control=field.findComponent({name:'ElSwitch'})
    expect(control.props('disabled')).toBe(false)
    control.vm.$emit('update:modelValue',false)
    await flushPromises()
    expect(view.getEditingRow(id)?.[name]).toBe(false)
   }
   const original=wrapper.findComponent(Renderer).props('pageRuntime')
   await wrapper.setProps({refreshToken:1});await flushPromises()
   expect(wrapper.findComponent(Renderer).props('pageRuntime')).toBe(original)
   state.projectRevision.value++
   const file=await state.loadPageToolFileDataView({pageId:'orders-page',fileName:'script.js'})
   file.updateEditingValue(file.getPkKey(file.currentRow!)!,'text','console.log("manual preview")')
   state.notifyExternalDataViewChanged()
   await vi.advanceTimersByTimeAsync(600);await flushPromises()
   const currentForm=wrapper.findComponent({name:'RendererForm'})
   expect(runtime.resolveView(currentForm.props('dataViewKey') as DataViewKey)).toBe(view)
   expect(wrapper.findComponent(Renderer).props('pageRuntime')).toBe(original)
   expect(view.getEditingRow(view.getPkKey(view.currentRow!)!)?.['livePreview']).toBe(false)
   expect(httpPut).not.toHaveBeenCalled()
  } finally {wrapper.unmount()}
  expect(Object.keys(owner.dataSet.tables).sort()).toEqual(tablesBefore)
 })
 it('loads only the requested tool file DataView from the formal ProjectToolFile mapping',async()=>{const state=createDevStateWithConfigPages();const fileView=await state.loadPageToolFileDataView({pageId:'orders-page',fileName:'script.js'});expect(Reflect.has(state.editor,'ensureActivePageFilesLoaded')).toBe(false);expect(appConfig.tables.ProjectToolFile.resourceType).toBe('file');expect(appConfig.tables.ProjectToolFile.resourceId).toBe('project:tool-file');expect(appConfig.tables.ProjectToolFile.columns.map(column=>column.name)).toEqual(['fileKey','pageId','fileName','versionId','text','localDirty']);expect(fileView.tableName).toBe('ProjectToolFile');expect(fileView.dataTable?.resourceId).toBe('project:tool-file');expect(fileView.viewId).toBe('page-orders-page-script.js');expect(fileView.currentRow).toMatchObject({pageId:'orders-page',fileName:'script.js'});expect(state.pageFileNames).toEqual(['rule.json','script.js','style.css'])})
 it('loads scene views through the scene gateway and undoes to a clean shared baseline',async()=>{let remote=fixtureText(20);httpGet.mockImplementation(async(url:string)=>({content:url.startsWith('scenario:')?remote:''}));httpPut.mockImplementation(async(_url:string,payload:{content:string})=>{remote=payload.content});const state=createDevStateWithConfigPages();state.project.replaceBlueprintChildren([sceneNode()]);await state.selectNode(sceneNode());await state.loadSelectedScenarioViews();expect(state.scenarioDefinitionDocument.value?.scenarioId).toBe('scene');await state.writeScenarioViewText(fixtureText(50));expect(state.pageDataDirty.value).toBe(true);expect(await state.scenarioDefinitionDocument.value?.undo()).toBe(true);state.scenarioDefinitionRevision.value++;expect(state.pageDataDirty.value).toBe(false);await state.writeScenarioViewText(fixtureText(70));await state.saveScenarioViewText();expect(JSON.parse(remote)).toEqual(JSON.parse(fixtureText(70)));expect(state.pageDataDirty.value).toBe(false);expect(state.project.readDirtyProjection().dirtyFiles).not.toContain('pagedata.json')})
 it('rejects model structure edits and preserves the last valid scene document',async()=>{httpGet.mockImplementation(async(url:string)=>({content:url.startsWith('scenario:')?fixtureText(20):''}));const state=createDevStateWithConfigPages();state.project.replaceBlueprintChildren([sceneNode()]);await state.selectNode(sceneNode());await state.loadSelectedScenarioViews();const previous=state.scenarioDefinitionDocument.value?.getText();await expect(state.writeScenarioViewText(JSON.stringify({scenarioId:'scene',tables:{Orders:{columns:[],views:{default:{}}}}}))).rejects.toThrow();expect(state.scenarioDefinitionDocument.value?.getText()).toBe(previous);expect(state.pageDataDirty.value).toBe(false)})
})
