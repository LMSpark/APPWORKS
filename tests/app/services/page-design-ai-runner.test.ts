import {beforeEach,describe,expect,it,vi} from 'vitest'
import {DataSet, type DataViewKey} from '@spark-appworks/spark-data'
import type {PageDesignFileCall} from '@/services/page-design/page-design-inline-delivery'
import {ProjectWorkspace,ScenarioViewConfig,type PageToolFileName} from '@spark-appworks/spark-project-model'
import type {AiRunAdapterState,AiRunSnapshot} from '@spark-appworks/spark-app'
import type {AiAgentHost} from '@spark-appworks/spark-ai/agent'
import {readPageDesignRunContext} from '@/services/page-design/page-design-gates'
import {guardPageDesignEditor} from '@/services/page-design/page-design-operation-guard'
import {runPageDesignAiSession} from '@/services/page-design/page-design-ai-runner'
import {createPageFileResourceView} from '@/platform-adapters/page-delivery/page-tool-file-dataview'
import { Spark, registerAllRenderers, type REntityPickerProps } from '@spark-appworks/spark-component'
registerAllRenderers()

const storage=vi.hoisted(()=>({files:new Map<string,string>()}))
vi.mock('@/platform-adapters/page-delivery/file-transport',()=>({
  createPageToolFilesIo:()=>({
    list:async()=>[],
    read:async(appId:string,pageId:string,fileName:string)=>storage.files.get(`${appId}/${pageId}/${fileName}`)??null,
    upload:async(input:{appId:string;pageId:string;fileName:string;text:string})=>{storage.files.set(`${input.appId}/${input.pageId}/${input.fileName}`,input.text)},
    remove:async(appId:string,pageId:string,fileName:string)=>{storage.files.delete(`${appId}/${pageId}/${fileName}`)},
    listVersions:async()=>[],uploadVersion:async()=>{},readVersion:async()=>null,
  }),
}))

vi.mock('@/services/ai/agent-workflow-bindings',async importOriginal=>{
  const actual=await importOriginal<typeof import('@/services/ai/agent-workflow-bindings')>()
  return {...actual,activatePageDesignAgentWorkflow:vi.fn(async(options:{host:AiAgentHost})=>({host:options.host,source:{sha256:'page-original'}}))}
})

function createEditor():ProjectWorkspace{
  const editor=new ProjectWorkspace({projectId:'demo',blueprint:{}})
  editor.project.replaceBlueprintTree({nodeId:'root',parentNodeId:'',projectId:'demo',kind:'module',capability:{name:'Root',description:'项目需求'},source:{},children:[
    {nodeId:'orders',parentNodeId:'root',projectId:'demo',kind:'page',capability:{name:'订单',description:'订单列表页面'},
      navigation:{title:'订单',target:'cfg:orders',order:0,publishInMenu:true,showChildren:false,beginGroup:false},source:{implGate:'open',upstreamContractsSatisfied:true}},
  ]})
  editor.project.openPageDesign('orders')
  editor.project.setActivePage('orders')
  editor.project.markPageLoadedChanged('orders',true)
  return editor
}

function createDataSet():DataSet{
  return DataSet.fromJson({scenarioId:'META',tables:{ProjectToolFile:{resourceType:'file',resourceId:'project:tool-file',
    columns:[{name:'fileKey',type:'string',isPrimaryKey:true},{name:'pageId',type:'string'},{name:'fileName',type:'string'},
      {name:'versionId',type:'string'},{name:'text',type:'string'},{name:'localDirty',type:'boolean'}],views:{default:{autoLoad:false}}}}})
}

async function bindScriptFile(editor:ProjectWorkspace, fileName: PageToolFileName = 'script.js'){
  const dataSet=createDataSet()
  storage.files.set(`demo/orders/${fileName}`,fileName === 'rule.json' ? '[]' : 'baseline')
  const view=createPageFileResourceView({dataSet,appId:'demo',pageId:'orders',fileName,workspace:editor,assertCurrent:()=>undefined})
  view.queryContext={...view.queryContext,appId:'demo'}
  await view.refresh()
  editor.project.findPageTool('orders')!.bindFileDataView(fileName,view)
  const row=view.currentRow,id=row&&view.getPkKey(row)
  if(!row||id===null||id===undefined)throw new Error('formal ProjectToolFile DataView returned no script row')
  const savePageFile=async(call:PageDesignFileCall)=>{
    const {pageId,name,text}=call
    const target=view.rows.find(candidate=>candidate['pageId']===pageId&&candidate['fileName']===name)
    const targetId=target&&view.getPkKey(target)
    if(!target||targetId===null||targetId===undefined)throw new Error('FileResource save target is missing')
    if(view.getEditingRow(targetId)?.['text']!==text)throw new Error('submitted file text differs from DataView edit overlay')
    const receipt=await dataSet.saveChanges({views:[{tableName:view.tableName,viewId:view.viewId,ids:[targetId]}]})
    if(!receipt.success)throw receipt.error??new Error(receipt.message)
    return receipt.data && {call, receipt:receipt.data}
  }
  return {dataSet,view,id,savePageFile}
}

function emptyAiRunSnapshot():AiRunSnapshot{
  return {trace:{streamText:'',reasoningText:'',isStreaming:false,isReasoning:false,entries:[],toolCalls:[]},agUiEvents:[],timeline:[]}
}
function createAdapter(run:AiRunAdapterState['run']):AiRunAdapterState{
  return {isRunning:vi.fn(()=>false),abort:vi.fn(),snapshot:vi.fn(emptyAiRunSnapshot),subscribe:vi.fn(()=>()=>{}),run}
}

function scriptEditor(editor: ProjectWorkspace, callId?: string) {
  const context = readPageDesignRunContext('source-test')
  if (!context) throw Error('缺少本次脚本上下文')
  return guardPageDesignEditor(editor, context.allowedOperations, callId ? {
    ...context, toolCall: {toolName:'model_script', turnId:'turn', round:1, callId},
  } : context)
}

