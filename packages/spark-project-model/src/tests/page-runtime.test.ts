import { describe, expect, expectTypeOf, it, vi } from 'vitest'
import { bindFileResourceAdapter, DataSet, type DataViewKey } from '@spark-appworks/spark-data'
import { PageRuntime, type PageRuntimeCall, type PageRuntimeOptions } from '../page/runtime-page'
import { inputScenario } from '../page/node-inputs'
import { capturePageRuntimeCall } from '../page/runtime-call'
import { PageTool } from '../page/page-tool'
import { ScenarioViewFile } from '../scenario/scenario-view-file'
function tool():PageTool { const result=new PageTool({pageId:'shared'});result.markLoaded();return result }
function data(scenarioId:string):DataSet { return DataSet.fromJson({dataSetName:scenarioId,scenarioId,tables:{}}) }

describe('PageRuntime exclusive scenario ownership', () => {
  it('does not let a read-only page projection stand in for a queried delivery file', () => {
    const page = tool()
    page.hydrateFileText('script.js', 'draft')
    expect(() => page.captureFileDelivery('script.js')).toThrow('PAGE_TOOL_FILE_VIEW_REQUIRED')
    expect(page.captureFileEditSource('script.js')()).toBe(false)
    const ds = DataSet.fromJson({scenarioId:'META',tables:{Files:{columns:[],views:{default:{autoLoad:false}}}}})
    try {
      expect(page.captureFileReviewSource('script.js',ds.getView('Files','default')!)()).toBe(false)
    } finally { ds.destroy() }
  })

  it.each(['initial', 'deferred', 'late'])('preserves the owner when another call returns its dataset during %s loading', async mode => {
    const shared = data('a')
    const x = new PageRuntime({pageId: 'orders', scenarioIds: ['a'], loadScenario: async () => shared})
    const own = data('b')
    const y = new PageRuntime({pageId: 'orders', scenarioIds: ['a', 'b'],
      deferredScenarioIds: mode === 'deferred' ? ['a'] : [],
      loadScenario: async id => id === 'a' ? shared : own})
    try {
      await x.load()
      const pending = mode === 'deferred' ? y.ensureScenarioLoaded('a') : y.load()
      if (mode === 'late') y.dispose()
      await expect(pending).rejects.toThrow()
      expect(shared.destroyed).toBe(false)
      expect(x.getDataSet('a')).toBe(shared)
      expect(own.destroyed).toBe(mode !== 'deferred')
      y.dispose()
      expect(shared.destroyed).toBe(false)
    } finally {y.dispose(); x.dispose()}
    expect(shared.destroyed).toBe(true)
  })
})