describe('runPageDesignAiSession DataView editing',()=>{
  beforeEach(()=>storage.files.clear())

  it.each(['selected', 'closed', 'ambiguous', 'switched', 'returned', 'replaced', 'rebound', 'version', 'attachment'])('keeps the original node for shared work-order pages (%s)', async mode => {
    const editor = createEditor()
    const root = editor.project.blueprintTree
    const entry = root.children[0]!
    const second = {
      ...entry, nodeId: 'dispatch', capability: { name: '派工', description: '办理工单分派' },
      source: { implGate: mode === 'closed' ? 'closed' : 'open', upstreamContractsSatisfied: true },
    }
    const shared = { ...root, children: [entry, second] }
    editor.project.replaceBlueprintTree(shared, { selectedNodeId: mode === 'ambiguous' ? null : 'dispatch' })
    editor.project.setActivePage('orders')
    editor.project.markPageLoadedChanged('orders', true)
    const { dataSet, savePageFile } = await bindScriptFile(editor)
    const save = vi.fn(savePageFile)
    const adapter = createAdapter(async command => {
      if (mode === 'selected') expect(command.input).toMatchObject({ effectiveDescription: expect.stringContaining('办理工单分派') })
      scriptEditor(editor).project.writePageFile({ fileName: 'script.js', text: 'candidate' })
      if (mode === 'switched' || mode === 'returned') editor.project.selectNode(entry.nodeId)
      if (mode === 'returned') editor.project.selectNode('dispatch')
      if (mode === 'replaced') editor.project.replaceBlueprintTree(shared, { selectedNodeId: 'dispatch' })
      if (mode === 'version' || mode === 'attachment') {
        const node = editor.project.findNodeById('dispatch')!
        const data = node.toNodeData()
        const key = mode === 'version' ? 'VersionId' : 'planningAttachmentRef'
        node.applyBlueprintPatch({ ...data, source: { ...data.source, [key]: 'changed' } })
      }
      if (mode === 'rebound') {
        const node = editor.project.findNodeById('dispatch')!
        node.applyBlueprintPatch({ ...node.toNodeData(), dataSpace: { scenarioId: 'query', models: [] } })
      }
      return 'completed'
    })
    const called = vi.spyOn(adapter, 'run')
    try {
      const run = runPageDesignAiSession({
        requestId: 'source-test', pageId: 'orders', description: '编辑派工', editor, adapter,
        saveDirtyFilesAfterRun: true, savePageFile: save,
      })
      if (mode === 'selected') {
        expect((await run).delivery).toMatchObject({ nodeId: 'dispatch', pageId: 'orders', status: 'saved' })
        expect(save).toHaveBeenCalledOnce()
      } else {
        await expect(run).rejects.toThrow(mode === 'closed' ? /implGate=closed/ : /PAGE_DESIGN_NODE/)
        if (mode === 'closed' || mode === 'ambiguous') expect(called).not.toHaveBeenCalled()
        expect(save).not.toHaveBeenCalled()
      }
    } finally { dataSet.destroy(); editor.dispose() }
  })

  it.each(['during-version','during-attachment','review-version','review-attachment','stable'])(
    'binds work-order generation and review to the original planning ancestry (%s)', async mode => {
      const editor = createEditor()
      const {dataSet,savePageFile} = await bindScriptFile(editor)
      const save = vi.fn(savePageFile)
      const root = editor.project.rootNode!
      const change = () => {
        const original = root.toNodeData()
        const key = mode.endsWith('version') ? 'VersionId' : 'planningAttachmentRef'
        root.applyBlueprintPatch({...original,source:{...original.source,[key]:'new-material'}})
      }
      try {
        const run = runPageDesignAiSession({
          editor, requestId:'source-test', pageId:'orders', description:'工单查询',
          saveDirtyFilesAfterRun:mode.startsWith('during'), savePageFile:save,
          adapter:createAdapter(async () => {
            scriptEditor(editor).project.writePageFile({fileName:'script.js', text:'candidate'})
            if (mode.startsWith('during')) change()
            return 'completed'
          }),
        })
        if (mode.startsWith('during')) await expect(run).rejects.toThrow('PAGE_DESIGN_NODE_CHANGED')
        else {
          const result = await run
          if (mode.startsWith('review')) change()
          for (const decision of ['accept','modified'] as const) {
            const review = () => result.assertReviewTarget('script.js', decision)
            if (mode === 'stable') expect(review).not.toThrow()
            else expect(review).toThrow('PAGE_DESIGN_NODE_CHANGED')
          }
        }
        expect(save).not.toHaveBeenCalled()
      } finally {dataSet.destroy(); editor.dispose()}
    })

  it.each(['dispatch', 'devices', 'query', '', ' dispatch '])('checks node scenario before metadata access (%s)', async scenarioId => {
    const editor = createEditor()
    const root = editor.project.blueprintTree
    const entry = root.children[0]!
    editor.project.replaceBlueprintTree({ ...root, children: [
      { ...entry, dataSpace: { scenarioId: 'query', models: [] } },
      { ...entry, nodeId: 'dispatch-node', dataSpace: { scenarioId: 'dispatch', models: [] },
        navigation: { ...entry.navigation!, target: 'cfg:orders?additionalScenarioIds=devices' } },
    ] }, { selectedNodeId: 'dispatch-node' })
    editor.project.setActivePage('orders')
    editor.project.markPageLoadedChanged('orders', true)
    const load = vi.spyOn(editor, 'loadScenarioDefinitions').mockRejectedValue(new Error('metadata probe'))
    try {
      const run = runPageDesignAiSession({ editor, pageId: 'orders', description: '派工', scenarioId })
      if (scenarioId === 'dispatch' || scenarioId === 'devices') {
        await expect(run).rejects.toThrow('metadata probe')
        expect(load).toHaveBeenCalledWith({ scenarioId })
      } else {
        await expect(run).rejects.toThrow('PAGE_DESIGN_SCENARIO_SCOPE')
        expect(load).not.toHaveBeenCalled()
      }
    } finally { editor.dispose() }
  })

  it('does not load scenario metadata when dataSet access is disabled', async () => {
    const editor = createEditor()
    const load = vi.spyOn(editor, 'loadScenarioDefinitions')
    try {
      const result = await runPageDesignAiSession({
        editor, pageId: 'orders', description: '只读页面', scenarioId: 'SCENE-A',
        allowedOperations: { dataSet: false }, adapter: createAdapter(async () => 'completed'),
      })
      expect(load).not.toHaveBeenCalled()
      expect(result.delivery.artifacts).toEqual([])
    } finally { editor.dispose() }
  })

  it.each(['cancel', 'denied', 'expanded', 'manual', 'stale'])('prevents unintended page-file submission for %s', async mode => {
    const editor = createEditor(), { dataSet, view, id, savePageFile } = await bindScriptFile(editor)
    const save = vi.fn(savePageFile)
    const scope: PageToolFileName[] = ['style.css']
    const allowedOperations = { script: mode !== 'denied' }
    let current = true
    try {
      if (mode === 'manual') editor.project.writePageFile({ fileName: 'script.js', text: 'draft' })
      const adapter = createAdapter(async () => {
        if (mode === 'denied') {
          editor.project.writePageFile({ fileName: 'script.js', text: 'draft' })
          expect(() => scriptEditor(editor).project.writePageFile({ fileName: 'script.js', text: 'blocked' })).toThrow('未放行')
        } else if (mode !== 'manual') scriptEditor(editor).project.writePageFile({ fileName: 'script.js', text: 'draft' })
        scope.push('script.js')
        allowedOperations.script = true
        if (mode === 'stale') current = false
        return mode === 'cancel' ? 'aborted' : 'completed'
      })
      const run = runPageDesignAiSession({
        requestId: 'source-test', pageId: 'orders', description: '核对页面', editor, adapter, allowedOperations,
        ...(mode === 'expanded' ? { deliverySaveFileNames: scope } : {}),
        assertCurrent: () => { if (!current) throw Error('已切换') },
        saveDirtyFilesAfterRun: true, savePageFile: save,
      })
      if (mode === 'cancel') await expect(run).rejects.toThrow('取消')
      else if (mode === 'stale') await expect(run).rejects.toThrow('已切换')
      else expect((await run).savedDirtyFileNames).toEqual([])
      expect(save).not.toHaveBeenCalled()
      expect(view.getEditingRow(id)?.['text']).toBe('draft')
      expect(storage.files.get('demo/orders/script.js')).toBe('baseline')
    } finally { dataSet.destroy(); editor.dispose() }
  })

  it.each(['manualOnly', 'manualBefore', 'manualAfter', 'scriptTwice'])('attributes this run to its guarded write (%s)', async mode => {
    const editor = createEditor(), { dataSet, view, id, savePageFile } = await bindScriptFile(editor)
    const save = vi.fn(savePageFile)
    try {
      const adapter = createAdapter(async () => {
        const script = scriptEditor(editor, 'first')
        const human = () => editor.project.writePageFile({ fileName: 'script.js', text: 'human' })
        if (mode === 'manualOnly' || mode === 'manualBefore') human()
        if (mode !== 'manualOnly') script.project.writePageFile({ fileName: 'script.js', text: 'first' })
        if (mode === 'manualAfter') human()
        if (mode === 'scriptTwice') script.project.openPageDesign('orders').setFileText('script.js', 'second')
        return 'completed'
      })
      const run = runPageDesignAiSession({
        requestId: 'source-test', pageId: 'orders', description: '更新订单', editor, adapter,
        saveDirtyFilesAfterRun: true, savePageFile: save,
      })
      if (mode === 'manualBefore') await expect(run).rejects.toThrow('草稿已变化')
      else {
        const result = await run
        expect(result.requestId).toBe('source-test')
        expect(result.candidateFileNames).toEqual(mode === 'scriptTwice' ? ['script.js'] : [])
        const toolCalls = [{toolName:'model_script', turnId:'turn', round:1, callId:'first'}]
        const artifact = result.delivery.artifacts.find(file => file.name === 'script.js')
        expect(artifact?.toolCalls).toEqual(mode === 'scriptTwice' ? toolCalls : undefined)
        expect(result.fileCandidates).toEqual(mode === 'manualOnly' ? [] : [{
          toolCalls,
          name: 'script.js', before: 'baseline', proposed: mode === 'scriptTwice' ? 'second' : 'first',
        }])
        expect(Object.isFrozen(result.fileCandidates)).toBe(true)
      }
      if (mode === 'scriptTwice') {
        expect(save).toHaveBeenCalledOnce()
        expect(storage.files.get('demo/orders/script.js')).toBe('second')
      } else {
        expect(save).not.toHaveBeenCalled()
        expect(view.getEditingRow(id)?.['text']).toBe('human')
        expect(storage.files.get('demo/orders/script.js')).toBe('baseline')
      }
    } finally { dataSet.destroy(); editor.dispose() }
  })

  it('rejects another page and retires a captured script editor when the run finishes', async () => {
    const editor = createEditor(), { dataSet, view, id } = await bindScriptFile(editor)
    let late: (() => void) | undefined
    try {
      const adapter = createAdapter(async () => {
        const script = scriptEditor(editor)
        expect(() => script.project.writePageFile({
          pageId: 'other', fileName: 'script.js', text: 'foreign',
        })).toThrow('PAGE_DESIGN_REQUEST_MISMATCH')
        const tool = script.project.openPageDesign('orders')
        late = () => tool.setFileText('script.js', 'late')
        return 'completed'
      })
      await runPageDesignAiSession({ requestId: 'source-test', pageId: 'orders', description: '检查', editor, adapter })
      if (!late) throw Error('缺少晚到回调')
      expect(late).toThrow('本轮编辑已结束')
      expect(view.hasEditingChanges(id)).toBe(false)
    } finally { dataSet.destroy(); editor.dispose() }
  })

  it('keeps a real FileResource edit pending by default',async()=>{
    const editor=createEditor(),{dataSet,view,id}=await bindScriptFile(editor)
    try{
      const adapter=createAdapter(vi.fn(async()=>{editor.project.writePageFile({fileName:'script.js',text:'export default {}'});return 'completed' as const}))
      const result=await runPageDesignAiSession({pageId:'orders',description:'生成订单页',editor,adapter})
      expect(result.changedFileNames).toEqual(['script.js'])
      expect(result.dirtyFileNames).toEqual(['script.js'])
      expect(result.savedDirtyFileNames).toEqual([])
      expect(view.getEditingRow(id)?.['text']).toBe('export default {}')
      expect(view.hasEditingChanges(id)).toBe(true)
      expect(storage.files.get('demo/orders/script.js')).toBe('baseline')
    }finally{dataSet.destroy();editor.dispose()}
  })

  it('auto delivery accepts the exact DataView receipt through FileResource',async()=>{
    const editor=createEditor(),{dataSet,view,id,savePageFile}=await bindScriptFile(editor)
    try{
      const adapter=createAdapter(vi.fn(async()=>{scriptEditor(editor).project.writePageFile({fileName:'script.js',text:'export default {}'});return 'completed' as const}))
      const result=await runPageDesignAiSession({requestId:'source-test',pageId:'orders',description:'生成订单页',editor,adapter,saveDirtyFilesAfterRun:true,savePageFile})
      expect(result.definitionSource.sha256).toBe('page-original')
      expect(result.savedDirtyFileNames).toEqual(['script.js'])
      expect(result.dirtyFileNames).toEqual([])
      expect(view.hasEditingChanges(id)).toBe(false)
      expect(storage.files.get('demo/orders/script.js')).toBe('export default {}')
    }finally{dataSet.destroy();editor.dispose()}
  })

  it('preserves the confirmed receipt when the page becomes stale during delivery', async () => {
    const editor = createEditor(), { dataSet, savePageFile } = await bindScriptFile(editor)
    let current = true
    const adapter = createAdapter(async () => {
      scriptEditor(editor).project.writePageFile({ fileName: 'script.js', text: 'confirmed' })
      return 'completed'
    })
    try {
      await expect(runPageDesignAiSession({requestId:'source-test',
        pageId: 'orders', description: '生成脚本', editor, adapter, saveDirtyFilesAfterRun: true,
        assertCurrent: () => { if (!current) throw Error('已切换') },
        savePageFile: async call => {
          const receipt = await savePageFile(call)
          current = false
          return receipt
        },
      })).rejects.toMatchObject({
        __sparkAiDeliveryExtras: { delivery: { status: 'failed', artifacts: [{ name: 'script.js', status: 'saved' }] } },
      })
      expect(storage.files.get('demo/orders/script.js')).toBe('confirmed')
    } finally { dataSet.destroy(); editor.dispose() }
  })

  it('keeps a real DataView edit pending when the inline run fails',async()=>{
    const editor=createEditor(),{dataSet,view,id}=await bindScriptFile(editor)
    try{
      const adapter=createAdapter(vi.fn(async()=>{editor.project.writePageFile({fileName:'script.js',text:'export default {}'});throw new Error('run failed')}))
      await expect(runPageDesignAiSession({pageId:'orders',description:'生成订单页',editor,adapter})).rejects.toThrow('run failed')
      expect(view.hasEditingChanges(id)).toBe(true)
      expect(view.getEditingRow(id)?.['text']).toBe('export default {}')
      expect(storage.files.get('demo/orders/script.js')).toBe('baseline')
    }finally{dataSet.destroy();editor.dispose()}
  })
})

it.each([
  ['orderTitle', 'currentRow', true], ['orderTitle.detail', 'currentRow', true],
  ['title', 'currentRow', false], ['internal', 'currentRow', false],
  ['orderTitle', 'set-field', true], ['internal', 'set-field', false],
  ['missing', 'value', false], ['total', 'aggregateResult', true], ['caption', 'currentRow', true],
])('checks each AI field against the same named view before saving %s/%s', async (field, member, valid) => {
  storage.files.clear()
  const editor = createEditor()
  const root = editor.project.blueprintTree
  const entry = root.children[0]!
  editor.project.replaceBlueprintTree({...root, children:[
    {...entry, navigation:{...entry.navigation!,target:'cfg:orders?additionalScenarioIds=EXTRA'}},
  ]}, {selectedNodeId:entry.nodeId})
  editor.project.setActivePage('orders')
  editor.project.markPageLoadedChanged('orders', true)
  const {dataSet, savePageFile} = await bindScriptFile(editor, 'rule.json')
  const save = vi.fn(savePageFile)
  const projection = {fieldId:'1',source:'resource',resourceFieldId:'1',resourceField:'title',viewField:'orderTitle',
    type:'string',label:'',output:true,sortOrder:0,sortDirection:null,group:0,distinct:false,primaryKey:false,
    value:'',valueFunction:'',expression:''}
  const config = new ScenarioViewConfig('EXTRA',JSON.stringify({scenarioId:'EXTRA',tables:{
    Internal:{modelBinding:{modelId:'1',modelName:'Orders'},columns:[{name:'caption',type:'string',computeExpression:'orderTitle'}],views:{default:{},list:{fieldProjection:[
      projection,{...projection,fieldId:'2',resourceFieldId:'2',resourceField:'internal',viewField:'internal',output:false},
    ]}}},
  }}))
  const readScenarioConfig = vi.fn(()=>config)
  const dataViewKey = 'EXTRA@Orders@list'
  const text = JSON.stringify([{id:'list',type:'r-table',props:{dataViewKey},children:[
    member === 'set-field'
      ? {type:'r-button',id:'assign',props:{on:{click:{action:'set-field',dataViewKey,field,value:false}}}}
      : {type:'r-text',id:'label',props:{dataViewKey,dataMember:member,dataField:field}},
  ]}])
  try {
    const run = runPageDesignAiSession({editor,readScenarioConfig,requestId:'source-test',pageId:'orders',description:'工单标题',
      adapter:createAdapter(async()=>{
        scriptEditor(editor).project.writePageFile({fileName:'rule.json',text})
        return 'completed'
      }),saveDirtyFilesAfterRun:true,savePageFile:save})
    if (valid) expect((await run).delivery.status).toBe('saved')
    else await expect(run).rejects.toThrow('视图输出字段')
    expect(save).toHaveBeenCalledTimes(valid ? 1 : 0)
    expect(readScenarioConfig).toHaveBeenCalledOnce()
  } finally {dataSet.destroy();editor.dispose()}
})