describe('PageRuntime deferred declared scenarios', () => {
  it('loads the main workspace first and deduplicates explicit source loading with original inputs and ownership', async () => {
    const calls: string[] = [], main = data('a')
    const source = DataSet.fromJson({scenarioId: 'b', tables: {Choices: {modelBinding: {modelId: 'M', modelName: 'Choices'},
      columns: [{name: 'id', type: 'string', isPrimaryKey: true}], views: {default: {queryContext: {keep: true}}}}}})
    const runtime = new PageRuntime({pageId: 'editor', scenarioIds: ['b', 'a'], deferredScenarioIds: ['b'],
      scenarioInputs: {b: {target: 'T'}}, loadScenario: async id => {calls.push(id); return id === 'a' ? main : source}})
    await runtime.load()
    expect(calls).toEqual(['a']); expect(runtime.isLoaded).toBe(true)
    expect(runtime.resolveView('b@Choices@default')).toBeUndefined()
    const results = await Promise.all([runtime.ensureScenarioLoaded('b'), runtime.ensureScenarioLoaded('b')])
    expect(results).toEqual([source, source]); expect(calls).toEqual(['a', 'b'])
    expect(runtime.resolveView('b@Choices@default')?.queryContext).toEqual({keep: true, target: 'T'})
    expect(Object.isFrozen(runtime.call.deferredScenarioIds)).toBe(true)
    await expect(runtime.ensureScenarioLoaded('other')).rejects.toThrow('未声明')
    runtime.dispose(); expect(main.destroyed).toBe(true); expect(source.destroyed).toBe(true)
  })
  it('rejects duplicate or undeclared deferred space identities', () => {
    for (const deferredScenarioIds of [['b', 'b'], ['other'], ['']]) expect(() => new PageRuntime({pageId: 'editor',
      scenarioIds: ['a', 'b'], deferredScenarioIds, loadScenario: async id => data(id)})).toThrow('延后')
  })
  it('keeps an attached scenario available when one observer fails', async()=>{
    const runtime=new PageRuntime({pageId:'editor',scenarioIds:['a','b'],deferredScenarioIds:['b'],loadScenario:async id=>data(id)})
    const observer=vi.fn()
    const release=runtime.onDeferredScenarioLoaded(()=>{throw new Error('observer failed')})
    runtime.onDeferredScenarioLoaded(observer)
    try{
      const [first,second]=await Promise.all([runtime.ensureScenarioLoaded('b'),runtime.ensureScenarioLoaded('b')])
      expect(first).toBe(second)
      expect(runtime.getDataSet('b')).toBe(first)
      expect(observer).toHaveBeenCalledExactlyOnceWith(first)
    }finally{release();runtime.dispose()}
  })
  it('destroys a late source after the page owner is disposed', async () => {
    let finish: (ds: DataSet) => void = () => {}, started = false
    const runtime = new PageRuntime({pageId: 'editor', scenarioIds: ['a', 'b'], deferredScenarioIds: ['b'],
      loadScenario: id => id === 'a' ? Promise.resolve(data(id)) : new Promise(resolve => {finish = resolve; started = true})})
    await runtime.load(); const pending = runtime.ensureScenarioLoaded('b')
    const rejected = expect(pending).rejects.toThrow('DESTROYED')
    await vi.waitFor(() => expect(started).toBe(true)); runtime.dispose()
    const late = data('b'); finish(late); await rejected; expect(late.destroyed).toBe(true)
  })
  it('retains the main owner after a source failure and retries only the failed source', async () => {
    const main = data('a'); let sourceCalls = 0
    const runtime = new PageRuntime({pageId: 'editor', scenarioIds: ['a', 'b'], deferredScenarioIds: ['b'], loadScenario: async id => {
      if (id === 'a') return main
      if (++sourceCalls === 1) throw new Error('source unavailable')
      return data(id)
    }})
    await runtime.load(); await expect(runtime.ensureScenarioLoaded('b')).rejects.toThrow('source unavailable')
    expect(runtime.getDataSet('a')).toBe(main); expect(main.destroyed).toBe(false)
    expect((await runtime.ensureScenarioLoaded('b')).scenarioId).toBe('b'); expect(sourceCalls).toBe(2); runtime.dispose()
  })
  it('rejects a wrong returned identity without destroying an already owned main dataset', async () => {
    const main = data('a'), wrong = data('other'); let calls = 0
    const runtime = new PageRuntime({pageId: 'editor', scenarioIds: ['a', 'b'], deferredScenarioIds: ['b'],
      loadScenario: async id => id === 'a' || calls++ === 0 ? main : wrong})
    await runtime.load(); await expect(runtime.ensureScenarioLoaded('b')).rejects.toThrow('身份')
    expect(main.destroyed).toBe(false); expect(runtime.getDataSet('a')).toBe(main)
    await expect(runtime.ensureScenarioLoaded('b')).rejects.toThrow('身份'); expect(wrong.destroyed).toBe(true); runtime.dispose()
  })
  it('does not let an old source load clear or destroy the source accepted after a clean reload', async () => {
    let finish: (ds: DataSet) => void = () => {}, sourceCalls = 0
    const current = data('b'), runtime = new PageRuntime({tool: tool(), scenarioIds: ['a', 'b'], deferredScenarioIds: ['b'],
      loadScenario: id => id === 'a' ? Promise.resolve(data(id)) : ++sourceCalls === 1 ? new Promise(resolve => {finish = resolve}) : Promise.resolve(current)})
    await runtime.load(); const old = runtime.ensureScenarioLoaded('b'), rejected = expect(old).rejects.toThrow('STALE')
    await vi.waitFor(() => expect(sourceCalls).toBe(1)); await runtime.reload()
    expect(runtime.getDataSet('b')).toBeUndefined(); await runtime.ensureScenarioLoaded('b')
    const late = data('b'); finish(late); await rejected
    expect(late.destroyed).toBe(true); expect(runtime.getDataSet('b')).toBe(current); expect(current.destroyed).toBe(false); runtime.dispose()
  })
  it('rejects a source request issued before reload even if the previous page load had already resolved', async () => {
    let sourceCalls = 0
    const runtime = new PageRuntime({tool: tool(), scenarioIds: ['a', 'b'], deferredScenarioIds: ['b'], loadScenario: async id => {
      if (id === 'b') sourceCalls++
      return data(id)
    }})
    await runtime.load(); const source = runtime.ensureScenarioLoaded('b'), rejected = expect(source).rejects.toThrow('STALE')
    await runtime.reload(); await rejected
    expect(sourceCalls).toBe(0); expect(runtime.getDataSet('b')).toBeUndefined(); runtime.dispose()
  })
})
describe('PageRuntime lifecycle',()=>{
  it('rejects and releases assembled data when the source changes before delivery', async () => {
    const scene = data('scene')
    const verifyLoad = vi.fn(async () => { throw new Error('original publication changed') })
    const runtime = new PageRuntime({tool: tool(), scenarioIds: ['scene'],
      loadScenario: async () => scene, verifyLoad})
    try {
      await expect(runtime.load()).rejects.toThrow('original publication changed')
      expect(verifyLoad).toHaveBeenCalledOnce()
      expect(runtime.isLoaded).toBe(false)
      expect(runtime.getDataSet('scene')).toBeUndefined()
      expect(scene.destroyed).toBe(true)
    } finally {runtime.dispose()}
  })

  it('rejects published tools without a verifier before loading files or data', async () => {
    const page = tool(), loadTool = vi.fn(async () => page)
    const loadScenario = vi.fn(async () => data('scene'))
    const runtime = new PageRuntime({tool: page, scenarioIds: ['scene'], loadTool, loadScenario,
      resolveSource: async () => ({mode: 'published', sourceRevision: 'release', publicationRef: 'manifest=2', scenarioIds: ['scene']})})
    try {
      await expect(runtime.load()).rejects.toThrow('PAGE_RUNTIME_VERIFIER_REQUIRED')
      expect(loadTool).not.toHaveBeenCalled()
      expect(loadScenario).not.toHaveBeenCalled()
      expect(runtime.isLoaded).toBe(false)
    } finally {runtime.dispose()}
  })

  it('releases data when the page is disposed while the source verifier is waiting', async () => {
    const scene = data('scene')
    let finishVerification = () => {}
    const verification = new Promise<void>(resolve => {finishVerification = resolve})
    const verifyLoad = vi.fn(() => verification)
    const runtime = new PageRuntime({tool: tool(), scenarioIds: ['scene'],
      loadScenario: async () => scene, verifyLoad})
    const loaded = runtime.load().then(() => null, (error: unknown) => error)
    try {
      await vi.waitFor(() => expect(verifyLoad).toHaveBeenCalledOnce())
      expect(runtime.getDataSet('scene')).toBeUndefined()
      runtime.dispose()
      finishVerification()
      await expect(loaded).resolves.toMatchObject({message: expect.stringContaining('PAGE_RUNTIME_DESTROYED')})
      expect(scene.destroyed).toBe(true)
    } finally {runtime.dispose(); finishVerification()}
  })

  it('exposes one explicit source contract and resolves publication before any materialization', async()=>{
    const events:string[]=[]
    const page=tool()
    const runtime=new PageRuntime({
      tool:page,scenarioIds:['scene'],
      resolveSource:async()=>{
        events.push('source')
        return {mode:'published',sourceRevision:'manifest-proof',publicationRef:'rule=1;script=1;style=1;manifest=2',
          scenarioIds:['scene']}
      },
      loadTool:async()=>{events.push('tool');return page},
      verifyLoad:async()=>{events.push('verify')},
      loadScenario:async id=>{events.push(`scenario:${id}`);return data(id)},
    })
    expect(()=>runtime.source).toThrow('SOURCE_PENDING')
    await runtime.load()
    expect(events).toEqual(['source','tool','scenario:scene','verify'])
    expect(runtime.source).toEqual({
      mode:'published',sourceRevision:'manifest-proof',
      publicationRef:'rule=1;script=1;style=1;manifest=2',scenarioIds:['scene'],
    })
    runtime.dispose()
  })
  it('rejects preview configs that claim a publication or omit the temporary marker',()=>{
    expect(()=>new PageRuntime({pageId:'preview',scenarioIds:['scene'],loadScenario:async id=>data(id),
      source:{mode:'preview',sourceRevision:'published',publicationRef:'manifest=1',scenarioIds:['scene']}}))
      .toThrow('publicationRef')
    expect(()=>new PageRuntime({pageId:'preview',scenarioIds:['scene'],loadScenario:async id=>data(id),
      source:{mode:'preview',sourceRevision:'working',publicationRef:null,scenarioIds:['scene']}}))
      .toThrow('临时')
  })
  it.each(['reload','dispose'])('finishes %s when an external draft listener fails to detach', async mode => {
    const runtime = new PageRuntime({tool:tool(),scenarioIds:['design'],loadScenario:async id=>data(id)})
    await runtime.load()
    const old = runtime.getDataSet('design')!
    const content = runtime.getContent('original')
    const detach = vi.fn()
    const changes = vi.fn()
    runtime.onContentChange(changes)
    const callbacks: Array<() => void> = []
    const source = {isDirty:false,subscribe(listener:()=>void) {
      callbacks.push(listener)
      return () => { listener(); throw Error('external cleanup failed') }
    }}
    runtime.setExternalDirtySource('design',source)
    runtime.setExternalDirtySource('another',{isDirty:false,subscribe:()=>detach})
    changes.mockClear()
    if (mode === 'reload') await runtime.reload()
    else runtime.dispose()
    expect(old.destroyed).toBe(true)
    expect(()=>content.setDraft('late')).toThrow('PAGE_CONTENT_DISPOSED')
    expect(detach).toHaveBeenCalledOnce()
    callbacks[0]!()
    expect(changes).not.toHaveBeenCalled()
    if (mode === 'reload') {
      expect(runtime.getDataSet('design')).not.toBe(old)
      runtime.setExternalDirtySource('design',source)
      changes.mockClear()
      callbacks[0]!()
      expect(changes).not.toHaveBeenCalled()
      callbacks[1]!()
      expect(changes).toHaveBeenCalledOnce()
    }
    runtime.dispose()
    expect(detach).toHaveBeenCalledOnce()
  })

  it('preserves the original draft guard if the replacement cannot subscribe', async () => {
    const runtime = new PageRuntime({tool:tool(),scenarioIds:[],loadScenario:vi.fn()})
    await runtime.load()
    const detach = vi.fn()
    const original = {isDirty:false, subscribe:()=>detach}
    runtime.setExternalDirtySource('design',original)
    try {
      expect(()=>runtime.setExternalDirtySource('design',{isDirty:false,subscribe(){throw Error('attach failed')}}))
        .toThrow('attach failed')
      original.isDirty = true
      expect(()=>runtime.assertCanLeave()).toThrow('PAGE_RUNTIME_DIRTY')
      expect(detach).not.toHaveBeenCalled()
    } finally {runtime.dispose()}
    expect(detach).toHaveBeenCalledOnce()
  })

  it('tracks a shared scenario file until reload or dispose without owning it', async()=>{
    const runtime=new PageRuntime({tool:tool(),scenarioIds:['design'],loadScenario:async id=>data(id)})
    await runtime.load()
    const file=new ScenarioViewFile('TARGET',JSON.stringify({scenarioId:'TARGET',tables:{}}))
    let changes=0
    runtime.onContentChange(()=>{changes++})
    runtime.setExternalDirtySource('target-views',file)
    expect(changes).toBe(1)
    runtime.setExternalDirtySource('target-views',file)
    expect(changes).toBe(1)
    file.setText(JSON.stringify({scenarioId:'TARGET',tables:{Orders:{modelBinding:{modelId:'M',modelName:'Orders'},views:{default:{}}}}}))
    expect(runtime.isDirty).toBe(true)
    expect(changes).toBe(2)
    await expect(runtime.reload()).rejects.toThrow('PAGE_RUNTIME_DIRTY')
    file.markSaved(file.getText())
    expect(runtime.isDirty).toBe(false)
    await runtime.reload()
    file.setText(JSON.stringify({scenarioId:'TARGET',tables:{}}))
    expect(runtime.isDirty).toBe(false)
    expect(changes).toBe(3)
    runtime.setExternalDirtySource('target-views',file)
    expect(changes).toBe(4)
    expect(runtime.isDirty).toBe(true)
    runtime.dispose()
    expect(file.isDirty).toBe(true)
  })
  it('keeps an opaque layout draft dirty and rejects config reload', async()=>{
    const runtime=new PageRuntime({tool:tool(),scenarioIds:['design'],loadScenario:async id=>data(id)})
    await runtime.load()
    const content=runtime.getContent('design@DS-1')
    content.acceptRead(null)
    content.setDraft('{"graphVersion":1,"nodes":[],"edges":[]}')
    expect(runtime.isDirty).toBe(true)
    await expect(runtime.reload()).rejects.toThrow('PAGE_RUNTIME_DIRTY')
    expect(runtime.getContent('design@DS-1')).toBe(content)
    content.discardDraft()
    expect(runtime.isDirty).toBe(false)
    runtime.dispose()
  })
  it.each(['pending', 'idle', 'unknown', 'dispose'])('isolates content observers during %s', async phase => {
    const runtime=new PageRuntime({tool:tool(),scenarioIds:['design'],loadScenario:async id=>data(id)})
    await runtime.load()
    const content=runtime.getContent('design@DS-1')
    content.acceptRead('old')
    const seen:string[]=[]
    runtime.onContentChange(()=>{
      if(phase==='dispose') runtime.dispose()
      if(content.status===phase) throw new Error('renderer failed')
    })
    runtime.onContentChange(()=>seen.push(content.status))
    content.subscribe(()=>{if(content.status===phase) throw new Error('editor failed')})
    const run=vi.fn(async()=>{if(phase==='unknown')throw new Error('original failure')})
    const result=content.startWrite({kind:'save',submitted:'new',expectedContent:'old',run})
    if(phase==='dispose'){
      await expect(result).rejects.toThrow('PAGE_CONTENT_DISPOSED')
      expect(run).not.toHaveBeenCalled()
      return
    }
    if(phase==='unknown') await expect(result).rejects.toThrow('original failure')
    else await result
    expect(run).toHaveBeenCalledOnce()
    expect(seen).toEqual(['pending',phase==='unknown'?'unknown':'idle'])
    expect(content.baseline).toBe(phase==='unknown'?'old':'new')
    expect(content.isDirty).toBe(phase==='unknown')
    runtime.dispose()
  })

  it('settles a host write after a renderer leaves and preserves an unknown result', async()=>{
    const runtime=new PageRuntime({tool:tool(),scenarioIds:['design'],loadScenario:async id=>data(id)})
    await runtime.load()
    const content=runtime.getContent('design@DS-1')
    content.acceptRead('old')
    content.setDraft('new')
    let complete:(value:void)=>void=()=>{}
    const pending=content.startWrite({kind:'save',submitted:'new',expectedContent:'old',
      run:()=>new Promise<void>(resolve=>{complete=resolve})})
    expect(content.status).toBe('pending')
    expect(runtime.isDirty).toBe(true)
    complete()
    await pending
    expect(content.baseline).toBe('new')
    expect(content.draft).toBeUndefined()
    expect(runtime.isDirty).toBe(false)
    content.setDraft('old')
    await expect(content.startWrite({kind:'save',submitted:'old',expectedContent:'new',
      run:async()=>{throw new Error('unknown')}})).rejects.toThrow('unknown')
    expect(content.status).toBe('unknown')
    expect(runtime.isDirty).toBe(true)
    runtime.dispose()
  })
  it('keeps unknown dirty even when text equals the old baseline and ignores settlement after disposal', async()=>{
    const runtime=new PageRuntime({tool:tool(),scenarioIds:['design'],loadScenario:async id=>data(id)})
    await runtime.load()
    const content=runtime.getContent('design@DS-1')
    content.acceptRead('old')
    await expect(content.startWrite({kind:'save',submitted:'old',expectedContent:'old',
      run:async()=>{throw new Error('result unknown')}})).rejects.toThrow('result unknown')
    expect(content.isDirty).toBe(true)
    await expect(runtime.reload()).rejects.toThrow('PAGE_RUNTIME_DIRTY')
    const remote=content.offerRemote('old',content.revision)
    content.adoptRemote(remote,remote.revision)
    expect(runtime.isDirty).toBe(false)
    let finish:(value:void)=>void=()=>{}
    const pending=content.startWrite({kind:'save',submitted:'new',expectedContent:'old',
      run:()=>new Promise<void>(resolve=>{finish=resolve})})
    runtime.dispose()
    finish()
    await pending
    expect(content.baseline).toBe('old')
  })
  it('isolates datasets for two calls of the same shared tool',async()=>{const shared=tool();const a=new PageRuntime({tool:shared,scenarioIds:['a'],loadScenario:async id=>data(id)});const b=new PageRuntime({tool:shared,scenarioIds:['a'],loadScenario:async id=>data(id)});await Promise.all([a.load(),b.load()]);expect(a.instanceId).not.toBe(b.instanceId);expect(a.getDataSet('a')).not.toBe(b.getDataSet('a'));a.dispose();expect(b.getDataSet('a')?.destroyed).toBe(false);b.dispose()})
  it('loads multiple declared scenarios and never defaults local binding to the first',async()=>{const runtime=new PageRuntime({tool:tool(),scenarioIds:['a','b'],loadScenario:async id=>data(id)});await runtime.load();expect(runtime.getDataSet('a')?.scenarioId).toBe('a');expect(runtime.getDataSet('b')?.scenarioId).toBe('b');expect(()=>runtime.resolveView('Orders@default')).toThrow('主场景');expect(runtime.resolveView('#b@Orders@default')).toBeUndefined();expect(()=>runtime.resolveView('#c@Orders@default')).toThrow('未声明');runtime.dispose()})
  it('resolves scoped option sources only to declared and loaded peer datasets',async()=>{
    const peer=():DataSet=>DataSet.fromJson({dataSetName:'b',scenarioId:'b',tables:{Fields:{tableName:'Fields',modelBinding:{modelId:'F',modelName:'Fields'},columns:[{name:'id',type:'string',isPrimaryKey:true}],views:{default:{}}}}})
    const runtime=new PageRuntime({tool:tool(),scenarioIds:['a','b'],deferredScenarioIds:['b'],loadScenario:async id=>id==='b'?peer():data(id)})
    await runtime.load();const own=runtime.getDataSet('a')!
    expect(()=>own.resolveOptionView({scope:'b',tableName:'Fields'})).toThrow('未装配')
    const loaded=await runtime.ensureScenarioLoaded('b')
    expect(own.resolveOptionView({scope:'b',tableName:'Fields'})).toBe(loaded.getView('Fields'))
    expect(()=>own.resolveOptionView({scope:'c',tableName:'Fields'})).toThrow('未装配')
    runtime.dispose()
  })
  it('invalidates loading and destroys late scenario data after disposal',async()=>{let resolve:(ds:DataSet)=>void=()=>{};const runtime=new PageRuntime({tool:tool(),scenarioIds:['a'],loadScenario:()=>new Promise(res=>{resolve=res})});const loading=runtime.load();const rejection=expect(loading).rejects.toThrow('DESTROYED');runtime.dispose();const ds=data('a');resolve(ds);await rejection;expect(ds.destroyed).toBe(true);expect(runtime.generation).toBe(2)})
  it('destroys successful siblings when any declared scenario fails',async()=>{const ds=data('a');const runtime=new PageRuntime({tool:tool(),scenarioIds:['a','b'],loadScenario:async id=>{if(id==='b')throw new Error('missing scene');return ds}});await expect(runtime.load()).rejects.toThrow('missing scene');expect(ds.destroyed).toBe(true);expect(runtime.isLoaded).toBe(false)})
  it('rejects wrong scenario assembly and duplicate call declarations',async()=>{const ds=data('wrong');const runtime=new PageRuntime({tool:tool(),scenarioIds:['a'],loadScenario:async()=>ds});await expect(runtime.load()).rejects.toThrow('身份');expect(ds.destroyed).toBe(true);expect(()=>new PageRuntime({tool:tool(),scenarioIds:['a','a'],loadScenario:async id=>data(id)})).toThrow('重复')})
  it('materializes local bindings against the explicit main scene without mutating the tool',async()=>{
    const shared=tool();shared.hydrateFileText('rule.json',JSON.stringify([{id:'grid',type:'table',props:{dataViewKey:'Orders@default'}}]))
    const ds=DataSet.fromJson({dataSetName:'scene',scenarioId:'scene',tables:{Orders:{tableName:'Orders',columns:[{name:'id',type:'number',isPrimaryKey:true},{name:'name',type:'string'}],views:{default:{rows:[{id:1,name:'Original'}]}}}}})
    const runtime=new PageRuntime({tool:shared,scenarioIds:['scene'],mainScenarioId:'scene',loadScenario:async()=>ds});await runtime.load()
    expect(JSON.stringify(runtime.materialize().rule)).toContain('scene@Orders@default');expect(shared.getFileText('rule.json')).not.toContain('scene@Orders')
    ds.getView('Orders','default')!.updateEditingValue(1,'name','Draft');expect(runtime.isDirty).toBe(true)
    runtime.markConfigPending();await expect(runtime.reload()).rejects.toThrow('PAGE_RUNTIME_DIRTY');expect(runtime.configPending).toBe(true);expect(ds.destroyed).toBe(false)
    runtime.dispose()
  })
  it.each(['explicit', 'inherited', 'action', 'nested', 'dynamic', 'excluded'])('checks materialized row output for %s', async mode => {
    const shared = tool()
    const field = mode === 'nested' ? 'detail.name' : 'missing'
    const child = mode === 'action'
      ? {id:'apply', type:'r-button', props:{action:'confirm', onConfirm:{action:'set-field', field}}}
      : {id:'name', type:'r-input', props:{dataField:field, ...(mode === 'explicit' ? {dataViewKey:'scene@Orders@default'} : {})}}
    shared.hydrateFileText('rule.json', JSON.stringify([{id:'form',type:'r-form',props:{dataViewKey:'Orders@default'},children:[child]}]))
    const ds = DataSet.fromJson({scenarioId:'scene', tables:{Internal:{modelBinding:{modelId:'orders',modelName:'Orders'},
      columns:mode === 'dynamic' ? [] : [{name:'detail',type:'string'}], views:{default:{}}}}})
    if (mode === 'excluded') {
      ds.getView('Internal','default')!.fieldProjection = [{
        fieldId:'F', source:'resource', resourceFieldId:'F', resourceField:'detail', viewField:'missing',
        type:'string', label:'', output:false, sortOrder:0, sortDirection:null, group:0, distinct:false,
        primaryKey:false, value:'', valueFunction:'', expression:'',
      }]
    }
    const runtime = new PageRuntime({tool:shared, scenarioIds:['scene'],mainScenarioId:'scene',loadScenario:async()=>ds})
    try {
      await runtime.load()
      if (mode === 'nested' || mode === 'dynamic') expect(() => runtime.materialize()).not.toThrow()
      else expect(() => runtime.materialize()).toThrow('找不到视图输出字段 missing')
      expect(shared.getFileText('rule.json')).toContain('"dataViewKey":"Orders@default"')
    } finally {runtime.dispose()}
  })

  it('rejects a definition whose declared scene has no bound view',async()=>{
    const shared=tool();shared.hydrateFileText('rule.json',JSON.stringify([{id:'grid',type:'table',props:{dataViewKey:'#scene@Missing@default'}}]))
    const runtime=new PageRuntime({tool:shared,scenarioIds:['scene'],loadScenario:async()=>data('scene')});await runtime.load();expect(()=>runtime.materialize()).toThrow('视图不存在');runtime.dispose()
  })

  it('collects bindings from structured zones and graph edges as well as ordinary children',()=>{
    const shared=tool()
    shared.hydrateFileText('rule.json',JSON.stringify([{id:'dialog',type:'r-dialog',props:{
      dataViewKey:'main@Orders@default',
      header:{dataViewKey:'header@Orders@default',children:[{id:'choice',type:'r-select',props:{optionDataViewKey:'options@Orders@default'}}]},
      footer:{children:[{id:'graph',type:'r-graph',props:{edgeDataViewKey:'edges@Orders@default',additionalEdgeDataViewKey:'extra@Orders@default'}}]},
    },children:[{id:'toolbar',type:'r-toolbar',props:{tail:{dataViewKey:'tail@Orders@default',children:[]}}}]}]))
    expect([...shared.getNodeTree().collectDataViewKeys()].sort()).toEqual([
      'main@Orders@default','header@Orders@default','options@Orders@default','edges@Orders@default','extra@Orders@default','tail@Orders@default',
    ].sort())
  })

  it.each(['dataViewKey','optionDataViewKey','edgeDataViewKey','additionalEdgeDataViewKey','columnDataViewKey','inputParameterDataViewKey','publicParameterDataViewKey'])(
    'materializes and validates %s against the same explicit main scenario',async property=>{
      const shared=tool()
      shared.hydrateFileText('rule.json',JSON.stringify([{id:'zone',type:'r-dialog',props:{footer:{children:[{id:'field',type:editorType(property),props:{[property]:'Orders@default'}}]}}}]))
      const ds=DataSet.fromJson({scenarioId:'scene',tables:{Internal:{modelBinding:{modelId:'orders',modelName:'Orders'},columns:[{name:'id',type:'string',isPrimaryKey:true}],views:{default:{}}}}})
      const runtime=new PageRuntime({tool:shared,scenarioIds:['scene'],mainScenarioId:'scene',loadScenario:async()=>ds})
      await runtime.load()
      try {
        expect(JSON.stringify(runtime.materialize().rule)).toContain('scene@Orders@default')
        expect(shared.getFileText('rule.json')).not.toContain('scene@Orders@default')
      } finally {runtime.dispose()}
    },
  )

  it('finds action/filter regions and graph sources without interpreting business values as bindings',async()=>{
    const shared=tool()
    shared.hydrateFileText('rule.json',JSON.stringify([{id:'table',type:'r-table',props:{
      actions:{dataViewKey:'scene@Orders@default',children:[{id:'action',type:'r-button',props:{dataViewKey:'scene@Orders@default'}}]},
      filter:{dataViewKey:'scene@Orders@default',children:[{id:'select',type:'r-select',props:{optionDataViewKey:'scene@Orders@default'}}]},
      options:[{label:'Business configuration',value:{dataViewKey:'not-a-runtime-binding'}}],
      payload:{dataViewKey:'ordinary-document-value',footer:{dataViewKey:'also-ordinary'}},
    },children:[{id:'graph',type:'r-graph',props:{additionalNodeSources:[{dataViewKey:'scene@Orders@default',label:'extra'}]}}]}]))
    expect([...shared.getNodeTree().collectDataViewKeys()]).toEqual(['scene@Orders@default'])
    const ds=DataSet.fromJson({scenarioId:'scene',tables:{Orders:{columns:[{name:'id',type:'string',isPrimaryKey:true}],views:{default:{}}}}})
    const runtime=new PageRuntime({tool:shared,scenarioIds:['scene'],loadScenario:async()=>ds})
    await runtime.load()
    try {
      expect(()=>runtime.materialize()).not.toThrow()
      expect(JSON.stringify(runtime.materialize().rule)).toContain('ordinary-document-value')
    } finally {runtime.dispose()}
  })

  it('validates additional graph sources before a graph is rendered',async()=>{
    const shared=tool()
    shared.hydrateFileText('rule.json',JSON.stringify([{id:'graph',type:'r-graph',props:{additionalNodeSources:[{dataViewKey:'missing@Orders@default'}]}}]))
    expect([...shared.getNodeTree().collectDataViewKeys()]).toEqual(['missing@Orders@default'])
    const runtime=new PageRuntime({tool:shared,scenarioIds:[],loadScenario:async id=>data(id)})
    await runtime.load()
    try {expect(()=>runtime.materialize()).toThrow('未声明')} finally {runtime.dispose()}
  })

  it.each(['optionDataViewKey','edgeDataViewKey','additionalEdgeDataViewKey','columnDataViewKey','inputParameterDataViewKey','publicParameterDataViewKey'])(
    'rejects a missing view referenced only by %s before rendering',async property=>{
      const shared=tool()
      shared.hydrateFileText('rule.json',JSON.stringify([{id:'field',type:editorType(property),props:{[property]:'scene@Missing@default'}}]))
      const runtime=new PageRuntime({tool:shared,scenarioIds:['scene'],loadScenario:async()=>data('scene')})
      await runtime.load()
      try {expect(()=>runtime.materialize()).toThrow('视图不存在')} finally {runtime.dispose()}
    },
  )

  it('keeps call identity while refreshing pending configuration and destroys the old scene',async()=>{
    const sets:DataSet[]=[];const runtime=new PageRuntime({tool:tool(),scenarioIds:['a'],loadScenario:async id=>{const ds=data(id);sets.push(ds);return ds}})
    await runtime.load();const identity=runtime.instanceId;runtime.markConfigPending();expect(runtime.configPending).toBe(true)
    await runtime.reload();expect(runtime.instanceId).toBe(identity);expect(sets[0]?.destroyed).toBe(true);expect(runtime.getDataSet('a')).toBe(sets[1]);expect(runtime.configPending).toBe(false);runtime.dispose()
  })
  it('does not let a late invalidated load clear the refreshed dataset',async()=>{
    let complete:(ds:DataSet)=>void=()=>{};let calls=0;const current=data('a');const runtime=new PageRuntime({tool:tool(),scenarioIds:['a'],loadScenario:async()=>++calls===1?new Promise(resolve=>{complete=resolve}):current})
    const old=runtime.load();const rejected=expect(old).rejects.toThrow('STALE');await runtime.reload();const late=data('a');complete(late);await rejected
    expect(late.destroyed).toBe(true);expect(runtime.getDataSet('a')).toBe(current);expect(current.destroyed).toBe(false);runtime.dispose()
  })

})


describe('PageRuntime standard component and event bindings', () => {
  const location = (name: string) => `scene@Orders@${name}`
  const nodes = [
    {id: 'filter', type: 'r-filter-expression', props: {
      columnDataViewKey: location('columns'), inputParameterDataViewKey: location('filterInput'),
    }},
    {id: 'function', type: 'r-value-function', props: {
      inputParameterDataViewKey: location('functionInput'), publicParameterDataViewKey: location('publicParameters'),
    }},
    {id: 'command', type: 'r-button', props: {
      action: 'host-command', resultDataViewKey: location('result'),
      input: {action: 'refresh', dataViewKey: 'opaque-input'},
      then: {action: 'host-command', resultDataViewKey: location('followUp')},
    }},
    {id: 'events', type: 'r-button', props: {
      on: {change: [{action: 'refresh', dataViewKey: location('onEvent')}]},
      onClick: {action: 'confirm',
        onConfirm: {action: 'refresh', dataViewKey: location('confirmed')},
        onCancel: {action: 'refresh', dataViewKey: location('cancelled')},
        then: {action: 'refresh', dataViewKey: location('after')},
      },
      custom: {onClick: {action: 'refresh', dataViewKey: 'opaque-config'}},
    }},
  ]
  const viewIds = ['columns', 'filterInput', 'functionInput', 'publicParameters', 'result', 'followUp',
    'onEvent', 'confirmed', 'cancelled', 'after']

  it('validates only declared standard binding locations with the same runtime materialization', async () => {
    const shared = tool()
    shared.hydrateFileText('rule.json', JSON.stringify(nodes))
    expect([...shared.getNodeTree().collectDataViewKeys()].sort()).toEqual(viewIds.map(location).sort())
    const runtime = new PageRuntime({tool: shared, scenarioIds: ['scene'], loadScenario: async scenarioId =>
      DataSet.fromJson({scenarioId, tables: {Orders: {tableName: 'Orders',
        columns: [{name: 'id', type: 'string', isPrimaryKey: true}],
        views: {default: {}, ...Object.fromEntries(viewIds.map(id => [id, {}]))},
      }}})})
    try {
      await runtime.load()
      const content = JSON.stringify(runtime.materialize().rule)
      expect(content).toContain('opaque-input')
      expect(content).toContain('opaque-config')
    } finally {runtime.dispose()}
  })

  it.each(viewIds)('rejects an unavailable declared view %s', async missing => {
    const shared = tool()
    shared.hydrateFileText('rule.json', JSON.stringify(nodes))
    const runtime = new PageRuntime({tool: shared, scenarioIds: ['scene'], loadScenario: async scenarioId =>
      DataSet.fromJson({scenarioId, tables: {Orders: {tableName: 'Orders',
        columns: [{name: 'id', type: 'string', isPrimaryKey: true}],
        views: {default: {}, ...Object.fromEntries(viewIds.filter(id => id !== missing).map(id => [id, {}]))},
      }}})})
    try {
      await runtime.load()
      expect(() => runtime.materialize()).toThrow(`页面绑定的视图不存在: ${location(missing)}`)
    } finally {runtime.dispose()}
  })
})