it.each(['absent', 'unloaded', 'excluded'])('checks unresolved scene before automatic rule delivery %s', async mode => {
  storage.files.clear()
  const editor = createEditor()
  const root = editor.project.blueprintTree
  const entry = root.children[0]!
  editor.project.replaceBlueprintTree({...root, children: [
    {...entry, navigation: {...entry.navigation!, target: 'cfg:orders?additionalScenarioIds=EXTRA'}},
  ]}, {selectedNodeId: entry.nodeId})
  editor.project.setActivePage('orders')
  editor.project.markPageLoadedChanged('orders', true)
  const {dataSet, savePageFile} = await bindScriptFile(editor, 'rule.json')
  const save = vi.fn(savePageFile)
  const interrupted = vi.fn()
  const text = JSON.stringify([{id:'list',type:'r-table',props:{dataViewKey:'EXTRA@Orders@default' as DataViewKey}}])
  try {
    const run = runPageDesignAiSession({
      editor, requestId:'source-test', pageId:'orders', description:'工单列表',
      ...(mode === 'absent' ? {} : {readScenarioConfig: () => undefined}),
      ...(mode === 'excluded' ? {deliverySaveFileNames:['script.js' as const]} : {}),
      adapter:createAdapter(async () => {
        scriptEditor(editor).project.writePageFile({fileName:'rule.json',text})
        return 'completed'
      }),
      events:{onInterruptedFiles:interrupted}, saveDirtyFilesAfterRun:true, savePageFile:save,
    })
    if (mode === 'excluded') {
      const result = await run
      expect(result.delivery.status).toBe('skipped')
      expect(result.ruleValidation).toContain('page-tool-reference/v4')
      expect(result.ruleValidation).toContain('待核场景：EXTRA')
      expect(interrupted).not.toHaveBeenCalled()
    } else {
      await expect(run).rejects.toThrow('待核场景：EXTRA')
      expect(interrupted).toHaveBeenCalledExactlyOnceWith([expect.objectContaining({name:'rule.json',proposed:text})])
    }
    expect(save).not.toHaveBeenCalled()
    expect(storage.files.get('demo/orders/rule.json')).toBe('[]')
  } finally {dataSet.destroy(); editor.dispose()}
})

it.each(['OTHER@Orders@default', 'Orders@default', 'EXTRA@Orders@default',
  'EXTRA@Internal@default', 'EXTRA@Orders@missing', 'EXTRA@Duplicate@default', 'EXTRA@Orders@list'])(
  'checks AI rule bindings against the original node before delivery (%s)', async binding => {
    storage.files.clear()
    const editor = createEditor()
    const root = editor.project.blueprintTree
    const entry = root.children[0]!
    editor.project.replaceBlueprintTree({...root, children: [
      {...entry, dataSpace: {scenarioId: 'OTHER', models: []}},
      {...entry, nodeId: 'dispatch', navigation: {...entry.navigation!, target: 'cfg:orders?additionalScenarioIds=EXTRA'}},
    ]}, {selectedNodeId: 'dispatch'})
    editor.project.setActivePage('orders')
    editor.project.markPageLoadedChanged('orders', true)
    const {dataSet, savePageFile} = await bindScriptFile(editor, 'rule.json')
    const save = vi.fn(savePageFile)
    const text = JSON.stringify([{id: 'list', type: 'r-table', props: {dataViewKey: binding}}])
    const readScenarioConfig = vi.fn((scenarioId:string)=>new ScenarioViewConfig(scenarioId,JSON.stringify({
      scenarioId,tables:{
        Internal:{modelBinding:{modelId:'1',modelName:'Orders'},views:{default:{},list:{}}},
        A:{modelBinding:{modelId:'2',modelName:'Duplicate'},views:{default:{}}},
        B:{modelBinding:{modelId:'3',modelName:'Duplicate'},views:{default:{}}},
      },
    })))
    const interrupted = vi.fn()
    try {
      const run = runPageDesignAiSession({
        editor, readScenarioConfig, requestId: 'source-test', pageId: 'orders', description: '办理工单',
        adapter: createAdapter(async () => {
          scriptEditor(editor).project.writePageFile({fileName: 'rule.json', text})
          return 'completed'
        }),
        events: {onInterruptedFiles: interrupted}, saveDirtyFilesAfterRun: true, savePageFile: save,
      })
      if (binding==='EXTRA@Orders@default'||binding==='EXTRA@Orders@list') {
        expect((await run).delivery.status).toBe('saved')
        expect(save).toHaveBeenCalledOnce()
      } else {
        await expect(run).rejects.toThrow(binding.startsWith('EXTRA@')?'模型或命名视图':'引用了未声明的数据空间')
        expect(save).not.toHaveBeenCalled()
        expect(interrupted).toHaveBeenCalledWith([expect.objectContaining({name: 'rule.json', proposed: text})])
        expect(storage.files.get('demo/orders/rule.json')).toBe('[]')
      }
    } finally { dataSet.destroy(); editor.dispose() }
  },
)