describe('capturePageRuntimeCall', () => {
  it('stays current only for the captured loaded generation and the live call signal', async () => {
    const runtime = new PageRuntime({tool: tool(), scenarioIds: ['a'], loadScenario: async id => data(id)})
    await runtime.load()
    const controller = new AbortController()
    const current = capturePageRuntimeCall(runtime, controller.signal), unsignalled = capturePageRuntimeCall(runtime)
    expect(current()).toBe(true); expect(unsignalled()).toBe(true)
    controller.abort(); expect(current()).toBe(false); expect(unsignalled()).toBe(true)
    await runtime.reload(); expect(unsignalled()).toBe(false)
    const reloaded = capturePageRuntimeCall(runtime); expect(reloaded()).toBe(true)
    runtime.dispose(); expect(reloaded()).toBe(false)
  })
})

describe('named view inputs', () => {
  it.each(['Orders@list', '#A@Orders@list', 'B@Orders@list', 'A@Orders@ list'])('rejects invalid or undeclared %s', key => {
    expect(() => new PageRuntime({pageId:'orders', scenarioIds:['A'], viewInputs:{[key]:{active:false}},
      loadScenario:async id => data(id)})).toThrow(/viewInputs/)
  })

  it('rejects a view input overriding a shared scenario value', () => {
    expect(() => new PageRuntime({pageId:'orders', scenarioIds:['A'], scenarioInputs:{A:{tenant:'A'}},
      viewInputs:{'A@Orders@list':{tenant:'B'}}, loadScenario:async id => data(id)})).toThrow(/viewInputs/)
  })

  it('disposes a deferred dataset missing its required view without disturbing the main dataset', async () => {
    const main=data('A'), other=data('B')
    const runtime=new PageRuntime({pageId:'orders', scenarioIds:['A','B'], deferredScenarioIds:['B'],
      viewInputs:{'B@Orders@list':{active:false}}, loadScenario:async id => id==='A'?main:other})
    await runtime.load()
    await expect(runtime.ensureScenarioLoaded('B')).rejects.toThrow(/B@Orders@list/)
    expect(other.destroyed).toBe(true)
    expect(runtime.getDataSet('A')).toBe(main)
    runtime.dispose()
  })
})

describe('node input declarations', () => {
  const declarations = {
    mode:{type:'string', fixed:'pending'}, limit:{type:'number', defaultValue:10},
    enabled:{type:'boolean', required:true}, note:{type:'string', nullable:true, defaultValue:'default'},
    tags:{type:'array'}, optional:{type:'string'},
  } as const
  const open = (args:Record<string,unknown>) => new PageRuntime({pageId:'orders', scenarioIds:[],
    nodeInputs:{declarations, args}, loadScenario:async id => data(id)})
  it.each([{mode:'all',enabled:true},{mode:'pending',enabled:true},{enabled:true, extra:1},{},
    {enabled:0},{enabled:true,limit:null},{enabled:true,limit:'0'}])('rejects conflicting node inputs %o', args => {
    expect(() => open(args)).toThrow(/nodeInputs/)
  })
  it.each([
    [{enabled:true, 'filter.limit':'private-value'}, 'nodeInputs.args["filter.limit"]', '未声明'],
    [{}, 'nodeInputs.args["enabled"]', '缺少必填'],
    [{enabled:0}, 'nodeInputs.args["enabled"]', 'boolean'],
    [{enabled:true, limit:null}, 'nodeInputs.args["limit"]', 'number'],
    [{enabled:true, mode:'pending'}, 'nodeInputs.args["mode"]', '固定值'],
  ] as const)('locates rejected values at %s', (args, path, reason) => {
    expect(() => open(args)).toThrow(path)
    expect(() => open(args)).toThrow(reason)
    expect(() => open(args)).not.toThrow('private-value')
  })
  it('locates invalid defaults even when a valid argument is given', () => {
    expect(() => new PageRuntime({pageId:'orders', scenarioIds:[], loadScenario:async id=>data(id),
      nodeInputs:{declarations:{limit:{type:'number',defaultValue:false}},args:{limit:0}}}))
      .toThrow('nodeInputs.declarations["limit"].defaultValue')
  })
  it('checks the target of an omitted optional input before loading', () => {
    expect(() => new PageRuntime({pageId:'orders',scenarioIds:[],loadScenario:async id=>data(id),
      nodeInputs:{declarations:{limit:{type:'number',viewKey:'A@Orders@list'}},args:{}}})).toThrow('nodeInputs.declarations["limit"].viewKey viewInputs')
  })
  it.each([true, false])('checks the declared target without an optional argument (deferred %s)', async deferred => {
    const main = data('A'), other = data('B')
    const runtime = new PageRuntime({pageId:'orders', scenarioIds:['A','B'], deferredScenarioIds:deferred ? ['B'] : [],
      nodeInputs:{declarations:{limit:{type:'number', viewKey:'B@Orders@list'}}, args:{}},
      loadScenario:async id => id === 'A' ? main : other})
    try {
      if (deferred) {
        await runtime.load()
        expect(runtime.getDataSet('B')).toBeUndefined()
        await expect(runtime.ensureScenarioLoaded('B')).rejects.toThrow('B@Orders@list')
        expect(runtime.getDataSet('A')).toBe(main)
      } else await expect(runtime.load()).rejects.toThrow('B@Orders@list')
      expect(other.destroyed).toBe(true)
    } finally {runtime.dispose()}
  })

  it('distinguishes missing values from false, zero, empty string, empty collection and null', async () => {
    const tags:string[]=[]
    const runtime=open({enabled:false,limit:0,note:'',tags})
    tags.push('later')
    await runtime.load()
    expect(runtime.call.pageInputs).toEqual({mode:'pending',enabled:false,limit:0,note:'',tags:[]})
    expect(Object.isFrozen(runtime.call.pageInputs?.['tags'])).toBe(true)
    runtime.dispose()
    const defaults=open({enabled:true,note:null})
    expect(defaults.call.pageInputs).toEqual({mode:'pending',enabled:true,limit:10,note:null})
    defaults.dispose()
  })
})