it.each(['children', 'toolbar'])('blocks unregistered standard components in %s before delivery', async slot => {
  storage.files.clear()
  const editor = createEditor()
  const { dataSet, savePageFile } = await bindScriptFile(editor, 'rule.json')
  const save = vi.fn(savePageFile)
  const readScenarioConfig = vi.fn()
  const children = [{ type: 'r-missing-order-status', id: 'status' }]
  const text = JSON.stringify([{ type: 'r-table', id: 'orders',
    ...(slot === 'children' ? { children } : { props: { toolbar: { children } } }),
  }])
  try {
    await expect(runPageDesignAiSession({
      editor, requestId:'source-test', pageId:'orders', description:'工单状态', readScenarioConfig,
      adapter:createAdapter(async () => {
        scriptEditor(editor).project.writePageFile({fileName:'rule.json',text})
        return 'completed'
      }), saveDirtyFilesAfterRun:true, savePageFile:save,
    })).rejects.toThrow('r-missing-order-status')
    expect(readScenarioConfig).not.toHaveBeenCalled()
    expect(save).not.toHaveBeenCalled()
  } finally {dataSet.destroy();editor.dispose()}
})

it.each(['currentRow', 'set-field'])('keeps one work order rule across distinct model bindings and rechecks each projection (%s)', async member => {
  const dataViewKey = 'EXTRA@Orders@list'
  const child = member === 'set-field'
    ? {id:'assign',type:'r-button',props:{on:{click:{action:'set-field',dataViewKey,field:'orderTitle',value:'已派单'}}}}
    : {id:'label',type:'r-text',props:{dataViewKey,dataMember:member,dataField:'orderTitle'}}
  const text = JSON.stringify([{id:'list',type:'r-table',props:{dataViewKey},children:[child]}])
  for (const [modelId,resourceField,output] of [
    ['tenant-A-orders','subject',true], ['tenant-B-orders','summary',true],
    ['tenant-B-orders','summary',false], ['tenant-A-orders','subject',true],
  ] as const) {
    storage.files.clear()
    const editor = createEditor()
    const root = editor.project.blueprintTree
    const entry = root.children[0]!
    editor.project.replaceBlueprintTree({...root, children:[
      {...entry,navigation:{...entry.navigation!,target:'cfg:orders?additionalScenarioIds=EXTRA'}},
    ]}, {selectedNodeId:entry.nodeId})
    editor.project.setActivePage('orders')
    editor.project.markPageLoadedChanged('orders',true)
    const {dataSet,savePageFile} = await bindScriptFile(editor,'rule.json')
    const save = vi.fn(savePageFile)
    try {
      const config = new ScenarioViewConfig('EXTRA',JSON.stringify({scenarioId:'EXTRA',tables:{
        [modelId]:{modelBinding:{modelId,modelName:'Orders'},views:{default:{},list:{fieldProjection:[{
          fieldId:'1',source:'resource',resourceFieldId:'1',resourceField,viewField:'orderTitle',
          type:'string',label:'',output,sortOrder:0,sortDirection:null,group:0,distinct:false,primaryKey:false,
          value:'',valueFunction:'',expression:'',
        }]}}},
      }}))
      const readScenarioConfig = vi.fn(()=>config)
      const run = runPageDesignAiSession({editor,readScenarioConfig,requestId:'source-test',pageId:'orders',description:'工单标题',
        adapter:createAdapter(async()=>{
          scriptEditor(editor).project.writePageFile({fileName:'rule.json',text})
          return 'completed'
        }),saveDirtyFilesAfterRun:true,savePageFile:save})
      if (output) expect((await run).delivery.status).toBe('saved')
      else await expect(run).rejects.toThrow('找不到视图输出字段 orderTitle')
      expect(readScenarioConfig).toHaveBeenCalledExactlyOnceWith('EXTRA')
      expect(save).toHaveBeenCalledTimes(output ? 1 : 0)
      expect(storage.files.get('demo/orders/rule.json')).toBe(output ? text : '[]')
    } finally { dataSet.destroy();editor.dispose() }
  }
})

it.each(['menu','modal','mobile','models','reorder','sibling'])('checks hidden dispatch call during generation and review (%s)', async mode => {
  for (const stage of ['generate','review']) {
    const editor = createEditor()
    const root = editor.project.blueprintTree
    const entry = root.children[0]!
    const models = [{metaName:'Order'},{metaName:'Assignee'}]
    editor.project.replaceBlueprintTree({...root,children:[entry,{
      ...entry,nodeId:'dispatch',navigation:{...entry.navigation!,publishInMenu:false,openMode:'modal'},
      dataSpace:{scenarioId:'work',models},
    }]},{selectedNodeId:'dispatch'})
    editor.project.setActivePage('orders')
    editor.project.markPageLoadedChanged('orders',true)
    const {dataSet,savePageFile} = await bindScriptFile(editor)
    const save = vi.fn(savePageFile)
    const change = () => {
      const node = editor.project.findNodeById(mode === 'sibling' ? entry.nodeId : 'dispatch')!
      const data = node.toNodeData()
      if (mode === 'models' || mode === 'reorder') {
        node.applyBlueprintPatch({...data,dataSpace:{scenarioId:'work',models:mode === 'models'
          ? [models[0]!,{metaName:'Device'}] : [...models].reverse()}})
      } else node.applyBlueprintPatch({...data,navigation:{...data.navigation!,
        ...(mode === 'modal' ? {openMode:'current' as const} : mode === 'mobile' ? {mobileTarget:'cfg:other'} : {publishInMenu:!data.navigation!.publishInMenu}),
      }})
    }
    try {
      const stable = mode === 'sibling' || mode === 'reorder'
      const run = runPageDesignAiSession({editor,requestId:'source-test',pageId:'orders',description:'隐藏派工任务',
        adapter:createAdapter(async()=>{
          scriptEditor(editor).project.writePageFile({fileName:'script.js',text:'candidate'})
          if (stage === 'generate') change()
          return 'completed'
        }),saveDirtyFilesAfterRun:stage === 'generate',savePageFile:save})
      if (stage === 'generate') {
        if (stable) expect((await run).delivery.status).toBe('saved')
        else await expect(run).rejects.toThrow('PAGE_DESIGN_NODE_CHANGED')
      } else {
        const result = await run
        change()
        for (const decision of ['accept','modified'] as const) {
          const review = () => result.assertReviewTarget('script.js',decision)
          if (stable) expect(review).not.toThrow()
          else expect(review).toThrow('PAGE_DESIGN_NODE_CHANGED')
        }
      }
      expect(save).toHaveBeenCalledTimes(stable && stage === 'generate' ? 1 : 0)
    } finally {dataSet.destroy();editor.dispose()}
  }
})