it.each(['initial','reload'])('never admits a call captured during %s assembly',async phase=>{
  const runtime = new PageRuntime({tool:tool(),scenarioIds:['a'],loadScenario:async id=>data(id)})
  try {
    if (phase === 'reload') await runtime.load()
    const loading = phase === 'reload' ? runtime.reload() : runtime.load()
    const early = capturePageRuntimeCall(runtime)
    expect(early()).toBe(false)
    await loading
    expect(capturePageRuntimeCall(runtime)()).toBe(true)
    expect(early()).toBe(false)
  } finally {runtime.dispose()}
})

function editorType(property: string): string {
  if (property === 'columnDataViewKey' || property === 'inputParameterDataViewKey') return 'r-filter-expression'
  if (property === 'publicParameterDataViewKey') return 'r-value-function'
  return property.endsWith('EdgeDataViewKey') || property === 'edgeDataViewKey' ? 'r-graph' : 'r-select'
}

it.each(['immediate','deferred'])('keeps omitted inputs separate from configured values on %s assembly', async mode => {
  const viewKey = 'A@Orders@list'
  const ds = DataSet.fromJson({scenarioId:'A',tables:{Orders:{columns:[],views:{
    default:{queryContext:{keyword:'other view'}},
    list:{queryContext:{keyword:'configured',limit:12,enabled:true,note:'preset'}},
  }}}})
  const runtime = new PageRuntime({pageId:'orders',scenarioIds:['A'],loadScenario:async()=>ds,
    ...(mode === 'deferred' ? {deferredScenarioIds:['A']} : {}),
    nodeInputs:{declarations:{
      keyword:{type:'string',viewKey},missing:{type:'string',viewKey},
      limit:{type:'number',defaultValue:0,viewKey},enabled:{type:'boolean',defaultValue:true,viewKey},
      note:{type:'string',nullable:true,defaultValue:'default',viewKey}, tags:{type:'array',viewKey},
    },args:{enabled:false,note:null,tags:[]}}})
  try {
    await runtime.load()
    if (mode === 'deferred') await runtime.ensureScenarioLoaded('A')
    const supplied = {limit:0,enabled:false,note:null,tags:[]}
    expect(runtime.call.viewInputs?.[viewKey]).toStrictEqual(supplied)
    expect(runtime.resolveView(viewKey)?.queryContext).toStrictEqual({keyword:'configured',...supplied})
    expect(runtime.resolveView('A@Orders@default')?.queryContext).toStrictEqual({keyword:'other view'})
  } finally {runtime.dispose()}
})

it.each(['preview:temporary','working','working:APP:TOOL:1',' preview:temporary'])(
  'rejects a temporary revision %s even with a native publication reference',sourceRevision=>{
    expect(()=>new PageRuntime({pageId:'dispatch',scenarioIds:[],loadScenario:async id=>data(id),
      source:{mode:'published',sourceRevision,publicationRef:'release-1',scenarioIds:[]}}))
      .toThrow('PAGE_RUNTIME_SOURCE_CONFLICT')
  })

it.each(['preview:', 'preview:   '])('requires a revision after the preview marker (%s)',sourceRevision=>{
  expect(()=>new PageRuntime({pageId:'dispatch',scenarioIds:[],loadScenario:async id=>data(id),
    source:{mode:'preview',sourceRevision,publicationRef:null,scenarioIds:[]}}))
    .toThrow('PAGE_RUNTIME_PREVIEW_SOURCE')
})

it('distinguishes pending content and unknown receipts from discardable drafts on exit',async()=>{
  const runtime=new PageRuntime({tool:tool(),scenarioIds:[],loadScenario:async id=>data(id)})
  try{
    await runtime.load()
    const content=runtime.getContent('layout')
    content.acceptRead('old')
    const run=vi.fn(async()=>{throw Error('lost receipt')})
    const result=content.startWrite({kind:'save',submitted:'new',expectedContent:'old',run}).catch(()=>undefined)
    expect(()=>runtime.assertCanLeave()).toThrow('正在提交')
    await result
    expect(()=>runtime.assertCanLeave()).toThrow('核验原提交')
    expect(()=>content.discardDraft()).toThrow('PAGE_CONTENT_BUSY')
    expect(content.snapshot().submitted).toBe('new')
    content.adoptRemote(content.offerRemote('new',content.revision),content.revision)
    runtime.assertCanLeave()
    expect(run).toHaveBeenCalledOnce()
  }finally{runtime.dispose()}
})

it.each(['shared','view'])('keeps page-only declarations out of %s inputs even when omitted',mode=>{
  const values={expanded:false}
  const open=()=>new PageRuntime({pageId:'orders',scenarioIds:['A'],loadScenario:async id=>data(id),
    nodeInputs:{declarations:{expanded:{type:'boolean'}},args:{}},
    ...(mode==='shared'?{scenarioInputs:{A:values}}:{viewInputs:{'A@Orders@list':values}})})
  expect(open).toThrow('nodeInputs.declarations["expanded"]')
})

it.each([
  '{"A":{"open":false},"A":{"open":true}}',
  '{"A":{"offset":0,"\\u006fffset":1}}',
  '{"A":{"items":[{"id":null,"id":1}]}}',
])('rejects duplicate decoded scenario input keys in %s', text => {
  expect(() => PageRuntime.parseScenarioInputs(text)).toThrow('scenarioInputs 存在重复键')
})

it('keeps sibling input names independent and ignores key-like string content', () => {
  const value = {A:{items:[{id:0},{id:false}],note:'} "note":{ \\ "'},B:{items:null,note:''}}
  expect(PageRuntime.parseScenarioInputs(JSON.stringify(value))).toEqual(value)
})

it('locates invalid JSON leaves before loading either a page or view', () => {
  const loadScenario = vi.fn(async (id:string)=>data(id))
  const options = {pageId:'orders',scenarioIds:['A'],loadScenario}
  const values = {'a.b':[{limit:Infinity}]}
  expect(()=>new PageRuntime({...options,nodeInputs:{declarations:{'a.b':{type:'array'}},args:values}}))
    .toThrow('nodeInputs.args["a.b"][0]["limit"]')
  expect(()=>new PageRuntime({...options,nodeInputs:{declarations:{limit:{type:'number',fixed:NaN}},args:{}}}))
    .toThrow('nodeInputs.declarations["limit"]["fixed"]')
  expect(()=>new PageRuntime({...options,viewInputs:{'A@Orders@list':values}}))
    .toThrow('viewInputs["A@Orders@list"]["a.b"][0]["limit"]')
  expect(()=>new PageRuntime({...options,scenarioInputs:{A:values}}))
    .toThrow('scenarioInputs["A"]["a.b"][0]["limit"]')
  expect(loadScenario).not.toHaveBeenCalled()
})

it.each(['dispose','reload','missing'])('releases staged scenarios before outstanding assembly finishes (%s)',async mode=>{
  const early=data('a'), late=data('b')
  let release=()=>{}
  const pending=new Promise<void>(resolve=>{release=resolve})
  let started=()=>{}
  const acquired=new Promise<void>(resolve=>{started=resolve})
  let retry=false
  const runtime=new PageRuntime({tool:tool(),scenarioIds:['a','b','c'],
    bindScenarioGuard:ds=>{if(ds===early)started()},
    loadScenario:async id=>{
      if(retry)return data(id)
      if(id==='a')return early
      if(id==='c' && mode==='missing')throw Error('missing required scene')
      await pending
      return id==='b'?late:data(id)
    }})
  const result=Promise.allSettled([runtime.load()])
  try{
    await acquired
    expect(runtime.getDataSet('a')).toBeUndefined()
    retry=true
    if(mode==='dispose')runtime.dispose()
    if(mode==='reload')await runtime.reload()
    await vi.waitFor(()=>expect(early.destroyed).toBe(true),{timeout:500})
    if(mode==='missing'){
      expect((await result)[0]).toMatchObject({status:'rejected',reason:{message:'missing required scene'}})
      await runtime.load()
    }
    release()
    expect((await result)[0]?.status).toBe('rejected')
    await vi.waitFor(()=>expect(late.destroyed).toBe(true))
    if(mode!=='dispose'){
      expect(runtime.getDataSet('a')?.destroyed).toBe(false)
      expect(runtime.getDataSet('b')?.destroyed).toBe(false)
    }
  }finally{release();await result;runtime.dispose()}
})

it('releases staged scenarios during publication verification',async()=>{
  const staged=data('a')
  let verify=()=>{},release=()=>{}
  const checking=new Promise<void>(resolve=>{verify=resolve})
  const gate=new Promise<void>(resolve=>{release=resolve})
  const runtime=new PageRuntime({tool:tool(),scenarioIds:['a'],loadScenario:async()=>staged,
    verifyLoad:async()=>{verify();await gate}})
  const result=Promise.allSettled([runtime.load()])
  await checking
  runtime.dispose()
  try{expect(staged.destroyed).toBe(true)}
  finally{release();expect((await result)[0]?.status).toBe('rejected')}
})

it.each(['dispose','reload'])('rejects a deferred result after an observer initiates %s',async mode=>{
  const runtime=new PageRuntime({tool:tool(),scenarioIds:['a','b'],deferredScenarioIds:['b'],loadScenario:async id=>data(id)})
  const later=vi.fn()
  let reloading:Promise<void>|undefined
  runtime.onDeferredScenarioLoaded(()=>{
    if(mode==='reload')reloading=runtime.reload()
    else runtime.dispose()
  })
  runtime.onDeferredScenarioLoaded(later)
  try{
    await expect(runtime.ensureScenarioLoaded('b')).rejects.toThrow(/PAGE_RUNTIME/)
    expect(later).not.toHaveBeenCalled()
    await reloading
    if(mode==='reload')expect(runtime.getDataSet('a')?.destroyed).toBe(false)
  }finally{await reloading;runtime.dispose()}
})