it('页面完成只检查当前候选，未绑定或释放的工作文件阻断完成，试编结果不提交',async()=>{
  const editor=createEditor()
  const files=await Promise.all((['rule.json','script.js','style.css'] as const).map(name=>bindScriptFile(editor,name)))
  try{
    const page=editor.getActivePageTool()!
    expect(page.checkPageFileInventory()).toBe(true)
    page.setFileText('script.js','const candidate = true')
    const facade=guardPageDesignEditor(editor,undefined,{pageId:'orders',scenarioId:'declared'})
    expect(()=>facade.checkPageDesignScenario('other')).toThrow('PAGE_DESIGN_SCENARIO_SCOPE')
    expect(()=>facade.checkPageDesignScenario()).toThrow('PAGE_DESIGN_SCENARIO_SCOPE')
    expect(guardPageDesignEditor(editor,undefined,{pageId:'orders'}).completePageDesign()).toBe(true)
    expect(page.isDirty()).toBe(true)
    expect(storage.files.get('demo/orders/script.js')).toBe('baseline')
    files[1]!.dataSet.destroy()
    expect(editor.completePageDesign()).not.toBe(true)
  }finally{for(const file of files)file.dataSet.destroy()}
})

it('页面设计正式定义经工具轮次交出原稿和候选，人工审查前不写文件',async()=>{
  const {readFile}=await import('node:fs/promises')
  const fetchModel=vi.spyOn(globalThis,'fetch').mockImplementation(async input=>{
    const url=new URL(input instanceof Request?input.url:String(input),location.href)
    if(!url.pathname.startsWith('/dts-class-model/'))throw Error('非模型请求')
    return new Response(await readFile(`generated${url.pathname}`,'utf8'),{headers:{'Content-Type':'application/json'}})
  })
  const bridge=await import('@/services/ai/ai-turn-bridge')
  const bindings=await import('@/services/ai/agent-workflow-bindings')
  const actual=await vi.importActual<typeof bindings>('@/services/ai/agent-workflow-bindings')
  const owners=await import('@/platform-adapters/resources/repository/agent-workflow/agent-workflow-file-owner')
  const {agentWorkflowOwnerInput}=await import('../../runtime/agent-workflow/agent-workflow-design-fixture')
  const {default:definition}=await import('../../../config/agent-workflows/lmspark/homepage/agent.workflow.pageDesign/definition.json')
  const directory='page-design'
  const {input}=agentWorkflowOwnerInput(new Map([[`${directory}/definition.json`,JSON.stringify(definition)]]))
  const original=owners.createAgentWorkflowFileDataViewOwner
  const load=vi.spyOn(owners,'createAgentWorkflowFileDataViewOwner').mockImplementationOnce(()=>original(input))
  vi.stubEnv('VITE_PAGE_DESIGN_WORKFLOW_DIRECTORY',directory)
  const {createDtsBundleClassModelKnowledgeProvider}=await import('@spark-appworks/spark-ai/class-model')
  const knowledge=createDtsBundleClassModelKnowledgeProvider({
    rootClassName:'ProjectWorkspace',dtsClassModelManifestUrl:new URL('/dts-class-model/manifest.json',location.href).href,
  })
  vi.mocked(bindings.activatePageDesignAgentWorkflow).mockImplementationOnce(options=>actual.activatePageDesignAgentWorkflow({...options,knowledge}))
  const editor=createEditor()
  const files=await Promise.all((['rule.json','script.js','style.css'] as const).map(name=>bindScriptFile(editor,name)))
  const proposed='const workOrder = true'
  const revised='const workOrder = 42'
  const node={type:'r-text',id:'work-order',props:{label:'工单'}}
  const calls=[
    ['model_action_guide',{kind:'ProjectWorkspace',actionName:'getActivePageTool'}],
    ['model_action_guide',{kind:'PageTool',actionName:'setFileText'}],
    ['model_action_guide',{kind:'PageTool',actionName:'editNodeTree'}],
    ['model_action_guide',{kind:'SparkNodeTree',actionName:'replaceRoot'}],
    ['model_action_guide',{kind:'ProjectBlueprint',actionName:'readPageFileText'}],
    ['model_action_guide',{kind:'ProjectBlueprint',actionName:'findPageTool'}],
    ['model_action_guide',{kind:'ProjectBlueprint',actionName:'getChildNodes'}],
    ['model_script',{script:`
      const page = this.getActivePageTool()
      if (this.project.findPageTool('unopened') !== null) throw Error('未打开的页面不能进入编辑')
      const children = this.project.getChildNodes('root')
      if (!Array.isArray(children) || children.map(child => child.id).join() !== page.pageId) throw Error('候选目标与蓝图不符')
      if (this.project.getChildNodes(page.pageId).length !== 0) throw Error('末级页面不应有子节点')
      const previous = this.project.readPageFileText('script.js')
      if (previous !== 'baseline') throw Error('工作文件与原稿不符')
      await page.editNodeTree(async tree => {
        tree.replaceRoot({type:'spark-page',id:'spark-page-root',children:[${JSON.stringify(node)}]})
      })
      let reads = 0
      page.setFileText({name:'script.js',get text(){return ++reads === 1 ? '${proposed}' : 'changed'}})
    `}],
    ['agent_complete',{summary:'已准备工单脚本候选'}],
  ] as const
  let round=0
  const replies:string[]=[]
  const transport=vi.spyOn(bridge,'createAiAgentTurnCallbacks').mockReturnValueOnce({
    executeTurn:async()=>{
      const next=calls[round++]
      if(!next)throw Error(replies.join(' ').slice(-650))
      const toolCalls = [{id:`call-${round}`,type:'function' as const,function:{name:next[0],arguments:JSON.stringify(next[1])}}]
      if (next[0] === 'model_script') {
        for (const [id, script] of [
          ['revise', `const page = this.getActivePageTool()
            page.setFileText('script.js','intermediate')
            page.setFileText('script.js','${revised}')`],
          ['unchanged', `this.getActivePageTool().setFileText('script.js','${revised}')`],
          ['read', "return this.project.readPageFileText('script.js')"],
        ] as const) {
          toolCalls.push({id, type:'function', function:{name:'model_script', arguments:JSON.stringify({script})}})
        }
      }
      return {text:'', assistantMessagePersisted:true, toolCalls,
        serviceTurn:{sessionId:'app-session', acceptedTurnId:'original', pendingTurnId:`original_${round}`}}
    },
    appendMessages:async({messages})=>{replies.push(...messages.filter(item=>item.role==='tool').map(item=>item.content))},
  })
  try{
    const result=await runPageDesignAiSession({editor,requestId:'orders-draft',pageId:'orders',description:'准备工单脚本候选',saveDirtyFilesAfterRun:false})
    expect(round).toBe(calls.length)
    expect(replies[0]).toContain('getActivePageTool')
    expect(replies[1]).toContain('setFileText')
    expect(replies[2]).toMatch(/tree: SparkNodeTree\)/u)
    expect(replies[3]).toContain('replaceRoot(newRoot: SparkNode)')
    expect(replies[4]).toContain('pageId?: string')
    expect(replies[5]).toContain('findPageTool')
    expect(replies[6]).toContain('getChildNodes')
    expect(result.definitionSource.directoryKey).toBe(directory)
    const rule=files[0]!
    const ruleText=rule.view.getEditingRow(rule.id)?.['text']
    expect(result.fileCandidates,replies.join(' ').slice(-650)).toHaveLength(2)
    const initial = {turnId:expect.any(String), round:8, callId:'call-8', toolName:'model_script',
      serviceTurn:{sessionId:'app-session', acceptedTurnId:'original', pendingTurnId:'original_8'}}
    expect(result.fileCandidates).toEqual(expect.arrayContaining([
      {name:'script.js',before:'baseline',proposed:revised,toolCalls:[initial, {...initial,callId:'revise'}]},
      {name:'rule.json',before:'[]',proposed:ruleText,toolCalls:[initial]},
    ]))
    for (const candidate of result.fileCandidates) {
      expect(Object.isFrozen(candidate.toolCalls)).toBe(true)
      expect(candidate.toolCalls?.every(Object.isFrozen)).toBe(true)
    }
    expect(JSON.parse(String(ruleText))).toEqual({...node,children:[]})
    expect(storage.files.get('demo/orders/rule.json')).toBe('[]')
    expect(result.savedDirtyFileNames).toEqual([])
    expect(storage.files.get('demo/orders/script.js')).toBe('baseline')
    expect(readPageDesignRunContext('orders-draft')).toBeUndefined()
  }finally{
    load.mockRestore()
    transport.mockRestore()
    fetchModel.mockRestore()
    vi.unstubAllEnvs()
    for(const file of files)file.dataSet.destroy()
    editor.dispose()
  }
},60000)