it.each([true,false])('keeps declared inputs on their original optional view until a new assembly (deferred %s)',async deferred=>{
  const edit='A@Orders@edit',detail='A@Orders@detail'
  const optionalViewKeys: DataViewKey[]=[edit]
  const load=(available:boolean)=>DataSet.fromJson({scenarioId:'A',tables:{Orders:{
    columns:[{name:'id',type:'string',isPrimaryKey:true}],views:{default:{},detail:{},...(available?{edit:{}}:{})},
  }}})
  let available=false
  const runtime=new PageRuntime({tool:tool(),scenarioIds:['A'],mainScenarioId:'A',optionalViewKeys,
    deferredScenarioIds:deferred?['A']:[],loadScenario:async()=>load(available),
    nodeInputs:{declarations:{orderKey:{type:'string',fixed:'K',viewKey:edit},active:{type:'boolean',fixed:false,viewKey:detail}},args:{}}})
  optionalViewKeys.length=0
  try{
    const first=await runtime.ensureScenarioLoaded('A')
    expect(runtime.resolveView(detail)?.queryContext).toEqual({active:false})
    expect(runtime.resolveView(edit)).toBeUndefined()
    first.getTable('Orders')!.addView('edit')
    for(const key of [edit,'Orders@edit',`#${edit}`] as const)expect(runtime.resolveView(key)).toBeUndefined()
    available=true
    await runtime.reload()
    const next=await runtime.ensureScenarioLoaded('A')
    expect(first.destroyed).toBe(true)
    expect(runtime.resolveView(edit)?.queryContext).toEqual({orderKey:'K'})
    const table=next.getTable('Orders')!
    table.destroyView('edit')
    table.addView('edit')
    expect(runtime.resolveView(edit)).toBeUndefined()
    expect(runtime.resolveView(detail)?.queryContext).toEqual({active:false})
  }finally{runtime.dispose()}
})

it.each([['Orders@edit'],['B@Orders@edit'],['#A@Orders@edit'],['A@Orders@edit','A@Orders@edit']] as const)(
  'rejects invalid optional input scopes %s',(...keys)=>{
    expect(()=>new PageRuntime({pageId:'orders',scenarioIds:['A'],optionalViewKeys:keys,loadScenario:async id=>data(id)})).toThrow('optionalViewKeys')
  })

it.each(['clean','stale','version','detached','dirty'])('releases only clean page file bindings with verified projections %s',async mode=>{
  const page=tool()
  const fields={pageId:'shared',fileName:'script.js',versionId:''}
  const resourceId='project:tool-file'
  const ds=DataSet.fromJson({scenarioId:'META',tables:{ProjectToolFile:{resourceType:'file',resourceId,
    columns:[{name:'fileKey',type:'string',isPrimaryKey:true},{name:'pageId',type:'string'},{name:'fileName',type:'string'},
      {name:'versionId',type:'string'},{name:'text',type:'string'}],
    views:{default:{commitMode:'staged',queryContext:{appId:'APP',...fields}}}}}})
  const view=ds.getView('ProjectToolFile')!
  const write=vi.fn(async()=>{})
  bindFileResourceAdapter(view,{resourceId,contentField:'text',target:()=>({key:'file',fields}),
    transport:{read:async()=>({text:'baseline',revision:'1'}),write,remove:async()=>{},isUnknown:()=>false}})
  try{
    await view.refresh()
    let active=true
    page.bindFileDataView('script.js',view,{assertCurrent(){if(!active)throw Error('detached')}})
    const bound=page.captureFileReviewSource('script.js',view)
    if(mode==='version')view.currentRow!['versionId']='published'
    if(mode==='detached')active=false
    if(mode==='stale')view.queryContext={...view.queryContext,revision:2}
    if(mode==='dirty')page.setFileText('script.js','draft')
    page.unbindCleanFileDataViews()
    expect(bound()).toBe(mode==='dirty')
    if(mode==='dirty')expect(page.getFileText('script.js')).toBe('draft')
    else if(mode==='clean')expect(page.getFileText('script.js')).toBe('baseline')
    else expect(()=>page.getFileText('script.js')).toThrow('PAGE_TOOL_FILE_FIELD_HIDDEN')
    expect(write).not.toHaveBeenCalled()
  }finally{ds.destroy()}
})

it('takes each scenario and view input once for the validated invocation',()=>{
  let shared=0, direct=0, main=0, optional=0
  const runtime=new PageRuntime({pageId:'orders',scenarioIds:['A','B'],loadScenario:async id=>data(id),
    get mainScenarioId(){return ++main===1?'A':'B'},
    get optionalViewKeys(): readonly DataViewKey[] {return [++optional===1?'A@Orders@edit':'B@Orders@edit']},
    get scenarioInputs(){return {A:{active:++shared!==1}}},
    get viewInputs(){return {'A@Orders@list':{limit:++direct===1?0:9}}},
  })
  try {
    expect(runtime.call.scenarioInputs).toEqual({A:{active:false}})
    expect(runtime.call.viewInputs).toEqual({'A@Orders@list':{limit:0}})
    expect(runtime.call.mainScenarioId).toBe('A')
    expect(runtime.call.optionalViewKeys).toEqual(['A@Orders@edit'])
    expect([main,optional,shared,direct]).toEqual([1,1,1,1])
  } finally {runtime.dispose()}
})

it('rejects a page binding whose model name matches more than one table', async () => {
  const runtime = new PageRuntime({
    tool: tool(), scenarioIds: ['SCENE'], mainScenarioId: 'SCENE',
    loadScenario: async () => DataSet.fromJson({
      dataSetName: 'SCENE', scenarioId: 'SCENE',
      tables: {
        OrdersA: {
          tableName: 'OrdersA', modelBinding: {modelId: 'A', modelName: 'Orders'},
          columns: [{name: 'id', type: 'string', isPrimaryKey: true}],
          views: {default: {autoLoad: false, rows: [{id: 'A'}]}},
        },
        OrdersB: {
          tableName: 'OrdersB', modelBinding: {modelId: 'B', modelName: 'Orders'},
          columns: [{name: 'id', type: 'string', isPrimaryKey: true}],
          views: {default: {autoLoad: false, rows: [{id: 'B'}]}},
        },
      },
    }),
  })
  try {
    await runtime.load()
    expect(() => runtime.resolveView('SCENE@Orders@default')).toThrow('视图绑定模型名称不唯一')
    expect(runtime.getDataSet('SCENE')?.getView('OrdersA', 'default')?.rows[0]?.['id']).toBe('A')
  } finally { runtime.dispose() }
})

it('keeps optional view keys and view inputs on DataViewKey', () => {
  expectTypeOf<PageRuntimeOptions['optionalViewKeys']>().toEqualTypeOf<readonly DataViewKey[] | undefined>()
  expectTypeOf<PageRuntimeCall['optionalViewKeys']>().toEqualTypeOf<readonly DataViewKey[] | undefined>()
  expectTypeOf<NonNullable<PageRuntimeOptions['viewInputs']>>().toEqualTypeOf<Readonly<Partial<Record<DataViewKey, Readonly<Record<string, unknown>>>>>>()
  // @ts-expect-error 裸模型名不能作为可选视图键
  const bare: PageRuntimeOptions['optionalViewKeys'] = ['Orders']
  expect(bare).toEqual(['Orders'])
  expectTypeOf(inputScenario).parameter(0).toEqualTypeOf<DataViewKey>()
  // @ts-expect-error 裸模型名不能作为输入场景键
  const bareScenario: Parameters<typeof inputScenario>[0] = 'Orders'
  expect(bareScenario).toBe('Orders')
})