it.each(['r-filter','r-toolbar'])('retains the AI candidate when the projected %s is missing',async type=>{
  storage.files.clear()
  const editor=createEditor()
  const {dataSet,savePageFile}=await bindScriptFile(editor,'rule.json')
  const registry=Spark.getRegistry()
  const original=registry.get(type)!
  const save=vi.fn(savePageFile), interrupted=vi.fn()
  const props=type==='r-filter'?{filter:{}}:{toolbar:{children:[{type:'r-button',id:'assign'}]}}
  const text=JSON.stringify([{type:'r-table',id:'orders',props}])
  try{
    expect(registry.unregister(type)).toBe(true)
    await expect(runPageDesignAiSession({
      editor,requestId:'source-test',pageId:'orders',description:'工单操作',readScenarioConfig:vi.fn(),
      adapter:createAdapter(async()=>{
        scriptEditor(editor).project.writePageFile({fileName:'rule.json',text})
        return 'completed'
      }),events:{onInterruptedFiles:interrupted},saveDirtyFilesAfterRun:true,savePageFile:save,
    })).rejects.toThrow(type)
    expect(save).not.toHaveBeenCalled()
    expect(interrupted).toHaveBeenCalledWith([expect.objectContaining({name:'rule.json',proposed:text})])
    expect(storage.files.get('demo/orders/rule.json')).toBe('[]')
  }finally{
    if(original.meta)registry.register(type,original.component,original.meta)
    else registry.register(type,original.component)
    dataSet.destroy()
    editor.dispose()
  }
})

it('reports all independent rule conflicts without reading undeclared scenarios or saving', async () => {
  storage.files.clear()
  const editor = createEditor()
  const root = editor.project.blueprintTree
  const entry = root.children[0]!
  editor.project.replaceBlueprintTree({...root, children:[
    {...entry,navigation:{...entry.navigation!,target:'cfg:orders?additionalScenarioIds=EXTRA'}},
  ]}, {selectedNodeId:entry.nodeId})
  editor.project.setActivePage('orders')
  editor.project.markPageLoadedChanged('orders', true)
  const {dataSet,savePageFile} = await bindScriptFile(editor,'rule.json')
  const save = vi.fn(savePageFile)
  const readScenarioConfig = vi.fn(() => new ScenarioViewConfig('EXTRA',JSON.stringify({
    scenarioId:'EXTRA',tables:{Orders:{modelBinding:{modelId:'1',modelName:'Orders'},views:{default:{fieldProjection:[{
      fieldId:'1',source:'resource',resourceFieldId:'1',resourceField:'subject',viewField:'title',
      type:'string',label:'',output:true,sortOrder:0,sortDirection:null,group:0,distinct:false,primaryKey:false,
      value:'',valueFunction:'',expression:'',
    }]}}}},
  })))
  const text = JSON.stringify([
    {id:'foreign',type:'r-table',props:{dataViewKey:'OTHER@Orders@default' as DataViewKey}},
    {id:'missing',type:'r-table',props:{dataViewKey:'EXTRA@Orders@retired' as DataViewKey}},
    ...['oldTitle','oldStatus'].map(dataField => ({id:dataField,type:'r-text',
      props:{dataViewKey:'EXTRA@Orders@default' as DataViewKey,dataMember:'currentRow',dataField}})),
  ])
  try {
    const run = runPageDesignAiSession({editor,readScenarioConfig,requestId:'source-test',pageId:'orders',description:'审查工单',
      adapter:createAdapter(async () => {
        scriptEditor(editor).project.writePageFile({fileName:'rule.json',text})
        return 'completed'
      }),saveDirtyFilesAfterRun:true,savePageFile:save})
    for (const item of ['OTHER@Orders@default','EXTRA@Orders@retired','EXTRA@Orders@default 找不到视图输出字段 oldTitle','找不到视图输出字段 oldStatus']) {
      await expect(run).rejects.toThrow(item)
    }
    expect(readScenarioConfig).toHaveBeenCalledExactlyOnceWith('EXTRA')
    expect(save).not.toHaveBeenCalled()
    expect(storage.files.get('demo/orders/rule.json')).toBe('[]')
  } finally {dataSet.destroy();editor.dispose()}
})

it.each(['default', 'local'].flatMap(mode => ['r-table', 'r-entity-picker'].map(type => ({mode, type}))))(
  'rechecks projected registration after the final host guard before rule dispatch $mode $type', async ({mode, type}) => {
  storage.files.clear()
  const editor = createEditor()
  const root = editor.project.blueprintTree
  const entry = root.children[0]!
  editor.project.replaceBlueprintTree({...root,children:[
    {...entry,navigation:{...entry.navigation!,target:'cfg:orders?additionalScenarioIds=EXTRA'}},
  ]},{selectedNodeId:entry.nodeId})
  editor.project.setActivePage('orders')
  editor.project.markPageLoadedChanged('orders',true)
  const {dataSet,savePageFile} = await bindScriptFile(editor,'rule.json')
  const registry = mode === 'local' ? Spark.createRegistry() : Spark.getRegistry()
  if (mode === 'local') {
    for (const name of ['r-entity-picker','r-text','r-table','r-filter','r-button','r-toolbar']) {
      const registration = Spark.getRegistry().get(name)
      if (!registration) throw Error(`未登记 ${name}`)
      registry.register(name, registration.component)
    }
  }
  const original = registry.get('r-filter')!
  const save = vi.fn(savePageFile)
  const readScenarioConfig = vi.fn(() => new ScenarioViewConfig('EXTRA',JSON.stringify({
    scenarioId:'EXTRA',tables:{Orders:{modelBinding:{modelId:'1',modelName:'Orders'},views:{default:{}}}},
  })))
  const dataViewKey: DataViewKey = 'EXTRA@Orders@default'
  const picker = {
    multiple: false, optionValueField: 'id',
    serverCandidate: {dataViewKey, fields: [], filterFields: [{type:'r-text',props:{field:'id'}}]},
  } satisfies REntityPickerProps
  const props = type === 'r-table' ? {filter: {}, dataViewKey} : {dataViewKey, ...picker}
  const text = JSON.stringify([{type, id: 'list', props}])
  try {
    const run = runPageDesignAiSession({
      componentRegistry: mode === 'local' ? registry : undefined,
      editor,readScenarioConfig,requestId:'source-test',pageId:'orders',description:'工单过滤',
      assertCurrent:() => {
        if (readScenarioConfig.mock.calls.length && registry.has('r-filter')) registry.unregister('r-filter')
      },
      adapter:createAdapter(async () => {
        scriptEditor(editor).project.writePageFile({fileName:'rule.json',text})
        return 'completed'
      }),saveDirtyFilesAfterRun:true,savePageFile:save,
    })
    await expect(run).rejects.toThrow('r-filter')
    await expect(run).rejects.toThrow('未调用保存：rule.json')
    expect(readScenarioConfig).toHaveBeenCalledExactlyOnceWith('EXTRA')
    expect(save).not.toHaveBeenCalled()
    expect(storage.files.get('demo/orders/rule.json')).toBe('[]')
    expect(editor.project.getActivePage()?.getFileText('rule.json')).toBe(text)
  } finally {
    if (original.meta) registry.register('r-filter',original.component,original.meta)
    else registry.register('r-filter',original.component)
    dataSet.destroy()
    editor.dispose()
  }
})

it.each(['complete','cancel','activation'])('releases page knowledge on %s', async mode => {
  const bindings = await import('@/services/ai/agent-workflow-bindings')
  const activate = vi.mocked(bindings.activatePageDesignAgentWorkflow)
  if (mode === 'activation') activate.mockRejectedValueOnce(Error('registration failed'))
  const adapter = createAdapter(async command => {
    const signal = activate.mock.calls.at(-1)?.[0].knowledgeSignal
    expect(signal?.aborted).toBe(false)
    if (mode === 'cancel') {
      command.onAbort?.('cancel')
      expect(signal?.aborted).toBe(true)
      return 'aborted'
    }
    return 'completed'
  })
  const result = runPageDesignAiSession({editor:createEditor(), pageId:'orders', description:'编辑订单', adapter})
  if (mode === 'complete') await result
  else await expect(result).rejects.toThrow(mode === 'activation' ? 'registration failed' : '已取消')
  expect(activate.mock.calls.at(-1)?.[0].knowledgeSignal?.aborted).toBe(true)
})

it.each(['save','overwrite','interrupt'])('protects a same text replacement after AI writes (%s)', async mode => {
  const editor = createEditor()
  const {dataSet, view, id, savePageFile} = await bindScriptFile(editor)
  const save = vi.fn(savePageFile), interrupted = vi.fn()
  try {
    const run = runPageDesignAiSession({
      editor, requestId:'source-test', pageId:'orders', description:'更新订单',
      saveDirtyFilesAfterRun:true, savePageFile:save, events:{onInterruptedFiles:interrupted},
      adapter:createAdapter(async () => {
        const script = scriptEditor(editor)
        script.project.writePageFile({fileName:'script.js',text:'proposal'})
        view.discardEditingRows([id])
        editor.project.writePageFile({fileName:'script.js',text:'proposal'})
        if (mode === 'overwrite') script.project.writePageFile({fileName:'script.js',text:'later'})
        if (mode === 'interrupt') throw Error('模型中断')
        return 'completed'
      }),
    })
    if (mode === 'save') {
      const result = await run
      expect(result.fileCandidates).toEqual([{name:'script.js',before:'baseline',proposed:'proposal'}])
      expect(result.candidateFileNames).toEqual([])
    } else {
      await expect(run).rejects.toThrow(mode === 'interrupt' ? '模型中断' : 'PAGE_DESIGN_FILE_CHANGED')
      expect(interrupted).toHaveBeenCalledWith([])
    }
    expect(save).not.toHaveBeenCalled()
    expect(view.getEditingRow(id)?.['text']).toBe('proposal')
    expect(storage.files.get('demo/orders/script.js')).toBe('baseline')
  } finally { dataSet.destroy(); editor.dispose() }
})

it.each(['stable','retyped','refresh','rebind','lateBinding'])('pins the source before the first AI write (%s)', async mode => {
  const editor = createEditor()
  const {dataSet,view,id,savePageFile} = await bindScriptFile(editor)
  const page = editor.project.openPageDesign('orders')
  const save = vi.fn(savePageFile)
  try {
    if (mode === 'lateBinding') page.unbindCleanFileDataViews()
    if (mode === 'retyped' || mode === 'stable') page.setFileText('script.js','manual')
    const original = page.getFileText('script.js')
    const run = runPageDesignAiSession({
      editor, requestId:'source-test', pageId:'orders', description:'更新工单',
      saveDirtyFilesAfterRun:true, savePageFile:save,
      adapter:createAdapter(async () => {
        if (mode === 'retyped') {
          view.discardEditingRows([id])
          page.setFileText('script.js',original)
        }
        if (mode === 'refresh') await view.refresh()
        if (mode === 'rebind' || mode === 'lateBinding') page.bindFileDataView('script.js',view)
        scriptEditor(editor).project.writePageFile({fileName:'script.js',text:'candidate'})
        return 'completed'
      }),
    })
    if (mode === 'stable') {
      expect((await run).savedDirtyFileNames).toEqual(['script.js'])
      expect(save).toHaveBeenCalledOnce()
      expect(storage.files.get('demo/orders/script.js')).toBe('candidate')
    } else {
      await expect(run).rejects.toThrow('PAGE_DESIGN_FILE_CHANGED')
      expect(save).not.toHaveBeenCalled()
      expect(page.getFileText('script.js')).toBe(original)
      expect(storage.files.get('demo/orders/script.js')).toBe('baseline')
    }
  } finally { dataSet.destroy(); editor.dispose() }
})

it.each(['refresh','retype','rebind'])('keeps an asynchronous tree edit on its original file query and draft (%s)', async mode => {
  const editor = createEditor()
  const {dataSet,view,id,savePageFile} = await bindScriptFile(editor,'rule.json')
  const page = editor.project.openPageDesign('orders')
  const save = vi.fn(savePageFile), interrupted = vi.fn()
  try {
    if (mode === 'retype') page.setFileText('rule.json','[ ]')
    const original = page.getFileText('rule.json')
    const run = runPageDesignAiSession({
      editor, requestId:'source-test', pageId:'orders', description:'更新工单标题',
      saveDirtyFilesAfterRun:mode !== 'retype', savePageFile:save, events:{onInterruptedFiles:interrupted},
      adapter:createAdapter(async () => {
        await scriptEditor(editor).project.editNodeTree(async tree => {
          tree.replaceRoot({type:'spark-page',id:'spark-page-root',children:[{type:'r-text',id:'late'}]})
          if (mode === 'refresh') await view.refresh()
          if (mode === 'retype') {
            view.discardEditingRows([id])
            page.setFileText('rule.json', original)
          }
          if (mode === 'rebind') page.bindFileDataView('rule.json',view)
        })
        return 'completed'
      }),
    })
    await expect(run).rejects.toThrow(mode === 'refresh' ? 'DATA_VIEW_READ_RESULT' : 'PAGE_TOOL_FILE_TREE_STALE')
    expect(save).not.toHaveBeenCalled()
    expect(interrupted.mock.calls.flat(2)).toEqual([])
    expect(page.getFileText('rule.json')).toBe(original)
    expect(view.hasEditingChanges(id)).toBe(mode === 'retype')
    expect(storage.files.get('demo/orders/rule.json')).toBe('[]')
  } finally { dataSet.destroy(); editor.dispose() }
})
